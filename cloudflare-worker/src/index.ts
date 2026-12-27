export interface Env {
  CASHFLOW_DB?: D1Database;
  MCP_API_KEY?: string;
}

interface AuthenticatedUser {
  email: string;
  name: string;
}

interface TemplateItem {
  id: string;
  title: string;
  type: 'in' | 'out';
  amount: number;
  checklistEnabled: boolean;
  children?: TemplateItem[];
}

interface CashflowState {
  activeWorkspaceId: string;
  defaultActorName: string;
  latestWorkspaceByEmail: Record<string, string>;
  workspaces: Array<{
    id: string;
    name: string;
    code: string;
    members: Array<{ email: string; name: string; invitedAt: string }>;
    createdAt: string;
  }>;
  accounts: Array<{
    id: string;
    workspaceId: string;
    name: string;
    bank: string;
    initialBalance: number;
    accentColor: string;
    adminFee: { enabled: boolean; amount: number; dayOfMonth: number; lastGeneratedMonth?: string };
    archived: boolean;
    createdAt: string;
  }>;
  transactions: Array<{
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
    pocketAllocations?: Array<{ pocketId: string; amount: number }>;
    archived: boolean;
    logs: Array<{ id: string; action: string; by: string; at: string }>;
    createdAt: string;
  }>;
  goals: Array<{
    id: string;
    workspaceId: string;
    accountId: string;
    pocketId?: string | null;
    title: string;
    targetAmount: number;
    monthlyIncrementOverride?: number;
    allocatedAmount?: number;
    highestReachedMilestone: number;
    archived: boolean;
    createdAt: string;
  }>;
  templates: Array<{
    id: string;
    workspaceId: string;
    name: string;
    description?: string;
    items: TemplateItem[];
    createdAt: string;
  }>;
  billGroups: Array<{
    id: string;
    workspaceId: string;
    title: string;
    items: Array<{
      id: string;
      title: string;
      amount: number;
      dueDay: number;
      month?: string | null;
      status?: 'unpaid' | 'paid';
      paidAt?: string | null;
      notes?: string | null;
    }>;
    createdAt: string;
  }>;
  categories?: Array<{
    id: string;
    workspaceId: string;
    name: string;
    type: 'in' | 'out';
    color: string;
    createdAt: string;
  }>;
  pockets?: Array<{
    id: string;
    workspaceId: string;
    accountId: string;
    name: string;
    color: string;
    archived: boolean;
    createdAt: string;
  }>;
}

const DEFAULT_STATE: CashflowState = {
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
  categories: [],
  pockets: [],
};

let memoryFallback: CashflowState = structuredClone(DEFAULT_STATE);
const memoryTokens = new Map<string, AuthenticatedUser>();

const uid = (p = 'id') => `${p}_${Math.random().toString(36).slice(2, 9)}_${Date.now().toString(36)}`;
const todayISO = () => new Date().toISOString().slice(0, 10);
const currentMonthISO = () => todayISO().slice(0, 7);

async function ensureTables(db: D1Database) {
  await db
    .prepare('CREATE TABLE IF NOT EXISTS kv_store (key TEXT PRIMARY KEY, value TEXT NOT NULL)')
    .run();
  await db
    .prepare(
      'CREATE TABLE IF NOT EXISTS user_tokens (token TEXT PRIMARY KEY, email TEXT NOT NULL, name TEXT NOT NULL, created_at TEXT NOT NULL)'
    )
    .run();
  await db
    .prepare(
      'CREATE TABLE IF NOT EXISTS oauth_codes (code TEXT PRIMARY KEY, email TEXT NOT NULL, name TEXT NOT NULL, redirect_uri TEXT NOT NULL, code_challenge TEXT, created_at TEXT NOT NULL)'
    )
    .run();
}

async function loadState(env: Env): Promise<CashflowState> {
  if (env.CASHFLOW_DB) {
    await ensureTables(env.CASHFLOW_DB);
    const row = await env.CASHFLOW_DB.prepare('SELECT value FROM kv_store WHERE key = ?')
      .bind('state_v1')
      .first<{ value: string }>();
    if (row?.value) return JSON.parse(row.value) as CashflowState;
    await saveState(env, DEFAULT_STATE);
    return structuredClone(DEFAULT_STATE);
  }
  return memoryFallback;
}

async function saveState(env: Env, state: CashflowState): Promise<void> {
  if (env.CASHFLOW_DB) {
    await ensureTables(env.CASHFLOW_DB);
    await env.CASHFLOW_DB.prepare(
      'INSERT INTO kv_store (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value'
    )
      .bind('state_v1', JSON.stringify(state))
      .run();
  } else {
    memoryFallback = state;
  }
}

async function verifyGoogleIdToken(idToken: string): Promise<AuthenticatedUser | null> {
  try {
    const res = await fetch(
      `https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(idToken)}`
    );
    if (!res.ok) return null;
    const data = (await res.json()) as {
      email?: string;
      email_verified?: string | boolean;
      name?: string;
    };
    if (!data.email || (data.email_verified !== 'true' && data.email_verified !== true)) {
      return null;
    }
    return {
      email: data.email.toLowerCase(),
      name: data.name || data.email.split('@')[0],
    };
  } catch {
    return null;
  }
}

async function issueUserToken(env: Env, user: AuthenticatedUser): Promise<string> {
  const bytes = new Uint8Array(24);
  crypto.getRandomValues(bytes);
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  const token = `hwc_pat_${hex}`;
  const now = new Date().toISOString();

  if (env.CASHFLOW_DB) {
    await ensureTables(env.CASHFLOW_DB);
    await env.CASHFLOW_DB.prepare(
      'INSERT INTO user_tokens (token, email, name, created_at) VALUES (?, ?, ?, ?)'
    )
      .bind(token, user.email.toLowerCase(), user.name, now)
      .run();
  } else {
    memoryTokens.set(token, { email: user.email.toLowerCase(), name: user.name });
  }
  return token;
}

async function resolveBearerUser(env: Env, request: Request): Promise<AuthenticatedUser | null> {
  const authHeader = request.headers.get('Authorization') || '';
  const url = new URL(request.url);
  const rawToken = authHeader.startsWith('Bearer ')
    ? authHeader.slice(7).trim()
    : (url.searchParams.get('token') || '').trim();

  if (!rawToken) return null;

  if (rawToken.startsWith('hwc_pat_')) {
    if (env.CASHFLOW_DB) {
      await ensureTables(env.CASHFLOW_DB);
      const row = await env.CASHFLOW_DB.prepare(
        'SELECT email, name FROM user_tokens WHERE token = ?'
      )
        .bind(rawToken)
        .first<{ email: string; name: string }>();
      if (row) return { email: row.email.toLowerCase(), name: row.name };
    } else {
      const mem = memoryTokens.get(rawToken);
      if (mem) return mem;
    }
    return null;
  }

  if (rawToken.split('.').length === 3) {
    return await verifyGoogleIdToken(rawToken);
  }

  return null;
}

function isWorkspaceMember(ws: CashflowState['workspaces'][number], email: string): boolean {
  const target = email.toLowerCase();
  return ws.members.some((m) => m.email.toLowerCase() === target);
}

function getAuthorizedWorkspace(
  db: CashflowState,
  user: AuthenticatedUser,
  requestedWorkspaceId?: string
): CashflowState['workspaces'][number] | null {
  const userWorkspaces = db.workspaces.filter((w) => isWorkspaceMember(w, user.email));
  if (requestedWorkspaceId) {
    return userWorkspaces.find((w) => w.id === requestedWorkspaceId) ?? null;
  }
  const latestId = db.latestWorkspaceByEmail[user.email.toLowerCase()];
  if (latestId) {
    const found = userWorkspaces.find((w) => w.id === latestId);
    if (found) return found;
  }
  return userWorkspaces[0] ?? null;
}

const MAIN_POCKET_ID = '__main__';

function computeBalance(acc: CashflowState['accounts'][number], txs: CashflowState['transactions']) {
  const byParent = new Map<string | null, CashflowState['transactions']>();
  for (const t of txs) {
    if (t.accountId !== acc.id || t.archived) continue;
    const list = byParent.get(t.parentId) ?? [];
    list.push(t);
    byParent.set(t.parentId, list);
  }
  const sumDone = (parentId: string | null): number => {
    const children = byParent.get(parentId) ?? [];
    let total = 0;
    for (const tx of children) {
      const isDone = !tx.checklistEnabled || tx.status === 'done';
      if (isDone) {
        total += tx.type === 'in' ? tx.amount : -tx.amount;
      } else {
        total += sumDone(tx.id);
      }
    }
    return total;
  };
  return acc.initialBalance + sumDone(null);
}

function computePocketBalance(
  pocketId: string,
  acc: CashflowState['accounts'][number],
  txs: CashflowState['transactions'],
  accountPockets: NonNullable<CashflowState['pockets']> = []
): number {
  const byParent = new Map<string | null, CashflowState['transactions']>();
  for (const t of txs) {
    if (t.accountId !== acc.id || t.archived) continue;
    const list = byParent.get(t.parentId) ?? [];
    list.push(t);
    byParent.set(t.parentId, list);
  }
  const sumPocketDone = (parentId: string | null, targetId: string): number => {
    const children = byParent.get(parentId) ?? [];
    let total = 0;
    for (const tx of children) {
      const isDone = !tx.checklistEnabled || tx.status === 'done';
      if (isDone) {
        const alloc = tx.pocketAllocations?.find((a) => a.pocketId === targetId);
        if (alloc && alloc.amount > 0) {
          total += tx.type === 'in' ? alloc.amount : -alloc.amount;
        }
      } else {
        total += sumPocketDone(tx.id, targetId);
      }
    }
    return total;
  };

  if (pocketId === MAIN_POCKET_ID) {
    const totalAcc = computeBalance(acc, txs);
    const customSum = accountPockets
      .filter((p) => p.accountId === acc.id && !p.archived)
      .reduce((s, p) => s + sumPocketDone(null, p.id), 0);
    return totalAcc - customSum;
  }
  return sumPocketDone(null, pocketId);
}

