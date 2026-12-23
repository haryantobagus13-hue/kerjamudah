// Verify Firebase Authentication ID tokens before accepting a new KerjaMudah account. Email-link verification is intentionally not required.
const PROJECT_ID = "kerjamudah";
const CERTS_URL = "https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com";
let cachedKeys = null;
let keysExpireAt = 0;

function decodePart(value) {
  const normalized = value.replace(/-/g, "+").replace(/_/g, "/");
  return JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(normalized + "=".repeat((4-normalized.length%4)%4)), c => c.charCodeAt(0))));
}

async function getSigningKeys() {
  if (cachedKeys && Date.now() < keysExpireAt) return cachedKeys;
  const response = await fetch(CERTS_URL, { headers: { accept: "application/json" } });
  if (!response.ok) throw new Error("FIREBASE_CERTS_UNAVAILABLE");
  const data = await response.json();
  cachedKeys = data.keys || [];
  const cacheControl = response.headers.get("cache-control") || "";
  const maxAge = Number(cacheControl.match(/max-age=(\d+)/i)?.[1] || 300);
  keysExpireAt = Date.now() + Math.max(60, Math.min(maxAge, 3600)) * 1000;
  return cachedKeys;
}

export async function verifyFirebaseIdToken(token) {
  const parts = String(token || "").split(".");
  if (parts.length !== 3) throw new Error("FIREBASE_TOKEN_INVALID");
  const header = decodePart(parts[0]);
  const claims = decodePart(parts[1]);
  if (header.alg !== "RS256" || !header.kid) throw new Error("FIREBASE_TOKEN_INVALID");
  const jwk = (await getSigningKeys()).find(key => key.kid === header.kid);
  if (!jwk) throw new Error("FIREBASE_TOKEN_INVALID");
  const key = await crypto.subtle.importKey("jwk", jwk, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["verify"]);
  const signature = Uint8Array.from(atob(parts[2].replace(/-/g,"+").replace(/_/g,"/") + "=".repeat((4-parts[2].length%4)%4)), c => c.charCodeAt(0));
  const valid = await crypto.subtle.verify("RSASSA-PKCS1-v1_5", key, signature, new TextEncoder().encode(parts[0] + "." + parts[1]));
  const now = Math.floor(Date.now()/1000);
  if (!valid || claims.aud !== PROJECT_ID || claims.iss !== "https://securetoken.google.com/" + PROJECT_ID ||
      !claims.sub || claims.sub.length > 128 || !claims.email ||
      !Number.isFinite(claims.exp) || claims.exp <= now || !Number.isFinite(claims.iat) || claims.iat > now + 300) {
    throw new Error("FIREBASE_EMAIL_NOT_VERIFIED");
  }
  return { uid: claims.sub, email: String(claims.email).trim().toLowerCase(), emailVerified: claims.email_verified === true, signInProvider: claims.firebase?.sign_in_provider || "", name: String(claims.name || "").trim().slice(0,100) };
}
