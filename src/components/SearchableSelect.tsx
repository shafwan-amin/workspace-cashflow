import { useEffect, useMemo, useRef, useState } from 'react';
import { Check, ChevronDown } from 'lucide-react';

export interface SearchableSelectOption {
  value: string;
  label: string;
  color?: string;
  keywords?: string;
}

interface SearchableSelectProps {
  options: SearchableSelectOption[];
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  emptyOptionLabel?: string;
  emptyMessage?: string;
  className?: string;
  inputClassName?: string;
  disabled?: boolean;
  searchOnlyAfterType?: boolean;
}

export function SearchableSelect({
  options,
  value,
  onChange,
  placeholder = 'Cari atau pilih...',
  emptyOptionLabel,
  emptyMessage = 'Tidak ada hasil yang cocok',
  className = '',
  inputClassName = '',
  disabled = false,
  searchOnlyAfterType = false,
}: SearchableSelectProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!searchOnlyAfterType) {
      setDebouncedQuery(query);
      return;
    }
    if (!query.trim()) {
      setDebouncedQuery('');
      return;
    }
    const timer = setTimeout(() => {
      setDebouncedQuery(query);
    }, 250);
    return () => clearTimeout(timer);
  }, [query, searchOnlyAfterType]);

  const allOptions = useMemo(() => {
    if (!emptyOptionLabel) return options;
    return [{ value: '', label: emptyOptionLabel }, ...options];
  }, [options, emptyOptionLabel]);

  const selectedOption = useMemo(
    () => allOptions.find((o) => o.value === value) ?? null,
    [allOptions, value]
  );

  const filteredOptions = useMemo(() => {
    const q = (searchOnlyAfterType ? debouncedQuery : query).trim().toLowerCase();
    if (!q) return allOptions;
    return allOptions.filter(
      (o) =>
        o.label.toLowerCase().includes(q) ||
        (o.keywords ? o.keywords.toLowerCase().includes(q) : false)
    );
  }, [allOptions, query, debouncedQuery, searchOnlyAfterType]);

  const showDropdown =
    open && (!searchOnlyAfterType || debouncedQuery.trim().length > 0);

  useEffect(() => {
    setActiveIndex(0);
  }, [query, open]);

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

  const handleSelect = (val: string) => {
    onChange(val);
    setOpen(false);
    setQuery('');
    inputRef.current?.blur();
  };

  const displayValue = open ? query : selectedOption?.label ?? '';

  return (
    <div ref={containerRef} className={`relative ${className}`}>
      <div className="relative flex items-center">
        {!open && selectedOption?.color && (
          <span
            className="w-2 h-2 rounded-full shrink-0 absolute left-3 pointer-events-none"
            style={{ backgroundColor: selectedOption.color }}
          />
        )}
        <input
          ref={inputRef}
          type="text"
          disabled={disabled}
          value={displayValue}
          onFocus={() => {
            if (disabled) return;
            setOpen(true);
            setQuery('');
          }}
          onChange={(e) => {
            if (!open) setOpen(true);
            setQuery(e.target.value);
          }}
          onKeyDown={(e) => {
            if (!open && (e.key === 'ArrowDown' || e.key === 'Enter')) {
              e.preventDefault();
              setOpen(true);
              setQuery('');
              return;
            }
            if (e.key === 'Escape') {
              e.preventDefault();
              setOpen(false);
              setQuery('');
              inputRef.current?.blur();
            } else if (e.key === 'ArrowDown') {
              e.preventDefault();
              setActiveIndex((i) => Math.min(i + 1, Math.max(0, filteredOptions.length - 1)));
            } else if (e.key === 'ArrowUp') {
              e.preventDefault();
              setActiveIndex((i) => Math.max(i - 1, 0));
            } else if (e.key === 'Enter') {
              e.preventDefault();
              const target = filteredOptions[activeIndex] ?? filteredOptions[0];
              if (target) handleSelect(target.value);
            }
          }}
          placeholder={open && selectedOption ? selectedOption.label : placeholder}
          className={`w-full rounded-lg border px-3 py-2 pr-8 text-sm transition-shadow focus:outline-none focus:ring-2 focus:ring-black/15 ${
            !open && selectedOption?.color ? 'pl-7' : ''
          } ${inputClassName}`}
        />
        <button
          type="button"
          tabIndex={-1}
          disabled={disabled}
          onMouseDown={(e) => {
            e.preventDefault();
            if (disabled) return;
            if (open) {
              setOpen(false);
              setQuery('');
            } else {
              setOpen(true);
              setQuery('');
              inputRef.current?.focus();
            }
          }}
          aria-label="Toggle pilihan"
          className="absolute right-2.5 top-1/2 -translate-y-1/2 opacity-50 hover:opacity-90 cursor-pointer"
        >
          <ChevronDown className={`w-4 h-4 transition-transform ${open ? 'rotate-180' : ''}`} />
        </button>
      </div>

      {showDropdown && (
        <div
          className="absolute left-0 right-0 top-full mt-1.5 z-50 max-h-56 overflow-y-auto rounded-lg border p-1 shadow-lg"
          style={{
            backgroundColor: 'var(--theme-surface, #ffffff)',
            borderColor: 'var(--theme-border, #e5e5e5)',
            color: 'var(--theme-text, #0a0a0a)',
          }}
        >
          {filteredOptions.length === 0 ? (
            <div className="px-3 py-2 text-xs opacity-60">{emptyMessage}</div>
          ) : (
            filteredOptions.map((opt, idx) => {
              const isSelected = opt.value === value;
              const isActive = idx === activeIndex;
              return (
                <button
                  key={opt.value || '__empty__'}
                  type="button"
                  onMouseDown={(e) => {
                    e.preventDefault();
                    handleSelect(opt.value);
                  }}
                  onMouseEnter={() => setActiveIndex(idx)}
                  className={`w-full px-2.5 py-1.5 rounded-md text-left text-sm flex items-center gap-2 cursor-pointer transition-colors ${
                    isActive || isSelected ? 'bg-black/[0.06]' : 'hover:bg-black/[0.04]'
                  }`}
                >
                  <span className="w-4 h-4 shrink-0 flex items-center justify-center">
                    {isSelected && <Check className="w-4 h-4" />}
                  </span>
                  {opt.color && (
                    <span
                      className="w-2 h-2 rounded-full shrink-0"
                      style={{ backgroundColor: opt.color }}
                    />
                  )}
                  <span className={`truncate ${isSelected ? 'font-medium' : ''}`}>
                    {opt.label}
                  </span>
                </button>
              );
            })
          )}
        </div>
      )}
    </div>
  );
}
