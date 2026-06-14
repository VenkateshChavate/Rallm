'use client';
import { useState, useRef, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { Zap, Globe, Code, BookOpen, Lightbulb } from 'lucide-react';
import { ChatInput } from '@/components/chat/ChatInput';
import { useChatStore } from '@/store/chatStore';
import { streamChat } from '@/lib/api';
import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';
import toast from 'react-hot-toast';

const SUGGESTIONS = [
  { icon: Globe, text: 'What are the latest developments in AI?', label: 'Web Search' },
  { icon: Code, text: 'Write a Python function to parse JSON from an API', label: 'Coding' },
  { icon: BookOpen, text: 'Explain quantum computing in simple terms', label: 'Learning' },
  { icon: Lightbulb, text: 'Give me 5 creative business ideas for 2025', label: 'Ideas' },
];

export default function NewChatPage() {
  const router = useRouter();
  const { setStreaming, setStreamingStatus, addConversation, addMessage,
          updateStreamingMessage, finalizeStreamingMessage } = useChatStore();
  const abortRef = useRef<AbortController | null>(null);
  const [selectedModel, setSelectedModel] = useState('qwen2.5');

  const { data: modelsData } = useQuery({
    queryKey: ['models'],
    queryFn: () => api.get('/chat/models').then(r => r.data.models),
    retry: false,
  });

  const handleSend = useCallback(async (message: string, useRag: boolean, model: string) => {
    const controller = new AbortController();
    abortRef.current = controller;
    let convId: string | null = null;
    let sources: any[] = [];

    try {
      setStreaming(true);
      await streamChat(
        { message, model, use_rag: useRag },
        (token) => {
          if (convId) updateStreamingMessage(convId, token);
        },
        (status) => setStreamingStatus(status),
        (s) => { sources = s; },
        (id) => {
          if (id && !convId) {
            convId = id;
            // Seed the conversation in the store with user + placeholder assistant message
            addConversation({ id, title: message.slice(0, 60), created_at: new Date().toISOString() } as any);
            addMessage(id, { id: `u-${Date.now()}`, role: 'user', content: message, created_at: new Date().toISOString() } as any);
            addMessage(id, { id: `a-${Date.now()}`, role: 'assistant', content: '', isStreaming: true, created_at: new Date().toISOString() } as any);
            router.push(`/chat/${id}`);
          } else if (id && convId) {
            // final 'done' event
            finalizeStreamingMessage(convId);
            if (sources.length > 0) {
              useChatStore.setState((state) => {
                const msgs = state.messages[convId!] || [];
                const last = msgs[msgs.length - 1];
                if (last?.role === 'assistant') {
                  return { messages: { ...state.messages, [convId!]: [...msgs.slice(0, -1), { ...last, sources }] } };
                }
                return state;
              });
            }
          }
        },
        controller.signal
      );
    } catch (err: any) {
      if (err.name !== 'AbortError') {
        toast.error('Failed to send message');
      }
    } finally {
      setStreaming(false);
    }
  }, [router, setStreaming, setStreamingStatus, addConversation, addMessage, updateStreamingMessage, finalizeStreamingMessage]);

  return (
    <div className="flex flex-col h-full">
      {/* Welcome */}
      <div className="flex-1 flex flex-col items-center justify-center px-4 pb-8">
        <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-violet-500 to-blue-500 flex items-center justify-center mb-6 shadow-lg">
          <Zap className="w-8 h-8 text-white" />
        </div>
        <h1 className="text-3xl font-bold text-foreground mb-2">How can I help you?</h1>
        <p className="text-muted-foreground text-center max-w-md mb-10">
          Ask me anything. I can search the web, write code, explain concepts, and more.
        </p>

        {/* Suggestions */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 w-full max-w-2xl">
          {SUGGESTIONS.map((s, i) => (
            <button
              key={i}
              onClick={() => handleSend(s.text, true, selectedModel)}
              className="flex items-start gap-3 p-4 bg-card border border-border rounded-xl hover:bg-accent hover:border-primary/30 transition-all text-left group"
            >
              <s.icon className="w-5 h-5 text-primary flex-shrink-0 mt-0.5" />
              <div>
                <div className="text-xs font-medium text-muted-foreground mb-1">{s.label}</div>
                <div className="text-sm text-foreground group-hover:text-foreground">{s.text}</div>
              </div>
            </button>
          ))}
        </div>
      </div>

      {/* Input */}
      <ChatInput
        onSend={handleSend}
        onStop={() => abortRef.current?.abort()}
        isStreaming={false}
        models={modelsData || []}
        selectedModel={selectedModel}
        onModelChange={setSelectedModel}
      />
    </div>
  );
}