import { chromium } from 'playwright';
import fs from 'fs';
import path from 'path';

const FRONTEND_URL = process.env.FRONTEND_URL || 'http://127.0.0.1:5173';
const MOBILE_URL = process.env.MOBILE_URL || 'http://127.0.0.1:8081';
const OUTPUT_DIR = path.resolve('artifacts/visual-parity');
const ARTIFACTS_BRAIN_DIR = '/Users/kritagyasinghchouhan/.gemini/antigravity/brain/9348881c-fd31-49d0-90d7-ad73bccc51f4';

fs.mkdirSync(path.join(OUTPUT_DIR, 'screenshots/frontend'), { recursive: true });
fs.mkdirSync(path.join(OUTPUT_DIR, 'screenshots/mobile'), { recursive: true });

const VIEWPORTS = {
  mobile: { width: 393, height: 852, deviceScaleFactor: 2 },
  desktop: { width: 1280, height: 800, deviceScaleFactor: 1 },
};

export const SCENARIOS = [
  {
    id: '01_auth_login',
    title: 'Authentication / Login Screen',
    description: 'Shield icon with online badge, Welcome text, Email/Mobile input, 6-cell MPIN input, Log In CTA, Biometric Face ID row, Sign up link',
    routeFrontend: '/',
    routeMobile: '/(auth)',
    prepareAuth: false,
    actionFrontend: async (page) => {
      await page.waitForTimeout(600);
    },
    actionMobile: async (page) => {
      await page.waitForTimeout(600);
    },
  },
  {
    id: '02_home_dashboard',
    title: 'Dashboard / Home Screen - Default View',
    description: 'TopHeader ("Namaste, [Name]" + Eye toggle + Bell unread badge), Total Balance with Dual Cash Flow Cards (Income in Emerald + Spent in Rose), Spending Pace velocity card, Recent Activity feed',
    routeFrontend: '/',
    routeMobile: '/(tabs)',
    prepareAuth: true,
    actionFrontend: async (page) => {
      await page.waitForTimeout(800);
    },
    actionMobile: async (page) => {
      await page.waitForTimeout(800);
    },
  },
  {
    id: '03_home_hide_balances',
    title: 'Dashboard - Masked / Hidden Balances State',
    description: 'Strict balance masking ("₹ ••••••" and "••••••") across Hero Balance, Cash Flow sub-cards, Spending Pace daily velocity, and transaction feed items',
    routeFrontend: '/',
    routeMobile: '/(tabs)',
    prepareAuth: true,
    actionFrontend: async (page) => {
      await page.waitForTimeout(800);
      const eyeBtn = page.locator('button[aria-label*="alance"]').first();
      if (await eyeBtn.count() > 0) {
        await eyeBtn.click();
        await page.waitForTimeout(500);
      }
    },
    actionMobile: async (page) => {
      await page.waitForTimeout(800);
      const eyeBtn = page.locator('[role="button"][aria-label*="alance"], [role="button"][aria-label*="alances"]').first();
      if (await eyeBtn.count() > 0) {
        await eyeBtn.click();
        await page.waitForTimeout(500);
      }
    },
  },
  {
    id: '04_activity_feed',
    title: 'Activity Screen - Default Transaction List',
    description: 'Activity header with CSV download button, search bar, horizontal dropdown filter pills (Type, Date, Source, Category), swipe hint pill, grouped transactions with mono amounts',
    routeFrontend: '/',
    routeMobile: '/(tabs)/activity',
    prepareAuth: true,
    actionFrontend: async (page) => {
      const actBtn = page.locator('nav button:has-text("Activity")').first();
      if (await actBtn.count() > 0) {
        await actBtn.click();
        await page.waitForTimeout(800);
      }
    },
    actionMobile: async (page) => {
      await page.waitForTimeout(800);
    },
  },
  {
    id: '05_activity_filter_type_dropdown',
    title: 'Activity Screen - Type Filter Dropdown Open',
    description: 'Anchored floating popover menu showing All, Debit, Credit, Transfer with active checkmark and violet highlight',
    routeFrontend: '/',
    routeMobile: '/(tabs)/activity',
    prepareAuth: true,
    actionFrontend: async (page) => {
      const actBtn = page.locator('nav button:has-text("Activity")').first();
      if (await actBtn.count() > 0) {
        await actBtn.click();
        await page.waitForTimeout(600);
      }
      const typeBtn = page.locator('button:has-text("Type:")').first();
      if (await typeBtn.count() > 0) {
        await typeBtn.click();
        await page.waitForTimeout(400);
      }
    },
    actionMobile: async (page) => {
      await page.waitForTimeout(800);
      const typeBtn = page.locator('[role="button"]:has-text("Type: All")').first();
      if (await typeBtn.count() > 0) {
        await typeBtn.click();
        await page.waitForTimeout(500);
      }
    },
  },
  {
    id: '06_activity_transaction_detail',
    title: 'Activity Screen - Transaction Detail Drawer',
    description: 'Bottom sheet / drawer showing merchant title, large colored amount, date, source badge, category icon, and Edit / Delete actions',
    routeFrontend: '/',
    routeMobile: '/(tabs)/activity',
    prepareAuth: true,
    actionFrontend: async (page) => {
      const actBtn = page.locator('nav button:has-text("Activity")').first();
      if (await actBtn.count() > 0) {
        await actBtn.click();
        await page.waitForTimeout(600);
      }
      const firstTx = page.locator('ul li, li').first();
      if (await firstTx.count() > 0) {
        await firstTx.click();
        await page.waitForTimeout(600);
      }
    },
    actionMobile: async (page) => {
      await page.waitForTimeout(800);
      const txBtn = page.locator('[role="button"][aria-label*="Transaction"]').first();
      if (await txBtn.count() > 0) {
        await txBtn.click();
        await page.waitForTimeout(600);
      }
    },
  },
  {
    id: '07_analytics_spending',
    title: 'Analytics Screen - Spending Domain Tab',
    description: 'Timeframe capsule dropdown (Sep 2026), 4 domain tabs [Spending, Income, Trends, Habits], Safe-to-Spend pace gauge, Category donut dial, Needs/Wants 50/30/20 capsule, Budget envelopes',
    routeFrontend: '/',
    routeMobile: '/(tabs)/analytics',
    prepareAuth: true,
    actionFrontend: async (page) => {
      const anaBtn = page.locator('nav button:has-text("Analytics")').first();
      if (await anaBtn.count() > 0) {
        await anaBtn.click();
        await page.waitForTimeout(800);
      }
    },
    actionMobile: async (page) => {
      await page.waitForTimeout(800);
    },
  },
  {
    id: '08_analytics_timeframe_popover',
    title: 'Analytics Screen - Timeframe Dropdown Popover',
    description: 'Anchored popover menu showing This Week, This Month, Last Month, Last 30 Days, Last 90 Days, This Year with checkmark on active item',
    routeFrontend: '/',
    routeMobile: '/(tabs)/analytics',
    prepareAuth: true,
    actionFrontend: async (page) => {
      const anaBtn = page.locator('nav button:has-text("Analytics")').first();
      if (await anaBtn.count() > 0) {
        await anaBtn.click();
        await page.waitForTimeout(600);
      }
      const tfBtn = page.locator('button:has-text("Sep 2026"), button:has-text("This Month")').first();
      if (await tfBtn.count() > 0) {
        await tfBtn.click();
        await page.waitForTimeout(400);
      }
    },
    actionMobile: async (page) => {
      await page.waitForTimeout(800);
      const tfBtn = page.locator('[role="button"]:has-text("Sep 2026")').first();
      if (await tfBtn.count() > 0) {
        await tfBtn.click();
        await page.waitForTimeout(500);
      }
    },
  },
  {
    id: '09_analytics_income_tab',
    title: 'Analytics Screen - Income Domain Tab',
    description: 'Savings rate ring gauge, cash flow bar chart, top income sources and velocity breakdown',
    routeFrontend: '/',
    routeMobile: '/(tabs)/analytics',
    prepareAuth: true,
    actionFrontend: async (page) => {
      const anaBtn = page.locator('nav button:has-text("Analytics")').first();
      if (await anaBtn.count() > 0) {
        await anaBtn.click();
        await page.waitForTimeout(600);
      }
      const incomeTab = page.locator('button:has-text("Income")').first();
      if (await incomeTab.count() > 0) {
        await incomeTab.click();
        await page.waitForTimeout(600);
      }
    },
    actionMobile: async (page) => {
      await page.waitForTimeout(800);
      const incomeTab = page.locator('[role="button"][aria-label="Income"], [role="button"]:has-text("Income")').first();
      if (await incomeTab.count() > 0) {
        await incomeTab.click();
        await page.waitForTimeout(600);
      }
    },
  },
  {
    id: '10_analytics_habits_tab',
    title: 'Analytics Screen - Habits & Spending Calendar Tab',
    description: 'Spending streaks, consistency stats, monthly spending heatmap calendar with daily burn color coding',
    routeFrontend: '/',
    routeMobile: '/(tabs)/analytics',
    prepareAuth: true,
    actionFrontend: async (page) => {
      const anaBtn = page.locator('nav button:has-text("Analytics")').first();
      if (await anaBtn.count() > 0) {
        await anaBtn.click();
        await page.waitForTimeout(600);
      }
      const habitsTab = page.locator('button:has-text("Habits")').first();
      if (await habitsTab.count() > 0) {
        await habitsTab.click();
        await page.waitForTimeout(600);
      }
    },
    actionMobile: async (page) => {
      await page.waitForTimeout(800);
      const habitsTab = page.locator('[role="button"][aria-label="Habits"], [role="button"]:has-text("Habits")').first();
      if (await habitsTab.count() > 0) {
        await habitsTab.click();
        await page.waitForTimeout(600);
      }
    },
  },
  {
    id: '11_profile_main',
    title: 'Profile & Settings Screen',
    description: 'Profile summary card, feature highlights carousel, settings rows (Accounts, Categories, Currency, Security, Backup/Vault, Report Bug, About), and Sign Out button',
    routeFrontend: '/',
    routeMobile: '/(tabs)/profile',
    prepareAuth: true,
    actionFrontend: async (page) => {
      const profBtn = page.locator('nav button:has-text("Profile")').first();
      if (await profBtn.count() > 0) {
        await profBtn.click();
        await page.waitForTimeout(800);
      }
    },
    actionMobile: async (page) => {
      await page.waitForTimeout(800);
    },
  },
  {
    id: '12_add_transaction_drawer',
    title: 'Add Transaction Drawer (Center Tab Bar Trigger)',
    description: 'Full-featured transaction drawer with Expense/Income/Transfer segmented tabs, Amount keypad input, Category picker trigger, Account selector, Date, and Notes',
    routeFrontend: '/',
    routeMobile: '/(tabs)',
    prepareAuth: true,
    actionFrontend: async (page) => {
      const addTrigger = page.locator('nav button').nth(2);
      if (await addTrigger.count() > 0) {
        await addTrigger.click();
        await page.waitForTimeout(600);
      }
    },
    actionMobile: async (page) => {
      await page.waitForTimeout(800);
      const addTrigger = page.locator('[role="button"][aria-label="Add transaction"]').first();
      if (await addTrigger.count() > 0) {
        await addTrigger.click();
        await page.waitForTimeout(600);
      }
    },
  },
  {
    id: '13_profile_accounts',
    title: 'Profile - Payment Accounts Screen',
    description: 'Payment accounts management with tabs (ALL, BANK, CARD, WALLET), search input, add account button, balance cards, and delete triggers',
    routeFrontend: '/',
    routeMobile: '/(tabs)/profile/accounts',
    prepareAuth: true,
    actionFrontend: async (page) => {
      const profBtn = page.locator('nav button:has-text("Profile")').first();
      if (await profBtn.count() > 0) {
        await profBtn.click();
        await page.waitForTimeout(600);
      }
      const accRow = page.locator('button:has-text("Payment Options")').first();
      if (await accRow.count() > 0) {
        await accRow.click();
        await page.waitForTimeout(800);
      }
    },
    actionMobile: async (page) => {
      await page.waitForTimeout(1000);
    },
  },
  {
    id: '14_profile_categories',
    title: 'Profile - Categories & Budgets Screen',
    description: 'Categories management with tabs (ALL, EXPENSE, INCOME), search bar, add category CTA, budget progress bars, and edit modal trigger',
    routeFrontend: '/',
    routeMobile: '/(tabs)/profile/categories',
    prepareAuth: true,
    actionFrontend: async (page) => {
      const profBtn = page.locator('nav button:has-text("Profile")').first();
      if (await profBtn.count() > 0) {
        await profBtn.click();
        await page.waitForTimeout(600);
      }
      const catRow = page.locator('button:has-text("Categories")').first();
      if (await catRow.count() > 0) {
        await catRow.click();
        await page.waitForTimeout(800);
      }
    },
    actionMobile: async (page) => {
      await page.waitForTimeout(1000);
    },
  },
  {
    id: '15_profile_currency',
    title: 'Profile - Currency & Numbering Settings Screen',
    description: 'Numbering format selectors (Indian System vs International System), search input, and supported currencies list with active checkmark',
    routeFrontend: '/',
    routeMobile: '/(tabs)/profile/currency',
    prepareAuth: true,
    actionFrontend: async (page) => {
      const profBtn = page.locator('nav button:has-text("Profile")').first();
      if (await profBtn.count() > 0) {
        await profBtn.click();
        await page.waitForTimeout(600);
      }
      const currRow = page.locator('button:has-text("Currency & Numbering")').first();
      if (await currRow.count() > 0) {
        await currRow.click();
        await page.waitForTimeout(800);
      }
    },
    actionMobile: async (page) => {
      await page.waitForTimeout(1000);
    },
  },
  {
    id: '16_profile_backup',
    title: 'Profile - Backup Data & Vault Screen',
    description: 'Zero-knowledge backup status card with pulsing dot, backup trigger simulation, export JSON snapshot CTA, and auto-sync toggle',
    routeFrontend: '/',
    routeMobile: '/(tabs)/profile/backup',
    prepareAuth: true,
    actionFrontend: async (page) => {
      const profBtn = page.locator('nav button:has-text("Profile")').first();
      if (await profBtn.count() > 0) {
        await profBtn.click();
        await page.waitForTimeout(600);
      }
      const backupRow = page.locator('button:has-text("Backup Data")').first();
      if (await backupRow.count() > 0) {
        await backupRow.click();
        await page.waitForTimeout(800);
      }
    },
    actionMobile: async (page) => {
      await page.waitForTimeout(1000);
    },
  },
  {
    id: '17_profile_edit_details',
    title: 'Profile - Edit Account Details Drawer Open',
    description: 'Bottom sheet drawer with Full Name, Email Address validation, read-only registered mobile number with lock icon, and Save Changes CTA',
    routeFrontend: '/',
    routeMobile: '/(tabs)/profile',
    prepareAuth: true,
    actionFrontend: async (page) => {
      const profBtn = page.locator('nav button:has-text("Profile")').first();
      if (await profBtn.count() > 0) {
        await profBtn.click();
        await page.waitForTimeout(600);
      }
      const editBtn = page.locator('button[aria-label="Edit Account Details"]').first();
      if (await editBtn.count() > 0) {
        await editBtn.click();
        await page.waitForTimeout(600);
      }
    },
    actionMobile: async (page) => {
      await page.waitForTimeout(800);
      const editBtn = page.locator('[role="button"][aria-label="Edit Account Details"]').first();
      if (await editBtn.count() > 0) {
        await editBtn.click();
        await page.waitForTimeout(600);
      }
    },
  },
];

