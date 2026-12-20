const express = require('express');
const fs = require('fs');
const path = require('path');
const multer = require('multer');
const { protect, isAdmin } = require('../middleware/authMiddleware');
const controller = require('../controllers/adminController');
const { getAdminDashboard } = controller;
const { getAdminStats } = require('../controllers/adminCaseController');
const bulkController = require('../controllers/adminBulkController');

const router = express.Router();
router.use(protect, isAdmin);

router.get('/stats', getAdminStats);
router.get('/dashboard', protect, isAdmin, getAdminDashboard);
router.post('/dashboard', protect, isAdmin, getAdminDashboard);
router.get('/users', controller.listUsers);
router.get('/pending-users', controller.listPendingUsers);
router.post('/approve/:userId', controller.approveUser);
router.post('/reject/:userId', controller.rejectUser);
router.post('/users/bulk-delete', bulkController.bulkDeleteUsers);
router.patch('/users/bulk-update', bulkController.bulkUpdateUsers);
router.post('/users/bulk-plan', controller.bulkAssignPlan);
router.post('/users/bulk-credits', controller.bulkAddCredits);
router.get('/users/:id', controller.getUser);
router.patch('/users/:id', controller.updateUser);
router.patch('/users/:id/role', controller.updateUser);
router.patch('/users/:id/active', controller.updateUserActive);
router.patch('/users/:id/plan', controller.assignUserPlan);
router.patch('/users/:id/credits', controller.adjustUserCredits);
router.post('/users/:id/approve', controller.approveUser);
router.post('/users/:id/reject', controller.rejectUser);
router.delete('/users/:id', controller.deleteUser);
router.get('/payments', controller.listPayments);

const paymentUploadsDir = path.join(__dirname, '..', 'uploads', 'payments');
fs.mkdirSync(paymentUploadsDir, { recursive: true });
const paymentScreenshotUpload = multer({
  storage: multer.diskStorage({
    destination: (req, file, cb) => cb(null, paymentUploadsDir),
    filename: (req, file, cb) => {
      const ext = path.extname(file.originalname || '').toLowerCase() || '.png';
      cb(null, `payment-${Date.now()}-${Math.round(Math.random() * 1e6)}${ext}`);
    },
  }),
  limits: { fileSize: 10 * 1024 * 1024, files: 1 },
  fileFilter: (req, file, cb) => {
    const ok = file.mimetype && file.mimetype.startsWith('image/');
    cb(ok ? null : new Error('Only image files are allowed for payment screenshots.'), ok);
  },
});
router.post('/payments/add', paymentScreenshotUpload.single('screenshot'), controller.addManualPayment);

const csvUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024, files: 1 },
  fileFilter: (req, file, callback) => callback(null, file.mimetype === 'text/csv' || file.originalname.toLowerCase().endsWith('.csv')),
});
router.post('/bulk/:resource', csvUpload.single('file'), bulkController.bulkImport);
router.post('/:resource/bulk-delete', bulkController.bulkDelete);

router.get('/cases', controller.listCases);
router.post('/cases', controller.saveCase);
router.patch('/cases/:id', controller.saveCase);
router.delete('/cases/:id', controller.deleteCase);

router.get('/statutes', controller.listStatutes);
router.post('/statutes', controller.saveStatute);
router.put('/statutes/:id', controller.saveStatute);
router.patch('/statutes/:id', controller.saveStatute);
router.delete('/statutes/:id', controller.deleteStatute);

router.get('/dictionary', controller.listDictionaryTerms);
router.post('/dictionary', controller.saveDictionaryTerm);
router.put('/dictionary/:id', controller.saveDictionaryTerm);
router.patch('/dictionary/:id', controller.saveDictionaryTerm);
router.delete('/dictionary/:id', controller.deleteDictionaryTerm);

router.get('/terms', controller.listDictionaryTerms);
router.post('/terms', controller.saveDictionaryTerm);
router.put('/terms/:id', controller.saveDictionaryTerm);
router.patch('/terms/:id', controller.saveDictionaryTerm);
router.delete('/terms/:id', controller.deleteDictionaryTerm);

router.get('/draft-templates', controller.listDraftTemplates);
router.post('/draft-templates', controller.saveDraftTemplate);
router.put('/draft-templates/:id', controller.saveDraftTemplate);
router.patch('/draft-templates/:id', controller.saveDraftTemplate);
router.delete('/draft-templates/:id', controller.deleteDraftTemplate);

router.get('/packages', controller.listPackages);
router.post('/packages', controller.savePackage);
router.patch('/packages/bulk-update', bulkController.bulkUpdatePackages);
router.put('/packages/:id', controller.savePackage);
router.patch('/packages/:id', controller.savePackage);
router.delete('/packages/:id', controller.deletePackage);

router.get('/audit-logs', controller.listAuditLogs);

module.exports = router;
