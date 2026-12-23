(() => {
"use strict";
const useTestApi=location.hostname.includes("feat-social-purple-redesign")||location.hostname==="localhost"||location.protocol==="capacitor:";
const API_BASE=window.KERJAMUDAH_API_BASE||(useTestApi?"https://kerjamudah-api-test.haryantobagus13.workers.dev":"https://kerjamudah-api.haryantobagus13.workers.dev");
const FIREBASE_API_KEY="AIzaSyAabv2co67g_-D1E3O9USPfCK2I2Xyr8bc";
const registerForm=document.getElementById("registerForm");
const loginForm=document.getElementById("loginForm");
const form=registerForm||loginForm;
const kind=registerForm?"register":"login";
const statusEl=document.getElementById("status");
const submitButton=form?.querySelector('button[type="submit"]');
let otpRequested=false,otpCountdown=null,otpSeconds=0;
const otpGroup=document.getElementById("emailOtpCodeGroup");
const otpInput=loginForm?.elements.namedItem("otp");
const otpResend=document.getElementById("emailOtpResend");
const otpSubmit=document.getElementById("emailOtpSubmit");
const otpEmailInput=loginForm?.elements.namedItem("email");
otpEmailInput?.addEventListener("input",()=>{
 if(!otpRequested)return;
 otpRequested=false;
 if(otpGroup)otpGroup.hidden=true;
 if(otpInput)otpInput.value="";
 if(otpSubmit)otpSubmit.textContent="Kirim OTP";
 if(otpResend)otpResend.hidden=true;
 if(otpCountdown){clearInterval(otpCountdown);otpCountdown=null;}
});

async function requestEmailOtp(email){
 if(otpSubmit)otpSubmit.disabled=true;
 if(statusEl)statusEl.textContent="Mengirim kode OTP ke email...";
 try{
  const response=await fetch(API_BASE+"/api/auth/email-otp/request",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({email})});
  const data=await response.json().catch(()=>({}));
  if(!response.ok||!data.ok){
   if(response.status===429&&Number(data.retry_after)>0)startOtpCountdown(Number(data.retry_after));
   throw new Error(data.message||"Email OTP belum berhasil dikirim. Silakan coba lagi.");
  }
  otpRequested=true;
  if(otpGroup)otpGroup.hidden=false;
  if(otpSubmit)otpSubmit.textContent="Verifikasi & Masuk";
  if(otpResend){otpResend.hidden=false;otpResend.disabled=true;}
  startOtpCountdown(Number(data.data?.resend_after)||60);
  if(statusEl)statusEl.textContent="Kode OTP dikirim jika email dapat menerima pesan. Periksa Inbox, Spam, atau Promosi.";
  otpInput?.focus();
 }catch(error){if(statusEl)statusEl.textContent=error.message||"Pengiriman OTP gagal. Tekan Coba lagi.";if(!otpRequested&&otpSubmit)otpSubmit.textContent="Coba lagi";if(otpRequested&&otpResend){otpResend.hidden=false;otpResend.disabled=false;otpResend.textContent="Coba lagi";}}
 finally{if(otpSubmit)otpSubmit.disabled=false;}
}
function startOtpCountdown(seconds){
 if(otpCountdown)clearInterval(otpCountdown);
 otpSeconds=Math.max(0,Math.min(900,Math.floor(seconds)));
 const tick=()=>{
  if(otpResend){otpResend.disabled=otpSeconds>0;otpResend.textContent=otpSeconds>0?"Kirim ulang dalam "+otpSeconds+" detik":"Kirim ulang OTP";}
  if(otpSeconds<=0){if(otpCountdown)clearInterval(otpCountdown);otpCountdown=null;return;}
  otpSeconds--;
 };
 tick();
 if(otpSeconds>0)otpCountdown=setInterval(tick,1000);
}
async function verifyEmailOtp(email,otp){
 if(otpSubmit)otpSubmit.disabled=true;
 if(statusEl)statusEl.textContent="Memverifikasi kode OTP...";
 try{
  const response=await fetch(API_BASE+"/api/auth/email-otp/verify",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({email,otp})});
  const data=await response.json().catch(()=>({}));
  if(!response.ok||!data.ok||!data.data?.token)throw new Error(data.message||"Kode OTP belum dapat diverifikasi.");
  saveSession(data.data);
 }catch(error){if(statusEl)statusEl.textContent=error.message||"Verifikasi gagal. Periksa kode dan coba lagi.";}
 finally{if(otpSubmit)otpSubmit.disabled=false;}
}
otpResend?.addEventListener("click",()=>{
 const email=String(loginForm?.elements.namedItem("email")?.value||"").trim().toLowerCase();
 if(email)requestEmailOtp(email);
});

