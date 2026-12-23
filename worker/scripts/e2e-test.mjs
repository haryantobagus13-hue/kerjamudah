const base = (process.env.API_BASE || "https://kerjamudah-api-test.haryantobagus13.workers.dev").replace(/\/$/, "");
const runId = crypto.randomUUID();
const password = "KM-Test-" + crypto.randomUUID() + "-A9!";
const employerEmail = `qa-employer-${runId}@example.com`;
const applicantEmail = `qa-applicant-${runId}@example.com`;
const outsiderEmail = `qa-outsider-${runId}@example.com`;
const checks = [];

async function call(path, { method = "GET", token, body, expected = 200 } = {}) {
  const headers = {};
  if (token) headers.authorization = "Bearer " + token;
  if (body !== undefined) headers["content-type"] = "application/json";
  const response = await fetch(base + path, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
    signal: AbortSignal.timeout(15000)
  });
  const data = await response.json().catch(() => null);
  if (response.status !== expected) {
    throw new Error(`${method} ${path}: expected HTTP ${expected}, received ${response.status}; ${data?.message || "no API message"}`);
  }
  if (expected >= 200 && expected < 300 && data?.ok !== true) {
    throw new Error(`${method} ${path}: API did not return ok=true`);
  }
  return { response, data };
}
function pass(label) {
  checks.push(label);
  console.log("PASS " + label);
}

const categories = await call("/api/job-categories");
const category = categories.data.data.find((item) => item.slug !== "lainnya") || categories.data.data[0];
if (!category) throw new Error("No active job category is available.");
pass("active job categories are readable");

const employer = await call("/api/auth/register", {
  method: "POST", expected: 201,
  body: { full_name: "QA Employer", email: employerEmail, password, phone: "080000000001" }
});
const applicant = await call("/api/auth/register", {
  method: "POST", expected: 201,
  body: { full_name: "QA Applicant", email: applicantEmail, password, phone: "080000000002" }
});
const employerToken = employer.data.data.token;
const applicantToken = applicant.data.data.token;
if (!employerToken || !applicantToken) throw new Error("Registration did not return authentication tokens.");
pass("two isolated QA accounts can register");
const outsider = await call("/api/auth/register", {
  method: "POST", expected: 201,
  body: { full_name: "QA Outsider", email: outsiderEmail, password, phone: "080000000003" }
});
const outsiderToken = outsider.data.data.token;
if (!outsiderToken) throw new Error("Third QA account did not receive an authentication token.");


const passwordLogin = await call("/api/auth/login", {
  method: "POST",
  body: { email: applicantEmail, password }
});
const loginToken = passwordLogin.data.data.token;
const loginRefreshToken = passwordLogin.data.data.refresh_token;
if (!loginToken || !loginRefreshToken || passwordLogin.data.data.user?.email !== applicantEmail) {
  throw new Error("Password login did not return the expected user, access token and refresh token.");
}
const restoredIdentity = await call("/api/me", { token: loginToken });
if (restoredIdentity.data.data.email !== applicantEmail) throw new Error("Password-login token could not restore the authenticated identity.");
const accessPayload = JSON.parse(Buffer.from(loginToken.split(".")[1], "base64url").toString("utf8"));
if (accessPayload.exp < Math.floor(Date.now() / 1000) + 14 * 60 || accessPayload.exp > Math.floor(Date.now() / 1000) + 16 * 60) {
  throw new Error("Access token does not have the expected short-lived 15-minute lifetime.");
}
const refreshedSession = await call("/api/auth/refresh", { method: "POST", body: { refresh_token: loginRefreshToken } });
const refreshedToken = refreshedSession.data.data.token;
const rotatedRefreshToken = refreshedSession.data.data.refresh_token;
if (!refreshedToken || !rotatedRefreshToken || rotatedRefreshToken === loginRefreshToken) throw new Error("Refresh token was not rotated.");
const refreshedIdentity = await call("/api/me", { token: refreshedToken });
if (refreshedIdentity.data.data.email !== applicantEmail) throw new Error("Refreshed session did not preserve account identity.");
await call("/api/auth/refresh", { method: "POST", body: { refresh_token: loginRefreshToken }, expected: 401 });
pass("short-lived access token refreshes through a rotated persistent credential; previous refresh token is rejected");

const logoutTest = await call("/api/auth/login", { method: "POST", body: { email: applicantEmail, password } });
await call("/api/auth/logout", { method: "POST", body: { refresh_token: logoutTest.data.data.refresh_token } });
await call("/api/me", { token: logoutTest.data.data.token, expected: 401 });
await call("/api/auth/refresh", { method: "POST", body: { refresh_token: logoutTest.data.data.refresh_token }, expected: 401 });
pass("explicit logout revokes the device session and prevents further refresh");
await call("/api/auth/login", {
  method: "POST", expected: 401,
  body: { email: applicantEmail, password: password + "-wrong" }
});
await call("/api/auth/login", {
  method: "POST",
  body: { email: applicantEmail, password }
});
for (let attempt = 0; attempt < 7; attempt++) {
  await call("/api/auth/login", {
    method: "POST", expected: 401,
    body: { email: applicantEmail, password: password + "-wrong-" + attempt }
  });
}
await call("/api/auth/login", {
  method: "POST", expected: 429,
  body: { email: applicantEmail, password }
});
pass("password login creates a working session, rejects incorrect passwords, resets the account/IP pair counter after success, and rate-limits repeated failures");

const allowedOrigin = "https://feat-beranda-final-rebuild.kerjamudah.pages.dev";
const allowedPreflight = await fetch(base + "/api/profile/avatar", {
  method: "OPTIONS",
  headers: {
    origin: allowedOrigin,
    "access-control-request-method": "POST",
    "access-control-request-headers": "authorization,content-type"
  },
  signal: AbortSignal.timeout(15000)
});
if (allowedPreflight.status !== 204 ||
    allowedPreflight.headers.get("access-control-allow-origin") !== allowedOrigin ||
    !(allowedPreflight.headers.get("access-control-allow-methods") || "").includes("POST") ||
    !(allowedPreflight.headers.get("access-control-allow-headers") || "").includes("authorization")) {
  throw new Error("Allowed browser CORS preflight did not return the expected headers.");
}
const androidOrigin = "https://localhost";
const androidPreflight = await fetch(base + "/api/profile/avatar", {
  method: "OPTIONS",
  headers: {
    origin: androidOrigin,
    "access-control-request-method": "POST",
    "access-control-request-headers": "authorization,content-type"
  },
  signal: AbortSignal.timeout(15000)
});
if (androidPreflight.status !== 204 ||
    androidPreflight.headers.get("access-control-allow-origin") !== androidOrigin) {
  throw new Error("Capacitor Android localhost origin is not allowed by CORS.");
}
const deniedOrigin = await fetch(base + "/api/profile/avatar", {
  method: "OPTIONS",
  headers: { origin: "https://not-allowed.example" },
  signal: AbortSignal.timeout(15000)
});
if (deniedOrigin.status !== 403) {
  throw new Error("Unapproved browser origin was not rejected by CORS.");
}
pass("browser and Capacitor Android CORS preflights allow approved origins and reject unknown origins");

