package pt.dokkan.equipas;

import android.app.Activity;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.Paint;
import android.graphics.PixelFormat;
import android.graphics.drawable.Drawable;
import android.hardware.display.DisplayManager;
import android.hardware.display.VirtualDisplay;
import android.media.Image;
import android.media.ImageReader;
import android.media.MediaRecorder;
import android.media.projection.MediaProjection;
import android.media.projection.MediaProjectionManager;
import android.os.Build;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.util.Base64;
import android.util.DisplayMetrics;
import android.view.Gravity;
import android.view.MotionEvent;
import android.view.View;
import android.view.ViewConfiguration;
import android.view.WindowManager;
import java.io.ByteArrayOutputStream;
import java.io.File;

/** A bola de cristal por cima do jogo, e a captura do ecrã. Só tira imagem ou grava quando se pede. */
public class Bola extends Service {
    static Bola viva;
    /** Argumentos de telemovelImagem(...) à espera de o painel abrir. */
    static String pronta;

    private final Handler fio = new Handler(Looper.getMainLooper());
    private WindowManager janelas;
    private WindowManager.LayoutParams onde;
    private View bola;
    private MediaProjection projecao;
    private VirtualDisplay ecra;
    private ImageReader leitor;
    private int largura, altura;
    private boolean ocupada;
    private MediaRecorder gravador;

    @Override public IBinder onBind(Intent i) { return null; }

    boolean ligada() { return projecao != null; }

    @Override public void onCreate() {
        super.onCreate();
        viva = this;
        getSystemService(NotificationManager.class).createNotificationChannel(new NotificationChannel("bola", "Bola de cristal", NotificationManager.IMPORTANCE_LOW));
        frente(false); // antes de tudo: o Android fecha a app se isto tardar
        janelas = getSystemService(WindowManager.class);
        mostrar();
    }

    @Override public int onStartCommand(Intent i, int f, int id) {
        if (i != null && "fechar".equals(i.getAction())) { stopSelf(); return START_NOT_STICKY; }
        Intent dados = i == null ? null : (Intent) i.getParcelableExtra("dados");
        frente(dados != null || ligada());
        if (dados != null) { ligar(i.getIntExtra("res", Activity.RESULT_CANCELED), dados); if (i.getBooleanExtra("gravar", false)) gravar(); }
        return START_NOT_STICKY;
    }

    private void frente(boolean capta) {
        PendingIntent fechar = PendingIntent.getService(this, 1, new Intent(this, Bola.class).setAction("fechar"), PendingIntent.FLAG_IMMUTABLE), abrir = PendingIntent.getActivity(this, 2, new Intent(this, Painel.class), PendingIntent.FLAG_IMMUTABLE);
        Notification n = new Notification.Builder(this, "bola").setSmallIcon(R.drawable.aviso).setContentTitle("Bola de cristal ativa").setContentText(capta ? "Partilha do ecrã ligada, para ler a box." : "Toca na bola para abrir a app.").setContentIntent(abrir).setOngoing(true)
            .addAction(new Notification.Action.Builder(null, "Fechar a bola", fechar).build()).build();
        int tipo = (Build.VERSION.SDK_INT >= 34 ? ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE : 0) | (capta ? ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PROJECTION : 0);
        startForeground(1, n, tipo);
    }

    // ---- bola ----
    /** Parada, deixa ver o jogo por trás; ao toque, fica com a cor cheia. */
    private static final float PARADA = .5f;
    private final Runnable apagar = () -> cor(PARADA);
    private void cor(float a) { if (bola != null) { onde.alpha = a; janelas.updateViewLayout(bola, onde); } }

    private int dp(int v) { return Math.round(v * getResources().getDisplayMetrics().density); }

