const assert = require('node:assert/strict');
const mongoose = require('mongoose');
const { MongoMemoryServer } = require('mongodb-memory-server');
const User = require('../models/User');
const LegalCase = require('../models/LegalCase');
const Statute = require('../models/Statute');
const LegalTerm = require('../models/LegalTerm');
const DraftTemplate = require('../models/DraftTemplate');
const SubscriptionPackage = require('../models/SubscriptionPackage');
const {
  dashboard, listUsers, updateUser, deleteUser, listCases, saveCase, deleteCase,
  listStatutes, saveStatute, deleteStatute, listDictionaryTerms,
  saveDictionaryTerm, deleteDictionaryTerm, listDraftTemplates,
  saveDraftTemplate, deleteDraftTemplate, listPackages, savePackage,
  deletePackage, listAuditLogs,
} = require('../controllers/adminController');
const { bulkImport, bulkDelete, bulkDeleteUsers, bulkUpdateUsers, bulkUpdatePackages } = require('../controllers/adminBulkController');

const invoke = async (handler, req) => {
  const res = {
    statusCode: 200,
    status(code) { this.statusCode = code; return this; },
    json(body) { this.body = body; return this; },
  };
  await handler(req, res);
  return res;
};

const run = async () => {
  const mongo = await MongoMemoryServer.create();
  try {
    await mongoose.connect(mongo.getUri());
    const admin = await User.create({ fullName: 'Panel Admin', email: 'panel-admin@example.com', password: 'test-password', role: 'admin' });
    const user = await User.create({ fullName: 'Panel User', email: 'panel-user@example.com', password: 'test-password', credits: 25 });

    const selfSuspend = await invoke(updateUser, { params: { id: String(admin._id) }, user: admin, body: { isActive: 'false' } });
    assert.equal(selfSuspend.statusCode, 400, 'admin cannot suspend their own account using string false');

    const approval = await invoke(bulkUpdateUsers, { body: { ids: [String(user._id)], action: 'approve' }, user: admin });
    assert.equal(approval.body.updated, 1, 'bulk user approval updates the selected user');
    const users = await invoke(listUsers, { query: { q: 'panel-user@example.com', approvalStatus: 'approved', limit: '10' } });
    assert.equal(users.body.data.length, 1, 'user search and approval filter work');
    const usersByName = await invoke(listUsers, { query: { q: 'Panel User', limit: '10' } });
    assert.equal(usersByName.body.data.length, 1, 'package user search matches a user full name');
    assert.equal((await invoke(deleteUser, { params: { id: String(admin._id) }, user: admin })).statusCode, 400, 'admin cannot delete their own account');
    const disposableUser = await User.create({ fullName: 'Disposable User', email: 'disposable@example.com', password: 'test-password' });
    assert.equal((await invoke(deleteUser, { params: { id: String(disposableUser._id) }, user: admin })).statusCode, 200, 'admin can delete a user account');
    assert.equal(await User.exists({ _id: disposableUser._id }), null, 'deleted user account is removed');
    const bulkDisposable = await User.create({ fullName: 'Bulk Disposable', email: 'bulk-disposable@example.com', password: 'test-password' });
    const deletedUsers = await invoke(bulkDeleteUsers, { body: { ids: [String(bulkDisposable._id)] }, user: admin });
    assert.equal(deletedUsers.body.deleted, 1, 'bulk user deletion works');
    assert.equal((await invoke(bulkDeleteUsers, { body: { ids: [String(admin._id)] }, user: admin })).statusCode, 400, 'bulk delete cannot remove the signed-in admin');

    const publicCase = await LegalCase.create({ caseTitle: 'Admin Public Panel Test', courtName: 'Test Court', summary: 'Public case for admin view.', createdBy: null });
    await LegalCase.create({ caseTitle: 'Admin Private Panel Test', courtName: 'Private Court', summary: 'Private owner case.', createdBy: user._id });
    const cases = await invoke(listCases, { query: { q: 'Admin Public Panel Test' } });
    assert.equal(cases.body.data.length, 1, 'admin case search excludes users’ private cases');
    assert.equal(String(cases.body.data[0]._id), String(publicCase._id), 'only the public corpus case is shown');
    const createdCase = await invoke(saveCase, { params: {}, user: admin, body: { caseTitle: 'Admin Create Case', courtName: 'Test Court', summary: 'Created via admin.' } });
    assert.equal(createdCase.statusCode, 201, 'admin can create a public case');
    const deletedCase = await invoke(deleteCase, { params: { id: String(createdCase.body.data._id) }, user: admin });
    assert.equal(deletedCase.statusCode, 200, 'admin can delete a public case');
    const privateDelete = await invoke(deleteCase, { params: { id: String((await LegalCase.findOne({ createdBy: user._id }))._id) }, user: admin });
    assert.equal(privateDelete.statusCode, 404, 'admin cannot delete a private user case');

    const statute = await invoke(saveStatute, { params: {}, user: admin, body: { actName: 'Panel Test Act', sectionNumber: '15', sectionText: 'Test section.' } });
    assert.equal(statute.statusCode, 201, 'admin can add a legal law');
    const statutes = await invoke(listStatutes, { query: { q: 'Panel Test Act', page: '1', limit: '1' } });
    assert.equal(statutes.body.data.length, 1, 'legal law search works');
    assert.equal(statutes.body.pagination.total, 1, 'legal law pagination count works');
    assert.equal((await invoke(deleteStatute, { params: { id: String(statute.body.data._id) }, user: admin })).statusCode, 200, 'admin can delete a legal law');

    const term = await invoke(saveDictionaryTerm, { params: {}, user: admin, body: { term: 'Panel Test Term', category: 'General', englishDefinition: 'A test definition.', urduExplanation: 'ٹیسٹ' } });
    assert.equal(term.statusCode, 201, 'admin can add a dictionary term');
    assert.equal((await invoke(listDictionaryTerms, { query: { q: 'Panel Test Term', page: '1', limit: '1' } })).body.data.length, 1, 'dictionary search works');
    assert.equal((await invoke(deleteDictionaryTerm, { params: { id: String(term.body.data._id) }, user: admin })).statusCode, 200, 'admin can delete a dictionary term');

    const template = await invoke(saveDraftTemplate, { params: {}, user: admin, body: { name: 'Panel Test Template', scaffold: 'Test scaffold.' } });
    assert.equal(template.statusCode, 201, 'admin can add a draft template');
    const templates = await invoke(listDraftTemplates, { query: { q: 'Panel Test Template', page: '1', limit: '1' } });
    assert.equal(templates.body.data.length, 1, 'draft template search works');
    assert.equal(templates.body.pagination.total, 1, 'draft template pagination count works');
    assert.equal((await invoke(deleteDraftTemplate, { params: { id: String(template.body.data._id) }, user: admin })).statusCode, 200, 'admin can delete a draft template');

    const plan = await invoke(savePackage, { params: {}, user: admin, body: { name: 'Panel Test Package', category: 'lawyer', credits: 15, price: 1500, currency: 'PKR', billingPeriod: 'month' } });
    assert.equal(plan.statusCode, 201, 'admin can add a package');
    assert.equal((await invoke(savePackage, { params: { id: String(plan.body.data._id) }, user: admin, body: { credits: 15.5 } })).statusCode, 400, 'package credits must be whole numbers');
    const inactivePlan = await SubscriptionPackage.create({ name: 'Inactive Panel Package', credits: 10, price: 100, isActive: false });
    const inactiveAssign = await invoke(updateUser, { params: { id: String(user._id) }, user: admin, body: { subscriptionPackageId: String(inactivePlan._id), subscriptionStatus: 'active' } });
    assert.equal(inactiveAssign.statusCode, 400, 'inactive package cannot be assigned to a new user');
    await SubscriptionPackage.deleteOne({ _id: inactivePlan._id });
    const priceSearch = await invoke(listPackages, { query: { q: '1500', category: 'lawyer' } });
    assert.equal(priceSearch.body.data.length, 1, 'package price and category search work');
    await User.updateOne({ _id: user._id }, { $set: { subscriptionPackageId: plan.body.data._id } });
    const protectedPackageDelete = await invoke(deletePackage, { params: { id: String(plan.body.data._id) }, user: admin });
    assert.equal(protectedPackageDelete.statusCode, 409, 'assigned package cannot be deleted');
    await User.updateOne({ _id: user._id }, { $set: { subscriptionPackageId: null } });
    assert.equal((await invoke(bulkUpdatePackages, { body: { ids: [String(plan.body.data._id)], action: 'deactivate' }, user: admin })).body.updated, 1, 'bulk package status action works');
    assert.equal((await invoke(deletePackage, { params: { id: String(plan.body.data._id) }, user: admin })).statusCode, 200, 'unassigned package can be deleted');

    const csv = Buffer.from('name,category,credits,price,currency,billingPeriod\nBulk Panel Package,general,30,3000,PKR,month\n');
    const imported = await invoke(bulkImport, { params: { resource: 'packages' }, query: { mode: 'insert' }, file: { buffer: csv }, user: admin });
    assert.equal(imported.statusCode, 200, 'package CSV import endpoint succeeds');
    assert.equal(imported.body.inserted, 1, 'package CSV import inserts a row');
    const importedPackage = await SubscriptionPackage.findOne({ name: 'Bulk Panel Package' });
    const bulkDeleteResult = await invoke(bulkDelete, { params: { resource: 'packages' }, body: { ids: [String(importedPackage._id)] }, user: admin });
    assert.equal(bulkDeleteResult.body.deleted, 1, 'bulk package deletion works for unassigned packages');

    assert.equal((await invoke(dashboard, { user: admin })).statusCode, 200, 'admin overview loads');
    assert.equal((await invoke(listAuditLogs, { query: { page: '1', limit: '20' } })).statusCode, 200, 'audit log loads');
    console.log('PASS: admin controls, CRUD, search, pagination, CSV, bulk actions, case privacy, and self-protection');
  } finally {
    await mongoose.disconnect();
    await mongo.stop();
  }
};

run().catch((error) => {
  console.error('FAIL: admin panel checks', error);
  process.exitCode = 1;
});
