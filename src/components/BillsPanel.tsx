import React, { useMemo, useState } from 'react';
import {
  Plus,
  Trash2,
  Receipt,
  Calendar,
  X,
  CheckCircle2,
  Circle,
  CheckSquare,
  ChevronDown,
  ChevronRight,
  Pencil,
} from 'lucide-react';
import { Account, BillGroup, BillItem } from '../types';
import { currentMonthISO, formatIDR, formatMonthLabel, todayISO, uid } from '../utils/format';
import { SearchableSelect } from './SearchableSelect';

export interface BillItemTarget {
  billGroupId: string;
  billItemId: string;
}

interface Props {
  billGroups: BillGroup[];
  accounts: Account[];
  onAddBillGroup: (title: string, items: BillItem[]) => void;
  onAddBillItems: (billGroupId: string, items: BillItem[]) => void;
  onUpdateBillItem: (billGroupId: string, billItemId: string, patch: Partial<BillItem>) => void;
  onDeleteBillItem: (billGroupId: string, billItemId: string) => void;
  onDeleteBillGroup: (id: string) => void;
  onPayBillItems: (targets: BillItemTarget[], accountId: string) => void;
  onUnpayBillItems: (targets: BillItemTarget[]) => void;
}

export const BillsPanel: React.FC<Props> = ({
  billGroups,
  accounts,
  onAddBillGroup,
  onAddBillItems,
  onUpdateBillItem,
  onDeleteBillItem,
  onDeleteBillGroup,
  onPayBillItems,
  onUnpayBillItems,
}) => {
  const activeAccounts = accounts.filter((a) => !a.archived);
  const [filterMonth, setFilterMonth] = useState('');
  const [filterStatus, setFilterStatus] = useState<'all' | 'unpaid' | 'paid'>('all');
  const [showPastMonths, setShowPastMonths] = useState(false);
  const [showFullyPaidGroups, setShowFullyPaidGroups] = useState(false);

  // Accordion & per-group pagination (10 items/page)
  const [expandedGroups, setExpandedGroups] = useState<Record<string, boolean>>({});
  const [groupLimits, setGroupLimits] = useState<Record<string, number>>({});

  // Edit single bill item modal state
  const [editingItem, setEditingItem] = useState<{
    billGroupId: string;
    item: BillItem;
  } | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editAmount, setEditAmount] = useState('');
  const [editDueDay, setEditDueDay] = useState('15');
  const [editMonth, setEditMonth] = useState('');
  const [editNotes, setEditNotes] = useState('');

  // Bulk selection state
  const [selectionMode, setSelectionMode] = useState(false);
  const [selectedMap, setSelectedMap] = useState<Record<string, boolean>>({});

  // Pay modal state (choose account to create linked OUT mark-as-done transaction)
  const [pendingPayTargets, setPendingPayTargets] = useState<BillItemTarget[] | null>(null);
  const [payAccountId, setPayAccountId] = useState('');

  // Add item(s) to existing bill group modal state
  const [addingToGroup, setAddingToGroup] = useState<BillGroup | null>(null);
  const [extraItems, setExtraItems] = useState<
    Array<{
      title: string;
      amount: string;
      dueDay: string;
      month: string;
      status: 'unpaid' | 'paid';
      notes: string;
    }>
  >([{ title: '', amount: '', dueDay: '15', month: currentMonthISO(), status: 'unpaid', notes: '' }]);

  const openAddItemsModal = (group: BillGroup) => {
    setAddingToGroup(group);
    setExtraItems([
      { title: '', amount: '', dueDay: '15', month: currentMonthISO(), status: 'unpaid', notes: '' },
    ]);
  };

  const handleAddExtraItemsSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!addingToGroup) return;
    const validItems: BillItem[] = extraItems
      .filter((i) => i.title.trim() && Number(i.amount) > 0)
      .map((i) => ({
        id: uid('bi'),
        title: i.title.trim(),
        amount: Number(i.amount),
        dueDay: Math.min(28, Math.max(1, Number(i.dueDay) || 1)),
        month: i.month || null,
        status: i.status,
        paidAt: i.status === 'paid' ? todayISO() : null,
        notes: i.notes.trim() || null,
      }));
    if (validItems.length === 0) return;
    onAddBillItems(addingToGroup.id, validItems);
    setAddingToGroup(null);
  };

  const [modalOpen, setModalOpen] = useState(false);
  const [groupTitle, setGroupTitle] = useState('');
  const [items, setItems] = useState<
    Array<{
      title: string;
      amount: string;
      dueDay: string;
      month: string;
      status: 'unpaid' | 'paid';
      notes: string;
    }>
  >([{ title: '', amount: '', dueDay: '15', month: currentMonthISO(), status: 'unpaid', notes: '' }]);

  const addRow = () =>
    setItems((prev) => [
      ...prev,
      { title: '', amount: '', dueDay: '20', month: currentMonthISO(), status: 'unpaid', notes: '' },
    ]);
  const removeRow = (idx: number) => setItems((prev) => prev.filter((_, i) => i !== idx));

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!groupTitle.trim()) return;
    const validItems: BillItem[] = items
      .filter((i) => i.title.trim() && Number(i.amount) > 0)
      .map((i) => ({
        id: uid('bi'),
        title: i.title.trim(),
        amount: Number(i.amount),
        dueDay: Math.min(31, Math.max(1, Number(i.dueDay) || 1)),
        month: i.month.trim() || null,
        status: i.status,
        paidAt: i.status === 'paid' ? todayISO() : null,
        notes: i.notes.trim() || null,
      }));
    if (validItems.length === 0) return;
    onAddBillGroup(groupTitle.trim(), validItems);
    setGroupTitle('');
    setItems([
      { title: '', amount: '', dueDay: '15', month: currentMonthISO(), status: 'unpaid', notes: '' },
    ]);
    setModalOpen(false);
  };

  // Compute filtered groups, overall summary, and monthly breakdown
  const thisMonth = currentMonthISO();
  const { filteredGroups, summary, monthlyBreakdown, hiddenPastCount, hiddenPaidGroupsCount } =
    useMemo(() => {
      let totalAmount = 0;
      let paidAmount = 0;
      let unpaidAmount = 0;
      let hiddenPastCount = 0;
      let hiddenPaidGroupsCount = 0;
      const monthMap = new Map<
        string,
        { key: string; label: string; total: number; unpaid: number; paid: number; count: number }
      >();

      const mapped = billGroups
        .map((group) => {
          const normalized = group.items.map((it) => ({
            ...it,
            status: (it.status === 'paid' ? 'paid' : 'unpaid') as 'paid' | 'unpaid',
            month: it.month ?? null,
            paidAt: it.paidAt ?? null,
            notes: it.notes ?? null,
          }));

          const isFullyPaid =
            normalized.length > 0 && normalized.every((it) => it.status === 'paid');
          if (isFullyPaid && !showFullyPaidGroups) {
            hiddenPaidGroupsCount += 1;
            return null;
          }

          for (const it of normalized) {
            if (!showPastMonths && !filterMonth && it.month && it.month < thisMonth) {
              hiddenPastCount += 1;
              continue;
            }
            if (filterStatus !== 'all' && it.status !== filterStatus) continue;
            const mKey = it.month || '__none__';
            const mLabel = it.month ? formatMonthLabel(it.month) : 'Tanpa Bulan';
            const cur = monthMap.get(mKey) ?? {
              key: mKey,
              label: mLabel,
              total: 0,
              unpaid: 0,
              paid: 0,
              count: 0,
            };
            cur.total += it.amount;
            if (it.status === 'paid') cur.paid += it.amount;
            else cur.unpaid += it.amount;
            cur.count += 1;
            monthMap.set(mKey, cur);
          }

          const visibleItems = normalized.filter((it) => {
            if (!showPastMonths && !filterMonth && it.month && it.month < thisMonth) return false;
            if (filterMonth && it.month !== filterMonth) return false;
            if (filterStatus !== 'all' && it.status !== filterStatus) return false;
            return true;
          });

          const gTotal = visibleItems.reduce((s, i) => s + i.amount, 0);
          const gPaid = visibleItems
            .filter((i) => i.status === 'paid')
            .reduce((s, i) => s + i.amount, 0);
          const gUnpaid = gTotal - gPaid;

          totalAmount += gTotal;
          paidAmount += gPaid;
          unpaidAmount += gUnpaid;

          return { ...group, visibleItems, gTotal, gPaid, gUnpaid, isFullyPaid };
        })
        .filter((x): x is NonNullable<typeof x> => Boolean(x));

      const monthlyBreakdown = Array.from(monthMap.values()).sort((a, b) => {
        if (a.key === '__none__') return 1;
        if (b.key === '__none__') return -1;
        return a.key.localeCompare(b.key);
      });

      return {
        filteredGroups: mapped,
        summary: { totalAmount, paidAmount, unpaidAmount },
        monthlyBreakdown,
        hiddenPastCount,
        hiddenPaidGroupsCount,
      };
    }, [billGroups, filterMonth, filterStatus, showPastMonths, showFullyPaidGroups, thisMonth]);

  const makeKey = (billGroupId: string, billItemId: string) => `${billGroupId}::${billItemId}`;

  const allVisibleTargets = useMemo(() => {
    const list: Array<BillItemTarget & { title: string; amount: number; status: 'paid' | 'unpaid' }> = [];
    for (const g of filteredGroups) {
      for (const it of g.visibleItems) {
        list.push({
          billGroupId: g.id,
          billItemId: it.id,
          title: it.title,
          amount: it.amount,
          status: it.status,
        });
      }
    }
    return list;
  }, [filteredGroups]);

  const selectedItems = allVisibleTargets.filter(
    (t) => selectedMap[makeKey(t.billGroupId, t.billItemId)]
  );
  const selectedTotal = selectedItems.reduce((s, it) => s + it.amount, 0);

  const openPayModal = (targets: BillItemTarget[]) => {
    if (targets.length === 0) return;
    if (activeAccounts.length === 0) {
      alert('Buat rekening terlebih dahulu sebelum menandai tagihan sebagai Paid.');
      return;
    }
    setPayAccountId((cur) =>
      cur && activeAccounts.some((a) => a.id === cur) ? cur : activeAccounts[0].id
    );
    setPendingPayTargets(targets);
  };

  const pendingPayDetails = useMemo(() => {
    if (!pendingPayTargets) return [];
    return pendingPayTargets
      .map((t) => {
        const g = billGroups.find((bg) => bg.id === t.billGroupId);
        const it = g?.items.find((bi) => bi.id === t.billItemId);
        return it ? { ...t, title: it.title, amount: it.amount, groupTitle: g?.title ?? '' } : null;
      })
      .filter((x): x is NonNullable<typeof x> => Boolean(x));
  }, [pendingPayTargets, billGroups]);

  return (
    <section className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h2 className="text-lg font-medium tracking-tight">Daftar Tagihan</h2>
          <p className="text-xs text-[#737373] mt-0.5">
            Pantau jadwal tagihan bulanan, status Paid/Unpaid, dan bayar langsung dari transaksi OUT.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setSelectionMode((v) => !v);
              setSelectedMap({});
            }}
            className={`px-3.5 py-2.5 text-xs font-mono-tech uppercase border flex items-center gap-1.5 cursor-pointer ${
              selectionMode
                ? 'border-[#0A0A0A] bg-[#0A0A0A] text-white'
                : 'border-[#E5E5E5] bg-white text-[#737373] hover:text-[#0A0A0A]'
            }`}
          >
            <CheckSquare className="w-3.5 h-3.5" />
            <span>{selectionMode ? 'Selesai Select' : 'Select'}</span>
          </button>
          <button
            onClick={() => setModalOpen(true)}
            className="flex-1 sm:flex-none px-4 py-2.5 text-xs font-mono-tech uppercase bg-[#0A0A0A] text-white hover:bg-neutral-800 flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Buat Grup Tagihan</span>
          </button>
        </div>
      </div>

      {selectionMode && (
        <div className="bg-[#0A0A0A] text-white px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs font-mono-tech">
          <div className="flex flex-wrap items-center gap-3">
            <span>{selectedItems.length} TERPILIH</span>
            {selectedItems.length > 0 && (
              <span className="px-2 py-0.5 bg-white text-[#0A0A0A] font-semibold">
                Total: {formatIDR(selectedTotal)}
              </span>
            )}
            <button
              type="button"
              onClick={() => {
                const allSelected =
                  allVisibleTargets.length > 0 &&
                  selectedItems.length === allVisibleTargets.length;
                if (allSelected) {
                  setSelectedMap({});
                } else {
                  const next: Record<string, boolean> = {};
                  allVisibleTargets.forEach((t) => {
                    next[makeKey(t.billGroupId, t.billItemId)] = true;
                  });
                  setSelectedMap(next);
                }
              }}
              className="underline cursor-pointer"
            >
              {allVisibleTargets.length > 0 && selectedItems.length === allVisibleTargets.length
                ? 'Unselect All'
                : `Select All (${allVisibleTargets.length})`}
            </button>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={selectedItems.length === 0}
              onClick={() =>
                openPayModal(
                  selectedItems.map((t) => ({
                    billGroupId: t.billGroupId,
                    billItemId: t.billItemId,
                  }))
                )
              }
              className="px-2.5 py-1 bg-emerald-600 text-white hover:bg-emerald-700 disabled:opacity-40 cursor-pointer"
            >
              Paid ({selectedItems.length})
            </button>
            <button
              type="button"
              disabled={selectedItems.length === 0}
              onClick={() => {
                if (
                  confirm(
                    `Tandai ${selectedItems.length} tagihan terpilih sebagai Unpaid? Transaksi OUT yang terhubung akan otomatis terhapus.`
                  )
                ) {
                  onUnpayBillItems(
                    selectedItems.map((t) => ({
                      billGroupId: t.billGroupId,
                      billItemId: t.billItemId,
                    }))
                  );
                  setSelectionMode(false);
                  setSelectedMap({});
                }
              }}
              className="px-2.5 py-1 border border-white/30 hover:bg-white hover:text-[#0A0A0A] disabled:opacity-40 cursor-pointer"
            >
              Unpaid ({selectedItems.length})
            </button>
          </div>
        </div>
      )}

      {/* Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="bg-white border border-[#E5E5E5] p-4">
          <div className="font-mono-tech text-[10px] uppercase text-[#737373]">TOTAL TAGIHAN</div>
          <div className="font-mono-tech text-lg font-semibold mt-1">
            {formatIDR(summary.totalAmount)}
          </div>
        </div>
        <div className="bg-white border border-[#E5E5E5] p-4">
          <div className="font-mono-tech text-[10px] uppercase text-emerald-700">SUDAH DIBAYAR</div>
          <div className="font-mono-tech text-lg font-semibold text-emerald-700 mt-1">
            {formatIDR(summary.paidAmount)}
          </div>
        </div>
        <div className="bg-white border border-[#E5E5E5] p-4">
          <div className="font-mono-tech text-[10px] uppercase text-amber-700">BELUM DIBAYAR</div>
          <div className="font-mono-tech text-lg font-semibold text-amber-700 mt-1">
            {formatIDR(summary.unpaidAmount)}
          </div>
        </div>
      </div>

      {/* Total Tagihan per Bulan */}
      {monthlyBreakdown.length > 0 && (
        <div className="bg-white border border-[#E5E5E5] p-4 space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="font-mono-tech text-[10px] uppercase text-[#737373]">
              TOTAL TAGIHAN PER BULAN (KLIK UNTUK FILTER)
            </span>
            {filterMonth && (
              <button
                type="button"
                onClick={() => setFilterMonth('')}
                className="font-mono-tech text-[10px] uppercase underline cursor-pointer"
              >
                Tampilkan Semua Bulan
              </button>
            )}
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2">
            {monthlyBreakdown.map((m) => {
              const isSelected = m.key !== '__none__' && filterMonth === m.key;
              return (
                <button
                  key={m.key}
                  type="button"
                  onClick={() => {
                    if (m.key === '__none__') return;
                    setFilterMonth((cur) => (cur === m.key ? '' : m.key));
                  }}
                  className={`p-3 border text-left transition-colors ${
                    m.key === '__none__' ? 'cursor-default' : 'cursor-pointer'
                  } ${
                    isSelected
                      ? 'border-[#0A0A0A] bg-[#0A0A0A] text-white'
                      : 'border-[#E5E5E5] bg-[#FAFAFA] hover:border-[#0A0A0A]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1 font-mono-tech text-[10px] uppercase opacity-75">
                    <span>{m.label}</span>
                    <span>{m.count} item</span>
                  </div>
                  <div className="font-mono-tech text-sm font-semibold mt-1">
                    {formatIDR(m.total)}
                  </div>
                  {m.unpaid > 0 && (
                    <div
                      className={`font-mono-tech text-[10px] mt-0.5 ${
                        isSelected ? 'text-amber-300' : 'text-amber-700'
                      }`}
                    >
                      Unpaid: {formatIDR(m.unpaid)}
                    </div>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Filters (Month & Status) */}
      <div className="bg-white border border-[#E5E5E5] p-3 flex flex-wrap items-center gap-2">
        <input
          type="month"
          value={filterMonth}
          onChange={(e) => setFilterMonth(e.target.value)}
          className="px-3 py-1.5 text-xs border border-[#E5E5E5] font-mono-tech bg-white"
        />
        <select
          value={filterStatus}
          onChange={(e) => setFilterStatus(e.target.value as 'all' | 'unpaid' | 'paid')}
          className="px-3 py-1.5 text-xs border border-[#E5E5E5] font-mono-tech uppercase bg-white"
        >
          <option value="all">Semua Status</option>
          <option value="unpaid">Unpaid</option>
          <option value="paid">Paid</option>
        </select>
        {(filterMonth || filterStatus !== 'all') && (
          <button
            onClick={() => {
              setFilterMonth('');
              setFilterStatus('all');
            }}
            className="px-2.5 py-1.5 text-xs font-mono-tech uppercase border border-[#E5E5E5] hover:border-[#0A0A0A] cursor-pointer"
          >
            Reset
          </button>
        )}
        <button
          type="button"
          onClick={() => setShowPastMonths((v) => !v)}
          className={`px-3 py-1.5 text-xs font-mono-tech uppercase border cursor-pointer ${
            showPastMonths
              ? 'border-[#0A0A0A] bg-[#0A0A0A] text-white'
              : 'border-[#E5E5E5] bg-white text-[#737373] hover:text-[#0A0A0A]'
          }`}
        >
          {showPastMonths
            ? 'Sembunyikan Bulan Lalu'
            : `Tampilkan Bulan Lalu${hiddenPastCount > 0 ? ` (${hiddenPastCount})` : ''}`}
        </button>
        <button
          type="button"
          onClick={() => setShowFullyPaidGroups((v) => !v)}
          className={`px-3 py-1.5 text-xs font-mono-tech uppercase border cursor-pointer ${
            showFullyPaidGroups
              ? 'border-[#0A0A0A] bg-[#0A0A0A] text-white'
              : 'border-[#E5E5E5] bg-white text-[#737373] hover:text-[#0A0A0A]'
          }`}
        >
          {showFullyPaidGroups
            ? 'Sembunyikan Grup Lunas'
            : `Tampilkan Grup Lunas${hiddenPaidGroupsCount > 0 ? ` (${hiddenPaidGroupsCount})` : ''}`}
        </button>
      </div>

      {filteredGroups.length === 0 ? (
        <div className="border border-dashed border-[#D4D4D4] bg-white p-8 text-center text-sm text-[#737373]">
          Tidak ada grup tagihan yang perlu ditampilkan.
        </div>
      ) : (
        <div className="space-y-4">
          {filteredGroups.map((group) => {
            const isExpanded = Boolean(expandedGroups[group.id]);
            const limit = groupLimits[group.id] ?? 10;
            const slicedItems = group.visibleItems.slice(0, limit);
            const remaining = group.visibleItems.length - slicedItems.length;

            return (
              <div key={group.id} className="bg-white border border-[#E5E5E5] p-4 sm:p-5 space-y-4">
                <div className="flex items-start justify-between gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      setExpandedGroups((p) => ({ ...p, [group.id]: !p[group.id] }))
                    }
                    className="flex items-start gap-2.5 text-left min-w-0 flex-1 cursor-pointer"
                  >
                    <span className="mt-1 text-[#737373] shrink-0">
                      {isExpanded ? (
                        <ChevronDown className="w-4 h-4" />
                      ) : (
                        <ChevronRight className="w-4 h-4" />
                      )}
                    </span>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2 font-mono-tech text-[10px] text-[#737373] uppercase">
                        <span className="inline-flex items-center gap-1">
                          <Receipt className="w-3 h-3" />
                          <span>{group.visibleItems.length} ITEM</span>
                        </span>
                        <span>•</span>
                        <span className="text-amber-700">UNPAID: {formatIDR(group.gUnpaid)}</span>
                        <span>•</span>
                        <span>TOTAL: {formatIDR(group.gTotal)}</span>
                      </div>
                      <h3 className="text-base font-medium mt-0.5">{group.title}</h3>
                    </div>
                  </button>

                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => openAddItemsModal(group)}
                      title="Tambah Tagihan ke Grup Ini"
                      className="px-2.5 py-1.5 text-[11px] font-mono-tech uppercase border border-[#E5E5E5] hover:border-[#0A0A0A] flex items-center gap-1 cursor-pointer"
                    >
                      <Plus className="w-3 h-3" />
                      <span>Tambah</span>
                    </button>
                    <button
                      onClick={() => {
                        if (confirm(`Hapus permanen grup tagihan "${group.title}"?`)) {
                          onDeleteBillGroup(group.id);
                        }
                      }}
                      className="p-2 text-[#737373] hover:text-red-600 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {isExpanded && (
                  <div className="pt-3 border-t border-[#E5E5E5] space-y-3">
                    {group.visibleItems.length === 0 ? (
                      <p className="text-xs text-[#737373] py-2">
                        Tidak ada item yang cocok dengan filter.
                      </p>
                    ) : (
                      <div className="divide-y divide-[#F0F0F0]">
                        {slicedItems.map((item) => {
                          const isPaid = item.status === 'paid';
                          return (
                            <div
                              key={item.id}
                              className="py-2.5 flex items-start justify-between gap-2 text-sm"
                            >
                              <div className="flex items-start gap-2.5 min-w-0">
                                {selectionMode ? (
                                  <input
                                    type="checkbox"
                                    checked={Boolean(selectedMap[makeKey(group.id, item.id)])}
                                    onChange={(e) =>
                                      setSelectedMap((p) => ({
                                        ...p,
                                        [makeKey(group.id, item.id)]: e.target.checked,
                                      }))
                                    }
                                    className="mt-1 w-4 h-4 accent-[#0A0A0A] shrink-0 cursor-pointer"
                                  />
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      if (isPaid) {
                                        if (
                                          confirm(
                                            `Tandai tagihan "${item.title}" sebagai Unpaid? Transaksi OUT yang terhubung akan otomatis terhapus.`
                                          )
                                        ) {
                                          onUnpayBillItems([
                                            { billGroupId: group.id, billItemId: item.id },
                                          ]);
                                        }
                                      } else {
                                        openPayModal([{ billGroupId: group.id, billItemId: item.id }]);
                                      }
                                    }}
                                    title={
                                      isPaid
                                        ? 'Tandai Unpaid (hapus transaksi terhubung)'
                                        : 'Bayar & Tandai Paid (buat transaksi OUT)'
                                    }
                                    className="mt-0.5 text-[#0A0A0A] hover:opacity-70 shrink-0 cursor-pointer"
                                  >
                                    {isPaid ? (
                                      <CheckCircle2 className="w-4 h-4 text-emerald-700" />
                                    ) : (
                                      <Circle className="w-4 h-4 text-[#A3A3A3]" />
                                    )}
                                  </button>
                                )}

                                <div className="min-w-0">
                                  <div className="flex flex-wrap items-center gap-1.5">
                                    <span
                                      className={`font-medium break-words ${
                                        isPaid ? 'line-through text-[#737373]' : ''
                                      }`}
                                    >
                                      {item.title}
                                    </span>
                                    <span
                                      className={`font-mono-tech text-[10px] px-1.5 py-0.5 uppercase border ${
                                        isPaid
                                          ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                                          : 'bg-amber-50 text-amber-800 border-amber-200'
                                      }`}
                                    >
                                      {isPaid ? 'PAID' : 'UNPAID'}
                                    </span>
                                    <span className="font-mono-tech text-[10px] px-1.5 py-0.5 border border-[#E5E5E5] bg-[#FAFAFA] text-[#525252]">
                                      {item.month ? formatMonthLabel(item.month) : 'Tanpa Bulan'}
                                    </span>
                                  </div>

                                  <div className="font-mono-tech text-[10px] text-[#737373] flex flex-wrap items-center gap-2 mt-0.5">
                                    <span className="inline-flex items-center gap-1">
                                      <Calendar className="w-3 h-3" />
                                      TEMPO TGL {item.dueDay}
                                    </span>
                                    {item.paidAt && <span>• PAID: {item.paidAt}</span>}
                                    {item.notes && <span>• {item.notes}</span>}
                                  </div>
                                </div>
                              </div>

                              <div className="flex flex-col items-end gap-1 shrink-0">
                                <div className="font-mono-tech text-sm">
                                  {formatIDR(item.amount)}
                                </div>
                                <div className="flex items-center gap-1">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setEditingItem({ billGroupId: group.id, item });
                                      setEditTitle(item.title);
                                      setEditAmount(String(item.amount));
                                      setEditDueDay(String(item.dueDay));
                                      setEditMonth(item.month ?? '');
                                      setEditNotes(item.notes ?? '');
                                    }}
                                    title="Edit Tagihan"
                                    className="p-1 text-[#737373] hover:text-[#0A0A0A] hover:bg-neutral-100 cursor-pointer"
                                  >
                                    <Pencil className="w-3.5 h-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      if (
                                        confirm(
                                          `Hapus permanen tagihan "${item.title}"?${isPaid ? ' Transaksi OUT yang terhubung juga akan dihapus.' : ''}`
                                        )
                                      ) {
                                        onDeleteBillItem(group.id, item.id);
                                      }
                                    }}
                                    title="Hapus Tagihan"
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

                    {remaining > 0 && (
                      <div className="flex items-center justify-between pt-2 font-mono-tech text-xs text-[#737373]">
                        <span>
                          Menampilkan {slicedItems.length} dari {group.visibleItems.length} item
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            setGroupLimits((p) => ({
                              ...p,
                              [group.id]: (p[group.id] ?? 10) + 10,
                            }))
                          }
                          className="px-3 py-1.5 border border-[#0A0A0A] bg-white text-[#0A0A0A] hover:bg-[#0A0A0A] hover:text-white uppercase cursor-pointer"
                        >
                          Load More (+{Math.min(10, remaining)})
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Edit Bill Item Modal */}
      {editingItem && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="bg-white border-t sm:border border-[#0A0A0A] w-full sm:max-w-md">
            <div className="flex items-center justify-between px-5 py-4 border-b border-[#E5E5E5]">
              <h3 className="text-base font-medium">Edit Tagihan</h3>
              <button
                type="button"
                onClick={() => setEditingItem(null)}
                className="p-2 hover:bg-neutral-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!editTitle.trim() || !Number(editAmount)) return;
                onUpdateBillItem(editingItem.billGroupId, editingItem.item.id, {
                  title: editTitle.trim(),
                  amount: Number(editAmount),
                  dueDay: Math.min(31, Math.max(1, Number(editDueDay) || 1)),
                  month: editMonth.trim() || null,
                  notes: editNotes.trim() || null,
                });
                setEditingItem(null);
              }}
              className="p-5 space-y-3"
            >
              <div>
                <label className="block font-mono-tech text-[10px] uppercase text-[#737373] mb-1">
                  Nama Tagihan
                </label>
                <input
                  required
                  value={editTitle}
                  onChange={(e) => setEditTitle(e.target.value)}
                  className="w-full px-3.5 py-2 text-sm border border-[#E5E5E5]"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-mono-tech text-[10px] uppercase text-[#737373] mb-1">
                    Nominal (Rp)
                  </label>
                  <input
                    required
                    type="number"
                    value={editAmount}
                    onChange={(e) => setEditAmount(e.target.value)}
                    className="w-full px-3.5 py-2 text-sm border border-[#E5E5E5] font-mono-tech"
                  />
                </div>
                <div>
                  <label className="block font-mono-tech text-[10px] uppercase text-[#737373] mb-1">
                    Tempo (Tgl)
                  </label>
                  <input
                    required
                    type="number"
                    min={1}
                    max={31}
                    value={editDueDay}
                    onChange={(e) => setEditDueDay(e.target.value)}
                    className="w-full px-3.5 py-2 text-sm border border-[#E5E5E5] font-mono-tech"
                  />
                </div>
              </div>
              <div>
                <label className="block font-mono-tech text-[10px] uppercase text-[#737373] mb-1">
                  Bulan Tagihan
                </label>
                <input
                  type="month"
                  value={editMonth}
                  onChange={(e) => setEditMonth(e.target.value)}
                  className="w-full px-3.5 py-2 text-sm border border-[#E5E5E5] font-mono-tech"
                />
              </div>
              <div>
                <label className="block font-mono-tech text-[10px] uppercase text-[#737373] mb-1">
                  Catatan (Opsional)
                </label>
                <input
                  value={editNotes}
                  onChange={(e) => setEditNotes(e.target.value)}
                  className="w-full px-3.5 py-2 text-sm border border-[#E5E5E5]"
                />
              </div>
              <button
                type="submit"
                className="w-full py-3 bg-[#0A0A0A] text-white text-sm font-medium hover:bg-neutral-800 cursor-pointer"
              >
                Simpan Perubahan
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Pay Bill Modal (Choose Account -> Create Linked OUT Mark-as-Done Transactions) */}
      {pendingPayTargets && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="bg-white border-t sm:border border-[#0A0A0A] w-full sm:max-w-md max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between px-5 py-4 border-b border-[#E5E5E5]">
              <h3 className="text-base font-medium">Bayar & Tandai Paid</h3>
              <button
                type="button"
                onClick={() => setPendingPayTargets(null)}
                className="p-2 hover:bg-neutral-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-4">
              <div>
                <label className="block font-mono-tech text-[10px] uppercase text-[#737373] mb-1">
                  Pilih Rekening Sumber (OUT Bulan Ini)
                </label>
                <SearchableSelect
                  value={payAccountId}
                  onChange={setPayAccountId}
                  placeholder="Cari atau pilih rekening..."
                  options={activeAccounts.map((a) => ({
                    value: a.id,
                    label: `${a.name} (${a.bank})`,
                    color: a.accentColor,
                  }))}
                />
              </div>

              <div className="border border-[#E5E5E5] bg-[#FAFAFA] p-3 space-y-1.5 max-h-48 overflow-y-auto">
                <div className="font-mono-tech text-[10px] uppercase text-[#737373]">
                  TAGIHAN YANG AKAN DIBAYAR ({pendingPayDetails.length})
                </div>
                {pendingPayDetails.map((d) => (
                  <div
                    key={makeKey(d.billGroupId, d.billItemId)}
                    className="flex items-center justify-between gap-2 text-xs py-1 border-b border-[#E5E5E5] last:border-b-0"
                  >
                    <span className="font-medium truncate">{d.title}</span>
                    <span className="font-mono-tech shrink-0">{formatIDR(d.amount)}</span>
                  </div>
                ))}
                <div className="flex items-center justify-between pt-1.5 font-mono-tech text-xs font-semibold">
                  <span>TOTAL</span>
                  <span>
                    {formatIDR(pendingPayDetails.reduce((s, d) => s + d.amount, 0))}
                  </span>
                </div>
              </div>

              <button
                type="button"
                disabled={!payAccountId}
                onClick={() => {
                  onPayBillItems(pendingPayTargets, payAccountId);
                  setPendingPayTargets(null);
                  setSelectionMode(false);
                  setSelectedMap({});
                }}
                className="w-full py-3 bg-[#0A0A0A] text-white text-sm font-medium hover:bg-neutral-800 disabled:opacity-40 cursor-pointer"
              >
                Apply & Buat Transaksi OUT (Done)
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Create Bill Group Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="bg-white border-t sm:border border-[#0A0A0A] w-full sm:max-w-xl max-h-[92vh] overflow-y-auto">
            <div className="flex items-center justify-between px-5 py-4 border-b border-[#E5E5E5]">
              <div>
                <h3 className="text-base font-medium">Buat Judul & List Tagihan</h3>
              </div>
              <button onClick={() => setModalOpen(false)} className="p-2 hover:bg-neutral-100 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="p-5 space-y-4">
              <div>
                <label className="block font-mono-tech text-[10px] uppercase text-[#737373] mb-1">
                  Judul Tagihan
                </label>
                <input
                  required
                  value={groupTitle}
                  onChange={(e) => setGroupTitle(e.target.value)}
                  placeholder="mis. Tagihan Bulanan Rumah, Kredivo"
                  className="w-full px-3.5 py-2.5 text-sm border border-[#E5E5E5] focus:border-[#0A0A0A] focus:outline-none"
                />
              </div>

              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <label className="font-mono-tech text-[10px] uppercase text-[#737373]">
                    List Tagihan
                  </label>
                  <button
                    type="button"
                    onClick={addRow}
                    className="font-mono-tech text-[10px] uppercase px-2 py-1 border border-[#0A0A0A] hover:bg-[#0A0A0A] hover:text-white cursor-pointer"
                  >
                    + Tambah Baris
                  </button>
                </div>

                {items.map((row, idx) => (
                  <div key={idx} className="p-3 border border-[#E5E5E5] bg-[#FAFAFA] space-y-2">
                    <div className="grid grid-cols-12 gap-2 items-center">
                      <input
                        required
                        value={row.title}
                        onChange={(e) =>
                          setItems((prev) =>
                            prev.map((it, i) => (i === idx ? { ...it, title: e.target.value } : it))
                          )
                        }
                        placeholder="Nama tagihan"
                        className="col-span-5 px-2.5 py-2 text-sm border border-[#E5E5E5] bg-white"
                      />
                      <input
                        required
                        type="number"
                        value={row.amount}
                        onChange={(e) =>
                          setItems((prev) =>
                            prev.map((it, i) => (i === idx ? { ...it, amount: e.target.value } : it))
                          )
                        }
                        placeholder="Nominal"
                        className="col-span-4 px-2.5 py-2 text-sm border border-[#E5E5E5] bg-white font-mono-tech"
                      />
                      <input
                        type="number"
                        min={1}
                        max={31}
                        value={row.dueDay}
                        onChange={(e) =>
                          setItems((prev) =>
                            prev.map((it, i) => (i === idx ? { ...it, dueDay: e.target.value } : it))
                          )
                        }
                        placeholder="Tgl"
                        className="col-span-2 px-2 py-2 text-sm border border-[#E5E5E5] bg-white font-mono-tech"
                      />
                      <button
                        type="button"
                        onClick={() => removeRow(idx)}
                        disabled={items.length === 1}
                        className="col-span-1 p-1.5 text-[#737373] hover:text-red-600 disabled:opacity-30 cursor-pointer"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                    <div className="grid grid-cols-12 gap-2">
                      <input
                        type="month"
                        value={row.month}
                        onChange={(e) =>
                          setItems((prev) =>
                            prev.map((it, i) => (i === idx ? { ...it, month: e.target.value } : it))
                          )
                        }
                        className="col-span-4 px-2 py-1.5 text-xs border border-[#E5E5E5] bg-white font-mono-tech"
                      />
                      <select
                        value={row.status}
                        onChange={(e) =>
                          setItems((prev) =>
                            prev.map((it, i) =>
                              i === idx
                                ? { ...it, status: e.target.value as 'unpaid' | 'paid' }
                                : it
                            )
                          )
                        }
                        className="col-span-3 px-2 py-1.5 text-xs border border-[#E5E5E5] bg-white font-mono-tech uppercase"
                      >
                        <option value="unpaid">Unpaid</option>
                        <option value="paid">Paid</option>
                      </select>
                      <input
                        value={row.notes}
                        onChange={(e) =>
                          setItems((prev) =>
                            prev.map((it, i) => (i === idx ? { ...it, notes: e.target.value } : it))
                          )
                        }
                        placeholder="Catatan (opsional)"
                        className="col-span-5 px-2.5 py-1.5 text-xs border border-[#E5E5E5] bg-white"
                      />
                    </div>
                  </div>
                ))}
              </div>

              <button
                type="submit"
                className="w-full py-3 bg-[#0A0A0A] text-white text-sm font-medium hover:bg-neutral-800 cursor-pointer"
              >
                Simpan Grup Tagihan
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Add Item(s) to Existing Bill Group Modal */}
      {addingToGroup && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="bg-white border-t sm:border border-[#0A0A0A] w-full sm:max-w-xl max-h-[92vh] overflow-y-auto">
            <div className="flex items-center justify-between px-5 py-4 border-b border-[#E5E5E5]">
              <div>
                <h3 className="text-base font-medium">Tambah Tagihan</h3>
                <p className="text-xs text-[#737373] mt-0.5">
                  Grup: <strong>{addingToGroup.title}</strong>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setAddingToGroup(null)}
                className="p-2 hover:bg-neutral-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleAddExtraItemsSubmit} className="p-5 space-y-4">
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <label className="font-mono-tech text-[10px] uppercase text-[#737373]">
                    Tagihan Baru
                  </label>
                  <button
                    type="button"
                    onClick={() =>
                      setExtraItems((prev) => [
                        ...prev,
                        {
                          title: '',
                          amount: '',
                          dueDay: '15',
                          month: currentMonthISO(),
                          status: 'unpaid',
                          notes: '',
                        },
                      ])
                    }
                    className="font-mono-tech text-[10px] uppercase px-2 py-1 border border-[#0A0A0A] hover:bg-[#0A0A0A] hover:text-white cursor-pointer"
                  >
                    + Tambah Baris
                  </button>
                </div>

                {extraItems.map((row, idx) => (
                  <div key={idx} className="p-3 border border-[#E5E5E5] bg-[#FAFAFA] space-y-2">
                    <div className="grid grid-cols-12 gap-2 items-center">
                      <input
                        required
                        value={row.title}
                        onChange={(e) =>
                          setExtraItems((prev) =>
                            prev.map((it, i) => (i === idx ? { ...it, title: e.target.value } : it))
                          )
                        }
                        placeholder="Nama tagihan"
                        className="col-span-5 px-2.5 py-2 text-sm border border-[#E5E5E5] bg-white"
                      />
                      <input
                        required
                        type="number"
                        value={row.amount}
                        onChange={(e) =>
                          setExtraItems((prev) =>
                            prev.map((it, i) => (i === idx ? { ...it, amount: e.target.value } : it))
                          )
                        }
                        placeholder="Nominal"
                        className="col-span-4 px-2.5 py-2 text-sm border border-[#E5E5E5] bg-white font-mono-tech"
                      />
                      <input
                        required
                        type="number"
                        min={1}
                        max={28}
                        value={row.dueDay}
                        onChange={(e) =>
                          setExtraItems((prev) =>
                            prev.map((it, i) => (i === idx ? { ...it, dueDay: e.target.value } : it))
                          )
                        }
                        placeholder="Tgl"
                        title="Tanggal jatuh tempo"
                        className="col-span-2 px-2 py-2 text-sm border border-[#E5E5E5] bg-white font-mono-tech text-center"
                      />
                      {extraItems.length > 1 && (
                        <button
                          type="button"
                          onClick={() =>
                            setExtraItems((prev) => prev.filter((_, i) => i !== idx))
                          }
                          className="col-span-1 text-[#737373] hover:text-red-600 cursor-pointer flex justify-center"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                    <div className="grid grid-cols-12 gap-2 items-center">
                      <input
                        type="month"
                        value={row.month}
                        onChange={(e) =>
                          setExtraItems((prev) =>
                            prev.map((it, i) => (i === idx ? { ...it, month: e.target.value } : it))
                          )
                        }
                        className="col-span-4 px-2 py-1.5 text-xs border border-[#E5E5E5] bg-white font-mono-tech"
                      />
                      <select
                        value={row.status}
                        onChange={(e) =>
                          setExtraItems((prev) =>
                            prev.map((it, i) =>
                              i === idx
                                ? { ...it, status: e.target.value as 'unpaid' | 'paid' }
                                : it
                            )
                          )
                        }
                        className="col-span-3 px-2 py-1.5 text-xs border border-[#E5E5E5] bg-white font-mono-tech uppercase"
                      >
                        <option value="unpaid">Unpaid</option>
                        <option value="paid">Paid</option>
                      </select>
                      <input
                        value={row.notes}
                        onChange={(e) =>
                          setExtraItems((prev) =>
                            prev.map((it, i) => (i === idx ? { ...it, notes: e.target.value } : it))
                          )
                        }
                        placeholder="Catatan (opsional)"
                        className="col-span-5 px-2.5 py-1.5 text-xs border border-[#E5E5E5] bg-white"
                      />
                    </div>
                  </div>
                ))}
              </div>

              <button
                type="submit"
                className="w-full py-3 bg-[#0A0A0A] text-white text-sm font-medium hover:bg-neutral-800 cursor-pointer"
              >
                Tambahkan ke Grup
              </button>
            </form>
          </div>
        </div>
      )}
    </section>
  );
};
