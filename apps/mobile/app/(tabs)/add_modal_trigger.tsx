import React, { useState, useEffect } from 'react';
import { View } from 'react-native';
import { useRouter } from 'expo-router';
import { AddTransactionDrawer } from '@/components/activity/AddTransactionDrawer';
import { SqliteFinanceRepository } from '@/services/SqliteFinanceRepository';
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
      const repo = new SqliteFinanceRepository();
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
