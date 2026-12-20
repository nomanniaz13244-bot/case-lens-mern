const safeRequire = (modulePath) => {
  try {
    return require(modulePath);
  } catch (err) {
    console.warn(`Optional model load skipped (${modulePath}):`, err?.message || err);
    return null;
  }
};

const User = safeRequire('../models/User');
const LegalCase = safeRequire('../models/LegalCase');
const Statute = safeRequire('../models/Statute');
const AuditLog = safeRequire('../models/AuditLog');
const SubscriptionPackage = safeRequire('../models/SubscriptionPackage');
const mongoose = require('mongoose');
const LegalTerm = safeRequire('../models/LegalTerm');
const DraftTemplate = safeRequire('../models/DraftTemplate');
const Draft = safeRequire('../models/Draft');
const Payment = safeRequire('../models/Payment');
const deleteUserAccount = require('../services/deleteUserAccount');
const { sendApprovalEmail, sendRejectionEmail } = require('../services/emailService');

const audit = (req, action, targetType, targetId, details = '') => AuditLog.create({
  actor: req.user._id,
  adminId: req.user._id,
  actorName: req.user.fullName,
  action,
  targetType,
  targetId: String(targetId || ''),
  details,
  detail: details,
}).catch((error) => console.error('Admin audit log error:', error.message));

const fail = (res, error) => {
  console.error('Admin controller error:', error?.stack || error?.message || error);
  return res.status(error.name === 'ValidationError' ? 400 : 500).json({
    success: false,
    message: error?.message || 'Admin request failed.',
  });
};
const escapeRegex = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const reconcileLegacyPackageCredits = async () => {
  const legacyUsers = await User.find({
    subscriptionPackageId: { $ne: null },
    packageCreditsInitialized: { $ne: true },
    creditsUsed: { $in: [null, 0] },
  }).populate('subscriptionPackageId', 'credits');
  const updates = legacyUsers
    .filter((entry) => entry.subscriptionPackageId && Number.isFinite(Number(entry.subscriptionPackageId.credits)))
    .map((entry) => ({
      updateOne: {
        filter: { _id: entry._id, packageCreditsInitialized: { $ne: true }, creditsUsed: { $in: [null, 0] } },
        update: { $set: { credits: entry.subscriptionPackageId.credits, packageCreditsGranted: entry.subscriptionPackageId.credits, packageCreditsInitialized: true, creditsUsed: 0 } },
      },
    }));
  if (updates.length) await User.bulkWrite(updates);
};

