import { useCallback, useEffect, useState } from 'react';
import { Moon, Receipt, Scale, Scissors, Share2, Sun } from 'lucide-react';
import { api } from './api';
import { BalancesTab } from './components/BalancesTab';
import { ExpensesTab } from './components/ExpensesTab';
import type { BalancesResponse, Expense, GroupDetail } from './types';

type TabKey = 'expenses' | 'balances';

export default function App() {
  const [darkMode, setDarkMode] = useState(true);
  const [activeTab, setActiveTab] = useState<TabKey>('expenses');
  const [categories, setCategories] = useState<string[]>(['General']);
  const [group, setGroup] = useState<GroupDetail | null>(null);
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [balances, setBalances] = useState<BalancesResponse | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [shareToast, setShareToast] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [ready, setReady] = useState(false);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', darkMode);
  }, [darkMode]);

  const loadGroupData = useCallback(async (groupId: string, q = '') => {
    const [grpRes, expRes, balRes] = await Promise.all([
      api.getGroup(groupId),
      api.listExpenses(groupId, q),
      api.getBalances(groupId),
    ]);
    setGroup(grpRes);
    setExpenses(expRes.expenses);
    setBalances(balRes);
  }, []);

  const bootstrap = useCallback(async () => {
    try {
      const [metaRes, listRes] = await Promise.all([api.getMeta(), api.listGroups()]);
      setCategories(metaRes.categories);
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
    api.listExpenses(group.id, searchQuery).then((res) => setExpenses(res.expenses));
  }, [group?.id, searchQuery]);

  const handleShare = async () => {
    if (!balances) return;
    try {
      await navigator.clipboard?.writeText(balances.whatsapp_summary);
    } catch {
      // ignore clipboard restrictions
    }
    setShareToast(true);
    setTimeout(() => setShareToast(false), 2000);
  };

  const refreshActive = async () => {
    if (!group) return;
    await loadGroupData(group.id, searchQuery);
  };

  return (
    <div className="min-h-screen bg-zinc-50 text-zinc-900 dark:bg-zinc-950 dark:text-zinc-100 transition-colors">
      <header className="sticky top-0 z-30 border-b border-zinc-200 dark:border-zinc-800 bg-white/95 dark:bg-zinc-950/95 backdrop-blur">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-4 py-3">
          <div className="flex items-center gap-2">
            <Scissors className="h-5 w-5 text-emerald-500" />
            <span className="text-lg font-bold tracking-tight text-emerald-500">EquiLedger</span>
          </div>
          <button
            type="button"
            aria-label="Toggle theme"
            onClick={() => setDarkMode((d) => !d)}
            className="rounded-md p-1.5 text-emerald-500 hover:bg-zinc-100 dark:hover:bg-zinc-900"
          >
            {darkMode ? <Moon className="h-4 w-4" /> : <Sun className="h-4 w-4" />}
          </button>
        </div>
      </header>
      <main className="mx-auto max-w-3xl px-4 py-7">
        {loadError && (
          <div className="mb-4 rounded-md border border-rose-500/40 bg-rose-500/10 p-3 text-sm text-rose-400">
            {loadError}
          </div>
        )}
        {ready && group ? (
          <div className="space-y-5">
            <h1 className="text-2xl font-bold tracking-tight">{group.name}</h1>
            <nav role="tablist" aria-label="Group sections" className="inline-flex gap-1 rounded-lg bg-zinc-900 p-1">
              <button type="button" role="tab" aria-selected={activeTab === 'expenses'} onClick={() => setActiveTab('expenses')} className="inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium">
                <Receipt className="h-3.5 w-3.5" /> Expenses
              </button>
              <button type="button" role="tab" aria-selected={activeTab === 'balances'} onClick={() => setActiveTab('balances')} className="inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium">
                <Scale className="h-3.5 w-3.5" /> Balances
              </button>
            </nav>
            <button type="button" onClick={handleShare} aria-label="Share group settlement summary" className="ml-2 inline-flex items-center gap-1.5 rounded-md bg-emerald-600 p-2 text-white">
              <Share2 className="h-4 w-4" />
              {shareToast && <span className="text-xs font-medium pr-1">Copied</span>}
            </button>
            {activeTab === 'expenses' && (
              <ExpensesTab
                group={group}
                expenses={expenses}
                categories={categories}
                activeUserId=""
                searchQuery={searchQuery}
                onSearchChange={setSearchQuery}
                onCreateExpense={async (p) => { await api.addExpense(group.id, p); await refreshActive(); }}
                onUpdateExpense={async (id, p) => { await api.updateExpense(group.id, id, p); await refreshActive(); }}
                onDeleteExpense={async (id) => { await api.deleteExpense(group.id, id); await refreshActive(); }}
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
          </div>
        ) : null}
      </main>
    </div>
  );
}
