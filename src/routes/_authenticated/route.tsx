import { createFileRoute, Outlet, redirect } from "@tanstack/react-router";
import { AppShell } from "@/features/app/app-shell";
import { VoiceCallProvider } from "@/features/assistant/voice-call";
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/_authenticated")({
  ssr: false,
  beforeLoad: async () => {
    const {
      data: { user },
      error,
    } = await supabase.auth.getUser();
    if (error || !user) throw redirect({ to: "/auth" });
    return { userId: user.id };
  },
  component: () => (
    <VoiceCallProvider>
      <AppShell>
        <Outlet />
      </AppShell>
    </VoiceCallProvider>
  ),
});
