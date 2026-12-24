(() => {
  const config = window.KM_ADSENSE || {};
  const publisherId = String(config.publisherId || "").trim();
  if (!/^ca-pub-\\d{16}$/.test(publisherId) || config.autoAds !== true) return;
  if (document.querySelector('script[data-km-adsense="true"]')) return;
  const script = document.createElement("script");
  script.async = true;
  script.crossOrigin = "anonymous";
  script.dataset.kmAdsense = "true";
  script.src = "https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=" + encodeURIComponent(publisherId);
  document.head.appendChild(script);
})();
