import React from 'react';
import { cn } from '../../lib/utils';

export interface TabItem {
  key: string;
  label: string;
  icon?: React.ComponentType<{ className?: string }>;
  badge?: string | number;
}

interface SegmentedTabsProps {
  tabs: TabItem[];
  activeTab: string;
  onTabChange: (key: string) => void;
  size?: 'sm' | 'md';
  showIcons?: boolean;
  className?: string;
}

export const SegmentedTabs: React.FC<SegmentedTabsProps> = ({
  tabs,
  activeTab,
  onTabChange,
  size = 'md',
  showIcons = false,
  className,
}) => {
  const isSm = size === 'sm';

  return (
    <div
      role="tablist"
      aria-label="Domain Navigation Tabs"
      className={cn(
        'flex items-center gap-1.5 sm:gap-2 w-full select-none overflow-x-auto no-scrollbar py-0.5',
        className
      )}
    >
      {tabs.map((tab) => {
        const isActive = activeTab === tab.key;
        const Icon = tab.icon;

        return (
          <button
            key={tab.key}
            type="button"
            role="tab"
            aria-selected={isActive}
            onClick={() => onTabChange(tab.key)}
            className={cn(
              'flex-1 flex items-center justify-center gap-1.5 rounded-2xl font-medium transition-all duration-200 outline-none whitespace-nowrap',
              isSm ? 'h-9 text-xs px-3' : 'h-10 sm:h-11 text-xs sm:text-sm px-3.5 sm:px-4',
              isActive
                ? 'bg-violet-600 text-white font-semibold shadow-md shadow-violet-600/20 border border-violet-400/30 active:scale-95'
                : 'bg-theme-card-subtle text-theme-secondary hover:text-theme-primary hover:bg-theme-card-hover border border-theme-border active:scale-95'
            )}
          >
            {showIcons && Icon && (
              <Icon
                className={cn(
                  'size-3.5 sm:size-4 transition-colors',
                  isActive ? 'text-white' : 'text-theme-muted'
                )}
              />
            )}
            <span className="truncate tracking-wide">{tab.label}</span>
            {tab.badge !== undefined && (
              <span
                className={cn(
                  'rounded-full px-1.5 py-0.5 text-[10px] font-mono leading-none font-bold ml-0.5',
                  isActive
                    ? 'bg-white/20 text-white'
                    : 'bg-theme-card-hover text-theme-secondary'
                )}
              >
                {tab.badge}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
};



