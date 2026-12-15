# Três Coroas • Android

A edição 1.10.1-teste usa o código da pasta vizinha coroas e os ativos locais. Execute `bash gerar.sh` nesta pasta. O processo cria uma cópia do projeto em build/web, aplica as adaptações do WebView, compila e assina o APK na pasta superior. Requer Node.js, as dependências instaladas em coroas, Python 3, OpenSSL, JDK 21 e o Android SDK local. Os diretórios sdk/android-15 e sdk/android-35 correspondem aos arquivos oficiais build-tools_r35_linux.zip e platform-35_r02.zip.

Mantenha o identificador do pacote, aumente o versionCode e use a mesma chave de teste em atualizações. A chave fica no diretório privado do usuário de compilação, fora do pacote. Não inclua a chave nos arquivos de distribuição. Alterar a assinatura de uma atualização impede instalar sobre a versão anterior.

A distribuição é um WebView de tela cheia com OpenGL ES 3.0, Android 8 ou mais recente, WebGL 2 e Android System WebView atualizado. O jogo usa uma origem HTTPS local interceptada pelo aplicativo e não solicita acesso à internet. Partidas são armazenadas apenas no aparelho, pelo menu Salvar. Limpar os dados ou desinstalar remove o salvamento.

O teste `python teste.py` requer Playwright e Chromium em /usr/bin/chromium. Lê os arquivos do APK e reproduz o conteúdo no Chromium com toque simulado. A instalação e a execução do aplicativo nativo exigem validação em Android.
