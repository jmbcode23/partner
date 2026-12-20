import { Link, useRouterState } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import {
  CheckCircle,
  FolderSimple,
  IconContext,
  PlusCircle,
  SidebarSimple,
  SignIn,
  SignOut,
} from "@phosphor-icons/react";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarInset,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarProvider,
  useSidebar,
} from "@/components/ui/sidebar";
import { conversationsQueryOptions, profileQueryOptions } from "./queries";
import { SignInPrompt } from "./sign-in-prompt";
import { useSignOut } from "./sign-out";

const SIDEBAR_KEY = "partner.sidebar";
/** Sent when "New chat" is pressed, so the note screen starts empty even when it is already open. */
export const NEW_NOTE_EVENT = "partner:new-note";

const ShellTopContext = createContext<HTMLElement | null>(null);
const iconDefaults = { weight: "fill" as const };
const itemClass = "h-11 gap-3 text-[15px] md:h-9 md:text-sm [&>svg]:size-5";

/** Puts its children in the bar at the very top of the screen. */
export function ShellTop({ children }: { children: ReactNode }) {
  const slot = useContext(ShellTopContext);
  return slot ? createPortal(children, slot) : null;
}

function SidebarToggle({ className = "" }: { className?: string }) {
  const { toggleSidebar, open, openMobile, isMobile } = useSidebar();
  const shown = isMobile ? openMobile : open;
  return (
    <button
      type="button"
      onClick={toggleSidebar}
      aria-label={shown ? "Collapse sidebar" : "Open sidebar"}
      title={shown ? "Collapse sidebar" : "Open sidebar"}
      className={`grid size-11 shrink-0 place-items-center rounded-lg text-muted-foreground transition-colors hover:bg-sidebar-accent hover:text-foreground md:size-8 ${className}`}
    >
      <SidebarSimple className="size-5" weight={shown ? "fill" : "regular"} />
    </button>
  );
}

