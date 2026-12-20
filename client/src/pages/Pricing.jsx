import React, { useEffect, useState } from 'react';
import axios from '../config';
import { useLocation, useNavigate } from 'react-router-dom';
import { Check, LoaderCircle, Sparkles } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

export default function Pricing() {
  const { user, updateUser } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [plans, setPlans] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [processingPlan, setProcessingPlan] = useState(null);

  useEffect(() => {
    const storedNotice = sessionStorage.getItem('pricing_notice');
    if (storedNotice) {
      setNotice(storedNotice);
      sessionStorage.removeItem('pricing_notice');
    } else if (location.state?.reason === 'no_credits') {
      setNotice('Your free credits are exhausted. Choose a plan.');
    }
  }, [location.state]);

  useEffect(() => {
    let active = true;
    const loadPlans = async () => {
      setLoading(true);
      setError('');
      try {
        const res = await axios.get('/api/subscription/plans');
        if (!active) return;
        const list = Array.isArray(res.data?.plans) ? res.data.plans : [];
        setPlans(list);
      } catch (err) {
        if (!active) return;
        setError(err.response?.data?.message || 'Failed to load subscription plans.');
      } finally {
        if (active) setLoading(false);
      }
    };
    loadPlans();
    return () => { active = false; };
  }, []);

  const handleChoosePlan = async (plan) => {
    const token = localStorage.getItem('case_lens_token') || localStorage.getItem('token');
    if (!token) {
      setError('Please login to continue.');
      navigate('/login');
      return;
    }
    setError('');
    setProcessingPlan(plan._id);
    try {
      const res = await axios.post('/api/subscription/create-checkout', {
        plan: plan.name,
        packageId: plan._id,
      }, {
        headers: { Authorization: `Bearer ${token}` }
      });
      if (res.data?.freeActivated) {
        if (updateUser) updateUser({ plan: plan.name || 'Freemium' });
        navigate('/subscription?success=1&plan=Freemium');
        return;
      }
      const checkoutUrl = res.data?.url || res.data?.sessionUrl;
      if (checkoutUrl) {
        window.location.href = checkoutUrl;
      } else {
        setError('Could not obtain Stripe checkout URL.');
      }
    } catch (err) {
      const errStatus = err.response?.status;
      const errMessage = err.response?.data?.message;
      if (errStatus === 401) {
        setError('Session expired. Please login again.');
        navigate('/login');
      } else if (errStatus === 403) {
        setError(errMessage || 'Access denied.');
      } else {
        setError('Stripe is not configured. Please contact admin.');
      }
    } finally {
      setProcessingPlan(null);
    }
  };

  return (
    <div className="min-h-screen bg-white text-black p-6 md:p-10">
      <div className="mx-auto max-w-6xl">
        <div className="mb-10 flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.18em] text-gray-500">
              Case Lens AI · Plans
            </p>
            <h1 className="mt-1 text-3xl font-extrabold text-black">
              Packages & Pricing
            </h1>
            <p className="mt-2 text-sm text-gray-600">
              Choose the plan that fits your legal practice. Upgrade or manage your credits anytime.
            </p>
          </div>
          <button
            type="button"
            onClick={() => navigate('/subscription')}
            className="rounded-lg border border-gray-300 bg-white px-4 py-2 text-sm font-semibold text-black hover:bg-gray-50 transition-colors">
            My Subscription
          </button>
        </div>

        {notice && (
          <div className="mb-6 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm font-medium text-amber-900">
            {notice}
          </div>
        )}

        {error && (
          <div className="mb-6 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
            {error}
          </div>
        )}

        {loading ? (
          <div className="flex min-h-48 items-center justify-center text-gray-600">
            <LoaderCircle className="mr-2 h-5 w-5 animate-spin" /> Loading plans...
          </div>
        ) : plans.length === 0 ? (
          <div className="rounded-xl border border-gray-200 bg-gray-50 p-8 text-center text-gray-600">
            No subscription plans available right now.
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-4">
            {plans.map((plan) => {
              const isCurrent = (user?.plan || 'Freemium').toLowerCase() === plan.name.toLowerCase();
              const isPopular = plan.name.toLowerCase() === 'law firm';
              const features = Array.isArray(plan.features) && plan.features.length > 0
                ? plan.features
                : [
                    plan.credits === -1 ? 'Unlimited AI credits' : `${plan.credits} AI credits`,
                    plan.description || 'Full legal research & drafting access',
                  ];

              return (
                <div
                  key={plan._id || plan.name}
                  className={`flex flex-col justify-between rounded-2xl border p-6 shadow-sm ${isPopular ? 'border-black ring-1 ring-black' : 'border-gray-200'} bg-white`}
                >
                  <div>
                    <div className="flex items-center justify-between">
                      <h2 className="text-xl font-bold text-black">{plan.name}</h2>
                      {isPopular && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-black px-2.5 py-0.5 text-xs font-semibold text-white">
                          <Sparkles className="h-3 w-3" /> Popular
                        </span>
                      )}
                    </div>
                    <p className="mt-2 text-sm text-gray-600">{plan.description}</p>
                    <div className="mt-6 flex items-baseline gap-1">
                      <span className="text-3xl font-extrabold text-black">
                        {Number(plan.price) === 0 ? 'Free' : `${plan.currency || 'PKR'} ${Number(plan.price).toLocaleString()}`}
                      </span>
                      {Number(plan.price) > 0 ? (
                        <span className="text-xs text-gray-500">/ {plan.durationDays || 30} days</span>
                      ) : (
                        <span className="text-xs text-gray-500">· one-time</span>
                      )}
                    </div>
                    <p className="mt-1 text-xs font-semibold text-gray-700">
                      {(plan.credits === -1 || plan.credits >= 999999) ? 'Unlimited credits' : `${plan.credits} AI credits`}
                    </p>

                    <ul className="mt-6 space-y-2.5 border-t border-gray-100 pt-5 text-sm text-gray-700">
                      {features.map((feat, idx) => (
                        <li key={idx} className="flex items-start gap-2">
                          <Check className="mt-0.5 h-4 w-4 shrink-0 text-black" />
                          <span>{feat}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <button
                    type="button"
                    disabled={processingPlan === plan._id}
                    onClick={() => handleChoosePlan(plan)}
                    className={`mt-8 inline-flex w-full items-center justify-center gap-2 rounded-xl px-4 py-3 text-sm font-bold transition-colors ${isCurrent ? 'border border-black bg-white text-black hover:bg-gray-50' : 'bg-black text-white hover:bg-gray-800'} disabled:opacity-50`}
                  >
                    {processingPlan === plan._id && <LoaderCircle className="h-4 w-4 animate-spin" />}
                    {isCurrent ? 'Current Plan (Renew / Switch)' : 'Choose Plan'}
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}