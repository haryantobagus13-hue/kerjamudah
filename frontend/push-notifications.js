(() => {
  "use strict";
  const isNativeAndroid = !!window.Capacitor?.isNativePlatform?.() &&
    String(window.Capacitor?.getPlatform?.() || "") === "android";
  if (!isNativeAndroid) return;
  const Push = window.Capacitor?.Plugins?.PushNotifications || window.Capacitor?.PushNotifications;
  if (!Push?.requestPermissions || !Push?.register) return;
  const host = location.hostname;
  const useTestApi = (host !== "kerjamudah.pages.dev" && host.endsWith(".kerjamudah.pages.dev")) || (host === "localhost" && location.protocol !== "capacitor:");
  const apiBase = window.KERJAMUDAH_API_BASE || (useTestApi ? "https://kerjamudah-api-test.haryantobagus13.workers.dev" : "https://kerjamudah-api.haryantobagus13.workers.dev");
  let registeredToken = "";
  const getToken = () => localStorage.getItem("km_token") || localStorage.getItem("kerjamudah_token") || "";
  async function saveToken(value) {
    if (!value || value === registeredToken || !getToken()) return;
    const response = await fetch(apiBase + "/api/push-tokens", {
      method: "POST",
      headers: { "content-type": "application/json", authorization: "Bearer " + getToken() },
      body: JSON.stringify({ token: value, platform: "android" })
    });
    if (!response.ok) throw new Error("PUSH_TOKEN_REGISTER_FAILED");
    registeredToken = value;
  }
  async function start() {
    if (!getToken()) return;
    try {
      const permission = await Push.requestPermissions();
      if (permission.receive !== "granted") return;
      await Push.createChannel?.({ id: "kerjamudah_messages", name: "Pesan KerjaMudah", description: "Notifikasi pesan baru", importance: 5, visibility: 1, sound: "default" });
      await Push.register();
    } catch (error) {
      console.warn("Push notification registration unavailable", error?.message || "");
    }
  }
  Push.addListener?.("registration", token => saveToken(token.value).catch(error =>
    console.warn("Push token registration failed", error?.message || "")));
  Push.addListener?.("registrationError", error =>
    console.warn("Push registration failed", error?.error || ""));
  window.addEventListener("km:session-updated", start);
  document.addEventListener("visibilitychange", () => { if (!document.hidden) start(); });
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start, { once: true });
  else start();
})();
