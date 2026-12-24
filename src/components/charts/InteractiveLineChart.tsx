import { useMemo, useRef, useState } from 'react';
import type { DiscontinuityMarker } from '../../engine/curves';

export interface LineSeries<T> {
  id: string;
  label: string;
  color: string;
  dashed?: boolean;
  strokeWidth?: number;
  getValue: (point: T) => number;
  formatValue: (value: number) => string;
}

interface InteractiveLineChartProps<T> {
  data: T[];
  getX: (point: T) => number;
  xDomain: [number, number];
  xTicks: number[];
  formatXTick: (x: number) => string;
  formatXTooltip: (point: T) => string;
  yAxisLabel?: string;
  yDomain?: [number, number];
  formatYTick: (y: number) => string;
  series: LineSeries<T>[];
  markers?: DiscontinuityMarker[];
  selectedX?: number | null;
  onSelectPoint?: (point: T) => void;
  height?: number;
}

const PAD = { top: 44, right: 28, bottom: 42, left: 68 };
const VIEW_WIDTH = 760;

function computeNiceBounds(values: number[]): [number, number] {
  if (values.length === 0) return [0, 100];
  let min = Math.min(...values, 0);
  let max = Math.max(...values, 0);
  if (Math.abs(max - min) < 1e-6) {
    min -= 10;
    max += 10;
  }
  const span = max - min;
  const padding = span * 0.1;
  min = min < 0 ? min - padding : Math.min(0, min);
  max = max > 0 ? max + padding : Math.max(0, max);
  return [min, max];
}

function formatFrMult(m: number): string {
  return `${m.toFixed(2).replace('.', ',')}x`;
}

interface PositionedMarker {
  key: string;
  x: number;
  y: number;
  dx: number;
  textAnchor: 'start' | 'middle' | 'end';
  color: string;
  label: string;
  drawLine: boolean;
}

