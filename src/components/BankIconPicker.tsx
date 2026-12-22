import React, { useMemo, useState } from 'react';
import { Search, X } from 'lucide-react';

export interface BankLogoDef {
  id: string;
  name: string;
  short: string;
  category: 'bank' | 'emoney';
  bg: string;
  fg: string;
  accent?: string;
}

export const BANK_LOGOS: BankLogoDef[] = [
  // Bank Nasional & Syariah
  { id: 'bca', name: 'BCA', short: 'BCA', category: 'bank', bg: '#00529C', fg: '#FFFFFF', accent: '#60A5FA' },
  { id: 'mandiri', name: 'Mandiri', short: 'MDR', category: 'bank', bg: '#003D79', fg: '#FFFFFF', accent: '#FFB81C' },
  { id: 'bri', name: 'BRI', short: 'BRI', category: 'bank', bg: '#00529C', fg: '#FFFFFF', accent: '#F97316' },
  { id: 'bni', name: 'BNI', short: 'BNI', category: 'bank', bg: '#005E6A', fg: '#FFFFFF', accent: '#F15A23' },
  { id: 'bsi', name: 'BSI', short: 'BSI', category: 'bank', bg: '#00A39D', fg: '#FFFFFF', accent: '#F7941D' },
  { id: 'cimb', name: 'CIMB Niaga', short: 'CIMB', category: 'bank', bg: '#790008', fg: '#FFFFFF', accent: '#EF4444' },
  { id: 'danamon', name: 'Danamon', short: 'DNM', category: 'bank', bg: '#F37021', fg: '#FFFFFF', accent: '#FDE047' },
  { id: 'permata', name: 'Permata', short: 'PMT', category: 'bank', bg: '#008B4B', fg: '#FFFFFF', accent: '#86EFAC' },
  { id: 'btn', name: 'BTN', short: 'BTN', category: 'bank', bg: '#003399', fg: '#FFFFFF', accent: '#FFCC00' },
  { id: 'bjb', name: 'BJB', short: 'BJB', category: 'bank', bg: '#0072BC', fg: '#FFFFFF', accent: '#FBBF24' },
  { id: 'ocbc', name: 'OCBC', short: 'OCBC', category: 'bank', bg: '#ED1C24', fg: '#FFFFFF' },
  { id: 'panin', name: 'Panin', short: 'PNB', category: 'bank', bg: '#004B8D', fg: '#FFFFFF' },
  { id: 'mega', name: 'Bank Mega', short: 'MEGA', category: 'bank', bg: '#F58220', fg: '#FFFFFF' },
  { id: 'maybank', name: 'Maybank', short: 'MYB', category: 'bank', bg: '#FFC72C', fg: '#0A0A0A' },
  { id: 'hsbc', name: 'HSBC', short: 'HSBC', category: 'bank', bg: '#DB0011', fg: '#FFFFFF' },
  { id: 'uob', name: 'UOB', short: 'UOB', category: 'bank', bg: '#002F6C', fg: '#FFFFFF', accent: '#EF4444' },
  { id: 'dbs', name: 'DBS / digibank', short: 'DBS', category: 'bank', bg: '#E31837', fg: '#FFFFFF' },
  // Bank Digital
  { id: 'jago', name: 'Bank Jago', short: 'JAGO', category: 'bank', bg: '#662D91', fg: '#FFFFFF', accent: '#FFB81C' },
  { id: 'jenius', name: 'Jenius (SMBC)', short: 'JNS', category: 'bank', bg: '#00A9E0', fg: '#FFFFFF' },
  { id: 'seabank', name: 'SeaBank', short: 'SEA', category: 'bank', bg: '#FF5722', fg: '#FFFFFF' },
  { id: 'blu', name: 'blu by BCA', short: 'blu', category: 'bank', bg: '#00B5AD', fg: '#FFFFFF' },
  { id: 'neobank', name: 'Bank Neo', short: 'NEO', category: 'bank', bg: '#FFD200', fg: '#0A0A0A' },
  { id: 'allo', name: 'Allo Bank', short: 'ALLO', category: 'bank', bg: '#7B2CBF', fg: '#FFFFFF', accent: '#EC4899' },
  { id: 'krom', name: 'Krom Bank', short: 'KROM', category: 'bank', bg: '#3730A3', fg: '#FFFFFF', accent: '#38BDF8' },
  { id: 'superbank', name: 'Superbank', short: 'SUPR', category: 'bank', bg: '#16A34A', fg: '#FFFFFF', accent: '#BEF264' },
  // E-Money & E-Wallet
  { id: 'gopay', name: 'GoPay', short: 'GP', category: 'emoney', bg: '#00AED6', fg: '#FFFFFF' },
  { id: 'ovo', name: 'OVO', short: 'OVO', category: 'emoney', bg: '#4C3494', fg: '#FFFFFF' },
  { id: 'dana', name: 'DANA', short: 'DANA', category: 'emoney', bg: '#118EEA', fg: '#FFFFFF' },
  { id: 'shopeepay', name: 'ShopeePay', short: 'SPAY', category: 'emoney', bg: '#EE4D2D', fg: '#FFFFFF' },
  { id: 'linkaja', name: 'LinkAja', short: 'LAJA', category: 'emoney', bg: '#E8251E', fg: '#FFFFFF' },
  { id: 'isaku', name: 'i.saku', short: 'ISAK', category: 'emoney', bg: '#0072BC', fg: '#FFFFFF' },
  { id: 'astrapay', name: 'AstraPay', short: 'APAY', category: 'emoney', bg: '#004B93', fg: '#FFFFFF' },
  { id: 'flazz', name: 'Flazz BCA', short: 'FLZ', category: 'emoney', bg: '#00529C', fg: '#FFFFFF', accent: '#38BDF8' },
  { id: 'emoney', name: 'Mandiri e-Money', short: 'eMNY', category: 'emoney', bg: '#003D79', fg: '#FFB81C' },
  { id: 'brizzi', name: 'BRIZZI', short: 'BRIZ', category: 'emoney', bg: '#00529C', fg: '#FFFFFF', accent: '#F97316' },
  { id: 'tapcash', name: 'TapCash BNI', short: 'TAPC', category: 'emoney', bg: '#F15A23', fg: '#FFFFFF' },
  { id: 'cash', name: 'Cash / Tunai', short: 'CASH', category: 'emoney', bg: '#10B981', fg: '#FFFFFF' },
];

