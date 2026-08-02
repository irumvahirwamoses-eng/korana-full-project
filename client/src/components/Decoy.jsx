import { useEffect, useState } from 'react';
import { X, StickyNote } from 'lucide-react';

const NOTES = [
  ['Database normalization', 'ERD: student, exam, result tables. 1:N between exam and result.'],
  ['CRUD operations', 'Create, Read, Update, Delete on each entity. Form validation on the client side.'],
  ['Authentication flow', 'Login page checks username + password against the users table. Session lasts 1 hour.'],
  ['Report generation', 'Join tables to produce a summary report grouped by date. Export to PDF.'],
  ['Error handling', 'Try/catch around database calls. Show friendly messages to the user.'],
  ['Testing checklist', 'Insert a record, edit it, delete it. Confirm data persists after restart.'],
];

const DULL = [
  'Remember to back up the database file before presenting.',
  'Demo data must be meaningful - use real student names.',
  'Check the UI on a smaller window before the supervisor arrives.',
];

export default function Decoy({ active, onExit }) {
  const [dull, setDull] = useState('');

  useEffect(() => {
    if (active) {
      document.documentElement.classList.remove('dark');
      const prev = localStorage.getItem('korana.dark');
      const t = setTimeout(() => {
        if (prev === '1') document.documentElement.classList.add('dark');
      }, 4000);
      setDull(DULL[Math.floor(Math.random() * DULL.length)]);
      return () => clearTimeout(t);
    }
  }, [active]);

  if (!active) return null;

  return (
    <div className="fixed inset-0 z-[90] bg-[#f8f6f2] text-[#333]">
      <div className="mx-auto flex h-full max-w-3xl flex-col px-6 py-6">
        <div className="mb-4 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <StickyNote className="h-5 w-5 text-[#888]" />
            <span className="text-sm font-medium">Notes — Revision</span>
          </div>
          <button onClick={onExit} className="rounded p-1.5 text-[#888] hover:bg-black/5" title="Exit (Ctrl+H)">
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 space-y-3 overflow-y-auto rounded-xl bg-white p-6 shadow-sm ring-1 ring-black/5">
          {NOTES.map(([title, body], i) => (
            <div key={i}>
              <p className="text-sm font-semibold">{title}</p>
              <p className="text-sm leading-relaxed text-[#555]">{body}</p>
            </div>
          ))}
        </div>

        <p className="mt-4 text-xs italic text-[#999]">{dull}</p>
      </div>
    </div>
  );
}
