import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  LayoutGrid,
  ArrowLeftRight,
  Target,
  Tag,
  FileStack,
  Receipt,
  Archive,
  ChevronDown,
  LogOut,
  Layers,
  Palette,
  RefreshCw,
} from 'lucide-react';
import {
  AppState,
  BillItem,
  Category,
  Pocket,
  PocketAllocation,
  TemplateItem,
  Transaction,
  TransactionType,
  User,
} from './types';
import { SEED_STATE } from './store/seed';
import { getThemeById } from './themes';
import {
  computeAccountBalance,
  computeAccountBalanceAll,
  computePocketBalance,
  currentMonthISO,
  todayISO,
  uid,
} from './utils/format';
import { GmailLoginScreen } from './components/GmailLoginScreen';
import { WorkspaceModal } from './components/WorkspaceModal';
import { FuturisticPieChart } from './components/FuturisticPieChart';
import { OverviewGoalsCard } from './components/OverviewGoalsCard';
import { AccountsPanel } from './components/AccountsPanel';
import { GoalsPanel } from './components/GoalsPanel';
import { TransactionsPanel } from './components/TransactionsPanel';
import { CategoriesPanel } from './components/CategoriesPanel';
import { TemplatesPanel } from './components/TemplatesPanel';
import { BillsPanel } from './components/BillsPanel';
import { MoveModal } from './components/MoveModal';
import { ThemeModal } from './components/ThemeModal';

const STORAGE_KEY = 'halden_workspace_cashflow_v2';
const SYNC_API_URL = 'https://workspace-cashflow-mcp.frametip-web.workers.dev/api/state';

type TabKey = 'overview' | 'cashflow' | 'goals' | 'categories' | 'templates' | 'bills';
const VALID_TABS: TabKey[] = ['overview', 'cashflow', 'goals', 'categories', 'templates', 'bills'];

function parseRouteFromHash(): { tab: TabKey; accountId: string | null } {
  const raw = window.location.hash.replace(/^#\/?/, '');
  const [seg, accountId] = raw.split('/').filter(Boolean);
  const tab = VALID_TABS.includes(seg as TabKey) ? (seg as TabKey) : 'overview';
  return { tab, accountId: tab === 'cashflow' && accountId ? accountId : null };
}

function loadState(): AppState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) return JSON.parse(raw) as AppState;
  } catch {
    // ignore
  }
  return SEED_STATE;
}

