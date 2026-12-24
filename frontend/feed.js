const API_BASE=window.KERJAMUDAH_API_BASE||((location.hostname !== "kerjamudah.pages.dev" && location.hostname.endsWith(".kerjamudah.pages.dev"))||(location.hostname==="localhost"&&location.protocol!=="capacitor:")?"https://kerjamudah-api-test.haryantobagus13.workers.dev":"https://kerjamudah-api.haryantobagus13.workers.dev");
const $=id=>document.getElementById(id),token=()=>localStorage.getItem("km_token")||localStorage.getItem("kerjamudah_token")||"";
const esc=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const money=n=>new Intl.NumberFormat("id-ID",{style:"currency",currency:"IDR",maximumFractionDigits:0}).format(Number(n||0));
let activeConversation=null,activePostFilter="",activeDraftId=null,activeDraftMedia=null,selectedPostFiles=[],feedOffset=0,feedHasMore=false,feedRequestController=null,feedCursor=null,activeGalleryItems=[],activeGalleryIndex=0,galleryTouchStartX=0;
let feedVideoObserver=null,feedImageObserver=null,feedImageCache=new Map(),feedImageCacheBytes=0,feedImagePending=new Map(),activeFeedVideo=null;
const FEED_IMAGE_CACHE_LIMIT=24*1024*1024,FEED_IMAGE_CACHE_ITEMS=2;
function rememberFeedImage(url,blob){
 const objectUrl=URL.createObjectURL(blob),entry={objectUrl,size:blob.size,used:Date.now()};
 feedImageCache.set(url,entry);feedImageCacheBytes+=entry.size;
 while(feedImageCache.size>FEED_IMAGE_CACHE_ITEMS||feedImageCacheBytes>FEED_IMAGE_CACHE_LIMIT){
  const oldest=[...feedImageCache.entries()].sort((x,y)=>x[1].used-y[1].used)[0];
  if(!oldest)break;URL.revokeObjectURL(oldest[1].objectUrl);feedImageCacheBytes-=oldest[1].size;feedImageCache.delete(oldest[0]);
 }
 return entry;
}
function loadVisiblePostImage(image){
 const full=image.dataset.fullSrc;if(!full||image.dataset.loadingFull==="true")return;
 const cached=feedImageCache.get(full);
 if(cached){cached.used=Date.now();image.src=cached.objectUrl;image.dataset.showingFull="true";return;}
 const controller=new AbortController();feedImagePending.set(image,controller);image.dataset.loadingFull="true";
 fetch(full,{signal:controller.signal,mode:"cors",credentials:"omit"}).then(response=>{if(!response.ok)throw new Error("Image request failed");return response.blob();}).then(blob=>{
  if(!blob.type.startsWith("image/"))throw new Error("Invalid image");
  const entry=rememberFeedImage(full,blob);
  if(image.isConnected&&feedImagePending.get(image)===controller&&image.dataset.inView==="true"){image.src=entry.objectUrl;image.dataset.showingFull="true";}
 }).catch(error=>{if(error.name!=="AbortError"&&image.isConnected&&image.dataset.inView==="true"){image.src=full;image.dataset.showingFull="true";}}).finally(()=>{
  if(feedImagePending.get(image)===controller)feedImagePending.delete(image);delete image.dataset.loadingFull;
 });
}
function releasePostImage(image){
 image.dataset.inView="false";const pending=feedImagePending.get(image);
 if(pending){pending.abort();feedImagePending.delete(image);}
 const thumb=image.dataset.thumbnailSrc;
 if(thumb&&image.dataset.showingFull==="true"){image.src=thumb;delete image.dataset.showingFull;}
}
function pauseActiveFeedVideo(){if(activeFeedVideo&&!activeFeedVideo.paused)activeFeedVideo.pause();activeFeedVideo=null;}
document.addEventListener("visibilitychange",()=>{if(document.hidden)pauseActiveFeedVideo();});
window.addEventListener("pagehide",pauseActiveFeedVideo);
window.addEventListener("hashchange",pauseActiveFeedVideo);
window.addEventListener("popstate",pauseActiveFeedVideo);
async function api(path,options={}){const headers={...(options.body?{"content-type":"application/json"}:{}),...(options.headers||{})};if(token())headers.authorization="Bearer "+token();const r=await fetch(API_BASE+path,{...options,headers});const j=await r.json().catch(()=>null);if(!r.ok||!j?.ok)throw new Error(j?.message||"Permintaan belum berhasil.");return j.data}
function toast(s){const el=$("feedToast");el.textContent=s;el.classList.add("show");clearTimeout(toast.t);toast.t=setTimeout(()=>el.classList.remove("show"),3000)}
function requireAuth(){if(!token()){window.KM_SESSION?.requireLogin("Masuk atau daftar untuk menggunakan fitur ini.");return false}return true}
function timeAgo(value){const d=Math.max(0,Date.now()-new Date(value).getTime())/1000;if(d<60)return "Baru saja";if(d<3600)return Math.floor(d/60)+" menit lalu";if(d<86400)return Math.floor(d/3600)+" jam lalu";return new Date(value).toLocaleDateString("id-ID")}
async function validateVideoDuration(file){
 if(!file.type.startsWith("video/"))return;
 const url=URL.createObjectURL(file),video=document.createElement("video");
 try{
  await new Promise((resolve,reject)=>{video.preload="metadata";video.onloadedmetadata=resolve;video.onerror=()=>reject(new Error("Durasi video tidak dapat dibaca."));video.src=url;});
  if(!Number.isFinite(video.duration)||video.duration>300)throw new Error("Durasi video maksimal 5 menit.");
 }finally{URL.revokeObjectURL(url);video.removeAttribute("src");video.load();}
}
async function uploadMultipartFile(file,parentKey=""){
 const resumeKey="km_upload:"+[file.name,file.size,file.lastModified,file.type,parentKey].join("|");
 let session=null,parts=[];
 try{
  const saved=JSON.parse(localStorage.getItem(resumeKey)||"null");
  if(saved?.media_key&&saved?.upload_id){
   try{parts=await api("/api/feed/media/list-parts",{method:"POST",body:JSON.stringify({media_key:saved.media_key,upload_id:saved.upload_id})});session=saved;}
   catch{await api("/api/feed/media/abort",{method:"POST",body:JSON.stringify({media_key:saved.media_key,upload_id:saved.upload_id})}).catch(()=>{});localStorage.removeItem(resumeKey);}
  }
 }catch{localStorage.removeItem(resumeKey);}
 if(!session){
  session=await api("/api/feed/media/multipart",{method:"POST",body:JSON.stringify({media_type:file.type,size:file.size,...(parentKey?{parent_key:parentKey}:{})})});
  parts=[];localStorage.setItem(resumeKey,JSON.stringify(session));
 }
 const chunkSize=session.part_size||10*1024*1024,total=Math.ceil(file.size/chunkSize),completed=new Map(parts.map(p=>[Number(p.part_number),p.etag])),status=$("createStatus");
 try{
  for(let part=1;part<=total;part++){
   if(completed.has(part)){status.textContent="Melanjutkan unggahan "+Math.round(part/total*100)+"%";continue;}
   const blob=file.slice((part-1)*chunkSize,Math.min(part*chunkSize,file.size));let etag="",lastError=null;
   for(let attempt=1;attempt<=3&&!etag;attempt++){
    try{
     const signed=await api("/api/feed/media/sign-part",{method:"POST",body:JSON.stringify({media_key:session.media_key,upload_id:session.upload_id,part_number:part})});
     etag=await new Promise((resolve,reject)=>{
      const xhr=new XMLHttpRequest();xhr.open("PUT",signed.signed_url);xhr.setRequestHeader("content-type","application/octet-stream");
      xhr.upload.onprogress=event=>{if(event.lengthComputable)status.textContent="Mengunggah "+Math.min(99,Math.round(((part-1+event.loaded/event.total)/total)*100))+"% · bagian "+part+"/"+total;};
      xhr.onload=()=>{if(xhr.status>=200&&xhr.status<300)resolve("uploaded");else reject(new Error("Unggahan bagian gagal (HTTP "+xhr.status+")."));};
      xhr.onerror=()=>reject(new Error("Koneksi terputus. Bagian yang sudah selesai tersimpan dan unggahan bisa dilanjutkan."));
      xhr.onabort=()=>reject(new Error("Unggahan dibatalkan."));xhr.send(blob);
     });
    }catch(error){lastError=error;if(attempt<3)await new Promise(resolve=>setTimeout(resolve,700*attempt));}
   }
   if(!etag)throw lastError||new Error("Bagian unggahan gagal.");
   completed.set(part,etag);localStorage.setItem(resumeKey,JSON.stringify(session));
   status.textContent="Mengunggah "+Math.round(completed.size/total*100)+"%";
  }
  const finalParts=Array.from(completed.entries()).sort((a,b)=>a[0]-b[0]).map(([part_number,etag])=>({part_number,etag}));
  status.textContent="Menyelesaikan unggahan...";
  const result=await api("/api/feed/media/complete",{method:"POST",body:JSON.stringify({media_key:session.media_key,upload_id:session.upload_id})});
  localStorage.removeItem(resumeKey);return result;
 }catch(error){throw error;}
}
async function createMediaThumbnail(file){
 let cleanup=()=>{};
 try{
  let source,width,height;
  if(file.type.startsWith("image/")){
   const bitmap=await createImageBitmap(file);source=bitmap;width=bitmap.width;height=bitmap.height;cleanup=()=>bitmap.close?.();
  }else{
   const url=URL.createObjectURL(file),video=document.createElement("video");
   cleanup=()=>{URL.revokeObjectURL(url);video.pause();video.removeAttribute("src");video.load();};
   video.muted=true;video.defaultMuted=true;video.playsInline=true;video.setAttribute("playsinline","");video.preload="auto";
   const waitFor=(event)=>new Promise((resolve,reject)=>{
    const timer=setTimeout(()=>{off();reject(new Error("Video frame timeout"));},10000);
    const off=()=>{clearTimeout(timer);video.removeEventListener(event,done);video.removeEventListener("error",fail);};
    const done=()=>{off();resolve();},fail=()=>{off();reject(new Error("Video thumbnail unavailable"));};
    video.addEventListener(event,done,{once:true});video.addEventListener("error",fail,{once:true});
   });
   const metadata=waitFor("loadedmetadata");video.src=url;video.load();await metadata;
   if(!Number.isFinite(video.duration)||video.duration<=0)throw new Error("Invalid video duration");
   if(video.readyState<2)await waitFor("loadeddata");
   // Capture the first decoded frame at the start of the video.
   if(video.currentTime!==0)video.currentTime=0;
   if(video.readyState<2)await waitFor("loadeddata");
   if(typeof video.requestVideoFrameCallback==="function"){
    await new Promise(resolve=>{let settled=false;const finish=()=>{if(!settled){settled=true;clearTimeout(timer);resolve();}};const timer=setTimeout(finish,1500);video.requestVideoFrameCallback(finish);});
   }else await new Promise(resolve=>setTimeout(resolve,180));
   source=video;width=video.videoWidth;height=video.videoHeight;
  }
  if(!width||!height)return null;
  const scale=Math.min(1,640/Math.max(width,height)),canvas=document.createElement("canvas");
  canvas.width=Math.max(1,Math.round(width*scale));canvas.height=Math.max(1,Math.round(height*scale));
  const context=canvas.getContext("2d",{alpha:false});if(!context)return null;
  context.drawImage(source,0,0,canvas.width,canvas.height);
  const blob=await new Promise(resolve=>canvas.toBlob(resolve,"image/jpeg",0.82));
  if(!blob||blob.size<1024||blob.size>2*1024*1024)return null;
  return new File([blob],"thumbnail.jpg",{type:"image/jpeg"});
 }catch{return null;}
 finally{cleanup();}
}
async function uploadPostMedia(file){
 if(!file)return null;
 const image=file.type.startsWith("image/"),max=(image?15:100)*1024*1024;
 if(file.size>max)throw new Error(image?"Foto maksimal 15 MB.":"Video maksimal 100 MB.");
 if(!image&&file.size===0)throw new Error("File video kosong.");
 await validateVideoDuration(file);
 const uploaded=await uploadMultipartFile(file);
 const thumbnail=await createMediaThumbnail(file);
 if(thumbnail)await uploadMultipartFile(thumbnail,uploaded.media_key);
 $("createStatus").textContent=thumbnail?"Media dan thumbnail selesai diunggah.":"Media selesai diunggah.";
 return uploaded;
}
function renderPostMedia(p){
 const items=Array.isArray(p.media_items)&&p.media_items.length?p.media_items:(p.media_url?[{media_url:p.media_url,media_type:p.media_type,media_thumbnail_url:p.media_thumbnail_url}]:[]);
 if(!items.length)return "";
 if(items[0].media_type==="video")return '<div class="post-video-frame"><video class="post-media" playsinline preload="none" poster="'+esc(items[0].media_thumbnail_url||"")+'" data-video-src="'+esc(items[0].media_url)+'" aria-label="Video postingan"></video><button type="button" class="post-video-play-overlay" aria-label="Putar video">▶</button><button type="button" class="post-video-fullscreen" aria-label="Tampilkan video layar penuh" title="Layar penuh">⛶</button></div>';
 const visible=items.slice(0,4),galleryClass="post-gallery post-gallery-count-"+Math.min(items.length,4)+(items.length===1?" post-gallery-single":"");
 const allItems=esc(JSON.stringify(items.map(item=>({media_url:item.media_url,media_thumbnail_url:item.media_thumbnail_url||item.media_url}))));
 return '<div class="'+galleryClass+'" data-gallery-count="'+items.length+'" data-gallery-items="'+allItems+'">'+visible.map((item,index)=>'<button type="button" class="post-gallery-item" data-gallery-index="'+index+'" data-full="'+esc(item.media_url)+'" aria-label="Lihat foto '+(index+1)+' dari '+items.length+'"><img src="'+esc(item.media_thumbnail_url||item.media_url)+'" alt="Foto postingan '+(index+1)+'" loading="lazy" decoding="async" data-thumbnail-src="'+esc(item.media_thumbnail_url||item.media_url)+'" data-full-src="'+esc(item.media_url)+'">'+(index===3&&items.length>4?'<span class="post-gallery-more">+'+(items.length-4)+'</span>':"")+'</button>').join("")+'</div>';
}
function showPostGallery(items,index=0){
 if(!items.length)return;
 activeGalleryItems=items;activeGalleryIndex=Math.max(0,Math.min(index,items.length-1));
 let dialog=$("postGalleryViewer");
 if(!dialog){dialog=document.createElement("dialog");dialog.id="postGalleryViewer";dialog.className="post-gallery-viewer";dialog.innerHTML='<button type="button" class="gallery-viewer-close" aria-label="Tutup">×</button><button type="button" class="gallery-viewer-nav gallery-viewer-prev" aria-label="Foto sebelumnya">‹</button><img class="gallery-viewer-image" alt="Foto postingan ukuran penuh"><button type="button" class="gallery-viewer-nav gallery-viewer-next" aria-label="Foto berikutnya">›</button><p class="gallery-viewer-count"></p>';document.body.append(dialog);dialog.querySelector(".gallery-viewer-close").onclick=()=>dialog.close();dialog.querySelector(".gallery-viewer-prev").onclick=()=>showPostGallery(activeGalleryItems,activeGalleryIndex-1);dialog.querySelector(".gallery-viewer-next").onclick=()=>showPostGallery(activeGalleryItems,activeGalleryIndex+1);dialog.addEventListener("keydown",event=>{if(event.key==="ArrowLeft"){event.preventDefault();showPostGallery(activeGalleryItems,activeGalleryIndex-1)}else if(event.key==="ArrowRight"){event.preventDefault();showPostGallery(activeGalleryItems,activeGalleryIndex+1)}});const viewerImage=dialog.querySelector(".gallery-viewer-image");viewerImage.addEventListener("touchstart",event=>{galleryTouchStartX=event.changedTouches[0]?.clientX||0},{passive:true});viewerImage.addEventListener("touchend",event=>{const delta=(event.changedTouches[0]?.clientX||0)-galleryTouchStartX;if(Math.abs(delta)>45)showPostGallery(activeGalleryItems,activeGalleryIndex+(delta<0?1:-1));},{passive:true});}
 const image=dialog.querySelector(".gallery-viewer-image");image.src=activeGalleryItems[activeGalleryIndex].media_url;dialog.querySelector(".gallery-viewer-count").textContent=(activeGalleryIndex+1)+" / "+activeGalleryItems.length;dialog.querySelector(".gallery-viewer-prev").hidden=activeGalleryItems.length<2||activeGalleryIndex===0;dialog.querySelector(".gallery-viewer-next").hidden=activeGalleryItems.length<2||activeGalleryIndex===activeGalleryItems.length-1;
 if(!dialog.open)dialog.showModal();
}
function syncPostMediaInput(){const input=$("postMedia");if(!input)return;const transfer=new DataTransfer();selectedPostFiles.forEach(file=>transfer.items.add(file));input.files=transfer.files;}
function renderPostMediaPreview(){
 const preview=$("postMediaPreview");if(!preview)return;
 preview.querySelectorAll("img").forEach(image=>{if(image.src.startsWith("blob:"))URL.revokeObjectURL(image.src);});
 preview.innerHTML=selectedPostFiles.map((file,index)=>'<div class="post-media-preview-item"><img src="'+esc(URL.createObjectURL(file))+'" alt="Pratinjau lampiran '+(index+1)+'"><button type="button" data-remove-post-media="'+index+'" aria-label="Hapus lampiran '+(index+1)+'">×</button></div>').join("");
 preview.querySelectorAll("[data-remove-post-media]").forEach(button=>button.addEventListener("click",()=>{selectedPostFiles.splice(Number(button.dataset.removePostMedia),1);syncPostMediaInput();renderPostMediaPreview();}));
 $("postMediaCount").textContent=selectedPostFiles.length?selectedPostFiles.length+" dari 10 lampiran dipilih":"Belum ada foto atau video dipilih";
}
function setPostMediaFiles(files,append=false){
 const incoming=Array.from(files||[]);
 const seen=new Set(append?selectedPostFiles.map(file=>[file.name,file.size,file.lastModified,file.type].join("|")):[]);
 const unique=incoming.filter(file=>{const key=[file.name,file.size,file.lastModified,file.type].join("|");if(seen.has(key))return false;seen.add(key);return true;});
 const next=append?[...selectedPostFiles,...unique]:unique;
 const hasVideo=next.some(file=>file.type.startsWith("video/"));
 if(hasVideo&&next.length>1){toast("Video harus diunggah sendiri, tidak digabung dengan foto.");return;}
 if(next.length>10){toast("Maksimal 10 foto dalam satu postingan.");return;}
 if(next.some(file=>!file.type.startsWith("image/")&&!file.type.startsWith("video/"))){toast("Format media tidak didukung.");return;}
 selectedPostFiles=next;syncPostMediaInput();renderPostMediaPreview();
}
async function loadFeed(filters={}){if(!filters.append){feedRequestController?.abort();feedRequestController=new AbortController();filters={...filters,signal:feedRequestController.signal}}const type=$("feedType").value,city=$("feedCity").value.trim(),params=new URLSearchParams();if(type)params.set("type",type);if(city)params.set("city",city);const postType=filters.postType!==undefined?filters.postType:activePostFilter;if(postType)params.set("post_type",postType);const sharedPost=new URLSearchParams(location.search).get("post");if(sharedPost)params.set("post",sharedPost);params.set("limit","20");if(filters.append&&feedCursor){params.set("before",feedCursor.created_at);params.set("before_id",feedCursor.id)}else{params.set("offset",String(filters.append?feedOffset:0))}if(!filters.append){pauseActiveFeedVideo();feedVideoObserver?.disconnect();feedVideoObserver=null;feedImageObserver?.disconnect();feedImageObserver=null;feedOffset=0;feedCursor=null;$("feedList").innerHTML='<div class="feed-empty">Memuat postingan...</div>'}try{const rows=await api("/api/feed?"+params.toString(),{signal:filters.signal});feedOffset=(filters.append?feedOffset:0)+rows.length;if(rows.length)feedCursor={created_at:rows[rows.length-1].created_at,id:rows[rows.length-1].id};feedHasMore=rows.length===20;const html=rows.length?rows.map(p=>{const kind=p.post_kind||({LOWONGAN:"job",JASA:"service",KEAHLIAN:"skill",INFORMASI:"info"}[p.post_type]||"info"),label=p.post_type||({job:"LOWONGAN",service:"JASA",skill:"KEAHLIAN",info:"INFORMASI"}[kind]),wage=kind==="skill"||kind==="info"?"":p.wage_negotiable?"Bisa dinegosiasikan":money(p.wage_amount_idr);return '<article class="post-card" data-post-id="'+p.id+'"><div class="post-owner"><img class="post-avatar" src="'+esc(p.avatar_url||"")+'" alt="" onerror="this.style.display=\'none\'"><div class="post-owner-info"><a data-following="'+(p.is_following?"true":"false")+'" href="./public-profile.html?id='+encodeURIComponent(p.owner_id)+'">'+esc(p.full_name)+(p.is_verified?'<span class="verified-badge">✓ Terverifikasi</span>':'')+'</a><small>'+timeAgo(p.created_at)+'</small></div><span class="post-type">'+label+'</span></div>'+renderPostMedia(p)+'<p class="post-body">'+esc(p.body)+'</p><div class="post-meta">'+(p.city?'<span><b>KOTA</b> '+esc(p.city)+'</span>':'')+(p.address?'<span><b>ALAMAT</b> '+esc(p.address)+'</span>':'')+(p.category?'<span><b>'+p.category.toUpperCase()+'</b></span>':'')+(p.skill_name?'<span><b>KEAHLIAN</b> '+esc(p.skill_name)+'</span>':'')+(wage?'<span><b>UPAH</b> '+esc(wage)+'</span>':'')+'</div><div class="post-actions"><button type="button" class="post-like-button'+(p.is_liked?" is-liked":"")+'" data-action="like" data-id="'+p.id+'" data-liked="'+(p.is_liked?"true":"false")+'" aria-pressed="'+(p.is_liked?"true":"false")+'"><strong class="post-like-count">'+(p.like_count||0)+'</strong><span class="post-action-label">' +(p.is_liked?"💜 Suka":"🤍 Suka")+ '</span></button><button type="button" data-action="comment" data-id="'+p.id+'"><strong class="post-comment-count">'+(p.comment_count||0)+'</strong><span class="post-action-label">💬 Komentar</span></button><button type="button" data-action="share" data-id="'+p.id+'"><strong class="post-share-count">'+(p.share_count||0)+'</strong><span class="post-action-label">🔁 Bagikan</span></button><button type="button" data-save-post="'+p.id+'" data-saved="'+(p.is_saved?"true":"false")+'">'+(p.is_saved?"🔖 Tersimpan":"🔖 Simpan")+'</button><button type="button" data-report-post="'+p.id+'">🚩 Laporkan</button><button class="post-chat" type="button" data-chat="'+p.id+'">'+(kind==="service"?"💬 Hubungi Penyedia Jasa":kind==="skill"?"💬 Hubungi Pemilik Keahlian":"💬 Kirim Pesan")+'</button></div><section class="post-comments" data-comments-for="'+p.id+'"><div class="comments-loading">Komentar belum dimuat. Tekan tombol Komentar untuk melihat.</div></section></article>'}).join(""):(filters.append?"":"<div class=\"feed-empty\">Belum ada postingan yang cocok.</div>");if(filters.append)$("feedList").insertAdjacentHTML("beforeend",html);else $("feedList").innerHTML=html;let more=$("loadMoreFeed");if(!more){more=document.createElement("button");more.id="loadMoreFeed";more.className="primary-action";more.type="button";more.textContent="Muat postingan lainnya";more.onclick=()=>loadFeed({append:true});$("feedList").after(more)}more.hidden=!feedHasMore;bindFeedActions();const commentSections=Array.from(document.querySelectorAll(".post-comments[data-comments-for]"));await Promise.allSettled(commentSections.map(section=>loadPostComments(section.dataset.commentsFor,false)))}catch(e){if(e.name!=="AbortError")$("feedList").innerHTML='<div class="feed-empty">'+esc(e.message)+'</div>'}}
function currentUserId(){try{return JSON.parse(localStorage.getItem("km_user")||"{}").id||""}catch{return ""}}
let currentCommentProfilePromise=null;
async function getCurrentCommentProfile(){if(!currentCommentProfilePromise)currentCommentProfilePromise=api("/api/profile").catch(()=>null);return currentCommentProfilePromise;}
async function loadPostAnalytics(postId){
 try{const a=await api("/api/posts/"+encodeURIComponent(postId)+"/analytics");const card=document.querySelector('.post-card[data-post-id="'+CSS.escape(postId)+'"]');const count=card?.querySelector(".post-view-count");if(count)count.textContent=String(a.views||0);}
 catch(e){const card=document.querySelector('.post-card[data-post-id="'+CSS.escape(postId)+'"]');const count=card?.querySelector(".post-view-count");if(count)count.textContent="0";}
}
function renderPostComment(comment){
 const profile="./public-profile.html?id="+encodeURIComponent(comment.user_id||"");
 const avatar=comment.avatar_url?'<img class="comment-avatar" src="'+esc(comment.avatar_url)+'" alt="" loading="lazy">':'<span class="comment-avatar comment-avatar-fallback">'+esc((comment.full_name||"?").trim().charAt(0).toUpperCase())+'</span>';
 return '<article class="post-comment"><a class="comment-profile-avatar" href="'+profile+'" aria-label="Lihat profil '+esc(comment.full_name)+'">'+avatar+'</a><div class="comment-bubble"><a class="comment-author" href="'+profile+'">'+esc(comment.full_name||"Pengguna")+'</a><p>'+esc(comment.body)+'</p><time>'+timeAgo(comment.created_at)+'</time></div></article>';
}
async function loadPostComments(postId,showAll=false){
 const section=document.querySelector('.post-comments[data-comments-for="'+CSS.escape(postId)+'"]');if(!section)return;
 if(section.dataset.loading==="true")return;
 section.dataset.loading="true";
 try{
  const rows=await api("/api/feed/posts/"+encodeURIComponent(postId)+"/comments");
  const visible=showAll?rows:rows.slice(-7);
  const hiddenCount=Math.max(0,rows.length-visible.length);
  const comments=visible.map(renderPostComment).join("");
  const localUser=(()=>{try{return JSON.parse(localStorage.getItem("km_user")||"{}")}catch{return {}}})();
  const ownProfile=await getCurrentCommentProfile();
  const ownAvatar=ownProfile?.data?.avatar_url||"";
  const ownInitial=esc((localUser.full_name||localUser.name||"K").trim().charAt(0).toUpperCase()||"K");
  section.dataset.loaded="true";
  section.innerHTML='<div class="comments-summary">'+(rows.length?'<span>'+rows.length+' komentar</span>':'<span>Belum ada komentar. Jadilah yang pertama berkomentar.</span>')+'</div>'+
   (hiddenCount?'<button class="comments-expand" type="button" data-show-all-comments="'+esc(postId)+'">Lihat semua komentar ('+rows.length+')</button>':"")+
   '<div class="comments-list">'+(comments||"")+'</div>'+
   (showAll&&rows.length>7?'<button class="comments-collapse" type="button" data-hide-comments="'+esc(postId)+'">Tampilkan 7 komentar</button>':"")+
   '<form class="comment-compose" data-comment-form="'+esc(postId)+'"><span class="comment-compose-avatar-wrap"><img class="comment-compose-avatar" src="'+esc(ownAvatar)+'" alt="" onerror="this.hidden=true;this.nextElementSibling.hidden=false"'+(ownAvatar?'':' hidden')+'><span class="comment-compose-avatar-fallback"'+(ownAvatar?' hidden':'')+'>'+ownInitial+'</span></span><textarea name="body" rows="1" maxlength="2000" required placeholder="Tulis komentar..."></textarea><button type="submit" aria-label="Kirim komentar">Kirim</button></form>';
  const collapseButton=document.createElement("button");collapseButton.type="button";collapseButton.className="comments-hide-toggle";collapseButton.textContent="Sembunyikan";
  section.insertBefore(collapseButton,section.querySelector(".comments-list"));
  collapseButton.addEventListener("click",()=>{const hidden=section.querySelector(".comments-list").hidden;section.querySelector(".comments-list").hidden=!hidden;const compose=section.querySelector(".comment-compose");if(compose)compose.hidden=!hidden;const expand=section.querySelector(".comments-expand");if(expand)expand.hidden=!hidden;const showAllButton=section.querySelector(".comments-collapse");if(showAllButton)showAllButton.hidden=!hidden;collapseButton.textContent=hidden?"Sembunyikan":"Tampilkan";});
  section.querySelector("[data-show-all-comments]")?.addEventListener("click",()=>loadPostComments(postId,true));
  section.querySelector("[data-hide-comments]")?.addEventListener("click",()=>loadPostComments(postId,false));
  section.querySelector("[data-comment-form]")?.addEventListener("submit",async event=>{
   event.preventDefault();if(!requireAuth())return;
   const form=event.currentTarget,field=form.elements.body,button=form.querySelector("button[type=submit]"),body=field.value.trim();
   if(!body)return;button.disabled=true;
   try{await api("/api/feed/posts/"+encodeURIComponent(postId)+"/comments",{method:"POST",body:JSON.stringify({body})});await loadPostComments(postId,false);const card=document.querySelector('.post-card[data-post-id="'+CSS.escape(postId)+'"]');const action=card?.querySelector('[data-action="comment"]');if(action){const count=Number(action.querySelector(".post-comment-count")?.textContent||0)+1;const countEl=action.querySelector(".post-comment-count");if(countEl)countEl.textContent=String(count);} }
   catch(error){toast(error.message||"Komentar belum berhasil dikirim.");button.disabled=false;}
  });
 }catch(error){section.innerHTML='<p class="comments-error">'+esc(error.message||"Komentar belum dapat dimuat.")+'</p><button type="button" class="comments-retry">Coba lagi</button>';section.querySelector(".comments-retry")?.addEventListener("click",()=>loadPostComments(postId,showAll));}
 finally{section.dataset.loading="false";}
}
function bindFeedActions(){
  document.querySelectorAll(".post-comments[data-comments-for]").forEach(section=>{if(section.dataset.initialized)return;section.dataset.initialized="true";});
 document.querySelectorAll(".post-gallery-item img[data-full-src]").forEach(image=>{
  if(image.dataset.progressiveBound)return;image.dataset.progressiveBound="true";
  image.dataset.thumbnailSrc=image.dataset.thumbnailSrc||image.currentSrc||image.src;
  if(!feedImageObserver&&"IntersectionObserver" in window){
   feedImageObserver=new IntersectionObserver(entries=>{for(const entry of entries){const img=entry.target;if(entry.isIntersecting){img.dataset.inView="true";loadVisiblePostImage(img);}else releasePostImage(img);}},{rootMargin:"0px",threshold:0.01});
  }
  if(feedImageObserver)feedImageObserver.observe(image);
  else {image.loading="lazy";image.addEventListener("click",()=>{image.src=image.dataset.fullSrc;},{once:true});}
 });
 document.querySelectorAll("video.post-media[data-video-src]").forEach(video=>{
  if(video.dataset.lazyBound)return;video.dataset.lazyBound="true";video.playsInline=true;video.setAttribute("playsinline","");
  const frame=video.closest(".post-video-frame"),playButton=frame?.querySelector(".post-video-play-overlay");
  const startPlayback=()=>{
   if(!video.dataset.loaded){video.src=video.dataset.videoSrc;video.dataset.loaded="true";video.load();}
   video.controls=true;video.play().then(()=>{if(playButton)playButton.hidden=true;}).catch(()=>{if(playButton)playButton.hidden=false;toast("Video belum dapat diputar. Coba lagi.");});
  };
  playButton?.addEventListener("click",startPlayback);
  video.addEventListener("play",()=>{document.querySelectorAll("video.post-media").forEach(other=>{if(other!==video&&!other.paused)other.pause()});activeFeedVideo=video;if(playButton)playButton.hidden=true;});
  video.addEventListener("pause",()=>{if(activeFeedVideo===video)activeFeedVideo=null;if(playButton&&!video.ended)playButton.hidden=false;});
  video.addEventListener("ended",()=>{if(activeFeedVideo===video)activeFeedVideo=null;if(playButton)playButton.hidden=false;});
  if(!feedVideoObserver&&"IntersectionObserver" in window)feedVideoObserver=new IntersectionObserver(entries=>{for(const entry of entries){if(!entry.isIntersecting&&entry.target===activeFeedVideo)pauseActiveFeedVideo();}},{threshold:0.05});
  if(feedVideoObserver)feedVideoObserver.observe(video);
  frame?.querySelector(".post-video-fullscreen")?.addEventListener("click",()=>{if(document.fullscreenElement===frame){document.exitFullscreen?.();return;}(frame.requestFullscreen||frame.webkitRequestFullscreen)?.call(frame);});
 });

 document.querySelectorAll(".post-card[data-post-id]").forEach(card=>{
  if(token()&&!card.dataset.viewObserved&&"IntersectionObserver" in window){card.dataset.viewObserved="true";const observer=new IntersectionObserver(entries=>{for(const entry of entries){if(entry.isIntersecting){observer.unobserve(card);api("/api/posts/"+encodeURIComponent(card.dataset.postId)+"/view",{method:"POST",body:"{}"}).catch(()=>{});}}},{threshold:0.5});observer.observe(card)}
  const owner=card.querySelector(".post-owner-info a"),postId=card.dataset.postId;
  if(owner&&new URL(owner.href).searchParams.get("id")===currentUserId()){
   const stats=document.createElement("button");stats.type="button";stats.className="post-view-stat";stats.title="Jumlah penayangan";stats.setAttribute("aria-label","Jumlah penayangan");stats.innerHTML='<span class="post-view-count">0</span>';
   card.querySelector(".post-actions")?.append(stats);loadPostAnalytics(postId);
  }
 });
 document.querySelectorAll(".post-card").forEach(card=>{
  const gallery=card.querySelector(".post-gallery");
  if(gallery&&!gallery.dataset.viewerBound){gallery.dataset.viewerBound="true";gallery.querySelectorAll(".post-gallery-item").forEach(button=>{const image=button.querySelector("img");image?.addEventListener("error",()=>{const full=image.dataset.fullSrc;if(full&&image.src!==full)image.src=full;},{once:true});button.addEventListener("click",()=>{const items=JSON.parse(gallery.dataset.galleryItems||"[]").map(item=>({...item,media_type:"image"}));showPostGallery(items,Number(button.dataset.galleryIndex||0));});});}
  const link=card.querySelector(".post-owner-info a");if(!link)return;
  const ownerId=new URL(link.href).searchParams.get("id");if(!ownerId)return;
  const button=document.createElement("button");button.type="button";button.dataset.followOwner=ownerId;
  button.dataset.following=link.dataset.following||"false";button.textContent=button.dataset.following==="true"?"Mengikuti":"Ikuti";
  const chat=card.querySelector(".post-chat");if(chat)chat.before(button);
 });
 document.querySelectorAll("[data-follow-owner]").forEach(b=>b.onclick=async()=>{if(!requireAuth())return;const following=b.dataset.following==="true";b.disabled=true;try{await api("/api/users/"+b.dataset.followOwner+"/follow",{method:following?"DELETE":"POST",body:"{}"});b.dataset.following=following?"false":"true";b.textContent=following?"Ikuti":"Mengikuti"}catch(e){toast(e.message)}finally{b.disabled=false}});
 document.querySelectorAll("[data-chat]").forEach(b=>b.onclick=()=>startChat(b.dataset.chat));
 document.querySelectorAll("[data-report-post]").forEach(b=>b.onclick=()=>{if(!requireAuth())return;$("reportPostId").value=b.dataset.reportPost;$("postReportStatus").textContent="";$("postReportDialog").showModal()});
 document.querySelectorAll("[data-save-post]").forEach(b=>b.onclick=async()=>{if(!requireAuth())return;const saved=b.dataset.saved==="true";b.disabled=true;try{const result=await api("/api/feed/posts/"+b.dataset.savePost+"/save",{method:saved?"DELETE":"POST",body:"{}"});b.dataset.saved=result.saved?"true":"false";b.textContent=result.saved?"Tersimpan":"Simpan";toast(result.saved?"Postingan disimpan.":"Postingan dihapus dari Simpan.");}catch(e){toast(e.message)}finally{b.disabled=false}});
 document.querySelectorAll('[data-action="share"]').forEach(b=>b.onclick=async()=>{
  if(!requireAuth())return;
  const url=location.origin+location.pathname+"?post="+b.dataset.id;
  try{
   if(navigator.share)await navigator.share({title:"Postingan KerjaMudah",url});
   else{await navigator.clipboard.writeText(url);toast("Tautan postingan disalin.");}
   const result=await api("/api/feed/posts/"+encodeURIComponent(b.dataset.id)+"/share",{method:"POST",body:"{}"});
   const count=b.querySelector(".post-share-count");if(count)count.textContent=String(result.share_count||0);
  }catch(error){if(error?.name!=="AbortError")toast(error.message||"Jumlah bagikan belum dapat disimpan.");}
 });
 document.querySelectorAll('[data-action="like"]').forEach(b=>b.onclick=async()=>{
  if(!requireAuth())return;
  try{const r=await api("/api/feed/posts/"+b.dataset.id+"/like",{method:"POST",body:"{}"});const label=b.querySelector(".post-action-label"),count=b.querySelector(".post-like-count");b.dataset.liked=r.liked?"true":"false";b.setAttribute("aria-pressed",r.liked?"true":"false");b.classList.toggle("is-liked",r.liked);if(label)label.textContent=(r.liked?"💜 Suka":"🤍 Suka");if(count)count.textContent=String(r.like_count||0)}catch(e){toast(e.message)}
 });
 document.querySelectorAll('[data-action="comment"]').forEach(b=>b.onclick=()=>{
  const section=document.querySelector('.post-comments[data-comments-for="'+CSS.escape(b.dataset.id)+'"]');
  if(section&&section.dataset.loaded!=="true")loadPostComments(b.dataset.id,false).then(()=>section.querySelector("textarea")?.focus());
  else section?.querySelector("textarea")?.focus();
  section?.scrollIntoView({behavior:"smooth",block:"center"});
 });
}
function openCreate(type){if(!requireAuth())return;$("createForm").reset();selectedPostFiles=[];renderPostMediaPreview();const titles={job:"Cari Pekerja / Lowongan Pekerjaan",service:"Cari Jasa",skill:"Tawarkan Keahlian",info:"Bagikan Informasi / Pengalaman Pekerjaan"};$("createTitle").textContent=titles[type];$("postType").value=type;$("categoryLabel").hidden=!["job","service"].includes(type);$("cityLabel").hidden=!["job","service"].includes(type);$("postCity").required=["job","service"].includes(type);$("addressLabel").hidden=!["job","service"].includes(type);$("postAddress").value="";$("skillLabel").hidden=type!=="skill";$("skillName").required=type==="skill";$("wageLabel").hidden=!["job","service"].includes(type);$("wageAmount").required=["job","service"].includes(type);$("wageAmount").disabled=false;$("wageNegotiable").checked=false;$("createStatus").textContent="";activeDraftId=null;activeDraftMedia=null;$("createDialog").showModal();loadDrafts()}
$("createForm").addEventListener("submit",async e=>{
 e.preventDefault();if(!requireAuth())return;
 const b=e.currentTarget.querySelector('[type="submit"]');b.disabled=true;
 $("createStatus").textContent="Menerbitkan postingan...";
 let media=null,uploadedMedia=[],uploadedThisAttempt=false;
 const data={post_type:$("postType").value,category:$("postCategory").value,city:$("postCity").value.trim(),address:$("postAddress").value.trim(),skill_name:$("skillName").value.trim(),body:$("postBody").value.trim(),wage_negotiable:$("wageNegotiable").checked,wage_amount_idr:$("wageAmount").value};
 if(data.wage_negotiable)data.wage_amount_idr=null;if(data.post_type==="info"){data.category=null;data.city="";data.address="";data.wage_amount_idr=null;data.wage_negotiable=false;data.skill_name="";}
 try{
  if(selectedPostFiles.length){
   if(selectedPostFiles.length>1&&selectedPostFiles.some(file=>file.type.startsWith("video/")))throw new Error("Video harus diunggah sendiri, tidak digabung dengan foto.");
   uploadedThisAttempt=true;
   const expectedMediaCount=selectedPostFiles.length;
   for(let i=0;i<expectedMediaCount;i++){
    $("createStatus").textContent="Mengunggah foto "+(i+1)+" dari "+expectedMediaCount+"...";
    const uploaded=await uploadPostMedia(selectedPostFiles[i]);
    if(!uploaded?.media_key||!["image","video"].includes(uploaded.media_type))throw new Error("Unggahan foto ke-"+(i+1)+" belum selesai dengan benar. Silakan coba lagi.");
    uploadedMedia.push(uploaded);
   }
   if(uploadedMedia.length!==expectedMediaCount)throw new Error("Jumlah foto yang berhasil diunggah tidak sesuai. Postingan belum diterbitkan.");
   if(uploadedMedia.length>1)data.media_items=uploadedMedia.map(item=>({media_key:item.media_key,media_type:item.media_type}));
   else if(uploadedMedia[0]){data.media_key=uploadedMedia[0].media_key;data.media_type=uploadedMedia[0].media_type;}
  }else if(activeDraftMedia){data.media_key=activeDraftMedia.media_key;data.media_type=activeDraftMedia.media_type;}
  await api("/api/feed/posts",{method:"POST",body:JSON.stringify(data)});
  if(activeDraftId)await api("/api/feed/drafts/"+encodeURIComponent(activeDraftId)+"?keep_media=1",{method:"DELETE"}).catch(()=>{});
  activeDraftId=null;activeDraftMedia=null;selectedPostFiles=[];renderPostMediaPreview();
  $("createDialog").close();e.currentTarget.reset();toast("Postingan berhasil diterbitkan.");await loadFeed();
 }catch(err){
  $("createStatus").textContent=err.message;
  if(uploadedThisAttempt){for(const item of uploadedMedia){if(item?.media_key)await api("/api/feed/media",{method:"DELETE",body:JSON.stringify({media_key:item.media_key})}).catch(()=>{});}}
 }finally{b.disabled=false}
});
$("wageNegotiable").addEventListener("change",()=>{$("wageAmount").disabled=$("wageNegotiable").checked;$("wageAmount").required=!$("wageNegotiable").checked});
$("postReportForm")?.addEventListener("submit",async event=>{
 event.preventDefault();if(!requireAuth())return;
 const form=event.currentTarget,button=form.querySelector('[type="submit"]'),data=new FormData(form);
 button.disabled=true;$("postReportStatus").textContent="Mengirim laporan...";
 try{
  await api("/api/feed/posts/"+encodeURIComponent($("reportPostId").value)+"/report",{method:"POST",body:JSON.stringify({reason:data.get("reason"),details:data.get("details")})});
  $("postReportStatus").textContent="Laporan berhasil dikirim untuk ditinjau admin.";form.reset();
  setTimeout(()=>$("postReportDialog").close(),700);
 }catch(e){$("postReportStatus").textContent=e.message||"Laporan belum berhasil dikirim."}
 finally{button.disabled=false}
});

