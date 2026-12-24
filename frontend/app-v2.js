(()=>{"use strict";
const API=window.KERJAMUDAH_API_BASE||((location.hostname!=="kerjamudah.pages.dev"&&location.hostname.endsWith(".kerjamudah.pages.dev"))||(location.hostname==="localhost"&&location.protocol!=="capacitor:")?"https://kerjamudah-api-test.haryantobagus13.workers.dev":"https://kerjamudah-api.haryantobagus13.workers.dev");
const $=id=>document.getElementById(id), token=()=>localStorage.getItem("km_token")||localStorage.getItem("kerjamudah_token")||"", user=()=>{try{return JSON.parse(localStorage.getItem("km_user")||"null")}catch{return null}};
const esc=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const initials=n=>String(n||"KM").trim().split(/\s+/).slice(0,2).map(x=>x[0]||"").join("").toUpperCase();
const money=n=>new Intl.NumberFormat("id-ID",{style:"currency",currency:"IDR",maximumFractionDigits:0}).format(Number(n||0));
const state={route:"beranda",profileId:null,filter:"",feed:[],feedOffset:0,feedHasMore:false,feedLoading:false,people:[],conversations:[],activeChat:null,messages:[],profile:null,searchTimer:null};
const FEED_PAGE_SIZE=20;let feedMoreObserver=null;
let feedImageObserver=null,feedVideoObserver=null,activeFeedVideo=null,feedImageCache=new Map(),feedImageCacheBytes=0,feedImagePending=new Map(),galleryItems=[],galleryIndex=0,selectedComposerFiles=[],composerPreviewUrls=[],composerSubmitting=false,modalScrollTop=0,previousPageCache=null,previousPageTimer=null;
const FEED_IMAGE_CACHE_LIMIT=24*1024*1024,FEED_IMAGE_CACHE_ITEMS=2;
function cacheFeedImage(url,blob){
 const objectUrl=URL.createObjectURL(blob),entry={objectUrl,size:blob.size,used:Date.now()};
 feedImageCache.set(url,entry);feedImageCacheBytes+=entry.size;
 while(feedImageCache.size>FEED_IMAGE_CACHE_ITEMS||feedImageCacheBytes>FEED_IMAGE_CACHE_LIMIT){
  const oldest=[...feedImageCache.entries()].sort((a,b)=>a[1].used-b[1].used)[0];
  if(!oldest)break;URL.revokeObjectURL(oldest[1].objectUrl);feedImageCacheBytes-=oldest[1].size;feedImageCache.delete(oldest[0]);
 }
 return entry;
}
function loadFullPostImage(image){
 const full=image.dataset.fullSrc;if(!full||image.dataset.loadingFull==="true")return;
 const cached=feedImageCache.get(full);
 if(cached){cached.used=Date.now();image.src=cached.objectUrl;image.dataset.showingFull="true";return}
 const controller=new AbortController();feedImagePending.set(image,controller);image.dataset.loadingFull="true";
 fetch(full,{signal:controller.signal,mode:"cors",credentials:"omit"}).then(r=>{if(!r.ok)throw new Error("Image request failed");return r.blob()}).then(blob=>{
  if(!blob.type.startsWith("image/"))throw new Error("Invalid image");
  const entry=cacheFeedImage(full,blob);
  if(image.isConnected&&feedImagePending.get(image)===controller&&image.dataset.inView==="true"){image.src=entry.objectUrl;image.dataset.showingFull="true"}
 }).catch(error=>{if(error.name!=="AbortError"&&image.isConnected&&image.dataset.inView==="true"){image.src=full;image.dataset.showingFull="true"}}).finally(()=>{
  if(feedImagePending.get(image)===controller)feedImagePending.delete(image);delete image.dataset.loadingFull;
 });
}
function releasePostImage(image){
 image.dataset.inView="false";const pending=feedImagePending.get(image);
 if(pending){pending.abort();feedImagePending.delete(image)}
 if(image.dataset.showingFull==="true"&&image.dataset.thumbnailSrc){image.src=image.dataset.thumbnailSrc;delete image.dataset.showingFull}
}
function pauseFeedVideo(){if(activeFeedVideo&&!activeFeedVideo.paused)activeFeedVideo.pause();activeFeedVideo=null}
function renderPostMedia(post){
 const items=Array.isArray(post.media_items)&&post.media_items.length?post.media_items:(post.media_url?[{media_url:post.media_url,media_type:post.media_type,media_thumbnail_url:post.media_thumbnail_url}]:[]);
 if(!items.length)return "";
 if(items[0].media_type==="video"){
  const item=items[0];
  return '<div class="post-video-frame"><video class="post-media" playsinline preload="none" poster="'+esc(item.media_thumbnail_url||"")+'" data-video-src="'+esc(item.media_url)+'" aria-label="Video postingan"></video><button type="button" class="post-video-play-overlay" aria-label="Putar video">▶</button><button type="button" class="post-video-fullscreen" aria-label="Tampilkan video layar penuh" title="Layar penuh">⛶</button></div>';
 }
 const visible=items.slice(0,4),cls="post-gallery post-gallery-count-"+Math.min(items.length,4)+(items.length===1?" post-gallery-single":"");
 const all=esc(JSON.stringify(items.map(item=>({media_url:item.media_url,media_thumbnail_url:item.media_thumbnail_url||item.media_url}))));
 return '<div class="'+cls+'" data-gallery-items="'+all+'">'+visible.map((item,index)=>'<button type="button" class="post-gallery-item" data-gallery-index="'+index+'" aria-label="Lihat foto '+(index+1)+' dari '+items.length+'"><img src="'+esc(item.media_thumbnail_url||item.media_url)+'" alt="Foto postingan '+(index+1)+'" loading="lazy" decoding="async" data-thumbnail-src="'+esc(item.media_thumbnail_url||item.media_url)+'" data-full-src="'+esc(item.media_url)+'">'+(index===3&&items.length>4?'<span class="post-gallery-more">+'+(items.length-4)+'</span>':"")+'</button>').join("")+'</div>';
}
function showFeedGallery(items,index=0){
 if(!items.length)return;galleryItems=items;galleryIndex=Math.max(0,Math.min(index,items.length-1));
 let dialog=$("postGalleryViewer");
 if(!dialog){
  dialog=document.createElement("dialog");dialog.id="postGalleryViewer";dialog.className="post-gallery-viewer";
  dialog.innerHTML='<button type="button" class="gallery-viewer-close" aria-label="Tutup">×</button><button type="button" class="gallery-viewer-nav gallery-viewer-prev" aria-label="Foto sebelumnya">‹</button><img class="gallery-viewer-image" alt="Foto postingan ukuran penuh"><button type="button" class="gallery-viewer-nav gallery-viewer-next" aria-label="Foto berikutnya">›</button><p class="gallery-viewer-count"></p>';
  document.body.append(dialog);
  dialog.querySelector(".gallery-viewer-close").onclick=()=>dialog.close();
  dialog.querySelector(".gallery-viewer-prev").onclick=()=>showFeedGallery(galleryItems,galleryIndex-1);
  dialog.querySelector(".gallery-viewer-next").onclick=()=>showFeedGallery(galleryItems,galleryIndex+1);
  dialog.addEventListener("keydown",event=>{if(event.key==="ArrowLeft"){event.preventDefault();showFeedGallery(galleryItems,galleryIndex-1)}else if(event.key==="ArrowRight"){event.preventDefault();showFeedGallery(galleryItems,galleryIndex+1)}});
 }
 const img=dialog.querySelector(".gallery-viewer-image");img.src=galleryItems[galleryIndex].media_url;
 dialog.querySelector(".gallery-viewer-count").textContent=(galleryIndex+1)+" / "+galleryItems.length;
 dialog.querySelector(".gallery-viewer-prev").hidden=galleryIndex===0;
 dialog.querySelector(".gallery-viewer-next").hidden=galleryIndex===galleryItems.length-1;
 if(!dialog.open)dialog.showModal();
}
function releaseCachedPage(snapshot,keepUrls=[]){
 if(!snapshot?.imageUrls)return;const keep=new Set(keepUrls);
 for(const url of snapshot.imageUrls){
  const stillUsed=keep.has(url)||[...document.querySelectorAll("#mainContent img[data-full-src]")].some(image=>image.dataset.fullSrc===url);
  if(stillUsed)continue;
  const entry=feedImageCache.get(url);if(entry){URL.revokeObjectURL(entry.objectUrl);feedImageCacheBytes=Math.max(0,feedImageCacheBytes-entry.size);feedImageCache.delete(url)}
 }
}
function pausePageDownloads(){
 for(const controller of feedImagePending.values())controller.abort();
 feedImagePending.clear();feedImageObserver?.disconnect();feedImageObserver=null;feedVideoObserver?.disconnect();feedVideoObserver=null;
 document.querySelectorAll(".post-gallery-item img[data-full-src]").forEach(image=>releasePostImage(image));
 const root=$("mainContent");
 root?.querySelectorAll("img[src]").forEach(image=>{image.dataset.kmPausedSrc=image.getAttribute("src");image.removeAttribute("src")});
 pauseFeedVideo();
}
function resumePageDownloads(){
 if(document.hidden||$("modalBackdrop"))return;
 document.querySelectorAll("#mainContent img[data-km-paused-src]").forEach(image=>{image.setAttribute("src",image.dataset.kmPausedSrc);delete image.dataset.kmPausedSrc});
 bindPostMedia();
}
function snapshotCurrentPage(){
 const root=$("mainContent");if(!root||!root.childElementCount||root.querySelector(".loading-state"))return null;
 pausePageDownloads();
 const fragment=document.createDocumentFragment();while(root.firstChild)fragment.appendChild(root.firstChild);
 return {route:state.route,profileId:state.profileId,filter:state.filter,fragment,imageUrls:[...fragment.querySelectorAll("img[data-full-src]")].map(image=>image.dataset.fullSrc).filter(Boolean),savedAt:Date.now()};
}
function cachePreviousPage(snapshot,preserveOld=false){
 clearTimeout(previousPageTimer);
 if(!preserveOld&&previousPageCache&&previousPageCache!==snapshot)releaseCachedPage(previousPageCache,snapshot?.imageUrls||[]);
 previousPageCache=snapshot;if(!snapshot)return;
 previousPageTimer=setTimeout(()=>{
  if(previousPageCache===snapshot&&Date.now()-snapshot.savedAt>=30000){releaseCachedPage(snapshot);previousPageCache=null}
 },30000);
}
function bindPostMedia(){
 for(const controller of feedImagePending.values())controller.abort();feedImagePending.clear();
 feedImageObserver?.disconnect();feedVideoObserver?.disconnect();feedImageObserver=null;feedVideoObserver=null;
 document.querySelectorAll(".post-gallery-item img[data-full-src]").forEach(image=>{
  image.dataset.thumbnailSrc=image.dataset.thumbnailSrc||image.currentSrc||image.src;
  if(!feedImageObserver&&"IntersectionObserver" in window)feedImageObserver=new IntersectionObserver(entries=>entries.forEach(entry=>{
   const img=entry.target;if(entry.isIntersecting){img.dataset.inView="true";loadFullPostImage(img)}else releasePostImage(img);
  }),{rootMargin:"0px",threshold:0.01});
  if(feedImageObserver)feedImageObserver.observe(image);else image.loading="lazy";
 });
 document.querySelectorAll("video.post-media[data-video-src]").forEach(video=>{
  const frame=video.closest(".post-video-frame"),play=frame?.querySelector(".post-video-play-overlay");
  const start=()=>{
   if(!video.dataset.loaded){video.src=video.dataset.videoSrc;video.dataset.loaded="true";video.load()}
   video.controls=true;video.play().then(()=>{if(play)play.hidden=true}).catch(()=>{if(play)play.hidden=false;toast("Video belum dapat diputar. Coba lagi.")});
  };
  if(play&&play.dataset.kmPlayBound!=="true"){play.dataset.kmPlayBound="true";play.addEventListener("click",start)}
  if(video.dataset.kmEventsBound!=="true"){
   video.dataset.kmEventsBound="true";
   video.addEventListener("play",()=>{document.querySelectorAll("video.post-media").forEach(other=>{if(other!==video&&!other.paused)other.pause()});activeFeedVideo=video;if(play)play.hidden=true});
   video.addEventListener("pause",()=>{if(activeFeedVideo===video)activeFeedVideo=null;if(play&&!video.ended)play.hidden=false});
   video.addEventListener("ended",()=>{if(activeFeedVideo===video)activeFeedVideo=null;if(play)play.hidden=false});
  }
  if(!feedVideoObserver&&"IntersectionObserver" in window)feedVideoObserver=new IntersectionObserver(entries=>entries.forEach(entry=>{if(!entry.isIntersecting&&entry.target===activeFeedVideo)pauseFeedVideo()}),{threshold:0.05});
  feedVideoObserver?.observe(video);
  const fullscreen=frame?.querySelector(".post-video-fullscreen");
  if(fullscreen&&fullscreen.dataset.kmBound!=="true"){fullscreen.dataset.kmBound="true";fullscreen.addEventListener("click",()=>{if(document.fullscreenElement===frame){document.exitFullscreen?.();return}(frame.requestFullscreen||frame.webkitRequestFullscreen)?.call(frame)})}
 });
 document.querySelectorAll(".post-gallery").forEach(gallery=>{if(gallery.dataset.kmBound==="true")return;gallery.dataset.kmBound="true";gallery.querySelectorAll(".post-gallery-item").forEach(button=>button.addEventListener("click",()=>showFeedGallery(JSON.parse(gallery.dataset.galleryItems||"[]"),Number(button.dataset.galleryIndex||0))))});
}
document.addEventListener("visibilitychange",()=>{if(document.hidden)pauseFeedVideo()});
window.addEventListener("pagehide",pauseFeedVideo);
window.addEventListener("hashchange",pauseFeedVideo);
window.addEventListener("popstate",pauseFeedVideo);

async function api(path,options={}){
 const headers={...(options.body?{"content-type":"application/json"}:{}),...(options.headers||{})};if(token())headers.authorization="Bearer "+token();
 const method=String(options.method||"GET").toUpperCase(),safeRead=method==="GET"||method==="HEAD";let lastError;
 for(let attempt=0;attempt<(safeRead?3:1);attempt++){
  let controller,timeout;
  try{
   controller=new AbortController();timeout=setTimeout(()=>controller.abort(),safeRead?15000:30000);
   const res=await fetch(API+path,{...options,headers,signal:controller.signal});
   if(safeRead&&[502,503,504].includes(res.status)&&attempt<2){await new Promise(resolve=>setTimeout(resolve,500*(attempt+1)));continue}
   const data=await res.json().catch(()=>({}));
   if(!res.ok||data.ok===false){const error=new Error(data.message||("Layanan mengembalikan HTTP "+res.status+"."));error.status=res.status;throw error}
   return data.data;
  }catch(error){
   lastError=error;
   if(!safeRead||attempt>=2||error.status)break;
   await new Promise(resolve=>setTimeout(resolve,500*(attempt+1)));
  }finally{clearTimeout(timeout)}
 }
 if(lastError?.name==="TypeError"||lastError?.name==="AbortError")throw new Error(navigator.onLine?"Server KerjaMudah belum merespons setelah beberapa percobaan. Coba lagi sebentar.":"Tidak ada koneksi internet. Periksa Wi-Fi atau data seluler.");
 throw lastError||new Error("Permintaan belum berhasil. Silakan coba lagi.");
}
function toast(msg){const el=$("toast");el.textContent=msg;el.classList.add("show");clearTimeout(toast.timer);toast.timer=setTimeout(()=>el.classList.remove("show"),2600)}
function requireLogin(){if(token())return true;toast("Masuk dulu, ya, supaya kamu bisa ikut berinteraksi.");setTimeout(()=>location.href="./login.html",650);return false}
function avatar(url,name,cls="avatar"){return url?'<img class="'+cls+'" src="'+esc(url)+'" alt="Foto '+esc(name||"pengguna")+'" loading="lazy">':'<span class="'+cls+'">'+esc(initials(name))+'</span>'}
function ago(v){if(!v)return"";const n=Math.max(0,Date.now()-new Date(v).getTime())/1000;if(n<60)return"Baru saja";if(n<3600)return Math.floor(n/60)+" mnt lalu";if(n<86400)return Math.floor(n/3600)+" jam lalu";return new Date(v).toLocaleDateString("id-ID",{day:"numeric",month:"short"})}
function setRoute(route,profileId=null){
 const nextProfileId=route==="profil"?profileId:null;
 const currentKey=state.route+"|"+String(state.profileId||""),nextKey=route+"|"+String(nextProfileId||"");
 if(currentKey!==nextKey){
  const current=snapshotCurrentPage(),cached=previousPageCache;pausePageDownloads();
  if(cached&&cached.route+"|"+String(cached.profileId||"")===nextKey&&Date.now()-cached.savedAt<30000){
   cachePreviousPage(current,true);state.route=cached.route;state.profileId=cached.profileId;state.filter=cached.filter;
   $("mainContent").replaceChildren(cached.fragment);resumePageDownloads();
  }else{cachePreviousPage(current);state.route=route;state.profileId=nextProfileId;renderRoute()}
 }else{state.route=route;state.profileId=nextProfileId;renderRoute()}
 history.replaceState(null,"","#"+route+(state.profileId?"/"+state.profileId:""));
 document.querySelectorAll("[data-route]").forEach(a=>a.classList.toggle("active",a.dataset.route===route));
 $("mainContent").focus({preventScroll:true});
}
function heading(kicker,title,sub,action=""){return '<div class="page-heading"><div><span class="page-kicker">'+kicker+'</span><h1>'+title+'</h1><p>'+sub+'</p></div>'+action+'</div>'}
function empty(icon,title,copy,button=""){return '<div class="empty-state"><div class="empty-illustration">'+icon+'</div><b>'+title+'</b><p>'+copy+'</p>'+button+'</div>'}
async function renderRoute(){
 const root=$("mainContent");root.innerHTML='<div class="loading-state"><span class="loader"></span><p>Sebentar, kami siapkan…</p></div>';
 try{
  if(state.route==="beranda")await renderFeed();else if(state.route==="jelajahi")renderExplore();else if(state.route==="pesan")await renderChat();else if(state.route==="profil"&&state.profileId)await renderPublicProfile(state.profileId);else if(state.route==="profil")await renderProfile();else await renderFeed();
 }catch(e){
  const offline=!navigator.onLine||e?.name==="TypeError"||/fetch|network|koneksi|server tidak merespons/i.test(String(e?.message||""));
  root.innerHTML=empty("☁",offline?"Koneksi belum tersambung":"Halaman belum berhasil dimuat",esc(e?.message||"Terjadi kendala saat memuat halaman."),'<button class="primary-button" id="retry">Coba lagi</button>');
  $("retry")?.addEventListener("click",renderRoute);
 }
}
function postCard(p){const type=p.post_kind||String(p.post_type||"").toLowerCase();const kind=({job:"Lowongan",service:"Jasa",skill:"Keahlian",info:"Informasi"})[type]||"Informasi";const liked=Boolean(p.is_liked),saved=Boolean(p.is_saved);return '<article class="post-card" data-post-card="'+p.id+'"><div class="post-head"><a href="#profil/'+esc(p.owner_id)+'">'+avatar(p.avatar_url,p.full_name)+'</a><div class="post-author"><b><a href="#profil/'+esc(p.owner_id)+'">'+esc(p.full_name||"Teman KerjaMudah")+'</a></b><small>@'+esc(p.username||"pengguna")+' · '+ago(p.created_at)+'</small></div><span class="post-tag">'+kind+'</span></div><div class="post-body">'+esc(p.body)+'</div>'+renderPostMedia(p)+'<div class="post-meta">'+(p.city?'<span>📍 '+esc(p.city)+'</span>':"")+(p.wage_negotiable?'<span>💰 Upah bisa dibicarakan</span>':p.wage_amount_idr?'<span>💰 '+money(p.wage_amount_idr)+'</span>':"")+'<span>❤️ '+Number(p.like_count||0)+' suka</span><span>💬 '+Number(p.comment_count||0)+' komentar</span></div><div class="post-actions"><button class="post-like-button'+(liked?' is-liked':'')+'" data-like="'+p.id+'" aria-pressed="'+(liked?'true':'false')+'">'+(liked?'❤️ Disukai':'👍 Suka')+'</button><button data-comment="'+p.id+'">💬 Komentar</button><button data-share="'+p.id+'">🔗 Bagikan</button><button data-chat-post="'+p.id+'">✉️ Sapa</button><button data-save="'+p.id+'" data-saved="'+saved+'">'+(saved?'🔖 Tersimpan':'🔖 Simpan')+'</button><button data-report="'+p.id+'">⚑ Laporkan</button></div><section class="post-comments" data-comments-panel="'+p.id+'" hidden><div class="post-comments-list" data-comments-list="'+p.id+'"></div><form class="post-comment-form" data-comment-form="'+p.id+'"><textarea name="body" rows="2" maxlength="2000" required placeholder="Tulis komentar yang ramah dan membangun…"></textarea><button class="soft-button" type="submit">Kirim komentar</button></form></section></article>'}
function bindFeedPostActions(root=$("mainContent")){
 root.querySelectorAll("[data-like]").forEach(b=>b.onclick=()=>likePost(b.dataset.like));
 root.querySelectorAll("[data-comment]").forEach(b=>b.onclick=()=>togglePostComments(b.dataset.comment));
 root.querySelectorAll("[data-share]").forEach(b=>b.onclick=()=>sharePost(b.dataset.share));
 root.querySelectorAll("[data-chat-post]").forEach(b=>b.onclick=()=>chatFromPost(b.dataset.chatPost));
 root.querySelectorAll("[data-save]").forEach(b=>b.onclick=()=>toggleSavePost(b.dataset.save,b.dataset.saved==="true"));
 root.querySelectorAll("[data-report]").forEach(b=>b.onclick=()=>reportPost(b.dataset.report));
 root.querySelectorAll("[data-comment-form]").forEach(form=>form.onsubmit=e=>submitPostComment(e,form.dataset.commentForm));
}
function observeFeedMore(){
 feedMoreObserver?.disconnect();feedMoreObserver=null;
 const sentinel=$("feedLoadMore");if(!sentinel||!state.feedHasMore)return;
 if("IntersectionObserver" in window){
  feedMoreObserver=new IntersectionObserver(entries=>{if(entries.some(entry=>entry.isIntersecting))loadMoreFeed()},{rootMargin:"900px 0px",threshold:0});
  feedMoreObserver.observe(sentinel);
 }else{
  const check=()=>{if(state.route==="beranda"&&sentinel.isConnected&&sentinel.getBoundingClientRect().top<window.innerHeight+900)loadMoreFeed()};
  window.addEventListener("scroll",check,{passive:true});window.addEventListener("resize",check);check();
 }
}
async function loadMoreFeed(){
 if(state.route!=="beranda"||state.feedLoading||!state.feedHasMore)return;
 state.feedLoading=true;const sentinel=$("feedLoadMore");if(sentinel){sentinel.disabled=true;sentinel.textContent="Menyiapkan cerita berikutnya…"}
 try{
  const qs=new URLSearchParams({limit:String(FEED_PAGE_SIZE),offset:String(state.feedOffset)});if(state.filter)qs.set("post_type",state.filter);
  const batch=await api("/api/feed?"+qs)||[],known=new Set(state.feed.map(post=>post.id)),fresh=batch.filter(post=>!known.has(post.id));
  if(fresh.length){
   state.feed.push(...fresh);const stack=$("feedStack");stack?.querySelector(".empty-state")?.remove();
   if(stack&&sentinel?.isConnected)sentinel.insertAdjacentHTML("beforebegin",fresh.map(postCard).join(""));
   bindFeedPostActions($("mainContent"));bindPostMedia();
  }
  state.feedOffset+=batch.length;state.feedHasMore=batch.length>=FEED_PAGE_SIZE;
  if(!state.feedHasMore){sentinel?.remove();feedMoreObserver?.disconnect();feedMoreObserver=null}
  else if(sentinel){sentinel.disabled=false;sentinel.textContent="Menggulir untuk melihat cerita berikutnya…";observeFeedMore()}
 }catch(error){
  if(sentinel){sentinel.disabled=false;sentinel.textContent="Belum berhasil memuat. Ketuk untuk mencoba lagi.";sentinel.onclick=()=>loadMoreFeed()}
  feedMoreObserver?.disconnect();feedMoreObserver=null;
 }finally{state.feedLoading=false}
}
async function renderFeed(){
 feedMoreObserver?.disconnect();feedMoreObserver=null;
 const root=$("mainContent"),qs=new URLSearchParams({limit:String(FEED_PAGE_SIZE)});if(state.filter)qs.set("post_type",state.filter);
 const prefetched=!state.filter&&Array.isArray(window.__KM_PREFETCHED_FEED)?window.__KM_PREFETCHED_FEED:null;
 state.feed=prefetched||await api("/api/feed?"+qs)||[];window.__KM_PREFETCHED_FEED=null;
 state.feedOffset=state.feed.length;state.feedHasMore=state.feed.length>=FEED_PAGE_SIZE;state.feedLoading=false;
 root.innerHTML=heading("RUANG KOMUNITAS","Halo, selamat datang!","Temukan cerita, kemampuan, dan kesempatan dari banyak orang.",'<button class="primary-button" id="newPostTop">📝 Bagikan cerita</button>')+'<section class="composer-card"><div class="composer-top">'+avatar(user()?.avatar_url,user()?.full_name||"K")+'<button class="composer-trigger" id="composerTrigger">Apa kabar? Ada peluang atau cerita yang ingin dibagikan?</button></div><div class="composer-shortcuts"><button data-compose="job">📢 Pasang lowongan</button><button data-compose="service">🛠️ Tawarkan jasa</button><button data-compose="skill">🌟 Kenalkan keahlian</button><button data-compose="info">💜 Cerita pengalaman</button></div></section><div class="filter-row" aria-label="Pilih cerita"><button class="filter-chip '+(!state.filter?"active":"")+'" data-filter="">Semua cerita</button><button class="filter-chip '+(state.filter==="job"?"active":"")+'" data-filter="job">Lowongan</button><button class="filter-chip '+(state.filter==="service"?"active":"")+'" data-filter="service">Jasa</button><button class="filter-chip '+(state.filter==="skill"?"active":"")+'" data-filter="skill">Keahlian</button><button class="filter-chip '+(state.filter==="info"?"active":"")+'" data-filter="info">Cerita kerja</button></div><div class="feed-stack" id="feedStack">'+(state.feed.length?state.feed.map(postCard).join(""):empty("💜","Belum ada cerita di sini","Jadilah orang pertama yang berbagi peluang, jasa, keahlian, atau pengalaman kerja."))+'</div>'+(state.feedHasMore?'<button type="button" class="feed-load-more soft-button" id="feedLoadMore">Menggulir untuk melihat cerita berikutnya…</button>':"");
 $("newPostTop").onclick=()=>openComposer();$("composerTrigger").onclick=()=>openComposer();document.querySelectorAll("[data-compose]").forEach(b=>b.onclick=()=>openComposer(b.dataset.compose));document.querySelectorAll("[data-filter]").forEach(b=>b.onclick=()=>{state.filter=b.dataset.filter;renderFeed()});
 bindFeedPostActions(root);bindPostMedia();observeFeedMore();
}
async function discardComposerUploadSession(file,parentKey=""){
 const key="km_upload:"+[file.name,file.size,file.lastModified,file.type,parentKey].join("|");
 let saved=null;try{saved=JSON.parse(localStorage.getItem(key)||"null")}catch{}
 if(saved?.media_key&&saved?.upload_id){
  try{await api("/api/feed/media/abort",{method:"POST",body:JSON.stringify({media_key:saved.media_key,upload_id:saved.upload_id})});localStorage.removeItem(key)}catch{}
 }else localStorage.removeItem(key);
}
async function discardComposerUploadSessions(files){
 const prefixes=files.map(file=>"km_upload:"+[file.name,file.size,file.lastModified,file.type,""].join("|"));
 const keys=Object.keys(localStorage).filter(key=>prefixes.some(prefix=>key.startsWith(prefix)));
 await Promise.all(keys.map(async key=>{
  let saved=null;try{saved=JSON.parse(localStorage.getItem(key)||"null")}catch{}
  if(saved?.media_key&&saved?.upload_id){
   try{await api("/api/feed/media/abort",{method:"POST",body:JSON.stringify({media_key:saved.media_key,upload_id:saved.upload_id})});localStorage.removeItem(key)}catch{}
  }else localStorage.removeItem(key);
 }));
}
function clearComposerMedia(){
 const files=[...selectedComposerFiles];if(files.length)void discardComposerUploadSessions(files);
 composerPreviewUrls.forEach(url=>URL.revokeObjectURL(url));composerPreviewUrls=[];selectedComposerFiles=[];
}
function renderComposerMediaPreview(){
 const box=$("postMediaPreview");if(!box)return;
 composerPreviewUrls.forEach(url=>URL.revokeObjectURL(url));composerPreviewUrls=[];
 box.innerHTML=selectedComposerFiles.map((file,index)=>{
  const url=URL.createObjectURL(file);composerPreviewUrls.push(url);
  const media=file.type.startsWith("video/")?'<video src="'+esc(url)+'" muted playsinline preload="metadata"></video>':'<img src="'+esc(url)+'" alt="Pratinjau foto '+(index+1)+'">';
  return '<div class="composer-media-item">'+media+'<button type="button" data-remove-composer-media="'+index+'" aria-label="Hapus lampiran">×</button><small>'+esc(file.name)+' · '+(file.size/1024/1024).toFixed(1)+' MB</small></div>';
 }).join("");
 box.querySelectorAll("[data-remove-composer-media]").forEach(button=>button.onclick=()=>{const removed=selectedComposerFiles.splice(Number(button.dataset.removeComposerMedia),1)[0];if(removed)void discardComposerUploadSessions([removed]);renderComposerMediaPreview();});
 const count=$("postMediaCount");if(count)count.textContent=selectedComposerFiles.length?selectedComposerFiles.length+" lampiran dipilih":"Belum ada foto atau video";
}
async function addComposerMedia(files){
 const incoming=Array.from(files||[]);if(!incoming.length)return;
 const next=[...selectedComposerFiles];
 for(const file of incoming){
  const image=["image/jpeg","image/png","image/webp"].includes(file.type),video=["video/mp4","video/webm","video/quicktime"].includes(file.type);
  if(!image&&!video){toast("Gunakan foto JPG, PNG, WebP atau video MP4, WebM, MOV.");return;}
  if(file.size>(image?15:100)*1024*1024){toast(image?"Foto maksimal 15 MB.":"Video maksimal 100 MB.");return;}
  if(video&&file.size===0){toast("File video kosong.");return;}
  const key=[file.name,file.size,file.lastModified,file.type].join("|");
  if(next.some(item=>[item.name,item.size,item.lastModified,item.type].join("|")===key))continue;
  next.push(file);
 }
 if(next.length>10){toast("Maksimal 10 foto dalam satu postingan.");return;}
 if(next.some(file=>file.type.startsWith("video/"))&&next.length>1){toast("Video harus diunggah sendiri, tidak digabung dengan foto.");return;}
 for(const file of incoming.filter(file=>file.type.startsWith("video/"))){
  if(!next.includes(file))continue;
  const url=URL.createObjectURL(file),video=document.createElement("video");
  try{await new Promise((resolve,reject)=>{video.preload="metadata";video.onloadedmetadata=resolve;video.onerror=()=>reject(new Error("Durasi video tidak dapat dibaca."));video.src=url;});if(!Number.isFinite(video.duration)||video.duration>300)throw new Error("Durasi video maksimal 5 menit.");}
  catch(error){URL.revokeObjectURL(url);video.removeAttribute("src");video.load();toast(error.message);return;}
  URL.revokeObjectURL(url);video.removeAttribute("src");video.load();
 }
 selectedComposerFiles=next;renderComposerMediaPreview();
}
async function uploadComposerMultipart(file,parentKey="",progress=()=>{}){
 const resumeKey="km_upload:"+[file.name,file.size,file.lastModified,file.type,parentKey].join("|");
 let session=null,parts=[];
 try{const saved=JSON.parse(localStorage.getItem(resumeKey)||"null");if(saved?.media_key&&saved?.upload_id){try{parts=await api("/api/feed/media/list-parts",{method:"POST",body:JSON.stringify({media_key:saved.media_key,upload_id:saved.upload_id})});session=saved;}catch{await api("/api/feed/media/abort",{method:"POST",body:JSON.stringify({media_key:saved.media_key,upload_id:saved.upload_id})}).catch(()=>{});localStorage.removeItem(resumeKey);}}}catch{localStorage.removeItem(resumeKey);}
 if(!session){session=await api("/api/feed/media/multipart",{method:"POST",body:JSON.stringify({media_type:file.type,size:file.size,...(parentKey?{parent_key:parentKey}:{})})});localStorage.setItem(resumeKey,JSON.stringify(session));}
 const chunkSize=session.part_size||10*1024*1024,total=Math.ceil(file.size/chunkSize),completed=new Set(parts.map(part=>Number(part.part_number)));
 try{
  for(let part=1;part<=total;part++){
   if(completed.has(part)){progress(Math.round(part/total*100));continue;}
   const blob=file.slice((part-1)*chunkSize,Math.min(part*chunkSize,file.size));let done=false,lastError;
   for(let attempt=1;attempt<=3&&!done;attempt++){
    try{const signed=await api("/api/feed/media/sign-part",{method:"POST",body:JSON.stringify({media_key:session.media_key,upload_id:session.upload_id,part_number:part})});
     await new Promise((resolve,reject)=>{const xhr=new XMLHttpRequest();xhr.open("PUT",signed.signed_url);xhr.setRequestHeader("content-type","application/octet-stream");xhr.upload.onprogress=e=>{if(e.lengthComputable)progress(Math.min(99,Math.round(((part-1+e.loaded/e.total)/total)*100)));};xhr.onload=()=>xhr.status>=200&&xhr.status<300?resolve():reject(new Error("Unggahan bagian gagal (HTTP "+xhr.status+")."));xhr.onerror=()=>reject(new Error("Koneksi terputus. Coba terbitkan lagi untuk melanjutkan unggahan."));xhr.onabort=()=>reject(new Error("Unggahan dibatalkan."));xhr.send(blob);});
     done=true;
    }catch(error){lastError=error;if(attempt<3)await new Promise(resolve=>setTimeout(resolve,600*attempt));}
   }
   if(!done)throw lastError||new Error("Unggahan bagian gagal.");
   completed.add(part);localStorage.setItem(resumeKey,JSON.stringify(session));progress(Math.round(completed.size/total*100));
  }
  const result=await api("/api/feed/media/complete",{method:"POST",body:JSON.stringify({media_key:session.media_key,upload_id:session.upload_id})});localStorage.removeItem(resumeKey);return result;
 }catch(error){throw error;}
}
async function makeComposerThumbnail(file){
 let source,width,height,cleanup=()=>{};
 try{
  if(file.type.startsWith("image/")){const bitmap=await createImageBitmap(file);source=bitmap;width=bitmap.width;height=bitmap.height;cleanup=()=>bitmap.close?.();}
  else{const url=URL.createObjectURL(file),video=document.createElement("video");cleanup=()=>{URL.revokeObjectURL(url);video.pause();video.removeAttribute("src");video.load();};video.muted=true;video.playsInline=true;video.preload="auto";await new Promise((resolve,reject)=>{video.onloadeddata=resolve;video.onerror=()=>reject(new Error("Thumbnail video tidak tersedia."));video.src=url;});source=video;width=video.videoWidth;height=video.videoHeight;}
  if(!width||!height)return null;const scale=Math.min(1,640/Math.max(width,height)),canvas=document.createElement("canvas");canvas.width=Math.max(1,Math.round(width*scale));canvas.height=Math.max(1,Math.round(height*scale));const ctx=canvas.getContext("2d",{alpha:false});if(!ctx)return null;ctx.drawImage(source,0,0,canvas.width,canvas.height);const blob=await new Promise(resolve=>canvas.toBlob(resolve,"image/jpeg",0.82));return blob&&blob.size>0&&blob.size<=2*1024*1024?new File([blob],"thumbnail.jpg",{type:"image/jpeg"}):null;
 }catch{return null;}finally{cleanup();}
}
async function uploadComposerMedia(file,status,uploadedKeys){
 const uploaded=await uploadComposerMultipart(file,"",percent=>{if(status)status.textContent="Mengunggah "+file.name+" · "+percent+"%";});uploadedKeys.push(uploaded.media_key);
 const thumbnail=await makeComposerThumbnail(file);
 if(thumbnail){
  try{await uploadComposerMultipart(thumbnail,uploaded.media_key,percent=>{if(status)status.textContent="Menyimpan thumbnail · "+percent+"%";});}
  catch(error){await discardComposerUploadSession(thumbnail,uploaded.media_key);throw error;}
 }
 return {media_key:uploaded.media_key,media_type:uploaded.media_type};
}
function modal(title,body){
 if(!$("modalBackdrop")){
  modalScrollTop=window.scrollY||document.documentElement.scrollTop||0;pausePageDownloads();
  document.documentElement.classList.add("km-modal-open");document.body.classList.add("km-modal-open");
  document.body.style.position="fixed";document.body.style.top="-"+modalScrollTop+"px";document.body.style.width="100%";
 }
 $("modalRoot").innerHTML='<div class="modal-backdrop" id="modalBackdrop"><section class="modal-card" role="dialog" aria-modal="true" aria-label="'+esc(title)+'"><div class="modal-head"><h2>'+title+'</h2><button class="modal-close" id="modalClose" aria-label="Tutup">×</button></div>'+body+'</section></div>';
 $("modalClose").onclick=closeModal;$("modalBackdrop").onclick=e=>{if(e.target.id==="modalBackdrop")closeModal()};
}
function closeModal(){
 if(composerSubmitting)return;clearComposerMedia();$("modalRoot").innerHTML="";
 document.documentElement.classList.remove("km-modal-open");document.body.classList.remove("km-modal-open");
 document.body.style.position="";document.body.style.top="";document.body.style.width="";
 window.scrollTo(0,modalScrollTop);resumePageDownloads();
}
function openComposer(type="info"){
 if(!requireLogin())return;composerSubmitting=false;clearComposerMedia();
 modal("Bagikan sesuatu yang berarti",'<form id="postForm"><div class="field"><label for="postType">Apa yang ingin kamu bagikan?</label><select id="postType"><option value="info">Cerita atau informasi pekerjaan</option><option value="job">Mencari pekerja / pasang lowongan</option><option value="service">Menawarkan jasa</option><option value="skill">Memperkenalkan keahlian</option></select></div><div class="field"><label for="postBody">Ceritakan lebih lengkap</label><textarea id="postBody" maxlength="8000" required placeholder="Tulis dengan gaya bahasamu sendiri…"></textarea></div><div id="postExtra"></div><div class="field composer-media-field"><label for="postMedia">Foto atau video (opsional)</label><input id="postMedia" type="file" accept="image/jpeg,image/png,image/webp,video/mp4,video/webm,video/quicktime" multiple><small id="postMediaCount" class="field-hint">Belum ada foto atau video</small><div id="postMediaPreview" class="composer-media-preview"></div><small class="field-hint">Maksimal 10 foto (15 MB/foto), atau 1 video (100 MB, maksimal 5 menit). Video tidak bisa digabung dengan foto.</small></div><p id="createStatus" class="field-hint" role="status" aria-live="polite"></p><div class="modal-actions"><button type="button" class="ghost-button" id="cancelPost">Nanti saja</button><button class="primary-button" id="publishPost" type="submit">Terbitkan cerita</button></div></form>');
 $("postType").value=type;
 const extra=()=>{const t=$("postType").value;$("postExtra").innerHTML=t==="job"||t==="service"?'<div class="field"><label for="postCity">Kota</label><input id="postCity" required placeholder="Contoh: Bandung"></div><div class="field"><label for="postCategory">Cara pengerjaan</label><select id="postCategory"><option value="offline">Bertemu langsung</option><option value="online">Dikerjakan online</option></select></div><div class="field"><label for="postWage">Upah / bayaran (rupiah)</label><input id="postWage" type="number" min="0" placeholder="Boleh dikosongkan jika dinegosiasikan"></div><label class="muted"><input id="postNegotiable" type="checkbox"> Bisa dibicarakan bersama</label>':t==="skill"?'<div class="field"><label for="postSkill">Keahlian yang ingin dikenal</label><input id="postSkill" required placeholder="Contoh: desain grafis"></div>':'<p class="field-hint">Cerita dan informasi tidak perlu mencantumkan kota atau upah.</p>'};
 $("postType").onchange=extra;extra();$("cancelPost").onclick=closeModal;
 $("postMedia").onchange=async event=>{await addComposerMedia(event.target.files);event.target.value="";};
 $("postForm").onsubmit=async event=>{
  event.preventDefault();const button=$("publishPost"),status=$("createStatus");if(button.disabled)return;
  const t=$("postType").value,b={post_type:t,body:$("postBody").value.trim()};
  if(t==="job"||t==="service"){b.city=$("postCity").value.trim();b.category=$("postCategory").value;b.wage_negotiable=$("postNegotiable").checked;b.wage_amount_idr=$("postWage").value||null;}
  else if(t==="skill")b.skill_name=$("postSkill").value.trim();
  if(!b.body){toast("Isi cerita wajib diisi.");return;}
  composerSubmitting=true;button.disabled=true;button.textContent="Menyiapkan…";const uploaded=[];$("modalClose").disabled=true;$("postForm").querySelectorAll("input,textarea,select,button").forEach(control=>{if(control.id!=="publishPost")control.disabled=true;});
  try{
   if(selectedComposerFiles.length){
    const media=[];
    for(let i=0;i<selectedComposerFiles.length;i++){status.textContent="Mengunggah lampiran "+(i+1)+" dari "+selectedComposerFiles.length+"…";const item=await uploadComposerMedia(selectedComposerFiles[i],status,uploaded);media.push(item);}
    if(media[0].media_type==="video"){b.media_key=media[0].media_key;b.media_type="video";}
    else b.media_items=media;
   }
   status.textContent="Menerbitkan cerita…";button.textContent="Menerbitkan…";
   await api("/api/feed/posts",{method:"POST",body:JSON.stringify(b)});
   composerSubmitting=false;closeModal();toast("Cerita kamu sudah dibagikan. Terima kasih!");state.filter="";await renderFeed();
  }catch(error){
   for(const key of uploaded)await api("/api/feed/media",{method:"DELETE",body:JSON.stringify({media_key:key})}).catch(()=>{});
   composerSubmitting=false;$("modalClose").disabled=false;$("postForm").querySelectorAll("input,textarea,select,button").forEach(control=>{if(control.id!=="publishPost")control.disabled=false;});status.textContent=error.message||"Postingan belum berhasil diterbitkan.";toast(status.textContent);button.disabled=false;button.textContent="Coba terbitkan lagi";
  }
 };
}
async function likePost(id){if(!requireLogin())return;try{const result=await api("/api/feed/posts/"+id+"/like",{method:"POST",body:"{}"});toast(result.liked?"Postingan disukai.":"Suka dibatalkan.");await renderFeed()}catch(e){toast(e.message)}}
async function togglePostComments(id){const panel=document.querySelector('[data-comments-panel="'+CSS.escape(id)+'"]');if(!panel)return;if(!panel.hidden){panel.hidden=true;return}panel.hidden=false;await loadPostComments(id,false)}
function renderPostComments(id,rows,all){const list=document.querySelector('[data-comments-list="'+CSS.escape(id)+'"]');if(!list)return;const visible=all?rows:rows.slice(-7);list.innerHTML=(visible.length?visible.map(c=>'<article class="post-comment">'+avatar(c.avatar_url,c.full_name,'comment-avatar')+'<div><b>'+esc(c.full_name||"Pengguna")+'</b><small>'+ago(c.created_at)+'</small><p>'+esc(c.body)+'</p></div></article>').join(""):'<p class="field-hint">Belum ada komentar. Jadilah yang pertama berbagi tanggapan.</p>')+(rows.length>7?'<button type="button" class="comment-view-toggle" data-comment-view="'+id+'" data-all="'+all+'">'+(all?'Sembunyikan komentar lama':'Lihat semua '+rows.length+' komentar')+'</button>':"");list.querySelector("[data-comment-view]")?.addEventListener("click",()=>renderPostComments(id,rows,!all))}
async function loadPostComments(id,all=false){try{const rows=await api("/api/feed/posts/"+id+"/comments")||[];rows.reverse();renderPostComments(id,rows,all)}catch(e){const list=document.querySelector('[data-comments-list="'+CSS.escape(id)+'"]');if(list)list.textContent=e.message}}
async function submitPostComment(event,id){event.preventDefault();if(!requireLogin())return;const form=event.currentTarget,field=form.querySelector("textarea"),button=form.querySelector("button"),body=field.value.trim();if(!body)return;button.disabled=true;try{await api("/api/feed/posts/"+id+"/comments",{method:"POST",body:JSON.stringify({body})});field.value="";toast("Komentarmu sudah terkirim.");await loadPostComments(id,false);const post=state.feed.find(p=>String(p.id)===String(id));if(post)post.comment_count=Number(post.comment_count||0)+1;const card=document.querySelector('[data-post-card="'+CSS.escape(id)+'"] .post-meta span:last-child');if(card)card.textContent="💬 "+post.comment_count+" komentar"}catch(e){toast(e.message)}finally{button.disabled=false}}
async function toggleSavePost(id,saved){if(!requireLogin())return;try{const result=await api("/api/feed/posts/"+id+"/save",{method:saved?"DELETE":"POST",body:saved?undefined:"{}"});const post=state.feed.find(p=>String(p.id)===String(id));if(post)post.is_saved=Boolean(result.saved);const button=document.querySelector('[data-save="'+CSS.escape(id)+'"]');if(button){button.dataset.saved=String(Boolean(result.saved));button.textContent=result.saved?"🔖 Tersimpan":"🔖 Simpan"}toast(result.saved?"Postingan disimpan.":"Postingan dihapus dari simpanan.")}catch(e){toast(e.message)}}
async function reportPost(id){if(!requireLogin())return;let dialog=document.getElementById("feedReportDialog");if(!dialog){dialog=document.createElement("dialog");dialog.id="feedReportDialog";dialog.className="post-report-dialog";dialog.innerHTML='<form method="dialog" class="post-report-card"><h3>Laporkan postingan</h3><p>Bantu jaga KerjaMudah tetap aman dan nyaman.</p><label for="feedReportReason">Alasan laporan</label><select id="feedReportReason" required><option value="">Pilih alasan</option><option value="spam">Spam</option><option value="scam">Penipuan</option><option value="harassment">Pelecehan/perundungan</option><option value="fake_account">Akun palsu</option><option value="inappropriate">Konten tidak pantas</option><option value="other">Lainnya</option></select><label for="feedReportDetails">Keterangan (opsional)</label><textarea id="feedReportDetails" rows="3" maxlength="1500" placeholder="Jelaskan secara singkat…"></textarea><div class="modal-actions"><button type="button" class="ghost-button" data-report-cancel>Batal</button><button class="primary-button" type="submit">Kirim laporan</button></div></form>';document.body.append(dialog);dialog.querySelector("[data-report-cancel]").onclick=()=>dialog.close();dialog.querySelector("form").onsubmit=async e=>{e.preventDefault();const reason=dialog.querySelector("#feedReportReason").value,details=dialog.querySelector("#feedReportDetails").value;const submit=dialog.querySelector('button[type="submit"]');if(!reason){toast("Pilih alasan laporan terlebih dahulu.");return}submit.disabled=true;try{await api("/api/feed/posts/"+dialog.dataset.postId+"/report",{method:"POST",body:JSON.stringify({reason,details})});dialog.close();toast("Laporan terkirim untuk ditinjau.")}catch(error){toast(error.message)}finally{submit.disabled=false}}}dialog.dataset.postId=id;dialog.querySelector("form").reset();dialog.showModal()}
async function sharePost(id){if(!requireLogin())return;try{const r=await api("/api/feed/posts/"+id+"/share",{method:"POST",body:"{}"});const url=location.origin+location.pathname+"?post="+id;if(navigator.share)await navigator.share({title:"Cerita di KerjaMudah",url});else await navigator.clipboard.writeText(url);toast("Cerita siap dibagikan.");}catch(e){toast(e.message)}}
async function chatFromPost(id){if(!requireLogin())return;try{const c=await api("/api/feed/posts/"+id+"/conversation",{method:"POST",body:"{}"});state.activeChat=c.id;setRoute("pesan")}catch(e){toast(e.message)}}
function renderExplore(){const root=$("mainContent");root.innerHTML=heading("KENALAN & KOLABORASI","Temukan orang yang menginspirasi","Cari teman baru, rekan kerja, atau seseorang dengan keahlian yang kamu butuhkan.")+'<form class="explore-search" id="peopleSearch"><input id="peopleQuery" placeholder="Cari nama, username, atau keahlian…" autocomplete="off"><button class="primary-button">Cari</button></form><div id="searchHistory"></div><div id="peopleResults">'+empty("⌕","Siapa yang ingin kamu temui?","Mulai dengan mengetik nama, username, atau keahlian seseorang.")+'</div>';const form=$("peopleSearch");form.onsubmit=e=>{e.preventDefault();searchPeople($("peopleQuery").value)};loadSearchHistory();$("peopleQuery").oninput=()=>{clearTimeout(state.searchTimer);state.searchTimer=setTimeout(()=>{if($("peopleQuery").value.trim().length>=2)searchPeople($("peopleQuery").value)},450)}}
async function loadSearchHistory(){if(!token())return;try{const rows=await api("/api/users/search-history")||[];const el=$("searchHistory");if(!el)return;el.innerHTML=rows.length?'<div class="history-head"><b>Yang baru kamu cari</b><button type="button" id="clearHistory">Bersihkan</button></div><div class="history-chips">'+rows.map(r=>'<button type="button" data-history="'+esc(r.query)+'">⌕ '+esc(r.query)+'</button>').join("")+'</div>':"";el.querySelectorAll("[data-history]").forEach(b=>b.onclick=()=>{$("peopleQuery").value=b.dataset.history;searchPeople(b.dataset.history)});$("clearHistory")?.addEventListener("click",async()=>{try{await api("/api/users/search-history",{method:"DELETE"});el.innerHTML="";toast("Riwayat pencarian dibersihkan.")}catch(e){toast(e.message)}})}catch{}}
async function searchPeople(q){if(!requireLogin())return;const box=$("peopleResults");box.innerHTML='<div class="loading-state"><span class="loader"></span><p>Sedang mencari teman baru…</p></div>';try{state.people=await api("/api/users/search?q="+encodeURIComponent(q.trim()))||[];await loadSearchHistory();box.innerHTML=state.people.length?'<div class="people-grid">'+state.people.map(p=>'<article class="person-card"><div class="person-top"><a href="#profil/'+p.id+'">'+avatar(p.avatar_url,p.full_name)+'</a><div><b><a href="#profil/'+p.id+'">'+esc(p.full_name)+'</a></b><small>@'+esc(p.username||"pengguna")+' · '+Number(p.followers_count||0)+' pengikut</small></div></div><p class="person-bio">'+esc(p.bio||"Belum menambahkan cerita singkat.")+'</p><div class="person-skills">'+(p.skills||[]).slice(0,3).map(s=>'<span class="skill-pill">'+esc(s)+'</span>').join("")+'</div><div class="person-actions"><button class="soft-button" data-follow="'+p.id+'" data-following="'+p.is_following+'">'+(p.is_following?"Mengikuti":"Ikuti")+'</button><button class="ghost-button" data-person-chat="'+p.id+'">Sapa</button></div></article>').join("")+'</div>':empty("♡","Belum ketemu orangnya","Coba kata kunci lain, siapa tahu ada teman baru yang cocok.");box.querySelectorAll("[data-follow]").forEach(b=>b.onclick=()=>toggleFollow(b.dataset.follow,b.dataset.following==="true"));box.querySelectorAll("[data-person-chat]").forEach(b=>b.onclick=()=>startChat(b.dataset.personChat))}catch(e){box.innerHTML=empty("☁","Pencarian belum berhasil",esc(e.message))}}
async function toggleFollow(id,following){if(!requireLogin())return;try{await api("/api/users/"+id+"/follow",{method:following?"DELETE":"POST",body:following?undefined:"{}"});toast(following?"Kamu berhenti mengikuti akun ini.":"Kamu mulai mengikuti akun ini.");searchPeople($("peopleQuery").value)}catch(e){toast(e.message)}}
async function startChat(id){if(!requireLogin())return;try{const c=await api("/api/users/"+encodeURIComponent(id)+"/conversation",{method:"POST",body:"{}"});state.activeChat=c.id;setRoute("pesan")}catch(e){toast(e.message)}}
async function refreshChatBadge(){const badges=[$("chatBadge"),$("mobileChatBadge")].filter(Boolean);if(!badges.length)return;if(!token()){badges.forEach(b=>{b.hidden=true;b.textContent=""});return}try{const rows=await api("/api/conversations")||[];const unread=rows.reduce((sum,row)=>sum+Math.max(0,Number(row.unread_count)||0),0);badges.forEach(b=>{b.hidden=unread===0;b.textContent=unread>99?"99+":String(unread);b.setAttribute("aria-label",unread+" pesan belum dibaca")})}catch{}}
async function renderChat(){const root=$("mainContent");if(!requireLogin()){root.innerHTML=empty("♡","Percakapanmu menunggu","Masuk untuk menyapa teman dan melanjutkan obrolan.",'<a class="primary-button" href="./login.html">Masuk ke KerjaMudah</a>');return}state.conversations=await api("/api/conversations")||[];refreshChatBadge();root.innerHTML=heading("RUANG CERITA","Pesan yang mendekatkan","Obrolan ringan, ide, dan rencana baik dimulai dari sini.")+'<div class="chat-layout"><section class="chat-list"><b class="chat-list-title">Percakapanmu</b><input id="chatSearch" class="chat-search" placeholder="Cari nama teman…"><div id="chatItems">'+chatItems(state.conversations)+'</div></section><section class="chat-room" id="chatRoom">'+(state.activeChat?'<div class="loading-state"><span class="loader"></span><p>Membuka percakapan…</p></div>':empty("♡","Pilih teman untuk disapa","Obrolan yang kamu pilih akan muncul di sini."))+'</section></div>';bindChatItems();$("chatSearch").oninput=()=>{const q=$("chatSearch").value.toLowerCase();$("chatItems").innerHTML=chatItems(state.conversations.filter(c=>(c.other_user_name||"").toLowerCase().includes(q)));bindChatItems()};if(state.activeChat)await openChat(state.activeChat)}
function chatItems(rows){return rows.length?rows.map(c=>'<div class="chat-item '+(state.activeChat===c.id?"active":"")+'" data-open-chat="'+esc(c.id)+'">'+avatar(c.avatar_url,c.other_user_name)+'<div class="chat-item-main"><b>'+esc(c.other_user_name)+'</b><small>'+esc(c.last_message||"Mulai percakapan")+'</small></div><span class="chat-time">'+ago(c.last_message_at||c.updated_at)+'</span></div>').join(""):empty("♡","Belum ada obrolan","Saat kamu menyapa seseorang, percakapan kalian akan muncul di sini.") }
function bindChatItems(){$("chatItems")?.querySelectorAll("[data-open-chat]").forEach(el=>el.onclick=()=>{state.activeChat=el.dataset.openChat;openChat(state.activeChat)})}
function chatBubble(m){let body=esc(m.body||"");if(m.message_type==="image"&&m.media_url)body='<img class="chat-attachment-image" src="'+esc(m.media_url)+'" loading="lazy" decoding="async" alt="Foto dari galeri">';else if(m.message_type==="video"&&m.media_url)body='<video class="chat-attachment-video" controls playsinline preload="none" data-video-src="'+esc(m.media_url)+'" aria-label="Video dari galeri"></video>';else if(m.message_type==="file"&&m.media_url)body='<a class="chat-attachment-file" href="'+esc(m.media_url)+'" target="_blank" rel="noopener">📎 '+esc(m.media_file_name||"Buka file")+'</a>';else if(m.message_type==="location")body='<span>📍 Lokasi dibagikan</span>';return '<div class="bubble '+(m.sender_id===user()?.id?"mine":"")+'">'+body+'<time>'+ago(m.created_at)+'</time></div>'}
function bindChatLazyMedia(){const root=$("messageList");if(!root)return;const videos=[...root.querySelectorAll("video[data-video-src]")];if(!videos.length)return;if(!("IntersectionObserver" in window)){videos.forEach(v=>{v.src=v.dataset.videoSrc;v.load()});return}const observer=new IntersectionObserver(entries=>entries.forEach(entry=>{if(entry.isIntersecting){const v=entry.target;if(!v.src){v.src=v.dataset.videoSrc;v.load()}observer.unobserve(v)}}),{root,rootMargin:"160px"});videos.forEach(v=>observer.observe(v))}
async function uploadGalleryFiles(fileList,conversationId){if(!requireLogin())return;const files=Array.from(fileList||[]);if(!files.length)return;const allowed=["image/jpeg","image/png","image/webp","video/mp4","video/webm","video/quicktime"];for(const f of files){if(!allowed.includes(f.type)){toast("Galeri hanya menerima foto JPG, PNG, WEBP, atau video MP4, WEBM, MOV.");return}const limit=f.type.startsWith("video/")?100*1000*1000:20*1024*1024;if(f.size>limit){toast((f.type.startsWith("video/")?"Video maksimal 100 MB.":"Foto maksimal 20 MB."));return}}const picker=$("galleryPicker"),button=$("galleryButton");if(picker)picker.disabled=true;if(button)button.disabled=true;try{for(let i=0;i<files.length;i++){const file=files[i];toast("Mengunggah "+(i+1)+" dari "+files.length+"…");const uploadId=crypto.randomUUID(),clientMessageId=crypto.randomUUID();const options={method:"POST",headers:{"content-type":file.type,"x-upload-id":uploadId,"authorization":"Bearer "+token()},body:file};const response=await (window.KM_UPLOAD?window.KM_UPLOAD(API+"/api/conversations/"+encodeURIComponent(conversationId)+"/media",options):fetch(API+"/api/conversations/"+encodeURIComponent(conversationId)+"/media",options));const payload=await response.json().catch(()=>null);if(!response.ok||!payload?.ok)throw new Error(payload?.message||"Lampiran gagal diunggah.");const upload=payload.data;await api("/api/conversations/"+encodeURIComponent(conversationId)+"/messages",{method:"POST",body:JSON.stringify({message_type:upload.media_type,media_key:upload.media_key,media_mime_type:upload.media_mime_type,media_file_name:file.name||"Galeri",client_message_id:clientMessageId})})}state.messages=await api("/api/conversations/"+encodeURIComponent(conversationId)+"/messages")||[];const list=$("messageList");if(list){list.innerHTML=state.messages.map(chatBubble).join("");list.scrollTop=list.scrollHeight;bindChatLazyMedia()}state.conversations=await api("/api/conversations")||[];const items=$("chatItems");if(items){items.innerHTML=chatItems(state.conversations);bindChatItems()}toast(files.length===1?"Foto/video berhasil dikirim.":files.length+" foto/video berhasil dikirim.")}catch(e){toast(e.message||"Galeri belum berhasil dikirim.")}finally{if(picker){picker.disabled=false;picker.value=""}if(button)button.disabled=false}}

function resizeChatComposer(input){if(!input)return;input.style.height="auto";input.style.height=Math.min(input.scrollHeight,116)+"px"}
async function openChat(id){const c=state.conversations.find(x=>x.id===id);const room=$("chatRoom");try{state.messages=await api("/api/conversations/"+encodeURIComponent(id)+"/messages")||[];await refreshChatBadge();state.conversations=await api("/api/conversations")||[];const chatListEl=$("chatItems");if(chatListEl){const q=$("chatSearch")?.value.toLowerCase()||"";chatListEl.innerHTML=chatItems(state.conversations.filter(x=>(x.other_user_name||"").toLowerCase().includes(q)));bindChatItems()}room.innerHTML='<div class="chat-room-head">'+avatar(c?.avatar_url,c?.other_user_name)+'<div><b>'+esc(c?.other_user_name||"Teman KerjaMudah")+'</b><div class="muted">Senang bisa terhubung denganmu</div></div></div><div class="chat-messages" id="messageList">'+state.messages.map(chatBubble).join("")+'</div><form class="chat-compose" id="sendMessage"><div class="chat-attach-actions"><button class="chat-tool-button" type="button" id="galleryButton" aria-label="Pilih foto atau video dari galeri">▧ <span>Galeri</span></button><input id="galleryPicker" type="file" accept="image/jpeg,image/png,image/webp,video/mp4,video/webm,video/quicktime" multiple hidden></div><textarea id="messageText" rows="1" maxlength="4000" placeholder="Tulis pesan…" autocomplete="off" aria-label="Tulis pesan"></textarea><button class="primary-button" type="submit" aria-label="Kirim pesan">Kirim</button></form>';const list=$("messageList");list.scrollTop=list.scrollHeight;bindChatLazyMedia();const galleryButton=$("galleryButton"),galleryPicker=$("galleryPicker");galleryButton.onclick=()=>galleryPicker.click();galleryPicker.onchange=()=>uploadGalleryFiles(galleryPicker.files,id);const input=$("messageText");input.addEventListener("input",()=>resizeChatComposer(input));input.addEventListener("keydown",e=>{if(e.key==="Enter"&&!e.shiftKey){e.preventDefault();$("sendMessage").requestSubmit()}});$("sendMessage").onsubmit=async e=>{e.preventDefault();const body=input.value.trim();if(!body)return;input.disabled=true;const submit=$("sendMessage").querySelector('button[type="submit"]');if(submit)submit.disabled=true;try{await api("/api/conversations/"+encodeURIComponent(id)+"/messages",{method:"POST",body:JSON.stringify({message_type:"text",body})});state.messages=await api("/api/conversations/"+encodeURIComponent(id)+"/messages")||[];const messageList=$("messageList");if(messageList){messageList.innerHTML=state.messages.map(chatBubble).join("");messageList.scrollTop=messageList.scrollHeight;bindChatLazyMedia()}input.value="";resizeChatComposer(input);state.conversations=await api("/api/conversations")||[];const chatItemsEl=$("chatItems");if(chatItemsEl){const q=$("chatSearch")?.value.toLowerCase()||"";chatItemsEl.innerHTML=chatItems(state.conversations.filter(x=>(x.other_user_name||"").toLowerCase().includes(q)));bindChatItems()}}catch(err){toast(err.message)}finally{if($("messageText"))$("messageText").disabled=false;if($("sendMessage")?.querySelector('button[type="submit"]'))$("sendMessage").querySelector('button[type="submit"]').disabled=false;input.focus()}}}catch(e){room.innerHTML=empty("☁","Pesan belum bisa dibuka",esc(e.message))}}

let appChatSocket=null,appChatReconnectTimer=null,appChatPollTimer=null,appChatAttempts=0,appChatVisibilityBound=false;
function appChatRealtimeUrl(){return API.replace(/^https:/i,"wss:").replace(/^http:/i,"ws:")+"/api/chat/realtime"}
async function syncAppChatState(){
 if(!token()||!navigator.onLine)return;
 try{
  state.conversations=await api("/api/conversations")||[];
  await refreshChatBadge();
  if(state.route==="pesan"&&state.activeChat){
   const exists=state.conversations.some(c=>String(c.id)===String(state.activeChat));
   if(exists)await openChat(state.activeChat);
   else{state.activeChat=null;await renderChat()}
  }else if(state.route==="pesan"){
   const items=$("chatItems");
   if(items){items.innerHTML=chatItems(state.conversations);bindChatItems()}
  }
 }catch{}
}
function startAppChatPolling(){
 if(appChatPollTimer||document.hidden||!navigator.onLine||appChatSocket?.readyState===WebSocket.OPEN)return;
 appChatPollTimer=setInterval(()=>{if(!document.hidden&&navigator.onLine&&appChatSocket?.readyState!==WebSocket.OPEN)syncAppChatState()},30000);
}
function scheduleAppChatReconnect(){
 if(appChatReconnectTimer||document.hidden||!navigator.onLine||!token())return;
 const delay=Math.min(30000,1000*(2**Math.min(appChatAttempts,5)));appChatAttempts++;
 appChatReconnectTimer=setTimeout(()=>{appChatReconnectTimer=null;connectAppChatRealtime()},delay);
}
function connectAppChatRealtime(){
 if(!token()||!navigator.onLine||appChatSocket&&[WebSocket.CONNECTING,WebSocket.OPEN].includes(appChatSocket.readyState))return;
 if(appChatReconnectTimer){clearTimeout(appChatReconnectTimer);appChatReconnectTimer=null}
 let socket;
 try{socket=new WebSocket(appChatRealtimeUrl(),["km-chat-v1","bearer."+token()])}
 catch{startAppChatPolling();scheduleAppChatReconnect();return}
 appChatSocket=socket;
 socket.addEventListener("open",()=>{appChatAttempts=0;if(appChatPollTimer){clearInterval(appChatPollTimer);appChatPollTimer=null}syncAppChatState()});
 socket.addEventListener("message",event=>{
  let payload;try{payload=JSON.parse(event.data)}catch{return}
  if(payload?.type==="message")syncAppChatState();
 });
 socket.addEventListener("close",()=>{if(appChatSocket===socket)appChatSocket=null;startAppChatPolling();scheduleAppChatReconnect()});
 socket.addEventListener("error",()=>{try{socket.close()}catch{}});
}
function stopAppChatPolling(){if(appChatPollTimer){clearInterval(appChatPollTimer);appChatPollTimer=null}}
function initAppChatRealtime(){
 if(appChatVisibilityBound)return;appChatVisibilityBound=true;
 connectAppChatRealtime();startAppChatPolling();
 window.addEventListener("online",()=>{connectAppChatRealtime();startAppChatPolling()});
 window.addEventListener("offline",stopAppChatPolling);
 document.addEventListener("visibilitychange",()=>{
  if(document.hidden){stopAppChatPolling();if(appChatReconnectTimer){clearTimeout(appChatReconnectTimer);appChatReconnectTimer=null}}
  else{connectAppChatRealtime();startAppChatPolling();syncAppChatState()}
 });
}
async function renderPublicProfile(id){const root=$("mainContent");if(!requireLogin()){root.innerHTML=empty("☺","Kenali temanmu lebih dekat","Masuk untuk melihat profil komunitas KerjaMudah.",'<a class="primary-button" href="./login.html">Masuk</a>');return}const p=await api("/api/users/"+encodeURIComponent(id)+"/profile");root.innerHTML=heading("KENALI LEBIH DEKAT","Ruang "+esc(p.full_name||"teman baru"),"Kenali cerita, keahlian, dan hal baik yang dibagikan.")+'<section class="profile-hero"><div class="profile-cover">'+(p.cover_url?'<img class="profile-cover-image" src="'+esc(p.cover_url)+'" alt="Foto sampul profil">':'<span class="profile-cover-placeholder">KerjaMudah</span>')+'</div><div class="profile-identity">'+avatar(p.avatar_url,p.full_name)+'<div><h2>'+esc(p.full_name)+'</h2><p>@'+esc(p.username||"anggota")+'</p></div></div><div class="profile-stats"><div><b>'+Number(p.followers_count||0)+'</b><small>Pengikut</small></div><div><b>'+Number(p.following_count||0)+'</b><small>Mengikuti</small></div><div><b>'+Number(p.friend_count||0)+'</b><small>Teman</small></div></div></section><section class="surface-card" style="padding:17px"><b style="font:700 13px Plus Jakarta Sans">Tentang '+esc(p.full_name||"teman ini")+'</b><p class="muted">'+esc(p.bio||"Belum menambahkan cerita singkat.")+'</p><div class="person-skills">'+(p.skills||[]).map(x=>'<span class="skill-pill">'+esc(x)+'</span>').join("")+'</div></section><section class="surface-card" style="padding:17px;margin-top:14px"><b style="font:700 13px Plus Jakarta Sans">Cerita yang dibagikan</b><div class="feed-stack" style="margin-top:12px">'+(p.public_posts!==false&&p.posts?.length?p.posts.map(postCard).join(""):empty("✧","Belum ada cerita publik","Saat ada cerita yang dibagikan, kamu bisa melihatnya di sini."))+'</div></section><div class="person-actions" style="margin-top:14px"><button class="primary-button" id="publicFollow">'+(p.is_following?"Berhenti mengikuti":"Ikuti")+'</button><button class="ghost-button" id="publicChat">Mulai percakapan</button></div>';$("publicFollow").onclick=async()=>{try{await api("/api/users/"+id+"/follow",{method:p.is_following?"DELETE":"POST",body:p.is_following?undefined:"{}"});toast(p.is_following?"Kamu berhenti mengikuti akun ini.":"Kamu mulai mengikuti akun ini.");await renderPublicProfile(id)}catch(e){toast(e.message)}};$("publicChat").onclick=()=>startChat(id);if(p.friend_status==="friends")$("publicChat").textContent="Sudah Berteman · Kirim Pesan";bindPostMedia()}
async function uploadProfileImage(kind,input){
 const file=input.files?.[0];if(!file)return;
 if(!["image/jpeg","image/png","image/webp"].includes(file.type)){toast("Pilih foto JPG, PNG, atau WebP.");input.value="";return}
 if(file.size>5*1024*1024){toast("Ukuran foto maksimal 5 MB.");input.value="";return}
 if(!requireLogin()){input.value="";return}
 const status=$("profilePhotoStatus"),label=kind==="cover"?"foto sampul":"foto profil";
 if(status)status.textContent="Mengunggah "+label+"…";
 const headers={authorization:"Bearer "+token(),"content-type":file.type,"x-upload-id":crypto.randomUUID()};
 try{
  const response=await fetch(API+"/api/profile/"+kind,{method:"POST",headers,body:file});
  const payload=await response.json().catch(()=>null);
  if(!response.ok||!payload?.ok)throw new Error(payload?.message||"Foto belum berhasil disimpan.");
  const url=payload.data?.[kind+"_url"];if(!url)throw new Error("Server belum mengembalikan alamat foto yang tersimpan.");
  if(kind==="cover"){
   state.profile.cover_url=url;let image=document.querySelector(".profile-cover-image");
   if(!image){image=document.createElement("img");image.className="profile-cover-image";image.alt="Foto sampul profil";$("mainContent").querySelector(".profile-cover")?.prepend(image)}
   image.src=url;
  }else{
   state.profile.avatar_url=url;$("profileAvatarPreview").innerHTML=avatar(url,state.profile.full_name);
   if(user()&&$("topAvatar")){$("topAvatar").innerHTML=avatar(url,state.profile.full_name,"top-avatar");}
  }
  if(status)status.textContent=(kind==="cover"?"Foto sampul":"Foto profil")+" berhasil disimpan permanen.";
  toast((kind==="cover"?"Foto sampul":"Foto profil")+" berhasil disimpan.");
 }catch(error){if(status)status.textContent=error.message;toast(error.message)}
 finally{input.value=""}
}
async function renderProfile(){const root=$("mainContent");if(!requireLogin()){root.innerHTML=empty("☺","Saatnya memperkenalkan dirimu","Masuk untuk melihat dan mempercantik profilmu.",'<a class="primary-button" href="./login.html">Masuk</a>');return}state.profile=await api("/api/profile");const p=state.profile;const posts=await api("/api/profile/posts")||[];root.innerHTML=heading("RUANG PRIBADIMU","Profil yang bercerita","Tunjukkan siapa dirimu dan hal baik yang bisa kamu bagikan.",'<button type="button" class="soft-button" id="profileAdInfo" hidden>ℹ️ Informasi iklan</button> <a class="soft-button" href="./account-settings.html">Atur akun</a>')+'<section class="profile-hero"><div class="profile-cover">'+(p.cover_url?'<img class="profile-cover-image" src="'+esc(p.cover_url)+'" alt="Foto sampul profil">':'<span class="profile-cover-placeholder">Ruang ceritamu di KerjaMudah</span>')+'<label class="profile-cover-edit" for="profileCoverFile">✎ Edit Sampul</label><input id="profileCoverFile" class="profile-photo-input" type="file" accept="image/jpeg,image/png,image/webp" hidden></div><div class="profile-identity"><div class="profile-avatar-wrap" id="profileAvatarPreview">'+avatar(p.avatar_url,p.full_name)+'</div><label class="profile-avatar-edit" for="profileAvatarFile">✎ Edit Foto</label><input id="profileAvatarFile" class="profile-photo-input" type="file" accept="image/jpeg,image/png,image/webp" hidden><div class="profile-identity-copy"><h2>'+esc(p.full_name)+'</h2><p>@'+esc(p.username||"anggota-kerjamudah")+' · '+esc(p.city||"Lokasi belum diisi")+'</p></div></div><div class="profile-stats"><div><b>'+Number(p.followers_count||0)+'</b><small>Pengikut</small></div><div><b>'+Number(p.following_count||0)+'</b><small>Mengikuti</small></div><div><b>'+Number(p.friend_count||0)+'</b><small>Teman</small></div></div><p id="profilePhotoStatus" class="profile-photo-status" role="status" aria-live="polite"></p></section><section class="surface-card" style="padding:17px;margin-bottom:14px"><b style="font:700 13px Plus Jakarta Sans">Tentang dirimu</b><p class="muted">'+esc(p.bio||"Belum ada cerita singkat. Tambahkan sedikit tentang dirimu di pengaturan akun.")+'</p><div class="person-skills">'+(p.skills||[]).map(x=>'<span class="skill-pill">'+esc(x)+'</span>').join("")+'</div></section><h2 style="font:700 15px Plus Jakarta Sans;margin:20px 0 12px">Cerita yang pernah kamu bagikan</h2><div class="feed-stack">'+(posts.length?posts.map(postCard).join(""):empty("✧","Profilmu masih menunggu cerita","Bagikan postingan pertamamu dan biarkan orang lain mengenalmu.",'<button class="primary-button" id="profileCompose">Bagikan cerita</button>'))+'</div>';$("profileCompose")?.addEventListener("click",()=>openComposer());const profileAdInfo=$("profileAdInfo");if(profileAdInfo){profileAdInfo.hidden=!isAndroidApp();profileAdInfo.addEventListener("click",showAdInfo)}$("profileCoverFile")?.addEventListener("change",event=>uploadProfileImage("cover",event.currentTarget));$("profileAvatarFile")?.addEventListener("change",event=>uploadProfileImage("avatar",event.currentTarget));bindPostMedia()}
async function loadSuggested(){if(!token())return;try{const rows=await api("/api/recommendations");if(!Array.isArray(rows)||!rows.length)return;$("suggestedPeople").innerHTML=rows.slice(0,4).map(p=>'<div class="suggested-person">'+avatar(p.avatar_url,p.full_name)+'<div><b>'+esc(p.full_name)+'</b><small>'+esc((p.skills||[]).slice(0,1).join("")||"Anggota komunitas")+'</small></div><button data-suggest-follow="'+p.id+'">Ikuti</button></div>').join("");$("suggestedPeople").querySelectorAll("[data-suggest-follow]").forEach(b=>b.onclick=()=>toggleFollow(b.dataset.suggestFollow,false))}catch{}}
async function loadNotifications(){if(!token())return;try{const n=await api("/api/notifications");if(Array.isArray(n)&&n.some(x=>!x.read_at))$("notificationDot").hidden=false}catch{}}
$("notificationsBtn").onclick=async()=>{if(!requireLogin())return;try{const rows=await api("/api/notifications")||[];const content=rows.length?rows.map(n=>'<article style="padding:12px 0;border-bottom:1px solid #eee9f5"><b style="font-size:12px">'+esc(n.title||"Ada kabar baru")+'</b><p class="muted">'+esc(n.body||"")+'</p><small class="muted">'+ago(n.created_at)+'</small></article>').join(""):empty("✦","Belum ada kabar baru","Notifikasi aktivitasmu akan muncul di sini.");modal("Kabar terbaru",content+'<div class="modal-actions"><button id="readAll" class="soft-button">Tandai semua sudah dibaca</button></div>');$("readAll").onclick=async()=>{try{await api("/api/notifications/read-all",{method:"PATCH",body:"{}"});$("notificationDot").hidden=true;closeModal();toast("Semua kabar sudah ditandai dibaca.")}catch(e){toast(e.message)}}}catch(e){toast(e.message)}};
const isAndroidApp=()=>window.Capacitor?.getPlatform?.()==="android"||location.protocol==="capacitor:";
function showAdInfo(){
 modal("Informasi iklan Android",'<div class="field-hint" style="margin-bottom:14px">Sumber iklan pop-up/pop-under berikut dinonaktifkan pada APK Android agar tidak mengganggu. Kode integrasinya tetap disimpan di catatan proyek dan tidak dijalankan dari menu ini.</div><section class="surface-card" style="padding:14px;margin-bottom:10px"><b>Monetag · Pop-up / Pop-under</b><p class="muted">Domain skrip: <code>quge5.com</code><br>Zone ID: <b>327114</b></p><p class="muted">Service worker: <code>5gvci.com</code><br>Zone ID: <b>12558869</b></p></section><section class="surface-card" style="padding:14px;margin-bottom:10px"><b>Adsterra · Pop / Direct Link</b><p class="muted">Domain sumber: <code>bicea.org</code></p></section><section class="surface-card" style="padding:14px"><b>Adsterra · Pop / Direct Link</b><p class="muted">Domain sumber: <code>afders.org</code></p></section><p class="field-hint" style="margin-top:14px">Iklan banner Adsterra (jalur /22/) dan Google AdSense tidak termasuk dalam daftar yang dinonaktifkan ini. Iklan website tetap mengikuti pengaturan website.</p><div class="modal-actions"><button type="button" class="primary-button" id="closeAdInfo">Tutup</button></div>');
 $("closeAdInfo")?.addEventListener("click",closeModal);
}
const adInfoButton=$("adInfoBtn");
if(adInfoButton){adInfoButton.hidden=!isAndroidApp();adInfoButton.addEventListener("click",showAdInfo)}
$("sideCompose").onclick=()=>openComposer();$("railExplore").onclick=()=>setRoute("jelajahi");
$("globalSearch").onkeydown=e=>{if(e.key==="Enter"){setRoute("jelajahi");setTimeout(()=>{$("peopleQuery").value=e.target.value;searchPeople(e.target.value)},50)}};
document.querySelectorAll("[data-route]").forEach(a=>a.addEventListener("click",e=>{e.preventDefault();setRoute(a.dataset.route)}));
function navigateFromHash(){const parts=(location.hash||"#beranda").slice(1).split("/");const route=parts[0];setRoute(["beranda","jelajahi","pesan","profil"].includes(route)?route:"beranda",route==="profil"&&parts[1]?parts[1]:null)}window.addEventListener("hashchange",navigateFromHash);let appBooted=false;const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));async function bootSocialApp(){if(appBooted)return;appBooted=true;try{await(window.KM_SESSION?.ready||Promise.resolve(true))}catch{}let welcome=false;try{welcome=sessionStorage.getItem("km_show_login_welcome")==="1";if(welcome)sessionStorage.removeItem("km_show_login_welcome")}catch{}if(welcome&&window.KM_SESSION?.getToken?.()){const screen=$("kmLoginWelcome");if(screen)screen.hidden=false;const preload=(async()=>{try{const response=await fetch(API+"/api/feed?limit="+FEED_PAGE_SIZE,{headers:{authorization:"Bearer "+token()},cache:"no-store"});const result=await response.json().catch(()=>null);if(response.ok&&result?.ok&&Array.isArray(result.data))window.__KM_PREFETCHED_FEED=result.data}catch{}})();let homeStarted=false;const prepareHome=preload.then(()=>{if(!homeStarted){homeStarted=true;navigateFromHash()}});await Promise.all([sleep(5000),Promise.race([prepareHome,sleep(4500)])]);if(!homeStarted){homeStarted=true;navigateFromHash()}if(screen){screen.classList.add("is-leaving");await sleep(350);screen.hidden=true}}else navigateFromHash();initAppChatRealtime();loadSuggested();loadNotifications();refreshChatBadge();setInterval(refreshChatBadge,30000);document.addEventListener("visibilitychange",()=>{if(!document.hidden)refreshChatBadge()})}bootSocialApp();
})();