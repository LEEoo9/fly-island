import { useEffect, useState } from "react";
import { useTranslation } from "../../i18n";
import { getMuseStatus, type MuseStatus } from "./muse/api";
import { QuotaRings } from "./QuotaRings";
import "./MuseStatusCard.css";

const POLL_MS = 30_000;

/** Muse （宙斯）: weekly-usage ring, state light and one-line status, fed by
    muse-status.json in the app data directory (see muse_status.rs). A missing
    or stale file reads offline and the card stays grey, never an error. */
export function MuseStatusCard() {
  const text = useTranslation().agent.muse;
  const [status, setStatus] = useState<MuseStatus | null>(null);

  useEffect(() => {
    let alive = true;
    const read = () => {
      getMuseStatus()
        .then((next) => { if (alive) setStatus(next); })
        .catch(() => { if (alive) setStatus(null); });
    };
    read();
    const timer = window.setInterval(read, POLL_MS);
    return () => { alive = false; window.clearInterval(timer); };
  }, []);

  const state = status?.online ? status.state : "offline";
  const left = status?.online && status.usagePercent !== null ? 100 - status.usagePercent : null;
  const hints: [string, string] = [
    status?.online && status.usagePercent !== null
      ? text.weeklyUsed(Math.round(status.usagePercent))
      : text.offline,
    status?.statusText ?? text[state],
  ];
  const detail = [
    status?.online && status.usagePercent !== null ? text.weeklyUsed(Math.round(status.usagePercent)) : null,
    status?.usageResetAt ? text.resetsAt(formatReset(status.usageResetAt)) : null,
    status?.extraTokensRemaining !== null && status?.extraTokensRemaining !== undefined
      ? text.extraTokens(formatTokens(status.extraTokensRemaining))
      : null,
  ].filter(Boolean).join(" · ");

  return (
    <div className={`muse-status muse-status--${state}`}>
      <QuotaRings outer={left} inner={left} hints={hints} />
      <span className="muse-status__dot" aria-hidden="true" />
      <span className="muse-status__body">
        <span className="muse-status__line">
          <strong>{text.name}</strong>
          <span>{text[state]}</span>
          {status?.statusText && <span className="muse-status__task">{status.statusText}</span>}
        </span>
        {detail && <span className="muse-status__detail">{detail}</span>}
      </span>
    </div>
  );
}

function formatReset(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  const pad = (part: number) => String(part).padStart(2, "0");
  return `${date.getMonth() + 1}-${date.getDate()} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function formatTokens(value: number): string {
  if (value >= 100_000_000) return `${trim(value / 100_000_000)}亿`;
  if (value >= 10_000) return `${trim(value / 10_000)}万`;
  return String(value);
}

function trim(value: number): string {
  return Number.isInteger(value) ? String(value) : value.toFixed(1);
}
