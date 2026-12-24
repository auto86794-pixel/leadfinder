import {db} from "./db.js";
export async function getUsage(limit){
 const sql=db();
 const rows=await sql`SELECT request_count FROM leadfinder_ai_usage WHERE usage_day=(now() AT TIME ZONE 'Europe/Budapest')::date`;
 const used=Number(rows[0]?.request_count||0);return {used,limit,remaining:Math.max(0,limit-used)};
}
export async function reserveRequest(limit){
 const sql=db();
 const rows=await sql`INSERT INTO leadfinder_ai_usage (usage_day,request_count)
 VALUES ((now() AT TIME ZONE 'Europe/Budapest')::date,1)
 ON CONFLICT(usage_day) DO UPDATE SET request_count=leadfinder_ai_usage.request_count+1,updated_at=now()
 WHERE leadfinder_ai_usage.request_count<${limit}
 RETURNING request_count`;
 if(!rows.length)return {allowed:false,used:limit,limit,remaining:0};
 const used=Number(rows[0].request_count);return {allowed:true,used,limit,remaining:Math.max(0,limit-used)}
}
