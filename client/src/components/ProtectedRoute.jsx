import React from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

function ProtectedRoute({ children, adminOnly = false }) {
  const { token, loading, user } = useAuth();
  const location = useLocation();

  const storedToken =
    token ||
    localStorage.getItem('case_lens_token') ||
    localStorage.getItem('token');

  if (storedToken) {
    if (adminOnly && user?.role !== 'admin') {
      return <Navigate to="/dashboard" replace />;
    }
    if (user?.role === 'admin' && location.pathname === '/dashboard') {
      return <Navigate to="/admin" replace />;
    }
    return children;
  }

  if (loading) {
    return (
      <div className="flex flex-1 min-h-screen items-center justify-center bg-[#050B14] text-slate-200">
        Loading session...
      </div>
    );
  }

  return <Navigate to="/login" replace state={{ from: location }} />;
}

export default ProtectedRoute;
