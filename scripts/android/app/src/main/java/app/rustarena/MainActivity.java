package app.rustarena;

import android.app.Activity;
import android.content.ContentValues;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Environment;
import android.print.PrintManager;
import android.provider.MediaStore;
import android.view.View;
import android.view.ViewGroup;
import android.view.WindowInsets;
import android.webkit.JavascriptInterface;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Toast;

import java.io.ByteArrayInputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.util.HashMap;
import java.util.Locale;
import java.util.Map;

/**
 * The whole RustArena site is bundled inside the APK (assets/, a copy of dist/), so the
 * app works fully offline: lessons, drills, word banks and saved progress all run from
 * local files. Only compiling code still needs the network, because that is done by the
 * remote Rust Playground over https; everything else opens in the user's browser.
 *
 * Assets are served under https://appassets.androidplatform.net, the conventional host
 * reserved for exactly this purpose, via shouldInterceptRequest. A real https origin
 * (not file://) keeps pushState routing, fetch() to the GitHub sync API, and
 * localStorage (where the site keeps progress) all working inside the WebView.
 *
 * window.RustArena (addJavascriptInterface) gives the site what a bare WebView lacks:
 * real file downloads, the system share sheet and printing.
 */
public class MainActivity extends Activity {
    private static final String HOST = "appassets.androidplatform.net";
    private static final String WEB_HOST = "rustarena.app";
    private static final String HOME = "https://" + HOST + "/";
    private static final int REQ_STORAGE = 1;