await call("/api/auth/register", {
  method: "POST", expected: 409,
  body: { full_name: "QA Employer", email: employerEmail, password, phone: "" }
});
pass("duplicate registration is rejected");

const me = await call("/api/me", { token: applicantToken });
if (me.data.data.email !== applicantEmail) throw new Error("Authenticated identity did not match applicant.");

const kmPublicProfileOwnerId = employer.data.data.user.id;
await call("/api/profile", {
  method: "PUT", token: employerToken,
  body: {
    full_name: "QA Employer",
    phone: "080000000001",
    bio: "Bio publik sementara untuk pengujian privasi.",
    city: "Jakarta",
    province: "DKI Jakarta",
    education_level: "SMA / Sederajat",
    education_detail: "",
    skills: ["Komunikasi", "Administrasi"],
    experience_summary: "Pengalaman QA sementara.",
    preferred_language: "id",
    public_city: false,
    public_bio: false,
    public_skills: false,
    public_experience: false,
    public_education: false,
    public_posts: false
  }
});
const kmPublicProfilePrivateResponse = await call("/api/users/" + kmPublicProfileOwnerId + "/profile", { token: applicantToken });
if (kmPublicProfilePrivateResponse.data.data.bio !== null ||
    kmPublicProfilePrivateResponse.data.data.city !== null ||
    kmPublicProfilePrivateResponse.data.data.skills.length !== 0 ||
    kmPublicProfilePrivateResponse.data.data.experience_summary !== null ||
    kmPublicProfilePrivateResponse.data.data.education_level !== null ||
    Object.hasOwn(kmPublicProfilePrivateResponse.data.data, "email") ||
    Object.hasOwn(kmPublicProfilePrivateResponse.data.data, "phone")) {
  throw new Error("Public profile exposed a private field or did not apply private visibility defaults.");
}
await call("/api/profile", {
  method: "PUT", token: employerToken,
  body: {
    full_name: "QA Employer",
    phone: "080000000001",
    bio: "Bio publik sementara untuk pengujian privasi.",
    city: "Jakarta",
    province: "DKI Jakarta",
    education_level: "SMA / Sederajat",
    education_detail: "",
    skills: ["Komunikasi", "Administrasi"],
    experience_summary: "Pengalaman QA sementara.",
    preferred_language: "id",
    public_city: true,
    public_bio: true,
    public_skills: true,
    public_experience: true,
    public_education: true,
    public_posts: false
  }
});
const kmPublicProfileOptInResponse = await call("/api/users/" + kmPublicProfileOwnerId + "/profile", { token: applicantToken });
const kmPublicProfileOptInData = kmPublicProfileOptInResponse.data.data;
if (kmPublicProfileOptInData.bio !== "Bio publik sementara untuk pengujian privasi." ||
    kmPublicProfileOptInData.city !== "Jakarta" || kmPublicProfileOptInData.province !== "DKI Jakarta" ||
    !kmPublicProfileOptInData.skills.includes("Komunikasi") ||
    kmPublicProfileOptInData.experience_summary !== "Pengalaman QA sementara." ||
    kmPublicProfileOptInData.education_level !== "SMA / Sederajat" ||
    Object.hasOwn(kmPublicProfileOptInData, "email") || Object.hasOwn(kmPublicProfileOptInData, "phone")) {
  throw new Error("Public profile did not expose only the fields explicitly enabled by its owner.");
}
await call("/api/profile", {
  method: "PUT", token: employerToken,
  body: {
    full_name: "QA Employer",
    phone: "080000000001",
    bio: "",
    city: "",
    province: "",
    education_level: "",
    education_detail: "",
    skills: [],
    experience_summary: "",
    preferred_language: "id",
    public_city: false,
    public_bio: false,
    public_skills: false,
    public_experience: false,
    public_education: false,
    public_posts: false
  }
});
pass("public profile SQL, owner-controlled visibility defaults, opt-in fields, and private contact data are enforced");
await call("/api/me", { expected: 401 });
pass("authentication and protected identity endpoint work");
const notificationsBeforeNewPosts = await call("/api/post-notifications", { token: applicantToken });
if (notificationsBeforeNewPosts.data.data.length) throw new Error("Posts published before account registration were shown as new notifications.");


