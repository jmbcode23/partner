import { useMemo, useState } from "react";
import { useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  Check,
  Clock as Clock3,
  PencilSimple as PencilLine,
  ArrowCounterClockwise as RotateCcw,
} from "@phosphor-icons/react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerFooter,
  DrawerHeader,
  DrawerTitle,
} from "@/components/ui/drawer";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { appApi } from "@/features/app/api";
import { timeNeededFor, timeNeededLabel, toTimeNeeded } from "./time-needed";
import {
  actionsQueryOptions,
  projectsQueryOptions,
  type ActionRecord,
} from "@/features/app/queries";

type ActionItem = ActionRecord;
type Project = { id: string; name: string };
type Filter = "All" | "Past due" | "Due" | "Done";
const filters: Filter[] = ["All", "Past due", "Due", "Done"];
function localDate(value: string): string {
  return new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric" }).format(
    new Date(value),
  );
}
function isPastDue(action: ActionItem): boolean {
  return (
    action.status === "due" &&
    new Date(action.dueAt).getTime() < new Date(new Date().toDateString()).getTime()
  );
}
function toLocalDateTime(value: string): string {
  const date = new Date(value);
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
}

export function ActionsScreen() {
  const queryClient = useQueryClient();
  const { data: actionResult } = useSuspenseQuery(actionsQueryOptions());
  const { data: projectResult } = useSuspenseQuery(projectsQueryOptions());
  const actions = actionResult.actions;
  const projects = projectResult.projects;
  const [filter, setFilter] = useState<Filter>("Due");
  const [projectId, setProjectId] = useState("all");
  const [editing, setEditing] = useState<ActionItem | null>(null);
  const [saving, setSaving] = useState(false);

  async function setDone(item: ActionItem, status: "due" | "done") {
    const old = queryClient.getQueryData<{ actions: ActionItem[] }>(actionsQueryOptions().queryKey);
    const updated = {
      ...item,
      status,
      completedAt: status === "done" ? new Date().toISOString() : null,
    };
    queryClient.setQueryData<{ actions: ActionItem[] }>(
      actionsQueryOptions().queryKey,
      (current) =>
        current
          ? { actions: current.actions.map((action) => (action.id === item.id ? updated : action)) }
          : current,
    );
    try {
      await appApi<ActionItem>(`/api/public/actions/${item.id}`, "PATCH", { status });
      await queryClient.invalidateQueries({ queryKey: actionsQueryOptions().queryKey });
      if (status === "done") {
        toast.success("Marked done.", {
          action: {
            label: "Undo",
            onClick: () => {
              void setDone(updated, "due");
            },
          },
        });
      } else {
        toast.success("Back on your due list.");
      }
    } catch (error) {
      if (old) queryClient.setQueryData(actionsQueryOptions().queryKey, old);
      toast.error(error instanceof Error ? error.message : "Couldn't update that action.");
    }
  }

  async function saveEdit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editing) return;
    const form = new FormData(event.currentTarget);
    const owner = String(form.get("owner") ?? "").trim();
    const dueAt = String(form.get("dueAt") ?? "");
    const entered = Number(form.get("durationDays"));
    const now = new Date();
    const today = new Date(now.getTime() - now.getTimezoneOffset() * 60000)
      .toISOString()
      .slice(0, 10);
    // Half a day or whole days; anything due today needs half a day.
    const durationDays = timeNeededFor(entered, dueAt.slice(0, 10), today) ?? 0;
    if (!owner || !dueAt || !(entered > 0)) {
      toast.error("Add an owner, due date, and time estimate.");
      return;
    }
    setSaving(true);
    try {
      const updated = await appApi<ActionItem>(`/api/public/actions/${editing.id}`, "PATCH", {
        owner,
        dueAt: new Date(dueAt).toISOString(),
        durationDays,
      });
      queryClient.setQueryData<{ actions: ActionItem[] }>(
        actionsQueryOptions().queryKey,
        (current) =>
          current
            ? {
                actions: current.actions.map((action) =>
                  action.id === editing.id ? updated : action,
                ),
              }
            : current,
      );
      setEditing(null);
      toast.success("Action updated.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Couldn't update that action.");
    } finally {
      setSaving(false);
    }
  }

  const visible = useMemo(
    () =>
      actions.filter((action) => {
        if (projectId !== "all" && action.projectId !== projectId) return false;
        if (filter === "Past due") return isPastDue(action);
        if (filter === "Due") return action.status === "due" && !isPastDue(action);
        if (filter === "Done") return action.status === "done";
        return true;
      }),
    [actions, filter, projectId],
  );
  const counts = useMemo(
    () => ({
      All: actions.length,
      "Past due": actions.filter(isPastDue).length,
      Due: actions.filter((action) => action.status === "due" && !isPastDue(action)).length,
      Done: actions.filter((action) => action.status === "done").length,
    }),
    [actions],
  );

  return (
    <>
      <section>
        <div className="mt-3 flex flex-wrap items-end justify-between gap-4">
          <h1 className="font-display text-4xl tracking-tight sm:text-5xl">Your actions</h1>
          <p className="pb-1 text-sm text-muted-foreground">Ordered by what matters first</p>
        </div>
      </section>
      <div className="mt-8 flex flex-wrap items-center justify-between gap-4">
        <div
          role="tablist"
          aria-label="Filter action items"
          className="flex max-w-full gap-1 overflow-x-auto rounded-full bg-secondary/75 p-1"
        >
          {filters.map((name) => (
            <button
              key={name}
              type="button"
              role="tab"
              aria-selected={filter === name}
              onClick={() => setFilter(name)}
              className={`min-h-10 shrink-0 rounded-full px-3 text-sm transition-colors ${filter === name ? "bg-card text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"}`}
            >
              {name}
              <span className="ml-1.5 text-xs tabular-nums opacity-70">{counts[name]}</span>
            </button>
          ))}
        </div>
        <Select value={projectId} onValueChange={setProjectId}>
          <SelectTrigger
            aria-label="Filter by project"
            className="h-10 w-[170px] rounded-full bg-card"
          >
            <SelectValue placeholder="All projects" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All projects</SelectItem>
            {projects.map((project) => (
              <SelectItem key={project.id} value={project.id}>
                {project.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {visible.length === 0 ? (
        <div className="mt-10 border-t border-border pt-8">
          <h2 className="font-display text-2xl">
            {filter === "Done"
              ? "Nothing completed yet"
              : filter === "Past due"
                ? "Nothing past due"
                : "No actions here"}
          </h2>
          <p className="mt-2 text-sm text-muted-foreground">
            {filter === "Done"
              ? "Completed work will be kept here."
              : "Capture a meeting note and its next steps will show up here."}
          </p>
        </div>
      ) : (
        <ol className="mt-7 divide-y divide-border border-t border-border">
          {visible.map((action, index) => {
            const overdue = isPastDue(action);
            const project = projects.find((item) => item.id === action.projectId);
            return (
              <li
                key={action.id}
                className={`group flex gap-4 py-5 ${overdue ? "text-destructive" : ""}`}
              >
                <span
                  className={`mt-0.5 grid size-8 shrink-0 place-items-center rounded-full text-sm font-semibold tabular-nums ${overdue ? "bg-destructive/10" : action.status === "done" ? "bg-secondary text-muted-foreground" : index === 0 ? "bg-primary/10 text-primary" : "bg-secondary text-muted-foreground"}`}
                >
                  {action.status === "done" ? (
                    <Check className="size-4" />
                  ) : (
                    String(index + 1).padStart(2, "0")
                  )}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <h2
                      className={`min-w-0 flex-1 font-medium leading-6 ${action.status === "done" ? "text-muted-foreground line-through" : overdue ? "text-destructive" : "text-foreground"}`}
                    >
                      {action.title}
                    </h2>
                    <span
                      className={`inline-flex shrink-0 items-center gap-1.5 text-xs font-medium ${overdue ? "text-destructive" : "text-muted-foreground"}`}
                    >
                      <Clock3 className="size-3.5" />
                      {overdue
                        ? "Past due"
                        : action.status === "done"
                          ? `Done ${action.completedAt ? localDate(action.completedAt) : ""}`
                          : `Due ${localDate(action.dueAt)}`}
                    </span>
                  </div>
                  {action.detail && (
                    <p className="mt-1 text-sm leading-5 text-muted-foreground">{action.detail}</p>
                  )}
                  <p className="mt-2 text-xs text-muted-foreground">
                    {project?.name ?? "Project"} · {action.owner} ·{" "}
                    {timeNeededLabel(action.durationDays)}
                  </p>
                  {action.sourceExcerpt && (
                    <p className="mt-2 max-w-2xl border-l-2 border-border pl-3 text-xs italic leading-5 text-muted-foreground">
                      “{action.sourceExcerpt}”
                    </p>
                  )}
                  <div className="mt-3 flex flex-wrap gap-2">
                    {action.status === "due" ? (
                      <Button
                        type="button"
                        variant="secondary"
                        onClick={() => {
                          void setDone(action, "done");
                        }}
                        className="min-h-10 rounded-full px-4 text-xs"
                      >
                        <Check className="mr-1.5 size-3.5" />
                        Mark done
                      </Button>
                    ) : (
                      <Button
                        type="button"
                        variant="ghost"
                        onClick={() => {
                          void setDone(action, "due");
                        }}
                        className="min-h-10 rounded-full px-4 text-xs"
                      >
                        <RotateCcw className="mr-1.5 size-3.5" />
                        Reopen
                      </Button>
                    )}
                    <Button
                      type="button"
                      variant="ghost"
                      onClick={() => setEditing(action)}
                      className="min-h-10 rounded-full px-4 text-xs text-muted-foreground"
                    >
                      <PencilLine className="mr-1.5 size-3.5" />
                      Edit details
                    </Button>
                  </div>
                </div>
              </li>
            );
          })}
        </ol>
      )}
      <Drawer
        open={Boolean(editing)}
        onOpenChange={(open) => {
          if (!open) setEditing(null);
        }}
      >
        <DrawerContent className="mx-auto max-h-[85dvh] max-w-xl rounded-t-[28px] px-5 pb-[max(env(safe-area-inset-bottom),16px)]">
          <DrawerHeader className="px-0 text-left">
            <DrawerTitle className="font-display text-2xl">Keep the details current</DrawerTitle>
            <DrawerDescription>{editing?.title}</DrawerDescription>
          </DrawerHeader>
          {editing && (
            <form onSubmit={saveEdit} className="space-y-4 overflow-y-auto pb-2">
              <div>
                <Label htmlFor="edit-owner">Owner</Label>
                <Input
                  id="edit-owner"
                  name="owner"
                  defaultValue={editing.owner}
                  className="mt-1 h-11 rounded-control"
                  required
                />
              </div>
              <div>
                <Label htmlFor="edit-due">Due date</Label>
                <Input
                  id="edit-due"
                  name="dueAt"
                  type="datetime-local"
                  defaultValue={toLocalDateTime(editing.dueAt)}
                  className="mt-1 h-11 rounded-control"
                  required
                />
              </div>
              <div>
                <Label htmlFor="edit-duration">Time needed (days)</Label>
                <Input
                  id="edit-duration"
                  name="durationDays"
                  type="number"
                  min="0.5"
                  step="0.5"
                  defaultValue={toTimeNeeded(editing.durationDays)}
                  className="mt-1 h-11 rounded-control"
                  required
                />
                <p className="mt-1.5 text-xs leading-5 text-muted-foreground">
                  0.5 for half a day, otherwise whole days. Anything due today counts as 0.5.
                </p>
              </div>
              <DrawerFooter className="flex-row px-0">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setEditing(null)}
                  className="min-h-12 flex-1 rounded-control"
                >
                  Cancel
                </Button>
                <Button type="submit" disabled={saving} className="min-h-12 flex-1 rounded-control">
                  {saving ? "Saving…" : "Save details"}
                </Button>
              </DrawerFooter>
            </form>
          )}
        </DrawerContent>
      </Drawer>
    </>
  );
}
