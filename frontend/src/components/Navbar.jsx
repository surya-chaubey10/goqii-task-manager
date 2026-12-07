import { NavLink } from 'react-router-dom';
import { CheckSquare, LogOut, ShieldCheck } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

export default function Navbar() {
  const { user, isAdmin, logout } = useAuth();

  return (
    <header className="navbar">
      <div className="navbar-brand">
        <CheckSquare size={22} color="#2563eb" />
        <span>GOQii Task Manager</span>
      </div>

      <nav className="navbar-links">
        <NavLink to="/tasks" className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>
          Tasks
        </NavLink>

        {/* Admin-only navigation hidden from regular users */}
        {isAdmin && (
          <NavLink to="/admin" className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>
            <ShieldCheck size={16} />
            Admin Overview
          </NavLink>
        )}

        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginLeft: '0.5rem' }}>
          <span style={{ fontSize: '0.88rem', fontWeight: 600 }}>{user?.name}</span>
          <span className={`badge ${isAdmin ? 'badge-admin' : 'badge-user'}`}>{user?.role}</span>
        </div>

        <button type="button" className="btn btn-secondary btn-sm" onClick={logout}>
          <LogOut size={15} />
          Logout
        </button>
      </nav>
    </header>
  );
}
