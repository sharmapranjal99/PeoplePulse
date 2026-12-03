/* eslint-disable react-refresh/only-export-components */
import { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { authService } from '../services/authService';
import { authEvents, SESSION_EXPIRED } from '../services/api';

const AuthContext = createContext(null);

// Real server-side authentication. The session is an HttpOnly cookie; the
// browser never sees a token or password hash. `checking` is true while the
// existing session is being restored on page load.
export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [checking, setChecking] = useState(true);

  // Session restoration on load
  useEffect(() => {
    let active = true;
    authService
      .getCurrentUser()
      .then((current) => { if (active) setUser(current); })
      .catch(() => { if (active) setUser(null); })
      .finally(() => { if (active) setChecking(false); });
    return () => { active = false; };
  }, []);

  // Any authenticated request rejected with 401 → back to the login page
  useEffect(() => {
    const onExpired = () => setUser(null);
    authEvents.addEventListener(SESSION_EXPIRED, onExpired);
    return () => authEvents.removeEventListener(SESSION_EXPIRED, onExpired);
  }, []);

  const signup = useCallback(async ({ name, email, organization, password, confirmPassword }) => {
    const created = await authService.register({ name, email, organization, password, confirmPassword });
    setUser(created);
    return created;
  }, []);

  const login = useCallback(async (email, password) => {
    const signedIn = await authService.login({ email, password });
    setUser(signedIn);
    return signedIn;
  }, []);

  const logout = useCallback(async () => {
    try {
      await authService.logout();
    } finally {
      setUser(null); // always leave the UI signed out, even if the network failed
    }
  }, []);

  // Applies the user returned by the server after a profile change (Settings)
  const setSessionUser = useCallback((nextUser) => {
    if (nextUser) setUser(nextUser);
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        checking,
        isAuthenticated: !!user,
        signup,
        login,
        logout,
        setSessionUser,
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
