const base = (process.env.API_BASE || "https://kerjamudah-api-test.haryantobagus13.workers.dev").replace(/\/$/, "");
const previewOrigin = process.env.PREVIEW_ORIGIN || "https://feat-profile-ui-foundation.kerjamudah.pages.dev";

async function request(path, options = {}) {
  let lastError;
  for (let attempt = 1; attempt <= 5; attempt += 1) {
    try {
      const response = await fetch(base + path, {
        ...options,
        signal: AbortSignal.timeout(15000)
      });
      if (response.status >= 500 && attempt < 5) {
        await new Promise((resolve) => setTimeout(resolve, attempt * 1500));
        continue;
      }
      const body = await response.json().catch(() => null);
      if (!response.ok || body?.ok !== true) {
        throw new Error(`${path}: HTTP ${response.status}; ${body?.message || "invalid API response"}`);
      }
      return { response, body };
    } catch (error) {
      lastError = error;
      if (attempt < 5) await new Promise((resolve) => setTimeout(resolve, attempt * 1500));
    }
  }
  throw lastError || new Error(`Request failed: ${path}`);
}

const health = await request("/api/health");
if (health.body.database !== "connected" || health.body.environment !== "test") {
  throw new Error("Health check did not confirm the TEST database connection.");
}
console.log("PASS /api/health — TEST Worker and database connected");

for (const [path, label] of [
  ["/api/job-categories", "job categories"],
  ["/api/jobs", "job listings"],
  ["/api/categories", "service categories"],
  ["/api/services", "service listings"]
]) {
  const { response, body } = await request(path, {
    headers: { origin: previewOrigin }
  });
  if (!Array.isArray(body.data)) {
    throw new Error(`${path}: expected data to be an array`);
  }
  if (response.headers.get("access-control-allow-origin") !== previewOrigin) {
    throw new Error(`${path}: preview CORS origin was not allowed`);
  }
  console.log(`PASS ${path} — ${body.data.length} ${label}; preview CORS allowed`);
}


const patchPreflight = await fetch(base + "/api/orders/00000000-0000-4000-8000-000000000000/status", {
  method: "OPTIONS",
  headers: {
    origin: previewOrigin,
    "access-control-request-method": "PATCH",
    "access-control-request-headers": "authorization,content-type"
  },
  signal: AbortSignal.timeout(15000)
});
const allowedMethods = patchPreflight.headers.get("access-control-allow-methods") || "";
const allowedHeaders = patchPreflight.headers.get("access-control-allow-headers") || "";
if (patchPreflight.status !== 204 ||
    patchPreflight.headers.get("access-control-allow-origin") !== previewOrigin ||
    !allowedMethods.split(",").map((value) => value.trim().toUpperCase()).includes("PATCH") ||
    !allowedHeaders.toLowerCase().includes("authorization") ||
    !allowedHeaders.toLowerCase().includes("content-type")) {
  throw new Error("PATCH order-status CORS preflight was not accepted by the TEST Worker.");
}
console.log("PASS PATCH order-status CORS preflight — preview origin, method and auth headers allowed");

console.log("KerjaMudah TEST API smoke checks passed.");
