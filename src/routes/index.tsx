import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowRight, Check, ClipboardPenLine, ListChecks, MoveUpRight } from "lucide-react";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Partner · Notes to next steps" },
      {
        name: "description",
        content: "Turn meeting notes into clear action items with owners, due dates, and a plan.",
      },
      { property: "og:title", content: "Partner · Notes to next steps" },
      {
        property: "og:description",
        content: "Turn meeting notes into clear action items with owners, due dates, and a plan.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: function Welcome() {
    return (
      <main className="relative flex min-h-dvh items-center overflow-hidden px-5 py-12">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-36 top-[-7rem] size-[34rem] rounded-full bg-primary/10 blur-3xl"
        />
        <div className="relative mx-auto grid w-full max-w-5xl gap-12 lg:grid-cols-[1.05fr_.95fr] lg:items-center">
          <section>
            <span className="font-display text-2xl tracking-tight">Partner</span>
            <p className="mt-14 text-xs font-semibold uppercase tracking-[0.18em] text-primary">
              A clearer next step
            </p>
            <h1 className="mt-4 max-w-xl font-display text-5xl leading-[1.04] tracking-tight sm:text-6xl">
              The meeting ends.
              <br />
              The important work stays.
            </h1>
            <p className="mt-6 max-w-lg text-base leading-7 text-muted-foreground">
              Bring your notes, transcripts, and follow-ups into one steady place. Partner finds
              what needs doing and helps you keep moving.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Button asChild className="min-h-12 rounded-control px-5">
                <Link to="/auth">
                  Get started <ArrowRight className="ml-2 size-4" />
                </Link>
              </Button>
              <Button asChild variant="outline" className="min-h-12 rounded-control px-5">
                <Link to="/auth">Sign in</Link>
              </Button>
            </div>
            <p className="mt-5 text-xs text-muted-foreground">
              Works in your browser and can be added to your phone’s Home Screen.
            </p>
          </section>
          <section
            aria-label="What Partner keeps together"
            className="relative mx-auto w-full max-w-md border-l border-border pl-6 sm:pl-9"
          >
            <div className="absolute -left-[5px] top-2 size-[9px] rounded-full bg-primary" />
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-muted-foreground">
              From a Tuesday sync
            </p>
            <div className="mt-5 rounded-[22px] border border-border/70 bg-card p-5 shadow-[0_12px_42px_color-mix(in_oklch,var(--foreground)_7%,transparent)] sm:p-6">
              <div className="flex items-center gap-3">
                <span className="grid size-10 place-items-center rounded-xl bg-primary/10 text-primary">
                  <ClipboardPenLine className="size-5" />
                </span>
                <div>
                  <p className="text-sm font-semibold">Release check-in</p>
                  <p className="text-xs text-muted-foreground">Meeting note · Product launch</p>
                </div>
              </div>
              <p className="mt-5 font-display text-xl leading-7">
                “Finish sign-in before wiring dashboard data. Maya to close the auth flow by
                Thursday.”
              </p>
              <div className="my-5 h-px bg-border" />
              <div className="flex items-start gap-3">
                <span className="grid size-8 shrink-0 place-items-center rounded-full bg-primary text-primary-foreground">
                  <Check className="size-4" />
                </span>
                <div>
                  <p className="text-sm font-semibold">Complete the sign-in flow</p>
                  <p className="mt-1 text-xs text-muted-foreground">Maya · Due Thursday · 2 days</p>
                </div>
              </div>
              <div className="mt-4 flex items-center gap-3 pl-1">
                <span className="grid size-6 place-items-center rounded-full bg-secondary text-muted-foreground">
                  <ListChecks className="size-3.5" />
                </span>
                <p className="text-sm text-muted-foreground">Dashboard wiring follows</p>
              </div>
            </div>
            <Link
              to="/auth"
              className="mt-5 inline-flex min-h-11 items-center gap-2 text-sm font-medium text-primary"
            >
              Turn a note into next steps <MoveUpRight className="size-4" />
            </Link>
          </section>
        </div>
      </main>
    );
  },
});
