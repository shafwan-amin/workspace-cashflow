export interface Env {
  CASHFLOW_DB?: D1Database;
  MCP_API_KEY?: string;
}

interface AuthenticatedUser {
  email: string;
  name: string;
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
    archived: boolean;
    logs: Array<{ id: string; action: string; by: string; at: string }>;
    createdAt: string;
  }>;
  goals: Array<{
    id: string;
    workspaceId: string;
    accountId: string;
    title: string;
    targetAmount: number;
    monthlyIncrementOverride?: number;
    highestReachedMilestone: number;
    archived: boolean;
    createdAt: string;
  }>;
  templates: Array<{
    id: string;
    workspaceId: string;
    name: string;
    description?: string;
    items: Array<{
      id: string;
      title: string;
      type: 'in' | 'out';
      amount: number;
      checklistEnabled: boolean;
    }>;
    createdAt: string;
  }>;
  billGroups: Array<{
    id: string;
    workspaceId: string;
    title: string;
    items: Array<{ id: string; title: string; amount: number; dueDay: number }>;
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
};

let memoryFallback: CashflowState = structuredClone(DEFAULT_STATE);
const memoryTokens = new Map<string, AuthenticatedUser>();

const uid = (p = 'id') => `${p}_${Math.random().toString(36).slice(2, 9)}_${Date.now().toString(36)}`;
const todayISO = () => new Date().toISOString().slice(0, 10);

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

  // 1. Check Personal Access Token in D1 / memory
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

  // 2. Check if caller passed a Google ID Token JWT directly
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

function computeBalance(acc: CashflowState['accounts'][number], txs: CashflowState['transactions']) {
  return txs
    .filter((t) => t.accountId === acc.id && t.parentId === null && !t.archived)
    .reduce((sum, tx) => {
      if (tx.checklistEnabled && tx.status === 'draft') return sum;
      return tx.type === 'in' ? sum + tx.amount : sum - tx.amount;
    }, acc.initialBalance);
}

