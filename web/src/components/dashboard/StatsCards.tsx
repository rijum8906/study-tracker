import { ChartColumn, Clock3, Layers, Zap } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { formatDuration } from "@/lib/format";
import type { SummaryStat } from "@/types/api";

const EMPTY_SUMMARY: SummaryStat = {
  days: 30,
  total_focused_seconds: 0,
  today_focused_seconds: 0,
  average_per_day_seconds: 0,
  session_count: 0,
  active_session_count: 0,
  subject_count: 0,
  best_day: null,
};

export default function StatsCards({ summary }: { summary: SummaryStat | null }) {
  const s = summary || EMPTY_SUMMARY;

  const cards = [
    {
      label: "Today",
      value: formatDuration(s.today_focused_seconds),
      note: "Focused time today (UTC)",
      icon: Clock3,
      tint: "bg-primary/10 text-primary ring-primary/20",
    },
    {
      label: `Last ${s.days} days`,
      value: formatDuration(s.total_focused_seconds),
      note: `Average ${formatDuration(s.average_per_day_seconds)} per day`,
      icon: ChartColumn,
      tint: "bg-chart-2/15 text-chart-2 ring-chart-2/25",
    },
    {
      label: "Sessions",
      value: String(s.session_count),
      note: `${s.subject_count} ${s.subject_count === 1 ? "subject" : "subjects"} studied`,
      icon: Layers,
      tint: "bg-chart-5/15 text-chart-5 ring-chart-5/25",
    },
    {
      label: "Active",
      value: String(s.active_session_count),
      note: "Running or paused",
      icon: Zap,
      tint: "bg-warning/15 text-warning ring-warning/25",
    },
  ];

  return (
    <section
      className="mb-5 grid grid-cols-1 gap-4 min-[480px]:grid-cols-2 lg:grid-cols-4"
      aria-label="Summary"
    >
      {cards.map((c) => {
        const Icon = c.icon;
        return (
          <Card
            key={c.label}
            className="group gap-0 py-5 shadow-sm shadow-foreground/5 transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md hover:shadow-foreground/10"
          >
            <CardContent className="px-5">
              <div className="mb-4 flex items-center justify-between">
                <div
                  className={`grid size-10 place-items-center rounded-xl ring-1 ring-inset ${c.tint}`}
                >
                  <Icon className="size-5" aria-hidden="true" />
                </div>
              </div>
              <div className="text-xs font-semibold tracking-wide text-muted-foreground">
                {c.label}
              </div>
              <div className="mt-1 mb-1 text-[1.65rem] leading-tight font-extrabold tracking-tight tabular-nums">
                {c.value}
              </div>
              <div className="text-xs text-muted-foreground/85">{c.note}</div>
            </CardContent>
          </Card>
        );
      })}
    </section>
  );
}
