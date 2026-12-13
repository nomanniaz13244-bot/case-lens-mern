require('dotenv').config();
const express = require('express');
const cors = require('cors');

const connectDB = require('./config/db');
const searchRoutes = require('./routes/searchRoutes');
const { seedCases } = require('./controllers/searchController');
const adminCaseRoutes = require('./routes/adminCaseRoutes');
const authRoutes = require('./routes/authRoutes');
const adminRoutes = require('./routes/adminRoutes');
const aiRoutes = require('./routes/aiRoutes');
const chatRoutes = require('./routes/chatRoutes');
const workspaceRoutes = require('./routes/workspaceRoutes');
const researchRoutes = require('./routes/researchRoutes');
const caseLawRoutes = require('./routes/caseLawRoutes');
const caseRoutes = require('./routes/caseRoutes');
const draftingRoutes = require('./routes/draftingRoutes');
const dictionaryRoutes = require('./routes/dictionaryRoutes');
const { seedDictionary } = require('./scripts/seedDictionary');

// Load environment variables from .env file

console.log(`🤖 AI Provider set to: ${String(process.env.AI_PROVIDER || 'gemini').trim().toLowerCase()}`);

// Connect to MongoDB and make sure the Legal Dictionary is populated.
connectDB()
  .then(() => seedDictionary({ onlyIfEmpty: true }))
  .then((result) => {
    if (result?.seeded) {
      console.log(`📚 Legal Dictionary auto-seeded with ${result.seeded} terms.`);
    }
  })
  .catch((error) => {
    console.error(`⚠️ Legal Dictionary auto-seed skipped: ${error.message}`);
  });

const app = express();

// ─── Middleware ────────────────────────────────────────────────────────────────
app.use(cors());
app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ extended: true, limit: '50mb' }));

// ─── Routes ───────────────────────────────────────────────────────────────────

// Health-check / root route
app.get('/', (req, res) => {
  res.json({ success: true, message: 'Case Lens AI API Running' });
});

// Authentication Module
app.use('/api/auth', authRoutes);
app.use('/api/admin', adminRoutes);

// Legal Search Module
app.use('/api/search', searchRoutes);

// Dev-only: seed sample legal cases → GET /api/seed
app.get('/api/seed', seedCases);

// Admin Case Management Routes
app.use('/api/admin/cases', adminCaseRoutes);

// AI Legal Chat Module
app.use('/api/ai', aiRoutes);
// Chat-history sessions (legal AI assistant sidebar)
app.use('/api/chat', chatRoutes);
app.use('/api/workspace', workspaceRoutes);
app.use('/api/research', researchRoutes);
app.use('/api/case-laws', caseLawRoutes);
app.use('/api/cases', caseRoutes);
// Legal Drafting Module
app.use('/api/drafting', draftingRoutes);
// Legal Dictionary Module
app.use('/api/dictionary', dictionaryRoutes);
// Compatibility mount: admin create-ai also resolves under /api/workspace/create-ai.
app.use('/api/workspace', adminCaseRoutes);

// ─── 404 Handler ──────────────────────────────────────────────────────────────
app.use((req, res) => {
  res.status(404).json({ success: false, message: `Route ${req.originalUrl} not found` });
});

// ─── Start Server ─────────────────────────────────────────────────────────────
const PORT = process.env.PORT || 5000;

const server = app.listen(PORT, () => {
  console.log(`🚀 Server running on port ${PORT}`);
});

// Graceful shutdown: stop the in-memory MongoDB when the app is terminated.
const stopDB = require('./config/db').stopDB;
process.on('SIGINT', async () => {
  console.log('\n👋 Shutting down...');
  await stopDB();
  server.close(() => process.exit(0));
});
process.on('SIGTERM', async () => {
  await stopDB();
  server.close(() => process.exit(0));
});
process.on('unhandledRejection', async (reason) => {
  console.error('⚠️ Unhandled promise rejection (server kept alive):', reason);
});