const jobFeedPost = await call("/api/feed/posts", {
  method: "POST", token: employerToken, expected: 201,
  body: { post_type: "job", category: "offline", city: "Jakarta", address: "Jl. QA Beranda No. 1, Jakarta", body: "QA lowongan offline feed.", wage_amount_idr: 4500000 }
});
const serviceFeedPost = await call("/api/feed/posts", {
  method: "POST", token: applicantToken, expected: 201,
  body: { post_type: "service", category: "online", city: "Bandung", body: "QA jasa online feed.", wage_negotiable: true }
});
const onlineJobPost = await call("/api/feed/posts", {
  method: "POST", token: employerToken, expected: 201,
  body: { post_type: "job", category: "online", city: "Jakarta", body: "QA lowongan online.", wage_amount_idr: 3000000 }
});
const offlineServicePost = await call("/api/feed/posts", {
  method: "POST", token: applicantToken, expected: 201,
  body: { post_type: "service", category: "offline", city: "Jakarta", body: "QA jasa offline.", wage_amount_idr: 50000 }
});
const skillFeedPost = await call("/api/feed/posts", {
  method: "POST", token: applicantToken, expected: 201,
  body: { post_type: "skill", skill_name: "Editor video", body: "QA keahlian editor video." }
});
const missingCity = await call("/api/feed/posts", {
  method: "POST", token: employerToken, expected: 400,
  body: { post_type: "job", category: "offline", body: "Kota wajib ada.", wage_amount_idr: 100000 }
});
const missingWage = await call("/api/feed/posts", {
  method: "POST", token: employerToken, expected: 400,
  body: { post_type: "job", category: "offline", city: "Jakarta", body: "Upah wajib ada." }
});
const missingSkill = await call("/api/feed/posts", {
  method: "POST", token: applicantToken, expected: 400,
  body: { post_type: "skill", body: "Keahlian wajib ada." }
});
const offlineFeed = await call("/api/feed?type=offline", {});
if (!offlineFeed.data.data.some(p => p.id === jobFeedPost.data.data.id && p.post_type === "OFFLINE" && p.address === "Jl. QA Beranda No. 1, Jakarta")) throw new Error("Offline feed post or its editable address was not listed.");
const onlineFeed = await call("/api/feed?type=online", {});
if (!onlineFeed.data.data.some(p => p.id === serviceFeedPost.data.data.id && p.post_type === "ONLINE")) throw new Error("Online feed post was not listed.");
const offlineJobsOnly = await call("/api/feed?type=offline&post_type=job", {});
if (!offlineJobsOnly.data.data.some(p => p.id === jobFeedPost.data.data.id) || offlineJobsOnly.data.data.some(p => p.id === offlineServicePost.data.data.id)) throw new Error("Cari Kerja Offline returned a non-job post or missed an offline job.");
const onlineServicesOnly = await call("/api/feed?type=online&post_type=service", {});
if (!onlineServicesOnly.data.data.some(p => p.id === serviceFeedPost.data.data.id) || onlineServicesOnly.data.data.some(p => p.id === onlineJobPost.data.data.id)) throw new Error("Cari Jasa Online returned a non-service post or missed an online service.");
const onlineJobFeed = await call("/api/feed?post=" + onlineJobPost.data.data.id, {});
if (!onlineJobFeed.data.data.some(p => p.id === onlineJobPost.data.data.id && p.post_type === "ONLINE" && p.post_kind === "job")) throw new Error("Feed label or post action kind did not preserve the selected category.");
const skillFeed = await call("/api/feed?type=skill", {});
if (!skillFeed.data.data.some(p => p.id === skillFeedPost.data.data.id && p.post_type === "KEAHLIAN")) throw new Error("Skill feed post was not listed.");
const cityFeed = await call("/api/feed?city=Jakarta", {});
if (!cityFeed.data.data.some(p => p.id === jobFeedPost.data.data.id)) throw new Error("City filter did not return the matching post.");
pass("Beranda feed publishes and filters offline, online and skill posts; city, wage and skill validation are enforced");

const likeOne = await call("/api/feed/posts/" + jobFeedPost.data.data.id + "/like", { method: "POST", token: applicantToken });
if (likeOne.data.data.liked !== true || likeOne.data.data.like_count !== 1) throw new Error("First like did not create one like.");
const likeTwo = await call("/api/feed/posts/" + jobFeedPost.data.data.id + "/like", { method: "POST", token: applicantToken });
if (likeTwo.data.data.liked !== false || likeTwo.data.data.like_count !== 0) throw new Error("Second like did not toggle the like off.");
const comment = await call("/api/feed/posts/" + jobFeedPost.data.data.id + "/comments", {
  method: "POST", token: applicantToken, expected: 201, body: { body: "QA komentar feed." }
});
const comments = await call("/api/feed/posts/" + jobFeedPost.data.data.id + "/comments");
if (!comments.data.data.some(x => x.id === comment.data.data.id && x.body === "QA komentar feed.")) throw new Error("Feed comment was not readable.");
await call("/api/feed/posts/" + jobFeedPost.data.data.id + "/comments", {
  method: "POST", token: applicantToken, expected: 400, body: { body: " " }
});
pass("feed likes toggle correctly and comments are stored, readable and validated");

const ordersBeforeDirectChat = await call("/api/orders", { token: employerToken });
const orderIdsBeforeDirectChat = new Set(ordersBeforeDirectChat.data.data.map(x => x.id));
const conversation = await call("/api/feed/posts/" + jobFeedPost.data.data.id + "/conversation", {
  method: "POST", token: applicantToken, expected: 201, body: {}
});
const conversationId = conversation.data.data.id;
const directMessage = await call("/api/conversations/" + conversationId + "/messages", {
  method: "POST", token: applicantToken, expected: 201, body: { body: "QA direct chat message." }
});
if (directMessage.data.data.body !== "QA direct chat message.") throw new Error("Direct chat message was not stored.");
const ownerMessages = await call("/api/conversations/" + conversationId + "/messages", { token: employerToken });
if (!ownerMessages.data.data.some(x => x.body === "QA direct chat message.")) throw new Error("Post owner could not read direct chat.");
await call("/api/conversations/" + conversationId + "/messages", { token: applicantToken });
await call("/api/conversations/" + conversationId + "/messages", {
  method: "POST", token: employerToken, expected: 201, body: { body: "QA owner reply." }
});
const conversations = await call("/api/conversations", { token: applicantToken });
if (!conversations.data.data.some(x => x.id === conversationId)) throw new Error("Direct conversation missing from message list.");
await call("/api/conversations/" + conversationId + "/messages", { token: outsiderToken, expected: 404 });
const ordersAfterDirectChat = await call("/api/orders", { token: employerToken });
if (ordersAfterDirectChat.data.data.some(x => !orderIdsBeforeDirectChat.has(x.id))) throw new Error("Opening a Beranda post chat unexpectedly created a service order.");
const postNotifications = await call("/api/post-notifications", { token: applicantToken });
if (!postNotifications.data.data.some(x => x.post_id === jobFeedPost.data.data.id)) throw new Error("New post did not notify the other QA account.");
const postNotification = postNotifications.data.data.find(x => x.post_id === jobFeedPost.data.data.id);
await call("/api/post-notifications/" + postNotification.post_id + "/read", { method: "PATCH", token: applicantToken });
const readNotifications = await call("/api/post-notifications", { token: applicantToken });
if (!readNotifications.data.data.find(x => x.post_id === jobFeedPost.data.data.id)?.read_at) throw new Error("Post notification read state did not persist.");
pass("post owner chat opens without creating an order or formal application, messages are private to participants, and new-post notifications are separate");
const discoveredUsers = await call("/api/users/search?q=QA%20Applicant", { token: employerToken });
const applicantUserId = applicant.data.data.user.id;
const discoveredApplicant = discoveredUsers.data.data.find(x => x.id === applicantUserId);
if (!discoveredApplicant) throw new Error("Jelajahi did not find the matching user.");
const searchHistory = await call("/api/users/search-history", { token: employerToken });
if (!searchHistory.data.data.some(x => x.query === "QA Applicant")) throw new Error("User search history was not saved.");
const employerPrivateProfile = await call("/api/users/" + discoveredApplicant.id + "/profile", { token: employerToken });
if (employerPrivateProfile.data.data.bio || employerPrivateProfile.data.data.skills.length || employerPrivateProfile.data.data.experience_summary) {
  throw new Error("Profile details were public without the owner's opt-in.");
}
const chatSearch = await call("/api/conversations?q=QA%20Applicant", { token: employerToken });
if (!chatSearch.data.data.some(x => x.id === conversationId)) throw new Error("Pesan conversation search did not find the correct chat.");
const chatPng = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/x7sAAAAASUVORK5CYII=", "base64");
const chatUploadResponse = await fetch(base + "/api/conversations/" + conversationId + "/media", {
  method: "POST", headers: { authorization: "Bearer " + applicantToken, "content-type": "image/png" }, body: chatPng
});
const chatUpload = await chatUploadResponse.json().catch(() => null);
if (chatUploadResponse.status !== 201 || !chatUpload?.data?.media_key) throw new Error("Direct chat image upload failed: " + (chatUpload?.message || chatUploadResponse.status));
await call("/api/conversations/" + conversationId + "/messages", { method: "POST", token: applicantToken, expected: 201,
  body: { message_type: "image", media_key: chatUpload.data.media_key, media_mime_type: chatUpload.data.media_mime_type, media_file_name: "qa.png" } });
