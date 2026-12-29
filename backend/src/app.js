import cookieParser from 'cookie-parser';
import express from 'express';
import swaggerUi from 'swagger-ui-express';
import { authRouter, loadUser } from './auth.js';
import { bookingsRouter } from './bookings.js';
import { adminRouter, childrenRouter, nurseriesRouter } from './catalog.js';
import { openapi } from './openapi.js';
import { AppError } from './rules.js';

export const app = express();
app.disable('x-powered-by');
app.set('trust proxy', 1); // Nginx est devant l'API.
app.get('/api/health', (_req, res) => res.json({ status: 'ok' }));
app.use('/api/docs', swaggerUi.serve, swaggerUi.setup(openapi));
app.use(express.json(), cookieParser(), loadUser);
app.use((req, _res, next) => { req.body ??= {}; next(); });
app.use('/api/auth', authRouter);
app.use('/api/children', childrenRouter);
app.use('/api/nurseries', nurseriesRouter);
app.use('/api/bookings', bookingsRouter);
app.use('/api/admin', adminRouter);
app.use((_req, _res, next) => next(new AppError(404, 'Page introuvable.')));
app.use((error, _req, res, _next) => {
  const status = error.status ?? 500;
  if (status >= 500) console.error(error);
  res.status(status).json({ error: error instanceof AppError ? error.message : 'Une erreur est survenue.' });
});
