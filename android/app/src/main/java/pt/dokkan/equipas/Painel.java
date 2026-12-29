package pt.dokkan.equipas;

import android.Manifest;
import android.app.Activity;
import android.app.AlertDialog;
import android.content.Intent;
import android.media.projection.MediaProjectionManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.provider.Settings;
import android.view.WindowInsets;
import android.webkit.JavascriptInterface;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;

/** A página da app, em ecrã inteiro ou ao lado do jogo quando se abre pela bola. */
public class Painel extends Activity {
    static final String SITE = "https://oliveirapauloarq-hub.github.io/dokkan-equipas/";
    private static final int FICHEIRO = 1, GUARDAR = 2, CAPTAR = 3;
    static Painel aberto;

    private FrameLayout moldura;
    private WebView web;
    private ValueCallback<Uri[]> escolha;
    private String texto;
    private boolean pedido, carregada, gravarDepois;

    @Override protected void onCreate(Bundle b) {
        super.onCreate(b);
        aberto = this;
        moldura = new FrameLayout(this);
        web = new WebView(this);
        web.setBackgroundColor(getColor(R.color.fundo));
        web.getSettings().setJavaScriptEnabled(true);
        web.getSettings().setDomStorageEnabled(true);
        web.addJavascriptInterface(new Ponte(), "Telemovel");
        web.setWebViewClient(new WebViewClient() {
            // Aqui dentro só abre a própria app; o resto vai para o navegador.
            @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
                if (r.getUrl().toString().startsWith(SITE)) return false;
                try { startActivity(new Intent(Intent.ACTION_VIEW, r.getUrl())); } catch (Exception e) { /* sem navegador */ }
                return true;
            }
            // O vídeo da box só existe neste telemóvel: a página pede-o a um endereço que não sai daqui, e o ficheiro apaga-se logo.
            @Override public android.webkit.WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest r) {
                if (!"telemovel.local".equals(r.getUrl().getHost())) return null;
                try {
                    java.io.File f = Bola.video(Painel.this); java.io.InputStream s = new java.io.FileInputStream(f); f.delete();
                    return new android.webkit.WebResourceResponse("video/mp4", null, 200, "OK", java.util.Map.of("Access-Control-Allow-Origin", SITE.substring(0, SITE.indexOf('/', 8))), s);
                } catch (java.io.IOException e) { return new android.webkit.WebResourceResponse("text/plain", "utf-8", 404, "Not Found", java.util.Map.of(), new java.io.ByteArrayInputStream(new byte[0])); }
            }
            @Override public void onPageFinished(WebView v, String url) { carregada = true; entregar(); }
        });
        web.setWebChromeClient(new WebChromeClient() {
            @Override public boolean onShowFileChooser(WebView v, ValueCallback<Uri[]> cb, FileChooserParams p) {
                if (escolha != null) escolha.onReceiveValue(null);
                escolha = cb;
                List<String> tipos = new ArrayList<>();
                for (String t : p.getAcceptTypes()) if (t.contains("/")) tipos.add(t);
                Intent i = new Intent(Intent.ACTION_GET_CONTENT).addCategory(Intent.CATEGORY_OPENABLE).setType(tipos.size() == 1 ? tipos.get(0) : "*/*")
                    .putExtra(Intent.EXTRA_ALLOW_MULTIPLE, p.getMode() == FileChooserParams.MODE_OPEN_MULTIPLE);
                if (tipos.size() > 1) i.putExtra(Intent.EXTRA_MIME_TYPES, tipos.toArray(new String[0]));
                startActivityForResult(i, FICHEIRO);
                return true;
            }
        });
        moldura.addView(web, new FrameLayout.LayoutParams(-1, -1));
        // As barras do sistema e o teclado não tapam a página.
        moldura.setOnApplyWindowInsetsListener((v, in) -> {
            if (Build.VERSION.SDK_INT >= 30) { android.graphics.Insets s = in.getInsets(WindowInsets.Type.systemBars() | WindowInsets.Type.ime() | WindowInsets.Type.displayCutout()); v.setPadding(s.left, s.top, s.right, s.bottom); }
            else v.setPadding(in.getSystemWindowInsetLeft(), in.getSystemWindowInsetTop(), in.getSystemWindowInsetRight(), in.getSystemWindowInsetBottom());
            return in;
        });
        moldura.setOnClickListener(v -> moveTaskToBack(true));
        setContentView(moldura);
        lado(getIntent());
        web.loadUrl(SITE);
        if (Build.VERSION.SDK_INT >= 33) requestPermissions(new String[] { Manifest.permission.POST_NOTIFICATIONS }, 0);
    }

    /** Pela bola, deixa ver o jogo à esquerda; tocar aí fecha o painel. */
    private void lado(Intent i) {
        boolean s = i != null && i.getBooleanExtra("lado", false);
        FrameLayout.LayoutParams p = (FrameLayout.LayoutParams) web.getLayoutParams();
        p.leftMargin = s ? getResources().getDisplayMetrics().widthPixels / 8 : 0;
        web.setLayoutParams(p);
        moldura.setBackgroundColor(s ? 0x66000000 : getColor(R.color.fundo));
    }

    @Override protected void onNewIntent(Intent i) { super.onNewIntent(i); lado(i); }

    @Override protected void onResume() {
        super.onResume();
        if (Settings.canDrawOverlays(this)) { if (Bola.viva == null) startForegroundService(new Intent(this, Bola.class)); }
        else if (!pedido) {
            pedido = true;
            new AlertDialog.Builder(this, android.R.style.Theme_DeviceDefault_Dialog_Alert).setTitle("Bola de cristal")
                .setMessage("Para a bola aparecer por cima do jogo, autoriza \"Sobrepor a outras apps\" no ecrã seguinte.")
                .setPositiveButton("Autorizar", (d, w) -> startActivity(new Intent(Settings.ACTION_MANAGE_OVERLAY_PERMISSION, Uri.parse("package:" + getPackageName()))))
                .setNegativeButton("Agora não", null).show();
        }
        if (Bola.viva != null) Bola.viva.ver(false);
        entregar();
    }

    @Override protected void onPause() { super.onPause(); if (Bola.viva != null) Bola.viva.ver(true); }

    @Override protected void onDestroy() { if (aberto == this) aberto = null; web.destroy(); super.onDestroy(); }

    @Override public void onBackPressed() { if (web.canGoBack()) web.goBack(); else moveTaskToBack(true); }

    @Override protected void onActivityResult(int que, int res, Intent d) {
        super.onActivityResult(que, res, d);
        if (que == FICHEIRO && escolha != null) {
            Uri[] u = null;
            if (res == RESULT_OK && d != null) {
                if (d.getClipData() != null) { u = new Uri[d.getClipData().getItemCount()]; for (int i = 0; i < u.length; i++) u[i] = d.getClipData().getItemAt(i).getUri(); }
                else if (d.getData() != null) u = new Uri[] { d.getData() };
            }
            escolha.onReceiveValue(u); escolha = null;
        } else if (que == GUARDAR && res == RESULT_OK && d != null && d.getData() != null) {
            try (OutputStream o = getContentResolver().openOutputStream(d.getData())) { o.write(texto.getBytes(StandardCharsets.UTF_8)); aviso("Cópia guardada."); }
            catch (Exception e) { aviso("Não consegui guardar a cópia."); }
        } else if (que == CAPTAR && res == RESULT_OK && d != null) {
            startForegroundService(new Intent(this, Bola.class).putExtra("res", res).putExtra("dados", d).putExtra("gravar", gravarDepois));
            if (gravarDepois) moveTaskToBack(true);
        }
    }

    private void aviso(String t) { android.widget.Toast.makeText(this, t, android.widget.Toast.LENGTH_LONG).show(); }

    void js(String s) { web.evaluateJavascript(s, null); }

    /** Entrega à página a imagem captada, esperando que ela acabe de carregar. */
    void entregar() {
        String p = Bola.pronta;
        if (p == null || !carregada) return;
        Bola.pronta = null;
        js("(function f(n){if(window.telemovelImagem&&document.body.dataset.page)telemovelImagem(" + p + ");else if(n)setTimeout(function(){f(n-1)},300)})(100)");
    }

    /** O que a página pode pedir ao telemóvel. */
    private class Ponte {
        @JavascriptInterface public String estado() { Bola b = Bola.viva; return b != null && b.ligada() ? "ligado" : "desligado"; }
        @JavascriptInterface public void ligar() { pedir(false); }
        /** Grava enquanto se desliza a box; se a captura estiver desligada, pede-a primeiro. */
        @JavascriptInterface public void gravar() {
            runOnUiThread(() -> { if (Bola.viva != null && Bola.viva.ligada()) { Bola.viva.gravar(); moveTaskToBack(true); } else pedir(true); });
        }
        private void pedir(boolean grava) {
            runOnUiThread(() -> {
                if (Bola.viva == null) { pedido = false; onResume(); return; }
                gravarDepois = grava;
                // No Android 14 ou mais recente, o próprio sistema pergunta se é uma só app (o jogo) ou o ecrã todo.
                startActivityForResult(getSystemService(MediaProjectionManager.class).createScreenCaptureIntent(), CAPTAR);
            });
        }
        @JavascriptInterface public void desligar() { runOnUiThread(() -> { if (Bola.viva != null) Bola.viva.desligar(); }); }
        /** "sim" quando o print já está autorizado. */
        @JavascriptInterface public String print() { return Olho.autorizado(Painel.this) ? "sim" : "não"; }
        @JavascriptInterface public void captar() {
            runOnUiThread(() -> {
                if (Bola.viva == null) { pedido = false; onResume(); return; }
                if (Olho.autorizado(Painel.this) || Bola.viva.ligada()) { Bola.viva.captar(); moveTaskToBack(true); }
                else if (!Olho.existe()) pedir(false);
                else new AlertDialog.Builder(Painel.this, android.R.style.Theme_DeviceDefault_Dialog_Alert).setTitle("Autorizar o print")
                    .setMessage("Para tirar um print sem partilhar o ecrã, o Android só dá um caminho: a Acessibilidade. É uma autorização forte. Esta app usa-a só para tirar um print quando carregas em Captar; não lê o que escreves.\n\nNo ecrã seguinte, escolhe Dokkan Equipas e liga. Só é preciso uma vez.")
                    .setPositiveButton("Abrir", (d, w) -> startActivity(new Intent(Settings.ACTION_ACCESSIBILITY_SETTINGS))).setNegativeButton("Agora não", null).show();
            });
        }
        @JavascriptInterface public void fechar() { runOnUiThread(() -> { if (Bola.viva != null) Bola.viva.stopSelf(); aviso("Bola fechada. Volta quando abrires a app outra vez."); }); }
        /** Guarda a imagem da equipa na galeria e abre a partilha do Android. */
        @JavascriptInterface public void partilhar(String base64) {
            android.content.ContentValues v = new android.content.ContentValues();
            v.put(android.provider.MediaStore.Images.Media.DISPLAY_NAME, "equipa-dokkan.png");
            v.put(android.provider.MediaStore.Images.Media.MIME_TYPE, "image/png");
            Uri u = null;
            try {
                u = getContentResolver().insert(android.provider.MediaStore.Images.Media.EXTERNAL_CONTENT_URI, v);
                try (OutputStream o = getContentResolver().openOutputStream(u)) { o.write(android.util.Base64.decode(base64, android.util.Base64.DEFAULT)); }
            } catch (Exception e) { runOnUiThread(() -> aviso("Não consegui guardar a imagem.")); return; }
            Intent i = new Intent(Intent.ACTION_SEND).setType("image/png").putExtra(Intent.EXTRA_STREAM, u).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
            runOnUiThread(() -> startActivity(Intent.createChooser(i, "Partilhar equipa")));
        }
        @JavascriptInterface public void guardar(String nome, String t) {
            runOnUiThread(() -> { texto = t; startActivityForResult(new Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("application/json").putExtra(Intent.EXTRA_TITLE, nome), GUARDAR); });
        }
    }
}
