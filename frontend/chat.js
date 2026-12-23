const API_BASE = window.KERJAMUDAH_API_BASE || (
  location.hostname.includes("feat-social-purple-redesign") ||
  location.hostname.includes("feat-beranda-final-rebuild") ||
  location.hostname.includes("feat-profile-ui-foundation") ||
  location.hostname === "localhost" || location.protocol === "capacitor:"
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

async function api(path, options = {}) {
  const headers = {
    ...(options.body && !(options.body instanceof Blob) ? { "content-type": "application/json" } : {}),
    ...(options.headers || {}),
    authorization: "Bearer " + token()
  };
  const response = await fetch(API_BASE + path, { ...options, headers });
  const result = await response.json().catch(() => null);
  if (!response.ok || !result?.ok) throw new Error(result?.message || "Permintaan gagal.");
  return result.data;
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
    $("conversationList").innerHTML = rows.length ? rows.map(conversation =>
      '<article class="conversation-card ' + (active === conversation.id ? "active" : "") +
      '" data-open-chat="' + esc(conversation.id) + '"><div class="conversation-avatar">' +
      (conversation.avatar_url
        ? '<img class="conversation-avatar" src="' + esc(conversation.avatar_url) + '" alt="">'
        : esc(initials(conversation.other_user_name))) +
      '</div><div class="conversation-main"><b><a data-profile-link href="./public-profile.html?id=' + encodeURIComponent(conversation.other_user_id) + '">' + esc(conversation.other_user_name) + '</a></b><small>' + esc(conversation.last_message || "Belum ada pesan") +
      '</small></div><span class="conversation-time">' +
      esc(fmt(conversation.last_message_at || conversation.updated_at)) + '</span>' +
      (Number(conversation.unread_count) > 0
        ? '<span class="unread-count">' + esc(conversation.unread_count) + '</span>' : "") +
      '</article>'
    ).join("") : '<div class="social-empty">Belum ada percakapan tersimpan.</div>';

    const unread = rows.reduce((total, conversation) => total + Number(conversation.unread_count || 0), 0);
    $("chatBadge").hidden = !unread;
    $("chatBadge").textContent = unread > 99 ? "99+" : String(unread);
    document.querySelectorAll("[data-profile-link]").forEach(link => link.addEventListener("click", event => event.stopPropagation()));
    document.querySelectorAll("[data-open-chat]").forEach(element => {
      element.onclick = () => openConversation(element.dataset.openChat);
    });
    return rows;
  } catch (error) {
    $("conversationList").innerHTML = '<div class="social-empty">' + esc(error.message) + '</div>';
    return [];
  }
}

