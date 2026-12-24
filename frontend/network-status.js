window.KM_UPLOAD=async function(url,options={}){
 let lastError;
 for(let attempt=0;attempt<3;attempt++){
  try{
   const response=await fetch(url,options);
   if((response.status===429||response.status>=500)&&attempt<2){await new Promise(resolve=>setTimeout(resolve,600*(attempt+1)));continue;}
   return response;
  }catch(error){lastError=error;if(attempt<2)await new Promise(resolve=>setTimeout(resolve,600*(attempt+1)));}
 }
 throw lastError||new Error("Unggahan gagal. Periksa koneksi lalu coba lagi.");
};
(function(){
 const host=location.hostname,testing=(host!=="kerjamudah.pages.dev"&&host.endsWith(".kerjamudah.pages.dev"))||(host==="localhost"&&location.protocol!=="capacitor:");
 const apiBase=window.KERJAMUDAH_API_BASE||(testing?"https://kerjamudah-api-test.haryantobagus13.workers.dev":"https://kerjamudah-api.haryantobagus13.workers.dev");
 const style=document.createElement("style");style.textContent=".km-network-status{display:none;position:sticky;top:0;z-index:1000;padding:8px 14px;text-align:center;font:600 13px/1.4 system-ui,sans-serif;background:#fff3d6;color:#7a4b00;border-bottom:1px solid #efd69a}.km-network-status.is-offline{display:block;background:#ffe7e7;color:#9b1c1c;border-color:#f3b8b8}.km-network-status.is-degraded{display:block;background:#fff3d6;color:#7a4b00;border-color:#efd69a}.km-network-status.is-online{display:none}";document.head.appendChild(style);
 const bar=document.createElement("div");bar.id="kmNetworkStatus";bar.className="km-network-status";bar.setAttribute("role","status");bar.setAttribute("aria-live","polite");
 const header=document.querySelector("header");if(header&&header.parentNode)header.insertAdjacentElement("afterend",bar);else document.body.prepend(bar);
 let checking=false,lastCheck=0;
 function show(state,message){bar.className="km-network-status "+state;bar.textContent=message;}
 async function check(force=false){
  if(checking||(!force&&Date.now()-lastCheck<20000))return;checking=true;lastCheck=Date.now();
  if(!navigator.onLine){show("is-offline","Tidak ada koneksi internet. Periksa Wi-Fi atau data seluler.");checking=false;return;}
  try{
   let healthy=false;
   for(let attempt=0;attempt<3;attempt++){
    try{
     const controller=new AbortController(),timeout=setTimeout(()=>controller.abort(),5000);let response;
     try{response=await fetch(apiBase+"/api/health",{cache:"no-store",signal:controller.signal})}finally{clearTimeout(timeout)}
     const payload=await response.json().catch(()=>null);
     if(response.ok&&payload?.ok){healthy=true;break}
    }catch{}
    if(attempt<2)await new Promise(resolve=>setTimeout(resolve,450*(attempt+1)));
   }
   if(healthy)show("is-online","");
   else show("is-degraded","Internet tersedia, tetapi server KerjaMudah belum dapat dijangkau setelah beberapa percobaan. Coba lagi sebentar.");
  }finally{checking=false;}
 }
 window.addEventListener("online",()=>check(true));window.addEventListener("offline",()=>show("is-offline","Tidak ada koneksi internet. Periksa Wi-Fi atau data seluler."));
 document.addEventListener("visibilitychange",()=>{if(!document.hidden)check()});
 window.addEventListener("focus",()=>check());
 check(true);setInterval(()=>{if(!document.hidden)check()},90000);
})();
/* Stop background media fetches when leaving a standalone page; restore on BFCache return. */
(function(){
 let pausedAt=0;
 function pausePageMedia(){
  pausedAt=Date.now();
  document.querySelectorAll("video,audio").forEach(media=>{try{media.pause()}catch{}});
  document.querySelectorAll("img[src]").forEach(image=>{image.dataset.kmPagePausedSrc=image.getAttribute("src");image.removeAttribute("src")});
 }
 function resumePageMedia(){
  if(!pausedAt)return;
  const elapsed=Date.now()-pausedAt;
  document.querySelectorAll("img[data-km-page-paused-src]").forEach(image=>{
   const src=image.dataset.kmPagePausedSrc;delete image.dataset.kmPagePausedSrc;
   if(src){image.loading="lazy";image.setAttribute("src",src)}
  });
  pausedAt=0;
 }
 window.addEventListener("pagehide",pausePageMedia);
 window.addEventListener("pageshow",event=>{if(event.persisted)resumePageMedia()});
 document.addEventListener("visibilitychange",()=>{if(document.hidden)pausePageMedia();else resumePageMedia()});
})();
