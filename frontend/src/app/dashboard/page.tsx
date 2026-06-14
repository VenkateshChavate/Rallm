'use client';
import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { formatDistanceToNow } from 'date-fns';
import {
  MessageSquare, Plus, TrendingUp, Clock, Zap,
  ArrowRight, BookOpen, Globe, Code, Lightbulb
} from 'lucide-react';
import { api } from '@/lib/api';
import { useAuthStore } from '@/store/authStore';
import { useChatStore } from '@/store/chatStore';
import { Card, CardBody, Spinner } from '@/components/ui/index';
import { Avatar } from '@/components/ui/index';

const QUICK_STARTS = [
  { icon: Globe,      label: 'Latest news',   prompt: 'What are the top news stories today?' },
  { icon: Code,       label: 'Write code',    prompt: 'Write a Python function to fetch data from a REST API' },
  { icon: BookOpen,   label: 'Explain',       prompt: 'Explain how large language models work in simple terms' },
  { icon: Lightbulb,  label: 'Brainstorm',    prompt: 'Give me 10 creative business ideas for 2025' },
];

export default function DashboardPage() {
  const router = useRouter();
  const { user, isAuthenticated } = useAuthStore();
  const { setConversations } = useChatStore();

  useEffect(() => {
    if (!isAuthenticated) router.push('/login');
  }, [isAuthenticated, router]);

  const { data: conversations = [], isLoading } = useQuery({
    queryKey: ['conversations'],
    queryFn: async () => {
      const res = await api.get('/conversations', { params: { limit: 5 } });
      setConversations(res.data);
      return res.data;
    },
    enabled: isAuthenticated,
  });

  if (!isAuthenticated) return null;

  const totalMessages = conversations.reduce((acc: number, c: any) => acc + (c.message_count || 0), 0);

  return (
    <div className="min-h-screen bg-background">
      <div className="max-w-4xl mx-auto px-4 py-10">

        {/* Header */}
        <div className="flex items-center gap-4 mb-10">
          <Avatar fallback={user?.username} size="lg" />
          <div>
            <h1 className="text-2xl font-bold text-foreground">
              Good {getGreeting()}, {user?.full_name?.split(' ')[0] || user?.username}!
            </h1>
            <p className="text-muted-foreground text-sm mt-0.5">
              What would you like to explore today?
            </p>
          </div>
        </div>

        {/* Stats */}
        <div className="grid grid-cols-3 gap-4 mb-8">
          {[
            { label: 'Conversations', value: conversations.length, icon: MessageSquare },
            { label: 'Total Messages', value: totalMessages, icon: TrendingUp },
            { label: 'Active Today', value: conversations.filter((c: any) => {
              const d = new Date(c.updated_at);
              return d.toDateString() === new Date().toDateString();
            }).length, icon: Zap },
          ].map(({ label, value, icon: Icon }) => (
            <Card key={label}>
              <CardBody className="flex items-center gap-3 py-4">
                <div className="w-10 h-10 rounded-xl bg-primary/10 flex items-center justify-center flex-shrink-0">
                  <Icon className="w-5 h-5 text-primary" />
                </div>
                <div>
                  <div className="text-2xl font-bold text-foreground">{value}</div>
                  <div className="text-xs text-muted-foreground">{label}</div>
                </div>
              </CardBody>
            </Card>
          ))}
        </div>

        {/* Quick start */}
        <div className="mb-8">
          <h2 className="text-sm font-semibold text-muted-foreground uppercase tracking-wider mb-3">
            Quick Start
          </h2>
          <div className="grid grid-cols-2 gap-3">
            {QUICK_STARTS.map(({ icon: Icon, label, prompt }) => (
              <Link
                key={label}
                href={`/chat?q=${encodeURIComponent(prompt)}`}
                className="flex items-center gap-3 p-4 bg-card border border-border rounded-xl hover:border-primary/40 hover:bg-accent transition-all group"
              >
                <Icon className="w-5 h-5 text-primary flex-shrink-0" />
                <div className="flex-1 min-w-0">
                  <div className="text-sm font-medium text-foreground">{label}</div>
                  <div className="text-xs text-muted-foreground truncate mt-0.5">{prompt}</div>
                </div>
                <ArrowRight className="w-4 h-4 text-muted-foreground opacity-0 group-hover:opacity-100 flex-shrink-0 transition-opacity" />
              </Link>
            ))}
          </div>
        </div>

        {/* Recent conversations */}
        <div>
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-sm font-semibold text-muted-foreground uppercase tracking-wider">
              Recent Conversations
            </h2>
            <Link href="/chat" className="text-xs text-primary hover:underline flex items-center gap-1">
              <Plus className="w-3 h-3" /> New chat
            </Link>
          </div>

          {isLoading ? (
            <div className="flex justify-center py-8"><Spinner /></div>
          ) : conversations.length === 0 ? (
            <Card>
              <CardBody className="text-center py-10">
                <MessageSquare className="w-10 h-10 text-muted-foreground/30 mx-auto mb-3" />
                <p className="text-sm text-muted-foreground">No conversations yet</p>
                <Link href="/chat" className="mt-3 inline-flex items-center gap-1.5 text-sm text-primary hover:underline">
                  <Plus className="w-3.5 h-3.5" /> Start your first chat
                </Link>
              </CardBody>
            </Card>
          ) : (
            <div className="space-y-2">
              {conversations.map((conv: any) => (
                <Link
                  key={conv.id}
                  href={`/chat/${conv.id}`}
                  className="flex items-center gap-3 p-4 bg-card border border-border rounded-xl hover:border-primary/30 hover:bg-accent transition-all group"
                >
                  <div className="w-9 h-9 rounded-lg bg-primary/10 flex items-center justify-center flex-shrink-0">
                    <MessageSquare className="w-4 h-4 text-primary" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="text-sm font-medium text-foreground truncate">{conv.title}</div>
                    <div className="text-xs text-muted-foreground flex items-center gap-2 mt-0.5">
                      <Clock className="w-3 h-3" />
                      {formatDistanceToNow(new Date(conv.updated_at), { addSuffix: true })}
                      <span>·</span>
                      <span>{conv.message_count} messages</span>
                    </div>
                  </div>
                  <ArrowRight className="w-4 h-4 text-muted-foreground opacity-0 group-hover:opacity-100 flex-shrink-0 transition-opacity" />
                </Link>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function getGreeting() {
  const h = new Date().getHours();
  if (h < 12) return 'morning';
  if (h < 17) return 'afternoon';
  return 'evening';
}