const dashboard = async (req, res) => {
  try {
    console.log('ADMIN DASHBOARD user:', req.user);
    const since = new Date(Date.now() - 29 * 86400000);

    let totalUsers = 0;
    let activeAccounts = 0;
    let pendingApprovals = 0;
    let suspendedAccounts = 0;
    let totalCases = 0;
    let totalDrafts = 0;
    let legalLaws = 0;
    let dictionaryTerms = 0;
    let draftTemplates = 0;
    let totalRevenue = 0;
    let signups = [];
    let recentUsers = [];
    let recentCases = [];
    let recentActivity = [];

    if (mongoose.connection.readyState === 1) {
      try { if (User) totalUsers = await User.countDocuments(); } catch (e) { console.error('users count:', e.message); }
      try { if (User) activeAccounts = await User.countDocuments({ isActive: { $ne: false } }); } catch (e) { console.error('active users count:', e.message); }
      try { if (User) pendingApprovals = await User.countDocuments({ approvalStatus: { $in: ['pending_approval', 'pending'] } }); } catch (e) { console.error('pending approvals count:', e.message); }
      try { if (User) suspendedAccounts = await User.countDocuments({ isActive: false }); } catch (e) { console.error('suspended users count:', e.message); }
      try { if (LegalCase) totalCases = await LegalCase.countDocuments(); } catch (e) { console.error('cases count:', e.message); }
      try { if (Draft) totalDrafts = await Draft.countDocuments(); } catch (e) { console.error('drafts count:', e.message); }
      try { if (Statute) legalLaws = await Statute.countDocuments(); } catch (e) { console.error('statutes count:', e.message); }
      try { if (LegalTerm) dictionaryTerms = await LegalTerm.countDocuments(); } catch (e) { console.error('dictionary count:', e.message); }
      try { if (DraftTemplate) draftTemplates = await DraftTemplate.countDocuments({ isActive: true }); } catch (e) { console.error('draft templates count:', e.message); }
      try {
        if (Payment) {
          const p = await Payment.aggregate([{ $match: { status: 'success' } }, { $group: { _id: null, total: { $sum: '$amount' } } }]);
          totalRevenue = p[0]?.total || 0;
        }
      } catch (e) { console.error('revenue:', e.message); }
      try { if (User) recentUsers = await User.find().sort({ createdAt: -1 }).limit(6).select('fullName email role approvalStatus credits isActive createdAt').lean(); } catch (e) { console.error('recent users:', e.message); }
      try { if (LegalCase) recentCases = await LegalCase.find({ createdBy: null }).sort({ createdAt: -1 }).limit(6).select('caseTitle courtName citation createdAt').lean(); } catch (e) { console.error('recent cases:', e.message); }
      try { if (AuditLog) recentActivity = await AuditLog.find().sort({ createdAt: -1 }).limit(8).lean(); } catch (e) { console.error('recent activity:', e.message); }
      try {
        if (User) {
          signups = await User.aggregate([
            { $match: { createdAt: { $gte: since } } },
            { $group: { _id: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt' } }, count: { $sum: 1 } } },
            { $sort: { _id: 1 } },
          ]);
        }
      } catch (e) { console.error('signups:', e.message); }
    }

    return res.status(200).json({
      success: true,
      data: {
        totalUsers,
        totalCases,
        totalDrafts,
        totalRevenue,
        pendingApprovals,
        activeAccounts,
        suspendedAccounts,
        legalLaws,
        dictionaryTerms,
        draftTemplates,
        totals: {
          users: totalUsers,
          activeUsers: activeAccounts,
          pendingUsers: pendingApprovals,
          suspendedUsers: suspendedAccounts,
          cases: totalCases,
          drafts: totalDrafts,
          statutes: legalLaws,
          dictionaryTerms,
          draftTemplates,
          totalRevenue,
        },
        signups,
        recentUsers,
        recentCases,
        recentActivity,
      },
    });
  } catch (error) {
    console.error('ADMIN DASHBOARD ERROR:', error.stack || error.message);
    return res.status(500).json({ success: false, message: error.message || 'Admin dashboard failed.' });
  }
};
const getAdminDashboard = dashboard;

const listUsers = async (req, res) => {
  try {
    try {
      await reconcileLegacyPackageCredits();
    } catch (reconcileError) {
      console.warn('reconcileLegacyPackageCredits skipped:', reconcileError?.message || reconcileError);
    }
    const page = Math.max(1, Number.parseInt(req.query.page, 10) || 1);
    const limit = Math.min(100, Math.max(1, Number.parseInt(req.query.limit, 10) || 20));
    const q = String(req.query.q || '').trim();
    const filter = {};
    if (q) { const safeQ = escapeRegex(q); filter.$or = [{ fullName: { $regex: safeQ, $options: 'i' } }, { email: { $regex: safeQ, $options: 'i' } }, { organization: { $regex: safeQ, $options: 'i' } }]; }
    if (req.query.profession || req.query.category) filter.profession = req.query.profession || req.query.category;
    if (req.query.approvalStatus === 'pending_approval' || req.query.approvalStatus === 'pending') {
      filter.approvalStatus = { $in: ['pending_approval', 'pending'] };
    } else if (['pending_email', 'approved', 'rejected'].includes(req.query.approvalStatus)) {
      filter.approvalStatus = req.query.approvalStatus;
    }
    const [rows, total] = await Promise.all([
      User.find(filter).select('fullName email role approvalStatus profession organization credits creditsUsed isActive subscription subscriptionPackageId subscriptionPackageName subscriptionStatus subscriptionStartedAt subscriptionEndsAt plan planExpiry createdAt').populate('subscriptionPackageId', 'name category credits price currency billingPeriod description isActive').sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit).lean(),
      User.countDocuments(filter),
    ]);
    const data = rows.map((entry) => {
      const planName = entry.subscription?.plan || entry.subscriptionPackageName || entry.plan || 'Free';
      const planStatus = entry.subscription?.status || entry.subscriptionStatus || 'none';
      const rawExpiry = entry.subscription?.endDate || entry.subscriptionEndsAt || entry.planExpiry || null;
      const parsedExpiry = rawExpiry ? new Date(rawExpiry) : null;
      const expiryDate = parsedExpiry && !Number.isNaN(parsedExpiry.getTime()) ? parsedExpiry.toISOString() : null;
      return {
        ...entry,
        planName,
        planStatus,
        expiryDate,
        subscription: (entry.subscription && entry.subscription.plan) ? entry.subscription : {
          plan: planName,
          status: planStatus,
          startDate: entry.subscriptionStartedAt || null,
          endDate: rawExpiry,
        },
      };
    });
    res.json({ success: true, data, pagination: { page, limit, total, pages: Math.ceil(total / limit) } });
  } catch (error) { fail(res, error); }
};

const getUser = async (req, res) => {
  try {
    const id = req.params.id;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ success: false, message: 'Invalid user ID.' });
    }
    const user = await User.findById(id)
      .select('-password -__v')
      .populate('subscriptionPackageId', 'name category credits price currency billingPeriod description isActive')
      .lean();
    if (!user) return res.status(404).json({ success: false, message: 'User not found.' });

    const [payments, auditLogs, casesCount] = await Promise.all([
      Payment.find({ userId: user._id }).sort({ createdAt: -1 }).limit(10).lean().catch(() => []),
      AuditLog.find({ targetId: String(user._id) }).sort({ createdAt: -1 }).limit(10).lean().catch(() => []),
      LegalCase.countDocuments({ $or: [{ userId: user._id }, { createdBy: user._id }] }).catch(() => 0),
    ]);

    return res.json({
      success: true,
      data: {
        ...user,
        user,
        payments,
        auditLogs,
        casesCount,
      },
      payments,
      auditLogs,
      casesCount,
    });
  } catch (error) {
    console.error('GET USER DETAILS ERROR:', error.stack || error.message);
    return res.status(500).json({ success: false, message: error.message || 'Failed to load user details.' });
  }
};

const deleteUser = async (req, res) => {
  try {
    if (String(req.params.id) === String(req.user._id)) return res.status(400).json({ success: false, message: 'You cannot delete your own administrator account.' });
    const removed = await deleteUserAccount(req.params.id);
    if (!removed) return res.status(404).json({ success: false, message: 'User not found.' });
    await audit(req, 'user.deleted', 'User', removed._id, `${removed.fullName} (${removed.email})`);
    res.json({ success: true });
  } catch (error) { fail(res, error); }
};

