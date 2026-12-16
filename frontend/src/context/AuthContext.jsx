import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import api from '../api/axios';

const AuthContext = createContext();

export const useAuth = () => useContext(AuthContext);

export const MAX_CACHED_AVATAR_LENGTH = 220 * 1024;

export function safePersistUser(userData) {
  if (!userData) return;
  const { profilePic, ...minimalUser } = userData;
  const shouldCacheAvatar =
    typeof profilePic === 'string' && profilePic.length <= MAX_CACHED_AVATAR_LENGTH;
  const payload = shouldCacheAvatar ? userData : minimalUser;

  try {
    localStorage.setItem('tp_user', JSON.stringify(payload));
  } catch {
    // Fallback to minimal user metadata when localStorage quota is full
    try {
      localStorage.setItem('tp_user', JSON.stringify(minimalUser));
    } catch {
      // Ignore storage errors; keep in-memory state and server data intact
    }
  }
}

export const AuthProvider = ({ children }) => {
  const [token, setToken] = useState(() => {
    let storedToken = null;
    try {
      storedToken = localStorage.getItem('tp_token') || null;
    } catch {
      storedToken = null;
    }
    if (storedToken) {
      api.defaults.headers.common['Authorization'] = `Bearer ${storedToken}`;
    }
    return storedToken;
  });
  const [user, setUser] = useState(() => {
    try { return JSON.parse(localStorage.getItem('tp_user')) || null; } catch { return null; }
  });

  const login = useCallback((tok, userData) => {
    try {
      localStorage.setItem('tp_token', tok);
    } catch {
      try {
        localStorage.removeItem('tp_user');
        localStorage.setItem('tp_token', tok);
      } catch {
        // Keep in-memory token state working even if storage is unavailable
      }
    }
    safePersistUser(userData);
    api.defaults.headers.common['Authorization'] = `Bearer ${tok}`;
    setToken(tok);
    setUser(userData);
  }, []);

  const logout = useCallback(() => {
    try {
      localStorage.removeItem('tp_token');
      localStorage.removeItem('tp_user');
    } catch {
      // Ignore storage errors during logout
    }
    delete api.defaults.headers.common['Authorization'];
    setToken(null);
    setUser(null);
  }, []);

  const updateUser = useCallback((data) => {
    setUser((prev) => {
      const updated = { ...(prev || {}), ...data };
      safePersistUser(updated);
      return updated;
    });
  }, []);

  useEffect(() => {
    if (token) {
      api.defaults.headers.common['Authorization'] = `Bearer ${token}`;
    } else {
      delete api.defaults.headers.common['Authorization'];
    }
  }, [token]);

  useEffect(() => {
    const handleUnauthorized = () => {
      logout();
    };
    window.addEventListener('auth:unauthorized', handleUnauthorized);
    return () => window.removeEventListener('auth:unauthorized', handleUnauthorized);
  }, [logout]);

  return (
    <AuthContext.Provider value={{ token, user, login, logout, updateUser, isAuthenticated: !!token }}>
      {children}
    </AuthContext.Provider>
  );
};
