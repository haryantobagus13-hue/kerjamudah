import { chromium } from "playwright";

const base = process.env.PREVIEW_URL || "https://feat-profile-ui-foundation.kerjamudah.pages.dev";
const widths = [320, 360, 390, 768, 1024, 1440];
const browser = await chromium.launch({ headless: true });
const failures = [];
const pageErrors = [];
const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
page.on("pageerror", error => pageErrors.push(error.message));
await page.addInitScript(() => {
  window.__kmNativeBackHandler = null;
  window.__kmExitCalls = 0;
  window.Capacitor = { Plugins: { App: {
    addListener: (name, callback) => { if (name === "backButton") window.__kmNativeBackHandler = callback; },
    exitApp: () => { window.__kmExitCalls += 1; }
  } } };
});

async function checkResponsive(path, selectors = []) {
  const url = new URL(path, base).toString();
  await page.goto(url, { waitUntil: "domcontentloaded", timeout: 45000 });
  for (const selector of selectors) await page.locator(selector).waitFor({ state: "visible", timeout: 15000 });
  for (const width of widths) {
    await page.setViewportSize({ width, height: 844 });
    await page.waitForTimeout(120);
    const result = await page.evaluate(() => ({
      viewport: document.documentElement.clientWidth,
      content: document.documentElement.scrollWidth,
      title: document.title
    }));
    if (result.content > result.viewport + 1) {
      const offenders = await page.evaluate(() => Array.from(document.querySelectorAll("body *")).map(element => {
        const rect = element.getBoundingClientRect();
        return { tag: element.tagName, id: element.id, className: typeof element.className === "string" ? element.className : "", left: Math.round(rect.left * 10) / 10, right: Math.round(rect.right * 10) / 10, width: Math.round(rect.width * 10) / 10, scrollWidth: element.scrollWidth, clientWidth: element.clientWidth };
      }).filter(item => item.right > window.innerWidth + 0.5).sort((a, b) => b.right - a.right).slice(0, 8));
      failures.push(path + " overflows horizontally at " + width + "px (content " + result.content + "px): " + JSON.stringify(offenders));
    }
  }
  console.log(`PASS responsive ${path} at ${widths.join(", ")}px`);
}

