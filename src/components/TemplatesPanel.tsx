import React, { useState } from 'react';
import { Plus, Play, Trash2, FolderTree, X, Pencil } from 'lucide-react';
import { Account, TemplateItem, Transaction, TransactionTemplate, TransactionType } from '../types';
import { formatIDR, uid } from '../utils/format';

interface Props {
  templates: TransactionTemplate[];
  accounts: Account[];
  transactions: Transaction[];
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
  const [draftItems, setDraftItems] = useState<
    Array<{
      id?: string;
      title: string;
      type: TransactionType;
      amount: string;
      checklistEnabled: boolean;
      children?: TemplateItem[];
    }>
  >([{ title: '', type: 'out', amount: '', checklistEnabled: false }]);

  // Apply template state
  const [applyingTpl, setApplyingTpl] = useState<TransactionTemplate | null>(null);
  const [targetAccountId, setTargetAccountId] = useState('');
  const [targetParentId, setTargetParentId] = useState<string>('');
  const [editableItems, setEditableItems] = useState<TemplateItem[]>([]);

  const openApply = (tpl: TransactionTemplate) => {
    setApplyingTpl(tpl);
    setTargetAccountId(activeAccounts[0]?.id ?? '');
    setTargetParentId('');
    setEditableItems(JSON.parse(JSON.stringify(tpl.items)));
  };

  const openCreate = () => {
    setEditingTpl(null);
    setTplName('');
    setTplDesc('');
    setDraftItems([{ title: '', type: 'out', amount: '', checklistEnabled: false }]);
    setCreateOpen(true);
  };

  const openEdit = (tpl: TransactionTemplate) => {
    setEditingTpl(tpl);
    setTplName(tpl.name);
    setTplDesc(tpl.description ?? '');
    setDraftItems(
      tpl.items.map((it) => ({
        id: it.id,
        title: it.title,
        type: it.type,
        amount: String(it.amount),
        checklistEnabled: it.checklistEnabled,
        children: it.children,
      }))
    );
    setCreateOpen(true);
  };

