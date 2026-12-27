import React, { useMemo, useState } from 'react';
import {
  Plus,
  FolderOpen,
  ChevronRight,
  CheckSquare,
  Square,
  History,
  Archive,
  RotateCcw,
  Trash2,
  Pencil,
  ArrowDownLeft,
  ArrowUpRight,
  Receipt,
  Search,
  X,
  ArrowRightLeft,
  FolderTree,
  AlertCircle,
  MoreVertical,
  MessageSquare,
  Copy,
  Check,
  Download,
  SlidersHorizontal,
  TrendingUp,
  RefreshCw,
} from 'lucide-react';
import { ExportCashflowModal } from './ExportCashflowModal';
import { FutureBalanceModal } from './FutureBalanceModal';
import { SearchableCategorySelect } from './SearchableCategorySelect';
import { SearchableSelect } from './SearchableSelect';
import { BankLogo } from './BankIconPicker';
import { PocketAllocationPicker } from './PocketAllocationPicker';
import { NominalInput } from './NominalInput';
import { Account, BillGroup, BillItem, Category, Pocket, PocketAllocation, Transaction, TransactionType } from '../types';
import {
  MAIN_POCKET_ID,
  computeAccountBalance,
  currentMonthISO,
  formatDateTime,
  formatIDR,
  formatMonthLabel,
  todayISO,
} from '../utils/format';

interface Props {
  accounts: Account[];
  selectedAccountId: string | null;
  onSelectAccount: (id: string) => void;
  transactions: Transaction[];
  pockets: Pocket[];
  billGroups: BillGroup[];
  categories: Category[];
  showArchived: boolean;
  checklistLevels: Record<string, boolean>;
  onToggleLevelChecklist: (levelKey: string) => void;
  onQuickCreateCategory: (name: string, type: TransactionType) => string;
  onAddTransaction: (data: {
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
  }) => void;
  onAddBillTransactions: (
    accountId: string,
    parentId: string | null,
    billGroupId: string,
    items: BillItem[],
    checklistEnabled: boolean,
    month: string,
    date: string | null
  ) => void;
  onUpdateTransaction: (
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
  ) => void;
  onToggleChecklist: (id: string) => void;
  onArchiveTransaction: (id: string, archived: boolean) => void;
  onDeleteTransaction: (id: string) => void;
  onBulkArchiveTransactions: (ids: string[], archived: boolean) => void;
  onBulkDeleteTransactions: (ids: string[]) => void;
  onAdjustAccountBalance: (accountId: string, targetNominal: number, title?: string) => void;
  syncing?: boolean;
  onSyncBalance?: (accountId?: string) => void;
  onOpenMove: () => void;
}

