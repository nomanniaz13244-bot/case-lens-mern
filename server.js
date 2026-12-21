const mongoose = require('mongoose');
const dotenv = require('dotenv');
dotenv.config({ path: require('path').resolve(__dirname, '.env') });

// ─── JWT Secret Validation ──────────────────────────────────────────────────
if (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32) {
  console.warn('WEAK JWT_SECRET: Please set a strong JWT_SECRET >= 32 characters in .env');
}

console.log('STRIPE_SECRET_KEY loaded:', !!process.env.STRIPE_SECRET_KEY, 'prefix:', process.env.STRIPE_SECRET_KEY?.substring(0, 7) || 'none');
const express = require('express');
const path = require('path');
const cors = require('cors');

// Route imports
const authRoutes = require('./routes/authRoutes');
const adminCaseRoutes = require('./routes/adminCaseRoutes');
const aiRoutes = require('./routes/aiRoutes');
const caseLawRoutes = require('./routes/caseLawRoutes');
const researchRoutes = require('./routes/researchRoutes');
const draftingRoutes = require('./routes/draftingRoutes');
const dictionaryRoutes = require('./routes/dictionaryRoutes');
const chatRoutes = require('./routes/chatRoutes');
const caseRoutes = require('./routes/caseRoutes');
const searchRoutes = require('./routes/searchRoutes');
const workspaceRoutes = require('./routes/workspaceRoutes');
const adminRoutes = require('./routes/adminRoutes');
const subscriptionRoutes = require('./routes/subscriptionRoutes');

// Rate Limiting
const rateLimit = require('express-rate-limit');

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 10,
  message: { success: false, message: 'Too many requests. Please try again later.' },
  standardHeaders: true,
  legacyHeaders: false,
});

const subscriptionLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 30,
  message: { success: false, message: 'Too many requests. Please try again later.' },
  standardHeaders: true,
  legacyHeaders: false,
});

// In-Memory Database Fallback
const createMemoryDB = () => {
  const users = [];
  const cases = [];

  const findUserByEmail = (email) => {
    return users.find((u) => u.email === email.toLowerCase().trim());
  };

  const hashPassword = async (password) => password;
  const comparePasswords = async (entered, stored) => entered === stored;

  return {
    users,
    cases,
    findUserByEmail,
    hashPassword,
    comparePasswords,
    model: (name, schema) => {
      return {
        find: () => users,
        findById: (id) => users.find((u) => u._id === id),
        create: (data) => {
          const newUser = { _id: Date.now().toString(), ...data, password: hashPassword(data.password) };
          users.push(newUser);
          return newUser;
        },
        findOne: findUserByEmail,
        countDocuments: () => users.length,
        deleteMany: () => { users = []; cases = []; }
      };
    },
  };
};

// Load environment variables from .env file
// dotenv.config() already called above

// Announce AI Provider
console.log(`dY- AI Provider set to: ${String(process.env.AI_PROVIDER || 'gemini').trim().toLowerCase()}`);

// Connect to MongoDB or Fallback to In-Memory
let dbConnected = false;
let memoryDB = null;

const connectDB = async () => {
  mongoose.set('strictQuery', true);

  const uri = process.env.MONGO_URI;
  if (!uri) {
    console.warn('MONGO_URI not provided, using in-memory database');
    memoryDB = createMemoryDB();
    dbConnected = false;
    global.dbConnected = dbConnected;
    global.memoryDB = memoryDB;
    return;
  }

  try {
    console.log('o Connecting to MongoDB Atlas...');
    await mongoose.connect(uri, {
      serverSelectionTimeoutMS: 10000,
    });
    console.log('\x1b[32m. MongoDB Atlas Connected successfully!\x1b[0m');
    dbConnected = true;
    global.dbConnected = dbConnected;
    mongoose.connection.collection('legalcases').dropIndex('citation_1').catch(() => {});
    if (memoryDB) {
      memoryDB.users = [];
      memoryDB.cases = [];
    }
    memoryDB = null;
    global.memoryDB = memoryDB;
  } catch (error) {
    console.error(
      '\x1b[31mO Atlas Connection Failed. Falling back to in-memory database.\x1b[0m'
    );
    console.error(`   Details: ${error.message}`);
    memoryDB = createMemoryDB();
    dbConnected = false;
    global.dbConnected = dbConnected;
    global.memoryDB = memoryDB;
  }
};

const stopDB = async () => {
  try {
    await mongoose.connection.close();
  } catch (_) {}
  if (memoryDB) {
    memoryDB.users = [];
    memoryDB.cases = [];
  }
  console.log('In-memory database cleared.');
};

const { seedDictionary } = require('./scripts/seedDictionary');
const { seedDefaultPackages } = require('./controllers/subscriptionController');

// Express App
const app = express();

// ✅ CORS configuration - BEFORE all routes
// Hardcoded Vercel frontend + localhost dev origins.
// On Railway, process.env.CLIENT_URL may not be loaded correctly,
// so the Vercel origin is always included as fallback.
app.use(cors({
  origin: [
    'https://case-lens-mern.vercel.app',
    'http://localhost:3000',
    'http://localhost:5173'
  ],
  credentials: true,
  methods: ['GET','POST','PUT','PATCH','DELETE','OPTIONS'],
  allowedHeaders: ['Content-Type','Authorization']
}));

// ✅ OPTIONS preflight is handled automatically by cors() middleware in Express 5
// No need for explicit app.options('*') — bare wildcards crash Express 5.
// OPTIONS preflight requests are routed to the cors middleware by path-to-regexp v8.

