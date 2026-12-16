import React from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Bell, LogOut, Scale, Sparkles } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

export default function Navbar() {
  const { user, isAuthenticated, logout } = useAuth();
  const navigate = useNavigate();

  const handleLogout = () => {
    logout();
    navigate('/');
  };

  return (
    <nav className="h-16 flex-shrink-0 border-b border-gray-200 bg-gray-50 px-4 md:px-7 flex items-center justify-between z-40 backdrop-blur-md">
      <Link to="/dashboard" className="flex items-center gap-3 text-gray-900 group">
        <span className="flex h-9 w-9 items-center justify-center rounded-xl border border-gray-300 bg-gray-100 text-gray-700 shadow-[0_0_16px_rgba(0,0,0,0.05)] transition-transform group-hover:scale-105">
          <Scale className="h-4.5 w-4.5" aria-hidden="true" />
        </span>
        <div>
          <span className="block text-sm font-bold tracking-wide text-gray-900">Case Lens AI</span>
          <span className="block font-mono text-[10px] uppercase tracking-[0.18em] text-gray-500">Legal Intelligence</span>
        </div>
      </Link>

      {isAuthenticated && (
        <div className="flex items-center gap-2 md:gap-3">
          <div className="hidden rounded-xl border border-gray-300 bg-gray-100/80 px-3 py-2 text-sm sm:block">
            <span className="text-gray-400">Counsel </span>
            <span className="font-semibold text-gray-900">
              {user?.fullName || user?.name || 'User'}
            </span>
          </div>
          <div className="inline-flex items-center gap-1.5 rounded-xl border border-gray-300 bg-gray-100/80 px-3 py-2 text-xs font-bold text-gray-700 shadow-[0_0_14px_rgba(0,0,0,0.18)]">
            <Sparkles className="h-3.5 w-3.5 text-gray-300" aria-hidden="true" />
            <span className="hidden sm:inline">Credits: </span>
            <span>{user?.credits ?? 0}</span>
          </div>
          {user?.role !== 'admin' && <div className="rounded-xl bg-black px-3 py-2 text-xs font-bold text-white">
            <span className="hidden sm:inline">Credits: </span>{user?.credits ?? 0}
          </div>}
          <button
            type="button"
            onClick={handleLogout}
            className="relative rounded-xl border border-gray-300 bg-gray-100/80 px-3 py-2 text-xs font-semibold text-gray-700 transition hover:border-gray-300/50 hover:text-gray-300"
            aria-label="Notifications"
          >
            <Bell className="h-4 w-4" aria-hidden="true" />
          </button>
          <button
            type="button"
            className="relative rounded-xl border border-[#E5E5E5] bg-white p-2.5 text-black hover:bg-[#F5F5F5]"
            aria-label="Notifications"
          >
            <span aria-hidden="true">Bell</span>
            <span className="hidden" />
          </button>
        </div>
      )}
      <button
        type="button"
        onClick={handleLogout}
        className="inline-flex items-center gap-1.5 rounded-xl border border-gray-300 bg-gray-100/80 px-3 py-2 text-xs font-semibold text-gray-700 transition hover:border-gray-300/60 hover:bg-gray-100 hover:text-gray-300"
      >
        <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
        <span>Logout</span>
      </button>
    </nav>
  );
}