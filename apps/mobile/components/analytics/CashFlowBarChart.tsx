import React from 'react';
import { View, Text, ScrollView } from 'react-native';

interface MonthlyCashFlow {
  month: string;
  incomePaise: number;
  expensePaise: number;
}

const mockAnnualCashFlow: MonthlyCashFlow[] = [
  { month: 'Jan', incomePaise: 8500000, expensePaise: 4200000 },
  { month: 'Feb', incomePaise: 8500000, expensePaise: 3800000 },
  { month: 'Mar', incomePaise: 9200000, expensePaise: 4500000 },
  { month: 'Apr', incomePaise: 8500000, expensePaise: 3100000 },
  { month: 'May', incomePaise: 8500000, expensePaise: 5100000 },
  { month: 'Jun', incomePaise: 8800000, expensePaise: 3900000 },
  { month: 'Jul', incomePaise: 8500000, expensePaise: 3400000 },
  { month: 'Aug', incomePaise: 8500000, expensePaise: 3600000 },
  { month: 'Sep', incomePaise: 8500000, expensePaise: 3245000 },
  { month: 'Oct', incomePaise: 8500000, expensePaise: 0 },
  { month: 'Nov', incomePaise: 8500000, expensePaise: 0 },
  { month: 'Dec', incomePaise: 8500000, expensePaise: 0 },
];

interface CashFlowBarChartProps {
  isYearly?: boolean;
  data?: MonthlyCashFlow[];
}

export const CashFlowBarChart: React.FC<CashFlowBarChartProps> = ({
  isYearly = true,
  data = mockAnnualCashFlow,
}) => {
  const maxValPaise = Math.max(
    ...data.flatMap((d) => [d.incomePaise, d.expensePaise]),
    100000
  );

  return (
    <View className="p-4 rounded-3xl bg-slate-900 border border-slate-800 my-2">
      <View className="flex-row items-center justify-between mb-3">
        <Text className="text-white text-base font-bold font-sans">
          Annual Cash Flow
        </Text>
        <View className="flex-row items-center space-x-3">
          <View className="flex-row items-center space-x-1">
            <View className="size-2.5 rounded-full bg-emerald-400" />
            <Text className="text-slate-400 text-[11px] font-sans">Income</Text>
          </View>
          <View className="flex-row items-center space-x-1">
            <View className="size-2.5 rounded-full bg-rose-400" />
            <Text className="text-slate-400 text-[11px] font-sans">Expense</Text>
          </View>
        </View>
      </View>

      {/* Bar Chart View showing all 12 months when timeframe === YEAR */}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} className="py-2">
        <View className="flex-row items-end space-x-3.5 h-36 pt-4 px-1">
          {data.map((item) => {
            const incomeHeight = Math.max((item.incomePaise / maxValPaise) * 100, 4);
            const expenseHeight = Math.max((item.expensePaise / maxValPaise) * 100, 4);

            return (
              <View key={item.month} className="items-center space-y-1.5">
                <View className="flex-row items-end space-x-1 h-24">
                  {/* Income Bar */}
                  <View
                    className="w-2.5 bg-emerald-400 rounded-t-sm"
                    style={{ height: `${incomeHeight}%` }}
                  />
                  {/* Expense Bar */}
                  <View
                    className="w-2.5 bg-rose-400 rounded-t-sm"
                    style={{ height: `${expenseHeight}%` }}
                  />
                </View>
                <Text className="text-slate-400 text-[11px] font-mono font-semibold">
                  {item.month}
                </Text>
              </View>
            );
          })}
        </View>
      </ScrollView>
    </View>
  );
};
