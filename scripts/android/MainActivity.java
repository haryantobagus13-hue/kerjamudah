package id.kerjamudah.app;

import android.app.AlertDialog;
import android.net.Uri;
import android.webkit.WebView;

import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onBackPressed() {
        if (getBridge() == null || getBridge().getWebView() == null) {
            super.onBackPressed();
            return;
        }

        WebView webView = getBridge().getWebView();
        webView.evaluateJavascript(
            "(function(){const dialog=document.querySelector('dialog[open]');if(dialog){dialog.close();return true;}return false;})()",
            result -> {
                if (!"true".equals(result)) {
                    handleBackNavigation(webView);
                }
            }
        );
    }

    private void handleBackNavigation(WebView webView) {
        Uri currentUri = Uri.parse(webView.getUrl() == null ? "" : webView.getUrl());
        String path = currentUri.getPath();
        boolean isHome = path == null || path.isEmpty() || "/".equals(path) || path.endsWith("/index.html");
        boolean isLogin = path != null && path.endsWith("/login.html");
        String fragment = currentUri.getFragment();
        boolean isHomeRoot = isHome && (fragment == null || fragment.isEmpty() || "beranda".equals(fragment));
        boolean isLoginRoot = isLogin && (fragment == null || fragment.isEmpty());

        if (isHomeRoot || isLoginRoot) {
            new AlertDialog.Builder(this)
                .setTitle("Ingin keluar dari KerjaMudah?")
                .setMessage("Apakah kamu yakin ingin keluar dari aplikasi? Kamu bisa kembali kapan saja.")
                .setNegativeButton("Tetap di Aplikasi", (dialog, which) -> dialog.dismiss())
                .setPositiveButton("Ya, Keluar", (dialog, which) -> finish())
                .setCancelable(true)
                .show();
            return;
        }

        if (webView.canGoBack()) {
            webView.goBack();
        } else {
            webView.loadUrl("https://localhost/index.html");
        }
    }
}
