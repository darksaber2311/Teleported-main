import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import api from '../api/axios';
import { useAuth } from './AuthContext';

const PlacesContext = createContext();
export const usePlaces = () => useContext(PlacesContext);

export const PlacesProvider = ({ children }) => {
  const { isAuthenticated, updateUser } = useAuth();
  const [wishlist,  setWishlist]  = useState([]);
  const [visited,   setVisited]   = useState([]);
  const [visiting,  setVisiting]  = useState(null);
  const [loading,   setLoading]   = useState(false);

  const fetchProfile = useCallback(async () => {
    if (!isAuthenticated) {
      setWishlist([]);
      setVisited([]);
      setVisiting(null);
      return;
    }
    try {
      setLoading(true);
      const { data } = await api.get('/user/profile');
      setWishlist(data.wishlist  || []);
      setVisited(data.visited   || []);
      setVisiting(data.visiting || null);
      if (data && data._id) {
        updateUser({
          id: data._id,
          username: data.username,
          email: data.email,
          profilePic: data.profilePic || '',
          darkMode: data.darkMode,
        });
      }
    } catch (err) {
      console.error('fetchProfile error', err);
    } finally {
      setLoading(false);
    }
  }, [isAuthenticated, updateUser]);

  useEffect(() => { fetchProfile(); }, [fetchProfile]);

  const toggleWishlist = async (placeId) => {
    try {
      const { data } = await api.put(`/user/wishlist/${placeId}`);
      setWishlist(data.wishlist  || []);
      setVisited(data.visited   || []);
    } catch (err) { console.error(err); }
  };

  const toggleVisited = async (placeId) => {
    try {
      const { data } = await api.put(`/user/visited/${placeId}`);
      setWishlist(data.wishlist  || []);
      setVisited(data.visited   || []);
    } catch (err) { console.error(err); }
  };

  const startVisiting = async (placeId, startDate) => {
    try {
      const { data } = await api.put('/user/visiting', { placeId, startDate });
      setVisiting(data);
    } catch (err) { console.error(err); }
  };

  const stopVisiting = async () => {
    try {
      await api.put('/user/visiting', { placeId: null });
      setVisiting(null);
      // Re-fetch profile so visited list reflects the newly added place
      await fetchProfile();
    } catch (err) { console.error(err); }
  };

  const updateDay = async (dayData) => {
    try {
      const { data } = await api.put('/user/visiting/day', dayData);
      setVisiting(data);
    } catch (err) { console.error(err); }
  };

  const isWishlisted = (id) => wishlist.some(p => (p._id || p) === id);
  const isVisited    = (id) => visited.some(p  => (p._id || p) === id);

  return (
    <PlacesContext.Provider value={{
      wishlist, visited, visiting, loading,
      toggleWishlist, toggleVisited,
      startVisiting, stopVisiting, updateDay,
      isWishlisted, isVisited, fetchProfile,
    }}>
      {children}
    </PlacesContext.Provider>
  );
};
