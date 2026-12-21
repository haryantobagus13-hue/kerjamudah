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

console.log("KerjaMudah TEST API smoke checks passed.");
