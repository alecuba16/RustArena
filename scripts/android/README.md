# Android APK

A sideload-able Android app for RustArena with the whole site bundled inside
the APK: fully offline lessons, drills and word banks, no Android Studio, no
Gradle, no dependencies beyond the Android SDK command-line tools. Only
compiling code needs the network (the Rust Playground does that, same as in
the browser).

## How it works

`dist/` (the built site, ~11 MB uncompressed) ships as APK assets.
`MainActivity` serves them over `https://appassets.androidplatform.net` via
`shouldInterceptRequest`, so the WebView gets a real https origin:
pushState routing, `fetch()` and localStorage (progress, settings, gist
token) all work exactly like on the desktop site.

What a bare WebView lacks, the injected `window.RustArena` bridge provides:

- `downloadFile(name, mime, base64)` - saves to the system Downloads
  (MediaStore on Android 10+, legacy path with a runtime permission below)
- `shareText(text, url)` / `shareFile(name, mime, base64, text)` - the
  system share sheet; `BridgeProvider` (a plain ContentProvider, no
  androidx) serves the staged file to the chosen app
- `print(jobName)` - the Android print flow (printer or save as PDF), used
  by the certificate page

`https://rustarena.app/...` links (QR codes, transfer links, shared
certificates) open in the app through an intent filter and map to the
bundled copy; every other host (playground, docs, GitHub) opens in the
browser. WebView DevTools stay enabled in this debug-signed build
(`chrome://inspect`).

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
SITE_URL=https://rustarena.app npm run build   # dist with public share/transfer links
./build-apk.sh                                  # or: VERSION_CODE=5 VERSION_NAME=1.3 ./build-apk.sh
```

Produces `out/RustArena-debug.apk` (~4 MB), debug-signed for personal
sideloading (keystore created on first run, `rustarena-debug.keystore`,
password `rustarena`). Sideload with `adb install out/RustArena-debug.apk`
or by transferring the file to a phone.

Every content change needs a new `npm run build` + APK rebuild + reinstall:
the site inside the APK does not update itself. The launcher icons are
generated from the site's `public/icon-512.png`.

## Layout

- `build-apk.sh` - compiles, dexes, bundles dist/, aligns, signs
- `app/src/main/AndroidManifest.xml` - metadata, INTERNET (and legacy
  storage) permissions, deep-link filter, provider registration
- `app/src/main/java/app/rustarena/MainActivity.java` - asset server +
  WebView + JS bridge
- `app/src/main/java/app/rustarena/BridgeProvider.java` - read-only
  ContentProvider for shared files

Not a Play Store build: no release signing, no App Bundle, no upload keys.