// ✅ JSON body parser - registered BEFORE routes so auth (/api/auth/register, /api/auth/login)
// can parse JSON request bodies properly
app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ extended: true, limit: '50mb' }));
app.use('/uploads', express.static(path.join(__dirname, 'uploads')));

// ✅ Lazy DB connection guard — only connects on first request
// In Vercel serverless, connectDB() is called on demand, not at startup.
// This prevents cold start failures if MongoDB is temporarily unavailable.
let isConnected = false;
app.use(async (req, res, next) => {
  if (!isConnected) {
    try {
      await connectDB();
      isConnected = true;
    } catch (err) {
      console.error('Lazy connectDB error:', err.message);
      // Continue anyway — routes will get 500 if DB is truly unavailable
    }
  }
  next();
});

// ❌ REMOVED: Inject memory DB into request for routes that need it
// DB connection is now handled lazily above. The memory DB fallback is only used
// if MONGO_URI is not set in the environment.

// ─── Routes ────────────────────────────────────────────────────────────────
// Health-check / root route
app.get('/', (req, res) => {
  res.json({ success: true, message: 'Case Lens AI API Running' });
});

app.get('/health', (req, res) => {
  res.json({ success: true, status: 'ok', db: dbConnected ? 'atlas' : 'memory' });
});

// Auth (rate limited)
app.use('/api/auth', authLimiter, authRoutes);

// Subscription & Credits
app.use('/api/subscription', subscriptionRoutes);

// Admin Module
app.use('/api/admin', adminRoutes);

// Legal Search
app.use('/api/search', searchRoutes);

// Dev-only seed route
app.get('/api/seed', (req, res) => {
  if (dbConnected) {
    return res.json({ success: true, message: 'MongoDB seeding not implemented in fallback mode' });
  }
  // In-memory seeding with sample cases
  const sampleCases = [
    {
      caseTitle: 'Roe v. Wade',
      citation: '410 U.S. 113 (1973)',
      courtName: 'United States Supreme Court',
      summary: 'Landmark decision establishing constitutional protection for the liberty to choose to have an abortion.',
      keywords: ['abortion', 'privacy', 'constitutional', 'fourteenth amendment'],
    },
    {
      caseTitle: 'Brown v. Board of Education',
      citation: '347 U.S. 483 (1954)',
      courtName: 'United States Supreme Court',
      summary: 'Unanimous decision declaring racial segregation in public schools unconstitutional, overruling Plessy v. Ferguson.',
      keywords: ['segregation', 'education', 'civil rights', 'equal protection'],
    },
    {
      caseTitle: 'Miranda v. Arizona',
      citation: '384 U.S. 436 (1966)',
      courtName: 'United States Supreme Court',
      summary: 'Decision requiring that suspects be informed of their rights before police interrogation, giving rise to the Miranda warning.',
      keywords: ['criminal law', 'fifth amendment', 'police', 'self-incrimination', 'rights'],
    },
  ];
  sampleCases.forEach((c) => {
    c._id = Date.now().toString();
    if (memoryDB && memoryDB.cases) {
      memoryDB.cases.push(c);
    }
  });
  return res.json({ success: true, message: 'No. 3 sample cases imported into in-memory DB', count: sampleCases.length });
});

// Admin Case Management Routes
app.use('/api/admin/cases', adminCaseRoutes);

// AI Legal Chat Module
app.use('/api/ai', aiRoutes);
// Chat-history sessions (legal AI assistant sidebar)
app.use('/api/chat', chatRoutes);
app.use('/api/workspace', workspaceRoutes);
app.use('/api/workspace', adminCaseRoutes);
app.use('/api/research', researchRoutes);
app.use('/api/case-laws', caseLawRoutes);
app.use('/api/cases', caseRoutes); // User cases
// Legal Drafting Module
app.use('/api/drafting', draftingRoutes);
// Legal Dictionary Module
app.use('/api/dictionary', dictionaryRoutes);

// ⬇️⬇️⬇️⬇️⬇️⬇️⬇️⬇️⬇️⬇️⬇️⬇️⬇️⬇️⬇️⬇️⬇️
// ⬇️         PORT & LISTEN        ⬇️⬇️⬇️⬇️⬇️⬇️⬇️⬇️⬇️⬇️⬇️⬇️⬇️
// ⬇️⬇️⬇️⬇️⬇️⬇️⬇️⬇️⬇️⬇️⬇️⬇️⬇️⬇️⬇️⬇️⬇️

const PORT = process.env.PORT || 5000;

if (require.main === module) {
  const server = app.listen(PORT, '0.0.0.0', () => console.log(`Server running on port ${PORT}`));

  // Graceful shutdown
  const _stopDB = stopDB;
  process.on('SIGINT', async () => {
    console.log('\nShutting down...');
    await _stopDB();
    server.close(() => process.exit(0));
  });
  process.on('SIGTERM', async () => {
    await _stopDB();
    server.close(() => process.exit(0));
  });
  process.on('unhandledRejection', (reason) => {
    console.error('Unhandled promise rejection (server kept alive):', reason);
  });
}

// ⬆️⬆️⬆️⬆️⬆️⬆️⬆️⬆️⬆️⬆️⬆️⬆️⬆️⬆️⬆️⬆️
// ⬆️         Export app for Vercel serverless         ⬆️⬆️⬆️⬆️⬆️⬆️⬆️⬆️⬆️⬆️⬆️⬆️⬆️⬆️⬆️⬆️

// Export the Express app for Vercel serverless Function
// Vercel will detect this and route all /api/* requests to this module.
module.exports = app;