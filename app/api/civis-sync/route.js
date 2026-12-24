import {db} from '../../lib/db.js';
import {authorize,json} from '../../lib/http.js';
import {syncConfigured,fetchCivisPage,importPage,readState,advanceState} from '../../lib/civis-sync.js';
export const runtime='nodejs';
export const dynamic='force-dynamic';
export async function GET(req){
 const denied=await authorize(req);if(denied)return denied;
 if(!syncConfigured())return json({configured:false,active:false});
 try{const state=await readState(db());return json({configured:true,active:state.active,lastSync:state.lastSync});}
 catch{return json({configured:true,active:false,error:'A LeadFinder 003-as SQL-migrációja vagy adatbázisa nem elérhető.'},503);}
}
export async function POST(req){
 const denied=await authorize(req,true);if(denied)return denied;
 if(!syncConfigured())return json({error:'A CIVIS_SYNC_TOKEN nincs beállítva.'},503);
 if(Number(req.headers.get('content-length')||0)>1024||!req.headers.get('content-type')?.includes('application/json'))return json({error:'Érvénytelen kérés.'},400);
 let body;try{body=await req.json();}catch{return json({error:'Érvénytelen kérés.'},400);}
 if(typeof body?.activate!=='boolean')return json({error:'Érvénytelen kérés.'},400);
 let imported=0,more=false;
 try{
  const sql=db(),state=await readState(sql);if(!state.active&&!body.activate)return json({error:'Először aktiváld az importot a CRM-ben.'},409);
  let after=state.after;
  // At most two bounded pages per request. A backlog resumes from the saved cursor.
  for(let i=0;i<2;i++){
   const page=await fetchCivisPage(after,process.env.CIVIS_SYNC_TOKEN);
   imported+=await importPage(sql,page);await advanceState(sql,page.after);after=page.after;more=page.hasMore;
   if(!more)break;
  }
  return json({configured:true,active:true,imported,more,lastSync:new Date().toISOString()});
 }catch(e){console.error('[leadfinder.civis-sync]',e.code||e.name||'error');return json({error:'Az import nem fejeződött be. Ellenőrizd a kapcsolatot és a migrációt; az eredeti webes leadek megmaradtak. Próbáld újra.',imported},503);}
}
