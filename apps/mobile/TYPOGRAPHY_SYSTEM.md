# Senior UI/UX Typography Standard & Mathematical Font Formula

> **Governing Principle**:  
> **Font FAMILY is 100% objective and governed by a strict mathematical data-type formula.**  
> **Font BOLDNESS (Weight) is hierarchical and determined by visual importance.**  
> There is **ZERO ambiguity** about which font to choose. Engineers and designers never guess or debate font family—the data type strictly dictates the font.

---

## 1. The Central Font Decision Formula

Whenever rendering any text element, ask this **single binary question**:

```
                       [ Text Element / Data Token ]
                                    │
                                    ▼
       Is it QUANTITATIVE, NUMERICAL, TEMPORAL, or CRYPTOGRAPHIC?
                                    │
                ┌───────────────────┴───────────────────┐
                ▼                                       ▼
             [ YES ]                                 [ NO ]
    ┌───────────────────────┐               ┌───────────────────────┐
    │     JETBRAINS MONO    │               │         INTER         │
    │   (Tabular Numerals)  │               │   (Geometric Sans)    │
    └───────────────────────┘               └───────────────────────┘
      • Currency / Paise                      • Page Headings & Titles
      • Mathematical % & Deltas               • Entity Names (Merchant/Cat)
      • Timestamps & Dates                    • Buttons & Interactive Pills
      • MPIN / OTP / Passcodes                • Form Field Labels & Hints
      • Account Numbers (Masks)               • Explanatory Notes & FAQ
      • Cryptographic Hashes/IDs              • Navigation & Status Badges
```

---

## 2. Token-by-Token Mapping Table

| Data Type / Token | Domain | Required Font Family | Example Strings | Strict Reasoning |
| :--- | :--- | :--- | :--- | :--- |
| **Currency & Balances** | Quantitative | `JetBrainsMono-Bold` | `₹1,24,850.00`, `-₹450`, `+₹85,000` | **Tabular Numbers**: Prevents horizontal layout jitter when digits update; aligns decimal points vertically. |
| **Percentages & Rates** | Quantitative | `JetBrainsMono-Bold` | `50%`, `18.4%`, `+12.4% MoM` | Equal character widths preserve symmetry in progress cards and gauges. |
| **Timestamps & Hours** | Quantitative | `JetBrainsMono-Medium` | `28-11-2026, 2:29 am`, `09:45 am` | Fixed character advance prevents colon/hyphen jitter across feed items. |
| **Numeric Calendar Ticks** | Quantitative | `JetBrainsMono-Regular` | `W1`, `W2`, `1`, `15`, `31` | Tabular numbers center reliably inside calendar/chart matrix cells. |
| **Security & MPIN** | Quantitative | `JetBrainsMono-Bold` | `•••• 4012`, `1 2 3 4 5 6` | Equidistant digit spacing for secret PIN and masked card values. |
| **Technical & Enclave IDs** | Quantitative | `JetBrainsMono-Medium` | `tx_uber_today`, `AES-256`, `24 KB` | Monospaced visual anchor for system-generated hashes and telemetry. |
| **Headings & Screen Titles** | Qualitative | `Inter-Bold` | *"Analytics"*, *"Transaction Details"* | Large geometric sans-serif delivers clear screen landmark authority. |
| **Entity / Merchant Names** | Qualitative | `Inter-SemiBold` | *"Starbucks"*, *"Uber Ride"*, *"Groceries"* | High word-shape recognition enables rapid visual scanning of transaction merchants. |
| **UI Buttons & CTAs** | Qualitative | `Inter-SemiBold` | *"Save Changes"*, *"Apply"*, *"Clear all"* | Crisp, confident label rendering inside interactive touch targets. |
| **Filter Pills & Tabs** | Qualitative | `Inter-SemiBold` | *"Axis Bank"*, *"Spending"*, *"Income"* | High legibility at compact 11–12px sizes without text truncation. |
| **Form Labels & Placeholders**| Qualitative | `Inter-Medium` | *"Monthly Net Income (₹) \*"*, *"Payee"* | Differentiates input field labels from the monospaced values entered. |
| **Explanatory Notes & Prose** | Qualitative | `Inter-Regular` | *"Morning commute"*, *"Synced changes"* | Natural human text rhythm for multi-line notes and descriptions. |

---

## 3. Weight (Boldness) Hierarchy Formula

While font family is **strictly deterministic**, boldness defines **information hierarchy**:

```
[Level 1: 700 Bold]     ───> Hero Balances (₹), Screen Titles, Primary CTAs, Key Metrics
[Level 2: 600 SemiBold] ───> Merchant Names, Card Titles, Button Text, Active Filter Chips
[Level 3: 500 Medium]   ───> Form Field Labels, Timestamps, Secondary Badges, Inactive Chips
[Level 4: 400 Regular]  ───> Body Descriptions, Long Notes, Helper Text, Disclaimers
```

---

## 4. Native Mobile (Hermes / Fabric) Invariants

1. **NEVER use CSS font fallback arrays in React Native**:
   - ❌ `fontFamily: ['Inter', 'sans-serif']` (Fails on Android Hermes; causes black-on-black or fallback crash).
   - ✅ Use explicit loaded asset strings: `'Inter-Bold'`, `'Inter-SemiBold'`, `'Inter-Medium'`, `'Inter-Regular'`, `'JetBrainsMono-Bold'`, `'JetBrainsMono-Medium'`, `'JetBrainsMono-Regular'`.
2. **NEVER render `<Text>` without explicit color**:
   - ❌ `<Text>Label</Text>` (Android Yoga defaults unstyled text to `#000000`, causing invisible text on dark background).
   - ✅ Always provide explicit contrast color (`#ffffff`, `#f8fafc`, `#cbd5e1`, `#94a3b8`).
3. **Use Centralized Component**:
   - Import `<AppText variant="...">` from `@/components/ui/AppText` or `getFontFamily(domain, weight)` to automatically enforce the formula.

---

## 5. Central Component Usage Examples

```tsx
import { AppText, getFontFamily } from '@/components/ui/AppText';

// Automatic Formula-Enforced Typography
<AppText variant="amount-hero">₹1,24,850.00</AppText>
<AppText variant="heading">Analytics</AppText>
<AppText variant="title">Starbucks Coffee</AppText>
<AppText variant="amount-table" color="#4ade80">+₹85,000</AppText>
<AppText variant="timestamp">28-11-2026, 2:29 am</AppText>
<AppText variant="label">Monthly Net Income (₹) *</AppText>

// In StyleSheet objects:
const styles = StyleSheet.create({
  amountText: {
    fontFamily: getFontFamily('quantitative', 'bold'), // -> 'JetBrainsMono-Bold'
    fontSize: 16,
    color: '#ffffff',
  },
  merchantText: {
    fontFamily: getFontFamily('qualitative', 'semibold'), // -> 'Inter-SemiBold'
    fontSize: 15,
    color: '#ffffff',
  },
});
```
