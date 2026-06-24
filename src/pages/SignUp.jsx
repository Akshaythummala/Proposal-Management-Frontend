import React, { useMemo, useState, useEffect } from 'react';
import newWatermark from '../assets/new_watermark.png';
import { UserPlus, Loader2, Eye, EyeOff, Check, X } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { API_ENDPOINTS, apiCall } from '../config/api';

const SignUp = () => {
  const navigate = useNavigate();
  const { signIn } = useAuth();
  const [formData, setFormData] = useState({
    first_name: '',
    last_name: '',
    email: '',
    password: '',
    confirm_password: ''
  });
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [fieldErrors, setFieldErrors] = useState({
    first_name: '',
    last_name: '',
    email: '',
    password: '',
    confirm_password: ''
  });
  const [touched, setTouched] = useState({
    first_name: false,
    last_name: false,
    email: false,
    password: false,
    confirm_password: false
  });
  const [emailExists, setEmailExists] = useState(null); // null = not checked, true = exists, false = available
  const [isCheckingEmail, setIsCheckingEmail] = useState(false);

  // Validation functions
  const validateName = (name) => {
    if (!name || !name.trim()) {
      return 'This field is required';
    }
    const trimmed = name.trim();
    if (trimmed.length < 2) {
      return 'Must be at least 2 characters';
    }
    if (trimmed.length > 50) {
      return 'Must not exceed 50 characters';
    }
    if (!/^[a-zA-Z\s\-']+$/.test(trimmed)) {
      return 'Only letters, spaces, hyphens, and apostrophes are allowed';
    }
    return '';
  };

  const validateEmail = (email) => {
    if (!email || !email.trim()) {
      return 'This field is required';
    }
    const trimmed = email.trim();
    // Email format validation
    const emailRegex = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/;
    if (!emailRegex.test(trimmed)) {
      return 'Please enter a valid email address';
    }
    // Email domain validation removed - accept any valid email
    return '';
  };

  // Debounced email check function
  const checkEmailAvailability = async (email) => {
    if (!email || !email.trim()) {
      setEmailExists(null);
      setFieldErrors(prev => ({ ...prev, email: '' }));
      return;
    }

    setIsCheckingEmail(true);
    try {
      const response = await apiCall(API_ENDPOINTS.CHECK_EMAIL, {
        method: 'POST',
        body: JSON.stringify({ email: email.trim() })
      });
      setEmailExists(response.exists);
      
      // Update field error based on email existence
      if (response.exists) {
        setFieldErrors(prev => ({
          ...prev,
          email: 'This email is already registered'
        }));
      } else {
        setFieldErrors(prev => ({
          ...prev,
          email: ''
        }));
      }
    } catch (err) {
      console.error('Error checking email:', err);
      // On error, don't block the user
      setEmailExists(null);
      setFieldErrors(prev => ({ ...prev, email: '' }));
    } finally {
      setIsCheckingEmail(false);
    }
  };

  // Use debounce for email checking
  const emailCheckTimeoutRef = React.useRef(null);

  // Cleanup timeout on unmount
  useEffect(() => {
    return () => {
      if (emailCheckTimeoutRef.current) {
        clearTimeout(emailCheckTimeoutRef.current);
      }
    };
  }, []);

  const validatePassword = (password) => {
    if (!password || !password.trim()) {
      return 'This field is required';
    }
    if (password.length < 8) {
      return 'Must be at least 8 characters';
    }
    if (password.length > 128) {
      return 'Must not exceed 128 characters';
    }
    if (!/[A-Z]/.test(password)) {
      return 'Must contain at least one uppercase letter';
    }
    if (!/[a-z]/.test(password)) {
      return 'Must contain at least one lowercase letter';
    }
    if (!/[0-9]/.test(password)) {
      return 'Must contain at least one number';
    }
    if (!/[!@#$%^&*(),.?":{}|<>]/.test(password)) {
      return 'Must contain at least one special character (!@#$%^&*(),.?":{}|<>)';
    }
    return '';
  };

  const validateConfirmPassword = (confirmPassword, password) => {
    if (!confirmPassword || !confirmPassword.trim()) {
      return 'This field is required';
    }
    if (confirmPassword !== password) {
      return 'Passwords do not match';
    }
    return '';
  };

  const handleInputChange = (e) => {
    const { name, value, type, checked } = e.target;
    setFormData(prev => ({
      ...prev,
      [name]: type === 'checkbox' ? checked : value
    }));

    // Validate on change
    let error = '';
    if (name === 'first_name' || name === 'last_name') {
      error = validateName(value);
      setFieldErrors(prev => ({ ...prev, [name]: error }));
    } else if (name === 'email') {
      // Only validate format, existence will be checked via API
      error = validateEmail(value);
      
      // Set format validation error immediately
      setFieldErrors(prev => ({ ...prev, email: error }));
      
      // Clear previous timeout
      if (emailCheckTimeoutRef.current) {
        clearTimeout(emailCheckTimeoutRef.current);
      }
      
      // If format is valid, check availability after debounce
      if (!error) {
        emailCheckTimeoutRef.current = setTimeout(() => {
          checkEmailAvailability(value);
        }, 500); // 500ms debounce
      } else {
        // If format is invalid, clear the existence check
        setEmailExists(null);
      }
    } else if (name === 'password') {
      error = validatePassword(value);
      setFieldErrors(prev => ({ ...prev, [name]: error }));
      
      // If password changed and confirm_password is touched, re-validate it
      if (touched.confirm_password) {
        const confirmError = validateConfirmPassword(formData.confirm_password, value);
        setFieldErrors(prev => ({ ...prev, confirm_password: confirmError }));
      }
    } else if (name === 'confirm_password') {
      error = validateConfirmPassword(value, formData.password);
      setFieldErrors(prev => ({ ...prev, [name]: error }));
    }
  };

  const handleBlur = (e) => {
    const { name, value } = e.target;
    setTouched(prev => ({
      ...prev,
      [name]: true
    }));
    
    // If email field, check availability immediately
    if (name === 'email' && value) {
      const emailError = validateEmail(value);
      if (!emailError) {
        // Clear any existing timeout and check immediately
        if (emailCheckTimeoutRef.current) {
          clearTimeout(emailCheckTimeoutRef.current);
        }
        checkEmailAvailability(value);
      }
    }
  };

  const onSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSuccess('');
    
    // Mark all fields as touched
    setTouched({
      first_name: true,
      last_name: true,
      email: true,
      password: true,
      confirm_password: true
    });

    // Validate all fields
    const errors = {
      first_name: validateName(formData.first_name),
      last_name: validateName(formData.last_name),
      email: validateEmail(formData.email),
      password: validatePassword(formData.password),
      confirm_password: validateConfirmPassword(formData.confirm_password, formData.password)
    };

    setFieldErrors(errors);

    // Check if there are any errors
    const hasErrors = Object.values(errors).some(error => error !== '');
    if (hasErrors) {
      // Count how many errors and show a helpful message
      const errorCount = Object.values(errors).filter(error => error !== '').length;
      const errorFields = [];
      if (errors.first_name) errorFields.push('First Name');
      if (errors.last_name) errorFields.push('Last Name');
      if (errors.email) errorFields.push('Email');
      if (errors.password) errorFields.push('Password');
      if (errors.confirm_password) errorFields.push('Confirm Password');
      
      if (errorCount === 1) {
        setError(`Please correct the ${errorFields[0].toLowerCase()} field and try again.`);
      } else {
        setError(`Please correct the highlighted field${errorCount > 1 ? 's' : ''} below and try again.`);
      }
      return;
    }

    setIsLoading(true);

    try {
      // Make API call to create user using the centralized API configuration
      await apiCall(API_ENDPOINTS.SIGN_UP, {
        method: 'POST',
        body: JSON.stringify({
          first_name: formData.first_name,
          last_name: formData.last_name,
          email: formData.email,
          password: formData.password,
          confirm_password: formData.confirm_password
        })
      });

      // Account created successfully: show success and then redirect
      setSuccess('Account created successfully');
      // Redirect to login screen after showing success message
      setTimeout(() => {
        navigate('/signin', { replace: true });
      }, 1500);
    } catch (err) {
      // Check if error is related to duplicate email
      const errorMessage = err?.message || '';
      const errorString = String(errorMessage).toLowerCase();
      
      // Check for common duplicate email error patterns
      // Also check for 400/409/422 status codes with email-related messages
      // 409 is the standard HTTP status for conflicts (duplicate resources)
      const isDuplicateEmail = 
        errorString.includes('email') && (
          errorString.includes('already') ||
          errorString.includes('exists') ||
          errorString.includes('duplicate') ||
          errorString.includes('taken') ||
          errorString.includes('registered')
        ) ||
        ((errorString.includes('400') || errorString.includes('409') || errorString.includes('422')) && errorString.includes('email')) ||
        errorString.includes('409'); // 409 Conflict typically means duplicate email
      
      if (isDuplicateEmail) {
        // Set email field error and mark email as existing
        setFieldErrors(prev => ({
          ...prev,
          email: 'This email is already registered'
        }));
        setEmailExists(true);
        setTouched(prev => ({
          ...prev,
          email: true
        }));
        // Clear generic and success messages since we're showing field-specific error
        setError('');
        setSuccess('');
      } else {
        // For other errors, show generic error message
        setError(errorMessage || 'Failed to create account');
        setSuccess('');
      }
    } finally {
      setIsLoading(false);
    }
  };

  const onFormKeyDown = (e) => {
    if (e.key === 'Enter') {
      // Avoid double-submitting while loading
      if (isLoading) return;
      // Let the form submission handler manage preventDefault and validation
      onSubmit(e);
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

        <h1 className="auth-title">Create your account</h1>

        <form onSubmit={onSubmit} onKeyDown={onFormKeyDown} className="auth-form">
          <div className="form-row">
            <div className="form-group">
              <label className="auth-label">First Name</label>
              <input 
                className={`auth-input ${touched.first_name && fieldErrors.first_name ? 'auth-input-error' : ''}`}
                type="text" 
                name="first_name"
                value={formData.first_name} 
                onChange={handleInputChange}
                onBlur={handleBlur}
                placeholder="John" 
                required 
              />
              {touched.first_name && fieldErrors.first_name && (
                <div className="field-error-message">{fieldErrors.first_name}</div>
              )}
            </div>
            <div className="form-group">
              <label className="auth-label">Last Name</label>
              <input 
                className={`auth-input ${touched.last_name && fieldErrors.last_name ? 'auth-input-error' : ''}`}
                type="text" 
                name="last_name"
                value={formData.last_name} 
                onChange={handleInputChange}
                onBlur={handleBlur}
                placeholder="Doe" 
                required 
              />
              {touched.last_name && fieldErrors.last_name && (
                <div className="field-error-message">{fieldErrors.last_name}</div>
              )}
            </div>
          </div>

          <div className="form-group">
            <label className="auth-label">Email</label>
            <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
              <input 
                className={`auth-input ${touched.email && fieldErrors.email ? 'auth-input-error' : ''} ${emailExists !== null ? (emailExists ? 'auth-input-error' : '') : ''}`}
                type="email" 
                name="email"
                value={formData.email} 
                onChange={handleInputChange}
                onBlur={handleBlur}
                placeholder="john.doe@example.com" 
                required 
                style={{ paddingRight: '40px', width: '100%' }}
              />
              {isCheckingEmail && (
                <div 
                  style={{ position: 'absolute', right: '12px', display: 'flex', alignItems: 'center', pointerEvents: 'none' }}
                  title="Checking email availability..."
                >
                  <Loader2 size={18} className="animate-spin" style={{ color: '#666' }} />
                </div>
              )}
              {!isCheckingEmail && emailExists === false && (
                <div 
                  style={{ position: 'absolute', right: '12px', display: 'flex', alignItems: 'center', cursor: 'pointer' }}
                  title="This email is available"
                >
                  <Check size={18} style={{ color: '#10b981' }} />
                </div>
              )}
              {!isCheckingEmail && emailExists === true && (
                <div 
                  style={{ position: 'absolute', right: '12px', display: 'flex', alignItems: 'center', cursor: 'pointer' }}
                  title="This email is already registered"
                >
                  <X size={18} style={{ color: '#ef4444' }} />
                </div>
              )}
            </div>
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
                name="password"
                value={formData.password} 
                onChange={handleInputChange}
                onBlur={handleBlur}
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

          <div className="form-group">
            <label className="auth-label">Confirm Password</label>
            <div className="password-input-container">
              <input 
                className={`auth-input ${touched.confirm_password && fieldErrors.confirm_password ? 'auth-input-error' : ''}`}
                type={showConfirmPassword ? "text" : "password"} 
                name="confirm_password"
                value={formData.confirm_password} 
                onChange={handleInputChange}
                onBlur={handleBlur}
                placeholder="••••••••" 
                required 
              />
              <button
                type="button"
                className="password-toggle-btn"
                onClick={() => setShowConfirmPassword(!showConfirmPassword)}
              >
                {showConfirmPassword ? <EyeOff size={16} /> : <Eye size={16} />}
              </button>
            </div>
            {touched.confirm_password && fieldErrors.confirm_password && (
              <div className="field-error-message">{fieldErrors.confirm_password}</div>
            )}
          </div>

          

          {success && (
            <div
              role="status"
              aria-live="polite"
              style={{
                position: 'fixed',
                top: 16,
                right: 16,
                zIndex: 1000,
                background: '#10b981',
                color: '#fff',
                padding: '10px 14px',
                borderRadius: 6,
                boxShadow: '0 6px 16px rgba(0,0,0,0.15)',
                fontWeight: 600,
                letterSpacing: 0.2,
                maxWidth: 320
              }}
            >
              {success}
            </div>
          )}

          {error && (
            <div className="error-message">
              {error}
            </div>
          )}

          {(() => {
            const isValidEmail = formData.email && formData.email.trim() && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(formData.email.trim());
            return (
              <button
                className="create-btn gradient-btn auth-submit-btn"
                type="submit"
                disabled={isLoading || !isValidEmail}
                style={{ opacity: (isLoading || !isValidEmail) ? 0.6 : 1, cursor: (isLoading || !isValidEmail) ? 'not-allowed' : 'pointer', pointerEvents: (isLoading || !isValidEmail) ? 'none' : 'auto' }}
                title={!isValidEmail ? 'Please enter a valid email address' : ''}
              >
                {isLoading ? (
                  <>
                    <Loader2 size={16} className="animate-spin" />
                    Creating Account...
                  </>
                ) : (
                  <>
                    <UserPlus size={16} />
                    Create Account
                  </>
                )}
              </button>
            );
          })()}
        </form>

        <div className="auth-footer">
          <span>Already have an account?</span>
          <Link to="/signin">Sign in</Link>
        </div>
      </div>
    </div>
  );
};

export default SignUp;


