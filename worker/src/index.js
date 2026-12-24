import { hashPassword, verifyPassword, issueToken, verifyToken } from "./auth.js";
import { verifyFirebaseIdToken } from "./firebase-auth.js";
import { neon } from "@neondatabase/serverless";
import { AwsClient } from "aws4fetch";
import { handleFeedRoutes } from "./feed.js";
import { handleSocialRoutes } from "./social.js";
import { handleAdvancedRoutes } from "./advanced.js";
import { ChatInbox } from "./chat-inbox.js";
export { ChatInbox };

const json=(data,status=200)=>new Response(JSON.stringify(data),{status,headers:{"content-type":"application/json; charset=utf-8","cache-control":"no-store","x-content-type-options":"nosniff","referrer-policy":"no-referrer"}});
const MAX_BODY_BYTES=16*1024;
const MAX_AVATAR_BYTES=5*1024*1024;
const MAX_SERVICE_IMAGE_BYTES=5*1024*1024;
const AVATAR_BUCKET="user-uploads";
function storage(env){if(!env.AWS_ACCESS_KEY_ID||!env.AWS_SECRET_ACCESS_KEY||!env.AWS_ENDPOINT_URL_S3||!env.AWS_REGION)throw new Error("STORAGE_NOT_CONFIGURED");return new AwsClient({service:"s3",region:env.AWS_REGION,accessKeyId:env.AWS_ACCESS_KEY_ID,secretAccessKey:env.AWS_SECRET_ACCESS_KEY,retries:0})}
function storageObjectUrl(env,key){let base=env.AWS_ENDPOINT_URL_S3;while(base.endsWith("/"))base=base.slice(0,-1);const encodedKey=key.split("/").map(encodeURIComponent).join("/");return `${base}/${AVATAR_BUCKET}/${encodedKey}`}
async function storageCreateMultipart(env,key,type){
 const client=storage(env),url=new URL(storageObjectUrl(env,key));url.searchParams.set("uploads","");
 const response=await client.fetch(url.toString(),{method:"POST",headers:{"content-type":type}});
 if(!response.ok)throw new Error("STORAGE_MULTIPART_CREATE_FAILED_"+response.status);
 const xml=await response.text(),match=xml.match(/<UploadId>([^<]+)<\/UploadId>/);
 if(!match)throw new Error("STORAGE_MULTIPART_ID_MISSING");
 return match[1];
}
async function storageSignPart(env,key,uploadId,partNumber){
 const url=new URL(storageObjectUrl(env,key));url.searchParams.set("partNumber",String(partNumber));url.searchParams.set("uploadId",uploadId);
 const signed=await storage(env).sign(new Request(url.toString(),{method:"PUT"}),{aws:{signQuery:true,expires:3600}});
 return signed.url.toString();
}
async function storageListParts(env,key,uploadId){
 const url=new URL(storageObjectUrl(env,key));url.searchParams.set("uploadId",uploadId);
 const response=await storage(env).fetch(url.toString(),{method:"GET"});
 if(!response.ok)throw new Error("STORAGE_MULTIPART_LIST_FAILED_"+response.status);
 const xml=await response.text(),parts=[];const re=/<Part>[\s\S]*?<PartNumber>(\d+)<\/PartNumber>[\s\S]*?<ETag>([^<]+)<\/ETag>[\s\S]*?<\/Part>/g;
 for(const match of xml.matchAll(re))parts.push({part_number:Number(match[1]),etag:match[2].replace(/&quot;/g,'"').replace(/&#34;/g,'"').replace(/&#x22;/gi,'"').replace(/&amp;/g,'&')});
 return parts;
}
async function storageCompleteMultipart(env,key,uploadId,parts){
 const url=new URL(storageObjectUrl(env,key));url.searchParams.set("uploadId",uploadId);
 const xml="<CompleteMultipartUpload>"+parts.map(p=>"<Part><PartNumber>"+p.part_number+"</PartNumber><ETag>"+String(p.etag).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;")+"</ETag></Part>").join("")+"</CompleteMultipartUpload>";
 const response=await storage(env).fetch(url.toString(),{method:"POST",headers:{"content-type":"application/xml"},body:xml});
 const result=await response.text();if(!response.ok||/<Error[ >]/i.test(result))throw new Error("STORAGE_MULTIPART_COMPLETE_FAILED_"+response.status+"_"+result.slice(0,500));
}
async function storageAbortMultipart(env,key,uploadId){
 const url=new URL(storageObjectUrl(env,key));url.searchParams.set("uploadId",uploadId);
 const response=await storage(env).fetch(url.toString(),{method:"DELETE"});
 if(!response.ok)throw new Error("STORAGE_MULTIPART_ABORT_FAILED_"+response.status);
}
async function storagePut(env,key,bytes,type){const response=await storage(env).fetch(storageObjectUrl(env,key),{method:"PUT",headers:{"content-type":type,"cache-control":"private, max-age=3600"},body:bytes});if(!response.ok)throw new Error(`STORAGE_PUT_FAILED_${response.status}`)}
async function storageDelete(env,key){const response=await storage(env).fetch(storageObjectUrl(env,key),{method:"DELETE"});if(!response.ok)throw new Error(`STORAGE_DELETE_FAILED_${response.status}`)}
async function storageReadUrl(env,key){if(!key)return null;const request=new Request(`${storageObjectUrl(env,key)}?X-Amz-Expires=3600`);const signed=await storage(env).sign(request,{aws:{signQuery:true}});return signed.url.toString()}
async function avatarReadUrl(env,key){return storageReadUrl(env,key)}
async function readLimitedBody(req,max){const reader=req.body?.getReader();if(!reader)throw new Error("EMPTY_BODY");const chunks=[];let total=0;while(true){const {done,value}=await reader.read();if(done)break;total+=value.byteLength;if(total>max){await reader.cancel();throw new Error("BODY_TOO_LARGE")}chunks.push(value)}const out=new Uint8Array(total);let offset=0;for(const chunk of chunks){out.set(chunk,offset);offset+=chunk.byteLength}return out}
function imageExtension(bytes,type){if(type==="image/jpeg"&&bytes[0]===0xff&&bytes[1]===0xd8&&bytes[2]===0xff)return "jpg";if(type==="image/png"&&bytes.slice(0,8).join(",")==="137,80,78,71,13,10,26,10")return "png";if(type==="image/webp"&&String.fromCharCode(...bytes.slice(0,4))==="RIFF"&&String.fromCharCode(...bytes.slice(8,12))==="WEBP")return "webp";return null}
async function readJson(req){if(!/^application\/json(?:\s*;|$)/i.test(req.headers.get("content-type")||""))throw new Error("INVALID_CONTENT_TYPE");const length=Number(req.headers.get("content-length")||0);if(length>MAX_BODY_BYTES)throw new Error("BODY_TOO_LARGE");const raw=await req.text();if(new TextEncoder().encode(raw).byteLength>MAX_BODY_BYTES)throw new Error("BODY_TOO_LARGE");return JSON.parse(raw)}
const fail=(message,status=400)=>json({ok:false,message},status);
const sqlFor=env=>neon(env.DATABASE_URL);
async function auth(req,env){
 const token=(req.headers.get("authorization")||"").replace(/^Bearer\s+/i,"");
 const payload=await verifyToken(token,env);
 const sql=sqlFor(env);
 if(!(await activeSession(sql,payload)))throw new Error("INVALID_TOKEN");
 const rows=await sql`SELECT id,role FROM users WHERE id=${payload.sub} AND is_active=true LIMIT 1`;
 if(!rows.length)throw new Error("INVALID_TOKEN");
 return {...payload,role:rows[0].role};
}
async function hashRateLimitKey(value){
 const digest=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(value));
 return Array.from(new Uint8Array(digest),byte=>byte.toString(16).padStart(2,"0")).join("");
}
async function createPersistentSession(sql,user,req){
 const bytes=crypto.getRandomValues(new Uint8Array(32));
 const refreshToken=Array.from(bytes,byte=>byte.toString(16).padStart(2,"0")).join("");
 const tokenHash=await hashRateLimitKey(refreshToken);
 const userAgent=(req?.headers.get("user-agent")||"").slice(0,500);
 const deviceLabel=userAgent.slice(0,120)||"Perangkat atau browser tidak teridentifikasi";
 const ip=req?.headers.get("CF-Connecting-IP")||"";
 const ipHash=ip?await hashRateLimitKey("session-ip:"+ip):null;
 const priorSessions=await sql`SELECT id FROM user_sessions WHERE user_id=${user.id} AND revoked_at IS NULL LIMIT 1`;
 const sameDevice=userAgent?await sql`SELECT id FROM user_sessions WHERE user_id=${user.id} AND revoked_at IS NULL AND user_agent=${userAgent} LIMIT 1`:[];
 const newDevice=priorSessions.length>0&&!sameDevice.length;
 const rows=await sql`INSERT INTO user_sessions(user_id,refresh_token_hash,device_label,user_agent,ip_hash) VALUES(${user.id},${tokenHash},${deviceLabel},${userAgent||null},${ipHash}) RETURNING id`;
 const eventType=newDevice?"new_device_login":"login";
 const eventRows=await sql`INSERT INTO user_security_events(user_id,event_type,device_label,ip_hash) VALUES(${user.id},${eventType},${deviceLabel},${ipHash}) RETURNING id`;
 if(newDevice){const preferences=await sql`SELECT system_updates FROM user_notification_preferences WHERE user_id=${user.id} LIMIT 1`;if(!preferences.length||preferences[0].system_updates)await sql`INSERT INTO notifications(user_id,type,title,body,reference_type,reference_id) VALUES(${user.id},"security_alert","Masuk dari perangkat baru","Akun KerjaMudah digunakan dari browser atau perangkat yang belum pernah tercatat.","security_event",${eventRows[0].id})`; }
 return {id:rows[0].id,refreshToken};
}
async function activeSession(sql,payload){
 if(!payload.sid)return true;
 const rows=await sql`SELECT id FROM user_sessions WHERE id=${payload.sid} AND user_id=${payload.sub} AND revoked_at IS NULL AND expires_at>now() LIMIT 1`;
 if(rows.length)await sql`UPDATE user_sessions SET last_used_at=now() WHERE id=${payload.sid}`;
 return rows.length>0;
}
async function consumeLoginAttempt(sql,keyHash,limit){
 const rows=await sql`
  INSERT INTO login_rate_limits(key_hash,window_started_at,attempts,blocked_until,updated_at)
  VALUES(${keyHash},now(),1,NULL,now())
  ON CONFLICT(key_hash) DO UPDATE SET
   attempts=CASE WHEN login_rate_limits.window_started_at < now()-interval '15 minutes' THEN 1 ELSE login_rate_limits.attempts+1 END,
   window_started_at=CASE WHEN login_rate_limits.window_started_at < now()-interval '15 minutes' THEN now() ELSE login_rate_limits.window_started_at END,
   blocked_until=CASE
    WHEN login_rate_limits.window_started_at < now()-interval '15 minutes' THEN NULL
    WHEN login_rate_limits.attempts+1 >= ${limit} THEN now()+interval '15 minutes'
    ELSE login_rate_limits.blocked_until
   END,
   updated_at=now()
  RETURNING blocked_until
 `;
 return Boolean(rows[0]?.blocked_until&&new Date(rows[0].blocked_until).getTime()>Date.now());
}
async function provisionEmailRegistration(sql,{email,password,passwordHash,fullName,phone,firebaseUid}) {
 for(let attempt=0;attempt<2;attempt++){
  const existingRows=await sql`SELECT id,email,full_name,role,password_hash,firebase_uid,is_active FROM users WHERE lower(email)=${email} LIMIT 1`;
  if(existingRows.length){
   let existing=existingRows[0];
   if(!existing.is_active)throw Object.assign(new Error("Akun KerjaMudah ini tidak aktif."),{status:403});
   if(existing.firebase_uid&&existing.firebase_uid!==firebaseUid)throw Object.assign(new Error("Email sudah terhubung ke identitas autentikasi lain. Silakan masuk atau hubungi bantuan KerjaMudah."),{status:409});
   if(!existing.firebase_uid){
    if(!existing.password_hash||!(await verifyPassword(password,existing.password_hash)))throw Object.assign(new Error("Email sudah memiliki akun KerjaMudah. Silakan masuk menggunakan akun tersebut."),{status:409});
    const linked=await sql`UPDATE users SET firebase_uid=${firebaseUid},updated_at=now() WHERE id=${existing.id} AND firebase_uid IS NULL RETURNING id,email,full_name,role,is_active`;
    if(linked.length)existing=linked[0];else continue;
   }
   if(existing.firebase_uid!==firebaseUid)continue;
   await sql`INSERT INTO user_profiles(user_id) VALUES(${existing.id}) ON CONFLICT(user_id) DO NOTHING`;
   return {id:existing.id,email:existing.email,full_name:existing.full_name,role:existing.role};
  }
  const created=await sql`WITH new_user AS (
    INSERT INTO users(email,password_hash,full_name,phone,role,firebase_uid)
    VALUES(${email},${passwordHash},${fullName},${phone||null},'member',${firebaseUid})
    ON CONFLICT(email) DO NOTHING
    RETURNING id,email,full_name,role,is_active
   ), new_profile AS (
    INSERT INTO user_profiles(user_id) SELECT id FROM new_user
    ON CONFLICT(user_id) DO NOTHING RETURNING user_id
   )
   SELECT id,email,full_name,role,is_active FROM new_user`;
  if(created.length){
   if(!created[0].is_active)throw Object.assign(new Error("Akun KerjaMudah ini tidak aktif."),{status:403});
   return {id:created[0].id,email:created[0].email,full_name:created[0].full_name,role:created[0].role};
  }
 }
 throw Object.assign(new Error("Pendaftaran sedang diproses oleh permintaan lain. Silakan coba sekali lagi."),{status:409});
}
async function handle(req,env){
 if(req.method==="OPTIONS")return new Response(null,{status:204});
 const url=new URL(req.url),path=url.pathname,sql=sqlFor(env);
 if(path==="/api/chat/realtime"&&req.method==="GET"){
  if((req.headers.get("upgrade")||"").toLowerCase()!=="websocket")return fail("Koneksi realtime memerlukan WebSocket.",426);
  const protocols=(req.headers.get("sec-websocket-protocol")||"").split(",").map(value=>value.trim()).filter(Boolean);
  if(!protocols.includes("km-chat-v1"))return fail("Protokol chat realtime tidak valid.",400);
  const bearer=protocols.find(value=>value.startsWith("bearer."));
  if(!bearer||bearer.length<16)return fail("Sesi chat realtime tidak tersedia.",401);
  const authHeaders=new Headers({"authorization":"Bearer "+bearer.slice(7)});
  let user;
  try{user=await auth(new Request(req.url,{method:"GET",headers:authHeaders}),env)}catch{return fail("Sesi tidak valid. Silakan masuk kembali.",401)}
  if(!env.CHAT_INBOX)return fail("Layanan chat realtime belum dikonfigurasi.",503);
  return env.CHAT_INBOX.getByName(user.sub).fetch(req);
 }
 const presenceMatch=path.match(/^\/api\/chat\/presence\/([0-9a-f-]{36})$/i);
 if(presenceMatch&&req.method==="GET"){
  let user;try{user=await auth(req,env)}catch{return fail("Silakan masuk terlebih dahulu.",401)}
  const peer=presenceMatch[1];
  if(peer!==user.sub){
   const shared=await sql`SELECT id FROM direct_conversations
    WHERE ((user_low_id=${user.sub} AND user_high_id=${peer}) OR (user_low_id=${peer} AND user_high_id=${user.sub}))
    AND NOT EXISTS(SELECT 1 FROM user_blocks b WHERE (b.blocker_id=${user.sub} AND b.blocked_id=${peer}) OR (b.blocker_id=${peer} AND b.blocked_id=${user.sub}))
    LIMIT 1`;
   if(!shared.length)return fail("Status pengguna tidak tersedia.",404);
  }
  if(!env.CHAT_INBOX)return fail("Layanan chat belum dikonfigurasi.",503);
  const presence=await env.CHAT_INBOX.getByName(peer).fetch("https://chat-inbox.internal/presence");
  if(!presence.ok)return fail("Status pengguna belum dapat diperiksa.",503);
  const status=await presence.json();
  return json({ok:true,data:{online:status.online===true}});
 }
 const advancedResponse=await handleAdvancedRoutes({req,env,url,path,sql,auth,json,fail,readJson});
 if(advancedResponse)return advancedResponse;
 const socialResponse=await handleSocialRoutes({req,env,url,path,sql,auth,json,fail,readJson,avatarReadUrl,storageReadUrl,storagePut,readLimitedBody,imageExtension});
 if(socialResponse)return socialResponse;
 const feedResponse=await handleFeedRoutes({req,env,url,path,sql,auth,json,fail,readJson,avatarReadUrl,storagePut,storageDelete,storageCreateMultipart,storageSignPart,storageListParts,storageCompleteMultipart,storageAbortMultipart,readLimitedBody,imageExtension});
 if(feedResponse)return feedResponse;
 if(path==="/api/health"&&req.method==="GET"){await sql`SELECT 1 AS database_ok`;return json({ok:true,app:"KerjaMudah API",database:"connected",environment:env.APP_ENV||"unknown"});}
 if(path==="/api/auth/register"&&req.method==="POST"){
  let body;try{body=await readJson(req)}catch{return fail("Format data tidak valid.")}
  let firebaseIdentity;try{firebaseIdentity=await verifyFirebaseIdToken(body.firebase_id_token)}catch{return fail("Sesi autentikasi email tidak valid. Silakan masuk kembali.",403)}
  const fullName=String(body.full_name||"").trim().slice(0,100),email=String(body.email||"").trim().toLowerCase(),password=String(body.password||""),phone=String(body.phone||"").trim().slice(0,24);
  if(firebaseIdentity.signInProvider!=="password")return fail("Gunakan autentikasi email dan kata sandi untuk pendaftaran ini.",403);
  if(firebaseIdentity.email!==email)return fail("Email akun Firebase tidak cocok dengan email pendaftaran.",403);
  if(fullName.length<2||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)||email.length>254)return fail("Nama atau email belum valid.");
  if(password.length<10||password.length>128)return fail("Kata sandi harus 10 sampai 128 karakter.");
  const passwordHash=await hashPassword(password);
  try{
   const user=await provisionEmailRegistration(sql,{email,password,passwordHash,fullName,phone,firebaseUid:firebaseIdentity.uid});
   const session=await createPersistentSession(sql,user,req);
   const token=await issueToken(user,env,session.id);
   return json({ok:true,data:{token,refresh_token:session.refreshToken,user}});
  }catch(err){
   if(err?.status)return fail(err.message,err.status);
   if(String(err?.message||"").toLowerCase().includes("duplicate")||String(err?.message||"").includes("users_email_key"))return fail("Email sudah digunakan oleh akun lain.",409);
   throw err;
  }
 }
 if(path==="/api/auth/google"&&req.method==="POST"){
  let body;try{body=await readJson(req)}catch{return fail("Format data Google tidak valid.")}
  let identity;try{identity=await verifyFirebaseIdToken(body.firebase_id_token)}catch{return fail("Sesi Google tidak valid. Silakan coba masuk kembali.",403)}
  if(identity.signInProvider!=="google.com"||identity.emailVerified!==true)return fail("Gunakan akun Google dengan email terverifikasi.",403);
  const email=identity.email;
  const randomPassword=Array.from(crypto.getRandomValues(new Uint8Array(32)),b=>b.toString(16).padStart(2,"0")).join("");
  const passwordHash=await hashPassword(randomPassword);
  const displayName=identity.name||email.split("@")[0];
  const rows=await sql`INSERT INTO users(email,password_hash,full_name,role)
    VALUES(${email},${passwordHash},${displayName},'member')
    ON CONFLICT(email) DO UPDATE SET email=users.email
    RETURNING id,email,full_name,role,is_active`;
  const userRow=rows[0];
  if(!userRow?.is_active)return fail("Akun KerjaMudah ini sedang tidak aktif.",403);
  await sql`INSERT INTO user_profiles(user_id) VALUES(${userRow.id}) ON CONFLICT(user_id) DO NOTHING`;
  const user={id:userRow.id,email:userRow.email,full_name:userRow.full_name,role:userRow.role};
  const session=await createPersistentSession(sql,user,req);
  return json({ok:true,data:{token:await issueToken(user,env,session.id),refresh_token:session.refreshToken,user}});
 }
 if(path==="/api/auth/claim-password"&&req.method==="POST"){
  let body;try{body=await readJson(req)}catch{return fail("Format data tidak valid.")}
  let identity;try{identity=await verifyFirebaseIdToken(body.firebase_id_token)}catch{return fail("Sesi autentikasi akun lama tidak valid. Silakan masuk kembali dengan Google.",403)}
  if(identity.emailVerified!==true)return fail("Akun lama ini perlu dipulihkan melalui login Google atau bantuan KerjaMudah.",403);
  const password=String(body.password||"");
  if(password.length<10||password.length>128)return fail("Kata sandi harus 10 sampai 128 karakter.");
  const existing=await sql`SELECT id,email,full_name,role,is_active,password_hash FROM users WHERE lower(email)=${identity.email} LIMIT 1`;
  if(!existing.length)return fail("Akun KerjaMudah dengan email ini tidak ditemukan.",404);
  if(!existing[0].is_active)return fail("Akun KerjaMudah ini tidak aktif.",403);
  const passwordHash=await hashPassword(password);
  const updated=await sql`UPDATE users SET password_hash=${passwordHash},updated_at=now() WHERE id=${existing[0].id} AND password_hash IS NULL RETURNING id,email,full_name,role`;
  if(!updated.length)return fail("Kata sandi akun sudah diatur. Silakan masuk.",409);
  const user=updated[0],session=await createPersistentSession(sql,user,req);
  return json({ok:true,message:"Kata sandi akun lama berhasil diaktifkan.",data:{token:await issueToken(user,env,session.id),refresh_token:session.refreshToken,user}});
 }
 if(path==="/api/auth/login"&&req.method==="POST"){
  let body;try{body=await readJson(req)}catch{return fail("Format data tidak valid.")}
  const email=String(body.email||"").trim().toLowerCase(),password=String(body.password||"");if(!email||email.length>254||password.length<1||password.length>128)return fail("Email atau kata sandi belum valid.");
  const ip=req.headers.get("CF-Connecting-IP")||"unknown";
  const ipKey=await hashRateLimitKey("ip:"+ip);
  const pairKey=await hashRateLimitKey("login:"+ip+":"+email);
  const ipBlocked=await consumeLoginAttempt(sql,ipKey,60);
  const pairBlocked=await consumeLoginAttempt(sql,pairKey,8);
  if(ipBlocked||pairBlocked)return new Response(JSON.stringify({ok:false,message:"Terlalu banyak percobaan masuk. Coba kembali dalam 15 menit."}),{status:429,headers:{"content-type":"application/json; charset=utf-8","cache-control":"no-store","retry-after":"900","x-content-type-options":"nosniff"}});
  const rows=await sql`SELECT id,email,full_name,role,password_hash,is_active FROM users WHERE email=${email} LIMIT 1`;
  if(!rows.length||!rows[0].is_active||!rows[0].password_hash||!(await verifyPassword(password,rows[0].password_hash)))return fail("Email atau kata sandi salah. Jika akun lama dibuat tanpa kata sandi, masuk dengan Google lalu buat kata sandi di Pengaturan Akun.",401);
  await sql`DELETE FROM login_rate_limits WHERE key_hash=${pairKey}`;
  const user={id:rows[0].id,email:rows[0].email,full_name:rows[0].full_name,role:rows[0].role};
  const session=await createPersistentSession(sql,user,req);
  return json({ok:true,data:{token:await issueToken(user,env,session.id),refresh_token:session.refreshToken,user}});
 }
 if(path==="/api/auth/logout"&&req.method==="POST"){
  let body={};try{body=await readJson(req)}catch{}
  const refreshToken=String(body.refresh_token||"");
  if(refreshToken){
   const tokenHash=await hashRateLimitKey(refreshToken);
   await sql`UPDATE user_sessions SET revoked_at=now() WHERE refresh_token_hash=${tokenHash} AND revoked_at IS NULL`;
  }else{
   const current=(req.headers.get("authorization")||"").replace(/^Bearer\s+/i,"");
   try{const payload=await verifyToken(current,env);if(payload.sid)await sql`UPDATE user_sessions SET revoked_at=now() WHERE id=${payload.sid} AND user_id=${payload.sub} AND revoked_at IS NULL`}catch{}
  }
  return json({ok:true,data:{logged_out:true}});
 }
 if(path==="/api/auth/refresh"&&req.method==="POST"){
  let body={};try{if((req.headers.get("content-type")||"").includes("application/json"))body=await readJson(req)}catch{return fail("Data sesi tidak valid.",400)}
  const suppliedRefresh=String(body.refresh_token||"");
  if(suppliedRefresh){
   const oldHash=await hashRateLimitKey(suppliedRefresh);
   const bytes=crypto.getRandomValues(new Uint8Array(32));
   const nextRefreshToken=Array.from(bytes,byte=>byte.toString(16).padStart(2,"0")).join("");
   const nextHash=await hashRateLimitKey(nextRefreshToken);
   const rotated=await sql`UPDATE user_sessions SET refresh_token_hash=${nextHash},last_used_at=now(),expires_at='9999-12-31 23:59:59.999+00'::timestamptz WHERE refresh_token_hash=${oldHash} AND revoked_at IS NULL AND expires_at>now() RETURNING id,user_id`;
   if(!rotated.length)return fail("Sesi masuk sudah dicabut. Silakan masuk kembali.",401);
   const sessionId=rotated[0].id;
   const users=await sql`SELECT id,email,full_name,role FROM users WHERE id=${rotated[0].user_id} AND is_active=true LIMIT 1`;
   if(!users.length){await sql`UPDATE user_sessions SET revoked_at=now() WHERE id=${sessionId}`;return fail("Akun tidak aktif atau tidak ditemukan.",401)}
   const user=users[0];
   return json({ok:true,data:{token:await issueToken(user,env,sessionId),refresh_token:nextRefreshToken,user}});
  }
  // One-time migration for existing 90-day access tokens from earlier builds.
  let legacy;try{const current=(req.headers.get("authorization")||"").replace(/^Bearer\s+/i,"");legacy=await verifyToken(current,env)}catch{return fail("Sesi lama sudah tidak berlaku. Silakan masuk kembali satu kali.",401)}
  if(legacy.sid)return fail("Token pembaruan tidak ditemukan. Silakan masuk kembali.",401);
  const users=await sql`SELECT id,email,full_name,role FROM users WHERE id=${legacy.sub} AND is_active=true LIMIT 1`;
  if(!users.length)return fail("Akun tidak aktif atau tidak ditemukan.",401);
  const user=users[0],session=await createPersistentSession(sql,user,req);
  return json({ok:true,data:{token:await issueToken(user,env,session.id),refresh_token:session.refreshToken,user}});
 }
 if(path==="/api/auth/change-password"&&req.method==="POST"){
  let user;try{user=await auth(req,env)}catch{return fail("Silakan masuk terlebih dahulu.",401)}
  let body;try{body=await readJson(req)}catch{return fail("Format data tidak valid.")}
  const currentPassword=String(body.current_password||""),newPassword=String(body.new_password||"");
  if(newPassword.length<10||newPassword.length>128)return fail("Kata sandi baru harus 10 sampai 128 karakter.");
  const rows=await sql`SELECT password_hash FROM users WHERE id=${user.sub} LIMIT 1`;
  if(!rows.length)return fail("Akun tidak ditemukan.",404);
  if(rows[0].password_hash){
   if(!currentPassword||!(await verifyPassword(currentPassword,rows[0].password_hash)))return fail("Kata sandi saat ini tidak cocok.",401);
  }else if(currentPassword){
   return fail("Akun ini belum memiliki kata sandi. Kosongkan kata sandi saat ini lalu simpan kata sandi baru.",400);
  }
  const hash=await hashPassword(newPassword);
  await sql`UPDATE users SET password_hash=${hash},updated_at=now() WHERE id=${user.sub}`;
  if(user.sid)await sql`UPDATE user_sessions SET revoked_at=now() WHERE user_id=${user.sub} AND id<>${user.sid} AND revoked_at IS NULL`;
  return json({ok:true,message:"Kata sandi berhasil diubah. Perangkat lain perlu masuk kembali."});
 }
 if(path==="/api/account/deletion-request"&&req.method==="GET"){
  let user;try{user=await auth(req,env)}catch{return fail("Silakan masuk terlebih dahulu.",401)}
  const rows=await sql`SELECT id,reason,status,requested_at,scheduled_for,updated_at FROM account_deletion_requests WHERE user_id=${user.sub} AND status IN ('pending','approved') ORDER BY requested_at DESC LIMIT 1`;
  return json({ok:true,data:rows[0]||null});
 }
 if(path==="/api/account/deletion-request"&&req.method==="POST"){
  let user;try{user=await auth(req,env)}catch{return fail("Silakan masuk terlebih dahulu.",401)}
  let body;try{body=await readJson(req)}catch{return fail("Data permintaan tidak valid.")}
  const password=String(body.password||"");
  if(!password)return fail("Masukkan kata sandi untuk mengonfirmasi permintaan.");
  const rows=await sql`SELECT password_hash FROM users WHERE id=${user.sub} AND is_active=true LIMIT 1`;
  if(!rows.length||!(await verifyPassword(password,rows[0].password_hash)))return fail("Kata sandi tidak cocok.",401);
  const reason=String(body.reason||"").trim().slice(0,500);
  const created=await sql`INSERT INTO account_deletion_requests(user_id,reason)
    VALUES(${user.sub},${reason}) ON CONFLICT DO NOTHING
    RETURNING id,status,requested_at,scheduled_for`;
  if(created.length)return json({ok:true,data:created[0]},201);
  const existing=await sql`SELECT id,status,requested_at,scheduled_for FROM account_deletion_requests WHERE user_id=${user.sub} AND status IN ('pending','approved') ORDER BY requested_at DESC LIMIT 1`;
  return json({ok:true,data:existing[0]||null});
 }
 if(path==="/api/account/deletion-request"&&req.method==="DELETE"){
  let user;try{user=await auth(req,env)}catch{return fail("Silakan masuk terlebih dahulu.",401)}
  const rows=await sql`UPDATE account_deletion_requests SET status='cancelled',updated_at=now()
    WHERE user_id=${user.sub} AND status IN ('pending','approved') RETURNING id,status`;
  return json({ok:true,data:{cancelled:rows.length>0}});
 }
 if(path==="/api/account/export"&&req.method==="GET"){
  let user;try{user=await auth(req,env)}catch{return fail("Silakan masuk terlebih dahulu.",401)}
  const [account,profile,posts,drafts,saved,notifications,conversations]=await Promise.all([
    sql`SELECT id,email,full_name,phone,role,created_at FROM users WHERE id=${user.sub} LIMIT 1`,
    sql`SELECT bio,city,province,education_level,education_detail,skills,experience_summary,preferred_language,public_bio,public_skills,public_experience,public_education,public_posts,public_city,created_at,updated_at FROM user_profiles WHERE user_id=${user.sub} LIMIT 1`,
    sql`SELECT id,post_type,category,city,address,body,wage_amount_idr,wage_negotiable,skill_name,media_type,status,created_at,updated_at FROM feed_posts WHERE owner_id=${user.sub} ORDER BY created_at DESC LIMIT 500`,
    sql`SELECT id,post_type,category,city,address,body,wage_amount_idr,wage_negotiable,skill_name,media_type,created_at,updated_at FROM feed_post_drafts WHERE owner_id=${user.sub} ORDER BY updated_at DESC LIMIT 100`,
    sql`SELECT post_id,created_at FROM saved_feed_posts WHERE user_id=${user.sub} ORDER BY created_at DESC LIMIT 500`,
    sql`SELECT type,title,body,reference_type,reference_id,created_at,read_at FROM notifications WHERE user_id=${user.sub} ORDER BY created_at DESC LIMIT 1000`,
    sql`SELECT id,user_low_id,user_high_id,created_at,updated_at FROM direct_conversations WHERE user_low_id=${user.sub} OR user_high_id=${user.sub} ORDER BY updated_at DESC LIMIT 200`
  ]);
  const conversationIds=conversations.map(row=>row.id);
  let messages=[];
  if(conversationIds.length){
    messages=await sql`SELECT id,conversation_id,sender_id,body,message_type,media_mime_type,media_file_name,location_latitude,location_longitude,created_at,read_at FROM direct_messages WHERE conversation_id=ANY(${conversationIds}::uuid[]) ORDER BY created_at DESC LIMIT 5000`;
  }
  return json({ok:true,data:{exported_at:new Date().toISOString(),account:account[0]||null,profile:profile[0]||null,posts,drafts,saved_posts:saved,notifications,conversations,messages,limits:{posts:500,drafts:100,saved_posts:500,notifications:1000,conversations:200,messages:5000}}});
 }
 if(path==="/api/me"&&req.method==="GET"){
  let payload;try{const token=(req.headers.get("authorization")||"").replace(/^Bearer\s+/i,"");payload=await verifyToken(token,env);if(!(await activeSession(sql,payload)))return fail("Sesi sudah dicabut. Silakan masuk kembali.",401)}catch{return fail("Silakan masuk kembali.",401)}
  const rows=await sql`SELECT id,email,full_name,phone,role,created_at FROM users WHERE id=${payload.sub} AND is_active=true LIMIT 1`;if(!rows.length)return fail("Akun tidak ditemukan.",404);return json({ok:true,data:rows[0]});
 }
 if(path==="/api/profile"&&req.method==="GET"){
  let user;try{user=await auth(req,env)}catch{return fail("Silakan masuk terlebih dahulu.",401)}
  const rows=await sql`SELECT u.id,u.full_name,u.email,u.phone,p.bio,p.city,p.province,p.education_level,p.education_detail,p.skills,p.experience_summary,p.avatar_url,p.cover_url,p.preferred_language,p.public_bio,p.public_skills,p.public_experience,p.public_education,p.public_posts,p.public_city,(SELECT COUNT(*)::int FROM user_follows f WHERE f.followed_id=u.id) AS followers_count,(SELECT COUNT(*)::int FROM user_follows f WHERE f.follower_id=u.id) AS following_count,(SELECT COUNT(*)::int FROM user_friendships fr WHERE fr.user_low_id=u.id OR fr.user_high_id=u.id) AS friend_count,(SELECT COUNT(*)::int FROM friend_requests fr WHERE fr.recipient_id=u.id AND fr.status='pending') AS incoming_friend_requests_count FROM users u LEFT JOIN user_profiles p ON p.user_id=u.id WHERE u.id=${user.sub} AND u.is_active=true LIMIT 1`;
  if(!rows.length)return fail("Profil tidak ditemukan.",404);const data={...rows[0],avatar_url:await avatarReadUrl(env,rows[0].avatar_url),cover_url:await avatarReadUrl(env,rows[0].cover_url)};return json({ok:true,data});
 }
 if(path==="/api/profile/avatar"&&req.method==="POST"){
  let user;try{user=await auth(req,env)}catch{return fail("Silakan masuk terlebih dahulu.",401)}
  const type=(req.headers.get("content-type")||"").split(";")[0].trim().toLowerCase();
  if(!["image/jpeg","image/png","image/webp"].includes(type))return fail("Gunakan foto JPG, PNG, atau WebP.");
  const declared=Number(req.headers.get("content-length")||0);if(declared>MAX_AVATAR_BYTES)return fail("Ukuran foto maksimal 5 MB.",413);
  let bytes;try{bytes=await readLimitedBody(req,MAX_AVATAR_BYTES)}catch(err){return fail(err.message==="BODY_TOO_LARGE"?"Ukuran foto maksimal 5 MB.":"File foto tidak dapat dibaca.",413)}if(!bytes.length)return fail("File foto kosong.");
  const ext=imageExtension(bytes,type);if(!ext)return fail("Isi file tidak cocok dengan format gambar yang dipilih.");
  const uploadId=req.headers.get("x-upload-id")||"";const stableId=/^[0-9a-f-]{36}$/i.test(uploadId)?uploadId:crypto.randomUUID();const key="avatars/"+user.sub+"/"+stableId+"."+ext;
  await storagePut(env,key,bytes,type);
  const previous=await sql`SELECT avatar_url FROM user_profiles WHERE user_id=${user.sub} LIMIT 1`;
  await sql`INSERT INTO user_profiles(user_id,avatar_url,updated_at) VALUES(${user.sub},${key},now()) ON CONFLICT(user_id) DO UPDATE SET avatar_url=EXCLUDED.avatar_url,updated_at=now()`;
  if(previous[0]?.avatar_url){try{await storageDelete(env,previous[0].avatar_url)}catch(err){console.error(JSON.stringify({message:"old avatar cleanup failed",error:err?.message||"unknown"}))}}
  return json({ok:true,message:"Foto profil berhasil disimpan.",data:{avatar_url:await avatarReadUrl(env,key)}});
 }
 if(path==="/api/profile/avatar"&&req.method==="DELETE"){
  let user;try{user=await auth(req,env)}catch{return fail("Silakan masuk terlebih dahulu.",401)}
  const rows=await sql`SELECT avatar_url FROM user_profiles WHERE user_id=${user.sub} LIMIT 1`;
  await sql`UPDATE user_profiles SET avatar_url=NULL,updated_at=now() WHERE user_id=${user.sub}`;
  if(rows[0]?.avatar_url){try{await storageDelete(env,rows[0].avatar_url)}catch(err){console.error(JSON.stringify({message:"avatar delete failed",error:err?.message||"unknown"}))}}
  return json({ok:true,message:"Foto profil dihapus."});
 }
 if(path==="/api/profile/cover"&&req.method==="POST"){
  let user;try{user=await auth(req,env)}catch{return fail("Silakan masuk terlebih dahulu.",401)}
  const type=(req.headers.get("content-type")||"").split(";")[0].trim().toLowerCase();
  if(!["image/jpeg","image/png","image/webp"].includes(type))return fail("Gunakan foto sampul JPG, PNG, atau WebP.");
  const declared=Number(req.headers.get("content-length")||0);if(declared>MAX_AVATAR_BYTES)return fail("Ukuran foto sampul maksimal 5 MB.",413);
  let bytes;try{bytes=await readLimitedBody(req,MAX_AVATAR_BYTES)}catch(err){return fail(err.message==="BODY_TOO_LARGE"?"Ukuran foto sampul maksimal 5 MB.":"File foto sampul tidak dapat dibaca.",413)}
  if(!bytes.length)return fail("File foto sampul kosong.");
  const ext=imageExtension(bytes,type);if(!ext)return fail("Isi file tidak cocok dengan format gambar yang dipilih.");
  const uploadId=req.headers.get("x-upload-id")||"",stableId=/^[0-9a-f-]{36}$/i.test(uploadId)?uploadId:crypto.randomUUID();
  const key="covers/"+user.sub+"/"+stableId+"."+ext;
  await storagePut(env,key,bytes,type);
  const previous=await sql`SELECT cover_url FROM user_profiles WHERE user_id=${user.sub} LIMIT 1`;
  await sql`INSERT INTO user_profiles(user_id,cover_url,updated_at) VALUES(${user.sub},${key},now()) ON CONFLICT(user_id) DO UPDATE SET cover_url=EXCLUDED.cover_url,updated_at=now()`;
  if(previous[0]?.cover_url){try{await storageDelete(env,previous[0].cover_url)}catch(err){console.error(JSON.stringify({message:"old cover cleanup failed",error:err?.message||"unknown"}))}}
  return json({ok:true,message:"Foto sampul berhasil disimpan permanen.",data:{cover_url:await avatarReadUrl(env,key)}},201);
 }
 if(path==="/api/profile"&&req.method==="PUT"){
  let user;try{user=await auth(req,env)}catch{return fail("Silakan masuk terlebih dahulu.",401)}
  let body;try{body=await readJson(req)}catch{return fail("Format data tidak valid.")}
  const fullName=String(body.full_name||"").trim().slice(0,100),phone=String(body.phone||"").trim().slice(0,24);
  const currentUser=await sql`SELECT phone FROM users WHERE id=${user.sub} LIMIT 1`;
  if((phone||"")!==(currentUser[0]?.phone||""))return fail("Pengubahan nomor HP belum tersedia. Nomor belum diubah.",409);
  const bio=String(body.bio||"").trim().slice(0,500),city=String(body.city||"").trim().slice(0,100),province=String(body.province||"").trim().slice(0,100);
  const publicBio=body.public_bio===true,publicSkills=body.public_skills===true,publicExperience=body.public_experience===true,publicEducation=body.public_education===true,publicPosts=body.public_posts===true,publicCity=body.public_city===true;
  const education=String(body.education_level||"").trim(),educationDetail=String(body.education_detail||"").trim().slice(0,160);
  const allowedEducation=["","Tidak sekolah","SD / Sederajat","SMP / Sederajat","SMA / Sederajat","SMK / Sederajat","Paket A","Paket B","Paket C","Diploma (D1/D2/D3)","Sarjana (S1)","Magister (S2)","Doktor (S3)","Lainnya"];
  const skills=Array.isArray(body.skills)?body.skills.map(x=>String(x).trim().slice(0,60)).filter(Boolean).slice(0,30):[];
  const experience=String(body.experience_summary||"").trim().slice(0,2000),language=["id","en"].includes(body.preferred_language)?body.preferred_language:"id";
  if(fullName.length<2)return fail("Nama lengkap minimal 2 karakter.");
  if(!allowedEducation.includes(education))return fail("Pilihan pendidikan tidak valid.");
  await sql`UPDATE users SET full_name=${fullName},phone=${phone||null},updated_at=now() WHERE id=${user.sub}`;
  await sql`INSERT INTO user_profiles(user_id,bio,city,province,education_level,education_detail,skills,experience_summary,preferred_language,public_bio,public_skills,public_experience,public_education,public_posts,public_city,updated_at)
   VALUES(${user.sub},${bio||null},${city||null},${province||null},${education||null},${educationDetail||null},${skills},${experience||null},${language},${publicBio},${publicSkills},${publicExperience},${publicEducation},${publicPosts},${publicCity},now())
   ON CONFLICT(user_id) DO UPDATE SET bio=EXCLUDED.bio,city=EXCLUDED.city,province=EXCLUDED.province,education_level=EXCLUDED.education_level,education_detail=EXCLUDED.education_detail,skills=EXCLUDED.skills,experience_summary=EXCLUDED.experience_summary,preferred_language=EXCLUDED.preferred_language,public_bio=EXCLUDED.public_bio,public_skills=EXCLUDED.public_skills,public_experience=EXCLUDED.public_experience,public_education=EXCLUDED.public_education,public_posts=EXCLUDED.public_posts,public_city=EXCLUDED.public_city,updated_at=now()`;
  return json({ok:true,message:"Profil berhasil diperbarui."});
 }

 // Lowongan kerja: daftar publik dan detail.
 if(path==="/api/job-categories"&&req.method==="GET"){
  const rows=await sql`SELECT id,name,slug FROM job_categories WHERE is_active=true ORDER BY sort_order,name`;
  return json({ok:true,data:rows});
 }
 if(path==="/api/jobs"&&req.method==="GET"){
  const q=(url.searchParams.get("q")||"").trim().slice(0,80);
  const city=(url.searchParams.get("city")||"").trim().slice(0,100);
  const rawCategory=url.searchParams.get("category_id");
  const categoryId=rawCategory&&/^\d+$/.test(rawCategory)?Number(rawCategory):null;
  const rawType=url.searchParams.get("employment_type");
  const employmentType=["full_time","part_time","contract","temporary","internship","freelance"].includes(rawType)?rawType:null;
  const rows=await sql`SELECT j.id,j.title,j.description,j.requirements,j.employment_type,j.workplace_type,j.city,j.province,j.salary_min,j.salary_max,j.salary_period,j.education_level,j.application_deadline,j.published_at,j.created_at,COALESCE(NULLIF(j.custom_category,''),c.name) AS category,u.full_name AS employer_name
   FROM jobs j JOIN users u ON u.id=j.employer_id LEFT JOIN job_categories c ON c.id=j.category_id
   WHERE j.status='open' AND (j.application_deadline IS NULL OR j.application_deadline>=CURRENT_DATE)
   AND (${q}='' OR j.title ILIKE ${"%"+q+"%"} OR j.description ILIKE ${"%"+q+"%"} OR COALESCE(NULLIF(j.custom_category,''),c.name) ILIKE ${"%"+q+"%"})
   AND (${city}='' OR j.city ILIKE ${"%"+city+"%"} OR j.province ILIKE ${"%"+city+"%"})
   AND (${categoryId}::bigint IS NULL OR j.category_id=${categoryId})
   AND (${employmentType}::text IS NULL OR j.employment_type=${employmentType})
   ORDER BY j.published_at DESC NULLS LAST,j.created_at DESC LIMIT 50`;
  return json({ok:true,data:rows});
 }
 const jobDetailMatch=path.match(/^\/api\/jobs\/([0-9a-f-]{36})$/i);
 if(jobDetailMatch&&req.method==="GET"){
  const rows=await sql`SELECT j.id,j.title,j.description,j.requirements,j.employment_type,j.workplace_type,j.city,j.province,j.address,j.salary_min,j.salary_max,j.salary_period,j.education_level,j.application_deadline,j.published_at,j.created_at,COALESCE(NULLIF(j.custom_category,''),c.name) AS category,u.full_name AS employer_name
   FROM jobs j JOIN users u ON u.id=j.employer_id LEFT JOIN job_categories c ON c.id=j.category_id
   WHERE j.id=${jobDetailMatch[1]} AND j.status='open' LIMIT 1`;
  if(!rows.length)return fail("Lowongan tidak ditemukan atau sudah ditutup.",404);
  return json({ok:true,data:rows[0]});
 }
 // Membuat dan mengelola lowongan hanya untuk akun yang sudah masuk.
 if(path==="/api/jobs"&&req.method==="POST"){
  let user;try{user=await auth(req,env)}catch{return fail("Silakan masuk terlebih dahulu.",401)}
  if(!["member","customer","provider"].includes(user.role))return fail("Akun ini tidak dapat memasang lowongan.",403);
  let body;try{body=await readJson(req)}catch{return fail("Format data tidak valid.")}
  const title=String(body.title||"").trim().slice(0,140),description=String(body.description||"").trim().slice(0,8000),requirements=String(body.requirements||"").trim().slice(0,4000);
  const rawCategory=body.category_id,categoryId=rawCategory?Number(rawCategory):null;
  const customCategory=String(body.custom_category||"").trim().slice(0,100);
  const employmentType=["full_time","part_time","contract","temporary","internship","freelance"].includes(body.employment_type)?body.employment_type:"full_time";
  const workplaceType=["onsite","hybrid","remote"].includes(body.workplace_type)?body.workplace_type:"onsite";
  const city=String(body.city||"").trim().slice(0,100),province=String(body.province||"").trim().slice(0,100),address=String(body.address||"").trim().slice(0,240);
  const salaryMin=body.salary_min===""||body.salary_min==null?null:Number(body.salary_min),salaryMax=body.salary_max===""||body.salary_max==null?null:Number(body.salary_max);
  const salaryPeriod=["hour","day","week","month","year","negotiable"].includes(body.salary_period)?body.salary_period:null;
  const education=String(body.education_level||"").trim().slice(0,80);
  const deadline=String(body.application_deadline||"").trim();
  if(title.length<5||description.length<30)return fail("Judul minimal 5 karakter dan deskripsi minimal 30 karakter.");
  if(categoryId!==null&&(!Number.isSafeInteger(categoryId)||categoryId<1))return fail("Kategori lowongan tidak valid.");
  if(categoryId===null&&!customCategory)return fail("Pilih kategori atau isi kategori Lainnya.");
  if(categoryId!==null){
   const cat=await sql`SELECT slug FROM job_categories WHERE id=${categoryId} AND is_active=true LIMIT 1`;
   if(!cat.length)return fail("Kategori lowongan tidak ditemukan.");
   if(cat[0].slug==="lainnya"&&!customCategory)return fail("Tuliskan nama kategori pada kolom Lainnya.");
  }
  if(salaryMin!==null&&(!Number.isSafeInteger(salaryMin)||salaryMin<0)||salaryMax!==null&&(!Number.isSafeInteger(salaryMax)||salaryMax<0))return fail("Rentang gaji tidak valid.");
  if(salaryMin!==null&&salaryMax!==null&&salaryMax<salaryMin)return fail("Gaji maksimal tidak boleh lebih kecil dari gaji minimal.");
  const deadlineDate=deadline?new Date(deadline+"T00:00:00Z"):null;
  if(deadline&&(!/^\d{4}-\d{2}-\d{2}$/.test(deadline)||Number.isNaN(deadlineDate.getTime())||deadlineDate.toISOString().slice(0,10)!==deadline))return fail("Tanggal batas lamaran tidak valid.");
  const rows=await sql`INSERT INTO jobs(employer_id,category_id,custom_category,title,description,requirements,employment_type,workplace_type,city,province,address,salary_min,salary_max,salary_period,education_level,application_deadline,status,published_at)
   VALUES(${user.sub},${categoryId},${customCategory||null},${title},${description},${requirements||null},${employmentType},${workplaceType},${city||null},${province||null},${address||null},${salaryMin},${salaryMax},${salaryPeriod},${education||null},${deadline||null},'open',now())
   RETURNING id,title,status,created_at,published_at`;
  return json({ok:true,message:"Lowongan berhasil dipublikasikan.",data:rows[0]},201);
 }

 const employerJobStatusMatch=path.match(/^\/api\/jobs\/([0-9a-f-]{36})\/status$/i);
 if(employerJobStatusMatch&&req.method==="PATCH"){
  let user;try{user=await auth(req,env)}catch{return fail("Silakan masuk terlebih dahulu.",401)}
  let body;try{body=await readJson(req)}catch{return fail("Format data tidak valid.")}
  const status=["open","paused","closed","filled"].includes(body.status)?body.status:null;
  if(!status)return fail("Status lowongan tidak valid.");
  const rows=await sql`UPDATE jobs SET status=${status},published_at=CASE WHEN ${status}='open' THEN COALESCE(published_at,now()) ELSE published_at END,updated_at=now()
   WHERE id=${employerJobStatusMatch[1]} AND employer_id=${user.sub}
   RETURNING id,title,status,updated_at`;
  if(!rows.length)return fail("Lowongan tidak ditemukan atau bukan milik akun ini.",404);
  return json({ok:true,message:"Status lowongan diperbarui.",data:rows[0]});
 }

 if(path==="/api/employer/jobs"&&req.method==="GET"){
  let user;try{user=await auth(req,env)}catch{return fail("Silakan masuk terlebih dahulu.",401)}
  const rows=await sql`SELECT j.id,j.title,j.status,j.city,j.province,j.created_at,j.published_at,COUNT(a.id)::int AS applicant_count
   FROM jobs j LEFT JOIN job_applications a ON a.job_id=j.id
   WHERE j.employer_id=${user.sub} GROUP BY j.id ORDER BY j.created_at DESC LIMIT 100`;
  return json({ok:true,data:rows});
 }
 // Pelamar hanya dapat mengirim satu lamaran untuk setiap lowongan.
 if(path==="/api/applications"&&req.method==="POST"){
  let user;try{user=await auth(req,env)}catch{return fail("Silakan masuk terlebih dahulu.",401)}
  if(!["member","customer","provider"].includes(user.role))return fail("Akun ini tidak dapat melamar pekerjaan.",403);
  let body;try{body=await readJson(req)}catch{return fail("Format data tidak valid.")}
  const jobId=String(body.job_id||""),coverLetter=String(body.cover_letter||"").trim().slice(0,3000);
  if(!/^[0-9a-f-]{36}$/i.test(jobId))return fail("Lowongan yang dipilih tidak valid.");
  const jobs=await sql`SELECT employer_id,title FROM jobs WHERE id=${jobId} AND status='open' AND (application_deadline IS NULL OR application_deadline>=CURRENT_DATE) LIMIT 1`;
  if(!jobs.length)return fail("Lowongan tidak ditemukan atau masa lamaran sudah berakhir.",404);
  if(jobs[0].employer_id===user.sub)return fail("Kamu tidak dapat melamar lowongan milik akun sendiri.");
  try{
   const rows=await sql`INSERT INTO job_applications(job_id,applicant_id,cover_letter) VALUES(${jobId},${user.sub},${coverLetter||null}) RETURNING id,job_id,status,applied_at`;
   await sql`INSERT INTO notifications(user_id,type,title,body,reference_type,reference_id) VALUES(${jobs[0].employer_id},'application_status','Lamaran baru diterima',${"Ada pelamar baru untuk "+jobs[0].title},'application',${rows[0].id})`;
   return json({ok:true,message:"Lamaran berhasil dikirim.",data:rows[0]},201);
  }catch(err){if(String(err?.message||"").includes("job_applications_job_id_applicant_id_key"))return fail("Kamu sudah pernah melamar lowongan ini.",409);throw err}
 }
 if(path==="/api/applications"&&req.method==="GET"){
  let user;try{user=await auth(req,env)}catch{return fail("Silakan masuk terlebih dahulu.",401)}
  const rows=await sql`SELECT a.id,a.job_id,a.status,a.cover_letter,a.applied_at,a.updated_at,j.title AS job_title,j.city,j.province,u.full_name AS employer_name
   FROM job_applications a JOIN jobs j ON j.id=a.job_id JOIN users u ON u.id=j.employer_id
   WHERE a.applicant_id=${user.sub} ORDER BY a.applied_at DESC LIMIT 100`;
  return json({ok:true,data:rows});
 }
 const employerApplicantsMatch=path.match(/^\/api\/jobs\/([0-9a-f-]{36})\/applications$/i);
 if(employerApplicantsMatch&&req.method==="GET"){
  let user;try{user=await auth(req,env)}catch{return fail("Silakan masuk terlebih dahulu.",401)}
  const owned=await sql`SELECT id FROM jobs WHERE id=${employerApplicantsMatch[1]} AND employer_id=${user.sub} LIMIT 1`;
  if(!owned.length)return fail("Lowongan tidak ditemukan atau bukan milik akun ini.",404);
  const rows=await sql`SELECT a.id,a.status,a.cover_letter,a.applied_at,a.updated_at,u.id AS applicant_id,u.full_name,u.email,u.phone,p.city,p.province,p.education_level,p.skills,p.experience_summary
   FROM job_applications a JOIN users u ON u.id=a.applicant_id LEFT JOIN user_profiles p ON p.user_id=u.id
   WHERE a.job_id=${employerApplicantsMatch[1]} ORDER BY a.applied_at DESC LIMIT 200`;
  return json({ok:true,data:rows});
 }
 const applicationStatusMatch=path.match(/^\/api\/applications\/([0-9a-f-]{36})\/status$/i);
 if(applicationStatusMatch&&req.method==="PATCH"){
  let user;try{user=await auth(req,env)}catch{return fail("Silakan masuk terlebih dahulu.",401)}
  let body;try{body=await readJson(req)}catch{return fail("Format data tidak valid.")}
  const status=["reviewing","shortlisted","accepted","rejected"].includes(body.status)?body.status:null;
  const note=String(body.employer_note||"").trim().slice(0,1000);
  if(!status)return fail("Status lamaran tidak valid.");
  const rows=await sql`UPDATE job_applications a SET status=${status},employer_note=${note||null},updated_at=now()
   FROM jobs j WHERE a.id=${applicationStatusMatch[1]} AND j.id=a.job_id AND j.employer_id=${user.sub}
   RETURNING a.id,a.status,a.updated_at,a.applicant_id,j.title AS job_title`;
  if(!rows.length)return fail("Lamaran tidak ditemukan atau kamu bukan pemilik lowongan.",404);
  await sql`INSERT INTO notifications(user_id,type,title,body,reference_type,reference_id) VALUES(${rows[0].applicant_id},'application_status','Status lamaran diperbarui',${"Status lamaran untuk "+rows[0].job_title+" berubah menjadi "+status},'application',${rows[0].id})`;
  return json({ok:true,message:"Status lamaran diperbarui.",data:rows[0]});
 }

 // Moderasi layanan hanya dapat dilakukan oleh admin aktif yang tercatat di database.
 if(path==="/api/admin/account-deletions"&&req.method==="GET"){
  let admin;try{admin=await auth(req,env)}catch{return fail("Silakan masuk sebagai admin.",401)}
  if(admin.role!=="admin")return fail("Akses admin diperlukan.",403);
  const status=String(url.searchParams.get("status")||"pending");
  if(!["pending","approved","rejected","cancelled","processed"].includes(status))return fail("Status permintaan tidak valid.");
  const rows=await sql`SELECT r.id,r.user_id,r.reason,r.status,r.requested_at,r.scheduled_for,r.updated_at,u.full_name,u.email,u.username
    FROM account_deletion_requests r JOIN users u ON u.id=r.user_id
    WHERE r.status=${status} ORDER BY r.requested_at ASC LIMIT 200`;
  return json({ok:true,data:rows});
 }
 const adminDeletion=path.match(/^\/api\/admin\/account-deletions\/([0-9a-f-]{36})$/i);
 if(adminDeletion&&req.method==="PATCH"){
  let admin;try{admin=await auth(req,env)}catch{return fail("Silakan masuk sebagai admin.",401)}
  if(admin.role!=="admin")return fail("Akses admin diperlukan.",403);
  let body;try{body=await readJson(req)}catch{return fail("Data keputusan tidak valid.")}
  const status=String(body.status||"");
  if(!["approved","rejected"].includes(status))return fail("Keputusan harus disetujui atau ditolak.");
  const rows=await sql`UPDATE account_deletion_requests SET status=${status},reviewed_at=now(),reviewed_by=${admin.sub},updated_at=now()
    WHERE id=${adminDeletion[1]} AND status='pending' RETURNING id,status,scheduled_for`;
  if(!rows.length)return fail("Permintaan tidak ditemukan atau sudah diproses.",404);
  return json({ok:true,data:rows[0]});
 }
 if(path==="/api/admin/services"&&req.method==="GET"){
  let user;try{user=await auth(req,env)}catch{return fail("Silakan masuk terlebih dahulu.",401)}
  const admins=await sql`SELECT id FROM users WHERE id=${user.sub} AND role='admin' AND is_active=true LIMIT 1`;
  if(!admins.length)return fail("Akses khusus admin.",403);
  const rows=await sql`SELECT s.id,s.title,s.description,s.price_idr,s.city,s.address,s.latitude,s.longitude,s.delivery_type,s.image_url,s.status,s.created_at,u.full_name AS provider_name,c.name AS category FROM services s JOIN users u ON u.id=s.provider_id LEFT JOIN service_categories c ON c.id=s.category_id WHERE s.status='pending' ORDER BY s.created_at ASC LIMIT 100`;
  const data=await Promise.all(rows.map(async row=>({...row,image_url:row.image_url?.startsWith('service-photos/')?await storageReadUrl(env,row.image_url):row.image_url})));
  return json({ok:true,data});
 }
 const adminServiceStatusMatch=path.match(/^\/api\/admin\/services\/([0-9a-f-]{36})\/status$/i);
 if(adminServiceStatusMatch&&req.method==="PATCH"){
  let user;try{user=await auth(req,env)}catch{return fail("Silakan masuk terlebih dahulu.",401)}
  const admins=await sql`SELECT id FROM users WHERE id=${user.sub} AND role='admin' AND is_active=true LIMIT 1`;
  if(!admins.length)return fail("Akses khusus admin.",403);
  let body;try{body=await readJson(req)}catch{return fail("Format permintaan tidak valid.")}
  const status=["published","rejected"].includes(body.status)?body.status:null;
  if(!status)return fail("Status moderasi tidak valid.");
  const rows=await sql`UPDATE services SET status=${status},updated_at=now() WHERE id=${adminServiceStatusMatch[1]} AND status='pending' RETURNING id,title,status,updated_at`;
  if(!rows.length)return fail("Layanan tidak ditemukan atau sudah ditinjau.",404);
  return json({ok:true,message:status==="published"?"Layanan berhasil diterbitkan.":"Layanan ditolak.",data:rows[0]});
 }
 if(path==="/api/categories"&&req.method==="GET"){const rows=await sql`SELECT id,name,slug FROM service_categories WHERE is_active=true ORDER BY id`;return json({ok:true,data:rows})}
 if(path==="/api/services"&&req.method==="GET"){const q=(url.searchParams.get("q")||"").trim().slice(0,80);const rows=await sql`SELECT s.id,s.title,s.description,s.price_idr,s.city,s.address,s.latitude,s.longitude,s.delivery_type,s.image_url,c.name AS category,p.display_name AS provider,COALESCE(rs.average_rating,0) AS average_rating,COALESCE(rs.review_count,0) AS review_count FROM services s JOIN users u ON u.id=s.provider_id LEFT JOIN provider_profiles p ON p.user_id=s.provider_id LEFT JOIN service_categories c ON c.id=s.category_id LEFT JOIN (SELECT provider_id,ROUND(AVG(rating)::numeric,1) AS average_rating,COUNT(*)::int AS review_count FROM reviews GROUP BY provider_id) rs ON rs.provider_id=s.provider_id WHERE s.status='published' AND (s.title ILIKE ${"%"+q+"%" } OR s.description ILIKE ${"%"+q+"%"}) ORDER BY s.created_at DESC LIMIT 50`;const data=await Promise.all(rows.map(async row=>({...row,image_url:row.image_url?.startsWith("service-photos/")?await storageReadUrl(env,row.image_url):row.image_url})));return json({ok:true,data})}

 if(path==="/api/provider/services/image"&&req.method==="POST"){
  let user;try{user=await auth(req,env)}catch{return fail("Silakan masuk terlebih dahulu.",401)}
  const type=(req.headers.get("content-type")||"").split(";")[0].trim().toLowerCase();
  if(!["image/jpeg","image/png","image/webp"].includes(type))return fail("Gunakan foto JPG, PNG, atau WebP.");
  const declared=Number(req.headers.get("content-length")||0);if(declared>MAX_SERVICE_IMAGE_BYTES)return fail("Ukuran foto maksimal 5 MB.",413);
  let bytes;try{bytes=await readLimitedBody(req,MAX_SERVICE_IMAGE_BYTES)}catch(err){return fail(err.message==="BODY_TOO_LARGE"?"Ukuran foto maksimal 5 MB.":"Foto tidak dapat dibaca.",413)}
  const ext=imageExtension(bytes,type);if(!ext)return fail("Isi file tidak cocok dengan format gambar.");
  const key="service-photos/"+user.sub+"/"+crypto.randomUUID()+"."+ext;
  await storagePut(env,key,bytes,type);
  return json({ok:true,message:"Foto contoh jasa berhasil diunggah.",data:{image_key:key,image_url:await storageReadUrl(env,key)}},201);
 }
 if(path==="/api/provider/services/image"&&req.method==="DELETE"){
  let user;try{user=await auth(req,env)}catch{return fail("Silakan masuk terlebih dahulu.",401)}
  let body;try{body=await readJson(req)}catch{return fail("Format data tidak valid.")}
  const key=String(body.image_key||"");
  if(!key.startsWith("service-photos/"+user.sub+"/")||key.includes(".."))return fail("Foto tidak ditemukan atau bukan milik akunmu.",403);
  const used=await sql`SELECT id FROM services WHERE provider_id=${user.sub} AND image_url=${key} LIMIT 1`;
  if(used.length)return fail("Foto sudah digunakan oleh layanan. Hapus atau ganti layanan terlebih dahulu.",409);
  await storageDelete(env,key);
  return json({ok:true,message:"Foto sementara dihapus."});
 }
 if(path==="/api/provider/services"&&req.method==="GET"){let user;try{user=await auth(req,env)}catch{return fail("Silakan masuk terlebih dahulu.",401)}if(!["member","customer","provider"].includes(user.role))return fail("Akun ini tidak dapat menawarkan jasa.",403);const rows=await sql`SELECT id,title,description,price_idr,category_id,city,address,latitude,longitude,delivery_type,image_url,status,created_at FROM services WHERE provider_id=${user.sub} ORDER BY created_at DESC LIMIT 100`;const data=await Promise.all(rows.map(async row=>({...row,image_url:row.image_url?.startsWith("service-photos/")?await storageReadUrl(env,row.image_url):row.image_url})));return json({ok:true,data})}
 if(path==="/api/provider/services"&&req.method==="POST"){let user;try{user=await auth(req,env)}catch{return fail("Silakan masuk terlebih dahulu.",401)}if(!["member","customer","provider"].includes(user.role))return fail("Akun ini tidak dapat menawarkan jasa.",403);await sql`INSERT INTO provider_profiles(user_id,display_name) SELECT id,full_name FROM users WHERE id=${user.sub} ON CONFLICT(user_id) DO NOTHING`;let body;try{body=await readJson(req)}catch{return fail("Format data tidak valid.")}const title=String(body.title||"").trim(),description=String(body.description||"").trim(),price=Number(body.price_idr),city=String(body.city||"").trim().slice(0,100),address=String(body.address||"").trim().slice(0,300),delivery=["online","local","both"].includes(body.delivery_type)?body.delivery_type:"online",categoryId=body.category_id?Number(body.category_id):null,imageUrl=String(body.image_key||"").trim(),latitude=body.latitude==null||body.latitude===""?null:Number(body.latitude),longitude=body.longitude==null||body.longitude===""?null:Number(body.longitude);if(title.length<5||title.length>120||description.length<20||description.length>5000)return fail("Judul atau deskripsi layanan belum memenuhi ketentuan.");if(!Number.isSafeInteger(price)||price<1||price>1000000000)return fail("Harga layanan tidak valid.");if(categoryId!==null&&(!Number.isSafeInteger(categoryId)||categoryId<1))return fail("Kategori tidak valid.");if(imageUrl&&!imageUrl.startsWith("service-photos/"+user.sub+"/"))return fail("Foto layanan tidak valid atau bukan milik akunmu.");if(delivery!=="online"&&(!city||address.length<8))return fail("Kota dan alamat detail wajib diisi untuk layanan lokal.");if((latitude===null)!==(longitude===null)||latitude!==null&&(!Number.isFinite(latitude)||latitude< -90||latitude>90||!Number.isFinite(longitude)||longitude< -180||longitude>180))return fail("Koordinat GPS tidak valid.");const rows=await sql`INSERT INTO services(provider_id,category_id,title,description,price_idr,city,address,latitude,longitude,delivery_type,image_url,status) VALUES(${user.sub},${categoryId},${title},${description},${price},${city||null},${address||null},${latitude},${longitude},${delivery},${imageUrl||null},'pending') RETURNING id,title,price_idr,status,created_at`;return json({ok:true,message:"Layanan terkirim dan menunggu pemeriksaan admin.",data:rows[0]},201)}
 if(path==="/api/notifications/read-all"&&req.method==="PATCH"){
  let user;try{user=await auth(req,env)}catch{return fail("Silakan masuk terlebih dahulu.",401)}
  const rows=await sql`UPDATE notifications SET read_at=COALESCE(read_at,now()) WHERE user_id=${user.sub} AND read_at IS NULL RETURNING id`;
  return json({ok:true,data:{marked_count:rows.length}});
 }
 if(path==="/api/notifications"&&req.method==="GET"){
  let user;try{user=await auth(req,env)}catch{return fail("Silakan masuk terlebih dahulu.",401)}
  const rows=await sql`SELECT id,type,title,body,reference_type,reference_id,created_at,read_at FROM notifications WHERE user_id=${user.sub} ORDER BY created_at DESC LIMIT 50`;
  return json({ok:true,data:rows});
 }
 const notificationReadMatch=path.match(/^\/api\/notifications\/([0-9a-f-]{36})\/read$/i);
 if(notificationReadMatch&&req.method==="PATCH"){
  let user;try{user=await auth(req,env)}catch{return fail("Silakan masuk terlebih dahulu.",401)}
  const rows=await sql`UPDATE notifications SET read_at=COALESCE(read_at,now()) WHERE id=${notificationReadMatch[1]} AND user_id=${user.sub} RETURNING id,read_at`;
  if(!rows.length)return fail("Notifikasi tidak ditemukan.",404);
  return json({ok:true,data:rows[0]});
 }
 const orderMessagesMatch=path.match(/^\/api\/orders\/([0-9a-f-]{36})\/messages$/i);
 if(orderMessagesMatch&&req.method==="GET"){
  let user;try{user=await auth(req,env)}catch{return fail("Silakan masuk terlebih dahulu.",401)}
  const orders=await sql`SELECT customer_id,provider_id FROM orders WHERE id=${orderMessagesMatch[1]} LIMIT 1`;
  if(!orders.length)return fail("Pesanan tidak ditemukan.",404);
  const order=orders[0];
  if(order.customer_id!==user.sub&&order.provider_id!==user.sub)return fail("Kamu tidak memiliki akses ke percakapan ini.",403);
  await sql`UPDATE order_messages SET read_at=now() WHERE order_id=${orderMessagesMatch[1]} AND sender_id<>${user.sub} AND read_at IS NULL`;
  const rows=await sql`SELECT m.id,m.sender_id,m.body,m.created_at,m.read_at,u.full_name AS sender_name FROM order_messages m JOIN users u ON u.id=m.sender_id WHERE m.order_id=${orderMessagesMatch[1]} ORDER BY m.created_at ASC LIMIT 200`;
  return json({ok:true,data:rows});
 }
 if(orderMessagesMatch&&req.method==="POST"){
  let user;try{user=await auth(req,env)}catch{return fail("Silakan masuk terlebih dahulu.",401)}
  let body;try{body=await readJson(req)}catch{return fail("Format pesan tidak valid.")}
  const message=String(body.message||"").trim();
  if(!message||message.length>2000)return fail("Pesan wajib diisi dan maksimal 2.000 karakter.");
  const orders=await sql`SELECT id,customer_id,provider_id FROM orders WHERE id=${orderMessagesMatch[1]} LIMIT 1`;
  if(!orders.length)return fail("Pesanan tidak ditemukan.",404);
  const order=orders[0];
  if(order.customer_id!==user.sub&&order.provider_id!==user.sub)return fail("Kamu tidak memiliki akses ke percakapan ini.",403);
  const recipient=order.customer_id===user.sub?order.provider_id:order.customer_id;
  const created=await sql`INSERT INTO order_messages(order_id,sender_id,body) VALUES(${order.id},${user.sub},${message}) RETURNING id,sender_id,body,created_at`;
  const sender=await sql`SELECT full_name FROM users WHERE id=${user.sub} LIMIT 1`;
  await sql`INSERT INTO notifications(user_id,type,title,body,reference_type,reference_id) VALUES(${recipient},'order_message',${"Pesan baru dari "+(sender[0]?.full_name||"pengguna")},${message.slice(0,180)},'order',${order.id})`;
  return json({ok:true,message:"Pesan berhasil dikirim.",data:created[0]},201);
 }
 if(path==="/api/orders"&&req.method==="GET"){
  let user;try{user=await auth(req,env)}catch{return fail("Silakan masuk terlebih dahulu.",401)}
  if(!["member","customer","provider"].includes(user.role))return fail("Akun tidak memiliki akses.",403);
  const rows=user.role==="member"
   ?await sql`SELECT o.id,o.status,o.title_snapshot,o.amount_idr,o.commission_idr,o.customer_note,o.created_at,'as_customer' AS view_as,p.display_name AS other_party,r.id AS review_id,r.rating FROM orders o LEFT JOIN provider_profiles p ON p.user_id=o.provider_id LEFT JOIN reviews r ON r.order_id=o.id WHERE o.customer_id=${user.sub}
     UNION ALL SELECT o.id,o.status,o.title_snapshot,o.amount_idr,o.commission_idr,o.customer_note,o.created_at,'as_provider' AS view_as,u.full_name AS other_party,r.id AS review_id,r.rating FROM orders o JOIN users u ON u.id=o.customer_id LEFT JOIN reviews r ON r.order_id=o.id WHERE o.provider_id=${user.sub}
     ORDER BY created_at DESC LIMIT 100`
   :user.role==="customer"
    ?await sql`SELECT o.id,o.status,o.title_snapshot,o.amount_idr,o.commission_idr,o.customer_note,o.created_at,p.display_name AS provider_name,r.id AS review_id,r.rating FROM orders o LEFT JOIN provider_profiles p ON p.user_id=o.provider_id LEFT JOIN reviews r ON r.order_id=o.id WHERE o.customer_id=${user.sub} ORDER BY o.created_at DESC LIMIT 100`
    :await sql`SELECT o.id,o.status,o.title_snapshot,o.amount_idr,o.commission_idr,o.customer_note,o.created_at,u.full_name AS customer_name,r.id AS review_id,r.rating FROM orders o JOIN users u ON u.id=o.customer_id LEFT JOIN reviews r ON r.order_id=o.id WHERE o.provider_id=${user.sub} ORDER BY o.created_at DESC LIMIT 100`;
  return json({ok:true,data:rows});
 }
 const orderReviewMatch=path.match(/^\/api\/orders\/([0-9a-f-]{36})\/review$/i);
 if(orderReviewMatch&&req.method==="POST"){
  let user;try{user=await auth(req,env)}catch{return fail("Silakan masuk terlebih dahulu.",401)}
  let body;try{body=await readJson(req)}catch{return fail("Format ulasan tidak valid.")}
  const rating=Number(body.rating),comment=String(body.comment||"").trim().slice(0,1000);
  if(!Number.isInteger(rating)||rating<1||rating>5)return fail("Pilih nilai ulasan dari 1 sampai 5.");
  const rows=await sql`SELECT id,customer_id,provider_id,status FROM orders WHERE id=${orderReviewMatch[1]} LIMIT 1`;
  if(!rows.length)return fail("Pesanan tidak ditemukan.",404);
  const order=rows[0];
  if(order.customer_id!==user.sub)return fail("Hanya pelanggan pemilik pesanan yang dapat memberi ulasan.",403);
  if(order.status!=="completed")return fail("Ulasan hanya dapat diberikan setelah pesanan selesai.",409);
  try{
   const created=await sql`INSERT INTO reviews(order_id,customer_id,provider_id,rating,comment) VALUES(${order.id},${user.sub},${order.provider_id},${rating},${comment||null}) RETURNING id,rating,comment,created_at`;
   return json({ok:true,message:"Ulasan berhasil dikirim.",data:created[0]},201);
  }catch(err){
   if(String(err?.message||"").includes("reviews_order_id_key")||String(err?.message||"").toLowerCase().includes("duplicate"))return fail("Pesanan ini sudah memiliki ulasan.",409);
   throw err;
  }
 }
 const orderStatusMatch=path.match(/^\/api\/orders\/([^/]+)\/status$/i);
 if(orderStatusMatch&&req.method==="PATCH"){
  let user;try{user=await auth(req,env)}catch{return fail("Silakan masuk terlebih dahulu.",401)}
  if(!["member","customer","provider"].includes(user.role))return fail("Akun tidak memiliki akses.",403);
  let body;try{body=await readJson(req)}catch{return fail("Format permintaan tidak valid.")}
  const nextStatus=String(body.status||"");
  const current=await sql`SELECT id,customer_id,provider_id,status FROM orders WHERE id=${orderStatusMatch[1]} LIMIT 1`;
  if(!current.length)return fail("Pesanan tidak ditemukan.",404);
  const order=current[0],isProvider=order.provider_id===user.sub,isCustomer=order.customer_id===user.sub;
  if(!isProvider&&!isCustomer)return fail("Kamu tidak memiliki akses ke pesanan ini.",403);
  const transitions=isProvider?{requested:["accepted","cancelled"],accepted:["in_progress","cancelled"],in_progress:["submitted"]}:{requested:["cancelled"],submitted:["completed","disputed"]};
  if(!transitions[order.status]?.includes(nextStatus))return fail("Perubahan status pesanan tidak diizinkan.",409);
  const updated=await sql`UPDATE orders SET status=${nextStatus},updated_at=now() WHERE id=${order.id} AND status=${order.status} AND ((${isProvider} AND provider_id=${user.sub}) OR (${isCustomer} AND customer_id=${user.sub})) RETURNING id,status,updated_at`;
  if(!updated.length)return fail("Status pesanan berubah. Muat ulang riwayat pesanan.",409);
  const recipient=isProvider?order.customer_id:order.provider_id;
  await sql`INSERT INTO notifications(user_id,type,title,body,reference_type,reference_id) VALUES(${recipient},'order_status','Pembaruan status pesanan',${"Status pesanan berubah menjadi "+nextStatus.replaceAll("_"," ")},'order',${order.id})`;
  return json({ok:true,message:"Status pesanan berhasil diperbarui.",data:updated[0]});
 }
 if(path==="/api/orders"&&req.method==="POST"){let user;try{user=await auth(req,env)}catch{return fail("Silakan masuk terlebih dahulu.",401)}if(!["member","customer"].includes(user.role))return fail("Akun ini tidak dapat membuat pesanan.",403);let body;try{body=await readJson(req)}catch{return fail("Format permintaan tidak valid.")}const serviceId=String(body.service_id||"");const note=String(body.note||"").trim().slice(0,1000);if(!serviceId)return fail("Pilih layanan terlebih dahulu.");const rows=await sql`SELECT id,provider_id,title,price_idr FROM services WHERE id=${serviceId} AND status='published' LIMIT 1`;if(!rows.length)return fail("Layanan tidak ditemukan.",404);if(rows[0].provider_id===user.sub)return fail("Kamu tidak dapat memesan layanan milik sendiri.");const o=rows[0];const created=await sql`INSERT INTO orders(customer_id,provider_id,service_id,title_snapshot,amount_idr,commission_idr,customer_note) VALUES(${user.sub},${o.provider_id},${o.id},${o.title},${o.price_idr},ROUND(${o.price_idr}*0.10),${note}) RETURNING id,status,amount_idr,created_at`;await sql`INSERT INTO notifications(user_id,type,title,body,reference_type,reference_id) VALUES(${o.provider_id},'order_status','Permintaan pesanan baru',${"Ada permintaan untuk layanan "+o.title},'order',${created[0].id})`;return json({ok:true,data:created[0]},201)}
 return fail("Halaman API tidak ditemukan.",404)
}
export default {async fetch(req,env){const origin=req.headers.get("origin");const allowed=(env.CORS_ORIGINS||"").split(",").map(x=>x.trim()).filter(Boolean);if(origin&&!allowed.includes(origin))return fail("Asal permintaan tidak diizinkan.",403);try{const response=await handle(req,env);if(response.status===101)return response;const headers=new Headers(response.headers);if(origin&&allowed.includes(origin)){headers.set("access-control-allow-origin",origin);headers.set("access-control-allow-headers","content-type,authorization,x-upload-id");headers.set("access-control-allow-methods","GET,POST,PUT,PATCH,DELETE,OPTIONS");headers.append("vary","Origin");}return new Response(response.body,{status:response.status,statusText:response.statusText,headers});}catch(err){console.error(JSON.stringify({message:"api request failed",method:req.method,path:new URL(req.url).pathname,error:err?.message||"unknown"}));return fail("Terjadi kendala. Silakan coba lagi.",500)}}};