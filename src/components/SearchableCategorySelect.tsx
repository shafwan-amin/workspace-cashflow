import { useMemo, useState } from 'react';
import { Search, X } from 'lucide-react';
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
  placeholder = 'Cari kategori...',
  className = '',
}: SearchableCategorySelectProps) {
  const [query, setQuery] = useState('');

  const typeCategories = useMemo(
    () => categories.filter((c) => c.type === type),
    [categories, type]
  );

  const filteredCategories = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return typeCategories;
    return typeCategories.filter((c) => c.name.toLowerCase().includes(q));
  }, [typeCategories, query]);

  return (
    <div className={`space-y-1.5 ${className}`}>
      <div className="relative">
        <Search className="w-3.5 h-3.5 opacity-50 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={placeholder}
          className="w-full !pl-8 !pr-7 !py-1.5 text-xs"
        />
        {query && (
          <button
            type="button"
            onClick={() => setQuery('')}
            aria-label="Hapus pencarian kategori"
            className="absolute right-2 top-1/2 -translate-y-1/2 opacity-60 hover:opacity-100"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        )}
      </div>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="w-full"
      >
        <option value="">Uncategorized (Tanpa Kategori)</option>
        {filteredCategories.map((c) => (
          <option key={c.id} value={c.id}>
            {c.name}
          </option>
        ))}
        {value && !filteredCategories.some((c) => c.id === value) && (() => {
          const selected = typeCategories.find((c) => c.id === value);
          return selected ? (
            <option key={selected.id} value={selected.id}>
              {selected.name}
            </option>
          ) : null;
        })()}
      </select>
      {query.trim() && (
        <p className="text-[11px] opacity-60">
          {filteredCategories.length === 0
            ? 'Tidak ada kategori yang cocok'
            : `${filteredCategories.length} kategori cocok`}
        </p>
      )}
    </div>
  );
}
