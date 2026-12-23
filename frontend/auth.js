(() => {
"use strict";
const useTestApi=location.hostname.includes("feat-social-purple-redesign")||location.hostname==="localhost"||location.protocol==="capacitor:";
const API_BASE=window.KERJAMUDAH_API_BASE||(useTestApi?"https://kerjamudah-api-test.haryantobagus13.workers.dev":"https://kerjamudah-api.haryantobagus13.workers.dev");
const FIREBASE_API_KEY="AIzaSyAabv2co67g_-D1E3O9USPfCK2I2Xyr8bc";
const form=document.getElementById("registerForm")||document.getElementById("loginForm");
const kind=document.getElementById("registerForm")?"register":"login";
const statusEl=document.querySelector("#status");
const submitButton=form?.querySelector('button[type="submit"]');
const draftKey="km_pending_registration";
const fields=["full_name","email","phone"];
const apiError=async response=>{const data=await response.json().catch(()=>({}));return data.error?.message||data.message||"Permintaan belum berhasil."};
async function firebase(path,body){
 const response=await fetch("https://identitytoolkit.googleapis.com/v1/"+path+"?key="+FIREBASE_API_KEY,{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify(body)});
 const data=await response.json().catch(()=>({}));
 if(!response.ok)throw new Error(data.error?.message||"FIREBASE_REQUEST_FAILED");
 return data;
}
async function backend(path,body){
 const response=await fetch(API_BASE+"/api/auth/"+path,{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify(body)});
 const data=await response.json().catch(()=>null);
 if(!response.ok||!data?.ok||!data.data?.token)throw Object.assign(new Error(data?.message||"Permintaan ke server belum berhasil."),{status:response.status});
 return data.data;
}
function saveSession(data){
 localStorage.setItem("km_token",data.token);
 if(data.refresh_token)localStorage.setItem("km_refresh_token",data.refresh_token);
 if(data.user)localStorage.setItem("km_user",JSON.stringify(data.user));
 try{sessionStorage.removeItem("km_register_draft")}catch{}
 localStorage.removeItem(draftKey);
 const requested=new URLSearchParams(location.search).get("next")||localStorage.getItem("km_after_login")||"./index.html";
 const destination=window.KM_SESSION?.safeNext(requested)||"./index.html";
 localStorage.removeItem("km_after_login");
 if(statusEl)statusEl.textContent="Berhasil. Membuka KerjaMudah...";
 location.replace(destination);
}
document.querySelectorAll("[data-toggle]").forEach(button=>button.addEventListener("click",()=>{
 const input=document.getElementById(button.dataset.toggle);if(!input)return;
 input.type=input.type==="password"?"text":"password";
 button.textContent=input.type==="text"?"Sembunyi":"Lihat";
}));
const pass=form?.elements.namedItem("password"),confirm=form?.elements.namedItem("confirm_password");
function matches(){
 if(!confirm||!pass)return true;
 const ok=pass.value===confirm.value;
 confirm.setCustomValidity(ok?"":"Kata sandi dan ulangannya harus sama.");
 const hint=document.getElementById("passwordMatch");
 if(hint&&confirm.value)hint.textContent=ok?"Kata sandi sudah sama.":"Kata sandi belum sama.";
 return ok;
}
pass?.addEventListener("input",matches);confirm?.addEventListener("input",matches);
const forgotButton=document.getElementById("forgotPassword");
forgotButton?.addEventListener("click",async()=>{
 const email=String(form?.elements.namedItem("email")?.value||"").trim().toLowerCase();
 if(!email){if(statusEl)statusEl.textContent="Masukkan alamat email terlebih dahulu untuk menerima tautan reset kata sandi.";form?.elements.namedItem("email")?.focus();return;}
 forgotButton.disabled=true;
 if(statusEl)statusEl.textContent="Meminta tautan reset kata sandi...";
 try{
  await firebase("accounts:sendOobCode",{requestType:"PASSWORD_RESET",email});
  if(statusEl)statusEl.textContent="Jika email terdaftar, tautan untuk mengatur ulang kata sandi sudah diminta. Periksa Inbox, Spam, dan folder Promosi.";
 }catch(error){
  const code=String(error.message||"");
  if(statusEl)statusEl.textContent=code==="EMAIL_NOT_FOUND"?"Email tersebut belum terdaftar. Periksa kembali atau buat akun baru.":(error.message||"Tautan reset kata sandi belum dapat dikirim.");
 }finally{forgotButton.disabled=false}
});
const resendButton=document.getElementById("resendVerification");
const resendCooldownKey="km_verify_resend_after";
let resendTimer=null;
function startResendCooldown(seconds=60){
 const until=Date.now()+seconds*1000;
 try{localStorage.setItem(resendCooldownKey,String(until))}catch{}
 if(resendTimer)clearInterval(resendTimer);
 const tick=()=>{
  let remaining=0;try{remaining=Math.max(0,Math.ceil((Number(localStorage.getItem(resendCooldownKey)||0)-Date.now())/1000))}catch{}
  if(resendButton){resendButton.disabled=remaining>0;resendButton.textContent=remaining>0?("Kirim lagi dalam "+remaining+" detik"):"Kirim verifikasi";}
  if(!remaining&&resendTimer){clearInterval(resendTimer);resendTimer=null}
 };
 tick();if(!resendTimer)resendTimer=setInterval(tick,1000);
}
if(resendButton)startResendCooldown(0);
resendButton?.addEventListener("click",async()=>{
 const email=String(document.getElementById("resendEmail")?.value||form?.elements.namedItem("email")?.value||"").trim().toLowerCase();
 const password=String(document.getElementById("resendPassword")?.value||form?.elements.namedItem("password")?.value||"");
 if(!email||!password){if(statusEl)statusEl.textContent="Isi email dan kata sandi akun, lalu tekan Kirim verifikasi.";return;}
 resendButton.disabled=true;
 if(statusEl)statusEl.textContent="Meminta tautan verifikasi baru...";
 try{
  const signed=await firebase("accounts:signInWithPassword",{email,password,returnSecureToken:true});
  const lookup=await firebase("accounts:lookup",{idToken:signed.idToken});
  const user=lookup.users?.[0];
  if(!user)throw new Error("Akun tidak ditemukan. Periksa kembali email dan kata sandi.");
  if(user.emailVerified){if(statusEl)statusEl.textContent="Email ini sudah terverifikasi. Silakan tekan Masuk ke akun.";resendButton.disabled=false;resendButton.textContent="Kirim verifikasi";return;}
  await firebase("accounts:sendOobCode",{requestType:"VERIFY_EMAIL",idToken:signed.idToken});
  startResendCooldown(60);
  if(statusEl)statusEl.textContent="Tautan verifikasi sudah diminta. Tunggu 60 detik sebelum meminta lagi. Periksa Inbox, Spam, dan folder Promosi.";
 }catch(error){if(statusEl)statusEl.textContent=error.message||"Email verifikasi belum dapat dikirim. Periksa email dan kata sandi.";resendButton.disabled=false;resendButton.textContent="Kirim verifikasi"}
});
if(kind==="register"&&form){
 try{const old=JSON.parse(sessionStorage.getItem("km_register_draft")||"{}");fields.forEach(name=>{const input=form.elements.namedItem(name);if(input&&old[name])input.value=old[name];})}catch{}
 const remember=()=>{const value={};fields.forEach(name=>value[name]=String(form.elements.namedItem(name)?.value||""));try{sessionStorage.setItem("km_register_draft",JSON.stringify(value))}catch{}};
 fields.forEach(name=>form.elements.namedItem(name)?.addEventListener("input",remember));
}
form?.addEventListener("submit",async event=>{
 event.preventDefault();if(!form.reportValidity()||!matches())return;
 const values=new FormData(form);
 const email=String(values.get("email")||"").trim().toLowerCase();
 const password=String(values.get("password")||"");
 if(submitButton)submitButton.disabled=true;
 try{
  if(kind==="register"){
   if(password!==String(values.get("confirm_password")||""))throw new Error("Kata sandi dan ulangannya harus sama.");
   if(statusEl)statusEl.textContent="Membuat akun dan menyiapkan email verifikasi...";
   const created=await firebase("accounts:signUp",{email,password,returnSecureToken:true});
   const panel=document.getElementById("verificationPanel");
   if(panel)panel.hidden=false;
   const resendEmail=document.getElementById("resendEmail");
   if(resendEmail)resendEmail.value=email;
   await firebase("accounts:sendOobCode",{requestType:"VERIFY_EMAIL",idToken:created.idToken});
   startResendCooldown(60);
   const draft={full_name:String(values.get("full_name")||"").trim(),email,phone:String(values.get("phone")||"").trim()};
   localStorage.setItem(draftKey,JSON.stringify(draft));
   if(statusEl)statusEl.textContent="Email verifikasi sudah dikirim. Buka tautan di email, lalu masuk kembali ke KerjaMudah. Jika belum masuk, isi kata sandi pada bagian Verifikasi Email dan tekan Kirim verifikasi.";
   form.reset();
   return;
  }
  if(statusEl)statusEl.textContent="Memeriksa akun dan status email...";
  let firebaseUser=null;
  try{
   const signed=await firebase("accounts:signInWithPassword",{email,password,returnSecureToken:true});
   const lookup=await firebase("accounts:lookup",{idToken:signed.idToken});
   firebaseUser=lookup.users?.[0]||null;
   if(firebaseUser&&!firebaseUser.emailVerified){
    throw new Error("Email belum diverifikasi. Buka halaman Daftar untuk mengirim ulang tautan verifikasi, lalu periksa Inbox atau folder Spam.");
   }
   if(firebaseUser?.emailVerified){
    let result;
    const pending=JSON.parse(localStorage.getItem(draftKey)||"{}");
    if(pending.email===email&&pending.full_name){
     try{result=await backend("register",{...pending,password,firebase_id_token:signed.idToken})}
     catch(error){if(error.status!==409)throw error;result=await backend("login",{email,password})}
    }else{
     result=await backend("login",{email,password});
    }
    saveSession(result);return;
   }
  }catch(error){
   const code=String(error.message||"");
   if(firebaseUser||!["EMAIL_NOT_FOUND","USER_NOT_FOUND"].includes(code))throw error;
  }
  // Legacy accounts created before Firebase verification remain able to sign in.
  const legacy=await backend("login",{email,password});
  saveSession(legacy);
 }catch(error){
 if(kind==="register"&&String(error.message||"").includes("EMAIL_EXISTS")){
  const panel=document.getElementById("verificationPanel");
  if(panel)panel.hidden=false;
  startResendCooldown(0);
  const resendEmail=document.getElementById("resendEmail");
  if(resendEmail)resendEmail.value=email;
  if(statusEl)statusEl.textContent="Email ini sudah terdaftar. Jika belum diverifikasi, isi kata sandi pada bagian Verifikasi Email lalu tekan Kirim verifikasi.";
 }else if(statusEl)statusEl.textContent=error.message||"Terjadi kendala. Silakan coba lagi.";
}
 finally{if(submitButton)submitButton.disabled=false}
});
})();