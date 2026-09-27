import React from 'react';
import { ShieldCheck, RefreshCw } from '../icons';

export interface AppLoaderProps {
  variant?: 'fullscreen' | 'inline' | 'compact';
  title?: string;
  subtitle?: string;
  showBrandIcon?: boolean;
}

export const AppLoader: React.FC<AppLoaderProps> = ({
  variant = 'inline',
  title = 'Loading...',
  subtitle = 'Syncing local ledger...',
  showBrandIcon = true,
}) => {
  if (variant === 'compact') {
    return (
      <div className="flex items-center justify-center gap-2 py-3 text-theme-muted">
        <RefreshCw className="size-3.5 animate-spin text-violet-500/80" />
        <span className="text-[11px] font-medium">{title}</span>
      </div>
    );
  }

  const containerClasses =
    variant === 'fullscreen'
      ? 'fixed inset-0 z-50 flex flex-col items-center justify-center bg-theme-app/80 backdrop-blur-md p-6 select-none animate-in fade-in duration-150'
      : 'flex flex-col items-center justify-center min-h-[300px] w-full p-8 select-none animate-in fade-in duration-150';

  return (
    <div className={containerClasses}>
      {/* Central Subtle Spinner & Brand Badge Enclosure */}
      <div className="relative flex items-center justify-center size-16 mb-5">
        {/* Hairline Outer Spinning Ring Arc */}
        <div className="absolute inset-0 rounded-full border-[1.5px] border-theme-border/30 border-t-violet-500/90 animate-spin [animation-duration:1.2s]" />

        {/* Central Minimalist Card Badge */}
        {showBrandIcon && (
          <div className="flex size-11 items-center justify-center rounded-2xl border border-theme-border/60 bg-theme-card shadow-xs transition-colors">
            <ShieldCheck className="size-5 text-violet-500/90" />
          </div>
        )}
      </div>

      {/* Loading Title */}
      <h3 className="text-xs font-semibold tracking-tight text-theme-primary text-center">
        {title}
      </h3>

      {/* Subtitle / Contextual Message */}
      {subtitle && (
        <p className="mt-1 text-[11px] text-theme-muted font-mono text-center max-w-[240px] leading-relaxed">
          {subtitle}
        </p>
      )}

      {/* Ultra-Thin Hairline Progress Shimmer Indicator */}
      <div className="relative mt-4 h-[1.5px] w-24 overflow-hidden rounded-full bg-theme-border/30">
        <div className="absolute inset-y-0 w-1/3 rounded-full bg-gradient-to-r from-transparent via-violet-500/70 to-transparent animate-[shimmer-bar_1.4s_infinite_linear]" />
      </div>
    </div>
  );
};

export default AppLoader;
