import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, expect, test, vi } from 'vitest';
import Nursery from './Nursery.jsx';

const nursery = {
  id: 1, name: 'Les Lutins', address: 'Maârif', city: 'Casablanca', description: '', price_per_day: 200,
  days: [{ day: '2027-01-04', places: 0 }, { day: '2027-01-05', places: 1 }],
};
const children = [{ id: 7, first_name: 'Lina' }, { id: 8, first_name: 'Adam' }];

function open(bookingAnswer) {
  const answers = { '/api/nurseries/1': [200, nursery], '/api/children': [200, children], '/api/bookings': bookingAnswer };
  const fetchMock = vi.fn(async (url) => {
    const [status, body] = answers[url];
    return { status, ok: status < 400, json: async () => body };
  });
  vi.stubGlobal('fetch', fetchMock);
  render(
    <MemoryRouter initialEntries={['/garderies/1']}>
      <Routes><Route path="/garderies/:id" element={<Nursery user={{ role: 'parent' }} />} /></Routes>
    </MemoryRouter>,
  );
  return fetchMock;
}
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

test('réserver deux enfants : prix total et demande envoyée', async () => {
  const fetchMock = open([201, {}]);
  const [full, free] = await screen.findAllByRole('radio');
  expect(full.disabled).toBe(true);
  expect(screen.getByRole('button', { name: 'Réserver' }).disabled).toBe(true);
  fireEvent.click(free);
  fireEvent.click(await screen.findByLabelText('Lina'));
  fireEvent.click(screen.getByLabelText('Adam'));
  expect(screen.getByText('Total : 400 DH')).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Réserver' }));
  await screen.findByText(/Demande envoyée/);
  const call = fetchMock.mock.calls.find(([url]) => url === '/api/bookings');
  expect(JSON.parse(call[1].body)).toEqual({ nursery_id: 1, day: '2027-01-05', child_ids: [7, 8] });
});

test("un refus du serveur s'affiche", async () => {
  open([409, { error: "Il reste 1 place(s) pour 2 enfant(s). Rien n'a été réservé." }]);
  fireEvent.click((await screen.findAllByRole('radio'))[1]);
  fireEvent.click(await screen.findByLabelText('Lina'));
  fireEvent.click(screen.getByRole('button', { name: 'Réserver' }));
  expect((await screen.findByRole('alert')).textContent).toMatch(/Rien n'a été réservé/);
});
