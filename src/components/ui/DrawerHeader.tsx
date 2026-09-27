import { ArrowLeft } from '../icons';
import { cn } from '../../lib/utils';

export interface DrawerHeaderProps {
  title: string;
  subtitle?: string;
  onBack: () => void;
  titleId?: string;
  backLabel?: string;
  rightElement?: React.ReactNode;
  onDragStart?: (clientY: number) => void;
  className?: string;
  stacked?: boolean;
  hasIntegratedHandle?: boolean;
}

/**
 * Standardized DrawerHeader adhering strictly to DESIGN_SYSTEM.md:
 * - Top Row: Single ArrowLeft back button on top-left, centered drag handle pill (--), and action icons (edit/delete) on top-right all in the exact same top line
 * - Bottom Row: Clean uppercase tracking-wider title centered below top action controls
 */
export const DrawerHeader: React.FC<DrawerHeaderProps> = ({
  title,
  subtitle,
  onBack,
  titleId,
  backLabel = 'Back',
  rightElement,
  onDragStart,
  className,
  stacked,
  hasIntegratedHandle: propHasIntegratedHandle,
}) => {
  const isStacked = stacked ?? Boolean(rightElement);
  const hasIntegratedHandle = propHasIntegratedHandle ?? isStacked;

  if (isStacked) {
    return (
      <div
        onPointerDown={(e) => {
          if (e.button === 0 && onDragStart) onDragStart(e.clientY);
        }}
        onTouchStart={(e) => {
          if (onDragStart && e.touches.length > 0) onDragStart(e.touches[0].clientY);
        }}
        className={cn(
          'flex flex-col border-b border-theme-border/40 shrink-0 select-none touch-none',
          onDragStart && 'cursor-grab active:cursor-grabbing',
          className
        )}
      >
        {/* Top Control Bar (Positioned inline with drawer top handle line) */}
        <div className="relative flex items-center justify-between px-4 pt-2 pb-1">
          {/* Left: Back Button */}
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onBack();
            }}
            onPointerDown={(e) => e.stopPropagation()}
            onTouchStart={(e) => e.stopPropagation()}
            aria-label={backLabel}
            className="flex size-9 items-center justify-center rounded-xl text-theme-secondary hover:text-theme-primary hover:bg-theme-card-subtle active:scale-95 transition-all z-10"
          >
            <ArrowLeft className="size-5" />
          </button>

          {/* Center: Integrated Drag Handle Pill (Inline with top control icons) */}
          {hasIntegratedHandle && (
            <div
              onPointerDown={(e) => {
                if (e.button === 0 && onDragStart) onDragStart(e.clientY);
              }}
              onTouchStart={(e) => {
                if (onDragStart && e.touches.length > 0) onDragStart(e.touches[0].clientY);
              }}
              className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 py-2 cursor-grab active:cursor-grabbing group"
              title="Drag down to close"
            >
              <div className="w-11 h-1.5 rounded-full bg-slate-400/50 dark:bg-slate-500/50 group-hover:bg-slate-500 dark:group-hover:bg-slate-400 group-active:scale-95 transition-all shadow-xs" />
            </div>
          )}

          {/* Right: Action Buttons (Edit / Delete) */}
          <div className="flex items-center gap-1 min-w-[40px] justify-end z-10">
            {rightElement}
          </div>
        </div>

        {/* Heading Section */}
        <div className="px-4 pt-0.5 pb-2.5 text-center">
          <h2
            id={titleId}
            className="text-sm font-bold text-theme-primary uppercase tracking-wider truncate"
          >
            {title}
          </h2>
          {subtitle && (
            <p className="text-[11px] text-theme-muted mt-0.5 truncate">
              {subtitle}
            </p>
          )}
        </div>
      </div>
    );
  }

  return (
    <div
      onPointerDown={(e) => {
        if (e.button === 0 && onDragStart) onDragStart(e.clientY);
      }}
      onTouchStart={(e) => {
        if (onDragStart && e.touches.length > 0) onDragStart(e.touches[0].clientY);
      }}
      className={cn(
        'relative flex items-center justify-between px-4 pb-3 border-b border-theme-border/40 shrink-0 select-none touch-none min-h-[52px]',
        onDragStart && 'cursor-grab active:cursor-grabbing',
        className
      )}
    >
      {/* 1. Single ArrowLeft Back Button */}
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          onBack();
        }}
        onPointerDown={(e) => e.stopPropagation()}
        onTouchStart={(e) => e.stopPropagation()}
        aria-label={backLabel}
        className="flex size-10 items-center justify-center rounded-xl text-theme-secondary hover:text-theme-primary hover:bg-theme-card-subtle active:scale-95 transition-all z-10"
      >
        <ArrowLeft className="size-5" />
      </button>

      {/* 2. Perfectly Centered Title */}
      <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 flex items-center justify-center max-w-[calc(100%-100px)] pointer-events-none">
        <h2
          id={titleId}
          className="text-sm font-bold text-theme-primary uppercase tracking-wider truncate text-center"
        >
          {title}
        </h2>
      </div>

      {/* 3. Right Action Zone */}
      <div className="flex items-center gap-1 min-w-[40px] justify-end z-10">
        {rightElement}
      </div>
    </div>
  );
};
