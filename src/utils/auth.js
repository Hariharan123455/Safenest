import AsyncStorage from '@react-native-async-storage/async-storage';
import { API_BASE_URL } from '@/constants/api';

const SESSION_KEY = 'safenest_auth_session';

export function analyzeRoleFromEmail(email) {
  if (!email) return 'customer';
  const lower = email.trim().toLowerCase();
  if (lower.includes('admin')) return 'admin';
  if (lower.includes('worker')) return 'worker';
  return 'customer';
}

export const setLocalSession = async (sessionData) => {
  try {
    await AsyncStorage.setItem(SESSION_KEY, JSON.stringify(sessionData));
  } catch (e) {
    console.error('Error saving session', e);
  }
};

export const getLocalSession = async () => {
  try {
    const data = await AsyncStorage.getItem(SESSION_KEY);
    return data ? JSON.parse(data) : null;
  } catch (e) {
    console.error('Error reading session', e);
    return null;
  }
};

export const clearLocalSession = async () => {
  try {
    await AsyncStorage.removeItem(SESSION_KEY);
  } catch (e) {
    console.error('Error clearing session', e);
  }
};

export const customAuth = {
  signInWithPassword: async ({ email, password }) => {
    let response;
    try {
      response = await fetch(`${API_BASE_URL}/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password })
      });
    } catch (err) {
      // Offline fallback: if backend cannot be reached, simulate smart role auth locally
      console.warn('Network auth failed, falling back to local smart auth:', err.message);
      const role = analyzeRoleFromEmail(email);
      const normalizedEmail = email.trim().toLowerCase();
      const fallbackSession = {
        access_token: 'local-token-' + Date.now(),
        user: {
          id: 'u_' + role,
          email: normalizedEmail,
          name: normalizedEmail.split('@')[0],
          role: role,
          user_metadata: { role, name: normalizedEmail.split('@')[0] }
        }
      };
      await setLocalSession(fallbackSession);
      return { data: { session: fallbackSession, user: fallbackSession.user } };
    }
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || 'Login failed');
    await setLocalSession(data.session);
    return { data };
  },
  
  signUp: async ({ email, password, options }) => {
    let response;
    try {
      response = await fetch(`${API_BASE_URL}/auth/signup`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email,
          password,
          role: options?.data?.role || analyzeRoleFromEmail(email)
        })
      });
    } catch (err) {
      console.warn('Network signup failed, fallback:', err.message);
      const role = options?.data?.role || analyzeRoleFromEmail(email);
      const normalizedEmail = email.trim().toLowerCase();
      const fallbackSession = {
        access_token: 'local-token-' + Date.now(),
        user: {
          id: 'u_' + Date.now(),
          email: normalizedEmail,
          name: normalizedEmail.split('@')[0],
          role: role,
          user_metadata: { role, name: normalizedEmail.split('@')[0] }
        }
      };
      await setLocalSession(fallbackSession);
      return { data: { session: fallbackSession, user: fallbackSession.user } };
    }
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || 'Signup failed');
    await setLocalSession(data.session);
    return { data };
  },

  signInWithOtp: async ({ phone }) => {
    const response = await fetch(`${API_BASE_URL}/auth/otp/request`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ phone })
    });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || 'Failed to send OTP');
    return { data };
  },

  verifyOtp: async ({ phone, token, type, role }) => {
    const response = await fetch(`${API_BASE_URL}/auth/otp/verify`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ phone, token, role })
    });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || 'Invalid OTP');
    await setLocalSession(data.session);
    return { data };
  },

  signOut: async () => {
    await clearLocalSession();
  },

  getSession: async () => {
    const session = await getLocalSession();
    return { data: { session } };
  }
};

export async function authFetch(url, options = {}) {
  const session = await getLocalSession();
  const token = session?.access_token;
  const headers = { ...(options.headers || {}) };
  if (token && !headers.Authorization && !headers.authorization) {
    headers.Authorization = `Bearer ${token}`;
  }
  return fetch(url, { ...options, headers });
}
