import { randomBytes,randomUUID,scrypt,timingSafeEqual,createHash } from 'node:crypto';
import { promisify } from 'node:util';
import {pool,Fault} from './db';
const derive=promisify(scrypt);
export async function passwordHash(password:string){const salt=randomBytes(16).toString('hex');return salt+':'+(await derive(password,salt,64) as Buffer).toString('hex')}
export async function verifyPassword(password:string,hash:string){const [salt,stored]=hash.split(':');if(!salt||!stored||stored.length!==128)return false;return timingSafeEqual(await derive(password,salt,64) as Buffer,Buffer.from(stored,'hex'))}
export const digest=(token:string)=>createHash('sha256').update(token).digest('hex');
export async function register(email:string,password:string,role='customer'){const id=randomUUID();await pool.query('INSERT INTO users VALUES($1,$2,$3,$4)',[id,email.toLowerCase(),await passwordHash(password),role]);return id}
export async function login(email:string,password:string){const {rows:[u]}=await pool.query('SELECT * FROM users WHERE email=$1',[email.toLowerCase()]);const ok=await verifyPassword(password,u?.password_hash||'00000000000000000000000000000000:'+ '00'.repeat(64));if(!u||!ok)throw new Fault(401,'INVALID_CREDENTIALS');const token=randomBytes(32).toString('hex');await pool.query("INSERT INTO sessions VALUES($1,$2,clock_timestamp()+interval '8 hours')",[digest(token),u.id]);return {token,role:u.role}}
export async function authenticate(header?:string){const token=header?.match(/^Bearer ([a-f0-9]{64})$/)?.[1];if(!token)throw new Fault(401,'AUTH_REQUIRED');const {rows:[u]}=await pool.query('SELECT u.id,u.role FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.token_hash=$1 AND s.expires_at>clock_timestamp()',[digest(token)]);if(!u)throw new Fault(401,'AUTH_REQUIRED');return {...u,tokenHash:digest(token)} as {id:string,role:string,tokenHash:string}}