const updateUser = async (req, res) => {
  try {
    const user = await User.findById(req.params.id);
    if (!user) return res.status(404).json({ success: false, message: 'User not found.' });
    const { fullName, role, credits, isActive, approvalStatus, profession, organization, subscriptionPackageId, subscriptionStatus, subscriptionStartedAt, subscriptionEndsAt } = req.body;
    if (fullName !== undefined) user.fullName = String(fullName).trim();
    if (role !== undefined) {
      if (!['user', 'admin'].includes(role)) return res.status(400).json({ success: false, message: 'Role must be user or admin.' });
      if (String(user._id) === String(req.user._id) && role !== 'admin') return res.status(400).json({ success: false, message: 'You cannot remove your own admin role.' });
      user.role = role;
    }
    if (credits !== undefined) {
      const value = Number(credits);
      if (!Number.isInteger(value) || value < 0) return res.status(400).json({ success: false, message: 'Credits must be a non-negative whole number.' });
      user.credits = value;
    }
    if (isActive !== undefined) {
      const nextIsActive = isActive === true || isActive === 'true';
      if (String(user._id) === String(req.user._id) && !nextIsActive) return res.status(400).json({ success: false, message: 'You cannot suspend your own account.' });
      user.isActive = nextIsActive;
    }
    if (approvalStatus !== undefined) {
      if (!['pending_email', 'pending_approval', 'pending', 'approved', 'rejected'].includes(approvalStatus)) return res.status(400).json({ success: false, message: 'Invalid approval status.' });
      if (String(user._id) === String(req.user._id) && approvalStatus !== 'approved') return res.status(400).json({ success: false, message: 'You cannot remove your own account approval.' });
      const wasApproved = user.approvalStatus === 'approved';
      user.approvalStatus = approvalStatus;
      if (approvalStatus === 'approved' && !wasApproved) {
        user.emailVerified = true;
        if ((user.credits ?? 0) === 0 && !user.packageCreditsInitialized) {
          user.credits = 25;
        }
        if (!user.subscription || !user.subscription.status) {
          user.subscription = { plan: 'Free', status: 'none', startDate: null, endDate: null };
        }
      }
    }
    if (profession !== undefined) user.profession = profession;
    if (organization !== undefined) user.organization = String(organization).trim();
    if (subscriptionPackageId !== undefined) {
      if (!subscriptionPackageId) {
        user.subscriptionPackageId = null;
        user.subscriptionPackageName = '';
        user.subscriptionStatus = 'free';
        user.subscriptionStartedAt = null;
        user.subscriptionEndsAt = null;
        user.packageCreditsGranted = 0;
        user.packageCreditsInitialized = false;
      } else {
        if (!mongoose.Types.ObjectId.isValid(subscriptionPackageId)) return res.status(400).json({ success: false, message: 'Invalid subscription package.' });
        const plan = await SubscriptionPackage.findById(subscriptionPackageId).select('name credits isActive');
        if (!plan) return res.status(404).json({ success: false, message: 'Subscription package not found.' });
        if (!plan.isActive && String(user.subscriptionPackageId || '') !== String(plan._id)) return res.status(400).json({ success: false, message: 'Inactive packages cannot be assigned to new users.' });
        const shouldApplyPackageCredits = String(user.subscriptionPackageId || '') !== String(plan._id)
          || user.packageCreditsInitialized !== true
          || Number(user.packageCreditsGranted || 0) !== Number(plan.credits);
        user.subscriptionPackageId = plan._id;
        user.subscriptionPackageName = plan.name;
        user.subscriptionStatus = subscriptionStatus || 'active';
        user.subscriptionStartedAt = subscriptionStartedAt || new Date();
        user.subscriptionEndsAt = subscriptionEndsAt || null;
        if (shouldApplyPackageCredits) {
          user.credits = plan.credits;
          user.creditsUsed = 0;
          user.packageCreditsGranted = plan.credits;
          user.packageCreditsInitialized = true;
        }
      }
    } else if (subscriptionStatus !== undefined) {
      user.subscriptionStatus = subscriptionStatus;
      if (subscriptionStartedAt !== undefined) user.subscriptionStartedAt = subscriptionStartedAt || null;
      if (subscriptionEndsAt !== undefined) user.subscriptionEndsAt = subscriptionEndsAt || null;
    }
    if (user.subscriptionStartedAt && user.subscriptionEndsAt && new Date(user.subscriptionEndsAt) < new Date(user.subscriptionStartedAt)) {
      return res.status(400).json({ success: false, message: 'Subscription end date must be after the start date.' });
    }
    if (user.subscriptionStatus === 'active' && !user.subscriptionPackageId && user.subscription?.status !== 'active') {
      return res.status(400).json({ success: false, message: 'Select a subscription package before setting status to active.' });
    }
    await user.save();
    await audit(req, 'user.updated', 'User', user._id, `Updated account details for ${user.email}`);
    res.json({ success: true, data: { _id: user._id, fullName: user.fullName, email: user.email, role: user.role, approvalStatus: user.approvalStatus || 'approved', profession: user.profession, organization: user.organization, credits: user.credits, creditsUsed: user.creditsUsed || 0, packageCreditsGranted: user.packageCreditsGranted || 0, packageCreditsInitialized: user.packageCreditsInitialized === true, isActive: user.isActive, subscriptionPackageId: user.subscriptionPackageId, subscriptionPackageName: user.subscriptionPackageName, subscriptionStatus: user.subscriptionStatus, subscriptionStartedAt: user.subscriptionStartedAt, subscriptionEndsAt: user.subscriptionEndsAt, createdAt: user.createdAt } });
  } catch (error) { fail(res, error); }
};

const listPendingUsers = async (req, res) => {
  try {
    const data = await User.find({ approvalStatus: { $in: ['pending_approval', 'pending'] } })
      .select('fullName email profession organization emailVerified approvalStatus createdAt')
      .sort({ createdAt: -1 })
      .lean();
    res.json({ success: true, data });
  } catch (error) { fail(res, error); }
};

const approveUser = async (req, res) => {
  try {
    const targetId = req.params.userId || req.params.id;
    const user = await User.findById(targetId);
    if (!user) return res.status(404).json({ success: false, message: 'User not found.' });
    const wasApproved = user.approvalStatus === 'approved';
    user.approvalStatus = 'approved';
    user.emailVerified = true;
    if (!wasApproved && (user.credits ?? 0) === 0 && !user.packageCreditsInitialized) {
      user.credits = 25;
    }
    if (!user.subscription || !user.subscription.status) {
      user.subscription = { plan: 'Free', status: 'none', startDate: null, endDate: null };
    }
    await user.save();
    await sendApprovalEmail({ to: user.email, fullName: user.fullName });
    await audit(req, 'user.approved', 'User', user._id, `Approved ${user.email} (+25 welcome credits)`);
    res.json({ success: true, data: user, message: 'User approved with 25 welcome credits.' });
  } catch (error) { fail(res, error); }
};

