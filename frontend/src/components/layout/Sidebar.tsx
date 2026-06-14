'use client';
import { useEffect, useState, useCallback } from 'react';
import { useRouter, useParams } from 'next/navigation';
import Link from 'next/link';
import { formatDistanceToNow } from 'date-fns';
import toast from 'react-hot-toast';
import {
  Plus, Search, MessageSquare, Trash2, Edit3,
  Zap, Settings, LogOut, User, X, LayoutDashboard,
  Archive, MoreHorizontal
} from 'lucide-react';
import { api } from '@/lib/api';
import { useChatStore } from '@/store/chatStore';
import { useAuthStore } from '@/store/authStore';
import { SearchModal } from '@/components/chat/SearchModal';
import { Avatar } from '@/components/ui/index';

export function Sidebar({ onClose }: { onClose?: () => void }) {
  const router = useRouter();
  const params = useParams();
  const currentId = params?.id as string | undefined;
  const { user, logout } = useAuthStore();
  const {
    conversations, setConversations, removeConversation,
    updateConversation, searchQuery, setSearchQuery
  } = useChatStore();

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState<string | null>(null);

  useEffect(() => { loadConversations(); }, []);

  // Keyboard shortcut: Ctrl+K to open search
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key === 'k') { e.preventDefault(); setSearchOpen(true); }
    };
    document.addEventListener('keydown', handler);
    return () => document.removeEventListener('keydown', handler);
  }, []);

  const loadConversations = async () => {
    try {
      const res = await api.get('/conversations', { params: { limit: 50 } });
      setConversations(res.data);
    } catch {}
  };

  const newChat = () => { router.push('/chat'); onClose?.(); };

  const deleteConv = async (id: string, e: React.MouseEvent) => {
    e.stopPropagation(); e.preventDefault();
    try {
      await api.delete(`/conversations/${id}`);
      removeConversation(id);
      if (currentId === id) router.push('/chat');
      toast.success('Deleted');
    } catch { toast.error('Failed to delete'); }
    setMenuOpen(null);
  };

  const archiveConv = async (id: string, e: React.MouseEvent) => {
    e.stopPropagation(); e.preventDefault();
    try {
      await api.put(`/conversations/${id}`, { is_archived: true });
      removeConversation(id);
      toast.success('Archived');
    } catch { toast.error('Failed to archive'); }
    setMenuOpen(null);
  };

  const startEdit = (id: string, title: string, e: React.MouseEvent) => {
    e.stopPropagation(); e.preventDefault();
    setEditingId(id); setEditTitle(title); setMenuOpen(null);
  };

  const saveEdit = async (id: string) => {
    if (!editTitle.trim()) { setEditingId(null); return; }
    try {
      await api.put(`/conversations/${id}`, { title: editTitle });
      updateConversation(id, { title: editTitle });
    } catch { toast.error('Failed to rename'); }
    setEditingId(null);
  };

  const handleLogout = () => { logout(); router.push('/login'); };

  const filtered = conversations.filter(c =>
    !c.is_archived &&
    c.title.toLowerCase().includes(searchQuery.toLowerCase())
  );

  // Group by date
  const today = new Date().toDateString();
  const yesterday = new Date(Date.now() - 86400000).toDateString();
  const groups: Record<string, typeof filtered> = {};
  filtered.forEach(c => {
    const d = new Date(c.updated_at).toDateString();
    const label = d === today ? 'Today' : d === yesterday ? 'Yesterday' : 'Earlier';
    groups[label] = [...(groups[label] || []), c];
  });

  return (
    <>
      <SearchModal open={searchOpen} onClose={() => setSearchOpen(false)} />

      <div className="flex flex-col h-full bg-card border-r border-border w-72">
        {/* Header */}
        <div className="flex items-center gap-2 px-4 py-4 border-b border-border">
          <div className="w-7 h-7 rounded-lg bg-primary flex items-center justify-center flex-shrink-0">
            <Zap className="w-4 h-4 text-primary-foreground" />
          </div>
          <span className="font-semibold text-foreground flex-1 text-sm">AI Chat</span>
          {onClose && (
            <button onClick={onClose} className="p-1.5 hover:bg-accent rounded-md text-muted-foreground">
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        {/* Actions */}
        <div className="p-3 space-y-1.5">
          <button
            onClick={newChat}
            className="w-full flex items-center gap-2 px-3 py-2.5 bg-primary text-primary-foreground rounded-lg hover:bg-primary/90 transition-colors text-sm font-medium"
          >
            <Plus className="w-4 h-4" />
            New conversation
          </button>
          <button
            onClick={() => setSearchOpen(true)}
            className="w-full flex items-center gap-2 px-3 py-2 text-muted-foreground hover:text-foreground hover:bg-accent rounded-lg transition-colors text-sm"
          >
            <Search className="w-4 h-4" />
            <span className="flex-1 text-left">Search chats</span>
            <kbd className="hidden sm:inline text-xs bg-muted border border-border px-1.5 py-0.5 rounded font-mono">⌘K</kbd>
          </button>
        </div>

        {/* Conversations */}
        <div className="flex-1 overflow-y-auto px-2 pb-2">
          {filtered.length === 0 ? (
            <div className="text-center py-10 text-muted-foreground text-sm px-4">
              <MessageSquare className="w-8 h-8 mx-auto mb-2 opacity-30" />
              <p>{searchQuery ? 'No matches found' : 'No conversations yet'}</p>
            </div>
          ) : (
            Object.entries(groups).map(([label, convs]) => (
              <div key={label} className="mb-2">
                <div className="px-3 py-1.5 text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                  {label}
                </div>
                {convs.map((conv) => (
                  <div key={conv.id} className="relative group">
                    <Link
                      href={`/chat/${conv.id}`}
                      onClick={() => onClose?.()}
                      className={`flex items-center gap-2.5 px-3 py-2.5 rounded-lg transition-colors text-sm ${
                        currentId === conv.id ? 'bg-accent text-foreground' : 'text-muted-foreground hover:bg-accent/60 hover:text-foreground'
                      }`}
                    >
                      <MessageSquare className="w-3.5 h-3.5 flex-shrink-0" />
                      {editingId === conv.id ? (
                        <input
                          value={editTitle}
                          onChange={(e) => setEditTitle(e.target.value)}
                          onBlur={() => saveEdit(conv.id)}
                          onKeyDown={(e) => { if (e.key === 'Enter') saveEdit(conv.id); if (e.key === 'Escape') setEditingId(null); }}
                          className="flex-1 bg-background border border-primary rounded px-1.5 py-0.5 text-sm text-foreground focus:outline-none"
                          autoFocus
                          onClick={(e) => e.preventDefault()}
                        />
                      ) : (
                        <span className="flex-1 truncate">{conv.title}</span>
                      )}

                      {/* Action menu button */}
                      <button
                        onClick={(e) => { e.preventDefault(); e.stopPropagation(); setMenuOpen(menuOpen === conv.id ? null : conv.id); }}
                        className="opacity-0 group-hover:opacity-100 p-0.5 hover:bg-background rounded transition-opacity flex-shrink-0"
                      >
                        <MoreHorizontal className="w-3.5 h-3.5" />
                      </button>
                    </Link>

                    {/* Dropdown menu */}
                    {menuOpen === conv.id && (
                      <div className="absolute right-2 top-8 z-10 bg-card border border-border rounded-lg shadow-lg py-1 min-w-[130px]">
                        <button onClick={(e) => startEdit(conv.id, conv.title, e)} className="w-full flex items-center gap-2 px-3 py-1.5 text-xs text-foreground hover:bg-accent transition-colors">
                          <Edit3 className="w-3 h-3" /> Rename
                        </button>
                        <button onClick={(e) => archiveConv(conv.id, e)} className="w-full flex items-center gap-2 px-3 py-1.5 text-xs text-foreground hover:bg-accent transition-colors">
                          <Archive className="w-3 h-3" /> Archive
                        </button>
                        <hr className="border-border my-1" />
                        <button onClick={(e) => deleteConv(conv.id, e)} className="w-full flex items-center gap-2 px-3 py-1.5 text-xs text-red-500 hover:bg-red-500/10 transition-colors">
                          <Trash2 className="w-3 h-3" /> Delete
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            ))
          )}
        </div>

        {/* Footer nav */}
        <div className="border-t border-border p-3 space-y-0.5">
          <Link href="/dashboard" className="flex items-center gap-2.5 px-3 py-2 rounded-lg hover:bg-accent text-sm text-muted-foreground hover:text-foreground transition-colors">
            <LayoutDashboard className="w-4 h-4" /> Dashboard
          </Link>
          <Link href="/settings" className="flex items-center gap-2.5 px-3 py-2 rounded-lg hover:bg-accent text-sm text-muted-foreground hover:text-foreground transition-colors">
            <Settings className="w-4 h-4" /> Settings
          </Link>
          <Link href="/profile" className="flex items-center gap-2.5 px-3 py-2 rounded-lg hover:bg-accent text-sm text-muted-foreground hover:text-foreground transition-colors">
            <Avatar fallback={user?.username} size="sm" className="w-4 h-4 text-[9px]" />
            <span className="truncate">{user?.full_name || user?.username}</span>
          </Link>
          <button onClick={handleLogout} className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg hover:bg-accent text-sm text-muted-foreground hover:text-red-500 transition-colors">
            <LogOut className="w-4 h-4" /> Sign out
          </button>
        </div>
      </div>
    </>
  );
}
