import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api, formatDay } from './api.js';

export default function Nursery({ user }) {
  const { id } = useParams();
  const [nursery, setNursery] = useState(null);
  const [children, setChildren] = useState([]);
  const [selected, setSelected] = useState([]);
  const [day, setDay] = useState('');
  const [error, setError] = useState('');
  const [isDone, setIsDone] = useState(false);
  const isParent = user?.role === 'parent';

  const showError = (failure) => setError(failure.message);
  const load = () => api(`/nurseries/${id}`).then(setNursery);
  useEffect(() => { load().catch(showError); }, [id]);
  useEffect(() => {
    if (isParent) api('/children').then(setChildren, showError);
  }, [isParent]);

  if (!nursery) return <p role="alert">{error || 'Chargement…'}</p>;

  function toggle(childId) {
    setIsDone(false);
    setSelected(selected.includes(childId)
      ? selected.filter((item) => item !== childId)
      : [...selected, childId]);
  }

  async function book(event) {
    event.preventDefault();
    setError('');
    setIsDone(false);
    try {
      await api('/bookings', 'POST', { nursery_id: nursery.id, day, child_ids: selected });
      setSelected([]);
      setDay('');
      setIsDone(true);
    } catch (failure) {
      showError(failure);
    }
    await load().catch(showError);
  }

  return (
    <>
      <h1>{nursery.name}</h1>
      <p>{nursery.address}, {nursery.city}. {nursery.description}</p>
      <form className="panel" onSubmit={book}>
        <fieldset>
          <legend>Choisissez une date</legend>
          <div className="days">
            {nursery.days.map((item) => (
              <label key={item.day} className="day">
                <input
                  type="radio"
                  name="day"
                  checked={day === item.day}
                  disabled={item.places < 1}
                  onChange={() => { setDay(item.day); setIsDone(false); }}
                />
                <span>{formatDay(item.day)}</span>
                <small>{item.places < 1 ? 'Complet' : `${item.places} place${item.places > 1 ? 's' : ''}`}</small>
              </label>
            ))}
          </div>
        </fieldset>
        {isParent ? (
          <>
            <fieldset>
              <legend>Pour quels enfants ?</legend>
              {children.map((child) => (
                <label key={child.id} className="check">
                  <input type="checkbox" checked={selected.includes(child.id)} onChange={() => toggle(child.id)} />
                  {child.first_name}
                </label>
              ))}
              <Link to="/enfants">Ajouter un enfant</Link>
            </fieldset>
            <p className="price">Total : {selected.length * nursery.price_per_day} DH</p>
            <button type="submit" disabled={!day || !selected.length}>Réserver</button>
          </>
        ) : (
          !user && <p><Link to="/connexion">Connectez-vous</Link> avec un compte parent pour réserver.</p>
        )}
        {error && <p className="error" role="alert">{error}</p>}
        {isDone && (
          <p className="success" role="status">
            Demande envoyée. <Link to="/reservations">Voir mes réservations</Link>
          </p>
        )}
      </form>
    </>
  );
}
