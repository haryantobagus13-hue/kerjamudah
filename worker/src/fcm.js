// Firebase Cloud Messaging HTTP v1 sender. Server credentials are supplied only
// through Cloudflare Worker secrets; never store service-account keys in Git.
const encodeBase64Url = value => btoa(String.fromCharCode(...new Uint8Array(value)))
  .replace(/=/g, "").replace(/\+/g, "-").replace(/\//g, "_");
const textBase64Url = value => encodeBase64Url(new TextEncoder().encode(value));
let cachedAccessToken = null;
let cachedAccessTokenUntil = 0;

function pemBytes(pem) {
  const body = String(pem || "").replace(/-----BEGIN PRIVATE KEY-----|-----END PRIVATE KEY-----|\s/g, "");
  const raw = atob(body);
  return Uint8Array.from(raw, char => char.charCodeAt(0));
}

async function accessToken(serviceAccount) {
  if (cachedAccessToken && Date.now() < cachedAccessTokenUntil) return cachedAccessToken;
  const now = Math.floor(Date.now() / 1000);
  const header = textBase64Url(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const claim = textBase64Url(JSON.stringify({
    iss: serviceAccount.client_email,
    scope: "https://www.googleapis.com/auth/firebase.messaging",
    aud: "https://oauth2.googleapis.com/token",
    iat: now,
    exp: now + 3600
  }));
  const unsigned = header + "." + claim;
  const key = await crypto.subtle.importKey("pkcs8", pemBytes(serviceAccount.private_key),
    { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["sign"]);
  const signature = await crypto.subtle.sign("RSASSA-PKCS1-v1_5", key, new TextEncoder().encode(unsigned));
  const assertion = unsigned + "." + encodeBase64Url(signature);
  const response = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion })
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok || !result.access_token) throw new Error("FCM_OAUTH_FAILED_" + response.status);
  cachedAccessToken = result.access_token;
  cachedAccessTokenUntil = Date.now() + Math.max(60, Number(result.expires_in || 3600) - 120) * 1000;
  return cachedAccessToken;
}

export async function sendPush(env, token, notification) {
  if (!env.FCM_SERVICE_ACCOUNT_JSON) return { skipped: true, reason: "FCM_NOT_CONFIGURED" };
  const serviceAccount = JSON.parse(env.FCM_SERVICE_ACCOUNT_JSON);
  const projectId = env.FCM_PROJECT_ID || serviceAccount.project_id;
  if (!projectId || !serviceAccount.client_email || !serviceAccount.private_key) {
    throw new Error("FCM_SERVICE_ACCOUNT_INVALID");
  }
  const bearer = await accessToken(serviceAccount);
  const response = await fetch("https://fcm.googleapis.com/v1/projects/" + encodeURIComponent(projectId) + "/messages:send", {
    method: "POST",
    headers: { authorization: "Bearer " + bearer, "content-type": "application/json" },
    body: JSON.stringify({
      message: {
        token,
        notification: { title: String(notification.title || "KerjaMudah").slice(0, 100), body: String(notification.body || "").slice(0, 180) },
        data: Object.fromEntries(Object.entries(notification.data || {}).map(([key, value]) => [key, String(value)])),
        android: { priority: "HIGH", notification: { channel_id: "kerjamudah_messages", sound: "default" } }
      }
    })
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) {
    const code = result?.error?.details?.find(item => item.errorCode)?.errorCode || "";
    if (response.status === 404 || code === "UNREGISTERED" || code === "INVALID_ARGUMENT") return { invalid: true };
    throw new Error("FCM_SEND_FAILED_" + response.status);
  }
  return { sent: true };
}

export async function sendUserPushes(env, sql, userId, notification) {
  if (!env.FCM_SERVICE_ACCOUNT_JSON) return;
  const tokens = await sql`SELECT id, token FROM user_push_tokens WHERE user_id=${userId}`;
  await Promise.allSettled(tokens.map(async row => {
    try {
      const result = await sendPush(env, row.token, notification);
      if (result.invalid) await sql`DELETE FROM user_push_tokens WHERE id=${row.id}`;
    } catch (error) {
      console.error(JSON.stringify({ message: "push delivery failed", code: error?.message || "unknown" }));
    }
  }));
}
