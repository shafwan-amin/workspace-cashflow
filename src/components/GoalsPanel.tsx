import React, { useState } from 'react';
import {
  Plus,
  Trophy,
  AlertTriangle,
  Archive,
  Trash2,
  RotateCcw,
  X,
  CheckCircle2,
  Lock,
  Sparkles,
  Pencil,
} from 'lucide-react';
import { Account, Goal, Transaction } from '../types';
import {
  computeAccountBalance,
  computeGoalMilestones,
  computeHistoricalMonthlyIncrement,
  formatCompactIDR,
  formatIDR,
} from '../utils/format';

interface Props {
  accounts: Account[];
  goals: Goal[];
  transactions: Transaction[];
  showArchived: boolean;
  onAddGoal: (data: {
    accountId: string;
    title: string;
    targetAmount: number;
    monthlyIncrementOverride?: number;
  }) => void;
  onUpdateGoal: (
    id: string,
    patch: { title: string; targetAmount: number; monthlyIncrementOverride?: number }
  ) => void;
  onArchiveGoal: (id: string, archived: boolean) => void;
  onDeleteGoal: (id: string) => void;
}

export const GoalsPanel: React.FC<Props> = ({
  accounts,
  goals,
  transactions,
  showArchived,
  onAddGoal,
  onUpdateGoal,
  onArchiveGoal,
  onDeleteGoal,
}) => {
  const [modalOpen, setModalOpen] = useState(false);
  const [accountId, setAccountId] = useState('');
  const [title, setTitle] = useState('');
  const [targetAmount, setTargetAmount] = useState('');
  const [monthlyOverride, setMonthlyOverride] = useState('');

  const [editingGoal, setEditingGoal] = useState<Goal | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editTarget, setEditTarget] = useState('');
  const [editOverride, setEditOverride] = useState('');

  const activeAccounts = accounts.filter((a) => !a.archived);
  const visibleGoals = goals.filter((g) => g.archived === showArchived);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const chosenAccount = accountId || activeAccounts[0]?.id;
    if (!chosenAccount || !title.trim() || !Number(targetAmount)) return;
    onAddGoal({
      accountId: chosenAccount,
      title: title.trim(),
      targetAmount: Number(targetAmount),
      monthlyIncrementOverride: monthlyOverride ? Number(monthlyOverride) : undefined,
    });
    setTitle('');
    setTargetAmount('');
    setMonthlyOverride('');
    setModalOpen(false);
  };

  return (
    <section className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h2 className="text-lg font-medium tracking-tight">
            {showArchived ? 'Goal Diarsipkan' : 'Target & Milestone'}
          </h2>
        </div>

        {!showArchived && (
          <button
            onClick={() => {
              setAccountId(activeAccounts[0]?.id ?? '');
              setModalOpen(true);
            }}
            disabled={activeAccounts.length === 0}
            className="w-full sm:w-auto px-4 py-2.5 text-xs font-mono-tech uppercase bg-[#0A0A0A] text-white hover:bg-neutral-800 disabled:opacity-40 flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Tambah Goal</span>
          </button>
        )}
      </div>

      {visibleGoals.length === 0 ? (
        <div className="border border-dashed border-[#D4D4D4] bg-white p-8 text-center">
          <p className="text-sm text-[#737373]">
            {showArchived
              ? 'Tidak ada goal yang diarsipkan.'
              : 'Belum ada goal. Tambahkan goal pada rekening untuk mengaktifkan milestone otomatis.'}
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {visibleGoals.map((goal) => {
            const acc = accounts.find((a) => a.id === goal.accountId);
            if (!acc) return null;

            const currentBalance = computeAccountBalance(acc, transactions);
            const historicalInc = computeHistoricalMonthlyIncrement(acc.id, transactions);
            const stats = computeGoalMilestones(goal, currentBalance, historicalInc);

            return (
              <div key={goal.id} className="bg-white border border-[#E5E5E5] p-4 sm:p-6 space-y-5">
                {/* Header */}
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2 mb-1">
                      <span className="font-mono-tech text-[10px] px-2 py-0.5 bg-[#0A0A0A] text-white uppercase">
                        LVL {String(stats.currentLevel).padStart(2, '0')} /{' '}
                        {String(stats.totalLevels).padStart(2, '0')}
                      </span>
                      <span className="font-mono-tech text-[10px] px-2 py-0.5 border border-[#E5E5E5] text-[#737373] uppercase">
                        RANK: {stats.rankTitle}
                      </span>
                      <span className="font-mono-tech text-[10px] text-[#737373] uppercase">
                        {acc.name}
                      </span>
                    </div>
                    <h3 className="text-base sm:text-lg font-medium">{goal.title}</h3>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    {!goal.archived && (
                      <button
                        onClick={() => {
                          setEditingGoal(goal);
                          setEditTitle(goal.title);
                          setEditTarget(String(goal.targetAmount));
                          setEditOverride(
                            goal.monthlyIncrementOverride ? String(goal.monthlyIncrementOverride) : ''
                          );
                        }}
                        className="p-2 text-[#737373] hover:text-[#0A0A0A] hover:bg-neutral-100 cursor-pointer"
                        title="Edit Goal"
                      >
                        <Pencil className="w-4 h-4" />
                      </button>
                    )}
                    <button
                      onClick={() => {
                        const actionLabel = goal.archived ? 'pulihkan (restore)' : 'arsipkan';
                        if (confirm(`Yakin ingin meng-${actionLabel} goal "${goal.title}"?`)) {
                          onArchiveGoal(goal.id, !goal.archived);
                        }
                      }}
                      className="p-2 text-[#737373] hover:text-[#0A0A0A] hover:bg-neutral-100 cursor-pointer"
                      title={goal.archived ? 'Restore' : 'Archive'}
                    >
                      {goal.archived ? (
                        <RotateCcw className="w-4 h-4" />
                      ) : (
                        <Archive className="w-4 h-4" />
                      )}
                    </button>
                    <button
                      onClick={() => {
                        if (confirm(`Hapus permanen goal "${goal.title}"?`)) {
                          onDeleteGoal(goal.id);
                        }
                      }}
                      className="p-2 text-[#737373] hover:text-red-600 hover:bg-red-50 cursor-pointer"
                      title="Permanent Delete"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {/* Progress Bar & Metrics */}
                <div className="space-y-2">
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <div className="font-mono-tech text-sm sm:text-base font-semibold">
                      {formatIDR(currentBalance)}{' '}
                      <span className="text-xs font-normal text-[#737373]">
                        / {formatIDR(goal.targetAmount)}
                      </span>
                    </div>
                    <div className="font-mono-tech text-sm font-semibold">
                      {stats.progressPercent.toFixed(1)}%
                    </div>
                  </div>
                  <div className="w-full h-2.5 bg-[#F0F0F0] overflow-hidden">
                    <div
                      className="h-full bg-[#0A0A0A] transition-all duration-500"
                      style={{ width: `${stats.progressPercent}%` }}
                    />
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2 font-mono-tech text-[10px] text-[#737373] uppercase">
                    <span>
                      INTERVAL HISTORIS: +{formatCompactIDR(stats.monthlyIncrement)} / BULAN
                    </span>
                    {stats.nextMilestone ? (
                      <span className="text-[#0A0A0A] font-medium">
                        NEXT TARGET: LVL {stats.nextMilestone.level} (
                        {formatCompactIDR(stats.nextMilestone.targetAmount)}) •{' '}
                        {stats.nextMilestone.monthLabel}
                      </span>
                    ) : (
                      <span className="text-emerald-700 font-medium flex items-center gap-1">
                        <Trophy className="w-3 h-3" /> GOAL TERCAPAI!
                      </span>
                    )}
                  </div>
                </div>

                {/* Step-back Alert if balance dropped below previously passed milestone */}
                {stats.isSteppedBack && stats.nextMilestone && (
                  <div className="p-3 border border-amber-300 bg-amber-50 text-amber-900 text-xs flex items-start gap-2">
                    <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                    <div>
                      <span className="font-medium">Milestone Mundur Otomatis:</span> Saldo saat ini
                      berada di bawah milestone yang pernah tercapai (
                      {formatIDR(goal.highestReachedMilestone)}). Target aktif disesuaikan kembali
                      ke <strong>LVL {stats.nextMilestone.level}</strong> (
                      {formatIDR(stats.nextMilestone.targetAmount)}) pada{' '}
                      <strong>{stats.nextMilestone.monthLabel}</strong>.
                    </div>
                  </div>
                )}

                {/* Gamified Milestone Track (Mobile horizontal scroll) */}
                <div>
                  <p className="font-mono-tech text-[10px] uppercase tracking-wider text-[#737373] mb-2">
                    LEVEL PROGRESSION TRACK ({stats.milestones.length} MILESTONES)
                  </p>
                  <div className="flex gap-2 overflow-x-auto pb-2">
                    {stats.milestones.map((m) => {
                      const isDone = m.status === 'completed';
                      const isCurrent = m.status === 'current';
                      const isStepback = m.status === 'stepback';
                      return (
                        <div
                          key={m.level}
                          className={`min-w-[116px] shrink-0 p-3 border transition-colors ${
                            isDone
                              ? 'border-[#0A0A0A] bg-[#0A0A0A] text-white'
                              : isStepback
                                ? 'border-amber-500 bg-amber-50 text-amber-950'
                                : isCurrent
                                  ? 'border-[#0A0A0A] bg-[#FAFAFA] ring-1 ring-[#0A0A0A]'
                                  : 'border-[#E5E5E5] bg-white text-[#737373]'
                          }`}
                        >
                          <div className="flex items-center justify-between mb-1.5">
                            <span className="font-mono-tech text-[10px] font-semibold">
                              LVL {String(m.level).padStart(2, '0')}
                            </span>
                            {isDone ? (
                              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                            ) : isCurrent || isStepback ? (
                              <Sparkles className="w-3.5 h-3.5" />
                            ) : (
                              <Lock className="w-3 h-3 opacity-50" />
                            )}
                          </div>
                          <div className="font-mono-tech text-xs font-semibold">
                            {formatCompactIDR(m.targetAmount)}
                          </div>
                          <div className="font-mono-tech text-[10px] opacity-75 mt-0.5">
                            {m.monthLabel}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Edit Goal Modal */}
      {editingGoal && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="bg-white border-t sm:border border-[#0A0A0A] w-full sm:max-w-md">
            <div className="flex items-center justify-between px-5 py-4 border-b border-[#E5E5E5]">
              <h3 className="text-base font-medium">Edit Goal</h3>
              <button onClick={() => setEditingGoal(null)} className="p-2 hover:bg-neutral-100 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!editTitle.trim() || !Number(editTarget)) return;
                onUpdateGoal(editingGoal.id, {
                  title: editTitle.trim(),
                  targetAmount: Number(editTarget),
                  monthlyIncrementOverride: editOverride ? Number(editOverride) : undefined,
                });
                setEditingGoal(null);
              }}
              className="p-5 space-y-4"
            >
              <div>
                <label className="block font-mono-tech text-[10px] uppercase text-[#737373] mb-1">
                  Nama Goal
                </label>
                <input
                  required
                  value={editTitle}
                  onChange={(e) => setEditTitle(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm border border-[#E5E5E5]"
                />
              </div>
              <div>
                <label className="block font-mono-tech text-[10px] uppercase text-[#737373] mb-1">
                  Target Saldo (Rp)
                </label>
                <input
                  required
                  type="number"
                  value={editTarget}
                  onChange={(e) => setEditTarget(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm border border-[#E5E5E5] font-mono-tech"
                />
              </div>
              <div>
                <label className="block font-mono-tech text-[10px] uppercase text-[#737373] mb-1">
                  Interval Bulanan Opsional (Rp)
                </label>
                <input
                  type="number"
                  value={editOverride}
                  onChange={(e) => setEditOverride(e.target.value)}
                  placeholder="Kosongkan untuk auto historis"
                  className="w-full px-3.5 py-2.5 text-sm border border-[#E5E5E5] font-mono-tech"
                />
              </div>
              <button
                type="submit"
                className="w-full py-3 bg-[#0A0A0A] text-white text-sm font-medium cursor-pointer"
              >
                Simpan Perubahan Goal
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Add Goal Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="bg-white border-t sm:border border-[#0A0A0A] w-full sm:max-w-md">
            <div className="flex items-center justify-between px-5 py-4 border-b border-[#E5E5E5]">
              <div>
                <p className="font-mono-tech text-[10px] uppercase tracking-widest text-[#737373]">
                  NEW GOAL
                </p>
                <h3 className="text-base font-medium">Tambah Goal Rekening</h3>
              </div>
              <button onClick={() => setModalOpen(false)} className="p-2 hover:bg-neutral-100 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="p-5 space-y-4">
              <div>
                <label className="block font-mono-tech text-[10px] uppercase text-[#737373] mb-1">
                  Rekening
                </label>
                <select
                  value={accountId}
                  onChange={(e) => setAccountId(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm border border-[#E5E5E5] bg-white focus:border-[#0A0A0A] focus:outline-none"
                >
                  {activeAccounts.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name} ({a.bank})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-mono-tech text-[10px] uppercase text-[#737373] mb-1">
                  Nama Goal
                </label>
                <input
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="mis. Dana Darurat 20 Juta"
                  className="w-full px-3.5 py-2.5 text-sm border border-[#E5E5E5] focus:border-[#0A0A0A] focus:outline-none"
                />
              </div>

              <div>
                <label className="block font-mono-tech text-[10px] uppercase text-[#737373] mb-1">
                  Target Saldo (Rp)
                </label>
                <input
                  required
                  type="number"
                  value={targetAmount}
                  onChange={(e) => setTargetAmount(e.target.value)}
                  placeholder="20000000"
                  className="w-full px-3.5 py-2.5 text-sm border border-[#E5E5E5] focus:border-[#0A0A0A] focus:outline-none font-mono-tech"
                />
              </div>

              <div>
                <label className="block font-mono-tech text-[10px] uppercase text-[#737373] mb-1">
                  Interval Bulanan Opsional (Rp) — Kosongkan untuk Auto Historis
                </label>
                <input
                  type="number"
                  value={monthlyOverride}
                  onChange={(e) => setMonthlyOverride(e.target.value)}
                  placeholder="Auto dari rata-rata cashflow bulanan"
                  className="w-full px-3.5 py-2.5 text-sm border border-[#E5E5E5] focus:border-[#0A0A0A] focus:outline-none font-mono-tech"
                />
              </div>

              <button
                type="submit"
                className="w-full py-3 bg-[#0A0A0A] text-white text-sm font-medium hover:bg-neutral-800 cursor-pointer"
              >
                Buat Goal & Generate Milestone
              </button>
            </form>
          </div>
        </div>
      )}
    </section>
  );
};
