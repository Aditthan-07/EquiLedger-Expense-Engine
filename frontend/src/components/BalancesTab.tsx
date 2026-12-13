import { useState } from 'react';
import { ArrowRight, CheckCircle2, Copy, Smartphone } from 'lucide-react';
import type { BalancesResponse } from '../types';

interface BalancesTabProps {
  data: BalancesResponse | null;
  onSettle: (fromId: string, toId: string, amountMinor: number) => Promise<void>;
}

export function BalancesTab({ data, onSettle }: BalancesTabProps) {
  const [copied, setCopied] = useState(false);
  const [settlingKey, setSettlingKey] = useState<string | null>(null);

  if (!data) {
    return (
      <div className="rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-6 text-sm text-zinc-400">
        Loading balances…
      </div>
    );
  }

  const handleCopySummary = async () => {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(data.whatsapp_summary);
      }
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5">
        <h2 className="text-lg font-semibold">Balances</h2>
        <p className="text-sm text-zinc-500 dark:text-zinc-400 mb-4">
          Exact integer-paisa amount each participant is owed or owes.
        </p>

        <div className="divide-y divide-zinc-200 dark:divide-zinc-800">
          {data.balances.map((row) => {
            const color =
              row.net_minor > 0
                ? 'text-emerald-500'
                : row.net_minor < 0
                  ? 'text-rose-500'
                  : 'text-zinc-400';
            return (
              <div key={row.participant_id} className="flex items-center justify-between py-2.5 text-sm">
                <div>
                  <span className="font-medium">{row.name}</span>
                  {row.upi_id && (
                    <span className="ml-2 text-xs text-zinc-500 dark:text-zinc-400">({row.upi_id})</span>
                  )}
                </div>
                <span className={`font-semibold tabular-nums ${color}`}>
                  {row.net_minor > 0 ? `+${row.formatted}` : row.formatted}
                </span>
              </div>
            );
          })}
        </div>
      </div>

      <div className="rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5">

    </div>
  );
}
