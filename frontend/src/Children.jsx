import { useEffect, useState } from 'react';
import { api } from './api.js';

export default function Children() {
  const [children, setChildren] = useState([]);
  const [error, setError] = useState('');

  useEffect(() => {
    api('/children').then(setChildren, (failure) => setError(failure.message));
  }, []);

  async function add(event) {
    event.preventDefault();
    const form = event.currentTarget;
    setError('');
    try {
      const child = await api('/children', 'POST', Object.fromEntries(new FormData(form)));
      setChildren([...children, child]);
      form.reset();
    } catch (failure) {
      setError(failure.message);
    }
  }

  return (
    <>
      <h1>Mes enfants</h1>
      {children.length === 0 && <p>Ajoutez un enfant pour pouvoir réserver.</p>}
      <ul className="cards">
        {children.map((child) => (
          <li key={child.id} className="panel">
            <h2>{child.first_name}</h2>
            <p>Date de naissance : {new Date(`${child.birth_date}T00:00:00`).toLocaleDateString('fr-FR')}</p>
          </li>
        ))}
      </ul>
      <form className="panel narrow" onSubmit={add}>
        <h2>Ajouter un enfant</h2>
        <label>Prénom<input name="first_name" required /></label>
        <label>Date de naissance<input name="birth_date" type="date" required /></label>
        {error && <p className="error" role="alert">{error}</p>}
        <button type="submit">Ajouter</button>
      </form>
    </>
  );
}
