import { useCallback, useEffect, useRef, useState } from "react";
import { Network, Settings2 } from "lucide-react";
import { useTranslation } from "../../i18n";
import { PageButtonContent } from "../appearance/PageButtonContent";
import type { PageButtonStyle } from "../appearance/types";
import { getFiclashStatus, setFiclashMode, type FiclashMode, type FiclashStatus } from "./muse/api";
import { loadFiclashSettings, saveFiclashSettings, type FiclashSettings } from "./ficlashStorage";
import "./FiclashCard.css";

const POLL_MS = 15_000;
const MODES: FiclashMode[] = ["rule", "direct", "global"];

/** FIclash (mihomo) as a tab in the island's top bar, after Messages:
    clicking it opens a popover with the current node, delay, the
    rule/direct/global switch and the controller settings. Controller
    address and secret are the user's own island settings. */
export function FiclashHeaderTab({ styleMode }: { styleMode: PageButtonStyle }) {
  const text = useTranslation().agent.ficlash;
  const [settings, setSettings] = useState<FiclashSettings>(loadFiclashSettings);
  const [status, setStatus] = useState<FiclashStatus | null>(null);
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState<FiclashSettings>(settings);
  const [busy, setBusy] = useState(false);
  const rootRef = useRef<HTMLSpanElement>(null);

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

  // Clicking anywhere else on the island closes the popover.
  useEffect(() => {
    if (!open) return;
    const close = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) { setOpen(false); setEditing(false); }
    };
    document.addEventListener("pointerdown", close, true);
    return () => document.removeEventListener("pointerdown", close, true);
  }, [open]);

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
  const labeled = styleMode === "iconLabel";
  return (
    <span className="ficlash-tab" ref={rootRef}>
      <button
        type="button"
        data-tip={text.name}
        data-page-button={labeled ? "ficlash" : undefined}
        className={`dot-button dot-button--ficlash${labeled ? " dot-button--icon dot-button--icon-label" : styleMode === "capsule" ? " dot-button--capsule" : " dot-button--icon"}${open ? " dot-button--active" : ""}`}
        aria-label={text.name}
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={(event) => {
          event.stopPropagation();
          setOpen((was) => !was);
          setEditing(false);
          if (!open) read(settings);
        }}
      >
        {styleMode !== "capsule" && (
          <PageButtonContent
            icon={<Network size={16} strokeWidth={1.5} absoluteStrokeWidth aria-hidden="true" />}
            label={labeled ? text.name : undefined}
          />
        )}
        <span className={`ficlash-tab__dot${online ? " ficlash-tab__dot--on" : ""}`} aria-hidden="true" />
      </button>
      {open && (
        <span className="ficlash-pop" role="dialog" aria-label={text.name}>
          <span className="ficlash-pop__head">
            <span className={`ficlash__dot${online ? "" : " ficlash__dot--off"}`} aria-hidden="true" />
            <strong>{text.name}</strong>
            <span className="ficlash-pop__node">
              {online
                ? `${status?.node ?? "—"}${status?.delayMs !== null && status?.delayMs !== undefined ? ` · ${text.delay(status.delayMs)}` : ""}`
                : text.offline}
            </span>
            <button
              type="button"
              className="ficlash__gear"
              aria-label={text.settings}
              onClick={() => { setDraft(settings); setEditing((was) => !was); }}
            >
              <Settings2 size={14} aria-hidden="true" />
            </button>
          </span>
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
              <button type="button" className="ficlash__save" onClick={save}>{text.save}</button>
            </span>
          )}
        </span>
      )}
    </span>
  );
}
