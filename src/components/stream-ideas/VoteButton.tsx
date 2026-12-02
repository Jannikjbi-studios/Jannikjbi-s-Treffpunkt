"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { voteStreamIdeaAction } from "@/app/actions/stream-ideas";
import { cn } from "@/components/ui";

/** „👍 Will ich sehen“ – wie der Knopf auf der Karte in Discord (nochmal drücken nimmt den Daumen zurück). */
export function VoteButton({ ideaId, count, mine, closed, loggedIn }: { ideaId: string; count: number; mine: boolean; closed: boolean; loggedIn: boolean }) {
  const [state, setState] = useState({ count, mine });
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const label = `${state.count} Daumen`;

  if (closed || !loggedIn) {
    return (
      <div className="flex items-center gap-2">
        <span className="nv-pill tabular-nums" aria-label={label}>
          👍 {state.count}
        </span>
        {!closed && (
          <Link href="/login?callbackUrl=%2Fstream-ideen" className="text-xs nv-link">
            Einloggen zum Abstimmen
          </Link>
        )}
      </div>
    );
  }
  return (
    <div className="flex flex-col items-start gap-1">
      <button
        type="button"
        aria-pressed={state.mine}
        disabled={pending}
        className={cn("nv-btn nv-btn-sm tabular-nums", state.mine ? "nv-btn-primary" : "nv-btn-ghost")}
        onClick={() =>
          start(async () => {
            setError(null);
            const before = state;
            const next = !state.mine;
            setState({ mine: next, count: state.count + (next ? 1 : -1) });
            const r = await voteStreamIdeaAction(ideaId, next);
            if (r.ok) setState({ count: r.data.count, mine: r.data.mine });
            else {
              setState(before);
              setError(r.error);
            }
          })
        }
      >
        👍 {state.mine ? "Will ich sehen ✓" : "Will ich sehen"} · {state.count}
      </button>
      {error && <p className="nv-error text-xs">{error}</p>}
    </div>
  );
}
