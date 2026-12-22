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
    private String templateURL;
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
                templateURL = base+"template.xlsx";
                web.setDownloadListener((url, ua, disposition, mime, length) -> {
                    if (!url.equals(templateURL)) return;
                    startActivityForResult(new Intent(Intent.ACTION_CREATE_DOCUMENT)
                        .addCategory(Intent.CATEGORY_OPENABLE)
                        .setType("application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")
                        .putExtra(Intent.EXTRA_TITLE, "知晴题库模板.xlsx"), 2);
                });
                web.setWebChromeClient(new WebChromeClient() {
                    @Override public boolean onShowFileChooser(WebView v, ValueCallback<Uri[]> cb, FileChooserParams params) {
                        if (files != null) files.onReceiveValue(null);
                        files = cb;
                        startActivityForResult(new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("*/*")
                            .putExtra(Intent.EXTRA_ALLOW_MULTIPLE, params.getMode() == FileChooserParams.MODE_OPEN_MULTIPLE), 1);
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
            if (result == RESULT_OK && data != null && data.getClipData() != null) {
                android.content.ClipData clip = data.getClipData();
                Uri[] list = new Uri[clip.getItemCount()];
                for (int i = 0; i < list.length; i++) list[i] = clip.getItemAt(i).getUri();
                files.onReceiveValue(list);
            } else {
                files.onReceiveValue(WebChromeClient.FileChooserParams.parseResult(result, data));
            }
            files = null;
        } else if (code == 2 && result == RESULT_OK && data != null && data.getData() != null) {
            Uri destination = data.getData();
            new Thread(() -> {
                try (java.io.InputStream in = new java.net.URL(templateURL).openStream();
                     java.io.OutputStream out = getContentResolver().openOutputStream(destination)) {
                    byte[] buffer = new byte[8192];
                    int n;
                    while ((n = in.read(buffer)) > 0) out.write(buffer, 0, n);
                } catch (Exception e) {
                    runOnUiThread(() -> android.widget.Toast.makeText(this, "模板保存失败，请重试", android.widget.Toast.LENGTH_LONG).show());
                }
            }).start();
        }
    }
}
