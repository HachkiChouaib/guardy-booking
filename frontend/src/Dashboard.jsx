import { useEffect, useState } from 'react';
import { api } from './api.js';

const LABELS = {
  parents: 'Parents inscrits',
  nurseries: 'Garderies',
  bookings: 'Réservations',
  pending: 'En attente',
  revenue: 'Paiements de test (DH)',
};

export default function Dashboard() {
  const [stats, setStats] = useState({});
  const [error, setError] = useState('');

  useEffect(() => {
    api('/admin/stats').then(setStats, (failure) => setError(failure.message));
  }, []);

  return (
    <>
      <h1>Tableau de bord</h1>
      {error && <p className="error" role="alert">{error}</p>}
      <dl className="cards">
        {Object.entries(LABELS).map(([key, label]) => (
          <div key={key} className="panel">
            <dt>{label}</dt>
            <dd>{stats[key] ?? '…'}</dd>
          </div>
        ))}
      </dl>
    </>
  );
}
