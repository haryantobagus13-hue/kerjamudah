// Authentication helpers for the KerjaMudah Cloudflare Worker.
// Passwords are stored as PBKDF2-SHA256 hashes; plaintext passwords are never stored.
const enc = new TextEncoder();
const PBKDF2_ITERATIONS = 100000; // Current Cloudflare Workers Web Crypto derivation ceiling; do not raise without runtime verification.
const toB64 = (bytes) => btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
const fromB64 = (value) => Uint8Array.from(atob(value.replace(/-/g, "+").replace(/_/g, "/") + "=".repeat((4 - value.length % 4) % 4)), c => c.charCodeAt(0));

async function derive(password, salt, iterations = PBKDF2_ITERATIONS) {
  const key = await crypto.subtle.importKey("raw", enc.encode(password), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits({ name: "PBKDF2", salt, iterations, hash: "SHA-256" }, key, 256);
  return new Uint8Array(bits);
}

export async function hashPassword(password) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  return "pbkdf2$" + PBKDF2_ITERATIONS + "$" + toB64(salt) + "$" + toB64(await derive(password, salt));
}

export async function verifyPassword(password, stored) {
  try {
    const [scheme, rounds, saltText, hashText] = stored.split("$");
    const iterations = Number(rounds);
    if (scheme !== "pbkdf2" || !Number.isInteger(iterations) || iterations < 1 || iterations > PBKDF2_ITERATIONS) return false;
    const actual = await derive(password, fromB64(saltText), iterations);
    const expected = fromB64(hashText);
    if (actual.length !== expected.length) return false;
    let mismatch = 0;
    for (let i = 0; i < actual.length; i++) mismatch |= actual[i] ^ expected[i];
    return mismatch === 0;
  } catch {
    return false;
  }
}

export async function issueToken(user, env, sessionId = null) {
  const secret = new TextEncoder().encode(env.JWT_SECRET || "");
  if (secret.length < 32) throw new Error("JWT_SECRET must contain at least 32 bytes");
  const key = await crypto.subtle.importKey("raw", secret, { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const header = toB64(enc.encode(JSON.stringify({ alg: "HS256", typ: "JWT" })));
  const now = Math.floor(Date.now() / 1000);
  const payload = toB64(enc.encode(JSON.stringify({ sub: user.id, role: user.role, email: user.email, sid: sessionId || undefined, iss: "kerjamudah-api", aud: "kerjamudah-app", iat: now, exp: now + 900 })));
  const data = header + "." + payload;
  const signature = new Uint8Array(await crypto.subtle.sign("HMAC", key, enc.encode(data)));
  return data + "." + toB64(signature);
}

export async function verifyToken(token, env) {
  const secret = new TextEncoder().encode(env.JWT_SECRET || "");
  if (secret.length < 32) throw new Error("JWT_SECRET must contain at least 32 bytes");
  const parts = String(token || "").split(".");
  if (parts.length !== 3) throw new Error("INVALID_TOKEN");
  const header = JSON.parse(new TextDecoder().decode(fromB64(parts[0])));
  const payload = JSON.parse(new TextDecoder().decode(fromB64(parts[1])));
  if (header.alg !== "HS256" || payload.iss !== "kerjamudah-api" || payload.aud !== "kerjamudah-app" || !payload.sub || payload.exp <= Math.floor(Date.now() / 1000)) throw new Error("INVALID_TOKEN");
  const key = await crypto.subtle.importKey("raw", secret, { name: "HMAC", hash: "SHA-256" }, false, ["verify"]);
  const valid = await crypto.subtle.verify("HMAC", key, fromB64(parts[2]), enc.encode(parts[0] + "." + parts[1]));
  if (!valid) throw new Error("INVALID_TOKEN");
  return payload;
}