async function loadDrafts(){
 const select=$("postDraftSelect");if(!select)return;
 try{const rows=await api("/api/feed/drafts");select.innerHTML='<option value="">Pilih draf tersimpan...</option>'+rows.map(d=>'<option value="'+esc(d.id)+'">'+esc(({job:"Lowongan",service:"Cari jasa",skill:"Keahlian",info:"Informasi"}[d.post_type]||"Postingan"))+' · '+esc((d.body||"Tanpa isi").slice(0,42))+' · '+esc(timeAgo(d.updated_at))+'</option>').join("");}
 catch(e){select.innerHTML='<option value="">Draf belum dapat dimuat</option>';}
}
async function loadSelectedDraft(){
 const id=$("postDraftSelect")?.value;if(!id)return toast("Pilih draf terlebih dahulu.");
 try{
  const rows=await api("/api/feed/drafts"),d=rows.find(x=>String(x.id)===String(id));if(!d)return toast("Draf tidak ditemukan.");
  activeDraftId=d.id;activeDraftMedia=d.media_key?{media_key:d.media_key,media_type:d.media_type}:null;
  $("postType").value=d.post_type;$("createTitle").textContent=({job:"Cari Pekerja / Lowongan Pekerjaan",service:"Cari Jasa",skill:"Tawarkan Keahlian",info:"Bagikan Informasi / Pengalaman Pekerjaan"}[d.post_type]);
  $("categoryLabel").hidden=!["job","service"].includes(d.post_type);$("cityLabel").hidden=!["job","service"].includes(d.post_type);$("postCity").required=["job","service"].includes(d.post_type);
  $("addressLabel").hidden=!["job","service"].includes(d.post_type);$("skillLabel").hidden=d.post_type!=="skill";$("skillName").required=d.post_type==="skill";
  $("wageLabel").hidden=!["job","service"].includes(d.post_type);$("wageAmount").required=["job","service"].includes(d.post_type);
  $("postCategory").value=d.category||"offline";$("postCity").value=d.city||"";$("postAddress").value=d.address||"";$("skillName").value=d.skill_name||"";$("postBody").value=d.body||"";
  $("wageNegotiable").checked=Boolean(d.wage_negotiable);$("wageAmount").disabled=Boolean(d.wage_negotiable);$("wageAmount").value=d.wage_amount_idr??"";
  selectedPostFiles=[];$("postMedia").value="";renderPostMediaPreview();$("createStatus").textContent=activeDraftMedia?"Lampiran draf siap diterbitkan.":"Draf dimuat. Kamu bisa melanjutkan atau menyimpan perubahan.";
 }catch(e){toast(e.message)}
}
async function saveCurrentDraft(){
 if(!requireAuth())return;
 const type=$("postType").value;if(!["job","service","skill","info"].includes(type))return toast("Pilih jenis postingan terlebih dahulu.");
 if(selectedPostFiles.length>1){$("createStatus").textContent="Draf saat ini mendukung satu lampiran. Untuk menyimpan beberapa foto, terbitkan postingan langsung.";return;}
 const button=$("saveDraftButton");button.disabled=true;$("createStatus").textContent="Menyimpan draf...";
 let media=activeDraftMedia;
 try{
  const file=$("postMedia").files[0];if(file)media=await uploadPostMedia(file);
  const data={id:activeDraftId,post_type:type,category:$("postCategory").value,city:$("postCity").value.trim(),address:$("postAddress").value.trim(),skill_name:$("skillName").value.trim(),body:$("postBody").value,wage_negotiable:$("wageNegotiable").checked,wage_amount_idr:$("wageNegotiable").checked?null:$("wageAmount").value,media_key:media?.media_key||null,media_type:media?.media_type||null};
  const result=await api("/api/feed/drafts",{method:"POST",body:JSON.stringify(data)});
  activeDraftId=result.id;activeDraftMedia=media;await loadDrafts();$("postDraftSelect").value=activeDraftId;
  $("createStatus").textContent="Draf berhasil disimpan di akunmu.";
 }catch(e){$("createStatus").textContent=e.message||"Draf belum berhasil disimpan."}
 finally{button.disabled=false}
}
async function deleteSelectedDraft(){
 const id=$("postDraftSelect")?.value;if(!id)return toast("Pilih draf yang ingin dihapus.");
 try{await api("/api/feed/drafts/"+encodeURIComponent(id),{method:"DELETE"});if(activeDraftId===id){activeDraftId=null;activeDraftMedia=null}$("createStatus").textContent="Draf dihapus.";await loadDrafts();}
 catch(e){toast(e.message)}
}
$("saveDraftButton")?.addEventListener("click",saveCurrentDraft);
$("loadDraftButton")?.addEventListener("click",loadSelectedDraft);
$("deleteDraftButton")?.addEventListener("click",deleteSelectedDraft);
$("takePostPhoto")?.addEventListener("click",()=>{$("postCameraFile")?.click()});
$("postMedia")?.addEventListener("change",event=>{const files=Array.from(event.target.files||[]);if(files.length)setPostMediaFiles(files,true);event.target.value="";});
$("postCameraFile")?.addEventListener("change",event=>{if(event.target.files?.length)setPostMediaFiles(event.target.files,true);event.target.value="";});

