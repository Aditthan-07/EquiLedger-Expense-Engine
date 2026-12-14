import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { Copy, QrCode, X } from 'lucide-react';
import type { ReimbursementRow } from '../types';

interface UpiQrModalProps {
  transfer: ReimbursementRow;
  onClose: () => void;
}

export function UpiQrModal({ transfer, onClose }: UpiQrModalProps) {
  const [svgDataUri, setSvgDataUri] = useState('');
  const [copiedId, setCopiedId] = useState(false);

  useEffect(() => {
    let active = true;
    QRCode.toString(transfer.upi_link, {
      type: 'svg',
      margin: 2,
      width: 220,
      color: { dark: '#09090b', light: '#ffffff' },
    })
      .then((svg) => {
        if (active) {
          setSvgDataUri(`data:image/svg+xml;utf8,${encodeURIComponent(svg)}`);
        }
      })
      .catch(() => {
        if (active) setSvgDataUri('');
      });
    return () => {
      active = false;
    };
  }, [transfer.upi_link]);

  const handleCopyUpi = async () => {
    try {
      await navigator.clipboard?.writeText(transfer.to_upi_id);
      setCopiedId(true);
      setTimeout(() => setCopiedId(false), 1800);
    } catch {
      setCopiedId(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-label={`UPI QR payment to ${transfer.to_name}`}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
    >
      <div className="w-full max-w-sm rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5 space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <QrCode className="h-4 w-4 text-emerald-500" />
            <h3 className="text-base font-semibold">Pay via UPI QR</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close QR dialog"
            className="rounded p-1 text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="rounded-lg bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 p-4 flex flex-col items-center gap-3">
          {svgDataUri ? (
            <img
              src={svgDataUri}
              alt={`UPI QR code for ${transfer.to_name}`}
              className="h-48 w-48 rounded-lg bg-white p-1.5"
            />
          ) : (
            <div className="h-48 w-48 rounded-lg bg-zinc-200 dark:bg-zinc-800 flex items-center justify-center text-xs text-zinc-500">
              Generating QR…
            </div>
          )}

          <div className="text-center space-y-1">
            <p className="text-sm font-semibold">
              {transfer.from_name} → {transfer.to_name}
            </p>
            <p className="text-xl font-bold text-emerald-500 tabular-nums">{transfer.formatted}</p>
            <button
              type="button"
              onClick={handleCopyUpi}
              className="inline-flex items-center gap-1.5 rounded-md border border-zinc-300 dark:border-zinc-700 px-2.5 py-1 text-xs text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800"
            >
              <Copy className="h-3 w-3" />
              {copiedId ? 'Copied UPI ID' : transfer.to_upi_id}
            </button>
          </div>
        </div>

        <a
          href={transfer.upi_link}
          className="block w-full text-center rounded-md bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-500"
        >
          Open UPI App Directly
        </a>
      </div>
    </div>
  );
}
