package app.rustarena;

import android.app.Activity;
import android.net.Uri;
import android.os.Bundle;
import android.view.View;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

/**
 * The whole RustArena site is a static PWA, so the app is a fullscreen WebView over
 * https://rustarena.app with back-button navigation and no browser chrome. Code still
 * runs on the remote Rust Playground, so the app needs the network; offline it shows
 * the site's own service-worker cache or Android's error page.
 */
public class MainActivity extends Activity {
    private static final String HOME = "https://rustarena.app";
    private WebView web;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        web = new WebView(this);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setDatabaseEnabled(true);
        // The site sends the Rust code to play.rust-lang.org over https; a mixed-content
        // block would break grading if any subresource ever slipped to http.
        s.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        web.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                Uri u = request.getUrl();
                String host = u.getHost();
                // Stay inside the app for the site itself; external links open in the browser.
                return host != null && !host.endsWith("rustarena.app");
            }

            @Override
            public void onPageFinished(WebView view, String url) {
                findViewById(android.R.id.content).setVisibility(View.VISIBLE);
            }
        });
        setContentView(web);
        if (savedInstanceState == null) web.loadUrl(HOME);
        else web.restoreState(savedInstanceState);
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