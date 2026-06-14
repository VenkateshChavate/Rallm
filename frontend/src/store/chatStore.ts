import { create } from 'zustand';

export interface Message {
  id: string;
  role: 'user' | 'assistant' | 'system';
  content: string;
  sources?: { url: string; title: string }[];
  created_at: string;
  isStreaming?: boolean;
}

export interface Conversation {
  id: string;
  title: string;
  model: string;
  message_count: number;
  is_archived: boolean;
  created_at: string;
  updated_at: string;
}

interface ChatState {
  conversations: Conversation[];
  currentConversationId: string | null;
  messages: Record<string, Message[]>;
  isLoading: boolean;
  isStreaming: boolean;
  streamingStatus: string;
  searchQuery: string;

  setConversations: (convs: Conversation[]) => void;
  addConversation: (conv: Conversation) => void;
  updateConversation: (id: string, data: Partial<Conversation>) => void;
  removeConversation: (id: string) => void;
  setCurrentConversation: (id: string | null) => void;
  setMessages: (convId: string, messages: Message[]) => void;
  addMessage: (convId: string, message: Message) => void;
  updateStreamingMessage: (convId: string, content: string) => void;
  finalizeStreamingMessage: (convId: string) => void;
  setLoading: (v: boolean) => void;
  setStreaming: (v: boolean) => void;
  setStreamingStatus: (s: string) => void;
  setSearchQuery: (q: string) => void;
}

export const useChatStore = create<ChatState>((set, get) => ({
  conversations: [],
  currentConversationId: null,
  messages: {},
  isLoading: false,
  isStreaming: false,
  streamingStatus: '',
  searchQuery: '',

  setConversations: (convs) => set({ conversations: convs }),
  addConversation: (conv) =>
    set((state) => ({ conversations: [conv, ...state.conversations] })),
  updateConversation: (id, data) =>
    set((state) => ({
      conversations: state.conversations.map((c) => (c.id === id ? { ...c, ...data } : c)),
    })),
  removeConversation: (id) =>
    set((state) => ({
      conversations: state.conversations.filter((c) => c.id !== id),
      currentConversationId: state.currentConversationId === id ? null : state.currentConversationId,
    })),
  setCurrentConversation: (id) => set({ currentConversationId: id }),
  setMessages: (convId, messages) =>
    set((state) => ({ messages: { ...state.messages, [convId]: messages } })),
  addMessage: (convId, message) =>
    set((state) => ({
      messages: {
        ...state.messages,
        [convId]: [...(state.messages[convId] || []), message],
      },
    })),
  updateStreamingMessage: (convId, content) =>
    set((state) => {
      const msgs = state.messages[convId] || [];
      const last = msgs[msgs.length - 1];
      if (last?.isStreaming) {
        return {
          messages: {
            ...state.messages,
            [convId]: [...msgs.slice(0, -1), { ...last, content: last.content + content }],
          },
        };
      }
      // Create new streaming message
      const streamMsg: Message = {
        id: 'streaming-' + Date.now(),
        role: 'assistant',
        content,
        created_at: new Date().toISOString(),
        isStreaming: true,
      };
      return { messages: { ...state.messages, [convId]: [...msgs, streamMsg] } };
    }),
  finalizeStreamingMessage: (convId) =>
    set((state) => ({
      messages: {
        ...state.messages,
        [convId]: (state.messages[convId] || []).map((m) =>
          m.isStreaming ? { ...m, isStreaming: false } : m
        ),
      },
    })),
  setLoading: (v) => set({ isLoading: v }),
  setStreaming: (v) => set({ isStreaming: v }),
  setStreamingStatus: (s) => set({ streamingStatus: s }),
  setSearchQuery: (q) => set({ searchQuery: q }),
}));
