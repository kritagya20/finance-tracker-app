import React from 'react';
import Svg, { Path, Circle, Line, Rect, SvgProps } from 'react-native-svg';

export interface IconProps extends SvgProps {
  size?: number;
  color?: string;
  strokeWidth?: number;
  className?: string;
}

export type IconComponent = React.FC<IconProps>;

function createIcon(displayName: string, renderPaths: (color: string, strokeWidth: number) => React.ReactNode): IconComponent {
  const Icon: IconComponent = ({
    size = 24,
    color = '#94a3b8',
    strokeWidth = 2,
    style,
    ...props
  }) => (
    <Svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke={color}
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      style={style}
      {...props}
    >
      {renderPaths(color, strokeWidth)}
    </Svg>
  );
  Icon.displayName = displayName;
  return Icon;
}

// ============================================================================
// CENTRAL REACT NATIVE ICON REGISTRY (Zero 3rd-Party Icon Libraries Invariant)
// ============================================================================

export const Delete = createIcon('Delete', () => (
  <>
    <Path d="M10 5a2 2 0 0 0-1.344.519l-6.328 5.696a2 2 0 0 0 0 2.97l6.328 5.696A2 2 0 0 0 10 20.5h10a2 2 0 0 0 2-2V5.5a2 2 0 0 0-2-2z" />
    <Line x1="18" x2="12" y1="9" y2="15" />
    <Line x1="12" x2="18" y1="9" y2="15" />
  </>
));

export const ArrowLeft = createIcon('ArrowLeft', () => (
  <>
    <Path d="m12 19-7-7 7-7" />
    <Path d="M19 12H5" />
  </>
));

export const ArrowRight = createIcon('ArrowRight', () => (
  <>
    <Path d="M5 12h14" />
    <Path d="m12 5 7 7-7 7" />
  </>
));

export const ArrowUp = createIcon('ArrowUp', () => (
  <>
    <Path d="m5 12 7-7 7 7" />
    <Path d="M12 19V5" />
  </>
));

export const ArrowDown = createIcon('ArrowDown', () => (
  <>
    <Path d="M12 5v14" />
    <Path d="m19 12-7 7-7-7" />
  </>
));

export const Plus = createIcon('Plus', () => (
  <>
    <Path d="M5 12h14" />
    <Path d="M12 5v14" />
  </>
));

export const Search = createIcon('Search', () => (
  <>
    <Circle cx="11" cy="11" r="8" />
    <Path d="m21 21-4.3-4.3" />
  </>
));

export const X = createIcon('X', () => (
  <>
    <Path d="M18 6 6 18" />
    <Path d="m6 6 12 12" />
  </>
));

export const ChevronLeft = createIcon('ChevronLeft', () => <Path d="m15 18-6-6 6-6" />);
export const ChevronRight = createIcon('ChevronRight', () => <Path d="m9 18 6-6-6-6" />);
export const ChevronDown = createIcon('ChevronDown', () => <Path d="m6 9 6 6 6-6" />);
export const ChevronUp = createIcon('ChevronUp', () => <Path d="m18 15-6-6-6 6" />);

export const Trash2 = createIcon('Trash2', () => (
  <>
    <Path d="M3 6h18" />
    <Path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6" />
    <Path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2" />
    <Line x1="10" x2="10" y1="11" y2="17" />
    <Line x1="14" x2="14" y1="11" y2="17" />
  </>
));

export const Pencil = createIcon('Pencil', () => (
  <>
    <Path d="M21.174 6.812a1 1 0 0 0-3.986-3.987L3.842 16.174a2 2 0 0 0-.5.83l-1.321 4.352a.5.5 0 0 0 .623.622l4.353-1.32a2 2 0 0 0 .83-.497z" />
    <Path d="m15 5 4 4" />
  </>
));

export const House = createIcon('House', () => (
  <>
    <Path d="M15 21v-8a1 1 0 0 0-1-1h-4a1 1 0 0 0-1 1v8" />
    <Path d="M3 10a2 2 0 0 1 .709-1.528l7-5.999a2 2 0 0 1 2.582 0l7 5.999A2 2 0 0 1 21 10v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />
  </>
));
export const Home = House;

export const Activity = createIcon('Activity', () => <Path d="M22 12h-2.48a2 2 0 0 0-1.93 1.46l-2.35 8.36a.25.25 0 0 1-.48 0L9.24 2.18a.25.25 0 0 0-.48 0l-2.35 8.36A2 2 0 0 1 4.49 12H2" />);

