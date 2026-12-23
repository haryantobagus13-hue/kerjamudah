const $ = (selector) => document.querySelector(selector);
const form = $("#profileForm");
const statusEl = $("#status");
const saveButton = $("#saveButton");
const avatar = $("#avatarPreview");
const fileInput = $("#avatarFile");
const removeButton = $("#removeAvatar");
const photoStatus = $("#photoStatus");
const useTestApi=location.hostname.includes("feat-social-purple-redesign")||location.hostname==="feat-profile-ui-foundation.kerjamudah.pages.dev"||location.hostname==="feat-beranda-final-rebuild.kerjamudah.pages.dev"||location.hostname==="localhost"||location.protocol==="capacitor:";
const API_BASE=window.KERJAMUDAH_API_BASE||(useTestApi?"https://kerjamudah-api-test.haryantobagus13.workers.dev":"https://kerjamudah-api.haryantobagus13.workers.dev");

let token = localStorage.getItem("km_token") || localStorage.getItem("kerjamudah_token") || "";
window.addEventListener("km:session-updated", () => {
  token = localStorage.getItem("km_token") || localStorage.getItem("kerjamudah_token") || "";
  if (saveButton) saveButton.disabled = !token;
  if (fileInput) fileInput.disabled = !token;
  if (removeButton) removeButton.disabled = !token;
});
let previewUrl = null;
let savedAvatarUrl = null;
let savedAvatar = false;


