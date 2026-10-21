import { useState, useEffect } from 'react';
import { useFinance } from './hooks/useFinance';
import { useNotifications } from './hooks/useNotifications';
import { TopHeader } from './components/layout/TopHeader';
import { BottomNav, NavTab } from './components/layout/BottomNav';
import { DashboardScreen } from './screens/dashboard/DashboardScreen';
import { ActivityScreen } from './screens/activity/ActivityScreen';
import { AnalyticsScreen } from './screens/analytics/AnalyticsScreen';
import { NotificationScreen } from './screens/notifications/NotificationScreen';
import { AddTransactionDrawer } from './screens/logger/AddTransactionDrawer';
import { LoginScreen } from './screens/auth/LoginScreen';
import { SignupScreen } from './screens/auth/SignupScreen';
import { ForgotPasswordScreen } from './screens/auth/ForgotPasswordScreen';
import { ProfileScreen } from './screens/profile/ProfileScreen';
import { CategoryListScreen } from './screens/profile/CategoryListScreen';
import { PaymentAccountsScreen } from './screens/profile/PaymentAccountsScreen';
import { ProfileSetupScreen } from './screens/profile/ProfileSetupScreen';
import { CurrencySettingsScreen } from './screens/profile/CurrencySettingsScreen';
import { BackupScreen } from './screens/profile/BackupScreen';
import { resetMockDatabase } from './data/data';
import { Transaction } from './domain/models/types';
import { TransactionDetailDrawer } from './screens/activity/TransactionDetailDrawer';
import { EditTransactionDrawer } from './screens/activity/EditTransactionDrawer';
import { AppLoader } from './components/ui/AppLoader';
import { SkeletonScreen } from './components/ui/SkeletonLoader';
import { authApiClient } from './services/api/authApiClient';

// Disable browser scroll restoration so page always starts at top
if (typeof window !== 'undefined' && 'scrollRestoration' in window.history) {
  window.history.scrollRestoration = 'manual';
}

type AuthView = 'login' | 'signup' | 'forgot_password' | 'profile_setup';
type SubViewMode = 'none' | 'categories' | 'accounts' | 'setup' | 'currency' | 'backup';


