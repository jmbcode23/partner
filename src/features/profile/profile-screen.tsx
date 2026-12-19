import { useEffect, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { Bell, Check, LogOut, Send, Trash2, UserRound } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { appApi } from "@/features/app/api";
import {
  enableWebPush,
  isPushRegisteredHere,
  releasePushForThisBrowser,
  sendTestPush,
  type PushResult,
} from "@/features/app/push";
import { supabase } from "@/integrations/supabase/client";
import { profileQueryOptions, type ProfileRecord } from "@/features/app/queries";

type Profile = ProfileRecord;

export function ProfileScreen() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { data: profile } = useSuspenseQuery(profileQueryOptions());
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [saving, setSaving] = useState(false);
  const [pushBusy, setPushBusy] = useState(false);
  const [pushResult, setPushResult] = useState<PushResult | "idle">("idle");
  const [testBusy, setTestBusy] = useState(false);
  const [deleteStep, setDeleteStep] = useState(0);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    setName(profile.displayName);
  }, [profile.displayName]);
  useEffect(() => {
    setPushResult(isPushRegisteredHere(profile.userId) ? "registered" : "idle");
  }, [profile.userId]);
  useEffect(() => {
    void supabase.auth.getUser().then(({ data }) => setEmail(data.user?.email ?? ""));
  }, []);

  async function saveProfile(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    try {
      const result = await appApi<Profile>("/api/public/profile", "PATCH", {
        displayName: name.trim(),
        preferences: profile.preferences,
      });
      queryClient.setQueryData(profileQueryOptions().queryKey, result);
      toast.success("Profile saved.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Couldn't save your profile.");
    } finally {
      setSaving(false);
    }
  }

  async function requestPush() {
    setPushBusy(true);
    try {
      const result = await enableWebPush();
      setPushResult(result);
      if (result === "registered") toast.success("Push reminders are turned on.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Couldn't turn on push reminders.");
    } finally {
      setPushBusy(false);
    }
  }

  async function sendTest() {
    setTestBusy(true);
    try {
      const result = await sendTestPush();
      if (result.devices === 0) {
        setPushResult("idle");
        toast.error("No device is registered yet. Turn on push notifications first.");
      } else if (result.sent === 0) {
        toast.error("The test couldn't be delivered. Turn notifications on again, then retry.");
      } else {
        toast.success(
          result.sent === 1
            ? "Test sent to this account's device."
            : `Test sent to ${result.sent} of this account's devices.`,
        );
      }
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Couldn't send the test.");
    } finally {
      setTestBusy(false);
    }
  }

  async function signOut() {
    try {
      await releasePushForThisBrowser();
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Couldn't stop notifications. Please retry.",
      );
      return;
    }
    await queryClient.cancelQueries();
    queryClient.clear();
    const { error } = await supabase.auth.signOut();
    if (error) {
      toast.error("Couldn't sign out. Please try again.");
      return;
    }
    await navigate({ to: "/auth", replace: true });
  }

  async function deleteAccount() {
    if (deleteStep < 2) {
      setDeleteStep((step) => step + 1);
      return;
    }
    setDeleting(true);
    try {
      await releasePushForThisBrowser();
      await appApi<{ deleted: true }>("/api/public/account", "DELETE");
      await queryClient.cancelQueries();
      queryClient.clear();
      await supabase.auth.signOut();
      await navigate({ to: "/", replace: true });
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Couldn't delete your account.");
      setDeleting(false);
    }
  }

  const pushCopy: Record<PushResult, string> = {
    registered: "This browser can receive due-date reminders.",
    "not-configured": "Push delivery is waiting for the Firebase connection to be linked.",
    unsupported: "This browser doesn't support push notifications.",
    "open-in-new-tab":
      "Open the app in its own tab or use the installed app to turn on notifications.",
    denied: "Allow notifications for this site in your browser settings, then try again.",
  };

  return (
    <>
      <section>
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-primary">
          Your account
        </p>
        <h1 className="mt-3 font-display text-4xl tracking-tight sm:text-5xl">Keep it yours.</h1>
        <p className="mt-4 text-[15px] leading-7 text-muted-foreground">
          Your profile, reminders, and saved conversations stay with your account.
        </p>
      </section>
      <form onSubmit={saveProfile} className="mt-8 border-y border-border py-6">
        <div className="flex items-center gap-3">
          <UserRound className="size-4 text-primary" />
          <h2 className="font-display text-2xl">Profile</h2>
        </div>
        <Label htmlFor="display-name" className="mt-5 block">
          Display name
        </Label>
        <Input
          id="display-name"
          value={name}
          onChange={(event) => setName(event.currentTarget.value)}
          maxLength={120}
          className="mt-2 h-11 max-w-lg rounded-control bg-card"
        />
        <p className="mt-4 text-sm text-muted-foreground">{email}</p>
        <Button
          type="submit"
          disabled={saving || !name.trim()}
          className="mt-5 min-h-11 rounded-control px-5"
        >
          {saving ? "Saving…" : "Save profile"}
        </Button>
      </form>
      <section className="border-b border-border py-6">
        <div className="flex items-center gap-3">
          <Bell className="size-4 text-primary" />
          <h2 className="font-display text-2xl">Due-date reminders</h2>
        </div>
        <p className="mt-2 max-w-xl text-sm leading-6 text-muted-foreground">
          Get a morning reminder on the due date and daily nudges during the time estimated for the
          work.
        </p>
        <Button
          type="button"
          variant="outline"
          disabled={pushBusy}
          onClick={() => {
            void requestPush();
          }}
          className="mt-4 min-h-11 rounded-control"
        >
          {pushResult === "registered" ? (
            <Check className="mr-2 size-4" />
          ) : (
            <Bell className="mr-2 size-4" />
          )}
          {pushBusy
            ? "Checking…"
            : pushResult === "registered"
              ? "Notifications on"
              : "Turn on push notifications"}
        </Button>
        {pushResult === "registered" && (
          <Button
            type="button"
            variant="ghost"
            disabled={testBusy}
            onClick={() => {
              void sendTest();
            }}
            className="ml-2 mt-4 min-h-11 rounded-control"
          >
            <Send className="mr-2 size-4" />
            {testBusy ? "Sending…" : "Send a test notification"}
          </Button>
        )}
        {pushResult !== "idle" && (
          <p role="status" className="mt-3 text-sm text-muted-foreground">
            {pushCopy[pushResult]}
          </p>
        )}
        <p className="mt-3 text-xs leading-5 text-muted-foreground">
          On iPhone, add Partner to your Home Screen first. Then open it there to allow
          notifications.
        </p>
      </section>
      <section className="border-b border-border py-6">
        <h2 className="font-display text-2xl">Sign out</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          You can come back with your email or Google account.
        </p>
        <Button
          type="button"
          variant="outline"
          onClick={() => {
            void signOut();
          }}
          className="mt-4 min-h-11 rounded-control"
        >
          <LogOut className="mr-2 size-4" />
          Sign out
        </Button>
      </section>
      <section className="py-6">
        <h2 className="font-display text-2xl text-destructive">Delete account</h2>
        <p className="mt-2 max-w-xl text-sm leading-6 text-muted-foreground">
          This permanently removes your notes, projects, actions, and saved conversations.
        </p>
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <Button
            type="button"
            variant="destructive"
            disabled={deleting}
            onClick={() => {
              void deleteAccount();
            }}
            className="min-h-11 rounded-control"
          >
            {deleting ? (
              "Deleting…"
            ) : deleteStep === 0 ? (
              <>
                <Trash2 className="mr-2 size-4" />
                Delete account
              </>
            ) : deleteStep === 1 ? (
              "Delete everything? Tap again"
            ) : (
              "Confirm permanent deletion"
            )}
          </Button>
          {deleteStep > 0 && (
            <Button
              type="button"
              variant="ghost"
              onClick={() => setDeleteStep(0)}
              className="min-h-11 rounded-control"
            >
              Cancel
            </Button>
          )}
        </div>
      </section>
    </>
  );
}
