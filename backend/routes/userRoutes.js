const express = require('express');
const router = express.Router();
const mongoose = require('mongoose');
const authMiddleware = require('../middleware/authMiddleware');
const User = require('../models/User');
const Place = require('../models/Place');

const MAX_PROFILE_PIC_LENGTH = 2 * 1024 * 1024; // ~1.5 MB image as base64 Data URL
const MAX_FREE_TEXT_LENGTH = 10000;
const MAX_NOTES_LENGTH = 20000;
const DATA_IMAGE_REGEX = /^data:image\/(png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=]+$/i;

const isValidDateInput = (val) => {
  if (val instanceof Date) return !Number.isNaN(val.getTime());
  if (typeof val !== 'string' || !val.trim()) return false;
  return !Number.isNaN(Date.parse(val));
};

// GET /api/user/profile
router.get('/profile', authMiddleware, async (req, res) => {
  try {
    const user = await User.findById(req.userId)
      .select('-password')
      .populate('wishlist')
      .populate('visited')
      .populate('visiting.placeId');
    if (!user) return res.status(401).json({ message: 'User account no longer exists' });
    res.json(user);
  } catch (err) {
    res.status(500).json({ message: 'Server error' });
  }
});

// PUT /api/user/profile
router.put('/profile', authMiddleware, async (req, res) => {
  try {
    const { profilePic, darkMode, username } = req.body;
    const update = {};

    if (username !== undefined) {
      if (typeof username !== 'string') {
        return res.status(400).json({ message: 'Username must be a string' });
      }
      const trimmedUsername = username.trim();
      if (trimmedUsername.length < 3 || trimmedUsername.length > 30) {
        return res.status(400).json({ message: 'Username must be between 3 and 30 characters' });
      }
      const existing = await User.findOne({ username: trimmedUsername, _id: { $ne: req.userId } });
      if (existing) {
        return res.status(400).json({ message: 'Username already in use' });
      }
      update.username = trimmedUsername;
    }

    if (darkMode !== undefined) {
      if (typeof darkMode !== 'boolean') {
        return res.status(400).json({ message: 'darkMode must be a boolean' });
      }
      update.darkMode = darkMode;
    }

    if (profilePic !== undefined) {
      if (typeof profilePic !== 'string') {
        return res.status(400).json({ message: 'profilePic must be a string' });
      }
      if (profilePic.length > MAX_PROFILE_PIC_LENGTH) {
        return res.status(400).json({ message: 'Profile picture is too large (max 2MB encoded)' });
      }
      if (profilePic !== '' && !DATA_IMAGE_REGEX.test(profilePic)) {
        return res.status(400).json({ message: 'Profile picture must be a valid PNG, JPEG, WebP, or GIF image' });
      }
      update.profilePic = profilePic;
    }

    const user = await User.findByIdAndUpdate(req.userId, update, {
      new: true,
      runValidators: true,
    }).select('-password');
    if (!user) return res.status(401).json({ message: 'User account no longer exists' });
    res.json(user);
  } catch (err) {
    if (err.code === 11000) {
      return res.status(400).json({ message: 'Username already in use' });
    }
    if (err.name === 'ValidationError') {
      return res.status(400).json({ message: err.message });
    }
    res.status(500).json({ message: 'Server error' });
  }
});

// PUT /api/user/wishlist/:placeId — toggle wishlist
router.put('/wishlist/:placeId', authMiddleware, async (req, res) => {
  const { placeId } = req.params;
  if (!mongoose.Types.ObjectId.isValid(placeId)) {
    return res.status(400).json({ message: 'Invalid place ID' });
  }

  try {
    const user = await User.findById(req.userId);
    if (!user) return res.status(401).json({ message: 'User account no longer exists' });

    const placeExists = await Place.exists({ _id: placeId });
    if (!placeExists) return res.status(404).json({ message: 'Place not found' });

    const idx = user.wishlist.findIndex(id => id.toString() === placeId);
    if (idx > -1) {
      user.wishlist.splice(idx, 1);
      await Place.findByIdAndUpdate(placeId, { $inc: { wishlistCount: -1 } });
    } else {
      user.wishlist.push(placeId);
      await Place.findByIdAndUpdate(placeId, { $inc: { wishlistCount: 1 } });
    }
    await user.save();
    const populated = await User.findById(req.userId).select('-password').populate('wishlist').populate('visited');
    res.json(populated);
  } catch (err) {
    res.status(500).json({ message: 'Server error' });
  }
});

// PUT /api/user/visited/:placeId — toggle visited
router.put('/visited/:placeId', authMiddleware, async (req, res) => {
  const { placeId } = req.params;
  if (!mongoose.Types.ObjectId.isValid(placeId)) {
    return res.status(400).json({ message: 'Invalid place ID' });
  }

  try {
    const user = await User.findById(req.userId);
    if (!user) return res.status(401).json({ message: 'User account no longer exists' });

    const placeExists = await Place.exists({ _id: placeId });
    if (!placeExists) return res.status(404).json({ message: 'Place not found' });

    const idx = user.visited.findIndex(id => id.toString() === placeId);
    if (idx > -1) {
      user.visited.splice(idx, 1);
      await Place.findByIdAndUpdate(placeId, { $inc: { visitedCount: -1 } });
    } else {
      user.visited.push(placeId);
      await Place.findByIdAndUpdate(placeId, { $inc: { visitedCount: 1 } });
    }
    await user.save();
    const populated = await User.findById(req.userId).select('-password').populate('wishlist').populate('visited');
    res.json(populated);
  } catch (err) {
    res.status(500).json({ message: 'Server error' });
  }
});

