import { lovable } from "@/integrations/lovable";
import { supabase } from "@/integrations/supabase/client";
import { Link, getRouteApi, useNavigate } from "@tanstack/react-router";
import { z } from "zod/v4";
import { useState } from "react";
import { toast } from "sonner";
import { ArrowRight, Eye, EyeOff, KeyRound, Mail } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

const passwordRules = [
  { label: "At least 8 characters", test: (value: string) => value.length >= 8 },
  { label: "One uppercase letter", test: (value: string) => /[A-Z]/.test(value) },
  { label: "One lowercase letter", test: (value: string) => /[a-z]/.test(value) },
  { label: "One number", test: (value: string) => /\d/.test(value) },
  { label: "One symbol", test: (value: string) => /[^A-Za-z0-9]/.test(value) },
];
const emailSchema = z.email();
const authRoute = getRouteApi("/auth");

export function AuthScreen() {
  const navigate = useNavigate();
  const search = authRoute.useSearch();
  const [mode, setMode] = useState<"sign-in" | "sign-up">(search.mode ?? "sign-in");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage("");
    const emailResult = emailSchema.safeParse(email.trim());
    if (!emailResult.success) {
      toast.error("Enter a valid email address.");
      return;
    }
    if (mode === "sign-up" && passwordRules.some((rule) => !rule.test(password))) {
      toast.error("Choose a password that meets each requirement.");
      return;
    }
    setBusy(true);
    try {
      if (mode === "sign-up") {
        const { data, error } = await supabase.auth.signUp({
          email: emailResult.data,
          password,
          options: { emailRedirectTo: window.location.origin },
        });
        if (error) throw error;
        if (!data.session) {
          setMessage("Check your email to confirm your account, then come back to sign in.");
          return;
        }
      } else {
        const { error } = await supabase.auth.signInWithPassword({
          email: emailResult.data,
          password,
        });
        if (error) throw error;
      }
      await navigate({ to: "/capture", replace: true });
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Couldn't sign you in. Try again.");
    } finally {
      setBusy(false);
    }
  }

  async function signInWithGoogle() {
    setBusy(true);
    try {
      const result = await lovable.auth.signInWithOAuth("google", {
        redirect_uri: window.location.origin,
      });
      if (result.error) throw result.error;
      if (result.redirected) return;
      await navigate({ to: "/capture", replace: true });
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Google sign-in didn't finish.");
      setBusy(false);
    }
  }

  async function sendReset() {
    const parsed = emailSchema.safeParse(email.trim());
    if (!parsed.success) {
      toast.error("Enter your email address first.");
      return;
    }
    setBusy(true);
    try {
      const { error } = await supabase.auth.resetPasswordForEmail(parsed.data, {
        redirectTo: `${window.location.origin}/reset-password`,
      });
      if (error) throw error;
      setMessage("Password reset instructions are on their way if that email has an account.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Couldn't send the reset email.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="relative flex min-h-dvh items-center justify-center overflow-hidden px-5 py-12">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -left-36 top-[-8rem] h-96 w-96 rounded-full bg-primary/10 blur-3xl"
      />
      <div className="relative w-full max-w-md">
        <Link to="/" className="mb-12 inline-flex items-center gap-2 text-sm text-muted-foreground">
          <span className="font-display text-2xl tracking-tight text-foreground">Partner</span>
        </Link>
        <div className="mb-8">
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-primary">
            A clearer next step
          </p>
          <h1 className="mt-3 font-display text-4xl tracking-tight">Your notes, moving forward.</h1>
          <p className="mt-3 text-sm leading-6 text-muted-foreground">
            Keep the important details and the work that follows, together.
          </p>
        </div>
        <form onSubmit={submit} className="space-y-5">
          <div className="space-y-2">
            <Label htmlFor="email">Email</Label>
            <div className="relative">
              <Mail
                aria-hidden="true"
                className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
              />
              <Input
                id="email"
                autoComplete="email"
                type="email"
                value={email}
                onChange={(event) => setEmail(event.currentTarget.value)}
                className="h-12 pl-10"
                required
              />
            </div>
          </div>
          <div className="space-y-2">
            <Label htmlFor="password">Password</Label>
            <div className="relative">
              <KeyRound
                aria-hidden="true"
                className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
              />
              <Input
                id="password"
                autoComplete={mode === "sign-up" ? "new-password" : "current-password"}
                type={showPassword ? "text" : "password"}
                value={password}
                onChange={(event) => setPassword(event.currentTarget.value)}
                className="h-12 pl-10 pr-12"
                required
              />
              <button
                type="button"
                className="absolute right-1 top-1/2 grid min-h-11 min-w-11 -translate-y-1/2 place-items-center rounded-control text-muted-foreground"
                aria-label={showPassword ? "Hide password" : "Show password"}
                onClick={() => setShowPassword((value) => !value)}
              >
                {showPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
              </button>
            </div>
            {mode === "sign-up" && (
              <ul className="grid grid-cols-2 gap-2 pt-1 text-xs text-muted-foreground">
                {passwordRules.map((rule) => (
                  <li key={rule.label} className={rule.test(password) ? "text-primary" : ""}>
                    {rule.test(password) ? "✓" : "·"} {rule.label}
                  </li>
                ))}
              </ul>
            )}
          </div>
          {message && (
            <p role="status" className="rounded-xl bg-secondary px-4 py-3 text-sm leading-5">
              {message}
            </p>
          )}
          <Button type="submit" disabled={busy} className="h-12 w-full rounded-control text-[15px]">
            {busy ? "One moment…" : mode === "sign-up" ? "Create account" : "Sign in"}
            <ArrowRight className="ml-2 size-4" />
          </Button>
        </form>
        <button
          type="button"
          onClick={sendReset}
          disabled={busy}
          className="mt-3 min-h-11 text-sm text-muted-foreground underline-offset-4 hover:underline"
        >
          Forgot password?
        </button>
        <div className="my-6 flex items-center gap-3 text-xs text-muted-foreground">
          <span className="h-px flex-1 bg-border" />
          or
          <span className="h-px flex-1 bg-border" />
        </div>
        <Button
          type="button"
          variant="outline"
          disabled={busy}
          onClick={signInWithGoogle}
          className="h-12 w-full rounded-control bg-card text-foreground"
        >
          <svg aria-hidden="true" viewBox="0 0 48 48" className="mr-2 size-4">
            <path
              fill="#4285F4"
              d="M43.6 24.5c0-1.4-.1-2.8-.4-4.1H24v7.8h11c-.5 2.5-2 4.6-4.2 6v5h6.8c4-3.7 6-9.1 6-14.7Z"
            />
            <path
              fill="#34A853"
              d="M24 44c5.4 0 10-1.8 13.3-4.8l-6.8-5c-1.9 1.3-4 2-6.5 2-5 0-9.2-3.4-10.7-8h-7v5.2A20 20 0 0 0 24 44Z"
            />
            <path
              fill="#FBBC05"
              d="M13.3 28.2a12 12 0 0 1 0-7.5v-5.2h-7a20 20 0 0 0 0 17.9l7-5.2Z"
            />
            <path
              fill="#EA4335"
              d="M24 12.7c2.9 0 5.5 1 7.6 3l5.8-5.9A19.4 19.4 0 0 0 24 4 20 20 0 0 0 6.3 15.5l7 5.2c1.5-4.6 5.7-8 10.7-8Z"
            />
          </svg>
          Continue with Google
        </Button>
        <p className="mt-6 text-center text-sm text-muted-foreground">
          {mode === "sign-in" ? "New here?" : "Already have an account?"}{" "}
          <button
            type="button"
            className="font-semibold text-foreground underline-offset-4 hover:underline"
            onClick={() => {
              setMode(mode === "sign-in" ? "sign-up" : "sign-in");
              setMessage("");
            }}
          >
            {mode === "sign-in" ? "Create an account" : "Sign in"}
          </button>
        </p>
      </div>
    </main>
  );
}