    private WebView web;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        web = new WebView(this);
        // Edge-to-edge is forced from Android 15 regardless of theme, so the WebView must
        // be inset manually or the page renders under the status bar.
        setContentView(web);
        View content = findViewById(android.R.id.content);
        content.setOnApplyWindowInsetsListener((v, insets) -> {
            WindowInsets i = (WindowInsets) insets;
            ViewGroup.MarginLayoutParams lp = (ViewGroup.MarginLayoutParams) v.getLayoutParams();
            lp.topMargin = i.getSystemWindowInsetTop();
            lp.bottomMargin = i.getSystemWindowInsetBottom();
            v.setLayoutParams(lp);
            return i.consumeSystemWindowInsets();
        });
        // Debug-signed sideload build: keep WebView DevTools (chrome://inspect) available.
        WebView.setWebContentsDebuggingEnabled(true);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setDatabaseEnabled(true);
        s.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        web.addJavascriptInterface(new Bridge(), "RustArena");
        web.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                Uri u = request.getUrl();
                String host = u.getHost();
                if (HOST.equals(host)) return false; // the site itself, always local
                if (WEB_HOST.equals(host)) { // rustarena.app links map to the bundled copy
                    view.loadUrl(HOME + u.getPath().replaceFirst("^/", ""));
                    return true;
                }
                // Real sites (playground, docs, GitHub) belong in the browser, not the app.
                startActivity(new Intent(Intent.ACTION_VIEW, u));
                return true;
            }

            @Override
            public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                Uri u = request.getUrl();
                if (!HOST.equals(u.getHost())) return null; // real network: playground, GitHub API, ...
                return serve(u.getPath(), request.isForMainFrame());
            }

            @Override
            public void onPageFinished(WebView view, String url) {
                findViewById(android.R.id.content).setVisibility(View.VISIBLE);
            }
        });

        if (savedInstanceState == null) {
            Uri deep = getIntent().getData(); // opened via a rustarena.app link (QR, transfer, ...)
            web.loadUrl(deep != null && WEB_HOST.equals(deep.getHost())
                    ? HOME + deep.getPath().replaceFirst("^/", "")
                    : HOME);
        } else {
            web.restoreState(savedInstanceState);
        }
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        Uri u = intent.getData(); // singleTop relaunch from a link while the app is open
        if (u != null && WEB_HOST.equals(u.getHost())) web.loadUrl(HOME + u.getPath().replaceFirst("^/", ""));
    }

    /**
     * Map one URL path to a bundled file. Route-like paths (no file extension) resolve to
     * the pre-rendered page directory (learn/x/ -> learn/x/index.html); a main-frame miss
     * falls back to the SPA index so React Router can still render the page; subresource
     * misses return 404 so a broken reference fails loudly instead of serving HTML as JS.
     */
    private WebResourceResponse serve(String rawPath, boolean mainFrame) {
        String p = rawPath == null ? "/" : rawPath;
        int q = p.indexOf('?');
        if (q >= 0) p = p.substring(0, q);
        p = p.replaceAll("^/+", "").replaceAll("/+$", "");

        // The service worker only adds startup cost here: everything it would cache is
        // already a local asset. 404 makes main.tsx's register() reject into its .catch().
        if (p.equals("sw.js")) return notFound();

        String last = p.substring(p.lastIndexOf('/') + 1);
        String[] candidates = last.indexOf('.') < 0 && !p.isEmpty()
                ? new String[]{p + "/index.html", p + ".html"}
                : new String[]{p};
        for (String c : candidates) {
            try {
                InputStream in = getAssets().open(c);
                return new WebResourceResponse(mimeOf(c), "utf-8", in);
            } catch (Exception ignored) {
            }
        }
        try {
            if (mainFrame) return new WebResourceResponse("text/html", "utf-8", getAssets().open("index.html"));
        } catch (Exception ignored) {
        }
        return notFound();
    }

    private WebResourceResponse notFound() {
        Map<String, String> h = new HashMap<>();
        h.put("Content-Length", "0");
        return new WebResourceResponse("text/plain", "utf-8", 404, "Not Found", h, new ByteArrayInputStream(new byte[0]));
    }

    private static String mimeOf(String asset) {
        String ext = asset.substring(asset.lastIndexOf('.') + 1).toLowerCase(Locale.ROOT);
        switch (ext) {
            case "html": return "text/html";
            case "js": case "mjs": return "text/javascript";
            case "css": return "text/css";
            case "json": case "webmanifest": return "application/json";
            case "png": return "image/png";
            case "svg": return "image/svg+xml";
            case "ico": return "image/x-icon";
            case "woff2": return "font/woff2";
            case "woff": return "font/woff";
            case "txt": return "text/plain";
            case "wasm": return "application/wasm";
            case "webp": return "image/webp";
            case "jpg": case "jpeg": return "image/jpeg";
            default: return "application/octet-stream";
        }
    }

    /**
     * window.RustArena, injected into every page. All calls arrive on the JavaBridge
     * thread, so anything touching the UI (share sheet, print) hops to the main thread.
     */
    private class Bridge {
        /** Save bytes to the system Downloads folder. name may contain subdirs; flattened. */
        @JavascriptInterface
        public void downloadFile(String name, String mime, String base64) {
            try {
                byte[] bytes = android.util.Base64.decode(base64, android.util.Base64.DEFAULT);
                if (Build.VERSION.SDK_INT >= 29) {
                    ContentValues v = new ContentValues();
                    v.put(MediaStore.Downloads.DISPLAY_NAME, name);
                    v.put(MediaStore.Downloads.MIME_TYPE, mime);
                    Uri uri = getContentResolver().insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, v);
                    if (uri == null) throw new Exception("Downloads unavailable");
                    try (OutputStream out = getContentResolver().openOutputStream(uri)) {
                        out.write(bytes);
                    }
                } else {
                    if (checkSelfPermission("android.permission.WRITE_EXTERNAL_STORAGE") != getPackageManager().PERMISSION_GRANTED) {
                        requestPermissions(new String[]{"android.permission.WRITE_EXTERNAL_STORAGE"}, REQ_STORAGE);
                        toast("Allow storage, then try again");
                        return;
                    }
                    File dir = Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOWNLOADS);
                    //noinspection deprecation
                    dir.mkdirs();
                    try (OutputStream out = new FileOutputStream(new File(dir, name))) {
                        out.write(bytes);
                    }
                }
                toast("Saved to Downloads: " + name);
            } catch (Exception e) {
                toast("Couldn't save " + name + ": " + e.getMessage());
            }
        }

        /** System share sheet with text (+ optional url). */
        @JavascriptInterface
        public void shareText(String text, final String url) {
            final Intent i = new Intent(Intent.ACTION_SEND);
            i.setType("text/plain");
            i.putExtra(Intent.EXTRA_TEXT, url == null ? text : text + " " + url);
            runOnUiThread(() -> startActivity(Intent.createChooser(i, "Share")));
        }

        /** System share sheet with a file from the page (certificate PNG, exported progress). */
        @JavascriptInterface
        public void shareFile(String name, String mime, String base64, String text) {
            try {
                File f = BridgeProvider.stage(getCacheDir(), name, android.util.Base64.decode(base64, android.util.Base64.DEFAULT));
                Uri uri = Uri.parse("content://" + BridgeProvider.AUTHORITY + "/" + f.getName());
                Intent i = new Intent(Intent.ACTION_SEND);
                i.setType(mime);
                i.putExtra(Intent.EXTRA_STREAM, uri);
                i.putExtra(Intent.EXTRA_TEXT, text == null ? "" : text);
                i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                runOnUiThread(() -> startActivity(Intent.createChooser(i, "Share")));
            } catch (Exception e) {
                toast("Couldn't share " + name + ": " + e.getMessage());
            }
        }

        /** The Android print flow (print to a printer or save as PDF), for the certificate page. */
        @JavascriptInterface
        public void print(final String jobName) {
            runOnUiThread(() -> {
                PrintManager pm = (PrintManager) getSystemService(PRINT_SERVICE);
                pm.print(jobName, web.createPrintDocumentAdapter(jobName), new android.print.PrintAttributes.Builder().build());
            });
        }

        private void toast(String msg) {
            runOnUiThread(() -> Toast.makeText(MainActivity.this, msg, Toast.LENGTH_LONG).show());
        }
    }

    @Override
    public void onRequestPermissionsResult(int code, String[] perms, int[] granted) {
        super.onRequestPermissionsResult(code, perms, granted);
        // Legacy-Android downloads: without the grant the page simply shows a message.
    }

    @Override
    protected void onSaveInstanceState(Bundle out) {
        super.onSaveInstanceState(out);
        web.saveState(out);
    }

    @Override
    public void onBackPressed() {
        if (web.canGoBack()) web.goBack();
        else super.onBackPressed();
    }
}