await call("/api/conversations/" + conversationId + "/messages", { method: "POST", token: employerToken, expected: 201,
  body: { message_type: "location", location_latitude: -6.2, location_longitude: 106.8 } });
const richMessages = await call("/api/conversations/" + conversationId + "/messages", { token: applicantToken });
if (!richMessages.data.data.some(x => x.message_type === "image" && x.media_url) || !richMessages.data.data.some(x => x.message_type === "location" && x.location_latitude === -6.2)) {
  throw new Error("Rich chat did not return secure media and one-time GPS message.");
}
await call("/api/conversations/" + conversationId, { method: "DELETE", token: applicantToken });
const applicantChatListAfterDelete = await call("/api/conversations", { token: applicantToken });
const employerChatListAfterDelete = await call("/api/conversations", { token: employerToken });
if (applicantChatListAfterDelete.data.data.some(x => x.id === conversationId) || !employerChatListAfterDelete.data.data.some(x => x.id === conversationId)) {
  throw new Error("Deleting a conversation did not hide it only for the requesting user.");
}
const reopenedConversation = await call("/api/users/" + discoveredApplicant.id + "/conversation", { method: "POST", token: employerToken, expected: 201, body: {} });
if (reopenedConversation.data.data.id !== conversationId) throw new Error("Jelajahi and Beranda did not reuse the same direct conversation.");
pass("Jelajahi search/history, public-profile privacy defaults, Pesan search, unread-capable rich chat media/GPS, and per-user chat deletion are verified");


const feedPng = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/x7sAAAAASUVORK5CYII=", "base64");
const feedMediaUpload = await fetch(base + "/api/feed/media", {
  method: "POST", headers: { authorization: "Bearer " + applicantToken, "content-type": "image/png" },
  body: feedPng, signal: AbortSignal.timeout(15000)
});
const feedMediaResult = await feedMediaUpload.json().catch(() => null);
if (feedMediaUpload.status !== 201 || feedMediaResult?.ok !== true || !feedMediaResult.data?.media_key?.startsWith("feed-media/")) {
  throw new Error("Beranda photo upload failed: " + (feedMediaResult?.message || feedMediaUpload.status));
}
const mediaPost = await call("/api/feed/posts", {
  method: "POST", token: applicantToken, expected: 201,
  body: { post_type: "skill", skill_name: "Desain grafis", body: "QA posting dengan foto.", media_key: feedMediaResult.data.media_key, media_type: "image" }
});
const mediaFeed = await call("/api/feed?type=skill");
const mediaPostView = mediaFeed.data.data.find(p => p.id === mediaPost.data.data.id);
if (!mediaPostView?.media_url || mediaPostView.media_type !== "image") throw new Error("Feed did not return a signed photo URL.");
const feedMediaDownload = await fetch(mediaPostView.media_url, { signal: AbortSignal.timeout(15000) });
if (!feedMediaDownload.ok || !(feedMediaDownload.headers.get("content-type") || "").includes("image/png")) throw new Error("Feed photo signed URL did not return PNG.");
const crossAccountMediaDelete = await fetch(base + "/api/feed/media", {
  method: "DELETE", headers: { authorization: "Bearer " + employerToken, "content-type": "application/json" },
  body: JSON.stringify({ media_key: feedMediaResult.data.media_key })
});
if (crossAccountMediaDelete.status !== 403) throw new Error("Another user could delete the feed photo.");
pass("optional Beranda photo upload validates image bytes, stores privately, returns signed media and enforces ownership");


await call("/api/profile", {
  method: "PUT", token: applicantToken,
  body: {
    full_name: "QA Applicant Updated", phone: "080000000002",
    bio: "Profil pengujian KerjaMudah.", city: "Jakarta",
    province: "DKI Jakarta", education_level: "Tidak sekolah",
    education_detail: "", skills: ["Komunikasi", "Administrasi"],
    experience_summary: "Pengalaman pengujian aplikasi.", preferred_language: "id"
  }
});
const profile = await call("/api/profile", { token: applicantToken });
if (profile.data.data.education_level !== "Tidak sekolah" || profile.data.data.city !== "Jakarta") {
  throw new Error("Profile update did not persist the expected education and location.");
}
const secondSessionProfile = await call("/api/profile", { token: loginToken });
if (secondSessionProfile.data.data.education_level !== "Tidak sekolah" ||
    secondSessionProfile.data.data.city !== "Jakarta" ||
    secondSessionProfile.data.data.full_name !== "QA Applicant Updated") {
  throw new Error("Profile changes were not visible from an independent login session.");
}
pass("profile update persists and synchronizes across independent login sessions");

