const path = require('path');
const dotenv = require('dotenv');
dotenv.config({ path: path.join(__dirname, '..', '.env') });

const mongoose = require('mongoose');
const SubscriptionPackage = require('../models/SubscriptionPackage');

const PACKAGES = [
  {
    name: 'Freemium',
    category: 'general',
    price: 0,
    credits: 25,
    currency: 'PKR',
    billingPeriod: 'one-time',
    durationDays: 0,
    description: 'Welcome bonus — explore AI features',
    features: [
      'Welcome bonus — explore AI features',
      '25 one-time AI credits at registration',
      'Legal dictionary & statute lookup',
      'Basic AI case chat & summaries',
    ],
    isActive: true,
  },
  {
    name: 'Starter',
    category: 'lawyer',
    price: 1000,
    credits: 150,
    currency: 'PKR',
    billingPeriod: 'month',
    durationDays: 30,
    description: 'For independent lawyers — light usage',
    features: [
      'For independent lawyers — light usage',
      '150 AI credits for 30 days',
      'Case analysis & legal research',
      'AI legal drafting',
    ],
    isActive: true,
  },
  {
    name: 'Professional',
    category: 'advocate',
    price: 2500,
    credits: 500,
    currency: 'PKR',
    billingPeriod: 'month',
    durationDays: 30,
    description: 'For active lawyers — moderate usage',
    features: [
      'For active lawyers — moderate usage',
      '500 AI credits for 30 days',
      'Full AI case analysis & drafting',
      'Precedent extraction & priority AI',
    ],
    isActive: true,
  },
  {
    name: 'Law Firm',
    category: 'law_firm',
    price: 4000,
    credits: 1000,
    currency: 'PKR',
    billingPeriod: 'month',
    durationDays: 30,
    description: 'For law firms — heavy usage',
    features: [
      'For law firms — heavy usage',
      '1,000 AI credits for 30 days',
      'All Professional features included',
      'High-volume research & drafting',
    ],
    isActive: true,
  },
];

const seedPackages = async () => {
  // Delete ALL existing packages first, then insert only the 4 desired plans
  await SubscriptionPackage.deleteMany({});
  for (const pkg of PACKAGES) {
    await SubscriptionPackage.updateOne(
      { name: pkg.name },
      { $set: pkg },
      { upsert: true }
    );
  }
  return SubscriptionPackage.find({ name: { $in: PACKAGES.map((p) => p.name) } })
    .sort({ price: 1 })
    .lean();
};

if (require.main === module) {
  (async () => {
    try {
      if (!process.env.MONGO_URI) {
        throw new Error('MONGO_URI is not set in .env');
      }
      await mongoose.connect(process.env.MONGO_URI, { serverSelectionTimeoutMS: 10000 });
      const docs = await seedPackages();
      console.log(`Seeded ${docs.length} SubscriptionPackages:`);
      docs.forEach((d) => {
        console.log(`- ${d.name}: price=${d.price} ${d.currency}, credits=${d.credits}, durationDays=${d.durationDays}`);
      });
      await mongoose.connection.close();
      process.exit(0);
    } catch (error) {
      console.error('Seed packages error:', error.message);
      process.exit(1);
    }
  })();
}

module.exports = { PACKAGES, seedPackages };
