import { neon } from "@neondatabase/serverless";
import { SignJWT, jwtVerify } from "jose";

const json=(data,status=200)=>new Response(JSON.stringify(data),{status,headers:{"content-type":"application/json; charset=utf-8","cache-control":"no-store","access-control-allow-origin":"*","access-control-allow-headers":"content-type,authorization","access-control-allow-methods":"GET,POST,OPTIONS"}});
const fail=(message,status=400)=>json({ok:false,message},status);
const sqlFor=env=>neon(env.DATABASE_URL);
const secretFor=env=>new TextEncoder().encode(env.JWT_SECRET);
async function auth(req,env){const token=(req.headers.get("authorization")||"").replace(/^Bearer\\s+/i,"");if(!token)throw new Error("AUTH_REQUIRED");const {payload}=await jwtVerify(token,secretFor(env));return payload}
async function handle(req,env){
 if(req.method==="OPTIONS")return new Response(null,{status:204,headers:{"access-control-allow-origin":"*","access-control-allow-headers":"content-type,authorization","access-control-allow-methods":"GET,POST,OPTIONS"}});
 const url=new URL(req.url),path=url.pathname,sql=sqlFor(env);
 if(path==="/api/health"&&req.method==="GET")return json({ok:true,app:"KerjaMudah API",database:"configured",environment:env.APP_ENV||"unknown"});
 if(path==="/api/categories"&&req.method==="GET"){const rows=await sql`SELECT id,name,slug FROM service_categories WHERE is_active=true ORDER BY id`;return json({ok:true,data:rows})}
 if(path==="/api/services"&&req.method==="GET"){const q=(url.searchParams.get("q")||"").trim().slice(0,80);const rows=await sql`SELECT s.id,s.title,s.description,s.price_idr,s.city,s.delivery_type,c.name AS category,p.display_name AS provider FROM services s JOIN users u ON u.id=s.provider_id LEFT JOIN provider_profiles p ON p.user_id=u.id LEFT JOIN service_categories c ON c.id=s.category_id WHERE s.status='published' AND (s.title ILIKE ${"%"+q+"%" } OR s.description ILIKE ${"%"+q+"%"}) ORDER BY s.created_at DESC LIMIT 50`;return json({ok:true,data:rows})}
 if(path==="/api/orders"&&req.method==="POST"){let user;try{user=await auth(req,env)}catch{return fail("Silakan masuk terlebih dahulu.",401)}let body;try{body=await req.json()}catch{return fail("Format permintaan tidak valid.")}const serviceId=String(body.service_id||"");const note=String(body.note||"").trim().slice(0,1000);if(!serviceId)return fail("Pilih layanan terlebih dahulu.");const rows=await sql`SELECT id,provider_id,title,price_idr FROM services WHERE id=${serviceId} AND status='published' LIMIT 1`;if(!rows.length)return fail("Layanan tidak ditemukan.",404);if(rows[0].provider_id===user.sub)return fail("Kamu tidak dapat memesan layanan milik sendiri.");const o=rows[0];const created=await sql`INSERT INTO orders(customer_id,provider_id,service_id,title_snapshot,amount_idr,commission_idr,customer_note) VALUES(${user.sub},${o.provider_id},${o.id},${o.title},${o.price_idr},ROUND(${o.price_idr}*0.10),${note}) RETURNING id,status,amount_idr,created_at`;return json({ok:true,data:created[0]},201)}
 return fail("Halaman API tidak ditemukan.",404)
}
export default {async fetch(req,env){try{return await handle(req,env)}catch(err){console.error("KerjaMudah API error",err?.message||"unknown");return fail("Terjadi kendala. Silakan coba lagi.",500)}}};