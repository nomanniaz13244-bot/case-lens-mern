import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import axios from '../config';

// Email validation regex
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

const ForgotPassword = () => {
  const [email, setEmail] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [sent, setSent] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    // Email validation
    if (!EMAIL_REGEX.test(email)) {
      setError('Please enter a valid email address (e.g., name@example.com).');
      return;
    }
    setError('');
    setLoading(true);

    try {
      await axios.post('/api/auth/forgot-password', { email });
      setSent(true);
    } catch (err) {
      setError(err.response?.data?.message || 'Something went wrong');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-gray-50 text-black p-6 flex items-center justify-center">
      <div className="bg-white border border-gray-200 rounded-2xl p-8 w-full max-w-md shadow-sm">
        <h2 className="text-2xl font-bold text-black mb-4">Forgot Password</h2>
        <p className="text-gray-600 mb-6 text-sm">
          Enter your email address below and we&apos;ll send you a password reset link.
        </p>

        {error && (
          <div className="bg-red-50 border border-red-200 rounded-lg px-4 py-3 mb-4 text-sm text-red-700">
            {error}
          </div>
        )}

        {sent ? (
          <div className="space-y-4">
            <div className="bg-green-50 border border-green-200 rounded-lg px-4 py-3 text-sm text-green-800">
              Check your email for the reset link.
            </div>
            <Link
              to="/login"
              className="block w-full text-center py-3 px-4 rounded-lg bg-black text-white font-bold hover:bg-gray-800 transition-colors"
            >
              Back to Sign In
            </Link>
          </div>
        ) : (
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label htmlFor="email" className="block text-sm font-bold text-gray-700 mb-2">
              Email Address
            </label>
            <input
              id="email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="name@lawfirm.com"
              className="w-full rounded-lg border border-gray-300 bg-gray-50 px-4 py-3 text-sm text-black placeholder-gray-400 focus:outline-none focus:border-black transition-colors"
              pattern="[^\s@]+@[^\s@]+\.[^\s@]{2,}$"
              title="Please enter a valid email address (e.g., name@example.com)"
            />
              {email && !EMAIL_REGEX.test(email) && (
                <p className="mt-2 text-sm text-red-600">Please enter a valid email address (e.g., name@example.com).</p>
              )}
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full py-3 px-4 rounded-lg bg-black text-white font-bold hover:bg-gray-800 transition-colors disabled:opacity-60 disabled:cursor-not-allowed"
          >
            {loading ? 'Sending...' : 'Send Reset Link'}
          </button>
        </form>
        )}

        <p className="mt-6 text-sm text-gray-600 text-center">
          Don&apos;t have an account?{' '}
          <Link to="/register" className="font-bold text-black hover:underline">
            Create Account
          </Link>
        </p>
      </div>
    </div>
  );
};

export default ForgotPassword;