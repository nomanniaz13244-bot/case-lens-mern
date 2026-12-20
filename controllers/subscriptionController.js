const mongoose = require('mongoose');
const SubscriptionPackage = require('../models/SubscriptionPackage');
const Subscription = require('../models/Subscription');
const Payment = require('../models/Payment');
const User = require('../models/User');

const { PACKAGES: DEFAULT_PLANS, seedPackages } = require('../scripts/seedPackages');

const seedDefaultPackages = async () => {
  if (mongoose.connection.readyState !== 1) return;
  await seedPackages();
};

const getPlans = async (req, res) => {
  try {
    if (mongoose.connection.readyState !== 1) {
      return res.json({ success: true, plans: DEFAULT_PLANS });
    }
    await seedDefaultPackages();
    const packages = await SubscriptionPackage.find({ isActive: true }).sort({ price: 1 }).lean();
    return res.json({ success: true, plans: packages.length ? packages : DEFAULT_PLANS });
  } catch (error) {
    console.error('Error fetching plans:', error.message);
    return res.status(500).json({ success: false, message: 'Server error fetching plans' });
  }
};

const getMySubscription = async (req, res) => {
  try {
    const userId = req.user?._id || req.user?.id;
    if (!userId) {
      return res.status(401).json({ success: false, message: 'Unauthorized' });
    }
    if (mongoose.connection.readyState !== 1) {
      const credits = req.user.credits ?? 25;
      const plan = req.user.plan || 'Free';
      const status = req.user.subscription?.status || 'none';
      const planExpiry = req.user.subscription?.endDate || null;
      return res.json({
        success: true,
        data: {
          subscription: { plan, status, endDate: planExpiry },
          credits,
          expiry: planExpiry,
        },
        subscription: {
          plan,
          credits,
          creditsRemaining: credits,
          planExpiry,
          status,
        },
      });
    }

    const [subscription, user] = await Promise.all([
      Subscription.findOne({ userId }).lean().catch(() => null),
      User.findById(userId)
        .select('credits plan planExpiry subscription subscriptionPackageName subscriptionStatus subscriptionEndsAt')
        .lean(),
    ]);

    const plan = user?.subscription?.plan || subscription?.plan || user?.plan || user?.subscriptionPackageName || 'Free';
    const credits = user?.credits !== undefined ? user.credits : (subscription?.creditsRemaining ?? 25);
    const planExpiry = user?.subscription?.endDate || subscription?.endDate || user?.planExpiry || user?.subscriptionEndsAt || null;
    const rawStatus = user?.subscription?.status || subscription?.status || user?.subscriptionStatus || 'none';
    const status = rawStatus === 'free' ? 'none' : rawStatus;
    const startDate = user?.subscription?.startDate || subscription?.startDate || null;

    return res.json({
      success: true,
      data: {
        subscription: { plan, status, startDate, endDate: planExpiry },
        credits,
        expiry: planExpiry,
      },
      subscription: {
        plan,
        credits,
        creditsRemaining: credits,
        planExpiry,
        status,
      },
    });
  } catch (error) {
    console.error('Error fetching subscription:', error.message);
    return res.status(500).json({ success: false, message: 'Server error fetching subscription' });
  }
};