function computeHistoricalMonthlyIncrement(accountId: string, txs: CashflowState['transactions']): number {
  const accountTxs = txs.filter(
    (t) =>
      t.accountId === accountId &&
      t.parentId === null &&
      !t.archived &&
      (!t.checklistEnabled || t.status === 'done')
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
  return Math.max(250_000, Math.round(avg / 100_000) * 100_000);
}

function computeGoalProgress(
  goal: CashflowState['goals'][number],
  account: CashflowState['accounts'][number],
  txs: CashflowState['transactions'],
  pockets: NonNullable<CashflowState['pockets']> = []
) {
  const accPockets = pockets.filter((p) => p.accountId === account.id && !p.archived);
  const currentBalance = goal.pocketId
    ? computePocketBalance(goal.pocketId, account, txs, accPockets)
    : computeBalance(account, txs);
  const monthlyIncrement =
    goal.monthlyIncrementOverride && goal.monthlyIncrementOverride > 0
      ? goal.monthlyIncrementOverride
      : computeHistoricalMonthlyIncrement(account.id, txs);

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
      return { level, targetAmount: target, monthLabel: 'Achieved', status: 'completed' };
    }
    const d = new Date(now.getFullYear(), now.getMonth() + offset++, 1);
    const monthLabel = d.toLocaleDateString('id-ID', { month: 'short', year: 'numeric' });
    const status = idx === completedCount ? (isSteppedBack ? 'stepback' : 'current') : 'locked';
    return { level, targetAmount: target, monthLabel, status };
  });
  const progressPercent = Number(
    Math.min(100, Math.max(0, (currentBalance / goal.targetAmount) * 100)).toFixed(1)
  );
  let rankTitle = 'INITIATE';
  if (progressPercent >= 100) rankTitle = 'APEX // MASTERED';
  else if (progressPercent >= 75) rankTitle = 'VANGUARD';
  else if (progressPercent >= 50) rankTitle = 'ARCHITECT';
  else if (progressPercent >= 25) rankTitle = 'BUILDER';

  return {
    ...goal,
    accountName: account.name,
    currentBalance,
    monthlyIncrement,
    progressPercent,
    currentLevel: completedCount,
    totalLevels,
    rankTitle,
    isSteppedBack,
    nextMilestone: milestones.find((m) => m.status === 'current' || m.status === 'stepback') ?? null,
    milestones,
  };
}

