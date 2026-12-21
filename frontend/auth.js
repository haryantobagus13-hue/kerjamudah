const API_BASE="https://kerjamudah-api.haryantobagus13.workers.dev";
const form=document.querySelector("#loginForm")||document.querySelector("#registerForm");
const status=document.querySelector("#status");
const kind=form?.id==="registerForm"?"register":"login";
document.querySelectorAll("[data-toggle]").forEach(button=>button.addEventListener("click",()=>{const input=document.getElementById(button.dataset.toggle);if(!input)return;const show=input.type==="password";input.type=show?"text":"password";button.textContent=show?"Sembunyi":"Lihat";button.setAttribute("aria-label",show?"Sembunyikan kata sandi":"Tampilkan kata sandi");}));
form?.addEventListener("submit",async event=>{
 event.preventDefault();const button=form.querySelector('button[type="submit"]');
 const body=Object.fromEntries(new FormData(form));
 if(kind==="register"&&body.password!==body.confirm_password){status.textContent="Kata sandi dan ulangannya belum sama. Periksa kembali ya.";document.querySelector("#confirmPassword")?.focus();return;}
 delete body.confirm_password;
 button.disabled=true;status.textContent=kind==="register"?"Sedang membuat akun...":"Sedang memeriksa akun...";
 try{
  const response=await fetch(API_BASE+"/api/auth/"+kind,{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify(body)});
  const result=await response.json().catch(()=>({}));
  if(!response.ok||!result.ok||!result.data?.token)throw new Error(result.message||"Permintaan belum berhasil. Periksa data lalu coba lagi.");
  localStorage.setItem("km_token",result.data.token);if(result.data.user)localStorage.setItem("km_user",JSON.stringify(result.data.user));
  status.textContent="Berhasil. Membuka profil...";location.href="./profile.html";
 }catch(error){status.textContent=error instanceof TypeError?"Tidak dapat terhubung ke server. Periksa koneksi internet, lalu coba lagi.":(error.message||"Terjadi kendala. Coba lagi.");}
 finally{button.disabled=false;}
});