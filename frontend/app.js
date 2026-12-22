const useTestApi=location.hostname.includes("feat-social-purple-redesign")||location.hostname==="feat-profile-ui-foundation.kerjamudah.pages.dev"||location.hostname==="feat-beranda-final-rebuild.kerjamudah.pages.dev"||location.hostname==="localhost"||location.protocol==="capacitor:";
const API_BASE=window.KERJAMUDAH_API_BASE||(useTestApi?"https://kerjamudah-api-test.haryantobagus13.workers.dev":"https://kerjamudah-api.haryantobagus13.workers.dev");
const $=id=>document.getElementById(id);
const token=()=>localStorage.getItem("km_token")||localStorage.getItem("kerjamudah_token")||"";
const money=n=>new Intl.NumberFormat("id-ID",{style:"currency",currency:"IDR",maximumFractionDigits:0}).format(Number(n||0));
const esc=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
let categories=[],services=[],activeCategory="Semua",selectedService=null;
function toast(message){const el=$("toast");el.textContent=message;el.classList.add("show");clearTimeout(toast.t);toast.t=setTimeout(()=>el.classList.remove("show"),3500)}
async function api(path,options={}){const headers={...(options.body?{"content-type":"application/json"}:{}),...(options.headers||{})};if(token())headers.authorization="Bearer "+token();const response=await fetch(API_BASE+path,{...options,headers});const result=await response.json().catch(()=>null);if(!response.ok||!result?.ok)throw new Error(result?.message||"Permintaan belum berhasil. Silakan coba lagi.");return result.data}
async function loadJobPreview(){const target=$("jobPreview");if(!target)return;try{const response=await fetch(API_BASE+"/api/jobs"),result=await response.json();if(!response.ok||!result?.ok||!Array.isArray(result.data))throw new Error();const rows=result.data.slice(0,3);target.innerHTML=rows.length?rows.map(job=>{const suffix=({hour:"/jam",day:"/hari",week:"/minggu",month:"/bulan",year:"/tahun"})[job.salary_period]||"";const salary=job.salary_period==="negotiable"?"Bisa dinegosiasikan":job.salary_min==null&&job.salary_max==null?"Gaji tidak dicantumkan":job.salary_min!=null&&job.salary_max!=null?money(job.salary_min)+" – "+money(job.salary_max)+suffix:(job.salary_min!=null?"Mulai ":"Maks. ")+money(job.salary_min??job.salary_max)+suffix;return '<article class="job-preview-card"><span class="tag">'+esc(job.category||"Lowongan")+'</span><h3>'+esc(job.title)+'</h3><p>'+esc(job.employer_name||"Pemberi kerja")+' · '+esc([job.city,job.province].filter(Boolean).join(", ")||"Lokasi fleksibel")+'</p><div class="job-preview-foot"><b>'+esc(salary)+'</b><a href="./jobs.html">Lihat detail →</a></div></article>'}).join(""):'<div class="empty">Belum ada lowongan aktif. Silakan periksa kembali nanti.</div>'}catch{target.innerHTML='<div class="empty">Lowongan terbaru belum dapat dimuat. <a href="./jobs.html">Coba buka halaman lowongan.</a></div>'}}
function renderCategories(){const list=[{id:"Semua",name:"Semua kategori"} ,...categories.map(c=>({id:String(c.id),name:c.name}))];$("categories").innerHTML=list.map(c=>'<button class="category '+(activeCategory===c.id?"active":"")+'" data-category="'+esc(c.id)+'"><span class="cat-icon">✦</span><b>'+esc(c.name)+'</b></button>').join("");document.querySelectorAll("[data-category]").forEach(b=>b.addEventListener("click",()=>{activeCategory=b.dataset.category;renderServices()}))}
function serviceMapLink(service){const lat=Number(service.latitude),lon=Number(service.longitude);if(service.latitude==null||service.longitude==null||service.latitude===""||service.longitude===""||!Number.isFinite(lat)||!Number.isFinite(lon)||lat< -90||lat>90||lon< -180||lon>180)return "";return '<a class="service-map-link" href="https://www.google.com/maps?q='+lat+','+lon+'" target="_blank" rel="noopener noreferrer">Lihat titik lokasi di peta ↗</a>'}
function renderServices(){const q=$("searchInput").value.trim().toLowerCase(),type=$("typeFilter").value;const rows=services.filter(s=>(activeCategory==="Semua"||String(s.category_id||"")===activeCategory||s.category===categories.find(c=>String(c.id)===activeCategory)?.name)&&(type==="Semua"||s.delivery_type===(type==="Lokal"?"local":"online")||s.delivery_type==="both")&&[s.title,s.description,s.category,s.city,s.provider].join(" ").toLowerCase().includes(q));$("resultCount").textContent=rows.length+" layanan ditemukan";const target=$("services");target.innerHTML=rows.length?rows.map(s=>'<article class="service-card">'+(s.image_url?'<img class="service-photo" src="'+esc(s.image_url)+'" alt="Foto contoh jasa: '+esc(s.title)+'" loading="lazy">' : '')+'<div class="service-top"><span class="tag">'+esc(s.delivery_type==="local"?"Lokal":s.delivery_type==="both"?"Online & Lokal":"Online")+' · '+esc(s.category||"Kategori umum")+'</span></div><h3>'+esc(s.title)+'</h3><p class="service-rating">'+(Number(s.review_count)>0?'★ '+esc(s.average_rating)+' · '+esc(s.review_count)+' ulasan':'Belum ada ulasan')+'</p><p class="service-meta">'+esc(s.provider||"Penyedia jasa")+(s.city?" · "+esc(s.city):"")+(s.address?"<br><small>"+esc(s.address)+"</small>":"")+serviceMapLink(s)+'</p><p class="job-description">'+esc(s.description||"")+'</p><div class="service-bottom"><div class="price"><small>HARGA MULAI</small>'+money(s.price_idr)+'</div><button class="small-btn" data-order="'+esc(s.id)+'">Lihat & pesan →</button></div></article>').join(""):'<div class="empty">Belum ada layanan aktif yang cocok.<br><small>Layanan baru akan tampil setelah disetujui admin.</small></div>';document.querySelectorAll("[data-order]").forEach(b=>b.addEventListener("click",()=>openOrder(b.dataset.order)))}
async function loadMarketplace(){ $("resultCount").textContent="Memuat layanan dari server...";try{const [cats,items]=await Promise.all([api("/api/categories"),api("/api/services")]);categories=cats;services=items;renderCategories();renderServices()}catch(error){$("resultCount").textContent="Layanan belum dapat dimuat";$("services").innerHTML='<div class="empty">'+esc(error.message)+'</div>'}}
function openOrder(id){selectedService=services.find(s=>String(s.id)===String(id));if(!selectedService)return;if(!token()){window.KM_SESSION?.requireLogin("Silakan Masuk atau Daftar untuk memesan layanan.");return}$("modalTitle").textContent=selectedService.title;$("modalPrice").textContent="Harga mulai "+money(selectedService.price_idr)+" · "+(selectedService.delivery_type==="local"?"Lokal":"Online")+(selectedService.city?" · "+selectedService.city:"");$("orderStatus").textContent="";$("orderDialog").showModal()}
$("orderForm").addEventListener("submit",async e=>{e.preventDefault();if(!selectedService)return;const button=e.currentTarget.querySelector('[type="submit"]');button.disabled=true;$("orderStatus").textContent="Mengirim permintaan ke server...";try{const d=new FormData(e.currentTarget);await api("/api/orders",{method:"POST",body:JSON.stringify({service_id:selectedService.id,note:d.get("details")})});$("orderStatus").textContent="Permintaan berhasil dikirim dan tersimpan di akunmu.";$("orderStatus").classList.add("success");setTimeout(()=>$("orderDialog").close(),1200);e.currentTarget.reset()}catch(error){$("orderStatus").textContent=error.message}finally{button.disabled=false}});
$("closeOrder").onclick=()=>$("orderDialog").close();
$("searchBtn").onclick=renderServices;$("searchInput").addEventListener("input",renderServices);$("typeFilter").onchange=renderServices;
function openProvider(){if(!token()){window.KM_SESSION?.requireLogin("Silakan Masuk atau Daftar untuk menawarkan jasa.");return}$("providerStatus").textContent="";$("providerDialog").showModal();setTimeout(()=>{syncServiceLocationRequirements();initializeServiceMap()},100)}
$("providerCta").onclick=openProvider;$("providerCtaBottom").onclick=openProvider;$("closeProvider").onclick=()=>$("providerDialog").close();

