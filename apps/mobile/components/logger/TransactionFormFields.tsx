import React from 'react';
import { View, Text, TextInput, Pressable, Platform } from 'react-native';
import { Tag, CreditCard, Calendar, FileText, Pencil } from '../icons';
import { COPY } from '@/constants/copy';

interface TransactionFormFieldsProps {
  merchantName: string;
  onMerchantChange: (text: string) => void;
  categoryName: string;
  onCategoryPress: () => void;
  accountName: string;
  onAccountPress: () => void;
  dateStr: string;
  onDatePress: () => void;
  notes: string;
  onNotesChange: (text: string) => void;
  amountStr: string;
  onEditAmountPress: () => void;
  errors?: Record<string, string>;
  onBlurField?: (field: string) => void;
}

export const TransactionFormFields: React.FC<TransactionFormFieldsProps> = ({
  merchantName,
  onMerchantChange,
  categoryName,
  onCategoryPress,
  accountName,
  onAccountPress,
  dateStr,
  onDatePress,
  notes,
  onNotesChange,
  amountStr,
  onEditAmountPress,
  errors = {},
  onBlurField,
}) => {
  return (
    <View className="gap-y-4">
      {/* Hero Amount Display Row */}
      <View className="items-center justify-center p-4 rounded-3xl bg-slate-900 border border-slate-800 mb-2">
        <Text className="text-slate-400 text-xs font-sans font-medium uppercase tracking-wider mb-1">
          {COPY.activity.logger.formFields.amountLabel}
        </Text>
        <Text className="text-white font-mono text-3xl font-bold mb-2">
          ₹{amountStr || '0'}
        </Text>
        <Pressable
          onPress={onEditAmountPress}
          className="flex-row items-center gap-x-1.5 px-3 py-1 rounded-full bg-slate-800 border border-slate-700 active:scale-95"
        >
          <Pencil size={12} color="#8b5cf6" />
          <Text className="text-violet-400 text-xs font-medium font-sans">
            {COPY.activity.logger.formFields.editAmountCta}
          </Text>
        </Pressable>
      </View>

      {/* Payee / Merchant Name (Mandatory *) */}
      <View>
        <Text className="text-slate-300 text-xs font-medium font-sans mb-1.5">
          {COPY.activity.logger.formFields.merchantLabel} <Text className="text-rose-500 ml-0.5">*</Text>
        </Text>
        <View className="h-12 rounded-xl bg-slate-900 border border-slate-800 px-3.5 flex-row items-center">
          <TextInput
            value={merchantName}
            onChangeText={onMerchantChange}
            onBlur={() => onBlurField?.('merchantName')}
            placeholder={COPY.activity.logger.formFields.merchantPlaceholder}
            placeholderTextColor="#64748b"
            autoComplete="off"
            style={Platform.select({ web: { outlineStyle: 'none' } as any })}
            className="flex-1 text-white text-sm font-sans font-medium outline-none"
          />
        </View>
        {errors.merchantName ? (
          <Text className="text-rose-400 text-xs font-sans mt-1">
            {errors.merchantName}
          </Text>
        ) : null}
      </View>

      {/* Category Selector (Mandatory *) */}
      <View>
        <Text className="text-slate-300 text-xs font-medium font-sans mb-1.5">
          {COPY.activity.logger.formFields.categoryLabel} <Text className="text-rose-500 ml-0.5">*</Text>
        </Text>
        <Pressable
          onPress={onCategoryPress}
          className="h-12 rounded-xl bg-slate-900 border border-slate-800 px-3.5 flex-row items-center justify-between active:scale-98"
        >
          <View className="flex-row items-center gap-x-2.5">
            <Tag size={18} color="#8b5cf6" />
            <Text className="text-white text-sm font-sans font-medium">
              {categoryName || COPY.activity.logger.formFields.categoryFallback}
            </Text>
          </View>
        </Pressable>
      </View>

      {/* Account & Date 2-Column Grid Row */}
      <View className="flex-row gap-x-3">
        {/* Account Selector (Mandatory *) */}
        <View className="flex-1">
          <Text className="text-slate-300 text-xs font-medium font-sans mb-1.5">
            {COPY.activity.logger.formFields.accountLabel} <Text className="text-rose-500 ml-0.5">*</Text>
          </Text>
          <Pressable
            onPress={onAccountPress}
            className="h-12 rounded-xl bg-slate-900 border border-slate-800 px-3 flex-row items-center justify-between active:scale-98"
          >
            <View className="flex-row items-center gap-x-2">
              <CreditCard size={16} color="#38bdf8" />
              <Text className="text-white text-xs font-sans font-medium truncate">
                {accountName || COPY.activity.logger.formFields.accountFallback}
              </Text>
            </View>
          </Pressable>
        </View>

        {/* Date Selector (Mandatory *) */}
        <View className="flex-1">
          <Text className="text-slate-300 text-xs font-medium font-sans mb-1.5">
            {COPY.activity.logger.formFields.dateLabel} <Text className="text-rose-500 ml-0.5">*</Text>
          </Text>
          <Pressable
            onPress={onDatePress}
            className="h-12 rounded-xl bg-slate-900 border border-slate-800 px-3 flex-row items-center justify-between active:scale-98"
          >
            <View className="flex-row items-center gap-x-2">
              <Calendar size={16} color="#34d399" />
              <Text className="text-white font-mono text-xs font-medium">
                {dateStr || COPY.common.dates.placeholderDDMMYYYY}
              </Text>
            </View>
          </Pressable>
        </View>
      </View>

      {/* Notes / Memo (Non-mandatory plain label, NO asterisk, NO (optional) word) */}
      <View>
        <View className="flex-row items-center justify-between mb-1.5">
          <Text className="text-slate-300 text-xs font-medium font-sans">
            {COPY.activity.logger.formFields.notesLabel}
          </Text>
          <Text className="text-slate-500 text-[10px] font-mono">
            {notes.length}/256
          </Text>
        </View>
        <View className="h-12 rounded-xl bg-slate-900 border border-slate-800 px-3.5 flex-row items-center">
          <FileText size={18} color="#64748b" className="mr-2" />
          <TextInput
            value={notes}
            onChangeText={(t) => onNotesChange(t.slice(0, 256))}
            maxLength={256}
            placeholder={COPY.activity.logger.formFields.notesPlaceholder}
            placeholderTextColor="#64748b"
            autoComplete="off"
            style={Platform.select({ web: { outlineStyle: 'none' } as any })}
            className="flex-1 text-white text-sm font-sans font-medium outline-none"
          />
        </View>
      </View>
    </View>
  );
};
