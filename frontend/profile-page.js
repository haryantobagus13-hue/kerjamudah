const API_BASE=window.KERJAMUDAH_API_BASE||((location.hostname!=="kerjamudah.pages.dev"&&location.hostname.endsWith(".kerjamudah.pages.dev"))||(location.hostname==="localhost"&&location.protocol!=="capacitor:")?"https://kerjamudah-api-test.haryantobagus13.workers.dev":"https://kerjamudah-api.haryantobagus13.workers.dev");
const $=id=>document.getElementById(id),token=()=>localStorage.getItem("km_token")||localStorage.getItem("kerjamudah_token")||"";
const esc=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const initials=n=>String(n||"KM").trim().split(/\s+/).slice(0,2).map(x=>x[0]||"").join("").toUpperCase();
async function api(path,options={}){if(!token())throw new Error("Silakan masuk untuk melihat profil.");const r=await fetch(API_BASE+path,{...options,headers:{...(options.body?{"content-type":"application/json"}:{}),authorization:"Bearer "+token()}});const j=await r.json().catch(()=>({}));if(!r.ok||j.ok===false)throw new Error(j.message||"Data belum dapat dimuat.");return j.data}
function date(v){const d=new Date(v);return Number.isNaN(d.getTime())?"":new Intl.DateTimeFormat("id-ID",{dateStyle:"medium"}).format(d)}
let profile=null,posts=[];
function renderAbout(p){const fields=[["Tentang saya",p.bio],["Keahlian",Array.isArray(p.skills)?p.skills.join(", "):p.skills],["Pengalaman kerja",p.experience_summary],["Pendidikan",[p.education_level,p.education_detail].filter(Boolean).join(" · ")],["Lokasi",[p.city,p.province].filter(Boolean).join(", ")]];const box=$("myAboutContent");box.innerHTML=fields.filter(x=>x[1]).map(([label,value])=>'<div class="my-about-item"><small>'+esc(label)+'</small><p>'+esc(value)+'</p></div>').join("")||'<p class="my-loading">Belum ada informasi tambahan.</p>'}
function renderPosts(){const box=$("myProfilePosts");const rows=posts.filter(p=>p.status==="published");box.innerHTML=rows.length?rows.map(p=>'<article class="my-post"><div class="my-post-top"><b>'+esc(p.skill_name||p.category||p.post_type||"Postingan")+'</b><time>'+esc(date(p.created_at))+'</time></div><p>'+esc(p.body||"")+'</p>'+(p.media_url?(p.media_type==="video"?'<video controls playsinline preload="metadata" src="'+esc(p.media_url)+'"></video>':'<img loading="lazy" src="'+esc(p.media_url)+'" alt="Media postingan">'):"")+'<div class="my-post-actions"><button data-edit="'+esc(p.id)+'">Edit</button><button data-delete="'+esc(p.id)+'">Hapus</button></div></article>').join(""):'<p class="my-loading">Belum ada postingan. Bagikan pengalaman atau keahlianmu dari Beranda.</p>';
box.querySelectorAll("[data-edit]").forEach(b=>b.onclick=async()=>{const p=posts.find(x=>x.id===b.dataset.edit);const body=prompt("Edit isi postingan:",p?.body||"");if(body===null||!body.trim())return;b.disabled=true;try{await api("/api/feed/posts/"+encodeURIComponent(p.id),{method:"PATCH",body:JSON.stringify({body})});await loadPosts()}catch(e){alert(e.message)}finally{b.disabled=false}});
box.querySelectorAll("[data-delete]").forEach(b=>b.onclick=async()=>{if(!confirm("Hapus postingan ini?"))return;b.disabled=true;try{await api("/api/feed/posts/"+encodeURIComponent(b.dataset.delete),{method:"DELETE"});await loadPosts()}catch(e){alert(e.message)}finally{b.disabled=false}});
}
async function loadPosts(){posts=await api("/api/profile/posts")||[];renderPosts()}
async function uploadProfilePhoto(kind,input){
 const file=input.files?.[0];if(!file)return;
 if(!["image/jpeg","image/png","image/webp"].includes(file.type)){alert("Pilih foto JPG, PNG, atau WebP.");input.value="";return}
 if(file.size>5*1024*1024){alert("Ukuran foto maksimal 5 MB.");input.value="";return}
 const status=$("myProfilePhotoStatus");status.textContent="Mengunggah "+(kind==="cover"?"foto sampul":"foto profil")+"…";
 try{
  const response=await fetch(API_BASE+"/api/profile/"+kind,{method:"POST",headers:{authorization:"Bearer "+token(),"content-type":file.type,"x-upload-id":crypto.randomUUID()},body:file});
  const payload=await response.json().catch(()=>null);
  if(!response.ok||!payload?.ok)throw new Error(payload?.message||"Foto belum berhasil disimpan.");
  const url=payload.data?.[kind+"_url"];if(!url)throw new Error("Server tidak mengembalikan alamat foto.");
  if(kind==="cover"){
   profile.cover_url=url;let image=$("myCoverImage");if(!image){image=document.createElement("img");image.id="myCoverImage";image.className="my-cover-image";image.alt="Foto sampul profil";$("myCover").prepend(image)}image.src=url;
  }else{
   profile.avatar_url=url;const avatar=$("myAvatar");avatar.style.backgroundImage='url("'+url.replace(/["\\]/g,"")+'")';avatar.textContent="";
  }
  status.textContent=(kind==="cover"?"Foto sampul":"Foto profil")+" berhasil disimpan permanen.";
 }catch(error){status.textContent=error.message;alert(error.message)}
 finally{input.value=""}
}
$("myCoverFile")?.addEventListener("change",event=>uploadProfilePhoto("cover",event.currentTarget));
$("myAvatarFile")?.addEventListener("change",event=>uploadProfilePhoto("avatar",event.currentTarget));
async function load(){try{profile=await api("/api/profile");$("myName").textContent=profile.full_name||"Pengguna KerjaMudah";$("myUsername").textContent=profile.username?"@"+profile.username:"";$("myBio").textContent=profile.bio||"";const cover=$("myCover");if(profile.cover_url){const image=document.createElement("img");image.id="myCoverImage";image.className="my-cover-image";image.alt="Foto sampul profil";image.src=profile.cover_url;cover.prepend(image)}const avatar=$("myAvatar");if(profile.avatar_url){avatar.style.backgroundImage='url("'+String(profile.avatar_url).replace(/["\\]/g,"")+'")';avatar.textContent=""}else avatar.textContent=initials(profile.full_name);
for(const [key,id] of [["friend_count","myFriends"],["followers_count","myFollowers"],["following_count","myFollowing"]])$(id).textContent=Number(profile[key]||0).toLocaleString("id-ID");
for(const [type,id] of [["friends","myFriendsLink"],["followers","myFollowersLink"],["following","myFollowingLink"]])$(id).href="./connections.html?id="+encodeURIComponent(profile.id)+"&type="+type;
renderAbout(profile);await loadPosts();
}catch(e){$("myProfileStatus").textContent=e.message;if(!token())setTimeout(()=>location.replace("./login.html?next="+encodeURIComponent("./profile.html")),500)}}
document.querySelectorAll("[data-tab]").forEach(b=>b.addEventListener("click",()=>{document.querySelectorAll("[data-tab]").forEach(x=>x.classList.toggle("active",x===b));$("myPostsTab").hidden=b.dataset.tab!=="posts";$("myAboutTab").hidden=b.dataset.tab!=="about"}));
load();
