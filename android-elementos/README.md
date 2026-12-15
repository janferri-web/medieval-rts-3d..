# Três Coroas • Android

A edição 1.11.0-redesenho-teste (versionCode 14) usa o código da pasta vizinha coroas e os ativos locais. Execute `bash gerar.sh` nesta pasta. O processo cria uma cópia do projeto em build/web, aplica as adaptações do WebView, compila e assina o APK em `entrega/Tres-Coroas-<versão>.apk`, sem sobrescrever um APK que já exista. Requer Node.js, as dependências instaladas em coroas, Python 3, OpenSSL, JDK 21 e o Android SDK local. Os diretórios sdk/android-15 e sdk/android-35 correspondem aos arquivos oficiais build-tools_r35_linux.zip e platform-35_r02.zip.

Mantenha o identificador do pacote, aumente o versionCode e use a mesma chave de teste em atualizações. A chave fica no diretório privado do usuário de compilação, fora do pacote. Não inclua a chave nos arquivos de distribuição. Alterar a assinatura de uma atualização impede instalar sobre a versão anterior.

A distribuição é um WebView de tela cheia com OpenGL ES 3.0, Android 8 ou mais recente, WebGL 2 e Android System WebView atualizado. O jogo usa uma origem HTTPS local interceptada pelo aplicativo e não solicita acesso à internet. Partidas são armazenadas apenas no aparelho, pelo menu Salvar. Limpar os dados ou desinstalar remove o salvamento.

O teste `python teste.py` requer Playwright e Chromium em /usr/bin/chromium. Lê os arquivos do APK e reproduz o conteúdo no Chromium com toque simulado. A instalação e a execução do aplicativo nativo exigem validação em Android.

Nota de 15/12/2026: a chave de teste usada na 1.10.1 não estava disponível no ambiente desta compilação. A 1.11.0 foi assinada com uma chave de teste nova (certificado SHA-256 f92f1878…3fc1d6). Por isso ela **não instala por cima** da 1.10.1: é preciso desinstalar a anterior, e o salvamento do aparelho se perde. As próximas atualizações devem usar esta mesma chave nova.
