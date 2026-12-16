package com.janferri.trescoroas.conquista;

import android.app.Activity;
import android.app.AlertDialog;
import android.graphics.Color;
import android.os.Build;
import android.os.Bundle;
import android.view.View;
import android.view.DisplayCutout;
import android.webkit.*;
import android.widget.FrameLayout;
import java.io.*;
import java.util.Collections;

public final class GameActivity extends Activity {
    private static final String HOST = "appassets.androidplatform.net";
    private static final String HOME = "https://" + HOST + "/index.html";
    private WebView game;
    private FrameLayout root;

    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        root = new FrameLayout(this);
        root.setBackgroundColor(Color.rgb(9,26,35));
        if (Build.VERSION.SDK_INT >= 28) {
            root.setOnApplyWindowInsetsListener((v, insets) -> {
                DisplayCutout notch = insets.getDisplayCutout();
                if (notch != null) v.setPadding(notch.getSafeInsetLeft(),notch.getSafeInsetTop(),notch.getSafeInsetRight(),notch.getSafeInsetBottom());
                else v.setPadding(0,0,0,0);
                return insets;
            });
        }
        setContentView(root);
        startGame();
    }
    private void startGame() {
        WebView w = new WebView(this);
        game = w;
        w.setBackgroundColor(Color.rgb(9,26,35));
        w.setOverScrollMode(View.OVER_SCROLL_NEVER);
        w.setVerticalScrollBarEnabled(false);
        w.setHorizontalScrollBarEnabled(false);
        WebSettings p = w.getSettings();
        p.setJavaScriptEnabled(true);
        p.setDomStorageEnabled(true);
        p.setSupportZoom(false);
        p.setTextZoom(100);
        p.setAllowFileAccess(false);
        p.setAllowContentAccess(false);
        p.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        p.setCacheMode(WebSettings.LOAD_NO_CACHE);
        p.setMediaPlaybackRequiresUserGesture(true);
        w.setWebChromeClient(new WebChromeClient());
        w.setWebViewClient(new WebViewClient(){
            @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
                return !HOME.equals(r.getUrl().toString()) && !(HOME+"#treino-piratas").equals(r.getUrl().toString());
            }
            @Override public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest req) {
                android.net.Uri uri = req.getUrl();
                String path = uri.getPath();
                if (!"https".equals(uri.getScheme()) || !HOST.equals(uri.getAuthority()) ||
                    !"GET".equals(req.getMethod()) || path == null || !path.startsWith("/") ||
                    path.contains("..") || path.contains("\\") || path.indexOf(0)>=0) return absent();
                String name = path.equals("/") ? "index.html" : path.substring(1);
                String mime;
                if (name.endsWith(".js")) mime="application/javascript";
                else if (name.endsWith(".html")) mime="text/html";
                else if (name.endsWith(".css")) mime="text/css";
                else if (name.endsWith(".json")) mime="application/json";
                else if (name.endsWith(".glb")) mime="model/gltf-binary";
                else if (name.endsWith(".bin")) mime="application/octet-stream";
                else if (name.endsWith(".webp")) mime="image/webp";
                else return absent();
                try {
                    InputStream in = getAssets().open("game/"+name);
                    boolean text = mime.startsWith("text/") || name.endsWith(".js") || name.endsWith(".json");
                    return new WebResourceResponse(mime,text?"UTF-8":null,200,"OK",
                        Collections.singletonMap("Cache-Control","no-store"), in);
                } catch (IOException e) { return absent(); }
            }
            private WebResourceResponse absent() {
                return new WebResourceResponse("text/plain","UTF-8",404,"Not Found",
                    Collections.emptyMap(),new ByteArrayInputStream(new byte[0]));
            }
            @Override public boolean onRenderProcessGone(WebView dead, RenderProcessGoneDetail detail) {
                root.removeView(dead);
                dead.destroy();
                game=null;
                if (!isFinishing() && !isDestroyed()) new AlertDialog.Builder(GameActivity.this)
                    .setTitle("Três Coroas").setMessage("A tela 3D foi interrompida. Feche outros aplicativos e reabra o jogo para carregar sua última partida salva.")
                    .setPositiveButton("Reabrir",(d,i)->startGame()).setNegativeButton("Sair",(d,i)->finish())
                    .setCancelable(false).show();
                return true;
            }
        });
        root.addView(w, FrameLayout.LayoutParams.MATCH_PARENT,FrameLayout.LayoutParams.MATCH_PARENT);
        w.loadUrl(HOME);
    }
    @Override public void onWindowFocusChanged(boolean focus) {
        super.onWindowFocusChanged(focus);
        if (focus) getWindow().getDecorView().setSystemUiVisibility(
            View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION |
            View.SYSTEM_UI_FLAG_FULLSCREEN | View.SYSTEM_UI_FLAG_LAYOUT_STABLE |
            View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN);
    }
    @Override public void onBackPressed() {
        if (game==null) { finish();return; }
        game.evaluateJavascript("window.voltarAndroid ? window.voltarAndroid() : false", value -> {
            if (!"true".equals(value) && !isFinishing()) moveTaskToBack(true);
        });
    }
    @Override protected void onPause() {
        if (game!=null) {
            game.evaluateJavascript("window.pausarAndroid && window.pausarAndroid()",null);
            game.onPause();
        }
        super.onPause();
    }
    @Override protected void onResume() {
        super.onResume();
        if(game!=null)game.onResume();
    }
    @Override protected void onDestroy() {
        if (game!=null) {
            root.removeView(game);
            game.destroy();
            game=null;
        }
        super.onDestroy();
    }
}