function layoutThresholdMarkers(
  markers: DiscontinuityMarker[],
  xDomain: [number, number],
  scaleX: (x: number) => number,
): PositionedMarker[] {
  const visible = markers.filter(
    (m) => m.multipleSmicInitial >= xDomain[0] && m.multipleSmicInitial <= xDomain[1],
  );
  if (visible.length === 0) return [];

  const base = visible.find((m) => m.kind === 'baseline_rgdu');
  const reform = visible.find((m) => m.kind === 'reform_rgdu');

  // Cas 1 : deux seuils quasi confondus (< 0.03 SMIC) -> étiquette unique centrée
  if (base && reform && Math.abs(base.multipleSmicInitial - reform.multipleSmicInitial) < 0.03) {
    const mid = (base.multipleSmicInitial + reform.multipleSmicInitial) / 2;
    const mx = scaleX(mid);
    const label = `Seuil commun (${formatFrMult(mid)})`;
    const estHalf = (label.length * 5.8 + 10) / 2;
    let textAnchor: 'start' | 'middle' | 'end' = 'middle';
    let dx = 0;
    if (mx - estHalf < 8) {
      textAnchor = 'start';
      dx = 6;
    } else if (mx + estHalf > VIEW_WIDTH - 8) {
      textAnchor = 'end';
      dx = -6;
    }
    return [
      {
        key: 'common-rgdu',
        x: mx,
        y: PAD.top - 10,
        dx,
        textAnchor,
        color: '#64748b',
        label,
        drawLine: true,
      },
    ];
  }

  // Cas 2 : un seul seuil visible
  if (visible.length === 1) {
    const m = visible[0]!;
    const mx = scaleX(m.multipleSmicInitial);
    const color = m.kind === 'baseline_rgdu' ? '#64748b' : '#d97706';
    const shortLabel =
      m.kind === 'baseline_rgdu'
        ? `Seuil base (${formatFrMult(m.multipleSmicInitial)})`
        : `Seuil réforme (${formatFrMult(m.multipleSmicInitial)})`;
    const estHalf = (shortLabel.length * 5.8 + 10) / 2;
    let textAnchor: 'start' | 'middle' | 'end' = 'middle';
    let dx = 0;
    if (mx - estHalf < 8) {
      textAnchor = 'start';
      dx = 6;
    } else if (mx + estHalf > VIEW_WIDTH - 8) {
      textAnchor = 'end';
      dx = -6;
    }
    return [
      {
        key: `${m.kind}-single`,
        x: mx,
        y: PAD.top - 10,
        dx,
        textAnchor,
        color,
        label: shortLabel,
        drawLine: true,
      },
    ];
  }

  // Cas 3 : deux seuils distincts -> tri gauche / droite
  const sorted = [...visible].sort((a, b) => a.multipleSmicInitial - b.multipleSmicInitial);
  const leftM = sorted[0]!;
  const rightM = sorted[1]!;
  const diff = Math.abs(rightM.multipleSmicInitial - leftM.multipleSmicInitial);
  const needsStagger = diff < 0.35;

  const leftLabel =
    leftM.kind === 'baseline_rgdu'
      ? `Seuil base (${formatFrMult(leftM.multipleSmicInitial)})`
      : `Seuil réforme (${formatFrMult(leftM.multipleSmicInitial)})`;
  const rightLabel =
    rightM.kind === 'baseline_rgdu'
      ? `Seuil base (${formatFrMult(rightM.multipleSmicInitial)})`
      : `Seuil réforme (${formatFrMult(rightM.multipleSmicInitial)})`;

  const leftX = scaleX(leftM.multipleSmicInitial);
  const rightX = scaleX(rightM.multipleSmicInitial);

  const leftEstW = leftLabel.length * 5.8 + 12;
  const rightEstW = rightLabel.length * 5.8 + 12;

  // Par défaut : gauche ancré à gauche (end, dx=-6), droite ancré à droite (start, dx=+6)
  let leftAnchor: 'start' | 'end' = 'end';
  let leftDx = -6;
  let rightAnchor: 'start' | 'end' = 'start';
  let rightDx = 6;

  // Garde-fou bord gauche / bord droit du SVG
  let forceStagger = needsStagger;
  if (leftX - 6 - leftEstW < 6) {
    leftAnchor = 'start';
    leftDx = 6;
    forceStagger = true;
  }
  if (rightX + 6 + rightEstW > VIEW_WIDTH - 6) {
    rightAnchor = 'end';
    rightDx = -6;
    forceStagger = true;
  }

  return [
    {
      key: `${leftM.kind}-left`,
      x: leftX,
      y: forceStagger ? PAD.top - 8 : PAD.top - 10,
      dx: leftDx,
      textAnchor: leftAnchor,
      color: leftM.kind === 'baseline_rgdu' ? '#64748b' : '#d97706',
      label: leftLabel,
      drawLine: true,
    },
    {
      key: `${rightM.kind}-right`,
      x: rightX,
      y: forceStagger ? PAD.top - 22 : PAD.top - 10,
      dx: rightDx,
      textAnchor: rightAnchor,
      color: rightM.kind === 'baseline_rgdu' ? '#64748b' : '#d97706',
      label: rightLabel,
      drawLine: true,
    },
  ];
}

