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

  return (
    <div className="rounded-lg border border-zinc-800 bg-zinc-900 p-5">
      <h2 className="text-lg font-semibold">Balances</h2>
    </div>
  );
}
