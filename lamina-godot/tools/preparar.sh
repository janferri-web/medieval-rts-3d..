#!/usr/bin/env bash
# Prepara o ambiente para abrir, testar e exportar o jogo (Linux x86_64).
#  - Godot 4.8 (editor) e os modelos de exportação do Android
#  - SDK do Android (platform-tools, build-tools 36.1, android-36) e chave de depuração
#  - binários dos addons Terrain3D 1.1.0 e Voxel Tools (GDExtension 1.7x)
# Uso: tools/preparar.sh   (idempotente; precisa de java 17+ e unzip)
set -euo pipefail
cd "$(dirname "$0")/.."
GV=4.8
GODOT_DIR=${GODOT_DIR:-/opt/godot}
ANDROID_HOME=${ANDROID_HOME:-/opt/android/sdk}
TPL="$HOME/.local/share/godot/export_templates/${GV}.stable"

mkdir -p "$GODOT_DIR"
if [ ! -x "$GODOT_DIR/Godot_v${GV}-stable_linux.x86_64" ]; then
  curl -sL -o "$GODOT_DIR/editor.zip" "https://github.com/godotengine/godot/releases/download/${GV}-stable/Godot_v${GV}-stable_linux.x86_64.zip"
  unzip -oq "$GODOT_DIR/editor.zip" -d "$GODOT_DIR" && rm "$GODOT_DIR/editor.zip"
fi
ln -sf "$GODOT_DIR/Godot_v${GV}-stable_linux.x86_64" /usr/local/bin/godot 2>/dev/null || true

if [ ! -f "$TPL/android_release.apk" ]; then
  mkdir -p "$TPL"
  curl -sL -o "$GODOT_DIR/templates.tpz" "https://github.com/godotengine/godot/releases/download/${GV}-stable/Godot_v${GV}-stable_export_templates.tpz"
  unzip -ojq "$GODOT_DIR/templates.tpz" 'templates/android*' 'templates/version.txt' -d "$TPL"
  rm "$GODOT_DIR/templates.tpz"
fi

if [ ! -d "$ANDROID_HOME/build-tools/36.1.0" ]; then
  mkdir -p "$ANDROID_HOME/cmdline-tools"
  CL=$(curl -s https://dl.google.com/android/repository/repository2-3.xml | grep -o 'commandlinetools-linux-[0-9]*_latest.zip' | sort -t- -k3 -n | uniq | tail -1)
  curl -sL -o /tmp/cl.zip "https://dl.google.com/android/repository/$CL"
  rm -rf /tmp/cmdline-tools && unzip -oq /tmp/cl.zip -d /tmp && rm -rf "$ANDROID_HOME/cmdline-tools/latest" && mv /tmp/cmdline-tools "$ANDROID_HOME/cmdline-tools/latest"
  yes | "$ANDROID_HOME/cmdline-tools/latest/bin/sdkmanager" --sdk_root="$ANDROID_HOME" --licenses >/dev/null || true
  "$ANDROID_HOME/cmdline-tools/latest/bin/sdkmanager" --sdk_root="$ANDROID_HOME" "platform-tools" "build-tools;36.1.0" "platforms;android-36" >/dev/null
fi
KS="$(dirname "$ANDROID_HOME")/debug.keystore"
[ -f "$KS" ] || keytool -genkeypair -keystore "$KS" -storepass android -alias androiddebugkey -keypass android -keyalg RSA -keysize 2048 -validity 10000 -dname "CN=Android Debug,O=Android,C=US" >/dev/null 2>&1

# binários dos addons (o resto do addon está no repositório)
if [ ! -f addons/terrain_3d/bin/libterrain.android.release.arm64.so ]; then
  curl -sL -o /tmp/t3d.zip https://github.com/TokisanGames/Terrain3D/releases/download/v1.1.0-stable/Terrain3D_v1.1.0-stable.zip
  rm -rf /tmp/t3d && unzip -oq /tmp/t3d.zip -d /tmp/t3d && mkdir -p addons/terrain_3d/bin
  cp /tmp/t3d/addons/terrain_3d/bin/libterrain.{android,linux}.* addons/terrain_3d/bin/ 2>/dev/null || cp /tmp/t3d/addons/terrain_3d/bin/*android*arm64* /tmp/t3d/addons/terrain_3d/bin/*linux* addons/terrain_3d/bin/
  rm -f addons/terrain_3d/bin/*arm32*
fi
if [ ! -f addons/zylann.voxel/bin/libvoxel.android.template_release.arm64.so ]; then
  curl -sL -o /tmp/vox.zip https://github.com/Zylann/godot_voxel/releases/download/v1.7x/GodotVoxelExtension.zip
  rm -rf /tmp/vox && unzip -oq /tmp/vox.zip -d /tmp/vox && mkdir -p addons/zylann.voxel/bin
  cp /tmp/vox/addons/zylann.voxel/bin/libvoxel.android.*arm64.so /tmp/vox/addons/zylann.voxel/bin/libvoxel.linux.*x86_64.so addons/zylann.voxel/bin/
fi

# configurações do editor (SDK, Java, chave)
godot --headless --editor --quit --path . >/dev/null 2>&1 || true
ES="$HOME/.config/godot/editor_settings-${GV}.tres"
JAVA=$(dirname "$(dirname "$(readlink -f "$(command -v java)")")")
python3 - "$ES" "$ANDROID_HOME" "$JAVA" "$KS" <<'PY'
import re, sys
f, sdk, java, ks = sys.argv[1:]
s = open(f).read()
for k, v in {'export/android/android_sdk_path': sdk, 'export/android/java_sdk_path': java, 'export/android/debug_keystore': ks,
             'export/android/debug_keystore_user': 'androiddebugkey', 'export/android/debug_keystore_pass': 'android'}.items():
    line = f'{k} = "{v}"'
    s = re.sub('^' + re.escape(k) + ' = .*$', line, s, flags=re.M) if re.search('^' + re.escape(k) + ' =', s, re.M) else s.rstrip('\n') + '\n' + line + '\n'
open(f, 'w').write(s)
PY
echo "pronto: $(godot --version)"