const orderStatusLabels = {
  requested: "Menunggu konfirmasi",
  accepted: "Diterima penyedia",
  awaiting_payment: "Menunggu pembayaran",
  paid: "Sudah dibayar",
  in_progress: "Sedang dikerjakan",
  submitted: "Menunggu konfirmasi pelanggan",
  completed: "Selesai",
  cancelled: "Dibatalkan",
  disputed: "Ada kendala",
  refunded: "Dana dikembalikan"
};
function orderActions(order) {
  const status = String(order.status || "");
  const provider = order.view_as === "as_provider" || Boolean(order.customer_name);
  const actions = provider
    ? ({ requested: [["accepted", "Terima pesanan"], ["cancelled", "Tolak pesanan"]], accepted: [["in_progress", "Mulai kerjakan"], ["cancelled", "Batalkan"]], in_progress: [["submitted", "Tandai selesai dikerjakan"]] }[status] || [])
    : ({ requested: [["cancelled", "Batalkan pesanan"]], submitted: [["completed", "Konfirmasi selesai"], ["disputed", "Laporkan kendala"]] }[status] || []);
  const buttons=actions.map(([next, label]) => '<button type="button" class="order-action" data-order-id="' + escapeHtml(order.id) + '" data-order-status="' + next + '">' + label + '</button>').join("");
  const reviewButton=!provider&&status==="completed"&&!order.review_id?'<button type="button" class="order-action" data-review-order="'+escapeHtml(order.id)+'">Beri ulasan</button>':"";
  const reviewLabel=order.review_id?'<span class="review-given">Ulasan: ★ '+escapeHtml(order.rating||"")+'/5</span>':"";
  const chatButton='<button type="button" class="order-action" data-chat-order="'+escapeHtml(order.id)+'" data-chat-title="'+escapeHtml(order.title_snapshot||"Pesanan")+'">Buka chat</button>';
  return buttons+reviewButton+reviewLabel+chatButton;
}
function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, (char) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  }[char]));
}
function formatOrderDate(value) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "Tanggal tidak tersedia" :
    new Intl.DateTimeFormat("id-ID", { dateStyle: "medium", timeStyle: "short" }).format(date);
}
async function loadOrderHistory() {
  const status = $("#orderHistoryStatus");
  const list = $("#orderHistoryList");
  if (!status || !list) return;
  if (!token) {
    status.textContent = "Masuk untuk melihat riwayat pesanan.";
    list.replaceChildren();
    return;
  }
  status.textContent = "Memuat riwayat pesanan...";
  try {
    const result = await api("/api/orders");
    const orders = result.data;
    if (!Array.isArray(orders)) throw new Error("Format riwayat pesanan tidak sesuai.");
    if (!orders.length) {
      status.textContent = "Belum ada pesanan. Pesanan layanan yang kamu buat atau terima akan muncul di sini.";
      list.replaceChildren();
      return;
    }
    status.textContent = orders.length + " pesanan ditemukan.";
    list.innerHTML = orders.map((order) => {
      const statusKey = String(order.status || "pending").toLowerCase();
      const direction = order.view_as === "as_provider" || order.customer_name ? "Pesanan masuk" : "Pesanan saya";
      const other = order.other_party || order.provider_name || order.customer_name || "Pengguna KerjaMudah";
      return '<article class="order-item"><div class="order-item-top"><span class="order-direction">' +
        escapeHtml(direction) + '</span><span class="order-state">' +
        escapeHtml(orderStatusLabels[statusKey] || statusKey.replaceAll("_", " ")) +
        '</span></div><h3>' + escapeHtml(order.title_snapshot || "Layanan") +
        '</h3><p>' + escapeHtml(other) + ' · ' + escapeHtml(formatOrderDate(order.created_at)) +
        '</p><strong>' + escapeHtml(new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", maximumFractionDigits: 0 }).format(Number(order.amount_idr || 0))) +
        '</strong><div class="order-actions">' + orderActions(order) + '</div></article>';
    }).join("");
    list.querySelectorAll("[data-chat-order]").forEach((button) => {
      button.addEventListener("click", () => openOrderChat(button.dataset.chatOrder, button.dataset.chatTitle));
    });
    list.querySelectorAll("[data-review-order]").forEach((button) => {
      button.addEventListener("click", () => {
        $("#reviewOrderId").value = button.dataset.reviewOrder;
        $("#reviewStatus").textContent = "";
        $("#reviewDialog").showModal();
      });
    });
    list.querySelectorAll("[data-order-status]").forEach((button) => {
      button.addEventListener("click", async () => {
        button.disabled = true;
        status.textContent = "Memperbarui status pesanan...";
        try {
          await api("/api/orders/" + encodeURIComponent(button.dataset.orderId) + "/status", {
            method: "PATCH",
            body: JSON.stringify({ status: button.dataset.orderStatus })
          });
          await loadOrderHistory();
        } catch (error) {
          status.textContent = error.message || "Status pesanan belum dapat diperbarui.";
          button.disabled = false;
        }
      });
    });
  } catch (error) {
    status.textContent = error.message || "Riwayat pesanan belum dapat dimuat.";
    list.replaceChildren();
  }
}

function showMessage(message) {
  if (statusEl) statusEl.textContent = message;
}

function setAvatarImage(url) {
  avatar.style.backgroundImage = url ? "url(" + JSON.stringify(String(url)) + ")" : "";
  avatar.textContent = url ? "" : getInitials(form?.elements.full_name?.value);
}

function getInitials(name) {
  return (name || "KM").trim().split(/\s+/).slice(0, 2)
    .map((part) => part[0] || "").join("").toUpperCase();
}

function clearInvalidSession() {
  if (window.KM_SESSION?.clear) window.KM_SESSION.clear();
  else {
    localStorage.removeItem("km_token");
    localStorage.removeItem("kerjamudah_token");
    localStorage.removeItem("km_user");
  }
  token = "";
  if (saveButton) saveButton.disabled = true;
  if (fileInput) fileInput.disabled = true;
  if (removeButton) removeButton.disabled = true;
  showMessage("Sesi masuk sudah tidak berlaku. Silakan Masuk kembali dengan akun yang sama.");
  if (photoStatus) photoStatus.textContent = "Masuk kembali untuk mengelola foto profil.";
  window.setTimeout(() => {
    const next = encodeURIComponent(location.pathname + location.search + location.hash);
    location.replace("./login.html?next=" + next);
  }, 900);
}

async function readResponse(response) {
  const data = await response.json().catch(() => ({}));
  if (response.status === 401) {
    clearInvalidSession();
    throw new Error("Sesi masuk berakhir atau token tidak cocok. Silakan masuk kembali.");
  }
  if (!response.ok || data.ok === false) {
    throw new Error(data.message || "Permintaan belum berhasil. Silakan coba lagi.");
  }
  return data;
}

async function api(path, options = {}) {
  if (!token) throw new Error("Silakan masuk terlebih dahulu.");
  const headers = {
    authorization: "Bearer " + token,
    ...(options.body ? { "content-type": "application/json" } : {}),
    ...options.headers
  };
  const response = await fetch(API_BASE + path, { ...options, headers });
  return readResponse(response);
}

function fillProfile(data) {
  for (const [key, value] of Object.entries(data || {})) {
    const field = form.elements.namedItem(key);
    if (!field) continue;
    if (field.type === "checkbox") {
      field.checked = value === true;
    } else if (key === "skills") {
      field.value = Array.isArray(value) ? value.join(", ") : "";
    } else if (value !== null && value !== undefined) {
      field.value = value;
    }
  }

  const publicLink=$("#viewPublicProfile");if(publicLink&&data?.id){publicLink.href="./public-profile.html?id="+encodeURIComponent(data.id);publicLink.hidden=false;}
  const friends=$("#profileFriendsCount"),followers=$("#profileFollowersCount"),following=$("#profileFollowingCount"),frl=$("#profileFriendsLink"),fl=$("#profileFollowersLink"),gl=$("#profileFollowingLink"),requestHint=$("#friendRequestHint");if(friends)friends.textContent=Number(data?.friend_count||0).toLocaleString("id-ID");if(followers)followers.textContent=Number(data?.followers_count||0).toLocaleString("id-ID");if(following)following.textContent=Number(data?.following_count||0).toLocaleString("id-ID");if(frl&&data?.id)frl.href="./connections.html?id="+encodeURIComponent(data.id)+"&type=friends";if(fl&&data?.id)fl.href="./connections.html?id="+encodeURIComponent(data.id)+"&type=followers";if(gl&&data?.id)gl.href="./connections.html?id="+encodeURIComponent(data.id)+"&type=following";if(requestHint)requestHint.textContent=Number(data?.incoming_friend_requests_count||0).toLocaleString("id-ID")+" permintaan baru menunggu jawaban.";
  savedAvatarUrl = data?.avatar_url || null;
  savedAvatar = Boolean(savedAvatarUrl);
  setAvatarImage(savedAvatarUrl);
  removeButton.hidden = !savedAvatar;
  photoStatus.textContent = savedAvatar
    ? "Foto profil tersimpan. Foto ini terhubung ke akunmu."
    : "Belum ada foto profil.";
}

async function loadProfile() {
  if (!token) {
    clearInvalidSession();
    return;
  }
  try {
    const result = await api("/api/profile");
    fillProfile(result.data);
    showMessage("Profil berhasil dimuat.");
  } catch (error) {
    showMessage(error.message || "Profil belum dapat dimuat.");
  }
}

form.elements.full_name.addEventListener("input", (event) => {
  if (!savedAvatar && !previewUrl) setAvatarImage(null);
});

async function handleAvatarFile(input) {
  const file = input.files?.[0];
  if (!file) return;

  if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
    showMessage("Pilih foto berformat JPG, PNG, atau WebP.");
    input.value = "";
    return;
  }
  if (file.size > 5 * 1024 * 1024) {
    showMessage("Ukuran foto maksimal 5 MB. Pilih foto yang lebih kecil.");
    fileInput.value = "";
    return;
  }
  if (!token) {
    showMessage("Silakan masuk terlebih dahulu.");
    fileInput.value = "";
    return;
  }

  if (previewUrl) URL.revokeObjectURL(previewUrl);
  previewUrl = URL.createObjectURL(file);
  setAvatarImage(previewUrl);
  photoStatus.textContent = "Foto sedang diunggah...";
  showMessage("Mengunggah foto profil. Jangan tutup halaman dulu.");

  try {
    const uploadOptions={method:"POST",headers:{authorization:"Bearer "+token,"content-type":file.type,"x-upload-id":crypto.randomUUID()},body:file};
    const response=await (window.KM_UPLOAD?window.KM_UPLOAD(API_BASE+"/api/profile/avatar",uploadOptions):fetch(API_BASE+"/api/profile/avatar",uploadOptions));
    const result = await readResponse(response);
    if (!result.data?.avatar_url) {
      throw new Error("Server belum mengembalikan alamat foto yang tersimpan.");
    }

    savedAvatarUrl = result.data.avatar_url;
    savedAvatar = true;
    setAvatarImage(savedAvatarUrl);
    removeButton.hidden = false;
    photoStatus.textContent = "Foto profil berhasil tersimpan di akunmu.";
    showMessage("Foto profil berhasil disimpan.");
    URL.revokeObjectURL(previewUrl);
    previewUrl = null;
  } catch (error) {
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    previewUrl = null;
    setAvatarImage(savedAvatarUrl);
    photoStatus.textContent = savedAvatar
      ? "Upload gagal. Foto profil sebelumnya tetap digunakan."
      : "Foto belum tersimpan. Periksa koneksi dan coba lagi.";
    showMessage(error.message || "Foto belum dapat disimpan.");
  } finally {
    fileInput.value = "";
  }
}
fileInput.addEventListener("change",()=>handleAvatarFile(fileInput));
$("#avatarCameraFile")?.addEventListener("change",()=>handleAvatarFile($("#avatarCameraFile")));
$("#takeAvatarPhoto")?.addEventListener("click",()=>$("#avatarCameraFile")?.click());

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (!token) {
    showMessage("Silakan masuk terlebih dahulu.");
    return;
  }

  const data = Object.fromEntries(new FormData(form));
  data.skills = String(data.skills || "").split(",").map((item) => item.trim()).filter(Boolean);
  for (const key of ["public_city","public_bio","public_skills","public_experience","public_education","public_posts"]) data[key]=form.elements[key]?.checked===true;
  saveButton.disabled = true;
  showMessage("Menyimpan perubahan profil...");

  try {
    await api("/api/profile", {
      method: "PUT",
      body: JSON.stringify(data)
    });
    showMessage("Profil berhasil disimpan.");
  } catch (error) {
    showMessage(error.message || "Profil belum dapat disimpan.");
  } finally {
    if (token) saveButton.disabled = false;
  }
});

