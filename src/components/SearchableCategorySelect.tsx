import { useMemo } from 'react';
import type { Category, TransactionType } from '../types';
import { SearchableSelect } from './SearchableSelect';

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
  placeholder = 'Cari atau pilih kategori...',
  className = '',
}: SearchableCategorySelectProps) {
  const options = useMemo(
    () =>
      categories
        .filter((c) => c.type === type)
        .map((c) => ({
          value: c.id,
          label: c.name,
          color: c.color,
        })),
    [categories, type]
  );

  return (
    <SearchableSelect
      options={options}
      value={value}
      onChange={onChange}
      placeholder={placeholder}
      emptyOptionLabel="Uncategorized (Tanpa Kategori)"
      emptyMessage="Tidak ada kategori yang cocok"
      className={className}
    />
  );
}
