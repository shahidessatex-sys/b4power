#!/usr/bin/env bash
set -euo pipefail

site="$1"
sdk="${ANDROID_HOME:-}"
tools="${sdk}/build-tools/35.0.0"
platform="${sdk}/platforms/android-35/android.jar"

work="$(mktemp -d)"
trap 'rm -rf "$work"' EXIT

if [[ ! -x "$tools/aapt2" || ! -f "$platform" ]]; then
  cache="${NETLIFY_BUILD_BASE:-${TMPDIR:-/tmp}}/ironform-android-35"
  mkdir -p "$cache"
  fetch_sdk() {
    local filename="$1"
    local checksum="$2"
    if [[ ! -f "$cache/$filename" ]] || ! printf '%s  %s\n' "$checksum" "$cache/$filename" | sha1sum --check --status; then
      curl --fail --silent --show-error --retry 2 --max-time 120 "https://dl.google.com/android/repository/$filename" --output "$work/$filename"
      printf '%s  %s\n' "$checksum" "$work/$filename" | sha1sum --check --status
      mv "$work/$filename" "$cache/$filename"
    fi
    unzip -q "$cache/$filename" -d "$work/sdk"
  }
  fetch_sdk build-tools_r35_linux.zip 2cfaa0bbb2336e9ec18ed3ecea84fa2e2af607bc
  fetch_sdk platform-35_r02.zip 0bb560a90a7a2cbd0dd8348224d518b638fe7949
  tools="$(dirname "$(find "$work/sdk" -name aapt2 -type f -print -quit)")"
  platform="$(find "$work/sdk" -name android.jar -type f -print -quit)"
fi

mkdir -p "$work/compiled" "$work/classes" "$work/dex" dist/downloads
printf 'package app.ironform.gym; final class BuildSite { static final String URL = "%s"; }\n' "$site" > "$work/BuildSite.java"
"$tools/aapt2" compile --dir android/res -o "$work/resources.zip"
"$tools/aapt2" link -I "$platform" --manifest android/AndroidManifest.xml --java "$work/compiled" -o "$work/unsigned.apk" "$work/resources.zip"
javac --release 8 -classpath "$platform" -d "$work/classes" "$work/BuildSite.java" android/src/MainActivity.java "$work/compiled/app/ironform/gym/R.java"
jar cf "$work/code.jar" -C "$work/classes" .
"$tools/d8" --release --min-api 23 --lib "$platform" --output "$work/dex" "$work/code.jar"
zip -q -j "$work/unsigned.apk" "$work/dex/classes.dex"
"$tools/zipalign" -f 4 "$work/unsigned.apk" "$work/aligned.apk"

signing_key="$(openssl genpkey -algorithm RSA -pkeyopt rsa_keygen_bits:2048 2>/dev/null)"
"$tools/apksigner" sign \
  --key <(printf '%s\n' "$signing_key" | openssl pkcs8 -topk8 -nocrypt -outform DER) \
  --cert <(printf '%s\n' "$signing_key" | openssl req -x509 -new -key /dev/stdin -days 3650 -subj '/CN=Ironform Direct Download') \
  --v4-signing-enabled false --out dist/downloads/ironform.apk "$work/aligned.apk"
unset signing_key
"$tools/apksigner" verify dist/downloads/ironform.apk
