import { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  BarChart2,
  Info,
  Moon,
  Receipt,
  Scale,
  Scissors,
  Settings,
  Share2,
  Sun,
} from 'lucide-react';
import { api } from './api';
import { BalancesTab } from './components/BalancesTab';
import { EmptyGroupOnboarding } from './components/EmptyGroupOnboarding';
import { ExpensesTab } from './components/ExpensesTab';
import { GroupsModal } from './components/GroupsModal';
import { SettingsTab } from './components/SettingsTab';
import { SplashScreen } from './components/SplashScreen';
import { ActivityTab, InformationTab, StatsTab } from './components/StatsAndActivityTabs';
import type {
  ActivityEntry,
  BalancesResponse,
  CurrencyOption,
  Expense,
  GroupDetail,
  GroupSummary,
  RecurrenceKind,
  SplitMode,
  StatsResponse,
} from './types';

type TabKey = 'expenses' | 'balances' | 'information' | 'stats' | 'activity' | 'settings';

const TABS: Array<{ key: TabKey; label: string; Icon: typeof Receipt }> = [
  { key: 'expenses', label: 'Expenses', Icon: Receipt },
  { key: 'balances', label: 'Balances', Icon: Scale },
  { key: 'information', label: 'Information', Icon: Info },
  { key: 'stats', label: 'Stats', Icon: BarChart2 },
  { key: 'activity', label: 'Activity', Icon: Activity },
  { key: 'settings', label: 'Settings', Icon: Settings },
];

