package dev.stormbuddy.placeholder;

import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.util.Base64;

import com.getcapacitor.BridgeActivity;

import java.io.ByteArrayOutputStream;
import java.io.InputStream;

/** Receives an image shared from another app and hands it to the authenticated in-memory review flow. */
public class MainActivity extends BridgeActivity {
    private static final int MAX_IMAGE_BYTES = 8 * 1024 * 1024;

    @Override
    public void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        handleShareIntent(getIntent());
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        handleShareIntent(intent);
    }

    private void handleShareIntent(Intent intent) {
        if (intent == null || !Intent.ACTION_SEND.equals(intent.getAction())) return;
        String mime = intent.getType();
        if (!("image/png".equals(mime) || "image/jpeg".equals(mime) || "image/webp".equals(mime))) return;
        Uri uri = intent.getParcelableExtra(Intent.EXTRA_STREAM);
        if (uri == null) return;
        try (InputStream input = getContentResolver().openInputStream(uri)) {
            if (input == null) return;
            ByteArrayOutputStream output = new ByteArrayOutputStream();
            byte[] buffer = new byte[8192];
            int total = 0;
            int read;
            while ((read = input.read(buffer)) != -1) {
                total += read;
                if (total > MAX_IMAGE_BYTES) return;
                output.write(buffer, 0, read);
            }
            String dataUrl = "data:" + mime + ";base64," + Base64.encodeToString(output.toByteArray(), Base64.NO_WRAP);
            deliverSharedImage(dataUrl, 0);
        } catch (Exception ignored) {
            // No image contents or errors are logged. The user can still choose the screenshot manually.
        }
    }

    private void deliverSharedImage(String dataUrl, int attempt) {
        if (attempt >= 40 || isDestroyed()) return;
        new Handler(Looper.getMainLooper()).postDelayed(() -> {
            if (getBridge() == null || getBridge().getWebView() == null) {
                deliverSharedImage(dataUrl, attempt + 1);
                return;
            }
            String script = "(function(){if(!window.__stormBuddyReceiveShare)return false;return window.__stormBuddyReceiveShare({dataUrl:'" + dataUrl + "',name:'Phone-shared screenshot'});})()";
            getBridge().getWebView().evaluateJavascript(script, result -> {
                if (!"true".equals(result)) deliverSharedImage(dataUrl, attempt + 1);
            });
        }, attempt == 0 ? 250 : 500);
    }
}
