import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import apiClient, {
  clearStoredToken,
  getStoredToken,
  setStoredToken,
  setUnauthorizedHandler,
} from '../api/client';
import { getDashboardPath } from '../utils/roleRedirect';
import { AuthContext } from '../hooks/useAuth';

export function AuthProvider({ children }) {
  const navigate = useNavigate();
  const [token, setToken] = useState(() => getStoredToken());
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(() => Boolean(getStoredToken()));
  const [authError, setAuthError] = useState(null);

  const logout = useCallback(
    (errorMessage = null) => {
      clearStoredToken();
      setToken(null);
      setUser(null);
      setAuthError(typeof errorMessage === 'string' ? errorMessage : null);
      navigate('/login', { replace: true });
    },
    [navigate]
  );

  useEffect(() => {
    setUnauthorizedHandler((message = null) => {
      clearStoredToken();
      setToken(null);
      setUser(null);
      if (typeof message === 'string' && message) {
        setAuthError(message);
      }
      navigate('/login', { replace: true });
    });

    return () => setUnauthorizedHandler(null);
  }, [navigate]);

  useEffect(() => {
    const existingToken = getStoredToken();
    if (!existingToken) {
      return;
    }

    let cancelled = false;

    apiClient
      .get('/auth/me')
      .then((response) => {
        if (cancelled) return;
        const fetchedUser = response.data?.user;
        if (!fetchedUser || !getDashboardPath(fetchedUser.role)) {
          clearStoredToken();
          setToken(null);
          setUser(null);
          setAuthError('Unable to determine dashboard for your account role.');
          return;
        }
        setUser(fetchedUser);
      })
      .catch(() => {
        if (cancelled) return;
        clearStoredToken();
        setToken(null);
        setUser(null);
      })
      .finally(() => {
        if (!cancelled) {
          setLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, []);

  const login = useCallback(async (email, password) => {
    setAuthError(null);
    const response = await apiClient.post('/auth/login', { email, password });
    const { token: newToken, user: loggedInUser } = response.data || {};

    if (!newToken || !loggedInUser || !getDashboardPath(loggedInUser.role)) {
      clearStoredToken();
      setToken(null);
      setUser(null);
      const roleError = 'Unable to determine dashboard for your account role.';
      setAuthError(roleError);
      throw new Error(roleError);
    }

    setStoredToken(newToken);
    setToken(newToken);
    setUser(loggedInUser);
    return loggedInUser;
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        loading,
        authError,
        setAuthError,
        login,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}
