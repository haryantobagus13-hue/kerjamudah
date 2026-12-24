const API_BASE = window.KERJAMUDAH_API_BASE || (
  (location.hostname !== "kerjamudah.pages.dev" && location.hostname.endsWith(".kerjamudah.pages.dev")) ||
  (location.hostname === "localhost" && location.protocol !== "capacitor:")
    ? "https://kerjamudah-api-test.haryantobagus13.workers.dev"
    : "https://kerjamudah-api.haryantobagus13.workers.dev"
);
const $ = id => document.getElementById(id);
const token = () => localStorage.getItem("km_token") || localStorage.getItem("kerjamudah_token") || "";
const esc = value => String(value ?? "").replace(/[&<>"']/g, char => ({
  "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
}[char]));
let active = null;
let replyToMessage = null;
let refreshTimer = null;
let pendingTextMessage = null;
let pendingAttachment = null;
let pendingLocation = null;
let sendingMessage = false;
let realtimeSocket = null;
let realtimeReconnectTimer = null;
let realtimeAttempts = 0;
let presenceTimer = null;
let conversationRows = [];
let conversationFilter = "all";
let chatVideoObserver=null,chatVideoCandidates=new Map(),activeChatVideo=null,chatVideoFallbackFrame=0,chatVideoFallbackBound=false;

let messagesLoading = false;
let messagesLoadingConversation=null,messagesRequestController=null;
let lastMessageAt = null;
let messageRows = [];

document.addEventListener("visibilitychange",()=>{if(document.hidden)pauseActiveChatVideo();else if(!chatVideoObserver)updateChatVideoFallback();});
window.addEventListener("pagehide",pauseActiveChatVideo);
window.addEventListener("offline", () => {
  const status = $("messageStatus");
  if (status) status.textContent = "Koneksi internet terputus. Pesan yang belum terkirim dapat dicoba ulang saat online.";
});
window.addEventListener("online", () => {
  const status = $("messageStatus");
  if (status && /koneksi internet terputus/i.test(status.textContent)) status.textContent = "Koneksi kembali. Kamu dapat mencoba mengirim pesan lagi.";
});

async function api(path, options = {}) {
  const headers = {
    ...(options.body && !(options.body instanceof Blob) ? { "content-type": "application/json" } : {}),
    ...(options.headers || {}),
    authorization: "Bearer " + token()
  };
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 25000);
  try {
    const response = await fetch(API_BASE + path, { ...options, headers, signal: options.signal || controller.signal });
    const result = await response.json().catch(() => null);
    if (!response.ok || !result?.ok) {
      const error = new Error(result?.message || (response.status === 429 ? "Terlalu banyak permintaan. Coba beberapa saat lagi." : "Permintaan gagal."));
      error.status = response.status;
      throw error;
    }
    return result.data;
  } catch (error) {
    if (error.name === "AbortError" && options.signal?.aborted) throw error;
    if (error.name === "AbortError") throw new Error("Koneksi terlalu lama. Periksa jaringan lalu coba kirim ulang.");
    if (!navigator.onLine || error instanceof TypeError) throw new Error("Koneksi internet terputus. Pesan atau lampiran tetap menunggu untuk dikirim ulang.");
    throw error;
  } finally {
    clearTimeout(timeout);
  }
}

function initials(name) {
  return String(name || "KM").split(/\s+/).slice(0, 2).map(part => part[0]).join("").toUpperCase();
}
function fmt(value) {
  return value ? new Date(value).toLocaleString("id-ID", { dateStyle: "short", timeStyle: "short" }) : "";
}
function getUserId() {
  try { return JSON.parse(localStorage.getItem("km_user") || "{}").id || ""; }
  catch { return ""; }
}
function setRoomParticipant(conversation) {
  $("roomProfileLink").href = "./public-profile.html?id=" + encodeURIComponent(conversation.other_user_id || "");
  $("roomName").textContent = conversation.other_user_name || "Percakapan";
  $("roomUsername").textContent = conversation.username ? "@" + conversation.username : "";
  const avatar = $("roomAvatar");
  if (conversation.avatar_url) {
    avatar.innerHTML = '<img class="conversation-avatar" src="' + esc(conversation.avatar_url) + '" alt="">';
  } else {
    avatar.textContent = initials(conversation.other_user_name);
  }
}