const unauthAvatar = await fetch(base + "/api/profile/avatar", {
  method: "POST", headers: { "content-type": "image/png" },
  body: Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/x7sAAAAASUVORK5CYII=", "base64")
});
if (unauthAvatar.status !== 401) throw new Error("Unauthenticated avatar upload was not rejected.");
const invalidAvatar = await fetch(base + "/api/profile/avatar", {
  method: "POST",
  headers: { authorization: "Bearer " + applicantToken, "content-type": "text/plain" },
  body: "not an image"
});
if (invalidAvatar.status !== 400) throw new Error("Unsupported avatar content type was not rejected.");
const pngBytes = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/x7sAAAAASUVORK5CYII=", "base64");
const avatarUploadResponse = await fetch(base + "/api/profile/avatar", {
  method: "POST",
  headers: { authorization: "Bearer " + applicantToken, "content-type": "image/png" },
  body: pngBytes,
  signal: AbortSignal.timeout(15000)
});
const avatarUpload = await avatarUploadResponse.json().catch(() => null);
if (avatarUploadResponse.status !== 200 || avatarUpload?.ok !== true || !avatarUpload.data?.avatar_url) {
  throw new Error("Valid avatar upload failed: " + (avatarUpload?.message || avatarUploadResponse.status));
}
const avatarUrl = avatarUpload.data.avatar_url;
const avatarDownload = await fetch(avatarUrl, { signal: AbortSignal.timeout(15000) });
if (!avatarDownload.ok || !(avatarDownload.headers.get("content-type") || "").includes("image/png")) {
  throw new Error("Signed avatar URL did not return a PNG image.");
}
const downloadedAvatar = Buffer.from(await avatarDownload.arrayBuffer());
if (downloadedAvatar.subarray(0, 8).toString("hex") !== "89504e470d0a1a0a") {
  throw new Error("Downloaded avatar content is not a PNG.");
}
const profileWithAvatar = await call("/api/profile", { token: applicantToken });
if (!profileWithAvatar.data.data.avatar_url) throw new Error("Profile did not return its saved avatar URL.");
await call("/api/profile/avatar", { method: "DELETE", token: applicantToken });
const profileWithoutAvatar = await call("/api/profile", { token: applicantToken });
if (profileWithoutAvatar.data.data.avatar_url) throw new Error("Profile still references the avatar after deletion.");
const deletedAvatarDownload = await fetch(avatarUrl, { signal: AbortSignal.timeout(15000) });
if (deletedAvatarDownload.ok) throw new Error("Deleted avatar remains accessible through its previous signed URL.");
pass("profile avatar validates authentication and image type, uploads privately, downloads, and deletes");

const pdfBytes = Buffer.from("%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Count 0/Kids[]>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF\n");
const unauthCv = await fetch(base + "/api/cv", {
  method: "POST", headers: { "content-type": "application/pdf" }, body: pdfBytes
});
if (unauthCv.status !== 401) throw new Error("Unauthenticated CV upload was not rejected.");
const invalidCv = await fetch(base + "/api/cv", {
  method: "POST", headers: { authorization: "Bearer " + applicantToken, "content-type": "text/plain" }, body: "not a PDF"
});
if (invalidCv.status !== 400) throw new Error("Non-PDF CV upload was not rejected.");
const uploadedCvResponse = await fetch(base + "/api/cv", {
  method: "POST", headers: { authorization: "Bearer " + applicantToken, "content-type": "application/pdf" }, body: pdfBytes
});
const uploadedCv = await uploadedCvResponse.json().catch(() => null);
if (uploadedCvResponse.status !== 201 || uploadedCv?.ok !== true || !uploadedCv.data?.cv_key || !uploadedCv.data?.cv_url) {
  throw new Error("Valid PDF upload failed or did not return private CV metadata: " + (uploadedCv?.message || uploadedCvResponse.status));
}
if (!uploadedCv.data.cv_key.startsWith("cvs/")) throw new Error("CV storage key is outside the private CV namespace.");
const cvDownload = await fetch(uploadedCv.data.cv_url, { signal: AbortSignal.timeout(15000) });
if (!cvDownload.ok || !(cvDownload.headers.get("content-type") || "").includes("application/pdf")) {
  throw new Error("Signed CV download did not return a PDF.");
}
const downloadedPdf = Buffer.from(await cvDownload.arrayBuffer());
if (downloadedPdf.subarray(0, 5).toString() !== "%PDF-") throw new Error("Downloaded CV content is invalid.");
const savedCvForApplication = await call("/api/cv", { token: applicantToken });
if (savedCvForApplication.data.data.cv_key !== uploadedCv.data.cv_key ||
    !savedCvForApplication.data.data.cv_url) {
  throw new Error("Profile CV retrieval did not return the owner's saved private CV reference.");
}
await call("/api/cv", { token: employerToken, expected: 404 });
pass("profile returns the owner's saved CV reference without exposing another account's CV");

pass("private CV upload validates authentication, PDF type, storage and signed download");

const invalidJob = await call("/api/jobs", {
  method: "POST", token: employerToken, expected: 400,
  body: {
    title: "QA invalid salary", description: "Deskripsi pengujian lowongan dengan rentang gaji tidak valid.",
    category_id: category.id, salary_min: 9000000, salary_max: 1000000
  }
});
if (!/gaji/i.test(invalidJob.data.message || "")) throw new Error("Invalid salary range did not return a useful validation message.");
pass("invalid salary range is rejected");

const jobTitle = "QA KerjaMudah " + runId.slice(0, 8);
const createdJob = await call("/api/jobs", {
  method: "POST", token: employerToken, expected: 201,
  body: {
    category_id: category.id, title: jobTitle,
    description: "Lowongan pengujian otomatis untuk memeriksa alur publikasi dan lamaran.",
    requirements: "Teliti dan komunikatif.", employment_type: "full_time",
    workplace_type: "remote", city: "Jakarta", province: "DKI Jakarta",
    salary_min: 5000000, salary_max: 7000000, salary_period: "month"
  }
});
const jobId = createdJob.data.data.id;
if (!jobId) throw new Error("Job creation did not return an ID.");
const listing = await call("/api/jobs?q=" + encodeURIComponent(jobTitle));
if (!listing.data.data.some((item) => item.id === jobId)) throw new Error("Published job was not visible in public search.");
await call("/api/jobs/" + jobId);
pass("employer can publish a job and it appears in public search/detail");

