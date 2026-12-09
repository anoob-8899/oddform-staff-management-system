import React from 'react';

export interface BottomNavItem {
  id: string;
  label: string;
  icon: React.ReactNode;
  badgeCount?: number;
}

export interface BottomNavProps {
  items: BottomNavItem[];
  activeId: string;
  onSelect: (id: string) => void;
  className?: string;
}

export const BottomNav: React.FC<BottomNavProps> = ({
  items,
  activeId,
  onSelect,
  className = '',
}) => {
  return (
    <nav
      aria-label="Primary navigation"
      className={`glass-card-secondary flex items-center justify-around rounded-[20px] px-2 py-1.5 ${className}`.trim()}
    >
      {items.map((item) => {
        const active = item.id === activeId;
        return (
          <button
            key={item.id}
            type="button"
            onClick={() => onSelect(item.id)}
            aria-current={active ? 'page' : undefined}
            title={item.label}
            className={`relative flex flex-col items-center justify-center gap-0.5 rounded-[14px] px-2.5 py-1.5 min-w-[54px] transition-all duration-200 cursor-pointer ${
              active
                ? 'text-[var(--text-primary)]'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            <span className="relative flex items-center justify-center">
              {item.icon}
              {typeof item.badgeCount === 'number' && item.badgeCount > 0 && (
                <span className="absolute -right-1.5 -top-1 flex h-3.5 min-w-[14px] items-center justify-center rounded-full bg-[var(--accent-start)] px-1 text-[9px] font-medium text-white tabular-nums">
                  {item.badgeCount}
                </span>
              )}
            </span>
            <span className="text-[10px] font-medium tracking-[0.01em]">{item.label}</span>
            <span
              className={`h-[2px] w-4 rounded-full transition-opacity duration-200 ${
                active ? 'opacity-100' : 'opacity-0'
              }`}
              style={{ background: 'var(--accent-gradient)' }}
              aria-hidden="true"
            />
          </button>
        );
      })}
    </nav>
  );
};
