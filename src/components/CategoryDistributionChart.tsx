import React, { useMemo, useState } from 'react';
import { Category, Transaction, TransactionType } from '../types';
import { formatIDR } from '../utils/format';

interface Props {
  transactions: Transaction[];
  categories: Category[];
}

export const CategoryDistributionChart: React.FC<Props> = ({ transactions, categories }) => {
  const [viewType, setViewType] = useState<TransactionType>('out');

  const { rows, total } = useMemo(() => {
    const active = transactions.filter(
      (t) =>
        !t.archived &&
        t.parentId === null &&
        t.type === viewType &&
        (!t.checklistEnabled || t.status === 'done')
    );

    const map = new Map<string, { name: string; color: string; amount: number; count: number }>();

    for (const tx of active) {
      const cat = tx.categoryId ? categories.find((c) => c.id === tx.categoryId) : undefined;
      const key = cat ? cat.id : '__uncategorized__';
      const existing = map.get(key) ?? {
        name: cat ? cat.name : 'Uncategorized',
        color: cat ? cat.color : '#A3A3A3',
        amount: 0,
        count: 0,
      };
      existing.amount += tx.amount;
      existing.count += 1;
      map.set(key, existing);
    }

    const sorted = Array.from(map.values()).sort((a, b) => b.amount - a.amount);
    const sum = sorted.reduce((s, r) => s + r.amount, 0);
    return { rows: sorted, total: sum };
  }, [transactions, categories, viewType]);

  return (
    <div className="bg-white border border-[#E5E5E5] p-5 sm:p-6 space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-medium tracking-tight">Sebaran Kategori IN & OUT</h2>
          <p className="text-xs text-[#737373]">
            Transaksi tanpa kategori otomatis masuk ke Uncategorized.
          </p>
        </div>

        <div className="grid grid-cols-2 border border-[#E5E5E5] shrink-0">
          <button
            onClick={() => setViewType('out')}
            className={`px-3.5 py-1.5 text-xs font-mono-tech uppercase cursor-pointer ${
              viewType === 'out' ? 'bg-[#0A0A0A] text-white' : 'bg-white text-[#737373]'
            }`}
          >
            Cashflow OUT
          </button>
          <button
            onClick={() => setViewType('in')}
            className={`px-3.5 py-1.5 text-xs font-mono-tech uppercase cursor-pointer ${
              viewType === 'in' ? 'bg-[#0A0A0A] text-white' : 'bg-white text-[#737373]'
            }`}
          >
            Cashflow IN
          </button>
        </div>
      </div>

      {rows.length === 0 ? (
        <p className="text-xs text-[#737373] py-4">
          Belum ada transaksi {viewType.toUpperCase()} untuk ditampilkan.
        </p>
      ) : (
        <div className="space-y-3">
          {rows.map((r) => {
            const pct = total > 0 ? (r.amount / total) * 100 : 0;
            return (
              <div key={r.name} className="space-y-1">
                <div className="flex items-center justify-between text-xs sm:text-sm">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="w-2.5 h-2.5 shrink-0" style={{ backgroundColor: r.color }} />
                    <span className="font-medium truncate">{r.name}</span>
                    <span className="font-mono-tech text-[10px] text-[#737373]">
                      ({r.count} tx)
                    </span>
                  </div>
                  <div className="font-mono-tech shrink-0 ml-2">
                    {formatIDR(r.amount)}{' '}
                    <span className="text-[#737373] text-xs">({pct.toFixed(1)}%)</span>
                  </div>
                </div>
                <div className="w-full h-2 bg-[#F0F0F0] overflow-hidden">
                  <div
                    className="h-full transition-all duration-300"
                    style={{ width: `${pct}%`, backgroundColor: r.color }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
