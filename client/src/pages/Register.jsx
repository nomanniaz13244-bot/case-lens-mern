import React, { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import axios from 'axios';
import { Scale, ArrowRight, Mail, Lock, User } from 'lucide-react';

export default function Register() {
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();
  const [formData, setFormData] = useState({
    fullName: '',
    email: '',
    password: '',
    profession: 'other',
    organization: '',
  });

  const handleChange = (e) => {
    setFormData((prev) => ({
      ...prev,
      [e.target.name]: e.target.value,
    }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (password.length < 6) {
      setError('Password must be at least 6 characters long.');
      return;
    }

    try {
      setLoading(true);
      setError(null);
      const response = await axios.post('/api/auth/register', { fullName, email, password });

      localStorage.setItem('token', response.data.token);
      localStorage.setItem('case_lens_token', response.data.token);

      navigate('/dashboard');
    } catch (err) {
      setError(err.response?.data?.message || 'Registration failed. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-gray-50 flex items-center justify-center p-4">
      <div className="w-full max-w-md">
        {/* Logo */}
        <div className="text-center mb-8">
          <div className="inline-flex items-center justify-center w-16 h-16 bg-black rounded-2xl mb-4">
            <Scale className="w-8 h-8 text-white" />
          </div>
          <h1 className="text-3xl font-bold text-black mb-2">Create an Account</h1>
          <p className="text-gray-500">Join CaseLens AI and get 25 free credits</p>
        </div>

        {/* Register Card */}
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
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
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
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@lawfirm.com"
                  className="w-full bg-gray-50 border border-gray-300 text-black rounded-lg pl-10 pr-4 py-3 focus:outline-none focus:border-black transition-colors"
                  required
                />
              </div>
            </div>

            {['advocate', 'lawyer', 'law_firm'].includes(formData.profession) && (
              <div>
                <label htmlFor="organization" className="mb-1 block text-xs font-semibold uppercase tracking-wider text-gray-700">Organization / Firm (optional)</label>
                <input id="organization" name="organization" value={formData.organization} onChange={handleChange} placeholder="Law firm or organization" className="w-full rounded-xl border border-gray-300/80 bg-white px-4 py-2.5 text-sm text-gray-900 focus:border-black focus:outline-none" />
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-sm font-semibold uppercase tracking-wider text-gray-700 mb-1">Password</label>
                <div className="relative">
                  <input
                    id="password"
                    name="password"
                    type="password"
                    autoComplete="new-password"
                    required
                    minLength={6}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Min 6 chars"
                    className="w-full px-4 py-2.5 bg-white border border-gray-300/80 rounded-xl text-gray-900 placeholder-gray-400 text-sm focus:outline-none focus:ring-0 focus:border-black focus:border-transparent transition-all"
                  />
                </div>
              </div>

              <div>
                <label className="block text-sm font-semibold uppercase tracking-wider text-gray-700 mb-1">Confirm Password</label>
                <div className="relative">
                  <input
                    id="confirmPassword"
                    name="confirmPassword"
                    type="password"
                    required
                    minLength={6}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Min 6 chars"
                    className="w-full px-4 py-2.5 bg-white border border-gray-300/80 rounded-xl text-gray-900 placeholder-gray-400 text-sm focus:outline-none focus:ring-0 focus:border-black focus:border-transparent transition-all"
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
                className="bg-white border border-gray-300 text-gray-900 text-xs rounded-lg px-2 py-1 focus:ring-0 focus:border-black"
              >
                <option value="advocate">Advocate</option>
                <option value="lawyer">Lawyer</option>
                <option value="legal_researcher">Legal researcher</option>
                <option value="law_student">Law student</option>
                <option value="law_firm">Law firm</option>
                <option value="other">Other</option>
              </select>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}