export function InteractiveLineChart<T>({
  data,
  getX,
  xDomain,
  xTicks,
  formatXTick,
  formatXTooltip,
  yAxisLabel,
  yDomain,
  formatYTick,
  series,
  markers = [],
  selectedX,
  onSelectPoint,
  height = 320,
}: InteractiveLineChartProps<T>) {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  const innerW = VIEW_WIDTH - PAD.left - PAD.right;
  const innerH = height - PAD.top - PAD.bottom;

  const [yMin, yMax] = useMemo(() => {
    if (yDomain) return yDomain;
    const allVals: number[] = [];
    for (const s of series) {
      for (const p of data) {
        const v = s.getValue(p);
        if (Number.isFinite(v)) allVals.push(v);
      }
    }
    return computeNiceBounds(allVals);
  }, [data, series, yDomain]);

  const scaleX = (x: number) =>
    PAD.left + ((x - xDomain[0]) / (xDomain[1] - xDomain[0])) * innerW;

  const scaleY = (y: number) => {
    const clamped = Math.max(yMin, Math.min(yMax, y));
    return PAD.top + (1 - (clamped - yMin) / (yMax - yMin)) * innerH;
  };

  const yTicks = useMemo(() => {
    const count = 5;
    return Array.from({ length: count + 1 }, (_, i) => yMin + ((yMax - yMin) * i) / count);
  }, [yMin, yMax]);

  const positionedMarkers = useMemo(
    () => layoutThresholdMarkers(markers, xDomain, scaleX),
    [markers, xDomain, innerW],
  );

  const paths = useMemo(() => {
    return series.map((s) => {
      const d = data
        .map((pt, i) => {
          const val = s.getValue(pt);
          if (!Number.isFinite(val)) return '';
          const cmd = i === 0 ? 'M' : 'L';
          return `${cmd}${scaleX(getX(pt)).toFixed(2)},${scaleY(val).toFixed(2)}`;
        })
        .filter(Boolean)
        .join(' ');
      return { series: s, d };
    });
  }, [data, series, xDomain, yMin, yMax, innerW, innerH]);

  const handlePointerMove = (e: React.MouseEvent<SVGSVGElement>) => {
    if (!svgRef.current || data.length === 0) return;
    const rect = svgRef.current.getBoundingClientRect();
    const relX = ((e.clientX - rect.left) / rect.width) * VIEW_WIDTH;
    const xVal = xDomain[0] + ((relX - PAD.left) / innerW) * (xDomain[1] - xDomain[0]);

    let bestIdx = 0;
    let bestDist = Infinity;
    for (let i = 0; i < data.length; i++) {
      const dist = Math.abs(getX(data[i]!) - xVal);
      if (dist < bestDist) {
        bestDist = dist;
        bestIdx = i;
      }
    }
    setHoverIdx(bestIdx);
  };

  const handleClick = () => {
    if (hoverIdx !== null && data[hoverIdx] && onSelectPoint) {
      onSelectPoint(data[hoverIdx]!);
    }
  };

  const hoveredPoint = hoverIdx !== null ? data[hoverIdx] ?? null : null;
  const hoveredPxX = hoveredPoint ? scaleX(getX(hoveredPoint)) : null;

  return (
    <div className="relative w-full select-none">
      {/* Légende */}
      <div className="mb-2 flex flex-wrap items-center gap-x-5 gap-y-1.5 text-xs text-slate-600">
        {series.map((s) => (
          <div key={s.id} className="flex items-center gap-2">
            <span
              className="inline-block h-0.5 w-5 rounded"
              style={{
                backgroundColor: s.dashed ? 'transparent' : s.color,
                borderTop: s.dashed ? `2px dashed ${s.color}` : undefined,
              }}
            />
            <span className="font-medium text-slate-700">{s.label}</span>
          </div>
        ))}
        {onSelectPoint && (
          <span className="ml-auto text-[11px] text-slate-400">
            Cliquer sur la courbe pour inspecter la fiche de paie
          </span>
        )}
      </div>

      <svg
        ref={svgRef}
        viewBox={`0 0 ${VIEW_WIDTH} ${height}`}
        className={`w-full overflow-visible ${onSelectPoint ? 'cursor-crosshair' : ''}`}
        onMouseMove={handlePointerMove}
        onMouseLeave={() => setHoverIdx(null)}
        onClick={handleClick}
        role="img"
        aria-label={yAxisLabel ?? 'Graphique interactif'}
      >
        {/* Grille horizontale */}
        {yTicks.map((tick, idx) => {
          const y = scaleY(tick);
          const isZero = Math.abs(tick) < 1e-6;
          return (
            <g key={idx}>
              <line
                x1={PAD.left}
                x2={VIEW_WIDTH - PAD.right}
                y1={y}
                y2={y}
                stroke={isZero ? '#64748b' : '#e2e8f0'}
                strokeWidth={isZero ? 1.25 : 1}
              />
              <text
                x={PAD.left - 10}
                y={y + 4}
                textAnchor="end"
                className="fill-slate-500 text-[11px] tabular-nums"
              >
                {formatYTick(tick)}
              </text>
            </g>
          );
        })}

        {/* Ligne zéro explicite si dans l'intervalle */}
        {yMin < 0 && yMax > 0 && (
          <line
            x1={PAD.left}
            x2={VIEW_WIDTH - PAD.right}
            y1={scaleY(0)}
            y2={scaleY(0)}
            stroke="#475569"
            strokeWidth={1.25}
          />
        )}

        {/* Repères de discontinuité RGDU sans chevauchement */}
        {positionedMarkers.map((m) => (
          <g key={m.key}>
            {m.drawLine && (
              <line
                x1={m.x}
                x2={m.x}
                y1={PAD.top}
                y2={height - PAD.bottom}
                stroke={m.color}
                strokeWidth={1.1}
                strokeDasharray="3 3"
              />
            )}
            <text
              x={m.x}
              y={m.y}
              dx={m.dx}
              textAnchor={m.textAnchor}
              fill={m.color}
              paintOrder="stroke"
              stroke="#ffffff"
              strokeWidth={4}
              strokeLinejoin="round"
              className="text-[10.5px] font-semibold"
            >
              {m.label}
            </text>
          </g>
        ))}

        {/* Repère du niveau sélectionné */}
        {selectedX !== null &&
          selectedX !== undefined &&
          selectedX >= xDomain[0] &&
          selectedX <= xDomain[1] && (
            <line
              x1={scaleX(selectedX)}
              x2={scaleX(selectedX)}
              y1={PAD.top}
              y2={height - PAD.bottom}
              stroke="#0f172a"
              strokeWidth={1.25}
              strokeDasharray="2 2"
              opacity={0.45}
            />
          )}

        {/* Courbes */}
        {paths.map(({ series: s, d }) => (
          <path
            key={s.id}
            d={d}
            fill="none"
            stroke={s.color}
            strokeWidth={s.strokeWidth ?? 2.25}
            strokeDasharray={s.dashed ? '6 4' : undefined}
            strokeLinejoin="round"
            strokeLinecap="round"
          />
        ))}

        {/* Axe X */}
        {xTicks.map((tick) => {
          const x = scaleX(tick);
          return (
            <g key={tick}>
              <line
                x1={x}
                x2={x}
                y1={height - PAD.bottom}
                y2={height - PAD.bottom + 5}
                stroke="#94a3b8"
              />
              <text
                x={x}
                y={height - PAD.bottom + 20}
                textAnchor="middle"
                className="fill-slate-600 text-[11px] tabular-nums"
              >
                {formatXTick(tick)}
              </text>
            </g>
          );
        })}

        {/* Crosshair & points survolés */}
        {hoveredPoint && hoveredPxX !== null && (
          <g>
            <line
              x1={hoveredPxX}
              x2={hoveredPxX}
              y1={PAD.top}
              y2={height - PAD.bottom}
              stroke="#334155"
              strokeWidth={1}
              opacity={0.5}
            />
            {series.map((s) => {
              const v = s.getValue(hoveredPoint);
              if (!Number.isFinite(v)) return null;
              return (
                <circle
                  key={s.id}
                  cx={hoveredPxX}
                  cy={scaleY(v)}
                  r={4.2}
                  fill={s.color}
                  stroke="#ffffff"
                  strokeWidth={1.75}
                />
              );
            })}
          </g>
        )}
      </svg>

      {/* Tooltip flottant */}
      {hoveredPoint && hoveredPxX !== null && (
        <div
          className="pointer-events-none absolute top-10 z-20 min-w-[210px] rounded-lg border border-slate-200 bg-white/95 p-3 text-xs shadow-lg backdrop-blur-sm"
          style={{
            left: hoveredPxX > VIEW_WIDTH * 0.62 ? undefined : `${(hoveredPxX / VIEW_WIDTH) * 100}%`,
            right:
              hoveredPxX > VIEW_WIDTH * 0.62
                ? `${((VIEW_WIDTH - hoveredPxX) / VIEW_WIDTH) * 100}%`
                : undefined,
            transform: hoveredPxX > VIEW_WIDTH * 0.62 ? 'translateX(-12px)' : 'translateX(12px)',
          }}
        >
          <div className="mb-1.5 border-b border-slate-100 pb-1 font-semibold text-slate-900">
            {formatXTooltip(hoveredPoint)}
          </div>
          <div className="space-y-1">
            {series.map((s) => {
              const v = s.getValue(hoveredPoint);
              return (
                <div key={s.id} className="flex items-center justify-between gap-4">
                  <span className="flex items-center gap-1.5 text-slate-600">
                    <span
                      className="inline-block h-2 w-2 rounded-full"
                      style={{ backgroundColor: s.color }}
                    />
                    {s.label}
                  </span>
                  <span className="font-mono font-semibold tabular-nums text-slate-900">
                    {Number.isFinite(v) ? s.formatValue(v) : '—'}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
