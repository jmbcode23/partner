import { Link } from "@tanstack/react-router";
import { CheckCircle } from "@phosphor-icons/react";
import { Shimmer } from "@/components/ai-elements/shimmer";
import { Button } from "@/components/ui/button";
import { timeNeededLabel } from "@/features/actions/time-needed";
import { detailQuestion, getMissingActionFields, type DraftAction } from "./action-fields";

/** One follow-up: what the person answered and what Partner changed because of it. */
export type Exchange = { reply: string; changes: string[]; message: string; pending: boolean };
export type SavedNote = { count: number; remindersScheduled: boolean };

export function formatDue(dueAt: string): string {
  const date = new Date(dueAt);
  if (Number.isNaN(date.getTime())) return dueAt;
  return date.toLocaleString(undefined, {
    weekday: "short",
    day: "numeric",
    month: "short",
    hour: "numeric",
    minute: "2-digit",
  });
}

/** What the person sent, shown the way a conversation shows it. */
export function Said({ children }: { children: string }) {
  return (
    <div className="ml-auto max-h-[40dvh] max-w-[88%] overflow-y-auto whitespace-pre-wrap rounded-3xl bg-secondary px-5 py-3.5 text-[15px] leading-7 animate-in fade-in slide-in-from-bottom-2 duration-400 motion-reduce:animate-none">
      {children}
    </div>
  );
}

function NextSteps({
  actions,
  saving,
  onSave,
}: {
  actions: DraftAction[];
  saving: boolean;
  onSave: () => void;
}) {
  const open = actions
    .map((action) => ({ title: action.title, missing: getMissingActionFields(action) }))
    .filter((item) => item.missing.length > 0);
  return (
    <section aria-label="Next steps" className="mt-6">
      <h2 className="font-display text-xl">Next steps</h2>
      {open.length > 0 ? (
        <>
          <p className="mt-2 text-[15px] leading-7 text-muted-foreground">
            The note didn’t say these. Type or say the answer below, for example “the first one is
            due Friday and takes two days”.
          </p>
          <ul className="mt-3 space-y-2.5">
            {open.map((item) => (
              <li key={item.title} className="flex gap-3 text-[15px] leading-7">
                <span aria-hidden className="mt-3 size-1.5 shrink-0 rounded-full bg-primary" />
                <span>
                  <span className="font-medium">{item.title}:</span>{" "}
                  {detailQuestion(item.missing).toLowerCase()}
                </span>
              </li>
            ))}
          </ul>
        </>
      ) : (
        <>
          <p className="mt-2 text-[15px] leading-7 text-muted-foreground">
            {actions.length > 0
              ? "Nothing is missing. Save when the list looks right, or tell me what to change."
              : "No action items were found in this note. You can still keep the note."}
          </p>
          <Button
            type="button"
            onClick={onSave}
            disabled={saving}
            className="mt-4 h-11 rounded-full px-5"
          >
            {saving
              ? "Saving…"
              : actions.length === 0
                ? "Save the note"
                : `Save ${actions.length} ${actions.length === 1 ? "action" : "actions"}`}
          </Button>
        </>
      )}
    </section>
  );
}

