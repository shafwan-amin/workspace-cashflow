import { useEffect, useMemo, useRef, useState } from 'react';
import { Check, ChevronDown, Search, X } from 'lucide-react';
import type { Category, TransactionType } from '../types';

interface SearchableCategorySelectProps {
  categories: Category[];
  type: TransactionType;
  value: string;
  onChange: (categoryId: string) => void;
  placeholder?: string;
  className?: string;
}

export function SearchableCategorySelect({
  categories,
  type,
  value,
  onChange,
  placeholder = 'Pilih atau cari kategori...',
  className = '',
}: SearchableCategorySelectProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const typeCategories = useMemo(
    () => categories.filter((c) => c.type === type),
    [categories, type]
  );

  const selectedCategory = useMemo(
    () => typeCategories.find((c) => c.id === value) ?? null,
    [typeCategories, value]
  );

  const filteredCategories = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return typeCategories;
    return typeCategories.filter((c) => c.name.toLowerCase().includes(q));
  }, [typeCategories, query]);

  const showUncategorized = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return true;
    return 'uncategorized tanpa kategori'.includes(q);
  }, [query]);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
        setQuery('');
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  const handleOpen = () => {
    setOpen(true);
    setQuery('');
    requestAnimationFrame(() => inputRef.current?.focus());
  };

  const handleSelect = (categoryId: string) => {
    onChange(categoryId);
    setOpen(false);
    setQuery('');
  };

  return (
    <div ref={containerRef} className={`relative ${className}`}>
      {open ? (
        <div className="relative flex items-center">
          <Search className="w-3.5 h-3.5 opacity-55 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Escape') {
                e.preventDefault();
                setOpen(false);
                setQuery('');
              } else if (e.key === 'Enter') {
                e.preventDefault();
                if (filteredCategories.length > 0) {
                  handleSelect(filteredCategories[0].id);
                } else if (showUncategorized) {
                  handleSelect('');
                }
              }
            }}
            placeholder={selectedCategory ? selectedCategory.name : placeholder}
            className="w-full !pl-8 !pr-8 py-2 text-xs sm:text-sm border border-[#0A0A0A] bg-white focus:outline-none"
          />
          <button
            type="button"
            onClick={() => {
              if (query) {
                setQuery('');
                inputRef.current?.focus();
              } else {
                setOpen(false);
              }
            }}
            aria-label={query ? 'Hapus pencarian' : 'Tutup daftar kategori'}
            className="absolute right-2.5 top-1/2 -translate-y-1/2 opacity-60 hover:opacity-100 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      ) : (
        <div
          role="combobox"
          aria-expanded={open}
          tabIndex={0}
          onClick={handleOpen}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ' || e.key === 'ArrowDown') {
              e.preventDefault();
              handleOpen();
            }
          }}
          className="w-full px-3 py-2 text-xs sm:text-sm border border-[#E5E5E5] bg-white flex items-center justify-between gap-2 cursor-pointer hover:border-[#0A0A0A] transition-colors"
          style={{
            backgroundColor: 'var(--theme-surface)',
            borderColor: 'var(--theme-border)',
            color: 'var(--theme-text)',
          }}
        >
          <div className="flex items-center gap-2 min-w-0">
            {selectedCategory ? (
              <>
                <span
                  className="w-2.5 h-2.5 shrink-0"
                  style={{ backgroundColor: selectedCategory.color }}
                />
                <span className="truncate font-medium">{selectedCategory.name}</span>
              </>
            ) : (
              <span className="truncate opacity-65">Uncategorized (Tanpa Kategori)</span>
            )}
          </div>
          <div className="flex items-center gap-1 shrink-0">
            {value && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onChange('');
                }}
                aria-label="Hapus kategori terpilih"
                className="p-0.5 opacity-55 hover:opacity-100 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
            <ChevronDown className="w-3.5 h-3.5 opacity-60" />
          </div>
        </div>
      )}

      {open && (
        <div
          className="absolute left-0 right-0 top-full mt-1 z-50 max-h-56 overflow-y-auto border border-[#E5E5E5] bg-white shadow-lg divide-y divide-[#F0F0F0]"
          style={{
            backgroundColor: 'var(--theme-surface)',
            borderColor: 'var(--theme-border)',
            color: 'var(--theme-text)',
          }}
        >
          {showUncategorized && (
            <button
              type="button"
              onClick={() => handleSelect('')}
              className="w-full px-3 py-2 text-left text-xs sm:text-sm flex items-center justify-between gap-2 hover:bg-black/5 cursor-pointer"
            >
              <span className="opacity-70">Uncategorized (Tanpa Kategori)</span>
              {!value && <Check className="w-3.5 h-3.5 shrink-0" />}
            </button>
          )}

          {filteredCategories.map((c) => {
            const isSelected = c.id === value;
            return (
              <button
                key={c.id}
                type="button"
                onClick={() => handleSelect(c.id)}
                className={`w-full px-3 py-2 text-left text-xs sm:text-sm flex items-center justify-between gap-2 hover:bg-black/5 cursor-pointer ${
                  isSelected ? 'font-medium bg-black/[0.03]' : ''
                }`}
              >
                <span className="flex items-center gap-2 min-w-0">
                  <span
                    className="w-2.5 h-2.5 shrink-0"
                    style={{ backgroundColor: c.color }}
                  />
                  <span className="truncate">{c.name}</span>
                </span>
                {isSelected && <Check className="w-3.5 h-3.5 shrink-0" />}
              </button>
            );
          })}

          {!showUncategorized && filteredCategories.length === 0 && (
            <div className="px-3 py-2.5 text-xs opacity-60">
              Tidak ada kategori yang cocok dengan "{query}".
            </div>
          )}
        </div>
      )}
    </div>
  );
}
