import { Link } from "@tanstack/react-router";

/** Floating prompt shown at the top to visitors who are not signed in. */
export function SignInPrompt() {
  return (
    <div
      role="region"
      aria-label="Sign in"
      className="glass-bar flex min-w-0 max-w-full items-center gap-1 rounded-full py-1 pl-4 pr-1 animate-in fade-in slide-in-from-top-2 duration-500 motion-reduce:animate-none"
    >
      <p className="mr-1 hidden min-w-0 truncate text-sm text-foreground min-[480px]:block">
        <span className="lg:hidden">Sign in to save your notes</span>
        <span className="hidden lg:inline">Sign in to save your notes and track your actions</span>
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
  );
}
