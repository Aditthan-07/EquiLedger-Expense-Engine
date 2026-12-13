import { useEffect, useState } from 'react';
import { Lock, Trash2 } from 'lucide-react';
import type { CurrencyOption, GroupDetail } from '../types';

interface SettingsTabProps {
  group: GroupDetail;
  currencies: CurrencyOption[];
  activeUserId: string;
  onActiveUserChange: (participantId: string) => void;
  onSaveGroup: (payload: {
    name: string;
    currency: string;
    information: string;
    participants: Array<{ id?: string; name: string; upi_id: string }>;
  }) => Promise<void>;
  onDeleteGroup: () => Promise<void>;
}

export function SettingsTab({
  group,
  currencies,
  activeUserId,
  onActiveUserChange,
  onSaveGroup,
  onDeleteGroup,
}: SettingsTabProps) {
  const [name, setName] = useState(group.name);
  const [currency, setCurrency] = useState(group.currency);
  const [information, setInformation] = useState(group.information);
  const [participants, setParticipants] = useState<Array<{ id?: string; name: string; upi_id: string }>>(
    group.participants.map((p) => ({ id: p.id, name: p.name, upi_id: p.upi_id }))
  );
  const [statusMsg, setStatusMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [saving, setSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const lockedIds = new Set(group.referenced_participant_ids ?? []);

  useEffect(() => {
    setName(group.name);
    setCurrency(group.currency);
    setInformation(group.information);
    setParticipants(group.participants.map((p) => ({ id: p.id, name: p.name, upi_id: p.upi_id })));
    setConfirmDelete(false);
  }, [group]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatusMsg('');
    setErrorMsg('');
    setSaving(true);
    try {
      await onSaveGroup({
        name: name.trim(),
        currency,
        information: information.trim(),
        participants: participants.filter((p) => p.name.trim().length > 0),
      });
      setStatusMsg('Settings saved.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to save settings.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      {statusMsg && (
        <div className="rounded-md bg-emerald-500/15 border border-emerald-500/40 px-3 py-2 text-xs text-emerald-400">
          {statusMsg}
        </div>
      )}
      {errorMsg && (
        <div role="alert" className="rounded-md bg-rose-500/15 border border-rose-500/40 px-3 py-2 text-xs text-rose-400">
          {errorMsg}
        </div>
      )}

      <div className="rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5 space-y-4">
        <h3 className="text-base font-semibold">Group information</h3>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label htmlFor="grp-name" className="block text-xs font-medium text-zinc-600 dark:text-zinc-300 mb-1">
              Group name
            </label>
            <input
              id="grp-name"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Summer vacations"
              className="w-full rounded-md border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950 px-3 py-2 text-sm focus:border-emerald-500 focus:outline-none"
            />
            <p className="mt-1 text-xs text-zinc-500">Enter a name for your group.</p>
          </div>

          <div>
            <label htmlFor="grp-currency" className="block text-xs font-medium text-zinc-600 dark:text-zinc-300 mb-1">
              Main currency
            </label>
            <select
              id="grp-currency"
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
            <p className="mt-1 text-xs text-zinc-500">
              All amounts and balances use exact integer minor units ({currency}).
            </p>
          </div>
        </div>

        <div>
          <label htmlFor="grp-info" className="block text-xs font-medium text-zinc-600 dark:text-zinc-300 mb-1">
            Group information
          </label>
          <textarea
            id="grp-info"
            rows={3}
            value={information}
            onChange={(e) => setInformation(e.target.value)}
            placeholder="What information is relevant to group participants?"
            className="w-full rounded-md border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950 px-3 py-2 text-sm focus:border-emerald-500 focus:outline-none"
          />
        </div>
      </div>

      <div className="rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5 space-y-3">
        <div>
          <h3 className="text-base font-semibold">Participants</h3>
          <p className="text-xs text-zinc-500 dark:text-zinc-400">
            Enter the name and optional UPI ID for each participant.
          </p>
        </div>

        <div className="space-y-2">
          {participants.map((p, idx) => {
            const isLocked = Boolean(p.id && lockedIds.has(p.id));
            return (
              <div key={p.id ?? `new-${idx}`} className="flex items-center gap-2">
                <input
                  type="text"
                  value={p.name}
                  placeholder="New participant"
                  aria-label={`Participant ${idx + 1} name`}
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
                  aria-label={`Participant ${idx + 1} UPI`}
                  onChange={(e) =>
                    setParticipants((prev) =>
                      prev.map((row, rIdx) => (rIdx === idx ? { ...row, upi_id: e.target.value } : row))
                    )
                  }
                  className="w-36 sm:w-48 rounded-md border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950 px-3 py-2 text-sm focus:border-emerald-500 focus:outline-none"
                />
                {isLocked ? (
                  <span
                    title="Referenced in existing expenses"
                    className="inline-flex items-center gap-1 rounded px-2 py-1.5 text-[11px] text-zinc-500 bg-zinc-100 dark:bg-zinc-800"
                  >
                    <Lock className="h-3 w-3" /> In use
                  </span>
                ) : (
                  <button
                    type="button"
                    aria-label={`Remove ${p.name || 'participant'}`}
                    onClick={() => setParticipants((prev) => prev.filter((_, rIdx) => rIdx !== idx))}
                    className="rounded-md p-2 text-rose-500 hover:bg-rose-500/10"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                )}
              </div>
            );
          })}
        </div>

        <button
          type="button"
          onClick={() => setParticipants((prev) => [...prev, { name: '', upi_id: '' }])}
          className="rounded-md border border-zinc-300 dark:border-zinc-700 px-3 py-1.5 text-xs font-medium hover:bg-zinc-100 dark:hover:bg-zinc-800"
        >
          Add participant
        </button>
      </div>

      <div className="rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5 space-y-2">
        <h3 className="text-base font-semibold">Local settings</h3>
        <p className="text-xs text-zinc-500 dark:text-zinc-400">
          These settings are saved per device to customize your experience.
        </p>
        <div className="pt-1 max-w-xs">
          <label htmlFor="active-user" className="block text-xs font-medium text-zinc-500 mb-1">
            Active user
          </label>
          <select
            id="active-user"
            value={activeUserId}
            onChange={(e) => onActiveUserChange(e.target.value)}
            className="w-full rounded-md border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950 px-3 py-2 text-sm focus:border-emerald-500 focus:outline-none"
          >
            <option value="">None</option>
            {group.participants.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
          <p className="mt-1 text-xs text-zinc-500">User used as default payer for new expenses.</p>
        </div>
      </div>

      <div>
        <button
          type="submit"
          disabled={saving}
          className="rounded-md bg-emerald-600 px-5 py-2 text-sm font-semibold text-white hover:bg-emerald-500 disabled:opacity-50"
        >
          {saving ? 'Saving…' : 'Save'}
        </button>
      </div>

      <div className="rounded-lg border border-rose-500/30 bg-white dark:bg-zinc-900 p-5 space-y-3">
        <h3 className="text-base font-semibold text-rose-500">Delete group</h3>
        <p className="text-xs text-zinc-500 dark:text-zinc-400">
          Deleting a group permanently removes its local ledger, expenses, and audit logs.
        </p>
        {!confirmDelete ? (
          <button
            type="button"
            onClick={() => setConfirmDelete(true)}
            className="rounded-md bg-rose-600 px-4 py-2 text-xs font-semibold text-white hover:bg-rose-500"
          >
            Delete group
          </button>
        ) : (
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onDeleteGroup}
              className="rounded-md bg-rose-600 px-4 py-2 text-xs font-semibold text-white hover:bg-rose-500"
            >
              Confirm permanent delete
            </button>
            <button
              type="button"
              onClick={() => setConfirmDelete(false)}
              className="rounded-md border border-zinc-300 dark:border-zinc-700 px-3.5 py-2 text-xs font-medium hover:bg-zinc-100 dark:hover:bg-zinc-800"
            >
              Cancel
            </button>
          </div>
        )}
      </div>
    </form>
  );
}
