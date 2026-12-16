const csv = require('csv-parser');
const { Readable } = require('stream');
const User = require('../models/User');
const LegalCase = require('../models/LegalCase');
const Statute = require('../models/Statute');
const SubscriptionPackage = require('../models/SubscriptionPackage');
const AuditLog = require('../models/AuditLog');
const LegalTerm = require('../models/LegalTerm');
const DraftTemplate = require('../models/DraftTemplate');
const Draft = require('../models/Draft');
const deleteUserAccount = require('../services/deleteUserAccount');

const definitions = {
  users: {
    Model: User,
    type: 'User',
    required: ['email'],
    fields: ['email', 'fullName', 'profession', 'organization', 'role', 'credits', 'isActive'],
    identity: (row) => ({ email: row.email.toLowerCase() }),
  },
  cases: {
    Model: LegalCase,
    type: 'LegalCase',
    required: ['caseTitle', 'courtName', 'summary'],
    fields: ['caseTitle', 'citation', 'courtName', 'judgeNames', 'decisionDate', 'caseType', 'summary', 'fullText', 'keywords', 'verdict'],
    identity: (row) => row.citation ? { citation: row.citation } : { caseTitle: row.caseTitle, courtName: row.courtName },
  },
  statutes: {
    Model: Statute,
    type: 'Statute',
    required: ['actName', 'sectionNumber', 'sectionText'],
    fields: ['actName', 'sectionNumber', 'title', 'sectionText', 'category', 'keywords'],
    identity: (row) => ({ actName: row.actName, sectionNumber: row.sectionNumber }),
  },
  packages: {
    Model: SubscriptionPackage,
    type: 'SubscriptionPackage',
    required: ['name', 'credits', 'price'],
    fields: ['name', 'category', 'credits', 'price', 'currency', 'billingPeriod', 'description', 'isActive'],
    identity: (row) => ({ name: row.name }),
  },
  dictionary: {
    Model: LegalTerm,
    type: 'LegalTerm',
    required: ['term', 'englishDefinition', 'urduExplanation', 'category'],
    fields: ['term', 'englishDefinition', 'urduExplanation', 'example', 'category', 'relatedTerms'],
    identity: (row) => ({ term: row.term }),
  },
  'draft-templates': {
    Model: DraftTemplate,
    type: 'DraftTemplate',
    required: ['name', 'scaffold'],
    fields: ['name', 'description', 'scaffold', 'isActive'],
    identity: (row) => ({ name: row.name }),
  },
};

const parseCsv = (buffer) => new Promise((resolve, reject) => {
  const rows = [];
  let overflow = false;
  Readable.from([buffer]).pipe(csv({ mapHeaders: ({ header }) => header.trim().replace(/^\uFEFF/, '') }))
    .on('data', (row) => {
      if (rows.length >= 500) { overflow = true; return; }
      rows.push(Object.fromEntries(Object.entries(row).map(([key, value]) => [key, String(value ?? '').trim()])));
    })
    .on('error', reject)
    .on('end', () => overflow ? reject(new Error('CSV files cannot contain more than 500 data rows.')) : resolve(rows));
});

const parseRow = (raw, definition) => {
  const row = {};
  for (const field of definition.fields) {
    if (raw[field] === undefined) continue;
    const value = raw[field];
    if (value === '' && field !== 'decisionDate') continue;
    if (field === 'keywords' || field === 'relatedTerms') row[field] = value.split('|').map((word) => word.trim()).filter(Boolean);
    else if (field === 'credits' || field === 'price') row[field] = Number(value);
    else if (field === 'isActive') row[field] = ['true', '1', 'yes', 'active'].includes(value.toLowerCase());
    else if (field === 'decisionDate') row[field] = value ? new Date(value) : undefined;
    else row[field] = value;
  }
  return row;
};

