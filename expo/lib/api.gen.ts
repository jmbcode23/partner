// lovable-skill: expo-backend-api@14. Generated from src/routes/api/public/ by `bun run gen:api`; do not edit.
import { api, setTokenProvider } from "./lovable-api";
import { getAccessToken } from "./api-auth";

export { ApiError } from "./lovable-api";

setTokenProvider(getAccessToken);

// An enum value in a response that this build was not generated with reaches screens as this literal.
export const UNKNOWN_ENUM_VALUE = "__unknown__";

interface EnumShape {
  enum?: unknown[];
  props?: Record<string, EnumShape>;
  items?: EnumShape;
  anyOf?: Record<string, EnumShape>;
}

function _knownEnums(value: unknown, shape: EnumShape): unknown {
  if (shape.enum) return shape.enum.includes(value) ? value : UNKNOWN_ENUM_VALUE;
  if (shape.anyOf) {
    const branch = shape.anyOf[value === null ? "null" : Array.isArray(value) ? "array" : typeof value];
    return branch ? _knownEnums(value, branch) : value;
  }
  if (Array.isArray(value)) {
    const items = shape.items;
    return items ? value.map((item) => _knownEnums(item, items)) : value;
  }
  if (value !== null && typeof value === "object" && shape.props) {
    const record = value as Record<string, unknown>;
    for (const [key, prop] of Object.entries(shape.props)) {
      if (Object.prototype.hasOwnProperty.call(record, key)) record[key] = _knownEnums(record[key], prop);
    }
  }
  return value;
}

export interface AnalyzeMeetingNotesInput {
  text: string;
  localToday: string;
  timeZone: string;
}
export interface AnalyzeMeetingNotesOutput {
  summary: string;
  /**
   * @maxItems 40
   */
  actions: {
    title: string;
    detail: string;
    owner: string | null;
    dueAt: string | null;
    durationDays: number | null;
    priority: "high" | "normal" | "low" | "__unknown__";
    sourceExcerpt: string;
  }[];
}
export function analyzeMeetingNotes(input: AnalyzeMeetingNotesInput): Promise<AnalyzeMeetingNotesOutput> {
  return api.post<AnalyzeMeetingNotesOutput>(`/api/public/analyze`, input).then((data) => _knownEnums(data, {"props":{"actions":{"items":{"props":{"priority":{"enum":["high","normal","low"]}}}}}}) as AnalyzeMeetingNotesOutput);
}

export interface CreateConversationInput {
  title?: string;
  projectId?: string | null;
}
export interface CreateConversationOutput {
  id: string;
  title: string;
  projectId: string | null;
  createdAt: string;
  updatedAt: string;
}
export function createConversation(input: CreateConversationInput = {}): Promise<CreateConversationOutput> {
  return api.post<CreateConversationOutput>(`/api/public/conversations`, input);
}

export interface CreateProjectInput {
  name: string;
  isIndefinite: boolean;
  durationDays: number | null;
}
export interface CreateProjectOutput {
  id: string;
  name: string;
  durationDays: number | null;
  isIndefinite: boolean;
  createdAt: string;
}
export function createProject(input: CreateProjectInput): Promise<CreateProjectOutput> {
  return api.post<CreateProjectOutput>(`/api/public/projects`, input);
}

export interface DeleteConversationInput {
  id: string;
}
export interface DeleteConversationOutput {
  deleted: true | "__unknown__";
}
export function deleteConversation(input: DeleteConversationInput): Promise<DeleteConversationOutput> {
  const { id, ...rest } = input;
  return api.delete<DeleteConversationOutput>(`/api/public/conversations/${encodeURIComponent(String(id))}` + "?input=" + encodeURIComponent(JSON.stringify(rest))).then((data) => _knownEnums(data, {"props":{"deleted":{"enum":[true]}}}) as DeleteConversationOutput);
}

export interface DeleteMyAccountOutput {
  deleted: true | "__unknown__";
}
export function deleteMyAccount(): Promise<DeleteMyAccountOutput> {
  return api.delete<DeleteMyAccountOutput>(`/api/public/account`).then((data) => _knownEnums(data, {"props":{"deleted":{"enum":[true]}}}) as DeleteMyAccountOutput);
}

