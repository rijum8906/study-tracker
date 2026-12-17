import { Pause, Play, Square } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { formatTimer } from "@/lib/format";
import type { SessionAction, SessionDto } from "@/types/api";

interface CurrentSessionProps {
  session: SessionDto | null;
  focusedSeconds: number;
  onAction: (id: number, action: SessionAction) => void | Promise<void>;
}

export default function CurrentSession({ session, focusedSeconds, onAction }: CurrentSessionProps) {
  const running = session && session.status === "running";

  return (
    <Card
      className="relative mb-5 gap-0 overflow-hidden rounded-3xl border-white/10 bg-[linear-gradient(135deg,var(--hero-from)_0%,var(--hero-via)_52%,var(--hero-to)_100%)] py-0 text-white shadow-xl shadow-indigo-950/30 ring-1 ring-white/10"
      aria-label="Current session"
    >
      <div className="hero-grid pointer-events-none absolute inset-0" aria-hidden="true" />
      <div
        className="pointer-events-none absolute -top-24 -right-20 size-72 rounded-full border-[42px] border-white/[0.06]"
        aria-hidden="true"
      />
      <div
        className="pointer-events-none absolute -bottom-32 -left-16 size-64 rounded-full bg-violet-400/10 blur-3xl"
        aria-hidden="true"
      />

      <CardContent className="relative z-10 flex flex-col gap-6 px-6 py-7 sm:flex-row sm:items-center sm:justify-between sm:gap-8 sm:px-8 sm:py-8">
        <div className="min-w-0">
          <div className="mb-3 inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-3 py-1 text-[11px] font-bold tracking-[0.12em] text-white/75 uppercase">
            <span
              className={
                running
                  ? "size-1.5 animate-pulse rounded-full bg-emerald-300"
                  : "size-1.5 rounded-full bg-white/40"
              }
            />
            Current session
          </div>
          {session ? (
            <>
              <h2 className="mb-2 truncate text-2xl font-bold tracking-tight sm:text-[1.7rem]">
                {session.name}
              </h2>
              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-sm text-white/70">
                <span className="rounded-md bg-white/10 px-2 py-0.5 font-medium text-white/85">
                  {session.subject}
                </span>
                {session.topic && (
                  <>
                    <span className="opacity-45">•</span>
                    <span>{session.topic}</span>
                  </>
                )}
                <span className="opacity-45">•</span>
                <span className={running ? "text-emerald-200" : "text-amber-200"}>
                  {running ? "Focusing now" : "Paused"}
                </span>
              </div>
            </>
          ) : (
            <>
              <h2 className="mb-2 text-2xl font-bold tracking-tight">No active session</h2>
              <p className="max-w-md text-sm leading-relaxed text-white/70">
                Start a session from the Sessions page, or create a new one to begin studying.
              </p>
            </>
          )}
        </div>

        <div className="flex shrink-0 flex-col items-start gap-4 sm:items-end">
          <div className="flex flex-col items-start sm:items-end">
            <span className="mb-1 text-[10px] font-bold tracking-[0.16em] text-white/45 uppercase">
              Focused time
            </span>
            <div className="font-mono text-4xl leading-none font-bold tracking-wide tabular-nums sm:text-5xl">
              {formatTimer(session ? focusedSeconds : 0)}
            </div>
          </div>
          {session && (
            <div className="flex flex-wrap gap-2">
              {running ? (
                <Button
                  type="button"
                  variant="secondary"
                  className="border border-white/20 bg-white/15 text-white hover:bg-white/25"
                  onClick={() => onAction(session.id, "pause")}
                >
                  <Pause /> Pause
                </Button>
              ) : (
                <Button
                  type="button"
                  className="bg-white text-indigo-900 shadow-sm hover:bg-indigo-50"
                  onClick={() => onAction(session.id, "resume")}
                >
                  <Play /> Resume
                </Button>
              )}
              <Button
                type="button"
                variant="secondary"
                className="border border-white/20 bg-white/10 text-white hover:bg-white/20"
                onClick={() => onAction(session.id, "end")}
              >
                <Square /> End
              </Button>
            </div>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
