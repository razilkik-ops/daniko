import 'dotenv/config';
import {PrismaClient} from '@prisma/client';
import {PrismaPg} from '@prisma/adapter-pg';

if(!process.env.DATABASE_URL)throw Error('DATABASE_URL не задан.');
export const db=new PrismaClient({adapter:new PrismaPg({connectionString:process.env.DATABASE_URL,max:5,connectionTimeoutMillis:10000})});