async function loadConversations(query = "") {
  try {
    const rows = await api("/api/conversations" + (query ? "?q=" + encodeURIComponent(query) : ""));
    conversationRows = rows.slice().sort((a,b) => new Date(b.last_message_at || b.updated_at || 0) - new Date(a.last_message_at || a.updated_at || 0));
    const visibleRows = conversationRows.filter(conversation => conversationFilter !== "unread" || Number(conversation.unread_count) > 0);
    $("conversationList").innerHTML = visibleRows.length ? visibleRows.map(conversation =>
      '<article class="conversation-card ' + (active === conversation.id ? "active" : "") +
      '" data-open-chat="' + esc(conversation.id) + '"><div class="conversation-avatar">' +
      (conversation.avatar_url
        ? '<img class="conversation-avatar" src="' + esc(conversation.avatar_url) + '" alt="">'
        : esc(initials(conversation.other_user_name))) +
      '</div><div class="conversation-main"><b>' + esc(conversation.other_user_name) + '</b><small>' + esc(conversation.last_message || "Belum ada pesan") +
      '</small></div><span class="conversation-time">' +
      esc(fmt(conversation.last_message_at || conversation.updated_at)) + '</span>' +
      (Number(conversation.unread_count) > 0
        ? '<span class="unread-count">' + esc(conversation.unread_count) + '</span>' : "") +
      '</article>'
    ).join("") : '<div class="social-empty">Belum ada percakapan tersimpan.</div>';

    const unread = conversationRows.reduce((total, conversation) => total + Number(conversation.unread_count || 0), 0);
    $("chatBadge").hidden = !unread;
    $("chatBadge").textContent = unread > 99 ? "99+" : String(unread);
    
    document.querySelectorAll("[data-open-chat]").forEach(element => {
      element.onclick = () => openConversation(element.dataset.openChat);
    });
    return conversationRows;
  } catch (error) {
    $("conversationList").innerHTML = '<div class="social-empty">' + esc(error.message) + '</div>';
    conversationRows = [];
    return [];
  }
}

