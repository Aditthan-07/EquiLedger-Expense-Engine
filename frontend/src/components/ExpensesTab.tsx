import { useEffect, useMemo, useState } from 'react';
import { ChevronDown, ChevronUp, Download, Pencil, Plus, Search, Trash2 } from 'lucide-react';
import type { Expense, GroupDetail, SplitMode } from '../types';
import { formatMinor, getCurrencyMeta, parseMajorToMinor } from '../utils/format';

interface ExpensePayload {
  title: string;
  expense_date: string;
  amount_minor: number;
  category: string;
  paid_by_id: string;
  split_mode: SplitMode;
  is_reimbursement: boolean;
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


  return (
    <div className="space-y-4">
      <p className="text-xs text-zinc-400">{livePreview.summaryText || `${expenses.length} expenses`}</p>
    </div>
  );
}
