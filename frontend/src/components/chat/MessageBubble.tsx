'use client';
import { useState } from 'react';
import { Copy, Check, RotateCcw, User, Zap, ExternalLink, ChevronDown, ChevronUp } from 'lucide-react';
import { MarkdownRenderer } from './MarkdownRenderer';
import { Message } from '@/store/chatStore';
import { formatDistanceToNow } from 'date-fns';

interface Props {
  message: Message;
  onRegenerate?: () => void;
  isLast?: boolean;
}

function SourcesPanel({ sources }: { sources: { url: string; title: string; domain?: string }[] }) {
  const [open, setOpen] = useState(false);
  if (!sources?.length) return null;

  return (
    <div className="mt-3 border border-border rounded-xl overflow-hidden">
      <button
        onClick={() => setOpen(!open)}
        className="w-full flex items-center justify-between px-3 py-2 text-xs font-medium text-muted-foreground hover:bg-accent transition-colors"
      >
        <span className="flex items-center gap-1.5">
          <ExternalLink className="w-3.5 h-3.5" />
          {sources.length} source{sources.length !== 1 ? 's' : ''}
        </span>
        {open ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
      </button>

      {open && (
        <div className="border-t border-border divide-y divide-border">
          {sources.map((src, i) => (
            <a
              key={i}
              href={src.url}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-start gap-3 px-3 py-2.5 hover:bg-accent transition-colors group"
            >
              {/* Favicon */}
              <img
                src={`https://www.google.com/s2/favicons?domain=${src.domain || src.url}&sz=16`}
                alt=""
                className="w-4 h-4 mt-0.5 flex-shrink-0 rounded"
                onError={(e) => { (e.target as HTMLImageElement).style.display = 'none'; }}
              />
              <div className="min-w-0 flex-1">
                <div className="text-xs font-medium text-foreground group-hover:text-primary truncate leading-snug">
                  [{i + 1}] {src.title || src.domain}
                </div>
                <div className="text-xs text-muted-foreground truncate mt-0.5">
                  {src.domain || src.url}
                </div>
              </div>
              <ExternalLink className="w-3 h-3 text-muted-foreground flex-shrink-0 mt-0.5 opacity-0 group-hover:opacity-100" />
            </a>
          ))}
        </div>
      )}
    </div>
  );
}

export function MessageBubble({ message, onRegenerate, isLast }: Props) {
  const [copied, setCopied] = useState(false);
  const isUser = message.role === 'user';

  const copy = () => {
    navigator.clipboard.writeText(message.content);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className={`group px-4 py-5 ${isUser ? 'flex justify-end' : ''}`}>
      {isUser ? (
        /* ── User bubble ─────────────────────────────── */
        <div className="max-w-[80%]">
          <div className="bg-primary text-primary-foreground rounded-2xl rounded-tr-sm px-4 py-3 text-sm leading-relaxed whitespace-pre-wrap">
            {message.content}
          </div>
          <div className="flex justify-end mt-1">
            <span className="text-xs text-muted-foreground/60">
              {formatDistanceToNow(new Date(message.created_at), { addSuffix: true })}
            </span>
          </div>
        </div>
      ) : (
        /* ── Assistant bubble ────────────────────────── */
        <div className="flex gap-3 max-w-3xl">
          {/* Avatar */}
          <div className="flex-shrink-0 w-8 h-8 rounded-full bg-gradient-to-br from-violet-500 to-blue-500 flex items-center justify-center shadow-sm mt-0.5">
            <Zap className="w-4 h-4 text-white" />
          </div>

          <div className="flex-1 min-w-0">
            {/* Timestamp */}
            <div className="text-xs text-muted-foreground mb-2">
              AI Assistant ·{' '}
              {formatDistanceToNow(new Date(message.created_at), { addSuffix: true })}
            </div>

            {/* Content */}
            <div className="text-foreground">
              <MarkdownRenderer content={message.content} isStreaming={message.isStreaming} />
            </div>

            {/* Sources */}
            {!message.isStreaming && message.sources && message.sources.length > 0 && (
              <SourcesPanel sources={message.sources} />
            )}

            {/* Action bar */}
            {!message.isStreaming && (
              <div className="flex items-center gap-1 mt-3 opacity-0 group-hover:opacity-100 transition-opacity">
                <button
                  onClick={copy}
                  className="flex items-center gap-1.5 px-2.5 py-1.5 text-xs text-muted-foreground hover:text-foreground hover:bg-accent rounded-lg transition-colors"
                >
                  {copied ? <Check className="w-3.5 h-3.5 text-green-500" /> : <Copy className="w-3.5 h-3.5" />}
                  {copied ? 'Copied!' : 'Copy'}
                </button>

                {isLast && onRegenerate && (
                  <button
                    onClick={onRegenerate}
                    className="flex items-center gap-1.5 px-2.5 py-1.5 text-xs text-muted-foreground hover:text-foreground hover:bg-accent rounded-lg transition-colors"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    Regenerate
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
