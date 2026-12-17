import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { formatDateLabel, formatMinutes } from "@/lib/format";
import type { DailyStat } from "@/types/api";

interface DailyChartProps {
  data: DailyStat[];
  days?: number;
  subject?: string;
}

export default function DailyChart({ data, days = 30, subject = "" }: DailyChartProps) {
  const scope = subject ? ` · ${subject}` : "";
  const totalSeconds = data.reduce((sum, d) => sum + d.focused_seconds, 0);

  return (
    <Card className="gap-4 py-5 shadow-sm shadow-foreground/5">
      <CardHeader className="px-5">
        <div className="flex items-start justify-between gap-4">
          <div>
            <CardTitle className="text-base font-bold">Daily focus</CardTitle>
            <p className="mt-1 text-xs text-muted-foreground">
              Focused minutes per day, last {days} days{scope}
            </p>
          </div>
          {data.length > 0 && (
            <span className="inline-flex items-center gap-1.5 rounded-full border bg-muted/50 px-2.5 py-1 text-[11px] font-semibold whitespace-nowrap text-muted-foreground">
              <span className="size-2 rounded-full bg-gradient-to-br from-primary to-violet-500" />
              {formatMinutes(totalSeconds)} total
            </span>
          )}
        </div>
      </CardHeader>
      <CardContent className="px-5">
        {!data.length ? (
          <div className="flex min-h-[250px] flex-col items-center justify-center text-center text-sm text-muted-foreground">
            <strong className="mb-1 text-foreground">No data yet</strong>
            Start a session to see your daily focus.
          </div>
        ) : (
          <DailyChartSvg data={data} />
        )}
      </CardContent>
    </Card>
  );
}

function DailyChartSvg({ data }: { data: DailyStat[] }) {
  const W = 720;
  const H = 260;
  const padL = 46;
  const padR = 14;
  const padT = 18;
  const padB = 34;
  const innerW = W - padL - padR;
  const innerH = H - padT - padB;

  const maxSeconds = Math.max(...data.map((d) => d.focused_seconds), 0);
  const rawMaxMin = maxSeconds / 60;
  const step = rawMaxMin <= 30 ? 10 : rawMaxMin <= 90 ? 20 : rawMaxMin <= 240 ? 60 : 120;
  const maxMinutes = Math.max(step, Math.ceil(rawMaxMin / step) * step);

  const yOf = (minutes: number): number => padT + innerH - (minutes / maxMinutes) * innerH;
  const ticks = 4;
  const n = data.length;
  const slot = innerW / n;
  const barW = Math.max(3, Math.min(20, slot * 0.62));

  const grid = [];
  for (let i = 0; i <= ticks; i++) {
    const value = (maxMinutes / ticks) * i;
    const y = yOf(value);
    const label = value >= 60 && value % 60 === 0 ? `${value / 60}h` : `${Math.round(value)}m`;
    grid.push(
      <g key={`grid-${i}`}>
        <line className="chart-grid-line" x1={padL} y1={y} x2={W - padR} y2={y} />
        <text className="chart-axis-text" x={padL - 8} y={y + 4} textAnchor="end">
          {label}
        </text>
      </g>
    );
  }

  const bars = data.map((d, i) => {
    const mins = d.focused_seconds / 60;
    const x = padL + i * slot + (slot - barW) / 2;
    const y = yOf(mins);
    const h = Math.max(0, padT + innerH - y);
    const tip = `${d.date}: ${formatMinutes(d.focused_seconds)}`;
    const isZero = h <= 0;
    return (
      <rect
        key={d.date}
        x={x}
        y={isZero ? padT + innerH - 2 : y}
        width={barW}
        height={isZero ? 2 : Math.max(2, h)}
        rx={Math.min(5, barW / 2)}
        fill={isZero ? "var(--border)" : "url(#barGradient)"}
        className="transition-opacity hover:opacity-80"
      >
        <title>{tip}</title>
      </rect>
    );
  });

  const labels = data.map((d, i) => {
    if (i % 5 !== 0 && i !== n - 1) return null;
    const cx = padL + i * slot + slot / 2;
    return (
      <text key={`label-${d.date}`} className="chart-axis-text" x={cx} y={H - 10} textAnchor="middle">
        {formatDateLabel(d.date)}
      </text>
    );
  });

  return (
    <div className="w-full min-h-[250px]">
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="block h-auto w-full overflow-visible"
        role="img"
        aria-label="Daily focused minutes bar chart"
      >
        <defs>
          <linearGradient id="barGradient" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="var(--chart-1)" />
            <stop offset="100%" stopColor="var(--chart-1)" stopOpacity="0.65" />
          </linearGradient>
        </defs>
        {grid}
        {bars}
        {labels}
        {maxSeconds === 0 && (
          <text
            className="chart-axis-text"
            x={padL + innerW / 2}
            y={padT + innerH / 2 - 8}
            textAnchor="middle"
          >
            No focus time in the selected range yet
          </text>
        )}
      </svg>
    </div>
  );
}
