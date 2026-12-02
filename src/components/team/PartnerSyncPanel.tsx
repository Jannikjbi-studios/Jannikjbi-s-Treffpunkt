"use client";

import { useState, useTransition } from "react";
import { setPartnerTierAction, syncPartnerAction } from "@/app/actions/team";
import { PARTNER_TIERS } from "@/lib/partner/invite";

const STATUS: Record<string, { label: string; tone: string }> = {
  open: { label: "Wird nach der Zusage eingetragen", tone: "text-muted" },
  pending: { label: "Wird gerade eingetragen …", tone: "text-[var(--tone-warn)]" },
  done: { label: "✓ In der Partnerliste", tone: "text-[var(--tone-success)]" },
  failed: { label: "Eintragen fehlgeschlagen", tone: "text-[var(--tone-danger)]" },
  skipped: { label: "Nicht automatisch eingetragen", tone: "text-[var(--tone-warn)]" },
};

/** Kasten „Partnerliste“ auf der Detailseite einer Partner-Anfrage (Eintrag beim CoreMind-Bot). */
export function PartnerSyncPanel({
  applicationId,
  accepted,
  data,
}: {
  applicationId: string;
  accepted: boolean;
  data: {
    tier: string;
    status: string;
    lastError: string | null;
    name: string | null;
    syncedAt: string | null;
    plan: { kind: "server"; invite: string } | { kind: "creator"; links: string[] } | { kind: "none"; reason: string };
    connected: boolean;
  };
}) {
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const st = STATUS[data.status] ?? STATUS.open;

  return (
    <div className="space-y-3 text-sm">
      <p className={st.tone}>
        {st.label}
        {data.status === "done" && data.name && <span className="text-fg-2"> – {data.name}</span>}
        {data.syncedAt && data.status === "done" && <span className="text-xs text-muted"> · {new Date(data.syncedAt).toLocaleDateString("de-DE", { timeZone: "Europe/Berlin" })}</span>}
      </p>
      {data.lastError && data.status !== "done" && <p className="text-xs text-fg-2">{data.lastError}</p>}

      <div>
        <label htmlFor="partner-tier" className="nv-field-label">
          Stufe beim Bot
        </label>
        <select
          id="partner-tier"
          className="nv-input text-sm"
          value={data.tier}
          disabled={pending}
          onChange={(e) =>
            start(async () => {
              setError(null);
              const r = await setPartnerTierAction(applicationId, e.target.value);
              if (!r.ok) setError(r.error);
            })
          }
        >
          {PARTNER_TIERS.map((t) => (
            <option key={t.key} value={t.key}>
              {t.label} – {t.hint}
            </option>
          ))}
        </select>
        <p className="nv-help mt-1">
          {data.plan.kind === "server" ? (
            <>
              Einladung:{" "}
              <a href={data.plan.invite} className="nv-link" target="_blank" rel="noreferrer">
                {data.plan.invite.replace(/^https:\/\//, "")}
              </a>{" "}
              · Ansprechpartner: Antragsteller (bekommt die Rolle der Stufe)
            </>
          ) : data.plan.kind === "creator" ? (
            <>Als Creator mit {data.plan.links.length === 1 ? "einem Link" : `${data.plan.links.length} Links`} · Rolle 🎬 Rampenlicht-Creator</>
          ) : (
            data.plan.reason
          )}
        </p>
      </div>

      {accepted && data.plan.kind !== "none" && (
        <button
          type="button"
          className="nv-btn nv-btn-ghost nv-btn-sm"
          disabled={pending || !data.connected}
          onClick={() =>
            start(async () => {
              setError(null);
              const r = await syncPartnerAction(applicationId);
              if (!r.ok) setError(r.error);
              else if (r.data.status !== "done" && r.data.error) setError(r.data.error);
            })
          }
        >
          {pending ? "Wird eingetragen …" : data.status === "done" ? "Erneut abgleichen" : "Jetzt eintragen"}
        </button>
      )}
      {!data.connected && <p className="text-xs text-muted">Der Bot ist nicht verbunden (COREMIND_API_URL fehlt) – Eintrag nur von Hand mit /partner in Discord.</p>}
      {error && <p className="nv-error text-xs">{error}</p>}
    </div>
  );
}