export function BankLogo({
  iconId,
  accentColor = '#0A0A0A',
  size = 'md',
}: {
  iconId?: string;
  accentColor?: string;
  size?: 'sm' | 'md' | 'lg';
}) {
  const logo = iconId ? BANK_LOGOS.find((b) => b.id === iconId) : undefined;
  const dims =
    size === 'sm'
      ? 'w-5 h-5 text-[7px]'
      : size === 'lg'
        ? 'w-9 h-9 text-[10px]'
        : 'w-7 h-7 text-[8px]';

  if (!logo) {
    return (
      <span
        className={`${dims} inline-flex items-center justify-center rounded-md shrink-0`}
        style={{ backgroundColor: accentColor }}
      />
    );
  }

  return (
    <span
      title={logo.name}
      className={`${dims} relative inline-flex items-center justify-center rounded-md font-mono-tech font-bold tracking-tighter shrink-0 overflow-hidden select-none shadow-xs`}
      style={{ backgroundColor: logo.bg, color: logo.fg }}
    >
      {logo.accent && (
        <span
          className="absolute top-0 inset-x-0 h-[3px]"
          style={{ backgroundColor: logo.accent }}
        />
      )}
      <span>{logo.short}</span>
    </span>
  );
}

interface PickerProps {
  value: string;
  onChange: (iconId: string) => void;
}

export const BankIconPicker: React.FC<PickerProps> = ({ value, onChange }) => {
  const [query, setQuery] = useState('');
  const [filterCat, setFilterCat] = useState<'all' | 'bank' | 'emoney'>('all');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return BANK_LOGOS.filter((b) => {
      if (filterCat !== 'all' && b.category !== filterCat) return false;
      if (!q) return true;
      return b.name.toLowerCase().includes(q) || b.short.toLowerCase().includes(q) || b.id.includes(q);
    });
  }, [query, filterCat]);

  const selected = BANK_LOGOS.find((b) => b.id === value);

  return (
    <div className="space-y-2 border border-[#E5E5E5] bg-[#FAFAFA] p-3">
      <div className="flex items-center justify-between gap-2">
        <span className="font-mono-tech text-[10px] uppercase text-[#737373]">
          Logo Bank / E-Money {selected ? `• ${selected.name}` : '(Opsional)'}
        </span>
        {value && (
          <button
            type="button"
            onClick={() => onChange('')}
            className="font-mono-tech text-[10px] uppercase text-[#737373] hover:text-[#0A0A0A] underline cursor-pointer"
          >
            Hapus Logo
          </button>
        )}
      </div>

      <div className="flex flex-col sm:flex-row gap-1.5">
        <div className="relative flex-1">
          <Search className="w-3.5 h-3.5 text-[#737373] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Cari logo (mis. BCA, Jago, GoPay, DANA)..."
            className="w-full !pl-8 !pr-7 !py-1.5 text-xs border border-[#E5E5E5] bg-white"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              className="absolute right-2 top-1/2 -translate-y-1/2 text-[#737373] hover:text-[#0A0A0A] cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
        <div className="grid grid-cols-3 border border-[#E5E5E5] bg-white shrink-0">
          {(
            [
              { k: 'all', l: 'Semua' },
              { k: 'bank', l: 'Bank' },
              { k: 'emoney', l: 'E-Money' },
            ] as const
          ).map((t) => (
            <button
              key={t.k}
              type="button"
              onClick={() => setFilterCat(t.k)}
              className={`px-2 py-1 text-[10px] font-mono-tech uppercase cursor-pointer ${
                filterCat === t.k ? 'bg-[#0A0A0A] text-white' : 'text-[#737373]'
              }`}
            >
              {t.l}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-3 sm:grid-cols-4 gap-1.5 max-h-44 overflow-y-auto pt-1">
        {filtered.map((b) => {
          const active = b.id === value;
          return (
            <button
              key={b.id}
              type="button"
              onClick={() => onChange(active ? '' : b.id)}
              className={`p-1.5 border text-left flex items-center gap-2 transition-colors cursor-pointer ${
                active
                  ? 'border-[#0A0A0A] bg-white ring-1 ring-[#0A0A0A]'
                  : 'border-[#E5E5E5] bg-white hover:border-[#0A0A0A]'
              }`}
            >
              <BankLogo iconId={b.id} size="sm" />
              <span className="text-[11px] truncate">{b.name}</span>
            </button>
          );
        })}
        {filtered.length === 0 && (
          <p className="col-span-full text-xs text-[#737373] py-2 text-center">
            Logo tidak ditemukan.
          </p>
        )}
      </div>
    </div>
  );
};
