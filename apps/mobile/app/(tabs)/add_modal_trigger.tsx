import React, { useState, useEffect } from 'react';
import { View } from 'react-native';
import { useRouter } from 'expo-router';
import { AddTransactionDrawer } from '@/components/activity/AddTransactionDrawer';
import { FinanceService } from '@/services/FinanceService';
import { useTheme } from '@/context/ThemeContext';

export default function AddModalTrigger() {
  const router = useRouter();
  const { colors } = useTheme();
  const [isOpen, setIsOpen] = useState(true);

  const handleClose = () => {
    setIsOpen(false);
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/(tabs)');
    }
  };

  const handleAdd = async (newTx: any) => {
    try {
      const repo = FinanceService.getRepo();
      await repo.addTransaction(newTx);
    } catch {
      // fallback
    }
    handleClose();
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.bgApp }}>
      <AddTransactionDrawer
        isOpen={isOpen}
        onClose={handleClose}
        onAdd={handleAdd}
        onTransactionCreated={handleClose}
        defaultType="EXPENSE"
      />
    </View>
  );
}
