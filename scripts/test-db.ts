import EmbeddedPostgres from 'embedded-postgres';
import {mkdtemp,rm,appendFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createServer} from 'node:net';
export async function testDatabase(){
 if(process.env.TEST_DATABASE_URL){
   process.env.DATABASE_URL=process.env.TEST_DATABASE_URL;
   return async()=>{};
 }
 const temp=await mkdtemp(join(tmpdir(),'seatline-'));
 const s=createServer();await new Promise<void>(r=>s.listen(0,'127.0.0.1',r));const port=(s.address() as {port:number}).port;await new Promise<void>((r,j)=>s.close(e=>e?j(e):r()));
 const instance=new EmbeddedPostgres({databaseDir:join(temp,'db'),user:'booking',password:'booking',port,persistent:false,autoRehydrateSymlinks:true,onLog:process.env.DEBUG_POSTGRES?console.log:()=>{},onError:console.error});
 await instance.initialise();if(process.platform!=='win32')await appendFile(join(temp,'db','postgresql.conf'),"\nunix_socket_directories = ''\n");await instance.start();await instance.createDatabase('booking');
 process.env.DATABASE_URL='postgres://booking:booking@127.0.0.1:'+port+'/booking';
 return async()=>{await instance.stop();await rm(temp,{recursive:true,force:true})};
}
