import type { ReactNode } from "react";
import AppHeader from "@/components/layout/AppHeader";

interface AppShellProps {
  live: boolean;
  children: ReactNode;
}

export default function AppShell({ live, children }: AppShellProps) {
  return (
    <>
      <div className="app-backdrop" aria-hidden="true" />
      <main className="relative z-10 mx-auto w-full max-w-6xl px-4 pt-6 pb-20 sm:px-6 sm:pt-8">
        <AppHeader live={live} />
        <div className="animate-in fade-in-0 slide-in-from-bottom-1 duration-300">{children}</div>
      </main>
    </>
  );
}
