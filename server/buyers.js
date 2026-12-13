import {randomInt} from 'node:crypto';
import {z} from 'zod';
import {digest,random,equal,text,email,phone,code,fail,validate,cookie,options,limit,session,login,number} from './lib.js';

const purposes=z.enum(['register','signin','quick']);
const registration=z.object({name:text(80),email});
const buyerForm=z.discriminatedUnion('type',[
 registration.extend({type:z.literal('person')}),
 registration.extend({type:z.literal('business'),company:text(160),legalAddress:text(240),unp:z.string().regex(/^\d{9}$/)})
]);

export async function sendSms({phone,purpose,code},fetchImpl=fetch){
 const token=process.env.SMS_BY_TOKEN;
 const alpha=process.env.SMS_BY_ALPHANAME_ID;
 if(!token)fail(503,'SMS ещё не подключены. Оформить заказ можно через «Заполнить данные».');
 const action={quick:'заказ',register:'регистрация',signin:'вход'}[purpose];
 const params=new URLSearchParams({token,phone:phone.slice(1),message:'DANIKO, '+action+'. Код '+code+'. Никому не сообщайте код.'});
 if(alpha)params.set('alphaname_id',alpha);
 let accepted=false;
 try{
  const response=await fetchImpl('https://app.sms.by/api/v1/sendQuickSMS',{
   method:'POST',body:params,redirect:'error',signal:AbortSignal.timeout(8000)
  });
  const result=await response.json();
  accepted=response.ok && !result.error && Number(result.sms_id)>0;
 }catch{}
 if(!accepted)fail(503,'Не удалось отправить SMS. Повторите позже.');
}

export async function issueCode(db,req,res,send){
 const input=validate(z.object({phone,purpose:purposes}),req.body);
 await limit(db,'sms-ip:'+req.ip,12,3600);
 await limit(db,'sms-minute:'+input.phone,1,60);
 await limit(db,'sms-hour:'+input.phone,5,3600);
 await limit(db,'sms-all',Number(process.env.SMS_HOURLY_LIMIT)||100,3600);
 const token=random(),code=String(randomInt(100000,1000000));
 const previous=cookie(req,'dk_sms');
 await send({...input,code});
 await db.$transaction([
  db.challenge.deleteMany({where:{digest:digest(previous)}}),
  db.challenge.create({data:{...input,digest:digest(token),codeHash:digest(token+code),expiresAt:new Date(Date.now()+300000)}})
 ]);
 res.cookie('dk_sms',token,{...options,maxAge:300000});
 return {ok:true};
}

export async function verify(db,req,phone,purpose,code){
 const token=cookie(req,'dk_sms');
 if(!token)fail(422,'Запросите новый код из SMS.');
 const where={digest:digest(token),expiresAt:{gt:new Date()},attempts:{gt:0}};
 const valid=await db.$transaction(async tx=>{
  const [entry]=await tx.challenge.updateManyAndReturn({where,data:{attempts:{decrement:1}}});
  if(!entry||entry.phone!==phone||entry.purpose!==purpose||!equal(entry.codeHash,digest(token+code)))return false;
  await tx.challenge.delete({where:{digest:entry.digest}});
  return true;
 });
 if(!valid)fail(422,'Неверный или просроченный код. Проверьте номер и SMS.');
}

export async function rewards(db,buyerId){
 const stats=await db.purchase.aggregate({where:{buyerId,paid:true,kind:'order'},_sum:{subtotal:true},_max:{subtotal:true}});
 const spent=Number(stats._sum.subtotal);
 return {spent,rate:Number(stats._max.subtotal)>=40000?10:Math.min(10,Math.floor(spent/5000))};
}
export function contactOf({id,createdAt,...profile}){
 return Object.fromEntries(Object.entries(profile).filter(([,v])=>v!==null));
}
export async function profile(db,buyer){
 const purchases=await db.purchase.findMany({where:{buyerId:buyer.id,kind:'order'},orderBy:{createdAt:'desc'},take:20,select:{id:true,createdAt:true,paid:true,payload:true}});
 const orders=purchases.map(({id,createdAt,paid,payload})=>({id:number(id),createdAt,paid,total:payload.total,items:payload.items}));
 return {...contactOf(buyer),...await rewards(db,buyer.id),orders};
}
export async function current(db,req){
 const auth=await session(db,req);
 return auth?.buyerId?db.buyer.findUnique({where:{id:auth.buyerId}}):null;
}
export async function authenticate(db,req,res){
 const input=validate(z.object({phone,code,purpose:z.enum(['register','signin'])}),req.body);
 const data=input.purpose==='register'?validate(buyerForm,req.body,'Проверьте данные для регистрации и УНП организации.'):null;
 await verify(db,req,input.phone,input.purpose,input.code);
 let buyer;
 if(data){
  try{buyer=await db.buyer.create({data:{...data,phone:input.phone}})}
  catch(e){if(e.code==='P2002')fail(409,'Этот номер уже зарегистрирован. Выберите «Вход».');throw e}
 }else{
  buyer=await db.buyer.findUnique({where:{phone:input.phone}});
  if(!buyer)fail(404,'Профиль не найден. Зарегистрируйтесь.');
 }
 await login(db,req,res,buyer.id);
 return {buyer:await profile(db,buyer)};
}
