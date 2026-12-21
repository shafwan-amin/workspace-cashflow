import React, { useState } from 'react';
import { Plus, Pencil, Trash2, Tag, X, Search } from 'lucide-react';
import { Category, Transaction, TransactionType } from '../types';
import { CategoryDistributionChart } from './CategoryDistributionChart';

interface Props {
  categories: Category[];
  transactions: Transaction[];
  onAddCategory: (name: string, type: TransactionType, color: string) => void;
  onUpdateCategory: (id: string, name: string, type: TransactionType, color: string) => void;
  onDeleteCategory: (id: string) => void;
}

const COLORS = ['#0A0A0A', '#10B981', '#2563EB', '#6366F1', '#D97706', '#E11D48', '#0D9488'];

export const CategoriesPanel: React.FC<Props> = ({
  categories,
  transactions,
  onAddCategory,
  onUpdateCategory,
  onDeleteCategory,
}) => {
  const [modalOpen, setModalOpen] = useState(false);
  const [editingCat, setEditingCat] = useState<Category | null>(null);
  const [name, setName] = useState('');
  const [type, setType] = useState<TransactionType>('out');
  const [color, setColor] = useState(COLORS[0]);
  const [searchQuery, setSearchQuery] = useState('');

  const openCreate = () => {
    setEditingCat(null);
    setName('');
    setType('out');
    setColor(COLORS[0]);
    setModalOpen(true);
  };

  const openEdit = (cat: Category) => {
    setEditingCat(cat);
    setName(cat.name);
    setType(cat.type);
    setColor(cat.color);
    setModalOpen(true);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    if (editingCat) {
      onUpdateCategory(editingCat.id, name.trim(), type, color);
    } else {
      onAddCategory(name.trim(), type, color);
    }
    setModalOpen(false);
  };

  const q = searchQuery.trim().toLowerCase();
  const inCats = categories.filter((c) => c.type === 'in' && (!q || c.name.toLowerCase().includes(q)));
  const outCats = categories.filter((c) => c.type === 'out' && (!q || c.name.toLowerCase().includes(q)));

  const renderGroup = (title: string, list: Category[]) => (
    <div className="bg-white border border-[#E5E5E5] p-4 sm:p-5 space-y-3">
      <div className="flex items-center justify-between pb-2 border-b border-[#E5E5E5]">
        <h3 className="text-sm font-medium flex items-center gap-2">
          <Tag className="w-3.5 h-3.5" />
          <span>{title}</span>
        </h3>
        <span className="font-mono-tech text-[10px] text-[#737373]">{list.length} KATEGORI</span>
      </div>

      {list.length === 0 ? (
        <p className="text-xs text-[#737373] py-2">Belum ada kategori.</p>
      ) : (
        <div className="divide-y divide-[#F0F0F0]">
          {list.map((cat) => (
            <div key={cat.id} className="py-2.5 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="w-3 h-3 shrink-0" style={{ backgroundColor: cat.color }} />
                <span className="text-sm font-medium truncate">{cat.name}</span>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                <button
                  onClick={() => openEdit(cat)}
                  title="Edit Kategori"
                  className="p-1.5 text-[#737373] hover:text-[#0A0A0A] hover:bg-neutral-100 cursor-pointer"
                >
                  <Pencil className="w-3.5 h-3.5" />
                </button>
                <button
                  onClick={() => {
                    if (confirm(`Hapus kategori "${cat.name}"?`)) {
                      onDeleteCategory(cat.id);
                    }
                  }}
                  title="Hapus Kategori"
                  className="p-1.5 text-[#737373] hover:text-red-600 hover:bg-red-50 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );

  return (
    <section className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h2 className="text-lg font-medium tracking-tight">Kategori Transaksi</h2>
          <p className="text-xs text-[#737373] mt-0.5">
            Kelola kategori untuk pemasukan (IN) dan pengeluaran (OUT).
          </p>
        </div>

        <button
          onClick={openCreate}
          className="w-full sm:w-auto px-4 py-2.5 text-xs font-mono-tech uppercase bg-[#0A0A0A] text-white hover:bg-neutral-800 flex items-center justify-center gap-1.5 cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>Tambah Kategori</span>
        </button>
      </div>

      <div className="relative">
        <Search className="w-4 h-4 text-[#737373] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
        <input
          type="text"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="Cari kategori IN atau OUT..."
          className="w-full pl-9 pr-8 py-2 text-sm border border-[#E5E5E5] bg-white"
        />
        {searchQuery && (
          <button
            type="button"
            onClick={() => setSearchQuery('')}
            aria-label="Hapus pencarian"
            className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#737373] hover:text-[#0A0A0A] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {renderGroup('Kategori Cashflow IN', inCats)}
        {renderGroup('Kategori Cashflow OUT', outCats)}
      </div>

      <CategoryDistributionChart transactions={transactions} categories={categories} />

      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="bg-white border-t sm:border border-[#0A0A0A] w-full sm:max-w-md">
            <div className="flex items-center justify-between px-5 py-4 border-b border-[#E5E5E5]">
              <h3 className="text-base font-medium">
                {editingCat ? 'Edit Kategori' : 'Tambah Kategori'}
              </h3>
              <button onClick={() => setModalOpen(false)} className="p-2 hover:bg-neutral-100 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSubmit} className="p-5 space-y-4">
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setType('out')}
                  className={`py-2 text-xs font-mono-tech uppercase border cursor-pointer ${
                    type === 'out'
                      ? 'border-[#0A0A0A] bg-[#0A0A0A] text-white'
                      : 'border-[#E5E5E5] bg-white'
                  }`}
                >
                  OUT
                </button>
                <button
                  type="button"
                  onClick={() => setType('in')}
                  className={`py-2 text-xs font-mono-tech uppercase border cursor-pointer ${
                    type === 'in'
                      ? 'border-[#0A0A0A] bg-[#0A0A0A] text-white'
                      : 'border-[#E5E5E5] bg-white'
                  }`}
                >
                  IN
                </button>
              </div>
              <div>
                <label className="block font-mono-tech text-[10px] uppercase text-[#737373] mb-1">
                  Nama Kategori
                </label>
                <input
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="mis. Makan, Transport, Gaji"
                  className="w-full px-3.5 py-2.5 text-sm border border-[#E5E5E5]"
                />
              </div>
              <div>
                <label className="block font-mono-tech text-[10px] uppercase text-[#737373] mb-1.5">
                  Warna
                </label>
                <div className="flex items-center gap-2">
                  {COLORS.map((c) => (
                    <button
                      type="button"
                      key={c}
                      onClick={() => setColor(c)}
                      className={`w-8 h-8 border-2 cursor-pointer ${
                        color === c ? 'border-[#0A0A0A] scale-105' : 'border-transparent'
                      }`}
                      style={{ backgroundColor: c }}
                    />
                  ))}
                </div>
              </div>
              <button
                type="submit"
                className="w-full py-3 bg-[#0A0A0A] text-white text-sm font-medium hover:bg-neutral-800 cursor-pointer"
              >
                Simpan Kategori
              </button>
            </form>
          </div>
        </div>
      )}
    </section>
  );
};
