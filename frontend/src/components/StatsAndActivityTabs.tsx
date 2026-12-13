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

      <div className="rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5">
        <h3 className="text-base font-semibold mb-3">Spending by participant</h3>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-zinc-200 dark:border-zinc-800 text-xs text-zinc-500 dark:text-zinc-400">
              <tr>
                <th className="py-2 pr-3">Participant</th>
                <th className="py-2 px-3">Paid</th>
                <th className="py-2 px-3">Count</th>
                <th className="py-2 pl-3">Share</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-200 dark:divide-zinc-800">
              {stats.by_participant.map((row) => (
                <tr key={row.participant_id}>
                  <td className="py-2.5 pr-3 font-medium">{row.name}</td>
                  <td className="py-2.5 px-3 tabular-nums">
                    {formatMinor(row.paid_minor, stats.currency)}{' '}
                    <span className="text-xs text-zinc-400">({row.paid_pct}%)</span>
                  </td>
                  <td className="py-2.5 px-3 tabular-nums">{row.expense_count}</td>
                  <td className="py-2.5 pl-3 tabular-nums">{formatMinor(row.share_minor, stats.currency)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5">
        <h3 className="text-base font-semibold mb-3">Spending by category</h3>
        {stats.by_category.length === 0 ? (
          <p className="text-sm text-zinc-400">No expense categories recorded yet.</p>
        ) : (
          <div className="space-y-3">
            {stats.by_category.map((cat) => (
              <div key={cat.category}>
                <div className="flex justify-between text-xs mb-1">
                  <span className="font-medium">{cat.category}</span>
                  <span className="tabular-nums text-zinc-400">
                    {formatMinor(cat.amount_minor, stats.currency)} ({cat.pct}%)
                  </span>
                </div>
                <div className="h-2 w-full rounded-full bg-zinc-200 dark:bg-zinc-800 overflow-hidden">
                  <div className="h-full bg-emerald-500 rounded-full" style={{ width: `${Math.min(100, cat.pct)}%` }} />
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

export function ActivityTab({ activity }: { activity: ActivityEntry[] }) {
  return (
    <div className="rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5">
      <h2 className="text-lg font-semibold mb-3">Activity</h2>
      {activity.length === 0 ? (
        <p className="text-sm text-zinc-400">No group activity recorded yet.</p>
      ) : (
        <div className="divide-y divide-zinc-200 dark:divide-zinc-800">
          {activity.map((entry) => (
            <div key={entry.id} className="flex items-center justify-between gap-3 py-2.5 text-sm">
              <div>
                <span className="mr-2 rounded bg-zinc-100 dark:bg-zinc-800 px-1.5 py-0.5 text-[11px] font-mono text-emerald-500">
                  {entry.action}
                </span>
                <span>{entry.summary}</span>
              </div>
              <span className="text-xs text-zinc-500 shrink-0">{entry.created_at.replace('T', ' ').replace('Z', '')}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
