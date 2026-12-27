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
  Zap,
  Minus,
} from 'lucide-react';
import { Account, Goal, Pocket, Transaction } from '../types';
import { SearchableSelect } from './SearchableSelect';
import { BankLogo } from './BankIconPicker';
import { NominalInput } from './NominalInput';
import {
  MAIN_POCKET_ID,
  computeAccountBalance,
  computeGoalMilestones,
  computeHistoricalMonthlyIncrement,
  computePocketBalance,
  formatCompactIDR,
  formatIDR,
} from '../utils/format';

interface Props {
  accounts: Account[];
  pockets: Pocket[];
  goals: Goal[];
  transactions: Transaction[];
  showArchived: boolean;
  onAddGoal: (data: {
    accountId: string;
    pocketId?: string | null;
    title: string;
    targetAmount: number;
    monthlyIncrementOverride?: number;
  }) => void;
  onUpdateGoal: (
    id: string,
    patch: {
      accountId?: string;
      pocketId?: string | null;
      title: string;
      targetAmount: number;
      monthlyIncrementOverride?: number;
    }
  ) => void;
  onAllocateGoals: (updates: Array<{ goalId: string; delta: number }>) => void;
  onArchiveGoal: (id: string, archived: boolean) => void;
  onDeleteGoal: (id: string) => void;
}