const createCheckout = async (req, res) => {
  try {
    console.log("CHECKOUT user:", req.user?.id, "plan:", req.body?.planId);
    const { plan, packageId } = req.body;
    const userId = String(req.user._id || req.user.id);

    let selectedPlan = null;
    if (mongoose.connection.readyState === 1) {
      if (packageId && mongoose.isValidObjectId(packageId)) {
        selectedPlan = await SubscriptionPackage.findById(packageId).lean();
      } else if (plan) {
        selectedPlan = await SubscriptionPackage.findOne({ name: plan }).lean();
      }
    }
    if (!selectedPlan && plan) {
      selectedPlan = DEFAULT_PLANS.find((p) => p.name.toLowerCase() === String(plan).toLowerCase()) || null;
    }

    if (!selectedPlan) {
      return res.status(400).json({ success: false, message: 'Invalid plan selected' });
    }

    // Freemium plan: credits stay as granted at registration (25); no payment; status stays 'none'
    if (Number(selectedPlan.price) <= 0) {
      if (mongoose.connection.readyState === 1) {
        const existingUser = await User.findById(userId).select('credits');
        const keepCredits = existingUser?.credits !== undefined ? existingUser.credits : (selectedPlan.credits ?? 25);
        await User.findByIdAndUpdate(userId, {
          plan: selectedPlan.name || 'Freemium',
          planExpiry: null,
          credits: keepCredits,
          subscriptionPackageName: selectedPlan.name || 'Freemium',
          subscriptionStatus: 'none',
          subscriptionEndsAt: null,
          subscription: {
            plan: selectedPlan.name || 'Freemium',
            status: 'none',
            startDate: null,
            endDate: null,
          },
        });
      }
      return res.json({
        success: true,
        freeActivated: true,
        url: '/subscription?success=1&plan=Freemium',
        sessionUrl: '/subscription?success=1&plan=Freemium',
      });
    }

    if (!process.env.STRIPE_SECRET_KEY) {
      return res.status(503).json({
        success: false,
        message: 'Stripe not configured.',
      });
    }

    const stripe = require('stripe')(process.env.STRIPE_SECRET_KEY);
    const baseSuccess = process.env.STRIPE_SUCCESS_URL || `${process.env.FRONTEND_URL}/subscription?success=1`;
    const separator = baseSuccess.includes('?') ? '&' : '?';
    const successUrl = baseSuccess.includes('{CHECKOUT_SESSION_ID}')
      ? baseSuccess
      : `${baseSuccess}${separator}session_id={CHECKOUT_SESSION_ID}`;
    const cancelUrl = process.env.STRIPE_CANCEL_URL || `${process.env.FRONTEND_URL}/pricing`;

    const unitAmount = Math.round(Number(selectedPlan.price) * 100);
    const currency = String(selectedPlan.currency || 'pkr').toLowerCase();

    const session = await stripe.checkout.sessions.create({
      line_items: [
        {
          price_data: {
            currency,
            unit_amount: unitAmount,
            product_data: {
              name: `${selectedPlan.name} Plan`,
              description: selectedPlan.description || `${selectedPlan.credits === -1 ? 'Unlimited' : selectedPlan.credits} AI credits`,
            },
          },
          quantity: 1,
        },
      ],
      mode: 'payment',
      success_url: successUrl,
      cancel_url: cancelUrl,
      client_reference_id: userId,
      metadata: {
        userId,
        plan: selectedPlan.name,
        credits: String(selectedPlan.credits),
        durationDays: String(selectedPlan.durationDays || (selectedPlan.name === 'Firm' ? 365 : 30)),
        price: String(selectedPlan.price),
      },
    });

    return res.json({ success: true, url: session.url, sessionUrl: session.url, sessionId: session.id });
  } catch (error) {
    console.error('Error creating checkout session:', error.message);
    return res.status(500).json({ success: false, message: error.message || 'Server error creating checkout session' });
  }
};