const rejectUser = async (req, res) => {
  try {
    const targetId = req.params.userId || req.params.id;
    const user = await User.findById(targetId);
    if (!user) return res.status(404).json({ success: false, message: 'User not found.' });
    if (String(user._id) === String(req.user._id)) return res.status(400).json({ success: false, message: 'You cannot reject your own admin account.' });
    user.approvalStatus = 'rejected';
    await user.save();
    await sendRejectionEmail({ to: user.email, fullName: user.fullName });
    await audit(req, 'user.rejected', 'User', user._id, `Rejected ${user.email}`);
    res.json({ success: true, data: user, message: 'User registration rejected.' });
  } catch (error) { fail(res, error); }
};

const updateUserActive = async (req, res) => {
  try {
    const user = await User.findById(req.params.id);
    if (!user) return res.status(404).json({ success: false, message: 'User not found.' });
    const nextIsActive = req.body.isActive === true || req.body.isActive === 'true';
    if (String(user._id) === String(req.user._id) && !nextIsActive) {
      return res.status(400).json({ success: false, message: 'You cannot suspend your own account.' });
    }
    user.isActive = nextIsActive;
    await user.save();
    await audit(req, nextIsActive ? 'user.activated' : 'user.suspended', 'User', user._id, `${user.email} isActive=${nextIsActive}`);
    res.json({
      success: true,
      data: {
        _id: user._id,
        fullName: user.fullName,
        email: user.email,
        role: user.role,
        credits: user.credits,
        approvalStatus: user.approvalStatus,
        isActive: user.isActive,
      },
    });
  } catch (error) { fail(res, error); }
};

const assignUserPlan = async (req, res) => {
  try {
    const user = await User.findById(req.params.id);
    if (!user) return res.status(404).json({ success: false, message: 'User not found.' });

    const requestedPlan = String(req.body.plan || '').trim();
    if (!requestedPlan) {
      return res.status(400).json({ success: false, message: 'Plan is required.' });
    }

    const pkg = await SubscriptionPackage.findOne({
      name: { $regex: `^${escapeRegex(requestedPlan)}$`, $options: 'i' },
    }).lean();

    if (!pkg || !pkg.isActive) {
      return res.status(400).json({
        success: false,
        message: 'Selected plan does not exist or is inactive in SubscriptionPackage.',
      });
    }

    const durationDays = req.body.durationDays !== undefined && req.body.durationDays !== ''
      ? Number(req.body.durationDays)
      : Number(pkg.durationDays ?? (pkg.billingPeriod === 'year' ? 365 : pkg.billingPeriod === 'month' ? 30 : 0));

    const targetCredits = req.body.credits !== undefined && req.body.credits !== ''
      ? Number(req.body.credits)
      : Number(pkg.credits ?? 0);

    if (!Number.isFinite(targetCredits) || targetCredits < 0) {
      return res.status(400).json({ success: false, message: 'Credits must be a non-negative number.' });
    }
    if (!Number.isFinite(durationDays) || durationDays < 0) {
      return res.status(400).json({ success: false, message: 'Duration days must be a non-negative number.' });
    }

    const startDate = new Date();
    const endDate = durationDays > 0 ? new Date(startDate.getTime() + durationDays * 86400000) : null;

    user.plan = pkg.name;
    user.planExpiry = endDate;
    user.subscriptionPackageId = pkg._id;
    user.subscriptionPackageName = pkg.name;
    user.subscriptionStatus = 'active';
    user.subscriptionStartedAt = startDate;
    user.subscriptionEndsAt = endDate;
    user.subscription = { plan: pkg.name, status: 'active', startDate, endDate };

    if (pkg.name === 'Firm' || targetCredits >= 999999) {
      user.credits = 999999;
    } else if (req.body.addToExisting === true || req.body.addToExisting === 'true') {
      user.credits = (user.credits ?? 0) + targetCredits;
    } else {
      user.credits = targetCredits;
    }

    await user.save();

    const payment = await Payment.create({
      userId: user._id,
      amount: 0,
      currency: pkg.currency || 'PKR',
      gateway: 'manual',
      status: 'success',
      transactionId: `MANUAL-${Date.now()}`,
      plan: pkg.name,
      note: req.body.note || 'Admin assigned',
    });

    await audit(
      req,
      'plan_assign',
      'user',
      user._id,
      `Assigned plan ${pkg.name} (${durationDays} days, ${user.credits} credits)`
    );

    const expiryDate = endDate ? endDate.toISOString() : null;
    res.json({
      success: true,
      data: {
        _id: user._id,
        fullName: user.fullName,
        email: user.email,
        role: user.role,
        isActive: user.isActive,
        plan: user.plan,
        planName: pkg.name,
        planStatus: 'active',
        expiryDate,
        credits: user.credits,
        subscription: user.subscription,
        subscriptionPackageName: user.subscriptionPackageName,
        subscriptionStatus: user.subscriptionStatus,
        subscriptionEndsAt: user.subscriptionEndsAt,
      },
      payment,
      message: `Plan assigned to ${user.fullName}`,
    });
  } catch (error) { fail(res, error); }
};