removeButton.addEventListener("click", async () => {
  if (!savedAvatar || !token) return;
  if (!window.confirm("Hapus foto profil dari akunmu?")) return;

  removeButton.disabled = true;
  showMessage("Menghapus foto profil...");
  try {
    const response = await fetch(API_BASE + "/api/profile/avatar", {
      method: "DELETE",
      headers: { authorization: "Bearer " + token }
    });
    await readResponse(response);
    savedAvatar = false;
    savedAvatarUrl = null;
    setAvatarImage(null);
    removeButton.hidden = true;
    photoStatus.textContent = "Foto profil sudah dihapus.";
    showMessage("Foto profil berhasil dihapus.");
  } catch (error) {
    showMessage(error.message || "Foto profil belum dapat dihapus.");
  } finally {
    removeButton.disabled = false;
  }
});

loadProfile();
loadMyPosts();
async function refreshChatBadge(){const badge=$("#chatBadge");if(!badge||!token)return;try{const result=await api("/api/conversations"),rows=result.data||[],n=rows.reduce((a,x)=>a+Number(x.unread_count||0),0);badge.hidden=!n;badge.textContent=n>99?"99+":String(n)}catch{}}
refreshChatBadge();setInterval(refreshChatBadge,15000);


async function loadMyPosts(){
  const target=$("#myPostsList");if(!target)return;
  target.innerHTML='<p class="order-muted">Memuat postingan...</p>';
  try{
    const result=await api("/api/profile/posts"),rows=result.data||[];
    target.innerHTML=rows.length?rows.filter(p=>p.status==="published").map(p=>'<article class="order-card"><b>'+escapeHtml(p.skill_name||p.category||p.post_type)+'</b><p>'+escapeHtml(p.body)+'</p><small>'+escapeHtml(new Date(p.created_at).toLocaleString("id-ID"))+'</small><div class="order-actions"><button type="button" data-edit-post="'+escapeHtml(p.id)+'">Edit</button><button type="button" data-delete-post="'+escapeHtml(p.id)+'">Hapus</button></div></article>').join(""):'<p class="order-muted">Kamu belum membuat postingan.</p>';
    target.querySelectorAll("[data-edit-post]").forEach(button=>button.onclick=async()=>{const post=rows.find(p=>p.id===button.dataset.editPost);if(!post)return;const body=prompt("Edit isi postingan:",post.body);if(body===null||!body.trim())return;button.disabled=true;try{await api("/api/feed/posts/"+encodeURIComponent(post.id),{method:"PATCH",body:JSON.stringify({body})});await loadMyPosts()}catch(error){alert(error.message)}finally{button.disabled=false}});
    target.querySelectorAll("[data-delete-post]").forEach(button=>button.onclick=async()=>{if(!confirm("Hapus postingan ini? Postingan tidak lagi tampil di feed."))return;button.disabled=true;try{await api("/api/feed/posts/"+encodeURIComponent(button.dataset.deletePost),{method:"DELETE"});await loadMyPosts()}catch(error){alert(error.message)}finally{button.disabled=false}});
  }catch(error){target.textContent=error.message}
}
$("#refreshMyPosts")?.addEventListener("click",loadMyPosts);
$("#changePasswordForm")?.addEventListener("submit",async event=>{
  event.preventDefault();const form=event.currentTarget,button=form.querySelector('[type="submit"]'),data=Object.fromEntries(new FormData(form));
  button.disabled=true;$("#passwordStatus").textContent="Memproses perubahan kata sandi...";
  try{const result=await api("/api/auth/change-password",{method:"POST",body:JSON.stringify(data)});$("#passwordStatus").textContent=result.message||"Kata sandi berhasil diubah.";form.reset()}
  catch(error){$("#passwordStatus").textContent=error.message||"Kata sandi belum berhasil diubah."}
  finally{button.disabled=false}
});