const bulkImport = async (req, res) => {
  try {
    const definition = definitions[req.params.resource];
    if (!definition) return res.status(400).json({ success: false, message: 'Resource must be users, cases, statutes, dictionary, packages, or draft-templates.' });
    if (!req.file) return res.status(400).json({ success: false, message: 'Choose a CSV file to import.' });
    const mode = String(req.query.mode || 'insert').toLowerCase();
    if (!['insert', 'update', 'upsert'].includes(mode)) return res.status(400).json({ success: false, message: 'Mode must be insert, update, or upsert.' });
    if (req.params.resource === 'users' && mode !== 'update') return res.status(400).json({ success: false, message: 'Bulk user import supports updates to existing accounts only.' });
    let rows;
    try { rows = await parseCsv(req.file.buffer); }
    catch (error) { return res.status(400).json({ success: false, message: error.message || 'Could not parse the CSV file.' }); }
    if (!rows.length) return res.status(400).json({ success: false, message: 'The CSV contains no data rows.' });
    const headers = Object.keys(rows[0]);
    const missingHeaders = definition.required.filter((field) => !headers.includes(field));
    if (missingHeaders.length) return res.status(400).json({ success: false, message: `Missing required columns: ${missingHeaders.join(', ')}.` });

    let inserted = 0;
    let updated = 0;
    const errors = [];
    for (const [index, raw] of rows.entries()) {
      const rowNumber = index + 2;
      const payload = parseRow(raw, definition);
      const missingValues = definition.required.filter((field) => raw[field] === undefined || raw[field] === '');
      if (missingValues.length) { errors.push({ row: rowNumber, message: `Missing ${missingValues.join(', ')}` }); continue; }
      if ((req.params.resource === 'packages') && (!Number.isInteger(payload.credits) || payload.credits < 0 || !Number.isFinite(payload.price) || payload.price < 0)) {
        errors.push({ row: rowNumber, message: 'Credits must be a non-negative whole number and price must be a non-negative number.' }); continue;
      }
      if (req.params.resource === 'users') {
        if (payload.role && !['user', 'admin'].includes(payload.role)) { errors.push({ row: rowNumber, message: 'Role must be user or admin.' }); continue; }
        if (payload.profession && !['advocate', 'lawyer', 'legal_researcher', 'law_student', 'law_firm', 'other'].includes(payload.profession)) { errors.push({ row: rowNumber, message: 'Invalid profession category.' }); continue; }
        if (payload.credits !== undefined && (!Number.isInteger(payload.credits) || payload.credits < 0)) { errors.push({ row: rowNumber, message: 'Credits must be a non-negative whole number.' }); continue; }
        if (payload.isActive !== undefined && !['true', 'false', '1', '0', 'yes', 'no', 'active', 'suspended'].includes(raw.isActive.toLowerCase())) { errors.push({ row: rowNumber, message: 'isActive must be true or false.' }); continue; }
      }
      if (req.params.resource === 'dictionary' && !LegalTerm.CATEGORIES.includes(payload.category)) {
        errors.push({ row: rowNumber, message: `Category must be one of: ${LegalTerm.CATEGORIES.join(', ')}.` }); continue;
      }
      if (req.params.resource === 'draft-templates' && Draft.DOCUMENT_TYPES.includes(payload.name)) {
        errors.push({ row: rowNumber, message: 'This name is reserved for a built-in template.' }); continue;
      }
      if (req.params.resource === 'cases' && payload.decisionDate && Number.isNaN(payload.decisionDate.getTime())) {
        errors.push({ row: rowNumber, message: 'Invalid decisionDate.' }); continue;
      }
      try {
        if (mode === 'insert') {
          await definition.Model.create(payload);
          inserted += 1;
          continue;
        }
        const filter = req.params.resource === 'cases'
          ? { createdBy: null, ...definition.identity(payload) }
          : definition.identity(payload);
        const existing = await definition.Model.findOne(filter).select('_id name').lean();
        if (existing) {
          if (req.params.resource === 'users' && String(existing._id) === String(req.user._id) && ((payload.role && payload.role !== 'admin') || payload.isActive === false)) {
            errors.push({ row: rowNumber, message: 'Bulk update cannot demote or suspend the current administrator.' });
            continue;
          }
          await definition.Model.updateOne(
            req.params.resource === 'cases' ? { _id: existing._id, createdBy: null } : { _id: existing._id },
            { $set: payload },
            { runValidators: true }
          );
          if (req.params.resource === 'packages' && payload.name && payload.name !== existing.name) {
            await User.updateMany({ subscriptionPackageId: existing._id }, { $set: { subscriptionPackageName: payload.name } });
          }
          updated += 1;
        } else if (mode === 'upsert') {
          await definition.Model.create(payload);
          inserted += 1;
        } else {
          errors.push({ row: rowNumber, message: 'No matching record found for update.' });
        }
      } catch (error) {
        errors.push({ row: rowNumber, message: error.code === 11000 ? 'A record with this unique key already exists.' : error.message });
      }
    }
    await AuditLog.create({ actor: req.user._id, actorName: req.user.fullName, action: `bulk.${mode}`, targetType: definition.type, details: `${inserted} inserted, ${updated} updated, ${errors.length} rows skipped` }).catch((error) => console.error('Bulk audit log error:', error.message));
    res.json({ success: errors.length === 0, inserted, updated, skipped: errors.length, errors: errors.slice(0, 50), message: `Imported ${inserted} new and updated ${updated} records; ${errors.length} rows skipped.` });
  } catch (error) {
    console.error('Admin bulk import error:', error);
    res.status(500).json({ success: false, message: 'Could not import this CSV.' });
  }
};

