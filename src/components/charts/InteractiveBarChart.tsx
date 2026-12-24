import { useMemo, useState } from 'react';
import { formatEur, formatSignedEur, formatSmic } from '../../utils/format';

export interface WindfallBarItem {
  multipleSmic: number;
  brutMensuel: number;
  deltaBrutMensuel: number;
  deltaRgduMensuel: number;
  deltaCotisPatNettesMensuel: number;
  deltaSuperbrutMensuel: number;
  isPureWindfall: boolean;
}

interface InteractiveBarChartProps {
  items: WindfallBarItem[];
  height?: number;
}

const PAD = { top: 20, right: 18, bottom: 44, left: 68 };
const VIEW_WIDTH = 760;

export function InteractiveBarChart({ items, height = 300 }: InteractiveBarChartProps) {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  const innerW = VIEW_WIDTH - PAD.left - PAD.right;
  const innerH = height - PAD.top - PAD.bottom;

  const [yMin, yMax] = useMemo(() => {
    const vals = items.map((d) => d.deltaCotisPatNettesMensuel);
    let min = Math.min(...vals, 0);
    let max = Math.max(...vals, 0);
    if (Math.abs(max - min) < 1) {
      min = -50;
      max = 50;
    }
    const pad = (max - min) * 0.14;
    return [min < 0 ? min - pad : 0, max > 0 ? max + pad : 0];
  }, [items]);

  const scaleY = (v: number) => PAD.top + (1 - (v - yMin) / (yMax - yMin)) * innerH;
  const zeroY = scaleY(0);

  const yTicks = useMemo(() => {
    return Array.from({ length: 5 }, (_, i) => yMin + ((yMax - yMin) * i) / 4);
  }, [yMin, yMax]);

  const slotW = items.length > 0 ? innerW / items.length : 10;
  const barW = Math.max(6, slotW * 0.72);
  const hovered = hoverIdx !== null ? items[hoverIdx] ?? null : null;

  return (
    <div className="relative w-full select-none">
      {/* Légende */}
      <div className="mb-3 flex flex-wrap items-center gap-x-5 gap-y-1.5 text-xs text-slate-600">
        <div className="flex items-center gap-2">
          <span className="inline-block h-2.5 w-2.5 rounded-sm bg-emerald-600" />
          <span className="font-medium text-slate-700">
            Zone d’aubaine pure (Δ cotis. &lt; 0 sans hausse de salaire)
          </span>
        </div>
        <div className="flex items-center gap-2">
          <span className="inline-block h-2.5 w-2.5 rounded-sm bg-teal-400" />
          <span>Baisse cotis. avec hausse de salaire</span>
        </div>
        <div className="flex items-center gap-2">
          <span className="inline-block h-2.5 w-2.5 rounded-sm bg-amber-600" />
          <span>Hausse nette des cotisations patronales</span>
        </div>
      </div>

      <svg
        viewBox={`0 0 ${VIEW_WIDTH} ${height}`}
        className="w-full overflow-visible"
        role="img"
        aria-label="Variation nette de cotisations patronales par niveau de salaire"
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
                {formatSignedEur(tick, 0)}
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

        {/* Barres */}
        {items.map((item, idx) => {
          const cx = PAD.left + idx * slotW + slotW / 2;
          const x = cx - barW / 2;
          const valY = scaleY(item.deltaCotisPatNettesMensuel);
          const rectY = Math.min(zeroY, valY);
          const rectH = Math.max(1.5, Math.abs(valY - zeroY));

          let fill = '#cbd5e1';
          if (item.isPureWindfall) {
            fill = '#059669'; // emerald-600
          } else if (item.deltaCotisPatNettesMensuel < -0.01) {
            fill = '#2dd4bf'; // teal-400
          } else if (item.deltaCotisPatNettesMensuel > 0.01) {
            fill = '#d97706'; // amber-600
          }

          const isHovered = hoverIdx === idx;
          const showTick =
            idx === 0 ||
            idx === items.length - 1 ||
            Math.abs((item.multipleSmic * 10) % 5) < 0.01;

          return (
            <g
              key={item.multipleSmic}
              onMouseEnter={() => setHoverIdx(idx)}
              onMouseLeave={() => setHoverIdx(null)}
              className="cursor-pointer"
            >
              {/* Zone de survol invisible pleine hauteur */}
              <rect
                x={PAD.left + idx * slotW}
                y={PAD.top}
                width={slotW}
                height={innerH}
                fill={isHovered ? '#f1f5f9' : 'transparent'}
                opacity={0.7}
              />
              <rect
                x={x}
                y={rectY}
                width={barW}
                height={rectH}
                rx={2}
                fill={fill}
                opacity={isHovered ? 1 : 0.9}
              />
              {showTick && (
                <text
                  x={cx}
                  y={height - PAD.bottom + 18}
                  textAnchor="middle"
                  className="fill-slate-600 text-[11px] tabular-nums"
                >
                  {item.multipleSmic.toFixed(1)}x
                </text>
              )}
            </g>
          );
        })}
      </svg>

      {/* Tooltip flottant */}
      {hovered && hoverIdx !== null && (
        <div
          className="pointer-events-none absolute top-10 z-20 min-w-[235px] rounded-lg border border-slate-200 bg-white/95 p-3 text-xs shadow-lg backdrop-blur-sm"
          style={{
            left: hoverIdx > items.length * 0.6 ? undefined : `${((PAD.left + hoverIdx * slotW) / VIEW_WIDTH) * 100}%`,
            right:
              hoverIdx > items.length * 0.6
                ? `${((VIEW_WIDTH - (PAD.left + (hoverIdx + 1) * slotW)) / VIEW_WIDTH) * 100}%`
                : undefined,
          }}
        >
          <div className="mb-1.5 flex items-center justify-between border-b border-slate-100 pb-1">
            <span className="font-semibold text-slate-900">
              {formatSmic(hovered.multipleSmic)} ({formatEur(hovered.brutMensuel, 0)}/m)
            </span>
            {hovered.isPureWindfall && (
              <span className="rounded bg-emerald-50 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-700">
                Aubaine
              </span>
            )}
          </div>
          <div className="space-y-1">
            <div className="flex justify-between gap-4">
              <span className="text-slate-600">Δ Brut / mois</span>
              <span className="font-mono tabular-nums text-slate-900">
                {formatSignedEur(hovered.deltaBrutMensuel, 2)}
              </span>
            </div>
            <div className="flex justify-between gap-4">
              <span className="text-slate-600">Δ RGDU / mois</span>
              <span className="font-mono tabular-nums text-emerald-700">
                {formatSignedEur(hovered.deltaRgduMensuel, 2)}
              </span>
            </div>
            <div className="flex justify-between gap-4">
              <span className="text-slate-600">Δ Cotis. patronales nettes</span>
              <span className="font-mono font-semibold tabular-nums text-slate-900">
                {formatSignedEur(hovered.deltaCotisPatNettesMensuel, 2)}
              </span>
            </div>
            <div className="flex justify-between gap-4 border-t border-slate-100 pt-1">
              <span className="text-slate-600">Δ Superbrut employeur</span>
              <span className="font-mono font-semibold tabular-nums text-slate-900">
                {formatSignedEur(hovered.deltaSuperbrutMensuel, 2)}
              </span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