const TOOLS = [
  // 1. Auth
  {
    name: 'whoami',
    description: 'Check authenticated Google user, active workspace, and accessible workspaces',
    inputSchema: { type: 'object', properties: {} },
  },
  // 2. Workspaces
  {
    name: 'list_workspaces',
    description: 'List workspaces the authenticated user belongs to',
    inputSchema: { type: 'object', properties: {} },
  },
  {
    name: 'create_workspace',
    description: 'Create a new workspace owned by the authenticated user',
    inputSchema: {
      type: 'object',
      required: ['name'],
      properties: { name: { type: 'string' } },
    },
  },
  {
    name: 'update_workspace',
    description: 'Rename an existing workspace',
    inputSchema: {
      type: 'object',
      required: ['workspaceId', 'name'],
      properties: { workspaceId: { type: 'string' }, name: { type: 'string' } },
    },
  },
  {
    name: 'switch_workspace',
    description: 'Switch active workspace and save as latest visited workspace',
    inputSchema: {
      type: 'object',
      required: ['workspaceId'],
      properties: { workspaceId: { type: 'string' } },
    },
  },
  {
    name: 'invite_workspace_member',
    description: 'Invite a member by Gmail to an authorized workspace (no RBAC)',
    inputSchema: {
      type: 'object',
      required: ['name', 'email'],
      properties: {
        workspaceId: { type: 'string' },
        name: { type: 'string' },
        email: { type: 'string' },
      },
    },
  },
  {
    name: 'remove_workspace_member',
    description: 'Remove a member from an authorized workspace',
    inputSchema: {
      type: 'object',
      required: ['email'],
      properties: { workspaceId: { type: 'string' }, email: { type: 'string' } },
    },
  },
  // 3. Accounts, Admin Fee & Portfolio Pie Chart
  {
    name: 'list_accounts',
    description: 'List accounts with live balances (optionally include archived accounts)',
    inputSchema: {
      type: 'object',
      properties: { workspaceId: { type: 'string' }, includeArchived: { type: 'boolean' } },
    },
  },
  {
    name: 'create_account',
    description: 'Add a new account with optional monthly admin fee',
    inputSchema: {
      type: 'object',
      required: ['name'],
      properties: {
        workspaceId: { type: 'string' },
        name: { type: 'string' },
        bank: { type: 'string' },
        initialBalance: { type: 'number' },
        accentColor: { type: 'string' },
        adminFeeEnabled: { type: 'boolean' },
        adminFeeAmount: { type: 'number' },
        adminFeeDayOfMonth: { type: 'number' },
      },
    },
  },
  {
    name: 'update_account',
    description: 'Update account details or monthly admin fee configuration',
    inputSchema: {
      type: 'object',
      required: ['accountId'],
      properties: {
        accountId: { type: 'string' },
        name: { type: 'string' },
        bank: { type: 'string' },
        accentColor: { type: 'string' },
        adminFeeEnabled: { type: 'boolean' },
        adminFeeAmount: { type: 'number' },
        adminFeeDayOfMonth: { type: 'number' },
      },
    },
  },
  {
    name: 'archive_account',
    description: 'Archive or restore an account (archived=true to archive, false to restore)',
    inputSchema: {
      type: 'object',
      required: ['accountId'],
      properties: { accountId: { type: 'string' }, archived: { type: 'boolean' } },
    },
  },
  {
    name: 'list_pockets',
    description: 'List pockets on accounts with live balances (includes Pocket Utama __main__ when custom pockets exist)',
    inputSchema: {
      type: 'object',
      properties: {
        workspaceId: { type: 'string' },
        accountId: { type: 'string' },
        includeArchived: { type: 'boolean' },
      },
    },
  },
  {
    name: 'create_pocket',
    description: 'Create a custom pocket inside an account to split money within the account',
    inputSchema: {
      type: 'object',
      required: ['accountId', 'name'],
      properties: {
        accountId: { type: 'string' },
        name: { type: 'string' },
        color: { type: 'string' },
      },
    },
  },
  {
    name: 'delete_pocket',
    description: 'Delete a custom pocket from an account (unlinks any goals pointing to it)',
    inputSchema: {
      type: 'object',
      required: ['pocketId'],
      properties: { pocketId: { type: 'string' } },
    },
  },
  {
    name: 'delete_account',
    description: 'Permanently delete an account along with all its transactions and goals',
    inputSchema: {
      type: 'object',
      required: ['accountId'],
      properties: { accountId: { type: 'string' } },
    },
  },
  {
    name: 'sync_admin_fees',
    description: 'Auto-generate monthly OUT admin fee transactions for accounts with adminFee enabled',
    inputSchema: { type: 'object', properties: { workspaceId: { type: 'string' } } },
  },
  {
    name: 'get_portfolio_summary',
    description: 'Get total balance and proportional percentage breakdown per account (pie chart telemetry)',
    inputSchema: { type: 'object', properties: { workspaceId: { type: 'string' } } },
  },
  // 4. Transactions, Move, Sub-Transactions, Checklist & Logs
  {
    name: 'list_transactions',
    description: 'List transactions at a folder level (parentId=null for root, or transaction ID for nested)',
    inputSchema: {
      type: 'object',
      required: ['accountId'],
      properties: {
        accountId: { type: 'string' },
        parentId: { type: ['string', 'null'] },
        includeArchived: { type: 'boolean' },
      },
    },
  },
  {
    name: 'create_transaction',
    description: 'Create IN/OUT transaction (supports unlimited nested parentId, optional checklist, and optional pocketAllocations)',
    inputSchema: {
      type: 'object',
      required: ['accountId', 'title', 'type', 'amount'],
      properties: {
        accountId: { type: 'string' },
        parentId: { type: ['string', 'null'] },
        title: { type: 'string' },
        type: { type: 'string', enum: ['in', 'out'] },
        amount: { type: 'number' },
        notes: { type: 'string' },
        checklistEnabled: { type: 'boolean' },
        month: { type: 'string' },
        date: { type: ['string', 'null'] },
        pocketAllocations: {
          type: 'array',
          description: 'Optional split across pockets (__main__ or custom pocket IDs); sum must be <= amount',
          items: {
            type: 'object',
            required: ['pocketId', 'amount'],
            properties: {
              pocketId: { type: 'string' },
              amount: { type: 'number' },
            },
          },
        },
      },
    },
  },
  {
    name: 'update_transaction',
    description: 'Update transaction title, amount, notes, checklistEnabled, month, date, or pocketAllocations (adds audit log)',
    inputSchema: {
      type: 'object',
      required: ['transactionId'],
      properties: {
        transactionId: { type: 'string' },
        title: { type: 'string' },
        amount: { type: 'number' },
        notes: { type: 'string' },
        checklistEnabled: { type: 'boolean' },
        month: { type: 'string' },
        date: { type: ['string', 'null'] },
        pocketAllocations: {
          type: 'array',
          description: 'Optional split across pockets (__main__ or custom pocket IDs); sum must be <= amount',
          items: {
            type: 'object',
            required: ['pocketId', 'amount'],
            properties: {
              pocketId: { type: 'string' },
              amount: { type: 'number' },
            },
          },
        },
      },
    },
  },
  {
    name: 'move_funds',
    description: 'Move funds between two accounts (auto-generates OUT on source and IN on target)',
    inputSchema: {
      type: 'object',
      required: ['fromAccountId', 'toAccountId', 'amount'],
      properties: {
        fromAccountId: { type: 'string' },
        toAccountId: { type: 'string' },
        amount: { type: 'number' },
        title: { type: 'string' },
        date: { type: 'string' },
      },
    },
  },
  {
    name: 'toggle_transaction_checklist',
    description: 'Toggle checklist transaction between draft (no date) and done (sets today date) + audit log',
    inputSchema: {
      type: 'object',
      required: ['transactionId'],
      properties: { transactionId: { type: 'string' } },
    },
  },
  {
    name: 'archive_transaction',
    description: 'Archive or restore a transaction (archived=true to archive, false to restore) + audit log',
    inputSchema: {
      type: 'object',
      required: ['transactionId'],
      properties: { transactionId: { type: 'string' }, archived: { type: 'boolean' } },
    },
  },
  {
    name: 'delete_transaction',
    description: 'Permanently delete a transaction and all its nested sub-transactions',
    inputSchema: {
      type: 'object',
      required: ['transactionId'],
      properties: { transactionId: { type: 'string' } },
    },
  },
  {
    name: 'get_transaction_logs',
    description: 'Inspect the full activity audit log of a transaction',
    inputSchema: {
      type: 'object',
      required: ['transactionId'],
      properties: { transactionId: { type: 'string' } },
    },
  },
  // 5. Goals & Dynamic Gamified Milestones
  {
    name: 'list_goals',
    description: 'List goals with progress %, gamified level, rank, step-back status, and milestones',
    inputSchema: {
      type: 'object',
      properties: { workspaceId: { type: 'string' }, includeArchived: { type: 'boolean' } },
    },
  },
  {
    name: 'create_goal',
    description: 'Create a goal on an account or specific pocket (__main__ or pocketId) with automatic dynamic milestones',
    inputSchema: {
      type: 'object',
      required: ['accountId', 'title', 'targetAmount'],
      properties: {
        accountId: { type: 'string' },
        pocketId: { type: ['string', 'null'], description: 'Optional pocketId or __main__ for Pocket Utama; null for whole account' },
        title: { type: 'string' },
        targetAmount: { type: 'number' },
        monthlyIncrementOverride: { type: 'number' },
      },
    },
  },
  {
    name: 'update_goal',
    description: 'Update goal accountId, pocketId, title, targetAmount, or monthlyIncrementOverride',
    inputSchema: {
      type: 'object',
      required: ['goalId'],
      properties: {
        goalId: { type: 'string' },
        accountId: { type: 'string' },
        pocketId: { type: ['string', 'null'] },
        title: { type: 'string' },
        targetAmount: { type: 'number' },
        monthlyIncrementOverride: { type: 'number' },
      },
    },
  },
  {
    name: 'archive_goal',
    description: 'Archive or restore a goal (archived=true to archive, false to restore)',
    inputSchema: {
      type: 'object',
      required: ['goalId'],
      properties: { goalId: { type: 'string' }, archived: { type: 'boolean' } },
    },
  },
  {
    name: 'delete_goal',
    description: 'Permanently delete a goal',
    inputSchema: {
      type: 'object',
      required: ['goalId'],
      properties: { goalId: { type: 'string' } },
    },
  },
  // 6. Templates
  {
    name: 'list_templates',
    description: 'List transaction templates in the workspace',
    inputSchema: { type: 'object', properties: { workspaceId: { type: 'string' } } },
  },
  {
    name: 'create_template',
    description: 'Create a reusable transaction template (supports nested children items)',
    inputSchema: {
      type: 'object',
      required: ['name', 'items'],
      properties: {
        workspaceId: { type: 'string' },
        name: { type: 'string' },
        description: { type: 'string' },
        items: { type: 'array', items: { type: 'object' } },
      },
    },
  },
  {
    name: 'update_template',
    description: 'Update a transaction template name, description, or items',
    inputSchema: {
      type: 'object',
      required: ['templateId'],
      properties: {
        templateId: { type: 'string' },
        name: { type: 'string' },
        description: { type: 'string' },
        items: { type: 'array', items: { type: 'object' } },
      },
    },
  },
  {
    name: 'delete_template',
    description: 'Permanently delete a transaction template',
    inputSchema: {
      type: 'object',
      required: ['templateId'],
      properties: { templateId: { type: 'string' } },
    },
  },
  {
    name: 'apply_template',
    description: 'Apply a template to a target account and folder level (parentId=null for root)',
    inputSchema: {
      type: 'object',
      required: ['templateId', 'accountId'],
      properties: {
        templateId: { type: 'string' },
        accountId: { type: 'string' },
        parentId: { type: ['string', 'null'] },
        month: { type: 'string' },
      },
    },
  },
  // 7. Bills (Tagihan)
  {
    name: 'list_bill_groups',
    description:
      'List bill groups (Tagihan) with monthly schedule, paid/unpaid status, optional month/status filters, and summary totals',
    inputSchema: {
      type: 'object',
      properties: {
        workspaceId: { type: 'string' },
        month: { type: 'string', description: 'Optional YYYY-MM filter' },
        status: { type: 'string', enum: ['unpaid', 'paid', 'all'], description: 'Default all' },
      },
    },
  },
  {
    name: 'create_bill_group',
    description: 'Create a new bill group (Judul Tagihan) with its list of bill items',
    inputSchema: {
      type: 'object',
      required: ['title', 'items'],
      properties: {
        workspaceId: { type: 'string' },
        title: { type: 'string' },
        items: {
          type: 'array',
          items: {
            type: 'object',
            required: ['title', 'amount', 'dueDay'],
            properties: {
              title: { type: 'string' },
              amount: { type: 'number' },
              dueDay: { type: 'number' },
              month: { type: ['string', 'null'] },
              status: { type: 'string', enum: ['unpaid', 'paid'] },
              paidAt: { type: ['string', 'null'] },
              notes: { type: ['string', 'null'] },
            },
          },
        },
      },
    },
  },
  {
    name: 'update_bill_group',
    description: 'Update a bill group title or its list of bill items',
    inputSchema: {
      type: 'object',
      required: ['billGroupId'],
      properties: {
        billGroupId: { type: 'string' },
        title: { type: 'string' },
        items: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              id: { type: 'string' },
              title: { type: 'string' },
              amount: { type: 'number' },
              dueDay: { type: 'number' },
              month: { type: ['string', 'null'] },
              status: { type: 'string', enum: ['unpaid', 'paid'] },
              paidAt: { type: ['string', 'null'] },
              notes: { type: ['string', 'null'] },
            },
          },
        },
      },
    },
  },
  {
    name: 'update_bill_item_status',
    description:
      'Toggle or set a bill item status (paid/unpaid) without generating an OUT transaction or deducting account balance',
    inputSchema: {
      type: 'object',
      required: ['billGroupId', 'billItemId', 'status'],
      properties: {
        billGroupId: { type: 'string' },
        billItemId: { type: 'string' },
        status: { type: 'string', enum: ['paid', 'unpaid'] },
        paidAt: { type: ['string', 'null'] },
        notes: { type: ['string', 'null'] },
      },
    },
  },
  {
    name: 'delete_bill_group',
    description: 'Permanently delete a bill group',
    inputSchema: {
      type: 'object',
      required: ['billGroupId'],
      properties: { billGroupId: { type: 'string' } },
    },
  },
  {
    name: 'pay_bills',
    description: 'Generate OUT transactions for checked bill items from an authorized bill group',
    inputSchema: {
      type: 'object',
      required: ['accountId', 'billGroupId', 'billItemIds'],
      properties: {
        accountId: { type: 'string' },
        billGroupId: { type: 'string' },
        billItemIds: { type: 'array', items: { type: 'string' } },
        parentId: { type: ['string', 'null'] },
        checklistEnabled: { type: 'boolean' },
        month: { type: 'string' },
        date: { type: ['string', 'null'] },
      },
    },
  },
];

function normalizeTemplateItems(rawItems: Array<Record<string, unknown>>): TemplateItem[] {
  return rawItems.map((it) => ({
    id: String(it.id || uid('ti')),
    title: String(it.title || 'Untitled'),
    type: it.type === 'in' ? 'in' : 'out',
    amount: Number(it.amount || 0),
    checklistEnabled: Boolean(it.checklistEnabled),
    children: Array.isArray(it.children)
      ? normalizeTemplateItems(it.children as Array<Record<string, unknown>>)
      : undefined,
  }));
}

