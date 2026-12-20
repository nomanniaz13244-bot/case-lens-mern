const mongoose = require('mongoose');

/**
 * Deduct credits from a user's account.
 * @param {string} userId - The user's MongoDB ID
 * @param {number} amount - The number of credits to deduct (can be negative for unlimited plans)
 * @returns {object} - Result object with success status and updated credits
 */
async function deductCredits(userId, amount) {
  if (amount <= 0) return { success: true, newCredits: -1, message: 'No credits deducted' };
  if (mongoose.connection.readyState !== 1) {
    return { success: true, newCredits: 25, message: 'In-memory mode' };
  }

  const User = mongoose.model('User');
  const user = await User.findById(userId);

  if (!user) return { success: false, newCredits: 0, message: 'User not found' };

  // Unlimited plan (credits === -1, >= 999999, or Firm)
  if (user.credits === -1 || (user.credits ?? 0) >= 999999 || user.plan === 'Firm') {
    return { success: true, newCredits: user.credits ?? 999999, unlimited: true, message: 'Unlimited plan - no credits deducted' };
  }

  if ((user.credits ?? 0) < amount) {
    return { success: false, newCredits: user.credits ?? 0, message: 'Insufficient credits. Please subscribe.' };
  }

  user.credits -= amount;
  user.creditsUsed = (user.creditsUsed || 0) + amount;
  await user.save();

  console.log('Deducted', amount, 'from', userId, 'remaining:', user.credits);
  return { success: true, newCredits: user.credits, message: 'Credits deducted successfully' };
}

async function checkCredits(userId, amount) {
  if (amount <= 0) return { success: true, credits: -1 };
  if (mongoose.connection.readyState !== 1) return { success: true, credits: 25 };

  const User = mongoose.model('User');
  const user = await User.findById(userId).select('credits plan');
  if (!user) return { success: false, credits: 0, message: 'User not found' };

  if (user.credits === -1 || (user.credits ?? 0) >= 999999 || user.plan === 'Firm') {
    return { success: true, credits: user.credits ?? 999999, unlimited: true };
  }

  if ((user.credits ?? 0) < amount) {
    return {
      success: false,
      credits: user.credits ?? 0,
      message: 'Insufficient credits. Please subscribe to continue.',
    };
  }

  return { success: true, credits: user.credits };
}

module.exports = { checkCredits, deductCredits };