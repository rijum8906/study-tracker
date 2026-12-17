import { useState } from "react";
import { Search, SlidersHorizontal, X } from "lucide-react";
import NewSessionDialog from "@/components/sessions/NewSessionDialog";
import SessionsTable from "@/components/sessions/SessionsTable";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { DEFAULT_SESSION_FILTERS } from "@/hooks/useStudyData";
import type {
  CreateSessionRequest,
  SessionAction,
  SessionDetail,
  SessionDto,
  SessionSort,
  SessionStatus,
  SubjectDto,
} from "@/types/api";
import type { SessionFilters } from "@/types/study";

interface SessionsPageProps {
  sessions: SessionDto[];
  details: Map<number, SessionDetail | null>;
  subjects: SubjectDto[];
  filters: SessionFilters;
  onFiltersChange: (filters: SessionFilters) => void;
  onAction: (id: number, action: SessionAction) => void | Promise<void>;
  onCreate: (body: CreateSessionRequest) => Promise<void> | void;
}

const ALL = "__all__";

const STATUS_OPTIONS: { value: SessionStatus; label: string }[] = [
  { value: "created", label: "Created" },
  { value: "running", label: "Running" },
  { value: "paused", label: "Paused" },
  { value: "ended", label: "Ended" },
];

const RANGE_OPTIONS = [
  { value: "all", label: "All time" },
  { value: "today", label: "Today" },
  { value: "7", label: "Last 7 days" },
  { value: "30", label: "Last 30 days" },
  { value: "90", label: "Last 90 days" },
];

const SORT_OPTIONS: { value: SessionSort; label: string }[] = [
  { value: "newest", label: "Newest first" },
  { value: "oldest", label: "Oldest first" },
  { value: "name", label: "Name A–Z" },
];

export default function SessionsPage({
  sessions,
  details,
  subjects,
  filters,
  onFiltersChange,
  onAction,
  onCreate,
}: SessionsPageProps) {
  const [dialogOpen, setDialogOpen] = useState(false);

  const dirty =
    filters.q.trim() !== "" ||
    filters.status !== "" ||
    filters.subject !== "" ||
    filters.range !== "all" ||
    filters.sort !== "newest";

  return (
    <>
      <Card className="mb-5 gap-0 py-0 shadow-sm shadow-foreground/5">
        <CardContent
          className="flex flex-wrap items-center gap-2.5 px-4 py-3"
          role="group"
          aria-label="Session filters"
        >
        <div className="mr-1 flex items-center gap-2 text-xs font-semibold text-muted-foreground">
          <SlidersHorizontal className="size-4" aria-hidden="true" />
          <span className="hidden sm:inline">Filters</span>
        </div>
        <div className="relative w-full sm:w-[260px]">
          <Search
            className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
            aria-hidden="true"
          />
          <Input
            type="search"
            placeholder="Search name, topic, or subject"
            aria-label="Search sessions"
            maxLength={120}
            autoComplete="off"
            className="bg-card pl-9"
            value={filters.q}
            onChange={(e) => onFiltersChange({ ...filters, q: e.target.value })}
          />
        </div>

        <Select
          value={filters.status || ALL}
          onValueChange={(value) =>
            onFiltersChange({
              ...filters,
              status: value === ALL ? "" : (value as SessionStatus),
            })
          }
        >
          <SelectTrigger className="w-[150px] bg-card" aria-label="Filter by status">
            <SelectValue placeholder="All statuses" />
          </SelectTrigger>
          <SelectContent position="popper">
            <SelectItem value={ALL}>All statuses</SelectItem>
            {STATUS_OPTIONS.map((option) => (
              <SelectItem key={option.value} value={option.value}>
                {option.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <Select
          value={filters.subject || ALL}
          onValueChange={(value) =>
            onFiltersChange({ ...filters, subject: value === ALL ? "" : value })
          }
        >
          <SelectTrigger className="w-[170px] bg-card" aria-label="Filter by subject">
            <SelectValue placeholder="All subjects" />
          </SelectTrigger>
          <SelectContent position="popper">
            <SelectItem value={ALL}>All subjects</SelectItem>
            {subjects.map((s) => (
              <SelectItem key={s.id} value={s.name}>
                {s.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <Select
          value={filters.range}
          onValueChange={(value) => onFiltersChange({ ...filters, range: value })}
        >
          <SelectTrigger className="w-[150px] bg-card" aria-label="Filter by date">
            <SelectValue placeholder="All time" />
          </SelectTrigger>
          <SelectContent position="popper">
            {RANGE_OPTIONS.map((option) => (
              <SelectItem key={option.value} value={option.value}>
                {option.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <Select
          value={filters.sort}
          onValueChange={(value) =>
            onFiltersChange({ ...filters, sort: value as SessionSort })
          }
        >
          <SelectTrigger className="w-[160px] bg-card" aria-label="Sort sessions">
            <SelectValue placeholder="Newest first" />
          </SelectTrigger>
          <SelectContent position="popper">
            {SORT_OPTIONS.map((option) => (
              <SelectItem key={option.value} value={option.value}>
                {option.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        {dirty && (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="ml-auto text-muted-foreground"
            onClick={() => onFiltersChange({ ...DEFAULT_SESSION_FILTERS })}
          >
            <X /> Clear filters
          </Button>
        )}
        </CardContent>
      </Card>

      <SessionsTable
        sessions={sessions}
        details={details}
        filters={filters}
        onAction={onAction}
        onNewSession={() => setDialogOpen(true)}
      />

      <NewSessionDialog
        open={dialogOpen}
        subjects={subjects}
        onClose={() => setDialogOpen(false)}
        onCreate={onCreate}
      />
    </>
  );
}
