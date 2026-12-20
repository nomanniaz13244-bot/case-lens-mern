const express = require('express');
const router = express.Router();
const { protect } = require('../middleware/authMiddleware');
const {
  getPlans,
  getMySubscription,
  createCheckout,
  verifyPayment,
  cancelSubscription,
  getPaymentHistory,
} = require('../controllers/subscriptionController');

router.get('/plans', getPlans);
router.get('/my-subscription', protect, getMySubscription);
router.post('/create-checkout', protect, createCheckout);
router.post('/verify-payment', protect, verifyPayment);
router.post('/cancel', protect, cancelSubscription);
router.get('/history', protect, getPaymentHistory);

module.exports = router;
