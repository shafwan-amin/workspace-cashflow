export interface Env {
  CASHFLOW_DB?: D1Database;
  MCP_API_KEY?: string;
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

const uid = (p = 'id') => `${p}_${Math.random().toString(36).slice(2, 9)}_${Date.now().toString(36)}`;
const todayISO = () => new Date().toISOString().slice(0, 10);

async function ensureTable(db: D1Database) {
  await db
    .prepare('CREATE TABLE IF NOT EXISTS kv_store (key TEXT PRIMARY KEY, value TEXT NOT NULL)')
    .run();
}

async function loadState(env: Env): Promise<CashflowState> {
  if (env.CASHFLOW_DB) {
    await ensureTable(env.CASHFLOW_DB);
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
    await ensureTable(env.CASHFLOW_DB);
    await env.CASHFLOW_DB.prepare(
      'INSERT INTO kv_store (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value'
    )
      .bind('state_v1', JSON.stringify(state))
      .run();
  } else {
    memoryFallback = state;
  }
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
    name: 'list_workspaces',
    description: 'List all workspaces and active workspace',
    inputSchema: { type: 'object', properties: {} },
  },
  {
    name: 'list_accounts',
    description: 'List accounts with live balances in active workspace',
    inputSchema: { type: 'object', properties: { workspaceId: { type: 'string' } } },
  },
  {
    name: 'create_account',
    description: 'Add a new account with optional monthly admin fee',
    inputSchema: {
      type: 'object',
      required: ['name'],
      properties: {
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
    description: 'Get total balance and percentage breakdown per account',
    inputSchema: { type: 'object', properties: {} },
  },
  {
    name: 'list_transactions',
    description: 'List transactions at a folder level (parentId=null for root)',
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
        actorName: { type: 'string' },
      },
    },
  },
  {
    name: 'move_funds',
    description: 'Move funds between two accounts (generates OUT on source, IN on target)',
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
      properties: { transactionId: { type: 'string' }, actorName: { type: 'string' } },
    },
  },
  {
    name: 'list_goals',
    description: 'List goals with dynamic gamified milestones',
    inputSchema: { type: 'object', properties: {} },
  },
  {
    name: 'list_bill_groups',
    description: 'List bill groups (Tagihan) and their items',
    inputSchema: { type: 'object', properties: {} },
  },
  {
    name: 'pay_bills',
    description: 'Generate OUT transactions for checked bill items from a bill group',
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

async function executeTool(env: Env, name: string, args: Record<string, unknown> = {}) {
  const db = await loadState(env);
  const wsId = (args.workspaceId as string) || db.activeWorkspaceId;
  const now = new Date().toISOString();
  const by = (args.actorName as string) || db.defaultActorName;

  switch (name) {
    case 'list_workspaces':
      return { activeWorkspaceId: db.activeWorkspaceId, workspaces: db.workspaces };
    case 'list_accounts':
      return {
        accounts: db.accounts
          .filter((a) => a.workspaceId === wsId && !a.archived)
          .map((a) => ({ ...a, currentBalance: computeBalance(a, db.transactions) })),
      };
    case 'create_account': {
      const acc = {
        id: uid('acc'),
        workspaceId: wsId,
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
      const active = db.accounts.filter((a) => a.workspaceId === wsId && !a.archived);
      const items = active.map((a) => ({
        accountId: a.id,
        name: a.name,
        balance: computeBalance(a, db.transactions),
      }));
      const totalBalance = items.reduce((s, i) => s + i.balance, 0);
      return { totalBalance, breakdown: items };
    }
    case 'list_transactions': {
      const parentId = (args.parentId as string | null | undefined) ?? null;
      return {
        transactions: db.transactions.filter(
          (t) => t.accountId === args.accountId && t.parentId === parentId && !t.archived
        ),
      };
    }
    case 'create_transaction': {
      const acc = db.accounts.find((a) => a.id === args.accountId);
      if (!acc) return { error: 'Account not found' };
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
      if (!fromAcc || !toAcc) return { error: 'Account not found' };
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
      if (!tx) return { error: 'Transaction not found' };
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
      return { goals: db.goals.filter((g) => g.workspaceId === wsId && !g.archived) };
    case 'list_bill_groups':
      return { billGroups: db.billGroups.filter((b) => b.workspaceId === wsId) };
    case 'pay_bills': {
      const acc = db.accounts.find((a) => a.id === args.accountId);
      const group = db.billGroups.find((g) => g.id === args.billGroupId);
      if (!acc || !group) return { error: 'Account or bill group not found' };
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

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, PUT, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization, Mcp-Session-Id',
};

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: CORS });
    }

    const url = new URL(request.url);

    if (url.pathname === '/health') {
      return Response.json(
        { status: 'ok', service: 'workspace-cashflow-worker', d1Bound: Boolean(env.CASHFLOW_DB) },
        { headers: CORS }
      );
    }

    // Shared State REST API (for Web App sync)
    if (url.pathname === '/api/state') {
      if (request.method === 'GET') {
        const state = await loadState(env);
        return Response.json(state, { headers: CORS });
      }
      if (request.method === 'PUT') {
        const body = (await request.json()) as CashflowState;
        await saveState(env, body);
        return Response.json({ ok: true }, { headers: CORS });
      }
    }

    // Streamable HTTP MCP Endpoint (JSON-RPC 2.0)
    if (url.pathname === '/mcp' && request.method === 'POST') {
      if (env.MCP_API_KEY) {
        const auth = request.headers.get('Authorization') || '';
        if (auth !== `Bearer ${env.MCP_API_KEY}`) {
          return Response.json({ error: 'Unauthorized' }, { status: 401, headers: CORS });
        }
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
              serverInfo: { name: 'workspace-cashflow-mcp', version: '1.0.0' },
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
        const output = await executeTool(env, toolName, toolArgs);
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
      { error: 'Not Found. Endpoints: GET /health, GET/PUT /api/state, POST /mcp' },
      { status: 404, headers: CORS }
    );
  },
};
