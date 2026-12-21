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
  ListChecks,
  FolderTree,
} from 'lucide-react';
import { Account, BillGroup, BillItem, Category, Transaction, TransactionType } from '../types';
import {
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
    patch: { title: string; type: TransactionType; amount: number; categoryId?: string | null; notes?: string }
  ) => void;
  onToggleChecklist: (id: string) => void;
  onArchiveTransaction: (id: string, archived: boolean) => void;
  onDeleteTransaction: (id: string) => void;
  onBulkArchiveTransactions: (ids: string[], archived: boolean) => void;
  onBulkDeleteTransactions: (ids: string[]) => void;
  onOpenMove: () => void;
}

export const TransactionsPanel: React.FC<Props> = ({
  accounts,
  selectedAccountId,
  onSelectAccount,
  transactions,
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
  onOpenMove,
}) => {
  const activeAccounts = accounts.filter((a) => !a.archived);
  const effectiveAccountId =
    selectedAccountId && activeAccounts.some((a) => a.id === selectedAccountId)
      ? selectedAccountId
      : activeAccounts[0]?.id ?? null;

  const activeAccount = activeAccounts.find((a) => a.id === effectiveAccountId) ?? null;

  // Folder navigation state (null = Root level)
  const [currentParentId, setCurrentParentId] = useState<string | null>(null);

  // Search & Filter states
  const [searchQuery, setSearchQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState<'all' | TransactionType>('all');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');

  // Bulk Selection Mode
  const [selectionMode, setSelectionMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Record<string, boolean>>({});

  // Nested Tree View Mode
  const [showNestedTx, setShowNestedTx] = useState(false);
  const [nestedRootId, setNestedRootId] = useState<string>('');

  // Pagination (25 records per page + Load More)
  const PAGE_SIZE = 25;
  const [visibleLimit, setVisibleLimit] = useState(PAGE_SIZE);

  const levelKey = `${effectiveAccountId ?? ''}:${currentParentId ?? 'root'}`;
  const isChecklistMode = Boolean(checklistLevels[levelKey]);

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
        (t) => t.accountId === effectiveAccountId && t.archived === showArchived
      ),
    [transactions, effectiveAccountId, showArchived]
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

  const nestedTreeRows = useMemo(() => {
    if (!showNestedTx || !effectiveAccountId) return [];
    const q = searchQuery.trim().toLowerCase();
    const matchesFilter = (t: Transaction) => {
      if (typeFilter !== 'all' && t.type !== typeFilter) return false;
      if (q && !t.title.toLowerCase().includes(q) && !(t.notes ?? '').toLowerCase().includes(q)) {
        return false;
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
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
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
    dateFrom,
    dateTo,
  ]);

  // Transactions at THIS level only + search & filter
  const levelTransactions = useMemo(() => {
    if (!effectiveAccountId) return [];
    const q = searchQuery.trim().toLowerCase();
    return transactions
      .filter((t) => {
        if (t.accountId !== effectiveAccountId) return false;
        if (t.parentId !== currentParentId) return false;
        if (t.archived !== showArchived) return false;
        if (typeFilter !== 'all' && t.type !== typeFilter) return false;
        if (q && !t.title.toLowerCase().includes(q) && !(t.notes ?? '').toLowerCase().includes(q)) {
          return false;
        }
        const effectiveDate = t.date ?? `${t.month}-01`;
        if (dateFrom && effectiveDate < dateFrom) return false;
        if (dateTo && effectiveDate > dateTo) return false;
        return true;
      })
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }, [
    transactions,
    effectiveAccountId,
    currentParentId,
    showArchived,
    typeFilter,
    searchQuery,
    dateFrom,
    dateTo,
  ]);

  // Add Modal State
  const [addOpen, setAddOpen] = useState(false);
  const [txType, setTxType] = useState<TransactionType>('out');
  const [outMode, setOutMode] = useState<'regular' | 'bill'>('regular');
  const [categoryId, setCategoryId] = useState<string>('');
  const [quickCatName, setQuickCatName] = useState('');
  const [title, setTitle] = useState('');
  const [amount, setAmount] = useState('');
  const [notes, setNotes] = useState('');
  const [month, setMonth] = useState(currentMonthISO());
  const [date, setDate] = useState(todayISO());

  // Bill picker inside Add Modal
  const [billSearch, setBillSearch] = useState('');
  const [selectedBillGroupId, setSelectedBillGroupId] = useState<string | null>(null);
  const [checkedBillIds, setCheckedBillIds] = useState<Record<string, boolean>>({});

  // Edit Modal State
  const [editingTx, setEditingTx] = useState<Transaction | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editType, setEditType] = useState<TransactionType>('out');
  const [editCategoryId, setEditCategoryId] = useState<string>('');
  const [editQuickCatName, setEditQuickCatName] = useState('');
  const [editAmount, setEditAmount] = useState('');
  const [editNotes, setEditNotes] = useState('');

  // Log Drawer State
  const [logTx, setLogTx] = useState<Transaction | null>(null);

  const selectedBillGroup = billGroups.find((g) => g.id === selectedBillGroupId) ?? null;
  const filteredBillGroups = billGroups.filter((g) =>
    g.title.toLowerCase().includes(billSearch.trim().toLowerCase())
  );

  const openAddModal = () => {
    setTxType('out');
    setOutMode('regular');
    setCategoryId('');
    setQuickCatName('');
    setTitle('');
    setAmount('');
    setNotes('');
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
    if (!effectiveAccountId) return;

    if (txType === 'out' && outMode === 'bill') {
      if (!selectedBillGroup) return;
      const chosen = selectedBillGroup.items.filter((it) => checkedBillIds[it.id]);
      if (chosen.length === 0) return;
      onAddBillTransactions(
        effectiveAccountId,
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
    onAddTransaction({
      accountId: effectiveAccountId,
      parentId: currentParentId,
      categoryId: categoryId || null,
      title: title.trim(),
      type: txType,
      amount: Number(amount),
      notes: notes.trim() || undefined,
      checklistEnabled: isChecklistMode,
      month: isChecklistMode ? month : date.slice(0, 7),
      date: isChecklistMode ? null : date,
    });
    setAddOpen(false);
  };

  const openEdit = (tx: Transaction) => {
    setEditingTx(tx);
    setEditTitle(tx.title);
    setEditType(tx.type);
    setEditCategoryId(tx.categoryId ?? '');
    setEditQuickCatName('');
    setEditAmount(String(tx.amount));
    setEditNotes(tx.notes ?? '');
  };

  const handleEditSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingTx) return;
    onUpdateTransaction(editingTx.id, {
      title: editTitle.trim() || editingTx.title,
      type: editType,
      categoryId: editCategoryId || null,
      amount: Number(editAmount) || editingTx.amount,
      notes: editNotes.trim() || undefined,
    });
    setEditingTx(null);
  };

  if (!activeAccount) {
    return (
      <div className="border border-dashed border-[#D4D4D4] bg-white p-8 text-center text-sm text-[#737373]">
        Tambahkan rekening terlebih dahulu untuk mulai mencatat cashflow.
      </div>
    );
  }

  const accountBalance = computeAccountBalance(activeAccount, transactions);
  const currentParentTx = breadcrumbs[breadcrumbs.length - 1] ?? null;
  const subTotalAtLevel = levelTransactions.reduce((s, t) => s + t.amount, 0);
  const hasActiveFilters = Boolean(searchQuery || typeFilter !== 'all' || dateFrom || dateTo);
  const selectedIdList = levelTransactions
    .filter((t) => selectedIds[t.id])
    .map((t) => t.id);

  const toggleSelectTx = (id: string) => {
    setSelectedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const exitSelectionMode = () => {
    setSelectionMode(false);
    setSelectedIds({});
  };

  return (
    <section className="space-y-3.5">
      {/* Mobile-first Horizontal Account Selector */}
      <div className="flex gap-2 overflow-x-auto pb-1">
        {activeAccounts.map((acc) => {
          const isSelected = acc.id === activeAccount.id;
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
              <div className="text-xs font-medium">{acc.name}</div>
              <div className="font-mono-tech text-[10px] opacity-75">
                {formatIDR(computeAccountBalance(acc, transactions))}
              </div>
            </button>
          );
        })}
      </div>

      {/* Account Summary & Action Bar */}
      <div className="bg-white border border-[#E5E5E5] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <p className="font-mono-tech text-[10px] uppercase tracking-[0.15em] text-[#737373]">
            {activeAccount.bank} // {showArchived ? 'ARSIP' : 'AKTIF'}
          </p>
          <div className="flex flex-wrap items-baseline gap-2 mt-0.5">
            <h2 className="text-lg font-medium">{activeAccount.name}</h2>
            <span className="font-mono-tech text-base font-semibold">
              {formatIDR(accountBalance)}
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => {
              setShowNestedTx((v) => !v);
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
                onClick={() => onToggleLevelChecklist(levelKey)}
                title="Aktifkan/nonaktifkan Checklist Mode untuk level cashflow ini"
                className={`px-3 py-2 text-xs font-mono-tech uppercase border flex items-center gap-1.5 cursor-pointer ${
                  isChecklistMode
                    ? 'border-[#0A0A0A] bg-[#0A0A0A] text-white'
                    : 'border-[#E5E5E5] bg-white text-[#737373] hover:text-[#0A0A0A]'
                }`}
              >
                <ListChecks className="w-3.5 h-3.5" />
                <span>Checklist Mode: {isChecklistMode ? 'ON' : 'OFF'}</span>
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

      {/* Search & Filter Bar (Type + Date Range) */}
      <div className="bg-white border border-[#E5E5E5] p-3 grid grid-cols-1 sm:grid-cols-12 gap-2">
        <div className="sm:col-span-5 relative">
          <Search className="w-3.5 h-3.5 text-[#737373] absolute left-3 top-2.5" />
          <input
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Cari transaksi..."
            className="w-full pl-8 pr-3 py-1.5 text-xs sm:text-sm border border-[#E5E5E5] focus:border-[#0A0A0A] focus:outline-none"
          />
        </div>
        <div className="sm:col-span-2">
          <select
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value as 'all' | TransactionType)}
            className="w-full px-2.5 py-1.5 text-xs sm:text-sm border border-[#E5E5E5] bg-white font-mono-tech uppercase"
          >
            <option value="all">Semua Tipe</option>
            <option value="in">IN</option>
            <option value="out">OUT</option>
          </select>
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

      {/* Bulk Selection Action Bar */}
      {selectionMode && (
        <div className="bg-[#0A0A0A] text-white px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs font-mono-tech">
          <div className="flex items-center gap-3">
            <span>{selectedIdList.length} TERPILIH</span>
            <button
              onClick={() => {
                const allSelected =
                  levelTransactions.length > 0 &&
                  selectedIdList.length === levelTransactions.length;
                if (allSelected) {
                  setSelectedIds({});
                } else {
                  const next: Record<string, boolean> = {};
                  levelTransactions.forEach((t) => {
                    next[t.id] = true;
                  });
                  setSelectedIds(next);
                }
              }}
              className="underline cursor-pointer"
            >
              {selectedIdList.length === levelTransactions.length && levelTransactions.length > 0
                ? 'Unselect All'
                : `Select All (${levelTransactions.length})`}
            </button>
          </div>
          <div className="flex items-center gap-2">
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

      {/* Nested Tree Level Picker (when Show Nested TX is ON) */}
      {showNestedTx && (
        <div className="bg-white border border-[#E5E5E5] p-3 flex flex-col sm:flex-row sm:items-center gap-2">
          <label className="font-mono-tech text-[10px] uppercase text-[#737373] shrink-0 flex items-center gap-1.5">
            <FolderTree className="w-3.5 h-3.5" />
            <span>Lihat dari Level:</span>
          </label>
          <select
            value={nestedRootId}
            onChange={(e) => setNestedRootId(e.target.value)}
            className="flex-1 px-3 py-1.5 text-xs sm:text-sm border border-[#E5E5E5] bg-white"
          >
            <option value="">/ Root (Semua Level)</option>
            {accountActiveTxs.map((tx) => (
              <option key={tx.id} value={tx.id}>
                / {getFolderPathLabel(tx)}
              </option>
            ))}
          </select>
          <span className="font-mono-tech text-[10px] text-[#737373] shrink-0">
            {nestedTreeRows.length} TRANSAKSI
          </span>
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

      {/* Compact Transaction List (Single Main Row per Transaction) */}
      {showNestedTx ? (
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
              const txLevelKey = `${effectiveAccountId ?? ''}:${tx.parentId ?? 'root'}`;
              const showCheckbox = Boolean(checklistLevels[txLevelKey]) || tx.checklistEnabled;
              const isDraft = showCheckbox && tx.status === 'draft';

              return (
                <div
                  key={tx.id}
                  style={{ paddingLeft: `${14 + depth * 18}px` }}
                  className={`pr-3.5 py-3 flex items-start justify-between gap-3 transition-colors ${
                    isDraft ? 'bg-[#FAFAFA]' : 'bg-white'
                  }`}
                >
                  <div className="flex items-start gap-2.5 min-w-0">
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

                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span
                          className={`inline-flex items-center gap-0.5 font-mono-tech text-[10px] px-1.5 py-0.5 uppercase ${
                            tx.type === 'in'
                              ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                              : 'bg-neutral-100 text-[#0A0A0A] border border-[#E5E5E5]'
                          }`}
                        >
                          {tx.type === 'in' ? (
                            <ArrowDownLeft className="w-2.5 h-2.5" />
                          ) : (
                            <ArrowUpRight className="w-2.5 h-2.5" />
                          )}
                          {tx.type}
                        </span>
                        {showCheckbox && (
                          <span
                            className={`font-mono-tech text-[10px] px-1.5 py-0.5 uppercase border ${
                              tx.status === 'done'
                                ? 'bg-[#0A0A0A] text-white border-[#0A0A0A]'
                                : 'bg-amber-50 text-amber-800 border-amber-200'
                            }`}
                          >
                            {tx.status === 'done' ? 'DONE' : 'DRAFT'}
                          </span>
                        )}
                        {(() => {
                          const cat = tx.categoryId
                            ? categories.find((c) => c.id === tx.categoryId)
                            : undefined;
                          if (!cat) return null;
                          return (
                            <span className="inline-flex items-center gap-1 font-mono-tech text-[10px] px-1.5 py-0.5 border border-[#E5E5E5] bg-[#FAFAFA] text-[#525252]">
                              <span
                                className="w-1.5 h-1.5 shrink-0"
                                style={{ backgroundColor: cat.color }}
                              />
                              {cat.name}
                            </span>
                          );
                        })()}
                        <span
                          className={`text-sm font-medium truncate ${
                            isDraft ? 'text-[#737373]' : 'text-[#0A0A0A]'
                          }`}
                        >
                          {tx.title}
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 font-mono-tech text-[11px] text-[#737373]">
                        <span>
                          {showCheckbox && tx.status === 'draft'
                            ? `Bulan: ${formatMonthLabel(tx.month)}`
                            : tx.date ?? formatMonthLabel(tx.month)}
                        </span>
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
                    <div className="flex items-center gap-0.5">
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
            const showCheckbox = isChecklistMode || tx.checklistEnabled;
            const isDraft = showCheckbox && tx.status === 'draft';

            return (
              <div
                key={tx.id}
                className={`px-3.5 py-3 flex items-start justify-between gap-3 transition-colors ${
                  isDraft ? 'bg-[#FAFAFA]' : 'bg-white'
                }`}
              >
                {/* Left: Bulk Select / Checklist + Badges + Title + Inline Date & Sub-Folder Link */}
                <div className="flex items-start gap-2.5 min-w-0">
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

                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span
                        className={`inline-flex items-center gap-0.5 font-mono-tech text-[10px] px-1.5 py-0.5 uppercase ${
                          tx.type === 'in'
                            ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                            : 'bg-neutral-100 text-[#0A0A0A] border border-[#E5E5E5]'
                        }`}
                      >
                        {tx.type === 'in' ? (
                          <ArrowDownLeft className="w-2.5 h-2.5" />
                        ) : (
                          <ArrowUpRight className="w-2.5 h-2.5" />
                        )}
                        {tx.type}
                      </span>

                      {showCheckbox && (
                        <span
                          className={`font-mono-tech text-[10px] px-1.5 py-0.5 uppercase border ${
                            tx.status === 'done'
                              ? 'bg-[#0A0A0A] text-white border-[#0A0A0A]'
                              : 'bg-amber-50 text-amber-800 border-amber-200'
                          }`}
                        >
                          {tx.status === 'done' ? 'DONE' : 'DRAFT'}
                        </span>
                      )}

                      {tx.movePairId && (
                        <span className="font-mono-tech text-[10px] px-1.5 py-0.5 uppercase bg-blue-50 text-blue-800 border border-blue-200">
                          MOVE
                        </span>
                      )}
                      {tx.isAdminFee && (
                        <span className="font-mono-tech text-[10px] px-1.5 py-0.5 uppercase bg-purple-50 text-purple-800 border border-purple-200">
                          ADMIN
                        </span>
                      )}
                      {tx.billGroupId && (
                        <span className="font-mono-tech text-[10px] px-1.5 py-0.5 uppercase bg-indigo-50 text-indigo-800 border border-indigo-200">
                          TAGIHAN
                        </span>
                      )}
                      {(() => {
                        const cat = tx.categoryId
                          ? categories.find((c) => c.id === tx.categoryId)
                          : undefined;
                        if (!cat) return null;
                        return (
                          <span className="inline-flex items-center gap-1 font-mono-tech text-[10px] px-1.5 py-0.5 border border-[#E5E5E5] bg-[#FAFAFA] text-[#525252]">
                            <span
                              className="w-1.5 h-1.5 shrink-0"
                              style={{ backgroundColor: cat.color }}
                            />
                            {cat.name}
                          </span>
                        );
                      })()}

                      <span
                        className={`text-sm font-medium truncate ${
                          isDraft ? 'text-[#737373]' : 'text-[#0A0A0A]'
                        }`}
                      >
                        {tx.title}
                      </span>
                    </div>

                    {/* Date + Sub-Folder link inline (no extra sub-row!) */}
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 font-mono-tech text-[11px] text-[#737373]">
                      <span>
                        {showCheckbox && tx.status === 'draft'
                          ? `Bulan: ${formatMonthLabel(tx.month)}`
                          : tx.date ?? formatMonthLabel(tx.month)}
                      </span>
                      <button
                        onClick={() => setCurrentParentId(tx.id)}
                        className="inline-flex items-center gap-1 text-[#0A0A0A] hover:underline cursor-pointer"
                      >
                        <FolderOpen className="w-3 h-3" />
                        <span>{childCount > 0 ? `Sub (${childCount})` : 'Sub'}</span>
                      </button>
                    </div>
                  </div>
                </div>

                {/* Right: Amount + Compact Action Icons directly below amount */}
                <div className="text-right shrink-0 flex flex-col items-end gap-1">
                  <div
                    className={`font-mono-tech text-sm font-semibold ${
                      tx.type === 'in' ? 'text-emerald-700' : 'text-[#0A0A0A]'
                    }`}
                  >
                    {tx.type === 'in' ? '+' : '-'}
                    {formatIDR(tx.amount)}
                  </div>

                  <div className="flex items-center gap-0.5">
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
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Pagination & Load More (25 records per page) */}
      {(() => {
        const totalRows = showNestedTx ? nestedTreeRows.length : levelTransactions.length;
        if (totalRows === 0) return null;
        const shownCount = Math.min(visibleLimit, totalRows);
        const remaining = totalRows - shownCount;
        return (
          <div className="flex flex-col sm:flex-row items-center justify-between gap-2 pt-1 font-mono-tech text-xs text-[#737373]">
            <span>
              Menampilkan {shownCount} dari {totalRows} transaksi
            </span>
            {remaining > 0 && (
              <button
                type="button"
                onClick={() => setVisibleLimit((v) => v + PAGE_SIZE)}
                className="w-full sm:w-auto px-4 py-2 border border-[#0A0A0A] bg-white text-[#0A0A0A] hover:bg-[#0A0A0A] hover:text-white transition-colors uppercase cursor-pointer"
              >
                Load More (+{Math.min(PAGE_SIZE, remaining)})
              </button>
            )}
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
                    <input
                      required
                      type="number"
                      value={amount}
                      onChange={(e) => setAmount(e.target.value)}
                      placeholder="500000"
                      className="w-full px-3.5 py-2.5 text-sm border border-[#E5E5E5] font-mono-tech"
                    />
                  </div>
                  <div className="space-y-2">
                    <label className="block font-mono-tech text-[10px] uppercase text-[#737373]">
                      Kategori (Opsional)
                    </label>
                    <select
                      value={categoryId}
                      onChange={(e) => setCategoryId(e.target.value)}
                      className="w-full px-3.5 py-2 text-sm border border-[#E5E5E5] bg-white"
                    >
                      <option value="">Uncategorized (Tanpa Kategori)</option>
                      {categories
                        .filter((c) => c.type === txType)
                        .map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.name}
                          </option>
                        ))}
                    </select>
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
                </>
              )}

              {/* Time input governed by level's Checklist Mode */}
              <div className="p-3.5 border border-[#E5E5E5] bg-[#FAFAFA] space-y-2">
                <div className="font-mono-tech text-[10px] uppercase text-[#737373]">
                  Checklist Mode Level Ini: <strong>{isChecklistMode ? 'ON' : 'OFF'}</strong>
                </div>
                {isChecklistMode ? (
                  <div>
                    <label className="block font-mono-tech text-[10px] uppercase text-[#737373] mb-1">
                      Bulan Transaksi (Tanggal otomatis muncul saat dicentang)
                    </label>
                    <input
                      type="month"
                      value={month}
                      onChange={(e) => setMonth(e.target.value)}
                      className="w-full px-3 py-2 text-sm border border-[#E5E5E5] bg-white font-mono-tech"
                    />
                  </div>
                ) : (
                  <div>
                    <label className="block font-mono-tech text-[10px] uppercase text-[#737373] mb-1">
                      Tanggal Transaksi
                    </label>
                    <input
                      type="date"
                      value={date}
                      onChange={(e) => setDate(e.target.value)}
                      className="w-full px-3 py-2 text-sm border border-[#E5E5E5] bg-white font-mono-tech"
                    />
                  </div>
                )}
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
                <input
                  required
                  type="number"
                  value={editAmount}
                  onChange={(e) => setEditAmount(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm border border-[#E5E5E5] font-mono-tech"
                />
              </div>
              <div className="space-y-2">
                <label className="block font-mono-tech text-[10px] uppercase text-[#737373]">
                  Kategori (Opsional)
                </label>
                <select
                  value={editCategoryId}
                  onChange={(e) => setEditCategoryId(e.target.value)}
                  className="w-full px-3.5 py-2 text-sm border border-[#E5E5E5] bg-white"
                >
                  <option value="">Uncategorized (Tanpa Kategori)</option>
                  {categories
                    .filter((c) => c.type === editType)
                    .map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                </select>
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
    </section>
  );
};
