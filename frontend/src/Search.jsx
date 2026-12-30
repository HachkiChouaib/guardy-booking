import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from './api.js';

export default function Search() {
  const [nurseries, setNurseries] = useState(null);
  const [error, setError] = useState('');

  const showError = (failure) => setError(failure.message);
  async function load(query = '') {
    setError('');
    setNurseries(await api(`/nurseries${query}`));
  }
  useEffect(() => { load().catch(showError); }, []);

  function submit(event) {
    event.preventDefault();
    load(`?${new URLSearchParams(new FormData(event.currentTarget))}`).catch(showError);
  }

  return (
    <>
      <section className="intro">
        <h1>Une garderie pour tous vos enfants, en une seule demande</h1>
        <form className="search" onSubmit={submit}>
          <label>Ville<input name="city" placeholder="Casablanca" /></label>
          <label>
            Âge de l'enfant
            <select name="age_months">
              <option value="">Tous les âges</option>
              <option value="6">6 mois</option>
              <option value="12">1 an</option>
              <option value="24">2 ans</option>
              <option value="36">3 ans</option>
              <option value="48">4 ans</option>
              <option value="60">5 ans</option>
            </select>
          </label>
          <button type="submit">Rechercher</button>
        </form>
      </section>
      {error && <p className="error" role="alert">{error}</p>}
      {nurseries?.length === 0 && <p>Aucune garderie ne correspond. Essayez une autre ville ou un autre âge.</p>}
      <ul className="cards">
        {nurseries?.map((nursery) => (
          <li key={nursery.id} className="panel">
            <h2><Link to={`/garderies/${nursery.id}`}>{nursery.name}</Link></h2>
            <p>{nursery.address}, {nursery.city}</p>
            <p>{nursery.description}</p>
            <p>De {nursery.min_age_months} à {nursery.max_age_months} mois</p>
            <p className="price">{nursery.price_per_day} DH <small>par enfant et par jour</small></p>
          </li>
        ))}
      </ul>
    </>
  );
}