const adjustUserCredits = async (req, res) => {
  try {
    const user = await User.findById(req.params.id);
    if (!user) return res.status(404).json({ success: false, message: 'User not found.' });
    const delta = Number(req.body.delta ?? req.body.credits);
    if (!Number.isFinite(delta)) {
      return res.status(400).json({ success: false, message: 'Credits adjustment must be a valid number.' });
    }
    const current = user.credits ?? 0;
    user.credits = current === -1 ? -1 : Math.max(0, current + delta);
    await user.save();
    await audit(req, 'credits_adjust', 'User', user._id, `Adjusted credits by ${delta >= 0 ? `+${delta}` : delta} for ${user.email} (now ${user.credits})`);
    res.json({ success: true, data: { _id: user._id, credits: user.credits }, message: `Credits updated (${delta >= 0 ? `+${delta}` : delta}).` });
  } catch (error) { fail(res, error); }
};

const bulkAssignPlan = async (req, res) => {
  try {
    const { userIds, plan, credits, durationDays } = req.body || {};
    if (!Array.isArray(userIds) || userIds.length === 0) {
      return res.status(400).json({ success: false, message: 'userIds must be a non-empty array.' });
    }
    const requestedPlan = String(plan || '').trim();
    if (!requestedPlan) {
      return res.status(400).json({ success: false, message: 'Plan is required.' });
    }
    const parsedDuration = Number(durationDays);
    if (!Number.isFinite(parsedDuration) || parsedDuration <= 0) {
      return res.status(400).json({ success: false, message: 'durationDays must be greater than 0.' });
    }

    const pkg = await SubscriptionPackage.findOne({
      name: { $regex: `^${escapeRegex(requestedPlan)}$`, $options: 'i' },
      isActive: true,
    }).lean();
    if (!pkg) {
      return res.status(400).json({
        success: false,
        message: 'Selected plan does not exist or is inactive in SubscriptionPackage.',
      });
    }

    const targetCredits = credits !== undefined && credits !== '' && credits !== null
      ? Number(credits)
      : Number(pkg.credits ?? 0);
    if (!Number.isFinite(targetCredits) || targetCredits < 0) {
      return res.status(400).json({ success: false, message: 'Credits must be a non-negative number.' });
    }

    const startDate = new Date();
    const endDate = new Date(startDate.getTime() + parsedDuration * 86400000);
    const assignedCredits = (pkg.name === 'Firm' || targetCredits >= 999999) ? 999999 : targetCredits;
    const normalizedPlan = pkg.name;

    const skipped = [];
    const results = [];

    for (let i = 0; i < userIds.length; i += 1) {
      const uid = String(userIds[i] || '').trim();
      if (!mongoose.Types.ObjectId.isValid(uid)) {
        skipped.push(uid);
        continue;
      }
      try {
        const user = await User.findById(uid);
        if (!user) {
          skipped.push(uid);
          continue;
        }
        user.plan = normalizedPlan;
        user.planExpiry = endDate;
        user.subscriptionPackageId = pkg._id;
        user.subscriptionPackageName = pkg.name;
        user.subscriptionStatus = 'active';
        user.subscriptionStartedAt = startDate;
        user.subscriptionEndsAt = endDate;
        user.subscription = { plan: pkg.name, status: 'active', startDate, endDate };
        user.credits = assignedCredits;
        await user.save();

        await Payment.create({
          userId: user._id,
          amount: 0,
          currency: pkg.currency || 'PKR',
          gateway: 'manual',
          status: 'success',
          transactionId: `MANUAL-BULK-${Date.now()}-${i}`,
          plan: pkg.name,
          note: 'Admin bulk assigned',
        });

        await audit(
          req,
          'plan_assign_bulk',
          'user',
          user._id,
          `Bulk assigned ${pkg.name} for ${parsedDuration} days (${assignedCredits} credits)`
        );

        results.push({
          _id: user._id,
          fullName: user.fullName,
          email: user.email,
          plan: user.plan,
          planName: pkg.name,
          planStatus: 'active',
          expiryDate: endDate.toISOString(),
          credits: user.credits,
          subscription: user.subscription,
        });
      } catch (perUserErr) {
        console.error(`Bulk plan assign error for user ${uid}:`, perUserErr?.message || perUserErr);
        skipped.push(uid);
      }
    }

    return res.json({
      success: true,
      message: `Plan assigned to ${results.length} user(s).`,
      data: {
        assignedCount: results.length,
        skipped,
        results,
      },
    });
  } catch (error) {
    console.error('BULK ASSIGN PLAN ERROR:', error.stack || error.message);
    return res.status(500).json({ success: false, message: error.message || 'Bulk plan assignment failed.' });
  }
};

const bulkAddCredits = async (req, res) => {
  try {
    const { userIds, delta } = req.body || {};
    if (!Array.isArray(userIds) || userIds.length === 0) {
      return res.status(400).json({ success: false, message: 'userIds must be a non-empty array.' });
    }
    const parsedDelta = Number(delta);
    if (!Number.isFinite(parsedDelta)) {
      return res.status(400).json({ success: false, message: 'delta must be a valid number.' });
    }

    let updatedCount = 0;
    const skipped = [];

    for (const rawId of userIds) {
      const uid = String(rawId || '').trim();
      if (!mongoose.Types.ObjectId.isValid(uid)) {
        skipped.push(uid);
        continue;
      }
      try {
        const user = await User.findById(uid);
        if (!user) {
          skipped.push(uid);
          continue;
        }
        const current = user.credits ?? 0;
        if (current !== -1 && current < 999999) {
          user.credits = Math.max(0, current + parsedDelta);
          await user.save();
        }
        await audit(
          req,
          'credits_adjust_bulk',
          'user',
          user._id,
          `Bulk adjusted credits by ${parsedDelta >= 0 ? `+${parsedDelta}` : parsedDelta} for ${user.email} (now ${user.credits})`
        );
        updatedCount += 1;
      } catch (perUserErr) {
        console.error(`Bulk credits error for user ${uid}:`, perUserErr?.message || perUserErr);
        skipped.push(uid);
      }
    }

    return res.json({
      success: true,
      message: `Credits updated for ${updatedCount} user(s).`,
      data: { updatedCount, skipped },
    });
  } catch (error) {
    console.error('BULK ADD CREDITS ERROR:', error.stack || error.message);
    return res.status(500).json({ success: false, message: error.message || 'Bulk credits update failed.' });
  }
};

