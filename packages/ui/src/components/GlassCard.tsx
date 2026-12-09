import React from 'react';

export interface GlassCardProps extends React.HTMLAttributes<HTMLDivElement> {
  variant?: 'primary' | 'secondary';
  interactive?: boolean;
  padding?: 'none' | 'sm' | 'md' | 'lg';
}

const paddingMap: Record<NonNullable<GlassCardProps['padding']>, string> = {
  none: 'p-0',
  sm: 'p-3',
  md: 'p-4',
  lg: 'p-5',
};

export const GlassCard: React.FC<GlassCardProps> = ({
  variant = 'primary',
  interactive = false,
  padding = 'md',
  className = '',
  children,
  ...rest
}) => {
  const variantClass = variant === 'primary' ? 'glass-card-primary' : 'glass-card-secondary';
  const interactiveClass = interactive ? 'glass-card-interactive cursor-pointer' : '';

  return (
    <div
      className={`${variantClass} ${interactiveClass} ${paddingMap[padding]} rounded-[18px] ${className}`.trim()}
      {...rest}
    >
      {children}
    </div>
  );
};
