import type { Metadata } from "next";
import { Suspense } from "react";
import { Container, PageHero, cn } from "@/components/ui";
import { VoteButton } from "@/components/stream-ideas/VoteButton";
import { getCurrentUser } from "@/lib/auth/session";
import { coremindConfigured, fetchIdeas, type BotIdea } from "@/lib/coremind";
import { IDEA_STATUS_TONE, groupIdeas } from "@/lib/stream-ideas";
import { publicEnv } from "@/lib/env";

export const metadata: Metadata = {
  title: "Stream-Ideen",
  description: "Die Top-Ideen aus dem Discord-Forum 🎬│stream-ideen – mit Daumen und Status. Mit Discord-Login abstimmen.",
};

/** Forum 🎬│stream-ideen auf Jannikjbi's Treffpunkt (Fallback-Link, falls der Bot nicht antwortet) */
const FORUM_URL = "https://discord.com/channels/1276986070675882006/1573541653929660477";

export default function StreamIdeasPage() {
  return (
    <>
      <PageHero label="TREFFPUNKT // STREAM-IDEEN" title="Eure Ideen für den" emphasis="Stream." compact>
        <p>
          Alles aus dem Discord-Forum 🎬│stream-ideen – mit Daumen und Status. Drück 👍, wenn du etwas sehen willst: Deine Stimme zählt hier und in Discord gleich.
          Die Ideen mit den meisten Daumen schaut sich Jannik zuerst an.
        </p>
      </PageHero>
      <Container>
        <div className="mx-auto max-w-3xl">
          <Suspense fallback={<div className="nv-skeleton h-96" />}>
            <Content />
          </Suspense>
        </div>
      </Container>
    </>
  );
}

const ago = (ms: number) => {
  const d = Math.floor((Date.now() - ms) / 86_400_000);
  return d <= 0 ? "heute" : d === 1 ? "gestern" : d < 30 ? `vor ${d} Tagen` : new Date(ms).toLocaleDateString("de-DE", { timeZone: "Europe/Berlin" });
};

async function Content() {
  const user = await getCurrentUser();
  let data: { ideen: BotIdea[]; forum: string } | null = null;
  if (coremindConfigured()) data = await fetchIdeas().catch(() => null);
  const forum = data?.forum ?? FORUM_URL;

  if (!data) {
    return (
      <div className="nv-card p-6 space-y-3">
        <p className="font-semibold">Die Ideen sind gerade nicht erreichbar</p>
        <p className="text-sm text-fg-2">Der Bot antwortet im Moment nicht. Im Discord-Forum findest du alle Ideen und kannst dort abstimmen.</p>
        <a href={forum} className="nv-btn nv-btn-primary nv-btn-sm" target="_blank" rel="noreferrer">
          Zum Forum 🎬│stream-ideen
        </a>
      </div>
    );
  }

  const { top, soon, done, closed } = groupIdeas(data.ideen);
  const me = user?.discordId ?? null;
  const card = (x: BotIdea, rank?: number) => (
    <li key={x.id} className="nv-card p-4">
      <div className="flex items-start gap-3">
        {rank !== undefined && (
          <span className="shrink-0 w-8 text-center font-display text-lg tabular-nums" aria-label={`Platz ${rank}`}>
            {rank <= 3 ? ["🥇", "🥈", "🥉"][rank - 1] : rank}
          </span>
        )}
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <p className="font-medium break-words">{x.titel}</p>
            {x.status !== "neu" && <span className={cn("nv-pill !text-[0.7rem] !py-0.5", `nv-tone-${IDEA_STATUS_TONE[x.status] ?? "muted"}`)}>{x.statusName}</span>}
          </div>
          <p className="text-xs text-muted mt-0.5">
            {x.autorName ? `von ${x.autorName}` : "aus dem Forum"} · {ago(x.erstellt)}
          </p>
          {x.text && <p className="text-sm text-fg-2 mt-2 whitespace-pre-line line-clamp-3 break-words">{x.text}</p>}
          {x.kommentar && (
            <p className="mt-2 rounded-xl border border-line bg-surface-2/40 px-3 py-2 text-sm">
              <span className="nv-mono mr-1">Team:</span>
              {x.kommentar}
            </p>
          )}
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
            <VoteButton ideaId={x.id} count={x.daumen} mine={!!me && x.ja.includes(me)} closed={x.zu} loggedIn={!!user} />
            <a href={x.link} className="text-xs nv-link" target="_blank" rel="noreferrer">
              In Discord öffnen ↗
            </a>
          </div>
        </div>
      </div>
    </li>
  );

  return (
    <div className="space-y-10">
      <div className="flex flex-wrap items-center gap-3 text-sm">
        <a href={forum} className="nv-btn nv-btn-primary nv-btn-sm" target="_blank" rel="noreferrer">
          💡 Neue Idee im Forum posten
        </a>
        {!user && <span className="text-muted">Zum Abstimmen mit Discord einloggen.</span>}
        {user && (
          <span className="text-muted">
            Noch nicht auf dem Server?{" "}
            <a href={publicEnv.discordInvite} className="nv-link" target="_blank" rel="noreferrer">
              Discord beitreten
            </a>
          </span>
        )}
      </div>

      <section aria-labelledby="top" className="space-y-3">
        <h2 id="top" className="nv-mono">
          Meiste Daumen {top.length > 0 && <span className="opacity-70">({top.length})</span>}
        </h2>
        {top.length === 0 ? (
          <p className="text-sm text-muted">Noch keine offenen Ideen – poste die erste im Forum! 🚀</p>
        ) : (
          <ul className="space-y-3">{top.map((x, i) => card(x, i + 1))}</ul>
        )}
      </section>

      {soon.length > 0 && (
        <section aria-labelledby="soon" className="space-y-2">
          <h2 id="soon" className="nv-mono">Kommt bald</h2>
          <ul className="text-sm space-y-1">
            {soon.map((x) => (
              <li key={x.id}>
                {x.statusName.split(" ")[0]} {x.titel}
              </li>
            ))}
          </ul>
        </section>
      )}

      {done.length > 0 && (
        <section aria-labelledby="done" className="space-y-3">
          <h2 id="done" className="nv-mono">Schon umgesetzt ({done.length})</h2>
          <ul className="space-y-3">{done.map((x) => card(x))}</ul>
        </section>
      )}

      {closed.length > 0 && (
        <details className="nv-card p-4">
          <summary className="cursor-pointer text-sm">Abgelehnt oder doppelt ({closed.length})</summary>
          <ul className="mt-3 space-y-3">{closed.map((x) => card(x))}</ul>
        </details>
      )}
    </div>
  );
}