loadOrderHistory();
loadNotifications();
$("#refreshOrders")?.addEventListener("click", loadOrderHistory);

$("#closeReview")?.addEventListener("click", () => $("#reviewDialog").close());
$("#reviewForm")?.addEventListener("submit", async (event) => {
  event.preventDefault();
  const button=event.currentTarget.querySelector('[type="submit"]');
  const data=new FormData(event.currentTarget);
  button.disabled=true;$("#reviewStatus").textContent="Mengirim ulasan...";
  try{
    await api("/api/orders/"+encodeURIComponent(data.get("order_id"))+"/review",{
      method:"POST",body:JSON.stringify({rating:Number(data.get("rating")),comment:data.get("comment")})
    });
    $("#reviewStatus").textContent="Terima kasih. Ulasan berhasil disimpan.";
    event.currentTarget.reset();
    setTimeout(()=>{$("#reviewDialog").close();loadOrderHistory()},700);
  }catch(error){$("#reviewStatus").textContent=error.message||"Ulasan belum dapat dikirim."}
  finally{button.disabled=false}
});

let activeChatOrder="",chatRefreshTimer=null,chatRefreshBusy=false;
async function loadOrderChat(quiet=false){
  const list=$("#chatMessages");
  if(!activeChatOrder||!list||chatRefreshBusy)return;
  chatRefreshBusy=true;
  const keepAtBottom=list.scrollHeight-list.scrollTop-list.clientHeight<48;
  if(!quiet&&!list.children.length)list.innerHTML='<p class="chat-muted">Memuat percakapan...</p>';
  const requestedOrder=activeChatOrder;
  try{
    const result=await api("/api/orders/"+encodeURIComponent(requestedOrder)+"/messages");
    if(requestedOrder!==activeChatOrder)return;
    const messages=result.data;
    list.innerHTML=messages.length?messages.map(message=>{
      const own=message.sender_id===JSON.parse(localStorage.getItem("km_user")||"{}").id;
      return '<article class="chat-message '+(own?"own":"other")+'"><b>'+escapeHtml(own?"Kamu":message.sender_name||"Pengguna")+'</b><p>'+escapeHtml(message.body)+'</p><small>'+escapeHtml(formatOrderDate(message.created_at))+'</small></article>';
    }).join(""):'<p class="chat-muted">Belum ada pesan. Mulai percakapan dengan menyapa.</p>';
    if(keepAtBottom)list.scrollTop=list.scrollHeight;
    if(!quiet)await loadNotifications();
  }catch(error){if(!quiet||!list.children.length)list.innerHTML='<p class="chat-muted">'+escapeHtml(error.message||"Pesan belum dapat dimuat.")+'</p>'}
  finally{chatRefreshBusy=false}
}
function stopOrderChatRefresh(){
  if(chatRefreshTimer)clearInterval(chatRefreshTimer);
  chatRefreshTimer=null;
}
function openOrderChat(orderId,title){
  stopOrderChatRefresh();
  activeChatOrder=orderId;
  $("#chatOrderId").value=orderId;
  $("#chatTitle").textContent="Chat: "+title;
  $("#chatStatus").textContent="";
  $("#chatMessages").replaceChildren();
  $("#chatDialog").showModal();
  loadOrderChat();
  chatRefreshTimer=setInterval(()=>{if($("#chatDialog")?.open)loadOrderChat(true);else stopOrderChatRefresh()},5000);
}
async function loadNotifications(){
  const status=$("#notificationStatus"),list=$("#notificationList");
  if(!status||!list)return;
  if(!token){status.textContent="Masuk untuk melihat notifikasi.";list.replaceChildren();return}
  status.textContent="Memuat notifikasi...";
  try{
    const result=await api("/api/notifications"),rows=result.data;
    if(!Array.isArray(rows))throw new Error("Format notifikasi tidak sesuai.");
    const unread=rows.filter(item=>!item.read_at).length;
    status.textContent=unread+" notifikasi belum dibaca · "+rows.length+" notifikasi terbaru";
    list.innerHTML=rows.length?rows.map(item=>'<article class="notification-item '+(item.read_at?"read":"unread")+'"><div><b>'+escapeHtml(item.title)+'</b><p>'+escapeHtml(item.body)+'</p><small>'+escapeHtml(formatOrderDate(item.created_at))+'</small></div><div class="notification-actions">'+(!item.read_at?'<button type="button" data-notification-read="'+escapeHtml(item.id)+'">Tandai dibaca</button>':"")+(item.reference_type==="order"&&item.reference_id?'<button type="button" data-notification-chat="'+escapeHtml(item.reference_id)+'" data-notification-id="'+escapeHtml(item.id)+'" data-notification-title="'+escapeHtml(item.title)+'">Buka pesanan</button>':"")+(item.type==="friend_request"||item.type==="friend_accepted"?'<button type="button" data-notification-friends="'+escapeHtml(item.id)+'">Lihat pertemanan</button>':"")+(item.type==="message"&&item.reference_id?'<button type="button" data-notification-direct-chat="'+escapeHtml(item.reference_id)+'" data-notification-id="'+escapeHtml(item.id)+'">Buka pesan</button>':"")+'</div></article>').join(""):'<p class="order-muted">Belum ada notifikasi.</p>';
    list.querySelectorAll("[data-notification-read]").forEach(button=>button.addEventListener("click",async()=>{
      button.disabled=true;
      try{await api("/api/notifications/"+encodeURIComponent(button.dataset.notificationRead)+"/read",{method:"PATCH"});await loadNotifications()}
      catch(error){status.textContent=error.message;button.disabled=false}
    }));
    list.querySelectorAll("[data-notification-friends]").forEach(button=>button.addEventListener("click",async()=>{await api("/api/notifications/"+encodeURIComponent(button.dataset.notificationFriends)+"/read",{method:"PATCH"}).catch(()=>{});location.href="./friend-requests.html?type=incoming"}));
    list.querySelectorAll("[data-notification-direct-chat]").forEach(button=>button.addEventListener("click",async()=>{
      if(button.dataset.notificationId)await api("/api/notifications/"+encodeURIComponent(button.dataset.notificationId)+"/read",{method:"PATCH"}).catch(()=>{});
      location.href="./chat.html?conversation="+encodeURIComponent(button.dataset.notificationDirectChat);
    }));
    list.querySelectorAll("[data-notification-chat]").forEach(button=>button.addEventListener("click",async()=>{
      if(button.dataset.notificationId)await api("/api/notifications/"+encodeURIComponent(button.dataset.notificationId)+"/read",{method:"PATCH"}).catch(()=>{});
      openOrderChat(button.dataset.notificationChat,button.dataset.notificationTitle||"Pesanan");
    }));
  }catch(error){status.textContent=error.message||"Notifikasi belum dapat dimuat.";list.replaceChildren()}
}
$("#closeChat")?.addEventListener("click",()=>$("#chatDialog").close());
$("#chatDialog")?.addEventListener("close",stopOrderChatRefresh);
$("#chatForm")?.addEventListener("submit",async event=>{
  event.preventDefault();
  const button=event.currentTarget.querySelector('[type="submit"]'),data=new FormData(event.currentTarget);
  const message=String(data.get("message")||"").trim();
  if(!message)return;
  button.disabled=true;$("#chatStatus").textContent="Mengirim pesan...";
  try{
    await api("/api/orders/"+encodeURIComponent(activeChatOrder)+"/messages",{method:"POST",body:JSON.stringify({message})});
    $("#chatMessage").value="";$("#chatStatus").textContent="Pesan terkirim.";await loadOrderChat();
  }catch(error){$("#chatStatus").textContent=error.message||"Pesan belum berhasil dikirim."}
  finally{button.disabled=false}
});
$("#refreshNotifications")?.addEventListener("click",loadNotifications);


