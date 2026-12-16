# Três Coroas • Android

A edição 1.16.0-vida-unica-teste (versionCode 22) usa o código da pasta vizinha coroas e os ativos locais. Execute `bash gerar.sh` nesta pasta. O processo cria uma cópia do projeto em build/web, aplica as adaptações do WebView, compila e assina o APK em `entrega/Tres-Coroas-<versão>.apk`, sem sobrescrever um APK que já exista. Requer Node.js, as dependências instaladas em coroas, Python 3, OpenSSL, JDK 21 e o Android SDK local. Os diretórios sdk/android-15 e sdk/android-35 correspondem aos arquivos oficiais build-tools_r35_linux.zip e platform-35_r02.zip.

Na 1.16.0, cada herói tem uma vida. A queda do seu herói encerra a partida. Os rivais sem herói seguem na guerra com tropas comuns. Os dois pacotes incluem a Companhia Negra com seus três modelos próprios, territórios fixos, golpes com reação ao impacto, recompensas por perigo, guia de caça, as fronteiras neutras, bônus de joias para heróis e habilidades de área progressivas. A variante principal atualiza o pacote original de testes (1.10.1, 1.11.1, 1.12.0, 1.13.0, 1.14.0, 1.14.1 ou 1.15.1). A variante paralela atualiza Três Coroas Piratas e pode coexistir com a 1.11.0. Veja o guia em coroas/FERAS.md e coroas/GEMAS.md.

Mantenha o identificador do pacote, aumente o versionCode e use a mesma chave de teste em atualizações. A chave fica no diretório privado do usuário de compilação, fora do pacote. Não inclua a chave nos arquivos de distribuição. Alterar a assinatura de uma atualização impede instalar sobre a versão anterior.

A distribuição é um WebView de tela cheia com OpenGL ES 3.0, Android 8 ou mais recente, WebGL 2 e Android System WebView atualizado. O jogo usa uma origem HTTPS local interceptada pelo aplicativo e não solicita acesso à internet. Partidas são armazenadas apenas no aparelho, pelo menu Salvar. Limpar os dados ou desinstalar remove o salvamento.

O teste `python teste.py` requer Playwright e Chromium em /usr/bin/chromium. Lê os arquivos do APK e reproduz o conteúdo no Chromium com toque simulado. A instalação e a execução do aplicativo nativo exigem validação em Android.

Nota de 15/12/2026: a chave de teste usada na 1.10.1 não estava disponível no ambiente desta compilação. A 1.11.0 foi assinada com uma chave de teste nova (certificado SHA-256 f92f1878…3fc1d6). Por isso ela **não instala por cima** da 1.10.1: é preciso desinstalar a anterior, e o salvamento do aparelho se perde. As próximas atualizações devem usar esta mesma chave nova.

Na 1.11.1 Piratas a compilação principal usa novamente a assinatura original de teste da 1.10.1. Para aparelhos com a 1.11.0 do Claude foi criada uma variante de instalação independente com pacote com.janferri.trescoroas.piratas e dados próprios. Na tela de reinos, Treino pirata abre a defesa da mina de ouro sem alterar a carreira e o salvamento da partida. Para voltar, use o menu e Sair do treino.

Execute `bash paralelo.sh` para gerar a variante independente. Para testar o treino depois do build principal, use `python teste.py ../entrega/Tres-Coroas-1.16.0-vida-unica-teste.apk --treino`. O teste abre o treino no Chromium, pausa a simulação, verifica os três piratas e o salvamento separado e volta à tela de reinos.
