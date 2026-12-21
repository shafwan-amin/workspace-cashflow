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
  allTxSlices: PieSlice[];
  unpaidBillSlices: PieSlice[];
  unpaidItemCount: number;
  onSelectAccount?: (accountId: string) => void;
  onSelectBills?: () => void;
}

interface CircleRingProps {
  title: string;
  centerLabel: string;
  subLabel: string;
  slices: PieSlice[];
  emptyTrackColor?: string;
  onSliceClick?: (id: string) => void;
}

const CircleRing: React.FC<CircleRingProps> = ({
  title,
  centerLabel,
  subLabel,
  slices,
  emptyTrackColor = 'rgba(255,255,255,0.12)',
  onSliceClick,
}) => {
  const [hoveredId, setHoveredId] = useState<string | null>(null);

  const positiveSlices = slices.filter((s) => s.value > 0);
  const total = slices.reduce((sum, s) => sum + s.value, 0);
  const positiveTotal = positiveSlices.reduce((sum, s) => sum + s.value, 0);

  const radius = 78;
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
    <div className="border border-white/10 bg-white/[0.02] p-4 flex flex-col items-center">
      <div className="w-full flex items-center justify-between gap-2 mb-3">
        <span className="font-mono-tech text-[10px] uppercase tracking-[0.15em] text-white/75">
          {title}
        </span>
        <span className="font-mono-tech text-xs font-medium text-white">
          {formatIDR(total)}
        </span>
      </div>

      <div className="relative w-48 h-48 flex items-center justify-center">
        <svg viewBox="0 0 200 200" className="w-full h-full -rotate-90 overflow-visible">
          <defs>
            <filter id="neonGlowRing" x="-20%" y="-20%" width="140%" height="140%">
              <feGaussianBlur stdDeviation="3" result="blur" />
              <feComposite in="SourceGraphic" in2="blur" operator="over" />
            </filter>
          </defs>

          <circle
            cx="100"
            cy="100"
            r="93"
            fill="none"
            stroke="rgba(255,255,255,0.12)"
            strokeWidth="1"
            strokeDasharray="2 6"
          />
          <circle
            cx="100"
            cy="100"
            r={radius}
            fill="none"
            stroke={emptyTrackColor}
            strokeWidth="16"
          />

          {segments.map((seg) => {
            const isHovered = hoveredId === seg.id;
            return (
              <circle
                key={seg.id}
                cx="100"
                cy="100"
                r={radius}
                fill="none"
                stroke={seg.color === '#0A0A0A' ? '#E5E5E5' : seg.color}
                strokeWidth={isHovered ? 20 : 14}
                strokeDasharray={seg.dashArray}
                strokeDashoffset={seg.dashOffset}
                filter={isHovered ? 'url(#neonGlowRing)' : undefined}
                className="transition-all duration-300 cursor-pointer"
                onMouseEnter={() => setHoveredId(seg.id)}
                onMouseLeave={() => setHoveredId(null)}
                onClick={() => onSliceClick?.(seg.id)}
              />
            );
          })}
        </svg>

        <div className="absolute inset-0 flex flex-col items-center justify-center text-center pointer-events-none px-6">
          <span className="font-mono-tech text-[9px] uppercase tracking-[0.16em] text-white/75 truncate max-w-full">
            {activeSlice ? activeSlice.label : centerLabel}
          </span>
          <span className="font-mono-tech text-base font-semibold tracking-tight mt-0.5 text-white">
            {activeSlice ? formatCompactIDR(activeSlice.value) : formatCompactIDR(total)}
          </span>
          <span className="font-mono-tech text-[10px] text-emerald-300 mt-0.5">
            {activeSlice ? `${activeSlice.percent.toFixed(1)}%` : subLabel}
          </span>
        </div>
      </div>
    </div>
  );
};

