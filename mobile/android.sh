#!/usr/bin/env bash
set -euo pipefail
# Only local and branch builds may produce an unsigned APK.
if [[ ${GITHUB_REF_TYPE:-} == tag || -n ${ANDROID_KEYSTORE_BASE64:-} || -n ${ANDROID_KEYSTORE_PASSWORD:-} ]]; then
  if [[ -z ${ANDROID_KEYSTORE_BASE64:-} || -z ${ANDROID_KEYSTORE_PASSWORD:-} ]]; then
    echo "Android signing requires both ANDROID_KEYSTORE_BASE64 and ANDROID_KEYSTORE_PASSWORD." >&2
    exit 1
  fi
fi

sdk=$ANDROID_HOME
tools="$sdk/build-tools/35.0.0"
jar="$sdk/platforms/android-35/android.jar"
cc="$sdk/ndk/27.2.12479018/toolchains/llvm/prebuilt/linux-x86_64/bin/aarch64-linux-android26-clang"
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
mkdir -p "$tmp"/{res/drawable,classes,lib/arm64-v8a} release
cp web/logo.png "$tmp/res/drawable/"
CGO_ENABLED=1 GOOS=android GOARCH=arm64 CC="$cc" CGO_LDFLAGS="-Wl,-z,max-page-size=16384" \
  go build -tags server -buildmode=c-shared -trimpath -ldflags="-s -w" -o "$tmp/lib/arm64-v8a/libquiz.so" .
javac -encoding UTF-8 -source 11 -target 11 -classpath "$jar" -d "$tmp/classes" mobile/MainActivity.java
"$tools/d8" --lib "$jar" --min-api 26 --output "$tmp" "$tmp"/classes/com/guohuiyuan/goquiz/*.class
"$tools/aapt2" compile --dir "$tmp/res" -o "$tmp/res.zip"
"$tools/aapt2" link -I "$jar" --manifest mobile/AndroidManifest.xml --min-sdk-version 26 --target-sdk-version 35 \
  --version-code "${GITHUB_RUN_NUMBER:-1}" --version-name "$VERSION" -o "$tmp/base.apk" "$tmp/res.zip"
(cd "$tmp" && zip -q -0 base.apk classes.dex lib/arm64-v8a/libquiz.so)
"$tools/zipalign" -P 16 -f 4 "$tmp/base.apk" "$tmp/aligned.apk"
out=release/go-quiz-android-arm64.apk
if [[ -n "${ANDROID_KEYSTORE_BASE64:-}" ]]; then
  printf '%s' "$ANDROID_KEYSTORE_BASE64" | base64 -d > "$tmp/key"
  args=()
  if [[ -n "${ANDROID_KEY_ALIAS:-}" ]]; then args+=(--ks-key-alias "$ANDROID_KEY_ALIAS"); fi
  if [[ -n "${ANDROID_KEY_PASSWORD:-}" ]]; then args+=(--key-pass env:ANDROID_KEY_PASSWORD); fi
  "$tools/apksigner" sign --ks "$tmp/key" --ks-pass env:ANDROID_KEYSTORE_PASSWORD "${args[@]}" --out "$out" "$tmp/aligned.apk"
  "$tools/apksigner" verify --verbose --print-certs "$out"
  rm -f "$out.idsig"
else
  out=release/go-quiz-android-arm64-unsigned.apk
  cp "$tmp/aligned.apk" "$out"
fi
"$tools/zipalign" -P 16 -c 4 "$out"
unzip -tq "$out"
"$tools/aapt" dump badging "$out" | grep 'com.guohuiyuan.goquiz'
