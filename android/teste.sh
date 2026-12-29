#!/usr/bin/env bash
# Corre num Android simulado: abre a app, a bola e a captura, e guarda imagens em fotos/.
set -x
P=pt.dokkan.equipas; mkdir -p fotos
foto() { adb exec-out screencap -p > "fotos/$1.png"; }
# Toca no centro do elemento com este texto (ou descrição); com "ver", só confirma que está no ecrã.
toca() {
  for _ in 1 2 3 4 5 6; do
    adb shell uiautomator dump /sdcard/u.xml >/dev/null 2>&1; adb exec-out cat /sdcard/u.xml > u.xml
    B=$(grep -oP "(text|content-desc)=\"[^\"]*(?:$1)[^\"]*\"[^>]*?bounds=\"\K\[[^\"]*" u.xml | head -1)
    if [ -n "$B" ]; then [ "$2" = ver ] && return 0; read -r A C D E <<< "$(echo "$B" | tr -c '0-9' ' ')"; adb shell input tap $(((A+D)/2)) $(((C+E)/2)); return 0; fi
    sleep 2
  done
  echo "NAO ENCONTREI: $1" | tee -a fotos/erros.txt; grep -oP '(text|content-desc)="\K[^"]+' u.xml | head -40 >> fotos/erros.txt; return 1
}
# Desce até ao fundo da página e toca no texto. O uiautomator também lista o que está fora do ecrã, por isso não serve para saber quando parar.
desce() { for _ in $(seq 10); do adb shell input swipe 600 1700 600 500 200; done; sleep 2; toca "$1"; }
adb install -r app.apk
# Sem isto o Chrome tapa a página com um pedido de notificações.
adb shell pm grant com.android.chrome android.permission.POST_NOTIFICATIONS
adb shell pm grant $P android.permission.POST_NOTIFICATIONS
adb logcat -c
adb shell am start -n $P/.Painel; sleep 8; foto 1-pedido-da-bola
adb shell appops set $P SYSTEM_ALERT_WINDOW allow
toca "Agora n"; adb shell input keyevent HOME; sleep 2
adb shell am start -n $P/.Painel; sleep 20; foto 2-app
# Por baixo do painel fica o navegador com a página de uma carta, a fazer de jogo.
adb shell 'echo "_ --disable-fre --no-default-browser-check --no-first-run" > /data/local/tmp/chrome-command-line'
adb shell am set-debug-app --persistent com.android.chrome
adb shell am start -a android.intent.action.VIEW -p com.android.chrome -d "https://oliveirapauloarq-hub.github.io/dokkan-equipas/#/carta/1035001"; sleep 25; foto 3-bola-no-jogo
# A bola é uma janela à parte, que o uiautomator não vê: toca-se onde ela nasce (encostada à direita, a um terço da altura).
adb shell input tap 1004 1004; sleep 4; foto 4-painel-de-lado
toca "Captar ecr"; sleep 3; toca "Captura: desligada"; sleep 4; foto 5-autorizacao
if [ "$(adb shell getprop ro.build.version.sdk | tr -d '\r')" -ge 35 ]; then
  # Android recente: partilha uma só app (o navegador, a fazer de jogo).
  toca "Next|Share screen|Start\b(?! rec)"; sleep 5; foto 6-escolher-a-app
  toca "Chrome"; sleep 8
else toca "Start now"; sleep 5; fi
foto 7-captura-ligada
adb shell am start -n $P/.Painel; sleep 4
toca "Captura: ligada" ver
toca "; Captar(?! ecr)"; sleep 40; foto 8-resultado
toca "Boujack"; sleep 3
# Imagem da equipa: desenha-se, fica na galeria e abre a partilha do Android.
toca "Melhor equipa para"; sleep 15; desce "Partilhar esta equipa"; sleep 15; desce "Partilhar(?! esta)"; sleep 5; foto 10-partilha
adb shell content query --uri content://media/external/images/media --projection _display_name | grep -q equipa-dokkan || echo "NAO GUARDOU A IMAGEM" | tee -a fotos/erros.txt
for _ in 1 2 3; do adb shell input keyevent BACK; sleep 3; done
toca "Captura: ligada"; sleep 3; foto 9-captura-desligada
# Ler a box a deslizar: o navegador mostra uma box a fingir, com 75 cartas.
python3 -m http.server 8000 --directory android >/dev/null 2>&1 & adb reverse tcp:8000 tcp:8000
adb shell am start -a android.intent.action.VIEW -p com.android.chrome -d "http://localhost:8000/box.html"; sleep 15; foto 11-box
adb shell input tap 1004 1004; sleep 4
toca "Ler a box a deslizar"; sleep 4
if [ "$(adb shell getprop ro.build.version.sdk | tr -d '\r')" -ge 35 ]; then toca "Next|Share screen|Start\b(?! rec)"; sleep 5; toca "Chrome"; sleep 6
else toca "Start now"; sleep 5; fi
foto 12-a-gravar
for _ in $(seq 9); do adb shell input swipe 400 1500 400 1000 1500; sleep 1; done
adb shell input tap 1004 1004; sleep 10; foto 13-a-ler
for _ in $(seq 20); do adb shell uiautomator dump /sdcard/u.xml >/dev/null 2>&1; adb exec-out cat /sdcard/u.xml | grep -q "cartas reconhecidas" && break; sleep 8; done
foto 14-box-lida; toca "[67][0-9] cartas reconhecidas" ver
adb shell dumpsys media_projection | head -20
adb logcat -d -b crash | grep -A25 "Process: $P" > fotos/falhas.txt; adb logcat -d | grep -iE "AndroidRuntime|CONSOLE|MediaProjection" | tail -60 > fotos/registo.txt
cat fotos/falhas.txt fotos/erros.txt 2>/dev/null
test ! -s fotos/falhas.txt -a ! -e fotos/erros.txt
