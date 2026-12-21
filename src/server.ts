import {createApp} from './app';
import {migrate,pool} from './db';
await migrate();const server=createApp().listen(Number(process.env.PORT||3000),process.env.HOST||'127.0.0.1',()=>console.log('Booking server ready'));
for(const signal of ['SIGINT','SIGTERM'] as const)process.on(signal,()=>server.close(()=>void pool.end().then(()=>process.exit(0))));
