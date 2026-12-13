import {createCipheriv,createDecipheriv,randomBytes} from 'node:crypto';
import {digest,fail,number} from './lib.js';

const key=Buffer.from(digest('telegram-config'),'hex');
const valid=token=>/^\d{6,16}:[A-Za-z0-9_-]{20,100}$/.test(token);
function encrypt(value){
 const iv=randomBytes(12);
 const cipher=createCipheriv('aes-256-gcm',key,iv);
 const data=Buffer.concat([cipher.update(JSON.stringify(value)),cipher.final()]);
 return Buffer.concat([iv,cipher.getAuthTag(),data]).toString('base64');
}
async function config(db){
 const row=await db.setting.findUnique({where:{key:'telegram'}});
 if(!row)return {token:'',group:'',username:''};
 const bytes=Buffer.from(row.value,'base64');
 const cipher=createDecipheriv('aes-256-gcm',key,bytes.subarray(0,12));
 cipher.setAuthTag(bytes.subarray(12,28));
 return JSON.parse(Buffer.concat([cipher.update(bytes.subarray(28)),cipher.final()]).toString());
}
async function call(token,method,data={}){
 if(!valid(token))fail(422,'Проверьте токен Telegram.');
 let result;
 try{
  const response=await fetch('https://api.telegram.org/bot'+token+'/'+method,{
   method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data),signal:AbortSignal.timeout(6000),redirect:'error'
  });
  result=await response.json();
 }catch{fail(503,'Telegram недоступен. Проверьте отправку в группе.')}
 if(!result.ok)fail(422,'Проверьте бота и права в группе.');
 return result.result;
}
const money=n=>(n/100).toFixed(2)+' BYN';
function message({payload:p,id,kind}){
 if(kind==='contact')return ['DANIKO · обращение '+number(id),p.email,p.message].join('\n');
 const c=p.contact;
 const shipment={courier:'Курьер',post:'Почта',pickup:'Самовывоз',agree:'Согласовать доставку'};
 const payment={card:'Карта',transfer:'Перевод',agree:'Согласовать безналичную оплату'};
 return ['DANIKO · заказ '+number(id),c.phone,c.name,c.email,c.company,c.unp&&'УНП '+c.unp,c.legalAddress,
  ...p.items.map(i=>i.name+' · '+i.weight+' г × '+i.qty+' · '+money(i.unit*i.qty)),
  p.discount&&'Скидка '+p.rate+'% · −'+money(p.discount),'За кофе '+money(p.total),
  shipment[p.delivery]+' · '+p.shipping,payment[p.payment],p.zip,p.address
 ].filter(Boolean).join('\n');
}
export async function notify(db,row,retry){
 const {token,group}=await config(db);
 if(!token||!group)return 'pending';
 const allowed=retry?['pending','failed','unknown']:['pending'];
 const lock=await db.purchase.updateMany({where:{id:row.id,telegram:{in:allowed}},data:{telegram:'sending',attemptedAt:new Date()}});
 if(!lock.count)return (await db.purchase.findUniqueOrThrow({where:{id:row.id}})).telegram;
 let telegram='sent';
 try{await call(token,'sendMessage',{chat_id:group,text:message(row),link_preview_options:{is_disabled:true}})}
 catch(e){telegram=e.http===422?'failed':'unknown'}
 await db.purchase.update({where:{id:row.id},data:{telegram}});
 return telegram;
}
export async function configure(db,action,req){
 const saved=await config(db);
 if(req.method==='GET')return {configured:!!saved.token,group:saved.group,username:saved.username};
 const token=String(req.body.token||saved.token);
 if(action==='telegram-test'){
  await call(saved.token,'sendMessage',{chat_id:saved.group,text:'DANIKO · проверка уведомлений'});
  return {ok:true};
 }
 if(action==='telegram-groups'){
  const updates=await call(token,'getUpdates',{limit:100});
  const groups=new Map();
  for(const entry of updates){
   const chat=entry.message?.chat||entry.my_chat_member?.chat;
   if(chat&&['group','supergroup'].includes(chat.type)&&!chat.username)
    groups.set(chat.id,{id:String(chat.id),title:chat.title});
  }
  return {groups:[...groups.values()]};
 }
 const group=String(req.body.group);
 if(!/^-\d{4,20}$/.test(group))fail(422,'Укажите ID закрытой группы.');
 const [bot,chat]=await Promise.all([call(token,'getMe'),call(token,'getChat',{chat_id:group})]);
 if(!['group','supergroup'].includes(chat.type)||chat.username||chat.active_usernames?.length)fail(422,'Выберите закрытую группу.');
 const member=await call(token,'getChatMember',{chat_id:group,user_id:bot.id});
 if(!['administrator','creator','member'].includes(member.status))fail(422,'Добавьте бота в группу.');
 const value=encrypt({token,group,username:bot.username});
 await db.setting.upsert({where:{key:'telegram'},create:{key:'telegram',value},update:{value}});
 return {ok:true};
}
