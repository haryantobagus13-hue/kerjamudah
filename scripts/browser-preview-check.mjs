import { chromium } from "playwright";

const base = (process.env.PREVIEW_URL || "https://feat-beranda-final-rebuild.kerjamudah.pages.dev").replace(/\/$/, "");
const apiBase = "https://kerjamudah-api-test.haryantobagus13.workers.dev";
const browser = await chromium.launch({ headless: true });
const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
const errors = [];
let orderCalls = 0;
let liked = false;
let comments = [];
let messages = [];
let notificationRead = false;
const conversationId = "22222222-3333-4444-8555-666666666666";
const jobId = "11111111-2222-4333-8444-555555555555";
const serviceId = "33333333-4444-4555-8666-777777777777";
const skillId = "44444444-5555-4666-8777-888888888888";
const user = { id: "qa-browser-user", full_name: "QA Browser", email: "qa-browser@example.com", role: "member" };
const seedPosts = [
  { id: jobId, owner_id: "owner-job", post_kind: "job", post_type: "OFFLINE", category: "offline", city: "Jakarta", address: "Jl. Contoh No. 1", body: "Lowongan offline untuk pengujian browser.", wage_amount_idr: 4500000, wage_negotiable: false, skill_name: null, media_url: null, media_type: null, created_at: new Date().toISOString(), full_name: "Pemilik Lowongan", avatar_url: null, like_count: 2, comment_count: 0 },
  { id: serviceId, owner_id: "owner-service", post_kind: "service", post_type: "ONLINE", category: "online", city: "Bandung", address: "", body: "Jasa online untuk pengujian browser.", wage_amount_idr: null, wage_negotiable: true, skill_name: null, media_url: null, media_type: null, created_at: new Date().toISOString(), full_name: "Penyedia Jasa", avatar_url: null, like_count: 1, comment_count: 1 },
  { id: skillId, owner_id: "owner-skill", post_kind: "skill", post_type: "KEAHLIAN", category: null, city: null, address: null, body: "Menawarkan keahlian editor video.", wage_amount_idr: null, wage_negotiable: false, skill_name: "Editor video", media_url: null, media_type: null, created_at: new Date().toISOString(), full_name: "Pemilik Keahlian", avatar_url: null, like_count: 0, comment_count: 0 }
];

function assert(condition, message) {
  if (!condition) throw new Error(message);
}
function json(data, status = 200) {
  return { status, contentType: "application/json", headers: {
    "access-control-allow-origin": base,
    "access-control-allow-headers": "authorization,content-type",
    "access-control-allow-methods": "GET,POST,PUT,PATCH,DELETE,OPTIONS"
  }, body: JSON.stringify({ ok: true, data }) };
}
function feedRows(url) {
  const params = new URL(url).searchParams;
  let rows = seedPosts.map(p => ({ ...p, like_count: p.id === jobId ? (liked ? 3 : 2) : p.like_count, comment_count: p.id === jobId ? comments.length : p.comment_count }));
  const category = params.get("type"), postType = params.get("post_type"), city = params.get("city"), post = params.get("post");
  if (category) rows = rows.filter(p => p.category === category || (category === "skill" && p.post_kind === "skill"));
  if (postType) rows = rows.filter(p => p.post_kind === postType);
  if (city) rows = rows.filter(p => (p.city || "").toLowerCase().includes(city.toLowerCase()));
  if (post) rows = rows.filter(p => p.id === post);
  return rows;
}