export function App() {
  const initialRoute = useMemo(() => parseRouteFromHash(), []);
  const [state, setState] = useState<AppState>(loadState);
  const [activeTab, setActiveTab] = useState<TabKey>(initialRoute.tab);
  const [showArchived, setShowArchived] = useState(false);
  const [selectedAccountId, setSelectedAccountId] = useState<string | null>(initialRoute.accountId);
  const [wsModalOpen, setWsModalOpen] = useState(false);
  const [moveModalOpen, setMoveModalOpen] = useState(false);
  const [themeModalOpen, setThemeModalOpen] = useState(false);
  const [previewThemeId, setPreviewThemeId] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [refreshTick, setRefreshTick] = useState(0);
  const syncReadyRef = useRef(false);
  const skipNextPushRef = useRef(false);

  // Sync URL hash with current page/tab (and selected account on cashflow)
  useEffect(() => {
    const targetHash =
      activeTab === 'cashflow' && selectedAccountId
        ? `#/cashflow/${selectedAccountId}`
        : `#/${activeTab}`;
    if (window.location.hash !== targetHash) {
      window.history.pushState(null, '', targetHash);
    }
  }, [activeTab, selectedAccountId]);

  useEffect(() => {
    const onHashChange = () => {
      const next = parseRouteFromHash();
      setActiveTab(next.tab);
      if (next.accountId) setSelectedAccountId(next.accountId);
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  const authToken = state.currentUser?.mcpToken || state.currentUser?.googleIdToken || '';

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // ignore
    }
  }, [state]);

  // Pull shared state from Cloudflare D1 on login & manual refresh
  useEffect(() => {
    if (!authToken || !state.currentUser) {
      syncReadyRef.current = false;
      setRefreshing(false);
      return;
    }

    let cancelled = false;
    const pullFromCloud = async () => {
      try {
        const res = await fetch(SYNC_API_URL, {
          headers: { Authorization: `Bearer ${authToken}` },
        });
        if (!res.ok || cancelled) return;
        const remote = (await res.json()) as Partial<AppState>;
        const remoteWs = (remote.workspaces ?? []).map((w) => ({
          ...w,
          members: Array.isArray(w.members) ? w.members : [],
        }));

        if (remoteWs.length > 0) {
          skipNextPushRef.current = true;
          setState((prev) => {
            if (!prev.currentUser) return prev;
            const email = prev.currentUser.email.toLowerCase();
            // Keep any non-member local workspaces untouched, replace member workspaces with D1 truth
            const otherWs = (prev.workspaces ?? []).filter(
              (w) => !(w.members ?? []).some((m) => (m?.email ?? '').toLowerCase() === email)
            );
            const otherWsIds = new Set(otherWs.map((w) => w.id));
            return {
              ...prev,
              latestWorkspaceByEmail: {
                ...(prev.latestWorkspaceByEmail ?? {}),
                ...(remote.latestWorkspaceByEmail ?? {}),
              },
              workspaces: [...otherWs, ...remoteWs],
              accounts: [
                ...prev.accounts.filter((a) => otherWsIds.has(a.workspaceId)),
                ...(remote.accounts ?? []),
              ],
              transactions: [
                ...prev.transactions.filter((t) => otherWsIds.has(t.workspaceId)),
                ...(remote.transactions ?? []),
              ],
              goals: [
                ...prev.goals.filter((g) => otherWsIds.has(g.workspaceId)),
                ...(remote.goals ?? []),
              ],
              templates: [
                ...prev.templates.filter((t) => otherWsIds.has(t.workspaceId)),
                ...(remote.templates ?? []),
              ],
              billGroups: [
                ...prev.billGroups.filter((b) => otherWsIds.has(b.workspaceId)),
                ...(remote.billGroups ?? []),
              ],
              categories: remote.categories
                ? [
                    ...(prev.categories ?? []).filter((c) => otherWsIds.has(c.workspaceId)),
                    ...remote.categories,
                  ]
                : (prev.categories ?? []),
              pockets: remote.pockets
                ? [
                    ...(prev.pockets ?? []).filter((pk) => otherWsIds.has(pk.workspaceId)),
                    ...remote.pockets,
                  ]
                : (prev.pockets ?? []),
            };
          });
        } else {
          // First-time cloud sync: push user's local workspace(s) to D1 immediately
          await fetch(SYNC_API_URL, {
            method: 'PUT',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${authToken}`,
            },
            body: JSON.stringify({
              latestWorkspaceByEmail: state.latestWorkspaceByEmail,
              workspaces: state.workspaces,
              accounts: state.accounts,
              transactions: state.transactions,
              goals: state.goals,
              templates: state.templates,
              billGroups: state.billGroups,
              categories: state.categories ?? [],
              pockets: state.pockets ?? [],
            }),
          });
        }
        syncReadyRef.current = true;
      } catch {
        syncReadyRef.current = true;
      } finally {
        if (!cancelled) setRefreshing(false);
      }
    };

    pullFromCloud();
    return () => {
      cancelled = true;
    };
  }, [authToken, state.currentUser?.email, refreshTick]);

  // Push local changes to Cloudflare D1 so MCP (ChatGPT/Gemini) sees them immediately
  useEffect(() => {
    if (!authToken || !state.currentUser || !syncReadyRef.current) return;
    if (skipNextPushRef.current) {
      skipNextPushRef.current = false;
      return;
    }

    const timer = setTimeout(() => {
      fetch(SYNC_API_URL, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({
          latestWorkspaceByEmail: state.latestWorkspaceByEmail,
          workspaces: state.workspaces,
          accounts: state.accounts,
          transactions: state.transactions,
          goals: state.goals,
          templates: state.templates,
          billGroups: state.billGroups,
          categories: state.categories ?? [],
          pockets: state.pockets ?? [],
        }),
      }).catch(() => {});
    }, 350);

    return () => clearTimeout(timer);
  }, [
    authToken,
    state.currentUser,
    state.latestWorkspaceByEmail,
    state.workspaces,
    state.accounts,
    state.transactions,
    state.goals,
    state.templates,
    state.billGroups,
    state.categories,
    state.pockets,
  ]);

  const notify = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast((cur) => (cur === msg ? null : cur)), 3200);
  };

  // Determine active workspace for logged-in user (auto-resume latest visited)
  const userWorkspaces = useMemo(() => {
    if (!state.currentUser) return [];
    const email = state.currentUser.email.toLowerCase();
    return (state.workspaces ?? []).filter((w) =>
      (w.members ?? []).some((m) => (m?.email ?? '').toLowerCase() === email)
    );
  }, [state.currentUser, state.workspaces]);

  const activeWorkspaceId = useMemo(() => {
    if (!state.currentUser) return null;
    const latest = (state.latestWorkspaceByEmail ?? {})[state.currentUser.email.toLowerCase()];
    if (latest && userWorkspaces.some((w) => w.id === latest)) return latest;
    return userWorkspaces[0]?.id ?? null;
  }, [state.currentUser, state.latestWorkspaceByEmail, userWorkspaces]);

  const activeWorkspace = userWorkspaces.find((w) => w.id === activeWorkspaceId) ?? null;

  // Filtered workspace entities
  const wsAccounts = useMemo(
    () => state.accounts.filter((a) => a.workspaceId === activeWorkspaceId),
    [state.accounts, activeWorkspaceId]
  );
  const wsTransactions = useMemo(
    () => state.transactions.filter((t) => t.workspaceId === activeWorkspaceId),
    [state.transactions, activeWorkspaceId]
  );
  const wsGoals = useMemo(
    () => state.goals.filter((g) => g.workspaceId === activeWorkspaceId),
    [state.goals, activeWorkspaceId]
  );
  const wsTemplates = useMemo(
    () => state.templates.filter((t) => t.workspaceId === activeWorkspaceId),
    [state.templates, activeWorkspaceId]
  );
  const wsBillGroups = useMemo(
    () => state.billGroups.filter((b) => b.workspaceId === activeWorkspaceId),
    [state.billGroups, activeWorkspaceId]
  );
  const wsCategories = useMemo(
    () => (state.categories ?? []).filter((c) => c.workspaceId === activeWorkspaceId),
    [state.categories, activeWorkspaceId]
  );

  const wsPockets = useMemo(
    () => (state.pockets ?? []).filter((p) => p.workspaceId === activeWorkspaceId),
    [state.pockets, activeWorkspaceId]
  );

  const hasGoalBadge = useMemo(() => {
    for (const acc of wsAccounts.filter((a) => !a.archived)) {
      const accGoals = wsGoals.filter((g) => !g.archived && g.accountId === acc.id);
      if (accGoals.length === 0) continue;
      const accPockets = wsPockets.filter((p) => p.accountId === acc.id && !p.archived);
      const pools = new Map<string, typeof accGoals>();
      for (const g of accGoals) {
        const key = g.pocketId ?? '__account__';
        const list = pools.get(key) ?? [];
        list.push(g);
        pools.set(key, list);
      }
      for (const [poolKey, poolGoals] of pools.entries()) {
        const bal =
          poolKey === '__account__'
            ? computeAccountBalance(acc, wsTransactions)
            : computePocketBalance(poolKey, acc, wsTransactions, accPockets);
        const allocated = poolGoals.reduce((s, g) => s + (g.allocatedAmount ?? 0), 0);
        const unallocated = bal - allocated;
        if (unallocated < 0) return true;
        if (unallocated > 0 && poolGoals.some((g) => (g.allocatedAmount ?? 0) < g.targetAmount)) {
          return true;
        }
      }
    }
    return false;
  }, [wsAccounts, wsPockets, wsGoals, wsTransactions]);

  const savedThemeId = activeWorkspace?.themeId ?? 'editorial-obsidian';
  const activeTheme = useMemo(
    () => getThemeById(previewThemeId ?? savedThemeId),
    [previewThemeId, savedThemeId]
  );

  useEffect(() => {
    const root = document.documentElement.style;
    root.setProperty('--theme-bg', activeTheme.bg);
    root.setProperty('--theme-surface', activeTheme.surface);
    root.setProperty('--theme-text', activeTheme.text);
    root.setProperty('--theme-muted', activeTheme.muted);
    root.setProperty('--theme-border', activeTheme.border);
    root.setProperty('--theme-accent', activeTheme.accent);
    root.setProperty('--theme-accent-fg', activeTheme.accentFg);
  }, [activeTheme]);

  // Sync highestReachedMilestone whenever account balances grow
  useEffect(() => {
    if (!activeWorkspaceId) return;
    let changed = false;
    const updatedGoals = state.goals.map((g) => {
      if (g.workspaceId !== activeWorkspaceId || g.archived) return g;
      const acc = state.accounts.find((a) => a.id === g.accountId);
      if (!acc) return g;
      const bal = computeAccountBalance(acc, state.transactions);
      if (bal > g.highestReachedMilestone) {
        changed = true;
        return { ...g, highestReachedMilestone: bal };
      }
      return g;
    });
    if (changed) {
      setState((prev) => ({ ...prev, goals: updatedGoals }));
    }
  }, [state.transactions, state.accounts, activeWorkspaceId]);

  const handleLogin = (user: User) => {
    setState((prev) => {
      const email = user.email.toLowerCase();
      const hasWs = prev.workspaces.some((w) =>
        w.members.some((m) => m.email.toLowerCase() === email)
      );
      if (hasWs) {
        return { ...prev, currentUser: user };
      }
      // If brand new Gmail user with no workspace yet, auto-create a starter workspace
      const newWsId = uid('ws');
      return {
        ...prev,
        currentUser: user,
        latestWorkspaceByEmail: { ...prev.latestWorkspaceByEmail, [email]: newWsId },
        workspaces: [
          ...prev.workspaces,
          {
            id: newWsId,
            name: `${user.name.split(' ')[0]}'s Workspace`,
            code: `WS_00${prev.workspaces.length + 1}`,
            members: [{ email, name: user.name, invitedAt: new Date().toISOString() }],
            createdAt: new Date().toISOString(),
          },
        ],
      };
    });
  };

  const handleLogout = () => {
    setState((prev) => ({ ...prev, currentUser: null }));
    setActiveTab('overview');
  };

  const handleSelectWorkspace = (wsId: string) => {
    if (!state.currentUser) return;
    const email = state.currentUser.email.toLowerCase();
    setState((prev) => ({
      ...prev,
      latestWorkspaceByEmail: { ...prev.latestWorkspaceByEmail, [email]: wsId },
    }));
    setSelectedAccountId(null);
    notify('Workspace switched & saved as latest visit');
  };

  const handleCreateWorkspace = (name: string) => {
    if (!state.currentUser) return;
    const email = state.currentUser.email.toLowerCase();
    const newId = uid('ws');
    setState((prev) => ({
      ...prev,
      latestWorkspaceByEmail: { ...prev.latestWorkspaceByEmail, [email]: newId },
      workspaces: [
        ...prev.workspaces,
        {
          id: newId,
          name,
          code: `WS_${String(prev.workspaces.length + 1).padStart(3, '0')}`,
          members: [{ email, name: state.currentUser!.name, invitedAt: new Date().toISOString() }],
          createdAt: new Date().toISOString(),
        },
      ],
    }));
    notify(`Workspace "${name}" dibuat`);
  };

  const handleInviteMember = (workspaceId: string, name: string, email: string) => {
    setState((prev) => ({
      ...prev,
      workspaces: prev.workspaces.map((w) => {
        if (w.id !== workspaceId) return w;
        if (w.members.some((m) => m.email.toLowerCase() === email.toLowerCase())) return w;
        return {
          ...w,
          members: [...w.members, { email, name, invitedAt: new Date().toISOString() }],
        };
      }),
    }));
    notify(`${name} (${email}) diundang ke workspace`);
  };

  if (!state.currentUser) {
    return <GmailLoginScreen onLogin={handleLogin} />;
  }

  const actorName = state.currentUser.name;

  // --- Handlers ---
  const handleAddAccount = (data: {
    name: string;
    bank: string;
    initialBalance: number;
    accentColor: string;
    iconId?: string;
    adminFeeEnabled: boolean;
    adminFeeAmount: number;
    adminFeeDay: number;
  }) => {
    if (!activeWorkspaceId) return;
    const nowIso = new Date().toISOString();
    const newAcc = {
      id: uid('acc'),
      workspaceId: activeWorkspaceId,
      name: data.name,
      bank: data.bank,
      initialBalance: 0,
      accentColor: data.accentColor,
      iconId: data.iconId,
      adminFee: {
        enabled: data.adminFeeEnabled,
        amount: data.adminFeeAmount,
        dayOfMonth: data.adminFeeDay,
      },
      archived: false,
      createdAt: nowIso,
    };
    const firstTx: Transaction | null =
      data.initialBalance !== 0
        ? {
            id: uid('tx'),
            workspaceId: activeWorkspaceId,
            accountId: newAcc.id,
            parentId: null,
            title: 'Saldo Awal',
            type: data.initialBalance >= 0 ? 'in' : 'out',
            amount: Math.abs(data.initialBalance),
            checklistEnabled: true,
            status: 'done',
            month: currentMonthISO(),
            date: todayISO(),
            archived: false,
            logs: [{ id: uid('log'), action: 'created (saldo awal)', by: actorName, at: nowIso }],
            createdAt: nowIso,
          }
        : null;
    setState((prev) => ({
      ...prev,
      accounts: [...prev.accounts, newAcc],
      transactions: firstTx ? [...prev.transactions, firstTx] : prev.transactions,
    }));
    notify(`Rekening "${data.name}" ditambahkan`);
  };

  const handleRunAdminFees = () => {
    if (!activeWorkspaceId) return;
    const curMonth = currentMonthISO();
    const todayDay = new Date().getDate();
    const newTxs: Transaction[] = [];
    const updatedAccounts = state.accounts.map((acc) => {
      if (
        acc.workspaceId !== activeWorkspaceId ||
        acc.archived ||
        !acc.adminFee.enabled ||
        acc.adminFee.amount <= 0 ||
        acc.adminFee.lastGeneratedMonth === curMonth
      ) {
        return acc;
      }
      // Generate admin fee OUT transaction for current month
      const dayStr = String(Math.min(28, acc.adminFee.dayOfMonth)).padStart(2, '0');
      const nowIso = new Date().toISOString();
      newTxs.push({
        id: uid('tx'),
        workspaceId: activeWorkspaceId,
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
        logs: [{ id: uid('log'), action: 'created (auto admin fee)', by: actorName, at: nowIso }],
        createdAt: nowIso,
      });
      return {
        ...acc,
        adminFee: { ...acc.adminFee, lastGeneratedMonth: curMonth },
      };
    });

    if (newTxs.length === 0) {
      notify(`Semua biaya admin bulan ${curMonth} sudah tersinkronisasi (hari ini tgl ${todayDay})`);
      return;
    }

    setState((prev) => ({
      ...prev,
      accounts: updatedAccounts,
      transactions: [...prev.transactions, ...newTxs],
    }));
    notify(`${newTxs.length} transaksi biaya admin otomatis dibuat`);
  };

  const handleMove = (data: {
    fromAccountId: string;
    toAccountId: string;
    amount: number;
    title: string;
    date: string;
  }) => {
    if (!activeWorkspaceId) return;
    const fromAcc = wsAccounts.find((a) => a.id === data.fromAccountId);
    const toAcc = wsAccounts.find((a) => a.id === data.toAccountId);
    if (!fromAcc || !toAcc) return;

    const pairId = uid('move');
    const nowIso = new Date().toISOString();
    const month = data.date.slice(0, 7);

    const outTx: Transaction = {
      id: uid('tx'),
      workspaceId: activeWorkspaceId,
      accountId: fromAcc.id,
      parentId: null,
      title: `${data.title} → ${toAcc.name}`,
      type: 'out',
      amount: data.amount,
      checklistEnabled: false,
      status: 'done',
      month,
      date: data.date,
      movePairId: pairId,
      moveTargetAccountId: toAcc.id,
      archived: false,
      logs: [{ id: uid('log'), action: 'created (move out)', by: actorName, at: nowIso }],
      createdAt: nowIso,
    };

    const inTx: Transaction = {
      id: uid('tx'),
      workspaceId: activeWorkspaceId,
      accountId: toAcc.id,
      parentId: null,
      title: `${data.title} ← ${fromAcc.name}`,
      type: 'in',
      amount: data.amount,
      checklistEnabled: false,
      status: 'done',
      month,
      date: data.date,
      movePairId: pairId,
      moveTargetAccountId: fromAcc.id,
      archived: false,
      logs: [{ id: uid('log'), action: 'created (move in)', by: actorName, at: nowIso }],
      createdAt: nowIso,
    };

    setState((prev) => ({
      ...prev,
      transactions: [...prev.transactions, outTx, inTx],
    }));
    notify(`Move berhasil: OUT di ${fromAcc.name} & IN di ${toAcc.name}`);
  };

  const handleAddCategory = (name: string, type: TransactionType, color = '#0A0A0A'): string => {
    if (!activeWorkspaceId) return '';
    const newId = uid('cat');
    const newCat: Category = {
      id: newId,
      workspaceId: activeWorkspaceId,
      name,
      type,
      color,
      createdAt: new Date().toISOString(),
    };
    setState((prev) => ({
      ...prev,
      categories: [...(prev.categories ?? []), newCat],
    }));
    notify(`Kategori "${name}" ditambahkan`);
    return newId;
  };

  const handleAddPocket = (accountId: string, name: string, color?: string) => {
    if (!activeWorkspaceId || !name.trim()) return;
    const pocket: Pocket = {
      id: uid('pkt'),
      workspaceId: activeWorkspaceId,
      accountId,
      name: name.trim(),
      color: color || '#0ea5e9',
      archived: false,
      createdAt: new Date().toISOString(),
    };
    setState((prev) => ({
      ...prev,
      pockets: [...(prev.pockets ?? []), pocket],
    }));
    notify(`Pocket "${name.trim()}" ditambahkan`);
  };

  const handleDeletePocket = (pocketId: string) => {
    setState((prev) => ({
      ...prev,
      pockets: (prev.pockets ?? []).filter((p) => p.id !== pocketId),
      goals: prev.goals.map((g) => (g.pocketId === pocketId ? { ...g, pocketId: null } : g)),
    }));
    notify('Pocket dihapus');
  };

  const handleAddTransaction = (data: {
    accountId: string;
    parentId: string | null;
    categoryId?: string | null;
    title: string;
    type: TransactionType;
    amount: number;
    notes?: string;
    checklistEnabled: boolean;
    month: string;
    date: string | null;
    pocketAllocations?: PocketAllocation[];
  }) => {
    if (!activeWorkspaceId) return;
    const nowIso = new Date().toISOString();
    const tx: Transaction = {
      id: uid('tx'),
      workspaceId: activeWorkspaceId,
      accountId: data.accountId,
      parentId: data.parentId,
      categoryId: data.categoryId ?? null,
      title: data.title,
      type: data.type,
      amount: data.amount,
      notes: data.notes,
      pocketAllocations:
        data.pocketAllocations && data.pocketAllocations.length > 0
          ? data.pocketAllocations
          : undefined,
      checklistEnabled: true,
      status: 'draft',
      month: data.month,
      date: null,
      archived: false,
      logs: [{ id: uid('log'), action: 'created', by: actorName, at: nowIso }],
      createdAt: nowIso,
    };
    setState((prev) => ({ ...prev, transactions: [...prev.transactions, tx] }));
    notify(`Transaksi "${data.title}" disimpan`);
  };

  const handleAdjustAccountBalance = (
    accountId: string,
    targetNominal: number,
    title?: string
  ) => {
    if (!activeWorkspaceId) return;
    const acc = state.accounts.find((a) => a.id === accountId);
    if (!acc) return;
    const currentBal = computeAccountBalance(acc, state.transactions);
    const delta = targetNominal - currentBal;
    if (delta === 0) {
      notify('Saldo sudah sesuai target nominal');
      return;
    }
    const nowIso = new Date().toISOString();
    const tx: Transaction = {
      id: uid('tx'),
      workspaceId: activeWorkspaceId,
      accountId,
      parentId: null,
      title: title?.trim() || 'Adjustment Saldo',
      type: delta > 0 ? 'in' : 'out',
      amount: Math.abs(delta),
      notes: `Adjustment saldo dari ${currentBal.toLocaleString('id-ID')} ke ${targetNominal.toLocaleString('id-ID')}`,
      checklistEnabled: true,
      status: 'done',
      month: currentMonthISO(),
      date: todayISO(),
      archived: false,
      logs: [{ id: uid('log'), action: 'created (adjustment)', by: actorName, at: nowIso }],
      createdAt: nowIso,
    };
    setState((prev) => ({ ...prev, transactions: [...prev.transactions, tx] }));
    notify(`Adjustment ${delta > 0 ? 'IN' : 'OUT'} berhasil dicatat`);
  };

  const handleAddBillTransactions = (
    accountId: string,
    parentId: string | null,
    billGroupId: string,
    items: BillItem[],
    checklistEnabled: boolean,
    month: string,
    date: string | null
  ) => {
    if (!activeWorkspaceId) return;
    const nowIso = new Date().toISOString();
    const paidDate = date ?? todayISO();
    const paidIds = new Set(items.map((i) => i.id));
    const created: Transaction[] = items.map((item) => ({
      id: uid('tx'),
      workspaceId: activeWorkspaceId,
      accountId,
      parentId,
      title: item.title,
      type: 'out',
      amount: item.amount,
      checklistEnabled: true,
      status: 'draft',
      month,
      date: null,
      billGroupId,
      billItemId: item.id,
      archived: false,
      logs: [{ id: uid('log'), action: 'created (from tagihan)', by: actorName, at: nowIso }],
      createdAt: nowIso,
    }));
    setState((prev) => ({
      ...prev,
      transactions: [...prev.transactions, ...created],
      billGroups: prev.billGroups.map((g) =>
        g.id === billGroupId
          ? {
              ...g,
              items: g.items.map((it) =>
                paidIds.has(it.id) ? { ...it, status: 'paid', paidAt: paidDate } : it
              ),
            }
          : g
      ),
    }));
    notify(`${created.length} transaksi tagihan otomatis dibuat & ditandai Paid`);
  };

  const handleToggleLevelChecklist = (levelKey: string) => {
    setState((prev) => {
      const current = Boolean(prev.checklistLevels?.[levelKey]);
      const next = !current;
      return {
        ...prev,
        checklistLevels: {
          ...(prev.checklistLevels ?? {}),
          [levelKey]: next,
        },
      };
    });
  };

  const handleUpdateTransaction = (
    id: string,
    patch: {
      accountId?: string;
      title: string;
      type: TransactionType;
      amount: number;
      categoryId?: string | null;
      notes?: string;
      pocketAllocations?: PocketAllocation[];
    }
  ) => {
    const nowIso = new Date().toISOString();
    setState((prev) => {
      const target = prev.transactions.find((t) => t.id === id);
      const isAccountChanged = Boolean(
        target && patch.accountId && patch.accountId !== target.accountId
      );
      const descendantIds = new Set<string>();
      if (isAccountChanged) {
        const stack = [id];
        while (stack.length > 0) {
          const cur = stack.pop()!;
          for (const t of prev.transactions) {
            if (t.parentId === cur) {
              descendantIds.add(t.id);
              stack.push(t.id);
            }
          }
        }
      }
      const nextAccName = isAccountChanged
        ? prev.accounts.find((a) => a.id === patch.accountId)?.name ?? 'rekening baru'
        : '';

      return {
        ...prev,
        transactions: prev.transactions.map((t) => {
          if (t.id === id) {
            return {
              ...t,
              accountId: patch.accountId ?? t.accountId,
              parentId: isAccountChanged ? null : t.parentId,
              title: patch.title,
              type: patch.type,
              categoryId: patch.categoryId ?? null,
              amount: patch.amount,
              notes: patch.notes,
              pocketAllocations:
                patch.pocketAllocations !== undefined
                  ? patch.pocketAllocations.length > 0
                    ? patch.pocketAllocations
                    : undefined
                  : t.pocketAllocations,
              logs: [
                ...t.logs,
                {
                  id: uid('log'),
                  action: isAccountChanged ? `moved to ${nextAccName} & updated` : 'updated',
                  by: actorName,
                  at: nowIso,
                },
              ],
            };
          }
          if (isAccountChanged && descendantIds.has(t.id)) {
            return {
              ...t,
              accountId: patch.accountId!,
              logs: [
                ...t.logs,
                {
                  id: uid('log'),
                  action: `moved to ${nextAccName} (with parent)`,
                  by: actorName,
                  at: nowIso,
                },
              ],
            };
          }
          return t;
        }),
      };
    });
    notify('Transaksi diperbarui');
  };

  const handleToggleChecklist = (id: string) => {
    const nowIso = new Date().toISOString();
    setState((prev) => ({
      ...prev,
      transactions: prev.transactions.map((t) => {
        if (t.id !== id) return t;
        const nextStatus = t.status === 'done' ? 'draft' : 'done';
        return {
          ...t,
          status: nextStatus,
          date: nextStatus === 'done' ? todayISO() : null,
          logs: [
            ...t.logs,
            {
              id: uid('log'),
              action: nextStatus === 'done' ? 'marked as done' : 'marked as draft',
              by: actorName,
              at: nowIso,
            },
          ],
        };
      }),
    }));
  };

  const handleArchiveTransaction = (id: string, archived: boolean) => {
    const nowIso = new Date().toISOString();
    setState((prev) => ({
      ...prev,
      transactions: prev.transactions.map((t) =>
        t.id === id
          ? {
              ...t,
              archived,
              logs: [
                ...t.logs,
                {
                  id: uid('log'),
                  action: archived ? 'archived' : 'restored',
                  by: actorName,
                  at: nowIso,
                },
              ],
            }
          : t
      ),
    }));
  };

  const handleDeleteTransaction = (id: string) => {
    // Also delete nested descendants
    setState((prev) => {
      const toDelete = new Set<string>([id]);
      let added = true;
      while (added) {
        added = false;
        for (const t of prev.transactions) {
          if (t.parentId && toDelete.has(t.parentId) && !toDelete.has(t.id)) {
            toDelete.add(t.id);
            added = true;
          }
        }
      }
      return {
        ...prev,
        transactions: prev.transactions.filter((t) => !toDelete.has(t.id)),
      };
    });
    notify('Transaksi dihapus permanen');
  };

  const handleBulkArchiveTransactions = (ids: string[], archived: boolean) => {
    const idSet = new Set(ids);
    const nowIso = new Date().toISOString();
    setState((prev) => ({
      ...prev,
      transactions: prev.transactions.map((t) =>
        idSet.has(t.id)
          ? {
              ...t,
              archived,
              logs: [
                ...t.logs,
                {
                  id: uid('log'),
                  action: archived ? 'archived' : 'restored',
                  by: actorName,
                  at: nowIso,
                },
              ],
            }
          : t
      ),
    }));
    notify(`${ids.length} transaksi ${archived ? 'diarsipkan' : 'dipulihkan'}`);
  };

  const handleBulkDeleteTransactions = (ids: string[]) => {
    setState((prev) => {
      const toDelete = new Set<string>(ids);
      let added = true;
      while (added) {
        added = false;
        for (const t of prev.transactions) {
          if (t.parentId && toDelete.has(t.parentId) && !toDelete.has(t.id)) {
            toDelete.add(t.id);
            added = true;
          }
        }
      }
      return {
        ...prev,
        transactions: prev.transactions.filter((t) => !toDelete.has(t.id)),
      };
    });
    notify(`${ids.length} transaksi dihapus permanen`);
  };

  const handleApplyTemplate = (
    accountId: string,
    parentId: string | null,
    items: TemplateItem[]
  ) => {
    if (!activeWorkspaceId) return;
    const nowIso = new Date().toISOString();
    const curMonth = currentMonthISO();
    const generated: Transaction[] = [];

    const walk = (list: TemplateItem[], pId: string | null) => {
      for (const item of list) {
        const newId = uid('tx');
        generated.push({
          id: newId,
          workspaceId: activeWorkspaceId,
          accountId,
          parentId: pId,
          categoryId: item.categoryId ?? null,
          title: item.title,
          type: item.type,
          amount: item.amount,
          checklistEnabled: true,
          status: 'draft',
          month: curMonth,
          date: null,
          archived: false,
          logs: [{ id: uid('log'), action: 'created (from template)', by: actorName, at: nowIso }],
          createdAt: nowIso,
        });
        if (item.children && item.children.length > 0) {
          walk(item.children, newId);
        }
      }
    };

    walk(items, parentId);
    setState((prev) => ({ ...prev, transactions: [...prev.transactions, ...generated] }));
    setSelectedAccountId(accountId);
    setActiveTab('cashflow');
    notify(`${generated.length} transaksi dari template berhasil di-apply`);
  };

  // Pie Chart Data (1: Marked as Done, 2: All Transactions, 3: Unpaid Bills)
  const activeAccountsForChart = wsAccounts.filter((a) => !a.archived);
  const pieSlices = activeAccountsForChart.map((a) => ({
    id: a.id,
    label: a.name,
    bank: a.bank,
    value: computeAccountBalance(a, wsTransactions),
    color: a.accentColor,
    iconId: a.iconId,
  }));

  const allTxPieSlices = activeAccountsForChart.map((a) => ({
    id: a.id,
    label: a.name,
    bank: a.bank,
    value: computeAccountBalanceAll(a, wsTransactions),
    color: a.accentColor,
  }));

  const BILL_COLORS = ['#F59E0B', '#EF4444', '#6366F1', '#EC4899', '#14B8A6', '#F97316'];
  let unpaidItemCount = 0;
  const unpaidBillSlices = wsBillGroups
    .map((g, idx) => {
      const unpaidItems = (g.items ?? []).filter((it) => it.status !== 'paid');
      unpaidItemCount += unpaidItems.length;
      const unpaidSum = unpaidItems.reduce((s, it) => s + it.amount, 0);
      return {
        id: g.id,
        label: g.title,
        bank: `${unpaidItems.length} item`,
        value: unpaidSum,
        color: BILL_COLORS[idx % BILL_COLORS.length],
      };
    })
    .filter((s) => s.value > 0);

  const navItems: Array<{ key: TabKey; label: string; icon: React.ReactNode }> = [
    { key: 'overview', label: 'Overview', icon: <LayoutGrid className="w-4 h-4" /> },
    { key: 'cashflow', label: 'Cashflow', icon: <ArrowLeftRight className="w-4 h-4" /> },
    { key: 'goals', label: 'Goals', icon: <Target className="w-4 h-4" /> },
    { key: 'categories', label: 'Kategori', icon: <Tag className="w-4 h-4" /> },
    { key: 'templates', label: 'Templates', icon: <FileStack className="w-4 h-4" /> },
    { key: 'bills', label: 'Tagihan', icon: <Receipt className="w-4 h-4" /> },
  ];

  return (
    <div className="theme-app min-h-screen bg-[#FAFAFA] text-[#0A0A0A] pb-24 md:pb-12">
      {/* Top Architectural Header (Mobile-first compact -> Desktop spacious) */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur border-b border-[#E5E5E5]">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-7 h-7 bg-[#0A0A0A] text-white flex items-center justify-center shrink-0">
              <Layers className="w-3.5 h-3.5" />
            </div>
            <button
              onClick={() => setWsModalOpen(true)}
              className="flex items-center gap-1.5 px-2.5 py-1.5 border border-[#E5E5E5] hover:border-[#0A0A0A] bg-[#FAFAFA] text-left min-w-0 cursor-pointer"
            >
              <span className="text-xs sm:text-sm font-medium truncate max-w-[130px] sm:max-w-[200px]">
                {activeWorkspace?.name ?? 'Workspace'}
              </span>
              <ChevronDown className="w-3.5 h-3.5 text-[#737373] shrink-0" />
            </button>
          </div>

          {/* Desktop Navigation */}
          <nav className="hidden md:flex items-center gap-1">
            {navItems.map((n) => (
              <button
                key={n.key}
                onClick={() => setActiveTab(n.key)}
                className={`relative px-3 py-1.5 text-xs font-mono-tech uppercase transition-colors cursor-pointer ${
                  activeTab === n.key
                    ? 'bg-[#0A0A0A] text-white'
                    : 'text-[#737373] hover:text-[#0A0A0A]'
                }`}
              >
                {n.label}
                {n.key === 'goals' && hasGoalBadge && (
                  <span
                    aria-label="Ada saldo alokasi goal"
                    className="absolute -top-1 -right-1 w-2.5 h-2.5 rounded-full bg-red-600 ring-2 ring-white"
                  />
                )}
              </button>
            ))}
          </nav>

          {/* Right Utilities */}
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              disabled={refreshing}
              onClick={() => {
                setRefreshing(true);
                setRefreshTick((t) => t + 1);
                notify('Menyinkronkan data...');
              }}
              title="Refresh & Sync Data"
              aria-label="Refresh & Sync Data"
              className="p-1.5 border border-[#E5E5E5] bg-white text-[#737373] hover:text-[#0A0A0A] disabled:opacity-50 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
            </button>
            <button
              onClick={() => {
                setPreviewThemeId(savedThemeId);
                setThemeModalOpen(true);
              }}
              title="Ganti Tema Warna Workspace"
              className="px-2.5 py-1.5 text-[11px] font-mono-tech uppercase border border-[#E5E5E5] bg-white text-[#737373] hover:text-[#0A0A0A] flex items-center gap-1 cursor-pointer"
            >
              <Palette className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Tema</span>
            </button>
            <button
              onClick={() => setShowArchived((v) => !v)}
              title="Toggle Archived View"
              className={`px-2.5 py-1.5 text-[11px] font-mono-tech uppercase border flex items-center gap-1 cursor-pointer ${
                showArchived
                  ? 'border-[#0A0A0A] bg-[#0A0A0A] text-white'
                  : 'border-[#E5E5E5] bg-white text-[#737373] hover:text-[#0A0A0A]'
              }`}
            >
              <Archive className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">{showArchived ? 'Archive ON' : 'Archive'}</span>
            </button>

            {state.currentUser.avatarUrl && (
              <img
                src={state.currentUser.avatarUrl}
                alt={state.currentUser.name}
                className="w-7 h-7 border border-[#E5E5E5] object-cover"
                referrerPolicy="no-referrer"
              />
            )}

            <button
              onClick={handleLogout}
              title={`Logout (${state.currentUser.email})`}
              className="p-2 border border-[#E5E5E5] bg-white text-[#737373] hover:text-[#0A0A0A] cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </header>

      {/* Main Content Container */}
      <main className="max-w-6xl mx-auto px-4 sm:px-6 pt-5 sm:pt-8 space-y-6 sm:space-y-8">
        {activeTab === 'overview' && (
          <>
            <FuturisticPieChart
              slices={pieSlices}
              allTxSlices={allTxPieSlices}
              unpaidBillSlices={unpaidBillSlices}
              unpaidItemCount={unpaidItemCount}
              onSelectAccount={(accId) => {
                setSelectedAccountId(accId);
                setActiveTab('cashflow');
              }}
              onSelectBills={() => setActiveTab('bills')}
            />
            <OverviewGoalsCard
              goals={wsGoals}
              accounts={wsAccounts}
              pockets={wsPockets}
              transactions={wsTransactions}
              quote={activeWorkspace?.goalQuote ?? ''}
              onUpdateQuote={(nextQuote) => {
                if (!activeWorkspaceId) return;
                setState((p) => ({
                  ...p,
                  workspaces: p.workspaces.map((w) =>
                    w.id === activeWorkspaceId ? { ...w, goalQuote: nextQuote } : w
                  ),
                }));
                notify('Quote goals diperbarui');
              }}
              onOpenGoalsTab={() => setActiveTab('goals')}
            />
            <AccountsPanel
              accounts={wsAccounts}
              pockets={wsPockets}
              transactions={wsTransactions}
              showArchived={showArchived}
              onAddAccount={handleAddAccount}
              onAddPocket={handleAddPocket}
              onDeletePocket={handleDeletePocket}
              onRenameAccount={(id, name, bank, initialBalance, iconId) => {
                const nowIso = new Date().toISOString();
                setState((p) => {
                  const targetAcc = p.accounts.find((a) => a.id === id);
                  const existingSaldoAwal = p.transactions.find(
                    (t) =>
                      t.accountId === id &&
                      t.parentId === null &&
                      !t.archived &&
                      t.title === 'Saldo Awal'
                  );

                  let nextTransactions = p.transactions;
                  if (existingSaldoAwal) {
                    if (initialBalance === 0) {
                      nextTransactions = p.transactions.filter(
                        (t) => t.id !== existingSaldoAwal.id
                      );
                    } else {
                      nextTransactions = p.transactions.map((t) =>
                        t.id === existingSaldoAwal.id
                          ? {
                              ...t,
                              type: initialBalance >= 0 ? 'in' : 'out',
                              amount: Math.abs(initialBalance),
                              status: 'done',
                              logs: [
                                ...t.logs,
                                {
                                  id: uid('log'),
                                  action: 'updated saldo awal',
                                  by: actorName,
                                  at: nowIso,
                                },
                              ],
                            }
                          : t
                      );
                    }
                  } else if (initialBalance !== 0 && targetAcc) {
                    const accDate = targetAcc.createdAt.slice(0, 10);
                    const accMonth = targetAcc.createdAt.slice(0, 7);
                    nextTransactions = [
                      ...p.transactions,
                      {
                        id: uid('tx'),
                        workspaceId: targetAcc.workspaceId,
                        accountId: id,
                        parentId: null,
                        title: 'Saldo Awal',
                        type: initialBalance >= 0 ? 'in' : 'out',
                        amount: Math.abs(initialBalance),
                        checklistEnabled: true,
                        status: 'done',
                        month: accMonth,
                        date: accDate,
                        archived: false,
                        logs: [
                          {
                            id: uid('log'),
                            action: 'created (saldo awal)',
                            by: actorName,
                            at: nowIso,
                          },
                        ],
                        createdAt: targetAcc.createdAt,
                      },
                    ];
                  }

                  return {
                    ...p,
                    accounts: p.accounts.map((a) =>
                      a.id === id ? { ...a, name, bank, initialBalance: 0, iconId } : a
                    ),
                    transactions: nextTransactions,
                  };
                });
                notify(`Rekening "${name}" diperbarui`);
              }}
              onArchiveAccount={(id, archived) =>
                setState((p) => ({
                  ...p,
                  accounts: p.accounts.map((a) => (a.id === id ? { ...a, archived } : a)),
                }))
              }
              onDeleteAccount={(id) =>
                setState((p) => ({
                  ...p,
                  accounts: p.accounts.filter((a) => a.id !== id),
                  transactions: p.transactions.filter((t) => t.accountId !== id),
                  goals: p.goals.filter((g) => g.accountId !== id),
                }))
              }
              onSelectAccount={(id) => {
                setSelectedAccountId(id);
                setActiveTab('cashflow');
              }}
              onOpenMove={() => setMoveModalOpen(true)}
              onRunAdminFees={handleRunAdminFees}
              syncing={refreshing}
              onSyncBalance={(accId) => {
                setRefreshing(true);
                setRefreshTick((t) => t + 1);
                if (accId) {
                  const acc = wsAccounts.find((a) => a.id === accId);
                  if (acc) {
                    notify(`Menyinkronkan saldo ${acc.name}...`);
                    return;
                  }
                }
                notify('Menyinkronkan saldo semua rekening...');
              }}
            />
          </>
        )}

        {activeTab === 'cashflow' && (
          <TransactionsPanel
            accounts={wsAccounts}
            selectedAccountId={selectedAccountId}
            onSelectAccount={setSelectedAccountId}
            transactions={wsTransactions}
            pockets={wsPockets}
            billGroups={wsBillGroups}
            categories={wsCategories}
            showArchived={showArchived}
            checklistLevels={state.checklistLevels ?? {}}
            onToggleLevelChecklist={handleToggleLevelChecklist}
            onQuickCreateCategory={(name, type) => handleAddCategory(name, type)}
            onAddTransaction={handleAddTransaction}
            onAdjustAccountBalance={handleAdjustAccountBalance}
            onAddBillTransactions={handleAddBillTransactions}
            onUpdateTransaction={handleUpdateTransaction}
            onToggleChecklist={handleToggleChecklist}
            onArchiveTransaction={handleArchiveTransaction}
            onDeleteTransaction={handleDeleteTransaction}
            onBulkArchiveTransactions={handleBulkArchiveTransactions}
            onBulkDeleteTransactions={handleBulkDeleteTransactions}
            syncing={refreshing}
            onSyncBalance={(accId) => {
              setRefreshing(true);
              setRefreshTick((t) => t + 1);
              if (accId) {
                const acc = wsAccounts.find((a) => a.id === accId);
                if (acc) {
                  notify(`Menyinkronkan saldo ${acc.name}...`);
                  return;
                }
              }
              notify('Menyinkronkan saldo...');
            }}
            onOpenMove={() => setMoveModalOpen(true)}
          />
        )}

        {activeTab === 'goals' && (
          <GoalsPanel
            accounts={wsAccounts}
            pockets={wsPockets}
            goals={wsGoals}
            transactions={wsTransactions}
            showArchived={showArchived}
            onAddGoal={(data) => {
              if (!activeWorkspaceId) return;
              setState((p) => ({
                ...p,
                goals: [
                  ...p.goals,
                  {
                    id: uid('goal'),
                    workspaceId: activeWorkspaceId,
                    accountId: data.accountId,
                    pocketId: data.pocketId ?? null,
                    title: data.title,
                    targetAmount: data.targetAmount,
                    monthlyIncrementOverride: data.monthlyIncrementOverride,
                    allocatedAmount: 0,
                    highestReachedMilestone: 0,
                    archived: false,
                    createdAt: new Date().toISOString(),
                  },
                ],
              }));
              notify(`Goal "${data.title}" ditambahkan`);
            }}
            onUpdateGoal={(id, patch) => {
              setState((p) => ({
                ...p,
                goals: p.goals.map((g) => {
                  if (g.id !== id) return g;
                  const accountChanged = Boolean(patch.accountId && patch.accountId !== g.accountId);
                  const pocketChanged =
                    patch.pocketId !== undefined &&
                    (patch.pocketId ?? null) !== (g.pocketId ?? null);
                  return {
                    ...g,
                    ...patch,
                    ...(accountChanged || pocketChanged
                      ? { allocatedAmount: 0, highestReachedMilestone: 0 }
                      : {}),
                  };
                }),
              }));
              notify('Goal diperbarui');
            }}
            onAllocateGoals={(updates) => {
              if (updates.length === 0) return;
              const deltaMap = new Map(updates.map((u) => [u.goalId, u.delta]));
              setState((p) => ({
                ...p,
                goals: p.goals.map((g) => {
                  const delta = deltaMap.get(g.id);
                  if (delta === undefined) return g;
                  const nextAlloc = Math.max(
                    0,
                    Math.min(g.targetAmount, (g.allocatedAmount ?? 0) + delta)
                  );
                  return {
                    ...g,
                    allocatedAmount: nextAlloc,
                    highestReachedMilestone: Math.max(g.highestReachedMilestone, nextAlloc),
                  };
                }),
              }));
              notify('Alokasi EXP goal diperbarui');
            }}
            onArchiveGoal={(id, archived) =>
              setState((p) => ({
                ...p,
                goals: p.goals.map((g) => (g.id === id ? { ...g, archived } : g)),
              }))
            }
            onDeleteGoal={(id) =>
              setState((p) => ({ ...p, goals: p.goals.filter((g) => g.id !== id) }))
            }
          />
        )}

        {activeTab === 'categories' && (
          <CategoriesPanel
            categories={wsCategories}
            transactions={wsTransactions}
            onAddCategory={(name, type, color) => handleAddCategory(name, type, color)}
            onUpdateCategory={(id, name, type, color) => {
              setState((p) => ({
                ...p,
                categories: (p.categories ?? []).map((c) =>
                  c.id === id ? { ...c, name, type, color } : c
                ),
              }));
              notify('Kategori diperbarui');
            }}
            onDeleteCategory={(id) => {
              setState((p) => ({
                ...p,
                categories: (p.categories ?? []).filter((c) => c.id !== id),
                transactions: p.transactions.map((t) =>
                  t.categoryId === id ? { ...t, categoryId: null } : t
                ),
              }));
              notify('Kategori dihapus');
            }}
          />
        )}

        {activeTab === 'templates' && (
          <TemplatesPanel
            templates={wsTemplates}
            accounts={wsAccounts}
            transactions={wsTransactions}
            categories={wsCategories}
            onAddTemplate={(name, description, items) => {
              if (!activeWorkspaceId) return;
              setState((p) => ({
                ...p,
                templates: [
                  ...p.templates,
                  {
                    id: uid('tpl'),
                    workspaceId: activeWorkspaceId,
                    name,
                    description,
                    items,
                    createdAt: new Date().toISOString(),
                  },
                ],
              }));
              notify(`Template "${name}" dibuat`);
            }}
            onUpdateTemplate={(id, name, description, items) => {
              setState((p) => ({
                ...p,
                templates: p.templates.map((t) =>
                  t.id === id ? { ...t, name, description, items } : t
                ),
              }));
              notify(`Template "${name}" diperbarui`);
            }}
            onDeleteTemplate={(id) =>
              setState((p) => ({ ...p, templates: p.templates.filter((t) => t.id !== id) }))
            }
            onApplyTemplate={handleApplyTemplate}
          />
        )}

        {activeTab === 'bills' && (
          <BillsPanel
            billGroups={wsBillGroups}
            accounts={wsAccounts}
            onAddBillGroup={(title, items) => {
              if (!activeWorkspaceId) return;
              setState((p) => ({
                ...p,
                billGroups: [
                  ...p.billGroups,
                  {
                    id: uid('bill'),
                    workspaceId: activeWorkspaceId,
                    title,
                    items,
                    createdAt: new Date().toISOString(),
                  },
                ],
              }));
              notify(`Grup tagihan "${title}" dibuat`);
            }}
            onDeleteBillGroup={(id) =>
              setState((p) => ({ ...p, billGroups: p.billGroups.filter((b) => b.id !== id) }))
            }
            onAddBillItems={(billGroupId, newItems) => {
              setState((p) => ({
                ...p,
                billGroups: p.billGroups.map((g) =>
                  g.id === billGroupId ? { ...g, items: [...g.items, ...newItems] } : g
                ),
              }));
              notify(`${newItems.length} item tagihan ditambahkan ke grup`);
            }}
            onUpdateBillItem={(billGroupId, billItemId, patch) => {
              setState((p) => ({
                ...p,
                billGroups: p.billGroups.map((g) =>
                  g.id === billGroupId
                    ? {
                        ...g,
                        items: g.items.map((it) =>
                          it.id === billItemId ? { ...it, ...patch } : it
                        ),
                      }
                    : g
                ),
              }));
              notify('Item tagihan diperbarui');
            }}
            onDeleteBillItem={(billGroupId, billItemId) => {
              setState((p) => ({
                ...p,
                transactions: p.transactions.filter(
                  (tx) => !(tx.billGroupId === billGroupId && tx.billItemId === billItemId)
                ),
                billGroups: p.billGroups.map((g) =>
                  g.id === billGroupId
                    ? { ...g, items: g.items.filter((it) => it.id !== billItemId) }
                    : g
                ),
              }));
              notify('Item tagihan dihapus');
            }}
            onPayBillItems={(targets, accountId) => {
              if (!activeWorkspaceId || targets.length === 0) return;
              const nowIso = new Date().toISOString();
              const paidDate = todayISO();
              const paidMonth = currentMonthISO();
              const targetSet = new Set(targets.map((t) => `${t.billGroupId}::${t.billItemId}`));
              const created: Transaction[] = [];

              for (const t of targets) {
                const g = state.billGroups.find((bg) => bg.id === t.billGroupId);
                const it = g?.items.find((bi) => bi.id === t.billItemId);
                if (!g || !it) continue;
                created.push({
                  id: uid('tx'),
                  workspaceId: activeWorkspaceId,
                  accountId,
                  parentId: null,
                  title: it.title,
                  type: 'out',
                  amount: it.amount,
                  checklistEnabled: false,
                  status: 'done',
                  month: paidMonth,
                  date: paidDate,
                  billGroupId: g.id,
                  billItemId: it.id,
                  archived: false,
                  logs: [
                    {
                      id: uid('log'),
                      action: 'marked as done (tagihan paid)',
                      by: actorName,
                      at: nowIso,
                    },
                  ],
                  createdAt: nowIso,
                });
              }

              setState((p) => ({
                ...p,
                transactions: [
                  ...p.transactions.filter(
                    (tx) =>
                      !(
                        tx.billGroupId &&
                        tx.billItemId &&
                        targetSet.has(`${tx.billGroupId}::${tx.billItemId}`)
                      )
                  ),
                  ...created,
                ],
                billGroups: p.billGroups.map((g) => ({
                  ...g,
                  items: g.items.map((it) =>
                    targetSet.has(`${g.id}::${it.id}`)
                      ? { ...it, status: 'paid', paidAt: paidDate }
                      : it
                  ),
                })),
              }));
              notify(`${created.length} tagihan dibayar & transaksi OUT (Done) dibuat`);
            }}
            onUnpayBillItems={(targets) => {
              if (targets.length === 0) return;
              const targetSet = new Set(targets.map((t) => `${t.billGroupId}::${t.billItemId}`));
              setState((p) => ({
                ...p,
                transactions: p.transactions.filter(
                  (tx) =>
                    !(
                      tx.billGroupId &&
                      tx.billItemId &&
                      targetSet.has(`${tx.billGroupId}::${tx.billItemId}`)
                    )
                ),
                billGroups: p.billGroups.map((g) => ({
                  ...g,
                  items: g.items.map((it) =>
                    targetSet.has(`${g.id}::${it.id}`)
                      ? { ...it, status: 'unpaid', paidAt: null }
                      : it
                  ),
                })),
              }));
              notify(`${targets.length} tagihan ditandai Unpaid & transaksi terhubung dihapus`);
            }}
          />
        )}
      </main>

      {/* Mobile-First Bottom Sticky Navigation */}
      <nav className="md:hidden fixed bottom-0 inset-x-0 z-30 bg-white border-t border-[#E5E5E5] grid grid-cols-6">
        {navItems.map((n) => {
          const active = activeTab === n.key;
          return (
            <button
              key={n.key}
              onClick={() => setActiveTab(n.key)}
              className={`relative py-2.5 flex flex-col items-center justify-center gap-1 cursor-pointer ${
                active ? 'text-[#0A0A0A] font-semibold' : 'text-[#A3A3A3]'
              }`}
            >
              <span className="relative">
                {n.icon}
                {n.key === 'goals' && hasGoalBadge && (
                  <span
                    aria-label="Ada saldo alokasi goal"
                    className="absolute -top-1 -right-1.5 w-2 h-2 rounded-full bg-red-600"
                  />
                )}
              </span>
              <span className="font-mono-tech text-[9px] uppercase tracking-tight">{n.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Modals */}
      <WorkspaceModal
        open={wsModalOpen}
        onClose={() => setWsModalOpen(false)}
        currentUser={state.currentUser}
        workspaces={userWorkspaces}
        activeWorkspaceId={activeWorkspaceId}
        onSelectWorkspace={handleSelectWorkspace}
        onCreateWorkspace={handleCreateWorkspace}
        onInviteMember={handleInviteMember}
      />

      <MoveModal
        open={moveModalOpen}
        onClose={() => setMoveModalOpen(false)}
        accounts={wsAccounts}
        onMove={handleMove}
      />

      <ThemeModal
        open={themeModalOpen}
        savedThemeId={savedThemeId}
        previewThemeId={previewThemeId ?? savedThemeId}
        onSelectPreview={(id) => setPreviewThemeId(id)}
        onApply={(id) => {
          if (activeWorkspaceId) {
            setState((p) => ({
              ...p,
              workspaces: p.workspaces.map((w) =>
                w.id === activeWorkspaceId ? { ...w, themeId: id } : w
              ),
            }));
          }
          setPreviewThemeId(null);
          setThemeModalOpen(false);
          notify('Tema workspace diterapkan');
        }}
        onClose={() => {
          setPreviewThemeId(null);
          setThemeModalOpen(false);
        }}
      />

      {/* Toast Notification */}
      {toast && (
        <div className="fixed bottom-20 md:bottom-6 right-4 left-4 md:left-auto z-50 bg-[#0A0A0A] text-white px-4 py-3 text-xs font-mono-tech border border-white/15 shadow-lg">
          {toast}
        </div>
      )}
    </div>
  );
}

export default App;