async function loadVerificationStatus(){
  const state=$("#verificationState"),form=$("#verificationForm"),button=$("#verificationSubmit");
  if(!state||!form)return;
  if(!token){state.textContent="Masuk untuk mengajukan verifikasi.";form.hidden=true;return;}
  try{
    const result=await api("/api/verification/me"),v=result.data||{};
    if(v.is_verified){state.textContent="✓ Akun kamu sudah terverifikasi.";form.hidden=true;return;}
    if(v.status==="pending"){state.textContent="Permohonan verifikasi sedang diperiksa sejak "+formatOrderDate(v.created_at)+".";form.hidden=true;return;}
    if(v.status==="rejected"){state.textContent="Permohonan sebelumnya belum disetujui. "+(v.admin_note||"Kamu dapat mengajukan kembali dengan informasi yang lebih lengkap.");}
    else{state.textContent="Akun belum terverifikasi. Kamu dapat mengajukan pemeriksaan manual.";}
  }catch(e){state.textContent=e.message||"Status verifikasi belum dapat dimuat.";button.disabled=true;}
}
$("#verificationForm")?.addEventListener("submit",async event=>{
  event.preventDefault();
  const form=event.currentTarget,button=$("#verificationSubmit"),data=new FormData(form);
  button.disabled=true;$("#verificationState").textContent="Mengirim permohonan...";
  try{
    await api("/api/verification-requests",{method:"POST",body:JSON.stringify({verification_type:data.get("verification_type"),legal_name:data.get("legal_name"),note:data.get("note")})});
    form.hidden=true;$("#verificationState").textContent="Permohonan berhasil dikirim dan menunggu pemeriksaan admin.";
  }catch(e){$("#verificationState").textContent=e.message||"Permohonan belum berhasil dikirim.";button.disabled=false;}
});

