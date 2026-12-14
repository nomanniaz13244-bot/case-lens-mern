import React, { useState } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';

const ForgotPassword = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const [email, setEmail] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    try {
      const response = await fetch('/api/auth/forgot-password', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ email }),
      });

      const data = await response.json();

      if (response.ok) {
        // In a real app, the reset link would be sent via email
        // For demonstration, navigate to reset page with token in URL
        const resetToken = data.resetToken || '';
        navigate(`/reset-password/${resetToken}`);
      } else {
        setError(data.message || 'Something went wrong');
      }
    } catch (err) {
      setError('Network error. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#050B14] text-slate-100 p-6 flex items-center justify-center">
      <div className="bg-[#0A1526] rounded-2xl p-8 w-full max-w-md shadow-lg">
        <h2 className="text-2xl font-bold text-white mb-4">Forgot Password</h2>
        <p className="text-slate-400 mb-6">
          Enter your email address below and we'll send you a password reset link.
        </p>

        {error && (
          <div className="bg-red-500/20 border border-red-500/50 rounded px-4 py-3 mb-4 text-sm text-red-300">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label htmlFor="email" className="block text-sm font-medium text-slate-300 mb-2">
              Email Address
            </label>
            <input
              id="email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="name@lawfirm.com"
              className="w-full rounded-2xl border border-slate-700 bg-[#050B14]/90 px-4 py-3 text-sm text-slate-100 placeholder-slate-500 focus:outline-none focus:border-cyan-400 focus:ring-1 focus:ring-cyan-400/40 transition-colors"
            />
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full py-3 px-4 rounded-xl bg-gradient-to-r from-cyan-400 to-blue-500 text-[#050B14] font-medium shadow-[0_0_20px_rgba(6,182,212,0.5)] hover:shadow-[0_0_30px_rgba(6,182,212,0.75)] transition-all disabled:opacity-60 disabled:cursor-not-allowed">
            {loading ? 'Sending...' : 'Send Reset Link'}
          </button>
        </form>

        <p className="mt-6 text-sm text-slate-400 text-center">
          Don't have an account? <a href="/register" className="text-cyan-400 hover:text-cyan-300 transition-colors underline-offset-4 hover:underline">Create Account</a>
        </p>
      </div>
    </div>
  );
};

export default ForgotPassword;