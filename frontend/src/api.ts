import type {
  ActivityEntry,
  BalancesResponse,
  CurrencyOption,
  Expense,
  GroupDetail,
  GroupSummary,
  RecurrenceKind,
  SplitMode,
  StatsResponse,
} from './types';

async function request<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    headers: { 'Content-Type': 'application/json', ...(init?.headers ?? {}) },
    ...init,
  });
  if (!res.ok) {
    let msg = `Request failed (${res.status})`;
    try {
      const errBody = await res.json();
      if (errBody?.detail) msg = String(errBody.detail);
    } catch {
      // keep default message
    }
    throw new Error(msg);
  }
  return res.json() as Promise<T>;
}

export const api = {
  getMeta: () =>
    request<{ currencies: CurrencyOption[]; categories: string[]; split_modes: SplitMode[] }>('/api/meta'),
  listGroups: () => request<{ groups: GroupSummary[] }>('/api/groups'),
  getGroup: (id: string) => request<GroupDetail>(`/api/groups/${id}`),
  createGroup: (payload: {
    name: string;
    currency: string;
    information: string;
    participants: Array<{ name: string; upi_id: string }>;
  }) => request<GroupDetail>('/api/groups', { method: 'POST', body: JSON.stringify(payload) }),
  importGroupSnapshot: (snapshot: unknown) =>
    request<GroupDetail>('/api/groups/import', { method: 'POST', body: JSON.stringify(snapshot) }),
  updateGroup: (
    id: string,
    payload: {
      name: string;
      currency: string;
      information: string;
      participants: Array<{ id?: string; name: string; upi_id: string }>;
    }
  ) => request<GroupDetail>(`/api/groups/${id}`, { method: 'PUT', body: JSON.stringify(payload) }),
  deleteGroup: (id: string) => request<{ deleted: boolean }>(`/api/groups/${id}`, { method: 'DELETE' }),
  listExpenses: (groupId: string, q = '', category = '', paidById = '') => {
    const params = new URLSearchParams();
    if (q) params.set('q', q);
    if (category) params.set('category', category);
    if (paidById) params.set('paid_by_id', paidById);
    const qs = params.toString();
    return request<{ expenses: Expense[] }>(`/api/groups/${groupId}/expenses${qs ? `?${qs}` : ''}`);
  },
  addExpense: (
    groupId: string,
    payload: {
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
  ) => request<Expense>(`/api/groups/${groupId}/expenses`, { method: 'POST', body: JSON.stringify(payload) }),
  updateExpense: (
    groupId: string,
    expenseId: string,
    payload: {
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
  ) =>
    request<Expense>(`/api/groups/${groupId}/expenses/${expenseId}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
  deleteExpense: (groupId: string, expenseId: string) =>
    request<{ deleted: boolean }>(`/api/groups/${groupId}/expenses/${expenseId}`, { method: 'DELETE' }),
  getBalances: (groupId: string) => request<BalancesResponse>(`/api/groups/${groupId}/balances`),
  settleTransfer: (groupId: string, payload: { from_id: string; to_id: string; amount_minor: number }) =>
    request<Expense>(`/api/groups/${groupId}/settle`, { method: 'POST', body: JSON.stringify(payload) }),
  getStats: (groupId: string) => request<StatsResponse>(`/api/groups/${groupId}/stats`),
  getActivity: (groupId: string) => request<{ activity: ActivityEntry[] }>(`/api/groups/${groupId}/activity`),
};
