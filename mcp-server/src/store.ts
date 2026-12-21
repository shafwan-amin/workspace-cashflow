import fs from 'node:fs';
import path from 'node:path';

export interface WorkspaceMember {
  email: string;
  name: string;
  invitedAt: string;
}

export interface Workspace {
  id: string;
  name: string;
  code: string;
  members: WorkspaceMember[];
  createdAt: string;
}

export interface Account {
  id: string;
  workspaceId: string;
  name: string;
  bank: string;
  initialBalance: number;
  accentColor: string;
  adminFee: {
    enabled: boolean;
    amount: number;
    dayOfMonth: number;
    lastGeneratedMonth?: string;
  };
  archived: boolean;
  createdAt: string;
}

export interface TransactionLog {
  id: string;
  action: string;
  by: string;
  at: string;
}

export interface Transaction {
  id: string;
  workspaceId: string;
  accountId: string;
  parentId: string | null;
  title: string;
  type: 'in' | 'out';
  amount: number;
  notes?: string;
  checklistEnabled: boolean;
  status: 'draft' | 'done';
  month: string;
  date: string | null;
  movePairId?: string;
  moveTargetAccountId?: string;
  billGroupId?: string;
  billItemId?: string;
  isAdminFee?: boolean;
  archived: boolean;
  logs: TransactionLog[];
  createdAt: string;
}

export interface Goal {
  id: string;
  workspaceId: string;
  accountId: string;
  title: string;
  targetAmount: number;
  monthlyIncrementOverride?: number;
  highestReachedMilestone: number;
  archived: boolean;
  createdAt: string;
}

export interface TemplateItem {
  id: string;
  title: string;
  type: 'in' | 'out';
  amount: number;
  checklistEnabled: boolean;
  children?: TemplateItem[];
}

export interface TransactionTemplate {
  id: string;
  workspaceId: string;
  name: string;
  description?: string;
  items: TemplateItem[];
  createdAt: string;
}

export interface BillItem {
  id: string;
  title: string;
  amount: number;
  dueDay: number;
}

export interface BillGroup {
  id: string;
  workspaceId: string;
  title: string;
  items: BillItem[];
  createdAt: string;
}

export interface CashflowDB {
  activeWorkspaceId: string;
  defaultActorName: string;
  latestWorkspaceByEmail: Record<string, string>;
  workspaces: Workspace[];
  accounts: Account[];
  transactions: Transaction[];
  goals: Goal[];
  templates: TransactionTemplate[];
  billGroups: BillGroup[];
}

const DATA_FILE = process.env.CASHFLOW_DATA_FILE || path.resolve(process.cwd(), 'data/cashflow.json');

export function uid(prefix = 'id'): string {
  return `${prefix}_${Math.random().toString(36).slice(2, 9)}_${Date.now().toString(36)}`;
}

export function todayISO(): string {
  return new Date().toISOString().slice(0, 10);
}

export function currentMonthISO(): string {
  return todayISO().slice(0, 7);
}

