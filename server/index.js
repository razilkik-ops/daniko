import {db} from './db.js';
import {createApp} from './app.js';
await db.$connect();
const port=Number(process.env.PORT||3000);
const server=createApp(db).listen(port,process.env.RENDER?'0.0.0.0':'127.0.0.1',()=>console.log('DANIKO запущен, порт',port));
async function cleanup(){
 const where={expiresAt:{lte:new Date()}};
 await db.$transaction([db.challenge.deleteMany({where}),db.session.deleteMany({where}),db.throttle.deleteMany({where})]).catch(()=>console.warn('Не удалось очистить истёкшие сессии.'));
}
cleanup();
setInterval(cleanup,600000).unref();
for(const signal of ['SIGINT','SIGTERM'])process.once(signal,()=>server.close(async()=>{await db.$disconnect();process.exit(0)}));
