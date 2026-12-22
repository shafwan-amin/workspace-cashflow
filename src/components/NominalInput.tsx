import React from 'react';

interface NominalInputProps {
  value: string;
  onChange: (rawValue: string) => void;
  placeholder?: string;
  required?: boolean;
  allowNegative?: boolean;
  className?: string;
  disabled?: boolean;
  title?: string;
}

export function formatThousands(raw: string, allowNegative = false): string {
  if (!raw) return '';
  const trimmed = raw.trim();
  const isNeg = allowNegative && trimmed.startsWith('-');
  const digits = trimmed.replace(/\D/g, '');
  if (!digits) return isNeg ? '-' : '';
  const formatted = digits.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return isNeg ? `-${formatted}` : formatted;
}

export const NominalInput: React.FC<NominalInputProps> = ({
  value,
  onChange,
  placeholder,
  required,
  allowNegative = false,
  className = '',
  disabled = false,
  title,
}) => {
  const displayValue = formatThousands(value, allowNegative);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const input = e.target.value;
    const isNeg = allowNegative && input.startsWith('-');
    const digits = input.replace(/\D/g, '');
    onChange(isNeg ? (digits ? `-${digits}` : '-') : digits);
  };

  return (
    <input
      type="text"
      inputMode="numeric"
      required={required}
      disabled={disabled}
      title={title}
      value={displayValue}
      onChange={handleChange}
      placeholder={placeholder}
      className={className}
    />
  );
};