function renderMessage(message) {
  let content;
  if (message.message_type === "image") {
    content = '<img src="' + esc(message.media_url) + '" alt="Foto lampiran" loading="lazy" decoding="async">';
  } else if (message.message_type === "video") {
    content = '<video controls preload="none" playsinline data-video-src="' + esc(message.media_url) + '" aria-label="Video lampiran"></video>';
  } else if (message.message_type === "file") {
    content = '<a href="' + esc(message.media_url) + '" target="_blank" rel="noopener">📎 ' + esc(message.media_file_name || "Buka file") + '</a>';
  } else if (message.message_type === "location") {
    const point = Number(message.location_latitude) + "," + Number(message.location_longitude);
    content = '<a href="https://www.google.com/maps?q=' + encodeURIComponent(point) + '" target="_blank" rel="noopener">📍 Lihat lokasi yang dibagikan</a>';
  } else {
    content = esc(message.body);
  }
  return '<div class="message-bubble ' + (message.sender_id === getUserId() ? "mine" : "") + '">' +
    (message.reply_to_body ? '<small class="reply-preview">Balasan untuk: ' + esc(message.reply_to_body) + '</small>' : "") +
    content + '<time>' + esc(fmt(message.created_at)) + '</time>' +
    (message.sender_id === getUserId() ? '<small class="message-read-status">' + (message.read_at ? "✓ Dibaca" : "✓ Terkirim") + '</small>' : "") + '</div>';
}
function loadChatVideo(video){
  if(!video.dataset.loaded){video.src=video.dataset.videoSrc;video.dataset.loaded="true";video.load();}
  video.muted=true;video.defaultMuted=true;
  video.play().then(()=>{delete video.dataset.autoplayBlocked;}).catch(()=>{video.dataset.autoplayBlocked="true";});
}
function pauseActiveChatVideo(){if(activeChatVideo&&!activeChatVideo.paused)activeChatVideo.pause();activeChatVideo=null;}
function activateChatVideo(video){
  if(activeChatVideo!==video){pauseActiveChatVideo();activeChatVideo=video;}
  if(video.paused&&!video.dataset.autoplayBlocked)loadChatVideo(video);
}
function updateChatVideoFallback(){
  chatVideoFallbackFrame=0;const root=$("messageList"),bounds=root?.getBoundingClientRect();
  if(!bounds){pauseActiveChatVideo();return;}
  let best=null,bestRatio=0;
  for(const [video] of chatVideoCandidates){
    if(!video.isConnected){chatVideoCandidates.delete(video);continue;}
    const rect=video.getBoundingClientRect(),area=Math.max(1,rect.width*rect.height);
    const vw=Math.max(0,Math.min(rect.right,bounds.right)-Math.max(rect.left,bounds.left));
    const vh=Math.max(0,Math.min(rect.bottom,bounds.bottom)-Math.max(rect.top,bounds.top));
    const ratio=vw*vh/area;if(ratio>bestRatio){best=video;bestRatio=ratio;}
  }
  if(best&&bestRatio>=0.5)activateChatVideo(best);else pauseActiveChatVideo();
}
function bindChatVideoFallback(){
  if(chatVideoFallbackBound)return;chatVideoFallbackBound=true;
  const schedule=()=>{if(!chatVideoFallbackFrame)chatVideoFallbackFrame=requestAnimationFrame(updateChatVideoFallback);};
  $("messageList")?.addEventListener("scroll",schedule,{passive:true});
  window.addEventListener("resize",schedule,{passive:true});schedule();
}
function bindLazyVideos(root){
  root.querySelectorAll("video[data-video-src]:not([data-lazy-bound])").forEach(video=>{
    video.dataset.lazyBound="true";video.muted=true;video.defaultMuted=true;video.playsInline=true;
    video.addEventListener("play",()=>{
      for(const other of root.querySelectorAll("video[data-video-src]"))if(other!==video&&!other.paused)other.pause();
      activeChatVideo=video;
    });
    video.addEventListener("pause",()=>{if(activeChatVideo===video)activeChatVideo=null;});
    video.addEventListener("ended",()=>{if(activeChatVideo===video)activeChatVideo=null;});
    chatVideoCandidates.set(video,0);
    if(chatVideoObserver)chatVideoObserver.observe(video);
    else if("IntersectionObserver" in window){
      chatVideoObserver=new IntersectionObserver(entries=>{
        for(const entry of entries)chatVideoCandidates.set(entry.target,entry.isIntersecting?entry.intersectionRatio:0);
        let best=null,bestRatio=0;
        for(const [candidate,ratio] of chatVideoCandidates){
          if(!candidate.isConnected){chatVideoCandidates.delete(candidate);continue;}
          if(ratio>bestRatio){best=candidate;bestRatio=ratio;}
        }
        if(best&&bestRatio>=0.5)activateChatVideo(best);else pauseActiveChatVideo();
      },{root:$("messageList"),threshold:[0,0.25,0.5,0.75,1]});
      chatVideoObserver.observe(video);
    }else bindChatVideoFallback();
  });
}
async function loadMessages(quiet = false) {
  const conversationId = active;
  if (!conversationId) return;
  if (messagesLoading && messagesLoadingConversation === conversationId) return;
  if (messagesRequestController) messagesRequestController.abort();
  const controller = new AbortController();
  messagesRequestController = controller;
  messagesLoading = true;
  messagesLoadingConversation = conversationId;
  try {
    const params = new URLSearchParams();
    if (quiet && lastMessageAt) params.set("since", lastMessageAt);
    const suffix = params.toString() ? "?" + params.toString() : "";
    const rows = await api("/api/conversations/" + encodeURIComponent(conversationId) + "/messages" + suffix, {signal: controller.signal});
    if (active !== conversationId || controller.signal.aborted) return;
    const list = $("messageList");
    const nearBottom = list.scrollHeight - list.scrollTop - list.clientHeight < 100;
    if (!quiet || !lastMessageAt) {
      pauseActiveChatVideo();
      chatVideoObserver?.disconnect();
      chatVideoObserver = null;
      chatVideoCandidates.clear();
      messageRows = rows;
      list.innerHTML = rows.map(renderMessage).join("") || '<div class="social-empty">Belum ada pesan. Mulai percakapan sekarang.</div>';
    } else if (rows.length) {
      const known = new Set(messageRows.map(message => String(message.id)));
      const fresh = rows.filter(message => !known.has(String(message.id)));
      if (fresh.length) {
        messageRows.push(...fresh);
        const empty = list.querySelector(".social-empty");
        if (empty) empty.remove();
        list.insertAdjacentHTML("beforeend", fresh.map(renderMessage).join(""));
      }
    }
    if (rows.length) lastMessageAt = rows[rows.length - 1].created_at;
    bindLazyVideos(list);
    if (!quiet || nearBottom) list.scrollTop = list.scrollHeight;
  } catch (error) {
    if (error.name !== "AbortError" && active === conversationId) $("messageStatus").textContent = error.message;
  } finally {
    if (messagesRequestController === controller) {
      messagesLoading = false;
      messagesLoadingConversation = null;
      messagesRequestController = null;
    }
  }
}
async function loadPinnedMessages(){
  if(!active)return;
  try{
    const rows=await api("/api/conversations/"+encodeURIComponent(active)+"/pinned");
    $("messageSearchResults").innerHTML=rows.length?'<p class="social-sub">Pesan penting</p>'+rows.map(m=>'<article class="conversation-card"><div class="conversation-main"><b>'+esc(m.body||"Lampiran")+'</b><small>'+esc(fmt(m.created_at))+'</small></div></article>').join(""):'<p class="social-empty">Belum ada pesan yang ditandai penting.</p>';
  }catch(error){$("messageStatus").textContent=error.message}
}
async function searchMessages(){
  if(!active)return;
  const q=$("messageSearch").value.trim();
  if(q.length<2){$("messageSearchResults").textContent="Masukkan minimal dua karakter.";return}
  try{
    const rows=await api("/api/conversations/"+encodeURIComponent(active)+"/search?q="+encodeURIComponent(q));
    $("messageSearchResults").innerHTML=rows.length?rows.map(m=>'<article class="conversation-card"><div class="conversation-main"><b>'+esc(m.body||"Lampiran")+'</b><small>'+esc(fmt(m.created_at))+'</small></div></article>').join(""):'<p class="social-empty">Pesan tidak ditemukan.</p>';
  }catch(error){$("messageSearchResults").textContent=error.message}
}
function realtimeSocketUrl() {
  return API_BASE.replace(/^https:/i, "wss:").replace(/^http:/i, "ws:").replace(/\/$/, "") + "/api/chat/realtime";
}
function startRealtimeFallback() {
  if (refreshTimer || document.hidden || realtimeSocket?.readyState === WebSocket.OPEN) return;
  refreshTimer = setInterval(() => {
    if (document.hidden || !navigator.onLine || realtimeSocket?.readyState === WebSocket.OPEN) return;
    if (active) loadMessages(true);
    loadConversations();

  }, 30000);
}
function connectChatRealtime() {
  if (!token() || !navigator.onLine) return;
  if (realtimeSocket && [WebSocket.CONNECTING, WebSocket.OPEN].includes(realtimeSocket.readyState)) return;
  if (realtimeReconnectTimer) clearTimeout(realtimeReconnectTimer);
  realtimeReconnectTimer = null;
  let socket;
  try {
    socket = new WebSocket(realtimeSocketUrl(), ["km-chat-v1", "bearer." + token()]);
  } catch {
    startRealtimeFallback();
    scheduleRealtimeReconnect();
    return;
  }
  realtimeSocket = socket;
  socket.addEventListener("open", () => {
    realtimeAttempts = 0;
    if (refreshTimer) clearInterval(refreshTimer);
    refreshTimer = null;
    loadConversations();
    if (active) loadMessages(true);
  });
  socket.addEventListener("message", event => {
    let payload;
    try { payload = JSON.parse(event.data); } catch { return; }
    if (payload?.type !== "message") return;
    if (payload.conversation_id && String(payload.conversation_id) === String(active)) loadMessages(true);
    loadConversations();

  });
  socket.addEventListener("close", () => {
    if (realtimeSocket === socket) realtimeSocket = null;
    startRealtimeFallback();
    scheduleRealtimeReconnect();
  });
  socket.addEventListener("error", () => {
    try { socket.close(); } catch {}
  });
}
function scheduleRealtimeReconnect() {
  if (realtimeReconnectTimer || document.hidden || !navigator.onLine || !token()) return;
  const delay = Math.min(30000, 1000 * (2 ** Math.min(realtimeAttempts, 5)));
  realtimeAttempts += 1;
  realtimeReconnectTimer = setTimeout(() => {
    realtimeReconnectTimer = null;
    connectChatRealtime();
  }, delay);
}
async function refreshRoomPresence(conversationId = active) {
  if (!conversationId || document.hidden || !navigator.onLine) return;
  const conversation = conversationRows.find(row => String(row.id) === String(conversationId));
  const target = conversation?.other_user_id;
  const label = $("roomPresence");
  if (!target || !label) return;
  try {
    const result = await api("/api/chat/presence/" + encodeURIComponent(target));
    if (String(active) !== String(conversationId)) return;
    label.textContent = result.online ? "Online" : "Offline";
    label.classList.toggle("online", result.online === true);
  } catch {
    if (String(active) === String(conversationId)) {
      label.textContent = "Status tidak tersedia";
      label.classList.remove("online");
    }
  }
}
async function openConversation(id) {
  pauseActiveChatVideo();
  active = id;
  document.querySelector(".messenger-layout")?.classList.add("chat-open");
  $("roomEmpty").hidden = true;
  $("room").hidden = false;
  const rows = await loadConversations();
  const participant = rows.find(conversation => String(conversation.id) === String(id));
  $("roomPresence").textContent = "Memeriksa...";
  $("roomPresence").classList.remove("online");
  if (participant) setRoomParticipant(participant);
  else {
    $("roomName").textContent = "Percakapan";
    $("roomUsername").textContent = "";
    $("roomAvatar").textContent = "KM";
  }
  messageRows = [];
  lastMessageAt = null;
  await loadMessages();
  if (presenceTimer) clearInterval(presenceTimer);
  refreshRoomPresence(id);
  presenceTimer = setInterval(() => refreshRoomPresence(id), 60000);
  if (refreshTimer) clearInterval(refreshTimer);
  refreshTimer = null;
  connectChatRealtime();
  startRealtimeFallback();
}

