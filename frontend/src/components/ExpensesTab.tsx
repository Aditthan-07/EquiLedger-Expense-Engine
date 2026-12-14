import { useEffect, useMemo, useState } from 'react';
import { ChevronDown, ChevronUp, CopyPlus, Download, Pencil, Plus, Repeat, Search, Trash2 } from 'lucide-react';
import type { Expense, GroupDetail, RecurrenceKind, SplitMode } from '../types';
import { formatMinor, getCurrencyMeta, parseMajorToMinor } from '../utils/format';

interface ExpensePayload {
  title: string;
  expense_date: string;
  amount_minor: number;
  category: string;
  paid_by_id: string;
  split_mode: SplitMode;
  is_reimbursement: boolean;
  recurrence?: RecurrenceKind;
  notes: string;
  splits: Array<{ participant_id: string; weight: number }>;
}

interface ExpensesTabProps {
  group: GroupDetail;
  expenses: Expense[];
  categories: string[];
  activeUserId: string;
  searchQuery: string;
  onSearchChange: (q: string) => void;
  categoryFilter: string;
  onCategoryFilterChange: (cat: string) => void;
  payerFilter: string;
  onPayerFilterChange: (pid: string) => void;
  onCreateExpense: (payload: ExpensePayload) => Promise<void>;
  onUpdateExpense: (expenseId: string, payload: ExpensePayload) => Promise<void>;
  onDeleteExpense: (expenseId: string) => Promise<void>;
}

const SPLIT_MODE_LABELS: Record<SplitMode, string> = {
  EVENLY: 'Evenly',
  BY_SHARES: 'Unevenly — By shares',
  BY_PERCENTAGE: 'Unevenly — By percentage (%)',
  BY_AMOUNT: 'Unevenly — By exact amount',
};

