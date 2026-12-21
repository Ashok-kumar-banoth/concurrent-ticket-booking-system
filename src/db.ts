import pg from 'pg';
import {readFile} from 'node:fs/promises';
export const pool = new pg.Pool({connectionString:process.env.DATABASE_URL || 'postgres://booking:booking@127.0.0.1:5432/booking',max:20,connectionTimeoutMillis:4000});
pool.on("error",e=>console.error(JSON.stringify({event:"idle_database_connection_error",code:(e as {code?:string}).code||"unknown"})));
export const migrate = async()=>{await pool.query(await readFile(new URL('../db/schema.sql',import.meta.url),'utf8'))};
export class Fault extends Error {constructor(public status:number,public code:string){super(code)}}
export async function transaction<T>(fn:(c:pg.PoolClient)=>Promise<T>):Promise<T>{
 for(let attempt=0;;attempt++){
  const c=await pool.connect();
  try{await c.query('BEGIN ISOLATION LEVEL READ COMMITTED');await c.query("SET LOCAL lock_timeout='3s'; SET LOCAL statement_timeout='8s'");const result=await fn(c);await c.query('COMMIT');return result}
  catch(e){await c.query('ROLLBACK').catch(()=>{});const code=(e as {code?:string}).code;if(!['40P01','40001','55P03'].includes(code||'')||attempt>=2)throw e;}
  finally{c.release()}
  await new Promise(r=>setTimeout(r,15*(attempt+1)+Math.random()*20));
 }
}
