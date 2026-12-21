import {testDatabase} from './test-db';
import {randomUUID} from 'node:crypto';
import {writeFile,mkdir} from 'node:fs/promises';
import os from 'node:os';
const stop=await testDatabase();
const {pool,migrate}=await import('../src/db');
const {fixture,consistency}=await import('./fixture');
const {createApp}=await import('../src/app');
await migrate();const server=createApp().listen(0,'127.0.0.1');await new Promise<void>(r=>server.once('listening',r));const base='http://127.0.0.1:'+(server.address() as {port:number}).port;
const version=(await pool.query('SHOW server_version')).rows[0].server_version;
const results=[];
const pct=(a:number[],p:number)=>[...a].sort((x,y)=>x-y)[Math.ceil(a.length*p)-1];
try{
 for(let rep=0;rep<3;rep++)for(const strategy of (rep%2===0?['pessimistic','optimistic']:['optimistic','pessimistic']))for(const unique of [1,32]){
  const f=await fixture(32,80);const start=performance.now();
  const outcomes=await Promise.all(f.users.map(async (u,i)=>{const t=performance.now();const headers={'Content-Type':'application/json','Authorization':'Bearer '+u.token,'Idempotency-Key':randomUUID()};const res=await fetch(base+'/api/reservations',{method:'POST',headers,body:JSON.stringify({eventId:f.event,seats:[f.seats[i%unique]],strategy})});let confirmed=false;if(res.status===201){const b=await res.json();const r=await fetch(base+'/api/bookings/'+b.id+'/confirm',{method:'POST',headers:{...headers,'Idempotency-Key':randomUUID()},body:'{}'});confirmed=r.status===200;await r.text()}else await res.text();return {status:res.status,confirmed,ms:performance.now()-t}}));
  const elapsed=performance.now()-start, c=await consistency(f.event), successes=outcomes.filter(x=>x.confirmed).length, conflicts=outcomes.filter(x=>x.status===409).length;
  if(successes!==unique||conflicts!==32-unique||c.confirmed!==unique||c.invalid_inventory+c.invalid_history+c.duplicate_confirmed)throw Error('Invariant failed');
  results.push({rep,strategy,distinctSeats:unique,requests:32,successes,conflicts,elapsedMs:elapsed,attemptsPerSecond:32000/elapsed,p50Ms:pct(outcomes.map(x=>x.ms),.5),p95Ms:pct(outcomes.map(x=>x.ms),.95),successP95Ms:pct(outcomes.filter(x=>x.confirmed).map(x=>x.ms),.95),consistency:c})
 }
 // Real index planner comparison on a fresh larger representative fixture; index dropped only in isolated test DB.
 const f=await fixture(1,6000);await pool.query('ANALYZE inventory');
 const plan=async()=> (await pool.query('EXPLAIN (ANALYZE, BUFFERS, FORMAT JSON) SELECT * FROM inventory WHERE event_id=$1 AND seat_id=$2',[f.event,f.seats[3000]])).rows[0]['QUERY PLAN'][0];
 const indexed=await plan();
 // Disable planner index paths for an illustrative comparison, not a production recommendation.
 const c=await pool.connect();let sequential;try{await c.query('BEGIN');await c.query('SET LOCAL enable_indexscan=off; SET LOCAL enable_bitmapscan=off; SET LOCAL enable_indexonlyscan=off');sequential=(await c.query('EXPLAIN (ANALYZE, BUFFERS, FORMAT JSON) SELECT * FROM inventory WHERE event_id=$1 AND seat_id=$2',[f.event,f.seats[3000]])).rows[0]['QUERY PLAN'][0];await c.query('ROLLBACK')}finally{c.release()}
 await mkdir('results',{recursive:true});await writeFile('results/benchmark.json',JSON.stringify({environment:{node:process.version,postgres:version,platform:os.platform(),cpu:os.cpus()[0].model,pool:20},protocol:'32 concurrent HTTP clients; reserve then confirm winners; three repeats; hot one seat vs disjoint seats; local loopback; setup excluded',results,indexed,sequential},null,2)+'\n');
 console.log('BENCHMARK_OK',results.map(r=>({strategy:r.strategy,seats:r.distinctSeats,success:r.successes,conflicts:r.conflicts,p95:r.p95Ms.toFixed(1)})));
}finally{await new Promise<void>(r=>server.close(()=>r()));await pool.end();await stop()}
