
const API_BASE=window.KERJAMUDAH_API_BASE||(location.hostname==="feat-profile-ui-foundation.kerjamudah.pages.dev"?"https://kerjamudah-api-test.haryantobagus13.workers.dev":"https://kerjamudah-api.haryantobagus13.workers.dev");
async function loadJobPreview(){
 const target=$("jobPreview");if(!target)return;
 try{
  const response=await fetch(API_BASE+"/api/jobs"),result=await response.json();
  if(!response.ok||!result?.ok||!Array.isArray(result.data))throw new Error("Belum dapat memuat lowongan.");
  const rows=result.data.slice(0,3);
  target.innerHTML=rows.length?rows.map(job=>{
   const salary=job.salary_min==null&&job.salary_max==null?"Gaji tidak dicantumkan":job.salary_min!=null&&job.salary_max!=null?money(job.salary_min)+" – "+money(job.salary_max):"Mulai "+money(job.salary_min??job.salary_max);
   return '<article class="job-preview-card"><span class="tag">'+esc(job.category||"Lowongan")+'</span><h3>'+esc(job.title)+'</h3><p>'+esc(job.employer_name||"Pemberi kerja")+' · '+esc([job.city,job.province].filter(Boolean).join(", ")||"Lokasi fleksibel")+'</p><div class="job-preview-foot"><b>'+esc(salary)+'</b><a href="./jobs.html">Lihat detail →</a></div></article>';
  }).join(""):'<div class="empty">Belum ada lowongan aktif. Silakan periksa kembali nanti.</div>';
 }catch(error){target.innerHTML='<div class="empty">Lowongan terbaru belum dapat dimuat. <a href="./jobs.html">Coba buka halaman lowongan.</a></div>'}
}

const seed=[
{id:"s1",title:"Desain poster promosi",category:"Desain & Kreatif",type:"Online",city:"",price:50000,provider:"Studio Kreatif"},
{id:"s2",title:"Edit video pendek untuk Reels",category:"Video & Fotografi",type:"Online",city:"",price:75000,provider:"Ruang Edit"},
{id:"s3",title:"Servis AC rumah",category:"Jasa Rumah",type:"Lokal",city:"Depok, Jawa Barat",price:100000,provider:"Teknik Sejuk"},
{id:"s4",title:"Pembuatan website usaha",category:"Teknologi",type:"Online",city:"",price:350000,provider:"WebMitra"},
{id:"s5",title:"Penulisan artikel blog",category:"Penulisan",type:"Online",city:"",price:40000,provider:"KataBaik"},
{id:"s6",title:"Pemasangan rak dan perabot",category:"Jasa Lokal Lainnya",type:"Lokal",city:"Jakarta Selatan",price:85000,provider:"Bengkel Rumah"}
];
const categories=[["Semua","✦"],["Desain & Kreatif","✎"],["Video & Fotografi","▣"],["Jasa Rumah","⌂"],["Teknologi","⌘"],["Penulisan","▤"],["Jasa Lokal Lainnya","⌖"]];
const money=n=>new Intl.NumberFormat("id-ID",{style:"currency",currency:"IDR",maximumFractionDigits:0}).format(n);
const $=id=>document.getElementById(id);
let active="Semua",services=load("km_services",seed),orders=load("km_orders",[]);
function load(key,fallback){try{const v=JSON.parse(localStorage.getItem(key));return v??fallback}catch{return fallback}}
function save(){localStorage.setItem("km_services",JSON.stringify(services));localStorage.setItem("km_orders",JSON.stringify(orders))}
function esc(v){return String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]))}
function toast(msg){const el=$("toast");el.textContent=msg;el.classList.add("show");clearTimeout(toast.t);toast.t=setTimeout(()=>el.classList.remove("show"),3000)}
function renderCategories(){$("categories").innerHTML=categories.map(([name,icon])=>`<button class="category ${active===name?"active":""}" data-category="${esc(name)}"><span class="cat-icon">${icon}</span><b>${esc(name==="Semua"?"Semua kategori":name)}</b></button>`).join("");document.querySelectorAll("[data-category]").forEach(b=>b.addEventListener("click",()=>{active=b.dataset.category;render()}))}
function render(){renderCategories();const q=$("searchInput").value.trim().toLowerCase(),type=$("typeFilter").value;const rows=services.filter(s=>(active==="Semua"||s.category===active)&&(type==="Semua"||s.type===type)&&[s.title,s.category,s.city,s.provider].join(" ").toLowerCase().includes(q));$("resultCount").textContent=`${rows.length} layanan ditemukan`;const target=$("services");target.innerHTML=rows.length?rows.map(s=>`<article class="service-card"><div class="service-top"><span class="tag">${esc(s.type)} · ${esc(s.category)}</span></div><h3>${esc(s.title)}</h3><div class="service-meta">${esc(s.provider)}${s.city?" · "+esc(s.city):""}</div><div class="service-bottom"><div class="price"><small>HARGA MULAI</small>${money(s.price)}</div><button class="small-btn" data-order="${esc(s.id)}">Lihat & pesan →</button></div></article>`).join(""):`<div class="empty">Belum ada layanan yang cocok.<br><small>Coba kata kunci atau kategori lain.</small></div>`;document.querySelectorAll("[data-order]").forEach(b=>b.addEventListener("click",()=>openOrder(b.dataset.order)))}
let chosen=null;
function openOrder(id){chosen=services.find(s=>String(s.id)===String(id));if(!chosen)return;$("modalTitle").textContent=chosen.title;$("modalPrice").textContent=`Harga mulai ${money(chosen.price)} · ${chosen.type}${chosen.city?" · "+chosen.city:""}`;$("orderDialog").showModal()}
$("orderForm").addEventListener("submit",e=>{e.preventDefault();const d=new FormData(e.currentTarget);orders.unshift({id:Date.now(),service_id:chosen?.id,service:chosen?.title,price:chosen?.price,customer:d.get("customer"),phone:d.get("phone"),details:d.get("details"),status:"Permintaan demo"});save();$("orderDialog").close();e.currentTarget.reset();toast("Permintaan demo tersimpan di perangkat ini. Belum dikirim ke penyedia.");});
$("closeOrder").onclick=()=>$("orderDialog").close();
$("searchBtn").onclick=render;$("searchInput").addEventListener("input",render);$("typeFilter").onchange=render;
function openProvider(){$("providerDialog").showModal()}
$("providerCta").onclick=openProvider;$("providerCtaBottom").onclick=openProvider;$("closeProvider").onclick=()=>$("providerDialog").close();
$("providerForm").addEventListener("submit",e=>{e.preventDefault();const d=new FormData(e.currentTarget);services.unshift({id:"local-"+Date.now(),title:d.get("title"),category:d.get("category"),type:d.get("type"),city:d.get("city"),price:Number(d.get("price")),provider:d.get("provider")});save();e.currentTarget.reset();$("providerDialog").close();render();
loadJobPreview();toast("Contoh layanan ditambahkan di perangkat ini saja.");});
if("serviceWorker"in navigator)window.addEventListener("load",()=>navigator.serviceWorker.register("./sw.js").catch(()=>{}));
render();