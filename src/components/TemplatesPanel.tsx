import React, { useState } from 'react';
import { Plus, Play, Trash2, FolderTree, X, Pencil, AlertCircle } from 'lucide-react';
import { Account, Category, TemplateItem, Transaction, TransactionTemplate, TransactionType } from '../types';
import { formatIDR, uid } from '../utils/format';
import { SearchableCategorySelect } from './SearchableCategorySelect';
import { SearchableSelect } from './SearchableSelect';
import { NominalInput } from './NominalInput';

interface DraftItem {
  id: string;
  title: string;
  type: TransactionType;
  amount: string;
  categoryId: string;
  checklistEnabled: boolean;
  children: DraftItem[];
}

function emptyDraft(): DraftItem {
  return {
    id: uid('ti'),
    title: '',
    type: 'out',
    amount: '',
    categoryId: '',
    checklistEnabled: true,
    children: [],
  };
}

function fromTemplateItems(items: TemplateItem[]): DraftItem[] {
  return items.map((it) => ({
    id: it.id,
    title: it.title,
    type: it.type,
    amount: String(it.amount),
    categoryId: it.categoryId ?? '',
    checklistEnabled: it.checklistEnabled,
    children: it.children ? fromTemplateItems(it.children) : [],
  }));
}

function toTemplateItems(items: DraftItem[]): TemplateItem[] {
  return items
    .filter((d) => d.title.trim() && Number(d.amount) > 0)
    .map((d) => {
      const children = toTemplateItems(d.children);
      return {
        id: d.id || uid('ti'),
        title: d.title.trim(),
        type: d.type,
        amount: Number(d.amount),
        categoryId: d.categoryId || null,
        checklistEnabled: d.checklistEnabled,
        ...(children.length > 0 ? { children } : {}),
      };
    });
}

function updateItemById(
  list: DraftItem[],
  id: string,
  updater: (item: DraftItem) => DraftItem
): DraftItem[] {
  return list.map((it) => {
    if (it.id === id) return updater(it);
    if (it.children.length > 0) {
      return { ...it, children: updateItemById(it.children, id, updater) };
    }
    return it;
  });
}

function removeItemById(list: DraftItem[], id: string): DraftItem[] {
  return list
    .filter((it) => it.id !== id)
    .map((it) => ({ ...it, children: removeItemById(it.children, id) }));
}

function addChildById(list: DraftItem[], parentId: string): DraftItem[] {
  return list.map((it) => {
    if (it.id === parentId) {
      return { ...it, children: [...it.children, emptyDraft()] };
    }
    if (it.children.length > 0) {
      return { ...it, children: addChildById(it.children, parentId) };
    }
    return it;
  });
}

interface Props {
  templates: TransactionTemplate[];
  accounts: Account[];
  transactions: Transaction[];
  categories: Category[];
  onAddTemplate: (name: string, description: string, items: TemplateItem[]) => void;
  onUpdateTemplate: (id: string, name: string, description: string, items: TemplateItem[]) => void;
  onDeleteTemplate: (id: string) => void;
  onApplyTemplate: (
    accountId: string,
    parentId: string | null,
    items: TemplateItem[]
  ) => void;
}

