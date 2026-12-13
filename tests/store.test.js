import test from 'node:test';
import assert from 'node:assert/strict';
import {randomBytes} from 'node:crypto';
process.env.APP_SECRET=randomBytes(32).toString('hex');
const {calculate}=await import('../server/orders.js');
const {sendSms,rewards}=await import('../server/buyers.js');
const {createApp}=await import('../server/app.js');
const coffee=(price,rate=0)=>calculate([{id:'oro',enabled:true,price,name:'Oro',weights:[1000]}],[{id:'oro',qty:1,weight:1000}],rate);

test('Скидка за одну покупку и округление в копейках',()=>{
 assert.equal(coffee(39999).rate,0);
 assert.equal(coffee(40000,2).total,36000);
 assert.equal(coffee(45000,10).total,40500);
 assert.equal(coffee(1875,2).discount,38);
 assert.throws(()=>calculate([], [{id:'oro',qty:1,weight:1000}],0));
});
test('Накопления за весь срок и верхний предел',async()=>{
 for(const [spent,biggest,rate] of [[11000,6000,2],[40000,40000,10],[4999,4999,0],[65000,15000,10]]){
  const db={purchase:{aggregate:async q=>{
   assert.deepEqual(q.where,{buyerId:'owner',paid:true,kind:'order'});
   return {_sum:{subtotal:BigInt(spent)},_max:{subtotal:BigInt(biggest)}};
  }}};
  assert.deepEqual(await rewards(db,'owner'),{spent,rate});
 }
});
test('SMS.by без отправки реальных сообщений',async()=>{
 process.env.SMS_BY_TOKEN='test-token';
 process.env.SMS_BY_ALPHANAME_ID='10';
 const data={phone:'+375000000000',purpose:'register',code:'123456'};
 let recorded;
 await sendSms(data,async (url,options)=>{
  recorded={url,method:options.method,params:Object.fromEntries(options.body)};
  return Response.json({sms_id:17});
 });
 assert.equal(recorded.method,'POST');
 assert.equal(recorded.url,'https://app.sms.by/api/v1/sendQuickSMS');
 assert.equal(recorded.params.phone,'375000000000');
 assert.equal(recorded.params.alphaname_id,'10');
 assert.equal(recorded.params.token,'test-token');
 assert.match(recorded.params.message,/123456/);
 await assert.rejects(sendSms(data,async()=>Response.json({error:'error'})),{http:503});
 delete process.env.SMS_BY_TOKEN;
 await assert.rejects(sendSms(data),{http:503});
});
test('Общий макет, закрытые файлы и вход в админку',async t=>{
 const app=createApp({});
 const server=app.listen(0,'127.0.0.1');
 t.after(()=>server.close());
 await new Promise(resolve=>server.once('listening',resolve));
 const origin='http://127.0.0.1:'+server.address().port;
 const [home,admin]=await Promise.all(['/','/admin.html'].map(async path=>(await fetch(origin+path)).text()));
 for(const tag of ['header','footer']){
  const re=new RegExp('<'+tag+'[\\s\\S]*?</'+tag+'>','g');
  assert.equal(home.match(re)?.length,1);
  assert.deepEqual(admin.match(re),home.match(re));
 }
 for(const path of ['/.env','/server/db.js','/prisma/schema.prisma','/catalog.json'])assert.equal((await fetch(origin+path)).status,404);
 assert.equal((await fetch(origin+'/api?action=admin')).status,401);
});
