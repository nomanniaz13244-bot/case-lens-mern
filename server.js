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

// Auth routes: max 10 requests per 15 minutes per IP
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 10,
  message: { success: false, message: 'Too many requests. Please try again later.' },
  standardHeaders: true, // Return rate limit info in `RateLimit-*` headers
  legacyHeaders: false, // Disable the x-rate-limit-header header
});

// Subscription routes: max 30 requests per 15 minutes per IP (optional)
const subscriptionLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 30,
  message: { success: false, message: 'Too many requests. Please try again later.' },
  standardHeaders: true,
  legacyHeaders: false,
});

// ─── In-Memory Database Fallback ──────────────────────────────────────────
// Use this when MongoDB Atlas connection fails due to network issues.
// All data is stored in JavaScript arrays and persists for the session.
const createMemoryDB = () => {
  // In-memory Users store
  const users = [];

  // In-memory Cases store
  const cases = [];

  // Helper: find user by email
  const findUserByEmail = (email) => {
    return users.find((u) => u.email === email.toLowerCase().trim());
  };

  // Helper: hash password (simple fallback - use plain compare for demo)
  const hashPassword = async (password) => {
    // In production, use bcrypt. For fallback, we'll store plain and compare plain.
    // This is just for demo purposes - passwords are stored in memory only.
    return password;
  };

  const comparePasswords = async (entered, stored) => {
    return entered === stored;
  };

  return {
    users,
    cases,
    findUserByEmail,
    hashPassword,
    comparePasswords,
    // Mock mongoose methods for compatibility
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

// ─── Load environment variables from .env file ─────────────────────────────
// dotenv.config() already called above

// ─── Announce AI Provider ──────────────────────────────────────────────────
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
      serverSelectionTimeoutMS: 10000, // 10-second timeout - fail fast, don't hang
    });
    console.log('\x1b[32m. MongoDB Atlas Connected successfully!\x1b[0m');
    dbConnected = true;
    global.dbConnected = dbConnected;
    // Drop legacy unique index on citation if it exists from an older schema
    mongoose.connection.collection('legalcases').dropIndex('citation_1').catch(() => {});
    // Clean up memory DB if it was created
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

// ─── Graceful shutdown ─────────────────────────────────────────────────────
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

// ─── Seed Legal Dictionary & Subscription Packages ─────────────────────────
const { seedDictionary } = require('./scripts/seedDictionary');
const { seedDefaultPackages } = require('./controllers/subscriptionController');

// ─── Express App ───────────────────────────────────────────────────────────
const app = express();

// ─── Middleware ────────────────────────────────────────────────────────────
// ✅ JSON body parser - registered BEFORE routes so auth (/api/auth/register, /api/auth/login)
// can parse JSON request bodies properly

// ✅ CORS configuration - hardcoded Vercel origin as primary fallback
// CRITICAL: On Railway, process.env.CLIENT_URL may not be loaded correctly.
// Always include the exact Vercel deployment origin to ensure frontend can call API.
const corsOrigins = [
  'https://case-lens-mern.vercel.app',     // ✅ Hardcoded primary Vercel origin
  process.env.CLIENT_URL,                     // Optional: custom domain if set
  'http://localhost:5173',                    // Development Vite
  'http://localhost:3000',                    // Development Node
].filter(Boolean); // Remove any undefined/null values

app.use(cors({
  origin: corsOrigins,
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization'],
}));

console.log(`CORS enabled for: ${corsOrigins.join(', ')}`);

// ✅ Handle OPTIONS preflight for all routes
app.options('*', cors());

// ✅ JSON body parser - must be registered BEFORE any route that expects JSON bodies
// Auth routes (/api/auth/register, /api/auth/login) need this to parse req.body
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

console.log(`CORS enabled for: ${corsOrigins.join(', ')}`);

// ─── Inject memory DB into request for routes that need it ───────────────────
app.use((req, res, next) => {
  // Note: isConnected tracks whether lazy connectDB succeeded above.
  // We still use the original dbConnected flag for memory DB fallback logic.
  if (!dbConnected && memoryDB) {
    req.memoryDB = memoryDB;
    // Try to find user by authorization email
    const authHeader = req.headers.authorization;
    if (authHeader && authHeader.startsWith('Bearer')) {
      try {
        const jwt = require('jsonwebtoken');
        const decoded = jwt.verify(authHeader.split(' ')[1], process.env.JWT_SECRET);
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
// Health-check / root route
app.get('/', (req, res) => {
  res.json({ success: true, message: 'Case Lens AI API Running' });
});

// Authentication Module (rate limited)
app.use('/api/auth', authLimiter, authRoutes);

// Subscription & Credits Module
app.use('/api/subscription', subscriptionRoutes);

// Admin Module
app.use('/api/admin', adminRoutes);

// Legal Search Module
app.use('/api/search', searchRoutes);

// Dev-only: seed sample legal cases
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

// ─── Global Error Handler — No Leaks ───────────────────────────────────────
app.use((err, req, res, next) => {
  // In production: generic message only; in dev: include message
  const isProduction = process.env.NODE_ENV === 'production';
  const statusCode = err.statusCode || 500;
  const message = isProduction ? 'Something went wrong.' : err.message || 'Something went wrong.';

  // Do NOT expose stack traces or sensitive data in production
  if (!isProduction) {
    console.error('Unhandled error:', err);
  }

  res.status(statusCode).json({ success: false, message });
});

// ─── 404 Handler ───────────────────────────────────────────────────────────
app.use((req, res) => {
  res.status(404).json({ success: false, message: `Route ${req.originalUrl} not found` });
});

// ─── Start Server (local dev only) ──────────────────────────────────────────
// Vercel serverless mode: app is exported directly, listen() is not called
const PORT = process.env.PORT || 5000;

if (require.main === module) {
  const server = app.listen(PORT, async () => {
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
  process.on('unhandledRejection', async (reason) => {
    console.error('Unhandled promise rejection (server kept alive):', reason);
  });
}

// Export for Vercel serverless Function AND local dev
module.exports = app;