export default function App({ skipSplash = false }: { skipSplash?: boolean }) {
  const [showSplash, setShowSplash] = useState(!skipSplash);
  const [darkMode, setDarkMode] = useState(true);
  const [activeTab, setActiveTab] = useState<TabKey>('expenses');
  const [currencies, setCurrencies] = useState<CurrencyOption[]>([
    { code: 'INR', name: 'Indian Rupee (INR)', symbol: '₹', minor_units: 2 },
  ]);
  const [categories, setCategories] = useState<string[]>(['General']);
  const [groups, setGroups] = useState<GroupSummary[]>([]);
  const [group, setGroup] = useState<GroupDetail | null>(null);
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [balances, setBalances] = useState<BalancesResponse | null>(null);
  const [stats, setStats] = useState<StatsResponse | null>(null);
  const [activity, setActivity] = useState<ActivityEntry[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [payerFilter, setPayerFilter] = useState('');
  const [showGroupsModal, setShowGroupsModal] = useState(false);
  const [shareToast, setShareToast] = useState(false);
  const [activeUserId, setActiveUserId] = useState<string>('');
  const [loadError, setLoadError] = useState('');
  const [ready, setReady] = useState(false);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', darkMode);
  }, [darkMode]);

  const loadGroupData = useCallback(async (groupId: string, q = '', category = '', paidById = '') => {
    const [grpRes, expRes, balRes, statsRes, actRes] = await Promise.all([
      api.getGroup(groupId),
      api.listExpenses(groupId, q, category, paidById),
      api.getBalances(groupId),
      api.getStats(groupId),
      api.getActivity(groupId),
    ]);
    setGroup(grpRes);
    setExpenses(expRes.expenses);
    setBalances(balRes);
    setStats(statsRes);
    setActivity(actRes.activity);
    setActiveUserId(localStorage.getItem(`equiledger_active_user_${groupId}`) || '');
  }, []);

  const bootstrap = useCallback(async () => {
    try {
      const [metaRes, listRes] = await Promise.all([api.getMeta(), api.listGroups()]);
      setCurrencies(metaRes.currencies);
      setCategories(metaRes.categories);
      setGroups(listRes.groups);
      if (listRes.groups.length > 0) {
        await loadGroupData(listRes.groups[0].id);
      } else {
        setGroup(null);
      }
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Unable to connect to EquiLedger API');
    } finally {
      setReady(true);
    }
  }, [loadGroupData]);

  useEffect(() => {
    bootstrap();
  }, [bootstrap]);

  useEffect(() => {
    if (!group) return;
    api.listExpenses(group.id, searchQuery, categoryFilter, payerFilter).then((res) => setExpenses(res.expenses));
  }, [group?.id, searchQuery, categoryFilter, payerFilter]);

  const refreshActive = async (targetId?: string) => {
    const id = targetId ?? group?.id;
    if (!id) return;
    const listRes = await api.listGroups();
    setGroups(listRes.groups);
    await loadGroupData(id, searchQuery, categoryFilter, payerFilter);
  };

  const handleShare = async () => {
    if (!balances) return;
    try {
      await navigator.clipboard?.writeText(balances.whatsapp_summary);
    } catch {
      // ignore clipboard errors in restricted browsers
    }
    setShareToast(true);
    setTimeout(() => setShareToast(false), 2000);
  };

  const handleSplashDone = useCallback(() => {
    setShowSplash(false);
  }, []);

  return (
    <div className="min-h-screen bg-zinc-50 text-zinc-900 dark:bg-zinc-950 dark:text-zinc-100 transition-colors">
      {showSplash && <SplashScreen onComplete={handleSplashDone} />}

      <header className="sticky top-0 z-30 border-b border-zinc-200 dark:border-zinc-800 bg-white/95 dark:bg-zinc-950/95 backdrop-blur">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-4 py-3">
          <button
            type="button"
            onClick={() => setActiveTab('expenses')}
            className="flex items-center gap-2 text-left"
          >
            <Scissors className="h-5 w-5 text-emerald-500" />
            <span className="text-lg font-bold tracking-tight text-emerald-500">EquiLedger</span>
          </button>

          <div className="flex items-center gap-4 text-sm">
            {groups.length > 0 && (
              <button
                type="button"
                onClick={() => setShowGroupsModal(true)}
                className="font-medium text-emerald-500 hover:text-emerald-400"
              >
                Groups
              </button>
            )}
            <button
              type="button"
              aria-label="Toggle theme"
              onClick={() => setDarkMode((d) => !d)}
              className="rounded-md p-1.5 text-emerald-500 hover:bg-zinc-100 dark:hover:bg-zinc-900"
            >
              {darkMode ? <Moon className="h-4 w-4" /> : <Sun className="h-4 w-4" />}
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-3xl px-4 py-7">
        {loadError && (
          <div className="mb-4 rounded-md border border-rose-500/40 bg-rose-500/10 p-3 text-sm text-rose-400">
            {loadError}
          </div>
        )}

        {ready && !group ? (
          <EmptyGroupOnboarding
            currencies={currencies}
            onCreateGroup={async (payload) => {
              const created = await api.createGroup(payload);
              await refreshActive(created.id);
              setActiveTab('expenses');
            }}
            onImportSnapshot={async (snapshot) => {
              const restored = await api.importGroupSnapshot(snapshot);
              await refreshActive(restored.id);
              setActiveTab('expenses');
            }}
          />
        ) : group ? (
          <div className="animate-workspace-in space-y-5">
            <div>
              <h1 className="text-2xl font-bold tracking-tight mb-3">{group.name}</h1>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <nav
                  role="tablist"
                  aria-label="Group sections"
                  className="inline-flex flex-wrap items-center gap-1 rounded-lg bg-zinc-200/80 dark:bg-zinc-900 p-1 border border-zinc-300 dark:border-zinc-800"
                >
                  {TABS.map(({ key, label, Icon }) => {
                    const selected = activeTab === key;
                    return (
                      <button
                        key={key}
                        role="tab"
                        aria-selected={selected}
                        type="button"
                        onClick={() => setActiveTab(key)}
                        className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                          selected
                            ? 'bg-white dark:bg-zinc-950 text-zinc-950 dark:text-white shadow-sm'
                            : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200'
                        }`}
                      >
                        <Icon className="h-3.5 w-3.5" />
                        {label}
                      </button>
                    );
                  })}
                </nav>

                <button
                  type="button"
                  onClick={handleShare}
                  aria-label="Share group settlement summary"
                  title={shareToast ? 'Copied!' : 'Copy settlement summary'}
                  className="inline-flex items-center gap-1.5 rounded-md bg-emerald-600 p-2 text-white hover:bg-emerald-500 transition-colors"
                >
                  <Share2 className="h-4 w-4" />
                  {shareToast && <span className="text-xs font-medium pr-1">Copied</span>}
                </button>
              </div>
            </div>

            {activeTab === 'expenses' && (
              <ExpensesTab
                group={group}
                expenses={expenses}
                categories={categories}
                activeUserId={activeUserId}
                searchQuery={searchQuery}
                onSearchChange={setSearchQuery}
                categoryFilter={categoryFilter}
                onCategoryFilterChange={setCategoryFilter}
                payerFilter={payerFilter}
                onPayerFilterChange={setPayerFilter}
                onCreateExpense={async (payload: {
                  title: string;
                  expense_date: string;
                  amount_minor: number;
                  category: string;
                  paid_by_id: string;
                  split_mode: SplitMode;
                  is_reimbursement: boolean;
                  recurrence?: RecurrenceKind;
                  notes: string;
                  splits: Array<{ participant_id: string; weight: number }>;
                }) => {
                  await api.addExpense(group.id, payload);
                  await refreshActive();
                }}
                onUpdateExpense={async (expenseId, payload) => {
                  await api.updateExpense(group.id, expenseId, payload);
                  await refreshActive();
                }}
                onDeleteExpense={async (expenseId) => {
                  await api.deleteExpense(group.id, expenseId);
                  await refreshActive();
                }}
              />
            )}

            {activeTab === 'balances' && (
              <BalancesTab
                data={balances}
                onSettle={async (fromId, toId, amountMinor) => {
                  await api.settleTransfer(group.id, { from_id: fromId, to_id: toId, amount_minor: amountMinor });
                  await refreshActive();
                }}
              />
            )}

            {activeTab === 'information' && (
              <InformationTab group={group} onEditClick={() => setActiveTab('settings')} />
            )}

            {activeTab === 'stats' && <StatsTab stats={stats} />}

            {activeTab === 'activity' && <ActivityTab activity={activity} />}

            {activeTab === 'settings' && (
              <SettingsTab
                group={group}
                currencies={currencies}
                activeUserId={activeUserId}
                onActiveUserChange={(pid) => {
                  localStorage.setItem(`equiledger_active_user_${group.id}`, pid);
                  setActiveUserId(pid);
                }}
                onSaveGroup={async (payload) => {
                  await api.updateGroup(group.id, payload);
                  await refreshActive();
                }}
                onDeleteGroup={async () => {
                  await api.deleteGroup(group.id);
                  await bootstrap();
                }}
              />
            )}
          </div>
        ) : null}
      </main>

      {showGroupsModal && (
        <GroupsModal
          groups={groups}
          activeGroupId={group?.id ?? ''}
          currencies={currencies}
          onSelectGroup={(id) => loadGroupData(id)}
          onCreateGroup={async (payload) => {
            const created = await api.createGroup(payload);
            await refreshActive(created.id);
            setActiveTab('expenses');
          }}
          onImportSnapshot={async (snapshot) => {
            const restored = await api.importGroupSnapshot(snapshot);
            await refreshActive(restored.id);
            setActiveTab('expenses');
          }}
          onClose={() => setShowGroupsModal(false)}
        />
      )}
    </div>
  );
}
