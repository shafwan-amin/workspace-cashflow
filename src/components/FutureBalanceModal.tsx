import React, { useEffect, useMemo, useState } from 'react';
import { X, TrendingUp } from 'lucide-react';
import { Account, Transaction } from '../types';
import { computeAccountBalance, currentMonthISO, formatIDR, formatMonthLabel } from '../utils/format';
import { SearchableSelect } from './SearchableSelect';
import { BankLogo } from './BankIconPicker';

interface Props {
  open: boolean;
  onClose: () => void;
  accounts: Account[];
  transactions: Transaction[];
  initialAccountId: string;
}

const ALL_ID = '__all__';

export const FutureBalanceModal: React.FC<Props> = ({
  open,
  onClose,
  accounts,
  transactions,
  initialAccountId,
}) => {
  const activeAccounts = accounts.filter((a) => !a.archived);
  const [targetMonth, setTargetMonth] = useState(() => currentMonthISO());
  const [selectedAccId, setSelectedAccId] = useState(initialAccountId || ALL_ID);

  useEffect(() => {
    if (!open) return;
    setSelectedAccId(initialAccountId || ALL_ID);
    setTargetMonth(currentMonthISO());
  }, [open, initialAccountId]);

  const {
    currentDoneBalance,
    projectedBalance,
    totalIn,
    totalOut,
    doneCount,
    draftCount,
    matchingTxs,
    perAccountSummary,
  } = useMemo(() => {
    if (!open) {
      return {
        currentDoneBalance: 0,
        projectedBalance: 0,
        totalIn: 0,
        totalOut: 0,
        doneCount: 0,
        draftCount: 0,
        matchingTxs: [] as Transaction[],
        perAccountSummary: [] as Array<{ acc: Account; current: number; projected: number }>,
      };
    }

    const isAll = selectedAccId === ALL_ID;
    const targetAccounts = isAll
      ? activeAccounts
      : activeAccounts.filter((a) => a.id === selectedAccId);
    const targetAccIds = new Set(targetAccounts.map((a) => a.id));

    const currentDone = targetAccounts.reduce(
      (sum, acc) => sum + computeAccountBalance(acc, transactions),
      0
    );

    const txsUpToTarget = transactions
      .filter((t) => {
        if (!targetAccIds.has(t.accountId)) return false;
        if (t.parentId !== null || t.archived) return false;
        const txMonth = t.date ? t.date.slice(0, 7) : t.month;
        return txMonth <= targetMonth;
      })
      .sort((a, b) => {
        const da = a.date ?? `${a.month}-01`;
        const db = b.date ?? `${b.month}-01`;
        return db.localeCompare(da) || b.createdAt.localeCompare(a.createdAt);
      });

    let sumIn = 0;
    let sumOut = 0;
    let dCount = 0;
    let drCount = 0;

    for (const tx of txsUpToTarget) {
      if (tx.type === 'in') sumIn += tx.amount;
      else sumOut += tx.amount;
      if (tx.status === 'done') dCount += 1;
      else drCount += 1;
    }

    const initialSum = targetAccounts.reduce((s, a) => s + a.initialBalance, 0);
    const projected = initialSum + sumIn - sumOut;

    const perAcc = targetAccounts.map((acc) => {
      const accTxs = txsUpToTarget.filter((t) => t.accountId === acc.id);
      const proj = accTxs.reduce(
        (s, t) => (t.type === 'in' ? s + t.amount : s - t.amount),
        acc.initialBalance
      );
      return {
        acc,
        current: computeAccountBalance(acc, transactions),
        projected: proj,
      };
    });

    return {
      currentDoneBalance: currentDone,
      projectedBalance: projected,
      totalIn: sumIn,
      totalOut: sumOut,
      doneCount: dCount,
      draftCount: drCount,
      matchingTxs: txsUpToTarget,
      perAccountSummary: perAcc,
    };
  }, [open, selectedAccId, targetMonth, activeAccounts, transactions]);

  if (!open) return null;

  const isAll = selectedAccId === ALL_ID;
  const diff = projectedBalance - currentDoneBalance;

  return (
    <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div className="bg-white border-t sm:border border-[#0A0A0A] w-full sm:max-w-2xl max-h-[92vh] overflow-y-auto">
        <div className="flex items-center justify-between px-5 py-4 border-b border-[#E5E5E5] sticky top-0 bg-white z-10">
          <div>
            <p className="font-mono-tech text-[10px] uppercase tracking-widest text-[#737373]">
              FUTURE BALANCE SIMULATION
            </p>
            <h3 className="text-base font-medium flex items-center gap-2">
              <TrendingUp className="w-4 h-4" />
              <span>Preview Future Saldo</span>
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 hover:bg-neutral-100 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          {/* Controls: Target Month & Account */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-mono-tech text-[10px] uppercase text-[#737373] mb-1">
                Target Bulan & Tahun (s/d Akhir Bulan)
              </label>
              <input
                type="month"
                value={targetMonth}
                onChange={(e) => setTargetMonth(e.target.value)}
                className="w-full px-3.5 py-2 text-sm border border-[#E5E5E5] bg-white font-mono-tech"
              />
            </div>

            <div>
              <label className="block font-mono-tech text-[10px] uppercase text-[#737373] mb-1">
                Rekening
              </label>
              <SearchableSelect
                value={selectedAccId}
                onChange={setSelectedAccId}
                placeholder="Cari atau pilih rekening..."
                options={[
                  { value: ALL_ID, label: 'Semua Rekening' },
                  ...activeAccounts.map((a) => ({
                    value: a.id,
                    label: `${a.name} (${a.bank})`,
                    color: a.accentColor,
                  })),
                ]}
              />
            </div>
          </div>

          {/* Summary Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="border border-[#E5E5E5] bg-[#FAFAFA] p-3.5">
              <div className="font-mono-tech text-[10px] uppercase text-[#737373]">
                SALDO SAAT INI (DONE)
              </div>
              <div className="font-mono-tech text-base font-semibold mt-1">
                {formatIDR(currentDoneBalance)}
              </div>
            </div>

            <div className="border border-[#0A0A0A] bg-[#0A0A0A] text-white p-3.5">
              <div className="font-mono-tech text-[10px] uppercase opacity-75">
                PROYEKSI AKHIR {formatMonthLabel(targetMonth)}
              </div>
              <div className="font-mono-tech text-base font-semibold mt-1 text-emerald-300">
                {formatIDR(projectedBalance)}
              </div>
            </div>

            <div className="border border-[#E5E5E5] bg-[#FAFAFA] p-3.5">
              <div className="font-mono-tech text-[10px] uppercase text-[#737373]">
                SELISIH DARI DRAFT
              </div>
              <div
                className={`font-mono-tech text-base font-semibold mt-1 ${
                  diff >= 0 ? 'text-emerald-700' : 'text-red-700'
                }`}
              >
                {diff >= 0 ? '+' : '-'}
                {formatIDR(Math.abs(diff))}
              </div>
            </div>
          </div>

          {/* Stats strip */}
          <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2 border border-[#E5E5E5] bg-[#FAFAFA] font-mono-tech text-[11px] text-[#737373]">
            <span>
              {matchingTxs.length} TX ({doneCount} Done, {draftCount} Draft)
            </span>
            <span>
              IN: <strong className="text-emerald-700">+{formatIDR(totalIn)}</strong> • OUT:{' '}
              <strong className="text-[#0A0A0A]">-{formatIDR(totalOut)}</strong>
            </span>
          </div>

          {/* Per-Account Breakdown when Semua Rekening is selected */}
          {isAll && perAccountSummary.length > 1 && (
            <div className="border border-[#E5E5E5] divide-y divide-[#F0F0F0]">
              <div className="px-3.5 py-2 bg-[#FAFAFA] font-mono-tech text-[10px] uppercase text-[#737373]">
                PROYEKSI PER REKENING S/D AKHIR {formatMonthLabel(targetMonth)}
              </div>
              {perAccountSummary.map(({ acc, current, projected }) => (
                <div
                  key={acc.id}
                  className="px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <BankLogo iconId={acc.iconId} accentColor={acc.accentColor} size="sm" />
                    <span className="font-medium truncate">{acc.name}</span>
                  </div>
                  <div className="font-mono-tech text-right shrink-0">
                    <span className="text-[#737373] mr-2">{formatIDR(current)} →</span>
                    <strong className="text-[#0A0A0A]">{formatIDR(projected)}</strong>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Transactions included up to end of targetMonth */}
          <div className="space-y-2">
            <div className="font-mono-tech text-[10px] uppercase text-[#737373]">
              SEMUA TRANSAKSI S/D AKHIR {formatMonthLabel(targetMonth)} ({matchingTxs.length})
            </div>
            {matchingTxs.length === 0 ? (
              <p className="text-xs text-[#737373] py-4 text-center border border-dashed border-[#E5E5E5]">
                Tidak ada transaksi hingga akhir {formatMonthLabel(targetMonth)}.
              </p>
            ) : (
              <div className="border border-[#E5E5E5] divide-y divide-[#F0F0F0] max-h-64 overflow-y-auto">
                {matchingTxs.map((tx) => {
                  const acc = activeAccounts.find((a) => a.id === tx.accountId);
                  const monthLabel = formatMonthLabel(tx.date ? tx.date.slice(0, 7) : tx.month);
                  return (
                    <div
                      key={tx.id}
                      className="px-3.5 py-2.5 flex items-start justify-between gap-3 text-xs sm:text-sm"
                    >
                      <div className="min-w-0 space-y-0.5">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-medium break-words">{tx.title}</span>
                          <span
                            className={`font-mono-tech text-[10px] px-1.5 py-0.5 uppercase border ${
                              tx.status === 'done'
                                ? 'bg-[#0A0A0A] text-white border-[#0A0A0A]'
                                : 'bg-amber-50 text-amber-800 border-amber-200'
                            }`}
                          >
                            {tx.status === 'done' ? 'DONE' : 'DRAFT'}
                          </span>
                        </div>
                        <div className="font-mono-tech text-[10px] text-[#737373] flex items-center gap-2">
                          <span>{monthLabel}</span>
                          {isAll && acc && <span>• {acc.name}</span>}
                        </div>
                      </div>
                      <span
                        className={`font-mono-tech text-xs sm:text-sm font-semibold shrink-0 ${
                          tx.type === 'in' ? 'text-emerald-700' : 'text-[#0A0A0A]'
                        }`}
                      >
                        {tx.type === 'in' ? '+' : '-'}
                        {formatIDR(tx.amount)}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
