// ─── Auth ────────────────────────────────────────────────────────────────────
export interface User {
  id: string;
  email: string;
  username: string;
  full_name?: string;
  avatar_url?: string;
  bio?: string;
  is_active: boolean;
  created_at: string;
}

export interface AuthTokens {
  access_token: string;
  refresh_token: string;
  token_type: string;
  user: User;
}

// ─── Conversation ────────────────────────────────────────────────────────────
export interface Conversation {
  id: string;
  title: string;
  model: string;
  user_id: string;
  message_count: number;
  is_archived: boolean;
  created_at: string;
  updated_at: string;
}

// ─── Message ─────────────────────────────────────────────────────────────────
export interface Source {
  url: string;
  title: string;
  domain?: string;
}

export interface Message {
  id: string;
  conversation_id: string;
  role: 'user' | 'assistant' | 'system';
  content: string;
  metadata?: {
    sources?: Source[];
    model?: string;
    rag_used?: boolean;
    regenerated?: boolean;
  };
  created_at: string;
  // UI-only
  isStreaming?: boolean;
  sources?: Source[];
}

// ─── API responses ───────────────────────────────────────────────────────────
export interface PaginatedResponse<T> {
  items: T[];
  total: number;
  skip: number;
  limit: number;
}

export interface ApiError {
  detail: string;
  status_code?: number;
}

// ─── Chat ────────────────────────────────────────────────────────────────────
export interface ChatRequest {
  message: string;
  conversation_id?: string;
  model?: string;
  use_rag?: boolean;
  stream?: boolean;
}

export type SSEEventType = 'conversation_id' | 'status' | 'sources' | 'token' | 'done' | 'error';

export interface SSEEvent {
  type: SSEEventType;
  content?: string;
  message?: string;
  sources?: Source[];
  conversation_id?: string;
}

// ─── Settings ────────────────────────────────────────────────────────────────
export type Theme = 'light' | 'dark' | 'system';

export interface UserSettings {
  theme: Theme;
  default_model: string;
  use_rag_by_default: boolean;
  show_sources: boolean;
}