async function executeTool(
  env: Env,
  user: AuthenticatedUser,
  name: string,
  args: Record<string, unknown> = {}
) {
  const db = await loadState(env);
  const now = new Date().toISOString();
  const by = user.name;
  const userWorkspaces = db.workspaces.filter((w) => isWorkspaceMember(w, user.email));
  const authorizedWsIds = new Set(userWorkspaces.map((w) => w.id));

  // Auth & Workspace management
  if (name === 'whoami') {
    const activeWs = getAuthorizedWorkspace(db, user);
    return {
      user,
      activeWorkspaceId: activeWs?.id ?? null,
      accessibleWorkspaces: userWorkspaces.map((w) => ({ id: w.id, name: w.name, code: w.code })),
    };
  }

  if (name === 'list_workspaces') {
    const activeWs = getAuthorizedWorkspace(db, user);
    return { activeWorkspaceId: activeWs?.id ?? null, workspaces: userWorkspaces };
  }

  if (name === 'create_workspace') {
    const id = uid('ws');
    const ws = {
      id,
      name: String(args.name),
      code: `WS_${String(db.workspaces.length + 1).padStart(3, '0')}`,
      members: [{ email: user.email.toLowerCase(), name: user.name, invitedAt: now }],
      createdAt: now,
    };
    db.workspaces.push(ws);
    db.latestWorkspaceByEmail[user.email.toLowerCase()] = id;
    await saveState(env, db);
    return { created: ws };
  }

  if (name === 'update_workspace') {
    const ws = getAuthorizedWorkspace(db, user, String(args.workspaceId));
    if (!ws) return { error: 'Forbidden: workspace not found or access denied' };
    ws.name = String(args.name);
    await saveState(env, db);
    return { updated: ws };
  }

  if (name === 'switch_workspace') {
    const ws = getAuthorizedWorkspace(db, user, String(args.workspaceId));
    if (!ws) return { error: 'Forbidden: workspace not found or you are not a member' };
    db.latestWorkspaceByEmail[user.email.toLowerCase()] = ws.id;
    await saveState(env, db);
    return { activeWorkspace: ws };
  }

  if (name === 'invite_workspace_member') {
    const ws = getAuthorizedWorkspace(db, user, args.workspaceId as string | undefined);
    if (!ws) return { error: 'Forbidden: workspace not found or access denied' };
    const cleanEmail = String(args.email).trim().toLowerCase();
    if (!ws.members.some((m) => m.email.toLowerCase() === cleanEmail)) {
      ws.members.push({ email: cleanEmail, name: String(args.name).trim(), invitedAt: now });
      await saveState(env, db);
    }
    return { workspaceId: ws.id, members: ws.members };
  }

  if (name === 'remove_workspace_member') {
    const ws = getAuthorizedWorkspace(db, user, args.workspaceId as string | undefined);
    if (!ws) return { error: 'Forbidden: workspace not found or access denied' };
    const cleanEmail = String(args.email).trim().toLowerCase();
    ws.members = ws.members.filter((m) => m.email.toLowerCase() !== cleanEmail);
    await saveState(env, db);
    return { workspaceId: ws.id, members: ws.members };
  }

  const ws = getAuthorizedWorkspace(db, user, args.workspaceId as string | undefined);
  if (!ws) {
    return {
      error: `No accessible workspace found for ${user.email}. Use create_workspace or ask a member to invite you.`,
    };
  }

  switch (name) {
    // Accounts
    case 'list_accounts': {
      const includeArchived = Boolean(args.includeArchived);
      const wsPockets = (db.pockets ?? []).filter((p) => p.workspaceId === ws.id && !p.archived);
      return {
        workspaceId: ws.id,
        accounts: db.accounts
          .filter((a) => a.workspaceId === ws.id && (includeArchived || !a.archived))
          .map((a) => {
            const accPockets = wsPockets.filter((p) => p.accountId === a.id);
            return {
              ...a,
              currentBalance: computeBalance(a, db.transactions),
              pockets:
                accPockets.length > 0
                  ? [
                      {
                        id: MAIN_POCKET_ID,
                        name: 'Pocket Utama',
                        currentBalance: computePocketBalance(
                          MAIN_POCKET_ID,
                          a,
                          db.transactions,
                          accPockets
                        ),
                      },
                      ...accPockets.map((p) => ({
                        ...p,
                        currentBalance: computePocketBalance(
                          p.id,
                          a,
                          db.transactions,
                          accPockets
                        ),
                      })),
                    ]
                  : [],
            };
          }),
      };
    }
    case 'create_account': {
      const acc = {
        id: uid('acc'),
        workspaceId: ws.id,
        name: String(args.name),
        bank: String(args.bank || 'Bank'),
        initialBalance: Number(args.initialBalance || 0),
        accentColor: String(args.accentColor || '#0A0A0A'),
        adminFee: {
          enabled: Boolean(args.adminFeeEnabled),
          amount: Number(args.adminFeeAmount || 0),
          dayOfMonth: Math.min(28, Math.max(1, Number(args.adminFeeDayOfMonth || 25))),
        },
        archived: false,
        createdAt: now,
      };
      db.accounts.push(acc);
      await saveState(env, db);
      return { created: acc };
    }
    case 'update_account': {
      const acc = db.accounts.find((a) => a.id === args.accountId);
      if (!acc || !authorizedWsIds.has(acc.workspaceId)) {
        return { error: 'Forbidden: account not found or access denied' };
      }
      if (args.name !== undefined) acc.name = String(args.name);
      if (args.bank !== undefined) acc.bank = String(args.bank);
      if (args.accentColor !== undefined) acc.accentColor = String(args.accentColor);
      if (args.adminFeeEnabled !== undefined) acc.adminFee.enabled = Boolean(args.adminFeeEnabled);
      if (args.adminFeeAmount !== undefined) acc.adminFee.amount = Number(args.adminFeeAmount);
      if (args.adminFeeDayOfMonth !== undefined) {
        acc.adminFee.dayOfMonth = Math.min(28, Math.max(1, Number(args.adminFeeDayOfMonth)));
      }
      await saveState(env, db);
      return { updated: acc };
    }
    case 'archive_account': {
      const acc = db.accounts.find((a) => a.id === args.accountId);
      if (!acc || !authorizedWsIds.has(acc.workspaceId)) {
        return { error: 'Forbidden: account not found or access denied' };
      }
      acc.archived = args.archived !== undefined ? Boolean(args.archived) : true;
      await saveState(env, db);
      return { account: acc };
    }
    case 'delete_account': {
      const acc = db.accounts.find((a) => a.id === args.accountId);
      if (!acc || !authorizedWsIds.has(acc.workspaceId)) {
        return { error: 'Forbidden: account not found or access denied' };
      }
      db.accounts = db.accounts.filter((a) => a.id !== acc.id);
      db.transactions = db.transactions.filter((t) => t.accountId !== acc.id);
      db.goals = db.goals.filter((g) => g.accountId !== acc.id);
      await saveState(env, db);
      return { deletedAccountId: acc.id };
    }
    case 'sync_admin_fees': {
      const curMonth = currentMonthISO();
      const created: CashflowState['transactions'] = [];
      for (const acc of db.accounts) {
        if (
          acc.workspaceId !== ws.id ||
          acc.archived ||
          !acc.adminFee.enabled ||
          acc.adminFee.amount <= 0 ||
          acc.adminFee.lastGeneratedMonth === curMonth
        ) {
          continue;
        }
        const dayStr = String(Math.min(28, acc.adminFee.dayOfMonth)).padStart(2, '0');
        const tx = {
          id: uid('tx'),
          workspaceId: ws.id,
          accountId: acc.id,
          parentId: null,
          title: `Biaya Admin Bulanan — ${acc.name}`,
          type: 'out' as const,
          amount: acc.adminFee.amount,
          checklistEnabled: false,
          status: 'done' as const,
          month: curMonth,
          date: `${curMonth}-${dayStr}`,
          isAdminFee: true,
          archived: false,
          logs: [{ id: uid('log'), action: 'created (auto admin fee)', by, at: now }],
          createdAt: now,
        };
        db.transactions.push(tx);
        acc.adminFee.lastGeneratedMonth = curMonth;
        created.push(tx);
      }
      await saveState(env, db);
      return { generatedCount: created.length, transactions: created };
    }
    case 'get_portfolio_summary': {
      const active = db.accounts.filter((a) => a.workspaceId === ws.id && !a.archived);
      const items = active.map((a) => ({
        accountId: a.id,
        name: a.name,
        bank: a.bank,
        balance: computeBalance(a, db.transactions),
      }));
      const totalBalance = items.reduce((s, i) => s + i.balance, 0);
      const positiveTotal = items.filter((i) => i.balance > 0).reduce((s, i) => s + i.balance, 0);
      return {
        workspaceId: ws.id,
        totalBalance,
        breakdown: items.map((i) => ({
          ...i,
          percentage:
            positiveTotal > 0 && i.balance > 0
              ? Number(((i.balance / positiveTotal) * 100).toFixed(2))
              : 0,
        })),
      };
    }

    // Transactions
    case 'list_transactions': {
      const acc = db.accounts.find((a) => a.id === args.accountId);
      if (!acc || !authorizedWsIds.has(acc.workspaceId)) {
        return { error: 'Forbidden: account not found or access denied' };
      }
      const parentId = (args.parentId as string | null | undefined) ?? null;
      const includeArchived = Boolean(args.includeArchived);
      return {
        accountId: acc.id,
        parentId,
        transactions: db.transactions
          .filter(
            (t) =>
              t.accountId === acc.id &&
              t.parentId === parentId &&
              (includeArchived || !t.archived)
          )
          .map((t) => ({
            ...t,
            subTransactionCount: db.transactions.filter((c) => c.parentId === t.id && !c.archived)
              .length,
          })),
      };
    }
    case 'list_pockets': {
      const includeArchived = Boolean(args.includeArchived);
      const filterAccountId = args.accountId ? String(args.accountId) : null;
      const targetAccounts = db.accounts.filter(
        (a) =>
          a.workspaceId === ws.id &&
          !a.archived &&
          (!filterAccountId || a.id === filterAccountId)
      );
      const allPockets = (db.pockets ?? []).filter(
        (p) =>
          p.workspaceId === ws.id &&
          (includeArchived || !p.archived) &&
          (!filterAccountId || p.accountId === filterAccountId)
      );
      const result: Array<Record<string, unknown>> = [];
      for (const acc of targetAccounts) {
        const accPockets = allPockets.filter((p) => p.accountId === acc.id && !p.archived);
        if (accPockets.length > 0) {
          result.push({
            id: MAIN_POCKET_ID,
            workspaceId: ws.id,
            accountId: acc.id,
            accountName: acc.name,
            name: 'Pocket Utama',
            currentBalance: computePocketBalance(MAIN_POCKET_ID, acc, db.transactions, accPockets),
          });
        }
        for (const p of allPockets.filter((pk) => pk.accountId === acc.id)) {
          result.push({
            ...p,
            accountName: acc.name,
            currentBalance: computePocketBalance(p.id, acc, db.transactions, accPockets),
          });
        }
      }
      return { workspaceId: ws.id, pockets: result };
    }
    case 'create_pocket': {
      const acc = db.accounts.find((a) => a.id === args.accountId);
      if (!acc || !authorizedWsIds.has(acc.workspaceId)) {
        return { error: 'Forbidden: account not found or access denied' };
      }
      const pocket = {
        id: uid('pkt'),
        workspaceId: acc.workspaceId,
        accountId: acc.id,
        name: String(args.name).trim(),
        color: args.color ? String(args.color) : '#0ea5e9',
        archived: false,
        createdAt: now,
      };
      if (!db.pockets) db.pockets = [];
      db.pockets.push(pocket);
      await saveState(env, db);
      return { created: pocket };
    }
    case 'delete_pocket': {
      const pocket = (db.pockets ?? []).find((p) => p.id === args.pocketId);
      if (!pocket || !authorizedWsIds.has(pocket.workspaceId)) {
        return { error: 'Forbidden: pocket not found or access denied' };
      }
      db.pockets = (db.pockets ?? []).filter((p) => p.id !== pocket.id);
      db.goals = db.goals.map((g) => (g.pocketId === pocket.id ? { ...g, pocketId: null } : g));
      await saveState(env, db);
      return { deletedPocketId: pocket.id };
    }
    case 'create_transaction': {
      const acc = db.accounts.find((a) => a.id === args.accountId);
      if (!acc || !authorizedWsIds.has(acc.workspaceId)) {
        return { error: 'Forbidden: account not found or access denied' };
      }
      const checklistEnabled = Boolean(args.checklistEnabled);
      const txDate = (args.date as string | undefined) || todayISO();
      const txAmount = Number(args.amount);
      const rawAllocs = Array.isArray(args.pocketAllocations)
        ? (args.pocketAllocations as Array<{ pocketId: string; amount: number }>)
            .map((a) => ({ pocketId: String(a.pocketId), amount: Number(a.amount) || 0 }))
            .filter((a) => a.amount > 0)
        : undefined;
      if (rawAllocs && rawAllocs.reduce((s, a) => s + a.amount, 0) > txAmount) {
        return { error: 'Total pocketAllocations exceeds transaction amount' };
      }
      const tx = {
        id: uid('tx'),
        workspaceId: acc.workspaceId,
        accountId: acc.id,
        parentId: (args.parentId as string | null | undefined) ?? null,
        title: String(args.title),
        type: (args.type as 'in' | 'out') || 'out',
        amount: txAmount,
        notes: args.notes ? String(args.notes) : undefined,
        pocketAllocations: rawAllocs && rawAllocs.length > 0 ? rawAllocs : undefined,
        checklistEnabled,
        status: (checklistEnabled ? 'draft' : 'done') as 'draft' | 'done',
        month: (args.month as string | undefined) || txDate.slice(0, 7),
        date: checklistEnabled ? null : txDate,
        archived: false,
        logs: [{ id: uid('log'), action: 'created', by, at: now }],
        createdAt: now,
      };
      db.transactions.push(tx);
      await saveState(env, db);
      return { created: tx };
    }
    case 'update_transaction': {
      const tx = db.transactions.find((t) => t.id === args.transactionId);
      if (!tx || !authorizedWsIds.has(tx.workspaceId)) {
        return { error: 'Forbidden: transaction not found or access denied' };
      }
      const nextAmount = args.amount !== undefined ? Number(args.amount) : tx.amount;
      if (args.pocketAllocations !== undefined) {
        const rawAllocs = Array.isArray(args.pocketAllocations)
          ? (args.pocketAllocations as Array<{ pocketId: string; amount: number }>)
              .map((a) => ({ pocketId: String(a.pocketId), amount: Number(a.amount) || 0 }))
              .filter((a) => a.amount > 0)
          : [];
        if (rawAllocs.reduce((s, a) => s + a.amount, 0) > nextAmount) {
          return { error: 'Total pocketAllocations exceeds transaction amount' };
        }
        tx.pocketAllocations = rawAllocs.length > 0 ? rawAllocs : undefined;
      }
      if (args.title !== undefined) tx.title = String(args.title);
      if (args.amount !== undefined) tx.amount = nextAmount;
      if (args.notes !== undefined) tx.notes = String(args.notes);
      if (args.month !== undefined) tx.month = String(args.month);
      if (args.date !== undefined) tx.date = args.date as string | null;
      if (args.checklistEnabled !== undefined) {
        tx.checklistEnabled = Boolean(args.checklistEnabled);
        if (!tx.checklistEnabled) {
          tx.status = 'done';
          tx.date = tx.date || todayISO();
        }
      }
      tx.logs.push({ id: uid('log'), action: 'updated', by, at: now });
      await saveState(env, db);
      return { updated: tx };
    }
    case 'move_funds': {
      const fromAcc = db.accounts.find((a) => a.id === args.fromAccountId);
      const toAcc = db.accounts.find((a) => a.id === args.toAccountId);
      if (
        !fromAcc ||
        !toAcc ||
        !authorizedWsIds.has(fromAcc.workspaceId) ||
        !authorizedWsIds.has(toAcc.workspaceId)
      ) {
        return { error: 'Forbidden: source or target account not found or access denied' };
      }
      const amt = Number(args.amount);
      const title = String(args.title || 'Transfer Antar Rekening');
      const pairId = uid('move');
      const d = (args.date as string | undefined) || todayISO();
      const outTx = {
        id: uid('tx'),
        workspaceId: fromAcc.workspaceId,
        accountId: fromAcc.id,
        parentId: null,
        title: `${title} → ${toAcc.name}`,
        type: 'out' as const,
        amount: amt,
        checklistEnabled: false,
        status: 'done' as const,
        month: d.slice(0, 7),
        date: d,
        movePairId: pairId,
        moveTargetAccountId: toAcc.id,
        archived: false,
        logs: [{ id: uid('log'), action: 'created (move out)', by, at: now }],
        createdAt: now,
      };
      const inTx = {
        id: uid('tx'),
        workspaceId: toAcc.workspaceId,
        accountId: toAcc.id,
        parentId: null,
        title: `${title} ← ${fromAcc.name}`,
        type: 'in' as const,
        amount: amt,
        checklistEnabled: false,
        status: 'done' as const,
        month: d.slice(0, 7),
        date: d,
        movePairId: pairId,
        moveTargetAccountId: fromAcc.id,
        archived: false,
        logs: [{ id: uid('log'), action: 'created (move in)', by, at: now }],
        createdAt: now,
      };
      db.transactions.push(outTx, inTx);
      await saveState(env, db);
      return { outTransaction: outTx, inTransaction: inTx };
    }
    case 'toggle_transaction_checklist': {
      const tx = db.transactions.find((t) => t.id === args.transactionId);
      if (!tx || !authorizedWsIds.has(tx.workspaceId)) {
        return { error: 'Forbidden: transaction not found or access denied' };
      }
      tx.checklistEnabled = true;
      tx.status = tx.status === 'done' ? 'draft' : 'done';
      tx.date = tx.status === 'done' ? todayISO() : null;
      tx.logs.push({
        id: uid('log'),
        action: tx.status === 'done' ? 'marked as done' : 'marked as draft',
        by,
        at: now,
      });
      await saveState(env, db);
      return { transaction: tx };
    }
    case 'archive_transaction': {
      const tx = db.transactions.find((t) => t.id === args.transactionId);
      if (!tx || !authorizedWsIds.has(tx.workspaceId)) {
        return { error: 'Forbidden: transaction not found or access denied' };
      }
      const archived = args.archived !== undefined ? Boolean(args.archived) : true;
      tx.archived = archived;
      tx.logs.push({
        id: uid('log'),
        action: archived ? 'archived' : 'restored',
        by,
        at: now,
      });
      await saveState(env, db);
      return { transaction: tx };
    }
    case 'delete_transaction': {
      const tx = db.transactions.find((t) => t.id === args.transactionId);
      if (!tx || !authorizedWsIds.has(tx.workspaceId)) {
        return { error: 'Forbidden: transaction not found or access denied' };
      }
      const toDelete = new Set<string>([tx.id]);
      let added = true;
      while (added) {
        added = false;
        for (const t of db.transactions) {
          if (t.parentId && toDelete.has(t.parentId) && !toDelete.has(t.id)) {
            toDelete.add(t.id);
            added = true;
          }
        }
      }
      db.transactions = db.transactions.filter((t) => !toDelete.has(t.id));
      await saveState(env, db);
      return { deletedIds: Array.from(toDelete) };
    }
    case 'get_transaction_logs': {
      const tx = db.transactions.find((t) => t.id === args.transactionId);
      if (!tx || !authorizedWsIds.has(tx.workspaceId)) {
        return { error: 'Forbidden: transaction not found or access denied' };
      }
      return { transactionId: tx.id, title: tx.title, logs: tx.logs };
    }

    // Goals
    case 'list_goals': {
      const includeArchived = Boolean(args.includeArchived);
      return {
        workspaceId: ws.id,
        goals: db.goals
          .filter((g) => g.workspaceId === ws.id && (includeArchived || !g.archived))
          .map((g) => {
            const acc = db.accounts.find((a) => a.id === g.accountId);
            return acc ? computeGoalProgress(g, acc, db.transactions, db.pockets ?? []) : g;
          }),
      };
    }
    case 'create_goal': {
      const acc = db.accounts.find((a) => a.id === args.accountId);
      if (!acc || !authorizedWsIds.has(acc.workspaceId)) {
        return { error: 'Forbidden: account not found or access denied' };
      }
      const pocketId = args.pocketId ? String(args.pocketId) : null;
      const accPockets = (db.pockets ?? []).filter((p) => p.accountId === acc.id && !p.archived);
      const bal = pocketId
        ? computePocketBalance(pocketId, acc, db.transactions, accPockets)
        : computeBalance(acc, db.transactions);
      const goal = {
        id: uid('goal'),
        workspaceId: acc.workspaceId,
        accountId: acc.id,
        pocketId,
        title: String(args.title),
        targetAmount: Number(args.targetAmount),
        monthlyIncrementOverride: args.monthlyIncrementOverride
          ? Number(args.monthlyIncrementOverride)
          : undefined,
        allocatedAmount: 0,
        highestReachedMilestone: bal,
        archived: false,
        createdAt: now,
      };
      db.goals.push(goal);
      await saveState(env, db);
      return { created: computeGoalProgress(goal, acc, db.transactions, db.pockets ?? []) };
    }
    case 'update_goal': {
      const goal = db.goals.find((g) => g.id === args.goalId);
      if (!goal || !authorizedWsIds.has(goal.workspaceId)) {
        return { error: 'Forbidden: goal not found or access denied' };
      }
      const accountChanged = Boolean(args.accountId && String(args.accountId) !== goal.accountId);
      const pocketChanged =
        args.pocketId !== undefined &&
        ((args.pocketId ? String(args.pocketId) : null) !== (goal.pocketId ?? null));
      if (args.accountId !== undefined) goal.accountId = String(args.accountId);
      if (args.pocketId !== undefined) {
        goal.pocketId = args.pocketId ? String(args.pocketId) : null;
      }
      if (accountChanged || pocketChanged) {
        goal.allocatedAmount = 0;
        goal.highestReachedMilestone = 0;
      }
      if (args.title !== undefined) goal.title = String(args.title);
      if (args.targetAmount !== undefined) goal.targetAmount = Number(args.targetAmount);
      if (args.monthlyIncrementOverride !== undefined) {
        goal.monthlyIncrementOverride = Number(args.monthlyIncrementOverride) || undefined;
      }
      await saveState(env, db);
      const acc = db.accounts.find((a) => a.id === goal.accountId);
      return {
        updated: acc ? computeGoalProgress(goal, acc, db.transactions, db.pockets ?? []) : goal,
      };
    }
    case 'archive_goal': {
      const goal = db.goals.find((g) => g.id === args.goalId);
      if (!goal || !authorizedWsIds.has(goal.workspaceId)) {
        return { error: 'Forbidden: goal not found or access denied' };
      }
      goal.archived = args.archived !== undefined ? Boolean(args.archived) : true;
      await saveState(env, db);
      return { goal };
    }
    case 'delete_goal': {
      const goal = db.goals.find((g) => g.id === args.goalId);
      if (!goal || !authorizedWsIds.has(goal.workspaceId)) {
        return { error: 'Forbidden: goal not found or access denied' };
      }
      db.goals = db.goals.filter((g) => g.id !== goal.id);
      await saveState(env, db);
      return { deletedGoalId: goal.id };
    }

    // Templates
    case 'list_templates':
      return { workspaceId: ws.id, templates: db.templates.filter((t) => t.workspaceId === ws.id) };
    case 'create_template': {
      const tpl = {
        id: uid('tpl'),
        workspaceId: ws.id,
        name: String(args.name),
        description: args.description ? String(args.description) : undefined,
        items: normalizeTemplateItems((args.items as Array<Record<string, unknown>>) || []),
        createdAt: now,
      };
      db.templates.push(tpl);
      await saveState(env, db);
      return { created: tpl };
    }
    case 'update_template': {
      const tpl = db.templates.find((t) => t.id === args.templateId);
      if (!tpl || !authorizedWsIds.has(tpl.workspaceId)) {
        return { error: 'Forbidden: template not found or access denied' };
      }
      if (args.name !== undefined) tpl.name = String(args.name);
      if (args.description !== undefined) tpl.description = String(args.description);
      if (Array.isArray(args.items)) {
        tpl.items = normalizeTemplateItems(args.items as Array<Record<string, unknown>>);
      }
      await saveState(env, db);
      return { updated: tpl };
    }
    case 'delete_template': {
      const tpl = db.templates.find((t) => t.id === args.templateId);
      if (!tpl || !authorizedWsIds.has(tpl.workspaceId)) {
        return { error: 'Forbidden: template not found or access denied' };
      }
      db.templates = db.templates.filter((t) => t.id !== tpl.id);
      await saveState(env, db);
      return { deletedTemplateId: tpl.id };
    }
    case 'apply_template': {
      const tpl = db.templates.find((t) => t.id === args.templateId);
      const acc = db.accounts.find((a) => a.id === args.accountId);
      if (
        !tpl ||
        !acc ||
        !authorizedWsIds.has(tpl.workspaceId) ||
        !authorizedWsIds.has(acc.workspaceId)
      ) {
        return { error: 'Forbidden: template or account not found or access denied' };
      }
      const curMonth = (args.month as string | undefined) || currentMonthISO();
      const today = todayISO();
      const generated: CashflowState['transactions'] = [];

      const walk = (list: TemplateItem[], pId: string | null) => {
        for (const item of list) {
          const newId = uid('tx');
          const tx = {
            id: newId,
            workspaceId: acc.workspaceId,
            accountId: acc.id,
            parentId: pId,
            title: item.title,
            type: item.type,
            amount: item.amount,
            checklistEnabled: item.checklistEnabled,
            status: (item.checklistEnabled ? 'draft' : 'done') as 'draft' | 'done',
            month: curMonth,
            date: item.checklistEnabled ? null : today,
            archived: false,
            logs: [{ id: uid('log'), action: 'created (from template)', by, at: now }],
            createdAt: now,
          };
          db.transactions.push(tx);
          generated.push(tx);
          if (item.children?.length) walk(item.children, newId);
        }
      };

      walk(tpl.items, (args.parentId as string | null | undefined) ?? null);
      await saveState(env, db);
      return { appliedCount: generated.length, transactions: generated };
    }

    // Bills (Tagihan)
    case 'list_bill_groups': {
      const filterMonth = typeof args.month === 'string' && args.month.trim() ? args.month.trim() : null;
      const filterStatus =
        args.status === 'paid' || args.status === 'unpaid' ? args.status : 'all';

      let rootTotal = 0;
      let rootPaid = 0;
      let rootUnpaid = 0;
      let rootCount = 0;
      let rootUnpaidCount = 0;

      const groups = db.billGroups
        .filter((b) => b.workspaceId === ws.id)
        .map((group) => {
          const normalizedItems = group.items
            .map((it) => {
              const status: 'paid' | 'unpaid' = it.status === 'paid' ? 'paid' : 'unpaid';
              return {
                ...it,
                month: it.month ?? null,
                status,
                paidAt: it.paidAt ?? null,
                notes: it.notes ?? null,
              };
            })
            .filter((it) => {
              if (filterMonth && it.month !== filterMonth) return false;
              if (filterStatus !== 'all' && it.status !== filterStatus) return false;
              return true;
            });

          const totalAmount = normalizedItems.reduce((s, i) => s + i.amount, 0);
          const paidAmount = normalizedItems
            .filter((i) => i.status === 'paid')
            .reduce((s, i) => s + i.amount, 0);
          const unpaidAmount = totalAmount - paidAmount;
          const unpaidCount = normalizedItems.filter((i) => i.status === 'unpaid').length;

          rootTotal += totalAmount;
          rootPaid += paidAmount;
          rootUnpaid += unpaidAmount;
          rootCount += normalizedItems.length;
          rootUnpaidCount += unpaidCount;

          return {
            ...group,
            items: normalizedItems,
            summary: {
              totalAmount,
              paidAmount,
              unpaidAmount,
              itemCount: normalizedItems.length,
              unpaidCount,
            },
          };
        });

      return {
        workspaceId: ws.id,
        summary: {
          totalAmount: rootTotal,
          paidAmount: rootPaid,
          unpaidAmount: rootUnpaid,
          itemCount: rootCount,
          unpaidCount: rootUnpaidCount,
        },
        billGroups: groups,
      };
    }
    case 'create_bill_group': {
      const rawItems = (args.items as Array<Record<string, unknown>>) || [];
      const group = {
        id: uid('bill'),
        workspaceId: ws.id,
        title: String(args.title),
        items: rawItems.map((it) => {
          const status: 'paid' | 'unpaid' = it.status === 'paid' ? 'paid' : 'unpaid';
          return {
            id: uid('bi'),
            title: String(it.title || 'Tagihan'),
            amount: Number(it.amount || 0),
            dueDay: Math.min(31, Math.max(1, Number(it.dueDay || 1))),
            month: typeof it.month === 'string' && it.month ? it.month : null,
            status,
            paidAt:
              typeof it.paidAt === 'string' && it.paidAt
                ? it.paidAt
                : status === 'paid'
                  ? todayISO()
                  : null,
            notes: typeof it.notes === 'string' && it.notes ? it.notes : null,
          };
        }),
        createdAt: now,
      };
      db.billGroups.push(group);
      await saveState(env, db);
      return { created: group };
    }
    case 'update_bill_group': {
      const group = db.billGroups.find((g) => g.id === args.billGroupId);
      if (!group || !authorizedWsIds.has(group.workspaceId)) {
        return { error: 'Forbidden: bill group not found or access denied' };
      }
      if (args.title !== undefined) group.title = String(args.title);
      if (Array.isArray(args.items)) {
        group.items = (args.items as Array<Record<string, unknown>>).map((it) => {
          const status: 'paid' | 'unpaid' = it.status === 'paid' ? 'paid' : 'unpaid';
          return {
            id: String(it.id || uid('bi')),
            title: String(it.title || 'Tagihan'),
            amount: Number(it.amount || 0),
            dueDay: Math.min(31, Math.max(1, Number(it.dueDay || 1))),
            month: typeof it.month === 'string' && it.month ? it.month : null,
            status,
            paidAt:
              typeof it.paidAt === 'string' && it.paidAt
                ? it.paidAt
                : status === 'paid'
                  ? todayISO()
                  : null,
            notes: typeof it.notes === 'string' && it.notes ? it.notes : null,
          };
        });
      }
      await saveState(env, db);
      return { updated: group };
    }
    case 'update_bill_item_status': {
      const group = db.billGroups.find((g) => g.id === args.billGroupId);
      if (!group || !authorizedWsIds.has(group.workspaceId)) {
        return { error: 'Forbidden: bill group not found or access denied' };
      }
      const item = group.items.find((i) => i.id === args.billItemId);
      if (!item) {
        return { error: 'Bill item not found' };
      }
      const nextStatus: 'paid' | 'unpaid' = args.status === 'paid' ? 'paid' : 'unpaid';
      item.status = nextStatus;
      item.paidAt =
        nextStatus === 'paid'
          ? (typeof args.paidAt === 'string' && args.paidAt ? args.paidAt : todayISO())
          : null;
      if (args.notes !== undefined) {
        item.notes = typeof args.notes === 'string' && args.notes ? args.notes : null;
      }
      await saveState(env, db);
      return { billGroupId: group.id, item };
    }
    case 'delete_bill_group': {
      const group = db.billGroups.find((g) => g.id === args.billGroupId);
      if (!group || !authorizedWsIds.has(group.workspaceId)) {
        return { error: 'Forbidden: bill group not found or access denied' };
      }
      db.billGroups = db.billGroups.filter((g) => g.id !== group.id);
      await saveState(env, db);
      return { deletedBillGroupId: group.id };
    }
    case 'pay_bills': {
      const acc = db.accounts.find((a) => a.id === args.accountId);
      const group = db.billGroups.find((g) => g.id === args.billGroupId);
      if (
        !acc ||
        !group ||
        !authorizedWsIds.has(acc.workspaceId) ||
        !authorizedWsIds.has(group.workspaceId)
      ) {
        return { error: 'Forbidden: account or bill group not found or access denied' };
      }
      const ids = (args.billItemIds as string[]) || [];
      const selected = group.items.filter((i) => ids.includes(i.id));
      const checklistEnabled = Boolean(args.checklistEnabled);
      const d = (args.date as string | undefined) || todayISO();
      const month = (args.month as string | undefined) || d.slice(0, 7);

      // Mark selected bill items as paid
      for (const item of group.items) {
        if (ids.includes(item.id)) {
          item.status = 'paid';
          item.paidAt = d;
        }
      }

      const created = selected.map((item) => ({
        id: uid('tx'),
        workspaceId: acc.workspaceId,
        accountId: acc.id,
        parentId: (args.parentId as string | null | undefined) ?? null,
        title: item.title,
        type: 'out' as const,
        amount: item.amount,
        checklistEnabled,
        status: (checklistEnabled ? 'draft' : 'done') as 'draft' | 'done',
        month,
        date: checklistEnabled ? null : d,
        billGroupId: group.id,
        billItemId: item.id,
        archived: false,
        logs: [{ id: uid('log'), action: 'created (from tagihan)', by, at: now }],
        createdAt: now,
      }));
      db.transactions.push(...created);
      await saveState(env, db);
      return { generatedCount: created.length, transactions: created, updatedBillGroup: group };
    }
    default:
      return { error: `Unknown tool: ${name}` };
  }
}

