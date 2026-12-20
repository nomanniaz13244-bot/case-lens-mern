import React, { useCallback, useEffect, useState } from 'react';
import axios from '../config';
import { useLocation, useNavigate } from 'react-router-dom';
import { CheckCircle2, CreditCard, LoaderCircle, Sparkles, XCircle } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

export default function Subscription() {
  const { user, isAuthenticated, updateUser, refreshUser } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const [subscription, setSubscription] = useState(null);
  const [payments, setPayments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [verifying, setVerifying] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  const loadSubscriptionData = useCallback(async () => {
    if (!isAuthenticated) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError('');
    try {
      const [subRes, histRes] = await Promise.all([
        axios.get('/api/subscription/my-subscription', { timeout: 15000 }),
        axios.get('/api/subscription/history', { timeout: 15000 }).catch(() => ({ data: { payments: [] } })),
      ]);
      const payloadData = subRes.data?.data;
      const subObj = subRes.data?.subscription || payloadData?.subscription || { plan: 'Free', status: 'none' };
      const resolvedSub = {
        plan: subObj.plan || 'Free',
        status: subObj.status || 'none',
        credits: subObj.credits ?? payloadData?.credits ?? user?.credits ?? 0,
        planExpiry: subObj.planExpiry ?? subObj.endDate ?? payloadData?.expiry ?? null,
      };
      setSubscription(resolvedSub);
      setPayments(Array.isArray(histRes.data?.payments) ? histRes.data.payments : []);
      if (updateUser) {
        updateUser({
          plan: resolvedSub.plan,
          credits: resolvedSub.credits,
          planExpiry: resolvedSub.planExpiry,
          subscription: {
            plan: resolvedSub.plan,
            status: resolvedSub.status,
            endDate: resolvedSub.planExpiry,
          },
        });
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load subscription details.');
    } finally {
      setLoading(false);
    }
  }, [isAuthenticated]);

  useEffect(() => {
    const params = new URLSearchParams(location.search);
    const success = params.get('success');
    const canceled = params.get('canceled');
    const sessionId = params.get('session_id');

    const run = async () => {
      if (canceled === '1') {
        setError('Payment was canceled. Your subscription was not changed.');
      }
      if (success === '1' && sessionId) {
        setVerifying(true);
        try {
          const verifyRes = await axios.post('/api/subscription/verify-payment', {
            session_id: sessionId,
          });
          if (verifyRes.data?.user && updateUser) {
            updateUser(verifyRes.data.user);
          }
          if (refreshUser) await refreshUser();
          setNotice('Payment verified and subscription activated!');
        } catch (err) {
          setError(err.response?.data?.message || 'Could not verify Stripe payment.');
        } finally {
          setVerifying(false);
        }
      } else if (success === '1') {
        setNotice('Subscription updated successfully!');
      }
      await loadSubscriptionData();
    };

    run();
  }, [location.search, loadSubscriptionData]);

  const handleCancel = async () => {
    if (!window.confirm('Cancel your current subscription and revert to the Free plan?')) return;
    setCancelling(true);
    setError('');
    try {
      await axios.post('/api/subscription/cancel');
      setNotice('Subscription cancelled. Your account is now on the Free plan.');
      if (refreshUser) await refreshUser();
      await loadSubscriptionData();
    } catch (err) {
      setError(err.response?.data?.message || 'Could not cancel subscription.');
    } finally {
      setCancelling(false);
    }
  };

  const currentPlan = subscription?.plan || user?.subscription?.plan || user?.plan || 'Free';
  const creditsVal = subscription?.credits ?? user?.credits ?? 0;
  const creditsDisplay = (creditsVal === -1 || creditsVal >= 999999) ? 'Unlimited' : String(creditsVal);
  const expiryDate = subscription?.planExpiry
    ? new Date(subscription.planExpiry).toLocaleDateString()
    : 'No expiry';
  const statusVal = subscription?.status || user?.subscription?.status || 'none';

  return (
    <div className="min-h-screen bg-white text-black p-6 md:p-10">
      <div className="mx-auto max-w-4xl space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.18em] text-gray-500">
              Billing &amp; Credits
            </p>
            <h1 className="mt-1 text-3xl font-extrabold text-black">My Subscription</h1>
          </div>
          <button
            type="button"
            onClick={() => navigate('/pricing')}
            className="inline-flex items-center gap-2 rounded-xl bg-black px-4 py-2.5 text-sm font-bold text-white hover:bg-gray-800 transition-colors"
          >
            <Sparkles className="h-4 w-4" />
            Buy New Package
          </button>
        </div>

        {verifying && (
          <div className="flex items-center gap-2 rounded-xl border border-gray-200 bg-gray-50 px-4 py-3 text-sm text-gray-700">
            <LoaderCircle className="h-4 w-4 animate-spin" />
            Verifying your Stripe payment...
          </div>
        )}

        {notice && (
          <div className="flex items-center gap-2 rounded-xl border border-green-200 bg-green-50 px-4 py-3 text-sm text-green-800">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>{notice}</span>
          </div>
        )}

        {error && (
          <div className="flex items-center justify-between gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
            <div className="flex items-center gap-2">
              <XCircle className="h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
            <button
              type="button"
              onClick={loadSubscriptionData}
              className="shrink-0 rounded-lg border border-red-300 bg-white px-3 py-1 text-xs font-semibold text-red-700 hover:bg-red-100"
            >
              Retry
            </button>
          </div>
        )}

        {loading ? (
          <div className="flex min-h-40 items-center justify-center text-gray-600">
            <LoaderCircle className="mr-2 h-5 w-5 animate-spin" />
            Loading subscription...
          </div>
        ) : (
          <>
            <div className="rounded-2xl border border-gray-200 bg-white p-6 shadow-sm">
              <div className="grid grid-cols-1 gap-6 sm:grid-cols-4">
                <div>
                  <p className="text-xs font-semibold uppercase text-gray-500">Current Plan</p>
                  <p className="mt-1 text-xl font-bold text-black">{currentPlan}</p>
                </div>
                <div>
                  <p className="text-xs font-semibold uppercase text-gray-500">AI Credits</p>
                  <p className="mt-1 text-xl font-bold text-black">{creditsDisplay}</p>
                </div>
                <div>
                  <p className="text-xs font-semibold uppercase text-gray-500">Expiry</p>
                  <p className="mt-1 text-sm font-semibold text-gray-800">{expiryDate}</p>
                </div>
                <div>
                  <p className="text-xs font-semibold uppercase text-gray-500">Status</p>
                  <span
                    className={`mt-1 inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold capitalize ${
                      statusVal === 'active'
                        ? 'bg-green-100 text-green-800'
                        : 'bg-gray-100 text-gray-700'
                    }`}
                  >
                    {statusVal}
                  </span>
                </div>
              </div>

              {currentPlan !== 'Free' && statusVal === 'active' && (
                <div className="mt-6 border-t border-gray-100 pt-4 flex justify-end">
                  <button
                    type="button"
                    disabled={cancelling}
                    onClick={handleCancel}
                    className="rounded-lg border border-red-200 px-4 py-2 text-xs font-semibold text-red-700 hover:bg-red-50 disabled:opacity-50"
                  >
                    {cancelling ? 'Cancelling...' : 'Cancel Subscription'}
                  </button>
                </div>
              )}
            </div>

            <div className="rounded-2xl border border-gray-200 bg-white p-6 shadow-sm">
              <div className="mb-4 flex items-center gap-2">
                <CreditCard className="h-5 w-5 text-black" />
                <h2 className="text-lg font-bold text-black">Payment History</h2>
              </div>
              {payments.length === 0 ? (
                <p className="py-6 text-center text-sm text-gray-500">No payment history yet.</p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead className="border-b border-gray-200 bg-gray-50 text-xs uppercase text-gray-500">
                      <tr>
                        <th className="px-4 py-3">Date</th>
                        <th className="px-4 py-3">Plan</th>
                        <th className="px-4 py-3">Amount</th>
                        <th className="px-4 py-3">Gateway</th>
                        <th className="px-4 py-3">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-100">
                      {payments.map((p) => (
                        <tr key={p._id}>
                          <td className="px-4 py-3 text-gray-600">
                            {p.createdAt ? new Date(p.createdAt).toLocaleDateString() : '—'}
                          </td>
                          <td className="px-4 py-3 font-semibold text-black">{p.plan}</td>
                          <td className="px-4 py-3 text-black">
                            {p.amount > 0 ? `${p.currency || 'PKR'} ${Number(p.amount).toLocaleString()}` : 'Free'}
                          </td>
                          <td className="px-4 py-3 capitalize text-gray-600">{p.gateway || 'stripe'}</td>
                          <td className="px-4 py-3">
                            <span
                              className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold capitalize ${
                                p.status === 'success'
                                  ? 'bg-green-100 text-green-800'
                                  : p.status === 'failed'
                                  ? 'bg-red-100 text-red-800'
                                  : 'bg-gray-100 text-gray-700'
                              }`}
                            >
                              {p.status}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
