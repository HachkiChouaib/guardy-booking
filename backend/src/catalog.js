import { Router } from 'express';
import { requireRole } from './auth.js';
import { pool } from './db.js';
import { AppError, addDays, isDate, today } from './rules.js';

export const childrenRouter = Router();
childrenRouter.use(requireRole('parent'));

childrenRouter.get('/', async (req, res) => {
  const { rows } = await pool.query(
    'SELECT id, first_name, birth_date FROM children WHERE parent_id = $1 ORDER BY id',
    [req.user.id],
  );
  res.json(rows);
});

childrenRouter.post('/', async (req, res) => {
  const firstName = String(req.body.first_name ?? '').trim();
  const birthDate = req.body.birth_date;
  if (!firstName) throw new AppError(400, 'Le prénom est obligatoire.');
  if (!isDate(birthDate) || birthDate > today()) {
    throw new AppError(400, "La date de naissance n'est pas valide.");
  }
  const { rows } = await pool.query(
    `INSERT INTO children (parent_id, first_name, birth_date) VALUES ($1, $2, $3)
     RETURNING id, first_name, birth_date`,
    [req.user.id, firstName, birthDate],
  );
  res.status(201).json(rows[0]);
});

export const nurseriesRouter = Router();

nurseriesRouter.get('/', async (req, res) => {
  const city = String(req.query.city ?? '').trim();
  const age = req.query.age_months ? Number(req.query.age_months) : null;
  if (age !== null && !(Number.isInteger(age) && age >= 0 && age <= 240)) {
    throw new AppError(400, "L'âge n'est pas valide.");
  }
  const { rows } = await pool.query(
    `SELECT * FROM nurseries
     WHERE ($1 = '' OR lower(city) = lower($1))
       AND ($2::int IS NULL OR $2 BETWEEN min_age_months AND max_age_months)
     ORDER BY name`,
    [city, age],
  );
  res.json(rows);
});

nurseriesRouter.get('/:id', async (req, res) => {
  const { rows } = await pool.query('SELECT * FROM nurseries WHERE id = $1', [Number(req.params.id) || 0]);
  if (!rows[0]) throw new AppError(404, 'Garderie introuvable.');
  const nursery = rows[0];
  const from = today();
  const taken = await pool.query(
    `SELECT b.day, count(*)::int AS taken FROM bookings b
     JOIN booking_children bc ON bc.booking_id = b.id
     WHERE b.nursery_id = $1 AND b.status IN ('en_attente', 'confirmee') AND b.day >= $2
     GROUP BY b.day`,
    [nursery.id, from],
  );
  const takenByDay = new Map(taken.rows.map((row) => [row.day, row.taken]));
  const days = Array.from({ length: 14 }, (_, index) => {
    const day = addDays(from, index);
    return { day, places: nursery.capacity - (takenByDay.get(day) ?? 0) };
  });
  res.json({ ...nursery, days });
});

export const adminRouter = Router();
adminRouter.get('/stats', requireRole('admin'), async (_req, res) => {
  const { rows } = await pool.query(
    `SELECT
       (SELECT count(*)::int FROM users WHERE role = 'parent') AS parents,
       (SELECT count(*)::int FROM nurseries) AS nurseries,
       (SELECT count(*)::int FROM bookings) AS bookings,
       (SELECT count(*)::int FROM bookings WHERE status = 'en_attente') AS pending,
       (SELECT coalesce(sum(total_price), 0)::int FROM bookings WHERE payment_status = 'paye') AS revenue`,
  );
  res.json(rows[0]);
});
