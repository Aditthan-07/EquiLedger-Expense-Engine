import { useState } from 'react';
import { ArrowRight, CheckCircle2, Copy, QrCode, Smartphone } from 'lucide-react';
import type { BalancesResponse, ReimbursementRow } from '../types';
import { UpiQrModal } from './UpiQrModal';

interface BalancesTabProps {
  data: BalancesResponse | null;
  onSettle: (fromId: string, toId: string, amountMinor: number) => Promise<void>;
}

export function BalancesTab({ data, onSettle }: BalancesTabProps) {
  const [copied, setCopied] = useState(false);
  const [settlingKey, setSettlingKey] = useState<string | null>(null);
  const [qrTransfer, setQrTransfer] = useState<ReimbursementRow | null>(null);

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
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 mb-4">
          <div>
            <h2 className="text-lg font-semibold">Suggested reimbursements</h2>
            <p className="text-sm text-zinc-500 dark:text-zinc-400">
              Minimum-cash-flow transfers needed to clear the group.
              {data.transfers_saved > 0 && (
                <span className="ml-2 inline-block rounded bg-emerald-500/15 px-2 py-0.5 text-xs text-emerald-400">
                  Simplified {data.raw_pairwise_count} → {data.simplified_count} transfers
                </span>
              )}
            </p>
          </div>
          <button
            type="button"
            onClick={handleCopySummary}
            className="inline-flex items-center gap-1.5 rounded-md border border-zinc-300 dark:border-zinc-700 px-3 py-1.5 text-xs font-medium hover:bg-zinc-100 dark:hover:bg-zinc-800"
          >
            <Copy className="h-3.5 w-3.5" /> {copied ? 'Copied WhatsApp text' : 'Copy WhatsApp summary'}
          </button>
        </div>

        {data.reimbursements.length === 0 ? (
          <p className="py-4 text-sm text-zinc-400">
            All balances are settled! Zero reimbursements required.
          </p>
        ) : (
          <div className="space-y-2.5">
            {data.reimbursements.map((t) => {
              const key = `${t.from_id}-${t.to_id}`;
              return (
                <div
                  key={key}
                  className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-md border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 p-3.5"
                >
                  <div className="flex items-center gap-2 text-sm">
                    <span className="font-semibold">{t.from_name}</span>
                    <ArrowRight className="h-4 w-4 text-emerald-500" />
                    <span className="font-semibold">{t.to_name}</span>
                    <span className="ml-2 font-bold text-emerald-500 tabular-nums">{t.formatted}</span>
                  </div>

                  <div className="flex items-center gap-2">
                    {t.upi_link && (
                      <>
                        <button
                          type="button"
                          onClick={() => setQrTransfer(t)}
                          aria-label={`Show QR for ${t.to_name}`}
                          className="inline-flex items-center gap-1 rounded border border-zinc-300 dark:border-zinc-700 px-2.5 py-1.5 text-xs font-medium hover:bg-zinc-100 dark:hover:bg-zinc-800"
                        >
                          <QrCode className="h-3.5 w-3.5" /> QR
                        </button>
                        <a
                          href={t.upi_link}
                          className="inline-flex items-center gap-1 rounded border border-zinc-300 dark:border-zinc-700 px-2.5 py-1.5 text-xs font-medium hover:bg-zinc-100 dark:hover:bg-zinc-800"
                        >
                          <Smartphone className="h-3.5 w-3.5" /> UPI Pay
                        </a>
                      </>
                    )}
                    <button
                      type="button"
                      disabled={settlingKey === key}
                      onClick={async () => {
                        setSettlingKey(key);
                        try {
                          await onSettle(t.from_id, t.to_id, t.amount_minor);
                        } finally {
                          setSettlingKey(null);
                        }
                      }}
                      className="inline-flex items-center gap-1.5 rounded bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-500 disabled:opacity-50"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" /> Mark settled
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {qrTransfer && <UpiQrModal transfer={qrTransfer} onClose={() => setQrTransfer(null)} />}
    </div>
  );
}
