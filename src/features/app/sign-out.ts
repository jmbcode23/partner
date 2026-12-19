import { useCallback } from "react";
import { useNavigate } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { releasePushForThisBrowser } from "./push";

/** Signs the person out. Notifications for this browser are released first, and sign-out stops if that fails. */
export function useSignOut() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  return useCallback(async () => {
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
  }, [navigate, queryClient]);
}
