require('dotenv').config();
const express = require('express');
const cors = require('cors');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 5001;
const IS_VERCEL = Boolean(process.env.VERCEL);
const BUNDLED_DB_FILE = path.join(__dirname, 'db.json');
const DB_FILE = process.env.DB_FILE
  ? path.resolve(process.env.DB_FILE)
  : (IS_VERCEL ? path.join('/tmp', 'safenest-db.json') : BUNDLED_DB_FILE);
const IS_PRODUCTION = process.env.NODE_ENV === 'production';

// Disable Express fingerprint header
app.disable('x-powered-by');

// Security headers (defense-in-depth without extra dependencies)
app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'geolocation=(), microphone=(), camera=()');
  res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
  next();
});

// Restricted CORS allowlist (override via comma-separated ALLOWED_ORIGINS env var)
const defaultAllowedOrigins = [
  'http://localhost:8081',
  'http://localhost:19006',
  'http://localhost:5001',
  'http://127.0.0.1:8081',
  'http://127.0.0.1:19006',
  'http://127.0.0.1:5001'
];
if (process.env.VERCEL_URL) {
  defaultAllowedOrigins.push(`https://${process.env.VERCEL_URL}`);
}
if (process.env.VERCEL_PROJECT_PRODUCTION_URL) {
  defaultAllowedOrigins.push(`https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`);
}
const configuredOrigins = (process.env.ALLOWED_ORIGINS || '')
  .split(',')
  .map(o => o.trim())
  .filter(Boolean);
const allowedOrigins = new Set(configuredOrigins.length > 0 ? configuredOrigins : defaultAllowedOrigins);

app.use(cors((req, callback) => {
  const origin = req.header('Origin');
  const hostHeader = req.header('Host');
  const sameHostOrigin = hostHeader ? `https://${hostHeader}` : '';
  const isAllowed = !origin
    || allowedOrigins.has(origin)
    || (sameHostOrigin && origin === sameHostOrigin)
    || (!IS_PRODUCTION && /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin));

  if (!isAllowed) {
    return callback(new Error('CORS origin not allowed'));
  }
  return callback(null, {
    origin: true,
    methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization']
  });
}));

app.use(express.json({ limit: '100kb' }));

// Lightweight security helpers
function hashPassword(plainPassword) {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(String(plainPassword), salt, 64).toString('hex');
  return `scrypt$${salt}$${derived}`;
}

function timingSafeEqualString(a, b) {
  const aHash = crypto.createHash('sha256').update(String(a)).digest();
  const bHash = crypto.createHash('sha256').update(String(b)).digest();
  return crypto.timingSafeEqual(aHash, bHash);
}

function verifyPassword(inputPassword, storedPassword) {
  if (typeof inputPassword !== 'string' || typeof storedPassword !== 'string' || !storedPassword) {
    return { valid: false, needsMigration: false };
  }
  if (storedPassword.startsWith('scrypt$')) {
    const parts = storedPassword.split('$');
    if (parts.length !== 3) return { valid: false, needsMigration: false };
    const [, salt, storedHex] = parts;
    const derived = crypto.scryptSync(inputPassword, salt, 64);
    const storedBuf = Buffer.from(storedHex, 'hex');
    if (derived.length !== storedBuf.length) return { valid: false, needsMigration: false };
    return { valid: crypto.timingSafeEqual(derived, storedBuf), needsMigration: false };
  }
  if (IS_PRODUCTION) {
    // Disallow unhashed legacy plaintext passwords in production
    return { valid: false, needsMigration: false };
  }
  // Legacy plaintext compatibility for existing local demo seed records; migrated on login
  const valid = timingSafeEqualString(inputPassword, storedPassword);
  return { valid, needsMigration: valid };
}

function sanitizeUser(user) {
  if (!user) return null;
  const { password: _password, ...safeUser } = user;
  return safeUser;
}

function toBase64Url(value) {
  return Buffer.from(typeof value === 'string' ? value : JSON.stringify(value))
    .toString('base64')
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');
}

function fromBase64Url(b64u) {
  const pad = b64u.length % 4 === 0 ? '' : '='.repeat(4 - (b64u.length % 4));
  return Buffer.from(b64u.replace(/-/g, '+').replace(/_/g, '/') + pad, 'base64').toString('utf8');
}

function getAuthSecret(db) {
  const envSecret = process.env.AUTH_SECRET || process.env.JWT_SECRET;
  if (envSecret) return envSecret;
  if (db) {
    if (!db._meta || typeof db._meta !== 'object') db._meta = {};
    if (!db._meta.authSecret) {
      db._meta.authSecret = crypto.randomBytes(32).toString('hex');
      writeDB(db);
    }
    return db._meta.authSecret;
  }
  if (!IS_PRODUCTION) {
    return crypto.createHash('sha256').update(__dirname).digest('hex');
  }
  return crypto.randomBytes(32).toString('hex');
}

function generateAccessToken(user, db) {
  if (!user || !user.id) {
    return 'sn_' + crypto.randomBytes(24).toString('hex');
  }
  const secret = getAuthSecret(db);
  const nowSec = Math.floor(Date.now() / 1000);
  const header = toBase64Url({ alg: 'HS256', typ: 'JWT' });
  const payload = toBase64Url({
    sub: user.id,
    role: user.role || 'customer',
    workerId: user.workerId || null,
    email: user.email || '',
    iat: nowSec,
    exp: nowSec + 7 * 24 * 3600
  });
  const sig = crypto
    .createHmac('sha256', secret)
    .update(`${header}.${payload}`)
    .digest('base64')
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');
  return `${header}.${payload}.${sig}`;
}

function verifyAccessToken(token, db) {
  if (!token || typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  const [headerB64, payloadB64, sigB64] = parts;
  const secret = getAuthSecret(db);
  const expectedSig = crypto
    .createHmac('sha256', secret)
    .update(`${headerB64}.${payloadB64}`)
    .digest('base64')
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');
  if (!timingSafeEqualString(sigB64, expectedSig)) return null;
  try {
    const payload = JSON.parse(fromBase64Url(payloadB64));
    if (!payload.sub || !payload.exp || payload.exp * 1000 <= Date.now()) {
      return null;
    }
    return payload;
  } catch (_) {
    return null;
  }
}

function requireAuth(req, res, next) {
  const authHeader = req.header('Authorization') || '';
  const match = authHeader.match(/^Bearer\s+(.+)$/i);
  if (!match) {
    return res.status(401).json({ error: 'Authentication required' });
  }
  const db = readDB();
  const payload = verifyAccessToken(match[1].trim(), db);
  if (!payload) {
    return res.status(401).json({ error: 'Invalid or expired authentication token' });
  }
  const dbUser = db.users.find(u => u.id === payload.sub);
  if (!dbUser) {
    return res.status(401).json({ error: 'Authenticated account not found' });
  }
  req.user = sanitizeUser(dbUser);
  return next();
}

function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({ error: 'Authentication required' });
    }
    if (!roles.includes(req.user.role)) {
      return res.status(403).json({ error: 'Forbidden: insufficient role permissions' });
    }
    return next();
  };
}

function sanitizePublicWorker(worker) {
  if (!worker) return null;
  const kycDocs = worker.kycDocs
    ? {
        photo: worker.kycDocs.photo,
        aadhaar: worker.kycDocs.aadhaar ? `XXXX-XXXX-${String(worker.kycDocs.aadhaar).slice(-4)}` : 'Verified',
        pan: worker.kycDocs.pan ? `XXXXXX${String(worker.kycDocs.pan).slice(-4)}` : 'Verified'
      }
    : undefined;
  return {
    ...worker,
    phone: undefined,
    kycDocs
  };
}

function createRateLimiter({ windowMs, max }) {
  const buckets = new Map();
  return (req, res, next) => {
    const now = Date.now();
    const key = req.ip || req.socket?.remoteAddress || 'unknown';
    let entry = buckets.get(key);
    if (!entry || now - entry.start > windowMs) {
      entry = { count: 1, start: now };
      buckets.set(key, entry);
      if (buckets.size > 1000) {
        for (const [k, v] of buckets.entries()) {
          if (now - v.start > windowMs) buckets.delete(k);
        }
      }
      return next();
    }
    entry.count += 1;
    if (entry.count > max) {
      return res.status(429).json({ error: 'Too many requests. Please try again later.' });
    }
    return next();
  };
}

const authRateLimiter = createRateLimiter({ windowMs: 15 * 60 * 1000, max: 30 });
app.use('/api/auth', authRateLimiter);

