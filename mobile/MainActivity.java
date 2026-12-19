package com.guohuiyuan.goquiz;

import android.app.Activity;
import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import android.webkit.*;
import android.widget.TextView;

public class MainActivity extends Activity {
    static { System.loadLibrary("quiz"); }
    private native String start(String directory);
    private ValueCallback<Uri[]> files;
    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        TextView label = new TextView(this);
        label.setGravity(android.view.Gravity.CENTER);
        label.setText("知晴 · 正在打开题库…");
        setContentView(label);
        new Thread(() -> {
            String base = start(getFilesDir().getPath());
            runOnUiThread(() -> {
                if (isFinishing() || isDestroyed()) return;
                if (base.isEmpty()) { label.setText("无法打开题库，请检查存储空间"); return; }
                WebView web = new WebView(this);
                web.getSettings().setJavaScriptEnabled(true);
                web.getSettings().setDomStorageEnabled(true);
                web.getSettings().setAllowFileAccess(false);
                web.setWebViewClient(new WebViewClient() {
                    @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
                        return !r.getUrl().toString().startsWith(base);
                    }
                });
                web.setWebChromeClient(new WebChromeClient() {
                    @Override public boolean onShowFileChooser(WebView v, ValueCallback<Uri[]> cb, FileChooserParams params) {
                        if (files != null) files.onReceiveValue(null);
                        files = cb;
                        startActivityForResult(new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("*/*"), 1);
                        return true;
                    }
                });
                setContentView(web);
                web.loadUrl(base);
            });
        }).start();
    }
    @Override protected void onActivityResult(int code, int result, Intent data) {
        super.onActivityResult(code, result, data);
        if (code == 1 && files != null) {
            files.onReceiveValue(WebChromeClient.FileChooserParams.parseResult(result, data));
            files = null;
        }
    }
}