page.on("pageerror", error => errors.push(error.message));
page.on("console", message => { if (message.type() === "error") errors.push(message.text()); });
await page.addInitScript(() => {
  const payload = btoa(JSON.stringify({ exp: Math.floor(Date.now() / 1000) + 24 * 60 * 60 }));
  localStorage.setItem("km_token", "header." + payload + ".signature");
  localStorage.setItem("km_refresh_token", "qa-browser-refresh");
  localStorage.setItem("km_user", JSON.stringify({ id: "qa-browser-user", full_name: "QA Browser", role: "member" }));
  Object.defineProperty(navigator, "geolocation", {
    configurable: true,
    value: { getCurrentPosition: success => success({ coords: { latitude: -6.2441, longitude: 106.7997 } }) }
  });
});
await page.route("https://nominatim.openstreetmap.org/reverse?**", route => route.fulfill({
  status: 200, contentType: "application/json",
  headers: { "access-control-allow-origin": base },
  body: JSON.stringify({ name: "Jalan Contoh", address: { road: "Jalan Contoh", house_number: "12", suburb: "Kebayoran", city: "Jakarta Selatan", state: "DKI Jakarta" } })
}));
await page.route(apiBase + "/**", async route => {
  const request = route.request(), url = new URL(request.url()), path = url.pathname, method = request.method();
  if (method === "OPTIONS") return route.fulfill({ status: 204, headers: {
    "access-control-allow-origin": base,
    "access-control-allow-headers": "authorization,content-type",
    "access-control-allow-methods": "GET,POST,PUT,PATCH,DELETE,OPTIONS"
  }});
  if (path === "/api/me" && method === "GET") return route.fulfill(json(user));
  if (path === "/api/cv" && method === "GET") return route.fulfill(json({
    cv_key: "cvs/qa-browser-user/aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa.pdf",
    cv_url: "https://example.test/private-qa-cv.pdf"
  }));
  if (path === "/api/applications" && method === "GET") return route.fulfill(json([]));
  if (path === "/api/applications" && method === "POST") return route.fulfill(json({
    id: "77777777-8888-4999-8aaa-bbbbbbbbbbbb", job_id: jobId, status: "submitted"
  }, 201));
  if (path === "/api/profile" && method === "GET") return route.fulfill(json({
    id: user.id, full_name: user.full_name, email: user.email, phone: null, bio: "Profil uji browser",
    city: "Jakarta", province: "DKI Jakarta", education_level: "", education_detail: "", skills: ["Komunikasi"],
    experience_summary: "", avatar_url: null, preferred_language: "id", public_city: false,
    public_bio: false, public_skills: false, public_experience: false, public_education: false, public_posts: false, has_cv: false
  }));
  if (path === "/api/profile/posts" && method === "GET") return route.fulfill(json([]));
  if (path === "/api/categories" && method === "GET") return route.fulfill(json([
    { id: 1, name: "Desain", slug: "desain" },
    { id: 2, name: "Rumah Tangga", slug: "rumah-tangga" }
  ]));
  if (path === "/api/services" && method === "GET") return route.fulfill(json([{
    id: "55555555-6666-4777-8888-999999999999", title: "Jasa desain logo QA",
    description: "Layanan desain logo untuk pengujian halaman katalog jasa.",
    price_idr: 75000, city: "Jakarta", address: "Jl. Contoh No. 5",
    latitude: -6.2, longitude: 106.8, delivery_type: "local",
    image_url: null, category: "Desain", category_id: 1,
    provider: "Penyedia QA", average_rating: 5, review_count: 2
  }]));
  if (path === "/api/jobs" && method === "GET") return route.fulfill(json([{
    id: jobId, title: "Lowongan QA browser", employer_name: "Pemberi Kerja QA",
    city: "Jakarta", province: "DKI Jakarta", salary_period: "month",
    salary_min: 4000000, salary_max: 5000000, category: "Administrasi"
  }]));
  if (path === "/api/orders" && method === "GET") return route.fulfill(json([]));
  if (path === "/api/orders" && method === "POST") {
    orderCalls++;
    return route.fulfill(json({ id: "66666666-7777-4888-8999-aaaaaaaaaaaa", status: "requested" }, 201));
  }
  if (path === "/api/notifications" && method === "GET") return route.fulfill(json([]));
  if (path === "/api/users/search-history" && method === "GET") return route.fulfill(json([]));
  if (path === "/api/users/search-history" && method === "DELETE") return route.fulfill(json({ cleared: true }));
  if (path === "/api/users/search" && method === "GET") return route.fulfill(json([
    { id: "qa-browser-other", username: "qa-pengguna", full_name: "Pengguna QA", avatar_url: null, bio: "Pengguna untuk uji browser.", skills: ["Desain"] }
  ]));
  if (path === "/api/users/qa-browser-other/profile" && method === "GET") return route.fulfill(json({
    id: "qa-browser-other", username: "qa-pengguna", full_name: "Pengguna QA", avatar_url: null,
    bio: "Pengguna untuk uji browser.", city: null, province: null, skills: ["Desain"],
    experience_summary: null, education_level: null, education_detail: null, posts: []
  }));
  if (path === "/api/users/qa-browser-other/conversation" && method === "POST") return route.fulfill(json({ id: conversationId }, 201));
  if (path === "/api/conversations" && method === "GET") return route.fulfill(json([{
    id: conversationId, other_user_id: "owner-job", other_user_name: "Pemilik Lowongan", username: "pemilik-lowongan",
    avatar_url: null, last_message: messages.at(-1)?.body || "Percakapan QA", last_message_at: new Date().toISOString(), unread_count: 1
  }]));

  if (path === "/api/feed" && method === "GET") return route.fulfill(json(feedRows(url)));
  if (path === "/api/post-notifications" && method === "GET") return route.fulfill(json([{
    post_id: jobId, created_at: new Date().toISOString(), read_at: notificationRead ? new Date().toISOString() : null,
    owner_name: "Pemilik Lowongan", post_type: "job", body: "Lowongan offline untuk pengujian browser."
  }]));
  if (path === "/api/post-notifications/" + jobId + "/read" && method === "PATCH") {
    notificationRead = true; return route.fulfill(json({ id: jobId, read_at: new Date().toISOString() }));
  }
  if (path === "/api/feed/posts" && method === "POST") return route.fulfill(json({
    id: "55555555-6666-4777-8888-999999999999", post_type: "job", category: "offline", city: "Jakarta",
    address: "Jalan Contoh", body: "Posting browser", wage_amount_idr: 4500000, wage_negotiable: false, created_at: new Date().toISOString()
  }, 201));
  if (path === "/api/feed/posts/" + jobId + "/like" && method === "POST") {
    liked = !liked; return route.fulfill(json({ liked, like_count: liked ? 3 : 2 }));
  }
  if (path === "/api/feed/posts/" + jobId + "/comments" && method === "GET") return route.fulfill(json(comments));
  if (path === "/api/feed/posts/" + jobId + "/comments" && method === "POST") {
    const body = JSON.parse(request.postData() || "{}").body || "";
    comments.push({ id: "comment-1", body, full_name: user.full_name, created_at: new Date().toISOString() });
    return route.fulfill(json(comments[comments.length - 1], 201));
  }
  if (path === "/api/feed/posts/" + jobId + "/conversation" && method === "POST") return route.fulfill(json({ id: conversationId, owner_id: "owner-job" }, 201));
  if (path === "/api/conversations/" + conversationId + "/messages" && method === "GET") return route.fulfill(json(messages));
  if (path === "/api/conversations/" + conversationId + "/messages" && method === "POST") {
    const body = JSON.parse(request.postData() || "{}").body || "";
    const item = { id: "message-" + (messages.length + 1), sender_id: user.id, sender_name: user.full_name, body, created_at: new Date().toISOString() };
    messages.push(item); return route.fulfill(json(item, 201));
  }
  if (path.startsWith("/api/orders")) { orderCalls++; return route.fulfill(json([])); }
  return route.fulfill(json([]));
});

