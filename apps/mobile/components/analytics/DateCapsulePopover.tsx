import React from 'react';
import { Dropdown } from '../ui/Dropdown';
import { Calendar } from '../icons';
import { DatePreset } from '@/domain/models/types';
import { useReferenceData } from '../../context/ReferenceDataContext';

interface DateCapsulePopoverProps {
  timeframe: DatePreset;
  label: string;
  onApply: (preset: DatePreset) => void;
}

export const DateCapsulePopover: React.FC<DateCapsulePopoverProps> = ({
  timeframe,
  label = '',
  onApply,
}) => {
  const { getOptions } = useReferenceData();
  const presets = getOptions('analytics_date_preset')
    .filter((o) => o.value !== 'THIS_WEEK')
    .map((o) => ({
      value: o.value as DatePreset,
      label: o.label,
    }));

  return (
    <Dropdown
      label={label}
      icon={<Calendar size={14} color="#8b5cf6" />}
      options={presets}
      selectedValue={timeframe}
      onSelect={(val) => onApply(val as DatePreset)}
      isActive={true}
      align="right"
    />
  );
};
