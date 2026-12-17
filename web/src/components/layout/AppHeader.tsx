import { NavLink } from "react-router-dom";
import { BookOpen, Clock3, LayoutDashboard, ListChecks } from "lucide-react";
import ThemeSwitcher from "@/components/layout/ThemeSwitcher";
import { cn } from "@/lib/utils";

const NAV_ITEMS = [
  { to: "/", label: "Dashboard", icon: LayoutDashboard, end: true },
  { to: "/sessions", label: "Sessions", icon: ListChecks },
  { to: "/subjects", label: "Subjects", icon: BookOpen },
];

export default function AppHeader({ live }: { live: boolean }) {
  return (
    <header className="mb-8 flex flex-wrap items-center justify-between gap-4">
      <div className="flex items-center gap-3.5">
        <div className="grid size-11 shrink-0 place-items-center rounded-2xl bg-gradient-to-br from-primary via-indigo-500 to-violet-500 text-white shadow-lg shadow-primary/25 ring-1 ring-white/20">
          <Clock3 className="size-5.5" strokeWidth={2.4} />
        </div>
        <div>
          <h1 className="text-lg font-extrabold tracking-tight sm:text-xl">Study Tracker</h1>
          <p className="hidden text-xs text-muted-foreground sm:block">
            Focus, track, and understand your study time.
          </p>
        </div>
      </div>

      <nav
        className="order-3 flex w-full items-center gap-1 rounded-2xl border bg-card/80 p-1 shadow-sm shadow-foreground/5 backdrop-blur sm:order-none sm:w-auto"
        aria-label="Pages"
      >
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className={({ isActive }) =>
                cn(
                  "flex flex-1 items-center justify-center gap-1.5 rounded-xl px-3.5 py-1.5 text-center text-sm font-semibold whitespace-nowrap transition-all sm:flex-none",
                  isActive
                    ? "bg-primary text-primary-foreground shadow-sm shadow-primary/25"
                    : "text-muted-foreground hover:bg-muted hover:text-foreground"
                )
              }
            >
              <Icon className="size-4" aria-hidden="true" />
              {item.label}
            </NavLink>
          );
        })}
      </nav>

      <div className="flex items-center gap-2">
        <ThemeSwitcher />
        <div className="flex items-center gap-2 rounded-full border bg-card/80 px-3.5 py-1.5 text-xs font-semibold text-muted-foreground shadow-sm shadow-foreground/5 backdrop-blur">
          <span
            className={cn(
              "size-2 rounded-full",
              live ? "animate-pulse bg-success ring-4 ring-success/15" : "bg-warning ring-4 ring-warning/15"
            )}
          />
          {live ? "Live" : "Reconnecting"}
        </div>
      </div>
    </header>
  );
}
