import React, { useState } from 'react';
import { formatCompactIDR, formatIDR } from '../utils/format';

export interface PieSlice {
  id: string;
  label: string;
  bank: string;
  value: number;
  color: string;
}

interface Props {
  slices: PieSlice[];
  onSelectAccount?: (accountId: string) => void;
}

export const FuturisticPieChart: React.FC<Props> = ({ slices, onSelectAccount }) => {
  const [hoveredId, setHoveredId] = useState<string | null>(null);

  const positiveSlices = slices.filter((s) => s.value > 0);
  const total = slices.reduce((sum, s) => sum + s.value, 0);
  const positiveTotal = positiveSlices.reduce((sum, s) => sum + s.value, 0);

  const radius = 84;
  const circumference = 2 * Math.PI * radius;

  let cumulativeOffset = 0;
  const segments = positiveSlices.map((slice) => {
    const fraction = positiveTotal > 0 ? slice.value / positiveTotal : 0;
    const dashLength = fraction * circumference;
    const gap = positiveSlices.length > 1 ? 3 : 0;
    const seg = {
      ...slice,
      fraction,
      percent: fraction * 100,
      dashArray: `${Math.max(0, dashLength - gap)} ${circumference}`,
      dashOffset: -cumulativeOffset,
    };
    cumulativeOffset += dashLength;
    return seg;
  });

  const activeSlice = segments.find((s) => s.id === hoveredId) ?? null;

  return (
    <div className="bg-[#0A0A0A] text-white border border-[#0A0A0A] bg-halden-dark-grid p-6 md:p-8">
      <div className="flex items-center justify-between mb-6">
        <div>
          <p className="font-mono-tech text-[10px] uppercase tracking-[0.2em] text-neutral-400">
            01 // TOTAL LIQUIDITY TELEMETRY
          </p>
          <h2 className="text-lg font-light tracking-tight mt-0.5">
            Distribusi Saldo Rekening
          </h2>
        </div>
        <span className="font-mono-tech text-[10px] px-2.5 py-1 border border-white/15 text-emerald-400 uppercase tracking-wider">
          LIVE SYNC
        </span>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
        {/* Futuristic SVG Radial Pie */}
        <div className="lg:col-span-5 flex items-center justify-center relative">
          <div className="relative w-60 h-60 flex items-center justify-center">
            <svg viewBox="0 0 220 220" className="w-full h-full -rotate-90 overflow-visible">
              <defs>
                <filter id="neonGlow" x="-20%" y="-20%" width="140%" height="140%">
                  <feGaussianBlur stdDeviation="3.5" result="blur" />
                  <feComposite in="SourceGraphic" in2="blur" operator="over" />
                </filter>
              </defs>

              {/* Outer dashed architectural telemetry ring */}
              <circle
                cx="110"
                cy="110"
                r="102"
                fill="none"
                stroke="rgba(255,255,255,0.12)"
                strokeWidth="1"
                strokeDasharray="2 6"
              />
              {/* Inner subtle track */}
              <circle
                cx="110"
                cy="110"
                r={radius}
                fill="none"
                stroke="rgba(255,255,255,0.08)"
                strokeWidth="18"
              />

              {segments.map((seg) => {
                const isHovered = hoveredId === seg.id;
                return (
                  <circle
                    key={seg.id}
                    cx="110"
                    cy="110"
                    r={radius}
                    fill="none"
                    stroke={seg.color === '#0A0A0A' ? '#E5E5E5' : seg.color}
                    strokeWidth={isHovered ? 22 : 16}
                    strokeDasharray={seg.dashArray}
                    strokeDashoffset={seg.dashOffset}
                    filter={isHovered ? 'url(#neonGlow)' : undefined}
                    className="transition-all duration-300 cursor-pointer"
                    onMouseEnter={() => setHoveredId(seg.id)}
                    onMouseLeave={() => setHoveredId(null)}
                    onClick={() => onSelectAccount?.(seg.id)}
                  />
                );
              })}
            </svg>

            {/* Center Telemetry Readout */}
            <div className="absolute inset-0 flex flex-col items-center justify-center text-center pointer-events-none px-8">
              <span className="font-mono-tech text-[9px] uppercase tracking-[0.2em] text-neutral-400">
                {activeSlice ? activeSlice.label : 'TOTAL SALDO'}
              </span>
              <span className="font-mono-tech text-lg font-semibold tracking-tight mt-1">
                {activeSlice ? formatCompactIDR(activeSlice.value) : formatCompactIDR(total)}
              </span>
              <span className="font-mono-tech text-[10px] text-emerald-400 mt-0.5">
                {activeSlice
                  ? `${activeSlice.percent.toFixed(1)}% PORSI`
                  : `${slices.length} REKENING AKTIF`}
              </span>
            </div>
          </div>
        </div>

        {/* Proportional Legend & Breakdown */}
        <div className="lg:col-span-7 space-y-2.5">
          <div className="flex items-baseline justify-between pb-3 border-b border-white/10">
            <span className="font-mono-tech text-[10px] uppercase tracking-widest text-neutral-400">
              NET WORTH (EXACT)
            </span>
            <span className="font-mono-tech text-xl font-medium tracking-tight">
              {formatIDR(total)}
            </span>
          </div>

          {slices.length === 0 ? (
            <p className="text-xs text-neutral-400 py-4">
              Belum ada rekening aktif di workspace ini.
            </p>
          ) : (
            <div className="divide-y divide-white/10">
              {slices.map((s) => {
                const pct = positiveTotal > 0 && s.value > 0 ? (s.value / positiveTotal) * 100 : 0;
                const displayColor = s.color === '#0A0A0A' ? '#E5E5E5' : s.color;
                const isHovered = hoveredId === s.id;
                return (
                  <button
                    key={s.id}
                    onMouseEnter={() => setHoveredId(s.id)}
                    onMouseLeave={() => setHoveredId(null)}
                    onClick={() => onSelectAccount?.(s.id)}
                    className={`w-full py-2.5 flex items-center justify-between text-left transition-colors cursor-pointer ${
                      isHovered ? 'bg-white/5 px-2 -mx-2' : ''
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span
                        className="w-2.5 h-2.5 shrink-0"
                        style={{ backgroundColor: displayColor }}
                      />
                      <div className="truncate">
                        <div className="text-sm font-medium text-white truncate">{s.label}</div>
                        <div className="font-mono-tech text-[10px] text-neutral-400">{s.bank}</div>
                      </div>
                    </div>
                    <div className="text-right shrink-0 ml-4">
                      <div className="font-mono-tech text-sm">{formatIDR(s.value)}</div>
                      <div className="font-mono-tech text-[10px] text-neutral-400">
                        {pct.toFixed(1)}%
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
