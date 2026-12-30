import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, expect, test, vi } from 'vitest';
import App from './App.jsx';

const parent = { id: 1, role: 'parent' };
const nursery = {
  id: 1, name: 'Les Lutins', address: 'Maârif', city: 'Casablanca', description: '',
  min_age_months: 3, max_age_months: 36, price_per_day: 200,
};
const booking = {
  id: 5, children: ['Lina', 'Adam'], nursery_name: 'Les Lutins', parent_name: 'Sara', day: '2027-01-05',
  status: 'en_attente', payment_status: 'non_paye', total_price: 400,
};

// Chaque route donne [statut, réponse], ou une fonction qui reçoit la requête.
function open(path, routes) {
  const fetchMock = vi.fn(async (url, { method }) => {
    const answer = routes[`${method} ${url}`] ?? [404, { error: `Route inconnue : ${method} ${url}` }];
    const [status, body] = typeof answer === 'function' ? answer() : answer;
    return { status, ok: status < 400, json: async () => body };
  });
  vi.stubGlobal('fetch', fetchMock);
  render(<MemoryRouter initialEntries={[path]}><App /></MemoryRouter>);
  return (method, url) => fetchMock.mock.calls
    .filter(([calledUrl, options]) => calledUrl === url && options.method === method)
    .map(([, options]) => options.body && JSON.parse(options.body));
}
const as = (user) => ({ 'GET /api/auth/me': [200, user] });
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

test('recherche : la ville est envoyée et une liste vide est expliquée', async () => {
  const calls = open('/', {
    ...as(null), 'GET /api/nurseries': [200, [nursery]], 'GET /api/nurseries?city=Tanger&age_months=': [200, []],
  });
  await screen.findByRole('link', { name: 'Les Lutins' });
  fireEvent.change(screen.getByLabelText('Ville'), { target: { value: 'Tanger' } });
  fireEvent.submit(screen.getByRole('button', { name: 'Rechercher' }).closest('form'));
  await screen.findByText(/Aucune garderie ne correspond/);
  expect(calls('GET', '/api/nurseries?city=Tanger&age_months=')).toHaveLength(1);
});

test('recherche : une panne du serveur affiche un message', async () => {
  open('/', { ...as(null), 'GET /api/nurseries': [500, null] });
  expect((await screen.findByRole('alert')).textContent).toMatch(/Le serveur ne répond pas/);
});

test('un visiteur ne peut pas ouvrir les pages protégées', async () => {
  open('/admin', as(null));
  await screen.findByRole('heading', { name: 'Se connecter' });
  expect(screen.queryByText('Tableau de bord')).toBeNull();
});

test('un parent ne peut pas ouvrir le tableau de bord', async () => {
  open('/admin', { ...as(parent), 'GET /api/nurseries': [200, []] });
  await screen.findByText(/Aucune garderie/);
  expect(screen.queryByText('Tableau de bord')).toBeNull();
});

test('connexion : une erreur, puis une réussite, puis la déconnexion', async () => {
  let attempts = 0;
  const calls = open('/connexion', {
    ...as(null),
    'POST /api/auth/login': () => (attempts++ ? [200, parent] : [401, { error: 'E-mail ou mot de passe incorrect.' }]),
    'POST /api/auth/logout': [204, null],
    'GET /api/nurseries': [200, [nursery]],
  });
  const form = (await screen.findByRole('heading', { name: 'Se connecter' })).closest('form');
  fireEvent.change(screen.getByLabelText('E-mail'), { target: { value: 'sara@test.ma' } });
  fireEvent.submit(form);
  expect((await screen.findByRole('alert')).textContent).toMatch(/incorrect/);
  fireEvent.submit(form);
  fireEvent.click(await screen.findByRole('button', { name: 'Se déconnecter' }));
  await screen.findByRole('link', { name: 'Se connecter' });
  expect(calls('POST', '/api/auth/login')[0].email).toBe('sara@test.ma');
});

test('création d\'un compte parent', async () => {
  const calls = open('/connexion', { ...as(null), 'POST /api/auth/register': [201, parent], 'GET /api/nurseries': [200, []] });
  fireEvent.click(await screen.findByRole('button', { name: 'Créer un compte parent' }));
  fireEvent.change(screen.getByLabelText('Nom'), { target: { value: 'Sara' } });
  fireEvent.submit(screen.getByRole('button', { name: 'Créer mon compte' }).closest('form'));
  await screen.findByRole('link', { name: 'Mes enfants' });
  expect(calls('POST', '/api/auth/register')[0].name).toBe('Sara');
});

test('enfants : un refus est affiché, puis l\'enfant est ajouté', async () => {
  let attempts = 0;
  open('/enfants', {
    ...as(parent),
    'GET /api/children': [200, []],
    'POST /api/children': () => (attempts++
      ? [201, { id: 7, first_name: 'Lina', birth_date: '2024-05-10' }]
      : [400, { error: 'Le prénom est obligatoire.' }]),
  });
  const form = (await screen.findByRole('button', { name: 'Ajouter' })).closest('form');
  fireEvent.submit(form);
  expect((await screen.findByRole('alert')).textContent).toBe('Le prénom est obligatoire.');
  fireEvent.submit(form);
  await screen.findByRole('heading', { name: 'Lina' });
  expect(screen.queryByRole('alert')).toBeNull();
});

test('la garderie accepte ou refuse une demande', async () => {
  const calls = open('/reservations', {
    ...as({ id: 2, role: 'garderie' }),
    'GET /api/bookings': [200, [booking]],
    'PATCH /api/bookings/5/status': [409, { error: 'Cette demande est déjà traitée.' }],
  });
  await screen.findByRole('heading', { name: 'Lina, Adam' });
  expect(screen.getByText(/Sara/)).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Accepter' }));
  expect((await screen.findByRole('alert')).textContent).toMatch(/déjà traitée/);
  fireEvent.click(screen.getByRole('button', { name: 'Refuser' }));
  await waitFor(() => expect(calls('PATCH', '/api/bookings/5/status')).toEqual([{ status: 'confirmee' }, { status: 'refusee' }]));
});

test('le parent paie ou annule une réservation confirmée', async () => {
  const calls = open('/reservations', {
    ...as(parent),
    'GET /api/bookings': [200, [{ ...booking, status: 'confirmee' }]],
    'POST /api/bookings/5/pay': [200, {}],
    'PATCH /api/bookings/5/status': [200, {}],
  });
  fireEvent.click(await screen.findByRole('button', { name: 'Simuler un refus' }));
  fireEvent.click(screen.getByRole('button', { name: 'Payer (test)' }));
  fireEvent.click(screen.getByRole('button', { name: 'Annuler' }));
  await waitFor(() => expect(calls('GET', '/api/bookings')).toHaveLength(4));
  expect(calls('POST', '/api/bookings/5/pay')).toEqual([{ simulate: 'failure' }, { simulate: 'success' }]);
  expect(calls('PATCH', '/api/bookings/5/status')).toEqual([{ status: 'annulee' }]);
});

test('l\'administrateur voit les indicateurs', async () => {
  open('/admin', {
    ...as({ id: 3, role: 'admin' }),
    'GET /api/admin/stats': [200, { parents: 12, nurseries: 4, bookings: 30, pending: 2, revenue: 5400 }],
  });
  await screen.findByText('5400');
  expect(screen.getByText('Paiements de test (DH)')).toBeTruthy();
});
