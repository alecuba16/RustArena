// What a plain browser gives us for free but an Android WebView does not: downloads,
// the share sheet and printing. Inside the RustArena APK, MainActivity injects
// window.RustArena (a JS bridge); these helpers use it when present and fall back to
// the normal web APIs everywhere else, so there is one code path for both worlds.

type AndroidBridge = {
  downloadFile(name: string, mime: string, base64: string): void;
  shareText(text: string, url?: string): void;
  shareFile(name: string, mime: string, base64: string, text: string): void;
  print(jobName: string): void;
};

declare global {
  interface Window {
    RustArena?: AndroidBridge;
  }
}

export function inApp(): boolean {
  return typeof window !== "undefined" && window.RustArena != null;
}

async function toBase64(blob: Blob): Promise<string> {
  // 3MB per 100k steps of progress is far away; fine as a JS string.
  const buf = new Uint8Array(await blob.arrayBuffer());
  let bin = "";
  for (let i = 0; i < buf.length; i += 0x8000) bin += String.fromCharCode(...buf.subarray(i, i + 0x8000));
  return btoa(bin);
}

/** Save a file to the user's device. Returns true when handled by the app bridge. */
export async function saveFile(name: string, mime: string, blob: Blob): Promise<boolean> {
  if (inApp()) {
    window.RustArena!.downloadFile(name, mime, await toBase64(blob));
    return true;
  }
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  return false;
}

/** Share text and an optional link. Returns true when handled by the app bridge. */
export function shareText(text: string, url?: string): boolean {
  if (inApp()) {
    window.RustArena!.shareText(text, url);
    return true;
  }
  if (navigator.share) {
    void navigator.share({ title: "RustArena", text, url }).catch(() => {});
    return true;
  }
  return false;
}

/** Share a file (image, JSON export) with the system share sheet. Returns the path taken. */
export async function shareFile(name: string, mime: string, blob: Blob, text: string): Promise<"app" | "web" | "download"> {
  if (inApp()) {
    window.RustArena!.shareFile(name, mime, await toBase64(blob), text);
    return "app";
  }
  const file = new File([blob], name, { type: mime });
  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], text });
      return "web";
    } catch (e) {
      if ((e as Error).name === "AbortError") return "web";
    }
  }
  await saveFile(name, mime, blob);
  return "download";
}

/** Print the current page (the certificate, mainly). Returns true when handled by the app bridge. */
export function print(jobName: string): boolean {
  if (inApp()) {
    window.RustArena!.print(jobName);
    return true;
  }
  window.print();
  return false;
}