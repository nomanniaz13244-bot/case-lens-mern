const multer = require('multer');
const express = require('express');
const router = express.Router();
const { protect, admin } = require('../middleware/authMiddleware');

// Multer configuration for CSV bulk import (disk storage with uploads directory)
const csvUpload = multer({ dest: 'uploads/' });
const handleCsvUpload = csvUpload.single('file');

// Controller imports
const {
  uploadDocument,
  getAdminStats,
  getAllUsers,
  createCase,
  getCases,
  bulkImportCases,
  createCaseWithAIAnalysis,
  createWorkspaceCase,
  getUserCases,
  getMyCases,
  getCaseById,
  deleteUserCase,
  updateCaseStatus,
} = require('../controllers/adminCaseController');

// Multer configuration for workspace uploads (PDF, images, text) - memory storage
const workspaceUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 20 * 1024 * 1024, files: 1 },
  fileFilter: (req, file, callback) => {
    const allowed = [
      'application/pdf',
      'image/jpeg',
      'image/png',
      'image/webp',
      'text/plain',
    ];
    callback(
      allowed.includes(file.mimetype) ? null : new Error('Only PDF, image, or text files are allowed.'),
      allowed.includes(file.mimetype) ? true : false);
  },
});

// Multer configuration for AI analysis file uploads - memory storage
const analysisUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024, files: 1 },
  fileFilter: (req, file, callback) => {
    const allowed = [
      'application/pdf',
      'image/jpeg',
      'image/png',
      'text/plain',
    ];
    callback(
      allowed.includes(file.mimetype) ? null : new Error('Only PDF, PNG, JPG, or text files are allowed.'),
      allowed.includes(file.mimetype) ? true : false);
  },
});

// @desc    Upload a document (PDF, image, text)
// @route   POST /api/workspace/upload
// @access  Protected (login required)
router.post('/upload', protect, workspaceUpload.single('file'), uploadDocument);

// @desc    Get admin statistics
// @route   GET /api/admin/stats
// @access  Admin (protected + role check)
router.get('/stats', protect, admin, getAdminStats);

// @desc    Get all users
// @route   GET /api/admin/users
// @access  Admin (protected + role check)
router.get('/users', protect, admin, getAllUsers);

// Existing routes
router.get('/my-cases', protect, getUserCases);
router.post('/create-ai', protect, admin, analysisUpload.single('file'), createCaseWithAIAnalysis);
router.post('/bulk-import', protect, admin, handleCsvUpload, bulkImportCases);

router.route('/')
  .post(protect, admin, createCase)
  .get(protect, admin, getCases);

// @desc    Get a case by ID
// @route   GET /api/workspace/case/:caseId
// @access  Protected
router.get('/case/:caseId', protect, getCaseById);
router.patch('/case/:caseId/status', protect, updateCaseStatus);

module.exports = router;