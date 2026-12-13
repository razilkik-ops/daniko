import {z} from 'zod';
import {digest,number,limit,text,phone,code,email,validate,fail} from './lib.js';
import {contactOf,current,verify,rewards} from './buyers.js';
import {readCatalog} from './catalog.js';
import {notify} from './telegram.js';

const items=z.array(z.object({id:text(48),qty:z.int().min(1).max(99),weight:z.int().positive()})).min(1).max(25);
const order=z.object({id:z.uuid(),items,total:z.int().nonnegative()});
const quick=order.extend({quick:z.literal(true),contact:z.object({phone}),code}).strict();
const detailed=order.extend({
 quick:z.literal(false).optional(),registered:z.boolean().default(false),
 contact:z.object({name:text(80),email,phone:text(30).regex(/^[+0-9 ()-]+$/).refine(v=>/^\d{7,15}$/.test(v.replace(/\D/g,'')))}),
 delivery:z.enum(['courier','post','pickup']),payment:z.enum(['card','transfer']),
 address:z.string().trim().max(240).default(''),zip:z.string().default('')
});
export function calculate(products,cart,rate){
 const seen=new Set();
 const lines=cart.map(({id,qty,weight})=>{
  const product=products.find(p=>p.enabled&&p.id===id);
  if(!product?.weights.includes(weight)||seen.has(id+':'+weight))fail(409,'Проверьте товары и вес в корзине.');
  seen.add(id+':'+weight);
  return {id,name:product.name,unit:Math.round(product.price*weight/1000),qty,weight};
 });
 const subtotal=lines.reduce((v,i)=>v+i.qty*i.unit,0);
 if(subtotal>=40000)rate=10;
 const discount=Math.round(subtotal*rate/100);
 return {items:lines,subtotal,discount,rate,total:subtotal-discount};
}
async function prepare(db,req,body){
 const buyer=body.registered?await current(db,req):null;
 if(body.registered&&buyer?.phone!==body.contact.phone)fail(401,'Войдите в личный кабинет ещё раз.');
 const {products}=await readCatalog(db);
 const bill=calculate(products,body.items,buyer?(await rewards(db,buyer.id)).rate:0);
 if(bill.total!==body.total)fail(409,'Цена или скидка изменилась. Обновите страницу и проверьте корзину.');
 const delivery=body.quick?'agree':body.delivery;
 const payment=body.quick?'agree':body.payment;
 const address=['courier','post'].includes(delivery)?validate(text(240),body.address,'Укажите адрес.'):'';
 const zip=delivery==='post'?validate(z.string().regex(/^\d{6}$/),body.zip,'Укажите индекс из шести цифр.'):'';
 if(body.quick)await verify(db,req,body.contact.phone,'quick',body.code);
 const contact=buyer?contactOf(buyer):{name:'',email:'',...body.contact};
 const shipping=delivery==='pickup'?'Бесплатно':'При подтверждении';
 return {buyerId:buyer?.id,subtotal:BigInt(bill.subtotal),payload:{...bill,contact,delivery,payment,address,zip,shipping}};
}
export async function accept(db,req,kind){
 const body=validate(kind==='contact'?z.object({id:z.uuid(),email,message:text(1200)}):req.body?.quick?quick:detailed,req.body);
 const {id,code:ignored,...fields}=body;
 const fingerprint=digest(JSON.stringify([kind,fields]));
 const where={id};
 let row=await db.purchase.findUnique({where});
 if(!row){
  await limit(db,'orders:'+req.ip,20,3600);
  const data=kind==='contact'?{payload:fields}:await prepare(db,req,body);
  try{
   row=await db.purchase.create({data:{id,kind,fingerprint,...data}});
  }catch(e){
   if(e.code!=='P2002')throw e;
   row=await db.purchase.findUniqueOrThrow({where});
  }
 }
 if(row.fingerprint!==fingerprint)fail(409,'Данные заявки изменились. Отправьте ещё раз.');
 if(row.telegram==='pending')await notify(db,row,false).catch(()=>{});
 return {id:number(id),accepted:true};
}
export async function listOrders(db,offset){
 const now=new Date(Date.now()-90000);
 await db.purchase.updateMany({where:{telegram:'sending',attemptedAt:{lt:now}},data:{telegram:'unknown'}});
 const rows=await db.purchase.findMany({skip:Math.min(Math.max(0,parseInt(offset)||0),100000),take:51,orderBy:{createdAt:'desc'}});
 return {hasMore:rows.length>50,orders:rows.slice(0,50).map(({id,kind,createdAt,paid,telegram,payload})=>
  ({id,kind,created:createdAt,number:number(id),paid,telegram,payload}))};
}