async function uploadServicePhoto(file){
 if(!file||!file.size)return null;
 if(file.size>5*1024*1024)throw new Error('Ukuran foto maksimal 5 MB.');
 if(!['image/jpeg','image/png','image/webp'].includes(file.type))throw new Error('Pilih foto JPG, PNG, atau WebP.');
 const response=await fetch(API_BASE+'/api/provider/services/image',{method:'POST',headers:{authorization:'Bearer '+token(),'content-type':file.type},body:file});
 const result=await response.json().catch(()=>null);
 if(!response.ok||!result?.ok)throw new Error(result?.message||'Foto layanan gagal diunggah.');
 return result.data.image_key;
}
async function deleteServicePhoto(key){if(!key)return;try{await api('/api/provider/services/image',{method:'DELETE',body:JSON.stringify({image_key:key})})}catch{}}
let serviceMap=null,serviceMarker=null;
let reverseGeocodeTimer=null,reverseGeocodeRequest=0;
function reverseGeocodeServicePoint(lat,lon){
 const request=++reverseGeocodeRequest;
 clearTimeout(reverseGeocodeTimer);
 $("gpsStatus").textContent="Titik dipilih. Menyiapkan alamat otomatis...";
 reverseGeocodeTimer=setTimeout(async()=>{
  $("gpsStatus").textContent="Mencari alamat dari titik peta...";
  try{
   const response=await fetch("https://nominatim.openstreetmap.org/reverse?format=jsonv2&addressdetails=1&zoom=18&lat="+encodeURIComponent(lat)+"&lon="+encodeURIComponent(lon),{headers:{"Accept-Language":"id"}});
   if(!response.ok)throw new Error("Layanan alamat tidak tersedia.");
   const result=await response.json(),a=result.address||{};
   if(request!==reverseGeocodeRequest)return;
   const city=a.city||a.town||a.village||a.municipality||a.county||"";
   const province=a.state||"";
   const detail=[result.name,a.road,a.house_number,a.neighbourhood,a.suburb,a.village,a.town,a.city,a.county,a.state].filter((v,i,arr)=>v&&arr.indexOf(v)===i).join(", ");
   if(detail)$("serviceAddress").value=detail;
   if(city)$("serviceCity").value=city+(province?", "+province:"");
   $("gpsStatus").textContent=detail?"Alamat terisi dari peta. Periksa dan koreksi jika perlu.":"Koordinat tersimpan; alamat tidak ditemukan. Isi alamat secara manual.";
  }catch{
   if(request===reverseGeocodeRequest)$("gpsStatus").textContent="Koordinat tersimpan, tetapi alamat otomatis gagal. Silakan isi alamat secara manual.";
  }
 },1100);
}
function setServiceMapPoint(lat,lon,reverse=true){
 if(!Number.isFinite(lat)||!Number.isFinite(lon)||lat< -90||lat>90||lon< -180||lon>180)return;
 $("serviceLatitude").value=lat.toFixed(7);$("serviceLongitude").value=lon.toFixed(7);
 if(serviceMap){
  const point=[lat,lon];
  if(serviceMarker)serviceMarker.setLatLng(point);
  else serviceMarker=window.L.marker(point,{draggable:true}).addTo(serviceMap);
  serviceMarker.off("dragend").on("dragend",event=>{const p=event.target.getLatLng();setServiceMapPoint(p.lat,p.lng,true)});
  serviceMap.setView(point,16);
 }
 if(reverse)reverseGeocodeServicePoint(lat,lon);
 else $("gpsStatus").textContent="Titik lokasi diperbarui. Alamat bisa kamu koreksi manual.";
}
function initializeServiceMap(){
 if(!window.L)return;
 if(serviceMap){setTimeout(()=>serviceMap?.invalidateSize(),150);return;}
 serviceMap=window.L.map("serviceMap").setView([-2.5,118],4);
 window.L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png",{maxZoom:19,attribution:'&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>'}).addTo(serviceMap);
 serviceMap.on("click",event=>setServiceMapPoint(event.latlng.lat,event.latlng.lng,true));
 const lat=Number($("serviceLatitude").value),lon=Number($("serviceLongitude").value);
 if($("serviceLatitude").value&&$("serviceLongitude").value)setServiceMapPoint(lat,lon,false);
 setTimeout(()=>serviceMap?.invalidateSize(),150);
}
function syncServiceLocationRequirements(){
 const local=$("serviceDeliveryType").value!=="online";
 $("serviceCity").required=local;$("serviceAddress").required=local;
 $("serviceMapWrap").hidden=!local;
 if(local&&$("providerDialog").open)setTimeout(initializeServiceMap,80);
}
$("serviceDeliveryType").addEventListener("change",syncServiceLocationRequirements);
syncServiceLocationRequirements();
$("getServiceGps").addEventListener("click",()=>{
 const status=$("gpsStatus");
 if(!navigator.geolocation){status.textContent="Perangkat/browser tidak mendukung GPS. Isi alamat dan pilih titik peta secara manual.";return;}
 status.textContent="Meminta izin lokasi perangkat...";$("getServiceGps").disabled=true;
 navigator.geolocation.getCurrentPosition(position=>{
  const lat=position.coords.latitude,lon=position.coords.longitude;
  initializeServiceMap();setServiceMapPoint(lat,lon,true);
  $("getServiceGps").disabled=false;
 },error=>{
  status.textContent=error.code===1?"Izin lokasi ditolak. Aktifkan izin lokasi atau pilih titik peta manual.":error.code===2?"Lokasi tidak tersedia. Coba lagi atau pilih titik peta manual.":"Waktu mendapatkan lokasi habis. Coba lagi.";
  $("getServiceGps").disabled=false;
 },{enableHighAccuracy:true,timeout:15000,maximumAge:60000});
});
$("providerForm").addEventListener("submit",async e=>{e.preventDefault();const button=e.currentTarget.querySelector('[type="submit"]');button.disabled=true;let uploadedKey=null;$("providerStatus").textContent="Mengirim layanan untuk pemeriksaan...";try{const d=new FormData(e.currentTarget),photo=d.get("service_photo");if(photo&&photo.size){$("servicePhotoStatus").textContent="Mengunggah foto...";uploadedKey=await uploadServicePhoto(photo)}const body={title:d.get("title"),description:d.get("description"),category_id:d.get("category_id")||null,delivery_type:d.get("type"),city:d.get("city"),address:d.get("address"),latitude:d.get("latitude")||null,longitude:d.get("longitude")||null,price_idr:Number(d.get("price")),image_key:uploadedKey};const created=await api("/api/provider/services",{method:"POST",body:JSON.stringify(body)});$("providerStatus").textContent="Layanan berhasil dikirim. Status: menunggu persetujuan admin. ID layanan: "+created.id;$("servicePhotoStatus").textContent="Foto tersimpan dan akan tampil setelah layanan disetujui.";e.currentTarget.reset();syncServiceLocationRequirements();$("gpsStatus").textContent="Alamat bisa diubah manual setelah terisi.";}catch(error){if(uploadedKey)await deleteServicePhoto(uploadedKey);$("providerStatus").textContent=error.message;$("servicePhotoStatus").textContent="Foto belum tersimpan. Silakan coba lagi."}finally{button.disabled=false}});
async function loadProviderCategories(){try{const cats=categories.length?categories:await api("/api/categories");$("serviceCategory").innerHTML='<option value="">Pilih kategori</option>'+cats.map(c=>'<option value="'+esc(c.id)+'">'+esc(c.name)+'</option>').join("")}catch(error){$("providerStatus").textContent=error.message}}
$("providerCta").addEventListener("click",loadProviderCategories);$("providerCtaBottom").addEventListener("click",loadProviderCategories);
if("serviceWorker"in navigator)window.addEventListener("load",()=>navigator.serviceWorker.register("./sw.js").catch(()=>{}));
loadJobPreview();loadMarketplace();