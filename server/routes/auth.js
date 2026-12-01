import express from 'express';
import crypto from 'crypto';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import User from '../models/User.js';
import OtpVerification from '../models/OtpVerification.js';
import { sendOtpEmail } from '../services/brevoService.js';
import { requireAuth } from '../middleware/authMiddleware.js';

const router = express.Router();

function sanitizeUser(user) {
  return {
    id: user._id,
    fullName: user.fullName,
    email: user.email,
    course: user.course,
    branch: user.branch,
    graduationYear: user.graduationYear,
    latestResume: user.latestResume,
    createdAt: user.createdAt,
  };
}

function signToken(userId) {
  return jwt.sign({ userId }, process.env.JWT_SECRET, { expiresIn: '7d' });
}

router.post('/send-otp', async (req, res) => {
  try {
    const { email, fullName } = req.body;
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      return res.status(400).json({ error: 'Please enter a valid email address.' });
    }

    const normalizedEmail = email.trim().toLowerCase();
    const existing = await User.findOne({ email: normalizedEmail });
    if (existing) {
      return res.status(409).json({ error: 'An account with this email already exists. Please log in.' });
    }

    const otpCode = String(crypto.randomInt(100000, 1000000));
    const expiresAt = new Date(Date.now() + 10 * 60 * 1000);

    await OtpVerification.deleteMany({ email: normalizedEmail });
    await OtpVerification.create({ email: normalizedEmail, otpCode, expiresAt });

    let emailSent = false;
    let devOtp = null;

    try {
      await sendOtpEmail(normalizedEmail, fullName?.trim() || 'Candidate', otpCode);
      emailSent = true;
    } catch (brevoErr) {
      // Brevo not yet activated — log OTP to console for dev fallback
      console.warn('⚠️  Brevo email failed (account not activated?):', brevoErr.message);
      console.log(`\n🔑  OTP for ${normalizedEmail} → ${otpCode}  (copy from server console)\n`);
      devOtp = otpCode; // returned to client so user can still sign up
    }

    return res.json({
      success: true,
      message: emailSent
        ? `Verification code sent to ${normalizedEmail}`
        : `Email delivery unavailable — your verification code is shown below`,
      // Only included when Brevo fails so the app stays usable during dev
      devOtp: emailSent ? undefined : devOtp,
      emailSent,
    });
  } catch (err) {
    console.error('send-otp error:', err);
    return res.status(500).json({ error: err.message || 'Failed to send verification code.' });
  }
});

router.post('/verify-signup', async (req, res) => {
  try {
    const { fullName, email, password, course, branch, graduationYear, otpCode } = req.body;

    if (!fullName || !email || !password || !otpCode) {
      return res.status(400).json({ error: 'Full name, email, password, and verification code are required.' });
    }
    if (password.length < 6) {
      return res.status(400).json({ error: 'Password must be at least 6 characters.' });
    }

    const normalizedEmail = email.trim().toLowerCase();
    const existing = await User.findOne({ email: normalizedEmail });
    if (existing) {
      return res.status(409).json({ error: 'Email is already registered.' });
    }

    const otpDoc = await OtpVerification.findOne({ email: normalizedEmail, otpCode: String(otpCode).trim() });
    if (!otpDoc) {
      return res.status(400).json({ error: 'Invalid verification code.' });
    }
    if (otpDoc.expiresAt < new Date()) {
      await OtpVerification.deleteOne({ _id: otpDoc._id });
      return res.status(400).json({ error: 'Verification code has expired. Request a new one.' });
    }

    const passwordHash = await bcrypt.hash(password, 12);
    const user = await User.create({
      fullName: fullName.trim(),
      email: normalizedEmail,
      passwordHash,
      course: (course || 'B.Tech').trim(),
      branch: (branch || 'Computer Science').trim(),
      graduationYear: (graduationYear || '2027').trim(),
    });

    await OtpVerification.deleteMany({ email: normalizedEmail });

    const token = signToken(user._id);
    return res.status(201).json({
      token,
      user: sanitizeUser(user),
    });
  } catch (err) {
    console.error('verify-signup error:', err);
    return res.status(500).json({ error: 'Failed to verify and create account.' });
  }
});

router.post('/login', async (req, res) => {
  try {
    const { email, password } = req.body;
    if (!email || !password) {
      return res.status(400).json({ error: 'Email and password are required.' });
    }

    const normalizedEmail = email.trim().toLowerCase();
    const user = await User.findOne({ email: normalizedEmail });
    if (!user) {
      return res.status(401).json({ error: 'Invalid email or password.' });
    }

    const isMatch = await bcrypt.compare(password, user.passwordHash);
    if (!isMatch) {
      return res.status(401).json({ error: 'Invalid email or password.' });
    }

    const token = signToken(user._id);
    return res.json({
      token,
      user: sanitizeUser(user),
    });
  } catch (err) {
    console.error('login error:', err);
    return res.status(500).json({ error: 'Login failed.' });
  }
});

router.get('/me', requireAuth, async (req, res) => {
  return res.json({ user: sanitizeUser(req.user) });
});

export default router;