  const handleCreateSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!tplName.trim()) return;
    const valid: TemplateItem[] = draftItems
      .filter((d) => d.title.trim() && Number(d.amount) > 0)
      .map((d) => ({
        id: d.id || uid('ti'),
        title: d.title.trim(),
        type: d.type,
        amount: Number(d.amount),
        checklistEnabled: d.checklistEnabled,
        children: d.children,
      }));
    if (valid.length === 0) return;
    if (editingTpl) {
      onUpdateTemplate(editingTpl.id, tplName.trim(), tplDesc.trim(), valid);
    } else {
      onAddTemplate(tplName.trim(), tplDesc.trim(), valid);
    }
    setEditingTpl(null);
    setTplName('');
    setTplDesc('');
    setDraftItems([{ title: '', type: 'out', amount: '', checklistEnabled: false }]);
    setCreateOpen(false);
  };

  // Build folder options for chosen account (Root + all active transactions as nested folders)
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
                  {tpl.items.map((item) => (
                    <div key={item.id} className="text-xs">
                      <div className="flex items-center justify-between">
                        <span className="font-medium">
                          [{item.type.toUpperCase()}] {item.title}
                        </span>
                        <span className="font-mono-tech">{formatIDR(item.amount)}</span>
                      </div>
                      {item.children && item.children.length > 0 && (
                        <div className="pl-3 mt-1 space-y-0.5 border-l border-[#E5E5E5] text-[#737373]">
                          {item.children.map((ch) => (
                            <div key={ch.id} className="flex items-center justify-between">
                              <span>↳ {ch.title}</span>
                              <span className="font-mono-tech">{formatIDR(ch.amount)}</span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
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

      {/* Create Template Modal */}
      {createOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="bg-white border-t sm:border border-[#0A0A0A] w-full sm:max-w-lg max-h-[92vh] overflow-y-auto">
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
                    Daftar Item Transaksi
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setDraftItems((p) => [
                        ...p,
                        { title: '', type: 'out', amount: '', checklistEnabled: false },
                      ])
                    }
                    className="font-mono-tech text-[10px] uppercase px-2 py-1 border border-[#0A0A0A] cursor-pointer"
                  >
                    + Item
                  </button>
                </div>

                {draftItems.map((it, idx) => (
                  <div key={idx} className="p-3 border border-[#E5E5E5] bg-[#FAFAFA] space-y-2">
                    <div className="grid grid-cols-12 gap-2">
                      <select
                        value={it.type}
                        onChange={(e) =>
                          setDraftItems((p) =>
                            p.map((x, i) =>
                              i === idx ? { ...x, type: e.target.value as TransactionType } : x
                            )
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
                          setDraftItems((p) =>
                            p.map((x, i) => (i === idx ? { ...x, title: e.target.value } : x))
                          )
                        }
                        placeholder="Judul transaksi"
                        className="col-span-5 px-2.5 py-2 text-sm border border-[#E5E5E5] bg-white"
                      />
                      <input
                        required
                        type="number"
                        value={it.amount}
                        onChange={(e) =>
                          setDraftItems((p) =>
                            p.map((x, i) => (i === idx ? { ...x, amount: e.target.value } : x))
                          )
                        }
                        placeholder="Nominal"
                        className="col-span-4 px-2.5 py-2 text-sm border border-[#E5E5E5] bg-white font-mono-tech"
                      />
                    </div>
                    <div className="flex items-center justify-between">
                      <label className="flex items-center gap-2 text-xs text-[#737373] cursor-pointer">
                        <input
                          type="checkbox"
                          checked={it.checklistEnabled}
                          onChange={(e) =>
                            setDraftItems((p) =>
                              p.map((x, i) =>
                                i === idx ? { ...x, checklistEnabled: e.target.checked } : x
                              )
                            )
                          }
                          className="accent-[#0A0A0A]"
                        />
                        <span>Aktifkan Checklist Mode</span>
                      </label>
                      {draftItems.length > 1 && (
                        <button
                          type="button"
                          onClick={() => setDraftItems((p) => p.filter((_, i) => i !== idx))}
                          className="text-[11px] font-mono-tech text-red-600 hover:underline cursor-pointer"
                        >
                          Hapus Item
                        </button>
                      )}
                    </div>
                  </div>
                ))}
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

      {/* Apply Template Modal */}
      {applyingTpl && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="bg-white border-t sm:border border-[#0A0A0A] w-full sm:max-w-lg max-h-[92vh] overflow-y-auto">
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
                <select
                  value={targetAccountId}
                  onChange={(e) => {
                    setTargetAccountId(e.target.value);
                    setTargetParentId('');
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
                <label className="block font-mono-tech text-[10px] uppercase text-[#737373] mb-1 flex items-center gap-1">
                  <FolderTree className="w-3 h-3" />
                  <span>2. Pilih Level Folder Transaksi</span>
                </label>
                <select
                  value={targetParentId}
                  onChange={(e) => setTargetParentId(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm border border-[#E5E5E5] bg-white"
                >
                  <option value="">/ Root (Top-Level Transaksi)</option>
                  {accountTxs.map((tx) => (
                    <option key={tx.id} value={tx.id}>
                      / {getPathLabel(tx)}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-2">
                <label className="block font-mono-tech text-[10px] uppercase text-[#737373]">
                  3. Sesuaikan Nominal / Judul Sebelum Apply
                </label>
                {editableItems.map((it, idx) => (
                  <div key={it.id} className="grid grid-cols-12 gap-2">
                    <input
                      value={it.title}
                      onChange={(e) =>
                        setEditableItems((prev) =>
                          prev.map((x, i) => (i === idx ? { ...x, title: e.target.value } : x))
                        )
                      }
                      className="col-span-7 px-3 py-2 text-sm border border-[#E5E5E5]"
                    />
                    <input
                      type="number"
                      value={it.amount}
                      onChange={(e) =>
                        setEditableItems((prev) =>
                          prev.map((x, i) => (i === idx ? { ...x, amount: Number(e.target.value) } : x))
                        )
                      }
                      className="col-span-5 px-3 py-2 text-sm border border-[#E5E5E5] font-mono-tech"
                    />
                  </div>
                ))}
              </div>

              <button
                onClick={() => {
                  onApplyTemplate(targetAccountId, targetParentId || null, editableItems);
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
