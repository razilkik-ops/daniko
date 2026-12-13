import {readFileSync,readdirSync} from 'node:fs';
import {randomBytes} from 'node:crypto';
import sharp from 'sharp';
import {z} from 'zod';
import {fail,validate,text} from './lib.js';

const defaults=JSON.parse(readFileSync(new URL('../catalog.json',import.meta.url)));
const photos=new Set(readdirSync(new URL('../public/assets/',import.meta.url)).filter(s=>s.endsWith('.webp')));
const photo=z.string().refine(v=>photos.has(v)||/^media:[a-f0-9]{32}$/.test(v));
const product=z.object({
 id:z.string().regex(/^[a-z0-9][a-z0-9-]{0,47}$/),name:text(35),note:text(110),card:text(100),desc:text(2500),
 price:z.int().min(1).max(9999999),roast:z.int().min(1).max(5),roastName:text(36),
 weights:z.array(z.int().min(50).max(5000)).min(1).max(8).transform(v=>[...new Set(v)].sort((a,b)=>a-b)),
 photos:z.array(photo).min(1).max(6),blend:z.array(text(45)).max(6),
 taste:z.array(z.tuple([z.enum(['bean','chocolate','nut','flower','fruit']),text(36)])).max(6),
 theme:z.enum(['oro','classic','strong']),enabled:z.boolean()
});
const slide=z.object({
 eyebrow:z.string().max(72),title:text(74),description:z.string().max(220),label:text(36),
 target:z.string().max(55),photo:photo.or(z.literal('')),showCatalogPhotos:z.boolean().default(false),enabled:z.boolean()
});
const spec=z.object({revision:z.int().nonnegative(),products:z.array(product).max(80),slides:z.array(slide).max(20)});
export async function readCatalog(db){
 const row=await db.catalog.findUnique({where:{id:1}});
 return row?{...row.data,revision:row.revision}:{...defaults,revision:0};
}
export async function saveCatalog(db,input){
 const {revision,products,slides}=validate(spec,input,'Проверьте поля товаров, фото и слайдов.');
 if(new Set(products.map(p=>p.id)).size!==products.length)fail(422,'Идентификаторы товаров должны быть уникальны.');
 for(const item of slides){
  if(!products.some(p=>p.enabled&&item.target==='coffee/'+p.id))item.target='catalog';
 }
 const files=[...new Set([...products.flatMap(p=>p.photos),...slides.map(s=>s.photo)].filter(f=>f.startsWith('media:')).map(f=>f.slice(6)))];
 if(files.length && await db.media.count({where:{id:{in:files}}})!==files.length)fail(422,'Загрузите отсутствующие фото ещё раз.');
 const data={products,slides};
 await db.catalog.upsert({where:{id:1},create:{id:1,data:defaults},update:{}});
 const change=await db.catalog.updateMany({where:{id:1,revision},data:{revision:{increment:1},data}});
 if(!change.count)fail(409,'Каталог изменился. Обновите страницу.');
 return {...data,revision:revision+1};
}
export async function upload(db,file){
 if(!file?.buffer)fail(422,'Выберите изображение.');
 let bytes;
 try{
  const img=sharp(file.buffer,{limitInputPixels:24000000});
  if(!['png','jpeg','webp'].includes((await img.metadata()).format))throw Error();
  bytes=await img.rotate().resize(2400,2400,{fit:'inside',withoutEnlargement:true}).webp({quality:91}).toBuffer();
 }catch{fail(422,'Выберите JPG, PNG или WebP до 24 мегапикселей.')}
 const id=randomBytes(16).toString('hex');
 await db.media.create({data:{id,bytes}});
 return {image:'media:'+id};
}
