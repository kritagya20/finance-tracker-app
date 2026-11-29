import React from 'react';
import { Dropdown } from '../ui/Dropdown';
import { Calendar } from '../icons';
import { DatePreset } from '@/domain/models/types';

interface DateCapsulePopoverProps {
  timeframe: DatePreset;
  label: string;
  onApply: (preset: DatePreset) => void;
}

const PRESETS: { value: DatePreset; label: string }[] = [
  { value: 'THIS_WEEK', label: 'This Week' },
  { value: 'THIS_MONTH', label: 'This Month' },
  { value: 'LAST_MONTH', label: 'Last Month' },
  { value: 'LAST_30_DAYS', label: 'Last 30 Days' },
  { value: 'LAST_90_DAYS', label: 'Last 90 Days' },
  { value: 'THIS_YEAR', label: 'This Year' },
  { value: 'ALL', label: 'All Time' },
];

export const DateCapsulePopover: React.FC<DateCapsulePopoverProps> = ({
  timeframe,
  label = 'Sep 2026',
  onApply,
}) => {
  return (
    <Dropdown
      label={label}
      icon={<Calendar size={14} color="#8b5cf6" />}
      options={PRESETS}
      selectedValue={timeframe}
      onSelect={(val) => onApply(val as DatePreset)}
      isActive={true}
      align="right"
    />
  );
};
