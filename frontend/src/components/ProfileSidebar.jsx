import React, { useRef } from 'react';
import { motion } from 'framer-motion';
import { useNavigate } from 'react-router-dom';
import { FiLogOut, FiMoon, FiSun, FiEdit2 } from 'react-icons/fi';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { usePlaces } from '../context/PlacesContext';
import api from '../api/axios';
import { toast } from 'react-toastify';

const ALLOWED_IMAGE_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/gif']);
const MAX_AVATAR_DIMENSION = 256;
const TARGET_DATA_URL_BYTES = 150 * 1024;
const MAX_GIF_FILE_BYTES = 1.4 * 1024 * 1024; // Keeps base64 Data URL <= ~1.87 MB (< 2 MB backend cap)
const MAX_RAW_FILE_BYTES = 20 * 1024 * 1024;

const readFileAsDataUrl = (file) =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(new Error('Failed to read image file'));
    reader.readAsDataURL(file);
  });

const loadImageElement = (src) =>
  new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Invalid or corrupted image file'));
    img.src = src;
  });

const canvasHasTransparency = (ctx, width, height) => {
  const { data } = ctx.getImageData(0, 0, width, height);
  for (let i = 3; i < data.length; i += 4) {
    if (data[i] < 255) return true;
  }
  return false;
};

