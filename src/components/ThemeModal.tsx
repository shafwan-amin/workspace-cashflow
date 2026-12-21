import React from 'react';
import { X, Check, Palette } from 'lucide-react';
import { WORKSPACE_THEMES } from '../themes';

interface Props {
  open: boolean;
  savedThemeId: string;
  previewThemeId: string;
  onSelectPreview: (themeId: string) => void;
  onApply: (themeId: string) => void;
  onClose: () => void;
}

export const ThemeModal: React.FC<Props> = ({
  open,
  savedThemeId,
  previewThemeId,
  onSelectPreview,
  onApply,
  onClose,
}) => {
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div className="bg-white text-[#0A0A0A] border-t sm:border border-[#0A0A0A] w-full sm:max-w-2xl max-h-[90vh] flex flex-col">
        <div className="flex items-center justify-between px-5 py-4 border-b border-[#E5E5E5]">
          <div>
            <h3 className="text-base font-medium flex items-center gap-2">
              <Palette className="w-4 h-4" />
              <span>Ganti Tema Warna Workspace (20 Pilihan)</span>
            </h3>
            <p className="text-xs text-[#737373] mt-0.5">
              Klik tema untuk preview langsung di UI, lalu klik Apply untuk menyimpan ke workspace.
            </p>
          </div>
          <button onClick={onClose} className="p-2 hover:bg-neutral-100 cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 overflow-y-auto grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {WORKSPACE_THEMES.map((t) => {
            const isPreview = t.id === previewThemeId;
            const isSaved = t.id === savedThemeId;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => onSelectPreview(t.id)}
                className={`p-3 border text-left transition-all flex items-center justify-between gap-3 cursor-pointer ${
                  isPreview
                    ? 'border-[#0A0A0A] ring-2 ring-[#0A0A0A] bg-[#FAFAFA]'
                    : 'border-[#E5E5E5] hover:border-[#0A0A0A] bg-white'
                }`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div
                    className="w-9 h-9 border shrink-0 flex items-center justify-center"
                    style={{ backgroundColor: t.bg, borderColor: t.border }}
                  >
                    <span className="w-4 h-4" style={{ backgroundColor: t.accent }} />
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs font-medium truncate">{t.name}</div>
                    <div className="font-mono-tech text-[10px] text-[#737373] uppercase">
                      {t.mode} {isSaved ? '• AKTIF' : ''}
                    </div>
                  </div>
                </div>
                {isPreview && <Check className="w-4 h-4 shrink-0 text-[#0A0A0A]" />}
              </button>
            );
          })}
        </div>

        <div className="px-5 py-4 border-t border-[#E5E5E5] flex items-center justify-end gap-2 bg-[#FAFAFA]">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-xs font-mono-tech uppercase border border-[#E5E5E5] bg-white hover:border-[#0A0A0A] cursor-pointer"
          >
            Batal
          </button>
          <button
            type="button"
            onClick={() => onApply(previewThemeId)}
            className="px-5 py-2 text-xs font-mono-tech uppercase bg-[#0A0A0A] text-white hover:bg-neutral-800 cursor-pointer"
          >
            Apply Tema
          </button>
        </div>
      </div>
    </div>
  );
};
