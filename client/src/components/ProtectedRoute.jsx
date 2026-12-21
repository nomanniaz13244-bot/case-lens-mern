import React from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

function ProtectedRoute({ children, adminOnly = false }) {
  const { token, loading, user } = useAuth();
  const location = useLocation();
  // Check for demo bypass token
  const demoToken = localStorage.getItem('demo-token');
  
  // Phase 1: While hydrating on app start - show spinner, NO redirect
  if (loading) {
    return (
      <div className="flex flex-1 min-h-screen items-center justify-center bg-white text-black font-medium">
        <div className="flex items-center gap-3">
          <span className="h-5 w-5 animate-spin rounded-full border-2 border-black border-t-transparent" />
          <span>Checking session...</span>
        </div>
      </div>
    );
  }

  // Phase 2: Demo bypass - allow access if demo-token exists in localStorage
  if (demoToken) {
    // Set demo user if not already set
    if (!user) {
      localStorage.setItem('user', JSON.stringify({ id: 'demo', fullName: 'Demo User', email: 'demo@caselens.ai', role: 'admin', emailVerified: true, isActive: true, credits: 25 }));
    }
    // Continue to render the protected route
  }

  // Phase 2: Use token presence as PRIMARY check; user can hydrate in background
  // If no valid token (and no demo bypass), redirect to login - this is the definitive auth check
  if (!token && !demoToken) {
    return <Navigate to="/login" replace state={{ from: location }} />;
  }

  // Phase 3: Token exists - user is authenticated; check adminOnly constraint
  if (adminOnly && user?.role !== 'admin') {
    return <Navigate to="/dashboard" replace />;
  }

  // Phase 4: Freemium gating — if non-admin user has 0 credits and no active subscription,
  // redirect to /pricing (allow /pricing, /subscription, /packages)
  const isBillingRoute = ['/pricing', '/subscription', '/packages'].includes(location.pathname);
  const subActive =
    user?.subscription?.status === 'active' ||
    user?.subscriptionStatus === 'active';
  const hasCredits = user?.credits === -1 || (user?.credits ?? 0) > 0;
  if (
    user &&
    user.role !== 'admin' &&
    !isBillingRoute &&
    !subActive &&
    !hasCredits
  ) {
    return <Navigate to="/pricing" replace state={{ from: location, reason: 'no_credits' }} />;
  }

  // Phase 5: Authenticated user - render the protected route with children
  return children;
}

export default ProtectedRoute;