async function bypassLoginIfNecessary(page, targetName) {
  try {
    await page.evaluate(() => {
      localStorage.setItem('is_authenticated', 'true');
      localStorage.setItem('auth_token', 'local_jwt_token_sample');
      sessionStorage.setItem('is_authenticated', 'true');
    });
  } catch (err) {
    // ignore
  }
}

async function captureScenario(browser, scenario, viewportMode) {
  const vp = VIEWPORTS[viewportMode];
  console.log(`\n📸 Capturing Scenario [${scenario.id}] on ${viewportMode.toUpperCase()} viewport...`);

  const results = {
    scenarioId: scenario.id,
    title: scenario.title,
    description: scenario.description,
    viewport: viewportMode,
    frontendImg: null,
    mobileImg: null,
    status: 'PENDING',
    differences: [],
  };

  // 1. Capture Frontend
  const contextFront = await browser.newContext({ viewport: vp });
  const pageFront = await contextFront.newPage();
  try {
    await pageFront.goto(`${FRONTEND_URL}${scenario.routeFrontend}`, { timeout: 10000, waitUntil: 'domcontentloaded' });
    if (scenario.prepareAuth) {
      await bypassLoginIfNecessary(pageFront, 'frontend');
      await pageFront.goto(`${FRONTEND_URL}${scenario.routeFrontend}`, { timeout: 10000, waitUntil: 'domcontentloaded' });
    }
    if (scenario.actionFrontend) {
      await scenario.actionFrontend(pageFront);
    }
    const frontPath = path.join(OUTPUT_DIR, `screenshots/frontend/${scenario.id}_${viewportMode}.png`);
    await pageFront.screenshot({ path: frontPath });
    results.frontendImg = frontPath;

    // Copy to brain artifacts dir for instant accessibility
    const frontBrainPath = path.join(ARTIFACTS_BRAIN_DIR, `front_${scenario.id}.png`);
    fs.copyFileSync(frontPath, frontBrainPath);
  } catch (err) {
    console.warn(`  ⚠️ Frontend capture failed for ${scenario.id}:`, err.message);
  } finally {
    await contextFront.close();
  }

  // 2. Capture Mobile Web
  const contextMobile = await browser.newContext({ viewport: vp });
  const pageMobile = await contextMobile.newPage();
  try {
    await pageMobile.goto(`${MOBILE_URL}${scenario.routeMobile}`, { timeout: 10000, waitUntil: 'domcontentloaded' });
    if (scenario.prepareAuth) {
      await bypassLoginIfNecessary(pageMobile, 'mobile');
      await pageMobile.goto(`${MOBILE_URL}${scenario.routeMobile}`, { timeout: 10000, waitUntil: 'domcontentloaded' });
    }
    if (scenario.actionMobile) {
      await scenario.actionMobile(pageMobile);
    }
    const mobilePath = path.join(OUTPUT_DIR, `screenshots/mobile/${scenario.id}_${viewportMode}.png`);
    await pageMobile.screenshot({ path: mobilePath });
    results.mobileImg = mobilePath;

    // Copy to brain artifacts dir for instant accessibility
    const mobileBrainPath = path.join(ARTIFACTS_BRAIN_DIR, `mobile_${scenario.id}.png`);
    fs.copyFileSync(mobilePath, mobileBrainPath);
  } catch (err) {
    console.warn(`  ⚠️ Mobile capture failed for ${scenario.id}:`, err.message);
  } finally {
    await contextMobile.close();
  }

  results.status = (results.frontendImg && results.mobileImg) ? 'CAPTURED' : 'PARTIAL';
  return results;
}

