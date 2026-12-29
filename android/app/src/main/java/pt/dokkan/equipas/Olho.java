package pt.dokkan.equipas;

import android.accessibilityservice.AccessibilityService;
import android.graphics.Bitmap;
import android.os.Build;
import android.provider.Settings;
import android.view.Display;
import android.view.accessibility.AccessibilityEvent;
import java.util.function.Consumer;

/** Tira um print quando se pede, sem partilha de ecrã. É a única coisa para que usa a Acessibilidade. */
public class Olho extends AccessibilityService {
    static Olho vivo;

    @Override protected void onServiceConnected() { vivo = this; }
    @Override public void onAccessibilityEvent(AccessibilityEvent e) { }
    @Override public void onInterrupt() { }
    @Override public void onDestroy() { if (vivo == this) vivo = null; super.onDestroy(); }

    static boolean existe() { return Build.VERSION.SDK_INT >= 30; }

    /** O utilizador autorizou-o, mesmo que o Android ainda não o tenha ligado. */
    static boolean autorizado(android.content.Context c) {
        String l = Settings.Secure.getString(c.getContentResolver(), Settings.Secure.ENABLED_ACCESSIBILITY_SERVICES);
        android.content.ComponentName eu = new android.content.ComponentName(c, Olho.class);
        if (existe() && l != null) for (String s : l.split(":")) if (eu.equals(android.content.ComponentName.unflattenFromString(s))) return true;
        return false;
    }

    /** Entrega a imagem, ou null se o Android não a deu. */
    @android.annotation.TargetApi(30)
    void print(Consumer<Bitmap> pronto) {
        takeScreenshot(Display.DEFAULT_DISPLAY, getMainExecutor(), new TakeScreenshotCallback() {
            @Override public void onSuccess(ScreenshotResult r) {
                Bitmap h = Bitmap.wrapHardwareBuffer(r.getHardwareBuffer(), r.getColorSpace()), b = h == null ? null : h.copy(Bitmap.Config.ARGB_8888, false);
                r.getHardwareBuffer().close(); pronto.accept(b);
            }
            @Override public void onFailure(int erro) { android.util.Log.e("Olho", "print " + erro); pronto.accept(null); }
        });
    }
}
