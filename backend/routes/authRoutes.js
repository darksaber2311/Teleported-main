const express = require('express');
const router = express.Router();
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { rateLimit } = require('express-rate-limit');
const { body, validationResult } = require('express-validator');
const User = require('../models/User');

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: { message: 'Too many authentication attempts, please try again later.' },
});

// POST /api/auth/signup
router.post(
  '/signup',
  authLimiter,
  [
    body('username').trim().isLength({ min: 3 }).withMessage('Username must be at least 3 characters'),
    body('email').trim().toLowerCase().isEmail().withMessage('Valid email required'),
    body('password')
      .isLength({ min: 8 }).withMessage('Password must be at least 8 characters')
      .matches(/[A-Z]/).withMessage('Password must contain at least one uppercase letter')
      .matches(/[0-9]/).withMessage('Password must contain at least one number')
      .matches(/[!@#$%^&*(),.?":{}|<>]/).withMessage('Password must contain at least one special character'),
  ],
  async (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) return res.status(400).json({ errors: errors.array() });

    const trimmedUsername = req.body.username.trim();
    const normalizedEmail = req.body.email.trim().toLowerCase();
    const { password } = req.body;
    try {
      const existingUser = await User.findOne({ $or: [{ email: normalizedEmail }, { username: trimmedUsername }] });
      if (existingUser) {
        const field = existingUser.email === normalizedEmail ? 'Email' : 'Username';
        return res.status(400).json({ message: `${field} already in use` });
      }

      const hashed = await bcrypt.hash(password, 10);
      const user = new User({ username: trimmedUsername, email: normalizedEmail, password: hashed });
      await user.save();

      const token = jwt.sign({ userId: user._id }, process.env.JWT_SECRET, { expiresIn: '7d' });
      res.status(201).json({ token, user: { id: user._id, username: user.username, email: user.email, profilePic: user.profilePic, darkMode: user.darkMode } });
    } catch (err) {
      if (err.code === 11000) {
        const field = err.keyPattern?.email ? 'Email' : 'Username';
        return res.status(400).json({ message: `${field} already in use` });
      }
      console.error(err);
      res.status(500).json({ message: 'Server error' });
    }
  }
);

// POST /api/auth/login
router.post(
  '/login',
  authLimiter,
  [
    body('email').trim().toLowerCase().isEmail().withMessage('Valid email required'),
    body('password').notEmpty().withMessage('Password required'),
  ],
  async (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) return res.status(400).json({ errors: errors.array() });

    const normalizedEmail = req.body.email.trim().toLowerCase();
    const { password } = req.body;
    try {
      const user = await User.findOne({ email: normalizedEmail });
      if (!user) return res.status(400).json({ message: 'Invalid credentials' });

      const isMatch = await bcrypt.compare(password, user.password);
      if (!isMatch) return res.status(400).json({ message: 'Invalid credentials' });

      const token = jwt.sign({ userId: user._id }, process.env.JWT_SECRET, { expiresIn: '7d' });
      res.json({ token, user: { id: user._id, username: user.username, email: user.email, profilePic: user.profilePic, darkMode: user.darkMode } });
    } catch (err) {
      console.error(err);
      res.status(500).json({ message: 'Server error' });
    }
  }
);

module.exports = router;
