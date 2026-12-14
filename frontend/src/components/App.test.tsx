import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import App from '../App';

describe('EquiLedger UI workspace', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('shows mobile splash intro and blank-canvas onboarding when no groups exist', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url.endsWith('/api/meta')) {
        return new Response(
          JSON.stringify({
            currencies: [{ code: 'INR', name: 'Indian Rupee (INR)', symbol: '₹', minor_units: 2 }],
            categories: ['General'],
            split_modes: ['EVENLY'],
          })
        );
      }
      return new Response(JSON.stringify({ groups: [] }));
    });

    render(<App />);

    expect(screen.getByRole('dialog', { name: 'EquiLedger welcome' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Tap anywhere to continue/i }));

    expect(await screen.findByRole('heading', { name: 'Create your first group' })).toBeInTheDocument();
    expect(screen.getByLabelText('Group name')).toHaveValue('');
    expect(screen.getByLabelText('Person 1 name')).toHaveValue('');
  });

  it('renders group tabs, live split preview, and 2-step delete guard', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url.endsWith('/api/meta')) {
        return new Response(
          JSON.stringify({
            currencies: [{ code: 'INR', name: 'Indian Rupee (INR)', symbol: '₹', minor_units: 2 }],
            categories: ['General', 'Food & Drinks'],
            split_modes: ['EVENLY', 'BY_SHARES', 'BY_PERCENTAGE', 'BY_AMOUNT'],
          })
        );
      }
      if (url.endsWith('/api/groups')) {
        return new Response(
          JSON.stringify({
            groups: [
              {
                id: 'grp_1',
                name: 'Weekend Trip',
                currency: 'INR',
                information: '',
                created_at: '2026-12-14T00:00:00Z',
                participant_count: 2,
                expense_count: 1,
              },
            ],
          })
        );
      }
      if (url.endsWith('/api/groups/grp_1')) {
        return new Response(
          JSON.stringify({
            id: 'grp_1',
            name: 'Weekend Trip',
            currency: 'INR',
            information: '',
            created_at: '2026-12-14T00:00:00Z',
            participants: [
              { id: 'u1', name: 'Aditthan', upi_id: 'aditthan@okicici' },
              { id: 'u2', name: 'Karthik', upi_id: '' },
            ],
            referenced_participant_ids: ['u1', 'u2'],
          })
        );
      }
      if (url.includes('/expenses')) {
        return new Response(
          JSON.stringify({
            expenses: [
              {
                id: 'e1',
                group_id: 'grp_1',
                title: 'Beach Villa',
                expense_date: '2026-12-13',
                amount_minor: 400000,
                category: 'General',
                paid_by_id: 'u1',
                paid_by_name: 'Aditthan',
                split_mode: 'EVENLY',
                is_reimbursement: false,
                notes: '',
                created_at: '2026-12-13T10:00:00Z',
                splits: [
                  { participant_id: 'u1', participant_name: 'Aditthan', amount_minor: 200000, weight: 1 },
                  { participant_id: 'u2', participant_name: 'Karthik', amount_minor: 200000, weight: 1 },
                ],
              },
            ],
          })
        );
      }
      if (url.endsWith('/balances')) {
        return new Response(
          JSON.stringify({
            currency: 'INR',
            balances: [
              { participant_id: 'u1', name: 'Aditthan', upi_id: 'aditthan@okicici', net_minor: 200000, formatted: '₹2,000.00' },
              { participant_id: 'u2', name: 'Karthik', upi_id: '', net_minor: -200000, formatted: '-₹2,000.00' },
            ],
            reimbursements: [
              {
                from_id: 'u2',
                from_name: 'Karthik',
                to_id: 'u1',
                to_name: 'Aditthan',
                to_upi_id: 'aditthan@okicici',
                amount_minor: 200000,
                formatted: '₹2,000.00',
                upi_link: 'upi://pay?pa=aditthan%40okicici&am=2000.00&cu=INR',
              },
            ],
            raw_pairwise_count: 1,
            simplified_count: 1,
            transfers_saved: 0,
            whatsapp_summary: 'Weekend Trip summary',
          })
        );
      }
      if (url.endsWith('/stats')) {
        return new Response(
          JSON.stringify({
            currency: 'INR',
            total_spend_minor: 400000,
            total_reimbursements_minor: 0,
            expense_count: 1,
            reimbursement_count: 0,
            by_participant: [],
            by_category: [],
            over_time: [],
          })
        );
      }
      return new Response(JSON.stringify({ activity: [] }));
    });

    render(<App skipSplash />);

    expect(await screen.findByRole('heading', { name: 'Weekend Trip' })).toBeInTheDocument();
    expect(screen.getByText('Beach Villa')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Duplicate Beach Villa' })).toBeInTheDocument();
    expect(screen.getByLabelText('Filter by category')).toBeInTheDocument();
    expect(screen.getByLabelText('Filter by payer')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Create expense/i }));
    fireEvent.change(screen.getByLabelText(/Amount/i), { target: { value: '1000' } });
    expect(screen.getByText(/₹500\.00 \/ person/)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('tab', { name: /Balances/i }));
    await waitFor(() => {
      expect(screen.getByText('Suggested reimbursements')).toBeInTheDocument();
    });
    fireEvent.click(screen.getByRole('button', { name: /Show QR for Aditthan/i }));
    expect(await screen.findByRole('dialog', { name: /UPI QR payment to Aditthan/i })).toBeInTheDocument();
    expect(screen.getByText('aditthan@okicici')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Close QR dialog' }));

    fireEvent.click(screen.getByRole('tab', { name: /Settings/i }));
    expect(screen.getAllByText(/In use/)).toHaveLength(2);
    fireEvent.click(screen.getByRole('button', { name: 'Delete group' }));
    expect(screen.getByRole('button', { name: 'Confirm permanent delete' })).toBeInTheDocument();
  });
});