export const TransactionsPanel: React.FC<Props> = ({
  accounts,
  selectedAccountId,
  onSelectAccount,
  transactions,
  pockets,
  billGroups,
  categories,
  showArchived,
  checklistLevels,
  onToggleLevelChecklist,
  onQuickCreateCategory,
  onAddTransaction,
  onAddBillTransactions,
  onUpdateTransaction,
  onToggleChecklist,
  onArchiveTransaction,
  onDeleteTransaction,
  onBulkArchiveTransactions,
  onBulkDeleteTransactions,
  onAdjustAccountBalance,
  syncing = false,
  onSyncBalance,
  onOpenMove,
}) => {
  const activeAccounts = accounts.filter((a) => !a.archived);
  const ALL_ACCOUNTS_ID = '__all__';
  const isAllAccounts = selectedAccountId === ALL_ACCOUNTS_ID && activeAccounts.length > 0;
  const effectiveAccountId = isAllAccounts
    ? ALL_ACCOUNTS_ID
    : selectedAccountId && activeAccounts.some((a) => a.id === selectedAccountId)
      ? selectedAccountId
      : activeAccounts[0]?.id ?? null;

  const activeAccount = isAllAccounts
    ? null
    : activeAccounts.find((a) => a.id === effectiveAccountId) ?? null;
  const activeAccountIds = useMemo(
    () => new Set(activeAccounts.map((a) => a.id)),
    [activeAccounts]
  );

  // Folder navigation state (null = Root level)
  const [currentParentId, setCurrentParentId] = useState<string | null>(null);

  // Search & Filter states
  const [searchQuery, setSearchQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState<'all' | TransactionType>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'done' | 'draft'>('all');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');

  // Bulk Selection Mode
  const [selectionMode, setSelectionMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Record<string, boolean>>({});

  // Nested Tree View Mode & WA Mode
  const [showNestedTx, setShowNestedTx] = useState(false);
  const [showWaMode, setShowWaMode] = useState(false);
  const [waCopied, setWaCopied] = useState(false);
  const [openMenuTxId, setOpenMenuTxId] = useState<string | null>(null);
  const [exportOpen, setExportOpen] = useState(false);
  const [adjustOpen, setAdjustOpen] = useState(false);
  const [adjustAccountId, setAdjustAccountId] = useState('');
  const [adjustTarget, setAdjustTarget] = useState('');
  const [adjustTitle, setAdjustTitle] = useState('Adjustment Saldo');
  const [futureOpen, setFutureOpen] = useState(false);
  const [syncConfirmTarget, setSyncConfirmTarget] = useState<{
    tx: Transaction;
    subTotal: number;
    diff: number;
  } | null>(null);
  const [nestedRootId, setNestedRootId] = useState<string>('');

  // Pagination (25 records per page + Load More)
  const PAGE_SIZE = 25;
  const [visibleLimit, setVisibleLimit] = useState(PAGE_SIZE);

  // Checklist mode is always active by default and cannot be disabled
  const isChecklistMode = true;
  void checklistLevels;
  void onToggleLevelChecklist;

  const handlePickAccount = (id: string) => {
    onSelectAccount(id);
    setCurrentParentId(null);
    setNestedRootId('');
    setVisibleLimit(PAGE_SIZE);
  };

  // Breadcrumb path
  const breadcrumbs = useMemo(() => {
    const trail: Transaction[] = [];
    let curId = currentParentId;
    while (curId) {
      const found = transactions.find((t) => t.id === curId);
      if (!found) break;
      trail.unshift(found);
      curId = found.parentId;
    }
    return trail;
  }, [currentParentId, transactions]);

  const accountActiveTxs = useMemo(
    () =>
      transactions.filter(
        (t) =>
          (isAllAccounts ? activeAccountIds.has(t.accountId) : t.accountId === effectiveAccountId) &&
          t.archived === showArchived
      ),
    [transactions, isAllAccounts, activeAccountIds, effectiveAccountId, showArchived]
  );

  const getFolderPathLabel = (tx: Transaction): string => {
    const parts = [tx.title];
    let cur: Transaction | undefined = tx;
    while (cur?.parentId) {
      const parent = accountActiveTxs.find((t) => t.id === cur!.parentId);
      if (!parent) break;
      parts.unshift(parent.title);
      cur = parent;
    }
    return parts.join(' / ');
  };

  const getSubMismatch = (tx: Transaction) => {
    const children = transactions.filter((c) => c.parentId === tx.id && !c.archived);
    if (children.length === 0) return null;
    const subTotal = children.reduce(
      (s, c) => s + (c.type === tx.type ? c.amount : -c.amount),
      0
    );
    if (subTotal === tx.amount) return null;
    const diff = subTotal - tx.amount;
    return {
      childCount: children.length,
      subTotal,
      diff,
      label:
        diff > 0
          ? `Total sub-transaksi lebih ${formatIDR(diff)} (${formatIDR(subTotal)} vs ${formatIDR(tx.amount)})`
          : `Total sub-transaksi kurang ${formatIDR(Math.abs(diff))} (${formatIDR(subTotal)} vs ${formatIDR(tx.amount)})`,
    };
  };

  const waText = useMemo(() => {
    if (!showWaMode || !effectiveAccountId) return '';
    const lines: string[] = [];
    const walkWa = (parentId: string | null, depth: number) => {
      const children = accountActiveTxs
        .filter((t) => t.parentId === parentId)
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      for (const ch of children) {
        const indent = '  '.repeat(depth);
        const prefix = depth === 0 ? '• ' : '- ';
        const sign = ch.type === 'in' ? '+' : '-';
        lines.push(`${indent}${prefix}${ch.title} — ${sign}${formatIDR(ch.amount)}`);
        walkWa(ch.id, depth + 1);
      }
    };

    if (nestedRootId) {
      const rootTx = accountActiveTxs.find((t) => t.id === nestedRootId);
      if (rootTx) {
        const sign = rootTx.type === 'in' ? '+' : '-';
        lines.push(`*${rootTx.title}* — ${sign}${formatIDR(rootTx.amount)}`);
        walkWa(rootTx.id, 1);
      }
    } else {
      walkWa(null, 0);
    }

    return lines.join('\n');
  }, [showWaMode, effectiveAccountId, nestedRootId, accountActiveTxs]);

  const nestedTreeRows = useMemo(() => {
    if (!showNestedTx || !effectiveAccountId) return [];
    const q = searchQuery.trim().toLowerCase();
    const matchesFilter = (t: Transaction) => {
      if (typeFilter !== 'all' && t.type !== typeFilter) return false;
      if (statusFilter !== 'all' && t.status !== statusFilter) return false;
      if (q) {
        const catName = t.categoryId
          ? (categories.find((c) => c.id === t.categoryId)?.name ?? '')
          : 'uncategorized';
        if (
          !t.title.toLowerCase().includes(q) &&
          !(t.notes ?? '').toLowerCase().includes(q) &&
          !catName.toLowerCase().includes(q)
        ) {
          return false;
        }
      }
      const effectiveDate = t.date ?? `${t.month}-01`;
      if (dateFrom && effectiveDate < dateFrom) return false;
      if (dateTo && effectiveDate > dateTo) return false;
      return true;
    };

    const result: Array<{ tx: Transaction; depth: number }> = [];
    const walk = (parentId: string | null, depth: number) => {
      const children = accountActiveTxs
        .filter((t) => t.parentId === parentId)
        .sort((a, b) => {
          const da = a.date ?? `${a.month}-01`;
          const db = b.date ?? `${b.month}-01`;
          return db.localeCompare(da) || b.createdAt.localeCompare(a.createdAt);
        });
      for (const ch of children) {
        if (matchesFilter(ch)) {
          result.push({ tx: ch, depth });
        }
        walk(ch.id, depth + 1);
      }
    };
    walk(nestedRootId || null, 0);
    return result;
  }, [
    showNestedTx,
    effectiveAccountId,
    nestedRootId,
    accountActiveTxs,
    searchQuery,
    typeFilter,
    statusFilter,
    dateFrom,
    dateTo,
    categories,
  ]);

  // Transactions at THIS level only + search & filter (newest to oldest)
  const levelTransactions = useMemo(() => {
    if (!effectiveAccountId) return [];
    const q = searchQuery.trim().toLowerCase();
    return transactions
      .filter((t) => {
        if (isAllAccounts) {
          if (!activeAccountIds.has(t.accountId)) return false;
        } else if (t.accountId !== effectiveAccountId) {
          return false;
        }
        if (t.parentId !== currentParentId) return false;
        if (t.archived !== showArchived) return false;
        if (typeFilter !== 'all' && t.type !== typeFilter) return false;
        if (statusFilter !== 'all' && t.status !== statusFilter) return false;
        if (q) {
          const catName = t.categoryId
            ? (categories.find((c) => c.id === t.categoryId)?.name ?? '')
            : 'uncategorized';
          if (
            !t.title.toLowerCase().includes(q) &&
            !(t.notes ?? '').toLowerCase().includes(q) &&
            !catName.toLowerCase().includes(q)
          ) {
            return false;
          }
        }
        const effectiveDate = t.date ?? `${t.month}-01`;
        if (dateFrom && effectiveDate < dateFrom) return false;
        if (dateTo && effectiveDate > dateTo) return false;
        return true;
      })
      .sort((a, b) => {
        const da = a.date ?? `${a.month}-01`;
        const db = b.date ?? `${b.month}-01`;
        return db.localeCompare(da) || b.createdAt.localeCompare(a.createdAt);
      });
  }, [
    transactions,
    isAllAccounts,
    activeAccountIds,
    effectiveAccountId,
    currentParentId,
    showArchived,
    typeFilter,
    statusFilter,
    searchQuery,
    dateFrom,
    dateTo,
    categories,
  ]);

  // Add Modal State
  const [addOpen, setAddOpen] = useState(false);
  const [addAccountId, setAddAccountId] = useState('');
  const [txType, setTxType] = useState<TransactionType>('out');
  const [outMode, setOutMode] = useState<'regular' | 'bill'>('regular');
  const [categoryId, setCategoryId] = useState<string>('');
  const [quickCatName, setQuickCatName] = useState('');
  const [title, setTitle] = useState('');
  const [amount, setAmount] = useState('');
  const [notes, setNotes] = useState('');
  const [pocketAllocations, setPocketAllocations] = useState<PocketAllocation[]>([]);
  const [month, setMonth] = useState(currentMonthISO());
  const [date, setDate] = useState(todayISO());

  // Bill picker inside Add Modal
  const [billSearch, setBillSearch] = useState('');
  const [selectedBillGroupId, setSelectedBillGroupId] = useState<string | null>(null);
  const [checkedBillIds, setCheckedBillIds] = useState<Record<string, boolean>>({});

  // Edit Modal State
  const [editingTx, setEditingTx] = useState<Transaction | null>(null);
  const [editAccountId, setEditAccountId] = useState('');
  const [editTitle, setEditTitle] = useState('');
  const [editType, setEditType] = useState<TransactionType>('out');
  const [editCategoryId, setEditCategoryId] = useState<string>('');
  const [editQuickCatName, setEditQuickCatName] = useState('');
  const [editAmount, setEditAmount] = useState('');
  const [editNotes, setEditNotes] = useState('');
  const [editPocketAllocations, setEditPocketAllocations] = useState<PocketAllocation[]>([]);

  // Log Drawer State
  const [logTx, setLogTx] = useState<Transaction | null>(null);

  const selectedBillGroup = billGroups.find((g) => g.id === selectedBillGroupId) ?? null;
  const filteredBillGroups = billGroups.filter((g) =>
    g.title.toLowerCase().includes(billSearch.trim().toLowerCase())
  );

  const openAddModal = () => {
    setAddAccountId(
      isAllAccounts ? activeAccounts[0]?.id ?? '' : effectiveAccountId ?? activeAccounts[0]?.id ?? ''
    );
    setTxType('out');
    setOutMode('regular');
    setCategoryId('');
    setQuickCatName('');
    setTitle('');
    setAmount('');
    setNotes('');
    setPocketAllocations([]);
    setMonth(currentMonthISO());
    setDate(todayISO());
    setBillSearch('');
    setSelectedBillGroupId(null);
    setCheckedBillIds({});
    setAddOpen(true);
  };

  const handleSelectBillGroup = (g: BillGroup) => {
    setSelectedBillGroupId(g.id);
    const initial: Record<string, boolean> = {};
    g.items.forEach((it) => {
      initial[it.id] = true;
    });
    setCheckedBillIds(initial);
  };

  const handleAddSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const targetAccId = currentParentTx
      ? currentParentTx.accountId
      : addAccountId || (isAllAccounts ? activeAccounts[0]?.id : effectiveAccountId);
    if (!targetAccId) return;

    if (txType === 'out' && outMode === 'bill') {
      if (!selectedBillGroup) return;
      const chosen = selectedBillGroup.items.filter((it) => checkedBillIds[it.id]);
      if (chosen.length === 0) return;
      onAddBillTransactions(
        targetAccId,
        currentParentId,
        selectedBillGroup.id,
        chosen,
        isChecklistMode,
        month,
        isChecklistMode ? null : date
      );
      setAddOpen(false);
      return;
    }

    if (!title.trim() || !Number(amount)) return;
    const txAmountNum = Number(amount);
    const cleanedAllocs = pocketAllocations.filter((a) => (Number(a.amount) || 0) > 0);
    const totalAlloc = cleanedAllocs.reduce((s, a) => s + a.amount, 0);
    if (totalAlloc > txAmountNum) {
      alert('Total alokasi pocket melebihi nominal transaksi!');
      return;
    }
    onAddTransaction({
      accountId: targetAccId,
      parentId: currentParentId,
      categoryId: categoryId || null,
      title: title.trim(),
      type: txType,
      amount: txAmountNum,
      notes: notes.trim() || undefined,
      checklistEnabled: isChecklistMode,
      month: isChecklistMode ? month : date.slice(0, 7),
      date: isChecklistMode ? null : date,
      pocketAllocations: cleanedAllocs.length > 0 ? cleanedAllocs : undefined,
    });
    setAddOpen(false);
  };

  const openEdit = (tx: Transaction) => {
    setEditingTx(tx);
    setEditAccountId(tx.accountId);
    setEditTitle(tx.title);
    setEditType(tx.type);
    setEditCategoryId(tx.categoryId ?? '');
    setEditQuickCatName('');
    setEditAmount(String(tx.amount));
    setEditNotes(tx.notes ?? '');
    setEditPocketAllocations(tx.pocketAllocations ? [...tx.pocketAllocations] : []);
  };

  const handleEditSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingTx) return;
    const nextAmount = Number(editAmount) || editingTx.amount;
    const cleanedAllocs = editPocketAllocations.filter((a) => (Number(a.amount) || 0) > 0);
    const totalAlloc = cleanedAllocs.reduce((s, a) => s + a.amount, 0);
    if (totalAlloc > nextAmount) {
      alert('Total alokasi pocket melebihi nominal transaksi!');
      return;
    }
    onUpdateTransaction(editingTx.id, {
      accountId: editAccountId || editingTx.accountId,
      title: editTitle.trim() || editingTx.title,
      type: editType,
      categoryId: editCategoryId || null,
      amount: nextAmount,
      notes: editNotes.trim() || undefined,
      pocketAllocations: cleanedAllocs.length > 0 ? cleanedAllocs : [],
    });
    setEditingTx(null);
  };

  if (!isAllAccounts && !activeAccount) {
    return (
      <div className="border border-dashed border-[#D4D4D4] bg-white p-8 text-center text-sm text-[#737373]">
        Tambahkan rekening terlebih dahulu untuk mulai mencatat cashflow.
      </div>
    );
  }

  const totalAllBalance = activeAccounts.reduce(
    (s, a) => s + computeAccountBalance(a, transactions),
    0
  );
  const accountBalance = isAllAccounts
    ? totalAllBalance
    : computeAccountBalance(activeAccount!, transactions);
  const currentParentTx = breadcrumbs[breadcrumbs.length - 1] ?? null;
  const subTotalAtLevel = levelTransactions.reduce((s, t) => s + t.amount, 0);
  const hasActiveFilters = Boolean(
    searchQuery || typeFilter !== 'all' || statusFilter !== 'all' || dateFrom || dateTo
  );
  const selectedIdList = accountActiveTxs
    .filter((t) => selectedIds[t.id])
    .map((t) => t.id);

  const selectedNetTotal = useMemo(() => {
    return selectedIdList.reduce((sum, id) => {
      const tx = transactions.find((t) => t.id === id);
      if (!tx) return sum;
      // Avoid double-counting: if parent is also selected, child is already represented by parent
      if (tx.parentId && selectedIds[tx.parentId]) return sum;
      return sum + (tx.type === 'in' ? tx.amount : -tx.amount);
    }, 0);
  }, [selectedIdList, selectedIds, transactions]);

  const getDescendantIds = (rootId: string): string[] => {
    const out: string[] = [];
    const stack = [rootId];
    while (stack.length > 0) {
      const cur = stack.pop()!;
      for (const t of accountActiveTxs) {
        if (t.parentId === cur) {
          out.push(t.id);
          stack.push(t.id);
        }
      }
    }
    return out;
  };

  const toggleSelectTx = (id: string) => {
    setSelectedIds((prev) => {
      const next = { ...prev };
      const targetVal = !prev[id];
      next[id] = targetVal;
      for (const descId of getDescendantIds(id)) {
        next[descId] = targetVal;
      }
      // Sync parent chain upward
      let cur = accountActiveTxs.find((t) => t.id === id);
      while (cur?.parentId) {
        const pId = cur.parentId;
        const siblings = accountActiveTxs.filter((t) => t.parentId === pId);
        next[pId] = siblings.length > 0 && siblings.every((s) => Boolean(next[s.id]));
        cur = accountActiveTxs.find((t) => t.id === pId);
      }
      return next;
    });
  };

  const exitSelectionMode = () => {
    setSelectionMode(false);
    setSelectedIds({});
  };

  return (
    <section className="space-y-3.5">
      {/* Mobile-first Horizontal Account Selector */}
      <div className="flex gap-2 overflow-x-auto pb-1">
        {activeAccounts.length > 0 && (
          <button
            onClick={() => handlePickAccount(ALL_ACCOUNTS_ID)}
            className={`shrink-0 px-3.5 py-2 border text-left transition-colors cursor-pointer ${
              isAllAccounts
                ? 'border-[#0A0A0A] bg-[#0A0A0A] text-white'
                : 'border-[#E5E5E5] bg-white hover:border-[#0A0A0A]'
            }`}
          >
            <div className="text-xs font-medium">Semua Rekening</div>
            <div className="font-mono-tech text-[10px] opacity-75">
              {formatIDR(totalAllBalance)}
            </div>
          </button>
        )}
        {activeAccounts.map((acc) => {
          const isSelected = !isAllAccounts && acc.id === activeAccount?.id;
          return (
            <button
              key={acc.id}
              onClick={() => handlePickAccount(acc.id)}
              className={`shrink-0 px-3.5 py-2 border text-left transition-colors cursor-pointer ${
                isSelected
                  ? 'border-[#0A0A0A] bg-[#0A0A0A] text-white'
                  : 'border-[#E5E5E5] bg-white hover:border-[#0A0A0A]'
              }`}
            >
              <div className="flex items-center gap-2">
                <BankLogo iconId={acc.iconId} accentColor={acc.accentColor} size="sm" />
                <div>
                  <div className="text-xs font-medium">{acc.name}</div>
                  <div className="font-mono-tech text-[10px] opacity-75">
                    {formatIDR(computeAccountBalance(acc, transactions))}
                  </div>
                </div>
              </div>
            </button>
          );
        })}
      </div>

      {/* Account Summary & Action Bar */}
      <div className="bg-white border border-[#E5E5E5] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          {!isAllAccounts && activeAccount && (
            <BankLogo iconId={activeAccount.iconId} accentColor={activeAccount.accentColor} size="lg" />
          )}
          <div>
            <p className="font-mono-tech text-[10px] uppercase tracking-[0.15em] text-[#737373]">
              {isAllAccounts ? 'SEMUA REKENING' : activeAccount!.bank} //{' '}
              {showArchived ? 'ARSIP' : 'AKTIF'}
            </p>
            <div className="flex flex-wrap items-baseline gap-2 mt-0.5">
              <h2 className="text-lg font-medium">
                {isAllAccounts ? 'Semua Rekening' : activeAccount!.name}
              </h2>
              <span className="font-mono-tech text-base font-semibold">
                {formatIDR(accountBalance)}
              </span>
              {onSyncBalance && (
                <button
                  type="button"
                  disabled={syncing}
                  onClick={() => onSyncBalance(isAllAccounts ? undefined : activeAccount?.id)}
                  title="Refresh / Sync Saldo Rekening"
                  aria-label="Refresh Saldo Rekening"
                  className="p-1 text-[#737373] hover:text-[#0A0A0A] disabled:opacity-50 cursor-pointer"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${syncing ? 'animate-spin' : ''}`} />
                </button>
              )}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => {
              setShowNestedTx((v) => !v);
              setShowWaMode(false);
              setNestedRootId(currentParentId ?? '');
            }}
            className={`px-3 py-2 text-xs font-mono-tech uppercase border flex items-center gap-1.5 cursor-pointer ${
              showNestedTx
                ? 'border-[#0A0A0A] bg-[#0A0A0A] text-white'
                : 'border-[#E5E5E5] bg-white text-[#737373] hover:text-[#0A0A0A]'
            }`}
          >
            <FolderTree className="w-3.5 h-3.5" />
            <span>{showNestedTx ? 'Nested TX: ON' : 'Show Nested TX'}</span>
          </button>

          <button
            onClick={() => {
              setShowWaMode((v) => !v);
              setShowNestedTx(false);
              setNestedRootId(currentParentId ?? '');
            }}
            className={`px-3 py-2 text-xs font-mono-tech uppercase border flex items-center gap-1.5 cursor-pointer ${
              showWaMode
                ? 'border-[#0A0A0A] bg-[#0A0A0A] text-white'
                : 'border-[#E5E5E5] bg-white text-[#737373] hover:text-[#0A0A0A]'
            }`}
          >
            <MessageSquare className="w-3.5 h-3.5" />
            <span>Mode WA</span>
          </button>

          <button
            onClick={() => setFutureOpen(true)}
            className="px-3 py-2 text-xs font-mono-tech uppercase border border-[#E5E5E5] bg-white text-[#737373] hover:text-[#0A0A0A] hover:border-[#0A0A0A] flex items-center gap-1.5 cursor-pointer"
          >
            <TrendingUp className="w-3.5 h-3.5" />
            <span>Preview Future Saldo</span>
          </button>

          <button
            onClick={() => setExportOpen(true)}
            className="px-3 py-2 text-xs font-mono-tech uppercase border border-[#E5E5E5] bg-white text-[#737373] hover:text-[#0A0A0A] flex items-center gap-1.5 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export</span>
          </button>

          <button
            onClick={() => {
              if (selectionMode) exitSelectionMode();
              else setSelectionMode(true);
            }}
            className={`px-3 py-2 text-xs font-mono-tech uppercase border flex items-center gap-1.5 cursor-pointer ${
              selectionMode
                ? 'border-[#0A0A0A] bg-[#0A0A0A] text-white'
                : 'border-[#E5E5E5] bg-white text-[#737373] hover:text-[#0A0A0A]'
            }`}
          >
            <CheckSquare className="w-3.5 h-3.5" />
            <span>{selectionMode ? 'Selesai Select' : 'Select'}</span>
          </button>

          {!showArchived && (
            <>
              <button
                type="button"
                onClick={() => {
                  const defaultAccId = isAllAccounts
                    ? activeAccounts[0]?.id ?? ''
                    : effectiveAccountId ?? activeAccounts[0]?.id ?? '';
                  const accObj = activeAccounts.find((a) => a.id === defaultAccId);
                  setAdjustAccountId(defaultAccId);
                  setAdjustTarget(
                    accObj ? String(computeAccountBalance(accObj, transactions)) : ''
                  );
                  setAdjustTitle('Adjustment Saldo');
                  setAdjustOpen(true);
                }}
                className="px-3 py-2 text-xs font-mono-tech uppercase border border-[#E5E5E5] bg-white text-[#737373] hover:text-[#0A0A0A] hover:border-[#0A0A0A] flex items-center gap-1.5 cursor-pointer"
              >
                <SlidersHorizontal className="w-3.5 h-3.5" />
                <span>Adjustment</span>
              </button>
              {activeAccounts.length >= 2 && (
                <button
                  onClick={onOpenMove}
                  className="px-3 py-2 text-xs font-mono-tech uppercase border border-[#0A0A0A] bg-white hover:bg-[#0A0A0A] hover:text-white transition-colors flex items-center gap-1.5 cursor-pointer"
                >
                  <ArrowRightLeft className="w-3.5 h-3.5" />
                  <span>Move</span>
                </button>
              )}
              <button
                onClick={openAddModal}
                className="flex-1 sm:flex-none px-3.5 py-2 text-xs font-mono-tech uppercase bg-[#0A0A0A] text-white hover:bg-neutral-800 flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{currentParentTx ? 'Sub Transaksi' : 'Transaksi Baru'}</span>
              </button>
            </>
          )}
        </div>
      </div>

      {/* Search & Filter Bar (Click-ready IN/OUT & Done/Belum Buttons + Date Range) */}
      <div className="bg-white border border-[#E5E5E5] p-3 space-y-2">
        <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
          <div className="sm:col-span-4 relative">
            <Search className="w-3.5 h-3.5 text-[#737373] absolute left-3 top-2.5" />
            <input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari transaksi atau kategori..."
              className="w-full pl-8 pr-3 py-1.5 text-xs sm:text-sm border border-[#E5E5E5] focus:border-[#0A0A0A] focus:outline-none"
            />
          </div>
          <div className="sm:col-span-3 grid grid-cols-3 border border-[#E5E5E5]">
            {(['all', 'in', 'out'] as const).map((tp) => (
              <button
                key={tp}
                type="button"
                onClick={() => setTypeFilter(tp)}
                className={`py-1.5 text-xs font-mono-tech uppercase cursor-pointer transition-colors ${
                  typeFilter === tp
                    ? 'bg-[#0A0A0A] text-white'
                    : 'bg-white text-[#737373] hover:text-[#0A0A0A]'
                }`}
              >
                {tp === 'all' ? 'Semua' : tp}
              </button>
            ))}
          </div>
          <div className="sm:col-span-5 flex items-center gap-1.5">
            <input
              type="date"
              value={dateFrom}
              onChange={(e) => setDateFrom(e.target.value)}
              title="Dari Tanggal"
              className="flex-1 min-w-0 px-2 py-1.5 text-xs border border-[#E5E5E5] font-mono-tech"
            />
            <span className="text-xs text-[#737373]">–</span>
            <input
              type="date"
              value={dateTo}
              onChange={(e) => setDateTo(e.target.value)}
              title="Sampai Tanggal"
              className="flex-1 min-w-0 px-2 py-1.5 text-xs border border-[#E5E5E5] font-mono-tech"
            />
            {hasActiveFilters && (
              <button
                onClick={() => {
                  setSearchQuery('');
                  setTypeFilter('all');
                  setStatusFilter('all');
                  setDateFrom('');
                  setDateTo('');
                }}
                title="Reset Filter"
                className="p-1.5 border border-[#E5E5E5] hover:border-[#0A0A0A] text-[#737373] hover:text-[#0A0A0A] cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>

        <div className="grid grid-cols-3 sm:inline-grid border border-[#E5E5E5]">
          {(
            [
              { key: 'all', label: 'Semua Status' },
              { key: 'done', label: 'Done' },
              { key: 'draft', label: 'Belum (Draft)' },
            ] as const
          ).map((st) => (
            <button
              key={st.key}
              type="button"
              onClick={() => setStatusFilter(st.key)}
              className={`px-3 py-1.5 text-xs font-mono-tech uppercase cursor-pointer transition-colors ${
                statusFilter === st.key
                  ? 'bg-[#0A0A0A] text-white'
                  : 'bg-white text-[#737373] hover:text-[#0A0A0A]'
              }`}
            >
              {st.label}
            </button>
          ))}
        </div>
      </div>

      {/* Bulk Selection Action Bar */}
      {selectionMode && (
        <div className="bg-[#0A0A0A] text-white px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs font-mono-tech">
          <div className="flex flex-wrap items-center gap-3">
            <span>{selectedIdList.length} TERPILIH</span>
            {selectedIdList.length > 0 && (
              <span className="px-2 py-0.5 bg-white text-[#0A0A0A] font-semibold">
                Selected {selectedNetTotal >= 0 ? '+' : '-'}
                {formatIDR(Math.abs(selectedNetTotal))}
              </span>
            )}
            <button
              onClick={() => {
                const visibleList = showNestedTx
                  ? nestedTreeRows.map((r) => r.tx)
                  : levelTransactions;
                const allSelected =
                  visibleList.length > 0 &&
                  visibleList.every((t) => Boolean(selectedIds[t.id]));
                if (allSelected) {
                  setSelectedIds({});
                } else {
                  const next: Record<string, boolean> = {};
                  visibleList.forEach((t) => {
                    next[t.id] = true;
                    getDescendantIds(t.id).forEach((dId) => {
                      next[dId] = true;
                    });
                  });
                  setSelectedIds(next);
                }
              }}
              className="underline cursor-pointer"
            >
              {(() => {
                const visibleList = showNestedTx
                  ? nestedTreeRows.map((r) => r.tx)
                  : levelTransactions;
                const allSelected =
                  visibleList.length > 0 &&
                  visibleList.every((t) => Boolean(selectedIds[t.id]));
                return allSelected ? 'Unselect All' : `Select All (${visibleList.length})`;
              })()}
            </button>
          </div>
          <div className="flex items-center gap-2">
            <button
              disabled={selectedIdList.length === 0}
              onClick={() => setExportOpen(true)}
              className="px-2.5 py-1 border border-white/30 hover:bg-white hover:text-[#0A0A0A] disabled:opacity-40 cursor-pointer"
            >
              Export ({selectedIdList.length})
            </button>
            <button
              disabled={selectedIdList.length === 0}
              onClick={() => {
                const actionLabel = showArchived ? 'pulihkan (restore)' : 'arsipkan';
                if (
                  confirm(
                    `Yakin ingin meng-${actionLabel} ${selectedIdList.length} transaksi terpilih?`
                  )
                ) {
                  onBulkArchiveTransactions(selectedIdList, !showArchived);
                  exitSelectionMode();
                }
              }}
              className="px-2.5 py-1 border border-white/30 hover:bg-white hover:text-[#0A0A0A] disabled:opacity-40 cursor-pointer"
            >
              {showArchived ? 'Restore' : 'Archive'} ({selectedIdList.length})
            </button>
            <button
              disabled={selectedIdList.length === 0}
              onClick={() => {
                if (
                  confirm(
                    `Hapus permanen ${selectedIdList.length} transaksi terpilih beserta sub-transaksinya?`
                  )
                ) {
                  onBulkDeleteTransactions(selectedIdList);
                  exitSelectionMode();
                }
              }}
              className="px-2.5 py-1 bg-red-600 text-white hover:bg-red-700 disabled:opacity-40 cursor-pointer"
            >
              Delete ({selectedIdList.length})
            </button>
          </div>
        </div>
      )}

      {/* Nested Tree Level Picker (when Show Nested TX or Mode WA is ON) */}
      {(showNestedTx || showWaMode) && (
        <div className="bg-white border border-[#E5E5E5] p-3 flex flex-col sm:flex-row sm:items-center gap-2">
          <label className="font-mono-tech text-[10px] uppercase text-[#737373] shrink-0 flex items-center gap-1.5">
            <FolderTree className="w-3.5 h-3.5" />
            <span>{showWaMode ? 'Pilih Level Transaksi:' : 'Lihat dari Level:'}</span>
          </label>
          <SearchableSelect
            value={nestedRootId}
            onChange={(val) => setNestedRootId(val)}
            emptyOptionLabel="/ Root (Semua Level)"
            placeholder="Cari atau pilih folder level..."
            className="flex-1"
            inputClassName="text-xs sm:text-sm"
            options={accountActiveTxs.map((tx) => ({
              value: tx.id,
              label: `/ ${getFolderPathLabel(tx)}`,
            }))}
          />
          {!showWaMode && (
            <span className="font-mono-tech text-[10px] text-[#737373] shrink-0">
              {nestedTreeRows.length} TRANSAKSI
            </span>
          )}
        </div>
      )}

      {/* Folder-Style Breadcrumb Navigation */}
      <div className="flex items-center gap-1.5 overflow-x-auto py-0.5 font-mono-tech text-xs">
        <button
          onClick={() => setCurrentParentId(null)}
          className={`px-2 py-1 border shrink-0 cursor-pointer ${
            currentParentId === null
              ? 'border-[#0A0A0A] bg-[#0A0A0A] text-white'
              : 'border-[#E5E5E5] bg-white hover:border-[#0A0A0A]'
          }`}
        >
          / ROOT
        </button>
        {breadcrumbs.map((b, idx) => {
          const isLast = idx === breadcrumbs.length - 1;
          return (
            <React.Fragment key={b.id}>
              <ChevronRight className="w-3.5 h-3.5 text-[#A3A3A3] shrink-0" />
              <button
                onClick={() => setCurrentParentId(b.id)}
                className={`px-2 py-1 border shrink-0 cursor-pointer ${
                  isLast
                    ? 'border-[#0A0A0A] bg-[#0A0A0A] text-white'
                    : 'border-[#E5E5E5] bg-white hover:border-[#0A0A0A]'
                }`}
              >
                {b.title}
              </button>
            </React.Fragment>
          );
        })}
      </div>

      {/* Sub-level context banner */}
      {currentParentTx && (
        <div className="bg-[#FAFAFA] border border-[#E5E5E5] px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div>
            <span className="font-medium">{currentParentTx.title}</span>
            <span className="font-mono-tech text-[#737373] ml-2">
              (Alokasi Parent: {formatIDR(currentParentTx.amount)})
            </span>
          </div>
          <div className="font-mono-tech text-xs">
            Total Level Ini: <strong>{formatIDR(subTotalAtLevel)}</strong>
          </div>
        </div>
      )}

      {/* WA Mode / Compact Transaction List */}
      {showWaMode ? (
        <div className="bg-white border border-[#E5E5E5] p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-medium">Mode Tampilan WhatsApp</h3>
              <p className="text-xs text-[#737373]">
                Hanya menampilkan nama transaksi & nominal siap kirim ke WA.
              </p>
            </div>
            <button
              type="button"
              disabled={!waText}
              onClick={() => {
                navigator.clipboard?.writeText(waText);
                setWaCopied(true);
                setTimeout(() => setWaCopied(false), 2000);
              }}
              className="px-3 py-1.5 text-xs font-mono-tech uppercase bg-[#0A0A0A] text-white hover:bg-neutral-800 disabled:opacity-40 flex items-center gap-1.5 cursor-pointer"
            >
              {waCopied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{waCopied ? 'Tersalin!' : 'Copy WA'}</span>
            </button>
          </div>
          {waText ? (
            <pre className="p-3.5 bg-[#FAFAFA] border border-[#E5E5E5] text-xs sm:text-sm font-mono-tech whitespace-pre-wrap break-words leading-relaxed">
              {waText}
            </pre>
          ) : (
            <p className="text-xs text-[#737373] py-4 text-center">
              Belum ada transaksi di level ini.
            </p>
          )}
        </div>
      ) : showNestedTx ? (
        nestedTreeRows.length === 0 ? (
          <div className="border border-dashed border-[#D4D4D4] bg-white p-8 text-center text-sm text-[#737373]">
            Tidak ada transaksi nested di level ini.
          </div>
        ) : (
          <div className="divide-y divide-[#E5E5E5] border border-[#E5E5E5] bg-white">
            {nestedTreeRows.slice(0, visibleLimit).map(({ tx, depth }) => {
              const childCount = transactions.filter(
                (c) => c.parentId === tx.id && !c.archived
              ).length;
              const mismatch = getSubMismatch(tx);
              const showCheckbox = isChecklistMode;
              const isDraft = showCheckbox && tx.status === 'draft';
              const monthText = formatMonthLabel(tx.date ? tx.date.slice(0, 7) : tx.month);

              return (
                <div
                  key={tx.id}
                  style={{ paddingLeft: `${14 + depth * 18}px` }}
                  className={`pr-3.5 py-3 flex items-start justify-between gap-3 transition-colors ${
                    isDraft ? 'bg-[#FAFAFA]' : 'bg-white'
                  }`}
                >
                  <div className="flex items-start gap-2.5 min-w-0 flex-1">
                    {depth > 0 && (
                      <span className="font-mono-tech text-xs text-[#A3A3A3] mt-0.5 shrink-0">
                        ↳
                      </span>
                    )}
                    {selectionMode && (
                      <input
                        type="checkbox"
                        checked={Boolean(selectedIds[tx.id])}
                        onChange={() => toggleSelectTx(tx.id)}
                        className="mt-1 w-4 h-4 accent-[#0A0A0A] shrink-0 cursor-pointer"
                      />
                    )}
                    {showCheckbox && !tx.archived && !selectionMode && (
                      <button
                        onClick={() => onToggleChecklist(tx.id)}
                        className="mt-0.5 text-[#0A0A0A] hover:opacity-70 shrink-0 cursor-pointer"
                        title={tx.status === 'done' ? 'Mark as Draft' : 'Mark as Done'}
                      >
                        {tx.status === 'done' ? (
                          <CheckSquare className="w-4 h-4" />
                        ) : (
                          <Square className="w-4 h-4 text-[#A3A3A3]" />
                        )}
                      </button>
                    )}

                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex items-start gap-1.5">
                        <span
                          className={`text-sm font-medium break-words whitespace-normal leading-snug ${
                            isDraft ? 'text-[#737373]' : 'text-[#0A0A0A]'
                          }`}
                        >
                          {tx.title}
                        </span>
                        {mismatch && (
                          <span
                            title={mismatch.label}
                            className="inline-flex items-center gap-0.5 text-amber-700 bg-amber-50 border border-amber-300 px-1 py-0.5 text-[10px] font-mono-tech shrink-0 mt-0.5"
                          >
                            <AlertCircle className="w-3 h-3" />
                            <span>!</span>
                          </span>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 font-mono-tech text-[11px] text-[#737373]">
                        <span>{monthText}</span>
                        {isAllAccounts && (() => {
                          const txAcc = accounts.find((a) => a.id === tx.accountId);
                          return (
                            <span className="inline-flex items-center gap-1">
                              <span>•</span>
                              {txAcc && (
                                <BankLogo iconId={txAcc.iconId} accentColor={txAcc.accentColor} size="sm" />
                              )}
                              <span>{txAcc?.name ?? 'Rekening'}</span>
                            </span>
                          );
                        })()}
                        <button
                          onClick={() => {
                            setShowNestedTx(false);
                            setCurrentParentId(tx.id);
                          }}
                          className="inline-flex items-center gap-1 text-[#0A0A0A] hover:underline cursor-pointer"
                        >
                          <FolderOpen className="w-3 h-3" />
                          <span>{childCount > 0 ? `Sub (${childCount})` : 'Sub'}</span>
                        </button>
                        {tx.pocketAllocations && tx.pocketAllocations.length > 0 && (
                          <span className="inline-flex flex-wrap items-center gap-1">
                            {tx.pocketAllocations.map((pa) => {
                              const pName =
                                pa.pocketId === MAIN_POCKET_ID
                                  ? 'Utama'
                                  : pockets.find((p) => p.id === pa.pocketId)?.name ?? 'Pocket';
                              return (
                                <span
                                  key={pa.pocketId}
                                  className="px-1.5 py-0.5 border border-[#E5E5E5] bg-[#FAFAFA] text-[10px] text-[#0A0A0A]"
                                >
                                  {pName}: {formatIDR(pa.amount)}
                                </span>
                              );
                            })}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="text-right shrink-0 flex flex-col items-end gap-1">
                    <div
                      className={`font-mono-tech text-sm font-semibold ${
                        tx.type === 'in' ? 'text-emerald-700' : 'text-[#0A0A0A]'
                      }`}
                    >
                      {tx.type === 'in' ? '+' : '-'}
                      {formatIDR(tx.amount)}
                    </div>
                    <div className="hidden sm:flex items-center gap-0.5">
                      {mismatch && !tx.archived && (
                        <button
                          type="button"
                          onClick={() =>
                            setSyncConfirmTarget({
                              tx,
                              subTotal: mismatch.subTotal,
                              diff: mismatch.diff,
                            })
                          }
                          title="Sync nominal parent dengan total sub-transaksi"
                          className="p-1 text-amber-700 hover:text-amber-900 hover:bg-amber-50 cursor-pointer"
                        >
                          <RefreshCw className="w-3.5 h-3.5" />
                        </button>
                      )}
                      <button
                        onClick={() => setLogTx(tx)}
                        title="Activity Log"
                        className="p-1 text-[#737373] hover:text-[#0A0A0A] hover:bg-neutral-100 cursor-pointer"
                      >
                        <History className="w-3.5 h-3.5" />
                      </button>
                      {!tx.archived && (
                        <button
                          onClick={() => openEdit(tx)}
                          title="Edit"
                          className="p-1 text-[#737373] hover:text-[#0A0A0A] hover:bg-neutral-100 cursor-pointer"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                      )}
                      <button
                        onClick={() => {
                          const actionLabel = tx.archived ? 'pulihkan (restore)' : 'arsipkan';
                          if (confirm(`Yakin ingin meng-${actionLabel} transaksi "${tx.title}"?`)) {
                            onArchiveTransaction(tx.id, !tx.archived);
                          }
                        }}
                        title={tx.archived ? 'Restore' : 'Archive'}
                        className="p-1 text-[#737373] hover:text-[#0A0A0A] hover:bg-neutral-100 cursor-pointer"
                      >
                        {tx.archived ? (
                          <RotateCcw className="w-3.5 h-3.5" />
                        ) : (
                          <Archive className="w-3.5 h-3.5" />
                        )}
                      </button>
                      <button
                        onClick={() => {
                          if (confirm(`Hapus permanen transaksi "${tx.title}"?`)) {
                            onDeleteTransaction(tx.id);
                          }
                        }}
                        title="Permanent Delete"
                        className="p-1 text-[#737373] hover:text-red-600 hover:bg-red-50 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <div className="sm:hidden relative">
                      <button
                        type="button"
                        onClick={() =>
                          setOpenMenuTxId((cur) => (cur === tx.id ? null : tx.id))
                        }
                        aria-label="Menu Aksi"
                        className="p-1 text-[#737373] hover:text-[#0A0A0A] cursor-pointer"
                      >
                        <MoreVertical className="w-4 h-4" />
                      </button>
                      {openMenuTxId === tx.id && (
                        <div className="absolute right-0 top-full mt-1 z-30 w-36 bg-white border border-[#E5E5E5] shadow-lg py-1 text-left text-xs">
                          {mismatch && !tx.archived && (
                            <button
                              type="button"
                              onClick={() => {
                                setOpenMenuTxId(null);
                                setSyncConfirmTarget({
                                  tx,
                                  subTotal: mismatch.subTotal,
                                  diff: mismatch.diff,
                                });
                              }}
                              className="w-full px-3 py-2 flex items-center gap-2 text-amber-700 hover:bg-amber-50 cursor-pointer"
                            >
                              <RefreshCw className="w-3.5 h-3.5" />
                              <span>Sync Sub-TX</span>
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => {
                              setOpenMenuTxId(null);
                              setLogTx(tx);
                            }}
                            className="w-full px-3 py-2 flex items-center gap-2 hover:bg-neutral-100 cursor-pointer"
                          >
                            <History className="w-3.5 h-3.5" />
                            <span>Log</span>
                          </button>
                          {!tx.archived && (
                            <button
                              type="button"
                              onClick={() => {
                                setOpenMenuTxId(null);
                                openEdit(tx);
                              }}
                              className="w-full px-3 py-2 flex items-center gap-2 hover:bg-neutral-100 cursor-pointer"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                              <span>Edit</span>
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => {
                              setOpenMenuTxId(null);
                              const actionLabel = tx.archived ? 'pulihkan (restore)' : 'arsipkan';
                              if (
                                confirm(`Yakin ingin meng-${actionLabel} transaksi "${tx.title}"?`)
                              ) {
                                onArchiveTransaction(tx.id, !tx.archived);
                              }
                            }}
                            className="w-full px-3 py-2 flex items-center gap-2 hover:bg-neutral-100 cursor-pointer"
                          >
                            {tx.archived ? (
                              <RotateCcw className="w-3.5 h-3.5" />
                            ) : (
                              <Archive className="w-3.5 h-3.5" />
                            )}
                            <span>{tx.archived ? 'Restore' : 'Archive'}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setOpenMenuTxId(null);
                              if (confirm(`Hapus permanen transaksi "${tx.title}"?`)) {
                                onDeleteTransaction(tx.id);
                              }
                            }}
                            className="w-full px-3 py-2 flex items-center gap-2 text-red-600 hover:bg-red-50 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span>Hapus</span>
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )
      ) : levelTransactions.length === 0 ? (
        <div className="border border-dashed border-[#D4D4D4] bg-white p-8 text-center text-sm text-[#737373]">
          {hasActiveFilters
            ? 'Tidak ada transaksi yang cocok dengan pencarian / filter.'
            : showArchived
              ? 'Tidak ada transaksi arsip di level ini.'
              : currentParentTx
                ? 'Belum ada sub-transaksi di dalam folder ini.'
                : 'Belum ada transaksi di rekening ini.'}
        </div>
      ) : (
        <div className="divide-y divide-[#E5E5E5] border border-[#E5E5E5] bg-white">
          {levelTransactions.slice(0, visibleLimit).map((tx) => {
            const childCount = transactions.filter(
              (c) => c.parentId === tx.id && !c.archived
            ).length;
            const mismatch = getSubMismatch(tx);
            const showCheckbox = isChecklistMode || tx.checklistEnabled;
            const isDraft = showCheckbox && tx.status === 'draft';
            const monthText = formatMonthLabel(tx.date ? tx.date.slice(0, 7) : tx.month);

            return (
              <div
                key={tx.id}
                className={`px-3.5 py-3 flex items-start justify-between gap-3 transition-colors ${
                  isDraft ? 'bg-[#FAFAFA]' : 'bg-white'
                }`}
              >
                {/* Left: Bulk Select / Checklist + Title + Month & Sub-Folder Link */}
                <div className="flex items-start gap-2.5 min-w-0 flex-1">
                  {selectionMode && (
                    <input
                      type="checkbox"
                      checked={Boolean(selectedIds[tx.id])}
                      onChange={() => toggleSelectTx(tx.id)}
                      className="mt-1 w-4 h-4 accent-[#0A0A0A] shrink-0 cursor-pointer"
                    />
                  )}
                  {showCheckbox && !tx.archived && !selectionMode && (
                    <button
                      onClick={() => onToggleChecklist(tx.id)}
                      className="mt-0.5 text-[#0A0A0A] hover:opacity-70 shrink-0 cursor-pointer"
                      title={tx.status === 'done' ? 'Mark as Draft' : 'Mark as Done'}
                    >
                      {tx.status === 'done' ? (
                        <CheckSquare className="w-4 h-4" />
                      ) : (
                        <Square className="w-4 h-4 text-[#A3A3A3]" />
                      )}
                    </button>
                  )}

                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex items-start gap-1.5">
                      <span
                        className={`text-sm font-medium break-words whitespace-normal leading-snug ${
                          isDraft ? 'text-[#737373]' : 'text-[#0A0A0A]'
                        }`}
                      >
                        {tx.title}
                      </span>
                      {mismatch && (
                        <span
                          title={mismatch.label}
                          className="inline-flex items-center gap-0.5 text-amber-700 bg-amber-50 border border-amber-300 px-1 py-0.5 text-[10px] font-mono-tech shrink-0 mt-0.5"
                        >
                          <AlertCircle className="w-3 h-3" />
                          <span>!</span>
                        </span>
                      )}
                    </div>

                    {/* Month + Sub-Folder link inline */}
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 font-mono-tech text-[11px] text-[#737373]">
                      <span>{monthText}</span>
                      {isAllAccounts && (() => {
                        const txAcc = accounts.find((a) => a.id === tx.accountId);
                        return (
                          <span className="inline-flex items-center gap-1">
                            <span>•</span>
                            {txAcc && (
                              <BankLogo iconId={txAcc.iconId} accentColor={txAcc.accentColor} size="sm" />
                            )}
                            <span>{txAcc?.name ?? 'Rekening'}</span>
                          </span>
                        );
                      })()}
                      <button
                        onClick={() => setCurrentParentId(tx.id)}
                        className="inline-flex items-center gap-1 text-[#0A0A0A] hover:underline cursor-pointer"
                      >
                        <FolderOpen className="w-3 h-3" />
                        <span>{childCount > 0 ? `Sub (${childCount})` : 'Sub'}</span>
                      </button>
                      {tx.pocketAllocations && tx.pocketAllocations.length > 0 && (
                        <span className="inline-flex flex-wrap items-center gap-1">
                          {tx.pocketAllocations.map((pa) => {
                            const pName =
                              pa.pocketId === MAIN_POCKET_ID
                                ? 'Utama'
                                : pockets.find((p) => p.id === pa.pocketId)?.name ?? 'Pocket';
                            return (
                              <span
                                key={pa.pocketId}
                                className="px-1.5 py-0.5 border border-[#E5E5E5] bg-[#FAFAFA] text-[10px] text-[#0A0A0A]"
                              >
                                {pName}: {formatIDR(pa.amount)}
                              </span>
                            );
                          })}
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                {/* Right: Amount + Compact Action Icons (desktop) / 3-dot menu (mobile) */}
                <div className="text-right shrink-0 flex flex-col items-end gap-1">
                  <div
                    className={`font-mono-tech text-sm font-semibold ${
                      tx.type === 'in' ? 'text-emerald-700' : 'text-[#0A0A0A]'
                    }`}
                  >
                    {tx.type === 'in' ? '+' : '-'}
                    {formatIDR(tx.amount)}
                  </div>

                  <div className="hidden sm:flex items-center gap-0.5">
                    {mismatch && !tx.archived && (
                      <button
                        type="button"
                        onClick={() =>
                          setSyncConfirmTarget({
                            tx,
                            subTotal: mismatch.subTotal,
                            diff: mismatch.diff,
                          })
                        }
                        title="Sync nominal parent dengan total sub-transaksi"
                        className="p-1 text-amber-700 hover:text-amber-900 hover:bg-amber-50 cursor-pointer"
                      >
                        <RefreshCw className="w-3.5 h-3.5" />
                      </button>
                    )}
                    <button
                      onClick={() => setLogTx(tx)}
                      title="Activity Log"
                      className="p-1 text-[#737373] hover:text-[#0A0A0A] hover:bg-neutral-100 cursor-pointer"
                    >
                      <History className="w-3.5 h-3.5" />
                    </button>
                    {!tx.archived && (
                      <button
                        onClick={() => openEdit(tx)}
                        title="Edit"
                        className="p-1 text-[#737373] hover:text-[#0A0A0A] hover:bg-neutral-100 cursor-pointer"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                    )}
                    <button
                      onClick={() => {
                        const actionLabel = tx.archived ? 'pulihkan (restore)' : 'arsipkan';
                        if (confirm(`Yakin ingin meng-${actionLabel} transaksi "${tx.title}"?`)) {
                          onArchiveTransaction(tx.id, !tx.archived);
                        }
                      }}
                      title={tx.archived ? 'Restore' : 'Archive'}
                      className="p-1 text-[#737373] hover:text-[#0A0A0A] hover:bg-neutral-100 cursor-pointer"
                    >
                      {tx.archived ? (
                        <RotateCcw className="w-3.5 h-3.5" />
                      ) : (
                        <Archive className="w-3.5 h-3.5" />
                      )}
                    </button>
                    <button
                      onClick={() => {
                        if (confirm(`Hapus permanen transaksi "${tx.title}"?`)) {
                          onDeleteTransaction(tx.id);
                        }
                      }}
                      title="Permanent Delete"
                      className="p-1 text-[#737373] hover:text-red-600 hover:bg-red-50 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <div className="sm:hidden relative">
                    <button
                      type="button"
                      onClick={() =>
                        setOpenMenuTxId((cur) => (cur === tx.id ? null : tx.id))
                      }
                      aria-label="Menu Aksi"
                      className="p-1 text-[#737373] hover:text-[#0A0A0A] cursor-pointer"
                    >
                      <MoreVertical className="w-4 h-4" />
                    </button>
                    {openMenuTxId === tx.id && (
                      <div className="absolute right-0 top-full mt-1 z-30 w-36 bg-white border border-[#E5E5E5] shadow-lg py-1 text-left text-xs">
                        {mismatch && !tx.archived && (
                          <button
                            type="button"
                            onClick={() => {
                              setOpenMenuTxId(null);
                              setSyncConfirmTarget({
                                tx,
                                subTotal: mismatch.subTotal,
                                diff: mismatch.diff,
                              });
                            }}
                            className="w-full px-3 py-2 flex items-center gap-2 text-amber-700 hover:bg-amber-50 cursor-pointer"
                          >
                            <RefreshCw className="w-3.5 h-3.5" />
                            <span>Sync Sub-TX</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            setOpenMenuTxId(null);
                            setLogTx(tx);
                          }}
                          className="w-full px-3 py-2 flex items-center gap-2 hover:bg-neutral-100 cursor-pointer"
                        >
                          <History className="w-3.5 h-3.5" />
                          <span>Log</span>
                        </button>
                        {!tx.archived && (
                          <button
                            type="button"
                            onClick={() => {
                              setOpenMenuTxId(null);
                              openEdit(tx);
                            }}
                            className="w-full px-3 py-2 flex items-center gap-2 hover:bg-neutral-100 cursor-pointer"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                            <span>Edit</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            setOpenMenuTxId(null);
                            const actionLabel = tx.archived ? 'pulihkan (restore)' : 'arsipkan';
                            if (
                              confirm(`Yakin ingin meng-${actionLabel} transaksi "${tx.title}"?`)
                            ) {
                              onArchiveTransaction(tx.id, !tx.archived);
                            }
                          }}
                          className="w-full px-3 py-2 flex items-center gap-2 hover:bg-neutral-100 cursor-pointer"
                        >
                          {tx.archived ? (
                            <RotateCcw className="w-3.5 h-3.5" />
                          ) : (
                            <Archive className="w-3.5 h-3.5" />
                          )}
                          <span>{tx.archived ? 'Restore' : 'Archive'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setOpenMenuTxId(null);
                            if (confirm(`Hapus permanen transaksi "${tx.title}"?`)) {
                              onDeleteTransaction(tx.id);
                            }
                          }}
                          className="w-full px-3 py-2 flex items-center gap-2 text-red-600 hover:bg-red-50 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Hapus</span>
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Pagination: Load More only */}
      {(() => {
        if (showWaMode) return null;
        const totalRows = showNestedTx ? nestedTreeRows.length : levelTransactions.length;
        const shownCount = Math.min(visibleLimit, totalRows);
        const remaining = Math.max(0, totalRows - shownCount);
        if (remaining <= 0) return null;
        return (
          <div className="pt-1 flex justify-center">
            <button
              type="button"
              onClick={() => setVisibleLimit((v) => v + PAGE_SIZE)}
              className="w-full sm:w-auto px-5 py-2 border border-[#0A0A0A] bg-white text-[#0A0A0A] hover:bg-[#0A0A0A] hover:text-white transition-colors font-mono-tech text-xs uppercase cursor-pointer"
            >
              Load More (+{Math.min(PAGE_SIZE, remaining)})
            </button>
          </div>
        );
      })()}

      {/* ADD TRANSACTION MODAL */}
      {addOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="bg-white border-t sm:border border-[#0A0A0A] w-full sm:max-w-lg max-h-[92vh] overflow-y-auto">
            <div className="flex items-center justify-between px-5 py-4 border-b border-[#E5E5E5]">
              <div>
                <p className="font-mono-tech text-[10px] uppercase tracking-widest text-[#737373]">
                  {currentParentTx ? `SUB-TRANSAKSI // ${currentParentTx.title}` : 'TRANSAKSI BARU'}
                </p>
                <h3 className="text-base font-medium">Tambah Transaksi</h3>
              </div>
              <button onClick={() => setAddOpen(false)} className="p-2 hover:bg-neutral-100 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleAddSubmit} className="p-5 space-y-4">
              {!currentParentTx && (
                <div>
                  <label className="block font-mono-tech text-[10px] uppercase text-[#737373] mb-1">
                    Rekening
                  </label>
                  <SearchableSelect
                    value={addAccountId || activeAccounts[0]?.id || ''}
                    onChange={(val) => {
                      setAddAccountId(val);
                      setPocketAllocations([]);
                    }}
                    placeholder="Cari atau pilih rekening..."
                    options={activeAccounts.map((a) => ({
                      value: a.id,
                      label: `${a.name} (${a.bank})`,
                      color: a.accentColor,
                    }))}
                  />
                </div>
              )}
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setTxType('out')}
                  className={`py-2.5 text-xs font-mono-tech uppercase border cursor-pointer ${
                    txType === 'out'
                      ? 'border-[#0A0A0A] bg-[#0A0A0A] text-white'
                      : 'border-[#E5E5E5] bg-white'
                  }`}
                >
                  CASHFLOW OUT
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setTxType('in');
                    setOutMode('regular');
                  }}
                  className={`py-2.5 text-xs font-mono-tech uppercase border cursor-pointer ${
                    txType === 'in'
                      ? 'border-[#0A0A0A] bg-[#0A0A0A] text-white'
                      : 'border-[#E5E5E5] bg-white'
                  }`}
                >
                  CASHFLOW IN
                </button>
              </div>

              {txType === 'out' && (
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setOutMode('regular')}
                    className={`py-2 text-xs font-mono-tech uppercase border cursor-pointer ${
                      outMode === 'regular'
                        ? 'border-[#0A0A0A] bg-[#FAFAFA] font-semibold'
                        : 'border-[#E5E5E5] text-[#737373]'
                    }`}
                  >
                    Regular OUT
                  </button>
                  <button
                    type="button"
                    onClick={() => setOutMode('bill')}
                    className={`py-2 text-xs font-mono-tech uppercase border flex items-center justify-center gap-1.5 cursor-pointer ${
                      outMode === 'bill'
                        ? 'border-[#0A0A0A] bg-[#FAFAFA] font-semibold'
                        : 'border-[#E5E5E5] text-[#737373]'
                    }`}
                  >
                    <Receipt className="w-3.5 h-3.5" />
                    <span>Jenis: Tagihan</span>
                  </button>
                </div>
              )}

              {txType === 'out' && outMode === 'bill' ? (
                <div className="space-y-3 border border-[#E5E5E5] p-3.5 bg-[#FAFAFA]">
                  <div className="relative">
                    <Search className="w-4 h-4 text-[#737373] absolute left-3 top-2.5" />
                    <input
                      value={billSearch}
                      onChange={(e) => setBillSearch(e.target.value)}
                      placeholder="Cari judul tagihan..."
                      className="w-full pl-9 pr-3 py-2 text-sm border border-[#E5E5E5] bg-white"
                    />
                  </div>

                  <div className="space-y-1.5 max-h-36 overflow-y-auto">
                    {filteredBillGroups.map((g) => (
                      <button
                        type="button"
                        key={g.id}
                        onClick={() => handleSelectBillGroup(g)}
                        className={`w-full px-3 py-2 text-left text-xs border flex items-center justify-between cursor-pointer ${
                          selectedBillGroupId === g.id
                            ? 'border-[#0A0A0A] bg-[#0A0A0A] text-white'
                            : 'border-[#E5E5E5] bg-white'
                        }`}
                      >
                        <span className="font-medium">{g.title}</span>
                        <span className="font-mono-tech opacity-75">{g.items.length} item</span>
                      </button>
                    ))}
                  </div>

                  {selectedBillGroup && (
                    <div className="pt-3 border-t border-[#E5E5E5] space-y-2">
                      <p className="font-mono-tech text-[10px] uppercase text-[#737373]">
                        CENTANG TAGIHAN YANG AKAN DITRANSAKSIKAN:
                      </p>
                      {selectedBillGroup.items.map((item) => (
                        <label
                          key={item.id}
                          className="flex items-center justify-between p-2.5 bg-white border border-[#E5E5E5] text-sm cursor-pointer"
                        >
                          <div className="flex items-center gap-2.5">
                            <input
                              type="checkbox"
                              checked={!!checkedBillIds[item.id]}
                              onChange={(e) =>
                                setCheckedBillIds((p) => ({ ...p, [item.id]: e.target.checked }))
                              }
                              className="w-4 h-4 accent-[#0A0A0A]"
                            />
                            <div>
                              <div className="font-medium text-xs sm:text-sm">{item.title}</div>
                              <div className="font-mono-tech text-[10px] text-[#737373]">
                                Tempo tgl {item.dueDay}
                              </div>
                            </div>
                          </div>
                          <span className="font-mono-tech text-xs font-semibold">
                            {formatIDR(item.amount)}
                          </span>
                        </label>
                      ))}
                    </div>
                  )}
                </div>
              ) : (
                <>
                  <div>
                    <label className="block font-mono-tech text-[10px] uppercase text-[#737373] mb-1">
                      Judul Transaksi
                    </label>
                    <input
                      required
                      value={title}
                      onChange={(e) => setTitle(e.target.value)}
                      placeholder="mis. Belanja Bulanan, Gaji, Kopi"
                      className="w-full px-3.5 py-2.5 text-sm border border-[#E5E5E5]"
                    />
                  </div>
                  <div>
                    <label className="block font-mono-tech text-[10px] uppercase text-[#737373] mb-1">
                      Nominal (Rp)
                    </label>
                    <NominalInput
                      required
                      value={amount}
                      onChange={setAmount}
                      placeholder="500.000"
                      className="w-full px-3.5 py-2.5 text-sm border border-[#E5E5E5] font-mono-tech"
                    />
                  </div>
                  <div className="space-y-2">
                    <label className="block font-mono-tech text-[10px] uppercase text-[#737373]">
                      Kategori (Opsional)
                    </label>
                    <SearchableCategorySelect
                      categories={categories}
                      type={txType}
                      value={categoryId}
                      onChange={setCategoryId}
                    />
                    <div className="flex gap-1.5">
                      <input
                        value={quickCatName}
                        onChange={(e) => setQuickCatName(e.target.value)}
                        placeholder="+ Buat kategori baru..."
                        className="flex-1 px-3 py-1.5 text-xs border border-[#E5E5E5]"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          if (!quickCatName.trim()) return;
                          const newId = onQuickCreateCategory(quickCatName.trim(), txType);
                          setCategoryId(newId);
                          setQuickCatName('');
                        }}
                        className="px-3 py-1.5 text-[11px] font-mono-tech uppercase border border-[#0A0A0A] hover:bg-[#0A0A0A] hover:text-white cursor-pointer"
                      >
                        Tambah
                      </button>
                    </div>
                  </div>
                  <PocketAllocationPicker
                    pockets={pockets}
                    account={
                      accounts.find(
                        (a) =>
                          a.id ===
                          (currentParentTx
                            ? currentParentTx.accountId
                            : addAccountId || (isAllAccounts ? activeAccounts[0]?.id : effectiveAccountId))
                      ) ?? null
                    }
                    transactions={transactions}
                    txAmount={Number(amount) || 0}
                    value={pocketAllocations}
                    onChange={setPocketAllocations}
                  />
                </>
              )}

              {/* Month input (checklist mode is always ON, starts as draft) */}
              <div>
                <label className="block font-mono-tech text-[10px] uppercase text-[#737373] mb-1">
                  Bulan Transaksi (Default Draft, centang untuk Done)
                </label>
                <input
                  type="month"
                  value={month}
                  onChange={(e) => setMonth(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-[#E5E5E5] bg-white font-mono-tech"
                />
              </div>

              <button
                type="submit"
                className="w-full py-3 bg-[#0A0A0A] text-white text-sm font-medium hover:bg-neutral-800 cursor-pointer"
              >
                {txType === 'out' && outMode === 'bill'
                  ? 'Generate Transaksi Tagihan Terpilih'
                  : 'Simpan Transaksi'}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* EDIT MODAL (supports editing Tipe Transaksi IN/OUT) */}
      {editingTx && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="bg-white border-t sm:border border-[#0A0A0A] w-full sm:max-w-md">
            <div className="flex items-center justify-between px-5 py-4 border-b border-[#E5E5E5]">
              <h3 className="text-base font-medium">Edit Transaksi</h3>
              <button onClick={() => setEditingTx(null)} className="p-2 hover:bg-neutral-100 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleEditSubmit} className="p-5 space-y-4">
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setEditType('out')}
                  className={`py-2 text-xs font-mono-tech uppercase border cursor-pointer ${
                    editType === 'out'
                      ? 'border-[#0A0A0A] bg-[#0A0A0A] text-white'
                      : 'border-[#E5E5E5] bg-white'
                  }`}
                >
                  CASHFLOW OUT
                </button>
                <button
                  type="button"
                  onClick={() => setEditType('in')}
                  className={`py-2 text-xs font-mono-tech uppercase border cursor-pointer ${
                    editType === 'in'
                      ? 'border-[#0A0A0A] bg-[#0A0A0A] text-white'
                      : 'border-[#E5E5E5] bg-white'
                  }`}
                >
                  CASHFLOW IN
                </button>
              </div>
              <div>
                <label className="block font-mono-tech text-[10px] uppercase text-[#737373] mb-1">
                  Rekening
                </label>
                <SearchableSelect
                  value={editAccountId}
                  onChange={(val) => {
                    setEditAccountId(val);
                    setEditPocketAllocations([]);
                  }}
                  placeholder="Cari atau pilih rekening..."
                  options={activeAccounts.map((a) => ({
                    value: a.id,
                    label: `${a.name} (${a.bank})`,
                    color: a.accentColor,
                  }))}
                />
                {editAccountId && editingTx.accountId !== editAccountId && (
                  <p className="text-[11px] text-amber-700 mt-1">
                    Transaksi (beserta sub-transaksinya) akan dipindahkan ke rekening ini.
                  </p>
                )}
              </div>
              <div>
                <label className="block font-mono-tech text-[10px] uppercase text-[#737373] mb-1">
                  Judul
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
                  Nominal (Rp)
                </label>
                <NominalInput
                  required
                  value={editAmount}
                  onChange={setEditAmount}
                  className="w-full px-3.5 py-2.5 text-sm border border-[#E5E5E5] font-mono-tech"
                />
              </div>
              <div className="space-y-2">
                <label className="block font-mono-tech text-[10px] uppercase text-[#737373]">
                  Kategori (Opsional)
                </label>
                <SearchableCategorySelect
                  categories={categories}
                  type={editType}
                  value={editCategoryId}
                  onChange={setEditCategoryId}
                />
                <div className="flex gap-1.5">
                  <input
                    value={editQuickCatName}
                    onChange={(e) => setEditQuickCatName(e.target.value)}
                    placeholder="+ Buat kategori baru..."
                    className="flex-1 px-3 py-1.5 text-xs border border-[#E5E5E5]"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      if (!editQuickCatName.trim()) return;
                      const newId = onQuickCreateCategory(editQuickCatName.trim(), editType);
                      setEditCategoryId(newId);
                      setEditQuickCatName('');
                    }}
                    className="px-3 py-1.5 text-[11px] font-mono-tech uppercase border border-[#0A0A0A] hover:bg-[#0A0A0A] hover:text-white cursor-pointer"
                  >
                    Tambah
                  </button>
                </div>
              </div>
              <PocketAllocationPicker
                pockets={pockets}
                account={accounts.find((a) => a.id === (editAccountId || editingTx.accountId)) ?? null}
                transactions={transactions}
                txAmount={Number(editAmount) || 0}
                value={editPocketAllocations}
                onChange={setEditPocketAllocations}
              />
              <button
                type="submit"
                className="w-full py-3 bg-[#0A0A0A] text-white text-sm font-medium cursor-pointer"
              >
                Simpan Perubahan
              </button>
            </form>
          </div>
        </div>
      )}

      {/* ACTIVITY LOG MODAL */}
      {logTx && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="bg-white border-t sm:border border-[#0A0A0A] w-full sm:max-w-md max-h-[85vh] overflow-y-auto">
            <div className="flex items-center justify-between px-5 py-4 border-b border-[#E5E5E5]">
              <div>
                <p className="font-mono-tech text-[10px] uppercase tracking-widest text-[#737373]">
                  ACTIVITY LOG
                </p>
                <h3 className="text-base font-medium">{logTx.title}</h3>
              </div>
              <button onClick={() => setLogTx(null)} className="p-2 hover:bg-neutral-100 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-3">
              {logTx.logs.map((entry) => (
                <div
                  key={entry.id}
                  className="p-3 border border-[#E5E5E5] bg-[#FAFAFA] font-mono-tech text-xs"
                >
                  <span className="font-semibold text-[#0A0A0A]">{entry.action}</span>{' '}
                  <span className="text-[#737373]">by</span>{' '}
                  <span className="font-medium text-[#0A0A0A]">{entry.by}</span>{' '}
                  <span className="text-[#737373]">at {formatDateTime(entry.at)}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      <ExportCashflowModal
        open={exportOpen}
        onClose={() => setExportOpen(false)}
        accountActiveTxs={accountActiveTxs}
        selectableTxs={levelTransactions}
        initialSelectedIds={selectedIdList}
      />

      <FutureBalanceModal
        open={futureOpen}
        onClose={() => setFutureOpen(false)}
        accounts={accounts}
        transactions={transactions}
        initialAccountId={effectiveAccountId ?? ALL_ACCOUNTS_ID}
      />

      {/* Adjustment Saldo Modal */}
      {adjustOpen && (() => {
        const adjAcc = activeAccounts.find((a) => a.id === adjustAccountId) ?? activeAccounts[0];
        const currentBal = adjAcc ? computeAccountBalance(adjAcc, transactions) : 0;
        const hasTarget = adjustTarget.trim() !== '' && adjustTarget.trim() !== '-';
        const targetNum = hasTarget ? Number(adjustTarget) : currentBal;
        const delta = targetNum - currentBal;
        return (
          <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-0 sm:p-4">
            <div className="bg-white border-t sm:border border-[#0A0A0A] w-full sm:max-w-md">
              <div className="flex items-center justify-between px-5 py-4 border-b border-[#E5E5E5]">
                <div>
                  <p className="font-mono-tech text-[10px] uppercase tracking-widest text-[#737373]">
                    BALANCE ADJUSTMENT
                  </p>
                  <h3 className="text-base font-medium">Adjustment Saldo Rekening</h3>
                </div>
                <button
                  type="button"
                  onClick={() => setAdjustOpen(false)}
                  className="p-2 hover:bg-neutral-100 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!adjAcc || !hasTarget || delta === 0) return;
                  onAdjustAccountBalance(adjAcc.id, targetNum, adjustTitle);
                  setAdjustOpen(false);
                }}
                className="p-5 space-y-4"
              >
                <div>
                  <label className="block font-mono-tech text-[10px] uppercase text-[#737373] mb-1">
                    Rekening
                  </label>
                  <SearchableSelect
                    value={adjAcc?.id ?? ''}
                    onChange={(val) => {
                      setAdjustAccountId(val);
                      const nextAcc = activeAccounts.find((a) => a.id === val);
                      if (nextAcc) {
                        setAdjustTarget(String(computeAccountBalance(nextAcc, transactions)));
                      }
                    }}
                    placeholder="Cari atau pilih rekening..."
                    options={activeAccounts.map((a) => ({
                      value: a.id,
                      label: `${a.name} (${a.bank})`,
                      color: a.accentColor,
                    }))}
                  />
                </div>

                <div className="p-3 border border-[#E5E5E5] bg-[#FAFAFA] flex items-center justify-between font-mono-tech text-xs">
                  <span className="text-[#737373] uppercase">Saldo Saat Ini (Done)</span>
                  <span className="font-semibold">{formatIDR(currentBal)}</span>
                </div>

                <div>
                  <label className="block font-mono-tech text-[10px] uppercase text-[#737373] mb-1">
                    Target Nominal Saldo (Rp)
                  </label>
                  <NominalInput
                    required
                    allowNegative
                    value={adjustTarget}
                    onChange={setAdjustTarget}
                    placeholder="Masukkan saldo sebenarnya..."
                    className="w-full px-3.5 py-2.5 text-sm border border-[#E5E5E5] font-mono-tech"
                  />
                </div>

                <div>
                  <label className="block font-mono-tech text-[10px] uppercase text-[#737373] mb-1">
                    Judul Transaksi Adjustment
                  </label>
                  <input
                    value={adjustTitle}
                    onChange={(e) => setAdjustTitle(e.target.value)}
                    placeholder="Adjustment Saldo"
                    className="w-full px-3.5 py-2 text-sm border border-[#E5E5E5]"
                  />
                </div>

                <div className="p-3 border border-[#E5E5E5] bg-[#FAFAFA] font-mono-tech text-xs flex items-center justify-between">
                  <span className="text-[#737373] uppercase">Selisih (Delta)</span>
                  {delta === 0 ? (
                    <span className="text-[#737373]">Rp 0 (Tidak ada perubahan)</span>
                  ) : (
                    <span
                      className={`font-semibold ${
                        delta > 0 ? 'text-emerald-700' : 'text-red-700'
                      }`}
                    >
                      {delta > 0 ? `IN +${formatIDR(delta)}` : `OUT -${formatIDR(Math.abs(delta))}`}
                    </span>
                  )}
                </div>

                <button
                  type="submit"
                  disabled={!adjAcc || !hasTarget || delta === 0}
                  className="w-full py-3 bg-[#0A0A0A] text-white text-sm font-medium hover:bg-neutral-800 disabled:opacity-40 cursor-pointer"
                >
                  Submit Adjustment
                </button>
              </form>
            </div>
          </div>
        );
      })()}

      {/* Sync Parent Nominal to Sub-Transactions Confirmation Modal */}
      {syncConfirmTarget && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="bg-white border-t sm:border border-[#0A0A0A] w-full sm:max-w-md">
            <div className="flex items-center justify-between px-5 py-4 border-b border-[#E5E5E5]">
              <h3 className="text-base font-medium flex items-center gap-2">
                <RefreshCw className="w-4 h-4 text-amber-700" />
                <span>Konfirmasi Sync Sub-Transaksi</span>
              </h3>
              <button
                type="button"
                onClick={() => setSyncConfirmTarget(null)}
                className="p-2 hover:bg-neutral-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-4">
              <p className="text-xs text-[#737373]">
                Nominal transaksi parent <strong>{syncConfirmTarget.tx.title}</strong> akan
                disesuaikan agar sama dengan total seluruh sub-transaksinya:
              </p>

              <div className="border border-[#E5E5E5] bg-[#FAFAFA] p-3.5 space-y-2 font-mono-tech text-xs">
                <div className="flex items-center justify-between">
                  <span className="text-[#737373]">Nominal Saat Ini</span>
                  <span>{formatIDR(syncConfirmTarget.tx.amount)}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-[#737373]">Total Sub-Transaksi</span>
                  <strong className="text-[#0A0A0A]">
                    {formatIDR(Math.abs(syncConfirmTarget.subTotal))}
                  </strong>
                </div>
                <div className="flex items-center justify-between pt-1.5 border-t border-[#E5E5E5]">
                  <span className="text-[#737373]">Selisih</span>
                  <span className="text-amber-700 font-semibold">
                    {syncConfirmTarget.diff > 0 ? '+' : '-'}
                    {formatIDR(Math.abs(syncConfirmTarget.diff))}
                  </span>
                </div>
              </div>

              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setSyncConfirmTarget(null)}
                  className="px-4 py-2.5 text-xs font-mono-tech uppercase border border-[#E5E5E5] bg-white hover:border-[#0A0A0A] cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const { tx, subTotal } = syncConfirmTarget;
                    onUpdateTransaction(tx.id, {
                      title: tx.title,
                      type: tx.type,
                      amount: Math.abs(subTotal),
                      categoryId: tx.categoryId ?? null,
                      notes: tx.notes,
                    });
                    setSyncConfirmTarget(null);
                  }}
                  className="px-4 py-2.5 text-xs font-mono-tech uppercase bg-[#0A0A0A] text-white hover:bg-neutral-800 cursor-pointer"
                >
                  Submit Sync
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </section>
  );
};
