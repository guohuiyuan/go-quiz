#!/usr/bin/env bash
set -euo pipefail
mkdir -p release staging
arch=$(go env GOARCH)
os=$(go env GOOS)
if [[ $1 == cli ]]; then
  for pair in linux/386 linux/amd64 linux/arm linux/arm64 windows/amd64 windows/arm64 darwin/amd64 darwin/arm64; do
    target=${pair%/*}
    cpu=${pair#*/}
    name="go-quiz-cli-$target-$cpu"
    suffix=""
    if [[ $target == windows ]]; then suffix=.exe; fi
    CGO_ENABLED=0 GOOS="$target" GOARCH="$cpu" go build -tags server -trimpath -ldflags='-s -w' -o "staging/go-quiz$suffix" .
    if [[ $target == windows ]]; then
      zip -jq "release/$name.zip" staging/go-quiz.exe LICENSE README.md
    else
      tar -czf "release/$name.tar.gz" LICENSE README.md -C staging go-quiz
    fi
  done
  exit
fi
go test ./...
base="go-quiz-desktop-$os-$arch"
if [[ $os == windows ]]; then
  go build -trimpath -ldflags='-s -w -H=windowsgui' -o staging/go-quiz.exe .
  pwsh -NoProfile -Command '
    $ErrorActionPreference="Stop"
    Add-Type -AssemblyName System.Drawing
    if (![Drawing.Icon]::ExtractAssociatedIcon((Resolve-Path staging/go-quiz.exe))) { throw "Missing icon" }
    Compress-Archive -Path staging/go-quiz.exe,LICENSE,README.md -DestinationPath release/go-quiz-desktop-windows-amd64.zip'
  exit
fi
go build -trimpath -ldflags='-s -w' -o staging/go-quiz .
tar -czf "release/$base.tar.gz" LICENSE README.md -C staging go-quiz
if [[ $os == darwin ]]; then
  mkdir -p staging/icon.iconset
  for n in 16 32 128 256 512; do
    sips -z "$n" "$n" artwork/logo.png --out "staging/icon.iconset/icon_${n}x$n.png"
    sips -z "$((2*n))" "$((2*n))" artwork/logo.png --out "staging/icon.iconset/icon_${n}x$n@2x.png"
  done
  iconutil -c icns staging/icon.iconset
  app=staging/dmg/知晴.app
  mkdir -p "$app/Contents/MacOS" "$app/Contents/Resources"
  cp staging/go-quiz "$app/Contents/MacOS/"
  cp staging/icon.icns "$app/Contents/Resources/"
  python3 - "$app" <<'PY'
import os,sys,plistlib,pathlib
info=dict(CFBundleExecutable="go-quiz",CFBundleName="知晴",CFBundleIdentifier="com.guohuiyuan.goquiz",
 CFBundleIconFile="icon.icns",CFBundlePackageType="APPL",CFBundleVersion=os.environ["GITHUB_RUN_NUMBER"],
 CFBundleShortVersionString=os.environ["VERSION"].split("-")[0],NSHighResolutionCapable=True)
(pathlib.Path(sys.argv[1])/"Contents/Info.plist").write_bytes(plistlib.dumps(info))
PY
  codesign --force --sign - "$app"
  codesign --verify --deep --strict "$app"
  ln -s /Applications staging/dmg/Applications
  hdiutil create -volname 知晴 -srcfolder staging/dmg -format UDZO "release/$base.dmg"
  hdiutil verify "release/$base.dmg"
  productbuild --component "$app" /Applications "release/$base.pkg"
  pkgutil --check-signature "release/$base.pkg" || pkgutil --expand "release/$base.pkg" staging/pkg
  mkdir -p staging/cli
  CGO_ENABLED=0 go build -tags server -trimpath -ldflags='-s -w' -o staging/cli/go-quiz .
  pkgbuild --root staging/cli --identifier com.guohuiyuan.goquiz.cli --install-location /usr/local/bin \
    --version "$GITHUB_RUN_NUMBER" "release/go-quiz-cli-darwin-$arch.pkg"
  cp "release/go-quiz-cli-darwin-$arch.pkg" staging/cli/
  hdiutil create -srcfolder staging/cli -format UDZO "release/go-quiz-cli-darwin-$arch.dmg"
  hdiutil verify "release/go-quiz-cli-darwin-$arch.dmg"
else
  mkdir -p AppDir/usr/bin
  cp staging/go-quiz AppDir/usr/bin/
  cp web/logo.png AppDir/go-quiz.png
  cat > AppDir/go-quiz.desktop <<'EOF'
[Desktop Entry]
Name=知晴
Exec=go-quiz
Icon=go-quiz
Terminal=false
Type=Application
Categories=Education;
EOF
  ln -s usr/bin/go-quiz AppDir/AppRun
  go install github.com/goreleaser/nfpm/v2/cmd/nfpm@v2.43.4
  cat > staging/nfpm.yaml <<EOF
name: go-quiz
arch: $arch
platform: linux
version: "$VERSION"
maintainer: guohuiyuan <guohuiyuan@users.noreply.github.com>
description: Zhiqing offline quiz app
license: AGPL-3.0-only
overrides:
  deb:
    depends: [libgtk-3-0, libwebkit2gtk-4.1-0]
  rpm:
    depends: [gtk3, webkit2gtk4.1]
contents:
  - src: staging/go-quiz
    dst: /usr/bin/go-quiz
  - src: AppDir/go-quiz.desktop
    dst: /usr/share/applications/go-quiz.desktop
  - src: web/logo.png
    dst: /usr/share/icons/hicolor/512x512/apps/go-quiz.png
EOF
  for fmt in deb rpm; do
    "$(go env GOPATH)/bin/nfpm" package -f staging/nfpm.yaml -p "$fmt" -t "release/$base.$fmt"
  done
  dpkg-deb -c "release/$base.deb" | grep go-quiz.png
  rpm -qlp "release/$base.rpm" | grep go-quiz.png
  curl -fLsS --retry 3 https://github.com/AppImage/appimagetool/releases/download/continuous/appimagetool-x86_64.AppImage -o staging/appimagetool
  chmod +x staging/appimagetool
  ARCH=x86_64 staging/appimagetool --appimage-extract-and-run AppDir "release/$base.AppImage"
  chmod +x "release/$base.AppImage"
  "release/$base.AppImage" --appimage-extract >/dev/null
  test -x squashfs-root/AppRun
fi
