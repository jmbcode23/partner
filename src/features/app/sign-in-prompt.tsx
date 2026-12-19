import { Link } from "@tanstack/react-router";

/** Floating prompt shown to visitors who are not signed in. */
export function SignInPrompt() {
  return (
    <div className="pointer-events-none fixed inset-x-0 top-0 z-50 flex justify-center px-3 pt-[max(env(safe-area-inset-top),10px)]">
      <div
        role="region"
        aria-label="Sign in"
        className="glass-bar pointer-events-auto flex max-w-full items-center gap-2 rounded-full py-1.5 pl-4 pr-1.5 animate-in fade-in slide-in-from-top-2 duration-500 motion-reduce:animate-none"
      >
        <p className="min-w-0 truncate text-sm text-foreground">
          <span className="sm:hidden">Sign in to save your notes</span>
          <span className="hidden sm:inline">
            Sign in to save your notes and track your actions
          </span>
        </p>
        <Link
          to="/auth"
          className="inline-flex min-h-9 shrink-0 items-center rounded-full px-3 text-sm font-medium text-foreground transition-colors hover:bg-secondary"
        >
          Log in
        </Link>
        <Link
          to="/auth"
          search={{ mode: "sign-up" }}
          className="inline-flex min-h-9 shrink-0 items-center rounded-full bg-primary px-3.5 text-sm font-medium text-primary-foreground transition-transform duration-200 active:scale-[0.98]"
        >
          Sign up
        </Link>
      </div>
    </div>
  );
}