export const FuturisticPieChart: React.FC<Props> = ({
  slices,
  allTxSlices,
  unpaidBillSlices,
  unpaidItemCount,
  onSelectAccount,
  onSelectBills,
}) => {
  const [hoveredId, setHoveredId] = useState<string | null>(null);

  const positiveSlices = slices.filter((s) => s.value > 0);
  const total = slices.reduce((sum, s) => sum + s.value, 0);
  const positiveTotal = positiveSlices.reduce((sum, s) => sum + s.value, 0);

  return (
    <div className="pie-dark-panel bg-[#0A0A0A] text-white border border-[#0A0A0A] bg-halden-dark-grid p-5 sm:p-6 md:p-8 space-y-6">
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-light tracking-tight">
          Ringkasan Saldo & Tagihan
        </h2>
      </div>

      {/* 3 Circle Charts Simultaneously */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <CircleRing
          title="Saldo Marked as Done"
          centerLabel="SALDO DONE"
          subLabel={`${slices.length} REKENING`}
          slices={slices}
          onSliceClick={(id) => onSelectAccount?.(id)}
        />

        <CircleRing
          title="Saldo Semua Transaksi"
          centerLabel="SEMUA TX"
          subLabel={`${allTxSlices.length} REKENING`}
          slices={allTxSlices}
          onSliceClick={(id) => onSelectAccount?.(id)}
        />

        <CircleRing
          title="Sisa Tagihan Unpaid"
          centerLabel="TAGIHAN UNPAID"
          subLabel={unpaidItemCount > 0 ? `${unpaidItemCount} ITEM UNPAID` : 'LUNAS'}
          slices={unpaidBillSlices}
          emptyTrackColor={unpaidItemCount === 0 ? 'rgba(16,185,129,0.28)' : 'rgba(245,158,11,0.18)'}
          onSliceClick={() => onSelectBills?.()}
        />
      </div>

      {/* Proportional Legend & Breakdown (Saldo Done & Sisa Tagihan Unpaid) */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 pt-3 border-t border-white/10">
        {/* Legend 1: Rekening */}
        <div className="space-y-2.5">
          <div className="flex items-baseline justify-between pb-2 border-b border-white/10">
            <span className="font-mono-tech text-[10px] uppercase tracking-widest text-white/75">
              PORSI SALDO PER REKENING (DONE)
            </span>
            <span className="font-mono-tech text-base sm:text-lg font-medium tracking-tight">
              {formatIDR(total)}
            </span>
          </div>

          {slices.length === 0 ? (
            <p className="text-xs text-neutral-400 py-2">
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
                        <div className="text-sm font-normal truncate">{s.label}</div>
                        <div className="font-mono-tech text-[10px] text-neutral-400 uppercase">
                          {s.bank}
                        </div>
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

        {/* Legend 2: Sisa Tagihan Unpaid */}
        {(() => {
          const unpaidTotal = unpaidBillSlices.reduce((sum, s) => sum + s.value, 0);
          return (
            <div className="space-y-2.5">
              <div className="flex items-baseline justify-between pb-2 border-b border-white/10">
                <span className="font-mono-tech text-[10px] uppercase tracking-widest text-white/75">
                  SISA TAGIHAN UNPAID ({unpaidItemCount} ITEM)
                </span>
                <span className="font-mono-tech text-base sm:text-lg font-medium tracking-tight text-amber-300">
                  {formatIDR(unpaidTotal)}
                </span>
              </div>

              {unpaidBillSlices.length === 0 ? (
                <p className="text-xs text-emerald-300 py-2">
                  Semua tagihan sudah dibayar (Lunas).
                </p>
              ) : (
                <div className="divide-y divide-white/10">
                  {unpaidBillSlices.map((s) => {
                    const pct = unpaidTotal > 0 ? (s.value / unpaidTotal) * 100 : 0;
                    return (
                      <button
                        key={s.id}
                        onClick={() => onSelectBills?.()}
                        className="w-full py-2.5 flex items-center justify-between text-left hover:bg-white/5 hover:px-2 hover:-mx-2 transition-colors cursor-pointer"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <span
                            className="w-2.5 h-2.5 shrink-0"
                            style={{ backgroundColor: s.color }}
                          />
                          <div className="truncate">
                            <div className="text-sm font-normal truncate">{s.label}</div>
                            <div className="font-mono-tech text-[10px] text-neutral-400 uppercase">
                              {s.bank}
                            </div>
                          </div>
                        </div>
                        <div className="text-right shrink-0 ml-4">
                          <div className="font-mono-tech text-sm text-amber-200">
                            {formatIDR(s.value)}
                          </div>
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
          );
        })()}
      </div>
    </div>
  );
};
