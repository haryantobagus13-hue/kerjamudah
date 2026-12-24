import { chromium } from "playwright";
const base=(process.env.PREVIEW_URL||"https://feat-social-purple-redesign.kerjamudah.pages.dev").replace(/\/$/,"");
const homeResponse=await fetch(base+"/feed");const homeHtml=await homeResponse.text();console.log("HOME_HTML_DIAGNOSTIC",JSON.stringify({status:homeResponse.status,url:homeResponse.url,hasCreate:homeHtml.includes('id="openCreatePost"'),hasTypeDialog:homeHtml.includes('id="postTypeDialog"'),title:homeHtml.match(/<title[^>]*>(.*?)<\/title>/i)?.[1]||null,preview:homeHtml.slice(0,180)}));
const sessionResponse=await fetch(base+"/session.js?v=20261224-session-4");const sessionSource=await sessionResponse.text();
const profileResponse=await fetch(base+"/profile.html");const profileHtml=await profileResponse.text();console.log("PROFILE_HTML_DIAGNOSTIC",JSON.stringify({status:profileResponse.status,hasFriendRequestHint:profileHtml.includes('id="friendRequestHint"'),hasFriendRequestShortcut:profileHtml.includes("friend-request-shortcut"),hasProfileStats:profileHtml.includes('class="my-stats"')}));
const adminResponse=await fetch(base+"/admin.html");const adminHtml=await adminResponse.text();
const enhancementsResponse=await fetch(base+"/enhancements.html");const enhancementsHtml=await enhancementsResponse.text();
const apiBase="https://kerjamudah-api-test.haryantobagus13.workers.dev";
const browser=await chromium.launch({headless:true});
const page=await browser.newPage({viewport:{width:390,height:844}});
const errors=[],calls=[];

