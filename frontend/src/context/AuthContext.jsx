/* eslint-disable react-refresh/only-export-components */
import { createContext, useContext, useState, useEffect } from 'react';
import { validateProfileUpdate, isSameAccount } from '../utils/profile';

const AuthContext = createContext(null);

// Lightweight client-side password hash simulation (never store plaintext passwords)
const hashPassword = (password) => {
  let hash = 0;
  const str = password + '_peoplepulse_salt_2026';
  for (let i = 0; i < str.length; i++) {
    const char = str.charCodeAt(i);
    hash = (hash << 5) - hash + char;
    hash |= 0;
  }
  return 'pp_hash_' + Math.abs(hash).toString(36);
};

export function AuthProvider({ children }) {
  // Current logged in user session (no passwords stored)
  const [user, setUser] = useState(() => {
    try {
      const stored = localStorage.getItem('peoplepulse_session');
      return stored ? JSON.parse(stored) : null;
    } catch {
      return null;
    }
  });

  // Registered organization accounts
  const [accounts, setAccounts] = useState(() => {
    try {
      const stored = localStorage.getItem('peoplepulse_registered_accounts');
      return stored ? JSON.parse(stored) : [];
    } catch {
      return [];
    }
  });

  // Persist registered accounts
  useEffect(() => {
    try {
      localStorage.setItem('peoplepulse_registered_accounts', JSON.stringify(accounts));
    } catch (err) {
      console.error('Failed to persist accounts:', err);
    }
  }, [accounts]);

  // Signup with validation
  const signup = ({ name, email, organization, password, confirmPassword }) => {
    const cleanName = (name || '').trim();
    const cleanEmail = (email || '').trim().toLowerCase();
    const cleanOrg = (organization || '').trim();

    if (!cleanName) throw new Error('Full Name is required.');
    if (!cleanEmail) throw new Error('Work Email is required.');
    if (!/\S+@\S+\.\S+/.test(cleanEmail)) throw new Error('Please enter a valid work email address.');
    if (!cleanOrg) throw new Error('Organization Name is required.');
    if (!password || password.length < 6) throw new Error('Password must be at least 6 characters.');
    if (password !== confirmPassword) throw new Error('Passwords do not match.');

    // Check for existing account
    const existing = accounts.find((acc) => acc.email.toLowerCase() === cleanEmail);
    if (existing) {
      throw new Error('An account with this email address already exists. Please log in.');
    }

    const orgId = 'org_' + cleanOrg.toLowerCase().replace(/[^a-z0-9]/g, '_') + '_' + Math.random().toString(36).substring(2, 6);

    const newAccount = {
      id: `usr_${Date.now()}`,
      name: cleanName,
      email: cleanEmail,
      organization: cleanOrg,
      orgId,
      role: 'HR Administrator',
      passwordHash: hashPassword(password),
      createdAt: new Date().toISOString(),
    };

    const updated = [...accounts, newAccount];
    setAccounts(updated);
    localStorage.setItem('peoplepulse_registered_accounts', JSON.stringify(updated));

    // Create session (omitting password hash)
    const sessionData = {
      id: newAccount.id,
      name: newAccount.name,
      email: newAccount.email,
      organization: newAccount.organization,
      orgId: newAccount.orgId,
      role: newAccount.role,
    };

    setUser(sessionData);
    localStorage.setItem('peoplepulse_session', JSON.stringify(sessionData));
    return sessionData;
  };

  // Login verifying registered credentials
  const login = (email, password) => {
    const cleanEmail = (email || '').trim().toLowerCase();
    if (!cleanEmail) throw new Error('Email address is required.');
    if (!password) throw new Error('Password is required.');

    const found = accounts.find((acc) => acc.email.toLowerCase() === cleanEmail);
    if (!found) {
      throw new Error('No account found with this email. Please register your organization first.');
    }

    const inputHash = hashPassword(password);
    if (found.passwordHash !== inputHash) {
      throw new Error('Invalid email or password. Please verify your credentials.');
    }

    // Session strictly without password
    const sessionData = {
      id: found.id,
      name: found.name,
      email: found.email,
      organization: found.organization,
      orgId: found.orgId,
      role: found.role || 'HR Administrator',
    };

    setUser(sessionData);
    localStorage.setItem('peoplepulse_session', JSON.stringify(sessionData));
    return sessionData;
  };

  const logout = () => {
    setUser(null);
    localStorage.removeItem('peoplepulse_session');
  };

  // Validates BEFORE any change (throws on invalid input, leaving session and
  // accounts untouched). Account id and orgId are never changed. Returns the list
  // of changed fields; nothing is written when nothing changed.
  const updateUserProfile = (fields) => {
    const { updates, changedFields } = validateProfileUpdate(user, fields, accounts);
    if (changedFields.length === 0) return [];

    const updated = { ...user, ...updates };
    setUser(updated);
    localStorage.setItem('peoplepulse_session', JSON.stringify(updated));

    // Update in registered accounts array too
    setAccounts((prev) =>
      prev.map((acc) => (isSameAccount(acc, user) ? { ...acc, ...updates } : acc))
    );
    return changedFields;
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        isAuthenticated: !!user,
        signup,
        login,
        logout,
        updateUserProfile,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
