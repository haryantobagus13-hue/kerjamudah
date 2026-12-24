(() => {
"use strict";
const useTestApi=(location.hostname!=="kerjamudah.pages.dev"&&location.hostname.endsWith(".kerjamudah.pages.dev"))||location.hostname==="localhost"||location.protocol==="capacitor:";
const API_BASE=window.KERJAMUDAH_API_BASE||(useTestApi?"https://kerjamudah-api-test.haryantobagus13.workers.dev":"https://kerjamudah-api.haryantobagus13.workers.dev");
const FIREBASE_API_KEY="AIzaSyAabv2co67g_-D1E3O9USPfCK2I2Xyr8bc";
const registerForm=document.getElementById("registerForm");
const loginForm=document.getElementById("loginForm");
const form=registerForm||loginForm;
const kind=registerForm?"register":"login";
const statusEl=document.getElementById("status");
const submitButton=form?.querySelector('button[type="submit"]');

async function loadNativeGoogleAuth(){
 const module=await import("./vendor/native-auth/native-auth.js");
 const nativeAuth=module.FirebaseAuthentication;
 if(!nativeAuth?.signInWithGoogle||!nativeAuth?.getIdToken)throw new Error("Modul login Google native belum tersedia di APK ini. Buat ulang APK terbaru.");
 return nativeAuth;
}
async function completeNativeGoogleLogin(nativeAuth){
 const tokenResult=await nativeAuth.getIdToken({forceRefresh:true});
 const idToken=tokenResult?.token;
 if(!idToken)throw new Error("Token Google tidak diterima. Silakan ulangi login.");
 const result=await backend("google",{firebase_id_token:idToken});
 saveSession(result);
}
async function resumePendingNativeGoogleLogin(){
 if(!window.Capacitor?.isNativePlatform?.())return;
 try{
  const nativeAuth=await loadNativeGoogleAuth();
  const pending=await nativeAuth.getPendingAuthResult();
  if(pending?.user)await completeNativeGoogleLogin(nativeAuth);
 }catch(error){
  if(error?.code&&error.code!=="NO_PENDING_AUTH_RESULT")console.warn("Pending Google sign-in was not resumed:",error);
 }
}
async function googleLogin(){
 const button=document.getElementById("googleLogin");
 if(button)button.disabled=true;
 if(statusEl)statusEl.textContent="Menghubungkan ke Google...";
 try{
  const isNative=!!window.Capacitor?.isNativePlatform?.();
  if(isNative){
   const nativeAuth=await loadNativeGoogleAuth();
   await Promise.race([nativeAuth.signInWithGoogle(),new Promise((_,reject)=>setTimeout(()=>reject(Object.assign(new Error("Google belum merespons setelah 45 detik. Tutup jendela login lalu coba lagi."),{code:"GOOGLE_SIGN_IN_TIMEOUT"})),45000))]);
   if(statusEl)statusEl.textContent="Memverifikasi akun Google...";
   await completeNativeGoogleLogin(nativeAuth);
   return;
  }
  const appSdk=await import("https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js");
  const authSdk=await import("https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js");
  const app=appSdk.initializeApp({apiKey:FIREBASE_API_KEY,authDomain:"kerjamudah.firebaseapp.com",projectId:"kerjamudah"},"kerjamudah-google-auth");
  const firebaseAuth=authSdk.getAuth(app);
  const provider=new authSdk.GoogleAuthProvider();
  provider.setCustomParameters({prompt:"select_account"});
  const credential=await authSdk.signInWithPopup(firebaseAuth,provider);
  const idToken=await credential.user.getIdToken(true);
  const result=await backend("google",{firebase_id_token:idToken});
  saveSession(result);
 }catch(error){
  const code=String(error.code||error.message||"");
  let message="Login Google belum berhasil. Periksa koneksi internet lalu coba lagi.";
  if(code.includes("auth/unauthorized-domain"))message="Domain KerjaMudah belum diizinkan di Firebase Authentication.";
  else if(code.includes("auth/operation-not-allowed"))message="Login Google belum diaktifkan pada Firebase Authentication.";
  else if(code.includes("auth/popup-closed-by-user")||code.includes("SIGN_IN_CANCELED"))message="Proses login Google dibatalkan. Silakan coba lagi.";
  else if(code.includes("auth/popup-blocked"))message="Pop-up login Google diblokir browser. Izinkan pop-up lalu coba lagi.";
  else if(code.includes("auth/network-request-failed"))message="Koneksi internet terputus. Periksa jaringan lalu coba lagi.";
  else if(code.includes("OPERATION_NOT_ALLOWED"))message="Login Google belum diaktifkan pada Firebase Authentication. Aktifkan penyedia Google di Firebase Console.";
  else if(code.includes("GOOGLE_SIGN_IN_TIMEOUT"))message=error.message;
  else if(code.includes("CREDENTIAL_NOT_AVAILABLE")||code.includes("DEVELOPER_ERROR")||code.includes("10")){
   message="Google Sign-In belum siap. SHA-1 sertifikat APK dan konfigurasi Google di Firebase perlu dilengkapi.";
  }else if(error.message)message=error.message;
  if(statusEl)statusEl.textContent=message;
 }finally{if(button)button.disabled=false;}
}
document.getElementById("googleLogin")?.addEventListener("click",googleLogin);
resumePendingNativeGoogleLogin();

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
let otpRequested=false,otpCooldownTimer=null;
const otpStep=document.getElementById("otpStep"),otpInput=document.getElementById("emailOtp"),resendButton=document.getElementById("resendOtp");
function startOtpCooldown(seconds=60){
 if(!resendButton)return;
 clearInterval(otpCooldownTimer);let left=Math.max(1,Number(seconds)||60);resendButton.disabled=true;
 const tick=()=>{resendButton.textContent="Kirim ulang dalam "+left+" detik";if(left<=0){clearInterval(otpCooldownTimer);resendButton.disabled=false;resendButton.textContent="Kirim ulang OTP";return;}left--;};
 tick();otpCooldownTimer=setInterval(tick,1000);
}
async function requestEmailOtp(email){
 const response=await fetch(API_BASE+"/api/auth/email-otp/request",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({email})});
 const data=await response.json().catch(()=>null);
 if(!response.ok||!data?.ok){const error=new Error(data?.message||"Kode OTP belum berhasil dikirim.");error.retryAfter=data?.retry_after;error.code=data?.code;throw error;}
 otpRequested=true;if(otpStep)otpStep.hidden=false;if(otpInput)otpInput.required=true;
 if(submitButton)submitButton.textContent=kind==="register"?"Verifikasi & buat akun":"Verifikasi & masuk";
 if(statusEl)statusEl.textContent="Kode OTP telah dikirim. Periksa Inbox dan folder Spam.";
 startOtpCooldown(data.data?.resend_after||60);otpInput?.focus();
}
async function verifyEmailOtp(email,values){
 const payload={email,otp:String(values.get("otp")||"").trim(),intent:kind==="register"?"register":"login"};
 if(kind==="register"){payload.full_name=String(values.get("full_name")||"").trim();payload.phone=String(values.get("phone")||"").trim();}
 const response=await fetch(API_BASE+"/api/auth/email-otp/verify",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify(payload)});
 const data=await response.json().catch(()=>null);
 if(!response.ok||!data?.ok||!data.data?.token)throw new Error(data?.message||"Verifikasi OTP belum berhasil.");
 saveSession(data.data);
}
resendButton?.addEventListener("click",async()=>{
 const email=String(form?.elements.namedItem("email")?.value||"").trim().toLowerCase();if(!email)return;
 resendButton.disabled=true;
 try{await requestEmailOtp(email);}catch(error){const retryable=["EMAIL_SEND_FAILED","EMAIL_NOT_CONFIGURED"].includes(error.code);if(statusEl)statusEl.textContent=retryable?"Coba lagi. Kode OTP belum berhasil dikirim.":error.message||"Coba lagi.";const wait=Number(error.retryAfter||0);if(wait>0)startOtpCooldown(wait);else{resendButton.disabled=false;resendButton.textContent="Coba lagi";}}
});
form?.elements.namedItem("email")?.addEventListener("input",()=>{
 if(!otpRequested)return;
 otpRequested=false;clearInterval(otpCooldownTimer);
 if(otpStep)otpStep.hidden=true;if(otpInput){otpInput.required=false;otpInput.value="";}
 if(resendButton){resendButton.disabled=true;resendButton.textContent="Kirim ulang dalam 60 detik";}
 if(submitButton)submitButton.textContent="Kirim OTP";
 if(statusEl)statusEl.textContent="Email berubah. Minta kode OTP baru untuk alamat email ini.";
});
form?.addEventListener("submit",async event=>{
 event.preventDefault();if(!form.reportValidity())return;
 const values=new FormData(form),email=String(values.get("email")||"").trim().toLowerCase();if(!email)return;
 if(kind==="register"&&String(values.get("full_name")||"").trim().length<2){if(statusEl)statusEl.textContent="Masukkan nama lengkap minimal 2 karakter.";return;}
 if(submitButton)submitButton.disabled=true;
 try{
  if(!otpRequested){if(statusEl)statusEl.textContent="Mengirim kode OTP...";await requestEmailOtp(email);}
  else{if(!/^\d{6}$/.test(String(values.get("otp")||"").trim()))throw new Error("Masukkan kode OTP enam digit.");if(statusEl)statusEl.textContent="Memverifikasi kode OTP...";await verifyEmailOtp(email,values);}
 }catch(error){const retryable=["EMAIL_SEND_FAILED","EMAIL_NOT_CONFIGURED"].includes(error.code);if(statusEl)statusEl.textContent=retryable?"Coba lagi. Kode OTP belum berhasil dikirim.":error.message||"Terjadi kendala. Silakan coba lagi.";if(retryable&&!otpRequested&&submitButton)submitButton.textContent="Coba lagi";}
 finally{if(submitButton)submitButton.disabled=false;}
});
})();