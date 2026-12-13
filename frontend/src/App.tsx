import { useCallback, useEffect, useState } from 'react';
import { Moon, Scissors, Sun } from 'lucide-react';
import { api } from './api';
import type { GroupDetail, GroupSummary } from './types';
import { formatMinor } from './utils/format';

export default function App() {
  const [darkMode, setDarkMode] = useState(true);
  const [groups, setGroups] = useState<GroupSummary[]>([]);
  const [group, setGroup] = useState<GroupDetail | null>(null);
  const [loadError, setLoadError] = useState('');
  const [ready, setReady] = useState(false);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', darkMode);
  }, [darkMode]);

  const bootstrap = useCallback(async () => {
    try {
      const listRes = await api.listGroups();
      setGroups(listRes.groups);
      if (listRes.groups.length > 0) {
        const grpRes = await api.getGroup(listRes.groups[0].id);
        setGroup(grpRes);
      } else {
        setGroup(null);
      }
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Unable to connect to EquiLedger API');
    } finally {
      setReady(true);
    }
  }, []);

  useEffect(() => {
    bootstrap();
  }, [bootstrap]);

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
        {ready && !group ? (
          <div className="rounded-lg border border-zinc-800 bg-zinc-900 p-6 text-sm text-zinc-400">
            Ready to create your first EquiLedger group ({groups.length} active, default unit {formatMinor(0, 'INR')}).
          </div>
        ) : group ? (
          <div className="rounded-lg border border-zinc-800 bg-zinc-900 p-6">
            <h1 className="text-xl font-bold">{group.name}</h1>
          </div>
        ) : null}
      </main>
    </div>
  );
}
