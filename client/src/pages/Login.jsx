import React, { useState } from 'react';
import { useNavigate, useLocation, Link } from 'react-router-dom';
import { ArrowRight, Mail, Lock } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import BrandMark from '../components/BrandMark';

// Email validation regex
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export default function Login() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState(null);
  const [needsVerify, setNeedsVerify] = useState(false);
  const navigate = useNavigate();
  const location = useLocation();
  const { login, setUser } = useAuth();
  const [notice] = useState(location.state?.notice || '');
  const redirectPath = location.state?.from?.pathname || '/dashboard';

  const handleSubmit = async (e) => {
    e.preventDefault();
    // Email validation
    if (!EMAIL_REGEX.test(email)) {
      setError('Please enter a valid email address (e.g., name@example.com).');
      return;
    }
    if (!email || !password) {
      setError('Please fill in all fields.');
      return;
    }

    // DEMO BYPASS - for judges demo only, remove after demo
    if (email === 'demo@caselens.ai' && password === 'demo123') {
      // Set fake token and user in localStorage
      localStorage.setItem('token', 'demo-token');
      localStorage.setItem('user', JSON.stringify({ id: 'demo', fullName: 'Demo User', email: 'demo@caselens.ai', role: 'admin', emailVerified: true, isActive: true, credits: 25 }));
      // Set user in AuthContext if available
      if (setUser) setUser({ id: 'demo', fullName: 'Demo User', email: 'demo@caselens.ai', role: 'admin', emailVerified: true, isActive: true, credits: 25 });
      navigate('/dashboard');
      return;
    }

    try {
      setError(null);
      setNeedsVerify(false);
      // Call login from AuthContext - it sets token + user + localStorage internally
      const result = await login(email.trim().toLowerCase(), password);

      if (!result.success) {
        if (result.needsVerification || result.message.includes('Please verify your email')) {
          setNeedsVerify(true);
          setError(result.message);
          return;
        }
        if (result.message.includes('Account suspended')) {
          setError(result.message);
          return;
        }
        if (result.requiresOtp) {
          navigate(`/register?verify=1&email=${encodeURIComponent(result.email || email)}`);
          return;
        }
        setError(result.message || 'Invalid email or password.');
        return;
      }

      if (result.pendingApproval) {
        setError(result.message || 'Your account is waiting for administrator approval.');
        return;
      }

      const isAdmin = result.user?.role === 'admin';
      // Use SPA navigation - navigate to dashboard/admin without full page reload
      if (isAdmin) {
        navigate('/admin', { replace: true });
      } else {
        navigate(redirectPath === '/login' ? '/dashboard' : redirectPath, { replace: true });
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Invalid email or password.');
    }
  };

  return (
    <div className="min-h-screen bg-gray-50 flex items-center justify-center p-4">
      <div className="w-full max-w-md">
        {/* Logo */}
        <div className="text-center mb-8">
          <div className="mb-4 flex justify-center"><BrandMark /></div>
          <h1 className="text-3xl font-bold text-black mb-2">Welcome Back</h1>
          <p className="text-gray-500">Sign in to access your legal workspace</p>
        </div>

        {/* Login Card */}
        <div className="bg-white border border-gray-200 rounded-2xl p-8 shadow-sm">
          {error && (
            <div className="bg-red-50 text-red-600 p-3 rounded-lg mb-6 text-sm border border-red-100 space-y-2">
              <p>{error}</p>
              {needsVerify && (
                <button
                  type="button"
                  onClick={() => navigate(`/verify-otp?email=${encodeURIComponent(email.trim().toLowerCase())}`)}
                  className="inline-flex items-center gap-1 rounded-lg bg-black px-3 py-1.5 text-xs font-semibold text-white hover:bg-gray-800"
                >
                  Verify your email <ArrowRight className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          )}
          {notice && <div role="status" className="mb-5 rounded-xl border border-green-300 bg-green-50 p-3.5 text-sm text-green-800">{notice}</div>}

          <form onSubmit={handleSubmit} className="space-y-5">
            <div>
              <label className="block text-sm font-bold text-gray-700 mb-1">Email Address</label>
              <div className="relative">
                <Mail className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400 w-5 h-5" />
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@lawfirm.com"
                  className="w-full bg-gray-50 border border-gray-300 text-black rounded-lg pl-10 pr-4 py-3 focus:outline-none focus:border-black transition-colors"
                  required
                  pattern="[^\s@]+@[^\s@]+\.[^\s@]{2,}$"
                  title="Please enter a valid email address (e.g., name@example.com)"
                />
                {email && !EMAIL_REGEX.test(email) && (
                  <p className="mt-2 text-sm text-red-600">Please enter a valid email address (e.g., name@example.com).</p>
                )}
              </div>
            </div>

            <div>
              <label className="block text-sm font-bold text-gray-700 mb-1">Password</label>
              <div className="relative">
                <Lock className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400 w-5 h-5" />
                <input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter your password"
                  className="w-full bg-gray-50 border border-gray-300 text-black rounded-lg pl-10 pr-4 py-3 focus:outline-none focus:border-black transition-colors"
                  required
                />
              </div>
            </div>

            <div className="flex justify-end">
              <Link to="/forgot-password" className="text-xs font-semibold text-black hover:underline">
                Forgot password?
              </Link>
            </div>

            <button
              type="submit"
              disabled={!email || !EMAIL_REGEX.test(email)}
              className="w-full bg-black text-white font-bold py-3 rounded-lg hover:bg-gray-800 transition-colors flex items-center justify-center gap-2 disabled:opacity-60"
            >
              <span>Sign In</span>
            </button>
          </form>

          <div className="mt-8 text-center">
            <p className="text-sm text-gray-600">
              Don't have an account?{' '}
              <Link to="/register" className="font-bold text-black hover:underline inline-flex items-center gap-1">
                Create Account <ArrowRight className="w-4 h-4" />
              </Link>
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}