const TOOLS = [
  {
    name: 'whoami',
    description: 'Check authenticated Google user and accessible workspaces',
    inputSchema: { type: 'object', properties: {} },
  },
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
    name: 'switch_workspace',
    description: 'Switch active workspace for the authenticated user (must be a member)',
    inputSchema: {
      type: 'object',
      required: ['workspaceId'],
      properties: { workspaceId: { type: 'string' } },
    },
  },
  {
    name: 'list_accounts',
    description: 'List accounts with live balances in an authorized workspace',
    inputSchema: { type: 'object', properties: { workspaceId: { type: 'string' } } },
  },
  {
    name: 'create_account',
    description: 'Add a new account with optional monthly admin fee in an authorized workspace',
    inputSchema: {
      type: 'object',
      required: ['name'],
      properties: {
        workspaceId: { type: 'string' },
        name: { type: 'string' },
        bank: { type: 'string' },
        initialBalance: { type: 'number' },
        adminFeeEnabled: { type: 'boolean' },
        adminFeeAmount: { type: 'number' },
        adminFeeDayOfMonth: { type: 'number' },
      },
    },
  },
  {
    name: 'get_portfolio_summary',
    description: 'Get total balance and percentage breakdown per account in an authorized workspace',
    inputSchema: { type: 'object', properties: { workspaceId: { type: 'string' } } },
  },
  {
    name: 'list_transactions',
    description: 'List transactions at a folder level (parentId=null for root) in an authorized account',
    inputSchema: {
      type: 'object',
      required: ['accountId'],
      properties: { accountId: { type: 'string' }, parentId: { type: ['string', 'null'] } },
    },
  },
  {
    name: 'create_transaction',
    description: 'Create IN/OUT transaction (supports nested parentId and optional checklist)',
    inputSchema: {
      type: 'object',
      required: ['accountId', 'title', 'type', 'amount'],
      properties: {
        accountId: { type: 'string' },
        parentId: { type: ['string', 'null'] },
        title: { type: 'string' },
        type: { type: 'string', enum: ['in', 'out'] },
        amount: { type: 'number' },
        checklistEnabled: { type: 'boolean' },
      },
    },
  },
  {
    name: 'move_funds',
    description: 'Move funds between two authorized accounts (generates OUT on source, IN on target)',
    inputSchema: {
      type: 'object',
      required: ['fromAccountId', 'toAccountId', 'amount'],
      properties: {
        fromAccountId: { type: 'string' },
        toAccountId: { type: 'string' },
        amount: { type: 'number' },
        title: { type: 'string' },
      },
    },
  },
  {
    name: 'toggle_transaction_checklist',
    description: 'Toggle checklist transaction between draft and done (sets/clears date + audit log)',
    inputSchema: {
      type: 'object',
      required: ['transactionId'],
      properties: { transactionId: { type: 'string' } },
    },
  },
  {
    name: 'list_goals',
    description: 'List goals in an authorized workspace',
    inputSchema: { type: 'object', properties: { workspaceId: { type: 'string' } } },
  },
  {
    name: 'list_bill_groups',
    description: 'List bill groups (Tagihan) in an authorized workspace',
    inputSchema: { type: 'object', properties: { workspaceId: { type: 'string' } } },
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
      },
    },
  },
];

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
    return {
      activeWorkspaceId: activeWs?.id ?? null,
      workspaces: userWorkspaces,
    };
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

  if (name === 'switch_workspace') {
    const ws = getAuthorizedWorkspace(db, user, String(args.workspaceId));
    if (!ws) return { error: 'Forbidden: workspace not found or you are not a member' };
    db.latestWorkspaceByEmail[user.email.toLowerCase()] = ws.id;
    await saveState(env, db);
    return { activeWorkspace: ws };
  }

  const ws = getAuthorizedWorkspace(db, user, args.workspaceId as string | undefined);
  if (!ws) {
    return {
      error: `No accessible workspace found for ${user.email}. Use create_workspace or ask a member to invite you.`,
    };
  }

  switch (name) {
    case 'list_accounts':
      return {
        workspaceId: ws.id,
        accounts: db.accounts
          .filter((a) => a.workspaceId === ws.id && !a.archived)
          .map((a) => ({ ...a, currentBalance: computeBalance(a, db.transactions) })),
      };
    case 'create_account': {
      const acc = {
        id: uid('acc'),
        workspaceId: ws.id,
        name: String(args.name),
        bank: String(args.bank || 'Bank'),
        initialBalance: Number(args.initialBalance || 0),
        accentColor: '#0A0A0A',
        adminFee: {
          enabled: Boolean(args.adminFeeEnabled),
          amount: Number(args.adminFeeAmount || 0),
          dayOfMonth: Number(args.adminFeeDayOfMonth || 25),
        },
        archived: false,
        createdAt: now,
      };
      db.accounts.push(acc);
      await saveState(env, db);
      return { created: acc };
    }
    case 'get_portfolio_summary': {
      const active = db.accounts.filter((a) => a.workspaceId === ws.id && !a.archived);
      const items = active.map((a) => ({
        accountId: a.id,
        name: a.name,
        balance: computeBalance(a, db.transactions),
      }));
      const totalBalance = items.reduce((s, i) => s + i.balance, 0);
      return { workspaceId: ws.id, totalBalance, breakdown: items };
    }
    case 'list_transactions': {
      const acc = db.accounts.find((a) => a.id === args.accountId);
      if (!acc || !authorizedWsIds.has(acc.workspaceId)) {
        return { error: 'Forbidden: account not found or access denied' };
      }
      const parentId = (args.parentId as string | null | undefined) ?? null;
      return {
        transactions: db.transactions.filter(
          (t) => t.accountId === acc.id && t.parentId === parentId && !t.archived
        ),
      };
    }
    case 'create_transaction': {
      const acc = db.accounts.find((a) => a.id === args.accountId);
      if (!acc || !authorizedWsIds.has(acc.workspaceId)) {
        return { error: 'Forbidden: account not found or access denied' };
      }
      const checklistEnabled = Boolean(args.checklistEnabled);
      const tx = {
        id: uid('tx'),
        workspaceId: acc.workspaceId,
        accountId: acc.id,
        parentId: (args.parentId as string | null | undefined) ?? null,
        title: String(args.title),
        type: (args.type as 'in' | 'out') || 'out',
        amount: Number(args.amount),
        checklistEnabled,
        status: (checklistEnabled ? 'draft' : 'done') as 'draft' | 'done',
        month: todayISO().slice(0, 7),
        date: checklistEnabled ? null : todayISO(),
        archived: false,
        logs: [{ id: uid('log'), action: 'created', by, at: now }],
        createdAt: now,
      };
      db.transactions.push(tx);
      await saveState(env, db);
      return { created: tx };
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
      const d = todayISO();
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
    case 'list_goals':
      return { workspaceId: ws.id, goals: db.goals.filter((g) => g.workspaceId === ws.id && !g.archived) };
    case 'list_bill_groups':
      return { workspaceId: ws.id, billGroups: db.billGroups.filter((b) => b.workspaceId === ws.id) };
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
      const d = todayISO();
      const created = selected.map((item) => ({
        id: uid('tx'),
        workspaceId: acc.workspaceId,
        accountId: acc.id,
        parentId: null,
        title: item.title,
        type: 'out' as const,
        amount: item.amount,
        checklistEnabled: false,
        status: 'done' as const,
        month: d.slice(0, 7),
        date: d,
        billGroupId: group.id,
        billItemId: item.id,
        archived: false,
        logs: [{ id: uid('log'), action: 'created (from tagihan)', by, at: now }],
        createdAt: now,
      }));
      db.transactions.push(...created);
      await saveState(env, db);
      return { generatedCount: created.length, transactions: created };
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

    // Issue a per-user Personal Access Token from a verified Google ID Token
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

    // Shared State REST API (authenticated, scoped by user)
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
          },
          { headers: CORS }
        );
      }
    }

    // Streamable HTTP MCP Endpoint (JSON-RPC 2.0) — strictly user-scoped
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
                'Unauthorized. Provide Authorization: Bearer <personal-mcp-token> (generate via Google SSO on the web app).',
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
              serverInfo: { name: 'workspace-cashflow-mcp', version: '2.0.0' },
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