function ShellSidebar({ guest }: { guest: boolean }) {
  const pathname = useRouterState({ select: (state) => state.location.pathname });
  const { setOpenMobile } = useSidebar();
  const signOut = useSignOut();
  const { data: profile } = useQuery({ ...profileQueryOptions(), enabled: !guest });
  const { data: conversationResult } = useQuery({
    ...conversationsQueryOptions(),
    enabled: !guest,
  });
  const conversations = conversationResult?.conversations ?? [];
  const recent = conversations.slice(0, 8);
  const name = profile?.displayName.trim() || "Your account";
  const closeMobile = () => setOpenMobile(false);
  const onCapture = pathname === "/" || pathname.startsWith("/capture");

  return (
    <Sidebar collapsible="icon">
      <SidebarHeader className="flex-row items-center justify-between gap-2 pt-[max(env(safe-area-inset-top),0.5rem)]">
        <Link
          to={guest ? "/" : "/capture"}
          onClick={closeMobile}
          className="px-2 font-display text-[1.45rem] leading-none tracking-tight group-data-[collapsible=icon]:hidden"
        >
          Partner
        </Link>
        <SidebarToggle />
      </SidebarHeader>
      <SidebarContent>
        <SidebarGroup>
          <SidebarMenu className="gap-0.5">
            <SidebarMenuItem>
              <SidebarMenuButton
                asChild
                isActive={onCapture}
                tooltip="New chat"
                className={`${itemClass} [&>svg]:text-primary`}
              >
                <Link
                  to={guest ? "/" : "/capture"}
                  onClick={() => {
                    closeMobile();
                    window.dispatchEvent(new Event(NEW_NOTE_EVENT));
                  }}
                >
                  <PlusCircle />
                  <span>New chat</span>
                </Link>
              </SidebarMenuButton>
            </SidebarMenuItem>
            <SidebarMenuItem>
              <SidebarMenuButton
                asChild
                isActive={pathname.startsWith("/actions")}
                tooltip="Actions"
                className={itemClass}
              >
                <Link to="/actions" onClick={closeMobile}>
                  <CheckCircle />
                  <span>Actions</span>
                </Link>
              </SidebarMenuButton>
            </SidebarMenuItem>
            <SidebarMenuItem>
              <SidebarMenuButton
                asChild
                isActive={pathname.startsWith("/projects")}
                tooltip="Projects"
                className={itemClass}
              >
                <Link to="/projects" onClick={closeMobile}>
                  <FolderSimple />
                  <span>Projects</span>
                </Link>
              </SidebarMenuButton>
            </SidebarMenuItem>
          </SidebarMenu>
        </SidebarGroup>
        {recent.length > 0 && (
          <SidebarGroup className="group-data-[collapsible=icon]:hidden">
            <SidebarGroupLabel className="text-xs font-medium text-muted-foreground">
              Recent conversations
            </SidebarGroupLabel>
            <SidebarMenu className="gap-0.5">
              {recent.map((conversation) => (
                <SidebarMenuItem key={conversation.id}>
                  <SidebarMenuButton
                    asChild
                    isActive={pathname === `/assistant/${conversation.id}`}
                    className="h-11 text-[15px] md:h-8 md:text-sm"
                  >
                    <Link
                      to="/assistant/$threadId"
                      params={{ threadId: conversation.id }}
                      onClick={closeMobile}
                    >
                      <span className="truncate">{conversation.title}</span>
                    </Link>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              ))}
              {conversations.length > recent.length && (
                <SidebarMenuItem>
                  <SidebarMenuButton
                    asChild
                    isActive={pathname === "/assistant" || pathname === "/assistant/"}
                    className="h-11 text-[15px] text-muted-foreground md:h-8 md:text-sm"
                  >
                    <Link to="/assistant" onClick={closeMobile}>
                      <span>See all</span>
                    </Link>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              )}
            </SidebarMenu>
          </SidebarGroup>
        )}
      </SidebarContent>
      <SidebarFooter className="border-t border-sidebar-border pb-[max(env(safe-area-inset-bottom),0.5rem)]">
        <SidebarMenu className="gap-0.5">
          {guest ? (
            <SidebarMenuItem>
              <SidebarMenuButton asChild tooltip="Log in" className={itemClass}>
                <Link to="/auth" onClick={closeMobile}>
                  <SignIn />
                  <span>Log in</span>
                </Link>
              </SidebarMenuButton>
            </SidebarMenuItem>
          ) : (
            <>
              <SidebarMenuItem>
                <SidebarMenuButton
                  asChild
                  isActive={pathname.startsWith("/profile")}
                  tooltip="Your account"
                  className={`${itemClass} group-data-[collapsible=icon]:!p-1`}
                >
                  <Link to="/profile" onClick={closeMobile} aria-label="Your account">
                    <span
                      aria-hidden
                      className="grid size-6 shrink-0 place-items-center rounded-full bg-primary text-xs font-semibold uppercase text-primary-foreground"
                    >
                      {name.charAt(0)}
                    </span>
                    <span className="truncate">{name}</span>
                  </Link>
                </SidebarMenuButton>
              </SidebarMenuItem>
              <SidebarMenuItem>
                <SidebarMenuButton
                  type="button"
                  tooltip="Sign out"
                  onClick={() => {
                    void signOut();
                  }}
                  className={`${itemClass} text-muted-foreground`}
                >
                  <SignOut />
                  <span>Sign out</span>
                </SidebarMenuButton>
              </SidebarMenuItem>
            </>
          )}
        </SidebarMenu>
      </SidebarFooter>
    </Sidebar>
  );
}

export function AppShell({ children, guest = false }: { children: ReactNode; guest?: boolean }) {
  const [open, setOpen] = useState(true);
  const [topSlot, setTopSlot] = useState<HTMLElement | null>(null);

  // The sidebar stays the way the person left it.
  useEffect(() => {
    if (window.localStorage.getItem(SIDEBAR_KEY) === "closed") setOpen(false);
  }, []);

  return (
    <IconContext.Provider value={iconDefaults}>
      <ShellTopContext.Provider value={topSlot}>
        <SidebarProvider
          open={open}
          onOpenChange={(next) => {
            setOpen(next);
            window.localStorage.setItem(SIDEBAR_KEY, next ? "open" : "closed");
          }}
        >
          <ShellSidebar guest={guest} />
          <SidebarInset className="min-w-0">
            <header className="sticky top-0 z-30 grid min-h-14 grid-cols-[2.75rem_minmax(0,1fr)_2.75rem] items-center gap-1 bg-background px-2 pt-[env(safe-area-inset-top)] sm:px-4">
              <SidebarToggle className="md:hidden" />
              <div className="col-start-2 flex min-w-0 justify-center">
                {guest ? <SignInPrompt /> : <div ref={setTopSlot} className="min-w-0" />}
              </div>
            </header>
            <div className="flex flex-1 flex-col px-5 pb-10 pt-4 sm:px-8">
              <div className="mx-auto flex w-full max-w-3xl flex-1 flex-col">{children}</div>
            </div>
          </SidebarInset>
        </SidebarProvider>
      </ShellTopContext.Provider>
    </IconContext.Provider>
  );
}
