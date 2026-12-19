import { Link, useRouter } from "@tanstack/react-router";
import { Button } from "@/components/ui/button";
import type { ErrorComponentProps } from "@tanstack/react-router";

export function RouteError({ error, reset }: ErrorComponentProps) {
  const router = useRouter();
  return (
    <section className="mx-auto max-w-lg border-t border-border pt-8">
      <h1 className="font-display text-3xl">This page couldn’t load.</h1>
      <p className="mt-2 text-sm leading-6 text-muted-foreground">
        {error instanceof Error ? error.message : "Try again in a moment."}
      </p>
      <Button
        type="button"
        className="mt-5 min-h-11 rounded-control"
        onClick={() => {
          void router.invalidate();
          reset();
        }}
      >
        Try again
      </Button>
    </section>
  );
}
export function RouteNotFound() {
  return (
    <section className="mx-auto max-w-lg border-t border-border pt-8">
      <h1 className="font-display text-3xl">Nothing here yet.</h1>
      <p className="mt-2 text-sm text-muted-foreground">The page may have moved or been deleted.</p>
      <Button asChild className="mt-5 min-h-11 rounded-control">
        <Link to="/capture">Back to capture</Link>
      </Button>
    </section>
  );
}
export function RoutePending() {
  return (
    <section className="mt-8 space-y-4" aria-label="Loading page">
      <div className="h-10 w-1/2 animate-pulse rounded-lg bg-muted" />
      <div className="h-20 animate-pulse rounded-xl bg-muted" />
      <div className="h-20 animate-pulse rounded-xl bg-muted" />
    </section>
  );
}
