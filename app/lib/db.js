import {neon} from "@neondatabase/serverless";
export function db(){if(!process.env.DATABASE_URL)throw Error("DATABASE_URL missing");return neon(process.env.DATABASE_URL)}
export async function allowLogin(key){
 const sql=db();
 const rows=await sql`INSERT INTO leadfinder_login_attempts(key_hash,attempt_count,window_start)
 VALUES (${key},1,now()) ON CONFLICT(key_hash) DO UPDATE SET
 attempt_count=CASE WHEN leadfinder_login_attempts.window_start<now()-interval '15 minutes' THEN 1 ELSE leadfinder_login_attempts.attempt_count+1 END,
 window_start=CASE WHEN leadfinder_login_attempts.window_start<now()-interval '15 minutes' THEN now() ELSE leadfinder_login_attempts.window_start END
 RETURNING attempt_count`;
 return rows[0].attempt_count<=10;
}
export async function clearLogin(key){const sql=db();await sql`DELETE FROM leadfinder_login_attempts WHERE key_hash=${key}`}
