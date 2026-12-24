import { useEffect, useMemo, useRef, useState } from 'react';
import { GLOSSARY_ENTRIES } from '../data/glossary';

interface GlossaryModalProps {
  open: boolean;
  onClose: () => void;
}

export function GlossaryModal({ open, onClose }: GlossaryModalProps) {
  const [query, setQuery] = useState('');
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!open) return;
    setQuery('');
    const t = window.setTimeout(() => inputRef.current?.focus(), 20);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.clearTimeout(t);
      window.removeEventListener('keydown', onKey);
    };
  }, [open, onClose]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return GLOSSARY_ENTRIES;
    return GLOSSARY_ENTRIES.filter(
      (e) =>
        e.term.toLowerCase().includes(q) ||
        e.shortTitle.toLowerCase().includes(q) ||
        e.category.toLowerCase().includes(q) ||
        e.definition.toLowerCase().includes(q) ||
        (e.example?.toLowerCase().includes(q) ?? false),
    );
  }, [query]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="glossary-modal-title"
      onClick={onClose}
    >
      <div
        className="flex max-h-[85vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-3 border-b border-slate-200 px-5 py-4">
          <div>
            <h2 id="glossary-modal-title" className="text-base font-bold text-slate-900">
              Glossaire du simulateur (France 2026)
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              {GLOSSARY_ENTRIES.length} notions clés expliquées simplement. Survolez ou cliquez sur
              les termes soulignés en pointillés dans l’application.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-600 hover:bg-slate-50 hover:text-slate-900"
          >
            Fermer
          </button>
        </div>

        <div className="border-b border-slate-100 bg-slate-50/70 px-5 py-3">
          <input
            ref={inputRef}
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Rechercher un terme (ex. RGDU, TMER, falaise, surcotisation, IS...)"
            className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-800 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none"
          />
        </div>

        <div className="flex-1 divide-y divide-slate-100 overflow-y-auto px-5 py-2">
          {filtered.length === 0 ? (
            <p className="py-10 text-center text-xs text-slate-500">
              Aucun terme ne correspond à « {query} ».
            </p>
          ) : (
            filtered.map((entry) => (
              <div key={entry.id} className="py-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-xs font-bold text-slate-900">{entry.term}</h3>
                  <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10.5px] font-medium text-slate-600">
                    {entry.category}
                  </span>
                </div>
                <p className="mt-1 text-xs leading-relaxed text-slate-600">{entry.definition}</p>
                {entry.example && (
                  <p className="mt-1.5 rounded-md bg-slate-50 px-2.5 py-1.5 text-[11px] text-slate-600">
                    <span className="font-semibold text-slate-800">Exemple : </span>
                    {entry.example}
                  </p>
                )}
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
