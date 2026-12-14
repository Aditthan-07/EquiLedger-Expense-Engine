import { useRef, useState } from 'react';
import { ArrowRight, Plus, Scissors, Trash2, Upload } from 'lucide-react';
import type { CurrencyOption } from '../types';

interface EmptyGroupOnboardingProps {
  currencies: CurrencyOption[];
  onCreateGroup: (payload: {
    name: string;
    currency: string;
    information: string;
    participants: Array<{ name: string; upi_id: string }>;
  }) => Promise<void>;
  onImportSnapshot?: (snapshot: unknown) => Promise<void>;
}

export function EmptyGroupOnboarding({ currencies, onCreateGroup, onImportSnapshot }: EmptyGroupOnboardingProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [name, setName] = useState('');
  const [currency, setCurrency] = useState('INR');
  const [information, setInformation] = useState('');
  const [participants, setParticipants] = useState<Array<{ name: string; upi_id: string }>>([
    { name: '', upi_id: '' },
    { name: '', upi_id: '' },
  ]);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    const validParts = participants
      .map((p) => ({ name: p.name.trim(), upi_id: p.upi_id.trim() }))
      .filter((p) => p.name.length > 0);

    if (!name.trim()) {
      setError('Enter a name for your trip or group.');
      return;
    }
    if (validParts.length === 0) {
      setError('Add at least one participant.');
      return;
    }

    setSubmitting(true);
    try {
      await onCreateGroup({
        name: name.trim(),
        currency,
        information: information.trim(),
        participants: validParts,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to create group.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="animate-workspace-in mx-auto max-w-2xl py-4">
      <div className="mb-6 text-center space-y-2">
        <div className="mx-auto inline-flex h-12 w-12 items-center justify-center rounded-xl border border-emerald-500/30 bg-emerald-500/10">
          <Scissors className="h-6 w-6 text-emerald-500" />
        </div>
        <h1 className="text-2xl font-bold tracking-tight">Create your first group</h1>
        <p className="text-sm text-zinc-500 dark:text-zinc-400">
          Set up a custom trip, hostel flat, or shared ledger from scratch.
        </p>
        {onImportSnapshot && (
          <div className="pt-1">
            <input
              ref={fileInputRef}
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
                } catch (err) {
                  setError(err instanceof Error ? err.message : 'Invalid JSON backup snapshot.');
                }
              }}
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 rounded-md border border-zinc-300 dark:border-zinc-700 px-3 py-1.5 text-xs font-medium text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-900"
            >
              <Upload className="h-3.5 w-3.5" /> Restore JSON backup
            </button>
          </div>
        )}
      </div>

      <form onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <div role="alert" className="rounded-md border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs text-rose-400">
            {error}
          </div>
        )}

        <div className="rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5 space-y-4">
          <h2 className="text-base font-semibold">Group information</h2>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="onboard-name" className="block text-xs font-medium text-zinc-600 dark:text-zinc-300 mb-1">
                Group name
              </label>
              <input
                id="onboard-name"
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Weekend Trip, Flat 402"
                className="w-full rounded-md border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950 px-3 py-2 text-sm focus:border-emerald-500 focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="onboard-currency" className="block text-xs font-medium text-zinc-600 dark:text-zinc-300 mb-1">
                Currency
              </label>
              <select
                id="onboard-currency"
                value={currency}
                onChange={(e) => setCurrency(e.target.value)}
                className="w-full rounded-md border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950 px-3 py-2 text-sm focus:border-emerald-500 focus:outline-none"
              >
                {currencies.map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label htmlFor="onboard-info" className="block text-xs font-medium text-zinc-600 dark:text-zinc-300 mb-1">
              Trip or group notes (optional)
            </label>
            <textarea
              id="onboard-info"
              rows={2}
              value={information}
              onChange={(e) => setInformation(e.target.value)}
              placeholder="Any rules, travel dates, or split reminders for your group"
              className="w-full rounded-md border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950 px-3 py-2 text-sm focus:border-emerald-500 focus:outline-none"
            />
          </div>
        </div>

        <div className="rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5 space-y-3">
          <div>
            <h2 className="text-base font-semibold">Participants</h2>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              Add everyone splitting expenses in this group.
            </p>
          </div>

          <div className="space-y-2">
            {participants.map((p, idx) => (
              <div key={idx} className="flex items-center gap-2">
                <input
                  type="text"
                  value={p.name}
                  placeholder={`Person ${idx + 1}`}
                  aria-label={`Person ${idx + 1} name`}
                  onChange={(e) =>
                    setParticipants((prev) =>
                      prev.map((row, rIdx) => (rIdx === idx ? { ...row, name: e.target.value } : row))
                    )
                  }
                  className="flex-1 rounded-md border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950 px-3 py-2 text-sm focus:border-emerald-500 focus:outline-none"
                />
                <input
                  type="text"
                  value={p.upi_id}
                  placeholder="UPI ID (optional)"
                  aria-label={`Person ${idx + 1} UPI`}
                  onChange={(e) =>
                    setParticipants((prev) =>
                      prev.map((row, rIdx) => (rIdx === idx ? { ...row, upi_id: e.target.value } : row))
                    )
                  }
                  className="w-36 sm:w-44 rounded-md border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950 px-3 py-2 text-sm focus:border-emerald-500 focus:outline-none"
                />
                {participants.length > 1 && (
                  <button
                    type="button"
                    aria-label={`Remove person ${idx + 1}`}
                    onClick={() => setParticipants((prev) => prev.filter((_, rIdx) => rIdx !== idx))}
                    className="rounded-md p-2 text-rose-500 hover:bg-rose-500/10"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                )}
              </div>
            ))}
          </div>

          <button
            type="button"
            onClick={() => setParticipants((prev) => [...prev, { name: '', upi_id: '' }])}
            className="inline-flex items-center gap-1 rounded-md border border-zinc-300 dark:border-zinc-700 px-3 py-1.5 text-xs font-medium hover:bg-zinc-100 dark:hover:bg-zinc-800"
          >
            <Plus className="h-3.5 w-3.5" /> Add person
          </button>
        </div>

        <button
          type="submit"
          disabled={submitting}
          className="w-full inline-flex items-center justify-center gap-2 rounded-md bg-emerald-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-emerald-500 disabled:opacity-50 transition-colors"
        >
          {submitting ? 'Creating group…' : 'Create group & start'}
          <ArrowRight className="h-4 w-4" />
        </button>
      </form>
    </div>
  );
}
