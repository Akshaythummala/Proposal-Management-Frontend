import React, { useState } from 'react';
import newWatermark from '../assets/new_watermark.png';
import { LogIn, Eye, EyeOff, Loader2 } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { API_ENDPOINTS, apiCall } from '../config/api';

const SignIn = () => {
  const navigate = useNavigate();
  const { signIn } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [fieldErrors, setFieldErrors] = useState({
    email: '',
    password: ''
  });
  const [touched, setTouched] = useState({
    email: false,
    password: false
  });

  // Validation functions
  const validateEmail = (email) => {
    if (!email || !email.trim()) {
      return 'This field is required';
    }
    const emailRegex = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/;
    if (!emailRegex.test(email.trim())) {
      return 'Please enter a valid email address';
    }
    return '';
  };

  const validatePassword = (password) => {
    if (!password || !password.trim()) {
      return 'This field is required';
    }
    return '';
  };

  const handleInputChange = (field, value) => {
    if (field === 'email') {
      setEmail(value);
      setFieldErrors(prev => ({ ...prev, email: validateEmail(value) }));
    } else if (field === 'password') {
      setPassword(value);
      setFieldErrors(prev => ({ ...prev, password: validatePassword(value) }));
    }
  };

  const handleBlur = (field, value) => {
    setTouched(prev => ({ ...prev, [field]: true }));
    if (field === 'email') {
      setFieldErrors(prev => ({ ...prev, email: validateEmail(value) }));
    } else if (field === 'password') {
      setFieldErrors(prev => ({ ...prev, password: validatePassword(value) }));
    }
  };

  const onSubmit = async (e) => {
    e.preventDefault();
    
    // Mark all fields as touched
    setTouched({ email: true, password: true });
    
    // Validate all fields
    const emailError = validateEmail(email);
    const passwordError = validatePassword(password);
    setFieldErrors({ email: emailError, password: passwordError });
    
    // Check if there are any validation errors
    if (emailError || passwordError) {
      setError('Please correct the highlighted field(s) below and try again.');
      return;
    }
    
    setError('');
    setLoading(true);
    try {
      // Try URL-encoded form data
      const formData = new URLSearchParams();
      formData.append('username', email);
      formData.append('password', password);
      
      // Make API call to sign in using the centralized API configuration
      const response = await apiCall(API_ENDPOINTS.SIGN_IN, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
          'Accept': 'application/json',
        },
        body: formData.toString(),
      });
      
      // Store token in session storage (session-scoped auth)
      const token = response?.token || response?.access_token;
      const tokenType = (response?.token_type || 'Bearer').trim();
      if (token) {
        sessionStorage.setItem('authToken', token);
        sessionStorage.setItem('authScheme', tokenType);
      }
      
      // Update auth state first
      signIn();
      
      // Use setTimeout to ensure state update propagates before navigation
      // This prevents race condition where ProtectedRoute checks auth before state updates
      setTimeout(() => {
      navigate('/dashboard');
      }, 0);
    } catch (error) {
      console.error('Sign in failed:', error);
      
      // Use the error message from the backend if available (apiCall now extracts detail from response)
      // Otherwise provide fallback messages based on error type
      if (error.message && (
        error.message.includes('deactivated') || 
        error.message.includes('contact an administrator') ||
        error.message.includes('Your account has been')
      )) {
        // Show backend message for deactivated accounts
        setError(error.message);
      } else if (error.message.includes('404')) {
        setError('API endpoint not found. Please check the backend server.');
      } else if (error.message.includes('401') || error.message.includes('Incorrect email or password')) {
        setError('Invalid email or password.');
      } else if (error.message.includes('403')) {
        // Use backend message if available, otherwise generic
        setError(error.message || 'Access denied. Please contact your administrator.');
      } else if (error.message.includes('422')) {
        setError('Invalid input data. Please check your credentials.');
      } else if (error.message.includes('500')) {
        setError('Server error. Please try again later.');
      } else if (error.message.includes('NetworkError') || error.message.includes('Failed to fetch')) {
        setError('Unable to connect to server. Please check your internet connection.');
      } else {
        // Use the error message from backend if it's a meaningful message
        setError(error.message || 'Sign in failed. Please try again.');
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="auth-page">
      <div className="auth-card">
        <div className="auth-logo">
          <div className="logo-icon" aria-label="Logo">
            <img src={newWatermark} alt="Logo" style={{ maxWidth: '100%', maxHeight: '100%', objectFit: 'contain' }} />
          </div>
          <div>
            <div className="logo-title">Proposal System</div>
            <div className="logo-subtitle">Proposal System</div>
          </div>
        </div>

        <h1 className="auth-title">Sign in to your account</h1>

        <form onSubmit={onSubmit} className="auth-form">
          {error && <div className="error-message">{error}</div>}
          <div className="form-group">
            <label className="auth-label">Email</label>
            <input 
              className={`auth-input ${touched.email && fieldErrors.email ? 'auth-input-error' : ''}`}
              type="email" 
              value={email} 
              onChange={(e) => handleInputChange('email', e.target.value)}
              onBlur={(e) => handleBlur('email', e.target.value)}
              placeholder="you@example.com" 
              required 
            />
            {touched.email && fieldErrors.email && (
              <div className="field-error-message">{fieldErrors.email}</div>
            )}
          </div>

          <div className="form-group">
            <label className="auth-label">Password</label>
            <div className="password-input-container">
              <input 
                className={`auth-input ${touched.password && fieldErrors.password ? 'auth-input-error' : ''}`} 
                type={showPassword ? "text" : "password"} 
                value={password} 
                onChange={(e) => handleInputChange('password', e.target.value)} 
                onBlur={(e) => handleBlur('password', e.target.value)}
                placeholder="••••••••" 
                required 
              />
              <button
                type="button"
                className="password-toggle-btn"
                onClick={() => setShowPassword(!showPassword)}
              >
                {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
              </button>
            </div>
            {touched.password && fieldErrors.password && (
              <div className="field-error-message">{fieldErrors.password}</div>
            )}
          </div>

          <button 
            className="create-btn gradient-btn auth-submit-btn" 
            type="submit"
            disabled={loading}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 8,
              opacity: loading ? 0.7 : 1,
              cursor: loading ? 'not-allowed' : 'pointer'
            }}
          >
            {loading ? (
              <Loader2 size={16} className="animate-spin" />
            ) : (
              <LogIn size={16} />
            )}
            {loading ? 'Signing In...' : 'Sign In'}
          </button>
          <div style={{ display: 'flex', justifyContent: 'center', marginTop: 8 }}>
            <button
              type="button"
              className="btn-link-small"
              onClick={() => window.location.assign('/reset-password')}
            >
              Reset Password
            </button>
          </div>
        </form>

      </div>
    </div>
  );
};

export default SignIn;


