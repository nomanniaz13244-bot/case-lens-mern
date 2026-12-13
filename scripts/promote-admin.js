require('dotenv').config();
const mongoose = require('mongoose');
const User = require('../models/User');

const email = String(process.argv[2] || '').trim().toLowerCase();
if (!email) {
  console.error('Usage: node scripts/promote-admin.js user@example.com');
  process.exit(1);
}

(async () => {
  try {
    if (!process.env.MONGO_URI) throw new Error('MONGO_URI is missing from .env');
    await mongoose.connect(process.env.MONGO_URI);
    const user = await User.findOneAndUpdate({ email }, { $set: { role: 'admin', isActive: true, approvalStatus: 'approved' } }, { new: true }).select('fullName email role');
    if (!user) throw new Error(`No account found for ${email}. Register that email first, then run this command again.`);
    console.log(`Administrator access enabled for ${user.fullName} (${user.email}).`);
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  } finally {
    await mongoose.disconnect();
  }
})();
