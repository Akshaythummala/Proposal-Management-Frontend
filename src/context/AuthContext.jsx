import React, { createContext, useContext, useEffect, useState } from 'react';

const AuthContext = createContext();

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};

export const AuthProvider = ({ children }) => {
  // Initialize synchronously from sessionStorage
  const [isAuthenticated, setIsAuthenticated] = useState(() => !!sessionStorage.getItem('authToken'));

  // Keep state in sync if token changes in another tab
  useEffect(() => {
    const onStorage = (e) => {
      if (e.key === 'authToken') {
        setIsAuthenticated(!!sessionStorage.getItem('authToken'));
      }
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  const signIn = () => {
    setIsAuthenticated(true);
  };

  const signOut = () => {
    setIsAuthenticated(false);
    sessionStorage.removeItem('authToken');
  };

  const value = {
    isAuthenticated,
    signIn,
    signOut
  };

  return (
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  );
};
