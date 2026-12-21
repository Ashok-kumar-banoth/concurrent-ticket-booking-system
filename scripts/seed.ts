import {pool,migrate,transaction} from '../src/db';
import {register} from '../src/auth';
await migrate();
if(process.env.ADMIN_PASSWORD){if(process.env.ADMIN_PASSWORD.length<12)throw Error('ADMIN_PASSWORD must be at least 12 chars'); const r=await pool.query("SELECT id FROM users WHERE email='admin@example.test'");if(!r.rowCount)await register('admin@example.test',process.env.ADMIN_PASSWORD,'admin')}
await transaction(async c=>{const exists=await c.query("SELECT id FROM venues WHERE name='Aurora Hall'");if(exists.rowCount)return;const {rows:[v]}=await c.query("INSERT INTO venues(name) VALUES('Aurora Hall') RETURNING id");await c.query("INSERT INTO seats(venue_id,label) SELECT $1,chr(65+r)||col FROM generate_series(0,7) r CROSS JOIN generate_series(1,10) col",[v.id]);for(const name of ['Indie Night Live','Theatre Under Lights','Acoustic Sessions']){const {rows:[e]}=await c.query("INSERT INTO events(venue_id,name,starts_at,price_cents) VALUES($1,$2,clock_timestamp()+interval '7 days',75000) RETURNING id",[v.id,name]);await c.query('INSERT INTO inventory(event_id,venue_id,seat_id) SELECT $1,venue_id,id FROM seats WHERE venue_id=$2',[e.id,v.id])}});
await pool.end();
