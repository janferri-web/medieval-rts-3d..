#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")"
root="$(pwd)"
bt="$root/sdk/android-15"
jar="$root/sdk/android-35/android.jar"
ver="$(sed -n 's/.*versionName="\([^"]*\)".*/\1/p' app/AndroidManifest.xml)"
out="$root/../entrega/Tres-Coroas-$ver.apk"
mkdir -p "$root/../entrega"
[ -e "$out" ] && { echo "Já existe $out (não sobrescrevo)"; exit 1; }
mkdir -p build/{classes,web}
cp -r ../coroas/{src,index.html,package.json} build/web/
ln -sfn "$root/../coroas/node_modules" build/web/node_modules
ln -sfn "$root/../coroas/public" build/web/public
(cd build/web && python ../../app/adapt.py && ./node_modules/.bin/vite build --target chrome100)
"$bt/aapt2" compile --dir app/res -o build/res.zip
"$bt/aapt2" link --manifest app/AndroidManifest.xml -I "$jar" -o build/app.apk build/res.zip
java com.sun.tools.javac.Main -source 8 -target 8 -Xlint:-options -bootclasspath "$bt/core-lambda-stubs.jar:$jar" -d build/classes app/GameActivity.java
"$bt/d8" --release --min-api 26 --lib "$jar" --output build build/classes/com/janferri/trescoroas/conquista/*.class
python - <<'PY'
import zipfile
from pathlib import Path
with zipfile.ZipFile('build/app.apk','a',compression=zipfile.ZIP_DEFLATED,compresslevel=6) as z:
    z.write('build/classes.dex','classes.dex',compress_type=zipfile.ZIP_STORED)
    for p in sorted(Path('build/web/dist').rglob('*')):
        if p.is_file():z.write(p,'assets/game/'+str(p.relative_to('build/web/dist')),compress_type=zipfile.ZIP_STORED if p.suffix in ('.webp','.bin') else zipfile.ZIP_DEFLATED)
PY
"$bt/zipalign" -f 4 build/app.apk build/aligned.apk
keys="$HOME/.tres-coroas-apk"
mkdir -pm 700 "$keys"
if [ ! -f "$keys/teste.p12" ];then
 (umask 077;openssl rand -hex 32 >"$keys/pass";keytool -genkeypair -alias conquista -keystore "$keys/teste.p12" -storetype PKCS12 -storepass:file "$keys/pass" -validity 10000 -keyalg RSA -keysize 3072 -dname 'CN=Tres Coroas Teste, O=Imperio Medieval, C=BR')
fi
"$bt/apksigner" sign --ks "$keys/teste.p12" --ks-pass "file:$keys/pass" --ks-key-alias conquista --v4-signing-enabled false --out "$out" build/aligned.apk
"$bt/apksigner" verify --verbose --print-certs "$out"
"$bt/zipalign" -c 4 "$out"
"$bt/aapt" dump badging "$out"
ls -lh "$out"
sha256sum "$out"
