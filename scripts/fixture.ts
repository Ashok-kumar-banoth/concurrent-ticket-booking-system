import {randomUUID,randomBytes} from 'node:crypto';
import {pool,transaction} from '../src/db';
import {digest} from '../src/auth';
export async function fixture(n=32,count=80){
 return transaction(async c=>{
 const {rows:[v]}=await c.query('INSERT INTO venues(name) VALUES($1) RETURNING id',[randomUUID()]);
 const {rows:[e]}=await c.query("INSERT INTO events(venue_id,name,starts_at,price_cents) VALUES($1,'Sample show',clock_timestamp()+interval '1 day',75000) RETURNING id",[v.id]);
 const {rows:seats}=await c.query("INSERT INTO seats(venue_id,label) SELECT $1,'S'||i FROM generate_series(1,$2::int) i RETURNING id",[v.id,count]);
 await c.query('INSERT INTO inventory(event_id,venue_id,seat_id) SELECT $1,venue_id,id FROM seats WHERE venue_id=$2',[e.id,v.id]);
 const users=[];for(let i=0;i<n;i++){const id=randomUUID(),token=randomBytes(32).toString('hex');await c.query("INSERT INTO users VALUES($1,$2,'fixture','customer')",[id,id+'@example.test']);await c.query("INSERT INTO sessions VALUES($1,$2,clock_timestamp()+interval '1 day')",[digest(token),id]);users.push({id,token})}
 return {event:e.id as number,seats:seats.map(s=>s.id as number),users}
 });
}
export async function consistency(event:number){
 const {rows:[r]}=await pool.query(`SELECT
 (SELECT count(*)::int FROM inventory i LEFT JOIN bookings b ON b.id=i.booking_id WHERE i.event_id=$1 AND i.state='confirmed' AND (b.status IS DISTINCT FROM 'confirmed' OR NOT EXISTS(SELECT 1 FROM booking_seats bs WHERE bs.booking_id=i.booking_id AND bs.seat_id=i.seat_id))) AS invalid_inventory,
 (SELECT count(*)::int FROM booking_seats s JOIN bookings b ON b.id=s.booking_id LEFT JOIN inventory i ON i.event_id=s.event_id AND i.seat_id=s.seat_id WHERE s.event_id=$1 AND b.status='confirmed' AND (i.booking_id IS DISTINCT FROM b.id OR i.state IS DISTINCT FROM 'confirmed')) AS invalid_history,
 (SELECT count(*)::int FROM (SELECT s.seat_id FROM booking_seats s JOIN bookings b ON b.id=s.booking_id WHERE s.event_id=$1 AND b.status='confirmed' GROUP BY s.seat_id HAVING count(*)>1) d) AS duplicate_confirmed,
 (SELECT count(*)::int FROM inventory WHERE event_id=$1 AND state='confirmed') AS confirmed`,[event]);return r
}
