const useTestApi=location.hostname.includes("feat-social-purple-redesign")||location.hostname==="feat-profile-ui-foundation.kerjamudah.pages.dev"||location.hostname==="feat-beranda-final-rebuild.kerjamudah.pages.dev"||location.hostname==="localhost"||location.protocol==="capacitor:";
const API_BASE=window.KERJAMUDAH_API_BASE||(useTestApi?"https://kerjamudah-api-test.haryantobagus13.workers.dev":"https://kerjamudah-api.haryantobagus13.workers.dev");
const $=id=>document.getElementById(id),token=()=>localStorage.getItem("km_token")||localStorage.getItem("kerjamudah_token")||"";
const money=n=>n==null?"":new Intl.NumberFormat("id-ID",{style:"currency",currency:"IDR",maximumFractionDigits:0}).format(Number(n));
const typeNames={full_time:"Penuh waktu",part_time:"Paruh waktu",contract:"Kontrak",temporary:"Sementara",internship:"Magang",freelance:"Freelance"};
const workplaceNames={onsite:"Di lokasi",hybrid:"Hybrid",remote:"Jarak jauh"};
let jobs=[],selectedJob=null,appliedIds=new Set();
function esc(v){return String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]))}
function toast(message){const el=$("jobsToast");el.textContent=message;el.classList.add("show");clearTimeout(toast.t);toast.t=setTimeout(()=>el.classList.remove("show"),3000)}
async function api(path,options={}){const headers={"content-type":"application/json",...(options.headers||{})};if(token())headers.authorization="Bearer "+token();const response=await fetch(API_BASE+path,{...options,headers});const result=await response.json().catch(()=>null);if(!response.ok||!result?.ok)throw new Error(result?.message||"Permintaan belum berhasil. Coba lagi.");return result.data}
function salary(job){if(job.salary_period==="negotiable")return "Bisa dinegosiasikan";const suffix=({hour:"/jam",day:"/hari",week:"/minggu",month:"/bulan",year:"/tahun"})[job.salary_period]||"";if(job.salary_min==null&&job.salary_max==null)return "Gaji tidak dicantumkan";if(job.salary_min!=null&&job.salary_max!=null)return money(job.salary_min)+" – "+money(job.salary_max)+suffix;return (job.salary_min!=null?"Mulai "+money(job.salary_min):"Maks. "+money(job.salary_max))+suffix}
function render(){const target=$("jobList");$("jobCount").textContent=jobs.length+" lowongan ditemukan";if(!jobs.length){target.innerHTML='<div class="jobs-empty">Belum ada lowongan yang cocok.<br><small>Coba ubah kata kunci atau lokasi, atau periksa kembali nanti.</small></div>';return}
target.innerHTML=jobs.map(job=>'<article class="job-card"><span class="job-tag">'+esc(job.category||"Kategori umum")+'</span><h3>'+esc(job.title)+'</h3><p class="job-company">'+esc(job.employer_name||"Pemberi kerja")+'</p><div class="job-tags"><span class="job-tag">'+esc(typeNames[job.employment_type]||"Pekerjaan")+'</span><span class="job-tag">'+esc(workplaceNames[job.workplace_type]||"")+'</span></div><p class="job-description">'+esc(job.description)+'</p><div class="job-meta"><span>⌖ '+esc([job.city,job.province].filter(Boolean).join(", ")||"Lokasi fleksibel")+'</span><span>▣ '+esc(job.education_level||"Pendidikan fleksibel")+'</span></div><div class="job-card-foot"><div class="job-salary"><small>PERKIRAAN GAJI</small>'+esc(salary(job))+'</div><button class="job-action" data-job="'+esc(job.id)+'">'+(appliedIds.has(job.id)?"Sudah melamar":"Lihat & lamar")+' →</button></div></article>').join("");
target.querySelectorAll("[data-job]").forEach(button=>button.addEventListener("click",()=>openApply(button.dataset.job)));
}
async function loadJobs(){const params=new URLSearchParams(),q=$("jobQuery").value.trim(),city=$("jobCity").value.trim(),type=$("jobType").value;if(q)params.set("q",q);if(city)params.set("city",city);if(type)params.set("employment_type",type);$("jobCount").textContent="Memuat lowongan...";try{jobs=await api("/api/jobs"+(params.size?"?"+params.toString():""));render()}catch(error){$("jobCount").textContent="Lowongan belum dapat dimuat";$("jobList").innerHTML='<div class="jobs-empty">'+esc(error.message)+'</div>'}}
async function loadCategories(){const categories=await api("/api/job-categories");$("jobCategory").innerHTML='<option value="">Pilih kategori</option>'+categories.map(c=>'<option value="'+esc(c.id)+'" data-slug="'+esc(c.slug)+'">'+esc(c.name)+'</option>').join("")}
async function loadApplications(){if(!token())return;try{const rows=await api("/api/applications");appliedIds=new Set(rows.map(x=>x.job_id))}catch{}}
async function openApply(id){selectedJob=jobs.find(j=>j.id===id);if(!selectedJob)return;if(!token()){window.KM_SESSION?.requireLogin("Silakan Masuk atau Daftar untuk mengirim lamaran.");return}if(appliedIds.has(id)){toast("Kamu sudah mengirim lamaran untuk lowongan ini.");return}const selectedId=selectedJob.id;savedCvKey="";$("applyTitle").textContent=selectedJob.title;$("applyEmployer").textContent=selectedJob.employer_name||"Pemberi kerja";$("applyStatus").textContent="";$("savedCvOption").hidden=true;$("useSavedCv").checked=false;$("useSavedCv").disabled=false;$("savedCvStatus").textContent="Memeriksa CV tersimpan...";$("applyDialog").showModal();try{const saved=await api("/api/cv");if(selectedJob?.id!==selectedId)return;if(saved.cv_key){savedCvKey=saved.cv_key;$("savedCvOption").hidden=false;$("useSavedCv").disabled=false;$("savedCvStatus").textContent="CV dari Profil tersedia dan tetap privat sampai dilampirkan ke lamaran."}}catch(error){if(selectedJob?.id!==selectedId)return;$("savedCvOption").hidden=false;$("useSavedCv").disabled=true;$("savedCvStatus").textContent=error.message.toLowerCase().includes("cv belum diunggah")?"Belum ada CV tersimpan. Kamu bisa mengunggah CV PDF di atas atau menyimpannya melalui Profil.":"CV tersimpan belum dapat diperiksa: "+error.message}}
$("searchForm").addEventListener("submit",e=>{e.preventDefault();loadJobs()});$("jobType").addEventListener("change",loadJobs);
$("jobCategory").addEventListener("change",()=>{const opt=$("jobCategory").selectedOptions[0],isOther=opt?.dataset.slug==="lainnya";$("customCategoryWrap").hidden=!isOther;$("customCategory").required=isOther});
function openPost(){if(!token()){window.KM_SESSION?.requireLogin("Silakan Masuk atau Daftar untuk memasang lowongan.");return}$("postStatus").textContent="";$("postDialog").showModal()}
$("openPost").onclick=openPost;$("openPostBottom").onclick=openPost;
document.querySelectorAll("[data-close]").forEach(b=>b.addEventListener("click",()=>$(b.dataset.close).close()));
$("postForm").addEventListener("submit",async e=>{e.preventDefault();const button=e.currentTarget.querySelector('[type="submit"]');button.disabled=true;$("postStatus").textContent="Sedang menyimpan lowongan...";$("postStatus").classList.remove("success");const d=new FormData(e.currentTarget),body=Object.fromEntries(d.entries());body.category_id=body.category_id||null;body.salary_min=body.salary_min||null;body.salary_max=body.salary_max||null;try{await api("/api/jobs",{method:"POST",body:JSON.stringify(body)});$("postStatus").textContent="Lowongan berhasil dipublikasikan."; $("postStatus").classList.add("success");e.currentTarget.reset();$("customCategoryWrap").hidden=true;setTimeout(()=>{$("postDialog").close();loadJobs()},800)}catch(error){$("postStatus").textContent=error.message}finally{button.disabled=false}});
let pendingCvKey="",pendingCvName="",savedCvKey="";
$("cvFile").addEventListener("change",()=>{pendingCvKey="";pendingCvName="";if($("cvFile").files?.[0]?.size)$("useSavedCv").checked=false;});
$("applyForm").addEventListener("submit",async e=>{
 e.preventDefault();if(!selectedJob)return;
 const button=e.currentTarget.querySelector('[type="submit"]');button.disabled=true;
 const d=new FormData(e.currentTarget),file=d.get("cv_file");let cvKey=pendingCvKey;if($("useSavedCv").checked&&!file?.size&&savedCvKey)cvKey=savedCvKey;
 $("applyStatus").classList.remove("success");
 try{
  if($("useSavedCv").checked&&!file?.size&&!savedCvKey)throw new Error("CV tersimpan belum tersedia. Unggah CV PDF atau simpan CV melalui Profil.");
  if(file&&file.size){
   if(file.size>5*1024*1024)throw new Error("Ukuran CV maksimal 5 MB.");
   if(!file.name.toLowerCase().endsWith(".pdf")||(file.type&&file.type!=="application/pdf"))throw new Error("Pilih file CV dengan format PDF.");
   if(!cvKey||pendingCvName!==file.name){
    $("applyStatus").textContent="Mengunggah CV PDF...";
    const upload=await fetch(API_BASE+"/api/cv",{method:"POST",headers:{authorization:"Bearer "+token(),"content-type":"application/pdf"},body:file});
    const uploaded=await upload.json().catch(()=>null);
    if(!upload.ok||!uploaded?.ok||!uploaded.data?.cv_key)throw new Error(uploaded?.message||"CV belum berhasil diunggah.");
    cvKey=uploaded.data.cv_key;pendingCvKey=cvKey;pendingCvName=file.name;
   }
  }
  $("applyStatus").textContent="Mengirim lamaran...";
  await api("/api/applications",{method:"POST",body:JSON.stringify({job_id:selectedJob.id,cover_letter:d.get("cover_letter"),cv_url:d.get("cv_url"),cv_key:cvKey})});
  appliedIds.add(selectedJob.id);pendingCvKey="";pendingCvName="";savedCvKey="";$("useSavedCv").checked=false;
  $("applyStatus").textContent="Lamaran berhasil dikirim.";$("applyStatus").classList.add("success");
  setTimeout(()=>{$("applyDialog").close();e.currentTarget.reset();render();loadMyActivity()},800);
 }catch(error){$("applyStatus").textContent=error.message;$("applyStatus").classList.remove("success")}
 finally{button.disabled=false}
});
(async()=>{try{await loadCategories()}catch(error){$("jobCategory").innerHTML='<option value="">Kategori belum dapat dimuat</option>'}await loadApplications();await loadJobs();await loadMyActivity()})();