export async function optimizeAvatarFile(file) {
  if (!file) throw new Error('No file selected');

  const mime = (file.type || '').toLowerCase();
  if (!ALLOWED_IMAGE_TYPES.has(mime)) {
    throw new Error('Unsupported format. Please use JPEG, PNG, WebP, or GIF.');
  }
  if (file.size > MAX_RAW_FILE_BYTES) {
    throw new Error('Image file is too large to process (max 20 MB).');
  }

  // Preserve original GIF bytes so animated GIFs keep all frames intact.
  if (mime === 'image/gif') {
    if (file.size > MAX_GIF_FILE_BYTES) {
      throw new Error('GIF is too large (max 1.4 MB) to preserve animation.');
    }
    return readFileAsDataUrl(file);
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await loadImageElement(objectUrl);
    let width = img.naturalWidth || img.width;
    let height = img.naturalHeight || img.height;

    if (!width || !height) {
      throw new Error('Unable to read image dimensions');
    }

    if (width > MAX_AVATAR_DIMENSION || height > MAX_AVATAR_DIMENSION) {
      if (width >= height) {
        height = Math.max(1, Math.round((height * MAX_AVATAR_DIMENSION) / width));
        width = MAX_AVATAR_DIMENSION;
      } else {
        width = Math.max(1, Math.round((width * MAX_AVATAR_DIMENSION) / height));
        height = MAX_AVATAR_DIMENSION;
      }
    }

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Canvas image processing is unavailable');
    }
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, 0, 0, width, height);

    const hasAlpha = (mime === 'image/png' || mime === 'image/webp') && canvasHasTransparency(ctx, width, height);

    if (mime === 'image/png') {
      const pngUrl = canvas.toDataURL('image/png');
      if (pngUrl.length <= TARGET_DATA_URL_BYTES) {
        return pngUrl;
      }
      // Try WebP first if available to keep alpha transparency while compressing below 150 KB
      for (const quality of [0.85, 0.72, 0.58, 0.45]) {
        const webpUrl = canvas.toDataURL('image/webp', quality);
        if (webpUrl.startsWith('data:image/webp') && webpUrl.length <= TARGET_DATA_URL_BYTES) {
          return webpUrl;
        }
      }
      if (!hasAlpha) {
        for (const quality of [0.85, 0.72, 0.58, 0.45]) {
          const jpgUrl = canvas.toDataURL('image/jpeg', quality);
          if (jpgUrl.length <= TARGET_DATA_URL_BYTES) {
            return jpgUrl;
          }
        }
      }
      return pngUrl;
    }

    const targetMime = mime === 'image/webp' ? 'image/webp' : 'image/jpeg';
    let bestUrl = canvas.toDataURL(targetMime, 0.85);
    for (const quality of [0.85, 0.72, 0.6, 0.48, 0.35]) {
      const candidate = canvas.toDataURL(targetMime, quality);
      bestUrl = candidate;
      if (candidate.length <= TARGET_DATA_URL_BYTES) {
        return candidate;
      }
    }
    return bestUrl;
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export default function ProfileSidebar({ onClose }) {
  const { user, logout, updateUser } = useAuth();
  const { dark, toggle }             = useTheme();
  const { wishlist, visited, visiting } = usePlaces();
  const navigate                     = useNavigate();
  const fileRef                       = useRef(null);

  const initial = user?.username?.[0]?.toUpperCase() || '?';

  const handleLogout = () => { logout(); onClose(); navigate('/'); toast.info('Logged out. See you soon! 👋'); };

  const handleDarkToggle = async () => {
    toggle();
    try { await api.put('/user/profile', { darkMode: !dark }); } catch {}
  };

  const handleAvatarChange = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    try {
      const optimizedDataUrl = await optimizeAvatarFile(file);
      const { data } = await api.put('/user/profile', { profilePic: optimizedDataUrl });
      updateUser({ profilePic: data.profilePic ?? optimizedDataUrl });
      toast.success('Profile picture updated!');
    } catch (err) {
      const msg = err.response?.data?.message || err.message || 'Failed to update picture';
      toast.error(msg);
    }
  };

  const visitingPlace = visiting?.placeId;

  return (
    <motion.div
      className="profile-sidebar-overlay"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}
    >
      <motion.div
        className="profile-sidebar"
        initial={{ x: 340 }}
        animate={{ x: 0 }}
        exit={{ x: 340 }}
        transition={{ type: 'spring', stiffness: 300, damping: 30 }}
      >
        {/* Header */}
        <div className="profile-header">
          <div className="profile-avatar-wrap">
            {user?.profilePic
              ? <img src={user.profilePic} alt="avatar" className="profile-avatar" />
              : <div className="profile-avatar-placeholder">{initial}</div>
            }
            <button className="profile-avatar-edit" onClick={() => fileRef.current?.click()}>
              <FiEdit2 size={10} />
            </button>
            <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp,image/gif" style={{ display:'none' }} onChange={handleAvatarChange} />
          </div>
          <div className="profile-user-info">
            <div className="profile-username">{user?.username || 'Traveller'}</div>
            <div className="profile-email">{user?.email || ''}</div>
          </div>
        </div>

        {/* Stats */}
        <div className="profile-section">
          <div className="profile-section-title">Your Journey</div>
          <div className="profile-stat-row">
            <div className="profile-stat-card" onClick={() => { onClose(); navigate('/wishlist'); }}>
              <div className="profile-stat-num">{wishlist.length}</div>
              <div className="profile-stat-label">Wishlisted</div>
            </div>
            <div className="profile-stat-card" onClick={() => { onClose(); navigate('/visited'); }}>
              <div className="profile-stat-num">{visited.length}</div>
              <div className="profile-stat-label">Visited</div>
            </div>
            <div className="profile-stat-card" onClick={() => { onClose(); navigate('/visiting'); }}>
              <div className="profile-stat-num">{visitingPlace ? 1 : 0}</div>
              <div className="profile-stat-label">Visiting</div>
            </div>
          </div>
        </div>

        {/* Wishlist thumbnails */}
        {wishlist.length > 0 && (
          <div className="profile-section">
            <div className="profile-section-title">Wishlist Preview</div>
            <div className="profile-thumbnails">
              {wishlist.slice(0, 4).map(p => (
                p.imageUrl
                  ? <img key={p._id} src={p.imageUrl} alt={p.name} className="profile-thumb" />
                  : <div key={p._id} className="profile-thumb-fallback">📍</div>
              ))}
              {wishlist.length > 4 && (
                <div className="profile-thumb-more">+{wishlist.length - 4}</div>
              )}
            </div>
          </div>
        )}

        {/* Currently visiting */}
        {visitingPlace && (
          <div className="profile-section">
            <div className="profile-section-title">Currently Visiting</div>
            <div style={{ display:'flex', alignItems:'center', gap:10, cursor:'pointer' }}
              onClick={() => { onClose(); navigate('/visiting'); }}>
              {visitingPlace.imageUrl
                ? <img src={visitingPlace.imageUrl} alt={visitingPlace.name} className="profile-thumb" style={{ width:52, height:42 }} />
                : <div className="profile-thumb-fallback" style={{ width:52, height:42 }}>📍</div>
              }
              <div>
                <div style={{ fontSize:'0.88rem', fontWeight:600 }}>{visitingPlace.name}</div>
                <div style={{ fontSize:'0.75rem', color:'var(--text-muted)' }}>{visitingPlace.state}</div>
              </div>
            </div>
          </div>
        )}

        {/* Appearance */}
        <div className="profile-section">
          <div className="profile-section-title">Appearance</div>
          <div className="dark-mode-row">
            <span className="dark-mode-label">
              {dark ? <FiMoon size={15} /> : <FiSun size={15} />}
              {dark ? 'Dark Mode' : 'Light Mode'}
            </span>
            <label className="toggle-switch">
              <input type="checkbox" checked={dark} onChange={handleDarkToggle} />
              <span className="toggle-slider" />
            </label>
          </div>
        </div>

        <div style={{ flex: 1 }} />

        {/* Logout */}
        <button className="profile-logout-btn" onClick={handleLogout}>
          <FiLogOut /> Log Out
        </button>
      </motion.div>
    </motion.div>
  );
}