    private void mostrar() {
        int lado = dp(58);
        bola = new View(this) {
            final Drawable d = getDrawable(R.drawable.bola); final Paint p = new Paint(Paint.ANTI_ALIAS_FLAG);
            @Override protected void onDraw(Canvas c) {
                int f = getWidth() / 3; d.setBounds(-f, -f, getWidth() + f, getHeight() + f); d.draw(c);
                if (gravador != null) { // a gravar: quadrado de parar
                    float m = getWidth() / 2f, q = dp(10); p.setColor(0xFFFFFFFF); c.drawCircle(m, m, dp(20), p); p.setColor(0xFFD01C27); c.drawRect(m - q, m - q, m + q, m + q, p);
                } else if (ligada()) { p.setColor(0xFFFFFFFF); c.drawCircle(getWidth() * .82f, getHeight() * .18f, dp(7), p); p.setColor(0xFF1FA34A); c.drawCircle(getWidth() * .82f, getHeight() * .18f, dp(5), p); }
            }
        };
        bola.setContentDescription("Abrir o Dokkan Equipas");
        onde = new WindowManager.LayoutParams(lado, lado, WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY, WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE | WindowManager.LayoutParams.FLAG_LAYOUT_NO_LIMITS, PixelFormat.TRANSLUCENT);
        onde.alpha = PARADA;
        onde.gravity = Gravity.TOP | Gravity.START;
        DisplayMetrics m = medidas(); onde.x = m.widthPixels - lado; onde.y = m.heightPixels / 3;
        int folga = ViewConfiguration.get(this).getScaledTouchSlop();
        bola.setOnTouchListener(new View.OnTouchListener() {
            float x0, y0; int px, py; boolean arrasta, longo;
            final Runnable segura = () -> { longo = true; if (ligada() || Olho.autorizado(Bola.this)) captar(); else android.widget.Toast.makeText(Bola.this, "Carrega primeiro em Captar, no painel, para autorizar.", android.widget.Toast.LENGTH_LONG).show(); };
            @Override public boolean onTouch(View v, MotionEvent e) {
                switch (e.getActionMasked()) {
                    case MotionEvent.ACTION_DOWN: fio.removeCallbacks(apagar); cor(1); x0 = e.getRawX(); y0 = e.getRawY(); px = onde.x; py = onde.y; arrasta = longo = false; fio.postDelayed(segura, ViewConfiguration.getLongPressTimeout()); break;
                    case MotionEvent.ACTION_MOVE:
                        if (longo) break;
                        if (!arrasta && Math.hypot(e.getRawX() - x0, e.getRawY() - y0) > folga) { arrasta = true; fio.removeCallbacks(segura); }
                        if (arrasta) { onde.x = px + Math.round(e.getRawX() - x0); onde.y = py + Math.round(e.getRawY() - y0); janelas.updateViewLayout(v, onde); }
                        break;
                    case MotionEvent.ACTION_UP: case MotionEvent.ACTION_CANCEL:
                        fio.removeCallbacks(segura); fio.postDelayed(apagar, 1500);
                        if (arrasta) { DisplayMetrics t = medidas(); onde.x = onde.x + lado / 2 < t.widthPixels / 2 ? 0 : t.widthPixels - lado; onde.y = Math.max(0, Math.min(t.heightPixels - lado, onde.y)); janelas.updateViewLayout(v, onde); }
                        else if (!longo && e.getActionMasked() == MotionEvent.ACTION_UP) { v.performClick(); }
                }
                return true;
            }
        });
        bola.setOnClickListener(v -> { if (gravador != null) terminar(true); else abrir(); });
        try { janelas.addView(bola, onde); } catch (RuntimeException e) { bola = null; stopSelf(); } // a autorização foi retirada
    }

    /** Com o painel aberto, a bola só tapava botões. */
    void ver(boolean v) { if (bola != null && !ocupada) bola.setVisibility(v ? View.VISIBLE : View.GONE); }

    @SuppressWarnings("deprecation")
    private DisplayMetrics medidas() { DisplayMetrics m = new DisplayMetrics(); janelas.getDefaultDisplay().getRealMetrics(m); return m; }

    private void abrir() { startActivity(new Intent(this, Painel.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK).putExtra("lado", true)); }

