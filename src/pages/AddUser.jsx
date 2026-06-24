import React, { useState, useEffect, useRef } from 'react';
import { UserPlus, Loader2, Eye, EyeOff, Check, X, Trash2, UserX, UserCheck, RefreshCw, Shield, ShieldCheck } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { apiCall, API_ENDPOINTS } from '../config/api';
import { formatDateWithFallback } from '../utils/dateUtils';

// Authorized emails for user management
const AUTHORIZED_USER_MANAGERS = ["admin@example.com"];

const AddUser = () => {
  const navigate = useNavigate();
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
  const [emailExists, setEmailExists] = useState(null);
  const [isCheckingEmail, setIsCheckingEmail] = useState(false);
  const [showUsersModal, setShowUsersModal] = useState(false);
  const [users, setUsers] = useState([]);
  const [loadingUsers, setLoadingUsers] = useState(false);
  const [deletingUserId, setDeletingUserId] = useState(null);
  const [togglingUserId, setTogglingUserId] = useState(null);
  const [togglingAdminId, setTogglingAdminId] = useState(null);
  const [checkingAccess, setCheckingAccess] = useState(true);
  const [hasAccess, setHasAccess] = useState(false);
  
  // Use debounce for email checking
  const emailCheckTimeoutRef = useRef(null);
  // Track in-flight API calls to prevent duplicates
  const checkingAccessRef = useRef(false);
  const loadingUsersRef = useRef(false);

  // Check if user has access to this page
  useEffect(() => {
    const checkAccess = async () => {
      // Prevent duplicate calls
      if (checkingAccessRef.current) {
        return;
      }
      
      checkingAccessRef.current = true;
      setCheckingAccess(true);
      try {
        const user = await apiCall(API_ENDPOINTS.GET_CURRENT_USER, { method: 'GET' });
        const userEmail = user?.email?.toLowerCase();
        const isAdmin = user?.is_admin || false;
        if (isAdmin || (userEmail && AUTHORIZED_USER_MANAGERS.some(email => email.toLowerCase() === userEmail))) {
          setHasAccess(true);
        } else {
          // Redirect to dashboard if not authorized
          navigate('/dashboard', { replace: true });
        }
      } catch (err) {
        console.error('Failed to check user access:', err);
        // Redirect to dashboard on error
        navigate('/dashboard', { replace: true });
      } finally {
        setCheckingAccess(false);
        checkingAccessRef.current = false;
      }
    };
    
    checkAccess();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []); // Remove navigate from deps as it's stable

  // Cleanup timeout on unmount
  useEffect(() => {
    return () => {
      if (emailCheckTimeoutRef.current) {
        clearTimeout(emailCheckTimeoutRef.current);
      }
    };
  }, []);

  // Auto-dismiss success and error messages after 5 seconds
  useEffect(() => {
    if (success) {
      const timer = setTimeout(() => {
        setSuccess('');
      }, 5000); // 5 seconds
      return () => clearTimeout(timer);
    }
  }, [success]);

  useEffect(() => {
    if (error) {
      const timer = setTimeout(() => {
        setError('');
      }, 5000); // 5 seconds
      return () => clearTimeout(timer);
    }
  }, [error]);

  const loadUsers = async () => {
    // Prevent duplicate calls
    if (loadingUsersRef.current) {
      return;
    }
    
    loadingUsersRef.current = true;
    setLoadingUsers(true);
    try {
      const data = await apiCall(API_ENDPOINTS.LIST_EMPLOYEES, { method: 'GET' });
      setUsers(Array.isArray(data) ? data : []);
    } catch (err) {
      console.error('Failed to load users:', err);
      setUsers([]);
    } finally {
      setLoadingUsers(false);
      loadingUsersRef.current = false;
    }
  };

  // Listen for view users event from Layout
  useEffect(() => {
    const handleViewUsers = () => {
      setShowUsersModal(true);
      loadUsers();
    };
    
    window.addEventListener('users:view', handleViewUsers);
    return () => {
      window.removeEventListener('users:view', handleViewUsers);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleDeleteUser = async (userId) => {
    if (!confirm('Are you sure you want to delete this user? This action cannot be undone.')) {
      return;
    }
    
    setDeletingUserId(userId);
    try {
      await apiCall(API_ENDPOINTS.DELETE_EMPLOYEE(userId), { method: 'DELETE' });
      await loadUsers(); // Refresh the list
      setSuccess('User deleted successfully');
    } catch (err) {
      setError(err?.message || 'Failed to delete user');
    } finally {
      setDeletingUserId(null);
    }
  };

  const handleToggleStatus = async (userId) => {
    setTogglingUserId(userId);
    try {
      const result = await apiCall(API_ENDPOINTS.TOGGLE_EMPLOYEE_STATUS(userId), { method: 'PATCH' });
      await loadUsers(); // Refresh the list
      setSuccess(result?.message || 'User status updated successfully');
    } catch (err) {
      setError(err?.message || 'Failed to update user status');
    } finally {
      setTogglingUserId(null);
    }
  };

  const handleToggleAdmin = async (userId) => {
    setTogglingAdminId(userId);
    try {
      const result = await apiCall(API_ENDPOINTS.TOGGLE_ADMIN_STATUS(userId), { method: 'PATCH' });
      await loadUsers(); // Refresh the list
      setSuccess(result?.message || 'Admin status updated successfully');
    } catch (err) {
      setError(err?.message || 'Failed to update admin status');
    } finally {
      setTogglingAdminId(null);
    }
  };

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
    const emailRegex = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/;
    if (!emailRegex.test(trimmed)) {
      return 'Please enter a valid email address';
    }
    // Email domain validation removed - accept any valid email
    return '';
  };

  // Check email availability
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
      setEmailExists(null);
      setFieldErrors(prev => ({ ...prev, email: '' }));
    } finally {
      setIsCheckingEmail(false);
    }
  };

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

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData(prev => ({ ...prev, [name]: value }));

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

    const hasErrors = Object.values(errors).some(error => error !== '');
    if (hasErrors) {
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
      await apiCall(API_ENDPOINTS.SIGN_UP, {
        method: 'POST',
        body: JSON.stringify({
          first_name: formData.first_name.trim(),
          last_name: formData.last_name.trim(),
          email: formData.email.trim(),
          password: formData.password,
          confirm_password: formData.confirm_password
        })
      });

      setSuccess('User created successfully');
      // Refresh users list if modal is open
      if (showUsersModal) {
        await loadUsers();
      }
      // Reset form
      setFormData({
        first_name: '',
        last_name: '',
        email: '',
        password: '',
        confirm_password: ''
      });
      setTouched({
        first_name: false,
        last_name: false,
        email: false,
        password: false,
        confirm_password: false
      });
      setFieldErrors({
        first_name: '',
        last_name: '',
        email: '',
        password: '',
        confirm_password: ''
      });
      setEmailExists(null);
    } catch (err) {
      const errorMessage = err?.message || '';
      const errorString = String(errorMessage).toLowerCase();
      
      const isDuplicateEmail = 
        errorString.includes('email') && (
          errorString.includes('already') ||
          errorString.includes('exists') ||
          errorString.includes('duplicate') ||
          errorString.includes('taken') ||
          errorString.includes('registered')
        ) ||
        ((errorString.includes('400') || errorString.includes('409') || errorString.includes('422')) && errorString.includes('email')) ||
        errorString.includes('409');
      
      if (isDuplicateEmail) {
        setFieldErrors(prev => ({
          ...prev,
          email: 'This email is already registered'
        }));
        setEmailExists(true);
        setTouched(prev => ({
          ...prev,
          email: true
        }));
        setError('');
        setSuccess('');
      } else {
        setError(errorMessage || 'Failed to create user');
        setSuccess('');
      }
    } finally {
      setIsLoading(false);
    }
  };

  // Show loading state while checking access
  if (checkingAccess || !hasAccess) {
    return (
      <div style={{ maxWidth: 600, margin: '0 auto', padding: '24px', display: 'flex', justifyContent: 'center', alignItems: 'center', minHeight: '400px' }}>
        <div style={{ textAlign: 'center' }}>
          <Loader2 size={32} className="animate-spin" style={{ margin: '0 auto 16px', color: '#3b82f6' }} />
          <div style={{ color: '#718096', fontSize: '14px' }}>Checking access...</div>
        </div>
      </div>
    );
  }

  return (
    <div style={{ maxWidth: 600, margin: '0 auto', padding: '24px' }}>
      {error && (
        <div style={{
          background: '#fef2f2',
          border: '1px solid #fecaca',
          borderRadius: '8px',
          padding: '12px 16px',
          marginBottom: '24px',
          color: '#dc2626',
          fontSize: '14px',
          display: 'flex',
          alignItems: 'center',
          gap: '8px'
        }}>
          <X size={16} />
          {error}
        </div>
      )}

      {success && (
        <div style={{
          background: '#ecfdf5',
          border: '1px solid #a7f3d0',
          borderRadius: '8px',
          padding: '12px 16px',
          marginBottom: '24px',
          color: '#059669',
          fontSize: '14px',
          display: 'flex',
          alignItems: 'center',
          gap: '8px'
        }}>
          <Check size={16} />
          {success}
        </div>
      )}

      <form onSubmit={onSubmit} style={{ background: '#ffffff', border: '1px solid #e6eaf0', borderRadius: '12px', padding: '24px' }}>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px', marginBottom: '16px' }}>
          <div>
            <label style={{ display: 'block', marginBottom: '8px', fontSize: '14px', fontWeight: 600, color: '#2c3e50' }}>
              First Name *
            </label>
            <input
              type="text"
              name="first_name"
              value={formData.first_name}
              onChange={handleChange}
              onBlur={handleBlur}
              className={`form-input ${fieldErrors.first_name && touched.first_name ? 'error' : ''}`}
              style={{
                width: '100%',
                padding: '10px 12px',
                border: `1px solid ${fieldErrors.first_name && touched.first_name ? '#dc2626' : '#e6eaf0'}`,
                borderRadius: '8px',
                fontSize: '14px'
              }}
            />
            {fieldErrors.first_name && touched.first_name && (
              <div style={{ color: '#dc2626', fontSize: '12px', marginTop: '4px' }}>
                {fieldErrors.first_name}
              </div>
            )}
          </div>

          <div>
            <label style={{ display: 'block', marginBottom: '8px', fontSize: '14px', fontWeight: 600, color: '#2c3e50' }}>
              Last Name *
            </label>
            <input
              type="text"
              name="last_name"
              value={formData.last_name}
              onChange={handleChange}
              onBlur={handleBlur}
              className={`form-input ${fieldErrors.last_name && touched.last_name ? 'error' : ''}`}
              style={{
                width: '100%',
                padding: '10px 12px',
                border: `1px solid ${fieldErrors.last_name && touched.last_name ? '#dc2626' : '#e6eaf0'}`,
                borderRadius: '8px',
                fontSize: '14px'
              }}
            />
            {fieldErrors.last_name && touched.last_name && (
              <div style={{ color: '#dc2626', fontSize: '12px', marginTop: '4px' }}>
                {fieldErrors.last_name}
              </div>
            )}
          </div>
        </div>

        <div style={{ marginBottom: '16px' }}>
          <label style={{ display: 'block', marginBottom: '8px', fontSize: '14px', fontWeight: 600, color: '#2c3e50' }}>
            Email *
          </label>
          <div style={{ position: 'relative' }}>
            <input
              type="email"
              name="email"
              value={formData.email}
              onChange={handleChange}
              onBlur={handleBlur}
              className={`form-input ${fieldErrors.email && touched.email ? 'error' : ''} ${emailExists !== null ? (emailExists ? 'error' : '') : ''}`}
              style={{
                width: '100%',
                padding: '10px 12px',
                paddingRight: (isCheckingEmail || emailExists !== null) ? '40px' : '12px',
                border: `1px solid ${(fieldErrors.email && touched.email) || emailExists === true ? '#dc2626' : '#e6eaf0'}`,
                borderRadius: '8px',
                fontSize: '14px'
              }}
            />
            {isCheckingEmail && (
              <div style={{ position: 'absolute', right: '12px', top: '50%', transform: 'translateY(-50%)', display: 'flex', alignItems: 'center', pointerEvents: 'none' }} title="Checking email availability...">
                <Loader2 size={18} className="animate-spin" style={{ color: '#666' }} />
              </div>
            )}
            {!isCheckingEmail && emailExists === false && (
              <div style={{ position: 'absolute', right: '12px', top: '50%', transform: 'translateY(-50%)', display: 'flex', alignItems: 'center', cursor: 'pointer' }} title="This email is available">
                <Check size={18} style={{ color: '#10b981' }} />
              </div>
            )}
            {!isCheckingEmail && emailExists === true && (
              <div style={{ position: 'absolute', right: '12px', top: '50%', transform: 'translateY(-50%)', display: 'flex', alignItems: 'center', cursor: 'pointer' }} title="This email is already registered">
                <X size={18} style={{ color: '#ef4444' }} />
              </div>
            )}
          </div>
          {fieldErrors.email && touched.email && (
            <div style={{ color: '#dc2626', fontSize: '12px', marginTop: '4px' }}>
              {fieldErrors.email}
            </div>
          )}
        </div>

        <div style={{ marginBottom: '16px' }}>
          <label style={{ display: 'block', marginBottom: '8px', fontSize: '14px', fontWeight: 600, color: '#2c3e50' }}>
            Password *
          </label>
          <div style={{ position: 'relative' }}>
            <input
              type={showPassword ? 'text' : 'password'}
              name="password"
              value={formData.password}
              onChange={handleChange}
              onBlur={handleBlur}
              className={`form-input ${fieldErrors.password && touched.password ? 'error' : ''}`}
              style={{
                width: '100%',
                padding: '10px 12px',
                paddingRight: '40px',
                border: `1px solid ${fieldErrors.password && touched.password ? '#dc2626' : '#e6eaf0'}`,
                borderRadius: '8px',
                fontSize: '14px'
              }}
            />
            <button
              type="button"
              onClick={() => setShowPassword(!showPassword)}
              style={{
                position: 'absolute',
                right: '8px',
                top: '50%',
                transform: 'translateY(-50%)',
                background: 'transparent',
                border: 'none',
                cursor: 'pointer',
                padding: '4px',
                color: '#6b7280'
              }}
            >
              {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
            </button>
          </div>
          {fieldErrors.password && touched.password && (
            <div style={{ color: '#dc2626', fontSize: '12px', marginTop: '4px' }}>
              {fieldErrors.password}
            </div>
          )}
        </div>

        <div style={{ marginBottom: '24px' }}>
          <label style={{ display: 'block', marginBottom: '8px', fontSize: '14px', fontWeight: 600, color: '#2c3e50' }}>
            Confirm Password *
          </label>
          <div style={{ position: 'relative' }}>
            <input
              type={showConfirmPassword ? 'text' : 'password'}
              name="confirm_password"
              value={formData.confirm_password}
              onChange={handleChange}
              onBlur={handleBlur}
              className={`form-input ${fieldErrors.confirm_password && touched.confirm_password ? 'error' : ''}`}
              style={{
                width: '100%',
                padding: '10px 12px',
                paddingRight: '40px',
                border: `1px solid ${fieldErrors.confirm_password && touched.confirm_password ? '#dc2626' : '#e6eaf0'}`,
                borderRadius: '8px',
                fontSize: '14px'
              }}
            />
            <button
              type="button"
              onClick={() => setShowConfirmPassword(!showConfirmPassword)}
              style={{
                position: 'absolute',
                right: '8px',
                top: '50%',
                transform: 'translateY(-50%)',
                background: 'transparent',
                border: 'none',
                cursor: 'pointer',
                padding: '4px',
                color: '#6b7280'
              }}
            >
              {showConfirmPassword ? <EyeOff size={18} /> : <Eye size={18} />}
            </button>
          </div>
          {fieldErrors.confirm_password && touched.confirm_password && (
            <div style={{ color: '#dc2626', fontSize: '12px', marginTop: '4px' }}>
              {fieldErrors.confirm_password}
            </div>
          )}
        </div>

        {(() => {
          const isValidEmail = formData.email && formData.email.trim() && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(formData.email.trim());
          return (
            <button
              type="submit"
              className="btn-success"
              disabled={isLoading || !isValidEmail}
              style={{
                width: '100%',
                padding: '12px 24px',
                fontSize: '15px',
                fontWeight: 600,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '8px',
                opacity: (isLoading || !isValidEmail) ? 0.6 : 1,
                cursor: (isLoading || !isValidEmail) ? 'not-allowed' : 'pointer',
                pointerEvents: (isLoading || !isValidEmail) ? 'none' : 'auto'
              }}
              title={!isValidEmail ? 'Please enter a valid email address' : ''}
            >
              {isLoading ? (
                <>
                  <Loader2 size={18} className="animate-spin" />
                  Creating User...
                </>
              ) : (
                <>
                  <UserPlus size={18} />
                  Create User
                </>
              )}
            </button>
          );
        })()}
      </form>

      {/* Users Modal */}
      {showUsersModal && (
        <div style={{
          position: 'fixed',
          inset: 0,
          background: 'rgba(0, 0, 0, 0.5)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          zIndex: 1000,
          padding: '20px'
        }} onClick={() => setShowUsersModal(false)}>
          <div style={{
            background: '#ffffff',
            borderRadius: '12px',
            padding: '24px',
            maxWidth: '1200px',
            width: '95%',
            maxHeight: '90vh',
            overflow: 'auto',
            boxShadow: '0 20px 50px rgba(0,0,0,0.3)'
          }} onClick={(e) => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '24px' }}>
              <h2 style={{ fontSize: '24px', fontWeight: 700, color: '#2c3e50' }}>Registered Users</h2>
              <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                <button
                  onClick={loadUsers}
                  disabled={loadingUsers}
                  style={{
                    padding: '8px 12px',
                    borderRadius: '6px',
                    border: '1px solid #e6eaf0',
                    background: '#ffffff',
                    color: '#2c3e50',
                    cursor: loadingUsers ? 'not-allowed' : 'pointer',
                    opacity: loadingUsers ? 0.6 : 1,
                    display: 'flex',
                    alignItems: 'center',
                    gap: '6px',
                    fontSize: '13px',
                    fontWeight: 500
                  }}
                  title="Refresh users list"
                >
                  <RefreshCw size={16} className={loadingUsers ? 'animate-spin' : ''} />
                  Refresh
                </button>
                <button
                  onClick={() => setShowUsersModal(false)}
                  style={{
                    background: 'transparent',
                    border: 'none',
                    cursor: 'pointer',
                    padding: '8px',
                    color: '#6b7280',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center'
                  }}
                >
                  <X size={24} />
                </button>
              </div>
            </div>

            {loadingUsers ? (
              <div style={{ textAlign: 'center', padding: '40px' }}>
                <Loader2 size={32} className="animate-spin" style={{ color: '#3b82f6', margin: '0 auto' }} />
                <p style={{ marginTop: '16px', color: '#6b7280' }}>Loading users...</p>
              </div>
            ) : users.length === 0 ? (
              <div style={{ textAlign: 'center', padding: '40px', color: '#6b7280' }}>
                No users found
              </div>
            ) : (
              <div style={{ overflowX: 'auto' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                  <thead>
                    <tr style={{ borderBottom: '2px solid #e6eaf0' }}>
                      <th style={{ textAlign: 'left', padding: '12px', fontSize: '14px', fontWeight: 600, color: '#2c3e50' }}>Name</th>
                      <th style={{ textAlign: 'left', padding: '12px', fontSize: '14px', fontWeight: 600, color: '#2c3e50' }}>Email</th>
                      <th style={{ textAlign: 'left', padding: '12px', fontSize: '14px', fontWeight: 600, color: '#2c3e50' }}>Status</th>
                      <th style={{ textAlign: 'left', padding: '12px', fontSize: '14px', fontWeight: 600, color: '#2c3e50' }}>Admin</th>
                      <th style={{ textAlign: 'left', padding: '12px', fontSize: '14px', fontWeight: 600, color: '#2c3e50' }}>Created</th>
                      <th style={{ textAlign: 'right', padding: '12px', fontSize: '14px', fontWeight: 600, color: '#2c3e50' }}>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {users.map((user) => (
                      <tr key={user.id} style={{ borderBottom: '1px solid #f0f1f3' }}>
                        <td style={{ padding: '12px', fontSize: '14px', color: '#2c3e50' }}>
                          {user.first_name} {user.last_name}
                        </td>
                        <td style={{ padding: '12px', fontSize: '14px', color: '#2c3e50' }}>
                          {user.email}
                        </td>
                        <td style={{ padding: '12px' }}>
                          <span style={{
                            display: 'inline-block',
                            padding: '4px 12px',
                            borderRadius: '12px',
                            fontSize: '12px',
                            fontWeight: 600,
                            background: user.is_active ? '#ecfdf5' : '#fef2f2',
                            color: user.is_active ? '#059669' : '#dc2626'
                          }}>
                            {user.is_active ? 'Active' : 'Inactive'}
                          </span>
                        </td>
                        <td style={{ padding: '12px' }}>
                          <div
                            style={{
                              display: 'flex',
                              alignItems: 'center',
                              gap: '8px',
                              opacity: togglingAdminId === user.id ? 0.6 : 1
                            }}
                          >
                            {(() => {
                              const isHardcodedAdmin = user.email?.toLowerCase() === 'admin@example.com';
                              return togglingAdminId === user.id ? (
                              <>
                                <Loader2 size={16} className="animate-spin" style={{ color: '#3b82f6' }} />
                                <span style={{ fontSize: '13px', color: '#6b7280' }}>Updating...</span>
                              </>
                            ) : (
                              <>
                                <label
                                  style={{
                                    position: 'relative',
                                    display: 'inline-block',
                                    width: '44px',
                                    height: '24px',
                                      cursor: isHardcodedAdmin ? 'not-allowed' : 'pointer',
                                      opacity: isHardcodedAdmin ? 0.6 : 1
                                  }}
                                    title={isHardcodedAdmin ? 'Hardcoded admin status cannot be changed' : (user.is_admin ? 'Remove admin access' : 'Grant admin access')}
                                >
                                  <input
                                    type="checkbox"
                                    checked={user.is_admin || false}
                                      onChange={() => !isHardcodedAdmin && handleToggleAdmin(user.id)}
                                      disabled={togglingAdminId === user.id || isHardcodedAdmin}
                                    style={{
                                      opacity: 0,
                                      width: 0,
                                      height: 0
                                    }}
                                  />
                                  <span
                                    style={{
                                      position: 'absolute',
                                      top: 0,
                                      left: 0,
                                      right: 0,
                                      bottom: 0,
                                      backgroundColor: user.is_admin ? '#10b981' : '#d1d5db',
                                      borderRadius: '12px',
                                      transition: 'background-color 0.2s',
                                        cursor: isHardcodedAdmin ? 'not-allowed' : 'pointer'
                                    }}
                                  >
                                    <span
                                      style={{
                                        position: 'absolute',
                                        height: '20px',
                                        width: '20px',
                                        left: user.is_admin ? '22px' : '2px',
                                        bottom: '2px',
                                        backgroundColor: '#ffffff',
                                        borderRadius: '50%',
                                        transition: 'left 0.2s',
                                        boxShadow: '0 2px 4px rgba(0,0,0,0.2)'
                                      }}
                                    />
                                  </span>
                                </label>
                                <span style={{ fontSize: '13px', color: '#6b7280' }}>
                                  {user.is_admin ? 'Admin' : 'User'}
                                </span>
                              </>
                              );
                            })()}
                          </div>
                        </td>
                        <td style={{ padding: '12px', fontSize: '14px', color: '#6b7280' }}>
                          {formatDateWithFallback(user.created_at)}
                        </td>
                        <td style={{ padding: '12px', textAlign: 'right' }}>
                          <div style={{ display: 'flex', gap: '8px', justifyContent: 'flex-end' }}>
                            <button
                              onClick={() => handleToggleStatus(user.id)}
                              disabled={togglingUserId === user.id}
                              style={{
                                padding: '6px 12px',
                                borderRadius: '6px',
                                border: '1px solid #e6eaf0',
                                background: '#ffffff',
                                color: user.is_active ? '#dc2626' : '#10b981',
                                cursor: togglingUserId === user.id ? 'not-allowed' : 'pointer',
                                opacity: togglingUserId === user.id ? 0.6 : 1,
                                display: 'flex',
                                alignItems: 'center',
                                gap: '6px',
                                fontSize: '13px',
                                fontWeight: 500
                              }}
                              title={user.is_active ? 'Deactivate user' : 'Activate user'}
                            >
                              {togglingUserId === user.id ? (
                                <Loader2 size={14} className="animate-spin" />
                              ) : user.is_active ? (
                                <UserX size={14} />
                              ) : (
                                <UserCheck size={14} />
                              )}
                              {user.is_active ? 'Deactivate' : 'Activate'}
                            </button>
                            <button
                              onClick={() => handleDeleteUser(user.id)}
                              disabled={deletingUserId === user.id}
                              style={{
                                padding: '6px 12px',
                                borderRadius: '6px',
                                border: '1px solid #fecaca',
                                background: '#fef2f2',
                                color: '#dc2626',
                                cursor: deletingUserId === user.id ? 'not-allowed' : 'pointer',
                                opacity: deletingUserId === user.id ? 0.6 : 1,
                                display: 'flex',
                                alignItems: 'center',
                                gap: '6px',
                                fontSize: '13px',
                                fontWeight: 500
                              }}
                              title="Delete user"
                            >
                              {deletingUserId === user.id ? (
                                <Loader2 size={14} className="animate-spin" />
                              ) : (
                                <Trash2 size={14} />
                              )}
                              Delete
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

export default AddUser;