export function ExpensesTab({
  group,
  expenses,
  categories,
  activeUserId,
  searchQuery,
  onSearchChange,
  categoryFilter,
  onCategoryFilterChange,
  payerFilter,
  onPayerFilterChange,
  onCreateExpense,
  onUpdateExpense,
  onDeleteExpense,
}: ExpensesTabProps) {
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [expenseDate, setExpenseDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [amountInput, setAmountInput] = useState('');
  const [category, setCategory] = useState('General');
  const [paidById, setPaidById] = useState(activeUserId || group.participants[0]?.id || '');
  const [splitMode, setSplitMode] = useState<SplitMode>('EVENLY');
  const [isReimbursement, setIsReimbursement] = useState(false);
  const [recurrence, setRecurrence] = useState<RecurrenceKind>('none');
  const [notes, setNotes] = useState('');
  const [selectedIds, setSelectedIds] = useState<string[]>(() => group.participants.map((p) => p.id));
  const [weights, setWeights] = useState<Record<string, string>>({});
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const { symbol, minorUnits } = getCurrencyMeta(group.currency);

  const resetForm = () => {
    setEditingId(null);
    setTitle('');
    setExpenseDate(new Date().toISOString().slice(0, 10));
    setAmountInput('');
    setCategory('General');
    setPaidById(activeUserId || group.participants[0]?.id || '');
    setSplitMode('EVENLY');
    setIsReimbursement(false);
    setRecurrence('none');
    setNotes('');
    setSelectedIds(group.participants.map((p) => p.id));
    setWeights({});
    setError('');
  };

  useEffect(() => {
    if (editingId) return;
    const validIds = new Set(group.participants.map((p) => p.id));
    setPaidById((prev) => {
      if (activeUserId && validIds.has(activeUserId)) return activeUserId;
      if (prev && validIds.has(prev)) return prev;
      return group.participants[0]?.id ?? '';
    });
    setSelectedIds(group.participants.map((p) => p.id));
  }, [group, activeUserId, editingId]);

  const startEdit = (exp: Expense) => {
    const divisor = 10 ** minorUnits;
    setEditingId(exp.id);
    setTitle(exp.title);
    setExpenseDate(exp.expense_date);
    setAmountInput(minorUnits === 0 ? String(exp.amount_minor) : (exp.amount_minor / divisor).toFixed(minorUnits));
    setCategory(exp.category || 'General');
    setPaidById(exp.paid_by_id);
    setSplitMode(exp.split_mode);
    setIsReimbursement(exp.is_reimbursement);
    setRecurrence(exp.recurrence ?? 'none');
    setNotes(exp.notes || '');
    setSelectedIds(exp.splits.map((s) => s.participant_id));
    const nextWeights: Record<string, string> = {};
    for (const s of exp.splits) {
      if (exp.split_mode === 'BY_AMOUNT') {
        nextWeights[s.participant_id] = minorUnits === 0 ? String(s.amount_minor) : (s.amount_minor / divisor).toFixed(minorUnits);
      } else {
        nextWeights[s.participant_id] = String(s.weight);
      }
    }
    setWeights(nextWeights);
    setError('');
    setShowForm(true);
  };

  const toggleParticipant = (pid: string) => {
    setSelectedIds((prev) => (prev.includes(pid) ? prev.filter((id) => id !== pid) : [...prev, pid]));
  };

  const amountMinor = parseMajorToMinor(amountInput, group.currency);

  const livePreview = useMemo(() => {
    const map: Record<string, number> = {};
    if (amountMinor <= 0 || selectedIds.length === 0) {
      return { map, summaryText: '', isValid: true };
    }

    if (splitMode === 'EVENLY') {
      const base = Math.floor(amountMinor / selectedIds.length);
      const rem = amountMinor - base * selectedIds.length;
      selectedIds.forEach((id, idx) => {
        map[id] = base + (idx < rem ? 1 : 0);
      });
      return {
        map,
        summaryText: `${formatMinor(base, group.currency)} / person`,
        isValid: true,
      };
    }

    if (splitMode === 'BY_SHARES') {
      const wList = selectedIds.map((id) => Math.max(0, Number(weights[id] ?? '1') || 0));
      const totalW = wList.reduce((acc, v) => acc + v, 0);
      if (totalW <= 0) return { map, summaryText: 'Total shares must be > 0', isValid: false };
      let assigned = 0;
      selectedIds.forEach((id, idx) => {
        if (idx === selectedIds.length - 1) {
          map[id] = amountMinor - assigned;
        } else {
          const val = Math.floor((amountMinor * wList[idx]) / totalW);
          map[id] = val;
          assigned += val;
        }
      });
      return { map, summaryText: `Total shares: ${totalW}`, isValid: true };
    }

    if (splitMode === 'BY_PERCENTAGE') {
      const pcts = selectedIds.map((id) => Math.max(0, Number(weights[id] ?? '0') || 0));
      const pctSum = pcts.reduce((acc, v) => acc + v, 0);
      let assigned = 0;
      selectedIds.forEach((id, idx) => {
        if (idx === selectedIds.length - 1 && Math.abs(pctSum - 100) <= 0.01) {
          map[id] = amountMinor - assigned;
        } else {
          const val = Math.round((amountMinor * pcts[idx]) / 100);
          map[id] = val;
          assigned += val;
        }
      });
      const diff = Number((100 - pctSum).toFixed(2));
      const isValid = Math.abs(diff) <= 0.01;
      return {
        map,
        summaryText: isValid ? 'Sum: 100% ✓' : diff > 0 ? `${diff}% remaining` : `${Math.abs(diff)}% over 100%`,
        isValid,
      };
    }

    // BY_AMOUNT
    let exactSum = 0;
    selectedIds.forEach((id) => {
      const amt = parseMajorToMinor(weights[id] ?? '0', group.currency);
      map[id] = amt;
      exactSum += amt;
    });
    const diffMinor = amountMinor - exactSum;
    const isValid = diffMinor === 0;
    return {
      map,
      summaryText: isValid
        ? `Exact match: ${formatMinor(amountMinor, group.currency)} ✓`
        : diffMinor > 0
          ? `${formatMinor(diffMinor, group.currency)} remaining`
          : `${formatMinor(Math.abs(diffMinor), group.currency)} over total`,
      isValid,
    };
  }, [amountMinor, selectedIds, splitMode, weights, group.currency]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!title.trim()) {
      setError('Please enter an expense title.');
      return;
    }
    if (amountMinor <= 0) {
      setError('Amount must be greater than zero.');
      return;
    }
    if (!paidById) {
      setError('Select who paid for this expense.');
      return;
    }
    if (selectedIds.length === 0) {
      setError('Select at least one participant to split across.');
      return;
    }

    const splits = selectedIds.map((pid) => {
      const raw = weights[pid];
      if (splitMode === 'BY_AMOUNT') {
        return { participant_id: pid, weight: parseMajorToMinor(raw || '0', group.currency) };
      }
      if (splitMode === 'EVENLY') {
        return { participant_id: pid, weight: 1 };
      }
      const parsed = Number(raw || (splitMode === 'BY_SHARES' ? '1' : '0'));
      return { participant_id: pid, weight: Number.isFinite(parsed) ? parsed : 0 };
    });

    const payload: ExpensePayload = {
      title: title.trim(),
      expense_date: expenseDate,
      amount_minor: amountMinor,
      category: isReimbursement ? 'Reimbursement' : category,
      paid_by_id: paidById,
      split_mode: splitMode,
      is_reimbursement: isReimbursement,
      recurrence,
      notes: notes.trim(),
      splits,
    };

    setSubmitting(true);
    try {
      if (editingId) {
        await onUpdateExpense(editingId, payload);
      } else {
        await onCreateExpense(payload);
      }
      resetForm();
      setShowForm(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save expense.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold">Expenses</h2>
            <p className="text-sm text-zinc-500 dark:text-zinc-400">
              Here are the expenses created for this group.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <a
              href={`/api/groups/${group.id}/export/csv`}
              className="inline-flex items-center gap-1.5 rounded-md border border-zinc-300 dark:border-zinc-700 px-3 py-2 text-xs font-medium hover:bg-zinc-100 dark:hover:bg-zinc-800"
            >
              <Download className="h-3.5 w-3.5" /> CSV
            </a>
            <a
              href={`/api/groups/${group.id}/export/json`}
              download={`equiledger-${group.id}.json`}
              className="inline-flex items-center gap-1.5 rounded-md border border-zinc-300 dark:border-zinc-700 px-3 py-2 text-xs font-medium hover:bg-zinc-100 dark:hover:bg-zinc-800"
            >
              <Download className="h-3.5 w-3.5" /> JSON
            </a>
            <button
              type="button"
              onClick={() => {
                if (showForm) {
                  setShowForm(false);
                  resetForm();
                } else {
                  resetForm();
                  setShowForm(true);
                }
              }}
              className="inline-flex items-center gap-1.5 rounded-md bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-500 transition-colors"
            >
              <Plus className="h-4 w-4" /> {showForm ? 'Close form' : 'Create expense'}
            </button>
          </div>
        </div>

        <div className="mt-4 flex flex-col sm:flex-row gap-2">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-zinc-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder="Search for an expense…"
              aria-label="Search expenses"
              className="w-full rounded-md border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950 pl-9 pr-3 py-2 text-sm focus:border-emerald-500 focus:outline-none"
            />
          </div>
          <select
            aria-label="Filter by category"
            value={categoryFilter}
            onChange={(e) => onCategoryFilterChange(e.target.value)}
            className="rounded-md border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950 px-2.5 py-2 text-xs focus:border-emerald-500 focus:outline-none"
          >
            <option value="">All categories</option>
            {categories.map((cat) => (
              <option key={cat} value={cat}>
                {cat}
              </option>
            ))}
          </select>
          <select
            aria-label="Filter by payer"
            value={payerFilter}
            onChange={(e) => onPayerFilterChange(e.target.value)}
            className="rounded-md border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950 px-2.5 py-2 text-xs focus:border-emerald-500 focus:outline-none"
          >
            <option value="">All payers</option>
            {group.participants.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
          {(searchQuery || categoryFilter || payerFilter) && (
            <button
              type="button"
              onClick={() => {
                onSearchChange('');
                onCategoryFilterChange('');
                onPayerFilterChange('');
              }}
              className="rounded-md border border-zinc-300 dark:border-zinc-700 px-2.5 py-2 text-xs text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800"
            >
              Reset
            </button>
          )}
        </div>
      </div>

      {showForm && (
        <form
          onSubmit={handleSubmit}
          className="rounded-lg border border-emerald-500/40 bg-white dark:bg-zinc-900 p-5 space-y-4"
        >
          <h3 className="text-base font-semibold">{editingId ? 'Edit expense' : 'Create expense'}</h3>
          {error && (
            <div role="alert" className="rounded-md bg-rose-500/10 border border-rose-500/40 px-3 py-2 text-xs text-rose-400">
              {error}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-zinc-500 dark:text-zinc-300 mb-1" htmlFor="exp-title">
                Expense title
              </label>
              <input
                id="exp-title"
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Beach Dinner"
                className="w-full rounded-md border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950 px-3 py-2 text-sm focus:border-emerald-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-zinc-500 dark:text-zinc-300 mb-1" htmlFor="exp-date">
                Expense date
              </label>
              <input
                id="exp-date"
                type="date"
                value={expenseDate}
                onChange={(e) => setExpenseDate(e.target.value)}
                className="w-full rounded-md border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950 px-3 py-2 text-sm focus:border-emerald-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-zinc-500 dark:text-zinc-300 mb-1" htmlFor="exp-amount">
                Amount ({symbol} {group.currency})
              </label>
              <input
                id="exp-amount"
                type="number"
                step={group.currency === 'JPY' ? '1' : '0.01'}
                min="0"
                value={amountInput}
                onChange={(e) => setAmountInput(e.target.value)}
                placeholder="0.00"
                className="w-full rounded-md border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950 px-3 py-2 text-sm focus:border-emerald-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-zinc-500 dark:text-zinc-300 mb-1" htmlFor="exp-cat">
                Category
              </label>
              <select
                id="exp-cat"
                value={category}
                disabled={isReimbursement}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full rounded-md border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950 px-3 py-2 text-sm focus:border-emerald-500 focus:outline-none"
              >
                {categories.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-zinc-500 dark:text-zinc-300 mb-1" htmlFor="exp-payer">
                Paid by
              </label>
              <select
                id="exp-payer"
                value={paidById}
                onChange={(e) => setPaidById(e.target.value)}
                className="w-full rounded-md border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950 px-3 py-2 text-sm focus:border-emerald-500 focus:outline-none"
              >
                {group.participants.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-zinc-500 dark:text-zinc-300 mb-1" htmlFor="exp-mode">
                Split mode
              </label>
              <select
                id="exp-mode"
                value={splitMode}
                onChange={(e) => setSplitMode(e.target.value as SplitMode)}
                className="w-full rounded-md border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950 px-3 py-2 text-sm focus:border-emerald-500 focus:outline-none"
              >
                {(Object.keys(SPLIT_MODE_LABELS) as SplitMode[]).map((mode) => (
                  <option key={mode} value={mode}>
                    {SPLIT_MODE_LABELS[mode]}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <label className="inline-flex items-center gap-2 text-xs text-zinc-400 cursor-pointer">
              <input
                type="checkbox"
                checked={isReimbursement}
                onChange={(e) => setIsReimbursement(e.target.checked)}
                className="rounded border-zinc-700 accent-emerald-500"
              />
              This is a reimbursement
            </label>
            {!isReimbursement && (
              <div className="flex items-center gap-2">
                <label className="text-xs text-zinc-400" htmlFor="exp-recurrence">
                  Repeat
                </label>
                <select
                  id="exp-recurrence"
                  value={recurrence}
                  onChange={(e) => setRecurrence(e.target.value as RecurrenceKind)}
                  className="rounded-md border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950 px-2.5 py-1 text-xs focus:border-emerald-500 focus:outline-none"
                >
                  <option value="none">One-time</option>
                  <option value="weekly">Weekly</option>
                  <option value="monthly">Monthly</option>
                </select>
              </div>
            )}
          </div>

          <div>
            <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
              <div className="flex items-center gap-2">
                <span className="text-xs font-medium text-zinc-400">Paid for</span>
                {livePreview.summaryText && (
                  <span
                    className={`rounded px-2 py-0.5 text-[11px] font-medium ${
                      livePreview.isValid
                        ? 'bg-emerald-500/15 text-emerald-400'
                        : 'bg-amber-500/15 text-amber-400'
                    }`}
                  >
                    {livePreview.summaryText}
                  </span>
                )}
              </div>
              <button
                type="button"
                onClick={() =>
                  setSelectedIds(
                    selectedIds.length === group.participants.length ? [] : group.participants.map((p) => p.id)
                  )
                }
                className="text-xs text-emerald-500 hover:text-emerald-400"
              >
                {selectedIds.length === group.participants.length ? 'Select none' : 'Select all'}
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {group.participants.map((p) => {
                const checked = selectedIds.includes(p.id);
                const previewAmt = livePreview.map[p.id];
                return (
                  <div
                    key={p.id}
                    className="flex items-center justify-between gap-2 rounded-md border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 px-3 py-2"
                  >
                    <label className="inline-flex items-center gap-2 text-sm cursor-pointer min-w-0">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleParticipant(p.id)}
                        className="accent-emerald-500"
                      />
                      <span className="truncate">{p.name}</span>
                    </label>
                    <div className="flex items-center gap-2 shrink-0">
                      {checked && previewAmt !== undefined && (
                        <span className="text-[11px] text-zinc-400 tabular-nums">
                          {formatMinor(previewAmt, group.currency)}
                        </span>
                      )}
                      {checked && splitMode !== 'EVENLY' && (
                        <input
                          type="number"
                          step="0.01"
                          min="0"
                          aria-label={`${p.name} split input`}
                          value={weights[p.id] ?? (splitMode === 'BY_SHARES' ? '1' : '')}
                          onChange={(e) => setWeights((prev) => ({ ...prev, [p.id]: e.target.value }))}
                          placeholder={splitMode === 'BY_PERCENTAGE' ? '%' : splitMode === 'BY_AMOUNT' ? symbol : '1'}
                          className="w-20 rounded border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-2 py-1 text-right text-xs focus:border-emerald-500 focus:outline-none"
                        />
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-zinc-500 dark:text-zinc-300 mb-1" htmlFor="exp-notes">
              Notes
            </label>
            <input
              id="exp-notes"
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Optional note or receipt reference"
              className="w-full rounded-md border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950 px-3 py-2 text-sm focus:border-emerald-500 focus:outline-none"
            />
          </div>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => {
                setShowForm(false);
                resetForm();
              }}
              className="rounded-md border border-zinc-300 dark:border-zinc-700 px-3.5 py-2 text-xs font-medium hover:bg-zinc-100 dark:hover:bg-zinc-800"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="rounded-md bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-500 disabled:opacity-50"
            >
              {submitting ? 'Saving…' : editingId ? 'Save changes' : 'Create'}
            </button>
          </div>
        </form>
      )}

      <div className="rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 divide-y divide-zinc-200 dark:divide-zinc-800">
        {expenses.length === 0 ? (
          <p className="p-8 text-center text-sm text-zinc-500 dark:text-zinc-400">
            No expenses yet. Click &ldquo;Create expense&rdquo; above to add the first one!
          </p>
        ) : (
          expenses.map((exp) => {
            const isOpen = expandedId === exp.id;
            return (
              <div key={exp.id} className="p-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-medium text-sm">{exp.title}</span>
                      <span className="rounded bg-zinc-100 dark:bg-zinc-800 px-2 py-0.5 text-[11px] text-zinc-500 dark:text-zinc-300">
                        {exp.category}
                      </span>
                      {exp.is_reimbursement && (
                        <span className="rounded bg-emerald-500/15 px-2 py-0.5 text-[11px] text-emerald-400">
                          Reimbursement
                        </span>
                      )}
                      {exp.recurrence && exp.recurrence !== 'none' && (
                        <span className="inline-flex items-center gap-1 rounded bg-sky-500/15 px-2 py-0.5 text-[11px] text-sky-400 capitalize">
                          <Repeat className="h-3 w-3" /> {exp.recurrence}
                        </span>
                      )}
                    </div>
                    <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
                      Paid by <strong className="text-zinc-700 dark:text-zinc-200">{exp.paid_by_name}</strong> ·{' '}
                      {exp.expense_date} · {exp.split_mode.toLowerCase().replace('_', ' ')}
                    </p>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <span className="font-semibold text-sm tabular-nums mr-1">
                      {formatMinor(exp.amount_minor, group.currency)}
                    </span>
                    <button
                      type="button"
                      onClick={() => setExpandedId(isOpen ? null : exp.id)}
                      aria-label={`Toggle details for ${exp.title}`}
                      className="rounded p-1 text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800"
                    >
                      {isOpen ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
                    </button>
                    <button
                      type="button"
                      onClick={() => startEdit(exp)}
                      aria-label={`Edit ${exp.title}`}
                      className="rounded p-1 text-zinc-400 hover:text-emerald-400 hover:bg-zinc-100 dark:hover:bg-zinc-800"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </button>
                    {!exp.is_reimbursement && (
                      <button
                        type="button"
                        onClick={() =>
                          onCreateExpense({
                            title: exp.title,
                            expense_date: new Date().toISOString().slice(0, 10),
                            amount_minor: exp.amount_minor,
                            category: exp.category,
                            paid_by_id: exp.paid_by_id,
                            split_mode: exp.split_mode,
                            is_reimbursement: false,
                            recurrence: exp.recurrence ?? 'none',
                            notes: exp.notes,
                            splits: exp.splits.map((s) => ({
                              participant_id: s.participant_id,
                              weight: exp.split_mode === 'BY_AMOUNT' ? s.amount_minor : s.weight,
                            })),
                          })
                        }
                        aria-label={`Duplicate ${exp.title}`}
                        title="Duplicate expense with today's date"
                        className="rounded p-1 text-zinc-400 hover:text-emerald-400 hover:bg-zinc-100 dark:hover:bg-zinc-800"
                      >
                        <CopyPlus className="h-3.5 w-3.5" />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => onDeleteExpense(exp.id)}
                      aria-label={`Delete ${exp.title}`}
                      className="rounded p-1 text-rose-500 hover:bg-rose-500/10"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>

                {isOpen && (
                  <div className="mt-3 rounded-md bg-zinc-50 dark:bg-zinc-950 p-3 text-xs space-y-1.5 border border-zinc-200 dark:border-zinc-800">
                    {exp.notes && <p className="text-zinc-400 italic mb-1.5">Note: {exp.notes}</p>}
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                      {exp.splits.map((s) => (
                        <div
                          key={s.participant_id}
                          className="flex justify-between rounded bg-white dark:bg-zinc-900 px-2.5 py-1.5 border border-zinc-200 dark:border-zinc-800"
                        >
                          <span>{s.participant_name}</span>
                          <span className="font-medium tabular-nums">
                            {formatMinor(s.amount_minor, group.currency)}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
