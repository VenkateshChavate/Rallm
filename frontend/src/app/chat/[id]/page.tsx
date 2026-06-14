'use client';
import { useEffect, useRef, useCallback, useState } from 'react';
import { useParams } from 'next/navigation';
import { api, streamChat } from '@/lib/api';
import { useChatStore, Message } from '@/store/chatStore';
import { MessageBubble } from '@/components/chat/MessageBubble';
import { ChatInput } from '@/components/chat/ChatInput';
import { useQuery } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { Loader2, Globe, Sparkles, AlertCircle } from 'lucide-react';

function StatusBanner({ status }: { status: string }) {
  if (!status) return null;
  const isSearch = status.includes('Search');
  return (
    <div className="flex items-center gap-2.5 mx-4 mb-2 px-4 py-2.5 bg-primary/8 border border-primary/20 rounded-xl text-sm text-primary animate-fade-in">
      {isSearch
        ? <Globe className="w-4 h-4 animate-pulse flex-shrink-0" />
        : <Sparkles className="w-4 h-4 animate-pulse flex-shrink-0" />}
      {status}
    </div>
  );
}

export default function ConversationPage() {
  const params = useParams();
  const id = params.id as string;
  const bottomRef = useRef<HTMLDivElement>(null);
  const abortRef = useRef<AbortController | null>(null);
  const [selectedModel, setSelectedModel] = useState('qwen2.5');

  const {
    messages, setMessages, addMessage,
    updateStreamingMessage, finalizeStreamingMessage,
    isStreaming, setStreaming, streamingStatus, setStreamingStatus,
  } = useChatStore();

  const convMessages = messages[id] || [];

  const { data: modelsData } = useQuery({
    queryKey: ['models'],
    queryFn: () => api.get('/chat/models').then(r => r.data.models),
    retry: false,
  });

  const { isLoading } = useQuery({
    queryKey: ['messages', id],
    queryFn: async () => {
      const res = await api.get(`/conversations/${id}/messages`);
      const msgs: Message[] = res.data.map((m: any) => ({
        id: m.id,
        role: m.role,
        content: m.content,
        sources: m.metadata?.sources,
        created_at: m.created_at,
      }));
      setMessages(id, msgs);
      return msgs;
    },
    enabled: !!id,
  });

  // Auto-scroll
  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [convMessages.length, convMessages[convMessages.length - 1]?.content?.length]);

  const handleSend = useCallback(async (message: string, useRag: boolean, model: string) => {
    const controller = new AbortController();
    abortRef.current = controller;

    addMessage(id, {
      id: 'user-' + Date.now(),
      role: 'user',
      content: message,
      created_at: new Date().toISOString(),
    });

    setStreaming(true);
    setStreamingStatus('');
    let sources: any[] = [];

    try {
      await streamChat(
        { message, conversation_id: id, model, use_rag: useRag },
        (token) => updateStreamingMessage(id, token),
        (status) => setStreamingStatus(status),
        (s) => { sources = s; },
        () => {
          finalizeStreamingMessage(id);
          // Attach sources to last message
          if (sources.length > 0) {
            useChatStore.setState((state) => {
              const msgs = state.messages[id] || [];
              const last = msgs[msgs.length - 1];
              if (last?.role === 'assistant') {
                return { messages: { ...state.messages, [id]: [...msgs.slice(0, -1), { ...last, sources }] } };
              }
              return state;
            });
          }
        },
        controller.signal
      );
    } catch (err: any) {
      if (err.name !== 'AbortError') toast.error('Failed to send message');
      finalizeStreamingMessage(id);
    } finally {
      setStreaming(false);
      setStreamingStatus('');
    }
  }, [id, addMessage, updateStreamingMessage, finalizeStreamingMessage, setStreaming, setStreamingStatus]);

  const handleRegenerate = useCallback(async () => {
    const token = localStorage.getItem('access_token');
    const controller = new AbortController();
    abortRef.current = controller;
    setStreaming(true);

    try {
      const res = await fetch(
        `${process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000'}/api/v1/chat/regenerate/${id}`,
        { method: 'POST', headers: { Authorization: `Bearer ${token}` }, signal: controller.signal }
      );
      const reader = res.body!.getReader();
      const decoder = new TextDecoder();

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        for (const line of decoder.decode(value).split('\n')) {
          if (line.startsWith('data: ')) {
            try {
              const data = JSON.parse(line.slice(6));
              if (data.type === 'token') updateStreamingMessage(id, data.content);
              if (data.type === 'status') setStreamingStatus(data.message);
              if (data.type === 'done') finalizeStreamingMessage(id);
            } catch {}
          }
        }
      }
    } catch { toast.error('Regeneration failed'); }
    finally { setStreaming(false); setStreamingStatus(''); }
  }, [id, setStreaming, updateStreamingMessage, finalizeStreamingMessage, setStreamingStatus]);

  if (isLoading) {
    return (
      <div className="flex-1 flex items-center justify-center">
        <Loader2 className="w-6 h-6 animate-spin text-muted-foreground" />
      </div>
    );
  }

  return (
    <div className="flex flex-col h-full">
      {/* Messages */}
      <div className="flex-1 overflow-y-auto">
        <div className="max-w-3xl mx-auto py-4 divide-y divide-border/40">
          {convMessages.map((msg, i) => (
            <MessageBubble
              key={msg.id}
              message={msg}
              isLast={i === convMessages.length - 1}
              onRegenerate={msg.role === 'assistant' ? handleRegenerate : undefined}
            />
          ))}
        </div>

        {/* Status banner */}
        <div className="max-w-3xl mx-auto">
          <StatusBanner status={isStreaming ? streamingStatus : ''} />
        </div>
        <div ref={bottomRef} className="h-4" />
      </div>

      <ChatInput
        onSend={handleSend}
        onStop={() => { abortRef.current?.abort(); finalizeStreamingMessage(id); }}
        isStreaming={isStreaming}
        models={modelsData || []}
        selectedModel={selectedModel}
        onModelChange={setSelectedModel}
      />
    </div>
  );
}