const bulkDelete = async (req, res) => {
  try {
    const definition = definitions[req.params.resource];
    if (!definition) return res.status(400).json({ success: false, message: 'Bulk delete is not available for this resource.' });
    const ids = [...new Set((Array.isArray(req.body.ids) ? req.body.ids : []).map(String))].filter((id) => /^[a-f\d]{24}$/i.test(id)).slice(0, 500);
    if (!ids.length) return res.status(400).json({ success: false, message: 'Select at least one valid record.' });
    if (req.params.resource === 'users') {
      if (ids.includes(String(req.user._id))) return res.status(400).json({ success: false, message: 'Remove your own administrator account from the selection before deleting users.' });
      const removedUsers = await Promise.all(ids.map((id) => deleteUserAccount(id)));
      const deleted = removedUsers.filter(Boolean);
      await AuditLog.create({ actor: req.user._id, actorName: req.user.fullName, action: 'bulk.users.deleted', targetType: 'User', details: `${deleted.length} accounts deleted` }).catch((error) => console.error('Bulk audit log error:', error.message));
      return res.json({ success: true, deleted: deleted.length });
    }
    if (req.params.resource === 'packages') {
      const linkedUsers = await User.countDocuments({ subscriptionPackageId: { $in: ids } });
      if (linkedUsers > 0) return res.status(409).json({ success: false, message: `${linkedUsers} user(s) are assigned to selected packages. Reassign their packages first.` });
    }
    const deleteFilter = { _id: { $in: ids } };
    if (req.params.resource === 'cases') deleteFilter.createdBy = null;
    const result = await definition.Model.deleteMany(deleteFilter);
    await AuditLog.create({ actor: req.user._id, actorName: req.user.fullName, action: 'bulk.deleted', targetType: definition.type, details: `${result.deletedCount} records deleted` }).catch((error) => console.error('Bulk audit log error:', error.message));
    res.json({ success: true, deleted: result.deletedCount });
  } catch (error) { res.status(500).json({ success: false, message: 'Could not delete selected records.' }); }
};