export interface DeleteProjectInput {
  id: string;
}
export interface DeleteProjectOutput {
  deleted: true | "__unknown__";
}
export function deleteProject(input: DeleteProjectInput): Promise<DeleteProjectOutput> {
  const { id, ...rest } = input;
  return api.delete<DeleteProjectOutput>(`/api/public/projects/${encodeURIComponent(String(id))}` + "?input=" + encodeURIComponent(JSON.stringify(rest))).then((data) => _knownEnums(data, {"props":{"deleted":{"enum":[true]}}}) as DeleteProjectOutput);
}

export interface FillActionDetailsInput {
  reply: string;
  localToday: string;
  timeZone: string;
  /**
   * @minItems 1
   * @maxItems 40
   */
  actions: {
    title: string;
    owner: string | null;
    dueAt: string | null;
    durationDays: number | null;
  }[];
}
export interface FillActionDetailsOutput {
  updates: {
    index: number;
    owner: string | null;
    dueAt: string | null;
    durationDays: number | null;
  }[];
  message: string;
}
/** Reads a typed or spoken answer and returns the owner, due date or time needed it gives for each action. */
export function fillActionDetails(input: FillActionDetailsInput): Promise<FillActionDetailsOutput> {
  return api.post<FillActionDetailsOutput>(`/api/public/action-details`, input);
}

export interface GetConversationInput {
  id: string;
}
export interface GetConversationOutput {
  id: string;
  title: string;
  projectId: string | null;
  createdAt: string;
  updatedAt: string;
}
export function getConversation(input: GetConversationInput): Promise<GetConversationOutput> {
  const { id, ...rest } = input;
  return api.get<GetConversationOutput>(`/api/public/conversations/${encodeURIComponent(String(id))}` + "?input=" + encodeURIComponent(JSON.stringify(rest)));
}

export interface GetMyProfileOutput {
  userId: string;
  displayName: string;
  preferences: {
    [k: string]: string | undefined;
  };
}
export function getMyProfile(): Promise<GetMyProfileOutput> {
  return api.get<GetMyProfileOutput>(`/api/public/profile`);
}

export interface ListActionItemsInput {
  projectId?: string;
  status?: "due" | "done";
}
export interface ListActionItemsOutput {
  actions: {
    id: string;
    projectId: string;
    noteId: string | null;
    title: string;
    detail: string;
    owner: string;
    dueAt: string;
    durationDays: number;
    priority: number;
    status: "due" | "done" | "__unknown__";
    sourceExcerpt: string;
    createdAt: string;
    completedAt: string | null;
  }[];
}
export function listActionItems(input: ListActionItemsInput = {}): Promise<ListActionItemsOutput> {
  return api.get<ListActionItemsOutput>(`/api/public/actions` + "?input=" + encodeURIComponent(JSON.stringify(input))).then((data) => _knownEnums(data, {"props":{"actions":{"items":{"props":{"status":{"enum":["due","done"]}}}}}}) as ListActionItemsOutput);
}

export interface ListConversationMessagesInput {
  id: string;
}
export interface ListConversationMessagesOutput {
  messages: {
    id: string;
    role: "user" | "assistant" | "__unknown__";
    content: string;
    createdAt: string;
  }[];
}
export function listConversationMessages(input: ListConversationMessagesInput): Promise<ListConversationMessagesOutput> {
  const { id, ...rest } = input;
  return api.get<ListConversationMessagesOutput>(`/api/public/conversations/${encodeURIComponent(String(id))}/messages` + "?input=" + encodeURIComponent(JSON.stringify(rest))).then((data) => _knownEnums(data, {"props":{"messages":{"items":{"props":{"role":{"enum":["user","assistant"]}}}}}}) as ListConversationMessagesOutput);
}

export interface ListConversationsOutput {
  conversations: {
    id: string;
    title: string;
    projectId: string | null;
    createdAt: string;
    updatedAt: string;
  }[];
}
export function listConversations(): Promise<ListConversationsOutput> {
  return api.get<ListConversationsOutput>(`/api/public/conversations`);
}

export interface ListNotesInput {
  projectId?: string;
}
export interface ListNotesOutput {
  notes: {
    id: string;
    projectId: string;
    title: string;
    rawText: string;
    summary: string;
    createdAt: string;
  }[];
}
export function listNotes(input: ListNotesInput = {}): Promise<ListNotesOutput> {
  return api.get<ListNotesOutput>(`/api/public/notes` + "?input=" + encodeURIComponent(JSON.stringify(input)));
}

