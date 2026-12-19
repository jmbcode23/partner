import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { CalendarDays, FolderPlus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { appApi } from "@/features/app/api";
import { projectsQueryOptions, type ProjectRecord } from "@/features/app/queries";

type Project = ProjectRecord;

export function ProjectsScreen() {
  const queryClient = useQueryClient();
  const { data: projectResult } = useSuspenseQuery(projectsQueryOptions());
  const projects = projectResult.projects;
  const [name, setName] = useState("");
  const [days, setDays] = useState("30");
  const [indefinite, setIndefinite] = useState(false);
  const [saving, setSaving] = useState(false);
  const [confirmId, setConfirmId] = useState("");

  async function createProject(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!name.trim()) return;
    const durationDays = indefinite ? null : Number(days);
    if (
      !indefinite &&
      (!Number.isInteger(durationDays) || durationDays === null || durationDays < 1)
    ) {
      toast.error("Choose a project length of at least one day.");
      return;
    }
    setSaving(true);
    try {
      const created = await appApi<Project>("/api/public/projects", "POST", {
        name: name.trim(),
        isIndefinite: indefinite,
        durationDays,
      });
      queryClient.setQueryData<{ projects: Project[] }>(
        projectsQueryOptions().queryKey,
        (current) => (current ? { projects: [created, ...current.projects] } : current),
      );
      setName("");
      toast.success("Project created.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Couldn't create that project.");
    } finally {
      setSaving(false);
    }
  }

  async function deleteProject(project: Project) {
    try {
      await appApi<{ deleted: true }>(`/api/public/projects/${project.id}`, "DELETE");
      queryClient.setQueryData<{ projects: Project[] }>(
        projectsQueryOptions().queryKey,
        (current) =>
          current
            ? { projects: current.projects.filter((item) => item.id !== project.id) }
            : current,
      );
      await queryClient.invalidateQueries({ queryKey: ["actions"] });
      setConfirmId("");
      toast.success("Project removed with its notes and actions.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Couldn't delete that project.");
    }
  }

  return (
    <>
      <section>
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-primary">
          A place for the work
        </p>
        <h1 className="mt-3 font-display text-4xl tracking-tight sm:text-5xl">Projects</h1>
        <p className="mt-4 max-w-xl text-[15px] leading-7 text-muted-foreground">
          Give each body of work a name and a finish line — or choose to keep it open-ended.
        </p>
      </section>
      <form onSubmit={createProject} className="mt-8 border-y border-border py-6">
        <Label htmlFor="project-name">Project name</Label>
        <Input
          id="project-name"
          value={name}
          onChange={(event) => setName(event.currentTarget.value)}
          placeholder="e.g. Product launch"
          className="mt-2 h-12 max-w-lg rounded-control bg-card"
          maxLength={120}
          required
        />
        <div className="mt-5 flex flex-wrap items-end gap-x-8 gap-y-4">
          <div className="w-40">
            <Label htmlFor="project-days">How many days?</Label>
            <Input
              id="project-days"
              type="number"
              min="1"
              max="3650"
              value={days}
              onChange={(event) => setDays(event.currentTarget.value)}
              disabled={indefinite}
              className="mt-2 h-11 rounded-control bg-card disabled:opacity-50"
            />
          </div>
          <label className="flex min-h-11 cursor-pointer items-center gap-3 text-sm">
            <Checkbox
              checked={indefinite}
              onCheckedChange={(checked) => setIndefinite(checked === true)}
            />
            <span>This project runs indefinitely</span>
          </label>
          <Button
            type="submit"
            disabled={saving || !name.trim()}
            className="min-h-11 rounded-control px-5"
          >
            <FolderPlus className="mr-2 size-4" />
            {saving ? "Creating…" : "Create project"}
          </Button>
        </div>
      </form>
      <section className="mt-8">
        <div className="flex items-end justify-between">
          <h2 className="font-display text-2xl">Your workspaces</h2>
          <span className="text-xs text-muted-foreground">
            {projects.length} {projects.length === 1 ? "project" : "projects"}
          </span>
        </div>
        {projects.length === 0 ? (
          <p className="mt-5 border-t border-border pt-5 text-sm text-muted-foreground">
            Your projects will appear here after you create one.
          </p>
        ) : (
          <ul className="mt-4 divide-y divide-border border-t border-border">
            {projects.map((project) => (
              <li key={project.id} className="py-5">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div className="min-w-0">
                    <h3 className="font-medium">{project.name}</h3>
                    <p className="mt-1 flex items-center gap-1.5 text-sm text-muted-foreground">
                      <CalendarDays className="size-3.5" />
                      {project.isIndefinite ? "Open-ended" : `${project.durationDays ?? "—"} days`}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <Button
                      asChild
                      variant="outline"
                      className="min-h-10 rounded-full px-4 text-xs"
                    >
                      <Link to="/actions">View actions</Link>
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      aria-label={`Delete ${project.name}`}
                      onClick={() =>
                        setConfirmId((current) => (current === project.id ? "" : project.id))
                      }
                      className="min-h-10 min-w-10 rounded-full text-muted-foreground hover:text-destructive"
                    >
                      <Trash2 className="size-4" />
                    </Button>
                  </div>
                </div>
                {confirmId === project.id && (
                  <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl bg-destructive/8 px-4 py-3">
                    <p className="flex-1 text-sm text-foreground">
                      Delete <strong>{project.name}</strong> and all its notes and actions?
                    </p>
                    <div className="flex gap-2">
                      <Button
                        type="button"
                        variant="ghost"
                        onClick={() => setConfirmId("")}
                        className="min-h-10 rounded-full px-4 text-xs"
                      >
                        Keep project
                      </Button>
                      <Button
                        type="button"
                        variant="destructive"
                        onClick={() => {
                          void deleteProject(project);
                        }}
                        className="min-h-10 rounded-full px-4 text-xs"
                      >
                        Delete permanently
                      </Button>
                    </div>
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}
