import { chromium } from "playwright";

const base = process.env.PREVIEW_URL || "https://feat-profile-ui-foundation.kerjamudah.pages.dev";
const widths = [360, 390, 768, 1024, 1440];
const browser = await chromium.launch({ headless: true });
const failures = [];
const pageErrors = [];
const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
page.on("pageerror", error => pageErrors.push(error.message));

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
      failures.push(`${path} overflows horizontally at ${width}px (content ${result.content}px)`);
    }
  }
  console.log(`PASS responsive ${path} at ${widths.join(", ")}px`);
}

try {
  await checkResponsive("/", ["#searchInput", "#categories", "#services"]);
  await page.waitForFunction(() => document.querySelectorAll("#categories .category").length > 0, null, { timeout: 15000 });
  await page.waitForFunction(() => document.querySelectorAll("#services .service-card, #services .empty").length > 0, null, { timeout: 15000 });
  if (!await page.locator('a[href="./login.html"]').count()) failures.push("Homepage is missing the login link.");
  if (!await page.locator('a[href="./register.html"]').count()) failures.push("Homepage is missing the registration link.");

  await checkResponsive("/jobs.html", ["#jobQuery", "#jobList"]);
  await page.waitForFunction(() => /lowongan ditemukan/.test(document.querySelector("#jobCount")?.textContent || ""), null, { timeout: 20000 });
  if (await page.locator("#jobList .job-card").count() === 0) failures.push("Job list loaded without any job cards on the TEST preview.");

  await checkResponsive("/login.html", ["#loginForm"]);
  await page.locator('[data-toggle="loginPassword"]').click();
  if (await page.locator("#loginPassword").getAttribute("type") !== "text") failures.push("Login password visibility toggle did not work.");

  await checkResponsive("/register.html", ["#registerForm"]);
  await page.locator('[data-toggle="newPassword"]').click();
  if (await page.locator("#newPassword").getAttribute("type") !== "text") failures.push("Registration password visibility toggle did not work.");
  if (!await page.locator("#confirmPassword").count()) failures.push("Registration confirmation password field is missing.");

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
