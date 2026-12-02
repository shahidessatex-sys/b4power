package app.ironform.gym;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.graphics.Color;
import android.net.Uri;
import android.os.Bundle;
import android.view.Gravity;
import android.view.View;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Button;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.TextView;
import android.widget.Toast;

public final class MainActivity extends Activity {
    private final Uri site = Uri.parse(BuildSite.URL);
    private WebView dashboard;
    private LinearLayout offline;

    @Override public void onCreate(Bundle savedState) {
        super.onCreate(savedState);
        int background = Color.rgb(17, 17, 18);
        getWindow().setStatusBarColor(background);
        getWindow().setNavigationBarColor(background);
        FrameLayout root = new FrameLayout(this);
        root.setBackgroundColor(background);
        dashboard = new WebView(this);
        dashboard.setBackgroundColor(background);
        WebSettings settings = dashboard.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        settings.setUserAgentString(settings.getUserAgentString() + " IronformAndroid/1.0");
        dashboard.setWebViewClient(new WebViewClient() {
            @Override public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                return request.isForMainFrame() && openExternal(request.getUrl());
            }
            @Override public boolean shouldOverrideUrlLoading(WebView view, String url) {
                return openExternal(Uri.parse(url));
            }
            @Override public void onReceivedError(WebView view, WebResourceRequest request, WebResourceError error) {
                if (request.isForMainFrame()) offline.setVisibility(View.VISIBLE);
            }
        });
        root.addView(dashboard, new FrameLayout.LayoutParams(-1, -1));
        offline = new LinearLayout(this);
        offline.setBackgroundColor(background);
        offline.setOrientation(LinearLayout.VERTICAL);
        offline.setGravity(Gravity.CENTER);
        offline.setPadding(32, 32, 32, 32);
        TextView message = new TextView(this);
        message.setText("Couldn’t reach B4 Power. Check your internet connection.");
        message.setTextColor(Color.WHITE);
        message.setTextSize(17);
        message.setGravity(Gravity.CENTER);
        offline.addView(message);
        Button retry = new Button(this);
        retry.setText("Try again");
        retry.setOnClickListener(view -> {
            offline.setVisibility(View.GONE);
            dashboard.loadUrl(BuildSite.URL);
        });
        offline.addView(retry);
        offline.setVisibility(View.GONE);
        root.addView(offline, new FrameLayout.LayoutParams(-1, -1));
        setContentView(root);
        if (savedState == null || dashboard.restoreState(savedState) == null) dashboard.loadUrl(BuildSite.URL);
    }

    private boolean openExternal(Uri destination) {
        if (!"https".equals(destination.getScheme())) return true;
        if (site.getHost().equalsIgnoreCase(destination.getHost()) && site.getPort() == destination.getPort()) return false;
        try {
            startActivity(new Intent(Intent.ACTION_VIEW, destination));
        } catch (ActivityNotFoundException exception) {
            Toast.makeText(this, "No app can open this link.", Toast.LENGTH_SHORT).show();
        }
        return true;
    }

    @Override public void onBackPressed() {
        if (dashboard.canGoBack()) dashboard.goBack();
        else super.onBackPressed();
    }

    @Override protected void onSaveInstanceState(Bundle state) {
        dashboard.saveState(state);
        super.onSaveInstanceState(state);
    }
}
