const assert = require('node:assert/strict');
const mongoose = require('mongoose');
const { MongoMemoryServer } = require('mongodb-memory-server');
const User = require('../models/User');
const SubscriptionPackage = require('../models/SubscriptionPackage');
const { updateUser, getUser, listUsers, listPackages } = require('../controllers/adminController');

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
    const admin = await User.create({ fullName: 'Test Admin', email: 'admin-package-test@example.com', password: 'test-password', role: 'admin' });
    const user = await User.create({ fullName: 'Package Test User', email: 'package-user@example.com', password: 'test-password', profession: 'lawyer', credits: 25 });
    const plan = await SubscriptionPackage.create({ name: 'Package Mechanism Test', category: 'lawyer', credits: 15, price: 1450, currency: 'PKR', billingPeriod: 'month' });
    const endsAt = new Date(Date.now() + 10 * 86400000);

    const assigned = await invoke(updateUser, {
      params: { id: String(user._id) },
      user: admin,
      body: { subscriptionPackageId: String(plan._id), subscriptionStatus: 'active', subscriptionStartedAt: new Date().toISOString(), subscriptionEndsAt: endsAt.toISOString() },
    });
    assert.equal(assigned.statusCode, 200, 'new package assignment succeeds');
    assert.equal(assigned.body.data.credits, 15, 'new package allowance replaces the free 25 credits');
    assert.equal(assigned.body.data.packageCreditsGranted, 15, 'package allowance is recorded');

    await User.updateOne({ _id: user._id }, { $set: { credits: 25, packageCreditsGranted: 0, packageCreditsInitialized: false } });
    await SubscriptionPackage.updateOne({ _id: plan._id }, { $set: { credits: 15 } });
    const migratedList = await invoke(listUsers, { query: { q: 'package-user@example.com', profession: 'lawyer', limit: '100' } });
    assert.equal(migratedList.body.data[0].credits, 15, 'legacy active assignment is reconciled when the admin user list loads');
    const reapplied = await invoke(updateUser, {
      params: { id: String(user._id) },
      user: admin,
      body: { subscriptionPackageId: String(plan._id), subscriptionStatus: 'active', subscriptionEndsAt: endsAt.toISOString() },
    });
    assert.equal(reapplied.body.data.credits, 15, 'legacy same-package assignment without a recorded grant reapplies allowance');

    await User.updateOne({ _id: user._id }, { $set: { credits: 4, creditsUsed: 11, packageCreditsGranted: 15 } });
    const preserved = await invoke(updateUser, {
      params: { id: String(user._id) },
      user: admin,
      body: { subscriptionPackageId: String(plan._id), subscriptionStatus: 'active', subscriptionEndsAt: endsAt.toISOString() },
    });
    assert.equal(preserved.body.data.credits, 4, 'saving the same unchanged package does not reset a partially used balance');

    const userSearch = await invoke(listUsers, { query: { q: 'package-user@example.com', profession: 'lawyer', limit: '100' } });
    assert.equal(userSearch.body.data.length, 1, 'user search by email and profession returns the user');
    assert.equal(userSearch.body.data[0].subscriptionPackageId.name, plan.name, 'user search includes populated package details');
    const packageSearch = await invoke(listPackages, { query: { q: '1450', category: 'lawyer' } });
    assert.equal(packageSearch.body.data.length, 1, 'package search by exact price and category returns the package');
    const profile = await invoke(getUser, { params: { id: String(user._id) } });
    assert.equal(profile.body.data.subscriptionPackageId.price, 1450, 'profile includes full current package details');
    assert.equal(new Date(profile.body.data.subscriptionEndsAt).getTime(), endsAt.getTime(), 'profile preserves the expiry date');

    console.log('PASS: package assignment, allowance refresh, balance preservation, user/package search, package details, and expiry');
  } finally {
    await mongoose.disconnect();
    await mongo.stop();
  }
};

run().catch((error) => {
  console.error('FAIL: package mechanism check', error);
  process.exitCode = 1;
});
