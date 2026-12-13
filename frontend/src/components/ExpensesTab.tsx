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


  return (
    <div className="space-y-4">
      <div className="rounded-lg border border-zinc-800 bg-zinc-900 p-5">
        <h2 className="text-lg font-semibold">Expenses</h2>
        <input
          type="text"
          value={searchQuery}
          onChange={(e) => onSearchChange(e.target.value)}
          placeholder="Search for an expense..."
        />
      </div>
    </div>
  );
}
