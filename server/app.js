import express from 'express';
import {fileURLToPath} from 'node:url';
import {readFileSync,readdirSync} from 'node:fs';
import {z} from 'zod';
import helmet from 'helmet';
import multer from 'multer';
import bcrypt from 'bcryptjs';
import {digest,equal,fail,validate,limit,session,login,logout} from './lib.js';
import {sendSms,issueCode,authenticate,current,profile} from './buyers.js';
import {readCatalog,saveCatalog,upload} from './catalog.js';
import {accept,listOrders} from './orders.js';
import {configure,notify} from './telegram.js';

const root=fileURLToPath(new URL('../',import.meta.url));
const icons=Object.fromEntries(readdirSync(root+'views/icons').filter(n=>n.endsWith('.svg')).map(n=>[n.slice(0,-4),readFileSync(root+'views/icons/'+n,'utf8')]));
const image=multer({limits:{fileSize:8*1024*1024,files:1,fields:0}}).single('image');
const csrf=user=>digest('csrf:'+user.digest);
const prod=process.env.NODE_ENV==='production';
export function createApp(db,send=sendSms){
 const app=express();
 const adminHash=process.env.ADMIN_PASSWORD_HASH || (process.env.ADMIN_PASSWORD?.length>=14
  ? bcrypt.hashSync(process.env.ADMIN_PASSWORD,12) : null);
 app.set('view engine','ejs');
 app.set('views',root+'views');
 if(process.env.RENDER)app.set('trust proxy',1);
 app.disable('x-powered-by');
 app.use(helmet({contentSecurityPolicy:{directives:{'upgrade-insecure-requests':prod?[]:null,'form-action':["'self'"],'frame-ancestors':["'none'"]}}}));
 app.get(['/','/index.html','/admin.html','/admin'],(req,res)=>res.render('layout',{icons,admin:req.path.startsWith('/admin')}));
 app.get('/icons.js',(req,res)=>res.type('js').send('const icons='+JSON.stringify(icons)+';function icon(name){return icons[name]||""}'));
 app.use(express.static(root+'public',{index:false}));
 app.get('/healthz',async(req,res)=>{await db.catalog.count();res.json({ok:true})});
 app.use('/api',express.json({limit:'1mb'}),async(req,res,next)=>{
  res.set('Cache-Control','private, no-store');
  const action=req.query.action;
  if(req.method!=='GET'){
   if(req.get('sec-fetch-site')==='cross-site')fail(403,'Недопустимый источник.');
   if(req.get('origin')&&req.get('origin')!==req.protocol+'://'+req.get('host'))fail(403,'Недопустимый источник.');
   if(action!=='image'&&(!req.is('application/json')||!req.body))fail(415,'Ожидается JSON.');
  }
  if(req.method==='GET'&&action==='store'){
   const [data,buyer]=await Promise.all([readCatalog(db),current(db,req)]);
   return res.json({products:data.products.filter(p=>p.enabled),slides:data.slides.filter(s=>s.enabled),
    buyer:buyer?await profile(db,buyer):null,offer:process.env.OFFER_TEXT||'',smsReady:!!process.env.SMS_BY_TOKEN||send!==sendSms});
  }
  if(req.method==='GET'&&action==='image'){
   const id=validate(z.string().regex(/^[a-f0-9]{32}$/),req.query.id);
   const item=await db.media.findUnique({where:{id}});
   if(!item)fail(404,'Фото не найдено.');
   return res.set('Cache-Control','public, max-age=31536000, immutable').type('webp').send(Buffer.from(item.bytes));
  }
  if(req.method==='POST'){
   switch(action){
    case 'sms':return res.json(await issueCode(db,req,res,send));
    case 'buyer':return res.json(await authenticate(db,req,res));
    case 'signout':await logout(db,req,res);return res.json({ok:true});
    case 'order':case 'contact':return res.status(201).json(await accept(db,req,action));
    case 'login':{
     const hash=adminHash;
     if(!hash)fail(503,'Администратор ещё не настроен.');
     await limit(db,'admin:'+req.ip,10,900);
     const password=validate(z.string().min(1).max(160),req.body.password);
     if(!await bcrypt.compare(password,hash))fail(401,'Неверный пароль.');
     return res.json({csrf:csrf(await login(db,req,res))});
    }
   }
  }
  const admin=await session(db,req,true);
  if(!admin)fail(401,'Войдите в админ-панель.');
  if(req.method!=='GET'&&!equal(csrf(admin),req.get('X-CSRF-Token')||''))fail(403,'Обновите страницу.');
  switch(req.method+'/'+action){
   case 'GET/admin':return res.json({...await readCatalog(db),csrf:csrf(admin)});
   case 'PUT/admin':return res.json({...await saveCatalog(db,req.body),csrf:csrf(admin)});
   case 'POST/image':
    await new Promise((ok,reject)=>image(req,res,e=>e?reject(e):ok()));
    return res.json(await upload(db,req.file));
   case 'GET/orders':return res.json(await listOrders(db,req.query.offset));
   case 'POST/paid':{
    const {id,paid}=validate(z.object({id:z.uuid(),paid:z.boolean()}),req.body);
    const changed=await db.purchase.updateMany({where:{id,kind:'order'},data:{paid}});
    if(!changed.count)fail(404,'Заказ не найден.');
    return res.json({paid});
   }
   case 'POST/retry':{
    const row=await db.purchase.findUnique({where:{id:validate(z.uuid(),req.body.id)}});
    if(!row)fail(404,'Заявка не найдена.');
    return res.json({status:await notify(db,row,true)});
   }
   case 'GET/telegram':case 'POST/telegram':case 'POST/telegram-groups':case 'POST/telegram-test':
    return res.json(await configure(db,action,req));
   case 'POST/logout':await logout(db,req,res,true);return res.json({ok:true});
   default:next();
  }
 });
 app.use((req,res)=>res.status(404).json({error:'Страница не найдена.'}));
 app.use((e,req,res,next)=>{
  if(e.http)return res.status(e.http).json({error:e.message});
  if(e instanceof multer.MulterError||e.status===413)return res.status(413).json({error:'Проверьте размер файла.'});
  if(e.status===400)return res.status(400).json({error:'Проверьте формат запроса.'});
  console.error('DANIKO',e.name,e.code||'');
  res.status(500).json({error:'Сервис временно недоступен.'});
 });
 return app;
}
