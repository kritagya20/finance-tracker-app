import React from 'react';

export interface SkeletonProps {
  className?: string;
}

export const Skeleton: React.FC<SkeletonProps> = ({ className = '' }) => {
  return (
    <div
      className={`relative overflow-hidden rounded-xl bg-theme-card-subtle/80 before:absolute before:inset-0 before:-translate-x-full before:animate-[shimmer_2s_infinite] before:bg-gradient-to-r before:from-transparent before:via-white/15 dark:before:via-white/5 before:to-transparent ${className}`}
    />
  );
};

export const SkeletonCard: React.FC = () => {
  return (
    <div className="rounded-2xl border border-theme-border bg-theme-card p-5 space-y-4 shadow-sm">
      <div className="flex items-center justify-between">
        <Skeleton className="h-4 w-28" />
        <Skeleton className="h-4 w-12 rounded-full" />
      </div>
      <Skeleton className="h-8 w-44" />
      <div className="grid grid-cols-2 gap-3 pt-2">
        <Skeleton className="h-14 rounded-xl" />
        <Skeleton className="h-14 rounded-xl" />
      </div>
    </div>
  );
};

export const SkeletonTransactionRow: React.FC = () => {
  return (
    <div className="flex items-center justify-between p-3.5 rounded-xl border border-theme-border/50 bg-theme-card/60">
      <div className="flex items-center gap-3">
        <Skeleton className="size-10 rounded-xl" />
        <div className="space-y-1.5">
          <Skeleton className="h-3.5 w-32" />
          <Skeleton className="h-2.5 w-20" />
        </div>
      </div>
      <div className="space-y-1.5 flex flex-col items-end">
        <Skeleton className="h-3.5 w-16" />
        <Skeleton className="h-2.5 w-10" />
      </div>
    </div>
  );
};

export const SkeletonScreen: React.FC<{ title?: string }> = ({ title }) => {
  return (
    <div className="space-y-4 animate-in fade-in duration-200">
      {title && (
        <p className="text-xs font-medium text-theme-muted font-mono animate-pulse">{title}</p>
      )}
      <div className="flex items-center justify-between pt-2 pb-1">
        <Skeleton className="h-6 w-36" />
        <Skeleton className="h-8 w-24 rounded-full" />
      </div>
      <SkeletonCard />
      <div className="space-y-2.5 pt-2">
        <SkeletonTransactionRow />
        <SkeletonTransactionRow />
        <SkeletonTransactionRow />
      </div>
    </div>
  );
};
