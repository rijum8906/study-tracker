import { Pause, Play, RotateCcw, Square, Trash2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { formatDateTime, formatDuration } from "@/lib/format";
import type { SessionAction, SessionDetail, SessionDto, SessionStatus } from "@/types/api";
import type { SessionFilters } from "@/types/study";

interface SessionsTableProps {
  sessions: SessionDto[];
  details: Map<number, SessionDetail | null>;
  filters: SessionFilters;
  onAction: (id: number, action: SessionAction) => void | Promise<void>;
  onNewSession: () => void;
}

const STATUS_LABELS: Record<SessionStatus, string> = {
  created: "Created",
  running: "Running",
  paused: "Paused",
  ended: "Ended",
};

function statusClass(status: SessionStatus): string {
  switch (status) {
    case "running":
      return "bg-success/15 text-success";
    case "paused":
      return "bg-warning/15 text-warning";
    case "created":
      return "bg-primary/10 text-primary";
    default:
      return "bg-muted text-muted-foreground";
  }
}

function hasActiveFilters(filters: SessionFilters): boolean {
  return (
    filters.q.trim() !== "" ||
    filters.status !== "" ||
    filters.subject !== "" ||
    filters.range !== "all" ||
    filters.sort !== "newest"
  );
}

export default function SessionsTable({
  sessions,
  details,
  filters,
  onAction,
  onNewSession,
}: SessionsTableProps) {
  const active = hasActiveFilters(filters);

  return (
    <Card className="gap-0 overflow-hidden py-0">
      <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3 border-b px-5 py-4">
        <div>
          <h2 className="text-base font-bold">Study sessions</h2>
          <p className="mt-0.5 text-xs text-muted-foreground">
            {sessions.length} {sessions.length === 1 ? "session" : "sessions"}
            {active ? " match your filters" : ""}
          </p>
        </div>
        <Button type="button" onClick={onNewSession}>
          <Play /> New session
        </Button>
      </CardHeader>

      <CardContent className="px-0">
        {sessions.length === 0 ? (
          <div className="flex min-h-[220px] flex-col items-center justify-center px-6 py-14 text-center text-sm text-muted-foreground">
            <strong className="mb-1 block text-foreground">
              {active ? "No sessions match these filters" : "No sessions yet"}
            </strong>
            {active
              ? "Try a different search, subject, or date range."
              : "Create a session to start tracking your focus."}
          </div>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="h-11 pl-5 text-[11px] font-bold tracking-wider text-muted-foreground uppercase">Session</TableHead>
                <TableHead className="h-11 text-[11px] font-bold tracking-wider text-muted-foreground uppercase">Subject</TableHead>
                <TableHead className="h-11 text-[11px] font-bold tracking-wider text-muted-foreground uppercase">Status</TableHead>
                <TableHead className="h-11 text-[11px] font-bold tracking-wider text-muted-foreground uppercase">Started</TableHead>
                <TableHead className="h-11 text-[11px] font-bold tracking-wider text-muted-foreground uppercase">Focused</TableHead>
                <TableHead className="h-11 pr-5 text-right text-[11px] font-bold tracking-wider text-muted-foreground uppercase">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {sessions.map((s) => {
                const detail = details.get(s.id);
                const focused = detail ? detail.focused_seconds : null;
                return (
                  <TableRow key={s.id} className="hover:bg-muted/40">
                    <TableCell className="pl-5">
                      <div className="font-semibold">{s.name}</div>
                      {s.topic && (
                        <div className="text-xs text-muted-foreground">{s.topic}</div>
                      )}
                    </TableCell>
                    <TableCell>
                      <Badge variant="secondary">{s.subject}</Badge>
                    </TableCell>
                    <TableCell>
                      <Badge className={statusClass(s.status)}>{STATUS_LABELS[s.status]}</Badge>
                    </TableCell>
                    <TableCell className="text-muted-foreground tabular-nums">
                      {formatDateTime(s.started_at || s.created_at)}
                    </TableCell>
                    <TableCell className="tabular-nums">
                      {focused === null ? "—" : formatDuration(focused)}
                    </TableCell>
                    <TableCell className="pr-5 text-right">
                      <div className="flex justify-end gap-1">
                        {s.status === "created" && (
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            onClick={() => onAction(s.id, "start")}
                          >
                            <Play /> Start
                          </Button>
                        )}
                        {s.status === "running" && (
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            onClick={() => onAction(s.id, "pause")}
                          >
                            <Pause /> Pause
                          </Button>
                        )}
                        {s.status === "paused" && (
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            onClick={() => onAction(s.id, "resume")}
                          >
                            <RotateCcw /> Resume
                          </Button>
                        )}
                        {(s.status === "running" || s.status === "paused") && (
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            onClick={() => onAction(s.id, "end")}
                          >
                            <Square /> End
                          </Button>
                        )}
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon-sm"
                          className="text-destructive hover:bg-destructive/10 hover:text-destructive"
                          aria-label={`Delete ${s.name}`}
                          onClick={() => onAction(s.id, "delete")}
                        >
                          <Trash2 />
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        )}
      </CardContent>
    </Card>
  );
}