const apiError=async response=>{const data=await response.json().catch(()=>({}));return data.error?.message||data.message||"Permintaan belum berhasil.";};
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
 localStorage.removeItem("km_pending_registration");
 try{sessionStorage.removeItem("km_register_draft")}catch{}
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
document.getElementById("forgotPassword")?.addEventListener("click",async()=>{
 const email=String(loginForm?.elements.namedItem("email")?.value||"").trim().toLowerCase();
 if(!email){if(statusEl)statusEl.textContent="Masukkan alamat email terlebih dahulu untuk menerima tautan reset kata sandi.";loginForm?.elements.namedItem("email")?.focus();return;}
 const button=document.getElementById("forgotPassword");button.disabled=true;
 if(statusEl)statusEl.textContent="Meminta tautan reset kata sandi...";
 try{
  await firebase("accounts:sendOobCode",{requestType:"PASSWORD_RESET",email});
  if(statusEl)statusEl.textContent="Jika email terdaftar, tautan reset kata sandi sudah diminta. Periksa Inbox dan folder Spam.";
 }catch(error){
  if(statusEl)statusEl.textContent=error.message==="EMAIL_NOT_FOUND"?"Email tersebut belum terdaftar. Periksa kembali alamat email.":(error.message||"Tautan reset kata sandi belum dapat dikirim.");
 }finally{button.disabled=false;}
});
form?.addEventListener("submit",async event=>{
 event.preventDefault();if(!form.reportValidity()||!matches())return;
 const values=new FormData(form);
 const email=String(values.get("email")||"").trim().toLowerCase();
 if(kind==="login"){
  if(!otpRequested){await requestEmailOtp(email);return;}
  const otp=String(values.get("otp")||"").trim();
  if(!/^\d{6}$/.test(otp)){if(statusEl)statusEl.textContent="Masukkan kode OTP enam digit.";otpInput?.focus();return;}
  await verifyEmailOtp(email,otp);return;
 }
 const password=String(values.get("password")||"");
 if(submitButton)submitButton.disabled=true;
 try{
  if(kind==="register"){
   const full_name=String(values.get("full_name")||"").trim();
   const phone=String(values.get("phone")||"").trim();
   if(password.length<10)throw new Error("Kata sandi harus minimal 10 karakter.");
   if(statusEl)statusEl.textContent="Membuat akun KerjaMudah...";
   const created=await firebase("accounts:signUp",{email,password,returnSecureToken:true});
   const result=await backend("register",{full_name,email,phone,password,firebase_id_token:created.idToken});
   saveSession(result);return;
  }
  if(statusEl)statusEl.textContent="Memeriksa email dan kata sandi...";
  let result;
  try{
   // Firebase authenticates the email credential; email-link verification is not required.
   await firebase("accounts:signInWithPassword",{email,password,returnSecureToken:true});
   result=await backend("login",{email,password});
  }catch(firebaseOrBackendError){
   // Existing KerjaMudah accounts created before Firebase integration remain supported.
   if(firebaseOrBackendError.status)throw firebaseOrBackendError;
   result=await backend("login",{email,password});
  }
  saveSession(result);
 }catch(error){
  const code=String(error.message||"");
  let message=error.message||"Terjadi kendala. Silakan coba lagi.";
  if(code==="EMAIL_EXISTS")message="Email ini sudah memiliki akun. Silakan kembali ke halaman masuk.";
  else if(code==="INVALID_PASSWORD"||code==="INVALID_LOGIN_CREDENTIALS")message="Email atau kata sandi salah.";
  else if(code==="EMAIL_NOT_FOUND"||code==="USER_NOT_FOUND")message="Email belum terdaftar. Silakan buat akun terlebih dahulu.";
  if(statusEl)statusEl.textContent=message;
 }finally{if(submitButton)submitButton.disabled=false;}
});
})();