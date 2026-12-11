package com.sand.lucky;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.view.View;
import android.view.Window;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.webkit.WebChromeClient;
import android.widget.Toast;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

public class MainActivity extends Activity {

    private WebView webView;
    private long lastBack = 0;
    private final Handler mainHandler = new Handler(Looper.getMainLooper());
    private static final String DATA_URL = "https://top.2030kkj.com:2035/lotteryrecord/h5/lottery/search?lotteryType=2&pageNo=1&pageSize=500";
    private static final String FALLBACK_URL = "https://2026kj.zkclhb.com:2026/am.html"; // 旧源，仅兑底
    private static final long SYNC_INTERVAL_MS = 2 * 60 * 1000; // 2分钟

    @SuppressLint("SetJavaScriptEnabled")
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        requestWindowFeature(Window.FEATURE_NO_TITLE);
        getWindow().setFlags(
            WindowManager.LayoutParams.FLAG_FULLSCREEN,
            WindowManager.LayoutParams.FLAG_FULLSCREEN);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);

        webView = new WebView(this);
        WebSettings ws = webView.getSettings();
        ws.setJavaScriptEnabled(true);
        ws.setDomStorageEnabled(true);
        ws.setAllowFileAccess(true);
        ws.setAllowContentAccess(true);
        ws.setCacheMode(WebSettings.LOAD_DEFAULT);
        ws.setUseWideViewPort(true);
        ws.setLoadWithOverviewMode(true);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.LOLLIPOP) {
            ws.setMixedContentMode(WebSettings.MIXED_CONTENT_ALWAYS_ALLOW);
        }

        webView.setBackgroundColor(0xFF070B14);
        webView.addJavascriptInterface(new Bridge(), "Android");
        webView.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, String url) {
                return false;
            }
        });
        webView.setWebChromeClient(new WebChromeClient());
        webView.loadUrl("file:///android_asset/index.html");
        setContentView(webView);
        hideUI();

        // 页面加载完后先同步一次，然后每5分钟原生拉数据
        webView.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, String url) {
                return false;
            }
            @Override
            public void onPageFinished(WebView view, String url) {
                super.onPageFinished(view, url);
                triggerSync();
            }
        });

        // 周期同步（App 打开期间）
        mainHandler.postDelayed(new Runnable() {
            @Override
            public void run() {
                triggerSync();
                mainHandler.postDelayed(this, SYNC_INTERVAL_MS);
            }
        }, SYNC_INTERVAL_MS);
    }

    private void triggerSync() {
        new Thread(new Runnable() {
            @Override
            public void run() {
                String json = null;
                // 主通道：开奖 JSON API
                String body = fetchUrl(DATA_URL);
                if (body != null) json = parseLotteryJson(body);
                // 兑底：旧 HTML 源
                if (json == null) {
                    String html = fetchUrl(FALLBACK_URL);
                    if (html != null) json = parseHistory(html);
                }
                if (json != null && !json.isEmpty()) {
                    final String fjson = json;
                    mainHandler.post(new Runnable() {
                        @Override
                        public void run() {
                            if (webView != null) {
                                webView.evaluateJavascript(
                                    "if(window.__nativeSync)window.__nativeSync(" + fjson + ");", null);
                            }
                        }
                    });
                }
            }
        }).start();
    }

    private String fetchUrl(String urlStr) {
        HttpURLConnection conn = null;
        try {
            URL url = new URL(urlStr);
            conn = (HttpURLConnection) url.openConnection();
            conn.setConnectTimeout(12000);
            conn.setReadTimeout(15000);
            conn.setRequestMethod("GET");
            conn.setRequestProperty("User-Agent",
                "Mozilla/5.0 (Linux; Android 13) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36");
            conn.setRequestProperty("Accept", "application/json,text/html,application/xhtml+xml");
            conn.setRequestProperty("Accept-Language", "zh-CN,zh;q=0.9");
            InputStream is = conn.getResponseCode() == 200 ? conn.getInputStream() : conn.getErrorStream();
            if (is == null) return null;
            ByteArrayOutputStream bos = new ByteArrayOutputStream();
            byte[] buf = new byte[8192];
            int n;
            while ((n = is.read(buf)) > 0) bos.write(buf, 0, n);
            is.close();
            return new String(bos.toByteArray(), StandardCharsets.UTF_8);
        } catch (Exception e) {
            return null;
        } finally {
            if (conn != null) try { conn.disconnect(); } catch (Exception e) {}
        }
    }

    /** 解析开奖 JSON → [{q,d,nums:[6],t}]，失败返回 null */
    private String parseLotteryJson(String body) {
        try {
            JSONObject root = new JSONObject(body);
            JSONObject data = root.optJSONObject("data");
            if (data == null) return null;
            JSONArray rl = data.optJSONArray("recordList");
            if (rl == null || rl.length() == 0) return null;
            JSONArray out = new JSONArray();
            for (int i = 0; i < rl.length(); i++) {
                JSONObject r = rl.optJSONObject(i);
                if (r == null) continue;
                JSONArray nl = r.optJSONArray("numberList");
                if (nl == null || nl.length() < 7) continue;
                JSONArray nums = new JSONArray();
                boolean ok = true;
                for (int k = 0; k < 6; k++) {
                    int v = Integer.parseInt(nl.getJSONObject(k).optString("number", "0"));
                    if (v < 1 || v > 49) { ok = false; break; }
                    nums.put(v);
                }
                if (!ok) continue;
                int t = Integer.parseInt(nl.getJSONObject(6).optString("number", "0"));
                if (t < 1 || t > 49) continue;
                String id = String.valueOf(r.optLong("id", 0));
                if (id.length() < 7) continue;
                String q = String.valueOf(Integer.parseInt(id.substring(4, 7)));
                while (q.length() < 3) q = "0" + q;
                JSONObject o = new JSONObject();
                o.put("q", q);
                o.put("d", r.optString("lotteryTime", ""));
                o.put("nums", nums);
                o.put("t", t);
                out.put(o);
            }
            return out.length() > 0 ? out.toString() : null;
        } catch (Exception e) {
            return null;
        }
    }

    /** 解析全年开奖 HTML → JSON 数组 [{q,d,nums:[6],t}] */
    private String parseHistory(String html) {
        try {
            Pattern pIssue = Pattern.compile("<b>(\\d+)</b>期\\(开奖时间:([\\d-]+)\\)");
            Pattern pBall = Pattern.compile("<span class=\"(?:red|blue|green)\">(\\d{2})</span><b>");
            Matcher mi = pIssue.matcher(html);
            List<int[]> spans = new ArrayList<>();
            List<String> issues = new ArrayList<>();
            List<String> dates = new ArrayList<>();
            while (mi.find()) {
                issues.add(mi.group(1));
                dates.add(mi.group(2));
                spans.add(new int[]{mi.end(), html.length()});
            }
            JSONArray out = new JSONArray();
            for (int i = 0; i < issues.size(); i++) {
                int start = spans.get(i)[0];
                int end = (i + 1 < spans.size()) ? spans.get(i + 1)[0] - spans.get(i)[0] + start : html.length();
                // 用下一个 issue 的 start 绝对值
                if (i + 1 < spans.size()) end = spans.get(i + 1)[0];
                String body = safeSubstring(html, start, Math.min(end, start + 20000));
                Matcher mb = pBall.matcher(body);
                List<Integer> nums = new ArrayList<>();
                while (mb.find() && nums.size() < 7) nums.add(Integer.parseInt(mb.group(1)));
                if (nums.size() == 7) {
                    JSONObject o = new JSONObject();
                    o.put("q", issues.get(i));
                    o.put("d", dates.get(i));
                    JSONArray arr = new JSONArray();
                    for (int k = 0; k < 6; k++) arr.put(nums.get(k));
                    o.put("nums", arr);
                    o.put("t", nums.get(6));
                    out.put(o);
                }
            }
            return out.length() > 0 ? out.toString() : null;
        } catch (Exception e) {
            return null;
        }
    }

    private static String safeSubstring(String s, int a, int b) {
        if (a < 0) a = 0;
        if (b > s.length()) b = s.length();
        if (a >= b) return "";
        return s.substring(a, b);
    }

    public class Bridge {
        @JavascriptInterface
        public void toast(String msg) {
            runOnUiThread(() -> Toast.makeText(MainActivity.this, msg, Toast.LENGTH_SHORT).show());
        }
        @JavascriptInterface
        public void copy(String text) {
            android.content.ClipboardManager cm =
                (android.content.ClipboardManager) getSystemService(CLIPBOARD_SERVICE);
            cm.setPrimaryClip(android.content.ClipData.newPlainText("pick", text));
            runOnUiThread(() -> Toast.makeText(MainActivity.this, "已复制", Toast.LENGTH_SHORT).show());
        }
        @JavascriptInterface
        public void openUrl(String url) {
            try {
                android.content.Intent i = new android.content.Intent(android.content.Intent.ACTION_VIEW,
                    android.net.Uri.parse(url));
                startActivity(i);
            } catch (Exception e) {}
        }
        @JavascriptInterface
        public void requestSync() {
            triggerSync();
        }
    }

    private void hideUI() {
        View decor = getWindow().getDecorView();
        decor.setSystemUiVisibility(
            View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY
            | View.SYSTEM_UI_FLAG_FULLSCREEN
            | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
            | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN
            | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION
            | View.SYSTEM_UI_FLAG_LAYOUT_STABLE);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
            WindowManager.LayoutParams lp = getWindow().getAttributes();
            lp.layoutInDisplayCutoutMode =
                WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES;
            getWindow().setAttributes(lp);
        }
    }

    @Override
    public void onWindowFocusChanged(boolean hasFocus) {
        super.onWindowFocusChanged(hasFocus);
        if (hasFocus) hideUI();
    }

    @Override
    public void onBackPressed() {
        long now = System.currentTimeMillis();
        if (now - lastBack < 2000) {
            super.onBackPressed();
        } else {
            lastBack = now;
            if (webView != null)
                webView.evaluateJavascript("if(window.toast)toast('再按一次退出');", null);
        }
    }

    @Override
    protected void onPause() {
        super.onPause();
        if (webView != null) webView.onPause();
    }

    @Override
    protected void onResume() {
        super.onResume();
        if (webView != null) {
            webView.onResume();
            triggerSync();
            webView.evaluateJavascript(
                "if(window.__onAppResume)window.__onAppResume();", null);
        }
        hideUI();
    }

    @Override
    protected void onDestroy() {
        if (webView != null) {
            webView.loadUrl("about:blank");
            webView.destroy();
        }
        super.onDestroy();
    }
}
