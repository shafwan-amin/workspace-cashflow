import React, { useState } from 'react';
import {
  Plus,
  Archive,
  Trash2,
  RotateCcw,
  CalendarClock,
  ArrowRightLeft,
  ChevronRight,
  Pencil,
  Search,
  X,
  RefreshCw,
  Wallet,
} from 'lucide-react';
import { Account, Pocket, Transaction } from '../types';
import {
  computeAccountBalance,
  computePocketBalance,
  formatIDR,
  MAIN_POCKET_ID,
} from '../utils/format';
import { BankIconPicker, BankLogo } from './BankIconPicker';
import { NominalInput } from './NominalInput';

interface Props {
  accounts: Account[];
  pockets: Pocket[];
  transactions: Transaction[];
  showArchived: boolean;
  onAddAccount: (data: {
    name: string;
    bank: string;
    initialBalance: number;
    accentColor: string;
    iconId?: string;
    adminFeeEnabled: boolean;
    adminFeeAmount: number;
    adminFeeDay: number;
  }) => void;
  onRenameAccount: (
    id: string,
    name: string,
    bank: string,
    initialBalance: number,
    iconId?: string
  ) => void;
  onArchiveAccount: (id: string, archived: boolean) => void;
  onDeleteAccount: (id: string) => void;
  onSelectAccount: (id: string) => void;
  onAddPocket: (accountId: string, name: string, color: string) => void;
  onDeletePocket: (pocketId: string) => void;
  onOpenMove: () => void;
  onRunAdminFees: () => void;
  syncing?: boolean;
  onSyncBalance?: (accountId?: string) => void;
}

const ACCENT_COLORS = ['#0A0A0A', '#2563EB', '#10B981', '#6366F1', '#D97706', '#E11D48'];

