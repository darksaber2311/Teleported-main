import axios from 'axios';

const api = axios.create({
  baseURL: process.env.REACT_APP_API_URL || 'http://localhost:5000/api',
});

// Attach JWT from localStorage synchronously on every request so protected calls
// never race ahead of React effect-based header initialization.
api.interceptors.request.use(
  (config) => {
    const token = localStorage.getItem('tp_token');
    if (token) {
      config.headers = config.headers || {};
      config.headers.Authorization = `Bearer ${token}`;
    } else if (config.headers && config.headers.Authorization) {
      delete config.headers.Authorization;
    }
    return config;
  },
  (error) => Promise.reject(error)
);

// Handle expired/invalid tokens (HTTP 401) once without redirect loops.
api.interceptors.response.use(
  (response) => response,
  (error) => {
    const status = error.response?.status;
    const requestUrl = error.config?.url || '';
    const isAuthRequest = requestUrl.includes('/auth/login') || requestUrl.includes('/auth/signup');

    if (status === 401 && !isAuthRequest) {
      const hadToken = Boolean(localStorage.getItem('tp_token'));
      if (hadToken) {
        localStorage.removeItem('tp_token');
        localStorage.removeItem('tp_user');
        delete api.defaults.headers.common['Authorization'];
        window.dispatchEvent(new CustomEvent('auth:unauthorized'));
      }
    }

    return Promise.reject(error);
  }
);

export default api;