export const ChartColumn = createIcon('ChartColumn', () => (
  <>
    <Path d="M3 3v16a2 2 0 0 0 2 2h16" />
    <Path d="M18 17V9" />
    <Path d="M13 17V5" />
    <Path d="M8 17v-3" />
  </>
));

export const User = createIcon('User', () => (
  <>
    <Path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2" />
    <Circle cx="12" cy="7" r="4" />
  </>
));

export const CreditCard = createIcon('CreditCard', () => (
  <>
    <Rect width="20" height="14" x="2" y="5" rx="2" />
    <Line x1="2" x2="22" y1="10" y2="10" />
  </>
));

export const Tag = createIcon('Tag', () => <Path d="M12 2H2v10l11.29 11.29a1 1 0 0 0 1.42 0l6.58-6.58a1 1 0 0 0 0-1.42L12 2zM7 7h.01" />);

export const Calendar = createIcon('Calendar', () => (
  <>
    <Rect width="18" height="18" x="3" y="4" rx="2" />
    <Path d="M16 2v4" />
    <Path d="M8 2v4" />
    <Path d="M3 10h18" />
  </>
));

export const Clock = createIcon('Clock', () => (
  <>
    <Circle cx="12" cy="12" r="10" />
    <Path d="M12 6v6l4 2" />
  </>
));

export const Eye = createIcon('Eye', () => (
  <>
    <Path d="M2.062 12.348a1 1 0 0 1 0-.696 10.75 10.75 0 0 1 19.876 0 1 1 0 0 1 0 .696 10.75 10.75 0 0 1-19.876 0" />
    <Circle cx="12" cy="12" r="3" />
  </>
));

export const EyeOff = createIcon('EyeOff', () => (
  <>
    <Path d="M10.733 5.076a10.744 10.744 0 0 1 11.205 6.575 1 1 0 0 1 0 .696 10.747 10.747 0 0 1-1.444 2.49" />
    <Path d="M14.084 14.158a3 3 0 0 1-4.242-4.242" />
    <Path d="M17.479 17.499A10.75 10.75 0 0 1 2.062 12.348a1 1 0 0 1 0-.696 10.75 10.75 0 0 1 4.418-4.8" />
    <Line x1="2" x2="22" y1="2" y2="22" />
  </>
));

export const Wallet = createIcon('Wallet', () => (
  <>
    <Path d="M19 7V4a1 1 0 0 0-1-1H5a2 2 0 0 0 0 4h15a1 1 0 0 1 1 1v4h-3a2 2 0 0 0 0 4h3v3a1 1 0 0 1-1 1H5a2 2 0 0 1-2-2V4" />
  </>
));

export const PieChart = createIcon('PieChart', () => (
  <>
    <Path d="M21.21 15.89A10 10 0 1 1 8 2.83" />
    <Path d="M22 12A10 10 0 0 0 12 2v10z" />
  </>
));

export const TrendingUp = createIcon('TrendingUp', () => (
  <>
    <Path d="m22 7-8.5 8.5-5-5L1 18" />
    <Path d="M16 7h6v6" />
  </>
));

export const BarChart3 = createIcon('BarChart3', () => (
  <>
    <Path d="M3 3v18h18" />
    <Rect width="4" height="7" x="7" y="10" rx="1" />
    <Rect width="4" height="12" x="15" y="5" rx="1" />
  </>
));

export const Check = createIcon('Check', () => <Path d="M20 6 9 17l-5-5" />);

export const CheckCircle2 = createIcon('CheckCircle2', () => (
  <>
    <Circle cx="12" cy="12" r="10" />
    <Path d="m9 12 2 2 4-4" />
  </>
));

export const AlertCircle = createIcon('AlertCircle', () => (
  <>
    <Circle cx="12" cy="12" r="10" />
    <Line x1="12" x2="12" y1="8" y2="12" />
    <Line x1="12" x2="12.01" y1="16" y2="16" />
  </>
));

export const Shield = createIcon('Shield', () => <Path d="M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z" />);

export const Lock = createIcon('Lock', () => (
  <>
    <Rect width="18" height="11" x="3" y="11" rx="2" ry="2" />
    <Path d="M7 11V7a5 5 0 0 1 10 0v4" />
  </>
));