async function sendPendingTextMessage() {
  if (sendingMessage || !pendingTextMessage) return;
  const pending = pendingTextMessage;
  sendingMessage = true;
  const submit = $("messageForm").querySelector('button[type="submit"]');
  if (submit) submit.disabled = true;
  $("messageStatus").textContent = "Mengirim...";
  $("retryMessage").hidden = true;
  try {
    await api("/api/conversations/" + encodeURIComponent(pending.conversationId) + "/messages", {
      method: "POST",
      body: JSON.stringify({ message_type: "text", body: pending.body, reply_to_message_id: pending.reply_to_message_id, client_message_id: pending.client_message_id })
    });
    if (pendingTextMessage === pending) pendingTextMessage = null;
    if (active === pending.conversationId) {
      $("messageText").value = "";
      replyToMessage = null;
      $("messageStatus").textContent = "";
      await loadMessages();
      await loadConversations();
    }
  } catch (error) {
    $("messageStatus").textContent = error.message + " Pesan disimpan sementara; tekan Coba kirim lagi.";
    $("retryMessage").hidden = false;
  } finally {
    sendingMessage = false;
    if (submit) submit.disabled = false;
  }
}
$("messageForm").addEventListener("submit", async event => {
  event.preventDefault();
  if (!active || sendingMessage) return;
  const body = $("messageText").value.trim();
  if (!pendingTextMessage) {
    if (!body) return;
    pendingTextMessage = { conversationId: active, body, reply_to_message_id: replyToMessage, client_message_id: crypto.randomUUID() };
  }
  if (pendingTextMessage.conversationId !== active) {
    $("messageStatus").textContent = "Selesaikan pengiriman pesan sebelumnya terlebih dahulu.";
    $("retryMessage").hidden = false;
    return;
  }
  await sendPendingTextMessage();
});
$("retryMessage").addEventListener("click", async () => {
  if (pendingAttachment) return sendChatAttachment(null);
  if (pendingLocation) return sendPendingLocation();
  if (pendingTextMessage) return sendPendingTextMessage();
  $("retryMessage").hidden = true;
});
$("messageSearchForm").addEventListener("submit",event=>{event.preventDefault();searchMessages()});