const listPayments = async (req, res) => {
  try {
    const page = Math.max(1, Number.parseInt(req.query.page, 10) || 1);
    const limit = Math.min(100, Math.max(1, Number.parseInt(req.query.limit, 10) || 20));
    const filter = {};
    if (req.query.status) filter.status = req.query.status;
    if (req.query.gateway) filter.gateway = req.query.gateway;
    if (req.query.plan) filter.plan = req.query.plan;
    const [data, total] = await Promise.all([
      Payment.find(filter).populate('userId', 'fullName email').sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit).lean(),
      Payment.countDocuments(filter),
    ]);
    res.json({ success: true, data, pagination: { page, limit, total, pages: Math.ceil(total / limit) } });
  } catch (error) { fail(res, error); }
};

const addManualPayment = async (req, res) => {
  try {
    const { userId, amount, plan, credits, note } = req.body || {};
    if (!userId || !mongoose.Types.ObjectId.isValid(String(userId))) {
      return res.status(400).json({ success: false, message: 'Valid userId is required.' });
    }
    const parsedAmount = Number(amount ?? 0);
    if (!Number.isFinite(parsedAmount) || parsedAmount < 0) {
      return res.status(400).json({ success: false, message: 'Amount must be a non-negative number.' });
    }
    const parsedCredits = Number(credits ?? 0);
    if (!Number.isFinite(parsedCredits) || parsedCredits < 0) {
      return res.status(400).json({ success: false, message: 'Credits must be a non-negative number.' });
    }

    const user = await User.findById(userId).select('-password');
    if (!user) {
      return res.status(404).json({ success: false, message: 'User not found.' });
    }

    const cleanPlan = String(plan || '').trim() || 'Pro';
    const cleanNote = String(note || '').trim();
    const screenshotUrl = req.file ? `/uploads/payments/${req.file.filename}` : '';

    const payment = await Payment.create({
      userId: user._id,
      amount: parsedAmount,
      currency: 'PKR',
      gateway: 'manual',
      status: 'success',
      transactionId: `MANUAL-${Date.now()}`,
      plan: cleanPlan,
      note: cleanNote,
      screenshotUrl,
    });

    if (user.credits !== -1 && (user.credits ?? 0) < 999999 && parsedCredits > 0) {
      user.credits = (user.credits ?? 0) + parsedCredits;
      await user.save();
    }

    await audit(
      req,
      'payment_added',
      'Payment',
      payment._id,
      `Manual payment PKR ${parsedAmount} for ${user.email} (+${parsedCredits} credits, plan: ${cleanPlan})`
    );

    const populatedPayment = await Payment.findById(payment._id)
      .populate('userId', 'fullName email')
      .lean();

    return res.status(201).json({
      success: true,
      message: `Payment recorded and +${parsedCredits} credits added to ${user.fullName || user.email}.`,
      data: {
        user,
        payment: populatedPayment || payment,
      },
      user,
      payment: populatedPayment || payment,
    });
  } catch (error) {
    console.error('ADD MANUAL PAYMENT ERROR:', error.stack || error.message);
    return res.status(500).json({ success: false, message: error.message || 'Failed to add manual payment.' });
  }
};

const listCases = async (req, res) => {
  try {
    const page = Math.max(1, Number.parseInt(req.query.page, 10) || 1);
    const limit = Math.min(100, Math.max(1, Number.parseInt(req.query.limit, 10) || 20));
    const q = String(req.query.q || '').trim();
    const filter = {};
    if (q) { const safeQ = escapeRegex(q); filter.$or = [{ caseTitle: { $regex: safeQ, $options: 'i' } }, { citation: { $regex: safeQ, $options: 'i' } }, { courtName: { $regex: safeQ, $options: 'i' } }]; }
    const [data, total] = await Promise.all([
      LegalCase.find(filter).populate('createdBy', 'fullName email').sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit).lean(),
      LegalCase.countDocuments(filter),
    ]);
    res.json({ success: true, data, pagination: { page, limit, total, pages: Math.ceil(total / limit) } });
  } catch (error) { fail(res, error); }
};

const saveCase = async (req, res) => {
  try {
    const fields = ['caseTitle', 'citation', 'courtName', 'judgeNames', 'decisionDate', 'caseType', 'summary', 'fullText', 'keywords', 'verdict'];
    const payload = {};
    for (const field of fields) if (req.body[field] !== undefined) payload[field] = req.body[field];
    if (payload.keywords && !Array.isArray(payload.keywords)) payload.keywords = String(payload.keywords).split(',').map((word) => word.trim()).filter(Boolean);
    const isNew = !req.params.id;
    if (isNew) {
      const created = await LegalCase.create(payload);
      await audit(req, 'case.created', 'LegalCase', created._id, created.caseTitle);
      return res.status(201).json({ success: true, data: created });
    }
    const updated = await LegalCase.findByIdAndUpdate(req.params.id, payload, { new: true, runValidators: true });
    if (!updated) return res.status(404).json({ success: false, message: 'Case not found.' });
    await audit(req, 'case.updated', 'LegalCase', updated._id, updated.caseTitle);
    res.json({ success: true, data: updated });
  } catch (error) { fail(res, error); }
};

const deleteCase = async (req, res) => {
  try {
    const removed = await LegalCase.findByIdAndDelete(req.params.id);
    if (!removed) return res.status(404).json({ success: false, message: 'Case not found.' });
    await audit(req, 'case.deleted', 'LegalCase', removed._id, removed.caseTitle);
    res.json({ success: true });
  } catch (error) { fail(res, error); }
};