const otherCategory = categories.data.data.find((item) => item.slug === "lainnya");
if (!otherCategory) throw new Error("The Lainnya job category is missing.");
const customCategoryName = "QA Kategori Khusus " + runId.slice(0, 6);
const customJob = await call("/api/jobs", {
  method: "POST", token: employerToken, expected: 201,
  body: {
    category_id: otherCategory.id, custom_category: customCategoryName,
    title: "QA Lowongan Kategori Lainnya " + runId.slice(0, 6),
    description: "Lowongan pengujian kategori khusus untuk memverifikasi pilihan Lainnya.",
    employment_type: "freelance", workplace_type: "remote"
  }
});
const customListing = await call("/api/jobs?q=" + encodeURIComponent(customCategoryName));
if (!customListing.data.data.some((item) => item.id === customJob.data.data.id && item.category === customCategoryName)) {
  throw new Error("Custom job category was not persisted and shown in public search.");
}
pass("Lainnya job category accepts and displays a custom category name");

await call("/api/applications", {
  method: "POST", token: employerToken, expected: 400,
  body: { job_id: jobId, cover_letter: "Test self application." }
});
pass("employer cannot apply to own job");

const application = await call("/api/applications", {
  method: "POST", token: applicantToken, expected: 201,
  body: { job_id: jobId, cover_letter: "Saya tertarik dengan lowongan pengujian ini.", cv_key: savedCvForApplication.data.data.cv_key }
});
const applicationId = application.data.data.id;
if (!applicationId) throw new Error("Application creation did not return an ID.");

await call("/api/applications", {
  method: "POST", token: applicantToken, expected: 409,
  body: { job_id: jobId, cover_letter: "Duplicate application." }
});
const myApplications = await call("/api/applications", { token: applicantToken });
if (!myApplications.data.data.some((item) => item.id === applicationId)) throw new Error("Applicant history did not include the submitted application.");
const applicantCvEntry = myApplications.data.data.find((item) => item.id === applicationId);
if (!applicantCvEntry?.cv_url) throw new Error("Applicant history did not return the private CV download link.");
const applicantCvDownload = await fetch(applicantCvEntry.cv_url, { signal: AbortSignal.timeout(15000) });
if (!applicantCvDownload.ok || (await applicantCvDownload.arrayBuffer()).byteLength < 5) {
  throw new Error("Applicant could not download their uploaded CV.");
}
pass("applicant can apply once, view history and access own CV");
const employerApplicationNotifications = await call("/api/notifications", { token: employerToken });
const applicationNotification = employerApplicationNotifications.data.data.find((item) => item.type === "application_status" && item.reference_id === applicationId);
if (!applicationNotification) throw new Error("New job application did not notify the employer.");
await call("/api/notifications/" + applicationNotification.id + "/read", {
  method: "PATCH", token: employerToken
});
await call("/api/notifications/" + applicationNotification.id + "/read", {
  method: "PATCH", token: applicantToken, expected: 404
});
const refreshedEmployerNotifications = await call("/api/notifications", { token: employerToken });
if (!refreshedEmployerNotifications.data.data.find((item) => item.id === applicationNotification.id)?.read_at) {
  throw new Error("Notification read state was not saved for its owner.");
}

const employerJobs = await call("/api/employer/jobs", { token: employerToken });
if (!employerJobs.data.data.some((item) => item.id === jobId && Number(item.applicant_count) === 1)) {
  throw new Error("Employer job dashboard did not report the submitted applicant.");
}
const applicants = await call("/api/jobs/" + jobId + "/applications", { token: employerToken });
if (!applicants.data.data.some((item) => item.id === applicationId)) throw new Error("Employer applicant list did not include the application.");
await call("/api/jobs/" + jobId + "/applications", { token: applicantToken, expected: 404 });
const employerCvEntry = applicants.data.data.find((item) => item.id === applicationId);
if (!employerCvEntry?.cv_url) throw new Error("Employer applicant list did not return the CV access link.");
const employerCvDownload = await fetch(employerCvEntry.cv_url, { signal: AbortSignal.timeout(15000) });
if (!employerCvDownload.ok || (await employerCvDownload.arrayBuffer()).byteLength < 5) {
  throw new Error("Employer could not access the applicant CV through the signed link.");
}
const replacementCvResponse = await fetch(base + "/api/cv", {
  method: "POST",
  headers: { authorization: "Bearer " + applicantToken, "content-type": "application/pdf" },
  body: pdfBytes
});
const replacementCv = await replacementCvResponse.json().catch(() => null);
if (replacementCvResponse.status !== 201 || replacementCv?.ok !== true ||
    replacementCv.data?.cv_key === savedCvForApplication.data.data.cv_key) {
  throw new Error("Applicant could not replace the profile CV with a new private file.");
}
const priorApplicationCvDownload = await fetch(employerCvEntry.cv_url, { signal: AbortSignal.timeout(15000) });
if (!priorApplicationCvDownload.ok ||
    (await priorApplicationCvDownload.arrayBuffer()).byteLength < 5) {
  throw new Error("Replacing the profile CV invalidated a CV already attached to an application.");
}
pass("replacing a profile CV preserves the previous private CV file for existing job applications");
pass("employer can view applicants and securely download submitted CV; non-owner access is denied");

await call("/api/applications/" + applicationId + "/status", {
  method: "PATCH", token: employerToken,
  body: { status: "shortlisted", employer_note: "QA status transition." }
});
const updatedHistory = await call("/api/applications", { token: applicantToken });
if (updatedHistory.data.data.find((item) => item.id === applicationId)?.status !== "shortlisted") {
  throw new Error("Applicant did not see the employer's status update.");
}
await call("/api/applications/" + applicationId + "/status", {
  method: "PATCH", token: applicantToken, expected: 404,
  body: { status: "accepted" }
});
const applicantStatusNotifications = await call("/api/notifications", { token: applicantToken });
if (!applicantStatusNotifications.data.data.some((item) => item.type === "application_status" && item.reference_id === applicationId)) {
  throw new Error("Application status change did not notify the applicant.");
}
pass("employer can update application status; applicant cannot");