export const FileText = createIcon('FileText', () => (
  <>
    <Path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z" />
    <Path d="M14 2v4a1 1 0 0 0 1 1h4" />
    <Path d="M10 9H8" />
    <Path d="M16 13H8" />
    <Path d="M16 17H8" />
  </>
));

export const FileSpreadsheet = createIcon('FileSpreadsheet', () => (
  <>
    <Path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z" />
    <Path d="M14 2v4a1 1 0 0 0 1 1h4" />
    <Path d="M8 13h2" />
    <Path d="M14 13h2" />
    <Path d="M8 17h2" />
    <Path d="M14 17h2" />
  </>
));

export const SlidersHorizontal = createIcon('SlidersHorizontal', () => (
  <>
    <Line x1="21" x2="14" y1="4" y2="4" />
    <Line x1="10" x2="3" y1="4" y2="4" />
    <Line x1="21" x2="12" y1="12" y2="12" />
    <Line x1="8" x2="3" y1="12" y2="12" />
    <Line x1="21" x2="16" y1="20" y2="20" />
    <Line x1="12" x2="3" y1="20" y2="20" />
    <Line x1="14" x2="14" y1="2" y2="6" />
    <Line x1="8" x2="8" y1="10" y2="14" />
    <Line x1="16" x2="16" y1="18" y2="22" />
  </>
));

export const Split = createIcon('Split', () => (
  <>
    <Path d="M16 3h5v5" />
    <Path d="M8 3H3v5" />
    <Path d="M12 22v-8" />
    <Path d="m21 3-9 9" />
    <Path d="m3 3 9 9" />
  </>
));

export const ArrowDownLeft = createIcon('ArrowDownLeft', () => (
  <>
    <Path d="M17 7 7 17" />
    <Path d="M17 17H7V7" />
  </>
));

export const ArrowUpRight = createIcon('ArrowUpRight', () => (
  <>
    <Path d="M7 17 17 7" />
    <Path d="M7 7h10v10" />
  </>
));

export const ArrowLeftRight = createIcon('ArrowLeftRight', () => (
  <>
    <Path d="m8 3 4 4 4-4" />
    <Path d="M4 7h16" />
    <Path d="m16 21-4-4-4 4" />
    <Path d="M4 17h16" />
  </>
));

export const PlusCircle = createIcon('PlusCircle', () => (
  <>
    <Circle cx="12" cy="12" r="10" />
    <Path d="M8 12h8" />
    <Path d="M12 8v8" />
  </>
));

export const Filter = createIcon('Filter', () => <Path d="M22 3H2l8 9.46V19l4 2v-8.54L22 3z" />);

export const TrendingDown = createIcon('TrendingDown', () => (
  <>
    <Path d="m22 17-8.5-8.5-5 5L1 6" />
    <Path d="M16 17h6v-6" />
  </>
));

export const Database = createIcon('Database', () => (
  <>
    <Circle cx="12" cy="5" r="9" />
    <Path d="M3 5v14c0 1.66 4.03 3 9 3s9-1.34 9-3V5" />
    <Path d="M3 12c0 1.66 4.03 3 9 3s9-1.34 9-3" />
  </>
));

export const Download = createIcon('Download', () => (
  <>
    <Path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
    <Path d="m7 10 5 5 5-5" />
    <Path d="M12 15V3" />
  </>
));

export const Upload = createIcon('Upload', () => (
  <>
    <Path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
    <Path d="m17 8-5-5-5 5" />
    <Path d="M12 3v12" />
  </>
));

export const Copy = createIcon('Copy', () => (
  <>
    <Rect width="14" height="14" x="8" y="8" rx="2" ry="2" />
    <Path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2" />
  </>
));

export const Building2 = createIcon('Building2', () => (
  <>
    <Path d="M6 22V4a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v18Z" />
    <Path d="M6 12H4a2 2 0 0 0-2 2v6a2 2 0 0 0 2 2h2" />
    <Path d="M18 9h2a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2h-2" />
    <Path d="M10 6h4" />
    <Path d="M10 10h4" />
    <Path d="M10 14h4" />
    <Path d="M10 18h4" />
  </>
));

export const ShoppingBag = createIcon('ShoppingBag', () => (
  <>
    <Path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4Z" />
    <Path d="M3 6h18" />
    <Path d="M16 10a4 4 0 0 1-8 0" />
  </>
));

