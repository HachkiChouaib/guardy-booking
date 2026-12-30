import { createHash, randomBytes } from 'node:crypto';
import bcrypt from 'bcryptjs';
import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import { pool } from './db.js';
import { AppError } from './rules.js';

const SESSION_DAYS = 7;
const hashToken = (token) => createHash('sha256').update(token).digest('hex');
const publicUser = ({ id, name, email, role }) => ({ id, name, email, role });

// Le navigateur reçoit le jeton, la base ne garde que son empreinte.
async function openSession(res, user) {
  const token = randomBytes(32).toString('hex');
  await pool.query(
    `INSERT INTO sessions (token_hash, user_id, expires_at)
     VALUES ($1, $2, now() + make_interval(days => $3))`,
    [hashToken(token), user.id, SESSION_DAYS],
  );
  res.cookie('session', token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.COOKIE_SECURE === 'true' || Boolean(process.env.VERCEL),
    maxAge: SESSION_DAYS * 24 * 3600 * 1000,
  });
}

export async function loadUser(req, _res, next) {
  const token = req.cookies.session;
  if (token) {
    const { rows } = await pool.query(
      `SELECT u.* FROM sessions s JOIN users u ON u.id = s.user_id
       WHERE s.token_hash = $1 AND s.expires_at > now()`,
      [hashToken(token)],
    );
    if (rows[0]) req.user = publicUser(rows[0]);
  }
  next();
}

export const requireRole = (...roles) => (req, _res, next) => {
  if (!req.user) throw new AppError(401, 'Connectez-vous pour continuer.');
  if (roles.length && !roles.includes(req.user.role)) {
    throw new AppError(403, "Vous n'avez pas accès à cette action.");
  }
  next();
};

export const authRouter = Router();
const loginLimit = rateLimit({
  windowMs: 60_000,
  limit: 10,
  skipSuccessfulRequests: true,
  message: { error: 'Trop de tentatives. Réessayez dans une minute.' },
});

authRouter.post('/register', async (req, res) => {
  const name = String(req.body.name ?? '').trim();
  const email = String(req.body.email ?? '').trim().toLowerCase();
  const password = String(req.body.password ?? '');
  if (!name) throw new AppError(400, 'Le nom est obligatoire.');
  if (!/^[^\s@]+@[^\s@.]+(\.[^\s@.]+)+$/.test(email)) throw new AppError(400, "L'e-mail n'est pas valide.");
  // bcrypt ignore ce qui dépasse 72 octets.
  if (password.length < 8 || Buffer.byteLength(password) > 72) {
    throw new AppError(400, 'Le mot de passe doit contenir entre 8 et 72 caractères.');
  }
  const { rows } = await pool.query(
    `INSERT INTO users (name, email, password_hash, role) VALUES ($1, $2, $3, 'parent')
     ON CONFLICT (email) DO NOTHING RETURNING *`,
    [name, email, await bcrypt.hash(password, 10)],
  );
  if (!rows[0]) throw new AppError(409, 'Un compte existe déjà avec cet e-mail.');
  await openSession(res, rows[0]);
  res.status(201).json(publicUser(rows[0]));
});

authRouter.post('/login', loginLimit, async (req, res) => {
  const email = String(req.body.email ?? '').trim().toLowerCase();
  const { rows } = await pool.query('SELECT * FROM users WHERE email = $1', [email]);
  const isValid = rows[0]
    && await bcrypt.compare(String(req.body.password ?? ''), rows[0].password_hash);
  if (!isValid) throw new AppError(401, 'E-mail ou mot de passe incorrect.');
  await openSession(res, rows[0]);
  res.json(publicUser(rows[0]));
});

authRouter.post('/logout', async (req, res) => {
  if (req.cookies.session) {
    await pool.query('DELETE FROM sessions WHERE token_hash = $1', [hashToken(req.cookies.session)]);
  }
  res.clearCookie('session').status(204).end();
});

authRouter.get('/me', (req, res) => res.json(req.user ?? null));