async function sendChatAttachment(input){
  const selected=input?.files?.[0]||pendingAttachment?.file;
  if(!selected)return;
  if(!pendingAttachment){
    if(!active){$("messageStatus").textContent="Pilih percakapan terlebih dahulu.";return}
    pendingAttachment={file:selected,conversationId:active,uploadId:crypto.randomUUID(),clientMessageId:crypto.randomUUID()};
  }
  const pending=pendingAttachment;
  if(pending.file!==selected&&input?.files?.[0]){$("messageStatus").textContent="Kirim atau batalkan lampiran sebelumnya terlebih dahulu.";return}
  if(sendingMessage)return;
  sendingMessage=true;
  try{
    $("messageStatus").textContent="Mengunggah lampiran...";
    $("retryMessage").hidden=true;
    const uploadOptions={method:"POST",headers:{"content-type":pending.file.type,"x-upload-id":pending.uploadId,"authorization":"Bearer "+token()},body:pending.file};
    const uploadResponse=await (window.KM_UPLOAD?window.KM_UPLOAD(API_BASE+"/api/conversations/"+encodeURIComponent(pending.conversationId)+"/media",uploadOptions):fetch(API_BASE+"/api/conversations/"+encodeURIComponent(pending.conversationId)+"/media",uploadOptions));
    const uploadPayload=await uploadResponse.json().catch(()=>null);
    if(!uploadResponse.ok||!uploadPayload?.ok)throw new Error(uploadPayload?.message||"Lampiran gagal diunggah.");
    const upload=uploadPayload.data;
    await api("/api/conversations/"+encodeURIComponent(pending.conversationId)+"/messages",{method:"POST",body:JSON.stringify({message_type:upload.media_type,media_key:upload.media_key,media_mime_type:upload.media_mime_type,media_file_name:pending.file.name||"Lampiran",client_message_id:pending.clientMessageId})});
    pendingAttachment=null;
    if(active===pending.conversationId){$("messageStatus").textContent="Lampiran terkirim.";await loadMessages();await loadConversations();}
    $("retryMessage").hidden=true;
  }catch(error){
    $("messageStatus").textContent=(error.message||"Lampiran belum berhasil dikirim.")+" Lampiran disimpan sementara; tekan Coba kirim lagi.";
    $("retryMessage").hidden=false;
  }finally{
    sendingMessage=false;
    if(input)input.value="";
  }
}
$("messageFile").addEventListener("change",()=>sendChatAttachment($("messageFile")));
$("cameraFile")?.addEventListener("change",()=>sendChatAttachment($("cameraFile")));
$("takePhoto")?.addEventListener("click",()=>{if(!active){$("messageStatus").textContent="Pilih percakapan terlebih dahulu.";return}$("cameraFile").click()});

