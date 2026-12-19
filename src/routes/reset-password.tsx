import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { Check, KeyRound } from "lucide-react";
import { z } from "zod/v4";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { supabase } from "@/integrations/supabase/client";

const passwordRules = [
  { label: "At least 8 characters", test: (value: string) => value.length >= 8 },
  { label: "One uppercase letter", test: (value: string) => /[A-Z]/.test(value) },
  { label: "One lowercase letter", test: (value: string) => /[a-z]/.test(value) },
  { label: "One number", test: (value: string) => /\d/.test(value) },
  { label: "One symbol", test: (value: string) => /[^A-Za-z0-9]/.test(value) },
];

function ResetPasswordScreen() {
  const navigate = useNavigate();
  const [password, setPassword] = useState("");
  const [recovery, setRecovery] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  useEffect(() => {
    const hasRecovery =
      new URLSearchParams(window.location.hash.slice(1)).get("type") === "recovery";
    void supabase.auth.getSession().then(({ data }) => {
      setRecovery(hasRecovery && Boolean(data.session));
      setLoading(false);
    });
  }, []);
  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (passwordRules.some((rule) => !rule.test(password))) {
      toast.error("Choose a password that meets each requirement.");
      return;
    }
    setSaving(true);
    try {
      const { error } = await supabase.auth.updateUser({ password });
      if (error) throw error;
      toast.success("Password updated.");
      await navigate({ to: "/capture", replace: true });
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Couldn't update your password.");
    } finally {
      setSaving(false);
    }
  }
  return (
    <main className="flex min-h-dvh items-center justify-center px-5 py-12">
      <div className="w-full max-w-md">
        <Link to="/" className="font-display text-2xl">
          Partner
        </Link>
        <h1 className="mt-10 font-display text-4xl">Set a new password</h1>
        {loading ? (
          <div className="mt-5 h-16 animate-pulse rounded-xl bg-muted" />
        ) : !recovery ? (
          <div className="mt-5 space-y-4">
            <p className="text-sm leading-6 text-muted-foreground">
              This reset link is missing or has expired. Request a fresh one from the sign-in page.
            </p>
            <Button asChild className="min-h-11 rounded-control">
              <Link to="/auth">Back to sign in</Link>
            </Button>
          </div>
        ) : (
          <form onSubmit={submit} className="mt-6 space-y-4">
            <Label htmlFor="new-password">New password</Label>
            <div className="relative">
              <KeyRound className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                id="new-password"
                type="password"
                autoComplete="new-password"
                value={password}
                onChange={(event) => setPassword(event.currentTarget.value)}
                className="h-12 rounded-control pl-10"
                required
              />
            </div>
            <ul className="grid grid-cols-2 gap-2 text-xs text-muted-foreground">
              {passwordRules.map((rule) => (
                <li key={rule.label} className={rule.test(password) ? "text-primary" : ""}>
                  {rule.test(password) ? <Check className="mr-1 inline size-3" /> : "· "}
                  {rule.label}
                </li>
              ))}
            </ul>
            <Button type="submit" disabled={saving} className="min-h-12 w-full rounded-control">
              {saving ? "Updating…" : "Update password"}
            </Button>
          </form>
        )}
      </div>
    </main>
  );
}

export const Route = createFileRoute("/reset-password")({
  ssr: false,
  head: () => ({
    meta: [
      { title: "Reset password · Partner" },
      { name: "description", content: "Choose a new password for your Partner account." },
      { property: "og:title", content: "Reset password · Partner" },
      { property: "og:description", content: "Choose a new password for your Partner account." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: ResetPasswordScreen,
});
