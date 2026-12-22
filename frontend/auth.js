const useTestApi=location.hostname.includes("feat-social-purple-redesign")||location.hostname==="feat-profile-ui-foundation.kerjamudah.pages.dev"||location.hostname==="feat-beranda-final-rebuild.kerjamudah.pages.dev"||location.hostname==="localhost"||location.protocol==="capacitor:";
const API_BASE=window.KERJAMUDAH_API_BASE||(useTestApi?"https://kerjamudah-api-test.haryantobagus13.workers.dev":"https://kerjamudah-api.haryantobagus13.workers.dev");
const pageName = location.pathname.replace(/\/+$/, "").split("/").pop().toLowerCase();
const registerForm = document.getElementById("registerForm");
const loginForm = document.getElementById("loginForm");
// Utamakan formulir yang benar-benar ada di halaman. Ini tetap benar
// untuk URL /register, /register.html, /login, maupun /login.html.
const kind = registerForm ? "register" : loginForm ? "login" : (pageName === "register" || pageName === "register.html" ? "register" : "login");
const form = registerForm || loginForm;
const statusEl = document.querySelector("#status");

// Simpan sementara nama/email/telepon pada tab ini agar tidak hilang
// bila halaman perlu dimuat ulang. Kata sandi tidak pernah disimpan.
const draftKey = "km_register_draft";
const draftFields = ["full_name", "email", "phone"];
if (kind === "register" && form) {
  try {
    const saved = JSON.parse(sessionStorage.getItem(draftKey) || "{}");
    draftFields.forEach((name) => {
      const field = form.elements.namedItem(name);
      if (field && !field.value && typeof saved[name] === "string") {
        field.value = saved[name];
      }
    });
  } catch {}
  const saveDraft = () => {
    const draft = {};
    draftFields.forEach((name) => {
      const field = form.elements.namedItem(name);
      if (field) draft[name] = field.value;
    });
    try { sessionStorage.setItem(draftKey, JSON.stringify(draft)); } catch {}
  };
  draftFields.forEach((name) => {
    form.elements.namedItem(name)?.addEventListener("input", saveDraft);
    form.elements.namedItem(name)?.addEventListener("change", saveDraft);
  });
}
if (!form && statusEl) {
  statusEl.textContent = "Formulir tidak cocok dengan halaman ini. Muat ulang halaman atau buka halaman masuk/daftar yang benar.";
}
const submitButton = form?.querySelector('button[type="submit"]');

document.querySelectorAll("[data-toggle]").forEach((button) => {
  button.addEventListener("click", () => {
    const input = document.getElementById(button.dataset.toggle);
    if (!input) return;
    const show = input.type === "password";
    input.type = show ? "text" : "password";
    button.textContent = show ? "Sembunyi" : "Lihat";
    button.setAttribute("aria-label", show ? "Sembunyikan kata sandi" : "Tampilkan kata sandi");
  });
});

const passwordInput = document.querySelector("#newPassword");
const confirmInput = document.querySelector("#confirmPassword");
const matchHelp = document.querySelector("#passwordMatch");

function checkPasswordMatch() {
  if (!passwordInput || !confirmInput || !matchHelp) return true;
  if (!confirmInput.value) {
    matchHelp.textContent = "Ketik kata sandi yang sama seperti kolom di atas.";
    matchHelp.style.color = "";
    confirmInput.setCustomValidity("");
    return false;
  }
  const matches = passwordInput.value === confirmInput.value;
  matchHelp.textContent = matches ? "Kata sandi sudah sama." : "Kata sandi belum sama. Periksa kembali.";
  matchHelp.style.color = matches ? "#287a45" : "#b42318";
  confirmInput.setCustomValidity(matches ? "" : "Kata sandi dan ulangannya harus sama.");
  return matches;
}
passwordInput?.addEventListener("input", checkPasswordMatch);
confirmInput?.addEventListener("input", checkPasswordMatch);

form?.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (!form.reportValidity()) return;

  const formData = new FormData(form);
  const body = kind === "register"
    ? {
        full_name: String(formData.get("full_name") || "").trim(),
        email: String(formData.get("email") || "").trim(),
        phone: String(formData.get("phone") || "").trim(),
        password: String(formData.get("password") || "")
      }
    : {
        email: String(formData.get("email") || "").trim(),
        password: String(formData.get("password") || "")
      };

  if (kind === "register" && body.password !== String(formData.get("confirm_password") || "")) {
    checkPasswordMatch();
    confirmInput?.focus();
    return;
  }

  if (submitButton) submitButton.disabled = true;
  if (statusEl) statusEl.textContent = kind === "register" ? "Sedang membuat akun..." : "Sedang memeriksa akun...";

  try {
    let response;
    try {
      response = await fetch(API_BASE + "/api/auth/" + kind, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body)
      });
    } catch {
      throw new Error("Koneksi ke server gagal. Periksa internet, lalu coba lagi. Jika internet lancar, halaman uji mungkin belum terhubung ke server.");
    }

    const result = await response.json().catch(() => null);
    if (!result || typeof result !== "object") {
      throw new Error("Server mengirim jawaban yang tidak dapat dibaca. Coba beberapa saat lagi.");
    }
    if (!response.ok || result.ok !== true || !result.data?.token) {
      throw new Error(result.message || "Permintaan belum berhasil. Periksa data lalu coba lagi.");
    }

    // Simpan token sesi dan data profil saja, bukan kata sandi.
    if (kind === "register") {
      try { sessionStorage.removeItem(draftKey); } catch {}
    }
    localStorage.setItem("km_token", result.data.token);
    if (result.data.refresh_token) localStorage.setItem("km_refresh_token", result.data.refresh_token);
    if (result.data.user) localStorage.setItem("km_user", JSON.stringify(result.data.user));
    if (statusEl) statusEl.textContent = "Berhasil. Membuka Beranda...";
    const requested = new URLSearchParams(location.search).get("next") || localStorage.getItem("km_after_login") || "./index.html";
    const destination = window.KM_SESSION?.safeNext(requested) || "./index.html";
    localStorage.removeItem("km_after_login");
    location.replace(destination);
  } catch (error) {
    if (statusEl) statusEl.textContent = error.message || "Terjadi kendala. Silakan coba lagi.";
  } finally {
    if (submitButton) submitButton.disabled = false;
  }
});