async function loadMessages(quiet = false) {
  const conversationId = active;
  if (!conversationId) return;
  try {
    const rows = await api("/api/conversations/" + encodeURIComponent(conversationId) + "/messages");
    if (active !== conversationId) return;
    $("messageList").innerHTML = rows.map(message => {
      let content;
      if (message.message_type === "image") {
        content = '<img src="' + esc(message.media_url) + '" alt="Foto lampiran">';
      } else if (message.message_type === "video") {
        content = '<video controls preload="metadata" src="' + esc(message.media_url) + '"></video>';
      } else if (message.message_type === "file") {
        content = '<a href="' + esc(message.media_url) + '" target="_blank" rel="noopener">📎 ' +
          esc(message.media_file_name || "Buka file") + '</a>';
      } else if (message.message_type === "location") {
        const point = Number(message.location_latitude) + "," + Number(message.location_longitude);
        content = '<a href="https://www.google.com/maps?q=' + encodeURIComponent(point) +
          '" target="_blank" rel="noopener">📍 Lihat lokasi yang dibagikan</a>';
      } else {
        content = esc(message.body);
      }
      return '<div class="message-bubble ' + (message.sender_id === getUserId() ? "mine" : "") +
        '">' + (message.reply_to_body?'<small class="reply-preview">Balasan untuk: '+esc(message.reply_to_body)+'</small>':"") + content + '<time>' + esc(fmt(message.created_at)) + '</time>' + (message.sender_id===getUserId()?'<small class="message-read-status">'+(message.read_at?"✓ Dibaca":"✓ Terkirim")+'</small>':"") + '<button type="button" data-reply-message="' + esc(message.id) + '">Balas</button><button type="button" data-pin-message="' + esc(message.id) + '">☆ Penting</button></div>';
    }).join("") || '<div class="social-empty">Belum ada pesan. Mulai percakapan sekarang.</div>';
    if (!quiet) $("messageList").scrollTop = $("messageList").scrollHeight;
  } catch (error) {
    if (active === conversationId) $("messageStatus").textContent = error.message;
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
async function openConversation(id) {
  active = id;
  $("roomEmpty").hidden = true;
  $("room").hidden = false;
  const rows = await loadConversations($("conversationSearch").value.trim());
  const participant = rows.find(conversation => String(conversation.id) === String(id));
  if (participant) setRoomParticipant(participant);
  else {
    $("roomName").textContent = "Percakapan";
    $("roomUsername").textContent = "";
    $("roomAvatar").textContent = "KM";
  }
  await loadMessages();
  if (refreshTimer) clearInterval(refreshTimer);
  refreshTimer = setInterval(async () => {
    if (!document.hidden && active === id) {
      await loadMessages(true);
      await loadConversations($("conversationSearch").value.trim());
    }
  }, 5000);
}

$("messageForm").addEventListener("submit", async event => {
  event.preventDefault();
  if (!active) return;
  const input = $("messageText");
  const body = input.value.trim();
  if (!body) return;
  const conversationId = active;
  try {
    $("messageStatus").textContent = "Mengirim...";\n    $("retryMessage").hidden = true;
    await api("/api/conversations/" + encodeURIComponent(conversationId) + "/messages", {
      method: "POST",
      body: JSON.stringify({ message_type: "text", body, reply_to_message_id: replyToMessage })
    });
    if (active !== conversationId) return;
    input.value = "";
    replyToMessage = null;
    $("messageStatus").textContent = "";
    await loadMessages();
    await loadConversations($("conversationSearch").value.trim());
  } catch (error) {
    $("messageStatus").textContent = error.message;
  }
});

$("retryMessage").addEventListener("click",()=>$("messageForm").requestSubmit());\n$("messageSearchForm").addEventListener("submit",event=>{event.preventDefault();searchMessages()});
$("showPinnedMessages").addEventListener("click",loadPinnedMessages);
document.addEventListener("click",async event=>{
  const reply=event.target.closest("[data-reply-message]");
  if(reply){replyToMessage=reply.dataset.replyMessage;$("messageStatus").textContent="Membalas pesan. Tulis balasan lalu kirim.";$("messageText").focus();return}
  const button=event.target.closest("[data-pin-message]");
  if(!button||!active)return;
  button.disabled=true;
  try{await api("/api/conversations/"+encodeURIComponent(active)+"/messages/"+encodeURIComponent(button.dataset.pinMessage)+"/pin",{method:"POST",body:"{}"});button.textContent="★ Penting";$("messageStatus").textContent="Pesan ditandai penting."}
  catch(error){$("messageStatus").textContent=error.message}
  finally{button.disabled=false}
});
async function sendChatAttachment(input){
  const file=input.files?.[0],conversationId=active;
  if(!file||!conversationId)return;
  try{
    $("messageStatus").textContent="Mengunggah lampiran...";
    const uploadOptions={method:"POST",headers:{"content-type":file.type,"x-upload-id":crypto.randomUUID(),"authorization":"Bearer "+token()},body:file};
    const uploadResponse=await (window.KM_UPLOAD?window.KM_UPLOAD(API_BASE+"/api/conversations/"+encodeURIComponent(conversationId)+"/media",uploadOptions):fetch(API_BASE+"/api/conversations/"+encodeURIComponent(conversationId)+"/media",uploadOptions));
    const uploadPayload=await uploadResponse.json().catch(()=>null);
    if(!uploadResponse.ok||!uploadPayload?.ok)throw new Error(uploadPayload?.message||"Lampiran gagal diunggah.");
    const upload=uploadPayload.data;
    await api("/api/conversations/"+encodeURIComponent(conversationId)+"/messages",{method:"POST",body:JSON.stringify({message_type:upload.media_type,media_key:upload.media_key,media_mime_type:upload.media_mime_type,media_file_name:file.name||"Foto dari kamera"})});
    if(active===conversationId){$("messageStatus").textContent="Lampiran terkirim.";await loadMessages();await loadConversations($("conversationSearch").value.trim());}
  }catch(error){$("messageStatus").textContent=error.message||"Lampiran belum berhasil dikirim. Pilih file dan coba lagi."}
  finally{input.value="";}
}
$("messageFile").addEventListener("change",()=>sendChatAttachment($("messageFile")));
$("cameraFile")?.addEventListener("change",()=>sendChatAttachment($("cameraFile")));
$("takePhoto")?.addEventListener("click",()=>{if(!active){$("messageStatus").textContent="Pilih percakapan terlebih dahulu.";return}$("cameraFile").click()});

$("shareLocation").onclick = () => {
  const conversationId = active;
  if (!conversationId) return;
  if (!navigator.geolocation) {
    $("messageStatus").textContent = "GPS tidak tersedia.";
    return;
  }
  $("messageStatus").textContent = "Mengambil lokasi satu kali...";
  navigator.geolocation.getCurrentPosition(async position => {
    try {
      await api("/api/conversations/" + encodeURIComponent(conversationId) + "/messages", {
        method: "POST",
        body: JSON.stringify({
          message_type: "location",
          location_latitude: position.coords.latitude,
          location_longitude: position.coords.longitude
        })
      });
      if (active === conversationId) {
        $("messageStatus").textContent = "Lokasi berhasil dibagikan.";
        await loadMessages();
        await loadConversations($("conversationSearch").value.trim());
      }
    } catch (error) {
      $("messageStatus").textContent = error.message;
    }
  }, error => {
    $("messageStatus").textContent = error.code === 1 ? "Izin lokasi ditolak." : "Lokasi tidak dapat diperoleh.";
  }, { enableHighAccuracy: true, timeout: 12000, maximumAge: 0 });
};

$("deleteConversation").onclick = async () => {
  if (!active || !confirm("Hapus percakapan ini dari daftar Pesan kamu? Riwayat pengguna lain tetap tersimpan.")) return;
  const conversationId = active;
  try {
    await api("/api/conversations/" + encodeURIComponent(conversationId), { method: "DELETE" });
    if (active === conversationId) {
      active = null;
      $("room").hidden = true;
      $("roomEmpty").hidden = false;
      if (refreshTimer) clearInterval(refreshTimer);
      refreshTimer = null;
    }
    await loadConversations($("conversationSearch").value.trim());
  } catch (error) {
    $("messageStatus").textContent = error.message;
  }
};

$("conversationSearchForm").addEventListener("submit", event => {
  event.preventDefault();
  loadConversations($("conversationSearch").value.trim());
});
$("conversationSearch").addEventListener("input", () => {
  loadConversations($("conversationSearch").value.trim());
});

loadConversations();
const initialConversation = new URLSearchParams(location.search).get("conversation");
if (initialConversation) openConversation(initialConversation);
if (!token()) window.KM_SESSION?.requireLogin("Masuk untuk menggunakan Pesan KerjaMudah.");
