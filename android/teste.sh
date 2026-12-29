#!/usr/bin/env bash
# Corre num Android simulado: abre a app, a bola e a captura, e guarda imagens em fotos/.
set -x
P=pt.dokkan.equipas; mkdir -p fotos
foto() { adb exec-out screencap -p > "fotos/$1.png"; }
# Toca no centro do elemento com este texto (ou descrição).
toca() {
  for _ in 1 2 3 4 5 6; do
    adb shell uiautomator dump /sdcard/u.xml >/dev/null 2>&1; adb exec-out cat /sdcard/u.xml > u.xml
    B=$(grep -oP "(text|content-desc)=\"[^\"]*$1[^\"]*\"[^>]*?bounds=\"\K\[[^\"]*" u.xml | head -1)
    if [ -n "$B" ]; then read -r A C D E <<< "$(echo "$B" | tr -c '0-9' ' ')"; adb shell input tap $(((A+D)/2)) $(((C+E)/2)); return 0; fi
    sleep 2
  done
  echo "NAO ENCONTREI: $1" | tee -a fotos/erros.txt; grep -oP '(text|content-desc)="\K[^"]+' u.xml | head -40; return 1
}
adb install -r app.apk
adb shell pm grant $P android.permission.POST_NOTIFICATIONS
adb logcat -c
adb shell am start -n $P/.Painel; sleep 8; foto 1-pedido-da-bola
adb shell appops set $P SYSTEM_ALERT_WINDOW allow
toca "Agora n"; adb shell input keyevent HOME; sleep 2
adb shell am start -n $P/.Painel; sleep 15; foto 2-app
adb shell input keyevent HOME; sleep 3; foto 3-bola-no-ecra
toca "Abrir o Dokkan Equipas"; sleep 4; foto 4-painel-de-lado
toca "Captar ecr"; sleep 3; toca "Captura: desligada"; sleep 4; foto 5-autorizacao
# Android 14: escolhe o ecrã inteiro, porque no simulador não há jogo.
toca "A single app" && sleep 2 && toca "Entire screen" && sleep 2; foto 6-ecra-inteiro
toca "Start" || toca "Start now"; sleep 4; foto 7-captura-ligada
# Uma "carta" de teste no ecrã, aberta no navegador de imagens não é precisa: usa-se a própria página da carta.
adb shell am start -n $P/.Painel; sleep 3
toca "Captar" ; sleep 25; foto 8-resultado
toca "Captura: ligada"; sleep 3; foto 9-captura-desligada
adb shell dumpsys media_projection | head -20
adb logcat -d -b crash > fotos/falhas.txt; adb logcat -d | grep -iE "dokkan|chromium.*(error|uncaught)" | tail -60 > fotos/registo.txt
cat fotos/falhas.txt fotos/erros.txt 2>/dev/null
test ! -s fotos/falhas.txt
