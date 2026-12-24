const enc=new TextEncoder();
const digest=async value=>{const bytes=await crypto.subtle.digest("SHA-256",enc.encode(value));return [...new Uint8Array(bytes)].map(x=>x.toString(16).padStart(2,"0")).join("");};
const validEmail=value=>/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)&&value.length<=254;
const response=(data,status=200)=>new Response(JSON.stringify(data),{status,headers:{"content-type":"application/json; charset=utf-8","cache-control":"no-store","x-content-type-options":"nosniff"}});
export async function handleEmailOtpRoutes({req,path,sql,env,createSession,issueToken}){
 if(path!=="/api/auth/email-otp/request"&&path!=="/api/auth/email-otp/verify")return null;
 if(req.method!=="POST")return response({ok:false,message:"Metode tidak didukung."},405);
 let body;try{body=await req.json();}catch{return response({ok:false,message:"Format data tidak valid."},400);}
 const email=String(body.email||"").trim().toLowerCase();
 if(!validEmail(email))return response({ok:false,message:"Masukkan alamat email yang valid."},400);
 if(path.endsWith("/request")){
  const ip=req.headers.get("CF-Connecting-IP")||"unknown";
  const ipHash=await digest("email-otp-ip:"+ip);
  const ipLimit=await sql`INSERT INTO email_otp_rate_limits(key_hash,window_started_at,request_count,updated_at)
   VALUES(${ipHash},now(),1,now()) ON CONFLICT(key_hash) DO UPDATE SET
   request_count=CASE WHEN email_otp_rate_limits.window_started_at<now()-interval '15 minutes' THEN 1 ELSE email_otp_rate_limits.request_count+1 END,
   window_started_at=CASE WHEN email_otp_rate_limits.window_started_at<now()-interval '15 minutes' THEN now() ELSE email_otp_rate_limits.window_started_at END,
   updated_at=now() RETURNING request_count`;
  if(Number(ipLimit[0]?.request_count)>20)return response({ok:false,message:"Terlalu banyak permintaan. Coba lagi dalam 15 menit."},429);
  const code=String(crypto.getRandomValues(new Uint32Array(1))[0]%1000000).padStart(6,"0");
  const codeHash=await digest("kerjamudah-email-otp:"+email+":"+code+":"+String(env.OTP_HASH_SECRET||env.JWT_SECRET||""));
  const reserved=await sql`INSERT INTO email_login_otps(email,code_hash,expires_at,resend_after,window_started_at,request_count,attempts,updated_at)
   VALUES(${email},${codeHash},now()+interval '5 minutes',now()+interval '60 seconds',now(),1,0,now())
   ON CONFLICT(email) DO UPDATE SET code_hash=EXCLUDED.code_hash,expires_at=EXCLUDED.expires_at,
   resend_after=EXCLUDED.resend_after,
   request_count=CASE WHEN email_login_otps.window_started_at<now()-interval '15 minutes' THEN 1 ELSE email_login_otps.request_count+1 END,
   window_started_at=CASE WHEN email_login_otps.window_started_at<now()-interval '15 minutes' THEN now() ELSE email_login_otps.window_started_at END,
   attempts=0,consumed_at=NULL,updated_at=now()
   WHERE email_login_otps.resend_after<=now() AND (email_login_otps.window_started_at<now()-interval '15 minutes' OR email_login_otps.request_count<5)
   RETURNING email`;
  if(!reserved.length){
   const state=await sql`SELECT resend_after,window_started_at,request_count FROM email_login_otps WHERE email=${email} LIMIT 1`;
   if(state.length&&Number(state[0].request_count)>=5&&new Date(state[0].window_started_at).getTime()>Date.now()-900000)return response({ok:false,code:"RATE_LIMITED",message:"Batas permintaan OTP tercapai. Coba lagi setelah 15 menit."},429);
   const wait=state.length?Math.max(1,Math.ceil((new Date(state[0].resend_after).getTime()-Date.now())/1000)):60;
   return response({ok:false,code:"COOLDOWN",retry_after:wait,message:"Tunggu sebelum meminta OTP lagi."},429);
  }
  if((!env.BREVO_API_KEY&&!env.RESEND_API_KEY)||!env.EMAIL_FROM){
   await sql`UPDATE email_login_otps SET code_hash=NULL,resend_after=now(),updated_at=now() WHERE email=${email}`;
   return response({ok:false,code:"EMAIL_NOT_CONFIGURED",message:"Pengiriman email belum dikonfigurasi. Silakan coba lagi nanti."},503);
  }
  const htmlContent=`<div style="font-family:Arial,sans-serif;color:#241b35"><h2>Kode masuk KerjaMudah</h2><p>Gunakan kode berikut untuk masuk. Kode berlaku selama 5 menit.</p><div style="font-size:32px;font-weight:700;letter-spacing:8px;padding:16px 0">${code}</div><p>Jangan bagikan kode ini kepada siapa pun.</p></div>`;
  // Prefer Brevo when configured; retain Resend temporarily as a safe fallback during migration.
  const sent=env.BREVO_API_KEY
   ? await fetch("https://api.brevo.com/v3/smtp/email",{method:"POST",headers:{"api-key":env.BREVO_API_KEY,"content-type":"application/json"},body:JSON.stringify({sender:{name:"KerjaMudah",email:env.EMAIL_FROM},to:[{email}],subject:"Kode masuk KerjaMudah",htmlContent})})
   : await fetch("https://api.resend.com/emails",{method:"POST",headers:{authorization:"Bearer "+env.RESEND_API_KEY,"content-type":"application/json"},body:JSON.stringify({from:env.EMAIL_FROM,to:[email],subject:"Kode masuk KerjaMudah",html:htmlContent})});
  if(!sent.ok){await sql`UPDATE email_login_otps SET code_hash=NULL,resend_after=now(),updated_at=now() WHERE email=${email}`;return response({ok:false,code:"EMAIL_SEND_FAILED",message:"Email OTP belum berhasil dikirim. Silakan coba lagi."},502);}
  return response({ok:true,data:{email,expires_in:300,resend_after:60,message:"Jika alamat email dapat menerima pesan, kode OTP telah dikirim. Periksa Inbox dan folder Spam."}});
 }
 const otp=String(body.otp||"").trim();
 if(!/^\d{6}$/.test(otp))return response({ok:false,message:"Masukkan kode OTP enam digit."},400);
 const intent=body.intent==="register"?"register":"login";
 const requestedName=String(body.full_name||"").trim().slice(0,100);
 if(intent==="register"&&requestedName.length<2)return response({ok:false,message:"Nama lengkap minimal 2 karakter."},400);
 const rows=await sql`SELECT code_hash,expires_at,attempts FROM email_login_otps WHERE email=${email} LIMIT 1`;
 if(!rows.length||!rows[0].code_hash||new Date(rows[0].expires_at).getTime()<=Date.now())return response({ok:false,message:"Kode OTP kedaluwarsa atau tidak tersedia. Minta kode baru."},400);
 if(Number(rows[0].attempts)>=5)return response({ok:false,message:"Batas percobaan kode tercapai. Minta OTP baru."},429);
 const candidate=await digest("kerjamudah-email-otp:"+email+":"+otp+":"+String(env.OTP_HASH_SECRET||env.JWT_SECRET||""));
 if(candidate!==rows[0].code_hash){
  await sql`UPDATE email_login_otps SET attempts=attempts+1,updated_at=now() WHERE email=${email}`;
  return response({ok:false,message:"Kode OTP salah. Periksa kembali kode yang kamu terima."},400);
 }
 const found=await sql`SELECT id,email,full_name,role,is_active FROM users WHERE lower(email)=${email} LIMIT 1`;
 if(intent==="register"&&found.length)return response({ok:false,message:"Email sudah terdaftar. Silakan masuk menggunakan email tersebut."},409);
 if(intent==="login"&&!found.length)return response({ok:false,message:"Email belum terdaftar. Silakan buat akun terlebih dahulu."},404);
 if(found.length&&!found[0].is_active)return response({ok:false,message:"Akun ini tidak aktif. Hubungi bantuan KerjaMudah."},403);
 const claimed=await sql`UPDATE email_login_otps SET code_hash=NULL,consumed_at=now(),updated_at=now() WHERE email=${email} AND code_hash=${candidate} AND consumed_at IS NULL AND expires_at>now() RETURNING email`;
 if(!claimed.length)return response({ok:false,message:"Kode OTP sudah digunakan. Minta kode baru jika perlu."},400);
 let user;
 if(found.length){
  user={id:found[0].id,email:found[0].email,full_name:found[0].full_name,role:found[0].role};
 }else{
  const displayName=intent==="register"?requestedName:(email.split("@")[0].replace(/[._-]+/g," ").trim().slice(0,100)||"Pengguna KerjaMudah");
  const phone=String(body.phone||"").trim().slice(0,24)||null;
  const rows=await sql`WITH new_user AS (
   INSERT INTO users(email,password_hash,full_name,phone,role) VALUES(${email},NULL,${displayName},${phone},'member')
   RETURNING id,email,full_name,role
  ), new_profile AS (INSERT INTO user_profiles(user_id) SELECT id FROM new_user RETURNING user_id)
  SELECT id,email,full_name,role FROM new_user`;
  user=rows[0];
 }
 const session=await createSession(sql,user,req);
 return response({ok:true,data:{token:await issueToken(user,env,session.id),refresh_token:session.refreshToken,user}});
}
