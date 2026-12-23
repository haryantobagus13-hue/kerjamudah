import { chromium } from "playwright";
const base=(process.env.PREVIEW_URL||"https://feat-social-purple-redesign.kerjamudah.pages.dev").replace(/\/$/,"");
const profileResponse=await fetch(base+"/profile.html");const profileHtml=await profileResponse.text();console.log("PROFILE_HTML_DIAGNOSTIC",JSON.stringify({status:profileResponse.status,hasFriendRequestHint:profileHtml.includes('id="friendRequestHint"'),hasFriendRequestShortcut:profileHtml.includes("friend-request-shortcut"),hasProfileStats:profileHtml.includes('id="profileSocialStats"')}));
const adminResponse=await fetch(base+"/admin.html");const adminHtml=await adminResponse.text();
const apiBase="https://kerjamudah-api-test.haryantobagus13.workers.dev";
const browser=await chromium.launch({headless:true});
const page=await browser.newPage({viewport:{width:390,height:844}});
const errors=[],calls=[];
const conversationId="22222222-3333-4444-8555-666666666666";
const ownerId="aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const me={id:"99999999-9999-4999-8999-999999999999",full_name:"QA Social",username:"qa-social",role:"member"};
const posts=[
{id:"11111111-1111-4111-8111-111111111111",owner_id:ownerId,post_kind:"job",post_type:"LOWONGAN",category:"offline",city:"Jakarta",address:"Jl. Contoh",body:"Lowongan kerja QA",wage_amount_idr:4500000,wage_negotiable:false,skill_name:null,media_url:null,media_type:null,created_at:new Date().toISOString(),full_name:"Pemilik Lowongan",username:"pemilik-lowongan",avatar_url:null,like_count:2,comment_count:1,is_following:false},
{id:"22222222-2222-4222-8222-222222222222",owner_id:"bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",post_kind:"service",post_type:"JASA",category:"online",city:"Bandung",address:"",body:"Menawarkan jasa desain",wage_amount_idr:null,wage_negotiable:true,skill_name:null,media_url:null,media_type:null,created_at:new Date().toISOString(),full_name:"Penyedia Jasa",username:"jasa-qa",avatar_url:null,like_count:0,comment_count:0,is_following:false},
{id:"33333333-3333-4333-8333-333333333333",owner_id:"cccccccc-cccc-4ccc-8ccc-cccccccccccc",post_kind:"skill",post_type:"KEAHLIAN",category:null,city:null,address:null,body:"Saya ahli memperbaiki komputer",wage_amount_idr:null,wage_negotiable:false,skill_name:"Teknisi komputer",media_url:null,media_type:null,created_at:new Date().toISOString(),full_name:"Teknisi QA",username:"teknisi-qa",avatar_url:null,like_count:0,comment_count:0,is_following:false},
{id:"44444444-4444-4444-8444-444444444444",owner_id:"dddddddd-dddd-4ddd-8ddd-dddddddddddd",post_kind:"info",post_type:"INFORMASI",category:null,city:null,address:null,body:"Tips mencari pekerjaan",wage_amount_idr:null,wage_negotiable:false,skill_name:null,media_url:null,media_type:null,created_at:new Date().toISOString(),full_name:"Komunitas QA",username:"komunitas-qa",avatar_url:null,like_count:0,comment_count:0,is_following:false}
];
function assert(ok,msg){if(!ok)throw new Error(msg)}
assert(profileResponse.ok&&profileHtml.includes('id="verificationForm"'),"Formulir verifikasi akun tidak tampil di Profil.");
assert(adminResponse.ok&&adminHtml.includes('id="adminVerifications"'),"Antrean verifikasi akun tidak tampil di panel admin.");
function json(data,status=200){return {status,contentType:"application/json",headers:{"access-control-allow-origin":base,"access-control-allow-headers":"authorization,content-type","access-control-allow-methods":"GET,POST,PUT,PATCH,DELETE,OPTIONS"},body:JSON.stringify({ok:true,data})}}
function feedRows(url){const p=new URL(url).searchParams;let rows=[...posts];if(p.get("post_type"))rows=rows.filter(x=>x.post_kind===p.get("post_type"));if(p.get("type"))rows=rows.filter(x=>x.category===p.get("type")||(p.get("type")==="skill"&&x.post_kind==="skill"));if(p.get("city"))rows=rows.filter(x=>(x.city||"").toLowerCase().includes(p.get("city").toLowerCase()));return rows}
page.on("pageerror",e=>errors.push(e.message));
page.on("dialog",async dialog=>{if(dialog.type()==="prompt")await dialog.accept(dialog.message().includes("angka")?"1":"Keterangan uji otomatis");else await dialog.accept();});
page.on("console",m=>{if(m.type()==="error")errors.push(m.text())});
await page.addInitScript(user=>{const payload=btoa(JSON.stringify({exp:Math.floor(Date.now()/1000)+86400}));localStorage.setItem("km_token","header."+payload+".signature");localStorage.setItem("km_user",JSON.stringify(user))},me);
await page.route(apiBase+"/**",async route=>{
 const req=route.request(),url=new URL(req.url()),path=url.pathname,method=req.method();
 if(method==="OPTIONS")return route.fulfill({status:204,headers:{"access-control-allow-origin":base,"access-control-allow-headers":"authorization,content-type","access-control-allow-methods":"GET,POST,PUT,PATCH,DELETE,OPTIONS"}});
 calls.push({path,method,body:req.postData()});
 if(path==="/api/feed"&&method==="GET")return route.fulfill(json(feedRows(url)));
 if(path==="/api/feed/posts"&&method==="POST")return route.fulfill(json({id:"55555555-5555-4555-8555-555555555555",...JSON.parse(req.postData()||"{}")},201));
 if(path==="/api/post-notifications"&&method==="GET")return route.fulfill(json([]));
 if(path==="/api/conversations"&&method==="GET")return route.fulfill(json([{id:conversationId,other_user_id:ownerId,other_user_name:"Pemilik Lowongan",username:"pemilik-lowongan",avatar_url:null,last_message:"Halo",last_message_at:new Date().toISOString(),unread_count:0}]));
 if(path==="/api/conversations/"+conversationId+"/messages"&&method==="GET")return route.fulfill(json([]));
 if(path==="/api/conversations/"+conversationId+"/messages"&&method==="POST")return route.fulfill(json({id:"message-1",sender_id:me.id,body:"Hai",message_type:"text",created_at:new Date().toISOString()},201));
 if(path==="/api/users/"+ownerId+"/profile"&&method==="GET")return route.fulfill(json({id:ownerId,username:"pemilik-lowongan",full_name:"Pemilik Lowongan",avatar_url:null,bio:"Membuka peluang kerja",city:"Jakarta",province:"DKI Jakarta",skills:["Administrasi"],experience_summary:"",education_level:null,education_detail:null,public_posts:true,followers_count:12,following_count:7,friend_count:8,friend_status:"none",is_following:false,is_verified:true,posts:posts.slice(0,1)}));
 if(path==="/api/users/"+ownerId+"/follow"&&(method==="POST"||method==="DELETE"))return route.fulfill(json({is_following:method==="POST",followers_count:13,following_count:7}));
  if(path==="/api/users/"+ownerId+"/friend-request"&&method==="POST")return route.fulfill(json({status:"outgoing_pending",request_id:"req-qa"}));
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
 if(path==="/api/profile/posts"&&method==="GET")return route.fulfill(json([{id:"66666666-6666-4666-8666-666666666666",post_type:"info",category:null,city:null,body:"Postingan milik QA",status:"published",created_at:new Date().toISOString()}]));
 if(path==="/api/feed/posts/66666666-6666-4666-8666-666666666666"&&method==="PATCH")return route.fulfill(json({id:"66666666-6666-4666-8666-666666666666",body:"Isi postingan diperbarui"}));
 if(path==="/api/feed/posts/66666666-6666-4666-8666-666666666666"&&method==="DELETE")return route.fulfill(json({removed:true}));
 if(path==="/api/orders"&&method==="GET")return route.fulfill(json([]));
 if(path==="/api/notifications"&&method==="GET")return route.fulfill(json([]));
 if(path==="/api/me"&&method==="GET")return route.fulfill(json(me));
 return route.fulfill(json([]));
});
try{
 let response;for(let n=0;n<30;n++){try{response=await page.goto(base+"/",{waitUntil:"domcontentloaded",timeout:20000});if(response&&response.ok())break}catch{}await page.waitForTimeout(1500)}
 assert(response&&response.ok(),"Preview Beranda tidak dapat dibuka.");
 await page.locator("#feedList .post-card").first().waitFor({state:"visible",timeout:20000});
 assert(await page.locator("#feedList .post-card").count()===4,"Feed tidak menampilkan empat jenis postingan.");
 await page.locator("#feedList [data-follow-owner]").first().click();
 assert(calls.some(x=>x.path==="/api/users/"+ownerId+"/follow"&&x.method==="POST"),"Follow dari feed tidak terpanggil.");
 const nav=await page.locator(".bottom-nav").innerText();assert(["Beranda","Jelajahi","Pesan","Profil"].every(x=>nav.includes(x)),"Navigasi utama tidak sesuai.");
 for(const item of [{v:"job",n:1},{v:"service",n:1},{v:"skill",n:1},{v:"",n:4}]){await page.locator('[data-feed-filter="'+item.v+'"]').click();await page.waitForFunction(n=>document.querySelectorAll("#feedList .post-card").length===n,item.n)}
 console.log("PASS feed: Semua, Lowongan, Jasa, Keahlian dan empat jenis postingan.");
 await page.locator('[data-create="info"]').click();
 assert(await page.locator("#cityLabel").isHidden(),"Post informasi tidak boleh meminta kota.");
 assert(await page.locator("#wageLabel").isHidden(),"Post informasi tidak boleh meminta upah.");
 await page.locator("#postBody").fill("Berbagi tips mencari pekerjaan.");
 await page.locator("#createForm [type=submit]").click();
 await page.waitForFunction(()=>document.querySelector("#createDialog")&&!document.querySelector("#createDialog").open);
 const infoCall=calls.find(x=>x.path==="/api/feed/posts"&&x.method==="POST");
 assert(infoCall&&JSON.parse(infoCall.body).post_type==="info","Post informasi tidak dikirim sebagai tipe info.");
 console.log("PASS komposer informasi tanpa upah/lokasi.");
 await page.goto(base+"/explore.html",{waitUntil:"domcontentloaded"});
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
 await page.locator("#reportStatus").getByText("Laporan berhasil dikirim untuk ditinjau admin.").waitFor({state:"visible"});
 assert(calls.some(x=>x.path==="/api/users/"+ownerId+"/report"&&x.method==="POST"),"Laporan pengguna tidak terpanggil.");
 await page.locator("#blockUser").click();
 assert(calls.some(x=>x.path==="/api/users/"+ownerId+"/block"&&x.method==="POST"),"Blokir pengguna tidak terpanggil.");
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
 console.log("PASS profil lawan bicara dapat dibuka dari ruang chat.");
 const profileNavigation=await page.goto(base+"/profile.html",{waitUntil:"domcontentloaded"});
 await page.locator("#profileSocialStats").waitFor({state:"visible"});
 console.log("PROFILE_DOM_DIAGNOSTIC",JSON.stringify({status:profileNavigation?.status(),url:page.url(),hasFriendRequestHint:await page.locator("#friendRequestHint").count(),title:await page.title()}));
 assert(await page.locator("#cvFile").count()===0,"Fitur unggah CV khusus masih tampil di Profil.");
 assert(await page.locator("#profileFollowersCount").innerText()==="4","Jumlah pengikut di profil sendiri salah.");
 assert(await page.locator("#profileFriendsCount").innerText()==="3","Jumlah teman di profil sendiri salah.");
 const friendRequestHint=await page.locator("#friendRequestHint").evaluate(el=>el.textContent||"");
 assert(friendRequestHint.includes("1"),"Jumlah permintaan pertemanan masuk tidak tampil: "+friendRequestHint);
 page.on("dialog",async dialog=>{if(dialog.type()==="prompt")await dialog.accept("Isi postingan diperbarui");else await dialog.accept()});
 await page.locator("[data-edit-post]").click();
 assert(calls.some(x=>x.path==="/api/feed/posts/66666666-6666-4666-8666-666666666666"&&x.method==="PATCH"),"Edit postingan sendiri tidak terpanggil.");
 await page.locator("[data-delete-post]").click();
 assert(calls.some(x=>x.path==="/api/feed/posts/66666666-6666-4666-8666-666666666666"&&x.method==="DELETE"),"Hapus postingan sendiri tidak terpanggil.");
 console.log("PASS profil sendiri menampilkan jaringan, tanpa unggah CV khusus, serta edit/hapus postingan.");
 for(const width of [320,360,390,768,1024,1440]){await page.setViewportSize({width,height:844});await page.waitForTimeout(80);const size=await page.evaluate(()=>{const w=document.documentElement.clientWidth;return {viewport:w,content:document.documentElement.scrollWidth,offenders:[...document.querySelectorAll("body *")].map(el=>({tag:el.tagName,id:el.id,className:typeof el.className==="string"?el.className:"",left:Math.round(el.getBoundingClientRect().left),right:Math.round(el.getBoundingClientRect().right),width:Math.round(el.getBoundingClientRect().width)})).filter(x=>x.right>w+1||x.left< -1).slice(0,20)}});assert(size.content<=size.viewport+1,"Horizontal overflow at "+width+"px: "+JSON.stringify(size))}
 console.log("PASS responsif 320, 360, 390, 768, 1024, 1440px.");
 assert(errors.length===0,"Browser errors: "+errors.join(" | "));console.log("PASS tanpa browser error.");
}finally{await browser.close()}