export interface ListProjectsOutput {
  projects: {
    id: string;
    name: string;
    durationDays: number | null;
    isIndefinite: boolean;
    createdAt: string;
  }[];
}
export function listProjects(): Promise<ListProjectsOutput> {
  return api.get<ListProjectsOutput>(`/api/public/projects`);
}

export interface RegisterPushTokenInput {
  token: string;
  platform: "web";
  timezone?: string;
}
export interface RegisterPushTokenOutput {
  saved: true | "__unknown__";
}
export function registerPushToken(input: RegisterPushTokenInput): Promise<RegisterPushTokenOutput> {
  return api.post<RegisterPushTokenOutput>(`/api/public/push-tokens`, input).then((data) => _knownEnums(data, {"props":{"saved":{"enum":[true]}}}) as RegisterPushTokenOutput);
}

export interface RemovePushTokenInput {
  token: string;
}
export interface RemovePushTokenOutput {
  removed: true | "__unknown__";
}
export function removePushToken(input: RemovePushTokenInput): Promise<RemovePushTokenOutput> {
  return api.delete<RemovePushTokenOutput>(`/api/public/push-tokens` + "?input=" + encodeURIComponent(JSON.stringify(input))).then((data) => _knownEnums(data, {"props":{"removed":{"enum":[true]}}}) as RemovePushTokenOutput);
}

export interface RenameConversationInput {
  id: string;
  title: string;
}
export interface RenameConversationOutput {
  id: string;
  title: string;
  projectId: string | null;
  createdAt: string;
  updatedAt: string;
}
export function renameConversation(input: RenameConversationInput): Promise<RenameConversationOutput> {
  const { id, ...rest } = input;
  return api.patch<RenameConversationOutput>(`/api/public/conversations/${encodeURIComponent(String(id))}`, rest);
}

export interface SaveMyProfileInput {
  displayName: string;
  preferences: {
    [k: string]: string | undefined;
  };
}
export interface SaveMyProfileOutput {
  userId: string;
  displayName: string;
  preferences: {
    [k: string]: string | undefined;
  };
}
export function saveMyProfile(input: SaveMyProfileInput): Promise<SaveMyProfileOutput> {
  return api.patch<SaveMyProfileOutput>(`/api/public/profile`, input);
}

export interface SaveNoteWithActionsInput {
  projectId: string;
  title: string;
  rawText: string;
  summary: string;
  /**
   * @maxItems 40
   */
  actions: {
    title: string;
    detail: string;
    owner: string;
    dueAt: string;
    durationDays: number;
    priority: number;
    sourceExcerpt: string;
  }[];
}
export interface SaveNoteWithActionsOutput {
  noteId: string;
  remindersScheduled: boolean;
}
export function saveNoteWithActions(input: SaveNoteWithActionsInput): Promise<SaveNoteWithActionsOutput> {
  return api.post<SaveNoteWithActionsOutput>(`/api/public/notes`, input);
}

export interface SendTestPushOutput {
  devices: number;
  sent: number;
}
/** Sends a test notification to the caller's own registered devices. */
export function sendTestPush(): Promise<SendTestPushOutput> {
  return api.post<SendTestPushOutput>(`/api/public/push-test`);
}

export interface TranscribeVoiceNoteInput {
  audioBase64: string;
  mimeType: "audio/webm" | "audio/mp4" | "audio/ogg";
}
export interface TranscribeVoiceNoteOutput {
  text: string;
}
export function transcribeVoiceNote(input: TranscribeVoiceNoteInput): Promise<TranscribeVoiceNoteOutput> {
  return api.post<TranscribeVoiceNoteOutput>(`/api/public/transcribe`, input);
}

export interface UpdateActionItemInput {
  id: string;
  status?: "due" | "done";
  owner?: string;
  dueAt?: string;
  durationDays?: number;
}
export interface UpdateActionItemOutput {
  id: string;
  projectId: string;
  noteId: string | null;
  title: string;
  detail: string;
  owner: string;
  dueAt: string;
  durationDays: number;
  priority: number;
  status: "due" | "done" | "__unknown__";
  sourceExcerpt: string;
  createdAt: string;
  completedAt: string | null;
}
export function updateActionItem(input: UpdateActionItemInput): Promise<UpdateActionItemOutput> {
  const { id, ...rest } = input;
  return api.patch<UpdateActionItemOutput>(`/api/public/actions/${encodeURIComponent(String(id))}`, rest).then((data) => _knownEnums(data, {"props":{"status":{"enum":["due","done"]}}}) as UpdateActionItemOutput);
}