const GOOGLE_CLIENT_ID = '625304870566-58rem7tnuoipiu4oak0p7kgkakuj2h2b.apps.googleusercontent.com';

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, PUT, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization, Mcp-Session-Id',
};

async function verifyPkce(codeVerifier: string, codeChallenge: string): Promise<boolean> {
  const data = new TextEncoder().encode(codeVerifier);
  const digest = await crypto.subtle.digest('SHA-256', data);
  const base64 = btoa(String.fromCharCode(...new Uint8Array(digest)))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
  return base64 === codeChallenge || codeVerifier === codeChallenge;
}

function renderOAuthAuthorizeHtml(params: {
  redirectUri: string;
  state: string;
  codeChallenge: string;
  clientId: string;
}): string {
  const safeRedirect = JSON.stringify(params.redirectUri);
  const safeState = JSON.stringify(params.state);
  const safeChallenge = JSON.stringify(params.codeChallenge);
  return `<!doctype html>
<html lang="id">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>HALDEN // Authorize MCP Access</title>
  <script src="https://accounts.google.com/gsi/client" async defer></script>
  <style>
    body { font-family: Inter, -apple-system, sans-serif; background: #FAFAFA; color: #0A0A0A; margin: 0; display: flex; min-height: 100vh; align-items: center; justify-content: center; padding: 20px; }
    .card { background: #fff; border: 1px solid #0A0A0A; max-width: 420px; width: 100%; padding: 32px; }
    .mono { font-family: ui-monospace, monospace; font-size: 11px; color: #737373; letter-spacing: 0.14em; text-transform: uppercase; }
    h1 { font-size: 20px; font-weight: 500; margin: 8px 0 12px; }
    p { font-size: 13px; color: #525252; line-height: 1.5; margin-bottom: 24px; }
    .err { color: #dc2626; font-size: 12px; margin-top: 12px; }
  </style>
</head>
<body>
  <div class="card">
    <div class="mono">HALDEN // MCP OAUTH 2.0</div>
    <h1>Authorize Workspace Cashflow MCP</h1>
    <p>Sign in with your Google account to grant scoped access to your workspaces only.</p>
    <div id="gsi-btn"></div>
    <div id="err" class="err"></div>
  </div>
  <script>
    const REDIRECT_URI = ${safeRedirect};
    const STATE = ${safeState};
    const CODE_CHALLENGE = ${safeChallenge};

    function initGsi() {
      if (!window.google?.accounts?.id) {
        setTimeout(initGsi, 200);
        return;
      }
      window.google.accounts.id.initialize({
        client_id: ${JSON.stringify(GOOGLE_CLIENT_ID)},
        callback: async (response) => {
          try {
            const res = await fetch('/oauth/approve', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                idToken: response.credential,
                redirectUri: REDIRECT_URI,
                codeChallenge: CODE_CHALLENGE
              })
            });
            const data = await res.json();
            if (!res.ok || !data.code) {
              document.getElementById('err').textContent = data.error || 'Authorization failed';
              return;
            }
            const target = new URL(REDIRECT_URI);
            target.searchParams.set('code', data.code);
            if (STATE) target.searchParams.set('state', STATE);
            window.location.href = target.toString();
          } catch (e) {
            document.getElementById('err').textContent = 'Network error during authorization';
          }
        }
      });
      window.google.accounts.id.renderButton(document.getElementById('gsi-btn'), {
        theme: 'filled_black',
        size: 'large',
        width: 320,
        text: 'continue_with'
      });
    }
    initGsi();
  </script>
</body>
</html>`;
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: CORS });
    }

    const url = new URL(request.url);

    if (url.pathname === '/health') {
      return Response.json(
        {
          status: 'ok',
          service: 'workspace-cashflow-worker',
          authMode: 'oauth2-and-user-scoped-bearer',
          toolsCount: TOOLS.length,
          d1Bound: Boolean(env.CASHFLOW_DB),
        },
        { headers: CORS }
      );
    }

    const origin = url.origin;

    // MCP OAuth 2.0 Discovery (RFC 9728 & RFC 8414)
    if (
      url.pathname === '/.well-known/oauth-protected-resource' ||
      url.pathname === '/.well-known/oauth-protected-resource/mcp'
    ) {
      return Response.json(
        {
          resource: `${origin}/mcp`,
          authorization_servers: [origin],
          bearer_methods_supported: ['header'],
        },
        { headers: CORS }
      );
    }

    if (url.pathname === '/.well-known/oauth-authorization-server') {
      return Response.json(
        {
          issuer: origin,
          authorization_endpoint: `${origin}/oauth/authorize`,
          token_endpoint: `${origin}/oauth/token`,
          registration_endpoint: `${origin}/oauth/register`,
          response_types_supported: ['code'],
          grant_types_supported: ['authorization_code'],
          code_challenge_methods_supported: ['S256', 'plain'],
          token_endpoint_auth_methods_supported: ['none', 'client_secret_post', 'client_secret_basic'],
        },
        { headers: CORS }
      );
    }

    if (url.pathname === '/oauth/register' && request.method === 'POST') {
      const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
      return Response.json(
        {
          client_id: uid('hwc_client'),
          client_secret: uid('hwc_secret'),
          client_id_issued_at: Math.floor(Date.now() / 1000),
          redirect_uris: body.redirect_uris || [],
          token_endpoint_auth_method: 'none',
          grant_types: ['authorization_code'],
          response_types: ['code'],
        },
        { status: 201, headers: CORS }
      );
    }

    if (url.pathname === '/oauth/authorize' && request.method === 'GET') {
      const redirectUri = url.searchParams.get('redirect_uri') || '';
      const state = url.searchParams.get('state') || '';
      const codeChallenge = url.searchParams.get('code_challenge') || '';
      const clientId = url.searchParams.get('client_id') || '';
      return new Response(
        renderOAuthAuthorizeHtml({ redirectUri, state, codeChallenge, clientId }),
        { headers: { 'Content-Type': 'text/html; charset=utf-8' } }
      );
    }

    if (url.pathname === '/oauth/approve' && request.method === 'POST') {
      const body = (await request.json().catch(() => ({}))) as {
        idToken?: string;
        redirectUri?: string;
        codeChallenge?: string;
      };
      if (!body.idToken) {
        return Response.json({ error: 'idToken required' }, { status: 400, headers: CORS });
      }
      const user = await verifyGoogleIdToken(body.idToken);
      if (!user) {
        return Response.json({ error: 'Invalid Google ID token' }, { status: 401, headers: CORS });
      }
      const code = uid('hwc_code');
      const now = new Date().toISOString();
      if (env.CASHFLOW_DB) {
        await ensureTables(env.CASHFLOW_DB);
        await env.CASHFLOW_DB.prepare(
          'INSERT INTO oauth_codes (code, email, name, redirect_uri, code_challenge, created_at) VALUES (?, ?, ?, ?, ?, ?)'
        )
          .bind(code, user.email, user.name, body.redirectUri || '', body.codeChallenge || '', now)
          .run();
      }
      return Response.json({ code }, { headers: CORS });
    }

    if (url.pathname === '/oauth/token' && request.method === 'POST') {
      const contentType = request.headers.get('Content-Type') || '';
      let params: Record<string, string> = {};
      if (contentType.includes('application/x-www-form-urlencoded')) {
        const text = await request.text();
        params = Object.fromEntries(new URLSearchParams(text).entries());
      } else {
        params = (await request.json().catch(() => ({}))) as Record<string, string>;
      }
      const code = params.code || '';
      const codeVerifier = params.code_verifier || '';
      if (!code || !env.CASHFLOW_DB) {
        return Response.json({ error: 'invalid_grant' }, { status: 400, headers: CORS });
      }
      await ensureTables(env.CASHFLOW_DB);
      const row = await env.CASHFLOW_DB.prepare(
        'SELECT email, name, code_challenge FROM oauth_codes WHERE code = ?'
      )
        .bind(code)
        .first<{ email: string; name: string; code_challenge: string }>();

      if (!row) {
        return Response.json({ error: 'invalid_grant' }, { status: 400, headers: CORS });
      }
      if (row.code_challenge && codeVerifier) {
        const ok = await verifyPkce(codeVerifier, row.code_challenge);
        if (!ok) {
          return Response.json({ error: 'invalid_grant' }, { status: 400, headers: CORS });
        }
      }
      await env.CASHFLOW_DB.prepare('DELETE FROM oauth_codes WHERE code = ?').bind(code).run();
      const accessToken = await issueUserToken(env, { email: row.email, name: row.name });
      return Response.json(
        {
          access_token: accessToken,
          token_type: 'Bearer',
          expires_in: 2592000,
        },
        { headers: CORS }
      );
    }

    if (url.pathname === '/api/auth/token' && request.method === 'POST') {
      const body = (await request.json().catch(() => ({}))) as { idToken?: string };
      if (!body.idToken) {
        return Response.json({ error: 'idToken is required' }, { status: 400, headers: CORS });
      }
      const user = await verifyGoogleIdToken(body.idToken);
      if (!user) {
        return Response.json({ error: 'Invalid Google ID token' }, { status: 401, headers: CORS });
      }
      const token = await issueUserToken(env, user);
      return Response.json({ token, user }, { headers: CORS });
    }

    if (url.pathname === '/api/state') {
      const user = await resolveBearerUser(env, request);
      if (!user) {
        return Response.json({ error: 'Unauthorized' }, { status: 401, headers: CORS });
      }
      if (request.method === 'GET') {
        const state = await loadState(env);
        const accessibleWs = state.workspaces.filter((w) => isWorkspaceMember(w, user.email));
        const wsIds = new Set(accessibleWs.map((w) => w.id));
        return Response.json(
          {
            ...state,
            workspaces: accessibleWs,
            accounts: state.accounts.filter((a) => wsIds.has(a.workspaceId)),
            transactions: state.transactions.filter((t) => wsIds.has(t.workspaceId)),
            goals: state.goals.filter((g) => wsIds.has(g.workspaceId)),
            templates: state.templates.filter((t) => wsIds.has(t.workspaceId)),
            billGroups: state.billGroups.filter((b) => wsIds.has(b.workspaceId)),
            categories: (state.categories || []).filter((c) => wsIds.has(c.workspaceId)),
            pockets: (state.pockets || []).filter((p) => wsIds.has(p.workspaceId)),
          },
          { headers: CORS }
        );
      }
      if (request.method === 'PUT') {
        const incoming = (await request.json()) as Partial<CashflowState>;
        const db = await loadState(env);
        const email = user.email.toLowerCase();

        // Only accept workspaces where the authenticated user is a member
        const incomingUserWs = (incoming.workspaces || []).filter((w) =>
          isWorkspaceMember(w, email)
        );
        const incomingWsIds = new Set(incomingUserWs.map((w) => w.id));

        // Preserve workspaces this user is NOT a member of (and their data)
        const otherWs = db.workspaces.filter((w) => !isWorkspaceMember(w, email));
        const otherWsIds = new Set(otherWs.map((w) => w.id));

        db.workspaces = [...otherWs, ...incomingUserWs];
        db.accounts = [
          ...db.accounts.filter((a) => otherWsIds.has(a.workspaceId)),
          ...(incoming.accounts || []).filter((a) => incomingWsIds.has(a.workspaceId)),
        ];
        db.transactions = [
          ...db.transactions.filter((t) => otherWsIds.has(t.workspaceId)),
          ...(incoming.transactions || []).filter((t) => incomingWsIds.has(t.workspaceId)),
        ];
        db.goals = [
          ...db.goals.filter((g) => otherWsIds.has(g.workspaceId)),
          ...(incoming.goals || []).filter((g) => incomingWsIds.has(g.workspaceId)),
        ];
        db.templates = [
          ...db.templates.filter((t) => otherWsIds.has(t.workspaceId)),
          ...(incoming.templates || []).filter((t) => incomingWsIds.has(t.workspaceId)),
        ];
        db.billGroups = [
          ...db.billGroups.filter((b) => otherWsIds.has(b.workspaceId)),
          ...(incoming.billGroups || []).filter((b) => incomingWsIds.has(b.workspaceId)),
        ];
        db.categories = [
          ...(db.categories || []).filter((c) => otherWsIds.has(c.workspaceId)),
          ...(incoming.categories || []).filter((c) => incomingWsIds.has(c.workspaceId)),
        ];
        db.pockets = [
          ...(db.pockets || []).filter((p) => otherWsIds.has(p.workspaceId)),
          ...(incoming.pockets || []).filter((p) => incomingWsIds.has(p.workspaceId)),
        ];
        if (incoming.latestWorkspaceByEmail?.[email]) {
          db.latestWorkspaceByEmail[email] = incoming.latestWorkspaceByEmail[email];
        }

        await saveState(env, db);
        return Response.json({ ok: true, workspaceCount: incomingUserWs.length }, { headers: CORS });
      }
    }

    if (url.pathname === '/mcp' && request.method === 'POST') {
      const user = await resolveBearerUser(env, request);
      if (!user) {
        return Response.json(
          {
            jsonrpc: '2.0',
            id: null,
            error: {
              code: -32001,
              message:
                'Unauthorized. Provide Authorization: Bearer <personal-mcp-token> or authenticate via OAuth 2.0.',
            },
          },
          {
            status: 401,
            headers: {
              ...CORS,
              'WWW-Authenticate': `Bearer resource_metadata="${origin}/.well-known/oauth-protected-resource"`,
            },
          }
        );
      }

      const rpc = (await request.json()) as {
        jsonrpc: string;
        id?: string | number | null;
        method: string;
        params?: Record<string, unknown>;
      };

      if (rpc.method === 'initialize') {
        return Response.json(
          {
            jsonrpc: '2.0',
            id: rpc.id ?? null,
            result: {
              protocolVersion: '2025-03-26',
              capabilities: { tools: {} },
              serverInfo: { name: 'workspace-cashflow-mcp', version: '2.1.0' },
            },
          },
          { headers: CORS }
        );
      }

      if (rpc.method === 'tools/list') {
        return Response.json(
          { jsonrpc: '2.0', id: rpc.id ?? null, result: { tools: TOOLS } },
          { headers: CORS }
        );
      }

      if (rpc.method === 'tools/call') {
        const toolName = String(rpc.params?.name || '');
        const toolArgs = (rpc.params?.arguments as Record<string, unknown>) || {};
        const output = await executeTool(env, user, toolName, toolArgs);
        return Response.json(
          {
            jsonrpc: '2.0',
            id: rpc.id ?? null,
            result: { content: [{ type: 'text', text: JSON.stringify(output, null, 2) }] },
          },
          { headers: CORS }
        );
      }

      return Response.json(
        { jsonrpc: '2.0', id: rpc.id ?? null, result: {} },
        { headers: CORS }
      );
    }

    return Response.json(
      { error: 'Not Found. Endpoints: GET /health, POST /api/auth/token, GET /api/state, POST /mcp' },
      { status: 404, headers: CORS }
    );
  },
};