export const AccountsPanel: React.FC<Props> = ({
  accounts,
  pockets,
  transactions,
  showArchived,
  onAddAccount,
  onRenameAccount,
  onArchiveAccount,
  onDeleteAccount,
  onSelectAccount,
  onAddPocket,
  onDeletePocket,
  onOpenMove,
  onRunAdminFees,
  syncing = false,
  onSyncBalance,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [name, setName] = useState('');
  const [bank, setBank] = useState('');
  const [initialBalance, setInitialBalance] = useState('');
  const [accentColor, setAccentColor] = useState(ACCENT_COLORS[0]);
  const [iconId, setIconId] = useState('');
  const [adminFeeEnabled, setAdminFeeEnabled] = useState(false);
  const [adminFeeAmount, setAdminFeeAmount] = useState('15000');
  const [adminFeeDay, setAdminFeeDay] = useState('25');

  const [renamingAcc, setRenamingAcc] = useState<Account | null>(null);
  const [renameName, setRenameName] = useState('');
  const [renameBank, setRenameBank] = useState('');
  const [renameInitialBalance, setRenameInitialBalance] = useState('0');
  const [renameIconId, setRenameIconId] = useState('');

  // Pocket management modal per account
  const [pocketModalAcc, setPocketModalAcc] = useState<Account | null>(null);
  const [newPocketName, setNewPocketName] = useState('');
  const [newPocketColor, setNewPocketColor] = useState(ACCENT_COLORS[1]);

  const visibleAccounts = accounts.filter((a) => {
    if (a.archived !== showArchived) return false;
    const q = searchQuery.trim().toLowerCase();
    if (!q) return true;
    return a.name.toLowerCase().includes(q) || a.bank.toLowerCase().includes(q);
  });
  const hasAdminFeeAccounts = accounts.some((a) => !a.archived && a.adminFee.enabled);
  const activeCount = accounts.filter((a) => !a.archived).length;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    onAddAccount({
      name: name.trim(),
      bank: bank.trim() || 'Bank',
      initialBalance: Number(initialBalance) || 0,
      accentColor,
      iconId: iconId || undefined,
      adminFeeEnabled,
      adminFeeAmount: Number(adminFeeAmount) || 0,
      adminFeeDay: Math.min(28, Math.max(1, Number(adminFeeDay) || 1)),
    });
    setName('');
    setBank('');
    setInitialBalance('');
    setIconId('');
    setAdminFeeEnabled(false);
    setModalOpen(false);
  };

  const handleRenameSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!renamingAcc || !renameName.trim()) return;
    onRenameAccount(
      renamingAcc.id,
      renameName.trim(),
      renameBank.trim() || renamingAcc.bank,
      Number(renameInitialBalance) || 0,
      renameIconId || undefined
    );
    setRenamingAcc(null);
  };

  return (
    <section className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h2 className="text-lg font-medium tracking-tight">
            {showArchived ? 'Rekening Diarsipkan' : 'Daftar Rekening'}
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {!showArchived && onSyncBalance && (
            <button
              type="button"
              disabled={syncing}
              onClick={() => onSyncBalance()}
              title="Refresh / Sync Saldo Semua Rekening"
              className="flex-1 sm:flex-none px-3 py-2.5 text-xs font-mono-tech uppercase border border-[#E5E5E5] bg-white hover:border-[#0A0A0A] disabled:opacity-50 flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${syncing ? 'animate-spin' : ''}`} />
              <span>Sync Saldo</span>
            </button>
          )}
          {!showArchived && hasAdminFeeAccounts && (
            <button
              onClick={onRunAdminFees}
              className="flex-1 sm:flex-none px-3 py-2.5 text-xs font-mono-tech uppercase border border-[#E5E5E5] bg-white hover:border-[#0A0A0A] flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <CalendarClock className="w-3.5 h-3.5" />
              <span>Sync Admin Fee</span>
            </button>
          )}
          {!showArchived && activeCount >= 2 && (
            <button
              onClick={onOpenMove}
              className="flex-1 sm:flex-none px-3 py-2.5 text-xs font-mono-tech uppercase border border-[#0A0A0A] bg-white hover:bg-[#0A0A0A] hover:text-white transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <ArrowRightLeft className="w-3.5 h-3.5" />
              <span>Move</span>
            </button>
          )}
          {!showArchived && (
            <button
              onClick={() => setModalOpen(true)}
              className="w-full sm:w-auto px-4 py-2.5 text-xs font-mono-tech uppercase bg-[#0A0A0A] text-white hover:bg-neutral-800 flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Tambah Rekening</span>
            </button>
          )}
        </div>
      </div>

      {/* Search Rekening */}
      <div className="relative">
        <Search className="w-4 h-4 text-[#737373] absolute left-3.5 top-3" />
        <input
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="Cari nama rekening atau bank..."
          className="w-full pl-10 pr-4 py-2.5 text-sm border border-[#E5E5E5] bg-white focus:border-[#0A0A0A] focus:outline-none"
        />
      </div>

      {visibleAccounts.length === 0 ? (
        <div className="border border-dashed border-[#D4D4D4] bg-white p-8 text-center">
          <p className="text-sm text-[#737373]">
            {searchQuery
              ? 'Rekening tidak ditemukan.'
              : showArchived
                ? 'Tidak ada rekening yang diarsipkan.'
                : 'Belum ada rekening. Tambahkan rekening pertama Anda.'}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {visibleAccounts.map((acc) => {
            const balance = computeAccountBalance(acc, transactions);
            const accPockets = pockets.filter((p) => !p.archived && p.accountId === acc.id);
            const txCount = transactions.filter(
              (t) => t.accountId === acc.id && t.parentId === null && !t.archived
            ).length;

            return (
              <div
                key={acc.id}
                className="bg-white border border-[#E5E5E5] hover:border-[#0A0A0A] transition-colors p-4 sm:p-5 flex flex-col justify-between gap-4"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 mb-1">
                      <BankLogo iconId={acc.iconId} accentColor={acc.accentColor} size="md" />
                      <span className="font-mono-tech text-[10px] uppercase tracking-wider text-[#737373] truncate">
                        {acc.bank}
                      </span>
                    </div>
                    <h3 className="text-base font-medium truncate">{acc.name}</h3>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    {!acc.archived && onSyncBalance && (
                      <button
                        type="button"
                        disabled={syncing}
                        onClick={() => onSyncBalance(acc.id)}
                        title="Refresh / Sync Saldo Rekening Ini"
                        className="p-2 text-[#737373] hover:text-[#0A0A0A] hover:bg-neutral-100 disabled:opacity-50 cursor-pointer"
                      >
                        <RefreshCw className={`w-4 h-4 ${syncing ? 'animate-spin' : ''}`} />
                      </button>
                    )}
                    {!acc.archived && (
                      <button
                        onClick={() => {
                          const saldoAwalTx = transactions.find(
                            (t) =>
                              t.accountId === acc.id &&
                              t.parentId === null &&
                              !t.archived &&
                              t.title === 'Saldo Awal'
                          );
                          const currentInit =
                            acc.initialBalance +
                            (saldoAwalTx
                              ? saldoAwalTx.type === 'in'
                                ? saldoAwalTx.amount
                                : -saldoAwalTx.amount
                              : 0);
                          setRenamingAcc(acc);
                          setRenameName(acc.name);
                          setRenameBank(acc.bank);
                          setRenameInitialBalance(String(currentInit));
                          setRenameIconId(acc.iconId ?? '');
                        }}
                        title="Edit Rekening & Saldo Awal"
                        className="p-2 text-[#737373] hover:text-[#0A0A0A] hover:bg-neutral-100 cursor-pointer"
                      >
                        <Pencil className="w-4 h-4" />
                      </button>
                    )}
                    <button
                      onClick={() => {
                        const actionLabel = acc.archived ? 'pulihkan (restore)' : 'arsipkan';
                        if (confirm(`Yakin ingin meng-${actionLabel} rekening "${acc.name}"?`)) {
                          onArchiveAccount(acc.id, !acc.archived);
                        }
                      }}
                      title={acc.archived ? 'Restore' : 'Archive'}
                      className="p-2 text-[#737373] hover:text-[#0A0A0A] hover:bg-neutral-100 cursor-pointer"
                    >
                      {acc.archived ? (
                        <RotateCcw className="w-4 h-4" />
                      ) : (
                        <Archive className="w-4 h-4" />
                      )}
                    </button>
                    <button
                      onClick={() => {
                        if (confirm(`Hapus permanen rekening "${acc.name}" beserta transaksinya?`)) {
                          onDeleteAccount(acc.id);
                        }
                      }}
                      title="Permanent Delete"
                      className="p-2 text-[#737373] hover:text-red-600 hover:bg-red-50 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                <div>
                  <div className="font-mono-tech text-xl sm:text-2xl font-semibold tracking-tight">
                    {formatIDR(balance)}
                  </div>
                  {acc.adminFee.enabled && (
                    <div className="mt-1.5 inline-flex items-center gap-1.5 font-mono-tech text-[10px] text-[#737373] bg-[#FAFAFA] border border-[#E5E5E5] px-2 py-0.5">
                      <CalendarClock className="w-3 h-3" />
                      <span>
                        AUTO ADMIN: {formatIDR(acc.adminFee.amount)} / TGL {acc.adminFee.dayOfMonth}
                      </span>
                    </div>
                  )}

                  {/* Pockets Breakdown inside Account Card */}
                  {!acc.archived && (
                    <div className="mt-3 pt-2.5 border-t border-[#F0F0F0] space-y-1.5">
                      <div className="flex items-center justify-between">
                        <span className="font-mono-tech text-[10px] uppercase text-[#737373] flex items-center gap-1">
                          <Wallet className="w-3 h-3" />
                          <span>Pockets ({accPockets.length + 1})</span>
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            setPocketModalAcc(acc);
                            setNewPocketName('');
                          }}
                          className="font-mono-tech text-[10px] uppercase px-2 py-0.5 border border-[#E5E5E5] hover:border-[#0A0A0A] cursor-pointer"
                        >
                          + Kelola Pocket
                        </button>
                      </div>
                      {accPockets.length > 0 && (
                        <div className="space-y-1 text-xs">
                          <div className="flex items-center justify-between text-[#525252]">
                            <span className="flex items-center gap-1.5 truncate">
                              <span
                                className="w-2 h-2 rounded-full shrink-0"
                                style={{ backgroundColor: acc.accentColor }}
                              />
                              <span className="truncate">Pocket Utama ({acc.name})</span>
                            </span>
                            <span className="font-mono-tech shrink-0">
                              {formatIDR(
                                computePocketBalance(MAIN_POCKET_ID, acc, transactions, accPockets)
                              )}
                            </span>
                          </div>
                          {accPockets.map((pk) => (
                            <div
                              key={pk.id}
                              className="flex items-center justify-between text-[#525252]"
                            >
                              <span className="flex items-center gap-1.5 truncate">
                                <span
                                  className="w-2 h-2 rounded-full shrink-0"
                                  style={{ backgroundColor: pk.color }}
                                />
                                <span className="truncate">{pk.name}</span>
                              </span>
                              <span className="font-mono-tech shrink-0">
                                {formatIDR(
                                  computePocketBalance(pk.id, acc, transactions, accPockets)
                                )}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>

                {!acc.archived && (
                  <button
                    onClick={() => onSelectAccount(acc.id)}
                    className="w-full pt-3 border-t border-[#E5E5E5] flex items-center justify-between text-xs font-mono-tech uppercase text-[#0A0A0A] hover:opacity-70 cursor-pointer"
                  >
                    <span>{txCount} TOP-LEVEL TRANSAKSI</span>
                    <span className="flex items-center gap-1">
                      BUKA CASHFLOW <ChevronRight className="w-3.5 h-3.5" />
                    </span>
                  </button>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Rename Account Modal */}
      {renamingAcc && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="bg-white border-t sm:border border-[#0A0A0A] w-full sm:max-w-md">
            <div className="flex items-center justify-between px-5 py-4 border-b border-[#E5E5E5]">
              <h3 className="text-base font-medium">Edit Rekening</h3>
              <button onClick={() => setRenamingAcc(null)} className="p-2 hover:bg-neutral-100 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleRenameSubmit} className="p-5 space-y-4">
              <div>
                <label className="block font-mono-tech text-[10px] uppercase text-[#737373] mb-1">
                  Nama Rekening
                </label>
                <input
                  required
                  value={renameName}
                  onChange={(e) => setRenameName(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm border border-[#E5E5E5] focus:border-[#0A0A0A] focus:outline-none"
                />
              </div>
              <div>
                <label className="block font-mono-tech text-[10px] uppercase text-[#737373] mb-1">
                  Bank / Institusi
                </label>
                <input
                  value={renameBank}
                  onChange={(e) => setRenameBank(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm border border-[#E5E5E5] focus:border-[#0A0A0A] focus:outline-none"
                />
              </div>
              <div>
                <label className="block font-mono-tech text-[10px] uppercase text-[#737373] mb-1">
                  Saldo Awal (Rp) — Transaksi Pertama
                </label>
                <NominalInput
                  allowNegative
                  value={renameInitialBalance}
                  onChange={setRenameInitialBalance}
                  className="w-full px-3.5 py-2.5 text-sm border border-[#E5E5E5] font-mono-tech focus:border-[#0A0A0A] focus:outline-none"
                />
              </div>
              <BankIconPicker value={renameIconId} onChange={setRenameIconId} />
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

      {/* Add Account Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="bg-white border-t sm:border border-[#0A0A0A] w-full sm:max-w-md max-h-[92vh] overflow-y-auto">
            <div className="flex items-center justify-between px-5 py-4 border-b border-[#E5E5E5]">
              <div>
                <p className="font-mono-tech text-[10px] uppercase tracking-widest text-[#737373]">
                  NEW ACCOUNT
                </p>
                <h3 className="text-base font-medium">Tambah Rekening</h3>
              </div>
              <button onClick={() => setModalOpen(false)} className="p-2 hover:bg-neutral-100 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="p-5 space-y-4">
              <div>
                <label className="block font-mono-tech text-[10px] uppercase text-[#737373] mb-1">
                  Nama Rekening
                </label>
                <input
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="mis. BCA Utama, Jago Tabungan"
                  className="w-full px-3.5 py-2.5 text-sm border border-[#E5E5E5] focus:border-[#0A0A0A] focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-mono-tech text-[10px] uppercase text-[#737373] mb-1">
                    Bank / Institusi
                  </label>
                  <input
                    value={bank}
                    onChange={(e) => setBank(e.target.value)}
                    placeholder="mis. BCA, Mandiri"
                    className="w-full px-3.5 py-2.5 text-sm border border-[#E5E5E5] focus:border-[#0A0A0A] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block font-mono-tech text-[10px] uppercase text-[#737373] mb-1">
                    Saldo Awal (Rp)
                  </label>
                  <NominalInput
                    allowNegative
                    value={initialBalance}
                    onChange={setInitialBalance}
                    placeholder="0"
                    className="w-full px-3.5 py-2.5 text-sm border border-[#E5E5E5] focus:border-[#0A0A0A] focus:outline-none font-mono-tech"
                  />
                </div>
              </div>

              <div>
                <label className="block font-mono-tech text-[10px] uppercase text-[#737373] mb-1.5">
                  Warna Aksen Chart
                </label>
                <div className="flex items-center gap-2">
                  {ACCENT_COLORS.map((c) => (
                    <button
                      type="button"
                      key={c}
                      onClick={() => setAccentColor(c)}
                      className={`w-8 h-8 border-2 cursor-pointer ${
                        accentColor === c ? 'border-[#0A0A0A] scale-105' : 'border-transparent'
                      }`}
                      style={{ backgroundColor: c }}
                    />
                  ))}
                </div>
              </div>

              <BankIconPicker value={iconId} onChange={setIconId} />

              {/* Admin Fee Section */}
              <div className="p-3.5 border border-[#E5E5E5] bg-[#FAFAFA] space-y-3">
                <label className="flex items-center justify-between cursor-pointer">
                  <div>
                    <span className="text-sm font-medium block">Biaya Admin Otomatis</span>
                    <span className="text-xs text-[#737373]">
                      Otomatis buat transaksi OUT setiap tanggal tertentu
                    </span>
                  </div>
                  <input
                    type="checkbox"
                    checked={adminFeeEnabled}
                    onChange={(e) => setAdminFeeEnabled(e.target.checked)}
                    className="w-4 h-4 accent-[#0A0A0A]"
                  />
                </label>

                {adminFeeEnabled && (
                  <div className="grid grid-cols-2 gap-3 pt-2 border-t border-[#E5E5E5]">
                    <div>
                      <label className="block font-mono-tech text-[10px] uppercase text-[#737373] mb-1">
                        Nominal (Rp)
                      </label>
                      <NominalInput
                        value={adminFeeAmount}
                        onChange={setAdminFeeAmount}
                        className="w-full px-3 py-2 text-sm border border-[#E5E5E5] bg-white font-mono-tech"
                      />
                    </div>
                    <div>
                      <label className="block font-mono-tech text-[10px] uppercase text-[#737373] mb-1">
                        Tanggal (1-28)
                      </label>
                      <input
                        type="number"
                        min={1}
                        max={28}
                        value={adminFeeDay}
                        onChange={(e) => setAdminFeeDay(e.target.value)}
                        className="w-full px-3 py-2 text-sm border border-[#E5E5E5] bg-white font-mono-tech"
                      />
                    </div>
                  </div>
                )}
              </div>

              <button
                type="submit"
                className="w-full py-3 bg-[#0A0A0A] text-white text-sm font-medium hover:bg-neutral-800 cursor-pointer"
              >
                Simpan Rekening
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Manage Pockets Modal */}
      {pocketModalAcc && (() => {
        const modalAccPockets = pockets.filter(
          (p) => !p.archived && p.accountId === pocketModalAcc.id
        );
        return (
          <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-0 sm:p-4">
            <div className="bg-white border-t sm:border border-[#0A0A0A] w-full sm:max-w-md max-h-[90vh] overflow-y-auto">
              <div className="flex items-center justify-between px-5 py-4 border-b border-[#E5E5E5]">
                <div>
                  <p className="font-mono-tech text-[10px] uppercase tracking-widest text-[#737373]">
                    POCKETS // {pocketModalAcc.name}
                  </p>
                  <h3 className="text-base font-medium">Kelola Pocket Rekening</h3>
                </div>
                <button
                  type="button"
                  onClick={() => setPocketModalAcc(null)}
                  className="p-2 hover:bg-neutral-100 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="p-5 space-y-4">
                <div className="border border-[#E5E5E5] divide-y divide-[#F0F0F0]">
                  <div className="px-3 py-2.5 flex items-center justify-between text-xs bg-[#FAFAFA]">
                    <span className="font-medium">Pocket Utama ({pocketModalAcc.name})</span>
                    <span className="font-mono-tech">
                      {formatIDR(
                        computePocketBalance(
                          MAIN_POCKET_ID,
                          pocketModalAcc,
                          transactions,
                          modalAccPockets
                        )
                      )}
                    </span>
                  </div>
                  {modalAccPockets.map((pk) => (
                    <div
                      key={pk.id}
                      className="px-3 py-2.5 flex items-center justify-between gap-2 text-xs"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className="w-2.5 h-2.5 rounded-full shrink-0"
                          style={{ backgroundColor: pk.color }}
                        />
                        <span className="font-medium truncate">{pk.name}</span>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <span className="font-mono-tech">
                          {formatIDR(
                            computePocketBalance(
                              pk.id,
                              pocketModalAcc,
                              transactions,
                              modalAccPockets
                            )
                          )}
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            if (confirm(`Hapus pocket "${pk.name}"?`)) {
                              onDeletePocket(pk.id);
                            }
                          }}
                          className="p-1 text-[#737373] hover:text-red-600 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>

                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (!newPocketName.trim()) return;
                    onAddPocket(pocketModalAcc.id, newPocketName.trim(), newPocketColor);
                    setNewPocketName('');
                  }}
                  className="space-y-3 pt-2 border-t border-[#E5E5E5]"
                >
                  <div>
                    <label className="block font-mono-tech text-[10px] uppercase text-[#737373] mb-1">
                      Nama Pocket Baru
                    </label>
                    <input
                      required
                      value={newPocketName}
                      onChange={(e) => setNewPocketName(e.target.value)}
                      placeholder="mis. Dana Darurat, Belanja Harian, Liburan"
                      className="w-full px-3 py-2 text-sm border border-[#E5E5E5]"
                    />
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      {ACCENT_COLORS.map((c) => (
                        <button
                          type="button"
                          key={c}
                          onClick={() => setNewPocketColor(c)}
                          className={`w-6 h-6 border-2 cursor-pointer ${
                            newPocketColor === c ? 'border-[#0A0A0A] scale-105' : 'border-transparent'
                          }`}
                          style={{ backgroundColor: c }}
                        />
                      ))}
                    </div>
                    <button
                      type="submit"
                      className="px-4 py-2 bg-[#0A0A0A] text-white text-xs font-mono-tech uppercase hover:bg-neutral-800 cursor-pointer"
                    >
                      + Tambah Pocket
                    </button>
                  </div>
                </form>
              </div>
            </div>
          </div>
        );
      })()}
    </section>
  );
};
