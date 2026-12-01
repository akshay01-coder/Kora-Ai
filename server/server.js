import dotenv from 'dotenv';
dotenv.config();

import express from 'express';
import cors from 'cors';
import mongoose from 'mongoose';

import authRoutes from './routes/auth.js';
import roundsRoutes from './routes/rounds.js';
import codeRoutes from './routes/code.js';
import interviewRoutes from './routes/interview.js';
import attemptsRoutes from './routes/attempts.js';

const app = express();
const PORT = process.env.PORT || 5000;

app.use(cors());
app.use(express.json({ limit: '5mb' }));

app.get('/api/health', (req, res) => {
  res.json({
    ok: true,
    service: 'kora-api',
    dbReady: mongoose.connection.readyState === 1,
  });
});

app.use('/api/auth', authRoutes);
app.use('/api/rounds', roundsRoutes);
app.use('/api/code', codeRoutes);
app.use('/api/interview', interviewRoutes);
app.use('/api/attempts', attemptsRoutes);

app.use((err, req, res, next) => {
  console.error('Unhandled server error:', err);
  res.status(err.status || 500).json({ error: err.message || 'Internal server error' });
});

async function start() {
  try {
    await mongoose.connect(process.env.MONGODB_URI);
    console.log('Connected to MongoDB Atlas (kora)');
    app.listen(PORT, () => {
      console.log(`Kora server running on http://localhost:${PORT}`);
    });
  } catch (err) {
    console.error('Failed to connect to MongoDB Atlas:', err);
    process.exit(1);
  }
}

start();
