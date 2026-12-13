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

});
