import type { ActivityEntry, GroupDetail, StatsResponse } from '../types';
import { formatMinor } from '../utils/format';

export function InformationTab({ group, onEditClick }: { group: GroupDetail; onEditClick: () => void }) {
  return (
    <div className="space-y-4">
      <div className="rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5">
        <div className="flex items-center justify-between mb-2">
          <h2 className="text-lg font-semibold">Group information</h2>
          <button
            type="button"
            onClick={onEditClick}
            className="text-xs font-medium text-emerald-500 hover:text-emerald-400"
          >
            Edit in Settings
          </button>
        </div>
        <p className="text-sm text-zinc-600 dark:text-zinc-300 whitespace-pre-wrap">
          {group.information || 'No group notes added yet.'}
        </p>
      </div>

      <div className="rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5">
        <h3 className="text-base font-semibold mb-3">Participant directory</h3>
        <div className="divide-y divide-zinc-200 dark:divide-zinc-800 text-sm">
          {group.participants.map((p) => (
            <div key={p.id} className="flex items-center justify-between py-2">
              <span className="font-medium">{p.name}</span>
              <span className="text-xs text-zinc-500 dark:text-zinc-400">
                {p.upi_id ? `UPI: ${p.upi_id}` : 'No UPI ID configured'}
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export function StatsTab({ stats }: { stats: StatsResponse | null }) {
  if (!stats) {
    return (
      <div className="rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-6 text-sm text-zinc-400">
        Loading stats…
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div className="rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5">
          <p className="text-xs text-zinc-500 dark:text-zinc-400">Total group spendings</p>
          <p className="mt-1 text-2xl font-bold text-emerald-500 tabular-nums">
            {formatMinor(stats.total_spend_minor, stats.currency)}
          </p>
          <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">{stats.expense_count} expenses logged</p>
        </div>
        <div className="rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5">
          <p className="text-xs text-zinc-500 dark:text-zinc-400">Recorded reimbursements</p>
          <p className="mt-1 text-2xl font-bold tabular-nums">
            {formatMinor(stats.total_reimbursements_minor, stats.currency)}
          </p>
          <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">{stats.reimbursement_count} settlements recorded</p>
        </div>
      </div>


    </div>
  );
}
