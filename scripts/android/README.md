# Android APK

A minimal, sideload-able Android app for RustArena: a fullscreen WebView over
the deployed site (https://rustarena.app). No Android Studio, no Gradle, no
dependencies beyond the Android SDK command-line tools.

The site is a static PWA and compiles code on the Rust Playground, so the app
is a thin shell: JavaScript + DOM storage enabled, back button walks the
WebView history, external links open in the browser. Offline it serves the
site's own service-worker cache.

## Requirements

- Java 17+ (`javac`, `keytool`)
- Android SDK cmdline-tools with `build-tools/36.0.0` and `platforms/android-36`
  (Homebrew: `brew install android-commandlinetools`)
- `zip`, `sips` (macOS)

If your SDK lives elsewhere, point `ANDROID_ROOT` at it:

```sh
ANDROID_ROOT=/path/to/sdk ./build-apk.sh
```

## Build

```sh
./build-apk.sh
```

Produces `out/RustArena-debug.apk`, debug-signed for personal sideloading
(keystore is created on first run, `rustarena-debug.keystore`, password
`rustarena`). Sideload with `adb install out/RustArena-debug.apk` or by
transferring the file to a phone.

The launcher icons are generated from the site's `public/icon-512.png`.

## Layout

- `build-apk.sh` - compiles, dexes, packages, aligns, signs
- `app/src/main/AndroidManifest.xml` - app metadata, INTERNET permission
- `app/src/main/java/app/rustarena/MainActivity.java` - the WebView activity

Not a Play Store build: no release signing, no App Bundle, no upload keys.