async function sendPendingLocation() {
  if(sendingMessage||!pendingLocation)return;
  const pending=pendingLocation;
  sendingMessage=true;
  $("retryMessage").hidden=true;
  $("messageStatus").textContent="Mengirim lokasi...";
  try{
    await api("/api/conversations/"+encodeURIComponent(pending.conversationId)+"/messages",{method:"POST",body:JSON.stringify({message_type:"location",location_latitude:pending.latitude,location_longitude:pending.longitude,client_message_id:pending.clientMessageId})});
    if(pendingLocation===pending)pendingLocation=null;
    if(active===pending.conversationId){$("messageStatus").textContent="Lokasi berhasil dibagikan.";await loadMessages();await loadConversations();}
  }catch(error){$("messageStatus").textContent=error.message+" Lokasi siap dikirim ulang; tekan Coba kirim lagi.";$("retryMessage").hidden=false}
  finally{sendingMessage=false}
}
$("shareLocation").onclick = () => {
  if(!active)return;
  if(!navigator.geolocation){$("messageStatus").textContent="GPS tidak tersedia.";return}
  if(pendingLocation){$("messageStatus").textContent="Kirim ulang lokasi sebelumnya terlebih dahulu.";$("retryMessage").hidden=false;return}
  const conversationId=active;
  $("messageStatus").textContent="Mengambil lokasi satu kali...";
  navigator.geolocation.getCurrentPosition(position=>{
    pendingLocation={conversationId,latitude:position.coords.latitude,longitude:position.coords.longitude,clientMessageId:crypto.randomUUID()};
    sendPendingLocation();
  },error=>{$("messageStatus").textContent=error.code===1?"Izin lokasi ditolak.":"Lokasi tidak dapat diperoleh."},{enableHighAccuracy:true,timeout:12000,maximumAge:0});
};

