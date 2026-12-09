import React, { useId } from 'react';

export interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  hint?: string;
  error?: string;
  leftIcon?: React.ReactNode;
}

export const Input: React.FC<InputProps> = ({
  label,
  hint,
  error,
  leftIcon,
  id,
  className = '',
  ...rest
}) => {
  const generatedId = useId();
  const inputId = id ?? generatedId;

  return (
    <div className="flex flex-col gap-1.5">
      {label && (
        <label
          htmlFor={inputId}
          className="text-[11px] font-medium uppercase tracking-[0.08em] text-[var(--text-secondary)]"
        >
          {label}
        </label>
      )}
      <div className="relative flex items-center">
        {leftIcon && (
          <span
            className="pointer-events-none absolute left-3.5 text-[var(--text-secondary)]"
            aria-hidden="true"
          >
            {leftIcon}
          </span>
        )}
        <input
          id={inputId}
          aria-invalid={error ? true : undefined}
          className={`w-full h-10 rounded-[14px] bg-[var(--bg-input)] text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] border transition-all duration-200 focus:outline-none focus:border-[var(--accent-start)] focus:ring-2 focus:ring-[var(--focus-ring)] disabled:opacity-50 ${
            error ? 'border-[var(--status-danger)]' : 'border-[var(--border-glass-subtle)]'
          } ${leftIcon ? 'pl-10 pr-3.5' : 'px-3.5'} ${className}`.trim()}
          {...rest}
        />
      </div>
      {error ? (
        <p className="text-xs text-[var(--status-danger)]">{error}</p>
      ) : hint ? (
        <p className="text-xs text-[var(--text-secondary)]">{hint}</p>
      ) : null}
    </div>
  );
};
