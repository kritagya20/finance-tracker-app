import React, { useState } from 'react';
import { View, Text, TextInput, Pressable, Alert } from 'react-native';
import { DrawerShell } from '../ui/DrawerShell';
import { DrawerHeader } from '../ui/DrawerHeader';
import { submitBugReport } from '@finance-tracker/shared/services/BugReportService';

interface ReportBugDrawerProps {
  visible: boolean;
  onClose: () => void;
}

export const ReportBugDrawer: React.FC<ReportBugDrawerProps> = ({ visible, onClose }) => {
  const [description, setDescription] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSubmit = async () => {
    if (!description.trim()) {
      Alert.alert('Required', 'Please enter a bug description.');
      return;
    }

    setIsSubmitting(true);
    try {
      await submitBugReport({
        featureName: 'Mobile App',
        remarks: description,
      });
      Alert.alert('Report Received', 'Thank you for reporting this issue. Our team is inspecting it.');
      setDescription('');
      onClose();
    } catch {
      Alert.alert('Error', 'Failed to submit bug report. Please try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <DrawerShell
      visible={visible}
      onClose={onClose}
      header={
        <DrawerHeader
          title="Report an Issue"
          subtitle="Direct device diagnostic report"
          onClose={onClose}
        />
      }
    >
      <View className="py-2">
        <Text className="text-slate-300 text-xs font-medium font-sans mb-2">
          Bug Description <Text className="text-rose-500 ml-0.5">*</Text>
        </Text>

        <TextInput
          value={description}
          onChangeText={setDescription}
          multiline
          numberOfLines={4}
          placeholder="Describe what went wrong or steps to reproduce..."
          placeholderTextColor="#64748b"
          className="w-full bg-slate-950 border border-slate-800 rounded-2xl p-4 text-white text-xs font-sans min-h-[120px] mb-6 text-align-top"
        />

        <Pressable
          onPress={handleSubmit}
          disabled={isSubmitting}
          className="w-full h-12 rounded-xl bg-gradient-to-r from-violet-600 to-violet-500 items-center justify-center active:scale-97"
        >
          <Text className="text-white text-sm font-bold font-sans">
            {isSubmitting ? 'Submitting Report...' : 'Submit Diagnostic Report'}
          </Text>
        </Pressable>
      </View>
    </DrawerShell>
  );
};
