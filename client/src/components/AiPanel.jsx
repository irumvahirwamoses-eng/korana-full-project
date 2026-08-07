import { useEffect, useRef, useState } from 'react';
import { Bot, Send, Paperclip, FolderUp, X, Loader2, User } from 'lucide-react';
import { api } from '../lib/api';
import { Button, cn } from './ui';

const MAX_TOTAL_CHARS = 20000;

function readText(file) {
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => resolve('');
    reader.readAsText(file);
  });
}

export default function AiPanel({ open, onClose, initialCode }) {
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState('');
  const [files, setFiles] = useState([]);
  const [busy, setBusy] = useState(false);
  const endRef = useRef(null);
  const fileInputRef = useRef(null);
  const folderInputRef = useRef(null);

  useEffect(() => {
    if (open && initialCode) {
      setMessages([{ role: 'user', content: `Here is some code from the room chat — please review it and explain any issues:\n\n\`\`\`\n${initialCode}\n\`\`\`` }]);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, busy]);

  const addFiles = async (list) => {
    const arr = Array.from(list || []);
    const chunks = [];
    for (const f of arr) {
      const text = await readText(f);
      if (!text) continue;
      chunks.push(`### File: ${f.name}\n${text}`);
    }
    if (chunks.length === 0) return;
    setFiles((prev) => [...prev, ...chunks]);
  };

  const send = async () => {
    const content = input.trim();
    if ((!content && files.length === 0) || busy) return;

    const body = [];
    if (files.length > 0) {
      body.push(`The student attached project files. Please analyze them and answer their question:\n\n${files.join('\n\n').slice(0, MAX_TOTAL_CHARS)}`);
    }
    if (content) body.push(content);

    const userMsg = body.join('\n\n');
    setMessages((prev) => [...prev, { role: 'user', content: userMsg }]);
    setInput('');
    setFiles([]);
    setBusy(true);

    try {
      const history = messages.map((m) => ({ role: m.role, content: m.content }));
      const res = await api.post('/ai/chat', { messages: [...history, { role: 'user', content: userMsg }] });
      setMessages((prev) => [...prev, { role: 'assistant', content: res.reply }]);
    } catch (e) {
      setMessages((prev) => [...prev, { role: 'assistant', content: `⚠️ ${e.message}` }]);
    } finally {
      setBusy(false);
    }
  };

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-[75] flex justify-end bg-ink/40 backdrop-blur-[1px]" onClick={onClose}>
      <div
        className="flex h-full w-full max-w-md flex-col bg-surface shadow-lift"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-3 border-b px-4 py-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-accent-soft text-accent">
            <Bot className="h-5 w-5" />
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold text-ink">Korana AI</p>
            <p className="text-[11px] text-muted">Ask about code or project files</p>
          </div>
          <button onClick={onClose} className="rounded-md p-1.5 text-muted hover:bg-surface-2 hover:text-ink">
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 space-y-3 overflow-y-auto px-4 py-4">
          {messages.length === 0 && (
            <div className="flex flex-col items-center gap-3 py-10 text-center">
              <Bot className="h-10 w-10 text-muted/40" />
              <p className="max-w-xs text-sm text-muted">
                Paste a question, attach project files, or use the "Ask AI" button on any code message in the chat.
              </p>
            </div>
          )}

          {messages.map((m, i) => (
            <div key={i} className={cn('flex gap-2.5', m.role === 'user' ? 'flex-row-reverse' : '')}>
              <div
                className={cn(
                  'flex h-7 w-7 shrink-0 items-center justify-center rounded-full',
                  m.role === 'user' ? 'bg-accent text-accent-contrast' : 'bg-surface-2 text-accent'
                )}
              >
                {m.role === 'user' ? <User className="h-4 w-4" /> : <Bot className="h-4 w-4" />}
              </div>
              <div
                className={cn(
                  'max-w-[85%] whitespace-pre-wrap rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed',
                  m.role === 'user'
                    ? 'rounded-tr-sm bg-accent text-accent-contrast'
                    : 'rounded-tl-sm border bg-surface-2 text-ink shadow-soft'
                )}
              >
                {m.content}
              </div>
            </div>
          ))}

          {busy && (
            <div className="flex items-center gap-2 px-1 text-xs text-muted">
              <Loader2 className="h-4 w-4 animate-spin" /> Korana AI is thinking…
            </div>
          )}
          <div ref={endRef} />
        </div>

        {files.length > 0 && (
          <div className="border-t px-4 py-2">
            <p className="text-[11px] text-muted">Attached: {files.length} text file{files.length > 1 ? 's' : ''}</p>
          </div>
        )}

        <div className="border-t p-3">
          <textarea
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') send();
            }}
            rows={2}
            placeholder="Ask about code, errors, or your project…"
            className="w-full resize-none rounded-lg border border-border-strong bg-surface-2 p-3 text-sm text-ink placeholder:text-muted/70 focus:border-accent focus:outline-none"
          />
          <div className="mt-2 flex items-center gap-2">
            <button
              onClick={() => fileInputRef.current?.click()}
              title="Attach text files"
              className="rounded-lg p-2 text-muted hover:bg-surface-2 hover:text-ink"
            >
              <Paperclip className="h-5 w-5" />
            </button>
            <button
              onClick={() => folderInputRef.current?.click()}
              title="Attach a project folder"
              className="rounded-lg p-2 text-muted hover:bg-surface-2 hover:text-ink"
            >
              <FolderUp className="h-5 w-5" />
            </button>
            <input
              ref={fileInputRef}
              type="file"
              multiple
              accept=".txt,.js,.jsx,.ts,.tsx,.py,.php,.html,.css,.sql,.json,.xml,.java,.c,.cpp,.cs,.rb,.go,.md"
              className="hidden"
              onChange={(e) => {
                addFiles(e.target.files);
                e.target.value = '';
              }}
            />
            <input
              ref={folderInputRef}
              type="file"
              webkitdirectory=""
              multiple
              className="hidden"
              onChange={(e) => {
                addFiles(e.target.files);
                e.target.value = '';
              }}
            />
            <div className="flex-1" />
            <Button onClick={send} disabled={(!input.trim() && files.length === 0) || busy} size="sm">
              {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />} Ask
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
