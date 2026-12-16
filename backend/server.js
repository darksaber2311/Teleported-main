require('dotenv').config();
const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');
const helmet = require('helmet');
const connectDB = require('./db');

const requiredEnvVars = ['MONGO_URI', 'JWT_SECRET'];
const missingEnvVars = requiredEnvVars.filter((key) => !process.env[key] || !process.env[key].trim());
if (missingEnvVars.length > 0) {
  console.error(`Missing required environment variables: ${missingEnvVars.join(', ')}`);
  process.exit(1);
}

const sanitizeConnectionError = (err) =>
  (err && err.message ? err.message : 'Database connection error').replace(
    /mongodb(\+srv)?:\/\/[^@]+@/gi,
    'mongodb$1://***@'
  );

const app = express();
const isProduction = process.env.NODE_ENV === 'production';

// Trust reverse-proxy headers so rate limiting uses the real client IP
app.set('trust proxy', 1);
app.use(helmet());

const envOrigins = (process.env.CLIENT_URL || '')
  .split(',')
  .map((origin) => origin.trim().replace(/\/$/, ''))
  .filter(Boolean);

const allowedOrigins = isProduction
  ? envOrigins
  : Array.from(new Set([...envOrigins, 'http://localhost:3000', 'http://127.0.0.1:3000']));

app.use(
  cors({
    origin: (origin, callback) => {
      if (!origin) return callback(null, true);
      const normalizedOrigin = origin.replace(/\/$/, '');
      if (allowedOrigins.includes(normalizedOrigin)) {
        return callback(null, true);
      }
      return callback(null, false);
    },
    credentials: true,
  })
);

app.use(express.json({ limit: '10mb' })); // allow base64 images

const ensureDbConnection = async (req, res, next) => {
  try {
    await connectDB();
    next();
  } catch (err) {
    console.error('Database connection error:', sanitizeConnectionError(err));
    res.status(503).json({ message: 'Database temporarily unavailable' });
  }
};

app.get('/api/health', async (req, res) => {
  try {
    await connectDB();
  } catch (err) {
    console.error('Health check DB error:', sanitizeConnectionError(err));
    return res.status(503).json({
      status: 'error',
      database: 'disconnected',
    });
  }

  const dbConnected = mongoose.connection.readyState === 1;
  if (!dbConnected) {
    return res.status(503).json({
      status: 'error',
      database: 'disconnected',
    });
  }
  return res.status(200).json({
    status: 'ok',
    database: 'connected',
  });
});

app.use('/api/auth', ensureDbConnection, require('./routes/authRoutes'));
app.use('/api/places', ensureDbConnection, require('./routes/placeRoutes'));
app.use('/api/user', ensureDbConnection, require('./routes/userRoutes'));

app.use((req, res) => {
  res.status(404).json({ message: 'Route not found' });
});

app.use((err, req, res, next) => {
  if (err.type === 'entity.parse.failed') {
    return res.status(400).json({ message: 'Invalid JSON payload' });
  }
  if (err.type === 'entity.too.large') {
    return res.status(413).json({ message: 'Request payload too large' });
  }

  const status = err.status || err.statusCode || 500;
  if (isProduction) {
    console.error(`[Error ${status}] ${err.message}`);
  } else {
    console.error(err);
  }

  const message = status >= 500 ? 'Server error' : err.message || 'Request failed';
  res.status(status).json({ message });
});

const PORT = process.env.PORT || 5000;

async function startServer() {
  try {
    await connectDB();
    console.log('MongoDB connected');
    app.listen(PORT, '0.0.0.0', () => {
      console.log(`Server running on port ${PORT}`);
    });
  } catch (err) {
    console.error('MongoDB error:', sanitizeConnectionError(err));
    process.exit(1);
  }
}

if (require.main === module) {
  startServer();
}

module.exports = app;