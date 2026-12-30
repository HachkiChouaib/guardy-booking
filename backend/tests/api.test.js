import assert from 'node:assert/strict';
import { after, before, beforeEach, test } from 'node:test';
import bcrypt from 'bcryptjs';
import request from 'supertest';
import { app } from '../src/app.js';
import { migrate, pool } from '../src/db.js';
import { addDays, today } from '../src/rules.js';

const day = addDays(today(), 5);
const PASSWORD = 'motdepasse';
let hash;
let parent;
let owner;
let nursery;

async function login(name, role) {
  await pool.query(
    'INSERT INTO users (name, email, password_hash, role) VALUES ($1, $2, $3, $4)',
    [name, `${name}@test.ma`, hash, role],
  );
  const agent = request.agent(app);
  await agent.post('/api/auth/login').send({ email: `${name}@test.ma`, password: PASSWORD }).expect(200);
  return agent;
}

async function addNursery(ownerName, capacity = 2) {
  const { rows } = await pool.query(
    `INSERT INTO nurseries (owner_id, name, city, address, min_age_months, max_age_months, capacity, price_per_day)
     SELECT id, $1, 'Casablanca', 'Maârif', 0, 60, $2, 100 FROM users WHERE name = $1 RETURNING id`,
    [ownerName, capacity],
  );
  return rows[0].id;
}

const addChild = async (agent, name = 'Lina', birthDate = addDays(today(), -700)) =>
  (await agent.post('/api/children').send({ first_name: name, birth_date: birthDate }).expect(201)).body.id;
const book = (agent, childIds, nurseryId = nursery, onDay = day) =>
  agent.post('/api/bookings').send({ nursery_id: nurseryId, day: onDay, child_ids: childIds });
const placesLeft = async () =>
  (await request(app).get(`/api/nurseries/${nursery}`)).body.days.find((d) => d.day === day).places;

before(async () => {
  if (!/test/.test(process.env.DATABASE_URL ?? '')) throw new Error('DATABASE_URL doit viser une base de test.');
  await migrate();
  hash = await bcrypt.hash(PASSWORD, 4);
});
beforeEach(async () => {
  await pool.query('TRUNCATE users RESTART IDENTITY CASCADE');
  parent = await login('sara', 'parent');
  owner = await login('nour', 'garderie');
  nursery = await addNursery('nour');
});
after(() => pool.end());

test('GB-6 : ajouter deux enfants, refuser un prénom vide', async () => {
  await addChild(parent, 'Lina');
  await addChild(parent, 'Adam');
  assert.equal((await parent.get('/api/children')).body.length, 2);
  await parent.post('/api/children').send({ first_name: ' ', birth_date: '2024-01-01' }).expect(400);
  await parent.post('/api/children').send({ first_name: 'Ali', birth_date: addDays(today(), 1) }).expect(400);
});

test('GB-7 : rechercher par ville et par âge', async () => {
  const count = async (query) => (await request(app).get(`/api/nurseries?${query}`).expect(200)).body.length;
  assert.equal(await count('city=casablanca'), 1);
  assert.equal(await count('city=Rabat'), 0);
  assert.equal(await count('age_months=24'), 1);
  assert.equal(await count('age_months=61'), 0);
  await request(app).get('/api/nurseries?age_months=abc').expect(400);
  await request(app).get('/api/nurseries/999').expect(404);
});

test('GB-8 et GB-9 : réserver pour un enfant baisse les places de 1', async () => {
  const { body } = await book(parent, [await addChild(parent)]).expect(201);
  assert.equal(body.status, 'en_attente');
  assert.equal(await placesLeft(), 1);
});

test('GB-10 : réserver deux enfants en une demande, avec le prix total', async () => {
  const { body } = await book(parent, [await addChild(parent), await addChild(parent, 'Adam')]).expect(201);
  assert.equal(body.total_price, 200);
  assert.equal(await placesLeft(), 0);
  const list = (await parent.get('/api/bookings')).body;
  assert.deepEqual(list[0].children, ['Lina', 'Adam']);
});

test("GB-10 : deux enfants pour une seule place, rien n'est réservé", async () => {
  await book(parent, [await addChild(parent)]).expect(201);
  await book(parent, [await addChild(parent, 'Adam'), await addChild(parent, 'Inès')]).expect(409);
  assert.equal(await placesLeft(), 1);
});