const listStatutes = async (req, res) => {
  try {
    const q = String(req.query.q || '').trim();
    const safeQ = escapeRegex(q);
    const filter = q ? { $or: [{ actName: { $regex: safeQ, $options: 'i' } }, { sectionNumber: { $regex: safeQ, $options: 'i' } }, { title: { $regex: safeQ, $options: 'i' } }] } : {};
    const page = Math.max(1, Number.parseInt(req.query.page, 10) || 1);
    const limit = Math.min(100, Math.max(1, Number.parseInt(req.query.limit, 10) || 20));
    const [data, total] = await Promise.all([Statute.find(filter).sort({ actName: 1, sectionNumber: 1 }).skip((page - 1) * limit).limit(limit).lean(), Statute.countDocuments(filter)]);
    res.json({ success: true, data, pagination: { page, limit, total, pages: Math.ceil(total / limit) } });
  } catch (error) { fail(res, error); }
};

const saveStatute = async (req, res) => {
  try {
    const fields = ['sectionNumber', 'actName', 'title', 'sectionText', 'category', 'keywords'];
    const payload = {};
    for (const field of fields) if (req.body[field] !== undefined) payload[field] = req.body[field];
    if (payload.keywords && !Array.isArray(payload.keywords)) payload.keywords = String(payload.keywords).split(',').map((word) => word.trim()).filter(Boolean);
    const isNew = !req.params.id;
    const doc = isNew ? await Statute.create(payload) : await Statute.findByIdAndUpdate(req.params.id, payload, { new: true, runValidators: true });
    if (!doc) return res.status(404).json({ success: false, message: 'Statute not found.' });
    await audit(req, isNew ? 'statute.created' : 'statute.updated', 'Statute', doc._id, `${doc.actName} ${doc.sectionNumber}`);
    res.status(isNew ? 201 : 200).json({ success: true, data: doc });
  } catch (error) { fail(res, error); }
};

const deleteStatute = async (req, res) => {
  try {
    const removed = await Statute.findByIdAndDelete(req.params.id);
    if (!removed) return res.status(404).json({ success: false, message: 'Statute not found.' });
    await audit(req, 'statute.deleted', 'Statute', removed._id, `${removed.actName} ${removed.sectionNumber}`);
    res.json({ success: true });
  } catch (error) { fail(res, error); }
};

const listDictionaryTerms = async (req, res) => {
  try {
    const q = String(req.query.q || '').trim();
    const filter = {};
    if (q) { const safeQ = escapeRegex(q); filter.$or = [{ term: { $regex: safeQ, $options: 'i' } }, { englishDefinition: { $regex: safeQ, $options: 'i' } }, { urduExplanation: { $regex: safeQ, $options: 'i' } }]; }
    if (req.query.category) filter.category = req.query.category;
    const page = Math.max(1, Number.parseInt(req.query.page, 10) || 1);
    const limit = Math.min(100, Math.max(1, Number.parseInt(req.query.limit, 10) || 20));
    const [data, total] = await Promise.all([LegalTerm.find(filter).sort({ term: 1 }).skip((page - 1) * limit).limit(limit).lean(), LegalTerm.countDocuments(filter)]);
    res.json({ success: true, data, pagination: { page, limit, total, pages: Math.ceil(total / limit) } });
  } catch (error) { fail(res, error); }
};

const saveDictionaryTerm = async (req, res) => {
  try {
    const fields = ['term', 'englishDefinition', 'urduExplanation', 'example', 'category', 'relatedTerms'];
    const payload = {};
    for (const field of fields) if (req.body[field] !== undefined) payload[field] = req.body[field];
    if (payload.relatedTerms && !Array.isArray(payload.relatedTerms)) payload.relatedTerms = String(payload.relatedTerms).split(/[|,]/).map((item) => item.trim()).filter(Boolean);
    const isNew = !req.params.id;
    const doc = isNew ? await LegalTerm.create(payload) : await LegalTerm.findByIdAndUpdate(req.params.id, payload, { new: true, runValidators: true });
    if (!doc) return res.status(404).json({ success: false, message: 'Dictionary term not found.' });
    await audit(req, isNew ? 'dictionary.created' : 'dictionary.updated', 'LegalTerm', doc._id, doc.term);
    res.status(isNew ? 201 : 200).json({ success: true, data: doc });
  } catch (error) {
    if (error.code === 11000) return res.status(409).json({ success: false, message: 'That dictionary term already exists.' });
    fail(res, error);
  }
};

const deleteDictionaryTerm = async (req, res) => {
  try {
    const removed = await LegalTerm.findByIdAndDelete(req.params.id);
    if (!removed) return res.status(404).json({ success: false, message: 'Dictionary term not found.' });
    await audit(req, 'dictionary.deleted', 'LegalTerm', removed._id, removed.term);
    res.json({ success: true });
  } catch (error) { fail(res, error); }
};

const listDraftTemplates = async (req, res) => {
  try {
    const q = String(req.query.q || '').trim();
    const filter = q ? { $or: [{ name: { $regex: escapeRegex(q), $options: 'i' } }, { description: { $regex: escapeRegex(q), $options: 'i' } }] } : {};
    const page = Math.max(1, Number.parseInt(req.query.page, 10) || 1);
    const limit = Math.min(100, Math.max(1, Number.parseInt(req.query.limit, 10) || 20));
    const [data, total] = await Promise.all([DraftTemplate.find(filter).sort({ name: 1 }).skip((page - 1) * limit).limit(limit).lean(), DraftTemplate.countDocuments(filter)]);
    res.json({ success: true, data, pagination: { page, limit, total, pages: Math.ceil(total / limit) } });
  }
  catch (error) { fail(res, error); }
};