    // ---- captura ----
    private void ligar(int res, Intent dados) {
        desligar();
        frente(true);
        projecao = getSystemService(MediaProjectionManager.class).getMediaProjection(res, dados);
        if (projecao == null) { frente(false); return; }
        projecao.registerCallback(new MediaProjection.Callback() {
            @Override public void onStop() { limpar(); }
            @Override public void onCapturedContentResize(int w, int h) { largura = w; altura = h; if (ecra != null && gravador == null) ecra.resize(w, h, medidas().densityDpi); }
        }, fio);
        DisplayMetrics m = medidas(); largura = m.widthPixels; altura = m.heightPixels;
        // Sem superfície não há imagens: o ecrã só é lido em captar() e gravar().
        ecra = projecao.createVirtualDisplay("captura", largura, altura, m.densityDpi, DisplayManager.VIRTUAL_DISPLAY_FLAG_AUTO_MIRROR, null, null, fio);
        mudou();
    }

    void desligar() { if (projecao != null) projecao.stop(); limpar(); }

    private void limpar() {
        if (projecao == null) return;
        terminar(viva == this);
        projecao = null;
        if (ecra != null) { ecra.release(); ecra = null; }
        if (leitor != null) { leitor.close(); leitor = null; }
        if (viva == this) frente(false);
        mudou();
    }

    private void mudou() { if (bola != null) bola.invalidate(); if (Painel.aberto != null) Painel.aberto.js("window.telemovelEstado&&telemovelEstado()"); }

    /** Esconde a bola, espera que o jogo volte à frente e tira uma imagem. */
    void captar() {
        if (ocupada) return;
        boolean olho = Olho.autorizado(this);
        if (!olho && ecra == null) { entregar("null,'Falta autorizar o print. Carrega em Captar.'"); return; }
        ocupada = true;
        bola.setVisibility(View.INVISIBLE);
        if (olho) { fio.postDelayed(() -> print(12), 700); return; }
        fio.postDelayed(() -> {
            if (ecra == null) { fim("null,'A captura foi desligada.'"); return; }
            leitor = ImageReader.newInstance(largura, altura, PixelFormat.RGBA_8888, 2);
            Runnable tarde = () -> fim("null,'O ecrã não respondeu. Confirma que o jogo está aberto e tenta outra vez.'");
            leitor.setOnImageAvailableListener(r -> {
                Image im = r.acquireLatestImage();
                if (im == null || !ocupada) { if (im != null) im.close(); return; }
                fio.removeCallbacks(tarde);
                String s = imagem(im); im.close(); fim(s);
            }, fio);
            ecra.setSurface(leitor.getSurface());
            fio.postDelayed(tarde, 3000);
        }, 700);
    }

    /** Um só print, que nunca chega a ser um ficheiro. O Android pode demorar uns segundos a ligar o Olho. */
    private void print(int vezes) {
        if (Olho.vivo != null) Olho.vivo.print(b -> fim(b == null ? "null,'O Android não deixou tirar o print. Espera um segundo e tenta outra vez.'" : jpeg(b, b.getWidth(), b.getHeight())));
        else if (vezes > 0) fio.postDelayed(() -> print(vezes - 1), 300);
        else fim("null,'O Android ainda não ligou a autorização. Desliga e volta a ligar o Dokkan Equipas em Acessibilidade.'");
    }

    static File video(android.content.Context c) { return new File(c.getCacheDir(), "box.mp4"); }

