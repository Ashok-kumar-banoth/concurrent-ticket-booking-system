import { randomUUID,createHash } from 'node:crypto';
import type pg from 'pg';
import { Fault,transaction } from './db';
export type Strategy='pessimistic'|'optimistic';
export function canonicalSeats(ids:number[]){if(!ids.length||ids.length>8||new Set(ids).size!==ids.length||ids.some(x=>!Number.isSafeInteger(x)||x<1))throw new Fault(400,'INVALID_SEATS');return [...ids].sort((a,b)=>a-b)}
async function once<T>(c:pg.PoolClient,user:string,operation:string,key:string,payload:unknown,fn:()=>Promise<T>):Promise<T>{
 if(!/^[A-Za-z0-9_-]{8,100}$/.test(key))throw new Fault(400,'IDEMPOTENCY_KEY_REQUIRED');
 const hash=createHash('sha256').update(JSON.stringify(payload)).digest('hex');
 const args=[user,operation,key];
 const ins=await c.query('INSERT INTO idempotency(user_id,operation,key,fingerprint) VALUES($1,$2,$3,$4) ON CONFLICT DO NOTHING RETURNING key',[...args,hash]);
 if(!ins.rowCount){const {rows:[r]}=await c.query('SELECT fingerprint,response FROM idempotency WHERE user_id=$1 AND operation=$2 AND key=$3',args);if(r.fingerprint!==hash)throw new Fault(409,'KEY_REUSED');return r.response as T}
 const result=await fn();await c.query('UPDATE idempotency SET response=$4 WHERE user_id=$1 AND operation=$2 AND key=$3',[...args,JSON.stringify(result)]);return result
}
export async function reserve(user:string,event:number,ids:number[],key:string,strategy:Strategy='pessimistic',ttl=120){
 const seats=canonicalSeats(ids);
 return transaction(c=>once(c,user,'reserve',key,{event,seats,strategy},async()=>{
  const {rows:[ev]}=await c.query('SELECT price_cents FROM events WHERE id=$1 AND starts_at>clock_timestamp()',[event]);if(!ev)throw new Fault(404,'EVENT_NOT_FOUND');
  const snapshot=await c.query("SELECT seat_id,version,state, expires_at<=clock_timestamp() AS expired FROM inventory WHERE event_id=$1 AND seat_id=ANY($2::int[]) ORDER BY seat_id"+(strategy==='pessimistic'?' FOR UPDATE':''),[event,seats]);
  if(snapshot.rowCount!==seats.length)throw new Fault(404,'SEAT_NOT_FOUND');
  if(snapshot.rows.some(r=>r.state!=='available'&&!(r.state==='held'&&r.expired)))throw new Fault(409,'SEAT_UNAVAILABLE');
  const id=randomUUID();const {rows:[b]}=await c.query("INSERT INTO bookings(id,user_id,event_id,status,expires_at) VALUES($1,$2,$3,'held',clock_timestamp()+$4*interval '1 second') RETURNING expires_at",[id,user,event,ttl]);
  for(const r of snapshot.rows){
   const update=await c.query("UPDATE inventory SET booking_id=$3,state='held',expires_at=$4,version=version+1 WHERE event_id=$1 AND seat_id=$2 AND version=$5 AND (state='available' OR (state='held' AND expires_at<=clock_timestamp()))",[event,r.seat_id,id,b.expires_at,r.version]);
   if(update.rowCount!==1)throw new Fault(409,'SEAT_CONFLICT');
   await c.query('INSERT INTO booking_seats VALUES($1,$2,$3,$4)',[id,event,r.seat_id,ev.price_cents]);
  }
  return {id,eventId:event,seats,status:'held',expiresAt:b.expires_at,totalCents:ev.price_cents*seats.length}
 }));
}
export async function transition(user:string,id:string,key:string,action:'confirm'|'cancel'){
 return transaction(c=>once(c,user,action,key,{id},async()=>{
  const {rows:[b]}=await c.query('SELECT * FROM bookings WHERE id=$1 AND user_id=$2 FOR UPDATE',[id,user]);if(!b)throw new Fault(404,'BOOKING_NOT_FOUND');
  if(action==='cancel'&&b.status==='cancelled')return {id,status:'cancelled'};
  if(action==='confirm'&&b.status==='confirmed')return {id,status:'confirmed'};
  if(b.status==='cancelled')throw new Fault(409,'BOOKING_CANCELLED');
  const inventory=await c.query('SELECT i.seat_id FROM inventory i JOIN booking_seats s ON s.event_id=i.event_id AND s.seat_id=i.seat_id WHERE s.booking_id=$1 ORDER BY i.seat_id FOR UPDATE OF i',[id]);
  if(action==='confirm'){
   const updated=await c.query("UPDATE inventory SET state='confirmed',expires_at=NULL,version=version+1 WHERE booking_id=$1 AND state='held' AND expires_at>clock_timestamp()",[id]);
   if(!inventory.rowCount||updated.rowCount!==inventory.rowCount)throw new Fault(409,'HOLD_EXPIRED');
  }else await c.query("UPDATE inventory SET booking_id=NULL,state='available',expires_at=NULL,version=version+1 WHERE booking_id=$1",[id]);
  const status=action==='confirm'?'confirmed':'cancelled';await c.query('UPDATE bookings SET status=$2 WHERE id=$1',[id,status]);return {id,status};
 }));
}
