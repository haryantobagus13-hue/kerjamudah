(() => {
  "use strict";

  const useTestApi = (location.hostname !== "kerjamudah.pages.dev" && location.hostname.endsWith(".kerjamudah.pages.dev")) ||
    (location.hostname === "localhost" && location.protocol !== "capacitor:");
  const API_BASE = window.KERJAMUDAH_API_BASE || (useTestApi
    ? "https://kerjamudah-api-test.haryantobagus13.workers.dev"
    : "https://kerjamudah-api.haryantobagus13.workers.dev");
  const TOKEN_KEYS = ["km_token", "kerjamudah_token"];
  const USER_KEY = "km_user";
  const REFRESH_KEY = "km_refresh_token";
  const REFRESH_AFTER_SECONDS = 5 * 60;
  let refreshInProgress = null;
  let logoutStarted = false;

  const getToken = () => TOKEN_KEYS.map(key => localStorage.getItem(key)).find(Boolean) || "";
  const setToken = value => TOKEN_KEYS.forEach(key => value ? localStorage.setItem(key, value) : localStorage.removeItem(key));
  const getRefreshToken = () => localStorage.getItem(REFRESH_KEY) || "";
  const setRefreshToken = value => value ? localStorage.setItem(REFRESH_KEY, value) : localStorage.removeItem(REFRESH_KEY);
  const getUser = () => {
    try { return JSON.parse(localStorage.getItem(USER_KEY) || "null"); } catch { return null; }
  };
  const setUser = user => {
    if (user) localStorage.setItem(USER_KEY, JSON.stringify(user));
  };
  const decodeExpiry = value => {
    try {
      const rawPayload = value.split(".")[1];
      const payload = rawPayload.replace(/-/g, "+").replace(/_/g, "/");
      const paddedPayload = payload + "=".repeat((4 - payload.length % 4) % 4);
      return Number(JSON.parse(atob(paddedPayload)).exp || 0);
    } catch { return 0; }
  };
  const safeNext = value => {
    if (!value || typeof value !== "string" || value.startsWith("//")) return "./index.html";
    try {
      const url = new URL(value, location.origin);
      if (url.origin !== location.origin || /\/(login|register|admin)(\.html)?$/i.test(url.pathname)) return "./index.html";
      return url.pathname + url.search + url.hash;
    } catch { return "./index.html"; }
  };

  function renderActions() {
    const loggedIn = Boolean(getToken());
    document.querySelectorAll("[data-login-link]").forEach(el => { el.hidden = loggedIn; });
    document.querySelectorAll("[data-register-link]").forEach(el => { el.hidden = loggedIn; });
    document.querySelectorAll("[data-profile-link]").forEach(el => { el.hidden = !loggedIn; });
    document.querySelectorAll("[data-session-logout]").forEach(el => { el.hidden = false; });
  }

  function clearSession() {
    setToken("");
    localStorage.removeItem(USER_KEY);
    setRefreshToken("");
    renderActions();
    window.dispatchEvent(new CustomEvent("km:session-cleared"));
  }

  async function refreshSession(force = false) {
    if (refreshInProgress) return refreshInProgress;
    const current = getToken();
    const refreshToken = getRefreshToken();
    if (!current && !refreshToken) { renderActions(); return false; }
    const expiry = decodeExpiry(current);
    const remaining = expiry - Math.floor(Date.now() / 1000);
    if (!force && current && expiry && remaining > REFRESH_AFTER_SECONDS) return true;
    if (!refreshToken && (!expiry || remaining <= 0)) { clearSession(); return false; }
    refreshInProgress = (async () => {
      try {
        const response = await fetch(API_BASE + "/api/auth/refresh", {
          method: "POST",
          headers: { ...(refreshToken ? { "content-type": "application/json" } : {}), ...(current && !refreshToken ? { authorization: "Bearer " + current } : {}) },
          body: refreshToken ? JSON.stringify({ refresh_token: refreshToken }) : undefined
        });
        const result = await response.json().catch(() => null);
        if (response.status === 401) {
          const latestRefresh = getRefreshToken();
          if (latestRefresh && latestRefresh !== refreshToken && !logoutStarted) {
            const retry = await fetch(API_BASE + "/api/auth/refresh", {method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({refresh_token:latestRefresh})});
            const retryResult = await retry.json().catch(() => null);
            if (retry.ok && retryResult?.ok && retryResult.data?.token && retryResult.data?.refresh_token && !logoutStarted) {
              setToken(retryResult.data.token); setRefreshToken(retryResult.data.refresh_token); setUser(retryResult.data.user);
              renderActions(); window.dispatchEvent(new CustomEvent("km:session-updated",{detail:retryResult.data.user||null})); return true;
            }
            if (getRefreshToken() !== latestRefresh) return refreshSession(true);
          }
          // A second tab may have won the one-time refresh-token rotation but not
          // written the replacement token yet. Never log out on the first 401.
          await new Promise(resolve => setTimeout(resolve, 1200));
          const afterWaitRefresh = getRefreshToken();
          const afterWaitToken = getToken();
          if (afterWaitRefresh !== refreshToken || afterWaitToken !== current) {
            if (afterWaitRefresh && afterWaitRefresh !== refreshToken) return refreshSession(true);
            return Boolean(afterWaitToken);
          }
          if (getRefreshToken() === refreshToken) clearSession();
          return Boolean(getToken());
        }
        if (logoutStarted) return false;
        if (!response.ok || !result?.ok || !result.data?.token || !result.data?.refresh_token) return true;
        if (logoutStarted) return false;
        setToken(result.data.token);
        setRefreshToken(result.data.refresh_token);
        setUser(result.data.user);
        renderActions();
        window.dispatchEvent(new CustomEvent("km:session-updated", { detail: result.data.user || null }));
        return true;
      } catch { return true; }
      finally { refreshInProgress = null; }
    })();
    return refreshInProgress;
  }
  async function validateSession() {
    let current = getToken();
    if (!current && getRefreshToken()) {
      const restored = await refreshSession(true);
      current = getToken();
      if (!restored || !current) { renderActions(); return false; }
    }
    if (!current) { renderActions(); return false; }
    try {
      const response = await fetch(API_BASE + "/api/me", {
        headers: { authorization: "Bearer " + current },
        cache: "no-store"
      });
      const result = await response.json().catch(() => null);
      if (response.status === 401 && getRefreshToken()) {
        const refreshed = await refreshSession(true);
        const replacement = getToken();
        if (refreshed && replacement && replacement !== current) return validateSession();
        // A network/server failure while refreshing is not proof of logout.
        if (replacement) { renderActions(); return true; }
        return false;
      }
      if (response.status === 401 || response.status === 404) { if (getToken() === current) { clearSession(); return false; } return validateSession(); }
      if (response.ok && result?.ok && result.data) {
        setUser(result.data);
        renderActions();
        return true;
      }
      renderActions();
      return true;
    } catch { renderActions(); return true; }
  }
  function requireLogin(message = "Silakan Masuk atau Daftar terlebih dahulu.") {
    const page = location.pathname.replace(/\/+$/, "").split("/").pop().toLowerCase();
    if (page === "login" || page === "login.html" || sessionStorage.getItem("km_login_redirecting") === "1") return;
    const next = safeNext(location.pathname + location.search + location.hash);
    try {
      localStorage.setItem("km_after_login", next);
      localStorage.setItem("km_login_notice", message);
      sessionStorage.setItem("km_login_redirecting", "1");
    } catch {}
    location.replace("./login.html?next=" + encodeURIComponent(next));
  }

  function logout() {
    if (logoutStarted) return;
    logoutStarted = true;
    const refreshToken = getRefreshToken(), token = getToken();
    // Clear local credentials immediately so the app cannot silently restore this account.
    clearSession();
    try {
      localStorage.removeItem("km_after_login");
      localStorage.removeItem("km_login_notice");
      sessionStorage.removeItem("km_login_redirecting");
    } catch {}
    try {
      fetch(API_BASE + "/api/auth/logout", {
        method: "POST",
        headers: { "content-type": "application/json", ...(token ? { authorization: "Bearer " + token } : {}) },
        body: JSON.stringify({ refresh_token: refreshToken }),
        keepalive: true
      }).catch(() => {});
    } catch {}
    location.replace("./login.html?loggedOut=1");
  }

  // Delegated handling also covers logout controls added by page navigation/rendering.
  document.addEventListener("click", event => {
    const target = event.target instanceof Element ? event.target : event.target?.parentElement;
    const button = target?.closest("[data-session-logout]");
    if (!button) return;
    event.preventDefault();
    logout();
  });

  renderActions();
  if (new URLSearchParams(location.search).get("loggedOut") === "1") {
    window.setTimeout(() => alert("Kamu sudah keluar dari akun KerjaMudah. Pilih Masuk untuk menggunakan akun lama atau Daftar untuk membuat akun baru."), 150);
  }
  const currentPage = location.pathname.replace(/\/+$/, "").split("/").pop().toLowerCase() || "index.html";
  const publicPages = new Set(["index.html", "welcome.html", "download.html", "services.html", "jobs.html", "explore.html", "public-profile.html", "login.html", "register.html", "terms.html", "privacy.html"]);
  if (currentPage === "login.html" || currentPage === "login") {
    try {
      sessionStorage.removeItem("km_login_redirecting");
      const notice = localStorage.getItem("km_login_notice");
      if (notice) {
        const status = document.getElementById("status");
        if (status) status.textContent = notice;
        localStorage.removeItem("km_login_notice");
      }
    } catch {}
  }
  const sessionReady = refreshSession().then(validateSession).then(valid => {
    renderActions();
    if (!valid && !publicPages.has(currentPage)) {
      requireLogin("Masuk untuk melihat konten KerjaMudah.");
    }
    return valid;
  });
  window.addEventListener("km:session-updated", renderActions);
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) refreshSession();
  });
  window.setInterval(() => refreshSession(), 5 * 60 * 1000);

  // Capacitor's native back event lets the app navigate through page history
  // and asks before leaving the home screen.
  const appPlugin = window.Capacitor?.Plugins?.App || window.Capacitor?.App;
  const handleBackButton = ({ canGoBack } = {}) => {
      const page = location.pathname.replace(/\/+$/, "").split("/").pop().toLowerCase();
      const isHome = page === "" || page === "index.html";
      if (isHome && location.hash) {
        history.back();
        return;
      }
      if (isHome || page === "login.html") {
        if (confirm("Ingin keluar dari KerjaMudah?\n\nApakah kamu yakin ingin keluar dari aplikasi? Kamu bisa kembali kapan saja.")) {
          if (appPlugin?.exitApp) appPlugin.exitApp();
          else if (history.length > 1) history.back();
        }
        return;
      }
      if (canGoBack) history.back();
      else location.replace("./index.html");
  };
  if (appPlugin?.addListener) appPlugin.addListener("backButton", handleBackButton);
  document.addEventListener("backbutton", handleBackButton, false);

  window.KM_SESSION = {
    ready: sessionReady,
    getToken,
    getUser,
    getRefreshToken,
    requireLogin,
    logout,
    clear: clearSession,
    refresh: refreshSession,
    validate: validateSession,
    safeNext
  };
})();
