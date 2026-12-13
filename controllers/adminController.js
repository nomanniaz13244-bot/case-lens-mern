const User = require('../models/User');
const LegalCase = require('../models/LegalCase');
const Statute = require('../models/Statute');
const AuditLog = require('../models/AuditLog');
const SubscriptionPackage = require('../models/SubscriptionPackage');
const mongoose = require('mongoose');
const LegalTerm = require('../models/LegalTerm');
const DraftTemplate = require('../models/DraftTemplate');
const Draft = require('../models/Draft');
const deleteUserAccount = require('../services/deleteUserAccount');

const audit = (req, action, targetType, targetId, details = '') => AuditLog.create({
  actor: req.user._id,
  actorName: req.user.fullName,
  action,
  targetType,
  targetId: String(targetId || ''),
  details,
}).catch((error) => console.error('Admin audit log error:', error.message));

const fail = (res, error) => res.status(error.name === 'ValidationError' ? 400 : 500).json({
  success: false,
  message: error.name === 'ValidationError' ? error.message : 'Admin request failed.',
});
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
    const since = new Date(Date.now() - 29 * 86400000);
    const [users, activeUsers, pendingUsers, cases, statutes, dictionaryTerms, draftTemplates, suspendedUsers, recentUsers, recentCases, recentActivity] = await Promise.all([
      User.countDocuments(), User.countDocuments({ isActive: { $ne: false } }),
      User.countDocuments({ approvalStatus: 'pending' }),
      LegalCase.countDocuments({ createdBy: null }), Statute.countDocuments(), LegalTerm.countDocuments(), DraftTemplate.countDocuments({ isActive: true }), User.countDocuments({ isActive: false }),
      User.find().sort({ createdAt: -1 }).limit(6).select('fullName email role approvalStatus credits isActive createdAt').lean(),
      LegalCase.find({ createdBy: null }).sort({ createdAt: -1 }).limit(6).select('caseTitle courtName citation createdAt').lean(),
      AuditLog.find().sort({ createdAt: -1 }).limit(8).lean(),
    ]);
    const signups = await User.aggregate([
      { $match: { createdAt: { $gte: since } } },
      { $group: { _id: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt' } }, count: { $sum: 1 } } },
      { $sort: { _id: 1 } },
    ]);
    res.json({ success: true, data: { totals: { users, activeUsers, pendingUsers, suspendedUsers, cases, statutes, dictionaryTerms, draftTemplates }, signups, recentUsers, recentCases, recentActivity } });
  } catch (error) { fail(res, error); }
};

const listUsers = async (req, res) => {
  try {
    await reconcileLegacyPackageCredits();
    const page = Math.max(1, Number.parseInt(req.query.page, 10) || 1);
    const limit = Math.min(100, Math.max(1, Number.parseInt(req.query.limit, 10) || 20));
    const q = String(req.query.q || '').trim();
    const filter = {};
    if (q) { const safeQ = escapeRegex(q); filter.$or = [{ fullName: { $regex: safeQ, $options: 'i' } }, { email: { $regex: safeQ, $options: 'i' } }, { organization: { $regex: safeQ, $options: 'i' } }]; }
    if (req.query.profession || req.query.category) filter.profession = req.query.profession || req.query.category;
    if (['pending', 'approved', 'rejected'].includes(req.query.approvalStatus)) filter.approvalStatus = req.query.approvalStatus;
    const [data, total] = await Promise.all([
      User.find(filter).select('fullName email role approvalStatus profession organization credits creditsUsed isActive subscriptionPackageId subscriptionPackageName subscriptionStatus subscriptionStartedAt subscriptionEndsAt createdAt').populate('subscriptionPackageId', 'name category credits price currency billingPeriod description isActive').sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit).lean(),
      User.countDocuments(filter),
    ]);
    res.json({ success: true, data, pagination: { page, limit, total, pages: Math.ceil(total / limit) } });
  } catch (error) { fail(res, error); }
};