async function startChat(postId){if(!requireAuth())return;try{const c=await api("/api/feed/posts/"+postId+"/conversation",{method:"POST",body:"{}"});location.href="./chat.html?conversation="+encodeURIComponent(c.id)}catch(e){toast(e.message)}}
async function loadMessages(){if(!activeConversation)return;try{const rows=await api("/api/conversations/"+activeConversation+"/messages");$("chatMessages").innerHTML=rows.map(m=>'<div class="chat-bubble '+(m.sender_id===getUserId()?"mine":"")+'">'+esc(m.body)+'</div>').join("")||'<p class="feed-empty">Belum ada pesan. Mulai percakapan di sini.</p>';$("chatMessages").scrollTop=$("chatMessages").scrollHeight}catch(e){$("chatMessages").textContent=e.message}}
function getUserId(){try{const u=JSON.parse(localStorage.getItem("km_user")||"{}");return u.id||""}catch{return ""}}
$("chatForm").addEventListener("submit",async e=>{e.preventDefault();if(!activeConversation)return;const input=$("chatText"),body=input.value.trim();if(!body)return;try{await api("/api/conversations/"+activeConversation+"/messages",{method:"POST",body:JSON.stringify({body})});input.value="";await loadMessages()}catch(e){toast(e.message)}});
async function getAllNotifications(){
 const [general,posts]=await Promise.all([
  api("/api/notifications").catch(()=>[]),
  api("/api/post-notifications").catch(()=>[])
 ]);
 return [
  ...general.map(n=>({...n,_kind:"general"})),
  ...posts.map(n=>({...n,_kind:"post",id:"post-"+n.post_id,reference_type:"post",reference_id:n.post_id,title:n.owner_name+" membuat postingan baru",body:n.body,created_at:n.created_at}))
 ].sort((x,y)=>new Date(y.created_at||0)-new Date(x.created_at||0));
}
async function refreshNotificationDot(){
 if(!token())return;
 try{const rows=await getAllNotifications();$("notificationDot").hidden=!rows.some(n=>!n.read_at)}catch{}
}
async function markAllNotificationsRead(){
 if(!requireAuth())return;
 const button=$("markAllNotificationsRead");if(button){button.disabled=true;button.textContent="Memproses...";}
 try{
  const results=await Promise.allSettled([
   api("/api/notifications/read-all",{method:"PATCH",body:"{}"}),
   api("/api/post-notifications/read-all",{method:"PATCH",body:"{}"})
  ]);
  const failed=results.filter(result=>result.status==="rejected");
  await refreshNotificationDot();
  if(failed.length)throw new Error("Sebagian notifikasi belum berhasil ditandai. Silakan tekan Baca semua lagi.");
  await loadNotifications();toast("Semua notifikasi sudah dibaca.");
 }catch(error){toast(error.message||"Notifikasi belum berhasil diperbarui.");}
 finally{if(button){button.disabled=false;button.textContent="Baca semua";}}
}
async function loadNotifications(){
 if(!requireAuth())return;
 try{
  const rows=await getAllNotifications();
  $("notificationDot").hidden=!rows.some(n=>!n.read_at);
  $("notificationList").innerHTML=rows.length?rows.map(n=>'<button type="button" class="notification-item" data-notification-kind="'+n._kind+'" data-notification-id="'+esc(n.id)+'" data-read="'+(n.read_at?'true':'false')+'" data-notification-type="'+esc(n.reference_type||"")+'" data-notification-ref="'+esc(n.reference_id||n.post_id||"")+'"><b>'+esc(n.title||"Notifikasi")+'</b><small>'+esc(n.body||"")+'</small><small>'+timeAgo(n.created_at)+'</small></button>').join(""):'<p class="feed-empty">Belum ada notifikasi.</p>';
  document.querySelectorAll("#notificationList [data-notification-id]").forEach(button=>button.onclick=async()=>{
   const kind=button.dataset.notificationKind,type=button.dataset.notificationType,ref=button.dataset.notificationRef,id=button.dataset.notificationId;
   try{
    if(kind==="post")await api("/api/post-notifications/"+encodeURIComponent(ref)+"/read",{method:"PATCH",body:"{}"});
    else await api("/api/notifications/"+encodeURIComponent(id)+"/read",{method:"PATCH",body:"{}"});
   }catch{}
   if(type==="conversation"&&ref){location.href="./chat.html?conversation="+encodeURIComponent(ref);return}
   if(type==="post"&&ref){location.href="./index.html?post="+encodeURIComponent(ref);return}
   await refreshNotificationDot();
  });
  const dialog=$("notificationDialog");if(!dialog.open)dialog.showModal();
 }catch(e){toast(e.message)}
}
$("useGps").addEventListener("click",()=>{
 const btn=$("useGps");
 if(!navigator.geolocation){toast("GPS tidak tersedia di perangkat ini.");return}
 btn.disabled=true;btn.textContent="Mencari lokasi...";
 navigator.geolocation.getCurrentPosition(async pos=>{
  try{
   const lat=pos.coords.latitude,lon=pos.coords.longitude;
   const url="https://nominatim.openstreetmap.org/reverse?format=jsonv2&addressdetails=1&zoom=18&lat="+encodeURIComponent(lat)+"&lon="+encodeURIComponent(lon);
   const response=await fetch(url,{headers:{"Accept-Language":"id"},signal:AbortSignal.timeout(15000)});
   if(!response.ok)throw new Error("Layanan pencarian alamat sedang tidak tersedia.");
   const result=await response.json(),a=result.address||{};
   const city=a.city||a.town||a.municipality||a.village||a.county||a.suburb||"";
   const address=[result.name,a.road,a.house_number,a.neighbourhood,a.suburb,a.village,a.town,a.city,a.county,a.state].filter((v,i,all)=>v&&all.indexOf(v)===i).join(", ");
   if(!address&&!city)throw new Error("Alamat dari GPS belum dapat dikenali. Silakan isi kota dan alamat secara manual.");
   if(city)$("postCity").value=city;
   if(address)$("postAddress").value=address;
   toast(city?"Kota dan alamat berhasil diisi. Keduanya masih bisa kamu edit.":"Alamat berhasil diisi. Kota masih bisa kamu isi manual.");
  }catch(e){toast(e.message||"Alamat dari GPS gagal dimuat.")}finally{btn.disabled=false;btn.textContent="Gunakan GPS untuk mengisi alamat"}
 },err=>{toast(err.code===1?"Izin lokasi ditolak. Isi alamat secara manual.":"Lokasi tidak dapat diperoleh. Coba lagi atau isi alamat manual.");btn.disabled=false;btn.textContent="Gunakan GPS untuk mengisi alamat"},{enableHighAccuracy:true,timeout:12000,maximumAge:60000});
});
document.querySelectorAll("[data-pending-page]").forEach(a=>a.addEventListener("click",e=>{e.preventDefault();toast("Menu "+a.dataset.pendingPage+" akan diaktifkan setelah tahap Beranda selesai.")}));
$("notificationsBtn").onclick=loadNotifications;$("markAllNotificationsRead")?.addEventListener("click",markAllNotificationsRead);$("applyFeedFilter").onclick=loadFeed;$("feedType").onchange=loadFeed;$("openCreatePost")?.addEventListener("click",()=>{if(requireAuth())$("postTypeDialog")?.showModal()});
document.querySelectorAll("[data-select-create]").forEach(b=>b.addEventListener("click",()=>{$("postTypeDialog")?.close();openCreate(b.dataset.selectCreate)}));document.querySelectorAll("[data-feed-filter]").forEach(b=>b.onclick=()=>{activePostFilter=b.dataset.feedFilter||"";document.querySelectorAll("[data-feed-filter]").forEach(x=>x.classList.toggle("active",x===b));loadFeed()});document.querySelectorAll("[data-close]").forEach(b=>b.onclick=()=>$(b.dataset.close)?.close());
async function refreshChatBadge(){if(!token())return;try{const rows=await api("/api/conversations");const count=rows.reduce((n,c)=>n+Number(c.unread_count||0),0);const badge=$("chatUnreadBadge");if(badge){badge.hidden=!count;badge.textContent=count>99?"99+":String(count)}}catch{}}
if(token()){$("headerLogin").hidden=true;refreshNotificationDot()}refreshChatBadge();let chatBadgeTimer=setInterval(()=>{if(!document.hidden&&navigator.onLine)refreshChatBadge()},90000);document.addEventListener("visibilitychange",()=>{if(document.hidden){clearInterval(chatBadgeTimer)}else{refreshChatBadge();chatBadgeTimer=setInterval(()=>{if(!document.hidden&&navigator.onLine)refreshChatBadge()},90000)}});
window.KM_SESSION?.ready?.then(valid=>{if(valid)loadFeed()});