'use client';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { Prism as SyntaxHighlighter } from 'react-syntax-highlighter';
import { oneDark } from 'react-syntax-highlighter/dist/esm/styles/prism';
import { useState } from 'react';
import { Copy, Check } from 'lucide-react';

interface Props {
  content: string;
  isStreaming?: boolean;
}

function CodeBlock({ language, code }: { language: string; code: string }) {
  const [copied, setCopied] = useState(false);
  const copy = () => {
    navigator.clipboard.writeText(code);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };
  return (
    <div className="relative my-4 rounded-xl overflow-hidden border border-border/50">
      <div className="flex items-center justify-between bg-zinc-900 px-4 py-2 text-xs text-zinc-400">
        <span className="font-mono">{language || 'text'}</span>
        <button onClick={copy} className="flex items-center gap-1.5 hover:text-white transition-colors px-2 py-1 rounded hover:bg-white/10">
          {copied ? <Check className="w-3.5 h-3.5 text-green-400" /> : <Copy className="w-3.5 h-3.5" />}
          {copied ? 'Copied!' : 'Copy code'}
        </button>
      </div>
      <SyntaxHighlighter
        language={language}
        style={oneDark}
        customStyle={{ margin: 0, borderRadius: 0, fontSize: '0.84rem', lineHeight: '1.6' }}
        showLineNumbers={code.split('\n').length > 5}
        PreTag="div"
      >
        {code}
      </SyntaxHighlighter>
    </div>
  );
}

// Render [1], [2] etc. as styled superscript citation badges
function renderCitations(text: string) {
  const parts = text.split(/(\[\d+\])/g);
  return parts.map((part, i) => {
    const match = part.match(/^\[(\d+)\]$/);
    if (match) {
      return (
        <sup
          key={i}
          className="inline-flex items-center justify-center min-w-[1.1rem] h-4 text-[0.65rem] font-semibold bg-primary/15 text-primary rounded px-1 mx-0.5 cursor-default hover:bg-primary/30 transition-colors"
          title={`Source ${match[1]}`}
        >
          {match[1]}
        </sup>
      );
    }
    return part;
  });
}

export function MarkdownRenderer({ content, isStreaming }: Props) {
  return (
    <div className={`markdown-body text-[0.925rem] leading-[1.75] ${isStreaming ? 'streaming-cursor' : ''}`}>
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        components={{
          // Code blocks
          code({ node, className, children, ...props }: any) {
            const match = /language-(\w+)/.exec(className || '');
            const code = String(children).replace(/\n$/, '');
            if (match && code.includes('\n')) {
              return <CodeBlock language={match[1]} code={code} />;
            }
            return (
              <code
                className="bg-muted/70 border border-border/40 text-primary px-1.5 py-0.5 rounded text-[0.82rem] font-mono"
                {...props}
              >
                {children}
              </code>
            );
          },
          // Paragraphs — render citation badges
          p({ children, ...props }: any) {
            const processNode = (node: any): any => {
              if (typeof node === 'string') {
                const hasCitation = /\[\d+\]/.test(node);
                if (hasCitation) return renderCitations(node);
                return node;
              }
              if (Array.isArray(node)) return node.map(processNode);
              return node;
            };
            return <p {...props}>{processNode(children)}</p>;
          },
          // Tables
          table({ children }: any) {
            return (
              <div className="overflow-x-auto my-4">
                <table className="min-w-full border-collapse text-sm">{children}</table>
              </div>
            );
          },
          th({ children }: any) {
            return (
              <th className="border border-border bg-muted px-4 py-2 text-left font-semibold text-foreground">
                {children}
              </th>
            );
          },
          td({ children }: any) {
            return <td className="border border-border px-4 py-2 text-foreground">{children}</td>;
          },
          // Blockquotes
          blockquote({ children }: any) {
            return (
              <blockquote className="border-l-4 border-primary/50 pl-4 my-3 text-muted-foreground italic bg-primary/5 py-2 rounded-r-lg">
                {children}
              </blockquote>
            );
          },
          // Links — open in new tab
          a({ href, children }: any) {
            return (
              <a href={href} target="_blank" rel="noopener noreferrer" className="text-primary underline underline-offset-2 hover:opacity-80">
                {children}
              </a>
            );
          },
          // Headings
          h1: ({ children }: any) => <h1 className="text-xl font-bold mt-5 mb-2 text-foreground">{children}</h1>,
          h2: ({ children }: any) => <h2 className="text-lg font-semibold mt-4 mb-2 text-foreground border-b border-border pb-1">{children}</h2>,
          h3: ({ children }: any) => <h3 className="text-base font-semibold mt-3 mb-1 text-foreground">{children}</h3>,
          // Lists
          ul: ({ children }: any) => <ul className="my-2 space-y-1 pl-5 list-disc marker:text-primary/60">{children}</ul>,
          ol: ({ children }: any) => <ol className="my-2 space-y-1 pl-5 list-decimal marker:text-primary/60">{children}</ol>,
          li: ({ children }: any) => <li className="text-foreground leading-relaxed">{children}</li>,
          // Horizontal rule
          hr: () => <hr className="my-4 border-border" />,
          // Strong
          strong: ({ children }: any) => <strong className="font-semibold text-foreground">{children}</strong>,
        }}
      >
        {content}
      </ReactMarkdown>
    </div>
  );
}
