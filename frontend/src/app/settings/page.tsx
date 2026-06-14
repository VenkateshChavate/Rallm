'use client';
import { useTheme } from 'next-themes';
import { useAuthStore } from '@/store/authStore';
import { Moon, Sun, Monitor, ArrowLeft } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect } from 'react';

export default function SettingsPage() {
  const { theme, setTheme } = useTheme();
  const { isAuthenticated } = useAuthStore();
  const router = useRouter();

  useEffect(() => {
    if (!isAuthenticated) router.push('/login');
  }, [isAuthenticated, router]);

  const themes = [
    { id: 'light', label: 'Light', icon: Sun },
    { id: 'dark', label: 'Dark', icon: Moon },
    { id: 'system', label: 'System', icon: Monitor },
  ];

  return (
    <div className="min-h-screen bg-background">
      <div className="max-w-2xl mx-auto px-4 py-8">
        <div className="flex items-center gap-3 mb-8">
          <Link href="/chat" className="p-2 hover:bg-accent rounded-lg text-muted-foreground">
            <ArrowLeft className="w-5 h-5" />
          </Link>
          <h1 className="text-2xl font-bold text-foreground">Settings</h1>
        </div>

        <div className="space-y-6">
          {/* Theme */}
          <div className="bg-card border border-border rounded-xl p-6">
            <h2 className="text-lg font-semibold text-foreground mb-4">Appearance</h2>
            <div className="grid grid-cols-3 gap-3">
              {themes.map(({ id, label, icon: Icon }) => (
                <button
                  key={id}
                  onClick={() => setTheme(id)}
                  className={`flex flex-col items-center gap-2 p-4 rounded-lg border transition-all ${
                    theme === id
                      ? 'border-primary bg-primary/10 text-primary'
                      : 'border-border hover:bg-accent text-muted-foreground hover:text-foreground'
                  }`}
                >
                  <Icon className="w-5 h-5" />
                  <span className="text-sm font-medium">{label}</span>
                </button>
              ))}
            </div>
          </div>

          {/* About */}
          <div className="bg-card border border-border rounded-xl p-6">
            <h2 className="text-lg font-semibold text-foreground mb-2">About</h2>
            <p className="text-sm text-muted-foreground">
              AI Chat Application v1.0.0 — Powered by RAG pipeline with Ollama, Qdrant, and SearXNG.
            </p>
            <div className="mt-4 grid grid-cols-2 gap-2 text-xs text-muted-foreground">
              <div className="bg-background p-3 rounded-lg">
                <div className="font-medium text-foreground mb-1">LLM</div>
                Ollama (Qwen 2.5, Llama 3.1)
              </div>
              <div className="bg-background p-3 rounded-lg">
                <div className="font-medium text-foreground mb-1">Vector DB</div>
                Qdrant
              </div>
              <div className="bg-background p-3 rounded-lg">
                <div className="font-medium text-foreground mb-1">Search</div>
                SearXNG
              </div>
              <div className="bg-background p-3 rounded-lg">
                <div className="font-medium text-foreground mb-1">Database</div>
                MongoDB Atlas
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
