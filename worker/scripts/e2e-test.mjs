const base = (process.env.API_BASE || "https://kerjamudah-api-test.haryantobagus13.workers.dev").replace(/\/$/, "");
const runId = crypto.randomUUID();
const password = "KM-Test-" + crypto.randomUUID() + "-A9!";
const employerEmail = `qa-employer-${runId}@example.com`;
const applicantEmail = `qa-applicant-${runId}@example.com`;
const checks = [];

async function call(path, { method = "GET", token, body, expected = 200 } = {}) {
  const headers = {};
  if (token) headers.authorization = "Bearer " + token;
  if (body !== undefined) headers["content-type"] = "application/json";
  const response = await fetch(base + path, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
    signal: AbortSignal.timeout(15000)
  });
  const data = await response.json().catch(() => null);
  if (response.status !== expected) {
    throw new Error(`${method} ${path}: expected HTTP ${expected}, received ${response.status}; ${data?.message || "no API message"}`);
  }
  if (expected >= 200 && expected < 300 && data?.ok !== true) {
    throw new Error(`${method} ${path}: API did not return ok=true`);
  }
  return { response, data };
}
function pass(label) {
  checks.push(label);
  console.log("PASS " + label);
}

const categories = await call("/api/job-categories");
const category = categories.data.data.find((item) => item.slug !== "lainnya") || categories.data.data[0];
if (!category) throw new Error("No active job category is available.");
pass("active job categories are readable");

const employer = await call("/api/auth/register", {
  method: "POST", expected: 201,
  body: { full_name: "QA Employer", email: employerEmail, password, phone: "080000000001" }
});
const applicant = await call("/api/auth/register", {
  method: "POST", expected: 201,
  body: { full_name: "QA Applicant", email: applicantEmail, password, phone: "080000000002" }
});
const employerToken = employer.data.data.token;
const applicantToken = applicant.data.data.token;
if (!employerToken || !applicantToken) throw new Error("Registration did not return authentication tokens.");
pass("two isolated QA accounts can register");

await call("/api/auth/register", {
  method: "POST", expected: 409,
  body: { full_name: "QA Employer", email: employerEmail, password, phone: "" }
});
pass("duplicate registration is rejected");

const me = await call("/api/me", { token: applicantToken });
if (me.data.data.email !== applicantEmail) throw new Error("Authenticated identity did not match applicant.");
await call("/api/me", { expected: 401 });
pass("authentication and protected identity endpoint work");

await call("/api/profile", {
  method: "PUT", token: applicantToken,
  body: {
    full_name: "QA Applicant Updated", phone: "080000000002",
    bio: "Profil pengujian KerjaMudah.", city: "Jakarta",
    province: "DKI Jakarta", education_level: "Tidak sekolah",
    education_detail: "", skills: ["Komunikasi", "Administrasi"],
    experience_summary: "Pengalaman pengujian aplikasi.", preferred_language: "id"
  }
});
const profile = await call("/api/profile", { token: applicantToken });
if (profile.data.data.education_level !== "Tidak sekolah" || profile.data.data.city !== "Jakarta") {
  throw new Error("Profile update did not persist the expected education and location.");
}
pass("profile update persists optional education and location");

const invalidJob = await call("/api/jobs", {
  method: "POST", token: employerToken, expected: 400,
  body: {
    title: "QA invalid salary", description: "Deskripsi pengujian lowongan dengan rentang gaji tidak valid.",
    category_id: category.id, salary_min: 9000000, salary_max: 1000000
  }
});
if (!/gaji/i.test(invalidJob.data.message || "")) throw new Error("Invalid salary range did not return a useful validation message.");
pass("invalid salary range is rejected");

