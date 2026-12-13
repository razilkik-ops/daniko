import 'dotenv/config';
import {createHmac,randomBytes,timingSafeEqual} from 'node:crypto';
import {z} from 'zod';

const secret=process.env.APP_SECRET;
if(!secret || secret.length<32) throw Error('Укажите APP_SECRET длиной не менее 32 символов.');
export const digest=value=>createHmac('sha256',secret).update(value).digest('hex');
export const random=()=>randomBytes(32).toString('hex');
export const equal=(a,b)=>timingSafeEqual(Buffer.from(digest(a)),Buffer.from(digest(b)));
export const number=id=>'DK-'+id.replaceAll('-','').slice(0,12).toUpperCase();
export const text=max=>z.string().trim().min(1).max(max).regex(/^[^\x00-\x08\x0b\x0c\x0e-\x1f]*$/);
export const email=text(160).pipe(z.email());
export const phone=z.string().regex(/^\+375\d{9}$/);
export const code=z.string().regex(/^\d{6}$/);
export const fail=(status,message)=>{throw Object.assign(new Error(message),{http:status})};
export const validate=(schema,input,message='Проверьте заполненные поля.')=>{
 const result=schema.safeParse(input);
 if(!result.success)fail(422,message);
 return result.data;
};
export function cookie(req,key){
 const value=(req.headers.cookie||'').split(/;\s*/).find(item=>item.startsWith(key+'='))?.slice(key.length+1);
 return value&&/^[a-f0-9]{64}$/.test(value)?value:'';
}
export const options={httpOnly:true,sameSite:'strict',secure:process.env.NODE_ENV==='production',path:'/'};
export async function limit(db,key,max,seconds){
 const now=Date.now(),period=seconds*1000;
 const row=await db.throttle.upsert({
  where:{key:digest(key+'|'+Math.floor(now/period))},
  create:{key:digest(key+'|'+Math.floor(now/period)),hits:1,expiresAt:new Date(now+period)},
  update:{hits:{increment:1}}
 });
 if(row.hits>max)fail(429,'Слишком много попыток. Попробуйте позже.');
}
export async function session(db,req,admin=false){
 const token=cookie(req,admin?'dk_admin':'dk_buyer');
 if(!token)return null;
 return db.session.findFirst({where:{digest:digest(token),admin,expiresAt:{gt:new Date()}}});
}
export async function logout(db,req,res,admin=false){
 const key=admin?'dk_admin':'dk_buyer';
 await db.session.deleteMany({where:{digest:digest(cookie(req,key)),admin}});
 res.clearCookie(key,options);
}
export async function login(db,req,res,buyerId){
 const admin=!buyerId;
 await logout(db,req,res,admin);
 const token=random(),maxAge=8*3600000;
 const row=await db.session.create({data:{digest:digest(token),admin,buyerId,expiresAt:new Date(Date.now()+maxAge)}});
 res.cookie(admin?'dk_admin':'dk_buyer',token,{...options,maxAge});
 return row;
}