const verifyPayment = async (req, res) => {
  try {
    const sessionId = req.body.session_id || req.body.sessionId || req.query.session_id;
    const userId = String(req.user._id || req.user.id);

    if (!sessionId) {
      return res.status(400).json({ success: false, message: 'Session ID required' });
    }

    if (!process.env.STRIPE_SECRET_KEY) {
      return res.status(500).json({ success: false, message: 'STRIPE_SECRET_KEY is not configured.' });
    }

    const stripe = require('stripe')(process.env.STRIPE_SECRET_KEY);
    const session = await stripe.checkout.sessions.retrieve(sessionId);

    if (session.payment_status !== 'paid') {
      return res.status(400).json({ success: false, message: 'Payment not completed yet.' });
    }

    const meta = session.metadata || {};
    const planName = String(meta.plan || 'Starter').trim();
    const pkgDoc = await SubscriptionPackage.findOne({ name: planName }).lean();
    const creditsValue = meta.credits !== undefined
      ? Number(meta.credits)
      : Number(pkgDoc?.credits ?? 150);
    const durationDays = Number(meta.durationDays ?? pkgDoc?.durationDays ?? 30);
    const amountPaid = meta.price !== undefined ? Number(meta.price) : (session.amount_total ? session.amount_total / 100 : 0);

    const today = new Date();
    const planExpiry = durationDays > 0 ? new Date(today.getTime() + durationDays * 86400000) : null;

    let subscription = await Subscription.findOne({ userId });
    if (subscription) {
      subscription.plan = planName;
      subscription.status = 'active';
      subscription.creditsRemaining = creditsValue;
      subscription.startDate = today;
      subscription.endDate = planExpiry;
      subscription.autoRenew = false;
      await subscription.save();
    } else {
      subscription = await Subscription.create({
        userId,
        plan: planName,
        status: 'active',
        creditsRemaining: creditsValue,
        startDate: today,
        endDate: planExpiry,
      });
    }

    const currentUser = await User.findById(userId).select('credits');
    const existingCredits = currentUser?.credits ?? 0;
    const nextCredits = (creditsValue === -1 || creditsValue >= 999999)
      ? 999999
      : (existingCredits === -1 ? creditsValue : existingCredits + creditsValue);

    const updatedUser = await User.findByIdAndUpdate(
      userId,
      {
        plan: planName,
        planExpiry,
        credits: nextCredits,
        creditsUsed: 0,
        subscriptionPackageName: planName,
        subscriptionStatus: 'active',
        subscriptionStartedAt: today,
        subscriptionEndsAt: planExpiry,
        subscription: {
          plan: planName,
          status: 'active',
          startDate: today,
          endDate: planExpiry,
        },
      },
      { new: true }
    ).select('-password');

    let payment = await Payment.findOne({ transactionId: session.id });
    if (!payment) {
      payment = await Payment.create({
        userId,
        amount: amountPaid,
        currency: String(session.currency || 'PKR').toUpperCase(),
        gateway: 'stripe',
        status: 'success',
        transactionId: session.id,
        plan: planName,
      });
    }

    return res.json({
      success: true,
      subscription: {
        plan: planName,
        credits: creditsValue,
        creditsRemaining: creditsValue,
        planExpiry,
        status: 'active',
      },
      user: updatedUser ? {
        id: updatedUser._id,
        _id: updatedUser._id,
        fullName: updatedUser.fullName,
        email: updatedUser.email,
        role: updatedUser.role,
        isActive: updatedUser.isActive !== false,
        credits: updatedUser.credits,
        plan: updatedUser.plan,
        planExpiry: updatedUser.planExpiry,
      } : null,
      payment,
      message: 'Payment verified and subscription activated',
    });
  } catch (error) {
    console.error('Error verifying payment:', error.message);
    return res.status(500).json({ success: false, message: error.message || 'Server error verifying payment' });
  }
};

const cancelSubscription = async (req, res) => {
  try {
    const userId = String(req.user._id || req.user.id);
    let subscription = await Subscription.findOne({ userId });
    if (!subscription) {
      subscription = await Subscription.create({
        userId,
        plan: 'Free',
        status: 'expired',
        creditsRemaining: 0,
      });
    } else {
      subscription.status = 'expired';
      subscription.endDate = new Date();
      await subscription.save();
    }

    await User.findByIdAndUpdate(userId, {
      'subscription.status': 'expired',
      subscriptionStatus: 'expired',
    });

    return res.json({ success: true, subscription, message: 'Subscription expired/cancelled.' });
  } catch (error) {
    console.error('Error cancelling subscription:', error.message);
    return res.status(500).json({ success: false, message: 'Server error cancelling subscription' });
  }
};

const getPaymentHistory = async (req, res) => {
  try {
    const userId = String(req.user._id || req.user.id);
    const payments = await Payment.find({ userId }).sort({ createdAt: -1 }).lean();
    return res.json({ success: true, payments });
  } catch (error) {
    console.error('Error fetching payment history:', error.message);
    return res.status(500).json({ success: false, message: 'Server error fetching payment history' });
  }
};

module.exports = {
  DEFAULT_PLANS,
  seedDefaultPackages,
  getPlans,
  getMySubscription,
  createCheckout,
  verifyPayment,
  cancelSubscription,
  getPaymentHistory,
};
