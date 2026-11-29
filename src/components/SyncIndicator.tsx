import { useSyncExternalStore } from "react";
import { Link } from "react-router-dom";
import { Github } from "lucide-react";
import { gistConfig, syncStatus } from "../lib/sync";
import { subscribe } from "../state/store";

// Bumped by emitChange() whenever the gist config (or any store state) changes,
// so useSyncExternalStore re-renders and the fresh gistConfig() is read.
let version = 0;
const bump = () => version++;

/**
 * A shared hook for the header indicator and the sync panel: true when a gist
 * token is stored. Login, disconnect and every gist write notify store
 * subscribers, so both views re-read localStorage and stay in step.
 */
export function useGistToken(): boolean {
  useSyncExternalStore(
    (onStoreChange) => subscribe(() => {
      bump();
      onStoreChange();
    }),
    () => version,
    () => version
  );
  return !!gistConfig();
}
/** The GitHub mark with a status dot in the top bar: green when a token is stored
 * and sync is fine, amber while syncing, red when the last sync failed. Hidden when logged out. */
export default function SyncIndicator() {
  const connected = useGistToken();
  const status = useSyncExternalStore(syncStatus.subscribe, syncStatus.get);

  if (!connected) return null; // logged out: no icon, the sync panel invites login instead

  const tone =
    status.state === "error" ? "err" : status.state === "syncing" ? "busy" : status.state === "ok" ? "ok" : "ok";
  const label =
    status.state === "error"
      ? `Sync problem: ${status.message}`
      : status.state === "syncing"
        ? status.message || "Syncing with your gist"
        : "Logged in with GitHub. Progress syncs to your private gist.";
  return (
    <Link to="/profile#sync" className="icon-btn sync-ind" data-tone={tone} title={label} aria-label={label}>
      <Github className="icon" aria-hidden="true" />
      <span className="sync-dot" aria-hidden="true" />
    </Link>
  );
}
