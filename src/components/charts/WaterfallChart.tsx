import { useMemo, useState } from 'react';
import type { MacroWaterfallItem } from '../../engine/aggregate';
import { formatSignedMd } from '../../utils/format';

interface WaterfallChartProps {
  items: MacroWaterfallItem[];
  directTotalMd: number;
  netTotalMd: number;
  includeInduced: boolean;
  height?: number;
}

interface WaterfallColumn {
  id: string;
  label: string;
  shortLabel: string;
  value: number;
  start: number;
  end: number;
  isTotal: boolean;
  kind: 'direct' | 'induced' | 'subtotal' | 'total';
}

const PAD = { top: 34, right: 20, bottom: 54, left: 68 };
const VIEW_WIDTH = 820;

export function WaterfallChart({
  items,
  directTotalMd,
  netTotalMd,
  includeInduced,
  height = 330,
}: WaterfallChartProps) {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  const columns: WaterfallColumn[] = useMemo(() => {
    const cols: WaterfallColumn[] = [];
    let running = 0;

    const directItems = items.filter((i) => i.kind === 'direct');
    for (const item of directItems) {
      const start = running;
      const end = running + item.impactApuMd;
      cols.push({
        id: item.id,
        label: item.label,
        shortLabel: item.shortLabel,
        value: item.impactApuMd,
        start,
        end,
        isTotal: false,
        kind: 'direct',
      });
      running = end;
    }

    cols.push({
      id: 'solde_direct',
      label: includeInduced ? 'Sous-total Solde APU direct' : 'Solde net APU direct',
      shortLabel: includeInduced ? 'Solde direct' : 'Solde APU',
      value: directTotalMd,
      start: 0,
      end: directTotalMd,
      isTotal: true,
      kind: includeInduced ? 'subtotal' : 'total',
    });

    if (includeInduced) {
      running = directTotalMd;
      const inducedItems = items.filter((i) => i.kind === 'induced');
      for (const item of inducedItems) {
        const start = running;
        const end = running + item.impactApuMd;
        cols.push({
          id: item.id,
          label: item.label,
          shortLabel: item.shortLabel,
          value: item.impactApuMd,
          start,
          end,
          isTotal: false,
          kind: 'induced',
        });
        running = end;
      }

      cols.push({
        id: 'solde_total',
        label: 'Solde net APU (effets induits inclus)',
        shortLabel: 'Solde net APU',
        value: netTotalMd,
        start: 0,
        end: netTotalMd,
        isTotal: true,
        kind: 'total',
      });
    }

    return cols;
  }, [items, directTotalMd, netTotalMd, includeInduced]);

  const innerW = VIEW_WIDTH - PAD.left - PAD.right;
  const innerH = height - PAD.top - PAD.bottom;

  const [yMin, yMax] = useMemo(() => {
    const vals: number[] = [0];
    for (const c of columns) {
      vals.push(c.start, c.end);
    }
    let min = Math.min(...vals);
    let max = Math.max(...vals);
    if (Math.abs(max - min) < 0.5) {
      min -= 2;
      max += 2;
    }
    const pad = (max - min) * 0.16;
    return [min < 0 ? min - pad : 0, max > 0 ? max + pad : 0];
  }, [columns]);

  const scaleY = (v: number) => PAD.top + (1 - (v - yMin) / (yMax - yMin)) * innerH;
  const zeroY = scaleY(0);

  const yTicks = useMemo(
    () => Array.from({ length: 5 }, (_, i) => yMin + ((yMax - yMin) * i) / 4),
    [yMin, yMax],
  );

  const slotW = columns.length > 0 ? innerW / columns.length : 40;
  const barW = Math.min(54, slotW * 0.66);
  const hovered = hoverIdx !== null ? columns[hoverIdx] ?? null : null;

  return (
    <div className="relative w-full select-none">
      {/* Légende */}
      <div className="mb-3 flex flex-wrap items-center gap-x-5 gap-y-1.5 text-xs text-slate-600">
        <div className="flex items-center gap-2">
          <span className="inline-block h-2.5 w-2.5 rounded-sm bg-emerald-600" />
          <span>Recette + / Dépense − (améliore le solde APU)</span>
        </div>
        <div className="flex items-center gap-2">
          <span className="inline-block h-2.5 w-2.5 rounded-sm bg-rose-600" />
          <span>Recette − / Dépense + (dégrade le solde APU)</span>
        </div>
        <div className="flex items-center gap-2">
          <span className="inline-block h-2.5 w-2.5 rounded-sm bg-slate-800" />
          <span>Solde APU cumulé</span>
        </div>
      </div>

      <svg
        viewBox={`0 0 ${VIEW_WIDTH} ${height}`}
        className="w-full overflow-visible"
        role="img"
        aria-label="Graphique en cascade du solde des Administrations Publiques en milliards d'euros"
      >
        {/* Grille horizontale */}
        {yTicks.map((tick, idx) => {
          const y = scaleY(tick);
          return (
            <g key={idx}>
              <line
                x1={PAD.left}
                x2={VIEW_WIDTH - PAD.right}
                y1={y}
                y2={y}
                stroke="#e2e8f0"
                strokeWidth={1}
              />
              <text
                x={PAD.left - 10}
                y={y + 4}
                textAnchor="end"
                className="fill-slate-500 text-[11px] tabular-nums"
              >
                {formatSignedMd(tick, 1)}
              </text>
            </g>
          );
        })}

        {/* Ligne zéro */}
        <line
          x1={PAD.left}
          x2={VIEW_WIDTH - PAD.right}
          y1={zeroY}
          y2={zeroY}
          stroke="#475569"
          strokeWidth={1.25}
        />

        {/* Lignes de liaison entre barres */}
        {columns.map((col, idx) => {
          const next = columns[idx + 1];
          if (!next) return null;
          const x1 = PAD.left + idx * slotW + slotW / 2 + barW / 2;
          const x2 = PAD.left + (idx + 1) * slotW + slotW / 2 - barW / 2;
          const y = scaleY(col.end);
          return (
            <line
              key={`conn-${col.id}`}
              x1={x1}
              x2={x2}
              y1={y}
              y2={y}
              stroke="#94a3b8"
              strokeWidth={1}
              strokeDasharray="3 3"
            />
          );
        })}

        {/* Colonnes */}
        {columns.map((col, idx) => {
          const cx = PAD.left + idx * slotW + slotW / 2;
          const x = cx - barW / 2;
          const yStart = scaleY(col.start);
          const yEnd = scaleY(col.end);
          const rectY = Math.min(yStart, yEnd);
          const rectH = Math.max(2, Math.abs(yEnd - yStart));

          let fill = '#cbd5e1';
          if (col.kind === 'total') {
            fill = '#0f172a';
          } else if (col.kind === 'subtotal') {
            fill = '#334155';
          } else if (col.value > 0.0005) {
            fill = col.kind === 'induced' ? '#0d9488' : '#059669';
          } else if (col.value < -0.0005) {
            fill = col.kind === 'induced' ? '#ea580c' : '#e11d48';
          }

          const labelY =
            col.value >= 0 ? Math.min(yStart, yEnd) - 7 : Math.max(yStart, yEnd) + 14;

          return (
            <g
              key={col.id}
              onMouseEnter={() => setHoverIdx(idx)}
              onMouseLeave={() => setHoverIdx(null)}
              className="cursor-pointer"
            >
              <rect
                x={PAD.left + idx * slotW}
                y={PAD.top}
                width={slotW}
                height={innerH}
                fill={hoverIdx === idx ? '#f1f5f9' : 'transparent'}
                opacity={0.75}
              />
              <rect
                x={x}
                y={rectY}
                width={barW}
                height={rectH}
                rx={3}
                fill={fill}
                opacity={hoverIdx === idx ? 1 : 0.92}
              />
              <text
                x={cx}
                y={labelY}
                textAnchor="middle"
                paintOrder="stroke"
                stroke="#ffffff"
                strokeWidth={3}
                strokeLinejoin="round"
                className={`text-[10.5px] font-mono font-semibold tabular-nums ${
                  col.isTotal ? 'fill-slate-900' : 'fill-slate-700'
                }`}
              >
                {Math.abs(col.value) < 0.005
                  ? '0'
                  : `${col.value > 0 ? '+' : '−'}${Math.abs(col.value).toFixed(2).replace('.', ',')}`}
              </text>
              <text
                x={cx}
                y={height - PAD.bottom + 18}
                textAnchor="middle"
                className={`text-[10.5px] ${
                  col.isTotal ? 'fill-slate-900 font-semibold' : 'fill-slate-600'
                }`}
              >
                {col.shortLabel}
              </text>
            </g>
          );
        })}
      </svg>

      {/* Tooltip flottant */}
      {hovered && hoverIdx !== null && (
        <div
          className="pointer-events-none absolute top-10 z-20 min-w-[230px] rounded-lg border border-slate-200 bg-white/95 p-3 text-xs shadow-lg backdrop-blur-sm"
          style={{
            left:
              hoverIdx > columns.length * 0.58
                ? undefined
                : `${((PAD.left + hoverIdx * slotW) / VIEW_WIDTH) * 100}%`,
            right:
              hoverIdx > columns.length * 0.58
                ? `${((VIEW_WIDTH - (PAD.left + (hoverIdx + 1) * slotW)) / VIEW_WIDTH) * 100}%`
                : undefined,
          }}
        >
          <div className="mb-1.5 border-b border-slate-100 pb-1 font-semibold text-slate-900">
            {hovered.label}
          </div>
          <div className="space-y-1">
            <div className="flex justify-between gap-4">
              <span className="text-slate-600">
                {hovered.isTotal ? 'Solde cumulé' : 'Contribution APU'}
              </span>
              <span
                className={`font-mono font-semibold tabular-nums ${
                  hovered.value > 0.0005
                    ? 'text-emerald-700'
                    : hovered.value < -0.0005
                      ? 'text-rose-700'
                      : 'text-slate-600'
                }`}
              >
                {formatSignedMd(hovered.value, 2)}/an
              </span>
            </div>
            {!hovered.isTotal && (
              <div className="flex justify-between gap-4 text-slate-500">
                <span>Solde cumulé après flux</span>
                <span className="font-mono tabular-nums text-slate-800">
                  {formatSignedMd(hovered.end, 2)}
                </span>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
