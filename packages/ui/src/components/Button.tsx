import React from 'react';
import { Loader2 } from 'lucide-react';

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'icon';
export type ButtonSize = 'sm' | 'md' | 'lg';

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
  leftIcon?: React.ReactNode;
  rightIcon?: React.ReactNode;
}

const sizeClasses: Record<ButtonSize, string> = {
  sm: 'h-8 px-3.5 text-xs gap-1.5',
  md: 'h-10 px-5 text-sm gap-2',
  lg: 'h-11 px-6 text-sm gap-2',
};

const iconSizeClasses: Record<ButtonSize, string> = {
  sm: 'h-7 w-7 p-0',
  md: 'h-9 w-9 p-0',
  lg: 'h-10 w-10 p-0',
};

export const Button: React.FC<ButtonProps> = ({
  variant = 'primary',
  size = 'md',
  loading = false,
  leftIcon,
  rightIcon,
  disabled,
  className = '',
  children,
  type = 'button',
  ...rest
}) => {
  const isDisabled = disabled || loading;

  let variantStyle = 'btn-primary-pill font-medium';
  if (variant === 'secondary') {
    variantStyle = 'btn-secondary-pill font-medium';
  } else if (variant === 'ghost') {
    variantStyle =
      'bg-transparent text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] border border-transparent transition-colors duration-200';
  } else if (variant === 'icon') {
    variantStyle =
      'bg-[var(--bg-card-secondary-glass)] text-[var(--text-primary)] border border-[var(--border-glass-subtle)] hover:bg-[var(--bg-hover)] transition-all duration-200';
  }

  const dimensions = variant === 'icon' ? iconSizeClasses[size] : sizeClasses[size];

  return (
    <button
      type={type}
      disabled={isDisabled}
      aria-busy={loading || undefined}
      className={`inline-flex items-center justify-center rounded-full tracking-[0.01em] select-none cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${variantStyle} ${dimensions} ${className}`.trim()}
      {...rest}
    >
      {loading ? (
        <Loader2 className="h-4 w-4 animate-spin" strokeWidth={1.75} aria-hidden="true" />
      ) : (
        leftIcon
      )}
      {children}
      {!loading && rightIcon}
    </button>
  );
};
