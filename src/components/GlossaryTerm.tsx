import { useCallback, useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { GLOSSARY_MAP, type GlossaryId } from '../data/glossary';

interface GlossaryTermProps {
  id: GlossaryId;
  children?: ReactNode;
  className?: string;
}

interface TooltipPos {
  top: number;
  left: number;
  placement: 'top' | 'bottom';
}

const TOOLTIP_MAX_WIDTH = 300;
const EDGE_MARGIN = 12;

export function GlossaryTerm({ id, children, className = '' }: GlossaryTermProps) {
  const entry = GLOSSARY_MAP[id];
  const tooltipId = useId();
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const [open, setOpen] = useState(false);
  const [pinned, setPinned] = useState(false);
  const [pos, setPos] = useState<TooltipPos | null>(null);

  const updatePosition = useCallback(() => {
    if (!triggerRef.current || typeof window === 'undefined') return;
    const rect = triggerRef.current.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;

    const estimatedH = entry.example ? 150 : 115;
    const spaceAbove = rect.top;
    const spaceBelow = vh - rect.bottom;
    const placement: 'top' | 'bottom' =
      spaceBelow >= estimatedH || spaceBelow >= spaceAbove ? 'bottom' : 'top';

    const idealLeft = rect.left + rect.width / 2 - TOOLTIP_MAX_WIDTH / 2;
    const left = Math.max(
      EDGE_MARGIN,
      Math.min(vw - TOOLTIP_MAX_WIDTH - EDGE_MARGIN, idealLeft),
    );
    const top = placement === 'bottom' ? rect.bottom + 8 : rect.top - 8;

    setPos({ top, left, placement });
  }, [entry.example]);

  useEffect(() => {
    if (!open) return;
    updatePosition();

    const handleScrollOrResize = () => updatePosition();
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
        setPinned(false);
      }
    };
    const handlePointerDown = (e: MouseEvent) => {
      if (triggerRef.current && !triggerRef.current.contains(e.target as Node)) {
        setOpen(false);
        setPinned(false);
      }
    };

    window.addEventListener('scroll', handleScrollOrResize, true);
    window.addEventListener('resize', handleScrollOrResize);
    window.addEventListener('keydown', handleKeyDown);
    document.addEventListener('mousedown', handlePointerDown);

    return () => {
      window.removeEventListener('scroll', handleScrollOrResize, true);
      window.removeEventListener('resize', handleScrollOrResize);
      window.removeEventListener('keydown', handleKeyDown);
      document.removeEventListener('mousedown', handlePointerDown);
    };
  }, [open, updatePosition]);

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        aria-describedby={open ? tooltipId : undefined}
        onMouseEnter={() => setOpen(true)}
        onMouseLeave={() => {
          if (!pinned) setOpen(false);
        }}
        onFocus={() => setOpen(true)}
        onBlur={() => {
          if (!pinned) setOpen(false);
        }}
        onClick={(e) => {
          e.stopPropagation();
          setPinned((prev) => {
            const next = !prev;
            setOpen(next);
            return next;
          });
        }}
        className={`inline cursor-help border-b border-dotted border-slate-400 p-0 text-left font-inherit text-inherit transition hover:border-blue-600 hover:text-blue-800 focus:outline-none focus:ring-1 focus:ring-blue-500/40 ${className}`}
      >
        {children ?? entry.shortTitle}
      </button>

      {open &&
        pos &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            id={tooltipId}
            role="tooltip"
            className="pointer-events-none fixed z-50 w-[300px] rounded-xl border border-slate-200 bg-white/98 p-3.5 text-left text-xs leading-relaxed text-slate-700 shadow-xl backdrop-blur-xs"
            style={{
              left: `${pos.left}px`,
              top: `${pos.top}px`,
              transform: pos.placement === 'top' ? 'translateY(-100%)' : undefined,
            }}
          >
            <div className="mb-1 flex items-center justify-between gap-2">
              <span className="font-semibold text-slate-900">{entry.term}</span>
            </div>
            <p className="text-[11.5px] leading-snug text-slate-600">{entry.definition}</p>
            {entry.example && (
              <p className="mt-2 rounded-md bg-slate-50 px-2.5 py-1.5 text-[11px] leading-snug text-slate-600">
                <span className="font-semibold text-slate-800">Ex. : </span>
                {entry.example}
              </p>
            )}
          </div>,
          document.body,
        )}
    </>
  );
}
