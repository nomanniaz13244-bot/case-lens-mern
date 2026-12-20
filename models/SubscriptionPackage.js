const mongoose = require('mongoose');

const subscriptionPackageSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true, unique: true },
  category: { type: String, enum: ['general', 'advocate', 'lawyer', 'legal_researcher', 'law_student', 'law_firm', 'other'], default: 'general', index: true },
  credits: { type: Number, required: true, min: -1, validate: { validator: Number.isInteger, message: 'Package credits must be a whole number (or -1 for unlimited).' } },
  price: { type: Number, required: true, min: 0, default: 0 },
  currency: { type: String, default: 'PKR', uppercase: true, trim: true },
  billingPeriod: { type: String, default: 'month', enum: ['month', 'year', 'one-time'] },
  durationDays: { type: Number, default: 30, min: 0 },
  features: { type: [String], default: [] },
  description: { type: String, default: '', trim: true },
  isActive: { type: Boolean, default: true },
}, { timestamps: true });

module.exports = mongoose.model('SubscriptionPackage', subscriptionPackageSchema);
