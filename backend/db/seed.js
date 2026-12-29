import bcrypt from 'bcryptjs';
import { migrate, pool, transaction } from '../src/db.js';

// Données fictives. Ne fait rien si la base contient déjà des comptes.
await migrate();
await transaction(async (client) => {
  if ((await client.query('SELECT 1 FROM users LIMIT 1')).rowCount) return;
  const hash = await bcrypt.hash(process.env.DEMO_PASSWORD || 'demo1234', 10);
  const addUser = async (name, email, role) => (await client.query(
    'INSERT INTO users (name, email, password_hash, role) VALUES ($1, $2, $3, $4) RETURNING id',
    [name, email, hash, role],
  )).rows[0].id;

  await addUser('Admin Démo', 'admin@demo.ma', 'admin');
  const parent = await addUser('Parent Démo', 'parent@demo.ma', 'parent');
  await client.query(
    `INSERT INTO children (parent_id, first_name, birth_date)
     VALUES ($1, 'Lina', '2024-05-10'), ($1, 'Adam', '2023-02-20')`,
    [parent],
  );
  const nurseries = [
    ['Les Petits Explorateurs', 'Casablanca', 'Quartier Maârif', 'Jeux, lecture et jardin.', 6, 60, 12, 180],
    ['La Maison des Lutins', 'Casablanca', 'Quartier Gauthier', 'Petits groupes et repas sur place.', 3, 36, 2, 220],
    ['Graines de Soleil', 'Rabat', 'Quartier Agdal', 'Activités en plein air.', 12, 72, 15, 170],
    ['Le Jardin Bleu', 'Marrakech', 'Quartier Guéliz', 'Musique et arts plastiques.', 6, 48, 10, 150],
  ];
  for (const [index, nursery] of nurseries.entries()) {
    const owner = await addUser(`Responsable ${nursery[0]}`, `garderie${index + 1}@demo.ma`, 'garderie');
    await client.query(
      `INSERT INTO nurseries (owner_id, name, city, address, description,
         min_age_months, max_age_months, capacity, price_per_day)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
      [owner, ...nursery],
    );
  }
});
await pool.end();
console.log('Données de démonstration prêtes.');
