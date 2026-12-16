const express = require('express');
const router = express.Router();
const mongoose = require('mongoose');
const Place = require('../models/Place');

const MAX_QUERY_LENGTH = 100;
const escapeRegex = (str) => str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// GET /api/places/popular
router.get('/popular', async (req, res) => {
  try {
    const places = await Place.find({ trending: true }).sort({ wishlistCount: -1 }).limit(12);
    res.json(places);
  } catch (err) {
    res.status(500).json({ message: 'Server error' });
  }
});

// GET /api/places/search?q=
router.get('/search', async (req, res) => {
  const rawQuery = req.query.q;
  if (typeof rawQuery !== 'string') {
    return res.status(400).json({ message: 'Search query must be a string' });
  }

  const trimmedQuery = rawQuery.trim();
  if (!trimmedQuery) {
    return res.status(400).json({ message: 'Search query cannot be empty' });
  }
  if (trimmedQuery.length > MAX_QUERY_LENGTH) {
    return res.status(400).json({ message: `Search query must be at most ${MAX_QUERY_LENGTH} characters` });
  }

  const safePattern = escapeRegex(trimmedQuery);
  try {
    const places = await Place.find({
      $or: [
        { name: { $regex: safePattern, $options: 'i' } },
        { state: { $regex: safePattern, $options: 'i' } },
      ],
    }).limit(10);
    res.json(places);
  } catch (err) {
    res.status(500).json({ message: 'Server error' });
  }
});

// GET /api/places/category/:category
router.get('/category/:category', async (req, res) => {
  try {
    const places = await Place.find({ category: req.params.category });
    res.json(places);
  } catch (err) {
    res.status(500).json({ message: 'Server error' });
  }
});

// GET /api/places/state/:stateName
router.get('/state/:stateName', async (req, res) => {
  const rawState = req.params.stateName;
  if (typeof rawState !== 'string') {
    return res.status(400).json({ message: 'State name must be a string' });
  }

  const trimmedState = rawState.trim();
  if (!trimmedState) {
    return res.status(400).json({ message: 'State name cannot be empty' });
  }
  if (trimmedState.length > MAX_QUERY_LENGTH) {
    return res.status(400).json({ message: `State name must be at most ${MAX_QUERY_LENGTH} characters` });
  }

  const safeStatePattern = `^${escapeRegex(trimmedState)}$`;
  try {
    const places = await Place.find({ state: { $regex: safeStatePattern, $options: 'i' } });
    res.json(places);
  } catch (err) {
    res.status(500).json({ message: 'Server error' });
  }
});

// GET /api/places/all  — all places (for explore)
router.get('/all', async (req, res) => {
  try {
    const places = await Place.find({}).sort({ wishlistCount: -1 });
    res.json(places);
  } catch (err) {
    res.status(500).json({ message: 'Server error' });
  }
});

// GET /api/places/:id
router.get('/:id', async (req, res) => {
  if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
    return res.status(400).json({ message: 'Invalid place ID' });
  }
  try {
    const place = await Place.findById(req.params.id);
    if (!place) return res.status(404).json({ message: 'Place not found' });
    res.json(place);
  } catch (err) {
    res.status(500).json({ message: 'Server error' });
  }
});

module.exports = router;