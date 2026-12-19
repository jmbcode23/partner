const DRAFT_KEY = "partner.note-draft";

type DraftStore = Pick<Storage, "getItem" | "setItem" | "removeItem">;

function browserStore(): DraftStore | null {
  try {
    return typeof window === "undefined" ? null : window.localStorage;
  } catch {
    return null;
  }
}

/** Keeps what a visitor typed while they sign in, so the note is waiting afterwards. */
export function keepNoteDraft(text: string, store: DraftStore | null = browserStore()): void {
  if (!store) return;
  try {
    if (text.trim()) store.setItem(DRAFT_KEY, text);
    else store.removeItem(DRAFT_KEY);
  } catch {
    // Storage can be full or blocked; the visitor simply retypes the note.
  }
}

export function readNoteDraft(store: DraftStore | null = browserStore()): string {
  try {
    return store?.getItem(DRAFT_KEY) ?? "";
  } catch {
    return "";
  }
}

export function clearNoteDraft(store: DraftStore | null = browserStore()): void {
  try {
    store?.removeItem(DRAFT_KEY);
  } catch {
    // Nothing to clear.
  }
}
