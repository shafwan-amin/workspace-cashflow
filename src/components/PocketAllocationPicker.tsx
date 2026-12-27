import React from 'react';
import { Account, Pocket, PocketAllocation, Transaction } from '../types';
import { MAIN_POCKET_ID, computePocketBalance, formatIDR } from '../utils/format';
import { NominalInput } from './NominalInput';

interface PocketAllocationPickerProps {
  pockets: Pocket[];
  account: Account | null;
  transactions: Transaction[];
  txAmount: number;
  value: PocketAllocation[];
  onChange: (allocs: PocketAllocation[]) => void;
}

export const PocketAllocationPicker: React.FC<PocketAllocationPickerProps> = ({
  pockets,
  account,
  transactions,
  txAmount,
  value,
  onChange,
}) => {
  if (!account) return null;
  const accountPockets = pockets.filter((p) => p.accountId === account.id && !p.archived);
  if (accountPockets.length === 0) return null;

  const allOptions: Array<{ id: string; name: string; color?: string }> = [
    { id: MAIN_POCKET_ID, name: 'Pocket Utama', color: '#64748b' },
    ...accountPockets.map((p) => ({ id: p.id, name: p.name, color: p.color })),
  ];

  const totalAllocated = value.reduce((sum, a) => sum + (Number(a.amount) || 0), 0);
  const remaining = Math.max(0, txAmount) - totalAllocated;
  const isOver = remaining < 0;

  const togglePocket = (pocketId: string) => {
    const exists = value.find((a) => a.pocketId === pocketId);
    if (exists) {
      onChange(value.filter((a) => a.pocketId !== pocketId));
    } else {
      const autoAmount = remaining > 0 ? remaining : 0;
      onChange([...value, { pocketId, amount: autoAmount }]);
    }
  };

  const updatePocketAmount = (pocketId: string, rawDigits: string) => {
    const parsed = parseFloat(rawDigits) || 0;
    onChange(
      value.map((a) => (a.pocketId === pocketId ? { ...a, amount: parsed } : a))
    );
  };

  const fillRemaining = (pocketId: string) => {
    const current = value.find((a) => a.pocketId === pocketId)?.amount ?? 0;
    const target = Math.max(0, current + remaining);
    onChange(
      value.map((a) => (a.pocketId === pocketId ? { ...a, amount: target } : a))
    );
  };

  return (
    <div className="border border-[#E5E5E5] bg-[#FAFAFA] p-3 space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="font-mono-tech text-[10px] tracking-[0.12em] uppercase font-semibold text-[#0A0A0A]">
          Alokasi Pocket (Opsional)
        </span>
        <span
          className={`font-mono-tech text-[10px] font-semibold ${
            isOver
              ? 'text-red-600'
              : remaining === 0 && value.length > 0
                ? 'text-emerald-700'
                : 'text-[#737373]'
          }`}
        >
          Sisa nominal maksimal yang bisa diinput: {formatIDR(remaining)}
        </span>
      </div>

      <div className="space-y-2">
        {allOptions.map((opt) => {
          const alloc = value.find((a) => a.pocketId === opt.id);
          const isChecked = !!alloc;
          const bal = computePocketBalance(opt.id, account, transactions, accountPockets);

          return (
            <div
              key={opt.id}
              className={`border p-2 transition-colors ${
                isChecked ? 'border-[#0A0A0A] bg-white' : 'border-[#E5E5E5] bg-white/70'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <label className="flex items-center gap-2 cursor-pointer flex-1 min-w-0">
                  <input
                    type="checkbox"
                    checked={isChecked}
                    onChange={() => togglePocket(opt.id)}
                    className="w-3.5 h-3.5 accent-[#0A0A0A] shrink-0"
                  />
                  <span
                    className="w-2.5 h-2.5 rounded-full shrink-0 border border-[#E5E5E5]"
                    style={{ backgroundColor: opt.color || '#64748b' }}
                  />
                  <span className="text-xs font-medium text-[#0A0A0A] truncate">{opt.name}</span>
                </label>
                <span className="font-mono-tech text-[10px] text-[#737373] shrink-0">
                  Saldo: {formatIDR(bal)}
                </span>
              </div>

              {isChecked && alloc && (
                <div className="mt-2 flex items-center gap-2 pl-5">
                  <div className="relative flex-1">
                    <span className="absolute left-2.5 top-1/2 -translate-y-1/2 font-mono-tech text-[10px] text-[#737373]">
                      Rp
                    </span>
                    <NominalInput
                      value={alloc.amount > 0 ? String(Math.round(alloc.amount)) : ''}
                      onChange={(raw) => updatePocketAmount(opt.id, raw)}
                      placeholder="0"
                      className="w-full border border-[#E5E5E5] pl-8 pr-2.5 py-1.5 font-mono-tech text-xs bg-white focus:outline-none focus:border-[#0A0A0A]"
                    />
                  </div>
                  {remaining > 0 && (
                    <button
                      type="button"
                      onClick={() => fillRemaining(opt.id)}
                      className="px-2 py-1.5 border border-[#0A0A0A] font-mono-tech text-[10px] uppercase tracking-wider text-[#0A0A0A] hover:bg-[#0A0A0A] hover:text-white transition-colors shrink-0 cursor-pointer"
                      title="Isi sisa nominal transaksi ke pocket ini"
                    >
                      Isi Sisa
                    </button>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};
