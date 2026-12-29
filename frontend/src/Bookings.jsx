import { useEffect, useState } from 'react';
import { api, formatDay } from './api.js';

const STATUS = {
  en_attente: 'En attente', confirmee: 'Confirmée', refusee: 'Refusée', annulee: 'Annulée',
};
const PAYMENT = { non_paye: 'Non payée', paye: 'Payée', rembourse: 'Remboursée' };

export default function Bookings({ user }) {
  const [bookings, setBookings] = useState(null);
  const [error, setError] = useState('');

  const showError = (failure) => setError(failure.message);
  const load = () => api('/bookings').then(setBookings);
  useEffect(() => { load().catch(showError); }, []);

  async function act(path, method, body) {
    setError('');
    try {
      await api(path, method, body);
    } catch (failure) {
      showError(failure);
    }
    await load().catch(showError);
  }
  const setStatus = (id, status) => act(`/bookings/${id}/status`, 'PATCH', { status });
  const pay = (id, simulate) => act(`/bookings/${id}/pay`, 'POST', { simulate });

  return (
    <>
      <h1>Réservations</h1>
      {error && <p className="error" role="alert">{error}</p>}
      {bookings?.length === 0 && <p>Aucune réservation pour le moment.</p>}
      <ul className="list">
        {bookings?.map((booking) => {
          const isPending = booking.status === 'en_attente';
          const isActive = isPending || booking.status === 'confirmee';
          const isPayable = booking.status === 'confirmee' && booking.payment_status === 'non_paye';
          return (
            <li key={booking.id} className="panel">
              <div>
                <h2>{booking.children.join(', ')}</h2>
                <p>{user.role === 'parent' ? booking.nursery_name : booking.parent_name}, {formatDay(booking.day)}</p>
                <p>
                  <span className={`status ${booking.status}`}>{STATUS[booking.status]}</span>
                  {' '}{booking.total_price} DH, {PAYMENT[booking.payment_status].toLowerCase()}
                </p>
              </div>
              <div className="actions">
                {user.role === 'garderie' && isPending && (
                  <>
                    <button type="button" onClick={() => setStatus(booking.id, 'confirmee')}>Accepter</button>
                    <button type="button" className="quiet" onClick={() => setStatus(booking.id, 'refusee')}>Refuser</button>
                  </>
                )}
                {user.role === 'parent' && isPayable && (
                  <>
                    <button type="button" onClick={() => pay(booking.id, 'success')}>Payer (test)</button>
                    <button type="button" className="quiet" onClick={() => pay(booking.id, 'failure')}>Simuler un refus</button>
                  </>
                )}
                {user.role === 'parent' && isActive && (
                  <button type="button" className="quiet" onClick={() => setStatus(booking.id, 'annulee')}>Annuler</button>
                )}
              </div>
            </li>
          );
        })}
      </ul>
    </>
  );
}