export const Coffee = createIcon('Coffee', () => (
  <>
    <Path d="M10 2v2" />
    <Path d="M14 2v2" />
    <Path d="M6 2v2" />
    <Path d="M17 8h1a4 4 0 0 1 0 8h-1" />
    <Path d="M3 8h14v9a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4Z" />
  </>
));

export const Utensils = createIcon('Utensils', () => (
  <>
    <Path d="M18 2v20" />
    <Path d="M21 2v6a3 3 0 0 1-3 3v0a3 3 0 0 1-3-3V2" />
    <Path d="M12 2v8a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V2" />
    <Path d="M7 2v20" />
  </>
));

export const Store = createIcon('Store', () => (
  <>
    <Path d="m2 7 4.41-4.41A2 2 0 0 1 7.83 2h8.34a2 2 0 0 1 1.42.59L22 7" />
    <Path d="M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8" />
    <Path d="M15 22v-4a2 2 0 0 0-2-2h-2a2 2 0 0 0-2 2v4" />
    <Path d="M2 7h20v5H2z" />
  </>
));

export const Bell = createIcon('Bell', () => (
  <>
    <Path d="M10.268 21a2 2 0 0 0 3.464 0" />
    <Path d="M3.262 15.326A1 1 0 0 0 4 17h16a1 1 0 0 0 .738-1.674C19.41 13.882 18 11.83 18 8A6 6 0 0 0 6 8c0 3.83-1.41 5.882-2.738 7.326z" />
  </>
));

export const Scan = createIcon('Scan', () => (
  <>
    <Path d="M3 7V5a2 2 0 0 1 2-2h2" />
    <Path d="M17 3h2a2 2 0 0 1 2 2v2" />
    <Path d="M21 17v2a2 2 0 0 1-2 2h-2" />
    <Path d="M7 21H5a2 2 0 0 1-2-2v-2" />
  </>
));

export const Fingerprint = createIcon('Fingerprint', () => (
  <>
    <Path d="M12 10a2 2 0 0 0-2 2c0 1.02-.1 2.51-.26 4" />
    <Path d="M14 13.12c0 2.38 0 6.38-1 8.88" />
    <Path d="M17.29 21.02c.12-.6.43-2.3.43-5.02 0-3.31-2.69-6-6-6s-6 2.69-6 6c0 1.1.1 2.2.3 3.3" />
    <Path d="M2 12a10 10 0 0 1 18-6" />
    <Path d="M20 16c.33-.94.5-1.94.5-3a10 10 0 0 0-3.5-7.5" />
    <Path d="M4 14.5A10 10 0 0 1 4 8" />
  </>
));

export const Key = createIcon('Key', () => (
  <>
    <Circle cx="7.5" cy="15.5" r="5.5" />
    <Path d="m21 2-9.6 9.6" />
    <Path d="m15.5 7.5 3 3" />
  </>
));

export const ShieldAlert = createIcon('ShieldAlert', () => (
  <>
    <Path d="M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z" />
    <Path d="M12 8v4" />
    <Path d="M12 16h.01" />
  </>
));

export const ShieldCheck = createIcon('ShieldCheck', () => (
  <>
    <Path d="M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z" />
    <Path d="m9 12 2 2 4-4" />
  </>
));

export const RotateCcw = createIcon('RotateCcw', () => (
  <>
    <Path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8" />
    <Path d="M3 3v5h5" />
  </>
));

export const Mail = createIcon('Mail', () => (
  <>
    <Rect width="20" height="16" x="2" y="4" rx="2" />
    <Path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7" />
  </>
));