await call("/api/jobs/" + jobId + "/status", {
  method: "PATCH", token: employerToken,
  body: { status: "paused" }
});
const pausedListing = await call("/api/jobs?q=" + encodeURIComponent(jobTitle));
if (pausedListing.data.data.some((item) => item.id === jobId)) throw new Error("Paused job remained visible in public search.");
await call("/api/jobs/" + jobId + "/status", {
  method: "PATCH", token: employerToken,
  body: { status: "open" }
});
const reopenedListing = await call("/api/jobs?q=" + encodeURIComponent(jobTitle));
if (!reopenedListing.data.data.some((item) => item.id === jobId)) throw new Error("Reopened job was not visible in public search.");
pass("employer can pause and reopen a job");

const serviceCategories = await call("/api/categories");
const services = await call("/api/services");
if (!Array.isArray(serviceCategories.data.data) || !Array.isArray(services.data.data)) {
  throw new Error("Service marketplace endpoints did not return arrays.");
}
pass("service marketplace category and listing endpoints are readable");

const unauthServicePhoto = await fetch(base + "/api/provider/services/image", { method: "POST", headers: { "content-type": "image/png" }, body: pngBytes });
if (unauthServicePhoto.status !== 401) throw new Error("Unauthenticated service photo upload was not rejected.");
const invalidServicePhoto = await fetch(base + "/api/provider/services/image", { method: "POST", headers: { authorization: "Bearer " + applicantToken, "content-type": "text/plain" }, body: "not an image" });
if (invalidServicePhoto.status !== 400) throw new Error("Unsupported service photo content type was not rejected.");
const servicePhotoUpload = await fetch(base + "/api/provider/services/image", { method: "POST", headers: { authorization: "Bearer " + applicantToken, "content-type": "image/png" }, body: pngBytes });
const servicePhotoResult = await servicePhotoUpload.json().catch(() => null);
if (servicePhotoUpload.status !== 201 || servicePhotoResult?.ok !== true || !servicePhotoResult.data?.image_key?.startsWith("service-photos/")) throw new Error("Valid service photo upload failed.");
const forgedServicePhoto = await fetch(base + "/api/provider/services/image", { method: "POST", headers: { authorization: "Bearer " + applicantToken, "content-type": "image/png" }, body: new TextEncoder().encode("not a real PNG") });
if (forgedServicePhoto.status !== 400) throw new Error("Service photo upload accepted invalid image bytes.");
const crossAccountDelete = await fetch(base + "/api/provider/services/image", {
  method: "DELETE",
  headers: { authorization: "Bearer " + employerToken, "content-type": "application/json" },
  body: JSON.stringify({ image_key: servicePhotoResult.data.image_key })
});
if (crossAccountDelete.status !== 403) throw new Error("A different account could delete another provider's service photo.");
const servicePhotoDownload = await fetch(servicePhotoResult.data.image_url, { signal: AbortSignal.timeout(15000) });
if (!servicePhotoDownload.ok || !(servicePhotoDownload.headers.get("content-type") || "").includes("image/png")) throw new Error("Service photo signed URL did not return PNG.");
pass("provider service photo uploads privately, validates image bytes, protects ownership, and returns a signed preview URL");

const serviceCategory = serviceCategories.data.data[0];
if (!serviceCategory) throw new Error("No active service category is available.");
const serviceTitle = "QA Service " + runId.slice(0, 8);
const createdService = await call("/api/provider/services", {
  method: "POST", token: applicantToken, expected: 201,
  body: {
    title: serviceTitle,
    description: "Layanan pengujian otomatis untuk memastikan alamat dan koordinat lokasi tersimpan.",
    category_id: serviceCategory.id,
    price_idr: 25000,
    image_key: servicePhotoResult.data.image_key,
    delivery_type: "local",
    city: "Jakarta",
    address: "Jl. Pengujian KerjaMudah No. 10, Jakarta",
    latitude: -6.2,
    longitude: 106.8166667
  }
});
const serviceId = createdService.data.data.id;
if (!serviceId || createdService.data.data.status !== "pending") {
  throw new Error("New provider service did not enter pending review.");
}
const providerServices = await call("/api/provider/services", { token: applicantToken });
const savedService = providerServices.data.data.find((item) => item.id === serviceId);
if (!savedService || savedService.address !== "Jl. Pengujian KerjaMudah No. 10, Jakarta" ||
    Number(savedService.latitude) !== -6.2 || Number(savedService.longitude) !== 106.8166667) {
  throw new Error("Provider service address or GPS coordinates did not persist.");
}

pass("provider can submit a local service and persist editable address plus GPS coordinates");

await call("/api/admin/services", { expected: 401 });
await call("/api/admin/services", { token: applicantToken, expected: 403 });
await call("/api/admin/services/" + serviceId + "/status", {
  method: "PATCH", token: applicantToken, expected: 403,
  body: { status: "published" }
});
const publicPendingServices = await call("/api/services?q=" + encodeURIComponent(serviceTitle));
if (publicPendingServices.data.data.some((item) => item.id === serviceId)) {
  throw new Error("A pending service was exposed in public listings.");
}
pass("service moderation endpoints reject unauthenticated and non-admin access; pending services stay private");