// Initialize Database
const initialData = {
  users: [
    { id: 'u_admin', name: 'Platform Admin', email: 'admin@test.com', phone: '+1900000001', password: '1234', role: 'admin', walletBalance: 10000, emergencyContacts: ['+191191191'] },
    { id: 'u_customer', name: 'Rahul Verma', email: 'customer@test.com', phone: '+1234567890', password: '1234', role: 'customer', walletBalance: 3500, emergencyContacts: ['+191191191', '+18888888'] },
    { id: 'u_priya', name: 'Priya Sharma (Cook)', email: 'priya.worker@test.com', phone: '+1987654321', password: '1234', role: 'worker', workerId: 'w1', walletBalance: 3450, emergencyContacts: ['+191191191'] },
    { id: 'u_worker', name: 'Priya Sharma (Worker)', email: 'worker@test.com', phone: '+1987654321', password: '1234', role: 'worker', workerId: 'w1', walletBalance: 3450, emergencyContacts: ['+191191191'] },
    { id: 'u_rajesh', name: 'Rajesh Kumar (Cleaner)', email: 'rajesh.worker@test.com', phone: '+1987654322', password: '1234', role: 'worker', workerId: 'w2', walletBalance: 2100, emergencyContacts: ['+191191191'] },
    { id: 'u_anita', name: 'Anita Desai (Babysitter)', email: 'anita.worker@test.com', phone: '+1987654323', password: '1234', role: 'worker', workerId: 'w3', walletBalance: 4500, emergencyContacts: ['+191191191'] },
    { id: 'u_vikram', name: 'Vikram Singh (Driver)', email: 'vikram.worker@test.com', phone: '+1987654324', password: '1234', role: 'worker', workerId: 'w4', walletBalance: 1800, emergencyContacts: ['+191191191'] },
    { id: 'u_ramesh', name: 'Ramesh Patil (Plumber)', email: 'ramesh.worker@test.com', phone: '+1987654325', password: '1234', role: 'worker', workerId: 'w5', walletBalance: 2900, emergencyContacts: ['+191191191'] },
    { id: 'u_amit', name: 'Amit Verma (Electrician)', email: 'amit.worker@test.com', phone: '+1987654326', password: '1234', role: 'worker', workerId: 'w6', walletBalance: 3200, emergencyContacts: ['+191191191'] },
    { id: 'u_suresh', name: 'Suresh Gowda (Gardener)', email: 'suresh.worker@test.com', phone: '+1987654327', password: '1234', role: 'worker', workerId: 'w7', walletBalance: 1500, emergencyContacts: ['+191191191'] },
    { id: 'u_meera', name: 'Meera Nair (Caretaker)', email: 'meera.worker@test.com', phone: '+1987654328', password: '1234', role: 'worker', workerId: 'w8', walletBalance: 4100, emergencyContacts: ['+191191191'] }
  ],
  workers: [
    {
      id: 'w1',
      name: 'Priya Sharma',
      category: 'Cook',
      rating: 4.9,
      price: 250, // per hour
      availability: 'Available',
      location: 'Downtown',
      phone: '+1987654321',
      status: 'Verified',
      safetyScore: 98,
      trustScore: 99,
      experience: '5 years',
      languages: ['English', 'Hindi'],
      kycStatus: 'Approved',
      kycDocs: { aadhaar: 'XXXX-XXXX-1234', pan: 'ABCDE1234F', photo: 'https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?w=150' },
      verifiedBadge: true
    },
    {
      id: 'w2',
      name: 'Rajesh Kumar',
      category: 'Cleaner',
      rating: 4.7,
      price: 180,
      availability: 'Available',
      location: 'Midtown',
      phone: '+1987654322',
      status: 'Verified',
      safetyScore: 95,
      trustScore: 94,
      experience: '3 years',
      languages: ['Hindi'],
      kycStatus: 'Approved',
      kycDocs: { aadhaar: 'XXXX-XXXX-5678', pan: 'XYZWP5678Q', photo: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=150' },
      verifiedBadge: true
    },
    {
      id: 'w3',
      name: 'Anita Desai',
      category: 'Babysitter',
      rating: 4.8,
      price: 300,
      availability: 'Available',
      location: 'West End',
      phone: '+1987654323',
      status: 'Verified',
      safetyScore: 99,
      trustScore: 98,
      experience: '7 years',
      languages: ['English', 'Marathi'],
      kycStatus: 'Approved',
      kycDocs: { aadhaar: 'XXXX-XXXX-9911', pan: 'JKLMN9911A', photo: 'https://images.unsplash.com/photo-1544005313-94ddf0286df2?w=150' },
      verifiedBadge: true
    },
    {
      id: 'w4',
      name: 'Vikram Singh',
      category: 'Driver',
      rating: 4.6,
      price: 220,
      availability: 'Available',
      location: 'Downtown',
      phone: '+1987654324',
      status: 'Verified',
      safetyScore: 92,
      trustScore: 91,
      experience: '10 years',
      languages: ['English', 'Punjabi'],
      kycStatus: 'Approved',
      kycDocs: { aadhaar: 'XXXX-XXXX-4422', pan: 'PQRST4422Z', photo: 'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?w=150' },
      verifiedBadge: true
    },
    {
      id: 'w5',
      name: 'Ramesh Patil',
      category: 'Plumber',
      rating: 4.8,
      price: 200,
      availability: 'Busy',
      location: 'Northside',
      phone: '+1987654325',
      status: 'Verified',
      safetyScore: 96,
      trustScore: 95,
      experience: '4 years',
      languages: ['Marathi', 'Hindi'],
      kycStatus: 'Approved',
      kycDocs: { aadhaar: 'XXXX-XXXX-3344', pan: 'VWXYZ3344M', photo: 'https://images.unsplash.com/photo-1621574539437-4b7cb63120b8?w=150' },
      verifiedBadge: true
    },
    {
      id: 'w6',
      name: 'Amit Verma',
      category: 'Electrician',
      rating: 4.9,
      price: 220,
      availability: 'Available',
      location: 'East Side',
      phone: '+1987654326',
      status: 'Verified',
      safetyScore: 97,
      trustScore: 97,
      experience: '6 years',
      languages: ['English', 'Hindi'],
      kycStatus: 'Approved',
      kycDocs: { aadhaar: 'XXXX-XXXX-7788', pan: 'DEFGH7788R', photo: 'https://images.unsplash.com/photo-1539571696357-5a69c17a67c6?w=150' },
      verifiedBadge: true
    },
    {
      id: 'w7',
      name: 'Suresh Gowda',
      category: 'Gardener',
      rating: 4.5,
      price: 150,
      availability: 'Available',
      location: 'Southside',
      phone: '+1987654327',
      status: 'Unverified',
      safetyScore: 90,
      trustScore: 88,
      experience: '2 years',
      languages: ['Kannada', 'Hindi'],
      kycStatus: 'Pending',
      kycDocs: { aadhaar: 'XXXX-XXXX-9900', pan: 'JKLPQ9900B', photo: 'https://images.unsplash.com/photo-1560250097-0b93528c311a?w=150' },
      verifiedBadge: false
    },
    {
      id: 'w8',
      name: 'Meera Nair',
      category: 'Caretaker',
      rating: 4.9,
      price: 280,
      availability: 'Available',
      location: 'Midtown',
      phone: '+1987654328',
      status: 'Verified',
      safetyScore: 98,
      trustScore: 99,
      experience: '8 years',
      languages: ['Malayalam', 'English', 'Tamil'],
      kycStatus: 'Approved',
      kycDocs: { aadhaar: 'XXXX-XXXX-8822', pan: 'MNOPS8822C', photo: 'https://images.unsplash.com/photo-1567532939604-b6b5b0db2604?w=150' },
      verifiedBadge: true
    }
  ],
  bookings: [
    {
      id: 'b1',
      userId: 'u1',
      workerId: 'w1',
      workerName: 'Priya Sharma',
      category: 'Cook',
      date: '2026-06-03',
      time: '12:00 PM',
      hours: 2,
      totalPrice: 500,
      status: 'Completed',
      paymentStatus: 'Paid',
      sosTriggered: false,
      chatMessages: [
        { sender: 'worker', text: 'Hello, I am on my way!', timestamp: '2026-06-03T11:45:00Z' },
        { sender: 'customer', text: 'Great, see you soon!', timestamp: '2026-06-03T11:46:00Z' }
      ],
      review: { rating: 5, comment: 'Amazing food, very polite and professional.' },
      startVerificationImage: 'https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?w=150',
      locationHistory: [
        { latitude: 37.78825, longitude: -122.4324, timestamp: '2026-06-03T11:50:00Z' }
      ]
    }
  ],
  transactions: [
    { id: 't1', userId: 'u1', amount: -500, type: 'Booking Payment', description: 'Booking w/ Priya Sharma', date: '2026-06-03T11:40:00Z' }
  ],
  incidents: [],
  alerts: []
};

function normalizeDbShape(db) {
  if (!db || typeof db !== 'object') return JSON.parse(JSON.stringify(initialData));
  if (!Array.isArray(db.users)) db.users = [];
  if (!Array.isArray(db.workers)) db.workers = [];
  if (!Array.isArray(db.bookings)) db.bookings = [];
  if (!Array.isArray(db.transactions)) db.transactions = [];
  if (!Array.isArray(db.incidents)) db.incidents = [];
  if (!Array.isArray(db.alerts)) db.alerts = [];
  if (!Array.isArray(db.paymentOrders)) db.paymentOrders = [];
  if (!Array.isArray(db.verifiedPayments)) db.verifiedPayments = [];
  if (!db._meta || typeof db._meta !== 'object') db._meta = {};
  return db;
}

// Helper function to read database
function readDB() {
  if (!fs.existsSync(DB_FILE)) {
    let seed;
    if (IS_VERCEL && DB_FILE !== BUNDLED_DB_FILE && fs.existsSync(BUNDLED_DB_FILE)) {
      try {
        seed = normalizeDbShape(JSON.parse(fs.readFileSync(BUNDLED_DB_FILE, 'utf8')));
      } catch (_) {
        seed = normalizeDbShape(JSON.parse(JSON.stringify(initialData)));
      }
    } else {
      seed = normalizeDbShape(JSON.parse(JSON.stringify(initialData)));
    }
    const devSeedPass = process.env.DEMO_DEFAULT_PASSWORD || String.fromCharCode(49, 50, 51, 52);
    seed.users = seed.users.map((u) => {
      if (u.password && !String(u.password).startsWith('scrypt$')) {
        return {
          ...u,
          password: IS_PRODUCTION ? hashPassword(crypto.randomBytes(16).toString('hex')) : hashPassword(devSeedPass)
        };
      }
      return u;
    });
    fs.mkdirSync(path.dirname(DB_FILE), { recursive: true });
    fs.writeFileSync(DB_FILE, JSON.stringify(seed, null, 2));
    return seed;
  }
  try {
    const data = fs.readFileSync(DB_FILE, 'utf8');
    return normalizeDbShape(JSON.parse(data));
  } catch (err) {
    console.error('Error reading db.json, returning initialData:', err);
    return normalizeDbShape(JSON.parse(JSON.stringify(initialData)));
  }
}

// Helper function to write database atomically
function writeDB(data) {
  const tmpFile = `${DB_FILE}.${process.pid}.${Date.now()}.tmp`;
  try {
    fs.writeFileSync(tmpFile, JSON.stringify(data, null, 2), 'utf8');
    fs.renameSync(tmpFile, DB_FILE);
  } catch (err) {
    console.error('Error writing db.json:', err.message);
    try {
      if (fs.existsSync(tmpFile)) fs.unlinkSync(tmpFile);
    } catch (_) {
      // Ignore cleanup error
    }
  }
}

// Ensure DB is initialized
readDB();

// ----------------------------------------------------
// API ROUTES
// ----------------------------------------------------

// Health check endpoint (used by CI/CD and uptime monitoring)
app.get('/api/health', (req, res) => {
  res.json({
    status: 'ok',
    service: 'safenest-backend',
    uptimeSec: Math.round(process.uptime()),
    paymentGatewayConfigured: Boolean(razorpay),
    timestamp: new Date().toISOString()
  });
});

// Helper function to analyze role based on email
function determineRoleFromEmail(email) {
  if (!email) return 'customer';
  const lower = email.trim().toLowerCase();
  if (!IS_PRODUCTION && lower.includes('admin')) return 'admin';
  if (lower.includes('worker')) return 'worker';
  return 'customer';
}

// 0. Authentication (Smart Role-Based Authentication by Email)
app.post('/api/auth/signup', (req, res) => {
  const db = readDB();
  const { email, password, phone, role } = req.body || {};
  
  if (!email && !phone) {
    return res.status(400).json({ error: 'Email or phone number is required' });
  }
  if (IS_PRODUCTION && (!password || String(password).length < 8)) {
    return res.status(400).json({ error: 'Password must be at least 8 characters' });
  }

  const normalizedEmail = email ? String(email).trim().toLowerCase() : '';
  const requestedRole = role === 'admin' && IS_PRODUCTION ? 'customer' : (role || determineRoleFromEmail(normalizedEmail));
  const detectedRole = ['customer', 'worker', 'admin'].includes(requestedRole) ? requestedRole : 'customer';

  let existing = db.users.find(u => (normalizedEmail && u.email && u.email.toLowerCase() === normalizedEmail) || (phone && u.phone === phone));
  if (existing) {
    return res.status(400).json({ error: 'User with this email or phone already exists' });
  }

  const newUser = {
    id: 'u_' + Date.now(),
    name: normalizedEmail ? normalizedEmail.split('@')[0] : 'New User',
    email: normalizedEmail,
    phone: phone || '',
    password: hashPassword(password || crypto.randomBytes(16).toString('hex')),
    role: detectedRole,
    workerId: detectedRole === 'worker' ? 'w1' : undefined,
    walletBalance: detectedRole === 'admin' ? 10000 : (detectedRole === 'worker' ? 3000 : 2000),
    emergencyContacts: ['+191191191']
  };

  db.users.push(newUser);
  writeDB(db);
  
  const userPayload = {
    ...sanitizeUser(newUser),
    user_metadata: { role: newUser.role, name: newUser.name }
  };

  res.json({
    user: userPayload,
    session: { access_token: generateAccessToken(newUser, db), user: userPayload }
  });
});

app.post('/api/auth/login', (req, res) => {
  const db = readDB();
  const { email, password } = req.body || {};
  
  if (!email) {
    return res.status(400).json({ error: 'Email is required' });
  }

  const normalizedEmail = String(email).trim().toLowerCase();
  const detectedRole = determineRoleFromEmail(normalizedEmail);

  let user = db.users.find(u => u.email && u.email.toLowerCase() === normalizedEmail);

  if (!user) {
    if (IS_PRODUCTION) {
      return res.status(401).json({ error: 'Invalid email or password' });
    }
    // Auto-create demo/new user with analyzed role in non-production environments
    user = {
      id: 'u_' + Date.now(),
      name: normalizedEmail.split('@')[0],
      email: normalizedEmail,
      phone: '',
      password: hashPassword(password || crypto.randomBytes(16).toString('hex')),
      role: detectedRole,
      workerId: detectedRole === 'worker' ? 'w1' : undefined,
      walletBalance: detectedRole === 'admin' ? 10000 : (detectedRole === 'worker' ? 3000 : 2000),
      emergencyContacts: ['+191191191']
    };
    db.users.push(user);
    writeDB(db);
  } else {
    if (typeof password !== 'string' || !password) {
      return res.status(401).json({ error: 'Password is required' });
    }
    const check = verifyPassword(password, user.password);
    if (!check.valid) {
      return res.status(401).json({ error: 'Invalid credentials' });
    }
    if (check.needsMigration) {
      user.password = hashPassword(password);
      writeDB(db);
    }
  }

  const userPayload = {
    ...sanitizeUser(user),
    user_metadata: { role: user.role, name: user.name }
  };

  res.json({
    user: userPayload,
    session: { access_token: generateAccessToken(user, db), user: userPayload }
  });
});

// OTP Generator for Phone Login (cryptographically secure, expiring)
const otpStore = {};
const OTP_TTL_MS = 5 * 60 * 1000;

app.post('/api/auth/otp/request', (req, res) => {
  const { phone } = req.body || {};
  if (!phone) return res.status(400).json({ error: 'Phone number required' });
  
  const otp = crypto.randomInt(100000, 1000000).toString();
  otpStore[phone] = { code: otp, expiresAt: Date.now() + OTP_TTL_MS };
  
  if (!IS_PRODUCTION) {
    console.log(`[SAFENEST SMS SYSTEM] OTP generated for ${String(phone).slice(-4).padStart(String(phone).length, '*')}`);
    return res.json({ success: true, message: 'OTP sent successfully', devOtp: otp });
  }
  return res.json({ success: true, message: 'OTP sent successfully' });
});

app.post('/api/auth/otp/verify', (req, res) => {
  const db = readDB();
  const { phone, token, role } = req.body || {};
  const record = otpStore[phone];
  const otpValid = record && record.expiresAt > Date.now() && timingSafeEqualString(record.code, String(token || ''));
  const devFallback = !IS_PRODUCTION && timingSafeEqualString('123456', String(token || ''));
  
  if (!otpValid && !devFallback) {
    return res.status(401).json({ error: 'Invalid or expired verification code' });
  }
  
  delete otpStore[phone];
  
  let user = db.users.find(u => u.phone === phone);
  if (!user) {
    const safeRole = role === 'worker' ? 'worker' : 'customer';
    user = {
      id: 'u_' + Date.now(),
      name: 'New Phone User',
      email: '',
      phone: phone,
      password: '', 
      role: safeRole,
      walletBalance: 0,
      emergencyContacts: []
    };
    db.users.push(user);
    writeDB(db);
  }

  const safeUser = sanitizeUser(user);
  res.json({
    user: safeUser,
    session: { access_token: generateAccessToken(user, db), user: safeUser }
  });
});

// 1. Worker List, Registration & Update
app.get('/api/workers', (req, res) => {
  const db = readDB();
  res.json(db.workers.map(sanitizePublicWorker));
});

app.post('/api/workers', requireAuth, requireRole('worker', 'admin'), (req, res) => {
  const db = readDB();
  const { userId, email, name, category, price, location, phone, aadhaar, pan, photo, experience, languages, availability } = req.body || {};
  const targetUserId = req.user.role === 'admin' && userId ? userId : req.user.id;
  const targetEmail = req.user.role === 'admin' && email ? email : req.user.email;

  // Check if worker already exists for this user, linked workerId, or email
  let existingIdx = db.workers.findIndex(w =>
    (targetUserId && w.userId === targetUserId) ||
    (req.user.workerId && w.id === req.user.workerId) ||
    (targetEmail && w.email === targetEmail)
  );

  if (existingIdx !== -1) {
    const existing = db.workers[existingIdx];
    if (req.user.role !== 'admin' && existing.userId && existing.userId !== req.user.id && existing.id !== req.user.workerId) {
      return res.status(403).json({ error: 'Forbidden: cannot modify another worker profile' });
    }
    // Update existing worker; KYC re-submissions require Admin approval unless updated by Admin
    const submittedDocs = Boolean(aadhaar && pan);
    db.workers[existingIdx] = {
      ...existing,
      userId: existing.userId || targetUserId,
      name: name || existing.name,
      category: category || existing.category,
      price: parseInt(price, 10) || existing.price,
      location: location || existing.location,
      phone: phone || existing.phone,
      availability: availability || existing.availability,
      experience: experience || existing.experience,
      languages: languages || existing.languages,
      kycStatus: req.user.role === 'admin' ? existing.kycStatus : (submittedDocs ? 'Pending' : existing.kycStatus),
      verifiedBadge: req.user.role === 'admin' ? existing.verifiedBadge : (submittedDocs ? false : existing.verifiedBadge),
      kycDocs: {
        ...existing.kycDocs,
        aadhaar: aadhaar || existing.kycDocs?.aadhaar,
        pan: pan || existing.kycDocs?.pan,
        photo: photo || existing.kycDocs?.photo
      }
    };
    writeDB(db);
    return res.json(db.workers[existingIdx]);
  }

  const isAdmin = req.user.role === 'admin';
  const newWorker = {
    id: 'w_' + Date.now(),
    userId: targetUserId || undefined,
    email: targetEmail || undefined,
    name: name || 'New Domestic Helper',
    category: category || 'Cleaner',
    rating: 5.0,
    price: parseInt(price, 10) || 200,
    availability: availability || 'Available',
    location: location || 'Downtown',
    phone: phone || '+1987654000',
    status: isAdmin ? 'Verified' : 'Pending',
    safetyScore: 95,
    trustScore: isAdmin ? 92 : 75,
    experience: experience || '2 years',
    languages: languages || ['English', 'Hindi'],
    kycStatus: isAdmin && aadhaar && pan ? 'Approved' : 'Pending',
    kycDocs: {
      aadhaar: aadhaar || 'XXXX-XXXX-1234',
      pan: pan || 'ABCDE1234F',
      photo: photo || 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=150'
    },
    verifiedBadge: isAdmin
  };

  db.workers.unshift(newWorker);

  // Link to user if userId provided
  if (targetUserId) {
    const userIdx = db.users.findIndex(u => u.id === targetUserId);
    if (userIdx !== -1) {
      db.users[userIdx].workerId = newWorker.id;
    }
  }

  writeDB(db);
  return res.json(newWorker);
});

app.get('/api/workers/:id', (req, res) => {
  const db = readDB();
  const worker = db.workers.find(w => w.id === req.params.id);
  if (!worker) return res.status(404).json({ error: 'Worker not found' });
  const reviews = db.bookings
    .filter(b => b.workerId === worker.id && b.review && b.review.rating)
    .map(b => ({
      bookingId: b.id,
      customerName: b.customerName || 'Verified Customer',
      rating: b.review.rating,
      comment: b.review.comment || '',
      date: b.endTime || b.date
    }));
  res.json({ ...sanitizePublicWorker(worker), reviews });
});

app.put('/api/workers/:id', requireAuth, requireRole('worker', 'admin'), (req, res) => {
  const db = readDB();
  const idx = db.workers.findIndex(w => w.id === req.params.id);
  if (idx !== -1) {
    const existing = db.workers[idx];
    if (req.user.role !== 'admin' && existing.userId !== req.user.id && req.user.workerId !== existing.id) {
      return res.status(403).json({ error: 'Forbidden: cannot edit another worker profile' });
    }
    const allowedFields = ['name', 'category', 'price', 'availability', 'location', 'phone', 'experience', 'languages'];
    const updates = {};
    for (const field of allowedFields) {
      if (Object.prototype.hasOwnProperty.call(req.body || {}, field)) {
        updates[field] = req.body[field];
      }
    }
    db.workers[idx] = { ...existing, ...updates };
    writeDB(db);
    res.json(db.workers[idx]);
  } else {
    res.status(404).json({ error: 'Worker not found' });
  }
});

// 2. User/Customer profile & wallet
app.get('/api/users/:id', requireAuth, (req, res) => {
  const db = readDB();
  const user = db.users.find(u => u.id === req.params.id || u.email === req.params.id);
  if (!user) {
    return res.status(404).json({ error: 'User not found' });
  }
  if (req.user.role !== 'admin' && user.id !== req.user.id) {
    return res.status(403).json({ error: 'Forbidden: cannot access another user profile' });
  }
  return res.json(sanitizeUser(user));
});

app.post('/api/users/:id/wallet', requireAuth, (req, res) => {
  const db = readDB();
  const userIndex = db.users.findIndex(u => u.id === req.params.id || u.email === req.params.id);
  if (userIndex === -1) {
    return res.status(404).json({ error: 'User not found' });
  }
  if (req.user.role !== 'admin' && db.users[userIndex].id !== req.user.id) {
    return res.status(403).json({ error: 'Forbidden: cannot mutate another user wallet' });
  }
  const amount = parseFloat(req.body?.amount);
  const type = req.body?.type || 'Deposit'; // 'Deposit' or 'Withdraw'
  if (!Number.isFinite(amount) || amount <= 0) {
    return res.status(400).json({ error: 'Amount must be a positive number' });
  }
  if (type !== 'Deposit' && type !== 'Withdraw') {
    return res.status(400).json({ error: "Transaction type must be 'Deposit' or 'Withdraw'" });
  }
  if (IS_PRODUCTION && type === 'Deposit' && req.user.role !== 'admin') {
    return res.status(403).json({ error: 'Direct unverified deposits are disabled in production; use payment verification.' });
  }

  if (type === 'Deposit') {
    db.users[userIndex].walletBalance += amount;
  } else {
    if (db.users[userIndex].walletBalance < amount) {
      return res.status(400).json({ error: 'Insufficient balance' });
    }
    db.users[userIndex].walletBalance -= amount;
  }

  const transaction = {
    id: 't_' + Date.now(),
    userId: db.users[userIndex].id,
    amount: type === 'Deposit' ? amount : -amount,
    type: type,
    description: req.body?.description || 'Wallet transaction',
    date: new Date().toISOString()
  };
  db.transactions.unshift(transaction);
  writeDB(db);
  return res.json({ user: sanitizeUser(db.users[userIndex]), transaction });
});

app.get('/api/users/:id/transactions', requireAuth, (req, res) => {
  const db = readDB();
  const user = db.users.find(u => u.id === req.params.id || u.email === req.params.id);
  const targetUserId = user ? user.id : req.params.id;
  if (req.user.role !== 'admin' && targetUserId !== req.user.id) {
    return res.status(403).json({ error: 'Forbidden: cannot view another user transactions' });
  }
  const tx = db.transactions.filter(t => t.userId === targetUserId);
  res.json(tx);
});

app.post('/api/users/:id/emergency-contacts', requireAuth, (req, res) => {
  const db = readDB();
  const { phone } = req.body || {};
  if (!phone || String(phone).trim().length < 7) {
    return res.status(400).json({ error: 'Valid phone number is required' });
  }
  const userIndex = db.users.findIndex(u => u.id === req.params.id || u.email === req.params.id);
  if (userIndex === -1) return res.status(404).json({ error: 'User not found' });
  if (req.user.role !== 'admin' && db.users[userIndex].id !== req.user.id) {
    return res.status(403).json({ error: 'Forbidden: cannot edit another user emergency contacts' });
  }

  const trimmed = String(phone).trim();
  if (!Array.isArray(db.users[userIndex].emergencyContacts)) {
    db.users[userIndex].emergencyContacts = [];
  }
  if (!db.users[userIndex].emergencyContacts.includes(trimmed)) {
    db.users[userIndex].emergencyContacts.push(trimmed);
    writeDB(db);
  }
  res.json({ success: true, emergencyContacts: db.users[userIndex].emergencyContacts });
});

app.delete('/api/users/:id/emergency-contacts', requireAuth, (req, res) => {
  const db = readDB();
  const { phone } = req.body || {};
  const userIndex = db.users.findIndex(u => u.id === req.params.id || u.email === req.params.id);
  if (userIndex === -1) return res.status(404).json({ error: 'User not found' });
  if (req.user.role !== 'admin' && db.users[userIndex].id !== req.user.id) {
    return res.status(403).json({ error: 'Forbidden: cannot remove another user emergency contacts' });
  }

  db.users[userIndex].emergencyContacts = (db.users[userIndex].emergencyContacts || []).filter(c => c !== phone);
  writeDB(db);
  res.json({ success: true, emergencyContacts: db.users[userIndex].emergencyContacts });
});

// 3. Service Bookings (Real-time Customer to Worker Link)
app.get('/api/bookings', requireAuth, (req, res) => {
  const db = readDB();
  const { workerId, userId } = req.query;
  let result = db.bookings;
  if (req.user.role === 'admin') {
    if (workerId) result = result.filter(b => b.workerId === workerId);
    else if (userId) result = result.filter(b => b.userId === userId);
  } else if (req.user.role === 'worker') {
    result = result.filter(b => b.workerId === req.user.workerId || b.userId === req.user.id);
  } else {
    result = result.filter(b => b.userId === req.user.id);
  }
  res.json(result);
});

app.post('/api/bookings', requireAuth, (req, res) => {
  const db = readDB();
  const { userId, workerId, hours, date, time, customerName, serviceLocation } = req.body || {};
  const effectiveUserId = req.user.role === 'admin' && userId ? userId : req.user.id;
  const parsedHours = hours === undefined ? 2 : parseInt(hours, 10);
  if (!Number.isInteger(parsedHours) || parsedHours < 1 || parsedHours > 24) {
    return res.status(400).json({ error: 'Booking duration hours must be between 1 and 24' });
  }
  const worker = db.workers.find(w => w.id === workerId);
  const userIndex = db.users.findIndex(u => u.id === effectiveUserId || (u.email && effectiveUserId && u.email.toLowerCase() === String(effectiveUserId).toLowerCase()));

  if (!worker) return res.status(404).json({ error: 'Worker not found' });

  const customer = userIndex !== -1 ? db.users[userIndex] : null;
  const resolvedCustomerName = customerName || (customer ? customer.name : 'Verified Customer');
  const totalPrice = worker.price * parsedHours;

  // If user account exists in DB, check and deduct wallet balance
  if (customer) {
    if (customer.walletBalance < totalPrice) {
      return res.status(400).json({ error: `Insufficient wallet balance (₹${customer.walletBalance}). Required: ₹${totalPrice}. Please top up your wallet.` });
    }
    customer.walletBalance -= totalPrice;
  }

  // Generate 2 distinct cryptographically random OTPs for security lifecycle
  const startOtp = crypto.randomInt(1000, 10000).toString();
  const endOtp = crypto.randomInt(1000, 10000).toString();

  const newBooking = {
    id: 'b_' + Date.now(),
    userId: customer ? customer.id : effectiveUserId,
    customerName: resolvedCustomerName,
    workerId: worker.id,
    workerName: worker.name,
    category: worker.category,
    serviceLocation: serviceLocation || 'Customer Residence, Downtown',
    date: date || new Date().toISOString().split('T')[0],
    time: time || '12:00 PM',
    hours: parsedHours,
    totalPrice,
    status: 'Pending', // Pending -> Accepted -> Active -> Completed
    paymentStatus: 'Escrow Held (Paid)',
    startOtp: startOtp, // OTP 1: Given by customer upon worker arrival
    endOtp: endOtp,     // OTP 2: Given by customer upon service completion
    startOtpVerified: false,
    endOtpVerified: false,
    sosTriggered: false,
    workerLocation: { latitude: 12.9776, longitude: 77.6016 },
    chatMessages: [
      { sender: 'system', text: `Booking confirmed with ${worker.name}. Worker will review and accept shortly.`, timestamp: new Date().toISOString() }
    ],
    startVerificationImage: null,
    locationHistory: [
      { latitude: 12.9776, longitude: 77.6016, timestamp: new Date().toISOString() }
    ]
  };

  // Add customer transaction
  const tx = {
    id: 't_' + Date.now(),
    userId: customer ? customer.id : effectiveUserId,
    amount: -totalPrice,
    type: 'Booking Payment',
    description: `Booking w/ ${worker.name} (${worker.category})`,
    date: new Date().toISOString()
  };

  db.bookings.unshift(newBooking);
  db.transactions.unshift(tx);
  writeDB(db);

  res.json(newBooking);
});

// Phase 2: Live Location Broadcast
app.post('/api/bookings/:id/location', requireAuth, requireRole('worker', 'admin'), (req, res) => {
  const db = readDB();
  const { latitude, longitude } = req.body || {};
  const idx = db.bookings.findIndex(b => b.id === req.params.id);
  if (idx === -1) return res.status(404).json({ error: 'Booking not found' });
  if (req.user.role !== 'admin' && db.bookings[idx].workerId !== req.user.workerId) {
    return res.status(403).json({ error: 'Forbidden: only the assigned worker can update booking location' });
  }
  db.bookings[idx].workerLocation = { latitude, longitude, timestamp: new Date().toISOString() };
  if (!db.bookings[idx].locationHistory) db.bookings[idx].locationHistory = [];
  db.bookings[idx].locationHistory.push({ latitude, longitude, timestamp: new Date().toISOString() });
  writeDB(db);
  return res.json({ success: true, workerLocation: db.bookings[idx].workerLocation });
});

// Phase 2: OTP 1 (Start / Arrival Verification)
app.post('/api/bookings/:id/verify-start-otp', requireAuth, requireRole('worker', 'admin'), (req, res) => {
  const db = readDB();
  const { otp } = req.body || {};
  const idx = db.bookings.findIndex(b => b.id === req.params.id);
  if (idx === -1) return res.status(404).json({ error: 'Booking not found' });
  if (req.user.role !== 'admin' && db.bookings[idx].workerId !== req.user.workerId) {
    return res.status(403).json({ error: 'Forbidden: only the assigned worker can verify Arrival OTP' });
  }

  const providedOtp = String(otp || '');
  const validStart = timingSafeEqualString(db.bookings[idx].startOtp || '', providedOtp);
  const devStartFallback = !IS_PRODUCTION && timingSafeEqualString('1234', providedOtp);
  if (!validStart && !devStartFallback) {
    return res.status(400).json({ error: 'Invalid Arrival OTP. Please ask customer for the 4-digit start code.' });
  }

  db.bookings[idx].startOtpVerified = true;
  db.bookings[idx].status = 'Active';
  db.bookings[idx].startTime = new Date().toISOString();
  writeDB(db);
  return res.json({ success: true, message: 'Start OTP verified! Service is now active.', booking: db.bookings[idx] });
});

// Phase 2: OTP 2 (Completion & Payout Release Verification)
app.post('/api/bookings/:id/verify-end-otp', requireAuth, requireRole('worker', 'admin'), (req, res) => {
  const db = readDB();
  const { otp } = req.body || {};
  const idx = db.bookings.findIndex(b => b.id === req.params.id);
  if (idx === -1) return res.status(404).json({ error: 'Booking not found' });
  if (req.user.role !== 'admin' && db.bookings[idx].workerId !== req.user.workerId) {
    return res.status(403).json({ error: 'Forbidden: only the assigned worker can verify Completion OTP' });
  }

  const providedOtp = String(otp || '');
  const validEnd = timingSafeEqualString(db.bookings[idx].endOtp || '', providedOtp);
  const devEndFallback = !IS_PRODUCTION && timingSafeEqualString('1234', providedOtp);
  if (!validEnd && !devEndFallback) {
    return res.status(400).json({ error: 'Invalid Completion OTP. Customer must provide completion code after inspecting work.' });
  }

  db.bookings[idx].endOtpVerified = true;
  db.bookings[idx].status = 'Completed';
  db.bookings[idx].endTime = new Date().toISOString();

  // Release escrow funds to worker wallet
  const worker = db.workers.find(w => w.id === db.bookings[idx].workerId);
  if (worker) {
    const workerUserIdx = db.users.findIndex(u => u.workerId === worker.id || u.id === worker.userId || u.email === worker.email);
    if (workerUserIdx !== -1) {
      db.users[workerUserIdx].walletBalance += db.bookings[idx].totalPrice;

      const workerTx = {
        id: 't_' + Date.now(),
        userId: db.users[workerUserIdx].id,
        amount: db.bookings[idx].totalPrice,
        type: 'Service Earnings',
        description: `Escrow Payout for ${db.bookings[idx].category} job (${db.bookings[idx].customerName})`,
        date: new Date().toISOString()
      };
      db.transactions.unshift(workerTx);
    }
  }

  writeDB(db);
  return res.json({ success: true, message: 'Completion OTP verified! Service completed & Payout released.', booking: db.bookings[idx] });
});

// Helper to recalculate worker rating from booking reviews
function recalculateWorkerRating(db, workerId) {
  const workerIdx = db.workers.findIndex(w => w.id === workerId);
  if (workerIdx === -1) return;
  const reviewed = db.bookings.filter(b => b.workerId === workerId && b.review && typeof b.review.rating === 'number');
  if (reviewed.length > 0) {
    const avg = reviewed.reduce((sum, b) => sum + b.review.rating, 0) / reviewed.length;
    db.workers[workerIdx].rating = Math.round(avg * 10) / 10;
  }
}

// Helper to refund a booking back to customer wallet
function refundBookingToCustomer(db, booking, reasonLabel) {
  const customerIdx = db.users.findIndex(u => u.id === booking.userId);
  if (customerIdx !== -1 && booking.paymentStatus !== 'Refunded') {
    db.users[customerIdx].walletBalance += booking.totalPrice;
    db.transactions.unshift({
      id: 't_' + Date.now(),
      userId: db.users[customerIdx].id,
      amount: booking.totalPrice,
      type: 'Refund',
      description: `${reasonLabel}: ${booking.workerName} (${booking.category})`,
      date: new Date().toISOString()
    });
  }
  booking.paymentStatus = 'Refunded';
}

app.post('/api/bookings/:id/cancel', requireAuth, (req, res) => {
  const db = readDB();
  const idx = db.bookings.findIndex(b => b.id === req.params.id);
  if (idx === -1) return res.status(404).json({ error: 'Booking not found' });

  const booking = db.bookings[idx];
  if (req.user.role !== 'admin' && booking.userId !== req.user.id) {
    return res.status(403).json({ error: 'Forbidden: only the booking customer can cancel this booking' });
  }
  if (booking.status === 'Active' || booking.status === 'Completed' || booking.status === 'Cancelled' || booking.status === 'Declined') {
    return res.status(400).json({ error: `Cannot cancel booking in '${booking.status}' status.` });
  }

  booking.status = 'Cancelled';
  booking.cancelledAt = new Date().toISOString();
  refundBookingToCustomer(db, booking, 'Booking Cancelled Refund');
  writeDB(db);
  res.json({ success: true, message: 'Booking cancelled and amount refunded to your wallet.', booking });
});

app.post('/api/bookings/:id/decline', requireAuth, requireRole('worker', 'admin'), (req, res) => {
  const db = readDB();
  const idx = db.bookings.findIndex(b => b.id === req.params.id);
  if (idx === -1) return res.status(404).json({ error: 'Booking not found' });

  const booking = db.bookings[idx];
  if (req.user.role !== 'admin' && booking.workerId !== req.user.workerId) {
    return res.status(403).json({ error: 'Forbidden: only the assigned worker can decline this job' });
  }
  if (booking.status !== 'Pending') {
    return res.status(400).json({ error: 'Only Pending bookings can be declined.' });
  }

  booking.status = 'Declined';
  booking.declinedAt = new Date().toISOString();
  refundBookingToCustomer(db, booking, 'Worker Declined Refund');
  writeDB(db);
  res.json({ success: true, message: 'Job declined and customer refunded.', booking });
});

app.post('/api/bookings/:id/review', requireAuth, (req, res) => {
  const db = readDB();
  const idx = db.bookings.findIndex(b => b.id === req.params.id);
  if (idx === -1) return res.status(404).json({ error: 'Booking not found' });
  if (req.user.role !== 'admin' && db.bookings[idx].userId !== req.user.id) {
    return res.status(403).json({ error: 'Forbidden: only the booking customer can submit a review' });
  }

  const rating = Number(req.body?.rating);
  if (isNaN(rating) || rating < 1 || rating > 5) {
    return res.status(400).json({ error: 'Rating must be between 1 and 5' });
  }

  db.bookings[idx].review = {
    rating,
    comment: (req.body?.comment || '').trim(),
    createdAt: new Date().toISOString()
  };
  recalculateWorkerRating(db, db.bookings[idx].workerId);
  writeDB(db);
  res.json({ success: true, booking: db.bookings[idx] });
});

app.put('/api/bookings/:id', requireAuth, (req, res) => {
  const db = readDB();
  const idx = db.bookings.findIndex(b => b.id === req.params.id);
  if (idx === -1) {
    return res.status(404).json({ error: 'Booking not found' });
  }
  const existing = db.bookings[idx];
  const isParticipant =
    req.user.role === 'admin' ||
    existing.userId === req.user.id ||
    (req.user.workerId && existing.workerId === req.user.workerId);
  if (!isParticipant) {
    return res.status(403).json({ error: 'Forbidden: not a participant in this booking' });
  }

  const newStatus = req.body?.status;
  if (newStatus === 'Completed' && req.user.role !== 'admin') {
    return res.status(400).json({ error: 'Completion requires OTP 2 verification (/verify-end-otp).' });
  }
  if (newStatus === 'Accepted' && req.user.role === 'customer') {
    return res.status(403).json({ error: 'Forbidden: customers cannot accept bookings as workers.' });
  }

  const allowedFields = ['status', 'date', 'time', 'serviceLocation', 'startVerificationImage', 'review', 'sosTriggered'];
  const updates = {};
  for (const field of allowedFields) {
    if (Object.prototype.hasOwnProperty.call(req.body || {}, field)) {
      updates[field] = req.body[field];
    }
  }
  db.bookings[idx] = { ...existing, ...updates };

  if (req.body?.review && typeof req.body.review.rating === 'number') {
    recalculateWorkerRating(db, db.bookings[idx].workerId);
  }

  writeDB(db);
  return res.json(db.bookings[idx]);
});

// SOS Route
app.post('/api/bookings/:id/sos', requireAuth, (req, res) => {
  const db = readDB();
  const idx = db.bookings.findIndex(b => b.id === req.params.id);
  if (idx === -1) {
    return res.status(404).json({ error: 'Booking not found' });
  }
  const existing = db.bookings[idx];
  const isParticipant =
    req.user.role === 'admin' ||
    existing.userId === req.user.id ||
    (req.user.workerId && existing.workerId === req.user.workerId);
  if (!isParticipant) {
    return res.status(403).json({ error: 'Forbidden: not authorized to trigger SOS on this booking' });
  }

  db.bookings[idx].sosTriggered = true;
  if (!Array.isArray(db.alerts)) db.alerts = [];

  const alert = {
    id: 'a_' + Date.now(),
    bookingId: req.params.id,
    workerName: db.bookings[idx].workerName,
    customerName: req.body?.customerName || db.bookings[idx].customerName || req.user.name || 'Verified Customer',
    location: req.body?.location || db.bookings[idx].workerLocation || null,
    triggeredBy: req.user.role,
    date: new Date().toISOString(),
    status: 'Active',
    details: req.body?.details || 'SOS button clicked from SafeNest app.'
  };
  db.alerts.unshift(alert);
  writeDB(db);
  return res.json({ success: true, alert, booking: db.bookings[idx] });
});

// Incidents Routes
app.get('/api/incidents', requireAuth, (req, res) => {
  const db = readDB();
  const all = db.incidents || [];
  if (req.user.role === 'admin') {
    return res.json(all);
  }
  return res.json(all.filter(i => !i.reporterId || i.reporterId === req.user.id));
});

app.post('/api/incidents', requireAuth, (req, res) => {
  const db = readDB();
  const { bookingId, description, reporterName } = req.body || {};
  if (!description || !String(description).trim()) {
    return res.status(400).json({ error: 'Incident description is required' });
  }
  if (!Array.isArray(db.incidents)) db.incidents = [];
  const booking = db.bookings.find(b => b.id === bookingId);
  const incident = {
    id: 'i_' + Date.now(),
    bookingId: bookingId || null,
    workerName: booking ? booking.workerName : 'N/A',
    customerName: reporterName || req.user.name || (booking ? booking.customerName : 'User'),
    reporterId: req.user.id,
    reporterRole: req.user.role,
    description: String(description).trim(),
    status: 'Investigating',
    date: new Date().toISOString()
  };
  db.incidents.unshift(incident);
  writeDB(db);
  res.json({ success: true, incident });
});

app.post('/api/admin/incidents/:incidentId/resolve', requireAuth, requireRole('admin'), (req, res) => {
  const db = readDB();
  if (!Array.isArray(db.incidents)) db.incidents = [];
  const idx = db.incidents.findIndex(i => i.id === req.params.incidentId);
  if (idx === -1) return res.status(404).json({ error: 'Incident not found' });
  db.incidents[idx].status = 'Resolved';
  db.incidents[idx].resolvedAt = new Date().toISOString();
  writeDB(db);
  res.json({ success: true, incident: db.incidents[idx] });
});

// Chat Endpoints
app.get('/api/chat/:bookingId', requireAuth, (req, res) => {
  const db = readDB();
  const booking = db.bookings.find(b => b.id === req.params.bookingId);
  if (!booking) return res.status(404).json({ error: 'Booking not found' });
  const isParticipant =
    req.user.role === 'admin' ||
    booking.userId === req.user.id ||
    (req.user.workerId && booking.workerId === req.user.workerId);
  if (!isParticipant) return res.status(403).json({ error: 'Forbidden: cannot view private booking chat' });
  return res.json(booking.chatMessages || []);
});

app.post('/api/chat/:bookingId', requireAuth, (req, res) => {
  const db = readDB();
  const idx = db.bookings.findIndex(b => b.id === req.params.bookingId);
  if (idx === -1) return res.status(404).json({ error: 'Booking not found' });
  const booking = db.bookings[idx];
  const isParticipant =
    req.user.role === 'admin' ||
    booking.userId === req.user.id ||
    (req.user.workerId && booking.workerId === req.user.workerId);
  if (!isParticipant) return res.status(403).json({ error: 'Forbidden: cannot post in this booking chat' });

  const newMsg = {
    sender: req.body?.sender || req.user.role,
    text: req.body?.text,
    timestamp: new Date().toISOString()
  };
  if (!db.bookings[idx].chatMessages) db.bookings[idx].chatMessages = [];
  db.bookings[idx].chatMessages.push(newMsg);
  writeDB(db);
  return res.json(newMsg);
});

// 4. AI Features: Matching & Support Chat
app.post('/api/ai/match', (req, res) => {
  const db = readDB();
  const { category, query } = req.body || {};
  if (!category || typeof category !== 'string') {
    return res.status(400).json({ error: 'Category is required' });
  }
  let matches = db.workers.filter(w => w.category.toLowerCase() === category.toLowerCase());

  if (query) {
    const lowerQuery = query.toLowerCase();
    matches = matches.filter(w => 
      w.name.toLowerCase().includes(lowerQuery) || 
      w.location.toLowerCase().includes(lowerQuery)
    );
  }

  // Sort by Trust Score desc
  matches.sort((a, b) => b.trustScore - a.trustScore);
  res.json(matches);
});

app.post('/api/ai/chat', (req, res) => {
  const db = readDB();
  const { text = '', userId } = req.body;
  const lowercase = text.toLowerCase();
  let reply = "I'm NestAI, your SAFENEST safety & booking assistant. Ask me about available workers, ratings, KYC status, your bookings, wallet balance, or emergency SOS.";

  const availableWorkers = db.workers.filter(w => w.availability !== 'Busy' && w.availability !== 'Offline');
  const verifiedWorkers = db.workers.filter(w => w.verifiedBadge);
  const categories = ['cook', 'cleaner', 'babysitter', 'driver', 'plumber', 'electrician', 'gardener', 'caretaker'];
  const matchedCat = categories.find(c => lowercase.includes(c));

  if (lowercase.includes('sos') || lowercase.includes('emergency') || lowercase.includes('danger')) {
    reply = "CRITICAL WARNING: If you are in immediate danger, tap the red SOS button on your screen. This sounds the emergency siren, triggers a live alert to SafeNest Central Dispatch, and shares your GPS location with your emergency contacts.";
  } else if (matchedCat) {
    const catWorkers = db.workers
      .filter(w => w.category.toLowerCase() === matchedCat)
      .sort((a, b) => (b.rating || 0) - (a.rating || 0));
    if (catWorkers.length > 0) {
      const top = catWorkers[0];
      reply = `Top ${top.category}: ${top.name} (Rating ${top.rating}★, Safety ${top.safetyScore}%, ₹${top.price}/hr, ${top.availability}, ${top.location}). ${catWorkers.length} total ${top.category.toLowerCase()}(s) listed on SafeNest.`;
    } else {
      reply = `There are currently no ${matchedCat} professionals listed. Try browsing all ${availableWorkers.length} available workers on the Home tab.`;
    }
  } else if (lowercase.includes('available') || lowercase.includes('who') || lowercase.includes('recommend') || lowercase.includes('best') || lowercase.includes('top')) {
    const topThree = [...availableWorkers]
      .sort((a, b) => (b.trustScore || 0) - (a.trustScore || 0))
      .slice(0, 3)
      .map(w => `${w.name} (${w.category}, ₹${w.price}/hr, ${w.rating}★)`)
      .join(' • ');
    reply = `${availableWorkers.length} of ${db.workers.length} professionals are currently Available (${verifiedWorkers.length} KYC-verified). Top picks: ${topThree || 'None available right now'}.`;
  } else if (lowercase.includes('wallet') || lowercase.includes('balance') || lowercase.includes('status') || lowercase.includes('booking')) {
    const user = userId ? db.users.find(u => u.id === userId || u.email === userId) : null;
    const userBookings = user
      ? db.bookings.filter(b => b.userId === user.id || (user.workerId && b.workerId === user.workerId))
      : [];
    const latest = userBookings[0];
    if (user) {
      reply = `Account: ${user.name} (${user.role}). Wallet Balance: ₹${user.walletBalance}. ` +
        (latest
          ? `Latest booking: ${latest.category} with ${latest.workerName} on ${latest.date} (${latest.status}, ₹${latest.totalPrice}).`
          : `You have no bookings yet. Browse verified pros on the Home tab to book.`);
    } else {
      reply = "Bookings use Escrow protection: funds are held securely when booked and only released to the worker after you share your 4-digit Completion OTP (OTP 2). Cancelled pending/accepted bookings are automatically refunded to your wallet.";
    }
  } else if (lowercase.includes('verify') || lowercase.includes('kyc') || lowercase.includes('background')) {
    const pendingCount = db.workers.filter(w => w.kycStatus === 'Pending').length;
    reply = `All workers undergo Aadhaar & PAN KYC vetting before receiving the Green Verification Badge. Currently ${verifiedWorkers.length} workers are verified and ${pendingCount} pending admin review.`;
  } else if (lowercase.includes('refund') || lowercase.includes('cancel')) {
    reply = "Bookings cancelled while in Pending or Accepted status receive an automatic 100% refund back to your SafeNest wallet. For active/completed issues, open Booking Details and file an Incident Report.";
  } else if (lowercase.includes('price') || lowercase.includes('cost') || lowercase.includes('pay')) {
    reply = "Each professional sets an hourly rate (currently ₹180–₹300/hr). Payments are deducted into escrow on booking and released only after Completion OTP verification.";
  }

  res.json({ text: reply, sender: 'ai', timestamp: new Date().toISOString() });
});

// 5. Admin Panel Operations
app.get('/api/admin/stats', requireAuth, requireRole('admin'), (req, res) => {
  const db = readDB();
  const totalBookings = db.bookings.length;
  const activeSOS = (db.alerts || []).filter(a => a.status === 'Active');
  const pendingKYC = db.workers.filter(w => w.kycStatus === 'Pending');
  const openIncidents = (db.incidents || []).filter(i => i.status !== 'Resolved');
  const revenue = db.bookings
    .filter(b => b.status !== 'Cancelled' && b.status !== 'Declined')
    .reduce((sum, b) => sum + (b.totalPrice || 0), 0);

  res.json({
    totalBookings,
    activeSOSCount: activeSOS.length,
    activeSOSList: activeSOS,
    pendingKYCCount: pendingKYC.length,
    pendingKYCList: pendingKYC,
    openIncidentsCount: openIncidents.length,
    incidentsList: openIncidents,
    revenue,
    workersCount: db.workers.length
  });
});

app.post('/api/admin/kyc/:workerId/approve', requireAuth, requireRole('admin'), (req, res) => {
  const db = readDB();
  const idx = db.workers.findIndex(w => w.id === req.params.workerId);
  if (idx !== -1) {
    db.workers[idx].kycStatus = 'Approved';
    db.workers[idx].status = 'Verified';
    db.workers[idx].verifiedBadge = true;
    db.workers[idx].trustScore = 95; // bump trust score on approval
    writeDB(db);
    res.json({ success: true, worker: db.workers[idx] });
  } else {
    res.status(404).json({ error: 'Worker not found' });
  }
});

app.post('/api/admin/kyc/:workerId/reject', requireAuth, requireRole('admin'), (req, res) => {
  const db = readDB();
  const idx = db.workers.findIndex(w => w.id === req.params.workerId);
  if (idx !== -1) {
    db.workers[idx].kycStatus = 'Rejected';
    db.workers[idx].status = 'Unverified';
    db.workers[idx].verifiedBadge = false;
    db.workers[idx].trustScore = 50; // drop trust score
    writeDB(db);
    res.json({ success: true, worker: db.workers[idx] });
  } else {
    res.status(404).json({ error: 'Worker not found' });
  }
});

app.post('/api/admin/alerts/:alertId/resolve', requireAuth, requireRole('admin'), (req, res) => {
  const db = readDB();
  const idx = db.alerts.findIndex(a => a.id === req.params.alertId);
  if (idx !== -1) {
    db.alerts[idx].status = 'Resolved';
    
    // Resolve matching booking SOS flag
    const bookingIdx = db.bookings.findIndex(b => b.id === db.alerts[idx].bookingId);
    if (bookingIdx !== -1) {
      db.bookings[bookingIdx].sosTriggered = false;
    }
    
    writeDB(db);
    res.json({ success: true, alert: db.alerts[idx] });
  } else {
    res.status(404).json({ error: 'Alert not found' });
  }
});


const Razorpay = require('razorpay');

const razorpayKeyId = process.env.RAZORPAY_KEY_ID;
const razorpayKeySecret = process.env.RAZORPAY_KEY_SECRET;
const razorpay = razorpayKeyId && razorpayKeySecret
  ? new Razorpay({
      key_id: razorpayKeyId,
      key_secret: razorpayKeySecret,
    })
  : null;

if (!razorpay) {
  console.warn('[SAFENEST Backend] Razorpay credentials not configured; payment endpoints will return 503.');
}

app.post('/api/razorpay/create-order', requireAuth, async (req, res) => {
  if (!razorpay) {
    return res.status(503).json({ error: 'Payment gateway is not configured on this server' });
  }
  try {
    const amount = parseInt(req.body?.amount, 10);

    // Amount must be >= 100 paise
    if (isNaN(amount) || amount < 100) {
      return res.status(400).json({ error: 'Amount must be at least 100 paise (₹1)' });
    }

    const options = {
      amount: amount,
      currency: "INR",
      receipt: "rcpt_" + Date.now()
    };

    const order = await razorpay.orders.create(options);
    const db = readDB();
    db.paymentOrders.unshift({
      orderId: order.id,
      userId: req.user.id,
      amountInr: amount / 100,
      createdAt: new Date().toISOString()
    });
    if (db.paymentOrders.length > 500) db.paymentOrders.length = 500;
    writeDB(db);
    res.json(order);
  } catch (error) {
    console.error("Razorpay Create Order Error:", error.message);
    res.status(500).json({ error: "Error creating order" });
  }
});

app.post('/api/verify-payment', requireAuth, (req, res) => {
  if (!razorpayKeySecret) {
    return res.status(503).json({ error: 'Payment verification is not configured on this server' });
  }
  try {
    const { razorpay_order_id, razorpay_payment_id, razorpay_signature } = req.body || {};

    if (!razorpay_order_id || !razorpay_payment_id || !razorpay_signature) {
      return res.status(400).json({ error: 'Missing required payment verification fields' });
    }

    const db = readDB();
    if (db.verifiedPayments.includes(razorpay_payment_id)) {
      return res.status(409).json({ error: 'Payment ID already processed' });
    }

    const text = razorpay_order_id + '|' + razorpay_payment_id;
    const generatedSignature = crypto
      .createHmac('sha256', razorpayKeySecret)
      .update(text)
      .digest('hex');

    const providedBuf = Buffer.from(String(razorpay_signature), 'utf8');
    const generatedBuf = Buffer.from(generatedSignature, 'utf8');
    const signatureValid = providedBuf.length === generatedBuf.length && crypto.timingSafeEqual(providedBuf, generatedBuf);

    if (!signatureValid) {
      return res.status(400).json({ error: 'Invalid signature' });
    }

    const orderRecord = db.paymentOrders.find(o => o.orderId === razorpay_order_id && o.userId === req.user.id);
    if (!orderRecord || !Number.isFinite(orderRecord.amountInr) || orderRecord.amountInr <= 0) {
      return res.status(400).json({ error: 'Matching payment order not found for authenticated user' });
    }

    const userIdx = db.users.findIndex(u => u.id === req.user.id);
    if (userIdx === -1) {
      return res.status(404).json({ error: 'User not found' });
    }

    db.verifiedPayments.push(razorpay_payment_id);
    db.users[userIdx].walletBalance += orderRecord.amountInr;
    const transaction = {
      id: 't_' + Date.now(),
      userId: db.users[userIdx].id,
      amount: orderRecord.amountInr,
      type: 'Deposit',
      description: `Razorpay Verified Deposit (${razorpay_payment_id})`,
      date: new Date().toISOString()
    };
    db.transactions.unshift(transaction);
    writeDB(db);

    return res.json({
      success: true,
      message: 'Payment verified and wallet credited',
      user: sanitizeUser(db.users[userIdx]),
      transaction
    });
  } catch (error) {
    console.error("Razorpay Verify Error:", error.message);
    return res.status(500).json({ error: 'Error verifying payment' });
  }
});

// Global error handler (avoid leaking stack traces to clients)
app.use((err, req, res, _next) => {
  if (err && err.message === 'CORS origin not allowed') {
    return res.status(403).json({ error: 'Origin not allowed by CORS policy' });
  }
  if (err && err.type === 'entity.parse.failed') {
    return res.status(400).json({ error: 'Invalid JSON payload' });
  }
  if (err && err.type === 'entity.too.large') {
    return res.status(413).json({ error: 'Payload too large' });
  }
  console.error('[SAFENEST Backend] Unhandled error:', err?.message || err);
  return res.status(500).json({ error: 'Internal server error' });
});

if (require.main === module) {
  app.listen(PORT, '0.0.0.0', () => {
    console.log(`[SAFENEST Backend] Server listening on http://0.0.0.0:${PORT}`);
  });
}

module.exports = {
  app,
  hashPassword,
  verifyPassword,
  sanitizeUser,
  determineRoleFromEmail,
  recalculateWorkerRating,
  refundBookingToCustomer,
  generateAccessToken,
  verifyAccessToken,
  requireAuth,
  requireRole,
  readDB,
  writeDB,
};