const DEFAULT_DB: CashflowDB = {
  activeWorkspaceId: 'ws_personal',
  defaultActorName: 'Amin',
  latestWorkspaceByEmail: {
    'amin@gmail.com': 'ws_personal',
    'rama@gmail.com': 'ws_personal',
  },
  workspaces: [
    {
      id: 'ws_personal',
      name: 'Personal & Family',
      code: 'WS_001',
      members: [
        { email: 'amin@gmail.com', name: 'Amin', invitedAt: '2026-10-01T08:00:00Z' },
        { email: 'rama@gmail.com', name: 'Rama', invitedAt: '2026-10-05T09:30:00Z' },
      ],
      createdAt: '2026-10-01T08:00:00Z',
    },
  ],
  accounts: [
    {
      id: 'acc_bca',
      workspaceId: 'ws_personal',
      name: 'BCA Utama',
      bank: 'Bank Central Asia',
      initialBalance: 14_500_000,
      accentColor: '#0A0A0A',
      adminFee: { enabled: true, amount: 15_000, dayOfMonth: 25, lastGeneratedMonth: '2026-11' },
      archived: false,
      createdAt: '2026-10-01T08:00:00Z',
    },
    {
      id: 'acc_jago',
      workspaceId: 'ws_personal',
      name: 'Jago Emergency Vault',
      bank: 'Bank Jago',
      initialBalance: 5_000_000,
      accentColor: '#2563EB',
      adminFee: { enabled: false, amount: 0, dayOfMonth: 1 },
      archived: false,
      createdAt: '2026-10-02T08:00:00Z',
    },
  ],
  transactions: [],
  goals: [
    {
      id: 'goal_emergency',
      workspaceId: 'ws_personal',
      accountId: 'acc_jago',
      title: 'Dana Darurat 20 Juta',
      targetAmount: 20_000_000,
      monthlyIncrementOverride: 1_000_000,
      highestReachedMilestone: 5_000_000,
      archived: false,
      createdAt: '2026-10-02T08:00:00Z',
    },
  ],
  templates: [],
  billGroups: [
    {
      id: 'bill_home',
      workspaceId: 'ws_personal',
      title: 'Tagihan Bulanan Rumah',
      items: [
        { id: 'bi_pln', title: 'Listrik PLN Pascabayar', amount: 850_000, dueDay: 20 },
        { id: 'bi_inet', title: 'Biznet Home Fiber', amount: 425_000, dueDay: 15 },
      ],
      createdAt: '2026-10-05T08:00:00Z',
    },
  ],
};

export function loadDB(): CashflowDB {
  try {
    if (fs.existsSync(DATA_FILE)) {
      return JSON.parse(fs.readFileSync(DATA_FILE, 'utf-8')) as CashflowDB;
    }
  } catch {
    // fallback to default
  }
  saveDB(DEFAULT_DB);
  return structuredClone(DEFAULT_DB);
}

export function saveDB(db: CashflowDB): void {
  fs.mkdirSync(path.dirname(DATA_FILE), { recursive: true });
  fs.writeFileSync(DATA_FILE, JSON.stringify(db, null, 2), 'utf-8');
}

export function computeAccountBalance(account: Account, transactions: Transaction[]): number {
  return transactions
    .filter((t) => t.accountId === account.id && t.parentId === null && !t.archived)
    .reduce((acc, tx) => {
      if (tx.checklistEnabled && tx.status === 'draft') return acc;
      return tx.type === 'in' ? acc + tx.amount : acc - tx.amount;
    }, account.initialBalance);
}

export function computeGoalProgress(goal: Goal, account: Account, transactions: Transaction[]) {
  const currentBalance = computeAccountBalance(account, transactions);
  const monthlyIncrement = goal.monthlyIncrementOverride || 1_000_000;
  const totalLevels = Math.max(1, Math.ceil(goal.targetAmount / monthlyIncrement));
  const rawTargets = Array.from({ length: totalLevels }, (_, i) =>
    Math.min((i + 1) * monthlyIncrement, goal.targetAmount)
  );
  let completedCount = 0;
  for (const t of rawTargets) {
    if (currentBalance >= t) completedCount++;
    else break;
  }
  const isSteppedBack =
    goal.highestReachedMilestone > 0 && currentBalance < goal.highestReachedMilestone;
  const now = new Date();
  let offset = 1;
  const milestones = rawTargets.map((target, idx) => {
    const level = idx + 1;
    if (currentBalance >= target) {
      return { level, targetAmount: target, month: 'Achieved', status: 'completed' };
    }
    const d = new Date(now.getFullYear(), now.getMonth() + offset++, 1);
    const month = d.toLocaleDateString('id-ID', { month: 'short', year: 'numeric' });
    const status = idx === completedCount ? (isSteppedBack ? 'stepback' : 'current') : 'locked';
    return { level, targetAmount: target, month, status };
  });

  return {
    goalId: goal.id,
    title: goal.title,
    accountName: account.name,
    currentBalance,
    targetAmount: goal.targetAmount,
    progressPercent: Number(Math.min(100, Math.max(0, (currentBalance / goal.targetAmount) * 100)).toFixed(1)),
    currentLevel: completedCount,
    totalLevels,
    isSteppedBack,
    nextMilestone: milestones.find((m) => m.status === 'current' || m.status === 'stepback') ?? null,
    milestones,
  };
}