export const TemplatesPanel: React.FC<Props> = ({
  templates,
  accounts,
  transactions,
  categories,
  onAddTemplate,
  onUpdateTemplate,
  onDeleteTemplate,
  onApplyTemplate,
}) => {
  const activeAccounts = accounts.filter((a) => !a.archived);

  // Create / Edit template state
  const [createOpen, setCreateOpen] = useState(false);
  const [editingTpl, setEditingTpl] = useState<TransactionTemplate | null>(null);
  const [tplName, setTplName] = useState('');
  const [tplDesc, setTplDesc] = useState('');
  const [draftItems, setDraftItems] = useState<DraftItem[]>([emptyDraft()]);

  // Apply template state
  const [applyingTpl, setApplyingTpl] = useState<TransactionTemplate | null>(null);
  const [targetAccountId, setTargetAccountId] = useState('');
  const [targetParentId, setTargetParentId] = useState<string>('');
  const [applyDrafts, setApplyDrafts] = useState<DraftItem[]>([]);
  const [selectedDraftIds, setSelectedDraftIds] = useState<Record<string, boolean>>({});

  const computeSelectedDraftSummary = (items: DraftItem[]) => {
    let count = 0;
    let net = 0;
    const walk = (list: DraftItem[]) => {
      for (const it of list) {
        if (selectedDraftIds[it.id]) {
          count += 1;
          const amt = Number(it.amount || 0);
          net += it.type === 'in' ? amt : -amt;
        }
        if (it.children.length > 0) walk(it.children);
      }
    };
    walk(items);
    return { count, net };
  };

  const computeTotalNet = (items: Array<{ type: TransactionType; amount: number | string }>) =>
    items.reduce((sum, it) => {
      const amt = Number(it.amount || 0);
      return sum + (it.type === 'in' ? amt : -amt);
    }, 0);

  const openCreate = () => {
    setEditingTpl(null);
    setTplName('');
    setTplDesc('');
    setDraftItems([emptyDraft()]);
    setSelectedDraftIds({});
    setCreateOpen(true);
  };

  const openEdit = (tpl: TransactionTemplate) => {
    setEditingTpl(tpl);
    setTplName(tpl.name);
    setTplDesc(tpl.description ?? '');
    setDraftItems(tpl.items.length > 0 ? fromTemplateItems(tpl.items) : [emptyDraft()]);
    setSelectedDraftIds({});
    setCreateOpen(true);
  };

  const openApply = (tpl: TransactionTemplate) => {
    setApplyingTpl(tpl);
    setTargetAccountId(activeAccounts[0]?.id ?? '');
    setTargetParentId('');
    setApplyDrafts(fromTemplateItems(tpl.items));
    setSelectedDraftIds({});
  };

  const handleCreateSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!tplName.trim()) return;
    const valid = toTemplateItems(draftItems);
    if (valid.length === 0) return;
    if (editingTpl) {
      onUpdateTemplate(editingTpl.id, tplName.trim(), tplDesc.trim(), valid);
    } else {
      onAddTemplate(tplName.trim(), tplDesc.trim(), valid);
    }
    setEditingTpl(null);
    setTplName('');
    setTplDesc('');
    setDraftItems([emptyDraft()]);
    setCreateOpen(false);
  };

  const accountTxs = transactions.filter(
    (t) => t.accountId === targetAccountId && !t.archived
  );

  const getPathLabel = (tx: Transaction): string => {
    const parts = [tx.title];
    let cur: Transaction | undefined = tx;
    while (cur?.parentId) {
      const parent = accountTxs.find((t) => t.id === cur!.parentId);
      if (!parent) break;
      parts.unshift(parent.title);
      cur = parent;
    }
    return parts.join(' / ');
  };

  const renderPreviewItems = (items: TemplateItem[], depth = 0): React.ReactNode =>
    items.map((item) => (
      <div key={item.id} className={depth > 0 ? 'pl-3 mt-1 border-l border-[#E5E5E5] text-[#737373]' : 'text-xs'}>
        <div className="flex items-center justify-between text-xs">
          <span className={depth === 0 ? 'font-medium' : ''}>
            {depth > 0 ? '↳ ' : ''}[{item.type.toUpperCase()}] {item.title}
          </span>
          <span className="font-mono-tech">{formatIDR(item.amount)}</span>
        </div>
        {item.children && item.children.length > 0 && renderPreviewItems(item.children, depth + 1)}
      </div>
    ));

  const renderDraftEditor = (
    items: DraftItem[],
    setItems: React.Dispatch<React.SetStateAction<DraftItem[]>>,
    depth = 0,
    allowAddSub = true
  ): React.ReactNode =>
    items.map((it) => {
      const parentAmt = Number(it.amount || 0);
      const subTotal = it.children.reduce((s, c) => {
        const cAmt = Number(c.amount || 0);
        return s + (c.type === it.type ? cAmt : -cAmt);
      }, 0);
      const hasMismatch = it.children.length > 0 && subTotal !== parentAmt;
      const diff = subTotal - parentAmt;

      return (
      <div
        key={it.id}
        className={`p-3 border border-[#E5E5E5] space-y-2 ${
          depth > 0 ? 'ml-4 border-l-2 border-l-[#0A0A0A] bg-white' : 'bg-[#FAFAFA]'
        }`}
      >
        <div className="flex items-center justify-between gap-2">
          <label className="inline-flex items-center gap-1.5 text-[11px] font-mono-tech text-[#737373] cursor-pointer">
            <input
              type="checkbox"
              checked={Boolean(selectedDraftIds[it.id])}
              onChange={(e) =>
                setSelectedDraftIds((p) => ({ ...p, [it.id]: e.target.checked }))
              }
              className="accent-[#0A0A0A]"
            />
            <span>Pilih untuk hitung</span>
          </label>
          {hasMismatch && (
            <span
              title={`Total sub-item (${formatIDR(subTotal)}) ${diff > 0 ? 'lebih' : 'kurang'} dari parent (${formatIDR(parentAmt)})`}
              className="inline-flex items-center gap-1 text-[10px] font-mono-tech text-amber-700 bg-amber-50 border border-amber-300 px-1.5 py-0.5"
            >
              <AlertCircle className="w-3 h-3" />
              <span>! Sub {diff > 0 ? `+${formatIDR(diff)}` : `-${formatIDR(Math.abs(diff))}`}</span>
            </span>
          )}
        </div>
        <div className="grid grid-cols-12 gap-2">
          <select
            value={it.type}
            onChange={(e) =>
              setItems((p) =>
                updateItemById(p, it.id, (x) => ({ ...x, type: e.target.value as TransactionType }))
              )
            }
            className="col-span-3 px-2 py-2 text-xs border border-[#E5E5E5] bg-white font-mono-tech uppercase"
          >
            <option value="out">OUT</option>
            <option value="in">IN</option>
          </select>
          <input
            required
            value={it.title}
            onChange={(e) =>
              setItems((p) => updateItemById(p, it.id, (x) => ({ ...x, title: e.target.value })))
            }
            placeholder={depth > 0 ? 'Judul sub-transaksi' : 'Judul transaksi'}
            className="col-span-5 px-2.5 py-2 text-sm border border-[#E5E5E5] bg-white"
          />
          <NominalInput
            required
            value={it.amount}
            onChange={(val) =>
              setItems((p) => updateItemById(p, it.id, (x) => ({ ...x, amount: val })))
            }
            placeholder="Nominal"
            className="col-span-4 px-2.5 py-2 text-sm border border-[#E5E5E5] bg-white font-mono-tech"
          />
        </div>
        <SearchableCategorySelect
          categories={categories}
          type={it.type}
          value={it.categoryId}
          onChange={(val) =>
            setItems((p) => updateItemById(p, it.id, (x) => ({ ...x, categoryId: val })))
          }
          placeholder="Cari kategori..."
        />
        <div className="flex flex-wrap items-center justify-end gap-2">
          <div className="flex items-center gap-2">
            {allowAddSub && (
              <button
                type="button"
                onClick={() => setItems((p) => addChildById(p, it.id))}
                className="text-[11px] font-mono-tech px-2 py-0.5 border border-[#E5E5E5] bg-white hover:border-[#0A0A0A] cursor-pointer"
              >
                + Sub Item
              </button>
            )}
            {(depth > 0 || items.length > 1) && (
              <button
                type="button"
                onClick={() => setItems((p) => removeItemById(p, it.id))}
                className="text-[11px] font-mono-tech text-red-600 hover:underline cursor-pointer"
              >
                Hapus
              </button>
            )}
          </div>
        </div>
        {it.children.length > 0 && (
          <div className="space-y-2 pt-1">
            {renderDraftEditor(it.children, setItems, depth + 1, allowAddSub)}
          </div>
        )}
      </div>
    );
    });

  return (
    <section className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h2 className="text-lg font-medium tracking-tight">Template Transaksi</h2>
          <p className="text-xs text-[#737373] mt-0.5">
            Pilih template → pilih rekening & level folder → sesuaikan → apply.
          </p>
        </div>

        <button
          onClick={openCreate}
          className="w-full sm:w-auto px-4 py-2.5 text-xs font-mono-tech uppercase bg-[#0A0A0A] text-white hover:bg-neutral-800 flex items-center justify-center gap-1.5 cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>Buat Template</span>
        </button>
      </div>

      {templates.length === 0 ? (
        <div className="border border-dashed border-[#D4D4D4] bg-white p-8 text-center text-sm text-[#737373]">
          Belum ada template transaksi.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {templates.map((tpl) => (
            <div key={tpl.id} className="bg-white border border-[#E5E5E5] p-4 sm:p-5 flex flex-col justify-between gap-4">
              <div>
                <div className="flex items-start justify-between gap-2 mb-2">
                  <div>
                    <h3 className="text-base font-medium">{tpl.name}</h3>
                    {tpl.description && (
                      <p className="text-xs text-[#737373] mt-0.5">{tpl.description}</p>
                    )}
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      onClick={() => openEdit(tpl)}
                      title="Edit Template"
                      className="p-2 text-[#737373] hover:text-[#0A0A0A] hover:bg-neutral-100 cursor-pointer"
                    >
                      <Pencil className="w-4 h-4" />
                    </button>
                    <button
                      onClick={() => {
                        if (confirm(`Hapus template "${tpl.name}"?`)) onDeleteTemplate(tpl.id);
                      }}
                      title="Hapus Template"
                      className="p-2 text-[#737373] hover:text-red-600 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                <div className="mt-3 space-y-1.5 border-t border-[#E5E5E5] pt-3">
                  {renderPreviewItems(tpl.items)}
                </div>
                {(() => {
                  const tplTotal = computeTotalNet(tpl.items);
                  return (
                    <div className="mt-3 pt-2.5 border-t border-[#F0F0F0] flex items-center justify-between font-mono-tech text-xs">
                      <span className="text-[#737373] uppercase">Total Transaksi</span>
                      <span
                        className={`font-semibold ${
                          tplTotal >= 0 ? 'text-emerald-700' : 'text-[#0A0A0A]'
                        }`}
                      >
                        {tplTotal >= 0 ? '+' : '-'}
                        {formatIDR(Math.abs(tplTotal))}
                      </span>
                    </div>
                  );
                })()}
              </div>

              <button
                onClick={() => openApply(tpl)}
                disabled={activeAccounts.length === 0}
                className="w-full py-2.5 bg-[#0A0A0A] text-white text-xs font-mono-tech uppercase hover:bg-neutral-800 disabled:opacity-40 flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Play className="w-3.5 h-3.5" />
                <span>Apply Template</span>
              </button>
            </div>
          ))}
        </div>
      )}

      {/* Create / Edit Template Modal (supports unlimited nested sub-transactions) */}
      {createOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="bg-white border-t sm:border border-[#0A0A0A] w-full sm:max-w-xl max-h-[92vh] overflow-y-auto">
            <div className="flex items-center justify-between px-5 py-4 border-b border-[#E5E5E5]">
              <h3 className="text-base font-medium">
                {editingTpl ? 'Edit Template Transaksi' : 'Buat Template Transaksi'}
              </h3>
              <button onClick={() => setCreateOpen(false)} className="p-2 hover:bg-neutral-100 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreateSubmit} className="p-5 space-y-4">
              <div>
                <label className="block font-mono-tech text-[10px] uppercase text-[#737373] mb-1">
                  Nama Template
                </label>
                <input
                  required
                  value={tplName}
                  onChange={(e) => setTplName(e.target.value)}
                  placeholder="mis. Rutin Awal Bulan"
                  className="w-full px-3.5 py-2.5 text-sm border border-[#E5E5E5]"
                />
              </div>

              <div>
                <label className="block font-mono-tech text-[10px] uppercase text-[#737373] mb-1">
                  Deskripsi (Opsional)
                </label>
                <input
                  value={tplDesc}
                  onChange={(e) => setTplDesc(e.target.value)}
                  placeholder="Keterangan singkat"
                  className="w-full px-3.5 py-2.5 text-sm border border-[#E5E5E5]"
                />
              </div>

              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="font-mono-tech text-[10px] uppercase text-[#737373]">
                    Daftar Item & Sub-Transaksi
                  </span>
                  <button
                    type="button"
                    onClick={() => setDraftItems((p) => [...p, emptyDraft()])}
                    className="font-mono-tech text-[10px] uppercase px-2 py-1 border border-[#0A0A0A] cursor-pointer"
                  >
                    + Item
                  </button>
                </div>

                {(() => {
                  const totalNet = computeTotalNet(draftItems);
                  return (
                    <div className="border border-[#E5E5E5] bg-[#FAFAFA] px-3 py-2 flex items-center justify-between text-xs font-mono-tech">
                      <span className="text-[#737373] uppercase">Total Transaksi Template</span>
                      <span
                        className={`font-semibold ${
                          totalNet >= 0 ? 'text-emerald-700' : 'text-[#0A0A0A]'
                        }`}
                      >
                        {totalNet >= 0 ? '+' : '-'}
                        {formatIDR(Math.abs(totalNet))}
                      </span>
                    </div>
                  );
                })()}

                {(() => {
                  const sel = computeSelectedDraftSummary(draftItems);
                  if (sel.count === 0) return null;
                  return (
                    <div className="bg-[#0A0A0A] text-white px-3 py-2 flex items-center justify-between text-xs font-mono-tech">
                      <span>
                        Selected ({sel.count}): {sel.net >= 0 ? '+' : '-'}
                        {formatIDR(Math.abs(sel.net))}
                      </span>
                      <button
                        type="button"
                        onClick={() => setSelectedDraftIds({})}
                        className="underline cursor-pointer"
                      >
                        Clear
                      </button>
                    </div>
                  );
                })()}

                {renderDraftEditor(draftItems, setDraftItems, 0, true)}
              </div>

              <button
                type="submit"
                className="w-full py-3 bg-[#0A0A0A] text-white text-sm font-medium hover:bg-neutral-800 cursor-pointer"
              >
                Simpan Template
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Apply Template Modal (supports editing nested sub-transactions before apply) */}
      {applyingTpl && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="bg-white border-t sm:border border-[#0A0A0A] w-full sm:max-w-xl max-h-[92vh] overflow-y-auto">
            <div className="flex items-center justify-between px-5 py-4 border-b border-[#E5E5E5]">
              <div>
                <p className="font-mono-tech text-[10px] uppercase tracking-widest text-[#737373]">
                  APPLY TEMPLATE
                </p>
                <h3 className="text-base font-medium">{applyingTpl.name}</h3>
              </div>
              <button onClick={() => setApplyingTpl(null)} className="p-2 hover:bg-neutral-100 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4">
              <div>
                <label className="block font-mono-tech text-[10px] uppercase text-[#737373] mb-1">
                  1. Pilih Rekening Target
                </label>
                <SearchableSelect
                  value={targetAccountId}
                  onChange={(val) => {
                    setTargetAccountId(val);
                    setTargetParentId('');
                  }}
                  placeholder="Cari atau pilih rekening..."
                  options={activeAccounts.map((a) => ({
                    value: a.id,
                    label: `${a.name} (${a.bank})`,
                    color: a.accentColor,
                  }))}
                />
              </div>

              <div>
                <label className="block font-mono-tech text-[10px] uppercase text-[#737373] mb-1 flex items-center gap-1">
                  <FolderTree className="w-3 h-3" />
                  <span>2. Pilih Level Folder Transaksi</span>
                </label>
                <SearchableSelect
                  value={targetParentId}
                  onChange={(val) => setTargetParentId(val)}
                  emptyOptionLabel="/ Root (Top-Level Transaksi)"
                  placeholder="Ketik nama folder level untuk mencari..."
                  searchOnlyAfterType={true}
                  options={accountTxs.map((tx) => ({
                    value: tx.id,
                    label: `/ ${getPathLabel(tx)}`,
                  }))}
                />
              </div>

              <div className="space-y-2">
                <label className="block font-mono-tech text-[10px] uppercase text-[#737373]">
                  3. Sesuaikan Item & Sub-Transaksi Sebelum Apply
                </label>
                {(() => {
                  const totalNet = computeTotalNet(applyDrafts);
                  return (
                    <div className="border border-[#E5E5E5] bg-[#FAFAFA] px-3 py-2 flex items-center justify-between text-xs font-mono-tech">
                      <span className="text-[#737373] uppercase">Total Transaksi Template</span>
                      <span
                        className={`font-semibold ${
                          totalNet >= 0 ? 'text-emerald-700' : 'text-[#0A0A0A]'
                        }`}
                      >
                        {totalNet >= 0 ? '+' : '-'}
                        {formatIDR(Math.abs(totalNet))}
                      </span>
                    </div>
                  );
                })()}
                {(() => {
                  const sel = computeSelectedDraftSummary(applyDrafts);
                  if (sel.count === 0) return null;
                  return (
                    <div className="bg-[#0A0A0A] text-white px-3 py-2 flex items-center justify-between text-xs font-mono-tech">
                      <span>
                        Selected ({sel.count}): {sel.net >= 0 ? '+' : '-'}
                        {formatIDR(Math.abs(sel.net))}
                      </span>
                      <button
                        type="button"
                        onClick={() => setSelectedDraftIds({})}
                        className="underline cursor-pointer"
                      >
                        Clear
                      </button>
                    </div>
                  );
                })()}

                {renderDraftEditor(applyDrafts, setApplyDrafts, 0, true)}
              </div>

              <button
                onClick={() => {
                  onApplyTemplate(targetAccountId, targetParentId || null, toTemplateItems(applyDrafts));
                  setApplyingTpl(null);
                }}
                className="w-full py-3 bg-[#0A0A0A] text-white text-sm font-medium hover:bg-neutral-800 cursor-pointer"
              >
                Apply ke Rekening
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
};
