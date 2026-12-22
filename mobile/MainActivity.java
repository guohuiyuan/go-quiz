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
                        if (r.isForMainFrame() && r.getUrl().toString().equals(base + "updates/android-install")) {
                            installUpdate();
                            return true;
                        }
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
    private static final String APK = "go-quiz-android-arm64.apk";
    private static final String APK_TYPE = "application/vnd.android.package-archive";
    private static final Uri UPDATE_URI = Uri.parse("content://com.guohuiyuan.goquiz.updates/" + APK);

    private void installUpdate() {
        try {
            if (!getPackageManager().canRequestPackageInstalls()) {
                startActivityForResult(new Intent(android.provider.Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                    Uri.parse("package:" + getPackageName())), 3);
                return;
            }
            startActivity(new Intent(Intent.ACTION_VIEW).setDataAndType(UPDATE_URI, APK_TYPE)
                .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION));
        } catch (RuntimeException e) {
            android.widget.Toast.makeText(this, "无法打开系统安装器，请手动更新", android.widget.Toast.LENGTH_LONG).show();
        }
    }

    // Only the verified APK is available to the system installer.
    public static final class UpdateProvider extends android.content.ContentProvider {
        @Override public boolean onCreate() { return true; }
        private java.io.File file(Uri uri) {
            if (!UPDATE_URI.equals(uri)) throw new IllegalArgumentException();
            return new java.io.File(getContext().getFilesDir(), "updates/" + APK);
        }
        @Override public String getType(Uri uri) { return UPDATE_URI.equals(uri) ? APK_TYPE : null; }
        @Override public android.os.ParcelFileDescriptor openFile(Uri uri, String mode) throws java.io.FileNotFoundException {
            if (!"r".equals(mode)) throw new java.io.FileNotFoundException();
            return android.os.ParcelFileDescriptor.open(file(uri), android.os.ParcelFileDescriptor.MODE_READ_ONLY);
        }
        @Override public android.database.Cursor query(Uri uri, String[] projection, String selection, String[] args, String sort) {
            java.io.File apk = file(uri);
            String[] columns = projection != null ? projection : new String[]{"_display_name", "_size"};
            android.database.MatrixCursor cursor = new android.database.MatrixCursor(columns);
            android.database.MatrixCursor.RowBuilder row = cursor.newRow();
            for (String column : columns) {
                if ("_display_name".equals(column)) row.add(APK);
                else if ("_size".equals(column)) row.add(apk.length());
                else row.add(null);
            }
            return cursor;
        }
        @Override public Uri insert(Uri uri, android.content.ContentValues values) { throw new UnsupportedOperationException(); }
        @Override public int update(Uri uri, android.content.ContentValues values, String s, String[] args) { throw new UnsupportedOperationException(); }
        @Override public int delete(Uri uri, String s, String[] args) { throw new UnsupportedOperationException(); }
    }

    @Override protected void onActivityResult(int code, int result, Intent data) {
        super.onActivityResult(code, result, data);
        if (code == 3 && getPackageManager().canRequestPackageInstalls()) installUpdate();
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