async function loadDeletionRequest(){
 const status=$("#deletionRequestStatus"),cancel=$("#cancelDeletionRequest");if(!status)return;
 if(!token){status.textContent="Masuk untuk mengelola permintaan penghapusan akun.";if(cancel)cancel.hidden=true;return;}
 try{
  const result=await api("/api/account/deletion-request"),request=result.data;
  if(!request){status.textContent="Tidak ada permintaan penghapusan akun yang aktif.";if(cancel)cancel.hidden=true;return;}
  const when=request.scheduled_for?new Date(request.scheduled_for).toLocaleString("id-ID"):"dalam masa tunggu";
  status.textContent="Permintaan berstatus "+request.status+". Jadwal pemrosesan: "+when+". Kamu masih dapat membatalkan selama status menunggu.";
  if(cancel)cancel.hidden=!["pending","approved"].includes(request.status);
 }catch(e){status.textContent=e.message||"Status permintaan belum dapat dimuat."}
}
$("#exportAccountData")?.addEventListener("click",async()=>{
 const button=$("#exportAccountData"),status=$("#accountDataStatus");button.disabled=true;status.textContent="Menyiapkan salinan data...";
 try{
  const result=await api("/api/account/export"),payload=result.data;
  const blob=new Blob([JSON.stringify(payload,null,2)],{type:"application/json"});
  const url=URL.createObjectURL(blob),link=document.createElement("a");
  link.href=url;link.download="kerjamudah-data-"+new Date().toISOString().slice(0,10)+".json";
  document.body.appendChild(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);
  status.textContent="Salinan data berhasil disiapkan. Periksa folder Unduhan perangkatmu.";
 }catch(e){status.textContent=e.message||"Data belum berhasil diekspor."}
 finally{button.disabled=false}
});
$("#deleteAccountForm")?.addEventListener("submit",async event=>{
 event.preventDefault();const form=event.currentTarget,button=$("#requestAccountDeletion"),status=$("#deletionRequestStatus"),data=new FormData(form);
 if(!confirm("Ajukan penghapusan akun dengan masa tunggu 30 hari?"))return;
 button.disabled=true;status.textContent="Mengirim permintaan...";
 try{
  const result=await api("/api/account/deletion-request",{method:"POST",body:JSON.stringify({password:data.get("password"),reason:data.get("reason")})});
  const request=result.data;form.elements.password.value="";
  status.textContent=request?"Permintaan tercatat. Jadwal pemrosesan: "+new Date(request.scheduled_for).toLocaleString("id-ID")+". Kamu dapat membatalkannya selama status menunggu.":"Permintaan belum dapat dibuat.";
  await loadDeletionRequest();
 }catch(e){status.textContent=e.message||"Permintaan belum berhasil dikirim."}
 finally{button.disabled=false}
});
$("#cancelDeletionRequest")?.addEventListener("click",async()=>{
 const button=$("#cancelDeletionRequest");button.disabled=true;
 try{await api("/api/account/deletion-request",{method:"DELETE"});$("#deletionRequestStatus").textContent="Permintaan penghapusan dibatalkan.";await loadDeletionRequest();}
 catch(e){$("#deletionRequestStatus").textContent=e.message||"Permintaan belum berhasil dibatalkan."}
 finally{button.disabled=false}
});
loadDeletionRequest();
loadVerificationStatus();
