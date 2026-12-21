const API_BASE="https://kerjamudah-api.haryantobagus13.workers.dev";
const form=document.querySelector("#loginForm")||document.querySelector("#registerForm");
const status=document.querySelector("#status");
const kind=form?.id==="registerForm"?"register":"login";
if(localStorage.getItem("km_token")){status.textContent="Sesi akun ditemukan. Jika ingin memakai akun lain, lanjutkan masuk di bawah.";}
form?.addEventListener("submit",async event=>{
 event.preventDefault();const button=form.querySelector('button[type="submit"]');button.disabled=true;status.textContent=kind==="register"?"Sedang membuat akun...":"Sedang memeriksa akun...";
 const body=Object.fromEntries(new FormData(form));
 try{
  const response=await fetch(API_BASE+"/api/auth/"+kind,{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify(body)});
  const result=await response.json().catch(()=>({}));
  if(!response.ok||!result.ok||!result.data?.token)throw new Error(result.message||"Permintaan belum berhasil. Periksa data lalu coba lagi.");
  localStorage.setItem("km_token",result.data.token);if(result.data.user)localStorage.setItem("km_user",JSON.stringify(result.data.user));
  status.textContent="Berhasil. Membuka profil...";location.href="./profile.html";
 }catch(error){status.textContent=error instanceof TypeError?"Tidak dapat terhubung ke server. Periksa koneksi dan coba lagi.":(error.message||"Terjadi kendala. Coba lagi.");}
 finally{button.disabled=false;}
});