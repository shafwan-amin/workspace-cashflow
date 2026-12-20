import React, { useState } from 'react';
import { Plus, Trash2, Receipt, Calendar, X } from 'lucide-react';
import { BillGroup, BillItem } from '../types';
import { formatIDR, uid } from '../utils/format';

interface Props {
  billGroups: BillGroup[];
  onAddBillGroup: (title: string, items: BillItem[]) => void;
  onDeleteBillGroup: (id: string) => void;
}

export const BillsPanel: React.FC<Props> = ({
  billGroups,
  onAddBillGroup,
  onDeleteBillGroup,
}) => {
  const [modalOpen, setModalOpen] = useState(false);
  const [groupTitle, setGroupTitle] = useState('');
  const [items, setItems] = useState<Array<{ title: string; amount: string; dueDay: string }>>([
    { title: '', amount: '', dueDay: '15' },
  ]);

  const addRow = () => setItems((prev) => [...prev, { title: '', amount: '', dueDay: '20' }]);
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
      }));
    if (validItems.length === 0) return;
    onAddBillGroup(groupTitle.trim(), validItems);
    setGroupTitle('');
    setItems([{ title: '', amount: '', dueDay: '15' }]);
    setModalOpen(false);
  };

  return (
    <section className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <p className="font-mono-tech text-[10px] uppercase tracking-[0.2em] text-[#737373]">
            05 // RECURRING BILLS REGISTRY
          </p>
          <h2 className="text-lg font-medium tracking-tight">Daftar Tagihan</h2>
          <p className="text-xs text-[#737373] mt-0.5">
            Saat membuat transaksi OUT jenis Tagihan, pilih grup ini untuk centang item yang mau dibayar.
          </p>
        </div>

        <button
          onClick={() => setModalOpen(true)}
          className="w-full sm:w-auto px-4 py-2.5 text-xs font-mono-tech uppercase bg-[#0A0A0A] text-white hover:bg-neutral-800 flex items-center justify-center gap-1.5 cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>Buat Grup Tagihan</span>
        </button>
      </div>

      {billGroups.length === 0 ? (
        <div className="border border-dashed border-[#D4D4D4] bg-white p-8 text-center text-sm text-[#737373]">
          Belum ada grup tagihan.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {billGroups.map((group) => {
            const total = group.items.reduce((s, i) => s + i.amount, 0);
            return (
              <div key={group.id} className="bg-white border border-[#E5E5E5] p-4 sm:p-5 space-y-4">
                <div className="flex items-start justify-between gap-2 pb-3 border-b border-[#E5E5E5]">
                  <div>
                    <div className="flex items-center gap-1.5 font-mono-tech text-[10px] text-[#737373] uppercase">
                      <Receipt className="w-3 h-3" />
                      <span>{group.items.length} ITEM TAGIHAN</span>
                    </div>
                    <h3 className="text-base font-medium mt-0.5">{group.title}</h3>
                  </div>
                  <button
                    onClick={() => {
                      if (confirm(`Hapus grup tagihan "${group.title}"?`)) {
                        onDeleteBillGroup(group.id);
                      }
                    }}
                    className="p-2 text-[#737373] hover:text-red-600 cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>

                <div className="divide-y divide-[#F0F0F0]">
                  {group.items.map((item) => (
                    <div key={item.id} className="py-2 flex items-center justify-between gap-2 text-sm">
                      <div className="min-w-0">
                        <div className="truncate font-medium">{item.title}</div>
                        <div className="font-mono-tech text-[10px] text-[#737373] flex items-center gap-1">
                          <Calendar className="w-3 h-3" />
                          <span>TEMPO TGL {item.dueDay}</span>
                        </div>
                      </div>
                      <div className="font-mono-tech text-sm shrink-0">
                        {formatIDR(item.amount)}
                      </div>
                    </div>
                  ))}
                </div>

                <div className="pt-3 border-t border-[#E5E5E5] flex items-center justify-between font-mono-tech text-xs">
                  <span className="text-[#737373] uppercase">TOTAL ESTIMASI</span>
                  <span className="font-semibold">{formatIDR(total)}</span>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Create Bill Group Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="bg-white border-t sm:border border-[#0A0A0A] w-full sm:max-w-lg max-h-[92vh] overflow-y-auto">
            <div className="flex items-center justify-between px-5 py-4 border-b border-[#E5E5E5]">
              <div>
                <p className="font-mono-tech text-[10px] uppercase tracking-widest text-[#737373]">
                  NEW BILL GROUP
                </p>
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
                  placeholder="mis. Tagihan Bulanan Rumah"
                  className="w-full px-3.5 py-2.5 text-sm border border-[#E5E5E5] focus:border-[#0A0A0A] focus:outline-none"
                />
              </div>

              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <label className="font-mono-tech text-[10px] uppercase text-[#737373]">
                    List Tagihan (Nama, Jumlah, Tanggal Tempo)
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
                  <div key={idx} className="grid grid-cols-12 gap-2 items-center">
                    <input
                      required
                      value={row.title}
                      onChange={(e) =>
                        setItems((prev) =>
                          prev.map((it, i) => (i === idx ? { ...it, title: e.target.value } : it))
                        )
                      }
                      placeholder="Nama tagihan"
                      className="col-span-5 px-2.5 py-2 text-sm border border-[#E5E5E5]"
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
                      className="col-span-4 px-2.5 py-2 text-sm border border-[#E5E5E5] font-mono-tech"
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
                      className="col-span-2 px-2 py-2 text-sm border border-[#E5E5E5] font-mono-tech"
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
    </section>
  );
};
