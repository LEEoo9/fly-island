import { useCallback, useEffect, useState } from "react";
import { Settings2 } from "lucide-react";
import { useTranslation } from "../../i18n";
import { getFiclashStatus, setFiclashMode, type FiclashMode, type FiclashStatus } from "./muse/api";
import { loadFiclashSettings, saveFiclashSettings, type FiclashSettings } from "./ficlashStorage";
import "./FiclashCard.css";

const POLL_MS = 15_000;
const MODES: FiclashMode[] = ["rule", "direct", "global"];

/** FIclash (mihomo): current node, delay and a rule/direct/global switch.
    Controller address and secret are the user's own island settings. */
export function FiclashCard() {
  const text = useTranslation().agent.ficlash;
  const [settings, setSettings] = useState<FiclashSettings>(loadFiclashSettings);
  const [status, setStatus] = useState<FiclashStatus | null>(null);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState<FiclashSettings>(settings);
  const [busy, setBusy] = useState(false);

  const read = useCallback((current: FiclashSettings) => {
    getFiclashStatus(current.apiUrl, current.secret)
      .then(setStatus)
      .catch(() => setStatus(null));
  }, []);

  useEffect(() => {
    read(settings);
    const timer = window.setInterval(() => read(settings), POLL_MS);
    return () => window.clearInterval(timer);
  }, [read, settings]);

  const switchMode = (mode: FiclashMode) => {
    if (busy || status?.mode === mode) return;
    setBusy(true);
    setFiclashMode(settings.apiUrl, settings.secret, mode)
      .then(setStatus)
      .catch(() => read(settings))
      .finally(() => setBusy(false));
  };

  const save = () => {
    saveFiclashSettings(draft);
    setSettings(draft);
    setEditing(false);
  };

  const online = Boolean(status?.online);
  return (
    <div className={`ficlash${online ? "" : " ficlash--offline"}`}>
      <span className="ficlash__dot" aria-hidden="true" />
      <strong>{text.name}</strong>
      {online ? (
        <span className="ficlash__node">
          {status?.node ?? "—"}
          {status?.delayMs !== null && status?.delayMs !== undefined && ` · ${text.delay(status.delayMs)}`}
        </span>
      ) : (
        <span className="ficlash__node">{text.offline}</span>
      )}
      <span className="ficlash__modes" role="group" aria-label={text.name}>
        {MODES.map((mode) => (
          <button
            key={mode}
            type="button"
            className={`ficlash__mode${status?.mode === mode ? " ficlash__mode--on" : ""}`}
            aria-pressed={status?.mode === mode}
            disabled={!online || busy}
            onClick={() => switchMode(mode)}
          >
            {text[mode]}
          </button>
        ))}
      </span>
      <button
        type="button"
        className="ficlash__gear"
        aria-label={text.settings}
        onClick={() => { setDraft(settings); setEditing((open) => !open); }}
      >
        <Settings2 size={14} aria-hidden="true" />
      </button>
      {editing && (
        <span className="ficlash__form">
          <input
            aria-label={text.apiUrl}
            placeholder={text.apiUrl}
            value={draft.apiUrl}
            onChange={(event) => setDraft({ ...draft, apiUrl: event.target.value })}
          />
          <input
            aria-label={text.secret}
            placeholder={text.secret}
            type="password"
            value={draft.secret}
            onChange={(event) => setDraft({ ...draft, secret: event.target.value })}
          />
          <button type="button" onClick={save}>{text.save}</button>
        </span>
      )}
    </div>
  );
}
