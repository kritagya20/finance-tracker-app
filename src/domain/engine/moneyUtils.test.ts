import { formatAdaptiveCardCurrency, rupeesToPaise, paiseToRupees, parseKeypadToPaise, formatCurrency } from './moneyUtils';

/**
 * Unit Test Suite for Financial Precision Engine (IntegerMoney Paise Calculations)
 */
export function runMoneyUtilsTests(): { passed: number; failed: number } {
  let passed = 0;
  let failed = 0;

  function assert(condition: boolean, description: string) {
    if (condition) {
      passed++;
    } else {
      failed++;
      console.error(`[FAIL] ${description}`);
    }
  }

  // 1. Conversion tests
  assert(rupeesToPaise(100.5) === 10050, 'rupeesToPaise(100.5) should equal 10050 paise');
  assert(rupeesToPaise(0) === 0, 'rupeesToPaise(0) should equal 0 paise');
  assert(paiseToRupees(10050) === 100.5, 'paiseToRupees(10050) should equal 100.5 rupees');

  // 2. Keypad Parsing
  assert(parseKeypadToPaise('450') === 45000, 'parseKeypadToPaise("450") should equal 45000 paise');
  assert(parseKeypadToPaise('450.5') === 45050, 'parseKeypadToPaise("450.5") should equal 45050 paise');
  assert(parseKeypadToPaise('450.75') === 45075, 'parseKeypadToPaise("450.75") should equal 45075 paise');
  assert(parseKeypadToPaise('') === 0, 'parseKeypadToPaise("") should equal 0 paise');

  // 3. Currency Formatting
  const stdFormat = formatCurrency(10050, 'INR', true);
  assert(stdFormat.includes('100.50'), 'formatCurrency should format 10050 paise as ₹100.50');

  // 4. Adaptive Currency Formatting
  const paceFormatted = formatAdaptiveCardCurrency(494000, true, undefined, true);
  assert(paceFormatted.includes('4,940'), 'formatAdaptiveCardCurrency for daily pace should format as ₹4,940 without decimals');

  const zeroFormatted = formatAdaptiveCardCurrency(0, true, undefined, true);
  assert(zeroFormatted.includes('0'), 'formatAdaptiveCardCurrency for zero should format as ₹0');

  console.log(`MoneyUtils Tests Completed: ${passed} passed, ${failed} failed.`);
  return { passed, failed };
}

// Execute tests if invoked directly
if (typeof process !== 'undefined' && process.argv && process.argv[1]?.includes('moneyUtils.test')) {
  runMoneyUtilsTests();
}