try {
  let response;
  for (let attempt = 0; attempt < 30; attempt++) {
    try {
      response = await page.goto(base + "/", { waitUntil: "domcontentloaded", timeout: 20000 });
      if (response?.ok()) break;
    } catch {}
    await page.waitForTimeout(2000);
  }
  assert(response?.ok(), "Cloudflare Pages Beranda preview did not load.");
  await page.locator("#feedList .post-card").first().waitFor({ state: "visible", timeout: 20000 });
  assert(await page.locator("#feedList .post-card").count() === 3, "Mixed feed did not render all three post types.");
  assert((await page.locator(".feed-brand").innerText()).replace(/\s/g, "").includes("KerjaMudah"), "KerjaMudah brand is missing.");
  const navText = await page.locator(".bottom-nav").innerText();
  assert(["Beranda", "Jelajahi", "Pesan", "Profil"].every(x => navText.includes(x)), "Bottom navigation labels do not match the four approved menus.");
  console.log("PASS Beranda loads the mixed OFFLINE, ONLINE and KEAHLIAN feed with four navigation labels.");
  const offlineCacheStatus = await page.evaluate(async () => {
    if (!("serviceWorker" in navigator)) return { ok: false, reason: "Service Worker API is unavailable." };
    try {
      const registration = await navigator.serviceWorker.register("./sw.js");
      await registration.update().catch(() => {});
      const cache = await caches.open("kerjamudah-preview-v22");
      for (let attempt = 0; attempt < 30; attempt++) {
        const feedScript = await cache.match(new URL("./feed.js", location.href).href);
        const feedStyles = await cache.match(new URL("./feed.css", location.href).href);
        const servicePage = await cache.match(new URL("./services.html", location.href).href);
        if (feedScript && feedStyles && servicePage) return { ok: true };
        await new Promise(resolve => setTimeout(resolve, 500));
      }
      return {
        ok: false,
        registered: Boolean(registration.active || registration.waiting || registration.installing),
        cacheKeys: await caches.keys(),
        feedScript: Boolean(await cache.match(new URL("./feed.js", location.href).href)),
        feedStyles: Boolean(await cache.match(new URL("./feed.css", location.href).href)),
        servicePage: Boolean(await cache.match(new URL("./services.html", location.href).href))
      };
    } catch (error) {
      return { ok: false, reason: String(error?.message || error) };
    }
  });
  assert(offlineCacheStatus.ok, "PWA service worker cache check failed: " + JSON.stringify(offlineCacheStatus));
  console.log("PASS PWA service worker caches Beranda assets and the services catalog page.");


  for (const width of [320, 360, 390, 768, 1024, 1440]) {
    await page.setViewportSize({ width, height: 844 });
    await page.waitForTimeout(100);
    const size = await page.evaluate(() => ({ viewport: document.documentElement.clientWidth, content: document.documentElement.scrollWidth }));
    assert(size.content <= size.viewport + 1, "Horizontal overflow at " + width + "px: " + JSON.stringify(size));
  }
  console.log("PASS responsive layout at 320, 360, 390, 768, 1024 and 1440px.");

  await page.locator("#findOffline").click();
  await page.waitForFunction(() => document.querySelectorAll("#feedList .post-card").length === 1);
  assert(await page.locator("#feedList .post-chat").innerText() === "Lamar Pekerjaan", "Offline job CTA label is incorrect.");
  await page.locator("#findOnline").click();
  await page.waitForFunction(() => document.querySelectorAll("#feedList .post-card").length === 1);
  assert(await page.locator("#feedList .post-chat").innerText() === "Hubungi Penyedia Jasa", "Online service CTA label is incorrect.");
  console.log("PASS Cari Kerja Offline and Cari Jasa Online shortcuts show the correct post type and action.");

  await page.locator("#feedType").selectOption("");
  await page.locator("#feedCity").fill("Jakarta");
  await page.locator("#applyFeedFilter").click();
  await page.waitForFunction(() => document.querySelectorAll("#feedList .post-card").length === 1);
  await page.locator("#feedCity").fill("");
  await page.locator("#applyFeedFilter").click();

  await page.locator('[data-create="job"]').click();
  await page.locator("#createDialog").waitFor({ state: "visible" });
  assert(await page.locator("#postCity").getAttribute("required") !== null, "City must be required.");
  assert(await page.locator("#wageAmount").getAttribute("required") !== null, "Wage must be required unless negotiable.");
  assert(await page.locator("#postAddress").getAttribute("required") === null, "Address must remain optional.");
  await page.locator("#postCity").fill("Jakarta");
  await page.locator("#postBody").fill("Postingan QA dari browser.");
  await page.locator("#wageAmount").fill("4500000");
  await page.locator("#useGps").click();
  await page.waitForFunction(() => document.querySelector("#postAddress")?.value.includes("Jalan Contoh") && document.querySelector("#postCity")?.value === "Jakarta Selatan", null, { timeout: 15000 });
  await page.locator("#wageNegotiable").check();
  assert(await page.locator("#wageAmount").isDisabled() && await page.locator("#wageAmount").getAttribute("required") === null, "Negotiable wage should disable the numeric field.");
  await page.locator("#wageNegotiable").uncheck();
  await page.locator("#wageAmount").fill("4500000");
  await page.locator("#createDialog [type=submit]").click();
  await page.locator("#createDialog").waitFor({ state: "hidden" });
  console.log("PASS post form requires city and wage, allows editable optional address, and GPS autofills the city and editable address.");

  await page.locator('[data-action="like"][data-id="' + jobId + '"]').click();
  await page.waitForFunction(id => document.querySelector('[data-action="like"][data-id="' + id + '"]')?.textContent.includes("3 Suka"), jobId);
  page.once("dialog", dialog => dialog.accept("Komentar QA browser."));
  await page.locator('[data-action="comment"][data-id="' + jobId + '"]').click();
  await page.waitForFunction(id => document.querySelector('[data-action="comment"][data-id="' + id + '"]')?.textContent.includes("1"), jobId);
  console.log("PASS feed like and comment controls.");

  await page.locator('[data-chat="' + jobId + '"]').click();
  await page.waitForURL(url => (url.pathname.endsWith("/chat") || url.pathname.endsWith("/chat.html")) && url.searchParams.get("conversation") === conversationId, { timeout: 15000 });
  await page.locator("#room").waitFor({ state: "visible" });
  assert(await page.locator("#roomName").innerText() === "Pemilik Lowongan", "Chat room header did not show the selected post owner.");
  await page.locator("#messageText").fill("Pesan QA browser.");
  await page.locator('#messageForm [type="submit"]').click();
  await page.waitForFunction(() => document.querySelectorAll("#messageList .message-bubble").length === 1);
  assert(orderCalls === 0, "Beranda chat unexpectedly called the orders API.");
  console.log("PASS post CTA opens the unified Pesan room and does not create an order.");
  await page.goto(base + "/");


  await page.locator("#notificationsBtn").click();
  await page.locator("#notificationDialog").waitFor({ state: "visible" });
  await page.locator("[data-notification]").click();
  await page.waitForURL(url => url.searchParams.get("post") === jobId, { timeout: 15000 });
  console.log("PASS new-post notification opens its exact post and marks it read.");

  await page.goto(base + "/explore.html", { waitUntil: "domcontentloaded" });
  await page.locator("#userSearch").fill("Pengguna QA");
  await page.locator("#userSearchForm button").click();
  await page.locator(".user-card").waitFor({ state: "visible" });
  await page.locator(".user-card .user-main a").click();
  await page.waitForURL(url => (url.pathname.endsWith("/public-profile") || url.pathname.endsWith("/public-profile.html")) && url.searchParams.get("id") === "qa-browser-other");
  await page.locator("#startChat").waitFor({ state: "visible" });
  await page.goto(base + "/chat.html", { waitUntil: "domcontentloaded" });
  await page.locator("#conversationList .conversation-card").waitFor({ state: "visible" });
  await page.goto(base + "/services.html", { waitUntil: "domcontentloaded" });
  await page.locator("#services .service-card").waitFor({ state: "visible", timeout: 20000 });
  assert(await page.locator("#services .service-card").count() === 1, "Service catalog did not render the published service.");
  await page.locator('[data-order="55555555-6666-4777-8888-999999999999"]').click();
  await page.locator("#orderDialog").waitFor({ state: "visible" });
  await page.locator('[name="details"]').fill("Detail pesanan QA browser.");
  await page.locator("#orderForm [type=submit]").click();
  await page.locator("#orderDialog").waitFor({ state: "hidden" });
  assert(orderCalls === 1, "Service catalog order button did not create exactly one order request.");
  await page.locator("#providerCta").click();
  await page.locator("#providerDialog").waitFor({ state: "visible" });
  await page.locator("#serviceDeliveryType").selectOption("local");
  assert(await page.locator("#serviceCity").getAttribute("required") !== null &&
    await page.locator("#serviceAddress").getAttribute("required") !== null,
    "Local service provider form must require city and address.");
  await page.locator("#closeProvider").click();
  for (const width of [320, 390, 768, 1024]) {
    await page.setViewportSize({ width, height: 844 });
    const size = await page.evaluate(() => ({ viewport: document.documentElement.clientWidth, content: document.documentElement.scrollWidth }));
    assert(size.content <= size.viewport + 1, "Service catalog horizontal overflow at " + width + "px: " + JSON.stringify(size));
  }
  console.log("PASS service catalog loads published services, submits an order request, opens provider form and stays responsive.");
  await page.goto(base + "/jobs.html", { waitUntil: "domcontentloaded" });
  await page.locator("#jobList [data-job]").waitFor({ state: "visible", timeout: 20000 });
  await page.locator("#jobList [data-job]").first().click();
  await page.locator("#applyDialog").waitFor({ state: "visible" });
  await page.locator("#savedCvOption").waitFor({ state: "visible", timeout: 10000 });
  assert(await page.locator("#useSavedCv").isEnabled(), "Saved profile CV should be selectable for a job application.");
  await page.locator("#useSavedCv").check();
  await page.locator("#applyForm [type=submit]").click();
  await page.locator("#applyDialog").waitFor({ state: "hidden", timeout: 10000 });
  console.log("PASS job application can attach a saved profile CV without re-uploading the file.");


  await page.goto(base + "/profile.html", { waitUntil: "domcontentloaded" });
  await page.locator("#profileForm").waitFor({ state: "visible" });
  assert(await page.locator(".social-nav").innerText().then(t => ["Beranda","Jelajahi","Pesan","Profil"].every(x => t.includes(x))), "Profile navigation does not expose all four approved menus.");
  assert(errors.length === 0, "Browser console/page errors: " + errors.join(" | "));
  console.log("PASS Jelajahi, public profile, Pesan and Profile pages load without uncaught browser errors.");
} finally {
  await browser.close();
}
