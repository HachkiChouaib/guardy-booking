import { Router } from 'express';
import { requireRole } from './auth.js';
import { pool, transaction } from './db.js';
import { AppError, addDays, ageInMonths, isDate, today } from './rules.js';

export const bookingsRouter = Router();
const ACTIVE = `('en_attente', 'confirmee')`;

function readRequest(body) {
  const childIds = [...new Set(Array.isArray(body.child_ids) ? body.child_ids : [])];
  if (!childIds.length || !childIds.every(Number.isInteger)) {
    throw new AppError(400, 'Choisissez au moins un enfant.');
  }
  if (!isDate(body.day) || body.day < today() || body.day > addDays(today(), 365)) {
    throw new AppError(400, "La date n'est pas valide.");
  }
  if (!Number.isInteger(body.nursery_id)) throw new AppError(400, 'Choisissez une garderie.');
  return { childIds, day: body.day, nurseryId: body.nursery_id };
}

// Réserve tous les enfants, ou aucun.
bookingsRouter.post('/', requireRole('parent'), async (req, res) => {
  const { childIds, day, nurseryId } = readRequest(req.body);
  const booking = await transaction(async (client) => {
    // Le verrou sur la garderie fait passer les demandes une par une : pas de surréservation.
    const nursery = (await client.query('SELECT * FROM nurseries WHERE id = $1 FOR UPDATE', [nurseryId])).rows[0];
    if (!nursery) throw new AppError(404, 'Garderie introuvable.');

    // Le verrou sur les enfants empêche deux garderies de réserver le même enfant en même temps.
    const children = (await client.query(
      'SELECT * FROM children WHERE id = ANY($1) AND parent_id = $2 ORDER BY id FOR UPDATE',
      [childIds, req.user.id],
    )).rows;
    if (children.length !== childIds.length) throw new AppError(404, 'Enfant introuvable.');

    for (const child of children) {
      const age = ageInMonths(child.birth_date, day);
      if (age < nursery.min_age_months || age > nursery.max_age_months) {
        throw new AppError(422, `${child.first_name} n'a pas l'âge accepté par cette garderie.`);
      }
    }

    const duplicate = (await client.query(
      `SELECT c.first_name FROM booking_children bc
       JOIN bookings b ON b.id = bc.booking_id JOIN children c ON c.id = bc.child_id
       WHERE bc.child_id = ANY($1) AND b.day = $2 AND b.status IN ${ACTIVE} LIMIT 1`,
      [childIds, day],
    )).rows[0];
    if (duplicate) throw new AppError(409, `${duplicate.first_name} a déjà une réservation ce jour-là.`);

    const { taken } = (await client.query(
      `SELECT count(*)::int AS taken FROM booking_children bc JOIN bookings b ON b.id = bc.booking_id
       WHERE b.nursery_id = $1 AND b.day = $2 AND b.status IN ${ACTIVE}`,
      [nurseryId, day],
    )).rows[0];
    const places = nursery.capacity - taken;
    if (places < childIds.length) {
      throw new AppError(409, `Il reste ${places} place(s) pour ${childIds.length} enfant(s). Rien n'a été réservé.`);
    }

    const created = (await client.query(
      `INSERT INTO bookings (parent_id, nursery_id, day, total_price) VALUES ($1, $2, $3, $4) RETURNING *`,
      [req.user.id, nurseryId, day, nursery.price_per_day * childIds.length],
    )).rows[0];
    await client.query(
      'INSERT INTO booking_children (booking_id, child_id) SELECT $1, unnest($2::int[])',
      [created.id, childIds],
    );
    return created;
  });
  res.status(201).json(booking);
});

bookingsRouter.get('/', requireRole(), async (req, res) => {
  const { rows } = await pool.query(
    `SELECT b.*, n.name AS nursery_name, u.name AS parent_name,
            array_agg(c.first_name ORDER BY c.id) AS children
     FROM bookings b
     JOIN nurseries n ON n.id = b.nursery_id
     JOIN users u ON u.id = b.parent_id
     JOIN booking_children bc ON bc.booking_id = b.id
     JOIN children c ON c.id = bc.child_id
     WHERE $2 = 'admin' OR b.parent_id = $1 OR n.owner_id = $1
     GROUP BY b.id, n.name, u.name
     ORDER BY b.day DESC, b.id DESC`,
    [req.user.id, req.user.role],
  );
  res.json(rows);
});

// Lit et verrouille une réservation que cette personne a le droit de modifier.
async function lockBooking(client, id, user) {
  const { rows } = await client.query(
    `SELECT b.* FROM bookings b JOIN nurseries n ON n.id = b.nursery_id
     WHERE b.id = $1 AND (b.parent_id = $2 OR n.owner_id = $2) FOR UPDATE OF b`,
    [Number(id) || 0, user.id],
  );
  if (!rows[0]) throw new AppError(404, 'Réservation introuvable.');
  return rows[0];
}

bookingsRouter.patch('/:id/status', requireRole('parent', 'garderie'), async (req, res) => {
  const { status } = req.body;
  const allowed = req.user.role === 'garderie' ? ['confirmee', 'refusee'] : ['annulee'];
  if (!allowed.includes(status)) throw new AppError(400, "Ce statut n'est pas possible.");
  const updated = await transaction(async (client) => {
    const booking = await lockBooking(client, req.params.id, req.user);
    const possibleFrom = status === 'annulee' ? ['en_attente', 'confirmee'] : ['en_attente'];
    if (!possibleFrom.includes(booking.status)) {
      throw new AppError(409, 'Cette réservation a déjà été traitée.');
    }
    if (status === 'annulee' && booking.day < today()) {
      throw new AppError(409, 'Cette réservation est passée.');
    }
    return (await client.query(
      `UPDATE bookings SET status = $2,
         payment_status = CASE WHEN $2 = 'annulee' AND payment_status = 'paye'
                               THEN 'rembourse' ELSE payment_status END
       WHERE id = $1 RETURNING *`,
      [booking.id, status],
    )).rows[0];
  });
  res.json(updated);
});

// Paiement simulé : aucune carte et aucun argent réel.
bookingsRouter.post('/:id/pay', requireRole('parent'), async (req, res) => {
  const updated = await transaction(async (client) => {
    const booking = await lockBooking(client, req.params.id, req.user);
    if (booking.status !== 'confirmee' || booking.payment_status !== 'non_paye') {
      throw new AppError(409, 'Cette réservation ne peut pas être payée.');
    }
    if (req.body.simulate !== 'success') throw new AppError(402, 'Le paiement de test a été refusé.');
    return (await client.query(
      `UPDATE bookings SET payment_status = 'paye' WHERE id = $1 RETURNING *`,
      [booking.id],
    )).rows[0];
  });
  res.json(updated);
});
