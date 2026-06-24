import React from 'react';
import { Navigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

const ProtectedRoute = ({ children }) => {
  const { isAuthenticated } = useAuth();
  
  // Fallback check: if context says not authenticated but token exists in sessionStorage,
  // allow access (handles race condition during signin)
  const hasToken = !!sessionStorage.getItem('authToken');
  const isAuth = isAuthenticated || hasToken;
  
  return isAuth ? children : <Navigate to="/signin" replace />;
};

export default ProtectedRoute;
