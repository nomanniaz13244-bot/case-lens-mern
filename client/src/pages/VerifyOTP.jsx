import React, { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowRight, CheckCircle2, ShieldCheck } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

const maskEmail = (value) => {
  const clean = String(value || '').trim();
  const parts = clean.split('@');
  if (parts.length !== 2 || !parts[0]) return clean;
  return `${parts[0][0]}*****@${parts[1]}`;
};

export default function VerifyOTP() {
  const [searchParams] = useSearchParams();
  const location = useLocation();
  const navigate = useNavigate();
  const { verifyOtp, resendOtp, setToken, setUser, token, user } = useAuth();

  const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

  const maskEmail = (value) => {
    const clean = String(value || '').trim();
    const parts = clean.split('@');
    if (parts.length !== 2 || !parts[0]) return clean;
    return `${parts[0][0]}*****@${parts[1]}`;
  };

  const initialEmail = (searchParams.get('email') || location.state?.email || '').trim().toLowerCase();
  const [email, setEmail] = useState(initialEmail);
  const [digits, setDigits] = useState(['', '', '', '', '', '']);
  const [devOtp, setDevOtp] = useState(location.state?.devOtp || '');
  const [verified, setVerified] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState(location.state?.toast || '');
  const inputRefs = useRef([]);

  useEffect(() => {
    const paramEmail = (searchParams.get('email') || location.state?.email || '').trim().toLowerCase();
    if (paramEmail) setEmail(paramEmail);
    if (location.state?.devOtp) setDevOtp(location.state.devOtp);
  }, [searchParams, location.state]);

  useEffect(() => {
    if (!verified) return undefined;
    const timer = window.setTimeout(() => {
      navigate('/dashboard', {
        replace: true,
        state: { notice: 'Email verified. You can now sign in.' },
      });
    }, 1500);
    return () => window.clearTimeout(timer);
  }, [verified, navigate]);

  const handleDigitChange = (index, rawValue) => {
    const cleaned = rawValue.replace(/\D/g, '');
    if (cleaned.length > 1) {
      const next = [...digits];
      cleaned.slice(0, 6).split('').forEach((char, offset) => {
        if (index + offset < 6) next[index + offset] = char;
      });
      setDigits(next);
      const focusIdx = Math.min(5, index + cleaned.length);
      inputRefs.current[focusIdx]?.focus();
      return;
    }
    const next = [...digits];
    next[index] = cleaned;
    if (cleaned && index < 5) {
      inputRefs.current[index + 1]?.focus();
    }
  };

  const handleKeyDown = (index, e) => {
    if (e.key === 'Backspace' && !digits[index] && index > 0) {
      inputRefs.current[index - 1]?.focus();
    }
  };

  const otp = digits.join('');

  const handleVerify = async (e) => {
    e.preventDefault();
    setError('');
    setNotice '';
    const cleanEmail = email.trim().toLowerCase();
    if (!EMAIL_REGEX.test(cleanEmail)) {
      setError('Please provide a valid email address.');
      return;
    }
    if (otp.length !== 6) {
      setError('Please enter all 6 digits of your OTP.');
      return;
    }
    setLoading(true);
    try {
      const res = await verifyOtp(cleanEmail, otp);
      if (!res.success) {
        setError(res.message || 'Invalid OTP.');
        return;
      }
      // Store token and user from verification response
      if (res.token) {
        setToken(res.token);
        setUser(res.user);
        localStorage.setItem(TOKEN_KEY, res.token);
        localStorage.setItem(FALLBACK_TOKEN_KEY, res.token);
        localStorage.setItem(USER_KEY, JSON.stringify(res.user));
        applyAuthHeader(res.token);
      }
      setVerified(true);
      setNotice(res.message || 'Email verified. Redirecting to dashboard...');
    } finally {
      setLoading(false);
    }
  };

  const handleResend = async () => {
    const cleanEmail = email.trim().toLowerCase();
    if (!EMAIL_REGEX.test(cleanEmail)) {
      setError('Please provide a valid email address first.');
      return;
    }
    setError('');
    setNotice('');
    setLoading(true);
    try {
      const res = await resendOtp(cleanEmail);
      if (!res.success) {
        setError(res.message || 'Could not resend OTP.');
        return;
      }
      if (res.devOtp) setDevOtp(res.devOtp);
      setNotice('OTP resent.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-white text-white flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-white border border-gray-200 rounded-2xl p-8 shadow-sm">
        {verified ? (
          <div className="text-center space-y-4">
            <CheckCircle2 className="mx-auto h-12 w-12 text-black" />
            <h1 className="text-2xl font-bold text-black">Email Verified</h1>
            <p className="text-sm text-gray-600">{notice || 'Email verified. Redirecting to dashboard...'}</p>
            <Link
              to="/login"
              className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-black px-4 py-3 text-sm font-bold text-white hover:bg-gray-800"
            >
              Go to Login <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
        ) : (
          <form onSubmit={handleVerify} className="space-y-5">
            <div className="text-center">
              <ShieldCheck className="mx-auto h-10 w-10 text-black mb-2" />
              <h1 className="text-2xl font-bold text-black">Verify Your Email</h1>
              <p className="text-sm text-gray-600 mt-1">
                {email
                  ? `Enter the 6-digit code sent to ${maskEmail(email)}`
                  : 'Enter the 6-digit OTP sent to your email.'}
              </p>
              {devOtp && (
                <p className="mt-2 rounded-lg border border-gray-200 bg-gray-50 px-3 py-1.5 font-mono text-xs text-black">
                  Dev OTP: <strong>{devOtp}</strong>
                </p>
              )}
            </div>

            {notice && (
              <div className="bg-gray-50 border border-gray-200 text-gray-800 px-4 py-3 rounded-lg text-sm">
                {notice}
              </div>
            )}

            {!initialEmail && (
              <div>
                <label className="block text-sm font-bold text-gray-700 mb-1">Email Address</label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@lawfirm.com"
                  className="w-full bg-gray-50 border border-gray-300 text-black rounded-lg px-4 py-3 text-sm focus:outline-none focus:border-black"
                />
              </div>
            })

            <div>
              <label className="block text-sm font-bold text-gray-700 mb-2 text-center">6-Digit OTP</label>
              <div className="flex justify-center gap-2">
                {digits.map((digit, index) => (
                  <input
                    key={index}
                    ref={(el) => { inputRefs.current[index] = el; }}
                    type="text"
                    inputMode="numeric"
                    maxLength={6}
                    value={digit}
                    onChange={(e) => handleDigitChange(index, e.target.value)}
                    onKeyDown={(e) => handleKeyDown(index, e)}
                    aria-label={`OTP digit ${index + 1}`}
                    className="h-12 w-11 rounded-lg border border-gray-300 bg-gray-50 text-center font-mono text-lg font-bold text-black focus:border-black focus:bg-white focus:outline-none"
                  />
                ))}
              </div>
            </div>

            {error && (
              <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-lg text-sm">
                {error}
              </div>
            })

            <button
              type="submit"
              disabled={loading || otp.length !== 6}
              className="w-full bg-black text-white font-bold py-3 rounded-lg hover:bg-gray-800 transition-colors disabled:opacity-60"
            >
              {loading ? 'Verifying...' : 'Verify'}
            </button>

            <button
              type="button"
              disabled={loading}
              onClick={handleResend}
              className="w-full border border-gray-200 bg-white text-black font-semibold py-2.5 rounded-lg hover:bg-gray-50 transition-colors text-sm disabled:opacity-60"
            >
              Resend OTP
            </button>

            <p className="text-center text-xs text-gray-500">
              Back to <Link to="/login" className="font-semibold text-black hover:underline">Login</Link>
            </p>
          </form>
        )}
      </div>
    </div>
  );
}