    /** Grava o ecrã, sem som, enquanto a pessoa desliza a box. Acaba ao tocar na bola, ao desligar a captura ou ao fim de 3 minutos. */
    void gravar() {
        if (ocupada || ecra == null) return;
        ocupada = true;
        fio.postDelayed(() -> {
            if (ecra == null) { ocupada = false; return; }
            // A página lê a 1080 de largura: mais do que isso só pesava.
            float k = Math.min(1f, 1080f / largura); int w = Math.round(largura * k) & ~1, h = Math.round(altura * k) & ~1;
            MediaRecorder g = new MediaRecorder();
            try {
                g.setVideoSource(MediaRecorder.VideoSource.SURFACE); g.setOutputFormat(MediaRecorder.OutputFormat.MPEG_4); g.setVideoEncoder(MediaRecorder.VideoEncoder.H264);
                g.setVideoSize(w, h); g.setVideoFrameRate(30); g.setVideoEncodingBitRate(8_000_000); g.setMaxDuration(180_000); g.setOutputFile(video(this));
                g.setOnInfoListener((r, que, x) -> { if (que == MediaRecorder.MEDIA_RECORDER_INFO_MAX_DURATION_REACHED) terminar(true); });
                g.prepare();
                ecra.resize(w, h, medidas().densityDpi); ecra.setSurface(g.getSurface());
                g.start();
            } catch (Exception e) {
                android.util.Log.e("Bola", "gravar", e); g.release(); ecra.setSurface(null); ecra.resize(largura, altura, medidas().densityDpi); fim("null,'Não consegui gravar o ecrã. Tenta outra vez, ou usa Captar.'"); return;
            }
            gravador = g; fio.removeCallbacks(apagar); cor(1); bola.invalidate();
            android.widget.Toast.makeText(this, "A gravar: desliza a box até ao fim e toca na bola para acabar.", android.widget.Toast.LENGTH_LONG).show();
        }, 700);
    }

    private void terminar(boolean entrega) {
        if (gravador == null) return;
        MediaRecorder g = gravador; gravador = null;
        boolean bom = true;
        try { g.stop(); } catch (RuntimeException e) { bom = false; } // parou antes de haver imagens
        g.release();
        if (ecra != null) { ecra.setSurface(null); ecra.resize(largura, altura, medidas().densityDpi); }
        ocupada = false;
        if (!entrega) { video(this).delete(); return; }
        fio.postDelayed(apagar, 1500); bola.invalidate();
        desligar(); // a partilha do ecrã só serve para esta gravação
        entregar(bom ? "'https://telemovel.local/box.mp4'" : "null,'A gravação ficou vazia. Tenta outra vez.'");
    }

    private void fim(String s) {
        ocupada = false;
        if (ecra != null) ecra.setSurface(null);
        if (leitor != null) { leitor.close(); leitor = null; }
        if (bola != null) bola.setVisibility(View.VISIBLE);
        entregar(s);
    }

    private void entregar(String s) { pronta = s; abrir(); if (Painel.aberto != null && Painel.aberto.hasWindowFocus()) Painel.aberto.entregar(); }

    private String imagem(Image im) {
        Image.Plane p = im.getPlanes()[0];
        int w = im.getWidth(), h = im.getHeight(), linha = p.getRowStride() / p.getPixelStride();
        Bitmap b = Bitmap.createBitmap(linha, h, Bitmap.Config.ARGB_8888); b.copyPixelsFromBuffer(p.getBuffer());
        return jpeg(b, w, h);
    }

    private String jpeg(Bitmap b, int w, int h) {
        boolean preta = true;
        for (int y = h / 20; y < h && preta; y += h / 20) for (int x = w / 20; x < w && preta; x += w / 20) if ((b.getPixel(x, y) & 0xF0F0F0) != 0) preta = false;
        if (preta) return "null,'A imagem saiu toda preta: o jogo não deixa captar este ecrã.'";
        ByteArrayOutputStream o = new ByteArrayOutputStream();
        Bitmap.createBitmap(b, 0, 0, w, h).compress(Bitmap.CompressFormat.JPEG, 93, o);
        return "'data:image/jpeg;base64," + Base64.encodeToString(o.toByteArray(), Base64.NO_WRAP) + "'";
    }

    @Override public void onDestroy() {
        viva = null;
        if (projecao != null) projecao.stop();
        limpar();
        fio.removeCallbacksAndMessages(null);
        if (bola != null) janelas.removeView(bola);
        super.onDestroy();
    }
}
