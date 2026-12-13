const express = require('express');
const multer = require('multer');
const { protect, admin } = require('../middleware/authMiddleware');
const controller = require('../controllers/adminController');
const bulkController = require('../controllers/adminBulkController');

const router = express.Router();
router.use(protect, admin);

router.get('/dashboard', controller.dashboard);
router.get('/users', controller.listUsers);
router.post('/users/bulk-delete', bulkController.bulkDeleteUsers);
router.patch('/users/bulk-update', bulkController.bulkUpdateUsers);
router.get('/users/:id', controller.getUser);
router.patch('/users/:id', controller.updateUser);
router.delete('/users/:id', controller.deleteUser);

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
router.patch('/statutes/:id', controller.saveStatute);
router.delete('/statutes/:id', controller.deleteStatute);

router.get('/dictionary', controller.listDictionaryTerms);
router.post('/dictionary', controller.saveDictionaryTerm);
router.patch('/dictionary/:id', controller.saveDictionaryTerm);
router.delete('/dictionary/:id', controller.deleteDictionaryTerm);

router.get('/draft-templates', controller.listDraftTemplates);
router.post('/draft-templates', controller.saveDraftTemplate);
router.patch('/draft-templates/:id', controller.saveDraftTemplate);
router.delete('/draft-templates/:id', controller.deleteDraftTemplate);

router.get('/packages', controller.listPackages);
router.post('/packages', controller.savePackage);
router.patch('/packages/bulk-update', bulkController.bulkUpdatePackages);
router.patch('/packages/:id', controller.savePackage);
router.delete('/packages/:id', controller.deletePackage);

router.get('/audit-logs', controller.listAuditLogs);

module.exports = router;