export const Phone = createIcon('Phone', () => <Path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z" />);

export const Globe = createIcon('Globe', () => (
  <>
    <Circle cx="12" cy="12" r="10" />
    <Path d="M12 2a14.5 14.5 0 0 0 0 20 14.5 14.5 0 0 0 0-20" />
    <Path d="M2 12h20" />
  </>
));

export const LogOut = createIcon('LogOut', () => (
  <>
    <Path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
    <Path d="m16 17 5-5-5-5" />
    <Path d="M21 12H9" />
  </>
));

export const Sparkles = createIcon('Sparkles', () => (
  <>
    <Path d="M9.937 15.5A2 2 0 0 0 8.5 14.063l-6.135-1.582a.5.5 0 0 1 0-.962L8.5 9.936A2 2 0 0 0 9.937 8.5l1.582-6.135a.5.5 0 0 1 .963 0L14.063 8.5A2 2 0 0 0 15.5 9.937l6.135 1.581a.5.5 0 0 1 0 .964L15.5 14.063a2 2 0 0 0-1.437 1.437l-1.582 6.135a.5.5 0 0 1-.963 0z" />
  </>
));

export const Receipt = createIcon('Receipt', () => (
  <>
    <Path d="M4 2v20l2-1 2 1 2-1 2 1 2-1 2 1 2-1 2 1V2l-2 1-2-1-2 1-2-1-2 1-2-1-2 1Z" />
    <Path d="M16 8H8" />
    <Path d="M16 12H8" />
    <Path d="M13 16H8" />
  </>
));

export const Car = createIcon('Car', () => (
  <>
    <Path d="M19 17h2c.6 0 1-.4 1-1v-3c0-.9-.7-1.7-1.5-1.9C18.7 10.6 16 10 16 10s-1.3-1.4-2.2-2.3c-.5-.4-1.1-.7-1.8-.7H7c-.7 0-1.3.3-1.8.7C4.3 8.6 3 10 3 10s-2.7.6-3.5 1.1C.7 11.3 0 12.1 0 13v3c0 .6.4 1 1 1h2" />
    <Circle cx="7" cy="17" r="2" />
    <Circle cx="17" cy="17" r="2" />
    <Path d="M5 17h2" />
    <Path d="M15 17h2" />
  </>
));

export const Box = createIcon('Box', () => (
  <>
    <Path d="M21 8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16Z" />
    <Path d="m3.3 7 8.7 5 8.7-5" />
    <Path d="M12 22V12" />
  </>
));

export const Film = createIcon('Film', () => (
  <>
    <Rect width="18" height="18" x="3" y="3" rx="2" />
    <Path d="M7 3v18" />
    <Path d="M17 3v18" />
    <Path d="M3 7.5h4" />
    <Path d="M3 12h18" />
    <Path d="M3 16.5h4" />
    <Path d="M17 7.5h4" />
    <Path d="M17 16.5h4" />
  </>
));

export const Briefcase = createIcon('Briefcase', () => (
  <>
    <Path d="M16 20V4a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16" />
    <Rect width="20" height="14" x="2" y="6" rx="2" />
  </>
));

export const DollarSign = createIcon('DollarSign', () => (
  <>
    <Line x1="12" x2="12" y1="2" y2="22" />
    <Path d="M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6" />
  </>
));

export const CircleDollarSign = createIcon('CircleDollarSign', () => (
  <>
    <Circle cx="12" cy="12" r="10" />
    <Path d="M16 8h-6a2 2 0 1 0 0 4h4a2 2 0 1 1 0 4H8" />
    <Path d="M12 6v12" />
  </>
));

export const UtensilsCrossed = Utensils;
export const ShoppingCart = Box;
export const Fuel = Car;

export const AlertTriangle = createIcon('AlertTriangle', () => (
  <>
    <Path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3Z" />
    <Line x1="12" x2="12" y1="9" y2="13" />
    <Line x1="12" x2="12.01" y1="17" y2="17" />
  </>
));

export const Info = createIcon('Info', () => (
  <>
    <Circle cx="12" cy="12" r="10" />
    <Path d="M12 16v-4" />
    <Path d="M12 8h.01" />
  </>
));

export const KeyRound = createIcon('KeyRound', () => (
  <>
    <Path d="M2 18v3c0 .6.4 1 1 1h4v-3h3v-3h2l1.4-1.4a6.5 6.5 0 1 0-4-4Z" />
    <Circle cx="16.5" cy="7.5" r=".5" />
  </>
));

export const Landmark = createIcon('Landmark', () => (
  <>
    <Path d="M3 22h18" />
    <Path d="M6 18v-7" />
    <Path d="M10 18v-7" />
    <Path d="M14 18v-7" />
    <Path d="M18 18v-7" />
    <Path d="M11.119 2.205a2 2 0 0 1 1.762 0l7.84 3.846A.5.5 0 0 1 20.5 7h-17a.5.5 0 0 1-.22-.949z" />
  </>
));

export const UploadCloud = createIcon('UploadCloud', () => (
  <>
    <Path d="M4 14.899A7 7 0 1 1 15.71 8h1.79a4.5 4.5 0 0 1 2.5 8.242" />
    <Path d="M12 12v9" />
    <Path d="m16 16-4-4-4 4" />
  </>
));

export const RefreshCw = createIcon('RefreshCw', () => (
  <>
    <Path d="M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8" />
    <Path d="M21 3v5h-5" />
    <Path d="M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16" />
    <Path d="M8 16H3v5" />
  </>
));

export const Cpu = createIcon('Cpu', () => (
  <>
    <Rect width="12" height="12" x="6" y="6" rx="2" />
    <Path d="M9 18v3" />
    <Path d="M15 18v3" />
    <Path d="M9 3v3" />
    <Path d="M15 3v3" />
    <Path d="M20 9h3" />
    <Path d="M20 15h3" />
    <Path d="M1 9h3" />
    <Path d="M1 15h3" />
  </>
));

export const Code2 = createIcon('Code2', () => (
  <>
    <Path d="m18 16 4-4-4-4" />
    <Path d="m6 8-4 4 4 4" />
    <Path d="m14.5 4-5 16" />
  </>
));

export const Bug = createIcon('Bug', () => (
  <>
    <Rect width="8" height="14" x="8" y="6" rx="4" />
    <Path d="M19 7l-3 2" />
    <Path d="M5 7l3 2" />
    <Path d="M19 19l-3-2" />
    <Path d="M5 19l3-2" />
    <Path d="M20 13h-4" />
  </>
));

export const Sun = createIcon('Sun', () => (
  <>
    <Circle cx="12" cy="12" r="4" />
    <Path d="M12 2v2" />
    <Path d="M12 20v2" />
    <Path d="m4.93 4.93 1.41 1.41" />
    <Path d="m17.66 17.66 1.41 1.41" />
    <Path d="M2 12h2" />
    <Path d="M20 12h2" />
    <Path d="m6.34 17.66-1.41 1.41" />
    <Path d="m19.07 4.93-1.41 1.41" />
  </>
));

export const Moon = createIcon('Moon', () => (
  <Path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z" />
));

export const BellRing = createIcon('BellRing', () => (
  <>
    <Path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9" />
    <Path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" />
    <Path d="M4 2C2.8 3.7 2 5.7 2 8" />
    <Path d="M22 8c0-2.3-.8-4.3-2-6" />
  </>
));

export const Cloud = createIcon('Cloud', () => (
  <Path d="M17.5 19H9a7 7 0 1 1 6.71-9h1.79a4.5 4.5 0 1 1 0 9Z" />
));

export const LifeBuoy = createIcon('LifeBuoy', () => (
  <>
    <Circle cx="12" cy="12" r="10" />
    <Path d="m4.93 4.93 4.24 4.24" />
    <Path d="m14.83 9.17 4.24-4.24" />
    <Path d="m14.83 14.83 4.24 4.24" />
    <Path d="m9.17 14.83-4.24 4.24" />
    <Circle cx="12" cy="12" r="4" />
  </>
));

export const UserCheck = createIcon('UserCheck', () => (
  <>
    <Path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
    <Circle cx="9" cy="7" r="4" />
    <Path d="m16 11 2 2 4-4" />
  </>
));

export const Loader2 = createIcon('Loader2', () => (
  <Path d="M21 12a9 9 0 1 1-6.219-8.56" />
));

export const Users = createIcon('Users', () => (
  <>
    <Path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
    <Circle cx="9" cy="7" r="4" />
    <Path d="M22 21v-2a4 4 0 0 0-3-3.87" />
    <Path d="M16 3.13a4 4 0 0 1 0 7.75" />
  </>
));

export const Share2 = createIcon('Share2', () => (
  <>
    <Circle cx="18" cy="5" r="3" />
    <Circle cx="6" cy="12" r="3" />
    <Circle cx="18" cy="19" r="3" />
    <Line x1="8.59" x2="15.42" y1="13.51" y2="17.49" />
    <Line x1="15.41" x2="8.59" y1="6.51" y2="10.49" />
  </>
));

export const Repeat = createIcon('Repeat', () => (
  <>
    <Path d="m17 2 4 4-4 4" />
    <Path d="M3 11v-1a4 4 0 0 1 4-4h14" />
    <Path d="m7 22-4-4 4-4" />
    <Path d="M21 13v1a4 4 0 0 1-4 4H3" />
  </>
));


