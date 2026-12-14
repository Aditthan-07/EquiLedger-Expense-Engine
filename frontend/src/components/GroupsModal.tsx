import { useRef, useState } from 'react';
import { Plus, Upload, X } from 'lucide-react';
import type { CurrencyOption, GroupSummary } from '../types';

interface GroupsModalProps {
  groups: GroupSummary[];
  activeGroupId: string;
  currencies: CurrencyOption[];
  onSelectGroup: (id: string) => void;
  onCreateGroup: (payload: {
    name: string;
    currency: string;
    information: string;
    participants: Array<{ name: string; upi_id: string }>;
  }) => Promise<void>;
  onImportSnapshot?: (snapshot: unknown) => Promise<void>;
  onClose: () => void;
}

export function GroupsModal({
  groups,
  activeGroupId,
  currencies,
  onSelectGroup,
  onCreateGroup,
  onImportSnapshot,
  onClose,
}: GroupsModalProps) {
  const fileRef = useRef<HTMLInputElement | null>(null);
  const [name, setName] = useState('');
  const [currency, setCurrency] = useState('INR');
  const [membersRaw, setMembersRaw] = useState('');
  const [error, setError] = useState('');

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    const participants = membersRaw
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
      .map((n) => ({ name: n, upi_id: '' }));
    if (!name.trim() || participants.length === 0) {
      setError('Provide a group name and at least one comma-separated participant.');
      return;
    }
    try {
      await onCreateGroup({ name: name.trim(), currency, information: '', participants });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create group.');
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
      <div className="w-full max-w-lg rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5 space-y-5">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold">Groups</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close groups dialog"
            className="rounded p-1 text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-2 max-h-56 overflow-y-auto">
          {groups.map((g) => (
            <button
              key={g.id}
              type="button"
              onClick={() => {
                onSelectGroup(g.id);
                onClose();
              }}
              className={`w-full flex items-center justify-between rounded-md border px-3 py-2.5 text-left text-sm ${
                g.id === activeGroupId
                  ? 'border-emerald-500 bg-emerald-500/10'
                  : 'border-zinc-200 dark:border-zinc-800 hover:bg-zinc-100 dark:hover:bg-zinc-800'
              }`}
            >
              <div>
                <span className="font-semibold">{g.name}</span>
                <p className="text-xs text-zinc-500">
                  {g.participant_count} participants · {g.expense_count} expenses
                </p>
              </div>
              <span className="rounded bg-zinc-200 dark:bg-zinc-800 px-2 py-0.5 text-xs font-medium">
                {g.currency}
              </span>
            </button>
          ))}
        </div>

        <form onSubmit={handleCreate} className="border-t border-zinc-200 dark:border-zinc-800 pt-4 space-y-3">
          <h3 className="text-sm font-semibold">Create new group</h3>
          {error && <p className="text-xs text-rose-500">{error}</p>}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Hostel Mess"
              className="sm:col-span-2 rounded-md border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950 px-3 py-2 text-sm focus:border-emerald-500 focus:outline-none"
            />
            <select
              value={currency}
              onChange={(e) => setCurrency(e.target.value)}
              className="rounded-md border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950 px-3 py-2 text-sm focus:border-emerald-500 focus:outline-none"
            >
              {currencies.map((c) => (
                <option key={c.code} value={c.code}>
                  {c.code} ({c.symbol})
                </option>
              ))}
            </select>
          </div>
          <input
            type="text"
            value={membersRaw}
            onChange={(e) => setMembersRaw(e.target.value)}
            placeholder="Comma-separated participants"
            className="w-full rounded-md border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950 px-3 py-2 text-sm focus:border-emerald-500 focus:outline-none"
          />
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 rounded-md bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-500"
            >
              <Plus className="h-4 w-4" /> Create group
            </button>
            {onImportSnapshot && (
              <>
                <input
                  ref={fileRef}
                  type="file"
                  accept="application/json,.json"
                  className="hidden"
                  onChange={async (e) => {
                    const file = e.target.files?.[0];
                    e.target.value = '';
                    if (!file) return;
                    setError('');
                    try {
                      const parsed = JSON.parse(await file.text());
                      await onImportSnapshot(parsed);
                      onClose();
                    } catch (err) {
                      setError(err instanceof Error ? err.message : 'Invalid JSON backup snapshot.');
                    }
                  }}
                />
                <button
                  type="button"
                  onClick={() => fileRef.current?.click()}
                  className="inline-flex items-center gap-1.5 rounded-md border border-zinc-300 dark:border-zinc-700 px-3 py-2 text-xs font-medium hover:bg-zinc-100 dark:hover:bg-zinc-800"
                >
                  <Upload className="h-3.5 w-3.5" /> Restore JSON
                </button>
              </>
            )}
          </div>
        </form>
      </div>
    </div>
  );
}
