import { useEffect, useState } from 'react';
import { Link, NavLink, Navigate, Route, Routes, useNavigate } from 'react-router-dom';
import { api } from './api.js';
import Bookings from './Bookings.jsx';
import Children from './Children.jsx';
import Dashboard from './Dashboard.jsx';
import Login from './Login.jsx';
import Nursery from './Nursery.jsx';
import Search from './Search.jsx';

export default function App() {
  const [user, setUser] = useState(undefined);
  const navigate = useNavigate();

  useEffect(() => {
    api('/auth/me').then(setUser, () => setUser(null));
  }, []);

  if (user === undefined) return <p className="page">Chargement…</p>;

  async function logout() {
    await api('/auth/logout', 'POST');
    setUser(null);
    await navigate('/');
  }

  const only = (role, page) => (user?.role === role ? page : <Navigate to="/connexion" replace />);

  return (
    <>
      <header className="top">
        <Link to="/" className="brand">Guardy <span>Booking</span></Link>
        <nav>
          <NavLink to="/">Garderies</NavLink>
          {user?.role === 'parent' && <NavLink to="/enfants">Mes enfants</NavLink>}
          {user && <NavLink to="/reservations">Réservations</NavLink>}
          {user?.role === 'admin' && <NavLink to="/admin">Tableau de bord</NavLink>}
          {user
            ? <button type="button" className="quiet" onClick={logout}>Se déconnecter</button>
            : <NavLink to="/connexion">Se connecter</NavLink>}
        </nav>
      </header>
      <main className="page">
        <Routes>
          <Route path="/" element={<Search />} />
          <Route path="/garderies/:id" element={<Nursery user={user} />} />
          <Route path="/connexion" element={<Login user={user} onLogin={setUser} />} />
          <Route path="/enfants" element={only('parent', <Children />)} />
          <Route path="/reservations" element={user ? <Bookings user={user} /> : <Navigate to="/connexion" replace />} />
          <Route path="/admin" element={only('admin', <Dashboard />)} />
          <Route path="*" element={<p>Cette page n'existe pas.</p>} />
        </Routes>
      </main>
    </>
  );
}