/** The submitted note with Partner's answer under it, the way a conversation reads. */
export function NoteThread({
  note,
  analyzing,
  summary,
  actions,
  exchanges,
  saved,
  saving,
  projectName,
  onSave,
}: {
  note: string;
  analyzing: boolean;
  summary: string;
  actions: DraftAction[];
  exchanges: Exchange[];
  saved: SavedNote | null;
  saving: boolean;
  projectName: string;
  onSave: () => void;
}) {
  const steps = saved ? null : <NextSteps actions={actions} saving={saving} onSave={onSave} />;
  return (
    <div aria-live="polite" className="flex flex-1 flex-col gap-7 pb-6 pt-2">
      <Said>{note}</Said>
      {analyzing ? (
        <Shimmer className="text-sm text-muted-foreground">Reading your note…</Shimmer>
      ) : (
        <article className="animate-in fade-in duration-400 motion-reduce:animate-none">
          <h2 className="font-display text-xl">Summary</h2>
          <p className="mt-2 text-[15px] leading-7">{summary}</p>
          {actions.length > 0 && (
            <>
              <div className="mt-6 flex items-baseline justify-between gap-4">
                <h2 className="font-display text-xl">Actions</h2>
                <span className="text-xs text-muted-foreground">Most important first</span>
              </div>
              <ol className="mt-1 divide-y divide-border">
                {actions.map((action, index) => {
                  const missing = getMissingActionFields(action);
                  return (
                    <li key={`${action.title}-${index}`} className="flex gap-3 py-4">
                      <span className="mt-0.5 grid size-7 shrink-0 place-items-center rounded-full bg-primary/10 text-xs font-semibold tabular-nums text-primary">
                        {index + 1}
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="font-medium leading-6">{action.title}</p>
                        {action.detail && (
                          <p className="mt-1 text-sm leading-6 text-muted-foreground">
                            {action.detail}
                          </p>
                        )}
                        <p className="mt-2 flex flex-wrap gap-x-2 gap-y-1 text-sm text-muted-foreground">
                          <span className={missing.includes("owner") ? "text-primary" : ""}>
                            {missing.includes("owner") ? "No owner yet" : action.owner}
                          </span>
                          <span aria-hidden>·</span>
                          <span className={missing.includes("dueAt") ? "text-primary" : ""}>
                            {missing.includes("dueAt")
                              ? "No due date yet"
                              : `Due ${formatDue(action.dueAt)}`}
                          </span>
                          <span aria-hidden>·</span>
                          <span className={missing.includes("durationDays") ? "text-primary" : ""}>
                            {action.durationDays === null || missing.includes("durationDays")
                              ? "No time needed yet"
                              : `Needs ${timeNeededLabel(action.durationDays)}`}
                          </span>
                        </p>
                      </div>
                    </li>
                  );
                })}
              </ol>
            </>
          )}
          {exchanges.length === 0 && steps}
        </article>
      )}
      {exchanges.map((exchange, index) => (
        <div key={index} className="flex flex-col gap-7">
          <Said>{exchange.reply}</Said>
          {exchange.pending ? (
            <Shimmer className="text-sm text-muted-foreground">Updating the actions…</Shimmer>
          ) : (
            <article className="animate-in fade-in duration-400 motion-reduce:animate-none">
              {exchange.changes.length > 0 && (
                <>
                  <p className="text-[15px] leading-7">Done. I updated:</p>
                  <ul className="mt-2 space-y-1.5">
                    {exchange.changes.map((change) => (
                      <li key={change} className="flex gap-3 text-[15px] leading-7">
                        <span
                          aria-hidden
                          className="mt-3 size-1.5 shrink-0 rounded-full bg-primary"
                        />
                        <span>{change}</span>
                      </li>
                    ))}
                  </ul>
                </>
              )}
              {exchange.message && (
                <p className={`text-[15px] leading-7 ${exchange.changes.length ? "mt-3" : ""}`}>
                  {exchange.message}
                </p>
              )}
              {index === exchanges.length - 1 && steps}
            </article>
          )}
        </div>
      ))}
      {saved && (
        <article className="animate-in fade-in duration-400 motion-reduce:animate-none">
          <p className="flex items-center gap-2 text-[15px] font-medium leading-7">
            <CheckCircle className="size-5 text-primary" />
            Saved under {projectName}
            {saved.count > 0
              ? ` with ${saved.count} ${saved.count === 1 ? "action" : "actions"}.`
              : "."}
          </p>
          {saved.count > 0 && !saved.remindersScheduled && (
            <p className="mt-1 text-sm leading-6 text-muted-foreground">
              Reminders couldn’t be lined up. Edit an action later to try again.
            </p>
          )}
          {saved.count > 0 && (
            <Button asChild variant="secondary" className="mt-3 h-11 rounded-full px-5">
              <Link to="/actions">Open actions</Link>
            </Button>
          )}
        </article>
      )}
    </div>
  );
}
