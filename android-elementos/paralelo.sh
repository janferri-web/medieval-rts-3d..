#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")"
temp=$(mktemp -d)
trap 'rm -rf "$temp"' EXIT
mkdir "$temp/android"
cp -r app gerar.sh "$temp/android/"
ln -s "$(realpath sdk)" "$temp/android/sdk"
ln -s "$(realpath ../coroas)" "$temp/coroas"
mkdir -p ../entrega
ln -s "$(realpath ../entrega)" "$temp/entrega"
cd "$temp/android"
# Outro identificador permite testar ao lado de uma assinatura incompatível.
sed -i 's/com.janferri.trescoroas.conquista/com.janferri.trescoroas.piratas/g; s/android:label="Três Coroas"/android:label="Três Coroas Piratas"/; s/-teste/-paralelo/' app/AndroidManifest.xml
sed -i 's/^package com.janferri.trescoroas.conquista;/package com.janferri.trescoroas.piratas;/' app/GameActivity.java
sed -i 's@classes/com/janferri/trescoroas/conquista@classes/com/janferri/trescoroas/piratas@' gerar.sh
bash gerar.sh
