#!/usr/bin/env bash
set -euo pipefail
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
app="$tmp/Payload/GoQuiz.app"
mkdir -p "$app" release
sdk=$(xcrun --sdk iphoneos --show-sdk-path)
cc=$(xcrun --sdk iphoneos --find clang)
flags="-isysroot $sdk -arch arm64 -miphoneos-version-min=15.0"
CGO_ENABLED=1 CC="$cc" CGO_CFLAGS="$flags" CGO_LDFLAGS="$flags" GOOS=ios GOARCH=arm64 \
  go build -tags server -buildmode=c-archive -trimpath -ldflags="-s -w" -o "$tmp/quiz.a" .
"$cc" -isysroot "$sdk" -arch arm64 -miphoneos-version-min=15.0 -I"$tmp" -fobjc-arc \
  mobile/main.m "$tmp/quiz.a" -framework UIKit -framework Foundation -framework CoreFoundation \
  -framework WebKit -framework Security -framework SystemConfiguration -framework CoreGraphics \
  -lresolv -o "$app/GoQuiz"
sips -z 120 120 web/logo.png --out "$app/Icon@2x.png"
sips -z 180 180 web/logo.png --out "$app/Icon@3x.png"
python3 - "$app" <<'PY'
import os,plistlib,sys,pathlib
p=pathlib.Path(sys.argv[1])
info=dict(CFBundleDisplayName="知晴", CFBundleName="GoQuiz", CFBundleExecutable="GoQuiz",
 CFBundlePackageType="APPL", CFBundleIdentifier=os.getenv("IOS_APP_ID") or "com.guohuiyuan.goquiz",
 CFBundleShortVersionString=os.getenv("VERSION","1.0.0").split("-")[0],
 CFBundleVersion=os.getenv("GITHUB_RUN_NUMBER","1"), MinimumOSVersion="15.0",
 UIDeviceFamily=[1,2], CFBundleSupportedPlatforms=["iPhoneOS"], UILaunchScreen={},
 CFBundleIcons=dict(CFBundlePrimaryIcon=dict(CFBundleIconFiles=["Icon"])),
 NSAppTransportSecurity=dict(NSAllowsLocalNetworking=True))
(p/"Info.plist").write_bytes(plistlib.dumps(info))
PY
plutil -lint "$app/Info.plist"
lipo -verify_arch arm64 "$app/GoQuiz"
package() {
  local archive="$PWD/release/go-quiz-ios-$1.ipa"
  (cd "$tmp" && zip -qr "$archive" Payload)
  unzip -tq "$archive"
}
package unsigned
if [[ -n "${IOS_CERTIFICATE_P12_BASE64:-}" || -n "${IOS_PROVISION_PROFILE_BASE64:-}" ]]; then
  printf '%s' "$IOS_CERTIFICATE_P12_BASE64" | base64 -D > "$tmp/cert.p12"
  printf '%s' "$IOS_PROVISION_PROFILE_BASE64" | base64 -D > "$app/embedded.mobileprovision"
  pass=$(openssl rand -hex 20)
  key="$tmp/app.keychain-db"
  security create-keychain -p "$pass" "$key"
  trap 'security delete-keychain "$key"; rm -rf "$tmp"' EXIT
  security unlock-keychain -p "$pass" "$key"
  security list-keychains -d user -s "$key"
  security import "$tmp/cert.p12" -k "$key" -P "$IOS_CERTIFICATE_PASSWORD" -T /usr/bin/codesign
  security set-key-partition-list -S apple-tool:,apple: -s -k "$pass" "$key" >/dev/null
  security cms -D -i "$app/embedded.mobileprovision" > "$tmp/profile.plist"
  plutil -extract Entitlements xml1 -o "$tmp/ent.plist" "$tmp/profile.plist"
  identity=$(security find-identity -v -p codesigning "$key" | awk 'NR==1 {print $2}')
  codesign --force --sign "$identity" --entitlements "$tmp/ent.plist" "$app"
  codesign --verify --strict "$app"
  package signed
fi
