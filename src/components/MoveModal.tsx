import React, { useState } from 'react';
import { X, ArrowRightLeft } from 'lucide-react';
import { Account } from '../types';
import { todayISO } from '../utils/format';

interface Props {
  open: boolean;
  onClose: () => void;
  accounts: Account[];
  onMove: (data: {
    fromAccountId: string;
    toAccountId: string;
    amount: number;
    title: string;
    date: string;
  }) => void;
}

export const MoveModal: React.FC<Props> = ({ open, onClose, accounts, onMove }) => {
  const activeAccounts = accounts.filter((a) => !a.archived);
  const [fromId, setFromId] = useState(activeAccounts[0]?.id ?? '');
  const [toId, setToId] = useState(activeAccounts[1]?.id ?? '');
  const [amount, setAmount] = useState('');
  const [title, setTitle] = useState('Transfer Antar Rekening');
  const [date, setDate] = useState(todayISO());
  const [error, setError] = useState('');

  if (!open) return null;

  const effectiveFrom = fromId || activeAccounts[0]?.id || '';
  const effectiveTo = toId || activeAccounts[1]?.id || '';

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!effectiveFrom || !effectiveTo || effectiveFrom === effectiveTo) {
      setError('Pilih rekening sumber dan target yang berbeda.');
      return;
    }
    const amt = Number(amount);
    if (!amt || amt <= 0) {
      setError('Masukkan nominal transfer yang valid.');
      return;
    }
    onMove({
      fromAccountId: effectiveFrom,
      toAccountId: effectiveTo,
      amount: amt,
      title: title.trim() || 'Transfer Antar Rekening',
      date,
    });
    setAmount('');
    setError('');
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div className="bg-white border-t sm:border border-[#0A0A0A] w-full sm:max-w-md">
        <div className="flex items-center justify-between px-5 py-4 border-b border-[#E5E5E5]">
          <div>
            <p className="font-mono-tech text-[10px] uppercase tracking-widest text-[#737373]">
              INTERNAL TRANSFER
            </p>
            <h3 className="text-base font-medium flex items-center gap-2">
              <ArrowRightLeft className="w-4 h-4" />
              <span>Move Antar Rekening</span>
            </h3>
          </div>
          <button onClick={onClose} className="p-2 hover:bg-neutral-100 cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          <p className="text-xs text-[#737373] bg-[#FAFAFA] border border-[#E5E5E5] p-3">
            Otomatis menghasilkan 2 transaksi: <strong>OUT</strong> pada rekening sumber dan{' '}
            <strong>IN</strong> pada rekening target.
          </p>

          <div>
            <label className="block font-mono-tech text-[10px] uppercase text-[#737373] mb-1">
              Dari Rekening (OUT)
            </label>
            <select
              value={effectiveFrom}
              onChange={(e) => {
                setFromId(e.target.value);
                setError('');
              }}
              className="w-full px-3.5 py-2.5 text-sm border border-[#E5E5E5] bg-white"
            >
              {activeAccounts.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name} ({a.bank})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block font-mono-tech text-[10px] uppercase text-[#737373] mb-1">
              Ke Rekening (IN)
            </label>
            <select
              value={effectiveTo}
              onChange={(e) => {
                setToId(e.target.value);
                setError('');
              }}
              className="w-full px-3.5 py-2.5 text-sm border border-[#E5E5E5] bg-white"
            >
              {activeAccounts.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name} ({a.bank})
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-mono-tech text-[10px] uppercase text-[#737373] mb-1">
                Nominal (Rp)
              </label>
              <input
                type="number"
                required
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="1000000"
                className="w-full px-3.5 py-2.5 text-sm border border-[#E5E5E5] font-mono-tech"
              />
            </div>
            <div>
              <label className="block font-mono-tech text-[10px] uppercase text-[#737373] mb-1">
                Tanggal
              </label>
              <input
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm border border-[#E5E5E5] font-mono-tech"
              />
            </div>
          </div>

          <div>
            <label className="block font-mono-tech text-[10px] uppercase text-[#737373] mb-1">
              Keterangan
            </label>
            <input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="w-full px-3.5 py-2.5 text-sm border border-[#E5E5E5]"
            />
          </div>

          {error && <p className="text-xs text-red-600">{error}</p>}

          <button
            type="submit"
            className="w-full py-3 bg-[#0A0A0A] text-white text-sm font-medium hover:bg-neutral-800 cursor-pointer"
          >
            Eksekusi Move (2 Transaksi)
          </button>
        </form>
      </div>
    </div>
  );
};
