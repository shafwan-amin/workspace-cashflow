import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import {
  computeAccountBalance,
  computeGoalProgress,
  currentMonthISO,
  loadDB,
  saveDB,
  TemplateItem,
  todayISO,
  Transaction,
  uid,
} from './store.js';

function jsonResult(data: unknown) {
  return {
    content: [{ type: 'text' as const, text: JSON.stringify(data, null, 2) }],
  };
}

export function createCashflowMcpServer(): McpServer {
  const server = new McpServer({
    name: 'workspace-cashflow-mcp',
    version: '1.0.0',
  });

  // =========================================================================
  // 1. WORKSPACES
  // =========================================================================
  server.tool(
    'list_workspaces',
    'List all workspaces, members, and active/latest visited workspace',
    {},
    async () => {
      const db = loadDB();
      return jsonResult({
        activeWorkspaceId: db.activeWorkspaceId,
        latestWorkspaceByEmail: db.latestWorkspaceByEmail,
        workspaces: db.workspaces,
      });
    }
  );

  server.tool(
    'create_workspace',
    'Create a new workspace and set it as active',
    {
      name: z.string().min(1),
      ownerName: z.string().optional(),
      ownerEmail: z.string().email().optional(),
    },
    async ({ name, ownerName, ownerEmail }) => {
      const db = loadDB();
      const id = uid('ws');
      const now = new Date().toISOString();
      const email = (ownerEmail || 'amin@gmail.com').toLowerCase();
      const memberName = ownerName || db.defaultActorName;
      const ws = {
        id,
        name,
        code: `WS_${String(db.workspaces.length + 1).padStart(3, '0')}`,
        members: [{ email, name: memberName, invitedAt: now }],
        createdAt: now,
      };
      db.workspaces.push(ws);
      db.activeWorkspaceId = id;
      db.latestWorkspaceByEmail[email] = id;
      saveDB(db);
      return jsonResult({ created: ws });
    }
  );

  server.tool(
    'switch_workspace',
    'Switch active workspace and persist latest visited workspace for user email',
    {
      workspaceId: z.string(),
      userEmail: z.string().email().optional(),
    },
    async ({ workspaceId, userEmail }) => {
      const db = loadDB();
      const ws = db.workspaces.find((w) => w.id === workspaceId);
      if (!ws) return jsonResult({ error: `Workspace ${workspaceId} not found` });
      db.activeWorkspaceId = ws.id;
      if (userEmail) db.latestWorkspaceByEmail[userEmail.toLowerCase()] = ws.id;
      saveDB(db);
      return jsonResult({ activeWorkspace: ws });
    }
  );

  server.tool(
    'invite_workspace_member',
    'Invite a member by Gmail to a workspace (no RBAC, equal access)',
    {
      workspaceId: z.string().optional(),
      name: z.string().min(1),
      email: z.string().email(),
    },
    async ({ workspaceId, name, email }) => {
      const db = loadDB();
      const wsId = workspaceId || db.activeWorkspaceId;
      const ws = db.workspaces.find((w) => w.id === wsId);
      if (!ws) return jsonResult({ error: 'Workspace not found' });
      const cleanEmail = email.toLowerCase();
      if (!ws.members.some((m) => m.email.toLowerCase() === cleanEmail)) {
        ws.members.push({ email: cleanEmail, name, invitedAt: new Date().toISOString() });
        saveDB(db);
      }
      return jsonResult({ workspaceId: ws.id, members: ws.members });
    }
  );

  // =========================================================================
  // 2. ACCOUNTS, ADMIN FEE & PORTFOLIO PIE CHART
  // =========================================================================
  server.tool(
    'list_accounts',
    'List accounts in the active workspace with computed live balances',
    {
      workspaceId: z.string().optional(),
      includeArchived: z.boolean().optional().default(false),
    },
    async ({ workspaceId, includeArchived }) => {
      const db = loadDB();
      const wsId = workspaceId || db.activeWorkspaceId;
      const accounts = db.accounts
        .filter((a) => a.workspaceId === wsId && (includeArchived || !a.archived))
        .map((a) => ({
          ...a,
          currentBalance: computeAccountBalance(a, db.transactions),
        }));
      return jsonResult({ workspaceId: wsId, accounts });
    }
  );

  server.tool(
    'create_account',
    'Add a new bank/cash account with optional recurring monthly admin fee',
    {
      name: z.string().min(1),
      bank: z.string().default('Bank'),
      initialBalance: z.number().default(0),
      accentColor: z.string().default('#0A0A0A'),
      adminFeeEnabled: z.boolean().default(false),
      adminFeeAmount: z.number().default(0),
      adminFeeDayOfMonth: z.number().min(1).max(28).default(25),
      workspaceId: z.string().optional(),
    },
    async (args) => {
      const db = loadDB();
      const wsId = args.workspaceId || db.activeWorkspaceId;
      const acc = {
        id: uid('acc'),
        workspaceId: wsId,
        name: args.name,
        bank: args.bank,
        initialBalance: args.initialBalance,
        accentColor: args.accentColor,
        adminFee: {
          enabled: args.adminFeeEnabled,
          amount: args.adminFeeAmount,
          dayOfMonth: args.adminFeeDayOfMonth,
        },
        archived: false,
        createdAt: new Date().toISOString(),
      };
      db.accounts.push(acc);
      saveDB(db);
      return jsonResult({ created: acc });
    }
  );

  server.tool(
    'archive_account',
    'Archive or restore an account',
    { accountId: z.string(), archived: z.boolean().default(true) },
    async ({ accountId, archived }) => {
      const db = loadDB();
      const acc = db.accounts.find((a) => a.id === accountId);
      if (!acc) return jsonResult({ error: 'Account not found' });
      acc.archived = archived;
      saveDB(db);
      return jsonResult({ account: acc });
    }
  );

  server.tool(
    'delete_account',
    'Permanently delete an account along with its transactions and goals',
    { accountId: z.string() },
    async ({ accountId }) => {
      const db = loadDB();
      db.accounts = db.accounts.filter((a) => a.id !== accountId);
      db.transactions = db.transactions.filter((t) => t.accountId !== accountId);
      db.goals = db.goals.filter((g) => g.accountId !== accountId);
      saveDB(db);
      return jsonResult({ deletedAccountId: accountId });
    }
  );

  server.tool(
    'sync_admin_fees',
    'Auto-generate monthly OUT admin fee transactions for accounts with adminFee enabled',
    { workspaceId: z.string().optional(), actorName: z.string().optional() },
    async ({ workspaceId, actorName }) => {
      const db = loadDB();
      const wsId = workspaceId || db.activeWorkspaceId;
      const curMonth = currentMonthISO();
      const now = new Date().toISOString();
      const by = actorName || db.defaultActorName;
      const created: Transaction[] = [];

      for (const acc of db.accounts) {
        if (
          acc.workspaceId !== wsId ||
          acc.archived ||
          !acc.adminFee.enabled ||
          acc.adminFee.amount <= 0 ||
          acc.adminFee.lastGeneratedMonth === curMonth
        ) {
          continue;
        }
        const dayStr = String(Math.min(28, acc.adminFee.dayOfMonth)).padStart(2, '0');
        const tx: Transaction = {
          id: uid('tx'),
          workspaceId: wsId,
          accountId: acc.id,
          parentId: null,
          title: `Biaya Admin Bulanan — ${acc.name}`,
          type: 'out',
          amount: acc.adminFee.amount,
          checklistEnabled: false,
          status: 'done',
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

      saveDB(db);
      return jsonResult({ generatedCount: created.length, transactions: created });
    }
  );

  server.tool(
    'get_portfolio_summary',
    'Get total account balance and proportional percentage breakdown per account (pie chart telemetry)',
    { workspaceId: z.string().optional() },
    async ({ workspaceId }) => {
      const db = loadDB();
      const wsId = workspaceId || db.activeWorkspaceId;
      const active = db.accounts.filter((a) => a.workspaceId === wsId && !a.archived);
      const items = active.map((a) => ({
        accountId: a.id,
        name: a.name,
        bank: a.bank,
        balance: computeAccountBalance(a, db.transactions),
      }));
      const totalBalance = items.reduce((s, i) => s + i.balance, 0);
      const positiveTotal = items.filter((i) => i.balance > 0).reduce((s, i) => s + i.balance, 0);
      return jsonResult({
        workspaceId: wsId,
        totalBalance,
        breakdown: items.map((i) => ({
          ...i,
          percentage:
            positiveTotal > 0 && i.balance > 0
              ? Number(((i.balance / positiveTotal) * 100).toFixed(2))
              : 0,
        })),
      });
    }
  );

  // =========================================================================
  // 3. TRANSACTIONS, MOVE, SUB-TRANSACTIONS, CHECKLIST & LOGS
  // =========================================================================
  server.tool(
    'list_transactions',
    'List transactions at a specific folder level (parentId=null for top-level, or a transaction ID for nested sub-transactions)',
    {
      accountId: z.string(),
      parentId: z.string().nullable().optional().default(null),
      includeArchived: z.boolean().optional().default(false),
    },
    async ({ accountId, parentId, includeArchived }) => {
      const db = loadDB();
      const list = db.transactions
        .filter(
          (t) =>
            t.accountId === accountId &&
            t.parentId === (parentId ?? null) &&
            (includeArchived || !t.archived)
        )
        .map((t) => ({
          ...t,
          subTransactionCount: db.transactions.filter((c) => c.parentId === t.id && !c.archived)
            .length,
        }));
      return jsonResult({ accountId, parentId: parentId ?? null, transactions: list });
    }
  );

  server.tool(
    'create_transaction',
    'Create a cashflow IN or OUT transaction (supports unlimited nested parentId and optional checklist mode)',
    {
      accountId: z.string(),
      parentId: z.string().nullable().optional().default(null),
      title: z.string().min(1),
      type: z.enum(['in', 'out']),
      amount: z.number().positive(),
      notes: z.string().optional(),
      checklistEnabled: z.boolean().optional().default(false),
      month: z.string().optional(),
      date: z.string().nullable().optional(),
      actorName: z.string().optional(),
    },
    async (args) => {
      const db = loadDB();
      const acc = db.accounts.find((a) => a.id === args.accountId);
      if (!acc) return jsonResult({ error: 'Account not found' });
      const now = new Date().toISOString();
      const by = args.actorName || db.defaultActorName;
      const tx: Transaction = {
        id: uid('tx'),
        workspaceId: acc.workspaceId,
        accountId: acc.id,
        parentId: args.parentId ?? null,
        title: args.title,
        type: args.type,
        amount: args.amount,
        notes: args.notes,
        checklistEnabled: args.checklistEnabled,
        status: args.checklistEnabled ? 'draft' : 'done',
        month: args.month || (args.date ? args.date.slice(0, 7) : currentMonthISO()),
        date: args.checklistEnabled ? null : args.date || todayISO(),
        archived: false,
        logs: [{ id: uid('log'), action: 'created', by, at: now }],
        createdAt: now,
      };
      db.transactions.push(tx);
      saveDB(db);
      return jsonResult({ created: tx });
    }
  );

  server.tool(
    'move_funds',
    'Move money between two accounts (auto-generates linked OUT transaction on source and IN transaction on target)',
    {
      fromAccountId: z.string(),
      toAccountId: z.string(),
      amount: z.number().positive(),
      title: z.string().default('Transfer Antar Rekening'),
      date: z.string().optional(),
      actorName: z.string().optional(),
    },
    async ({ fromAccountId, toAccountId, amount, title, date, actorName }) => {
      const db = loadDB();
      const fromAcc = db.accounts.find((a) => a.id === fromAccountId);
      const toAcc = db.accounts.find((a) => a.id === toAccountId);
      if (!fromAcc || !toAcc) return jsonResult({ error: 'Source or target account not found' });
      const txDate = date || todayISO();
      const month = txDate.slice(0, 7);
      const now = new Date().toISOString();
      const by = actorName || db.defaultActorName;
      const pairId = uid('move');

      const outTx: Transaction = {
        id: uid('tx'),
        workspaceId: fromAcc.workspaceId,
        accountId: fromAcc.id,
        parentId: null,
        title: `${title} → ${toAcc.name}`,
        type: 'out',
        amount,
        checklistEnabled: false,
        status: 'done',
        month,
        date: txDate,
        movePairId: pairId,
        moveTargetAccountId: toAcc.id,
        archived: false,
        logs: [{ id: uid('log'), action: 'created (move out)', by, at: now }],
        createdAt: now,
      };
      const inTx: Transaction = {
        id: uid('tx'),
        workspaceId: toAcc.workspaceId,
        accountId: toAcc.id,
        parentId: null,
        title: `${title} ← ${fromAcc.name}`,
        type: 'in',
        amount,
        checklistEnabled: false,
        status: 'done',
        month,
        date: txDate,
        movePairId: pairId,
        moveTargetAccountId: fromAcc.id,
        archived: false,
        logs: [{ id: uid('log'), action: 'created (move in)', by, at: now }],
        createdAt: now,
      };
      db.transactions.push(outTx, inTx);
      saveDB(db);
      return jsonResult({ outTransaction: outTx, inTransaction: inTx });
    }
  );

  server.tool(
    'toggle_transaction_checklist',
    'Toggle a checklist-enabled transaction between draft (no date) and done (sets today date) and record audit log',
    { transactionId: z.string(), actorName: z.string().optional() },
    async ({ transactionId, actorName }) => {
      const db = loadDB();
      const tx = db.transactions.find((t) => t.id === transactionId);
      if (!tx) return jsonResult({ error: 'Transaction not found' });
      tx.checklistEnabled = true;
      const nextStatus = tx.status === 'done' ? 'draft' : 'done';
      tx.status = nextStatus;
      tx.date = nextStatus === 'done' ? todayISO() : null;
      tx.logs.push({
        id: uid('log'),
        action: nextStatus === 'done' ? 'marked as done' : 'marked as draft',
        by: actorName || db.defaultActorName,
        at: new Date().toISOString(),
      });
      saveDB(db);
      return jsonResult({ transaction: tx });
    }
  );

  server.tool(
    'archive_transaction',
    'Archive or restore a transaction with audit log',
    {
      transactionId: z.string(),
      archived: z.boolean().default(true),
      actorName: z.string().optional(),
    },
    async ({ transactionId, archived, actorName }) => {
      const db = loadDB();
      const tx = db.transactions.find((t) => t.id === transactionId);
      if (!tx) return jsonResult({ error: 'Transaction not found' });
      tx.archived = archived;
      tx.logs.push({
        id: uid('log'),
        action: archived ? 'archived' : 'restored',
        by: actorName || db.defaultActorName,
        at: new Date().toISOString(),
      });
      saveDB(db);
      return jsonResult({ transaction: tx });
    }
  );

  server.tool(
    'delete_transaction',
    'Permanently delete a transaction and all its nested sub-transactions',
    { transactionId: z.string() },
    async ({ transactionId }) => {
      const db = loadDB();
      const toDelete = new Set<string>([transactionId]);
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
      saveDB(db);
      return jsonResult({ deletedIds: Array.from(toDelete) });
    }
  );

  server.tool(
    'get_transaction_logs',
    'Inspect the full activity audit log of a transaction',
    { transactionId: z.string() },
    async ({ transactionId }) => {
      const db = loadDB();
      const tx = db.transactions.find((t) => t.id === transactionId);
      if (!tx) return jsonResult({ error: 'Transaction not found' });
      return jsonResult({ transactionId: tx.id, title: tx.title, logs: tx.logs });
    }
  );

  // =========================================================================
  // 4. GOALS & DYNAMIC GAMIFIED MILESTONES
  // =========================================================================
  server.tool(
    'list_goals',
    'List goals with percentage achieved, gamified level, step-back status, and auto-generated milestones',
    {
      workspaceId: z.string().optional(),
      includeArchived: z.boolean().optional().default(false),
    },
    async ({ workspaceId, includeArchived }) => {
      const db = loadDB();
      const wsId = workspaceId || db.activeWorkspaceId;
      const goals = db.goals
        .filter((g) => g.workspaceId === wsId && (includeArchived || !g.archived))
        .map((g) => {
          const acc = db.accounts.find((a) => a.id === g.accountId);
          if (!acc) return { ...g, error: 'Account not found' };
          return computeGoalProgress(g, acc, db.transactions);
        });
      return jsonResult({ workspaceId: wsId, goals });
    }
  );

  server.tool(
    'create_goal',
    'Create a goal on an account with automatic dynamic milestones',
    {
      accountId: z.string(),
      title: z.string().min(1),
      targetAmount: z.number().positive(),
      monthlyIncrementOverride: z.number().positive().optional(),
    },
    async ({ accountId, title, targetAmount, monthlyIncrementOverride }) => {
      const db = loadDB();
      const acc = db.accounts.find((a) => a.id === accountId);
      if (!acc) return jsonResult({ error: 'Account not found' });
      const bal = computeAccountBalance(acc, db.transactions);
      const goal = {
        id: uid('goal'),
        workspaceId: acc.workspaceId,
        accountId: acc.id,
        title,
        targetAmount,
        monthlyIncrementOverride,
        highestReachedMilestone: bal,
        archived: false,
        createdAt: new Date().toISOString(),
      };
      db.goals.push(goal);
      saveDB(db);
      return jsonResult({ created: computeGoalProgress(goal, acc, db.transactions) });
    }
  );

  // =========================================================================
  // 5. TEMPLATES
  // =========================================================================
  server.tool(
    'list_templates',
    'List transaction templates in the workspace',
    { workspaceId: z.string().optional() },
    async ({ workspaceId }) => {
      const db = loadDB();
      const wsId = workspaceId || db.activeWorkspaceId;
      return jsonResult({
        templates: db.templates.filter((t) => t.workspaceId === wsId),
      });
    }
  );

  server.tool(
    'apply_template',
    'Apply a transaction template to a target account and folder level (parentId)',
    {
      templateId: z.string(),
      accountId: z.string(),
      parentId: z.string().nullable().optional().default(null),
      actorName: z.string().optional(),
    },
    async ({ templateId, accountId, parentId, actorName }) => {
      const db = loadDB();
      const tpl = db.templates.find((t) => t.id === templateId);
      const acc = db.accounts.find((a) => a.id === accountId);
      if (!tpl || !acc) return jsonResult({ error: 'Template or account not found' });
      const now = new Date().toISOString();
      const curMonth = currentMonthISO();
      const today = todayISO();
      const by = actorName || db.defaultActorName;
      const generated: Transaction[] = [];

      const walk = (items: TemplateItem[], pId: string | null) => {
        for (const item of items) {
          const id = uid('tx');
          const tx: Transaction = {
            id,
            workspaceId: acc.workspaceId,
            accountId: acc.id,
            parentId: pId,
            title: item.title,
            type: item.type,
            amount: item.amount,
            checklistEnabled: item.checklistEnabled,
            status: item.checklistEnabled ? 'draft' : 'done',
            month: curMonth,
            date: item.checklistEnabled ? null : today,
            archived: false,
            logs: [{ id: uid('log'), action: 'created (from template)', by, at: now }],
            createdAt: now,
          };
          db.transactions.push(tx);
          generated.push(tx);
          if (item.children?.length) walk(item.children, id);
        }
      };

      walk(tpl.items, parentId ?? null);
      saveDB(db);
      return jsonResult({ appliedCount: generated.length, transactions: generated });
    }
  );

  // =========================================================================
  // 6. BILLS (TAGIHAN)
  // =========================================================================
  server.tool(
    'list_bill_groups',
    'List bill groups (Tagihan) with all bill items, amounts, and due days',
    { workspaceId: z.string().optional() },
    async ({ workspaceId }) => {
      const db = loadDB();
      const wsId = workspaceId || db.activeWorkspaceId;
      return jsonResult({
        billGroups: db.billGroups.filter((b) => b.workspaceId === wsId),
      });
    }
  );

  server.tool(
    'create_bill_group',
    'Create a new bill group (Judul Tagihan) with its list of bill items',
    {
      title: z.string().min(1),
      items: z.array(
        z.object({
          title: z.string().min(1),
          amount: z.number().positive(),
          dueDay: z.number().min(1).max(31),
        })
      ),
      workspaceId: z.string().optional(),
    },
    async ({ title, items, workspaceId }) => {
      const db = loadDB();
      const wsId = workspaceId || db.activeWorkspaceId;
      const group = {
        id: uid('bill'),
        workspaceId: wsId,
        title,
        items: items.map((i) => ({ id: uid('bi'), ...i })),
        createdAt: new Date().toISOString(),
      };
      db.billGroups.push(group);
      saveDB(db);
      return jsonResult({ created: group });
    }
  );

  server.tool(
    'pay_bills',
    'Generate OUT transactions for selected bill items from a bill group',
    {
      accountId: z.string(),
      billGroupId: z.string(),
      billItemIds: z.array(z.string()).min(1),
      parentId: z.string().nullable().optional().default(null),
      checklistEnabled: z.boolean().optional().default(false),
      actorName: z.string().optional(),
    },
    async ({ accountId, billGroupId, billItemIds, parentId, checklistEnabled, actorName }) => {
      const db = loadDB();
      const acc = db.accounts.find((a) => a.id === accountId);
      const group = db.billGroups.find((g) => g.id === billGroupId);
      if (!acc || !group) return jsonResult({ error: 'Account or bill group not found' });

      const selected = group.items.filter((i) => billItemIds.includes(i.id));
      const now = new Date().toISOString();
      const curMonth = currentMonthISO();
      const today = todayISO();
      const by = actorName || db.defaultActorName;

      const created: Transaction[] = selected.map((item) => ({
        id: uid('tx'),
        workspaceId: acc.workspaceId,
        accountId: acc.id,
        parentId: parentId ?? null,
        title: item.title,
        type: 'out',
        amount: item.amount,
        checklistEnabled,
        status: checklistEnabled ? 'draft' : 'done',
        month: curMonth,
        date: checklistEnabled ? null : today,
        billGroupId: group.id,
        billItemId: item.id,
        archived: false,
        logs: [{ id: uid('log'), action: 'created (from tagihan)', by, at: now }],
        createdAt: now,
      }));

      db.transactions.push(...created);
      saveDB(db);
      return jsonResult({ generatedCount: created.length, transactions: created });
    }
  );

  return server;
}