const adminEmail = process.env.ADMIN_TEST_EMAIL || "";
const adminPassword = process.env.ADMIN_TEST_PASSWORD || "";
if (adminEmail && adminPassword) {
  const adminLogin = await call("/api/auth/login", {
    method: "POST",
    body: { email: adminEmail, password: adminPassword }
  });
  const adminToken = adminLogin.data.data.token;
  if (adminLogin.data.data.user?.role !== "admin") throw new Error("ADMIN_TEST_EMAIL is not an admin account.");
  const queue = await call("/api/admin/services", { token: adminToken });
  if (!queue.data.data.some((item) => item.id === serviceId)) throw new Error("New QA service was not visible in the admin moderation queue.");
  await call("/api/admin/services/" + serviceId + "/status", {
    method: "PATCH", token: adminToken, body: { status: "published" }
  });
  const publicApprovedService = await call("/api/services?q=" + encodeURIComponent(serviceTitle));
  if (!publicApprovedService.data.data.some((item) => item.id === serviceId && item.image_url)) {
    throw new Error("Approved service with its signed portfolio image did not appear publicly.");
  }
  const createdOrder = await call("/api/orders", {
    method: "POST", token: employerToken, expected: 201,
    body: { service_id: serviceId, note: "QA end-to-end service order." }
  });
  const orderId = createdOrder.data.data.id;
  if (!orderId || createdOrder.data.data.status !== "requested") throw new Error("New service order did not enter requested status.");
  const firstMessage = await call("/api/orders/" + orderId + "/messages", {
    method: "POST", token: employerToken, expected: 201, body: { message: "QA customer message." }
  });
  if (firstMessage.data.data.body !== "QA customer message.") throw new Error("Customer message was not stored.");
  const providerMessages = await call("/api/orders/" + orderId + "/messages", { token: applicantToken });
  if (!providerMessages.data.data.some((message) => message.body === "QA customer message.")) {
    throw new Error("Provider could not read the customer's order message.");
  }
  const providerNotifications = await call("/api/notifications", { token: applicantToken });
  if (!providerNotifications.data.data.some((item) => item.type === "order_message" && item.reference_id === orderId)) {
    throw new Error("New order message did not create a notification for the provider.");
  }
  await call("/api/orders/" + orderId + "/messages", {
    method: "POST", token: applicantToken, expected: 201, body: { message: "QA provider reply." }
  });
  const customerMessages = await call("/api/orders/" + orderId + "/messages", { token: employerToken });
  if (customerMessages.data.data.length !== 2) throw new Error("Customer did not receive the provider's chat reply.");
  for (const status of ["accepted", "in_progress", "submitted"]) {
    await call("/api/orders/" + orderId + "/status", {
      method: "PATCH", token: applicantToken, body: { status }
    });
  }
  await call("/api/orders/" + orderId + "/status", {
    method: "PATCH", token: applicantToken, expected: 409, body: { status: "completed" }
  });
  await call("/api/orders/" + orderId + "/review", {
    method: "POST", token: employerToken, expected: 409,
    body: { rating: 5, comment: "Review before completion must be blocked." }
  });
  await call("/api/orders/" + orderId + "/status", {
    method: "PATCH", token: employerToken, body: { status: "completed" }
  });
  await call("/api/orders/" + orderId + "/review", {
    method: "POST", token: applicantToken, expected: 403,
    body: { rating: 5, comment: "Provider must not review own order." }
  });
  await call("/api/orders/" + orderId + "/review", {
    method: "POST", token: employerToken, expected: 400,
    body: { rating: 0, comment: "Invalid rating." }
  });
  const submittedReview = await call("/api/orders/" + orderId + "/review", {
    method: "POST", token: employerToken, expected: 201,
    body: { rating: 5, comment: "QA review after completed order." }
  });
  if (submittedReview.data.data.rating !== 5) throw new Error("Customer review did not preserve its rating.");
  await call("/api/orders/" + orderId + "/review", {
    method: "POST", token: employerToken, expected: 409,
    body: { rating: 4, comment: "Duplicate review must be blocked." }
  });
  const ratedServices = await call("/api/services?q=" + encodeURIComponent(serviceTitle));
  const ratedService = ratedServices.data.data.find((item) => item.id === serviceId);
  if (!ratedService || Number(ratedService.average_rating) !== 5 || Number(ratedService.review_count) < 1) {
    throw new Error("Public service listing did not return the provider's rating summary.");
  }
  const completedOrders = await call("/api/orders", { token: employerToken });
  const completedOrder = completedOrders.data.data.find((item) => item.id === orderId);
  if (completedOrder?.status !== "completed" || completedOrder?.rating !== 5 || !completedOrder?.review_id) {
    throw new Error("Customer order history did not include the saved review.");
  }
  if (completedOrders.data.data.find((item) => item.id === orderId)?.status !== "completed") {
    throw new Error("Customer did not see the completed order in order history.");
  }
  pass("admin approves a service with its photo; customer/provider exchange order chat, receive notifications, complete the order lifecycle, and customer reviews are validated, saved once, and reflected in provider ratings");
} else {
  console.log("SKIP optional admin moderation and full order lifecycle: ADMIN_TEST_EMAIL / ADMIN_TEST_PASSWORD are not configured as repository secrets.");
}

const orderHistory = await call("/api/orders", { token: applicantToken });
if (!Array.isArray(orderHistory.data.data)) throw new Error("Order history did not return an array.");
await call("/api/orders", {
  method: "POST", token: applicantToken, expected: 404,
  body: { service_id: crypto.randomUUID(), note: "QA invalid service order." }
});
await call("/api/orders/" + crypto.randomUUID() + "/status", {
  method: "PATCH", expected: 401, body: { status: "accepted" }
});
await call("/api/orders/" + crypto.randomUUID() + "/review", {
  method: "POST", expected: 401, body: { rating: 5, comment: "Unauthenticated QA review." }
});
await call("/api/orders/" + crypto.randomUUID() + "/status", {
  method: "PATCH", token: applicantToken, expected: 404, body: { status: "accepted" }
});
pass("authenticated order history is readable; invalid services, unauthenticated status changes and unknown orders are rejected");
await call("/api/orders/" + crypto.randomUUID() + "/review", {
  method: "POST", token: applicantToken, expected: 400,
  body: { rating: 0, comment: "Invalid rating must be rejected before order lookup." }
});
await call("/api/orders/" + crypto.randomUUID() + "/review", {
  method: "POST", token: applicantToken, expected: 404,
  body: { rating: 5, comment: "Unknown order must not accept a review." }
});
pass("review endpoint rejects invalid ratings and unknown orders");
const unauthNotifications = await call("/api/notifications", { expected: 401 });
const userNotifications = await call("/api/notifications", { token: applicantToken });
if (!Array.isArray(userNotifications.data.data)) throw new Error("Authenticated notifications did not return an array.");
await call("/api/orders/" + crypto.randomUUID() + "/messages", { expected: 401 });
await call("/api/orders/" + crypto.randomUUID() + "/messages", { token: applicantToken, expected: 404 });
await call("/api/orders/" + crypto.randomUUID() + "/messages", {
  method: "POST", token: applicantToken, expected: 400, body: { message: "" }
});
pass("notifications require authentication; order chat rejects unauthenticated, unknown-order and empty-message requests");



console.log(`KerjaMudah TEST end-to-end checks passed: ${checks.length}.`);
console.log("QA identifiers (TEST database only; retained for audit):", JSON.stringify({ employerEmail, applicantEmail, outsiderEmail, jobId, applicationId }));