const saveDraftTemplate = async (req, res) => {
  try {
    const fields = ['name', 'description', 'scaffold', 'isActive'];
    const payload = {};
    for (const field of fields) if (req.body[field] !== undefined) payload[field] = req.body[field];
    if (payload.name && Draft.DOCUMENT_TYPES.includes(String(payload.name).trim())) {
      return res.status(400).json({ success: false, message: 'That name is reserved for a built-in drafting template.' });
    }
    if (payload.isActive !== undefined) payload.isActive = payload.isActive === true || payload.isActive === 'true';
    const isNew = !req.params.id;
    const doc = isNew ? await DraftTemplate.create(payload) : await DraftTemplate.findByIdAndUpdate(req.params.id, payload, { new: true, runValidators: true });
    if (!doc) return res.status(404).json({ success: false, message: 'Draft template not found.' });
    await audit(req, isNew ? 'draft-template.created' : 'draft-template.updated', 'DraftTemplate', doc._id, doc.name);
    res.status(isNew ? 201 : 200).json({ success: true, data: doc });
  } catch (error) {
    if (error.code === 11000) return res.status(409).json({ success: false, message: 'A template with this name already exists.' });
    fail(res, error);
  }
};

const deleteDraftTemplate = async (req, res) => {
  try {
    const removed = await DraftTemplate.findByIdAndDelete(req.params.id);
    if (!removed) return res.status(404).json({ success: false, message: 'Draft template not found.' });
    await audit(req, 'draft-template.deleted', 'DraftTemplate', removed._id, removed.name);
    res.json({ success: true });
  } catch (error) { fail(res, error); }
};

const listPackages = async (req, res) => {
  try {
    const q = String(req.query.q || '').trim();
    const filter = {};
    if (req.query.category && req.query.category !== 'all') filter.category = req.query.category;
    if (q) {
      const conditions = [{ name: { $regex: q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), $options: 'i' } }];
      const numericPrice = Number(q.replace(/,/g, ''));
      if (Number.isFinite(numericPrice)) conditions.push({ price: numericPrice });
      filter.$or = conditions;
    }
    let data = await SubscriptionPackage.find(filter).sort({ price: 1, name: 1 }).lean();
    if (!data.length && !q && !req.query.category) {
      const { seedDefaultPackages } = require('./subscriptionController');
      await seedDefaultPackages();
      data = await SubscriptionPackage.find().sort({ price: 1, name: 1 }).lean();
    }
    res.json({ success: true, data });
  } catch (error) { fail(res, error); }
};

const savePackage = async (req, res) => {
  try {
    const fields = ['name', 'category', 'credits', 'price', 'currency', 'billingPeriod', 'durationDays', 'features', 'description', 'isActive'];
    const payload = {};
    for (const field of fields) if (req.body[field] !== undefined) payload[field] = req.body[field];
    if (payload.durationDays !== undefined) payload.durationDays = Number(payload.durationDays);
    if (payload.features !== undefined && !Array.isArray(payload.features)) {
      payload.features = String(payload.features).split(/\n|,/).map((s) => s.trim()).filter(Boolean);
    }
    if (payload.credits !== undefined) {
      payload.credits = Number(payload.credits);
      if (!Number.isInteger(payload.credits) || payload.credits < 0) return res.status(400).json({ success: false, message: 'Package credits must be a non-negative whole number.' });
    }
    if (payload.price !== undefined) {
      payload.price = Number(payload.price);
      if (!Number.isFinite(payload.price) || payload.price < 0) return res.status(400).json({ success: false, message: 'Package price must be a non-negative number.' });
    }
    const isNew = !req.params.id;
    const doc = isNew ? await SubscriptionPackage.create(payload) : await SubscriptionPackage.findByIdAndUpdate(req.params.id, payload, { new: true, runValidators: true });
    if (!doc) return res.status(404).json({ success: false, message: 'Package not found.' });
    if (!isNew && payload.name !== undefined) await User.updateMany({ subscriptionPackageId: doc._id }, { $set: { subscriptionPackageName: doc.name } });
    await audit(req, isNew ? 'package.created' : 'package.updated', 'SubscriptionPackage', doc._id, doc.name);
    res.status(isNew ? 201 : 200).json({ success: true, data: doc });
  } catch (error) { fail(res, error); }
};

const deletePackage = async (req, res) => {
  try {
    const linkedUsers = await User.countDocuments({ subscriptionPackageId: req.params.id });
    if (linkedUsers > 0) return res.status(409).json({ success: false, message: `This package is assigned to ${linkedUsers} user(s). Reassign them before deleting it.` });
    const removed = await SubscriptionPackage.findByIdAndDelete(req.params.id);
    if (!removed) return res.status(404).json({ success: false, message: 'Package not found.' });
    await audit(req, 'package.deleted', 'SubscriptionPackage', removed._id, removed.name);
    res.json({ success: true });
  } catch (error) { fail(res, error); }
};

const listAuditLogs = async (req, res) => {
  try {
    const page = Math.max(1, Number.parseInt(req.query.page, 10) || 1);
    const limit = Math.min(100, Math.max(1, Number.parseInt(req.query.limit, 10) || 30));
    const [data, total] = await Promise.all([AuditLog.find().sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit).lean(), AuditLog.countDocuments()]);
    res.json({ success: true, data, pagination: { page, limit, total, pages: Math.ceil(total / limit) } });
  } catch (error) { fail(res, error); }
};

module.exports = { dashboard, getAdminDashboard, listUsers, listPendingUsers, getUser, updateUser, updateUserActive, assignUserPlan, adjustUserCredits, bulkAssignPlan, bulkAddCredits, approveUser, rejectUser, deleteUser, listPayments, addManualPayment, listCases, saveCase, deleteCase, listStatutes, saveStatute, deleteStatute, listDictionaryTerms, saveDictionaryTerm, deleteDictionaryTerm, listDraftTemplates, saveDraftTemplate, deleteDraftTemplate, listPackages, savePackage, deletePackage, listAuditLogs };
