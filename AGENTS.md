<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.

## What Lovable manages

Rules outside this block are the project's own. Change the pieces below in
Lovable, not by hand. With the [Lovable MCP](https://mcp.lovable.dev)
connected, `send_message` asks Lovable to do it; otherwise ask the user to
use the editor.

- **Database.** Do not add or edit `supabase/migrations/` or `drizzle/`.
  Ask Lovable to change the schema.
- **Generated files.** Do not edit a file whose header says it is automatically
  generated.
- **AI gateway.** Keep model calls on Lovable's gateway, and keep
  `LOVABLE_API_KEY` out of browser code.
- **Connectors.** Lovable provides native connectors. `list_connectors` shows
  which are enabled; `get_connector_setup_url` only returns the dashboard link. When a
  connector is enabled, calls go through the connector gateway and need
  `LOVABLE_API_KEY`. When Lovable does not provide one, users can bring their
  own key and store it in Secrets.
- **Secrets.** Lovable manages them. Do not put secret values in the repo.
<!-- LOVABLE:END -->

## Project rules

- **Feature folders.** Code lives by feature under `src/features/<feature>/` (screens, helpers, tests together); shared primitives stay in `src/components/ui`. Why: the owner asked for domain colocation and reuse.
- **Reminders.** Each action's reminders are App Workflow runs (`src/lib/workflows/action-reminder`), started from the server route that saves or edits the action, one run per action and reminder morning; no polling schedule. Why: a run only touches the database when there is work, and re-reads the action so stale reminders stop themselves.
- **Push delivery.** Every push goes through `sendPushToUser` in `src/features/reminders/push.server.ts`, which reads devices by the owning account's ID. Why: reminders must never reach another account.
- **App shell and icons.** Signed-in and visitor screens render inside `AppShell` (`src/features/app/app-shell.tsx`): the sidebar holds navigation and sign-out, and a screen places controls in the top bar with `ShellTop`. App screens take icons from `@phosphor-icons/react` (the shell sets the filled weight); `lucide-react` stays inside `src/components/ui`. Why: the owner wants one sidebar layout and filled icons everywhere.
- **Note box.** New chat and every conversation render the same `Composer` (`src/features/app/composer.tsx`) with `useDictation` for typed or dictated text; a screen never builds its own input. Why: the owner wants a conversation to look and work like New chat.
- **Spoken conversations.** Talking with Partner is a GPT Live call through the relay at `/api/live` (`src/lib/live-relay.server.ts`, dispatched in `src/server.ts`, served in preview by `live-vite-plugin.ts`). The call's first message carries the person's sign-in, which the relay verifies before it opens the paid session; answers come from the relay's own Responses request and are saved to the conversation there. `VoiceCallProvider` in the signed-in layout owns the one call. Why: the browser never holds the AI key, and the call survives moving into its new conversation.

- **Partner's answers and changes.** Typed and spoken conversations both answer through `askPartner` (`src/features/assistant/partner.server.ts`), and anything Partner changes goes through `runPartnerTool` (`partner-tools.server.ts`) with the person's own database access, each tool safe to repeat. Why: one place decides what Partner knows and may change, so voice and chat never drift apart.
