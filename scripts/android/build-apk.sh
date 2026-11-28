#!/usr/bin/env bash
# Build a sideload-able Android APK for RustArena: a fullscreen WebView around
# https://rustarena.app. Debug-signed (personal sideload); no Play Store steps.
# Needs: Java 17+, Android cmdline-tools (aapt2, d8, zipalign, apksigner), zip.
set -euo pipefail

ANDROID_ROOT="${ANDROID_ROOT:-/opt/homebrew/share/android-commandlinetools}"
BUILD_TOOLS="$ANDROID_ROOT/build-tools/36.0.0"
PLATFORM="$ANDROID_ROOT/platforms/android-36/android.jar"
HERE="$(cd "$(dirname "$0")" && pwd)"
APP="$HERE/app"
OUT="$HERE/out"
KEYSTORE="$HERE/rustarena-debug.keystore"
REPO_ROOT="$(cd "$HERE/../.." && pwd)"

rm -rf "$OUT"
mkdir -p "$OUT/classes" "$OUT/apk"

echo "==> Compiling Java"
javac --release 11 -cp "$PLATFORM" -d "$OUT/classes" \
  "$APP/src/main/java/app/rustarena/MainActivity.java" \
  "$APP/src/main/java/app/rustarena/BridgeProvider.java"

echo "==> Dexing"
"$BUILD_TOOLS/d8" --release --lib "$PLATFORM" --min-api 24 --output "$OUT/apk" \
  $(find "$OUT/classes" -name '*.class')

echo "==> Icon"
# Launcher icon: the site's own PNG, resized into mipmap densities.
ICON_SRC="$REPO_ROOT/public/icon-512.png"
[[ -f "$ICON_SRC" ]] || { echo "icon source missing: $ICON_SRC"; exit 1; }
for d in mdpi hdpi xhdpi xxhdpi xxxhdpi; do
  case $d in
    mdpi) px=48;; hdpi) px=72;; xhdpi) px=96;; xxhdpi) px=144;; xxxhdpi) px=192;;
  esac
  mkdir -p "$OUT/apk/res/mipmap-$d"
  sips -z "$px" "$px" "$ICON_SRC" --out "$OUT/apk/res/mipmap-$d/ic_launcher.png" >/dev/null
done

echo "==> Packaging resources"
# aapt2 with an empty res dir plus the manifest keeps this a plain build; icons go in raw.
"$BUILD_TOOLS/aapt2" compile --dir "$OUT/apk/res" -o "$OUT/res.zip"
"$BUILD_TOOLS/aapt2" link -o "$OUT/base.apk" -I "$PLATFORM" --manifest "$APP/src/main/AndroidManifest.xml" \
  --version-code "${VERSION_CODE:-1}" --version-name "${VERSION_NAME:-1.0}" "$OUT/res.zip" --auto-add-overlay

echo "==> Bundling the site"
# The whole built site ships inside the APK so the app is fully offline; MainActivity
# serves these assets under https://appassets.androidplatform.net.
SITE="$REPO_ROOT/dist"
[[ -f "$SITE/index.html" ]] || { echo "dist/ missing; run: npm run build"; exit 1; }
cp -R "$SITE" "$OUT/apk/assets"

echo "==> Adding dex + assets"
cd "$OUT/apk"
zip -q -r "$OUT/base.apk" classes.dex assets
cd "$OUT"

echo "==> Aligning"
"$BUILD_TOOLS/zipalign" -f 4 base.apk aligned.apk

echo "==> Signing"
if [[ ! -f "$KEYSTORE" ]]; then
  keytool -genkeypair -keystore "$KEYSTORE" -alias rustarena -keyalg RSA -keysize 2048 \
    -validity 10000 -storepass rustarena -keypass rustarena \
    -dname "CN=RustArena Debug,O=RustArena,C=US"
fi
"$BUILD_TOOLS/apksigner" sign --ks "$KEYSTORE" --ks-pass pass:rustarena --key-pass pass:rustarena \
  --out "RustArena-debug.apk" aligned.apk

echo "==> Done: $OUT/RustArena-debug.apk"
"$BUILD_TOOLS/apksigner" verify --print-certs "$OUT/RustArena-debug.apk" | head -5
