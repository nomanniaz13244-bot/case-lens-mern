import React, { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { ArrowRight, Mail, User, Lock } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import BrandMark from '../components/BrandMark';

// Email validation regex
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export default function Register() {
  const [formData, setFormData] = useState({
    fullName: '',
    email: '',
    password: '',
    confirmPassword: '',
    profession: 'advocate',
    organization: '',
  });
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();
  const { register } = useAuth();

  const handleChange = (e) => {
    setFormData((prev) => ({ ...prev, [e.target.name]: e.target.value }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    // Email validation
    if (!EMAIL_REGEX.test(formData.email)) {
      setError('Please enter a valid email address (e.g., name@example.com).');
      return;
    }

    if (formData.password.length < 6) {
      setError('Password must be at least 6 characters long.');
      return;
    }
    if (formData.password !== formData.confirmPassword) {
      setError('Passwords do not match.');
      return;
    }

    try {
      setLoading(true);
      setError(null);
      const result = await register(
        formData.fullName,
        formData.email,
        formData.password,
        formData.profession,
        formData.organization
      );

      if (!result.success) {
        setError(result.message || 'Registration failed. Please try again.');
        return;
      }

      // Navigate to OTP verification page
      navigate(`/verify-otp?email=${encodeURIComponent(formData.email.trim().toLowerCase())}`, {
        state: {
          email: formData.email.trim().toLowerCase(),
          devOtp: result.devOtp,
          toast: 'OTP sent to your email.',
        },
      });
    } catch (err) {
      setError(err.response?.data?.message || 'Registration failed. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-gray-50 flex items-center justify-center p-4">
      <div className="w-full max-w-md">
        <div className="text-center mb-8">
          <div className="mb-4 flex justify-center"><BrandMark /></div>
          <h1 className="text-3xl font-bold text-black mb-2">Create an Account</h1>
          <p className="text-gray-500">Join CaseLens AI and get 25 free credits</p>
        </div>

        <div className="bg-white border border-gray-200 rounded-2xl p-8 shadow-sm">
          {error && (
            <div className="bg-red-50 text-red-600 p-3 rounded-lg mb-6 text-sm border border-red-100">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-5">
            <div>
              <label className="block text-sm font-bold text-gray-700 mb-1">Full Name</label>
              <div className="relative">
                <User className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400 w-5 h-5" />
                <input
                  type="text"
                  name="fullName"
                  value={formData.fullName}
                  onChange={handleChange}
                  placeholder="Advocate Name"
                  className="w-full bg-gray-50 border border-gray-300 text-black rounded-lg pl-10 pr-4 py-3 focus:outline-none focus:border-black transition-colors"
                  required
                />
              </div>
            </div>

            <div>
              <label className="block text-sm font-bold text-gray-700 mb-1">Email Address</label>
              <div className="relative">
                <Mail className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400 w-5 h-5" />
                <input
                  type="email"
                  name="email"
                  value={formData.email}
                  onChange={handleChange}
                  placeholder="you@lawfirm.com"
                  className="w-full bg-gray-50 border border-gray-300 text-black rounded-lg pl-10 pr-4 py-3 focus:outline-none focus:border-black transition-colors"
                  required
                  pattern="[^\s@]+@[^\s@]+\.[^\s@]{2,}$"
                  title="Please enter a valid email address (e.g., name@example.com)"
                />
                {formData.email && !EMAIL_REGEX.test(formData.email) && (
                  <p className="mt-2 text-sm text-red-600">Please enter a valid email address (e.g., name@example.com).</p>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-sm font-semibold uppercase tracking-wider text-gray-700 mb-1">Password</label>
                <div className="relative">
                  <Lock className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400 w-4 h-4" />
                  <input
                    name="password"
                    type="password"
                    value={formData.password}
                    onChange={handleChange}
                    placeholder="Min 6 chars"
                    className="w-full pl-9 pr-3 py-2.5 bg-white border border-gray-300 rounded-xl text-gray-900 placeholder-gray-400 text-sm focus:outline-none focus:border-black"
                    required
                    minLength={6}
                  />
                </div>
              </div>

              <div>
                <label className="block text-sm font-semibold uppercase tracking-wider text-gray-700 mb-1">Confirm Password</label>
                <div className="relative">
                  <Lock className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400 w-4 h-4" />
                  <input
                    name="confirmPassword"
                    type="password"
                    value={formData.confirmPassword}
                    onChange={handleChange}
                    placeholder="Min 6 chars"
                    className="w-full pl-9 pr-3 py-2.5 bg-white border border-gray-300 rounded-xl text-gray-900 placeholder-gray-400 text-sm focus:outline-none focus:border-black"
                    required
                    minLength={6}
                  />
                </div>
              </div>
            </div>

            <div>
              <label className="block text-sm font-bold text-gray-700 mb-1">Profession</label>
              <select
                name="profession"
                value={formData.profession}
                onChange={handleChange}
                className="w-full bg-white border border-gray-300 text-gray-900 text-sm rounded-lg px-3 py-2 focus:border-black"
              >
                <option value="advocate">Advocate</option>
                <option value="lawyer">Lawyer</option>
                <option value="legal_researcher">Legal researcher</option>
                <option value="law_student">Law student</option>
                <option value="law_firm">Law firm</option>
                <option value="other">Other</option>
              </select>
            </div>

            {['advocate', 'lawyer', 'law_firm'].includes(formData.profession) && (
              <div>
                <label className="block text-sm font-bold text-gray-700 mb-1">Organization / Firm (optional)</label>
                <input
                  name="organization"
                  value={formData.organization}
                  onChange={handleChange}
                  placeholder="Law firm or organization"
                  className="w-full bg-gray-50 border border-gray-300 text-black rounded-lg px-4 py-2.5 text-sm focus:outline-none focus:border-black"
                />
              </div>
            )}

            {/* SUBMIT BUTTON — YEH MISSING THA */}
            <button
              type="submit"
              disabled={loading || !EMAIL_REGEX.test(formData.email)}
              className="w-full bg-black text-white font-bold py-3 rounded-lg hover:bg-gray-800 transition-colors disabled:opacity-70 flex items-center justify-center gap-2"
            >
              {loading ? (
                <>
                  <div className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
                  <span>Creating Account...</span>
                </>
              ) : (
                <>
                  <span>Register & Claim 25 Credits</span>
                  <ArrowRight className="w-4 h-4" />
                </>
              )}
            </button>
          </form>

          <div className="mt-8 text-center">
            <p className="text-sm text-gray-600">
              Already have an account?{' '}
              <Link to="/login" className="font-bold text-black hover:underline inline-flex items-center gap-1">
                Sign In <ArrowRight className="w-4 h-4" />
              </Link>
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}