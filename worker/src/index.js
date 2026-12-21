import { hashPassword, verifyPassword, issueToken, verifyToken } from "./auth.js";
import { neon } from "@neondatabase/serverless";

const json=(data,status=200)=>new Response(JSON.stringify(data),{status,headers:{"content-type":"application/json; charset=utf-8","cache-control":"no-store","x-content-type-options":"nosniff","referrer-policy":"no-referrer"}});
const MAX_BODY_BYTES=16*1024;
async function readJson(req){if(!/^application\/json(?:\s*;|$)/i.test(req.headers.get("content-type")||""))throw new Error("INVALID_CONTENT_TYPE");const length=Number(req.headers.get("content-length")||0);if(length>MAX_BODY_BYTES)throw new Error("BODY_TOO_LARGE");const raw=await req.text();if(new TextEncoder().encode(raw).byteLength>MAX_BODY_BYTES)throw new Error("BODY_TOO_LARGE");return JSON.parse(raw)}
const fail=(message,status=400)=>json({ok:false,message},status);
const sqlFor=env=>neon(env.DATABASE_URL);
async function auth(req,env){const token=(req.headers.get("authorization")||"").replace(/^Bearer\s+/i,"");return await verifyToken(token,env)}
async function handle(req,env){
 if(req.method==="OPTIONS")return new Response(null,{status:204});
 const url=new URL(req.url),path=url.pathname,sql=sqlFor(env);
 if(path==="/api/health"&&req.method==="GET"){await sql`SELECT 1 AS database_ok`;return json({ok:true,app:"KerjaMudah API",database:"connected",environment:env.APP_ENV||"unknown"});}
 if(path==="/api/auth/register"&&req.method==="POST"){
  let body;try{body=await readJson(req)}catch{return fail("Format data tidak valid.")}
  const fullName=String(body.full_name||"").trim().slice(0,100),email=String(body.email||"").trim().toLowerCase(),password=String(body.password||""),phone=String(body.phone||"").trim().slice(0,24);
  if(fullName.length<2||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)||email.length>254)return fail("Nama atau email belum valid.");
  if(password.length<10||password.length>128)return fail("Kata sandi harus 10 sampai 128 karakter.");
  const role=body.role==="provider"?"provider":"customer",passwordHash=await hashPassword(password);
  try{
   let user;
   if(role==="provider"){
    const display=String(body.display_name||fullName).trim().slice(0,100),city=String(body.city||"").trim().slice(0,100);
    const rows=await sql`WITH new_user AS (INSERT INTO users(email,password_hash,full_name,phone,role) VALUES(${email},${passwordHash},${fullName},${phone||null},'provider') RETURNING id,email,full_name,role), new_profile AS (INSERT INTO provider_profiles(user_id,display_name,city,whatsapp) SELECT id,${display},${city||null},${phone||null} FROM new_user RETURNING user_id) SELECT id,email,full_name,role FROM new_user`;
    user=rows[0];
   }else{
    const rows=await sql`INSERT INTO users(email,password_hash,full_name,phone,role) VALUES(${email},${passwordHash},${fullName},${phone||null},'customer') RETURNING id,email,full_name,role`;
    user=rows[0];
   }
   const token=await issueToken(user,env);return json({ok:true,data:{token,user}},201);
  }catch(err){if(String(err?.message||"").toLowerCase().includes("duplicate")||String(err?.message||"").includes("users_email_key"))return fail("Email sudah digunakan.",409);throw err}
 }
 if(path==="/api/auth/login"&&req.method==="POST"){
  let body;try{body=await readJson(req)}catch{return fail("Format data tidak valid.")}
  const email=String(body.email||"").trim().toLowerCase(),password=String(body.password||"");if(!email||email.length>254||password.length<1||password.length>128)return fail("Email atau kata sandi belum valid.");
  const rows=await sql`SELECT id,email,full_name,role,password_hash,is_active FROM users WHERE email=${email} LIMIT 1`;
  if(!rows.length||!rows[0].is_active||!(await verifyPassword(password,rows[0].password_hash)))return fail("Email atau kata sandi salah.",401);
  const user={id:rows[0].id,email:rows[0].email,full_name:rows[0].full_name,role:rows[0].role};return json({ok:true,data:{token:await issueToken(user,env),user}});
 }
 if(path==="/api/me"&&req.method==="GET"){
  let payload;try{const token=(req.headers.get("authorization")||"").replace(/^Bearer\s+/i,"");payload=await verifyToken(token,env)}catch{return fail("Silakan masuk kembali.",401)}
  const rows=await sql`SELECT id,email,full_name,phone,role,created_at FROM users WHERE id=${payload.sub} AND is_active=true LIMIT 1`;if(!rows.length)return fail("Akun tidak ditemukan.",404);return json({ok:true,data:rows[0]});
 }
 if(path==="/api/categories"&&req.method==="GET"){const rows=await sql`SELECT id,name,slug FROM service_categories WHERE is_active=true ORDER BY id`;return json({ok:true,data:rows})}
 if(path==="/api/services"&&req.method==="GET"){const q=(url.searchParams.get("q")||"").trim().slice(0,80);const rows=await sql`SELECT s.id,s.title,s.description,s.price_idr,s.city,s.delivery_type,c.name AS category,p.display_name AS provider FROM services s JOIN users u ON u.id=s.provider_id LEFT JOIN provider_profiles p ON p.user_id=u.id LEFT JOIN service_categories c ON c.id=s.category_id WHERE s.status='published' AND (s.title ILIKE ${"%"+q+"%" } OR s.description ILIKE ${"%"+q+"%"}) ORDER BY s.created_at DESC LIMIT 50`;return json({ok:true,data:rows})}

 if(path==="/api/provider/services"&&req.method==="GET"){let user;try{user=await auth(req,env)}catch{return fail("Silakan masuk terlebih dahulu.",401)}if(user.role!=="provider")return fail("Khusus akun penyedia jasa.",403);const rows=await sql`SELECT id,title,description,price_idr,category_id,city,delivery_type,image_url,status,created_at FROM services WHERE provider_id=${user.sub} ORDER BY created_at DESC LIMIT 100`;return json({ok:true,data:rows})}
 if(path==="/api/provider/services"&&req.method==="POST"){let user;try{user=await auth(req,env)}catch{return fail("Silakan masuk terlebih dahulu.",401)}if(user.role!=="provider")return fail("Khusus akun penyedia jasa.",403);let body;try{body=await readJson(req)}catch{return fail("Format data tidak valid.")}const title=String(body.title||"").trim(),description=String(body.description||"").trim(),price=Number(body.price_idr),city=String(body.city||"").trim().slice(0,100),delivery=["online","local","both"].includes(body.delivery_type)?body.delivery_type:"online",categoryId=body.category_id?Number(body.category_id):null,imageUrl=String(body.image_url||"").trim();if(title.length<5||title.length>120||description.length<20||description.length>5000)return fail("Judul atau deskripsi layanan belum memenuhi ketentuan.");if(!Number.isSafeInteger(price)||price<1||price>1000000000)return fail("Harga layanan tidak valid.");if(categoryId!==null&&(!Number.isSafeInteger(categoryId)||categoryId<1))return fail("Kategori tidak valid.");if(imageUrl&&!/^https:\/\//i.test(imageUrl))return fail("Alamat gambar harus menggunakan HTTPS.");if(delivery!=="online"&&!city)return fail("Kota wajib diisi untuk layanan lokal.");const rows=await sql`INSERT INTO services(provider_id,category_id,title,description,price_idr,city,delivery_type,image_url,status) VALUES(${user.sub},${categoryId},${title},${description},${price},${city||null},${delivery},${imageUrl||null},'pending') RETURNING id,title,price_idr,status,created_at`;return json({ok:true,message:"Layanan terkirim dan menunggu pemeriksaan admin.",data:rows[0]},201)}
 if(path==="/api/orders"&&req.method==="GET"){let user;try{user=await auth(req,env)}catch{return fail("Silakan masuk terlebih dahulu.",401)}if(!["customer","provider"].includes(user.role))return fail("Akun tidak memiliki akses.",403);const rows=user.role==="customer"?await sql`SELECT o.id,o.status,o.title_snapshot,o.amount_idr,o.commission_idr,o.customer_note,o.created_at,p.display_name AS provider_name FROM orders o LEFT JOIN provider_profiles p ON p.user_id=o.provider_id WHERE o.customer_id=${user.sub} ORDER BY o.created_at DESC LIMIT 100`:await sql`SELECT o.id,o.status,o.title_snapshot,o.amount_idr,o.commission_idr,o.customer_note,o.created_at,u.full_name AS customer_name FROM orders o JOIN users u ON u.id=o.customer_id WHERE o.provider_id=${user.sub} ORDER BY o.created_at DESC LIMIT 100`;return json({ok:true,data:rows})}
 if(path==="/api/orders"&&req.method==="POST"){let user;try{user=await auth(req,env)}catch{return fail("Silakan masuk terlebih dahulu.",401)}if(user.role!=="customer")return fail("Hanya akun pelanggan yang dapat membuat pesanan.",403);let body;try{body=await readJson(req)}catch{return fail("Format permintaan tidak valid.")}const serviceId=String(body.service_id||"");const note=String(body.note||"").trim().slice(0,1000);if(!serviceId)return fail("Pilih layanan terlebih dahulu.");const rows=await sql`SELECT id,provider_id,title,price_idr FROM services WHERE id=${serviceId} AND status='published' LIMIT 1`;if(!rows.length)return fail("Layanan tidak ditemukan.",404);if(rows[0].provider_id===user.sub)return fail("Kamu tidak dapat memesan layanan milik sendiri.");const o=rows[0];const created=await sql`INSERT INTO orders(customer_id,provider_id,service_id,title_snapshot,amount_idr,commission_idr,customer_note) VALUES(${user.sub},${o.provider_id},${o.id},${o.title},${o.price_idr},ROUND(${o.price_idr}*0.10),${note}) RETURNING id,status,amount_idr,created_at`;return json({ok:true,data:created[0]},201)}
 return fail("Halaman API tidak ditemukan.",404)
}
export default {async fetch(req,env){const origin=req.headers.get("origin");const allowed=(env.CORS_ORIGINS||"").split(",").map(x=>x.trim()).filter(Boolean);if(origin&&!allowed.includes(origin))return fail("Asal permintaan tidak diizinkan.",403);try{const response=await handle(req,env);const headers=new Headers(response.headers);if(origin&&allowed.includes(origin)){headers.set("access-control-allow-origin",origin);headers.set("access-control-allow-headers","content-type,authorization");headers.set("access-control-allow-methods","GET,POST,OPTIONS");headers.append("vary","Origin");}return new Response(response.body,{status:response.status,statusText:response.statusText,headers});}catch(err){console.error("KerjaMudah API error",err?.message||"unknown");return fail("Terjadi kendala. Silakan coba lagi.",500)}}};