export const GoalsPanel: React.FC<Props> = ({
  accounts,
  pockets,
  goals,
  transactions,
  showArchived,
  onAddGoal,
  onUpdateGoal,
  onAllocateGoals,
  onArchiveGoal,
  onDeleteGoal,
}) => {
  const [modalOpen, setModalOpen] = useState(false);
  const [accountId, setAccountId] = useState('');
  const [pocketId, setPocketId] = useState<string>('');
  const [title, setTitle] = useState('');
  const [targetAmount, setTargetAmount] = useState('');
  const [monthlyOverride, setMonthlyOverride] = useState('');

  const [editingGoal, setEditingGoal] = useState<Goal | null>(null);
  const [editAccountId, setEditAccountId] = useState('');
  const [editPocketId, setEditPocketId] = useState<string>('');
  const [editTitle, setEditTitle] = useState('');
  const [editTarget, setEditTarget] = useState('');
  const [editOverride, setEditOverride] = useState('');

  // Custom EXP allocation & downgrade inputs per goal
  const [customExp, setCustomExp] = useState<Record<string, string>>({});
  const [downgradeOpen, setDowngradeOpen] = useState<Record<string, boolean>>({});
  const [downgradeAmount, setDowngradeAmount] = useState<Record<string, string>>({});
  // Golden upward light-burst animation state
  const [burstGoals, setBurstGoals] = useState<Record<string, number>>({});
  const [burstMilestones, setBurstMilestones] = useState<Record<string, number[]>>({});
  // Minus-deficit deduction inputs per goal
  const [deductInputs, setDeductInputs] = useState<Record<string, string>>({});
  const [dismissedStepbacks, setDismissedStepbacks] = useState<Record<string, boolean>>(() => {
    try {
      const raw = localStorage.getItem('halden_dismissed_stepbacks_v1');
      return raw ? (JSON.parse(raw) as Record<string, boolean>) : {};
    } catch {
      return {};
    }
  });

  const dismissStepback = (key: string) => {
    setDismissedStepbacks((prev) => {
      const next = { ...prev, [key]: true };
      try {
        localStorage.setItem('halden_dismissed_stepbacks_v1', JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  };

  const triggerLevelUpEffect = (
    goal: Goal,
    acc: Account,
    delta: number,
    prevLevel: number
  ) => {
    if (delta <= 0) return;
    const allocatedAfter = Math.min(goal.targetAmount, (goal.allocatedAmount ?? 0) + delta);
    const hist = computeHistoricalMonthlyIncrement(acc.id, transactions);
    const nextStats = computeGoalMilestones(goal, allocatedAfter, hist);
    const newlyAchieved = nextStats.milestones
      .filter((m) => m.status === 'completed' && m.level > prevLevel)
      .map((m) => m.level);

    const stamp = Date.now();
    setBurstGoals((p) => ({ ...p, [goal.id]: stamp }));
    if (newlyAchieved.length > 0) {
      setBurstMilestones((p) => ({ ...p, [goal.id]: newlyAchieved }));
    }
    setTimeout(() => {
      setBurstGoals((p) => {
        if (p[goal.id] !== stamp) return p;
        const next = { ...p };
        delete next[goal.id];
        return next;
      });
      if (newlyAchieved.length > 0) {
        setBurstMilestones((p) => {
          const next = { ...p };
          delete next[goal.id];
          return next;
        });
      }
    }, 950);
  };

  const activeAccounts = accounts.filter((a) => !a.archived);
  const activeGoalsAll = goals.filter((g) => !g.archived);
  const visibleGoals = goals.filter((g) => g.archived === showArchived);

  const getPoolKey = (g: Pick<Goal, 'accountId' | 'pocketId'>) =>
    g.pocketId ? `${g.accountId}::${g.pocketId}` : g.accountId;

  const getPocketLabel = (pId?: string | null) => {
    if (!pId) return null;
    if (pId === MAIN_POCKET_ID) return 'Pocket Utama';
    return pockets.find((p) => p.id === pId)?.name ?? 'Pocket';
  };

  // Per-pool EXP summary (account or specific pocket vs totalAllocated)
  const accountExpMap = new Map<
    string,
    {
      account: Account;
      pocketId: string | null;
      pocketLabel: string | null;
      accountBalance: number;
      totalAllocated: number;
      unallocated: number;
      accGoals: Goal[];
    }
  >();
  for (const acc of activeAccounts) {
    const accGoals = activeGoalsAll.filter((g) => g.accountId === acc.id);
    if (accGoals.length === 0) continue;
    const accPockets = pockets.filter((p) => p.accountId === acc.id && !p.archived);
    const byPool = new Map<string, Goal[]>();
    for (const g of accGoals) {
      const k = getPoolKey(g);
      const list = byPool.get(k) ?? [];
      list.push(g);
      byPool.set(k, list);
    }
    for (const [poolKey, poolGoals] of byPool.entries()) {
      const pId = poolGoals[0]?.pocketId ?? null;
      const poolBalance = pId
        ? computePocketBalance(pId, acc, transactions, accPockets)
        : computeAccountBalance(acc, transactions);
      const totalAllocated = poolGoals.reduce((s, g) => s + (g.allocatedAmount ?? 0), 0);
      accountExpMap.set(poolKey, {
        account: acc,
        pocketId: pId,
        pocketLabel: getPocketLabel(pId),
        accountBalance: poolBalance,
        totalAllocated,
        unallocated: poolBalance - totalAllocated,
        accGoals: poolGoals,
      });
    }
  }

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const chosenAccount = accountId || activeAccounts[0]?.id;
    if (!chosenAccount || !title.trim() || !Number(targetAmount)) return;
    onAddGoal({
      accountId: chosenAccount,
      pocketId: pocketId || null,
      title: title.trim(),
      targetAmount: Number(targetAmount),
      monthlyIncrementOverride: monthlyOverride ? Number(monthlyOverride) : undefined,
    });
    setPocketId('');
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

      {!showArchived && accountExpMap.size > 0 && (
        <div className="space-y-3">
          {Array.from(accountExpMap.entries()).map(([poolKey, info]) => {
            const acc = info.account;
            const hasNonMaxGoal = info.accGoals.some(
              (g) => (g.allocatedAmount ?? 0) < g.targetAmount
            );
            if (info.unallocated === 0 || (info.unallocated > 0 && !hasNonMaxGoal)) {
              return null;
            }
            const isMinus = info.unallocated < 0;
            const deficit = Math.abs(Math.min(0, info.unallocated));
            const plannedDeduct = info.accGoals.reduce(
              (s, g) => s + Math.max(0, Number(deductInputs[g.id] || 0)),
              0
            );
            const remainingDeficit = Math.max(0, deficit - plannedDeduct);

            return (
              <div
                key={poolKey}
                className={`border p-4 space-y-3 ${
                  isMinus
                    ? 'border-red-400 bg-red-50'
                    : info.unallocated > 0
                      ? 'border-[#0A0A0A] bg-[#0A0A0A] text-white'
                      : 'border-[#E5E5E5] bg-white'
                }`}
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <div className="font-mono-tech text-[10px] uppercase opacity-75 flex items-center gap-1.5">
                      <BankLogo iconId={acc.iconId} accentColor={acc.accentColor} size="sm" />
                      <span>
                        EXP POOL // {acc.name}
                        {info.pocketLabel ? ` · ${info.pocketLabel}` : ''}
                      </span>
                    </div>
                    <div className="font-mono-tech text-xs mt-0.5 opacity-85">
                      {info.pocketLabel ? 'Saldo Pocket' : 'Saldo Rekening'}:{' '}
                      {formatIDR(info.accountBalance)} • Dialokasikan:{' '}
                      {formatIDR(info.totalAllocated)}
                    </div>
                  </div>
                  <div className="text-left sm:text-right">
                    <div className="font-mono-tech text-[10px] uppercase opacity-75">
                      {isMinus ? 'SALDO ALOKASI MINUS' : 'EXP BELUM DIALOKASIKAN'}
                    </div>
                    <div
                      className={`font-mono-tech text-lg font-semibold ${
                        isMinus
                          ? 'text-red-700'
                          : info.unallocated > 0
                            ? 'text-emerald-300'
                            : ''
                      }`}
                    >
                      {isMinus ? `-${formatIDR(deficit)}` : formatIDR(info.unallocated)}
                    </div>
                  </div>
                </div>

                {isMinus && (
                  <div className="border-t border-red-200 pt-3 space-y-2.5 text-red-950">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="font-medium">
                        Saldo rekening berkurang. Pilih goal yang ingin dikurangi alokasinya:
                      </span>
                      <span className="font-mono-tech font-semibold">
                        Sisa Minus: -{formatIDR(remainingDeficit)}
                      </span>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {info.accGoals
                        .filter((g) => (g.allocatedAmount ?? 0) > 0)
                        .map((g) => {
                          const maxDeduct = g.allocatedAmount ?? 0;
                          return (
                            <div
                              key={g.id}
                              className="p-2.5 bg-white border border-red-200 flex items-center justify-between gap-2 text-xs"
                            >
                              <div className="min-w-0">
                                <div className="font-medium truncate">{g.title}</div>
                                <div className="font-mono-tech text-[10px] text-[#737373]">
                                  Saat ini: {formatIDR(maxDeduct)}
                                </div>
                              </div>
                              <NominalInput
                                value={deductInputs[g.id] ?? ''}
                                onChange={(val) =>
                                  setDeductInputs((p) => ({ ...p, [g.id]: val }))
                                }
                                placeholder="Kurangi Rp"
                                className="w-28 px-2 py-1 text-xs border border-[#E5E5E5] font-mono-tech bg-white"
                              />
                            </div>
                          );
                        })}
                    </div>
                    <button
                      type="button"
                      disabled={plannedDeduct <= 0}
                      onClick={() => {
                        const updates = info.accGoals
                          .map((g) => {
                            const amt = Math.min(
                              g.allocatedAmount ?? 0,
                              Math.max(0, Number(deductInputs[g.id] || 0))
                            );
                            return amt > 0 ? { goalId: g.id, delta: -amt } : null;
                          })
                          .filter((x): x is { goalId: string; delta: number } => Boolean(x));
                        if (updates.length > 0) {
                          onAllocateGoals(updates);
                          setDeductInputs({});
                        }
                      }}
                      className="px-4 py-2 bg-red-700 text-white text-xs font-mono-tech uppercase hover:bg-red-800 disabled:opacity-40 cursor-pointer"
                    >
                      Terapkan Pengurangan Alokasi (-{formatIDR(plannedDeduct)})
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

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

            const accExp = accountExpMap.get(getPoolKey(goal));
            const pocketLabel = getPocketLabel(goal.pocketId);
            const unallocated = accExp?.unallocated ?? 0;
            const allocated = goal.allocatedAmount ?? 0;
            const remainingToTarget = Math.max(0, goal.targetAmount - allocated);
            const historicalInc = computeHistoricalMonthlyIncrement(acc.id, transactions);
            const stats = computeGoalMilestones(goal, allocated, historicalInc);
            const stepCost = Math.min(stats.monthlyIncrement, remainingToTarget, Math.max(0, unallocated));

            const isGoalBursting = Boolean(burstGoals[goal.id]);
            const burstingLvls = burstMilestones[goal.id] ?? [];

            return (
              <div
                key={goal.id}
                className={`relative overflow-hidden bg-white border border-[#E5E5E5] p-4 sm:p-6 space-y-5 ${
                  isGoalBursting ? 'animate-levelup-card' : ''
                }`}
              >
                {isGoalBursting && (
                  <div className="pointer-events-none absolute inset-0 z-20 overflow-hidden">
                    <div className="levelup-beam absolute inset-x-0 bottom-0 h-full" />
                    <span className="levelup-particle absolute bottom-2 left-[18%] w-2 h-2 rounded-full bg-yellow-300 shadow-[0_0_10px_#facc15]" />
                    <span
                      className="levelup-particle absolute bottom-3 left-[46%] w-2.5 h-2.5 rounded-full bg-amber-300 shadow-[0_0_12px_#fbbf24]"
                      style={{ animationDelay: '70ms' }}
                    />
                    <span
                      className="levelup-particle absolute bottom-2 left-[76%] w-2 h-2 rounded-full bg-yellow-200 shadow-[0_0_10px_#fde047]"
                      style={{ animationDelay: '130ms' }}
                    />
                  </div>
                )}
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
                      <span className="font-mono-tech text-[10px] text-[#737373] uppercase inline-flex items-center gap-1.5">
                        <BankLogo iconId={acc.iconId} accentColor={acc.accentColor} size="sm" />
                        <span>
                          {acc.name}
                          {pocketLabel ? ` · ${pocketLabel}` : ''}
                        </span>
                      </span>
                    </div>
                    <h3 className="text-base sm:text-lg font-medium">{goal.title}</h3>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    {!goal.archived && (
                      <button
                        onClick={() => {
                          setEditingGoal(goal);
                          setEditAccountId(goal.accountId);
                          setEditPocketId(goal.pocketId ?? '');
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
                      {formatIDR(allocated)}{' '}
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

                {/* RPG Level-Up & Downgrade EXP Controls */}
                {!goal.archived && (
                  <div className="p-3 border border-[#E5E5E5] bg-[#FAFAFA] space-y-2.5">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                      <div className="flex flex-wrap items-center gap-2">
                        {remainingToTarget > 0 && unallocated > 0 && (
                          <button
                            type="button"
                            onClick={() => {
                              triggerLevelUpEffect(goal, acc, stepCost, stats.currentLevel);
                              onAllocateGoals([{ goalId: goal.id, delta: stepCost }]);
                            }}
                            className="px-3 py-1.5 bg-[#0A0A0A] text-white text-xs font-mono-tech uppercase hover:bg-neutral-800 flex items-center gap-1.5 cursor-pointer"
                          >
                            <Zap className="w-3.5 h-3.5 text-amber-300" />
                            <span>LVL UP (+{formatCompactIDR(stepCost)})</span>
                          </button>
                        )}
                        {remainingToTarget > 0 && unallocated > 0 && (
                          <div className="flex items-center gap-1">
                            <NominalInput
                              value={customExp[goal.id] ?? ''}
                              onChange={(val) =>
                                setCustomExp((p) => ({ ...p, [goal.id]: val }))
                              }
                              placeholder={`Max ${formatCompactIDR(Math.min(remainingToTarget, unallocated))}`}
                              className="w-32 px-2.5 py-1.5 text-xs border border-[#E5E5E5] bg-white font-mono-tech"
                            />
                            <button
                              type="button"
                              onClick={() => {
                                const raw = Number(customExp[goal.id] || 0);
                                const amt = Math.min(raw, remainingToTarget, unallocated);
                                if (amt <= 0) return;
                                triggerLevelUpEffect(goal, acc, amt, stats.currentLevel);
                                onAllocateGoals([{ goalId: goal.id, delta: amt }]);
                                setCustomExp((p) => ({ ...p, [goal.id]: '' }));
                              }}
                              className="px-2.5 py-1.5 border border-[#0A0A0A] bg-white text-xs font-mono-tech uppercase hover:bg-[#0A0A0A] hover:text-white cursor-pointer"
                            >
                              Setor EXP
                            </button>
                          </div>
                        )}
                        {remainingToTarget === 0 && (
                          <span className="font-mono-tech text-xs text-emerald-700 font-semibold">
                            MAX LEVEL TERCAPAI
                          </span>
                        )}
                      </div>

                      {allocated > 0 && (
                        <button
                          type="button"
                          onClick={() => {
                            setDowngradeOpen((p) => ({ ...p, [goal.id]: !p[goal.id] }));
                            setDowngradeAmount((p) => ({ ...p, [goal.id]: '' }));
                          }}
                          className="self-start sm:self-auto px-2.5 py-1.5 border border-[#E5E5E5] bg-white text-[11px] font-mono-tech uppercase text-[#737373] hover:text-[#0A0A0A] hover:border-[#0A0A0A] flex items-center gap-1 cursor-pointer"
                        >
                          <Minus className="w-3 h-3" />
                          <span>Downgrade</span>
                        </button>
                      )}
                    </div>

                    {downgradeOpen[goal.id] && allocated > 0 && (
                      <form
                        onSubmit={(e) => {
                          e.preventDefault();
                          const raw = Number(downgradeAmount[goal.id] || 0);
                          const amt = Math.min(allocated, Math.max(0, raw));
                          if (amt <= 0) return;
                          onAllocateGoals([{ goalId: goal.id, delta: -amt }]);
                          setDowngradeOpen((p) => ({ ...p, [goal.id]: false }));
                          setDowngradeAmount((p) => ({ ...p, [goal.id]: '' }));
                        }}
                        className="pt-2 border-t border-[#E5E5E5] flex flex-wrap items-center gap-2"
                      >
                        <NominalInput
                          required
                          value={downgradeAmount[goal.id] ?? ''}
                          onChange={(val) =>
                            setDowngradeAmount((p) => ({ ...p, [goal.id]: val }))
                          }
                          placeholder={`Nominal downgrade (Max ${formatIDR(allocated)})`}
                          className="flex-1 min-w-[180px] px-2.5 py-1.5 text-xs border border-[#E5E5E5] bg-white font-mono-tech"
                        />
                        <button
                          type="submit"
                          className="px-3 py-1.5 bg-[#0A0A0A] text-white text-xs font-mono-tech uppercase hover:bg-neutral-800 cursor-pointer"
                        >
                          Submit Downgrade
                        </button>
                        <button
                          type="button"
                          onClick={() => setDowngradeOpen((p) => ({ ...p, [goal.id]: false }))}
                          className="px-2.5 py-1.5 border border-[#E5E5E5] bg-white text-xs font-mono-tech uppercase cursor-pointer"
                        >
                          Batal
                        </button>
                      </form>
                    )}
                  </div>
                )}

                {/* Step-back Alert if allocated EXP dropped below previously passed milestone (shown once until closed) */}
                {stats.isSteppedBack &&
                  stats.nextMilestone &&
                  !dismissedStepbacks[`${goal.id}:${goal.highestReachedMilestone}`] && (
                    <div className="p-3 border border-amber-300 bg-amber-50 text-amber-900 text-xs flex items-start justify-between gap-2">
                      <div className="flex items-start gap-2">
                        <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                        <div>
                          <span className="font-medium">Milestone Mundur Otomatis:</span> EXP alokasi
                          saat ini berada di bawah milestone yang pernah tercapai (
                          {formatIDR(goal.highestReachedMilestone)}). Target aktif disesuaikan
                          kembali ke <strong>LVL {stats.nextMilestone.level}</strong> (
                          {formatIDR(stats.nextMilestone.targetAmount)}) pada{' '}
                          <strong>{stats.nextMilestone.monthLabel}</strong>.
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          dismissStepback(`${goal.id}:${goal.highestReachedMilestone}`)
                        }
                        aria-label="Tutup notifikasi"
                        title="Tutup"
                        className="p-1 text-amber-800 hover:text-amber-950 shrink-0 cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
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
                      const isMilestoneBursting = burstingLvls.includes(m.level);
                      return (
                        <div
                          key={m.level}
                          className={`relative overflow-hidden min-w-[116px] shrink-0 p-3 border transition-colors ${
                            isDone
                              ? 'border-[#0A0A0A] bg-[#0A0A0A] text-white'
                              : isStepback
                                ? 'border-amber-500 bg-amber-50 text-amber-950'
                                : isCurrent
                                  ? 'border-[#0A0A0A] bg-[#FAFAFA] ring-1 ring-[#0A0A0A]'
                                  : 'border-[#E5E5E5] bg-white text-[#737373]'
                          } ${isMilestoneBursting ? 'animate-levelup-card' : ''}`}
                        >
                          {isMilestoneBursting && (
                            <div className="pointer-events-none absolute inset-0 z-10 overflow-hidden">
                              <div className="levelup-beam absolute inset-x-0 bottom-0 h-full" />
                              <span className="levelup-particle absolute bottom-1 left-[25%] w-1.5 h-1.5 rounded-full bg-yellow-300 shadow-[0_0_8px_#facc15]" />
                              <span
                                className="levelup-particle absolute bottom-1 left-[70%] w-1.5 h-1.5 rounded-full bg-amber-300 shadow-[0_0_8px_#fbbf24]"
                                style={{ animationDelay: '90ms' }}
                              />
                            </div>
                          )}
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
                  accountId: editAccountId || editingGoal.accountId,
                  pocketId: editPocketId || null,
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
                  Rekening
                </label>
                <SearchableSelect
                  value={editAccountId}
                  onChange={(val) => {
                    setEditAccountId(val);
                    setEditPocketId('');
                  }}
                  placeholder="Cari atau pilih rekening..."
                  options={activeAccounts.map((a) => ({
                    value: a.id,
                    label: `${a.name} (${a.bank})`,
                    color: a.accentColor,
                  }))}
                />
              </div>
              {(() => {
                const targetAccId = editAccountId || editingGoal.accountId;
                const accPockets = pockets.filter(
                  (p) => p.accountId === targetAccId && !p.archived
                );
                if (accPockets.length === 0) return null;
                return (
                  <div>
                    <label className="block font-mono-tech text-[10px] uppercase text-[#737373] mb-1">
                      Target Link (Rekening / Pocket)
                    </label>
                    <select
                      value={editPocketId}
                      onChange={(e) => setEditPocketId(e.target.value)}
                      className="w-full px-3.5 py-2.5 text-sm border border-[#E5E5E5] bg-white focus:border-[#0A0A0A] focus:outline-none"
                    >
                      <option value="">Seluruh Rekening</option>
                      <option value={MAIN_POCKET_ID}>Pocket Utama</option>
                      {accPockets.map((p) => (
                        <option key={p.id} value={p.id}>
                          Pocket: {p.name}
                        </option>
                      ))}
                    </select>
                  </div>
                );
              })()}
              {((editAccountId && editingGoal.accountId !== editAccountId) ||
                (editPocketId || null) !== (editingGoal.pocketId ?? null)) && (
                <p className="text-[11px] text-amber-700">
                  Mengganti rekening atau pocket akan mereset semua milestone goal ini ke awal.
                </p>
              )}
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
                <NominalInput
                  required
                  value={editTarget}
                  onChange={setEditTarget}
                  className="w-full px-3.5 py-2.5 text-sm border border-[#E5E5E5] font-mono-tech"
                />
              </div>
              <div>
                <label className="block font-mono-tech text-[10px] uppercase text-[#737373] mb-1">
                  Interval Bulanan Opsional (Rp)
                </label>
                <NominalInput
                  value={editOverride}
                  onChange={setEditOverride}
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
                <SearchableSelect
                  value={accountId}
                  onChange={(val) => {
                    setAccountId(val);
                    setPocketId('');
                  }}
                  placeholder="Cari atau pilih rekening..."
                  options={activeAccounts.map((a) => ({
                    value: a.id,
                    label: `${a.name} (${a.bank})`,
                    color: a.accentColor,
                  }))}
                />
              </div>

              {(() => {
                const chosenAccId = accountId || activeAccounts[0]?.id;
                const accPockets = pockets.filter(
                  (p) => p.accountId === chosenAccId && !p.archived
                );
                if (accPockets.length === 0) return null;
                return (
                  <div>
                    <label className="block font-mono-tech text-[10px] uppercase text-[#737373] mb-1">
                      Target Link (Rekening / Pocket)
                    </label>
                    <select
                      value={pocketId}
                      onChange={(e) => setPocketId(e.target.value)}
                      className="w-full px-3.5 py-2.5 text-sm border border-[#E5E5E5] bg-white focus:border-[#0A0A0A] focus:outline-none"
                    >
                      <option value="">Seluruh Rekening</option>
                      <option value={MAIN_POCKET_ID}>Pocket Utama</option>
                      {accPockets.map((p) => (
                        <option key={p.id} value={p.id}>
                          Pocket: {p.name}
                        </option>
                      ))}
                    </select>
                  </div>
                );
              })()}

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
                <NominalInput
                  required
                  value={targetAmount}
                  onChange={setTargetAmount}
                  placeholder="20.000.000"
                  className="w-full px-3.5 py-2.5 text-sm border border-[#E5E5E5] focus:border-[#0A0A0A] focus:outline-none font-mono-tech"
                />
              </div>

              <div>
                <label className="block font-mono-tech text-[10px] uppercase text-[#737373] mb-1">
                  Interval Bulanan Opsional (Rp) — Kosongkan untuk Auto Historis
                </label>
                <NominalInput
                  value={monthlyOverride}
                  onChange={setMonthlyOverride}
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