const bulkDeleteUsers = async (req, res) => {
  try {
    const ids = [...new Set((Array.isArray(req.body.ids) ? req.body.ids : []).map(String))].filter((id) => /^[a-f\d]{24}$/i.test(id)).slice(0, 500);
    if (!ids.length) return res.status(400).json({ success: false, message: 'Select at least one valid user.' });
    if (ids.includes(String(req.user._id))) return res.status(400).json({ success: false, message: 'Remove your own administrator account from the selection before deleting users.' });
    const removedUsers = await Promise.all(ids.map((id) => deleteUserAccount(id)));
    const deleted = removedUsers.filter(Boolean);
    await AuditLog.create({ actor: req.user._id, actorName: req.user.fullName, action: 'bulk.users.deleted', targetType: 'User', details: `${deleted.length} accounts deleted` }).catch((error) => console.error('Bulk audit log error:', error.message));
    res.json({ success: true, deleted: deleted.length });
  } catch (error) { res.status(500).json({ success: false, message: 'Could not delete selected users.' }); }
};

const bulkUpdateUsers = async (req, res) => {
  try {
    const ids = [...new Set((Array.isArray(req.body.ids) ? req.body.ids : []).map(String))].filter((id) => /^[a-f\d]{24}$/i.test(id)).slice(0, 500);
    const action = req.body.action;
    if (!ids.length) return res.status(400).json({ success: false, message: 'Select at least one valid user.' });
    if (!['suspend', 'activate', 'approve', 'reject'].includes(action)) return res.status(400).json({ success: false, message: 'Action must be suspend, activate, approve, or reject.' });
    if (action === 'suspend' && ids.includes(String(req.user._id))) return res.status(400).json({ success: false, message: 'Remove your own account from the selection before suspending.' });
    if (['approve', 'reject'].includes(action)) {
      const filter = { _id: { $in: ids } };
      filter._id.$ne = req.user._id;
      const result = await User.updateMany(filter, { $set: { approvalStatus: action === 'approve' ? 'approved' : 'rejected' } });
      await AuditLog.create({ actor: req.user._id, actorName: req.user.fullName, action: `bulk.users.${action}`, targetType: 'User', details: `${result.modifiedCount} accounts ${action}d` }).catch((error) => console.error('Bulk audit log error:', error.message));
      return res.json({ success: true, updated: result.modifiedCount });
    }
    const result = await User.updateMany({ _id: { $in: ids } }, { $set: { isActive: action === 'activate' } });
    await AuditLog.create({ actor: req.user._id, actorName: req.user.fullName, action: `bulk.users.${action}`, targetType: 'User', details: `${result.modifiedCount} accounts ${action}d` }).catch((error) => console.error('Bulk audit log error:', error.message));
    res.json({ success: true, updated: result.modifiedCount });
  } catch (error) { res.status(500).json({ success: false, message: 'Could not update selected users.' }); }
};

const bulkUpdatePackages = async (req, res) => {
  try {
    const ids = [...new Set((Array.isArray(req.body.ids) ? req.body.ids : []).map(String))].filter((id) => /^[a-f\d]{24}$/i.test(id)).slice(0, 500);
    const action = req.body.action;
    if (!ids.length) return res.status(400).json({ success: false, message: 'Select at least one valid package.' });
    if (!['activate', 'deactivate'].includes(action)) return res.status(400).json({ success: false, message: 'Action must be activate or deactivate.' });
    const result = await SubscriptionPackage.updateMany({ _id: { $in: ids } }, { $set: { isActive: action === 'activate' } });
    await AuditLog.create({ actor: req.user._id, actorName: req.user.fullName, action: `bulk.packages.${action}`, targetType: 'SubscriptionPackage', details: `${result.modifiedCount} packages ${action}d` }).catch((error) => console.error('Bulk audit log error:', error.message));
    res.json({ success: true, updated: result.modifiedCount });
  } catch (error) { res.status(500).json({ success: false, message: 'Could not update selected packages.' }); }
};

module.exports = { bulkImport, bulkDelete, bulkDeleteUsers, bulkUpdateUsers, bulkUpdatePackages };