const jobTitle = "QA KerjaMudah " + runId.slice(0, 8);
const createdJob = await call("/api/jobs", {
  method: "POST", token: employerToken, expected: 201,
  body: {
    category_id: category.id, title: jobTitle,
    description: "Lowongan pengujian otomatis untuk memeriksa alur publikasi dan lamaran.",
    requirements: "Teliti dan komunikatif.", employment_type: "full_time",
    workplace_type: "remote", city: "Jakarta", province: "DKI Jakarta",
    salary_min: 5000000, salary_max: 7000000, salary_period: "month"
  }
});
const jobId = createdJob.data.data.id;
if (!jobId) throw new Error("Job creation did not return an ID.");
const listing = await call("/api/jobs?q=" + encodeURIComponent(jobTitle));
if (!listing.data.data.some((item) => item.id === jobId)) throw new Error("Published job was not visible in public search.");
await call("/api/jobs/" + jobId);
pass("employer can publish a job and it appears in public search/detail");

await call("/api/applications", {
  method: "POST", token: employerToken, expected: 400,
  body: { job_id: jobId, cover_letter: "Test self application." }
});
pass("employer cannot apply to own job");

const application = await call("/api/applications", {
  method: "POST", token: applicantToken, expected: 201,
  body: { job_id: jobId, cover_letter: "Saya tertarik dengan lowongan pengujian ini." }
});
const applicationId = application.data.data.id;
if (!applicationId) throw new Error("Application creation did not return an ID.");

await call("/api/applications", {
  method: "POST", token: applicantToken, expected: 409,
  body: { job_id: jobId, cover_letter: "Duplicate application." }
});
const myApplications = await call("/api/applications", { token: applicantToken });
if (!myApplications.data.data.some((item) => item.id === applicationId)) throw new Error("Applicant history did not include the submitted application.");
pass("applicant can apply once and view application history");

const employerJobs = await call("/api/employer/jobs", { token: employerToken });
if (!employerJobs.data.data.some((item) => item.id === jobId && Number(item.applicant_count) === 1)) {
  throw new Error("Employer job dashboard did not report the submitted applicant.");
}
const applicants = await call("/api/jobs/" + jobId + "/applications", { token: employerToken });
if (!applicants.data.data.some((item) => item.id === applicationId)) throw new Error("Employer applicant list did not include the application.");
await call("/api/jobs/" + jobId + "/applications", { token: applicantToken, expected: 404 });
pass("employer can view applicants; non-owner access is denied");

await call("/api/applications/" + applicationId + "/status", {
  method: "PATCH", token: employerToken,
  body: { status: "shortlisted", employer_note: "QA status transition." }
});
const updatedHistory = await call("/api/applications", { token: applicantToken });
if (updatedHistory.data.data.find((item) => item.id === applicationId)?.status !== "shortlisted") {
  throw new Error("Applicant did not see the employer's status update.");
}
await call("/api/applications/" + applicationId + "/status", {
  method: "PATCH", token: applicantToken, expected: 404,
  body: { status: "accepted" }
});
pass("employer can update application status; applicant cannot");

await call("/api/jobs/" + jobId + "/status", {
  method: "PATCH", token: employerToken,
  body: { status: "paused" }
});
const pausedListing = await call("/api/jobs?q=" + encodeURIComponent(jobTitle));
if (pausedListing.data.data.some((item) => item.id === jobId)) throw new Error("Paused job remained visible in public search.");
await call("/api/jobs/" + jobId + "/status", {
  method: "PATCH", token: employerToken,
  body: { status: "open" }
});
const reopenedListing = await call("/api/jobs?q=" + encodeURIComponent(jobTitle));
if (!reopenedListing.data.data.some((item) => item.id === jobId)) throw new Error("Reopened job was not visible in public search.");
pass("employer can pause and reopen a job");

const serviceCategories = await call("/api/categories");
const services = await call("/api/services");
if (!Array.isArray(serviceCategories.data.data) || !Array.isArray(services.data.data)) {
  throw new Error("Service marketplace endpoints did not return arrays.");
}
pass("service marketplace category and listing endpoints are readable");

console.log(`KerjaMudah TEST end-to-end checks passed: ${checks.length}.`);
console.log("QA cleanup identifiers (TEST database only):", JSON.stringify({ employerEmail, applicantEmail, jobId, applicationId }));