function generateHtmlReport(allResults) {
  const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <title>Visual Parity Comparison: Frontend vs Native Mobile</title>
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; background: #020617; color: #f8fafc; margin: 0; padding: 24px; }
    h1 { font-size: 24px; font-weight: 700; color: #c084fc; margin-bottom: 8px; }
    p.subtitle { color: #94a3b8; font-size: 14px; margin-bottom: 32px; }
    .scenario-card { background: #0f172a; border: 1px solid #1e293b; border-radius: 16px; padding: 20px; margin-bottom: 28px; }
    .scenario-header { display: flex; justify-content: space-between; align-items: center; margin-bottom: 12px; }
    .scenario-title { font-size: 18px; font-weight: 700; color: #f8fafc; }
    .scenario-desc { font-size: 13px; color: #94a3b8; margin-bottom: 16px; line-height: 1.5; }
    .preview-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 20px; }
    .preview-column { display: flex; flex-direction: column; align-items: center; background: #020617; border: 1px solid #1e293b; border-radius: 12px; padding: 12px; }
    .preview-label { font-size: 12px; font-weight: 700; text-transform: uppercase; letter-spacing: 1px; color: #818cf8; margin-bottom: 8px; }
    .preview-img { max-width: 100%; border-radius: 8px; border: 1px solid #334155; }
    .badge-ok { background: rgba(16, 185, 129, 0.15); color: #34d399; border: 1px solid rgba(16, 185, 129, 0.3); padding: 4px 10px; border-radius: 20px; font-size: 11px; font-weight: 700; }
  </style>
</head>
<body>
  <h1>Visual Parity Audit Report</h1>
  <p class="subtitle">Side-by-side automated comparison across Web Frontend (React 19) and Mobile Application (React Native / Expo)</p>

  ${allResults.map((r) => `
    <div class="scenario-card">
      <div class="scenario-header">
        <div class="scenario-title">${r.title}</div>
        <span class="badge-ok">${r.status}</span>
      </div>
      <div class="scenario-desc">${r.description}</div>
      <div class="preview-grid">
        <div class="preview-column">
          <span class="preview-label">Web Frontend (src/)</span>
          ${r.frontendImg ? `<img src="${path.relative(OUTPUT_DIR, r.frontendImg)}" class="preview-img" />` : '<p style="color:#f43f5e">Screenshot unavailable</p>'}
        </div>
        <div class="preview-column">
          <span class="preview-label">Native Mobile App (apps/mobile/)</span>
          ${r.mobileImg ? `<img src="${path.relative(OUTPUT_DIR, r.mobileImg)}" class="preview-img" />` : '<p style="color:#f43f5e">Screenshot unavailable</p>'}
        </div>
      </div>
    </div>
  `).join('\n')}
</body>
</html>`;

  fs.writeFileSync(path.join(OUTPUT_DIR, 'report.html'), html, 'utf8');
  console.log(`\n✅ Visual Parity HTML Report generated at: ${path.join(OUTPUT_DIR, 'report.html')}`);
}

async function main() {
  console.log('🚀 Starting Visual Parity Crawler...');
  const filterArg = process.env.SCENARIO_FILTER || process.argv[2];
  const scenariosToRun = filterArg
    ? SCENARIOS.filter((s) => s.id.includes(filterArg))
    : SCENARIOS;

  console.log(`📋 Running ${scenariosToRun.length} scenario(s)...`);
  const browser = await chromium.launch();
  const allResults = [];

  for (const scenario of scenariosToRun) {
    const res = await captureScenario(browser, scenario, 'mobile');
    allResults.push(res);
  }

  await browser.close();
  generateHtmlReport(allResults);
  console.log('🎉 Visual Parity Run Complete!');
}

main().catch((err) => {
  console.error('Fatal crawler error:', err);
  process.exit(1);
});
