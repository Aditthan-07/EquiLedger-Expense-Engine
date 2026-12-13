import { useEffect, useState } from 'react';
import { Scissors } from 'lucide-react';

interface SplashScreenProps {
  onComplete: () => void;
  durationMs?: number;
}

export function SplashScreen({ onComplete, durationMs = 1750 }: SplashScreenProps) {
  const [exiting, setExiting] = useState(false);

  useEffect(() => {
    const fadeTimer = setTimeout(() => setExiting(true), Math.max(200, durationMs - 300));
    const doneTimer = setTimeout(() => onComplete(), durationMs);
    return () => {
      clearTimeout(fadeTimer);
      clearTimeout(doneTimer);
    };
  }, [durationMs, onComplete]);

  return (
    <div
      role="dialog"
      aria-label="EquiLedger welcome"
      onClick={onComplete}
      className={`fixed inset-0 z-50 flex flex-col items-center justify-center bg-zinc-950 text-zinc-100 cursor-pointer transition-opacity duration-300 ${
        exiting ? 'opacity-0 pointer-events-none' : 'opacity-100'
      }`}
    >
      <div className="flex flex-col items-center text-center px-6">
        <div className="animate-splash-logo relative mb-5 flex h-20 w-20 items-center justify-center rounded-2xl border border-emerald-500/35 bg-emerald-500/10 shadow-[0_0_45px_rgba(16,185,129,0.22)]">
          <Scissors className="h-9 w-9 text-emerald-400" />
        </div>

        <div className="animate-splash-text space-y-1.5">
          <h1 className="text-3xl font-bold tracking-tight text-white">
            Equi<span className="text-emerald-400">Ledger</span>
          </h1>
          <p className="text-xs uppercase tracking-[0.2em] text-zinc-400">
            Group Expense &amp; Settlement Engine
          </p>
        </div>

        <div className="mt-8 h-1 w-44 overflow-hidden rounded-full bg-zinc-800">
          <div className="animate-splash-bar h-full rounded-full bg-emerald-500" />
        </div>

        <button
          type="button"
          onClick={onComplete}
          className="mt-5 text-[11px] text-zinc-500 hover:text-zinc-300 transition-colors"
        >
          Tap anywhere to continue
        </button>
      </div>
    </div>
  );
}