$("deleteConversation").onclick = async () => {
  if (!active || !confirm("Hapus percakapan ini dari daftar Pesan kamu? Riwayat pengguna lain tetap tersimpan.")) return;
  const conversationId = active;
  try {
    await api("/api/conversations/" + encodeURIComponent(conversationId), { method: "DELETE" });
    if (active === conversationId) {
      active = null;
      document.querySelector(".messenger-layout")?.classList.remove("chat-open");
      $("room").hidden = true;
      $("roomEmpty").hidden = false;
      if (refreshTimer) clearInterval(refreshTimer);
      refreshTimer = null;
    }
    await loadConversations();
  } catch (error) {
    $("messageStatus").textContent = error.message;
  }
};





document.querySelectorAll("[data-chat-filter]").forEach(button=>button.addEventListener("click",()=>{
  conversationFilter=button.dataset.chatFilter;
  document.querySelectorAll("[data-chat-filter]").forEach(item=>item.classList.toggle("active",item===button));
  loadConversations();
}));

const newConversationPanel = $("newConversationPanel");
async function searchPeopleForChat(query) {
  const q = String(query || "").trim();
  if (q.length < 2) {
    $("newConversationResults").innerHTML = '<div class="social-empty">Ketik minimal 2 karakter untuk mencari orang.</div>';
    return;
  }
  $("newConversationResults").innerHTML = '<div class="social-empty">Mencari...</div>';
  try {
    const people = await api("/api/users/search?q=" + encodeURIComponent(q));
    $("newConversationResults").innerHTML = people.length ? people.map(person =>
      '<article class="conversation-card new-chat-person"><div class="conversation-avatar">' +
      (person.avatar_url ? '<img class="conversation-avatar" src="' + esc(person.avatar_url) + '" alt="">' : esc(initials(person.full_name))) +
      '</div><div class="conversation-main"><b>' + esc(person.full_name || "Pengguna") + '</b><small>@' + esc(person.username || "pengguna") + '</small></div>' +
      '<button type="button" data-start-chat="' + esc(person.id) + '">Kirim pesan</button></article>'
    ).join("") : '<div class="social-empty">Pengguna tidak ditemukan.</div>';
    $("newConversationResults").querySelectorAll("[data-start-chat]").forEach(button => {
      button.addEventListener("click", async () => {
        button.disabled = true;
        try {
          const conversation = await api("/api/users/" + encodeURIComponent(button.dataset.startChat) + "/conversation", {method:"POST", body:"{}"});
          newConversationPanel.hidden = true;
          $("newConversationSearch").value = "";
          await loadConversations();
          await openConversation(conversation.id);
        } catch (error) {
          $("messageStatus").textContent = error.message;
          button.disabled = false;
        }
      });
    });
  } catch (error) {
    $("newConversationResults").innerHTML = '<div class="social-empty">' + esc(error.message) + '</div>';
  }
}
$("newConversationForm").addEventListener("submit", event => {
  event.preventDefault();
  searchPeopleForChat($("newConversationSearch").value);
});
let newPeopleSearchTimer;
$("newConversationSearch").addEventListener("input", () => {
  clearTimeout(newPeopleSearchTimer);
  newPeopleSearchTimer = setTimeout(() => searchPeopleForChat($("newConversationSearch").value), 300);
});

document.getElementById("backToChats")?.addEventListener("click", () => {
  document.querySelector(".messenger-layout")?.classList.remove("chat-open");
  if (presenceTimer) clearInterval(presenceTimer);
  presenceTimer = null;
});
loadConversations();

connectChatRealtime();
startRealtimeFallback();
window.addEventListener("online", connectChatRealtime);
document.addEventListener("visibilitychange", () => {
  if (document.hidden) {
    if (refreshTimer) clearInterval(refreshTimer);
    refreshTimer = null;
    if (realtimeReconnectTimer) clearTimeout(realtimeReconnectTimer);
    realtimeReconnectTimer = null;
  } else {
    if (active) { loadMessages(true); refreshRoomPresence(active); }
    connectChatRealtime();
    if (!realtimeSocket || realtimeSocket.readyState !== WebSocket.OPEN) startRealtimeFallback();
    loadConversations();

  }
});
const initialConversation = new URLSearchParams(location.search).get("conversation");
if (initialConversation) openConversation(initialConversation);
// Login enforcement is centralized in session.js to prevent duplicate prompts.
