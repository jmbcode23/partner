import { Link, useRouterState } from "@tanstack/react-router";
import {
  ClipboardPenLine,
  ListChecks,
  MessageCircleQuestion,
  FolderKanban,
  UserRound,
} from "lucide-react";
import { type ReactNode } from "react";
import { SignInPrompt } from "./sign-in-prompt";

export function AppShell({ children, guest = false }: { children: ReactNode; guest?: boolean }) {
  const pathname = useRouterState({ select: (state) => state.location.pathname });
  const title = pathname.includes("/actions")
    ? "Your actions"
    : pathname.includes("/projects")
      ? "Projects"
      : pathname.includes("/assistant/")
        ? "Ask Partner"
        : pathname.includes("/assistant")
          ? "Past conversations"
          : pathname.includes("/profile")
            ? "Your account"
            : "Capture a note";
  const onCapture = guest || pathname.includes("capture");

  return (
    <div className="min-h-dvh bg-background text-foreground">
      {guest && <SignInPrompt />}
      <header
        className={`mx-auto flex max-w-4xl items-center justify-between px-5 sm:px-8 ${guest ? "pt-[calc(max(env(safe-area-inset-top),10px)+64px)]" : "pt-[max(env(safe-area-inset-top),18px)]"}`}
      >
        <Link
          to={guest ? "/" : "/capture"}
          className="flex items-baseline gap-3"
          aria-label="Partner capture"
        >
          <span className="font-display text-2xl tracking-tight">Partner</span>
          <span className="hidden text-xs text-muted-foreground sm:inline">{title}</span>
        </Link>
        <div className="flex items-center gap-1">
          <Link
            to="/projects"
            aria-label="Projects"
            title="Projects"
            className="grid min-h-11 min-w-11 place-items-center rounded-full text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
          >
            <FolderKanban className="size-4" />
          </Link>
          <Link
            to="/assistant"
            aria-label="Ask Partner"
            title="Ask Partner"
            className="grid min-h-11 min-w-11 place-items-center rounded-full text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
          >
            <MessageCircleQuestion className="size-4" />
          </Link>
          <Link
            to="/profile"
            aria-label="Your account"
            title="Your account"
            className="grid min-h-11 min-w-11 place-items-center rounded-full text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
          >
            <UserRound className="size-4" />
          </Link>
        </div>
      </header>
      <main className="mx-auto min-h-[calc(100dvh-150px)] max-w-4xl px-5 pb-36 pt-9 sm:px-8 sm:pt-12">
        {children}
      </main>
      <nav
        aria-label="Main navigation"
        className="fixed inset-x-0 bottom-0 z-40 px-4 pb-[max(env(safe-area-inset-bottom),12px)] pt-3"
      >
        <div className="glass-bar mx-auto flex max-w-sm items-center justify-around rounded-[22px] p-1.5">
          <Link
            to={guest ? "/" : "/capture"}
            aria-current={onCapture ? "page" : undefined}
            className={`flex min-h-12 flex-1 items-center justify-center gap-2 rounded-[16px] px-4 text-sm font-medium transition-transform duration-200 active:scale-[0.98] ${onCapture ? "bg-primary text-primary-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"}`}
          >
            <ClipboardPenLine className="size-4" />
            <span>Capture</span>
          </Link>
          <Link
            to="/actions"
            aria-current={pathname.includes("actions") ? "page" : undefined}
            className={`flex min-h-12 flex-1 items-center justify-center gap-2 rounded-[16px] px-4 text-sm font-medium transition-transform duration-200 active:scale-[0.98] ${pathname.includes("actions") ? "bg-primary text-primary-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"}`}
          >
            <ListChecks className="size-4" />
            <span>Actions</span>
          </Link>
        </div>
      </nav>
    </div>
  );
}