const getUser = async (req, res) => {
  try {
    const user = await User.findById(req.params.id).select('-password -__v').populate('subscriptionPackageId', 'name category credits price currency billingPeriod description isActive').lean();
    if (!user) return res.status(404).json({ success: false, message: 'User not found.' });
    res.json({ success: true, data: user });
  } catch (error) { fail(res, error); }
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
      if (!['pending', 'approved', 'rejected'].includes(approvalStatus)) return res.status(400).json({ success: false, message: 'Approval status must be pending, approved, or rejected.' });
      if (String(user._id) === String(req.user._id) && approvalStatus !== 'approved') return res.status(400).json({ success: false, message: 'You cannot remove your own account approval.' });
      user.approvalStatus = approvalStatus;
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
    if (user.subscriptionStatus === 'active' && !user.subscriptionPackageId) {
      return res.status(400).json({ success: false, message: 'Select a subscription package before setting status to active.' });
    }
    await user.save();
    await audit(req, 'user.updated', 'User', user._id, `Updated account details for ${user.email}`);
    res.json({ success: true, data: { _id: user._id, fullName: user.fullName, email: user.email, role: user.role, approvalStatus: user.approvalStatus || 'approved', profession: user.profession, organization: user.organization, credits: user.credits, creditsUsed: user.creditsUsed || 0, packageCreditsGranted: user.packageCreditsGranted || 0, packageCreditsInitialized: user.packageCreditsInitialized === true, isActive: user.isActive, subscriptionPackageId: user.subscriptionPackageId, subscriptionPackageName: user.subscriptionPackageName, subscriptionStatus: user.subscriptionStatus, subscriptionStartedAt: user.subscriptionStartedAt, subscriptionEndsAt: user.subscriptionEndsAt, createdAt: user.createdAt } });
  } catch (error) { fail(res, error); }
};

const listCases = async (req, res) => {
  try {
    const page = Math.max(1, Number.parseInt(req.query.page, 10) || 1);
    const limit = Math.min(100, Math.max(1, Number.parseInt(req.query.limit, 10) || 20));
    const q = String(req.query.q || '').trim();
    const filter = { createdBy: null };
    if (q) { const safeQ = escapeRegex(q); filter.$or = [{ caseTitle: { $regex: safeQ, $options: 'i' } }, { citation: { $regex: safeQ, $options: 'i' } }, { courtName: { $regex: safeQ, $options: 'i' } }]; }
    const [data, total] = await Promise.all([
      LegalCase.find(filter).sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit).lean(),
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
      const updated = await LegalCase.findOneAndUpdate({ _id: req.params.id, createdBy: null }, payload, { new: true, runValidators: true });
    if (!updated) return res.status(404).json({ success: false, message: 'Case not found.' });
    await audit(req, 'case.updated', 'LegalCase', updated._id, updated.caseTitle);
    res.json({ success: true, data: updated });
  } catch (error) { fail(res, error); }
};

const deleteCase = async (req, res) => {
  try {
    const removed = await LegalCase.findOneAndDelete({ _id: req.params.id, createdBy: null });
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
      await SubscriptionPackage.insertMany([
        { name: 'Basic', credits: 0, price: 0, description: 'Configure credits and pricing before offering this package.' },
        { name: 'Professional', credits: 0, price: 0, description: 'Configure credits and pricing before offering this package.' },
        { name: 'Law Firm', credits: 0, price: 0, description: 'Configure credits and pricing before offering this package.' },
      ]);
      data = await SubscriptionPackage.find().sort({ price: 1, name: 1 }).lean();
    }
    res.json({ success: true, data });
  } catch (error) { fail(res, error); }
};

const savePackage = async (req, res) => {
  try {
    const fields = ['name', 'category', 'credits', 'price', 'currency', 'billingPeriod', 'description', 'isActive'];
    const payload = {};
    for (const field of fields) if (req.body[field] !== undefined) payload[field] = req.body[field];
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

module.exports = { dashboard, listUsers, getUser, updateUser, deleteUser, listCases, saveCase, deleteCase, listStatutes, saveStatute, deleteStatute, listDictionaryTerms, saveDictionaryTerm, deleteDictionaryTerm, listDraftTemplates, saveDraftTemplate, deleteDraftTemplate, listPackages, savePackage, deletePackage, listAuditLogs };
