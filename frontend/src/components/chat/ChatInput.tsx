'use client';
import { useState, useRef, useEffect } from 'react';
import { Send, Square, Globe } from 'lucide-react';

interface Props {
  onSend: (message: string, useRag: boolean, model: string) => void;
  onStop: () => void;
  isStreaming: boolean;
  models: string[];
  selectedModel: string;
  onModelChange: (model: string) => void;
}

export function ChatInput({ onSend, onStop, isStreaming, models, selectedModel, onModelChange }: Props) {
  const [input, setInput] = useState('');
  const [useRag, setUseRag] = useState(true);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (textareaRef.current) {
      textareaRef.current.style.height = 'auto';
      textareaRef.current.style.height = Math.min(textareaRef.current.scrollHeight, 200) + 'px';
    }
  }, [input]);

  const handleSend = () => {
    if (!input.trim() || isStreaming) return;
    onSend(input.trim(), useRag, selectedModel);
    setInput('');
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  return (
    <div className="border-t border-border bg-background p-4">
      <div className="max-w-3xl mx-auto">
        {/* Input box */}
        <div className="relative flex items-end gap-2 bg-card border border-border rounded-2xl shadow-sm focus-within:ring-2 focus-within:ring-primary/30 focus-within:border-primary/50 transition-all">
          <textarea
            ref={textareaRef}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Plant a Possibility ...."
            disabled={isStreaming}
            className="flex-1 resize-none bg-transparent px-4 py-3.5 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none disabled:opacity-50 min-h-[52px] max-h-[200px]"
          />
          <div className="flex items-center gap-1 px-3 pb-3">
            {isStreaming ? (
              <button
                onClick={onStop}
                className="p-2 bg-red-500 text-white rounded-xl hover:bg-red-600 transition-colors"
                title="Stop generation"
              >
                <Square className="w-4 h-4" />
              </button>
            ) : (
              <button
                onClick={handleSend}
                disabled={!input.trim()}
                className="p-2 bg-primary text-primary-foreground rounded-xl hover:bg-primary/90 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
              >
                <Send className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>

        {/* Toolbar */}
        <div className="flex items-center gap-3 mt-2 px-1">
          {/* RAG toggle */}
          <button
            onClick={() => setUseRag(!useRag)}
            className={`flex items-center gap-1.5 text-xs px-2.5 py-1.5 rounded-lg transition-colors ${
              useRag
                ? 'bg-primary/10 text-primary'
                : 'text-muted-foreground hover:bg-accent'
            }`}
          >
            <Globe className="w-3.5 h-3.5" />
            Web search {useRag ? 'on' : 'off'}
          </button>

         
          <span className="ml-auto text-xs text-muted-foreground">
            {input.length > 0 && `${input.length} chars`}
          </span>
        </div>
      </div>
    </div>
  );
}
