import React, { useEffect, useState } from 'react';
import { X, Copy, Check, Download } from 'lucide-react';
import { Transaction } from '../types';
import { formatIDR } from '../utils/format';

interface Props {
  open: boolean;
  onClose: () => void;
  accountActiveTxs: Transaction[];
  selectableTxs: Transaction[];
  initialSelectedIds: string[];
}

function formatWaAmount(amount: number): string {
  const abs = Math.abs(amount);
  if (abs >= 1000 && abs % 1000 === 0) {
    return `${(abs / 1000).toLocaleString('id-ID')}k`;
  }
  return abs.toLocaleString('id-ID');
}

export const ExportCashflowModal: React.FC<Props> = ({
  open,
  onClose,
  accountActiveTxs,
  selectableTxs,
  initialSelectedIds,
}) => {
  const [pickedIds, setPickedIds] = useState<Record<string, boolean>>({});
  const [includeSubs, setIncludeSubs] = useState(true);
  const [exportedText, setExportedText] = useState('');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!open) return;
    const init: Record<string, boolean> = {};
    if (initialSelectedIds.length > 0) {
      initialSelectedIds.forEach((id) => {
        init[id] = true;
      });
    } else {
      selectableTxs.forEach((t) => {
        init[t.id] = true;
      });
    }
    setPickedIds(init);
    setIncludeSubs(true);
    setExportedText('');
    setCopied(false);
  }, [open, initialSelectedIds, selectableTxs]);

  if (!open) return null;

  const pickedList = selectableTxs.filter((t) => pickedIds[t.id]);

  const buildWaExport = () => {
    const inTxs = pickedList.filter((t) => t.type === 'in');
    const outTxs = pickedList.filter((t) => t.type === 'out');

    const formatTxBlock = (tx: Transaction): string[] => {
      const lines: string[] = [];
      const children = includeSubs
        ? accountActiveTxs
            .filter((c) => c.parentId === tx.id)
            .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
        : [];

      if (children.length === 0) {
        const tick = tx.status === 'done' ? ' ✅' : '';
        lines.push(`${tx.title} ${formatWaAmount(tx.amount)}${tick}`);
        return lines;
      }

      lines.push(`*${tx.title}*`);

      const walkChildren = (parentId: string, depth: number) => {
        const kids = accountActiveTxs
          .filter((c) => c.parentId === parentId)
          .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
        for (const kid of kids) {
          const tick = kid.status === 'done' ? ' ✅' : '';
          const prefix = depth > 1 ? '- ' : '';
          lines.push(`${prefix}${kid.title} ${formatWaAmount(kid.amount)}${tick}`);
          walkChildren(kid.id, depth + 1);
        }
      };

      walkChildren(tx.id, 1);

      const subTotal = children.reduce(
        (s, c) => s + (c.type === tx.type ? c.amount : -c.amount),
        0
      );
      lines.push('----------------------------------------');
      lines.push(`Subtotal ${tx.title} *${formatWaAmount(subTotal)}*`);
      return lines;
    };

    const output: string[] = [];

    if (inTxs.length > 0) {
      inTxs.forEach((tx, idx) => {
        if (idx > 0) output.push('----------------------------------------');
        output.push(...formatTxBlock(tx));
      });
    }

    if (inTxs.length > 0 && outTxs.length > 0) {
      output.push('=============================');
    }

    if (outTxs.length > 0) {
      outTxs.forEach((tx, idx) => {
        if (idx > 0) {
          output.push('');
          output.push('----------------------------------------');
        }
        output.push(...formatTxBlock(tx));
      });
    }

    setExportedText(output.join('\n'));
  };

  const allPicked =
    selectableTxs.length > 0 && pickedList.length === selectableTxs.length;

  return (
    <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div className="bg-white border-t sm:border border-[#0A0A0A] w-full sm:max-w-lg max-h-[92vh] overflow-y-auto">
        <div className="flex items-center justify-between px-5 py-4 border-b border-[#E5E5E5]">
          <div>
            <h3 className="text-base font-medium flex items-center gap-2">
              <Download className="w-4 h-4" />
              <span>Export Cashflow (Format WA)</span>
            </h3>
            <p className="text-xs text-[#737373] mt-0.5">
              Pilih transaksi yang akan di-export menjadi teks WhatsApp.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 hover:bg-neutral-100 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="font-mono-tech text-[10px] uppercase text-[#737373]">
                PILIH TRANSAKSI ({pickedList.length}/{selectableTxs.length})
              </span>
              <button
                type="button"
                onClick={() => {
                  if (allPicked) {
                    setPickedIds({});
                  } else {
                    const next: Record<string, boolean> = {};
                    selectableTxs.forEach((t) => {
                      next[t.id] = true;
                    });
                    setPickedIds(next);
                  }
                }}
                className="font-mono-tech text-[10px] uppercase underline cursor-pointer"
              >
                {allPicked ? 'Unselect All' : 'Select All'}
              </button>
            </div>

            <div className="border border-[#E5E5E5] divide-y divide-[#F0F0F0] max-h-52 overflow-y-auto">
              {selectableTxs.length === 0 ? (
                <p className="p-3 text-xs text-[#737373]">Tidak ada transaksi di level ini.</p>
              ) : (
                selectableTxs.map((tx) => (
                  <label
                    key={tx.id}
                    className="px-3 py-2 flex items-center justify-between gap-2 text-xs sm:text-sm cursor-pointer hover:bg-[#FAFAFA]"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <input
                        type="checkbox"
                        checked={Boolean(pickedIds[tx.id])}
                        onChange={(e) =>
                          setPickedIds((p) => ({ ...p, [tx.id]: e.target.checked }))
                        }
                        className="w-4 h-4 accent-[#0A0A0A] shrink-0"
                      />
                      <span className="truncate">{tx.title}</span>
                    </div>
                    <span
                      className={`font-mono-tech text-xs shrink-0 ${
                        tx.type === 'in' ? 'text-emerald-700' : 'text-[#0A0A0A]'
                      }`}
                    >
                      {tx.type === 'in' ? '+' : '-'}
                      {formatIDR(tx.amount)}
                    </span>
                  </label>
                ))
              )}
            </div>
          </div>

          <label className="flex items-center gap-2.5 p-3 border border-[#E5E5E5] bg-[#FAFAFA] text-xs sm:text-sm cursor-pointer">
            <input
              type="checkbox"
              checked={includeSubs}
              onChange={(e) => setIncludeSubs(e.target.checked)}
              className="w-4 h-4 accent-[#0A0A0A]"
            />
            <span>Export sub-transactions juga (dengan Subtotal)</span>
          </label>

          <button
            type="button"
            disabled={pickedList.length === 0}
            onClick={buildWaExport}
            className="w-full py-2.5 bg-[#0A0A0A] text-white text-xs font-mono-tech uppercase hover:bg-neutral-800 disabled:opacity-40 cursor-pointer"
          >
            Submit & Generate Format WA
          </button>

          {exportedText && (
            <div className="space-y-2 pt-2 border-t border-[#E5E5E5]">
              <div className="flex items-center justify-between">
                <span className="font-mono-tech text-[10px] uppercase text-[#737373]">
                  HASIL EXPORT WA
                </span>
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard?.writeText(exportedText);
                    setCopied(true);
                    setTimeout(() => setCopied(false), 2000);
                  }}
                  className="px-3 py-1 text-xs font-mono-tech uppercase bg-[#0A0A0A] text-white flex items-center gap-1.5 cursor-pointer"
                >
                  {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copied ? 'Tersalin!' : 'Copy WA'}</span>
                </button>
              </div>
              <pre className="p-3.5 bg-[#FAFAFA] border border-[#E5E5E5] text-xs font-mono-tech whitespace-pre-wrap break-words leading-relaxed max-h-64 overflow-y-auto">
                {exportedText}
              </pre>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
