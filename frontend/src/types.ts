export type SplitMode = 'EVENLY' | 'BY_SHARES' | 'BY_PERCENTAGE' | 'BY_AMOUNT';
export type RecurrenceKind = 'none' | 'weekly' | 'monthly';

export interface Participant {
  id: string;
  group_id?: string;
  name: string;
  upi_id: string;
  position?: number;
}

export interface GroupSummary {
  id: string;
  name: string;
  currency: string;
  information: string;
  created_at: string;
  participant_count: number;
  expense_count: number;
}

export interface GroupDetail {
  id: string;
  name: string;
  currency: string;
  information: string;
  created_at: string;
  participants: Participant[];
  referenced_participant_ids?: string[];
}

export interface ExpenseSplit {
  participant_id: string;
  participant_name: string;
  amount_minor: number;
  weight: number;
}

export interface Expense {
  id: string;
  group_id: string;
  title: string;
  expense_date: string;
  amount_minor: number;
  category: string;
  paid_by_id: string;
  paid_by_name: string;
  split_mode: SplitMode;
  is_reimbursement: boolean;
  recurrence?: RecurrenceKind;
  notes: string;
  created_at: string;
  splits: ExpenseSplit[];
}

export interface BalanceRow {
  participant_id: string;
  name: string;
  upi_id: string;
  net_minor: number;
  formatted: string;
}

export interface ReimbursementRow {
  from_id: string;
  from_name: string;
  to_id: string;
  to_name: string;
  to_upi_id: string;
  amount_minor: number;
  formatted: string;
  upi_link: string;
}

export interface BalancesResponse {
  currency: string;
  balances: BalanceRow[];
  reimbursements: ReimbursementRow[];
  raw_pairwise_count: number;
  simplified_count: number;
  transfers_saved: number;
  whatsapp_summary: string;
}

export interface StatsResponse {
  currency: string;
  total_spend_minor: number;
  total_reimbursements_minor: number;
  expense_count: number;
  reimbursement_count: number;
  by_participant: Array<{
    participant_id: string;
    name: string;
    paid_minor: number;
    share_minor: number;
    expense_count: number;
    paid_pct: number;
  }>;
  by_category: Array<{
    category: string;
    amount_minor: number;
    pct: number;
  }>;
  over_time: Array<{
    date: string;
    amount_minor: number;
  }>;
}

export interface ActivityEntry {
  id: number;
  group_id: string;
  action: string;
  summary: string;
  created_at: string;
}

export interface CurrencyOption {
  code: string;
  name: string;
  symbol: string;
  minor_units: number;
}
