import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { formatDuration } from "@/lib/format";
import type { SubjectStat } from "@/types/api";

interface SubjectChartProps {
  data: SubjectStat[];
  days?: number;
}

export default function SubjectChart({ data, days = 30 }: SubjectChartProps) {
  const total = data.reduce((sum, s) => sum + s.focused_seconds, 0) || 1;

  return (
    <Card className="gap-4 py-5 shadow-sm shadow-foreground/5">
      <CardHeader className="px-5">
        <div className="flex items-start justify-between gap-4">
          <div>
            <CardTitle className="text-base font-bold">By subject</CardTitle>
            <p className="mt-1 text-xs text-muted-foreground">
              Where your focus went, last {days} days
            </p>
          </div>
          {data.length > 0 && (
            <span className="rounded-full border bg-muted/50 px-2.5 py-1 text-[11px] font-semibold whitespace-nowrap text-muted-foreground">
              {data.length} {data.length === 1 ? "subject" : "subjects"}
            </span>
          )}
        </div>
      </CardHeader>
      <CardContent className="px-5">
        {!data.length ? (
          <div className="flex min-h-[250px] flex-col items-center justify-center text-center text-sm text-muted-foreground">
            <strong className="mb-1 text-foreground">No subject data</strong>
            Your subject breakdown will appear here.
          </div>
        ) : (
          <div className="flex min-h-[250px] flex-col justify-center gap-4">
            {data.map((s, index) => {
              const percent = Math.round((s.focused_seconds / total) * 100);
              const width = Math.max(2, percent);
              return (
                <div key={s.subject} className="group">
                  <div className="mb-1.5 flex items-baseline justify-between gap-3">
                    <span className="truncate text-sm font-semibold" title={s.subject}>
                      {s.subject}
                    </span>
                    <span className="text-xs whitespace-nowrap text-muted-foreground tabular-nums">
                      {formatDuration(s.focused_seconds)} · {percent}%
                    </span>
                  </div>
                  <div className="h-2.5 overflow-hidden rounded-full bg-muted">
                    <div
                      className="h-full min-w-1 rounded-full transition-[width] duration-500"
                      style={{
                        width: `${width}%`,
                        backgroundImage: `linear-gradient(90deg, var(--chart-${(index % 5) + 1}), var(--chart-${((index + 1) % 5) + 1}))`,
                      }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
