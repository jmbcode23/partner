import { createFileRoute, redirect, useNavigate } from "@tanstack/react-router";
import { useEffect } from "react";
import { AppShell } from "@/features/app/app-shell";
import { CaptureView } from "@/features/capture/capture-screen";
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/")({
  // Signed-in people go straight to their own workspace; visitors see the same screen, signed out.
  beforeLoad: async () => {
    if (typeof window === "undefined") return;
    const { data } = await supabase.auth.getSession();
    if (data.session) throw redirect({ to: "/capture", replace: true });
  },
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
  component: function Home() {
    const navigate = useNavigate();
    // The first page load is rendered before the browser's session is known, so check once here too.
    useEffect(() => {
      let active = true;
      void supabase.auth.getSession().then(({ data }) => {
        if (active && data.session) void navigate({ to: "/capture", replace: true });
      });
      return () => {
        active = false;
      };
    }, [navigate]);

    return (
      <AppShell guest>
        <CaptureView projects={[]} guest />
      </AppShell>
    );
  },
});
