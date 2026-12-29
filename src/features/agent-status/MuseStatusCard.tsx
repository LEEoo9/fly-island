import { useEffect, useState } from "react";
import { Zap } from "lucide-react";
import { useTranslation } from "../../i18n";
import { getMuseStatus, type MuseStatus } from "./muse/api";
import { QuotaRings } from "./QuotaRings";
import "./MuseStatusCard.css";

const POLL_MS = 30_000;

/** Muse （宙斯） as one ring in the quota row, beside the other AI tools:
    usage arcs around the logo, a state dot on the corner, and the working
    state, current task and usage on hover or focus. Fed by muse-status.json
    in the app data directory (see muse_status.rs); a missing or stale file
    reads offline and the ring stays grey, never an error. */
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
  const hints = [
    `${text.name} · ${text[state]}`,
    status?.statusText,
    status?.online && status.usagePercent !== null
      ? [text.weeklyUsed(Math.round(status.usagePercent)),
        status.usageResetAt ? text.resetsAt(formatReset(status.usageResetAt)) : null].filter(Boolean).join(" · ")
      : text.offline,
    status?.extraTokensRemaining !== null && status?.extraTokensRemaining !== undefined
      ? text.extraTokens(formatTokens(status.extraTokensRemaining))
      : null,
  ].filter((line): line is string => Boolean(line));

  return (
    <span className={`agent-quota__agent muse-ring muse-ring--${state}`} role="group" aria-label={hints.join(", ")}>
      <span className="muse-ring__wrap">
        <QuotaRings outer={left} inner={left} hints={hints} />
        <span className="muse-ring__logo" aria-hidden="true">
          <Zap size={13} strokeWidth={2.4} fill="currentColor" />
        </span>
        <span className="muse-ring__dot" aria-hidden="true" />
      </span>
    </span>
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