// PUT /api/user/visiting — set currently visiting place
router.put('/visiting', authMiddleware, async (req, res) => {
  try {
    const { placeId, startDate } = req.body;
    const isEndingJourney = placeId === null || placeId === undefined;

    if (!isEndingJourney) {
      if (typeof placeId !== 'string' || !mongoose.Types.ObjectId.isValid(placeId)) {
        return res.status(400).json({ message: 'Invalid place ID' });
      }
      if (startDate !== undefined && startDate !== null && !isValidDateInput(startDate)) {
        return res.status(400).json({ message: 'Invalid startDate' });
      }
    }

    const user = await User.findById(req.userId);
    if (!user) return res.status(401).json({ message: 'User account no longer exists' });

    if (isEndingJourney) {
      // Ending a journey — auto-add to visited if not already there
      const currentPlaceId = user.visiting?.placeId;
      if (currentPlaceId) {
        const alreadyVisited = user.visited.some(id => id.toString() === currentPlaceId.toString());
        if (!alreadyVisited) {
          user.visited.push(currentPlaceId);
          await Place.findByIdAndUpdate(currentPlaceId, { $inc: { visitedCount: 1 } });
        }
      }
      user.visiting = null;
    } else {
      const placeExists = await Place.exists({ _id: placeId });
      if (!placeExists) return res.status(404).json({ message: 'Place not found' });

      const resolvedDate = startDate || new Date().toISOString();
      user.visiting = {
        placeId,
        startDate: resolvedDate,
        days: [{ dayNumber: 1, date: resolvedDate, stickyNotes: [], photos: [], foods: [], todos: [], freeText: '' }],
      };
    }
    await user.save();
    await user.populate('visiting.placeId');
    res.json(user.visiting);
  } catch (err) {
    res.status(500).json({ message: 'Server error' });
  }
});

// PUT /api/user/visiting/day — add or update a day
router.put('/visiting/day', authMiddleware, async (req, res) => {
  try {
    const { dayNumber, date, stickyNotes, photos, foods, todos, freeText } = req.body;

    if (!Number.isInteger(dayNumber) || dayNumber < 1) {
      return res.status(400).json({ message: 'dayNumber must be a positive integer' });
    }
    if (date !== undefined && !isValidDateInput(date)) {
      return res.status(400).json({ message: 'Invalid date' });
    }
    for (const [fieldName, fieldVal] of [
      ['stickyNotes', stickyNotes],
      ['photos', photos],
      ['foods', foods],
      ['todos', todos],
    ]) {
      if (fieldVal !== undefined && !Array.isArray(fieldVal)) {
        return res.status(400).json({ message: `${fieldName} must be an array` });
      }
    }
    if (freeText !== undefined) {
      if (typeof freeText !== 'string') {
        return res.status(400).json({ message: 'freeText must be a string' });
      }
      if (freeText.length > MAX_FREE_TEXT_LENGTH) {
        return res.status(400).json({ message: `freeText must be at most ${MAX_FREE_TEXT_LENGTH} characters` });
      }
    }

    const user = await User.findById(req.userId);
    if (!user) return res.status(401).json({ message: 'User account no longer exists' });
    if (!user.visiting) return res.status(400).json({ message: 'Not currently visiting anywhere' });

    const dayIdx = user.visiting.days.findIndex(d => d.dayNumber === dayNumber);
    const existingDay = dayIdx > -1 ? user.visiting.days[dayIdx] : null;
    const dayData = {
      dayNumber,
      date: date !== undefined ? date : (existingDay?.date || new Date().toISOString()),
      stickyNotes: stickyNotes !== undefined ? stickyNotes : (existingDay?.stickyNotes || []),
      photos: photos !== undefined ? photos : (existingDay?.photos || []),
      foods: foods !== undefined ? foods : (existingDay?.foods || []),
      todos: todos !== undefined ? todos : (existingDay?.todos || []),
      freeText: freeText !== undefined ? freeText : (existingDay?.freeText || ''),
    };

    if (dayIdx > -1) {
      user.visiting.days[dayIdx] = dayData;
    } else {
      user.visiting.days.push(dayData);
    }
    user.markModified('visiting');
    await user.save();
    res.json(user.visiting);
  } catch (err) {
    res.status(500).json({ message: 'Server error' });
  }
});

// PUT /api/user/notes/:placeId
router.put('/notes/:placeId', authMiddleware, async (req, res) => {
  const { placeId } = req.params;
  if (!mongoose.Types.ObjectId.isValid(placeId)) {
    return res.status(400).json({ message: 'Invalid place ID' });
  }

  try {
    const { notes } = req.body;
    if (typeof notes !== 'string') {
      return res.status(400).json({ message: 'notes must be a string' });
    }
    if (notes.length > MAX_NOTES_LENGTH) {
      return res.status(400).json({ message: `notes must be at most ${MAX_NOTES_LENGTH} characters` });
    }

    const user = await User.findById(req.userId);
    if (!user) return res.status(401).json({ message: 'User account no longer exists' });

    const placeExists = await Place.exists({ _id: placeId });
    if (!placeExists) return res.status(404).json({ message: 'Place not found' });

    user.notes.set(placeId, notes);
    await user.save();
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ message: 'Server error' });
  }
});

module.exports = router;
