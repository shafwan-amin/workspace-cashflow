import { Account, ComputedMilestone, Goal, Pocket, Transaction } from '../types';

export const MAIN_POCKET_ID = '__main__';

export function uid(prefix = 'id'): string {
  return `${prefix}_${Math.random().toString(36).slice(2, 9)}_${Date.now().toString(36)}`;
}

export function formatIDR(amount: number): string {
  const abs = Math.abs(amount);
  const formatted = new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    maximumFractionDigits: 0,
  }).format(abs);
  return amount < 0 ? `-${formatted}` : formatted;
}

export function formatCompactIDR(amount: number): string {
  const abs = Math.abs(amount);
  const sign = amount < 0 ? '-' : '';
  if (abs >= 1_000_000_000) return `${sign}Rp ${(abs / 1_000_000_000).toFixed(3)}M`;
  if (abs >= 1_000_000) return `${sign}Rp ${(abs / 1_000_000).toFixed(3)}jt`;
  if (abs >= 1_000) return `${sign}Rp ${(abs / 1_000).toFixed(0)}rb`;
  return `${sign}Rp ${abs}`;
}

export function formatDateTime(iso: string): string {
  const d = new Date(iso);
  return d.toLocaleString('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function formatMonthLabel(yyyyMm: string): string {
  const [y, m] = yyyyMm.split('-').map(Number);
  if (!y || !m) return yyyyMm;
  const d = new Date(y, m - 1, 1);
  return d.toLocaleDateString('id-ID', { month: 'short', year: 'numeric' });
}

export function todayISO(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function currentMonthISO(): string {
  return todayISO().slice(0, 7);
}

/**
 * Compute account balance from initialBalance + done transactions across any nesting depth.
 * If a parent transaction is 'done', it counts as a whole (without double-counting its children).
 * If a parent transaction is 'draft', we recurse into its children so any 'done' sub-transactions
 * (at any level) still contribute to the Done balance.
 */
export function computeAccountBalance(account: Account, transactions: Transaction[]): number {
  const active = transactions.filter((t) => t.accountId === account.id && !t.archived);

  const sumDone = (parentId: string | null): number => {
    const children = active.filter((t) => t.parentId === parentId);
    return children.reduce((acc, tx) => {
      if (tx.status === 'done') {
        return tx.type === 'in' ? acc + tx.amount : acc - tx.amount;
      }
      return acc + sumDone(tx.id);
    }, 0);
  };

  return account.initialBalance + sumDone(null);
}

/**
 * Compute Done balance for a specific pocket inside an account.
 * For custom pockets, sums pocketAllocations across Done transactions (recursive into Done sub-txs).
 * For MAIN_POCKET_ID ('__main__'), returns account Done balance minus all custom pocket balances.
 */
export function computePocketBalance(
  pocketId: string,
  account: Account,
  transactions: Transaction[],
  accountPockets: Pocket[]
): number {
  const active = transactions.filter((t) => t.accountId === account.id && !t.archived);

  const sumPocketDone = (targetPocketId: string, parentId: string | null): number => {
    const children = active.filter((t) => t.parentId === parentId);
    return children.reduce((acc, tx) => {
      if (tx.status === 'done') {
        const alloc = tx.pocketAllocations?.find((a) => a.pocketId === targetPocketId);
        if (!alloc) return acc;
        return tx.type === 'in' ? acc + alloc.amount : acc - alloc.amount;
      }
      return acc + sumPocketDone(targetPocketId, tx.id);
    }, 0);
  };

  if (pocketId !== MAIN_POCKET_ID) {
    return sumPocketDone(pocketId, null);
  }

  const totalAccountBal = computeAccountBalance(account, transactions);
  const customSum = accountPockets
    .filter((p) => !p.archived && p.accountId === account.id)
    .reduce((s, p) => s + sumPocketDone(p.id, null), 0);
  return totalAccountBal - customSum;
}

/**
 * Compute account balance including ALL active top-level transactions (both done and draft).
 */
export function computeAccountBalanceAll(account: Account, transactions: Transaction[]): number {
  const topLevel = transactions.filter(
    (t) => t.accountId === account.id && t.parentId === null && !t.archived
  );
  return topLevel.reduce((acc, tx) => {
    return tx.type === 'in' ? acc + tx.amount : acc - tx.amount;
  }, account.initialBalance);
}

/**
 * Compute historical average monthly net inflow for an account (minimum Rp 500.000 fallback).
 */
export function computeHistoricalMonthlyIncrement(
  accountId: string,
  transactions: Transaction[]
): number {
  const accountTxs = transactions.filter(
    (t) =>
      t.accountId === accountId &&
      t.parentId === null &&
      !t.archived &&
      t.status === 'done'
  );

  if (accountTxs.length === 0) return 1_000_000;

  const byMonth = new Map<string, number>();
  for (const tx of accountTxs) {
    const prev = byMonth.get(tx.month) ?? 0;
    byMonth.set(tx.month, prev + (tx.type === 'in' ? tx.amount : -tx.amount));
  }

  const positiveMonths = Array.from(byMonth.values()).filter((v) => v > 0);
  if (positiveMonths.length === 0) return 1_000_000;

  const avg = positiveMonths.reduce((a, b) => a + b, 0) / positiveMonths.length;
  // Round to nearest 100,000 for clean milestone intervals
  return Math.max(250_000, Math.round(avg / 100_000) * 100_000);
}

/**
 * Dynamic Gamified Milestone Engine:
 * - Generates milestones from 1..N based on monthlyIncrement up to targetAmount.
 * - Automatically leaps forward if currentBalance exceeds upcoming milestones.
 * - Automatically steps back if currentBalance drops below a previously reached milestone,
 *   setting that missed milestone as the current target for the next month.
 */
export function computeGoalMilestones(
  goal: Goal,
  currentBalance: number,
  historicalMonthlyIncrement: number
): {
  monthlyIncrement: number;
  milestones: ComputedMilestone[];
  currentLevel: number;
  totalLevels: number;
  nextMilestone: ComputedMilestone | null;
  progressPercent: number;
  isSteppedBack: boolean;
  rankTitle: string;
} {
  const monthlyIncrement =
    goal.monthlyIncrementOverride && goal.monthlyIncrementOverride > 0
      ? goal.monthlyIncrementOverride
      : historicalMonthlyIncrement;

  const totalLevels = Math.max(1, Math.ceil(goal.targetAmount / monthlyIncrement));
  const rawTargets: number[] = [];
  for (let i = 1; i <= totalLevels; i++) {
    rawTargets.push(Math.min(i * monthlyIncrement, goal.targetAmount));
  }

  // Determine how many milestones are currently satisfied by currentBalance
  let completedCount = 0;
  for (const t of rawTargets) {
    if (currentBalance >= t) completedCount++;
    else break;
  }

  // Check if user stepped back from a previously reached milestone
  const isSteppedBack =
    goal.highestReachedMilestone > 0 && currentBalance < goal.highestReachedMilestone;

  const now = new Date();
  let futureMonthOffset = 1;

  const milestones: ComputedMilestone[] = rawTargets.map((target, idx) => {
    const level = idx + 1;
    if (currentBalance >= target) {
      return {
        level,
        targetAmount: target,
        monthLabel: 'Achieved',
        status: 'completed',
      };
    }

    const d = new Date(now.getFullYear(), now.getMonth() + futureMonthOffset, 1);
    const monthLabel = d.toLocaleDateString('id-ID', { month: 'short', year: 'numeric' });
    futureMonthOffset++;

    const isCurrent = idx === completedCount;
    return {
      level,
      targetAmount: target,
      monthLabel,
      status: isCurrent ? (isSteppedBack ? 'stepback' : 'current') : 'locked',
    };
  });

  const nextMilestone = milestones.find(
    (m) => m.status === 'current' || m.status === 'stepback'
  ) ?? null;

  const progressPercent = Math.min(100, Math.max(0, (currentBalance / goal.targetAmount) * 100));

  let rankTitle = 'INITIATE';
  if (progressPercent >= 100) rankTitle = 'APEX // MASTERED';
  else if (progressPercent >= 75) rankTitle = 'VANGUARD';
  else if (progressPercent >= 50) rankTitle = 'ARCHITECT';
  else if (progressPercent >= 25) rankTitle = 'BUILDER';

  return {
    monthlyIncrement,
    milestones,
    currentLevel: completedCount,
    totalLevels,
    nextMilestone,
    progressPercent,
    isSteppedBack,
    rankTitle,
  };
}
