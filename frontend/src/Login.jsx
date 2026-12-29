import { useState } from 'react';
import { Navigate } from 'react-router-dom';
import { api } from './api.js';

const HOME = { parent: '/', garderie: '/reservations', admin: '/admin' };

export default function Login({ user, onLogin }) {
  const [isNew, setIsNew] = useState(false);
  const [error, setError] = useState('');

  if (user) return <Navigate to={HOME[user.role]} replace />;

  async function submit(event) {
    event.preventDefault();
    setError('');
    const form = Object.fromEntries(new FormData(event.currentTarget));
    try {
      onLogin(await api(isNew ? '/auth/register' : '/auth/login', 'POST', form));
    } catch (failure) {
      setError(failure.message);
    }
  }

  return (
    <form className="panel narrow" onSubmit={submit}>
      <h1>{isNew ? 'Créer un compte parent' : 'Se connecter'}</h1>
      {isNew && <label>Nom<input name="name" autoComplete="name" required /></label>}
      <label>E-mail<input name="email" type="email" autoComplete="email" required /></label>
      <label>
        Mot de passe
        <input
          name="password"
          type="password"
          minLength={isNew ? 8 : undefined}
          autoComplete={isNew ? 'new-password' : 'current-password'}
          required
        />
      </label>
      {error && <p className="error" role="alert">{error}</p>}
      <button type="submit">{isNew ? 'Créer mon compte' : 'Se connecter'}</button>
      <button type="button" className="quiet" onClick={() => { setIsNew(!isNew); setError(''); }}>
        {isNew ? "J'ai déjà un compte" : 'Créer un compte parent'}
      </button>
    </form>
  );
}
