(() => {
"use strict";
const useTestApi=(location.hostname!=="kerjamudah.pages.dev"&&location.hostname.endsWith(".kerjamudah.pages.dev"))||(location.hostname==="localhost"&&location.protocol!=="capacitor:");
const API_BASE=window.KERJAMUDAH_API_BASE||(useTestApi?"https://kerjamudah-api-test.haryantobagus13.workers.dev":"https://kerjamudah-api.haryantobagus13.workers.dev");
const FIREBASE_API_KEY="AIzaSyAabv2co67g_-D1E3O9USPfCK2I2Xyr8bc";
const registerForm=document.getElementById("registerForm");
const loginForm=document.getElementById("loginForm");
const form=registerForm||loginForm;
const kind=registerForm?"register":"login";
// Detect the packaged Capacitor Android WebView before choosing the web redirect flow.
// The WebView user-agent fallback protects the APK if the bridge reports its platform late.
function isNativeCapacitorApp(){
 const capacitor=window.Capacitor;
 try{
  if(capacitor?.isNativePlatform?.()===true)return true;
  if(capacitor?.getPlatform?.()==="android")return true;
 }catch{}
 return Boolean(capacitor)&&/Android/i.test(navigator.userAgent||"")&&/;\s*wv\)/i.test(navigator.userAgent||"");
}
const statusEl=document.getElementById("status");
const submitButton=form?.querySelector('button[type="submit"]');
async function loadNativeGoogleAuth(){
 const module=await import("./vendor/native-auth/native-auth.js");
 const nativeAuth=module.FirebaseAuthentication;
 if(!nativeAuth?.signInWithGoogle||!nativeAuth?.getIdToken)throw new Error("Modul login Google native belum tersedia di APK ini. Buat ulang APK terbaru.");
 return nativeAuth;
}
function firebaseTokenEmail(token){
 try{
  const part=String(token||"").split(".")[1];if(!part)return "";
  const normalized=part.replace(/-/g,"+").replace(/_/g,"/");
  const payload=JSON.parse(atob(normalized+"=".repeat((4-normalized.length%4)%4)));
  return String(payload.email||"").trim().toLowerCase();
 }catch{return ""}
}
function googleBackendFailure(error,email=""){
 const account=email?"Akun Google "+email+" sudah terverifikasi. ":"";
 if(error?.status===402)return account+"Server KerjaMudah belum dapat membuat sesi karena database menolak permintaan (HTTP 402). Coba lagi setelah layanan database pulih.";
 if(error?.status===503||error?.status>=500)return account+"Layanan KerjaMudah sedang bermasalah. Akun Google tetap aman; silakan coba lagi nanti.";
 return error?.message||"Login Google belum berhasil. Silakan coba lagi.";
}
async function completeNativeGoogleLogin(nativeAuth){
 const tokenResult=await nativeAuth.getIdToken({forceRefresh:true});
 const idToken=tokenResult?.token;
 if(!idToken)throw new Error("Token Google tidak diterima. Silakan ulangi login.");
 const email=firebaseTokenEmail(idToken);
 if(statusEl&&email)statusEl.textContent="Akun Google terpilih: "+email+". Menyiapkan sesi KerjaMudah...";
 try{saveSession(await backend("google",{firebase_id_token:idToken}));}
 catch(error){error.googleEmail=email;throw error;}
}
async function resumePendingNativeGoogleLogin(){
 if(!isNativeCapacitorApp())return;
 try{const nativeAuth=await loadNativeGoogleAuth();const pending=await nativeAuth.getPendingAuthResult();if(pending?.user)await completeNativeGoogleLogin(nativeAuth);}
 catch(error){
  if(error?.code==="NO_PENDING_AUTH_RESULT")return;
  console.warn("Pending Google sign-in was not resumed:",error);
  if(statusEl)statusEl.textContent=googleBackendFailure(error,error?.googleEmail||"");
 }
}
async function getWebFirebaseAuth(){
 const appSdk=await import("https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js");
 const authSdk=await import("https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js");
 const app=appSdk.initializeApp({apiKey:FIREBASE_API_KEY,authDomain:"kerjamudah.firebaseapp.com",projectId:"kerjamudah"},"kerjamudah-google-auth");
 return {authSdk,firebaseAuth:authSdk.getAuth(app)};
}
async function resumeWebGoogleRedirect(){
 if(isNativeCapacitorApp())return;
 try{
  const {authSdk,firebaseAuth}=await getWebFirebaseAuth();
  const credential=await authSdk.getRedirectResult(firebaseAuth);
  if(credential?.user){
   const email=String(credential.user.email||"").trim().toLowerCase();
   if(statusEl)statusEl.textContent=email?"Akun Google terpilih: "+email+". Menyiapkan sesi KerjaMudah...":"Memverifikasi akun Google...";
   try{saveSession(await backend("google",{firebase_id_token:await credential.user.getIdToken(true)}));}
   catch(error){error.googleEmail=email;throw error;}
  }
 }catch(error){
  if(statusEl)statusEl.textContent=error?.code?.includes("unauthorized-domain")
   ?"Domain KerjaMudah belum diizinkan di Firebase Authentication."
   :googleBackendFailure(error,error?.googleEmail||"");
 }
}
async function googleLogin(){
 const button=document.getElementById("googleLogin");if(button)button.disabled=true;
 if(statusEl)statusEl.textContent="Menghubungkan ke Google...";
 try{
  if(isNativeCapacitorApp()){
   const nativeAuth=await loadNativeGoogleAuth();
   await Promise.race([nativeAuth.signInWithGoogle(),new Promise((_,reject)=>setTimeout(()=>reject(Object.assign(new Error("Google belum merespons setelah 45 detik. Tutup jendela login lalu coba lagi."),{code:"GOOGLE_SIGN_IN_TIMEOUT"})),45000))]);
   if(statusEl)statusEl.textContent="Memverifikasi akun Google...";
   await completeNativeGoogleLogin(nativeAuth);return;
  }
  const {authSdk,firebaseAuth}=await getWebFirebaseAuth();
  const provider=new authSdk.GoogleAuthProvider();provider.setCustomParameters({prompt:"select_account"});
  // Mobile browsers and embedded webviews use a full-page redirect instead of a popup.
  // This avoids opening a second browser window that immediately closes or returns.
  const isMobileBrowser=/Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
  if(isMobileBrowser){await authSdk.signInWithRedirect(firebaseAuth,provider);return;}
  const credential=await authSdk.signInWithPopup(firebaseAuth,provider);
  const email=String(credential.user.email||"").trim().toLowerCase();
  if(statusEl)statusEl.textContent=email?"Akun Google terpilih: "+email+". Menyiapkan sesi KerjaMudah...":"Memverifikasi akun Google...";
  try{saveSession(await backend("google",{firebase_id_token:await credential.user.getIdToken(true)}));}
  catch(error){error.googleEmail=email;throw error;}
 }catch(error){
  const code=String(error.code||error.message||"");let message="Login Google belum berhasil. Periksa koneksi internet lalu coba lagi.";
  if(error?.status===402||error?.status===503||error?.status>=500)message=googleBackendFailure(error,error?.googleEmail||"");
  else if(code.includes("auth/unauthorized-domain"))message="Domain KerjaMudah belum diizinkan di Firebase Authentication.";
  else if(code.includes("auth/operation-not-allowed")||code.includes("OPERATION_NOT_ALLOWED"))message="Login Google belum diaktifkan pada Firebase Authentication.";
  else if(code.includes("auth/popup-closed-by-user")||code.includes("SIGN_IN_CANCELED"))message="Proses login Google dibatalkan. Silakan coba lagi.";
  else if(code.includes("auth/popup-blocked"))message="Pop-up login Google diblokir browser. Gunakan browser utama lalu coba lagi.";
  else if(code.includes("auth/network-request-failed"))message="Koneksi internet terputus. Periksa jaringan lalu coba lagi.";
  else if(code.includes("GOOGLE_SIGN_IN_TIMEOUT"))message=error.message;
  else if(code.includes("CREDENTIAL_NOT_AVAILABLE")||code.includes("DEVELOPER_ERROR")||code.includes("10"))message="Google Sign-In belum siap. SHA-1 sertifikat APK dan konfigurasi Google di Firebase perlu dilengkapi.";
  else if(error.message)message=error.message;
  if(statusEl)statusEl.textContent=message;
 }finally{if(button)button.disabled=false;}
}
document.getElementById("googleLogin")?.addEventListener("click",googleLogin);
resumePendingNativeGoogleLogin();
resumeWebGoogleRedirect();
async function firebase(path,body){
 const response=await fetch("https://identitytoolkit.googleapis.com/v1/"+path+"?key="+FIREBASE_API_KEY,{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify(body)});
 const data=await response.json().catch(()=>({}));if(!response.ok)throw new Error(data.error?.message||"FIREBASE_REQUEST_FAILED");return data;
}
async function backend(path,body){
 const response=await fetch(API_BASE+"/api/auth/"+path,{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify(body)});
 const data=await response.json().catch(()=>null);
 if(!response.ok||!data?.ok||!data.data?.token)throw Object.assign(new Error(data?.message||"Permintaan ke server belum berhasil."),{status:response.status,code:data?.code});
 return data.data;
}
function saveSession(data){
 localStorage.setItem("km_token",data.token);if(data.refresh_token)localStorage.setItem("km_refresh_token",data.refresh_token);
 if(data.user)localStorage.setItem("km_user",JSON.stringify(data.user));localStorage.removeItem("km_pending_registration");
 try{sessionStorage.removeItem("km_register_draft")}catch{}
 const requested=new URLSearchParams(location.search).get("next")||localStorage.getItem("km_after_login")||"./index.html";
 const destination=window.KM_SESSION?.safeNext(requested)||"./index.html";localStorage.removeItem("km_after_login");
 if(kind==="login"&&(destination==="./index.html"||destination==="/index.html"||destination.endsWith("/index.html"))){try{sessionStorage.setItem("km_show_login_welcome","1")}catch{}}if(statusEl)statusEl.textContent="Berhasil. Membuka KerjaMudah...";location.replace(destination);
}
document.querySelectorAll("[data-toggle]").forEach(button=>button.addEventListener("click",()=>{
 const input=document.getElementById(button.dataset.toggle);if(!input)return;input.type=input.type==="password"?"text":"password";button.textContent=input.type==="text"?"Sembunyi":"Lihat";
}));
const pass=form?.elements.namedItem("password"),confirm=form?.elements.namedItem("confirm_password");
function matches(){if(!confirm||!pass)return true;const ok=pass.value===confirm.value;confirm.setCustomValidity(ok?"":"Kata sandi dan ulangannya harus sama.");const hint=document.getElementById("passwordMatch");if(hint&&confirm.value)hint.textContent=ok?"Kata sandi sudah sama.":"Kata sandi belum sama.";return ok;}
pass?.addEventListener("input",matches);confirm?.addEventListener("input",matches);
document.getElementById("forgotPassword")?.addEventListener("click",async()=>{
 const email=String(loginForm?.elements.namedItem("email")?.value||"").trim().toLowerCase();
 if(!email){if(statusEl)statusEl.textContent="Masukkan email terlebih dahulu.";loginForm?.elements.namedItem("email")?.focus();return;}
 const button=document.getElementById("forgotPassword");button.disabled=true;if(statusEl)statusEl.textContent="Meminta tautan reset kata sandi...";
 try{await firebase("accounts:sendOobCode",{requestType:"PASSWORD_RESET",email});if(statusEl)statusEl.textContent="Jika email terdaftar, tautan reset telah dikirim. Setelah mengganti kata sandi melalui tautan, buka Daftar dan kirim email serta kata sandi baru untuk menyinkronkannya ke KerjaMudah.";}
 catch(error){if(statusEl)statusEl.textContent=error.message==="EMAIL_NOT_FOUND"?"Akun lama tanpa kata sandi perlu masuk dengan Google atau menghubungi bantuan untuk pemulihan aman.":(error.message||"Tautan reset belum dapat dikirim.");}
 finally{button.disabled=false;}
});
form?.addEventListener("submit",async event=>{
 event.preventDefault();if(!form.reportValidity()||!matches())return;
 const values=new FormData(form),email=String(values.get("email")||"").trim().toLowerCase(),password=String(values.get("password")||"");
 if(!email)return;
 if(password.length<10||password.length>128){if(statusEl)statusEl.textContent="Kata sandi harus 10 sampai 128 karakter.";return;}
 if(kind==="register"&&String(values.get("full_name")||"").trim().length<2){if(statusEl)statusEl.textContent="Masukkan nama lengkap minimal 2 karakter.";return;}
 if(submitButton)submitButton.disabled=true;
 try{
  if(kind==="login"){
   if(statusEl)statusEl.textContent="Memeriksa email dan kata sandi...";
   saveSession(await backend("login",{email,password}));
  }else{
   if(statusEl)statusEl.textContent="Membuat akun...";
   let identity;
   try{identity=await firebase("accounts:signUp",{email,password,returnSecureToken:true});}
   catch(error){
    if(error.message!=="EMAIL_EXISTS")throw error;
    throw new Error("Email sudah terdaftar. Silakan masuk menggunakan akun yang sudah ada.");
   }
   try{
    const result=await backend("register",{firebase_id_token:identity.idToken,email,full_name:String(values.get("full_name")||"").trim(),password});
    saveSession(result);
   }catch(error){
    if(error.status===409)throw new Error("Email sudah terdaftar. Silakan masuk menggunakan akun yang sudah ada.");
    throw error;
   }
  }
 }catch(error){
  const code=String(error.message||"");
  let message=error.message||"Terjadi kendala. Silakan coba lagi.";
  if(code==="EMAIL_EXISTS")message="Email sudah memiliki akun autentikasi. Gunakan Masuk atau reset kata sandi.";
  else if(code==="EMAIL_NOT_FOUND"||code==="INVALID_PASSWORD"||code==="INVALID_LOGIN_CREDENTIALS"||error.status===401)message="Email atau kata sandi salah.";
  else if(error.status===409)message="Akun sudah memiliki kata sandi. Silakan masuk melalui halaman Masuk.";
  else if(error.status===403&&kind==="register")message="Akun lama belum dapat diaktifkan melalui pendaftaran. Silakan masuk menggunakan Google atau hubungi bantuan KerjaMudah.";

  else if(error.status===403)message="Verifikasi autentikasi gagal. Periksa email dan coba kembali.";
  if(statusEl)statusEl.textContent=message;
 }finally{if(submitButton)submitButton.disabled=false;}
});
})();