const conversationId="22222222-3333-4444-8555-666666666666";
const ownerId="aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const me={id:"99999999-9999-4999-8999-999999999999",full_name:"QA Social",username:"qa-social",role:"member"};
const posts=[
{id:"11111111-1111-4111-8111-111111111111",owner_id:ownerId,post_kind:"job",post_type:"LOWONGAN",category:"offline",city:"Jakarta",address:"Jl. Contoh",body:"Lowongan kerja QA",wage_amount_idr:4500000,wage_negotiable:false,skill_name:null,media_url:null,media_type:null,media_items:Array.from({length:6},(_,i)=>({media_url:"data:image/gif;base64,R0lGODlhAQABAAD/ACwAAAAAAQABAAACADs=",media_thumbnail_url:"data:image/gif;base64,R0lGODlhAQABAAD/ACwAAAAAAQABAAACADs=",media_type:"image",sort_order:i})),created_at:new Date().toISOString(),full_name:"Pemilik Lowongan",username:"pemilik-lowongan",avatar_url:null,like_count:2,comment_count:1,is_following:false},
{id:"22222222-2222-4222-8222-222222222222",owner_id:"bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",post_kind:"service",post_type:"JASA",category:"online",city:"Bandung",address:"",body:"Menawarkan jasa desain",wage_amount_idr:null,wage_negotiable:true,skill_name:null,media_url:null,media_type:null,created_at:new Date().toISOString(),full_name:"Penyedia Jasa",username:"jasa-qa",avatar_url:null,like_count:0,comment_count:0,is_following:false},
{id:"33333333-3333-4333-8333-333333333333",owner_id:"cccccccc-cccc-4ccc-8ccc-cccccccccccc",post_kind:"skill",post_type:"KEAHLIAN",category:null,city:null,address:null,body:"Saya ahli memperbaiki komputer",wage_amount_idr:null,wage_negotiable:false,skill_name:"Teknisi komputer",media_url:null,media_type:null,created_at:new Date().toISOString(),full_name:"Teknisi QA",username:"teknisi-qa",avatar_url:null,like_count:0,comment_count:0,is_following:false},
{id:"44444444-4444-4444-8444-444444444444",owner_id:"dddddddd-dddd-4ddd-8ddd-dddddddddddd",post_kind:"info",post_type:"INFORMASI",category:null,city:null,address:null,body:"Tips mencari pekerjaan",wage_amount_idr:null,wage_negotiable:false,skill_name:null,media_url:null,media_type:null,created_at:new Date().toISOString(),full_name:"Komunitas QA",username:"komunitas-qa",avatar_url:null,like_count:0,comment_count:0,is_following:false}
];
function assert(ok,msg){if(!ok)throw new Error(msg)}
assert(sessionResponse.ok&&sessionSource.includes('publicPages = new Set')&&sessionSource.includes('if (!valid && !publicPages.has(currentPage))'),"Halaman aplikasi harus dilindungi oleh pemeriksaan sesi.");
assert(sessionResponse.ok&&sessionSource.includes('publicPages = new Set')&&sessionSource.includes('if (!valid && !publicPages.has(currentPage))'),"Halaman aplikasi harus dilindungi oleh pemeriksaan sesi.");
assert(profileResponse.ok&&!profileHtml.includes('id="verificationForm"'),"Formulir verifikasi tidak boleh memenuhi Profil sosial.");
assert(adminResponse.ok&&adminHtml.includes('id="adminVerifications"'),"Antrean verifikasi akun tidak tampil di panel admin.");
assert(adminHtml.includes('id="adminDeletions"'),"Antrean penghapusan akun tidak tampil di panel admin.");
assert(enhancementsResponse.ok&&enhancementsHtml.includes('id="notificationPreferences"')&&enhancementsHtml.includes('id="securityEventsList"'),"Pusat pengaturan dan keamanan akun tidak dapat dibuka.");
let draftRows=[];
let failFirstChatSend=true;
function json(data,status=200){return {status,contentType:"application/json",headers:{"access-control-allow-origin":base,"access-control-allow-headers":"authorization,content-type,x-upload-id","access-control-allow-methods":"GET,POST,PUT,PATCH,DELETE,OPTIONS"},body:JSON.stringify({ok:true,data})}}
function feedRows(url){const p=new URL(url).searchParams;let rows=[...posts];if(p.get("post_type"))rows=rows.filter(x=>x.post_kind===p.get("post_type"));if(p.get("type"))rows=rows.filter(x=>x.category===p.get("type")||(p.get("type")==="skill"&&x.post_kind==="skill"));if(p.get("city"))rows=rows.filter(x=>(x.city||"").toLowerCase().includes(p.get("city").toLowerCase()));return rows}
page.on("pageerror",e=>errors.push(e.message));
page.on("dialog",dialog=>dialog.type()==="prompt"?dialog.accept("Isi postingan diperbarui"):dialog.accept());
await page.addInitScript(()=>{window.alert=()=>{};window.confirm=()=>true;window.prompt=(message)=>{const m=String(message||"").toLowerCase();if(m.includes("angka")||m.includes("alasan"))return "1";if(m.includes("posting"))return "Isi postingan diperbarui";return "Keterangan uji otomatis";};});
await page.addInitScript(()=>{
 class MockWebSocket extends EventTarget {
  static CONNECTING=0;static OPEN=1;static CLOSING=2;static CLOSED=3;
  constructor(url,protocols){super();this.url=url;this.protocol=Array.isArray(protocols)?protocols[0]:String(protocols||"");this.readyState=0;queueMicrotask(()=>{this.readyState=1;this.dispatchEvent(new Event("open"))})}
  send(){}
  close(code=1000,reason=""){this.readyState=3;this.dispatchEvent(new CloseEvent("close",{code,reason,wasClean:true}))}
 }
 window.WebSocket=MockWebSocket;
});
page.on("console",m=>{if(m.type()==="error")errors.push(m.text())});
await page.addInitScript(user=>{const payload=btoa(JSON.stringify({exp:Math.floor(Date.now()/1000)+86400}));localStorage.setItem("km_token","header."+payload+".signature");localStorage.setItem("km_user",JSON.stringify(user))},me);
await page.route(apiBase+"/**",async route=>{
 const req=route.request(),url=new URL(req.url()),path=url.pathname,method=req.method();
 if(method==="OPTIONS")return route.fulfill({status:204,headers:{"access-control-allow-origin":base,"access-control-allow-headers":"authorization,content-type","access-control-allow-methods":"GET,POST,PUT,PATCH,DELETE,OPTIONS"}});
 calls.push({path,method,body:req.postData()});
 if(path==="/api/feed"&&method==="GET")return route.fulfill(json(feedRows(url)));
 if(/^\/api\/feed\/posts\/[0-9a-f-]+\/comments$/.test(path)&&method==="GET"){
  const rows=Array.from({length:7},(_,i)=>({id:"comment-"+i,user_id:ownerId,full_name:"Pengguna Komentar "+(i+1),avatar_url:null,body:"Komentar QA "+(i+1),created_at:new Date(Date.now()-(6-i)*60000).toISOString()}));
  return route.fulfill(json(rows));
 }
 if(/^\/api\/feed\/posts\/[0-9a-f-]+\/comments$/.test(path)&&method==="POST")return route.fulfill(json({id:"comment-new",body:JSON.parse(req.postData()||"{}").body,created_at:new Date().toISOString()},201));
 if(path==="/api/feed/saved"&&method==="GET")return route.fulfill(json([{id:"77777777-7777-4777-8777-777777777777",owner_id:ownerId,post_type:"info",category:null,city:null,address:null,body:"Postingan tersimpan QA",wage_amount_idr:null,wage_negotiable:false,skill_name:null,media_url:null,media_type:null,created_at:new Date().toISOString(),full_name:"Pemilik Lowongan",username:"pemilik-lowongan",is_verified:false,avatar_url:null,like_count:0,comment_count:0,is_saved:true,collection_id:null}]));
 if(path==="/api/saved-collections"&&method==="GET")return route.fulfill(json([{id:"88888888-8888-4888-8888-888888888888",name:"Favorit QA",post_count:1}]));
 if(path==="/api/saved-collections"&&method==="POST")return route.fulfill(json({id:"99999999-9999-4999-8999-999999999998",name:"Koleksi QA"},201));
 if(path==="/api/saved-posts/collection"&&method==="POST")return route.fulfill(json({post_id:"77777777-7777-4777-8777-777777777777",collection_id:"88888888-8888-4888-8888-888888888888"}));
 if(path==="/api/notification-preferences"&&method==="GET")return route.fulfill(json({likes:true,comments:true,messages:true,friend_requests:true,follows:true,system_updates:true}));
 if(path==="/api/notification-preferences"&&method==="PUT")return route.fulfill(json(JSON.parse(req.postData()||"{}")));
 if(path==="/api/account/sessions"&&method==="GET")return route.fulfill(json([]));
 if(path==="/api/account/security-events"&&method==="GET")return route.fulfill(json([]));
 if(path==="/api/recommendations"&&method==="GET")return route.fulfill(json([{id:ownerId,username:"pemilik-lowongan",full_name:"Pemilik Lowongan",is_verified:true,mutual_followers:2,featured_skill:"Administrasi",city:"Jakarta",skills:["Administrasi"]}]));
 if(path==="/api/account/warnings"&&method==="GET")return route.fulfill(json([]));
 if(path==="/api/users/"+ownerId+"/follow"&&(method==="POST"||method==="DELETE"))return route.fulfill(json({is_following:method==="POST"}));
 if(path==="/api/feed/drafts"&&method==="GET")return route.fulfill(json(draftRows));
 if(path==="/api/feed/drafts"&&method==="POST"){const body=JSON.parse(req.postData()||"{}");const row={...body,id:body.id||"draft-qa",updated_at:new Date().toISOString()};draftRows=[row,...draftRows.filter(x=>x.id!==row.id)];return route.fulfill(json({id:row.id,updated_at:row.updated_at},201));}
 if(path.startsWith("/api/feed/drafts/")&&method==="DELETE"){draftRows=draftRows.filter(x=>!path.endsWith(x.id));return route.fulfill(json({deleted:true}));}
 if(path.startsWith("/api/feed/posts/")&&path.endsWith("/save")&&(method==="POST"||method==="DELETE"))return route.fulfill(json({saved:method==="POST"}));
 if(path.startsWith("/api/feed/posts/")&&path.endsWith("/report")&&method==="POST")return route.fulfill(json({id:"post-report-qa",status:"open"},201));
 if(path==="/api/account/deletion-request"&&method==="GET")return route.fulfill(json(null));
 if(path==="/api/account/export"&&method==="GET")return route.fulfill(json({account:me,profile:{},posts:[],drafts:[],saved_posts:[],notifications:[],conversations:[],messages:[]}));
 if(path==="/api/admin/account-deletions"&&method==="GET")return route.fulfill(json([]));
 if(path==="/api/feed/posts"&&method==="POST")return route.fulfill(json({id:"55555555-5555-4555-8555-555555555555",...JSON.parse(req.postData()||"{}")},201));
 if(path==="/api/post-notifications"&&method==="GET")return route.fulfill(json([]));
 if(path==="/api/conversations"&&method==="GET")return route.fulfill(json([{id:conversationId,other_user_id:ownerId,other_user_name:"Pemilik Lowongan",username:"pemilik-lowongan",avatar_url:null,last_message:"Halo",last_message_at:new Date().toISOString(),unread_count:0}]));
 if(path==="/api/chat/presence/"+ownerId&&method==="GET")return route.fulfill(json({online:true}));
 if(path==="/api/conversations/"+conversationId+"/messages"&&method==="GET")return route.fulfill(json([]));
 if(path==="/api/conversations/"+conversationId+"/messages"&&method==="POST"){
  const payload=JSON.parse(req.postData()||"{}");
  if(failFirstChatSend){failFirstChatSend=false;return route.fulfill({status:200,contentType:"application/json",headers:{"access-control-allow-origin":base},body:JSON.stringify({ok:false,message:"Simulasi jaringan terputus"})})}
  return route.fulfill(json({id:"message-1",sender_id:me.id,body:payload.body||"Hai",message_type:payload.message_type||"text",created_at:new Date().toISOString()},201));
}
 if(path==="/api/users/"+ownerId+"/profile"&&method==="GET")return route.fulfill(json({id:ownerId,username:"pemilik-lowongan",full_name:"Pemilik Lowongan",avatar_url:null,bio:"Membuka peluang kerja",city:"Jakarta",province:"DKI Jakarta",skills:["Administrasi"],experience_summary:"",education_level:null,education_detail:null,public_posts:true,followers_count:12,following_count:7,friend_count:8,friend_status:"none",is_following:false,is_verified:true,posts:posts.slice(0,1)}));
 if(path==="/api/users/"+ownerId+"/follow"&&(method==="POST"||method==="DELETE"))return route.fulfill(json({is_following:method==="POST",followers_count:13,following_count:7}));
  if(path==="/api/users/"+ownerId+"/friend-request"&&method==="POST")return route.fulfill(json({status:"outgoing_pending",request_id:"req-qa"}));
 if(path==="/api/users/"+ownerId+"/report"&&method==="POST")return route.fulfill(json({id:"report-qa",status:"pending"},201));
  if(path==="/api/friend-requests"&&method==="GET")return route.fulfill(json([{request_id:"req-qa",id:ownerId,username:"pemilik-lowongan",full_name:"Pemilik Lowongan"}]));
  if(path==="/api/friend-requests/req-qa"&&method==="DELETE")return route.fulfill(json({cancelled:true}));
  if(path==="/api/friend-requests/req-qa/accept"&&method==="POST")return route.fulfill(json({status:"friends"}));
  if(path==="/api/friend-requests/req-qa/decline"&&method==="POST")return route.fulfill(json({status:"declined"}));
  if(path==="/api/users/"+ownerId+"/friend"&&method==="DELETE")return route.fulfill(json({removed:true}));
 if(path==="/api/users/"+ownerId+"/followers"&&method==="GET")return route.fulfill(json([{id:me.id,username:me.username,full_name:me.full_name,avatar_url:null,bio:"QA",is_following:false}]));
 if(path==="/api/users/"+ownerId+"/following"&&method==="GET")return route.fulfill(json([]));
  if(path==="/api/users/"+ownerId+"/friends"&&method==="GET")return route.fulfill(json([{id:me.id,username:me.username,full_name:me.full_name,avatar_url:null,bio:"QA",is_following:false}]));
 if(path==="/api/users/search"&&method==="GET")return route.fulfill(json([{id:ownerId,username:"pemilik-lowongan",full_name:"Pemilik Lowongan",avatar_url:null,bio:"Membuka peluang kerja",skills:["Administrasi"],is_following:false,is_verified:true,friend_status:"none",friend_count:8}]));
 if(path==="/api/users/search-history"&&method==="GET")return route.fulfill(json([]));
 if(path==="/api/users/search-history"&&method==="DELETE")return route.fulfill(json({cleared:true}));
 if(path==="/api/users/"+ownerId+"/conversation"&&method==="POST")return route.fulfill(json({id:conversationId},201));
 if(path==="/api/profile"&&method==="GET")return route.fulfill(json({...me,email:"qa@example.test",phone:null,bio:"Profil QA",city:"Jakarta",province:"DKI Jakarta",education_level:"",education_detail:"",skills:["Komunikasi"],experience_summary:"",avatar_url:null,preferred_language:"id",public_city:false,public_bio:false,public_skills:false,public_experience:false,public_education:false,public_posts:false,followers_count:4,following_count:2,friend_count:3,incoming_friend_requests_count:1}));
 if(path==="/api/verification/me"&&method==="GET")return route.fulfill(json({is_verified:false,status:null}));
 if(path==="/api/verification-requests"&&method==="POST")return route.fulfill(json({status:"pending",verification_type:"personal"},201));
 if(path==="/api/profile/posts"&&method==="GET")return route.fulfill(json([{id:"66666666-6666-4666-8666-666666666666",post_type:"info",category:null,city:null,body:"Postingan milik QA",status:"published",created_at:new Date().toISOString()}]));
 if(path==="/api/feed/posts/66666666-6666-4666-8666-666666666666"&&method==="PATCH")return route.fulfill(json({id:"66666666-6666-4666-8666-666666666666",body:"Isi postingan diperbarui"}));
 if(path==="/api/feed/posts/66666666-6666-4666-8666-666666666666"&&method==="DELETE")return route.fulfill(json({removed:true}));
 if(path==="/api/orders"&&method==="GET")return route.fulfill(json([]));
 if(path==="/api/notifications"&&method==="GET")return route.fulfill(json([]));
 if(path==="/api/me"&&method==="GET")return route.fulfill(json(me));
 return route.fulfill(json([]));
});
try{
 let response;for(let n=0;n<30;n++){try{response=await page.goto(base+"/feed",{waitUntil:"domcontentloaded",timeout:20000});if(response&&response.ok()&&["/feed", "/feed/", "/index.html"].includes(new URL(page.url()).pathname))break}catch{}await page.waitForTimeout(1500)}
 assert(response&&response.ok()&&["/feed", "/feed/", "/index.html"].includes(new URL(page.url()).pathname),"Preview Beranda tidak dapat dibuka langsung; periksa redirect Pages dan sesi.");
 await page.locator("#feedList .post-card").first().waitFor({state:"visible",timeout:20000});
 const gallery=page.locator('.post-card[data-post-id="11111111-1111-4111-8111-111111111111"] .post-gallery');
 assert(await gallery.locator(".post-gallery-item").count()===4,"Galeri harus menampilkan maksimal empat tile awal.");
 assert(await gallery.locator(".post-gallery-more").textContent()==="+2","Galeri harus menunjukkan jumlah foto tersembunyi.");
 await gallery.locator(".post-gallery-item").nth(3).click();
 assert(await page.locator("#postGalleryViewer").evaluate(el=>el.open),"Ketukan foto harus membuka penampil galeri.");
 assert(await page.locator(".gallery-viewer-count").textContent()==="4 / 6","Penampil harus mempertahankan seluruh enam foto, termasuk yang tersembunyi.");
 await page.locator(".gallery-viewer-next").click();
 assert(await page.locator(".gallery-viewer-count").textContent()==="5 / 6","Navigasi galeri harus dapat membuka foto berikutnya.");
 await page.locator(".gallery-viewer-close").click();
 await page.locator("#openCreatePost").click();
 await page.locator('[data-select-create="info"]').click();
 assert(await page.locator("#createDialog").evaluate(el=>el.open),"Dialog buat postingan harus terbuka.");
 assert(await page.locator("#postMedia").getAttribute("multiple")!==null,"Pemilih lampiran harus mendukung beberapa foto.");
 await page.locator("#postMedia").setInputFiles([
  {name:"foto-1.png",mimeType:"image/png",buffer:Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/S5cAAAAASUVORK5CYII=","base64")},
  {name:"foto-2.png",mimeType:"image/png",buffer:Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/S5cAAAAASUVORK5CYII=","base64")}
 ]);
 assert(await page.locator("#postMediaPreview .post-media-preview-item").count()===2,"Dua foto yang dipilih harus tampil sebagai pratinjau.");
 await page.locator("#postMedia").setInputFiles([{name:"foto-3.png",mimeType:"image/png",buffer:Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/S5cAAAAASUVORK5CYII=","base64")}]);
 assert(await page.locator("#postMediaPreview .post-media-preview-item").count()===3,"Memilih foto pada sesi berikutnya harus menambahkan, bukan mengganti, foto sebelumnya.");
 assert((await page.locator("#postMediaCount").textContent()).includes("3 dari 10"),"Penghitung lampiran harus menunjukkan jumlah gabungan.");
 await page.locator("#postMediaPreview [data-remove-post-media]").first().click();
 assert(await page.locator("#postMediaPreview .post-media-preview-item").count()===2,"Foto yang dihapus harus hilang tanpa menghapus lampiran lainnya.");
 await page.locator('[data-close="createDialog"]').click();
 assert(!(await page.locator("#createDialog").evaluate(el=>el.open)),"Tombol tutup dialog postingan harus berfungsi.");
 const firstComments=page.locator('.post-comments[data-comments-for="11111111-1111-4111-8111-111111111111"]');
 await page.waitForFunction(()=>document.querySelectorAll('.post-comments[data-comments-for="11111111-1111-4111-8111-111111111111"] .post-comment').length===5);
 assert(await firstComments.locator(".post-comment").count()===5,"Feed harus membatasi komentar awal menjadi lima.");
 assert((await firstComments.locator(".comment-author").first().getAttribute("href"))?.includes("public-profile.html?id="),"Nama pemberi komentar harus membuka profil publik.");
 await firstComments.locator("[data-show-all-comments]").click();
 await page.waitForFunction(()=>document.querySelectorAll('.post-comments[data-comments-for="11111111-1111-4111-8111-111111111111"] .post-comment').length===7);
 assert(await firstComments.locator(".post-comment").count()===7,"Tombol lihat semua harus menampilkan seluruh komentar.");
 await firstComments.locator("[data-hide-comments]").click();
 await page.waitForFunction(()=>document.querySelectorAll('.post-comments[data-comments-for="11111111-1111-4111-8111-111111111111"] .post-comment').length===5);
 await firstComments.locator("textarea[name=body]").fill("Komentar dari pengujian");
 await firstComments.locator("button[type=submit]").click();
 assert(calls.some(x=>x.path.endsWith("/comments")&&x.method==="POST"),"Form komentar inline tidak mengirim komentar.");
 assert(await page.locator("#feedList .post-card").count()===4,"Feed tidak menampilkan empat jenis postingan.");
 await page.locator("#feedList [data-follow-owner]").first().click();
 assert(calls.some(x=>x.path==="/api/users/"+ownerId+"/follow"&&x.method==="POST"),"Follow dari feed tidak terpanggil.");
 await page.locator("#feedList [data-save-post]").first().click();
 assert(calls.some(x=>x.path.startsWith("/api/feed/posts/")&&x.path.endsWith("/save")&&x.method==="POST"),"Simpan postingan dari feed tidak terpanggil.");
 await page.locator("#feedList [data-report-post]").first().click();
 await page.locator("#postReportDialog").waitFor({state:"visible"});
 await page.locator("#postReportForm select[name=reason]").selectOption("spam");
 await page.locator("#postReportForm textarea[name=details]").fill("Uji laporan postingan.");
 await page.locator("#postReportForm [type=submit]").click();
 await page.waitForFunction(()=>document.querySelector("#postReportStatus")?.textContent.includes("berhasil dikirim"));
 assert(calls.some(x=>x.path.startsWith("/api/feed/posts/")&&x.path.endsWith("/report")&&x.method==="POST"),"Laporan postingan tidak terpanggil.");
 const nav=await page.locator(".bottom-nav").innerText();assert(["Beranda","Jelajahi","Pesan","Profil"].every(x=>nav.includes(x)),"Navigasi utama tidak sesuai.");
 for(const item of [{v:"job",n:1},{v:"service",n:1},{v:"skill",n:1},{v:"",n:4}]){await page.locator('[data-feed-filter="'+item.v+'"]').click();await page.waitForFunction(n=>document.querySelectorAll("#feedList .post-card").length===n,item.n)}
 console.log("PASS feed: Semua, Lowongan, Jasa, Keahlian dan empat jenis postingan.");
 await page.locator("#openCreatePost").click();
 await page.locator('[data-select-create="info"]').click();
 assert(await page.locator("#cityLabel").isHidden(),"Post informasi tidak boleh meminta kota.");
 assert(await page.locator("#wageLabel").isHidden(),"Post informasi tidak boleh meminta upah.");
 await page.locator("#postBody").fill("Berbagi tips mencari pekerjaan.");
 await page.locator("#saveDraftButton").click();
 await page.waitForFunction(()=>document.querySelector("#postDraftSelect option[value=\"draft-qa\"]"));
 assert(calls.some(x=>x.path==="/api/feed/drafts"&&x.method==="POST"),"Simpan draf tidak terpanggil.");
 await page.locator("#loadDraftButton").click();
 await page.locator("#createForm [type=submit]").click();
 await page.waitForFunction(()=>document.querySelector("#createDialog")&&!document.querySelector("#createDialog").open);
 const infoCall=calls.find(x=>x.path==="/api/feed/posts"&&x.method==="POST");
 assert(infoCall&&JSON.parse(infoCall.body).post_type==="info","Post informasi tidak dikirim sebagai tipe info.");
 console.log("PASS komposer informasi tanpa upah/lokasi.");
 await page.goto(base+"/explore.html",{waitUntil:"domcontentloaded"});
 assert(await page.locator(".social-header a[href=\"./profile.html\"]").count()===0,"Tautan Profil di kanan atas Jelajahi harus dihapus.");
 assert(!(await page.locator("body").innerText()).includes("Masukkan nama atau username untuk mulai mencari"),"Helper copy pencarian lama harus dihapus.");
 await page.locator("#userSearch").fill("Pemilik");
 await page.locator("#userSearchForm button").click();
 await page.locator("[data-follow-user]").waitFor({state:"visible"});
 const exploreProfileNavigation=page.waitForURL(url=>(url.pathname.endsWith("/public-profile")||url.pathname.endsWith("/public-profile.html")),{waitUntil:"commit",timeout:15000});
 await page.locator('[data-open-user="'+ownerId+'"]').first().click({noWaitAfter:true});
 await exploreProfileNavigation;
 const visited=await page.evaluate(()=>JSON.parse(localStorage.getItem("km_explore_profile_history_v1")||"[]"));
 assert(visited.length===1&&visited[0].id===ownerId,"Profil yang dibuka harus tersimpan di riwayat Jelajahi.");
 await page.goto(base+"/explore.html",{waitUntil:"domcontentloaded"});
 assert(await page.locator(".explore-history-profile").count()===1,"Riwayat profil harus tampil langsung di bawah judul Jelajahi.");
 assert((await page.locator(".explore-history-profile").first().innerText()).includes("Pemilik Lowongan"),"Riwayat harus menampilkan nama profil.");
 await page.locator("#userSearch").fill("Pemilik");
 await page.locator("#userSearchForm button").click();
 await page.locator("[data-follow-user]").waitFor({state:"visible"});
 await page.locator("[data-follow-user]").click();
 assert(calls.some(x=>x.path==="/api/users/"+ownerId+"/follow"&&x.method==="POST"),"Follow dari Jelajahi tidak terpanggil.");
 await page.locator("[data-friend-user]").click();
 assert(calls.some(x=>x.path==="/api/users/"+ownerId+"/friend-request"&&x.method==="POST"),"Permintaan teman dari Jelajahi tidak terpanggil.");
 console.log("PASS Jelajahi: mengikuti dan pertemanan terpisah.");
 await page.goto(base+"/public-profile.html?id="+ownerId,{waitUntil:"domcontentloaded"});
 await page.locator("#followUser").waitFor({state:"visible"});
 assert((await page.locator(".verified-badge").innerText()).includes("Terverifikasi"),"Lencana akun terverifikasi tidak tampil pada profil publik.");
 const stats=await page.locator(".public-stats").innerText();assert(stats.includes("12")&&stats.includes("7"),"Jumlah pengikut/mengikuti tidak tampil.");
 await page.locator("#followUser").click();
 await page.locator("#friendAction").click();
 assert(calls.some(x=>x.path==="/api/users/"+ownerId+"/friend-request"&&x.method==="POST"),"Tambah Teman dari profil publik tidak terpanggil.");
 assert(await page.locator("#blockUser").count()===1&&await page.locator("#reportUser").count()===1,"Aksi blokir/laporkan tidak tampil pada profil publik.");
 await page.locator("#reportUser").click();
 await page.locator("#reportForm select[name=reason]").selectOption("spam");
 await page.locator("#reportForm textarea[name=details]").fill("Uji laporan otomatis.");
 await page.locator("#reportForm [type=submit]").click();
 await page.waitForFunction(()=>document.querySelector("#reportStatus")?.textContent.includes("Laporan berhasil dikirim untuk ditinjau admin."));
 const reportStatusText=await page.locator("#reportStatus").innerText();
 const reportCalls=calls.filter(x=>x.path==="/api/users/"+ownerId+"/report"&&x.method==="POST");
 console.log("REPORT_FLOW_DIAGNOSTIC",JSON.stringify({status:reportStatusText,requests:reportCalls.length,dialogOpen:await page.locator("#reportDialog").evaluate(el=>el.open)}));
 assert(reportCalls.length===1,"Satu klik laporkan harus menghasilkan tepat satu permintaan. Ditemukan: "+reportCalls.length+"; status: "+reportStatusText);
 await page.locator("#reportDialog").waitFor({state:"hidden"});
 await page.locator("#blockUser").click();
 assert(calls.some(x=>x.path==="/api/users/"+ownerId+"/block"&&x.method==="POST"),"Blokir pengguna tidak terpanggil.");
 await page.waitForURL("**/explore",{waitUntil:"domcontentloaded"});
 await page.waitForLoadState("domcontentloaded");
 console.log("PASS profil publik menampilkan jaringan, pertemanan, blokir, dan laporkan.");
 await page.goto(base+"/connections.html?id="+ownerId+"&type=friends",{waitUntil:"domcontentloaded"});
 await page.locator("#connectionsList .user-card").waitFor({state:"visible"});
 assert((await page.locator("#connectionsTitle").innerText()).includes("Teman"),"Daftar teman tidak terbuka.");
 await page.goto(base+"/friend-requests.html?type=outgoing",{waitUntil:"domcontentloaded"});
 await page.locator("[data-cancel]").waitFor({state:"visible"});
 await page.locator("[data-cancel]").click();
 await page.waitForTimeout(150);
 assert(calls.some(x=>x.path==="/api/friend-requests/req-qa"&&x.method==="DELETE"),"Pembatalan permintaan teman tidak terpanggil.");
 await page.goto(base+"/friend-requests.html?type=incoming",{waitUntil:"domcontentloaded"});
 await page.locator("[data-accept]").waitFor({state:"visible"});
 console.log("FRIEND_ACCEPT_BEFORE",JSON.stringify({button:await page.locator("[data-accept]").getAttribute("data-accept"),text:await page.locator("[data-accept]").textContent(),url:page.url(),errors:[...errors]}));
 await page.locator("[data-accept]").click();
 await page.waitForTimeout(150);
 console.log("FRIEND_ACCEPT_AFTER",JSON.stringify({calls:calls.filter(x=>x.path.includes("/api/friend-requests")),errors:[...errors],url:page.url()}));
 assert(calls.some(x=>x.path==="/api/friend-requests/req-qa/accept"&&x.method==="POST"),"Penerimaan permintaan teman tidak terpanggil.");
 console.log("PASS daftar teman, permintaan masuk/terkirim, terima dan batalkan.");
 await page.goto(base+"/connections.html?id="+ownerId+"&type=followers",{waitUntil:"domcontentloaded"});
 await page.locator("#connectionsList .user-card").waitFor({state:"visible"});
 assert((await page.locator("#backProfile").getAttribute("href")).includes(ownerId),"Tautan kembali kehilangan konteks profil.");
 console.log("PASS daftar pengikut dan tautan kembali ke profil.");
 await page.goto(base+"/chat.html",{waitUntil:"domcontentloaded"});
 await page.locator("[data-open-chat]").first().click();
 await page.locator("#roomProfileLink").waitFor({state:"visible"});
 await page.waitForFunction(id=>document.querySelector("#roomProfileLink")?.getAttribute("href")?.includes(id),ownerId);
 assert((await page.locator("#roomProfileLink").getAttribute("href")).includes(ownerId),"Header chat tidak mengarah ke profil lawan bicara.");
  await page.waitForFunction(()=>document.querySelector("#roomPresence")?.textContent==="Online");
  console.log("PASS status online tampil pada header ruang chat.");
 console.log("PASS profil lawan bicara dapat dibuka dari ruang chat.");
  await page.locator("#messageText").fill("Pesan QA dengan percobaan ulang");
  await page.locator('#messageForm button[type="submit"]').click();
  await page.locator("#retryMessage").waitFor({state:"visible"});
  const chatSendsBeforeRetry=calls.filter(x=>x.path==="/api/conversations/"+conversationId+"/messages"&&x.method==="POST");
  const firstChatPayload=JSON.parse(chatSendsBeforeRetry.at(-1).body||"{}");
  assert(/^[0-9a-f-]{36}$/i.test(firstChatPayload.client_message_id||""),"Pesan chat tidak memiliki ID idempotensi.");
  await Promise.all([page.waitForResponse(response=>response.url().includes("/api/conversations/"+conversationId+"/messages")&&response.request().method()==="POST"&&response.status()===201),page.locator("#retryMessage").click()]);
  await page.locator("#retryMessage").waitFor({state:"hidden"});
  const chatSends=calls.filter(x=>x.path==="/api/conversations/"+conversationId+"/messages"&&x.method==="POST");
  assert(chatSends.length>=2,"Tombol coba kirim lagi tidak mengulangi pesan.");
  assert(JSON.parse(chatSends[0].body||"{}").client_message_id===JSON.parse(chatSends[1].body||"{}").client_message_id,"Percobaan ulang mengirim ID berbeda dan berisiko menggandakan pesan.");
  console.log("PASS chat mempertahankan ID idempotensi saat koneksi gagal dan dicoba ulang.");
 const profileNavigation=await page.goto(base+"/profile.html",{waitUntil:"domcontentloaded"});
 await page.locator("#myFollowers").waitFor({state:"visible"});
 await page.locator("#myFriends").waitFor({state:"visible"});
 await page.locator("#myFollowing").waitFor({state:"visible"});
 assert(await page.locator("#cvFile").count()===0,"Fitur unggah CV khusus masih tampil di Profil.");
 assert(await page.locator("#myFollowers").innerText()==="4","Jumlah pengikut di profil sendiri salah.");
 assert(await page.locator("#myFriends").innerText()==="3","Jumlah teman di profil sendiri salah.");
 await page.locator("[data-edit]").click();
 for(let n=0;n<20&&!calls.some(x=>x.path==="/api/feed/posts/66666666-6666-4666-8666-666666666666"&&x.method==="PATCH");n++)await page.waitForTimeout(50);
 assert(calls.some(x=>x.path==="/api/feed/posts/66666666-6666-4666-8666-666666666666"&&x.method==="PATCH"),"Edit postingan sendiri tidak terpanggil.");
 await page.locator("[data-delete]").click();
 for(let n=0;n<20&&!calls.some(x=>x.path==="/api/feed/posts/66666666-6666-4666-8666-666666666666"&&x.method==="DELETE");n++)await page.waitForTimeout(50);
 assert(calls.some(x=>x.path==="/api/feed/posts/66666666-6666-4666-8666-666666666666"&&x.method==="DELETE"),"Hapus postingan sendiri tidak terpanggil.");
 console.log("PASS profil sosial sendiri menampilkan statistik jaringan, tanpa CV khusus, serta edit/hapus postingan.");
 const settingsNavigation=await page.goto(base+"/account-settings.html",{waitUntil:"domcontentloaded"});
 await page.locator("#profileSocialStats").waitFor({state:"visible"});
 await page.locator("#accountDataPanel").waitFor({state:"visible"});
 await page.locator("#deletionRequestStatus").waitFor({state:"visible"});
 assert(await page.locator("#exportAccountData").count()===1&&await page.locator("#deleteAccountForm").count()===1,"Kontrol ekspor data/penghapusan akun tidak tampil.");
 assert(await page.locator("#verificationForm").count()===1,"Formulir verifikasi harus tersedia di Pengaturan Akun, bukan Profil sosial.");
 assert(await page.locator("#profileFollowersCount").innerText()==="4","Jumlah pengikut di pengaturan akun salah.");
 assert(await page.locator("#profileFriendsCount").innerText()==="3","Jumlah teman di pengaturan akun salah.");
 const friendRequestHint=await page.locator("#friendRequestHint").evaluate(el=>el.textContent||"");
 assert(friendRequestHint.includes("1"),"Jumlah permintaan pertemanan masuk tidak tampil: "+friendRequestHint);
 console.log("PASS pengaturan akun memisahkan verifikasi, privasi, ekspor data, dan penghapusan akun.");
 await page.goto(base+"/saved-posts.html",{waitUntil:"domcontentloaded"});
 await page.locator("#savedPosts").waitFor({state:"visible"});
 assert(calls.some(x=>x.path==="/api/feed/saved"&&x.method==="GET"),"Halaman postingan tersimpan tidak memuat API simpanan.");
 console.log("PASS postingan tersimpan, draf akun, ekspor data dan kontrol penghapusan akun.");
 await page.locator("[data-collection-for]").first().selectOption("88888888-8888-4888-8888-888888888888");
 for(let n=0;n<20&&!calls.some(x=>x.path==="/api/saved-posts/collection"&&x.method==="POST");n++)await page.waitForTimeout(50);
 assert(calls.some(x=>x.path==="/api/saved-posts/collection"&&x.method==="POST"),"Penempatan postingan ke koleksi tidak terpanggil.");
 await page.goto(base+"/enhancements.html",{waitUntil:"domcontentloaded"});
 await page.locator("#notificationPreferences").waitFor({state:"visible"});
 await page.locator('#notificationPreferences button[type="submit"]').click();
 await page.waitForFunction(()=>document.querySelector("#notificationPrefStatus")?.textContent.includes("berhasil"));
 assert(calls.some(x=>x.path==="/api/notification-preferences"&&x.method==="PUT"),"Penyimpanan preferensi notifikasi tidak terpanggil.");
 await page.locator("[data-follow-recommendation]").click();
 assert(calls.some(x=>x.path==="/api/users/"+ownerId+"/follow"&&x.method==="POST"),"Ikuti dari rekomendasi pengguna tidak terpanggil.");
 assert(await page.locator("#securityEventsList").count()===1&&await page.locator("#sessionsList").count()===1,"Pusat keamanan tidak menampilkan bagian sesi dan aktivitas.");
 console.log("PASS koleksi simpanan, preferensi notifikasi, pusat keamanan dan rekomendasi pengguna.");
 for(const width of [320,360,390,768,1024,1440]){await page.setViewportSize({width,height:844});await page.waitForTimeout(80);const size=await page.evaluate(()=>{const w=document.documentElement.clientWidth;return {viewport:w,content:document.documentElement.scrollWidth,offenders:[...document.querySelectorAll("body *")].map(el=>({tag:el.tagName,id:el.id,className:typeof el.className==="string"?el.className:"",left:Math.round(el.getBoundingClientRect().left),right:Math.round(el.getBoundingClientRect().right),width:Math.round(el.getBoundingClientRect().width)})).filter(x=>x.right>w+1||x.left< -1).slice(0,20)}});assert(size.content<=size.viewport+1,"Horizontal overflow at "+width+"px: "+JSON.stringify(size))}
 console.log("PASS responsif 320, 360, 390, 768, 1024, 1440px.");
 assert(errors.length===0,"Browser errors: "+errors.join(" | "));console.log("PASS tanpa browser error.");
}finally{await browser.close()}