try {
  await checkResponsive("/", ["#searchInput", "#categories", "#services"]);
  await page.setViewportSize({ width: 320, height: 844 });
  const narrowHome = await page.evaluate(() => {
    const bounds = selector => {
      const element = document.querySelector(selector);
      if (!element) return null;
      const rect = element.getBoundingClientRect();
      return { left: rect.left, right: rect.right, clientWidth: element.clientWidth, scrollWidth: element.scrollWidth };
    };
    return {
      viewport: window.innerWidth,
      topbarActions: bounds(".topbar>div"),
      heroTitle: bounds(".hero h1"),
      searchbar: bounds(".searchbar"),
      providerActionHidden: getComputedStyle(document.querySelector("#providerCta")).display === "none"
    };
  });
  for (const [name, rect] of Object.entries({ topbarActions: narrowHome.topbarActions, heroTitle: narrowHome.heroTitle, searchbar: narrowHome.searchbar })) {
    if (!rect || rect.left < -1 || rect.right > narrowHome.viewport + 1 || rect.scrollWidth > rect.clientWidth + 1) {
      failures.push("Homepage " + name + " is clipped or overflowing at 320px: " + JSON.stringify(narrowHome));
    }
  }
  if (!narrowHome.providerActionHidden) failures.push("Topbar provider action should move out of the narrow header at 320px.");
  await page.waitForFunction(() => document.querySelectorAll("#categories .category").length > 0, null, { timeout: 15000 });
  await page.waitForFunction(() => document.querySelectorAll("#services .service-card, #services .empty").length > 0, null, { timeout: 15000 });
  const pwa = await page.evaluate(async () => {
    const manifestResponse = await fetch("./manifest.webmanifest");
    const manifest = await manifestResponse.json();
    const iconResponse = await fetch(manifest.icons?.[0]?.src || "./missing-icon.svg");
    const workerResponse = await fetch("./sw.js");
    const workerText = await workerResponse.text();
    return {
      manifestOk: manifestResponse.ok,
      standalone: manifest.display === "standalone",
      hasStartUrl: Boolean(manifest.start_url),
      iconOk: iconResponse.ok,
      iconType: iconResponse.headers.get("content-type") || "",
      workerOk: workerResponse.ok,
      workerCachesIcon: workerText.includes("./icon.svg"),
      workerMatchesVersionedAssetsOffline: workerText.includes("ignoreSearch: true")
    };
  });
  if (!pwa.manifestOk || !pwa.standalone || !pwa.hasStartUrl || !pwa.iconOk || !pwa.iconType.includes("image/svg+xml") || !pwa.workerOk || !pwa.workerCachesIcon || !pwa.workerMatchesVersionedAssetsOffline) {
    failures.push("PWA manifest, install icon, or service-worker icon cache validation failed: " + JSON.stringify(pwa));
  } else {
    console.log("PASS PWA manifest, standalone display, SVG app icon and service-worker precache");
  }

  // Verify that cache-busted JavaScript still loads from the service-worker
  // cache with the network disabled (the actual offline PWA path).
  try {
    const installedCache = await page.evaluate(async () => {
      const registration = await navigator.serviceWorker.ready;
      await registration.update();
      const deadline = Date.now() + 20000;
      while (Date.now() < deadline) {
        if ((await caches.keys()).includes("kerjamudah-preview-v18")) return true;
        await new Promise(resolve => setTimeout(resolve, 200));
      }
      return false;
    });
    if (!installedCache) {
      failures.push("Updated PWA cache v18 was not installed.");
    }
    await page.reload({ waitUntil: "domcontentloaded" });
    const cacheState = await page.evaluate(async () => ({
      controlled: Boolean(navigator.serviceWorker.controller),
      cacheKeys: await caches.keys(),
      canonicalAssetCached: Boolean(await caches.match(new URL("./jobs.js", location.href).href, { ignoreSearch: true }))
    }));
    if (!cacheState.controlled || !cacheState.canonicalAssetCached) {
      failures.push("Service worker or canonical jobs.js cache is unavailable: " + JSON.stringify(cacheState));
    } else {
      await page.context().setOffline(true);
      try {
        const offlineAsset = await page.evaluate(async () => {
          const response = await fetch("./jobs.js?v=offline-cache-regression");
          const source = await response.text();
          return { ok: response.ok, status: response.status, hasJobsCode: source.includes("async function loadJobs") };
        });
        if (!offlineAsset.ok || !offlineAsset.hasJobsCode) {
          failures.push("Versioned jobs.js could not be served from the service-worker cache while offline: " + JSON.stringify(offlineAsset));
        } else {
          console.log("PASS offline PWA serves cache-busted JavaScript assets from precache");
        }
      } finally {
        await page.context().setOffline(false);
      }
    }
  } catch (error) {
    await page.context().setOffline(false);
    failures.push("Offline PWA asset test failed: " + error.message);
  }

  if (!await page.locator('a[href="./login.html"]').count()) failures.push("Homepage is missing the login link.");
  if (!await page.locator('a[href="./register.html"]').count()) failures.push("Homepage is missing the registration link.");

  // A valid persisted session must replace public Login/Daftar actions with Profil/Keluar.
  await page.route("https://kerjamudah-api-test.haryantobagus13.workers.dev/api/me", route => route.fulfill({
    status: 200, contentType: "application/json",
    body: JSON.stringify({ ok: true, data: { id: "session-qa-user", email: "session@example.com", full_name: "Session QA", role: "member" } })
  }));
  const sessionPayload = btoa(JSON.stringify({ exp: Math.floor(Date.now() / 1000) + 80 * 24 * 60 * 60 }));
  await page.evaluate(payload => localStorage.setItem("km_token", "header." + payload + ".signature"), sessionPayload);
  await page.reload({ waitUntil: "domcontentloaded" });
  await page.locator("[data-profile-link]").waitFor({ state: "visible", timeout: 10000 });
  if (await page.locator("[data-login-link]").isVisible() || await page.locator("[data-register-link]").isVisible() || !await page.locator("[data-session-logout]").isVisible()) {
    failures.push("Homepage did not display the authenticated Profil/Keluar actions for a persisted session.");
  } else {
    console.log("PASS persisted session restores signed-in homepage actions after reload");
  }

  // An almost-expired access token must be renewed from the persisted device credential.
  await page.route("https://kerjamudah-api-test.haryantobagus13.workers.dev/api/auth/refresh", route => route.fulfill({
    status: 200, contentType: "application/json",
    body: JSON.stringify({ ok: true, data: {
      token: "header." + btoa(JSON.stringify({ exp: Math.floor(Date.now() / 1000) + 15 * 60 })) + ".signature",
      refresh_token: "rotated-refresh-token",
      user: { id: "session-qa-user", email: "session@example.com", full_name: "Session QA", role: "member" }
    } })
  }));
  await page.evaluate(() => {
    localStorage.setItem("km_token", "header." + btoa(JSON.stringify({ exp: Math.floor(Date.now() / 1000) + 60 })) + ".signature");
    localStorage.setItem("km_refresh_token", "stored-refresh-token");
  });
  await page.reload({ waitUntil: "domcontentloaded" });
  await page.waitForFunction(() => localStorage.getItem("km_refresh_token") === "rotated-refresh-token", null, { timeout: 10000 });
  const renewed = await page.evaluate(() => ({ hasToken: Boolean(localStorage.getItem("km_token")), refreshToken: localStorage.getItem("km_refresh_token") }));
  if (!renewed.hasToken || renewed.refreshToken !== "rotated-refresh-token") failures.push("Persistent refresh credential did not rotate and persist after page restart.");
  else console.log("PASS persistent device session renews after app/page restart");

  const backGuard = await page.evaluate(() => {
    let prompt = "";
    window.confirm = message => { prompt = message; return false; };
    window.__kmNativeBackHandler?.({ canGoBack: false });
    return { prompt, exits: window.__kmExitCalls };
  });
  if (!backGuard.prompt.includes("Ingin keluar dari KerjaMudah") || backGuard.exits !== 0) {
    failures.push("Android Back on Beranda did not show a cancelable exit confirmation.");
  } else {
    console.log("PASS Android Back on Beranda asks before exiting the app");
  }
  const confirmedExit = await page.evaluate(() => {
    window.confirm = () => true;
    window.__kmNativeBackHandler?.({ canGoBack: false });
    return window.__kmExitCalls;
  });
  if (confirmedExit !== 1) failures.push("Confirming exit on Beranda did not call the native app exit action.");
  await page.goto(new URL("/jobs.html", base).toString(), { waitUntil: "domcontentloaded" });
  await page.evaluate(() => window.__kmNativeBackHandler?.({ canGoBack: true }));
  await page.waitForURL(url => url.pathname === "/" || url.pathname.endsWith("/index.html"), { timeout: 10000 });
  console.log("PASS Android Back from an inner page returns to the previous page");

  // Exercise the provider GPS flow with deterministic browser geolocation and
  // a mocked reverse-geocoding response; this does not use a real device GPS.
  await page.evaluate(() => localStorage.setItem("km_token", "header." + btoa(JSON.stringify({ exp: Math.floor(Date.now() / 1000) + 80 * 24 * 60 * 60 })) + ".signature"));
  await page.route("https://nominatim.openstreetmap.org/reverse?**", route => route.fulfill({
    status: 200,
    contentType: "application/json",
    body: JSON.stringify({
      name: "Jalan Contoh",
      address: { road: "Jalan Contoh", house_number: "12", suburb: "Kebayoran", city: "Jakarta Selatan", state: "DKI Jakarta" }
    })
  }));
  await page.evaluate(() => {
    Object.defineProperty(navigator, "geolocation", {
      configurable: true,
      value: { getCurrentPosition: success => success({ coords: { latitude: -6.2441, longitude: 106.7997 } }) }
    });
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.locator("#providerCta").click();
  await page.locator("#providerDialog").waitFor({ state: "visible" });
  await page.locator("#serviceDeliveryType").selectOption("local");
  await page.locator("#getServiceGps").click();
  await page.waitForFunction(() => document.querySelector("#serviceLatitude")?.value === "-6.2441000" && document.querySelector("#serviceLongitude")?.value === "106.7997000");
  await page.waitForFunction(() => document.querySelector("#serviceAddress")?.value.includes("Jalan Contoh"), null, { timeout: 10000 });
  if (!await page.locator("#serviceCity").inputValue().then(value => value.includes("Jakarta Selatan"))) {
    failures.push("GPS reverse geocoding did not fill the service city field.");
  }
  const mapAvailable = await page.locator("#serviceMap.leaflet-container").count() > 0;
  if (!mapAvailable) {
    failures.push("Interactive map did not initialize for manual location pin selection.");
  } else {
    const previousPoint = await page.evaluate(() => [
      document.querySelector("#serviceLatitude").value,
      document.querySelector("#serviceLongitude").value
    ]);
    await page.locator("#serviceMap").click({ position: { x: 170, y: 120 } });
    await page.waitForFunction(previous => {
      const lat = document.querySelector("#serviceLatitude")?.value;
      const lon = document.querySelector("#serviceLongitude")?.value;
      return lat && lon && (lat !== previous[0] || lon !== previous[1]);
    }, previousPoint, { timeout: 10000 });
  }
  await page.locator("#serviceAddress").fill("Alamat koreksi manual");
  if (await page.locator("#serviceAddress").inputValue() !== "Alamat koreksi manual") {
    failures.push("Service address could not be manually corrected after GPS autofill.");
  }
  await page.locator("#providerDialog").evaluate(dialog => dialog.close());
  console.log("PASS provider GPS coordinates, reverse geocoding and manual address correction (mocked browser location)");

  await checkResponsive("/jobs.html", ["#jobQuery", "#jobList"]);
  await page.waitForFunction(() => /lowongan ditemukan/.test(document.querySelector("#jobCount")?.textContent || ""), null, { timeout: 20000 });
  if (await page.locator("#jobList .job-card").count() === 0) failures.push("Job list loaded without any job cards on the TEST preview.");
  const educationOptions = await page.locator('select[name="education_level"] option').allTextContents();
  for (const level of ["Tidak sekolah", "Paket A", "Paket B", "Paket C", "Diploma (D1/D2/D3)", "Sarjana (S1)", "Magister (S2)", "Doktor (S3)", "Lainnya"]) {
    if (!educationOptions.some(option => option.trim() === level)) failures.push("Job education choices are missing: " + level);
  }
  await page.locator("#openPost").click();
  await page.locator("#postDialog").waitFor({ state: "visible" });
  const otherCategoryValue = await page.locator('#jobCategory option[data-slug="lainnya"]').getAttribute("value");
  if (!otherCategoryValue) {
    failures.push("Job category Lainnya is missing from the posting form.");
  } else {
    await page.locator("#jobCategory").selectOption(otherCategoryValue);
    if (!(await page.locator("#customCategoryWrap").isVisible()) || (await page.locator("#customCategory").getAttribute("required")) === null) {
      failures.push("Selecting Lainnya must show and require the custom job category field.");
    }
    const regularCategory = await page.locator('#jobCategory option:not([data-slug="lainnya"]):not([value=""])').first().getAttribute("value");
    await page.locator("#jobCategory").selectOption(regularCategory);
    if (await page.locator("#customCategoryWrap").isVisible() || (await page.locator("#customCategory").getAttribute("required")) !== null) {
      failures.push("The custom category field should be optional and hidden for regular categories.");
    }
  }
  await page.locator('[data-close="postDialog"]').click();
  const salaryLabels = await page.evaluate(() => [
    salary({ salary_period: "negotiable" }),
    salary({ salary_min: 1000, salary_period: "hour" }),
    salary({ salary_min: 1000, salary_period: "day" }),
    salary({ salary_min: 1000, salary_period: "week" }),
    salary({ salary_min: 1000, salary_period: "month" }),
    salary({ salary_min: 1000, salary_period: "year" })
  ]);
  if (!salaryLabels[0].includes("Bisa dinegosiasikan") || !["/jam", "/hari", "/minggu", "/bulan", "/tahun"].every(unit => salaryLabels.some(label => label.endsWith(unit)))) {
    failures.push("Job salary display does not consistently show negotiated salary and pay periods: " + JSON.stringify(salaryLabels));
  } else {
    console.log("PASS job education choices and all salary periods");
  }

  await checkResponsive("/login.html", ["#loginForm"]);
  await page.locator('[data-toggle="loginPassword"]').click();
  if (await page.locator("#loginPassword").getAttribute("type") !== "text") failures.push("Login password visibility toggle did not work.");

  await page.route("https://kerjamudah-api-test.haryantobagus13.workers.dev/api/auth/login", route => route.fulfill({
    status: 200, contentType: "application/json",
    body: JSON.stringify({ ok: true, data: {
      token: "header." + btoa(JSON.stringify({ exp: Math.floor(Date.now() / 1000) + 15 * 60 })) + ".signature",
      refresh_token: "login-refresh-token",
      user: { id: "login-qa-user", email: "login@example.com", full_name: "Login QA", role: "member" }
    } })
  }));
  await page.locator('#loginForm input[name="email"]').fill("login@example.com");
  await page.locator('#loginForm input[name="password"]').fill("BrowserTestPassword123!");
  await page.locator('#loginForm button[type="submit"]').click();
  await page.waitForURL(url => url.pathname === "/" || url.pathname.endsWith("/index.html"), { timeout: 10000 });
  await page.locator("[data-profile-link]").waitFor({ state: "visible", timeout: 10000 });
  if (await page.locator("[data-login-link]").isVisible()) failures.push("Successful login did not land on the authenticated homepage.");
  else console.log("PASS successful login redirects to Beranda and retains authenticated navigation");

  await checkResponsive("/register.html", ["#registerForm"]);
  await page.locator('[data-toggle="newPassword"]').click();
  if (await page.locator("#newPassword").getAttribute("type") !== "text") failures.push("Registration password visibility toggle did not work.");
  if (!await page.locator("#confirmPassword").count()) failures.push("Registration confirmation password field is missing.");

  const qaOrderId = "11111111-2222-4333-8444-555555555555";
  let chatFetches = 0;
  await page.evaluate(() => {
    localStorage.setItem("km_token", "header." + btoa(JSON.stringify({ exp: Math.floor(Date.now() / 1000) + 80 * 24 * 60 * 60 })) + ".signature");
    localStorage.setItem("km_user", JSON.stringify({ id: "qa-user", full_name: "QA User" }));
  });
  await page.route("https://kerjamudah-api-test.haryantobagus13.workers.dev/api/profile", route => route.fulfill({
    status: 200, contentType: "application/json",
    body: JSON.stringify({ ok: true, data: {
      id: "qa-user", full_name: "QA User", email: "qa@example.com", phone: "",
      bio: "", city: "Jakarta", province: "DKI Jakarta", education_level: "Tidak sekolah",
      education_detail: "", skills: [], experience_summary: "", avatar_url: null, preferred_language: "id"
    } })
  }));
  await page.route("https://kerjamudah-api-test.haryantobagus13.workers.dev/api/orders", route => route.fulfill({
    status: 200, contentType: "application/json",
    body: JSON.stringify({ ok: true, data: [{
      id: qaOrderId, status: "requested", title_snapshot: "QA Chat Test",
      amount_idr: 10000, commission_idr: 1000, created_at: "2026-12-22T08:00:00Z",
      provider_name: "QA Provider", review_id: null, rating: null
    }] })
  }));
  await page.route("https://kerjamudah-api-test.haryantobagus13.workers.dev/api/notifications", route => route.fulfill({
    status: 200, contentType: "application/json", body: JSON.stringify({ ok: true, data: [] })
  }));
  await page.route("https://kerjamudah-api-test.haryantobagus13.workers.dev/api/orders/" + qaOrderId + "/messages", route => {
    chatFetches += 1;
    return route.fulfill({
      status: 200, contentType: "application/json",
      body: JSON.stringify({ ok: true, data: [{
        id: "message-" + chatFetches, sender_id: "qa-user", sender_name: "QA User",
        body: "Pesan QA " + chatFetches, created_at: "2026-12-22T08:00:00Z", read_at: null
      }] })
    });
  });
  await checkResponsive("/profile.html", ["#profileForm", "#orderHistoryList"]);
  await page.locator('[data-chat-order="' + qaOrderId + '"]').click();
  await page.locator("#chatMessages .chat-message").waitFor({ state: "visible" });
  await page.waitForTimeout(5500);
  if (chatFetches < 2 || !(await page.locator("#chatMessages").innerText()).includes("Pesan QA " + chatFetches)) {
    failures.push("Open order chat did not refresh incoming messages automatically.");
  }
  await page.locator("#closeChat").click();
  const fetchesAtClose = chatFetches;
  await page.waitForTimeout(5500);
  if (chatFetches !== fetchesAtClose) failures.push("Order chat polling continued after the conversation was closed.");
  else console.log("PASS profile responsiveness and chat auto-refresh stops when closed");

  await checkResponsive("/admin.html", ["#adminLogin"]);
  if (await page.locator("#queuePanel").isVisible()) failures.push("Admin queue should not be visible before admin authentication.");

  if (pageErrors.length) failures.push(...pageErrors.map(message => "Uncaught browser error: " + message));
} catch (error) {
  failures.push(error.stack || error.message);
} finally {
  await browser.close();
}

if (failures.length) {
  console.error("Browser preview checks failed:");
  for (const failure of failures) console.error(" - " + failure);
  process.exit(1);
}
console.log("KerjaMudah browser preview checks passed.");
