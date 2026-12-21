import { hashPassword, verifyPassword, issueToken, verifyToken } from "./auth.js";
import { neon } from "@neondatabase/serverless";
import { S3Client, PutObjectCommand, GetObjectCommand, DeleteObjectCommand } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";

const json=(data,status=200)=>new Response(JSON.stringify(data),{status,headers:{"content-type":"application/json; charset=utf-8","cache-control":"no-store","x-content-type-options":"nosniff","referrer-policy":"no-referrer"}});
const MAX_BODY_BYTES=16*1024;
const MAX_AVATAR_BYTES=5*1024*1024;
const AVATAR_BUCKET="user-uploads";
function storage(env){if(!env.AWS_ACCESS_KEY_ID||!env.AWS_SECRET_ACCESS_KEY||!env.AWS_ENDPOINT_URL_S3||!env.AWS_REGION)throw new Error("STORAGE_NOT_CONFIGURED");return new S3Client({region:env.AWS_REGION,endpoint:env.AWS_ENDPOINT_URL_S3,forcePathStyle:true,credentials:{accessKeyId:env.AWS_ACCESS_KEY_ID,secretAccessKey:env.AWS_SECRET_ACCESS_KEY}})}
async function avatarReadUrl(env,key){if(!key)return null;return await getSignedUrl(storage(env),new GetObjectCommand({Bucket:AVATAR_BUCKET,Key:key}),{expiresIn:900})}
async function readLimitedBody(req,max){const reader=req.body?.getReader();if(!reader)throw new Error("EMPTY_BODY");const chunks=[];let total=0;while(true){const {done,value}=await reader.read();if(done)break;total+=value.byteLength;if(total>max){await reader.cancel();throw new Error("BODY_TOO_LARGE")}chunks.push(value)}const out=new Uint8Array(total);let offset=0;for(const chunk of chunks){out.set(chunk,offset);offset+=chunk.byteLength}return out}
function imageExtension(bytes,type){if(type==="image/jpeg"&&bytes[0]===0xff&&bytes[1]===0xd8&&bytes[2]===0xff)return "jpg";if(type==="image/png"&&bytes.slice(0,8).join(",")==="137,80,78,71,13,10,26,10")return "png";if(type==="image/webp"&&String.fromCharCode(...bytes.slice(0,4))==="RIFF"&&String.fromCharCode(...bytes.slice(8,12))==="WEBP")return "webp";return null}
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
  const passwordHash=await hashPassword(password);
  try{
   // Keep account and its profile atomic: either both rows are created, or neither is.
   const rows=await sql`WITH new_user AS (
    INSERT INTO users(email,password_hash,full_name,phone,role)
    VALUES(${email},${passwordHash},${fullName},${phone||null},'member')
    RETURNING id,email,full_name,role
   ), new_profile AS (
    INSERT INTO user_profiles(user_id)
    SELECT id FROM new_user
    RETURNING user_id
   )
   SELECT id,email,full_name,role FROM new_user`;
   const user=rows[0];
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
 if(path==="/api/profile"&&req.method==="GET"){
  let user;try{user=await auth(req,env)}catch{return fail("Silakan masuk terlebih dahulu.",401)}
  const rows=await sql`SELECT u.id,u.full_name,u.email,u.phone,p.bio,p.city,p.province,p.education_level,p.education_detail,p.skills,p.experience_summary,p.avatar_url,p.preferred_language FROM users u LEFT JOIN user_profiles p ON p.user_id=u.id WHERE u.id=${user.sub} AND u.is_active=true LIMIT 1`;
  if(!rows.length)return fail("Profil tidak ditemukan.",404);const data={...rows[0],avatar_url:await avatarReadUrl(env,rows[0].avatar_url)};return json({ok:true,data});
 }
 if(path==="/api/profile/avatar"&&req.method==="POST"){
  let user;try{user=await auth(req,env)}catch{return fail("Silakan masuk terlebih dahulu.",401)}
  const type=(req.headers.get("content-type")||"").split(";")[0].trim().toLowerCase();
  if(!["image/jpeg","image/png","image/webp"].includes(type))return fail("Gunakan foto JPG, PNG, atau WebP.");
  const declared=Number(req.headers.get("content-length")||0);if(declared>MAX_AVATAR_BYTES)return fail("Ukuran foto maksimal 5 MB.",413);
  let bytes;try{bytes=await readLimitedBody(req,MAX_AVATAR_BYTES)}catch(err){return fail(err.message==="BODY_TOO_LARGE"?"Ukuran foto maksimal 5 MB.":"File foto tidak dapat dibaca.",413)}if(!bytes.length)return fail("File foto kosong.");
  const ext=imageExtension(bytes,type);if(!ext)return fail("Isi file tidak cocok dengan format gambar yang dipilih.");
  const key="avatars/"+user.sub+"/"+crypto.randomUUID()+"."+ext;
  const s3=storage(env);await s3.send(new PutObjectCommand({Bucket:AVATAR_BUCKET,Key:key,Body:bytes,ContentType:type,CacheControl:"private, max-age=300"}));
  const previous=await sql`SELECT avatar_url FROM user_profiles WHERE user_id=${user.sub} LIMIT 1`;
  await sql`INSERT INTO user_profiles(user_id,avatar_url,updated_at) VALUES(${user.sub},${key},now()) ON CONFLICT(user_id) DO UPDATE SET avatar_url=EXCLUDED.avatar_url,updated_at=now()`;
  if(previous[0]?.avatar_url){try{await s3.send(new DeleteObjectCommand({Bucket:AVATAR_BUCKET,Key:previous[0].avatar_url}))}catch(err){console.error("Old avatar cleanup failed",err?.message||"unknown")}}
  return json({ok:true,message:"Foto profil berhasil disimpan.",data:{avatar_url:await avatarReadUrl(env,key)}});
 }
 if(path==="/api/profile/avatar"&&req.method==="DELETE"){
  let user;try{user=await auth(req,env)}catch{return fail("Silakan masuk terlebih dahulu.",401)}
  const rows=await sql`SELECT avatar_url FROM user_profiles WHERE user_id=${user.sub} LIMIT 1`;
  await sql`UPDATE user_profiles SET avatar_url=NULL,updated_at=now() WHERE user_id=${user.sub}`;
  if(rows[0]?.avatar_url){try{await storage(env).send(new DeleteObjectCommand({Bucket:AVATAR_BUCKET,Key:rows[0].avatar_url}))}catch(err){console.error("Avatar delete failed",err?.message||"unknown")}}
  return json({ok:true,message:"Foto profil dihapus."});
 }
 if(path==="/api/profile"&&req.method==="PUT"){
  let user;try{user=await auth(req,env)}catch{return fail("Silakan masuk terlebih dahulu.",401)}
  let body;try{body=await readJson(req)}catch{return fail("Format data tidak valid.")}
  const fullName=String(body.full_name||"").trim().slice(0,100),phone=String(body.phone||"").trim().slice(0,24);
  const bio=String(body.bio||"").trim().slice(0,500),city=String(body.city||"").trim().slice(0,100),province=String(body.province||"").trim().slice(0,100);
  const education=String(body.education_level||"").trim(),educationDetail=String(body.education_detail||"").trim().slice(0,160);
  const allowedEducation=["","Tidak sekolah","SD / Sederajat","SMP / Sederajat","SMA / Sederajat","SMK / Sederajat","Paket A","Paket B","Paket C","Diploma (D1/D2/D3)","Sarjana (S1)","Magister (S2)","Doktor (S3)","Lainnya"];
  const skills=Array.isArray(body.skills)?body.skills.map(x=>String(x).trim().slice(0,60)).filter(Boolean).slice(0,30):[];
  const experience=String(body.experience_summary||"").trim().slice(0,2000),language=["id","en"].includes(body.preferred_language)?body.preferred_language:"id";
  if(fullName.length<2)return fail("Nama lengkap minimal 2 karakter.");
  if(!allowedEducation.includes(education))return fail("Pilihan pendidikan tidak valid.");
  await sql`UPDATE users SET full_name=${fullName},phone=${phone||null},updated_at=now() WHERE id=${user.sub}`;
  await sql`INSERT INTO user_profiles(user_id,bio,city,province,education_level,education_detail,skills,experience_summary,preferred_language,updated_at)
   VALUES(${user.sub},${bio||null},${city||null},${province||null},${education||null},${educationDetail||null},${skills},${experience||null},${language},now())
   ON CONFLICT(user_id) DO UPDATE SET bio=EXCLUDED.bio,city=EXCLUDED.city,province=EXCLUDED.province,education_level=EXCLUDED.education_level,education_detail=EXCLUDED.education_detail,skills=EXCLUDED.skills,experience_summary=EXCLUDED.experience_summary,preferred_language=EXCLUDED.preferred_language,updated_at=now()`;
  return json({ok:true,message:"Profil berhasil diperbarui."});
 }
 if(path==="/api/categories"&&req.method==="GET"){const rows=await sql`SELECT id,name,slug FROM service_categories WHERE is_active=true ORDER BY id`;return json({ok:true,data:rows})}
 if(path==="/api/services"&&req.method==="GET"){const q=(url.searchParams.get("q")||"").trim().slice(0,80);const rows=await sql`SELECT s.id,s.title,s.description,s.price_idr,s.city,s.delivery_type,c.name AS category,p.display_name AS provider FROM services s JOIN users u ON u.id=s.provider_id LEFT JOIN provider_profiles p ON p.user_id=u.id LEFT JOIN service_categories c ON c.id=s.category_id WHERE s.status='published' AND (s.title ILIKE ${"%"+q+"%" } OR s.description ILIKE ${"%"+q+"%"}) ORDER BY s.created_at DESC LIMIT 50`;return json({ok:true,data:rows})}

 if(path==="/api/provider/services"&&req.method==="GET"){let user;try{user=await auth(req,env)}catch{return fail("Silakan masuk terlebih dahulu.",401)}if(!["member","customer","provider"].includes(user.role))return fail("Akun ini tidak dapat menawarkan jasa.",403);const rows=await sql`SELECT id,title,description,price_idr,category_id,city,delivery_type,image_url,status,created_at FROM services WHERE provider_id=${user.sub} ORDER BY created_at DESC LIMIT 100`;return json({ok:true,data:rows})}
 if(path==="/api/provider/services"&&req.method==="POST"){let user;try{user=await auth(req,env)}catch{return fail("Silakan masuk terlebih dahulu.",401)}if(!["member","customer","provider"].includes(user.role))return fail("Akun ini tidak dapat menawarkan jasa.",403);await sql`INSERT INTO provider_profiles(user_id,display_name) SELECT id,full_name FROM users WHERE id=${user.sub} ON CONFLICT(user_id) DO NOTHING`;let body;try{body=await readJson(req)}catch{return fail("Format data tidak valid.")}const title=String(body.title||"").trim(),description=String(body.description||"").trim(),price=Number(body.price_idr),city=String(body.city||"").trim().slice(0,100),delivery=["online","local","both"].includes(body.delivery_type)?body.delivery_type:"online",categoryId=body.category_id?Number(body.category_id):null,imageUrl=String(body.image_url||"").trim();if(title.length<5||title.length>120||description.length<20||description.length>5000)return fail("Judul atau deskripsi layanan belum memenuhi ketentuan.");if(!Number.isSafeInteger(price)||price<1||price>1000000000)return fail("Harga layanan tidak valid.");if(categoryId!==null&&(!Number.isSafeInteger(categoryId)||categoryId<1))return fail("Kategori tidak valid.");if(imageUrl&&!/^https:\/\//i.test(imageUrl))return fail("Alamat gambar harus menggunakan HTTPS.");if(delivery!=="online"&&!city)return fail("Kota wajib diisi untuk layanan lokal.");const rows=await sql`INSERT INTO services(provider_id,category_id,title,description,price_idr,city,delivery_type,image_url,status) VALUES(${user.sub},${categoryId},${title},${description},${price},${city||null},${delivery},${imageUrl||null},'pending') RETURNING id,title,price_idr,status,created_at`;return json({ok:true,message:"Layanan terkirim dan menunggu pemeriksaan admin.",data:rows[0]},201)}
 if(path==="/api/orders"&&req.method==="GET"){let user;try{user=await auth(req,env)}catch{return fail("Silakan masuk terlebih dahulu.",401)}if(!["member","customer","provider"].includes(user.role))return fail("Akun tidak memiliki akses.",403);const rows=user.role==="member"?await sql`SELECT o.id,o.status,o.title_snapshot,o.amount_idr,o.commission_idr,o.customer_note,o.created_at,'as_customer' AS view_as,p.display_name AS other_party FROM orders o LEFT JOIN provider_profiles p ON p.user_id=o.provider_id WHERE o.customer_id=${user.sub} UNION ALL SELECT o.id,o.status,o.title_snapshot,o.amount_idr,o.commission_idr,o.customer_note,o.created_at,'as_provider' AS view_as,u.full_name AS other_party FROM orders o JOIN users u ON u.id=o.customer_id WHERE o.provider_id=${user.sub} ORDER BY created_at DESC LIMIT 100`:user.role==="customer"?await sql`SELECT o.id,o.status,o.title_snapshot,o.amount_idr,o.commission_idr,o.customer_note,o.created_at,p.display_name AS provider_name FROM orders o LEFT JOIN provider_profiles p ON p.user_id=o.provider_id WHERE o.customer_id=${user.sub} ORDER BY o.created_at DESC LIMIT 100`:await sql`SELECT o.id,o.status,o.title_snapshot,o.amount_idr,o.commission_idr,o.customer_note,o.created_at,u.full_name AS customer_name FROM orders o JOIN users u ON u.id=o.customer_id WHERE o.provider_id=${user.sub} ORDER BY o.created_at DESC LIMIT 100`;return json({ok:true,data:rows})}
 if(path==="/api/orders"&&req.method==="POST"){let user;try{user=await auth(req,env)}catch{return fail("Silakan masuk terlebih dahulu.",401)}if(!["member","customer"].includes(user.role))return fail("Akun ini tidak dapat membuat pesanan.",403);let body;try{body=await readJson(req)}catch{return fail("Format permintaan tidak valid.")}const serviceId=String(body.service_id||"");const note=String(body.note||"").trim().slice(0,1000);if(!serviceId)return fail("Pilih layanan terlebih dahulu.");const rows=await sql`SELECT id,provider_id,title,price_idr FROM services WHERE id=${serviceId} AND status='published' LIMIT 1`;if(!rows.length)return fail("Layanan tidak ditemukan.",404);if(rows[0].provider_id===user.sub)return fail("Kamu tidak dapat memesan layanan milik sendiri.");const o=rows[0];const created=await sql`INSERT INTO orders(customer_id,provider_id,service_id,title_snapshot,amount_idr,commission_idr,customer_note) VALUES(${user.sub},${o.provider_id},${o.id},${o.title},${o.price_idr},ROUND(${o.price_idr}*0.10),${note}) RETURNING id,status,amount_idr,created_at`;return json({ok:true,data:created[0]},201)}
 return fail("Halaman API tidak ditemukan.",404)
}
export default {async fetch(req,env){const origin=req.headers.get("origin");const allowed=(env.CORS_ORIGINS||"").split(",").map(x=>x.trim()).filter(Boolean);if(origin&&!allowed.includes(origin))return fail("Asal permintaan tidak diizinkan.",403);try{const response=await handle(req,env);const headers=new Headers(response.headers);if(origin&&allowed.includes(origin)){headers.set("access-control-allow-origin",origin);headers.set("access-control-allow-headers","content-type,authorization");headers.set("access-control-allow-methods","GET,POST,PUT,DELETE,OPTIONS");headers.append("vary","Origin");}return new Response(response.body,{status:response.status,statusText:response.statusText,headers});}catch(err){console.error("KerjaMudah API error",err?.message||"unknown");return fail("Terjadi kendala. Silakan coba lagi.",500)}}};