export function App() {
  const {
    summary,
    transactions,
    accounts,
    categories,
    budgets,
    profile,
    hideBalances,
    toggleHideBalances,
    addTransaction,
    updateTransaction,
    deleteTransaction,
    addAccount,
    deleteAccount,
    addCategory,
    updateCategory,
    deleteCategory,
    setCategoryBudget,
    updateProfile,
    refreshData,
  } = useFinance();

  const {
    notifications,
    unreadCount,
    markAsRead,
    markAllAsRead,
    deleteNotification,
    clearAll,
    notifyTransactionCreated,
  } = useNotifications();

  // Authentication State
  const [isAuthenticated, setIsAuthenticated] = useState<boolean>(() => {
    return localStorage.getItem('is_authenticated') === 'true';
  });
  const [userName, setUserName] = useState<string>(() => {
    return localStorage.getItem('user_name') || 'User';
  });
  const [pendingSignupName, setPendingSignupName] = useState<string>('User');
  const [authView, setAuthView] = useState<AuthView>('login');

  // Modal / In-App Subview State
  const [subView, setSubView] = useState<SubViewMode>('none');
  const [isViewingNotifications, setIsViewingNotifications] = useState<boolean>(false);
  const [activeTab, setActiveTab] = useState<NavTab>('home');
  const [isAddDrawerOpen, setIsAddDrawerOpen] = useState(false);
  const [selectedTxForInspect, setSelectedTxForInspect] = useState<Transaction | null>(null);
  const [editingTxForInspect, setEditingTxForInspect] = useState<Transaction | null>(null);

  // Network Delay & App Loader Demo States
  const [isLoadingScreen, setIsLoadingScreen] = useState(false);
  const [loaderMessage, setLoaderMessage] = useState('Syncing local ledger...');
  const [loaderVariant, setLoaderVariant] = useState<'app' | 'skeleton' | 'fullscreen'>('app');

  const handleTabChangeWithDelay = (tab: NavTab) => {
    if (tab === activeTab && !isLoadingScreen) return;
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
    setIsViewingNotifications(false);
    setSubView('none');

    // Trigger smooth simulated network loading
    setIsLoadingScreen(true);
    if (tab === 'analytics') setLoaderMessage('Calculating financial trends & cash flow...');
    else if (tab === 'activity') setLoaderMessage('Fetching encrypted transaction history...');
    else if (tab === 'profile') setLoaderMessage('Loading security & account settings...');
    else setLoaderMessage('Syncing local ledger & balances...');

    setActiveTab(tab);

    setTimeout(() => {
      setIsLoadingScreen(false);
    }, 450);
  };

  const handleSelectTransactionFromHome = (tx: Transaction) => {
    setSelectedTxForInspect(tx);
  };

  // Ensure top of page is visible immediately on initial render and on every tab/view change
  useEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
    document.documentElement.scrollTop = 0;
    document.body.scrollTop = 0;
  }, [activeTab, authView, isAuthenticated, subView, isViewingNotifications]);

  const handleLoginSuccess = async (name = 'User') => {
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
    const formatted = name.replace(/\b\w/g, (c) => c.toUpperCase());
    setIsAuthenticated(true);
    setUserName(formatted);
    localStorage.setItem('is_authenticated', 'true');
    localStorage.setItem('user_name', formatted);
    setActiveTab('home');
    await refreshData();
  };

  const handleSignupSuccess = (name = 'User') => {
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
    const formatted = name.replace(/\b\w/g, (c) => c.toUpperCase());
    setPendingSignupName(formatted);
    setAuthView('profile_setup');
  };

  const handleLogout = async () => {
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
    try {
      await authApiClient.logout();
    } catch (err) {
      console.warn('Logout API error:', err);
    }
    setIsAuthenticated(false);
    setIsViewingNotifications(false);
    setSubView('none');
    localStorage.removeItem('is_authenticated');
    localStorage.removeItem('user_name');
    localStorage.removeItem('auth_access_token');
    setAuthView('login');
  };

  const handleResetData = async () => {
    resetMockDatabase();
    await refreshData();
  };

  return (
    <div className="min-h-dvh bg-theme-app text-theme-primary selection:bg-violet-500 selection:text-white transition-colors">
      {/* Mobile Frame Container */}
      <main className="mx-auto flex min-h-dvh max-w-[390px] flex-col px-4 pb-28 pt-4">
        {!isAuthenticated ? (
          // Authentication & Onboarding Screen Flows
          <>
            {authView === 'login' && (
              <LoginScreen
                onLoginSuccess={handleLoginSuccess}
                onNavigateSignup={() => setAuthView('signup')}
                onNavigateForgotPassword={() => setAuthView('forgot_password')}
              />
            )}
            {authView === 'signup' && (
              <SignupScreen
                onSignupSuccess={handleSignupSuccess}
                onNavigateLogin={() => setAuthView('login')}
              />
            )}
            {authView === 'forgot_password' && (
              <ForgotPasswordScreen
                onResetSuccess={() => handleLoginSuccess(userName)}
                onNavigateLogin={() => setAuthView('login')}
              />
            )}
            {authView === 'profile_setup' && (
              <ProfileSetupScreen
                initialName={pendingSignupName}
                onComplete={async (profileData) => {
                  await updateProfile(profileData);
                  const effectiveName = profileData.name || pendingSignupName;
                  handleLoginSuccess(effectiveName);
                }}
                onSkip={async () => {
                  await updateProfile({
                    name: pendingSignupName,
                    onboardingCompleted: true,
                  });
                  handleLoginSuccess(pendingSignupName);
                }}
              />
            )}
          </>
        ) : isViewingNotifications ? (
          // Full Notification Screen View
          <NotificationScreen
            notifications={notifications}
            unreadCount={unreadCount}
            onBack={() => setIsViewingNotifications(false)}
            onMarkAsRead={markAsRead}
            onMarkAllAsRead={markAllAsRead}
            onDeleteNotification={deleteNotification}
            onClearAll={clearAll}
            onNavigateToActivity={(transactionId) => {
              if (transactionId) {
                const target = transactions.find((t) => t.id === transactionId);
                if (target) {
                  setSelectedTxForInspect(target);
                }
              } else {
                setIsViewingNotifications(false);
                setActiveTab('activity');
              }
            }}
            onSimulateSms={async (txData, rawSms) => {
              const created = await addTransaction(txData);
              notifyTransactionCreated(created, rawSms);
            }}
          />
        ) : subView === 'categories' ? (
          // Manage & Add Categories Screen
          <CategoryListScreen
            categories={categories}
            budgets={budgets}
            onBack={() => setSubView('none')}
            onAddCategory={async (cat, limitAmount) => {
              const created = await addCategory(cat);
              if (limitAmount) {
                await setCategoryBudget(created.id, limitAmount);
              }
            }}
            onUpdateCategory={async (id, updates, limitAmount) => {
              if (Object.keys(updates).length > 0) {
                await updateCategory(id, updates);
              }
              if (limitAmount !== undefined) {
                await setCategoryBudget(id, limitAmount);
              }
            }}
            onDeleteCategory={async (id) => {
              await deleteCategory(id);
            }}
          />
        ) : subView === 'accounts' ? (
          // Manage & Add Payment Accounts Screen
          <PaymentAccountsScreen
            accounts={accounts}
            onBack={() => setSubView('none')}
            onAddAccount={async (acc) => {
              await addAccount(acc);
            }}
            onDeleteAccount={async (id) => {
              await deleteAccount(id);
            }}
          />
        ) : subView === 'setup' ? (
          // Full Profile Settings Editor
          <ProfileSetupScreen
            initialName={profile?.name || userName}
            onComplete={async (profileData) => {
              await updateProfile(profileData);
              if (profileData.name) {
                setUserName(profileData.name);
                localStorage.setItem('user_name', profileData.name);
              }
              setSubView('none');
            }}
            onSkip={() => setSubView('none')}
          />
        ) : subView === 'currency' ? (
          // Currency & Numbering Settings Screen
          <CurrencySettingsScreen
            onBack={() => setSubView('none')}
          />
        ) : subView === 'backup' ? (
          // Cloud Backup & Security Storage Screen
          <BackupScreen
            onBack={() => setSubView('none')}
            transactions={transactions}
            accounts={accounts}
            categories={categories}
            profile={profile}
          />
        ) : (
          // Authenticated Application Views
          <div className="flex flex-col gap-5">
            {/* Dynamic Screen Views (Screen-specific headers) */}
            {isLoadingScreen ? (
              loaderVariant === 'skeleton' ? (
                <SkeletonScreen title="Loading..." />
              ) : (
                <AppLoader
                  variant={loaderVariant === 'fullscreen' ? 'fullscreen' : 'inline'}
                  title="Updating Screen..."
                  subtitle={loaderMessage}
                />
              )
            ) : (
              <>
                {activeTab === 'home' && (
                  <>
                    <TopHeader
                      userName={profile?.name || userName}
                      hideBalances={hideBalances}
                      onToggleHideBalances={toggleHideBalances}
                      onProfileClick={() => handleTabChangeWithDelay('profile')}
                      onNotificationsClick={() => setIsViewingNotifications(true)}
                      unreadCount={unreadCount}
                    />
                    <DashboardScreen
                      summary={summary}
                      transactions={transactions}
                      budgets={budgets}
                      hideBalances={hideBalances}
                      onOpenAddModal={() => setIsAddDrawerOpen(true)}
                      onNavigate={handleTabChangeWithDelay}
                      onSelectTransaction={handleSelectTransactionFromHome}
                    />
                  </>
                )}

                {activeTab === 'activity' && (
                  <ActivityScreen
                    transactions={transactions}
                    categories={categories}
                    accounts={accounts}
                    hideBalances={hideBalances}
                    onDeleteTransaction={deleteTransaction}
                    onUpdateTransaction={updateTransaction}
                    initialInspectingTransaction={selectedTxForInspect}
                    onClearInitialInspecting={() => setSelectedTxForInspect(null)}
                    onOpenAddModal={() => setIsAddDrawerOpen(true)}
                  />
                )}

                {activeTab === 'analytics' && (
                  <AnalyticsScreen
                    summary={summary}
                    transactions={transactions}
                    categories={categories}
                    accounts={accounts}
                    budgets={budgets}
                    hideBalances={hideBalances}
                    onOpenAddModal={() => setIsAddDrawerOpen(true)}
                    onNavigate={handleTabChangeWithDelay}
                    onSelectTransaction={handleSelectTransactionFromHome}
                    onDeleteTransaction={deleteTransaction}
                    onUpdateTransaction={updateTransaction}
                  />
                )}

                {activeTab === 'profile' && (
                  <ProfileScreen
                    profile={profile}
                    accounts={accounts}
                    categories={categories}
                    hideBalances={hideBalances}
                    onToggleHideBalances={toggleHideBalances}
                    onTestLoader={(variant) => {
                      setLoaderVariant(variant);
                      if (variant === 'app') setLoaderMessage('Syncing encrypted ledger vault...');
                      else if (variant === 'fullscreen') setLoaderMessage('Processing secure transaction sync...');
                      setIsLoadingScreen(true);
                      setTimeout(() => setIsLoadingScreen(false), 2200);
                    }}
                    onUpdateProfile={async (updates) => {
                      const updated = await updateProfile(updates);
                      if (updates.name) {
                        setUserName(updates.name);
                        localStorage.setItem('user_name', updates.name);
                      }
                      return updated;
                    }}
                    onResetData={async () => {
                      setIsLoadingScreen(true);
                      setLoaderMessage('Resetting local ledger database...');
                      await handleResetData();
                      setTimeout(() => setIsLoadingScreen(false), 500);
                    }}
                    onLogout={handleLogout}
                    onNavigateToCategories={() => setSubView('categories')}
                    onNavigateToAccounts={() => setSubView('accounts')}
                    onNavigateToSetup={() => setSubView('setup')}
                    onNavigateToCurrency={() => setSubView('currency')}
                    onNavigateToBackup={() => setSubView('backup')}
                  />
                )}
              </>
            )}
          </div>
        )}

      </main>

      {/* Fixed Bottom Navigation (Only visible when authenticated and not inside subviews) */}
      {isAuthenticated && !isViewingNotifications && subView === 'none' && (
        <BottomNav
          activeTab={activeTab}
          onTabChange={handleTabChangeWithDelay}
          onOpenAddModal={() => setIsAddDrawerOpen(true)}
        />
      )}

      {/* Quick Add Transaction Drawer */}
      {isAuthenticated && (
        <AddTransactionDrawer
          isOpen={isAddDrawerOpen}
          onClose={() => setIsAddDrawerOpen(false)}
          categories={categories}
          accounts={accounts}
          onSave={async (tx) => {
            const created = await addTransaction(tx);
            if (tx.source === 'AUTO_SMS') {
              notifyTransactionCreated(created, tx.rawSmsText);
            }
          }}
        />
      )}

      {/* Global Transaction Detail Drawer (Opens over current active tab / view) */}
      {isAuthenticated && selectedTxForInspect && (
        <TransactionDetailDrawer
          isOpen={!!selectedTxForInspect}
          transaction={selectedTxForInspect}
          categories={categories}
          accounts={accounts}
          hideBalances={hideBalances}
          onEdit={(tx) => {
            setEditingTxForInspect(tx);
            setSelectedTxForInspect(null);
          }}
          onDelete={async (tx) => {
            await deleteTransaction(tx.id);
            setSelectedTxForInspect(null);
          }}
          onClose={() => setSelectedTxForInspect(null)}
        />
      )}

      {/* Global Edit Transaction Drawer */}
      {isAuthenticated && editingTxForInspect && (
        <EditTransactionDrawer
          isOpen={!!editingTxForInspect}
          transaction={editingTxForInspect}
          categories={categories}
          accounts={accounts}
          onSave={async (updates) => {
            if (editingTxForInspect) {
              await updateTransaction(editingTxForInspect.id, updates);
            }
            setEditingTxForInspect(null);
          }}
          onClose={() => setEditingTxForInspect(null)}
        />
      )}
    </div>
  );
}

export default App;
