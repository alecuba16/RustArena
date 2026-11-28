// GitHub OAuth device flow, the only login that needs no backend:
// https://docs.github.com/en/apps/oauth-apps/building-oauth-apps/device-flow
// The browser asks GitHub for a short user code, the learner enters it at
// github.com/login/device, and we poll until GitHub hands back a token.

const CLIENT_ID = import.meta.env.VITE_GH_CLIENT_ID as string | undefined;

export type DeviceLoginInfo = { userCode: string; verificationUrl: string; expiresIn: number; interval: number; deviceCode: string };

const CODE_URL = "https://github.com/login/device/code";
const TOKEN_URL = "https://github.com/login/oauth/access_token";

/** Step 1: ask GitHub for a user code the learner types in on another screen. */
export async function startDeviceLogin(signal?: AbortSignal): Promise<DeviceLoginInfo> {
  const body = new URLSearchParams({ client_id: CLIENT_ID ?? "", scope: "gist" });
  const r = await fetch(CODE_URL, {
    method: "POST",
    headers: { Accept: "application/json", "Content-Type": "application/x-www-form-urlencoded" },
    body,
    signal,
  });
  if (!r.ok) throw new Error(`GitHub could not start the login (answered ${r.status}).`);
  const j = (await r.json()) as { device_code?: string; user_code?: string; verification_uri?: string; expires_in?: number; interval?: number; error?: string; error_description?: string };
  if (j.error || !j.device_code || !j.user_code || !j.verification_uri) throw new Error(j.error_description || "GitHub could not start the login.");
  return { userCode: j.user_code, verificationUrl: j.verification_uri, expiresIn: j.expires_in ?? 900, interval: j.interval ?? 5, deviceCode: j.device_code };
}

/** Step 2: poll until the learner approves, then return the access token. */
export async function pollDeviceToken(deviceCode: string, interval: number, signal?: AbortSignal): Promise<string> {
  const wait = (ms: number) => new Promise<void>((res, rej) => {
    const t = setTimeout(res, ms);
    signal?.addEventListener("abort", () => { clearTimeout(t); rej(new DOMException("Aborted", "AbortError")); }, { once: true });
  });
  let iv = Math.max(1, interval) * 1000;
  for (;;) {
    await wait(iv);
    const body = new URLSearchParams({ client_id: CLIENT_ID ?? "", device_code: deviceCode, grant_type: "urn:ietf:params:oauth:grant-type:device_code" });
    const r = await fetch(TOKEN_URL, {
      method: "POST",
      headers: { Accept: "application/json", "Content-Type": "application/x-www-form-urlencoded" },
      body,
      signal,
    });
    if (!r.ok) throw new Error(`GitHub login check failed (answered ${r.status}).`);
    const j = (await r.json()) as { access_token?: string; error?: string; error_description?: string; interval?: number };
    if (j.access_token) return j.access_token;
    if (j.error === "authorization_pending") continue;
    if (j.error === "slow_down") { iv = Math.round(iv * 1.5); continue; }
    if (j.error === "expired_token") throw new Error("The code expired. Start the login again.");
    if (j.error === "access_denied") throw new Error("GitHub login was denied. Start again if that was a mistake.");
    throw new Error(j.error_description || "GitHub login did not complete.");
  }
}

/** The whole flow: onUserCode gets the code to show, the promise resolves with the token. */
export async function loginWithGitHub(onUserCode: (info: DeviceLoginInfo) => void, signal?: AbortSignal): Promise<string> {
  const info = await startDeviceLogin(signal);
  onUserCode(info);
  return pollDeviceToken(info.deviceCode, info.interval, signal);
}