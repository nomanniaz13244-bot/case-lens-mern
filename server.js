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

// ─── Rate Limiting ─────────────────────────────────────────────────────────
const rateLimit = require('express-rate-limit');

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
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

// ─── In-Memory Database Fallback ──────────────────────────────────────────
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

console.log(`dY- AI Provider set to: ${String(process.env.AI_PROVIDER || 'gemini').trim().toLowerCase()}`);

// ─── Connect to MongoDB or Fallback to In-Memory ────────────────────────────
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
    console.error('\x1b[31mO Atlas Connection Failed. Falling back to in-memory database.\x1b[0m');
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

// ─── Express App ───────────────────────────────────────────────────────────
const app = express();

// ─── CORS Configuration ────────────────────────────────────────────────────
// Allowed origins: Vercel frontend + localhost dev
const allowedOrigins = [
  'https://case-lens-mern.vercel.app',
  'http://localhost:3000',
  'http://localhost:5173',
];

// Also add FRONTEND_URL env if set (comma-separated)
if (process.env.FRONTEND_URL) {
  process.env.FRONTEND_URL.split(',').forEach((url) => {
    const trimmed = url.trim();
    if (trimmed && !allowedOrigins.includes(trimmed)) {
      allowedOrigins.push(trimmed);
    }
  });
}

console.log('CORS enabled for:', allowedOrigins.join(', '));

app.use(cors({
  origin: function (origin, callback) {
    // Allow requests with no origin (Postman, curl, mobile apps)
    if (!origin) return callback(null, true);
    if (allowedOrigins.includes(origin)) return callback(null, true);
    // Allow any vercel.app subdomain (preview deployments)
    if (/\.vercel\.app$/.test(origin)) return callback(null, true);
    return callback(new Error('CORS not allowed for origin: ' + origin));
  },
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization'],
}));

<<<<<<< HEAD
// Preflight (OPTIONS) requests are answered by the cors() middleware above.
=======
// ❌ REMOVED: app.options('*', cors()) — Express 5 / path-to-regexp v8 does NOT support bare '*' wildcard
// cors() middleware above already handles OPTIONS preflight automatically
>>>>>>> 2a9f6a2 (fix: safe JWT verify + jsonwebtoken dependency)

// ─── Body Parsers ──────────────────────────────────────────────────────────
app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ extended: true, limit: '50mb' }));
app.use('/uploads', express.static(path.join(__dirname, 'uploads')));

// ─── Lazy DB connection guard ──────────────────────────────────────────────
let isConnected = false;
app.use(async (req, res, next) => {
  if (!isConnected) {
    try {
      await connectDB();
      isConnected = true;
    } catch (err) {
      console.error('Lazy connectDB error:', err.message);
    }
  }
  next();
});

// ─── Inject memory DB into request ─────────────────────────────────────────
// ─── Inject memory DB into request ─────────────────────────────────────────
// ─── Inject memory DB into request ─────────────────────────────────────────
app.use((req, res, next) => {
  if (!dbConnected && memoryDB) {
    req.memoryDB = memoryDB;
    const authHeader = req.headers.authorization;
    if (authHeader && authHeader.startsWith('Bearer')) {
      try {
        const jwt = require('jsonwebtoken');
        const secret = process.env.JWT_SECRET || 'fallback-dev-secret-change-me';
        const decoded = jwt.verify(authHeader.split(' ')[1], secret);
        req.user = (decoded.email && memoryDB.findUserByEmail(decoded.email)) || {
          _id: decoded.id,
          id: decoded.id,
        };
      } catch (e) {
        req.user = null;
      }
    }
  }
  next();
});
// ─── Routes ────────────────────────────────────────────────────────────────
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
  const sampleCases = [
    {
      caseTitle: 'Roe v. Wade',
      citation: '410 U.S. 113 (1973)',
      courtName: 'United States Supreme Court',
      summary: 'Landmark decision establishing constitutional protection for the liberty to choose.',
      keywords: ['abortion', 'privacy', 'constitutional'],
    },
  ];
  sampleCases.forEach((c) => {
    c._id = Date.now().toString();
    if (memoryDB && memoryDB.cases) memoryDB.cases.push(c);
  });
  return res.json({ success: true, message: 'Sample cases imported', count: sampleCases.length });
});

// Admin Case Management
app.use('/api/admin/cases', adminCaseRoutes);

// AI Legal Chat
app.use('/api/ai', aiRoutes);

// Chat history sessions
app.use('/api/chat', chatRoutes);

// Workspace (user cases)
app.use('/api/workspace', workspaceRoutes);
app.use('/api/workspace', adminCaseRoutes);

// Research
app.use('/api/research', researchRoutes);

// Case Laws
app.use('/api/case-laws', caseLawRoutes);

// User cases
app.use('/api/cases', caseRoutes);

// Legal Drafting
app.use('/api/drafting', draftingRoutes);

// Legal Dictionary
app.use('/api/dictionary', dictionaryRoutes);

// ─── Global Error Handler ──────────────────────────────────────────────────
app.use((err, req, res, next) => {
  const isProduction = process.env.NODE_ENV === 'production';
  const statusCode = err.statusCode || 500;
  const message = isProduction ? 'Something went wrong.' : err.message || 'Something went wrong.';

  if (!isProduction) {
    console.error('Unhandled error:', err);
  }

  res.status(statusCode).json({ success: false, message });
});

// ─── 404 Handler ───────────────────────────────────────────────────────────
app.use((req, res) => {
  res.status(404).json({ success: false, message: `Route ${req.originalUrl} not found` });
});

// ─── Start Server ──────────────────────────────────────────────────────────
const PORT = process.env.PORT || 5000;

if (require.main === module) {
  const server = app.listen(PORT, '0.0.0.0', async () => {
    console.log(`Server running on port ${PORT}`);
    await connectDB();
    if (dbConnected) {
      try {
        const result = await seedDictionary({ onlyIfEmpty: true });
        if (result?.seeded) {
          console.log(`Legal Dictionary auto-seeded with ${result.seeded} terms.`);
        }
        await seedDefaultPackages();
        console.log('Default subscription packages verified.');
      } catch (error) {
        console.error(`Auto-seed skipped: ${error.message}`);
      }
    }
    console.log(`Database mode: ${dbConnected ? 'MongoDB Atlas' : 'In-Memory Fallback'}`);
  });

  process.on('SIGINT', async () => {
    console.log('\nShutting down...');
    await stopDB();
    server.close(() => process.exit(0));
  });
  process.on('SIGTERM', async () => {
    await stopDB();
    server.close(() => process.exit(0));
  });
  process.on('unhandledRejection', async (reason) => {
    console.error('Unhandled promise rejection (server kept alive):', reason);
  });
}

module.exports = app;