function statusLabel(status){return ({submitted:"Terkirim",reviewing:"Sedang ditinjau",shortlisted:"Masuk daftar kandidat",accepted:"Diterima",rejected:"Ditolak",withdrawn:"Dibatalkan"})[status]||status}
async function loadMyActivity(){
 const applicationsPanel=$("myApplications"),jobsPanel=$("myJobs");
 if(!token()){applicationsPanel.innerHTML='<div class="jobs-empty">Masuk ke akunmu untuk melihat lamaran dan lowongan yang kamu kelola. <br><a href="./login.html">Masuk ke KerjaMudah →</a></div>';jobsPanel.innerHTML='<div class="jobs-empty">Masuk ke akunmu untuk melihat lowongan yang kamu pasang. <br><a href="./login.html">Masuk ke KerjaMudah →</a></div>';return}
 try{
  const rows=await api("/api/applications");
  applicationsPanel.innerHTML=rows.length?rows.map(item=>'<article class="activity-card"><div><h3>'+esc(item.job_title)+'</h3><p>'+esc(item.employer_name||"Pemberi kerja")+' · '+esc([item.city,item.province].filter(Boolean).join(", ")||"Lokasi fleksibel")+' · '+new Date(item.applied_at).toLocaleDateString("id-ID")+'</p></div><span class="activity-status">'+esc(statusLabel(item.status))+'</span></article>').join(""):'<div class="jobs-empty">Kamu belum mengirim lamaran. Cari lowongan di bagian atas halaman.</div>';
 }catch(error){applicationsPanel.innerHTML='<div class="jobs-empty">'+esc(error.message)+'</div>'}
 try{
  const rows=await api("/api/employer/jobs");
  jobsPanel.innerHTML=rows.length?rows.map(item=>'<article class="activity-card"><div><h3>'+esc(item.title)+'</h3><p>'+esc([item.city,item.province].filter(Boolean).join(", ")||"Lokasi fleksibel")+' · '+Number(item.applicant_count||0)+' pelamar · Status: '+esc(item.status)+'</p><div class="applicant-controls"><select id="job-status-'+esc(item.id)+'"><option value="open" '+(item.status==="open"?"selected":"")+'>Aktif</option><option value="paused" '+(item.status==="paused"?"selected":"")+'>Jeda</option><option value="closed" '+(item.status==="closed"?"selected":"")+'>Ditutup</option><option value="filled" '+(item.status==="filled"?"selected":"")+'>Sudah terisi</option></select><button type="button" data-update-job="'+esc(item.id)+'">Simpan status</button></div></div><button class="job-action" data-applicants="'+esc(item.id)+'" data-title="'+esc(item.title)+'">Lihat pelamar</button></article>').join(""):'<div class="jobs-empty">Kamu belum memasang lowongan. Gunakan tombol Pasang lowongan untuk mulai mencari kandidat.</div>';
  jobsPanel.querySelectorAll("[data-applicants]").forEach(button=>button.addEventListener("click",()=>showApplicants(button.dataset.applicants,button.dataset.title)));
  jobsPanel.querySelectorAll("[data-update-job]").forEach(button=>button.addEventListener("click",async()=>{button.disabled=true;try{const id=button.dataset.updateJob,status=$("job-status-"+id).value;await api("/api/jobs/"+id+"/status",{method:"PATCH",body:JSON.stringify({status})});toast("Status lowongan berhasil diperbarui.");await loadJobs();await loadMyActivity()}catch(error){toast(error.message)}finally{button.disabled=false}}));
 }catch(error){jobsPanel.innerHTML='<div class="jobs-empty">'+esc(error.message)+'</div>'}
}
async function showApplicants(jobId,title){
 $("applicantsTitle").textContent="Pelamar: "+title;
 $("applicantsList").innerHTML='<div class="jobs-empty">Memuat daftar pelamar...</div>';
 $("applicantsDialog").showModal();
 try{
  const rows=await api("/api/jobs/"+jobId+"/applications");
  $("applicantsList").innerHTML=rows.length?rows.map(item=>'<article class="applicant-card"><h3>'+esc(item.full_name)+'</h3><p>'+esc(item.email)+' · '+esc(item.phone||"Nomor telepon belum diisi")+'</p><p>'+esc([item.city,item.province].filter(Boolean).join(", ")||"Lokasi belum diisi")+' · Pendidikan: '+esc(item.education_level||"Tidak dicantumkan")+'</p><p>'+esc(item.cover_letter||"Tidak ada surat pengantar.")+'</p>'+(item.cv_url?'<a class="applicant-cv" href="'+esc(item.cv_url)+'" target="_blank" rel="noopener noreferrer">Buka CV →</a>':'<p>CV belum dilampirkan.</p>')+'<div class="applicant-controls"><select id="status-'+esc(item.id)+'"><option value="reviewing" '+(item.status==="reviewing"?"selected":"")+'>Sedang ditinjau</option><option value="shortlisted" '+(item.status==="shortlisted"?"selected":"")+'>Masuk daftar kandidat</option><option value="accepted" '+(item.status==="accepted"?"selected":"")+'>Diterima</option><option value="rejected" '+(item.status==="rejected"?"selected":"")+'>Ditolak</option></select><button type="button" data-save-status="'+esc(item.id)+'">Simpan status</button><span class="activity-status">'+esc(statusLabel(item.status))+'</span></div></article>').join(""):'<div class="jobs-empty">Belum ada orang yang melamar lowongan ini.</div>';
  $("applicantsList").querySelectorAll("[data-save-status]").forEach(button=>button.addEventListener("click",async()=>{button.disabled=true;try{const status=$("status-"+button.dataset.saveStatus).value;await api("/api/applications/"+button.dataset.saveStatus+"/status",{method:"PATCH",body:JSON.stringify({status})});toast("Status pelamar berhasil diperbarui.");await showApplicants(jobId,title)}catch(error){toast(error.message)}finally{button.disabled=false}}));
 }catch(error){$("applicantsList").innerHTML='<div class="jobs-empty">'+esc(error.message)+'</div>'}
}
document.querySelectorAll("[data-tab]").forEach(button=>button.addEventListener("click",()=>{
 document.querySelectorAll("[data-tab]").forEach(item=>item.classList.toggle("active",item===button));
 $("myApplications").hidden=button.dataset.tab!=="myApplications";
 $("myJobs").hidden=button.dataset.tab!=="myJobs";
}));