test('GB-11 : dix parents en même temps pour deux places', async () => {
  const requests = [];
  for (let i = 0; i < 10; i += 1) {
    const agent = await login(`p${i}`, 'parent');
    requests.push([agent, await addChild(agent)]);
  }
  const answers = await Promise.all(requests.map(([agent, child]) => book(agent, [child])));
  assert.equal(answers.filter((answer) => answer.status === 201).length, 2);
  assert.equal(await placesLeft(), 0);
});

test('GB-11 : un enfant ne peut pas être réservé deux fois le même jour', async () => {
  await login('autre', 'garderie');
  const other = await addNursery('autre');
  const child = await addChild(parent);
  const answers = await Promise.all([book(parent, [child]), book(parent, [child], other)]);
  assert.deepEqual(answers.map((answer) => answer.status).sort(), [201, 409]);
});

test('une demande incorrecte est refusée', async () => {
  const child = await addChild(parent);
  await book(parent, []).expect(400);
  await book(parent, [child], nursery, addDays(today(), -1)).expect(400);
  await book(parent, [child], 999).expect(404);
  await book(parent, [await addChild(parent, 'Grand', '2010-01-01')]).expect(422);
  assert.equal(await placesLeft(), 2);
});

test("GB-12 : accepter, puis refuser l'accès à une autre garderie", async () => {
  const { body } = await book(parent, [await addChild(parent)]).expect(201);
  const stranger = await login('autre', 'garderie');
  await stranger.patch(`/api/bookings/${body.id}/status`).send({ status: 'confirmee' }).expect(404);
  await parent.patch(`/api/bookings/${body.id}/status`).send({ status: 'confirmee' }).expect(400);
  const answer = await owner.patch(`/api/bookings/${body.id}/status`).send({ status: 'confirmee' }).expect(200);
  assert.equal(answer.body.status, 'confirmee');
  await owner.patch(`/api/bookings/${body.id}/status`).send({ status: 'refusee' }).expect(409);
});

test('GB-12 et GB-13 : un refus ou une annulation libère la place', async () => {
  const child = await addChild(parent);
  const first = (await book(parent, [child]).expect(201)).body;
  await owner.patch(`/api/bookings/${first.id}/status`).send({ status: 'refusee' }).expect(200);
  assert.equal(await placesLeft(), 2);
  const second = (await book(parent, [child]).expect(201)).body;
  await parent.patch(`/api/bookings/${second.id}/status`).send({ status: 'annulee' }).expect(200);
  assert.equal(await placesLeft(), 2);
});

test('GB-14 : paiement refusé, accepté, puis remboursé', async () => {
  const { body } = await book(parent, [await addChild(parent), await addChild(parent, 'Adam')]).expect(201);
  const pay = (simulate) => parent.post(`/api/bookings/${body.id}/pay`).send({ simulate });
  await pay('success').expect(409);
  await owner.patch(`/api/bookings/${body.id}/status`).send({ status: 'confirmee' }).expect(200);
  await pay('failure').expect(402);
  assert.equal((await parent.get('/api/bookings')).body[0].payment_status, 'non_paye');
  assert.equal((await pay('success').expect(200)).body.payment_status, 'paye');
  await pay('success').expect(409);
  const cancelled = await parent.patch(`/api/bookings/${body.id}/status`).send({ status: 'annulee' }).expect(200);
  assert.equal(cancelled.body.payment_status, 'rembourse');
});

test('comptes : inscription, doublon, mauvais mot de passe, déconnexion', async () => {
  const agent = request.agent(app);
  const account = { name: 'Aya', email: 'aya@test.ma', password: PASSWORD, role: 'admin' };
  assert.equal((await agent.post('/api/auth/register').send(account).expect(201)).body.role, 'parent');
  await agent.post('/api/auth/register').send(account).expect(409);
  await agent.post('/api/auth/register').send({ ...account, email: 'x', password: 'court' }).expect(400);
  await agent.post('/api/auth/login').send({ email: account.email, password: 'faux' }).expect(401);
  await agent.post('/api/auth/logout').expect(204);
  assert.equal((await agent.get('/api/auth/me')).body, null);
  await agent.get('/api/children').expect(401);
});

test("rôles : un parent n'a pas accès à l'administration ni aux enfants des autres", async () => {
  await parent.get('/api/admin/stats').expect(403);
  const other = await login('omar', 'parent');
  await book(other, [await addChild(parent)]).expect(404);
  const admin = await login('admin', 'admin');
  assert.equal((await admin.get('/api/admin/stats').expect(200)).body.nurseries, 1);
});
