import {cleanLead} from './lead-schema.js';
export const CIVIS_SOURCE='Cívis Web Stúdió · webes ajánlatkérés';
export const CIVIS_URL='https://civiswebstudio.hu/api/leadfinder-sync';
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const CURSOR=/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{6}Z$/;
const TOKEN=/^[a-f0-9]{64}$/i;
const s=(v,n)=>typeof v==='string'?v.trim().slice(0,n):'';
export const syncConfigured=(token=process.env.CIVIS_SYNC_TOKEN||'')=>TOKEN.test(token);
export function cursorValid(c){return c&&typeof c.at==='string'&&CURSOR.test(c.at)&&Number.isFinite(Date.parse(c.at))&&typeof c.id==='string'&&UUID.test(c.id);}
export function cursorCompare(a,b){return a.at===b.at?(a.id.toLowerCase()<b.id.toLowerCase()?-1:a.id.toLowerCase()>b.id.toLowerCase()?1:0):a.at<b.at?-1:1;}
export function mapCivisRecord(record){
 if(!record||!cursorValid({at:record.createdAt,id:record.id})||record.consent!==true||!s(record.name,100))return null;
 const id=record.id.toLowerCase(),name=s(record.name,100),company=s(record.company,150),email=s(record.email,254),phone=s(record.phone,40);
 const notes=[s(record.notes,3000), 'Webes megkeresés adatai:',
  `Kapcsolattartó: ${name}`,company&&`Vállalkozás: ${company}`,
  s(record.projectType,100)&&`Szolgáltatás: ${s(record.projectType,100)}`,
  s(record.activity,300)&&`Tevékenység: ${s(record.activity,300)}`,
  s(record.goal,150)&&`Cél: ${s(record.goal,150)}`,
  s(record.features,300)&&`Kért funkciók: ${s(record.features,300)}`,
  s(record.timing,100)&&`Indítás: ${s(record.timing,100)}`,
  s(record.websiteStatus,100)&&`Jelenlegi weboldal: ${s(record.websiteStatus,100)}`,
  'Forrás: hozzájárulással beküldött webes projektmegkeresés. Az árkalkuláció tájékoztató jellegű.'
 ].filter(Boolean).join('\n');
 const lead=cleanLead({id:`civis-${id}`,name:company||name,category:s(record.activity,300)||s(record.projectType,100)||'Webes érdeklődés',city:'',address:'',email,phone,website:'',source:CIVIS_SOURCE,sourceUrl:'https://civiswebstudio.hu/',sourceTitle:'Beérkezett webes megkeresés',notes,date:record.createdAt,savedDate:record.createdAt,status:'Új lead',priority:'Magas',nextAction:'Kapcsolatfelvétel és igények egyeztetése',contactMethod:email?'E-mail':phone?'Telefon':'',demo:false});
 return lead?{sourceId:id,createdAt:record.createdAt,lead}:null;
}
export function parseCivisPage(value,after){
 if(value?.version!==1||!Array.isArray(value.records)||value.records.length>50||typeof value.hasMore!=='boolean'||(value.hasMore&&!value.records.length))throw Error('invalid_source');
 let cursor=after||null;const result=[];
 for(const row of value.records){const mapped=mapCivisRecord(row);if(!mapped)throw Error('invalid_record');const next={at:mapped.createdAt,id:mapped.sourceId};if(cursor&&cursorCompare(next,cursor)<=0)throw Error('invalid_order');result.push(mapped);cursor=next;}
 return {records:result,after:cursor,hasMore:value.hasMore};
}
export async function fetchCivisPage(after,token,fetcher=fetch){
 if(!syncConfigured(token))throw Error('unconfigured');
 const r=await fetcher(CIVIS_URL,{method:'POST',headers:{Authorization:`Bearer ${token}`,'Content-Type':'application/json',Accept:'application/json'},body:JSON.stringify({after:after||null}),cache:'no-store',redirect:'error',signal:AbortSignal.timeout(10000)});
 if(!r.ok||!r.headers.get('content-type')?.includes('application/json'))throw Error('source_unavailable');
 const length=Number(r.headers.get('content-length')||0);if(length>1500000)throw Error('source_size');
 // Bound decoded response even when the upstream has no Content-Length.
 const reader=r.body?.getReader();if(!reader)throw Error('source_empty');
 const decoder=new TextDecoder();let text='',bytes=0;
 try{while(true){const {done,value}=await reader.read();if(done)break;bytes+=value.byteLength;if(bytes>1500000){await reader.cancel();throw Error('source_size');}text+=decoder.decode(value,{stream:true});}text+=decoder.decode();}finally{reader.releaseLock();}
 return parseCivisPage(JSON.parse(text),after);
}
// All receipts and the destination lead inserts are atomic. An edited lead is
// never replaced; a deleted lead is never recreated by a repeated import.
export async function importPage(sql,page){
 const input=JSON.stringify(page.records.map(r=>({sourceId:r.sourceId,createdAt:r.createdAt,lead:r.lead})));
 const rows=await sql`WITH incoming AS (
  SELECT item->>'sourceId' AS source_id,(item->>'createdAt')::timestamptz AS source_created_at,item->'lead' AS payload
  FROM jsonb_array_elements(${input}::jsonb) item
 ), claimed AS (
  INSERT INTO leadfinder_civis_imports(source_id,source_created_at)
  SELECT source_id,source_created_at FROM incoming WHERE true ON CONFLICT(source_id) DO NOTHING RETURNING source_id
 ), inserted AS (
  INSERT INTO leadfinder_leads(id,payload,updated_at)
  SELECT i.payload->>'id',i.payload,now() FROM incoming i JOIN claimed c ON c.source_id=i.source_id WHERE true
  ON CONFLICT(id) DO NOTHING RETURNING id
 ) SELECT count(*)::int AS imported FROM inserted`;
 return Number(rows[0]?.imported||0);
}
// Store a monotone cursor with full microsecond precision, never move backwards.
// A crash after import is safe: the receipts already exist, so retry imports zero.
export async function readState(sql){
 const [row]=await sql`SELECT to_char(cursor_at AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS at,cursor_id::text AS id,last_sync FROM leadfinder_civis_sync WHERE singleton=1`;
 return {active:!!row,after:row?.at&&row?.id?{at:row.at,id:row.id}:null,lastSync:row?.last_sync||null};
}
export async function advanceState(sql,after){
 const at=after?.at||null,id=after?.id||null;
 await sql`INSERT INTO leadfinder_civis_sync(singleton,cursor_at,cursor_id,last_sync) VALUES(1,${at}::timestamptz,${id}::uuid,now())
 ON CONFLICT(singleton) DO UPDATE SET cursor_at=CASE WHEN EXCLUDED.cursor_at IS NOT NULL AND (leadfinder_civis_sync.cursor_at IS NULL OR (EXCLUDED.cursor_at,EXCLUDED.cursor_id)>(leadfinder_civis_sync.cursor_at,leadfinder_civis_sync.cursor_id)) THEN EXCLUDED.cursor_at ELSE leadfinder_civis_sync.cursor_at END,
 cursor_id=CASE WHEN EXCLUDED.cursor_at IS NOT NULL AND (leadfinder_civis_sync.cursor_at IS NULL OR (EXCLUDED.cursor_at,EXCLUDED.cursor_id)>(leadfinder_civis_sync.cursor_at,leadfinder_civis_sync.cursor_id)) THEN EXCLUDED.cursor_id ELSE leadfinder_civis_sync.cursor_id END,last_sync=now()`;
}
