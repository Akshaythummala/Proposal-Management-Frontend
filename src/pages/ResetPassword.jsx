import React, { useState } from 'react';
import newWatermark from '../assets/new_watermark.png';
import { Eye, EyeOff } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { API_ENDPOINTS, apiCall } from '../config/api';

const ResetPassword = () => {
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState('');
  const [otpStage, setOtpStage] = useState(false);
  const [otp, setOtp] = useState('');
  const [resetToken, setResetToken] = useState('');
  const [resetStage, setResetStage] = useState(false);
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showNew, setShowNew] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);

  const isSuccessMessage = (() => {
    const m = String(message || '');
    return /verification code has been sent/i.test(m) || /verified\. please set your new password\./i.test(m) || /password reset successfully/i.test(m);
  })();

  const onSubmit = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    setMessage('');
    try {
      await apiCall(API_ENDPOINTS.PASSWORD_OTP_REQUEST, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email })
      });
      setMessage('If the email exists, a verification code has been sent.');
      setOtpStage(true);
    } catch (err) {
      setMessage(err?.message || 'Failed to request password reset.');
    } finally {
      setSubmitting(false);
    }
  };

  const onVerify = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    setMessage('');
    try {
      const res = await apiCall(API_ENDPOINTS.PASSWORD_OTP_VERIFY, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, otp })
      });
      const token = res?.reset_token || res?.token || res?.data?.reset_token || '';
      if (token) {
        setResetToken(token);
        try { sessionStorage.setItem('passwordResetToken', token); } catch {}
      }
      setMessage('Verification code verified. Please set your new password.');
      setResetStage(true);
    } catch (err) {
      setMessage(err?.message || 'Invalid verification code. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  const onResetPassword = async (e) => {
    e.preventDefault();
    if (!newPassword || newPassword !== confirmPassword) {
      setMessage('Passwords do not match.');
      return;
    }
    const token = resetToken || (()=>{ try { return sessionStorage.getItem('passwordResetToken') || ''; } catch { return ''; }})();
    if (!token) {
      setMessage('Missing reset token. Please restart the reset flow.');
      return;
    }
    setSubmitting(true);
    setMessage('');
    try {
      await apiCall(API_ENDPOINTS.PASSWORD_RESET, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ reset_token: token, new_password: newPassword, confirm_password: confirmPassword })
      });
      setMessage('Password reset successfully. Redirecting to sign in...');
      setTimeout(() => navigate('/signin'), 800);
    } catch (err) {
      setMessage(err?.message || 'Failed to reset password.');
    } finally {
      setSubmitting(false);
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
        <h1 className="auth-title">Reset your password</h1>
        {!otpStage && (
        <form onSubmit={onSubmit} className="auth-form">
          <label className="auth-label">Email</label>
          <input
            className="auth-input"
            type="email"
            value={email}
            onChange={(e)=>setEmail(e.target.value)}
            placeholder="you@example.com"
            required
          />
          {message && (
            <div
              className="form-help"
              style={{
                marginTop: 4,
                color: isSuccessMessage ? '#065f46' : undefined,
                background: isSuccessMessage ? '#ecfdf5' : undefined,
                border: isSuccessMessage ? '1px solid #a7f3d0' : undefined,
                padding: isSuccessMessage ? '8px 10px' : undefined,
                borderRadius: isSuccessMessage ? 6 : undefined,
                textAlign: isSuccessMessage ? 'center' : undefined,
                fontWeight: isSuccessMessage ? 600 : undefined
              }}
            >{message}</div>
          )}
          <button type="submit" className="create-btn gradient-btn auth-submit-btn" disabled={submitting}>
            {submitting ? 'Requesting...' : 'Send Verification Code'}
          </button>
        </form>
        )}
        {otpStage && !resetStage && (
        <form onSubmit={onVerify} className="auth-form">
          <label className="auth-label">Enter Verification Code</label>
          <input
            className="auth-input"
            type="text"
            value={otp}
            onChange={(e)=>setOtp(e.target.value)}
            placeholder="verification code"
            required
          />
          {message && (
            <div
              className="form-help"
              style={{
                marginTop: 4,
                color: isSuccessMessage ? '#065f46' : undefined,
                background: isSuccessMessage ? '#ecfdf5' : undefined,
                border: isSuccessMessage ? '1px solid #a7f3d0' : undefined,
                padding: isSuccessMessage ? '8px 10px' : undefined,
                borderRadius: isSuccessMessage ? 6 : undefined,
                textAlign: isSuccessMessage ? 'center' : undefined,
                fontWeight: isSuccessMessage ? 600 : undefined
              }}
            >{message}</div>
          )}
          <button type="submit" className="create-btn gradient-btn auth-submit-btn" disabled={submitting}>
            {submitting ? 'Verifying...' : 'Verify Code'}
          </button>
        </form>
        )}
        {resetStage && (
        <form onSubmit={onResetPassword} className="auth-form">
          <label className="auth-label">New Password</label>
          <div className="password-input-container">
            <input
              className="auth-input"
              type={showNew ? 'text' : 'password'}
              value={newPassword}
              onChange={(e)=>setNewPassword(e.target.value)}
              placeholder="••••••••"
              required
            />
            <button type="button" className="password-toggle-btn" onClick={() => setShowNew(!showNew)}>
              {showNew ? <EyeOff size={16} /> : <Eye size={16} />}
            </button>
          </div>
          <label className="auth-label">Confirm Password</label>
          <div className="password-input-container">
            <input
              className="auth-input"
              type={showConfirm ? 'text' : 'password'}
              value={confirmPassword}
              onChange={(e)=>setConfirmPassword(e.target.value)}
              placeholder="••••••••"
              required
            />
            <button type="button" className="password-toggle-btn" onClick={() => setShowConfirm(!showConfirm)}>
              {showConfirm ? <EyeOff size={16} /> : <Eye size={16} />}
            </button>
          </div>
          {message && (
            <div
              className="form-help"
              style={{
                marginTop: 4,
                color: isSuccessMessage ? '#065f46' : undefined,
                background: isSuccessMessage ? '#ecfdf5' : undefined,
                border: isSuccessMessage ? '1px solid #a7f3d0' : undefined,
                padding: isSuccessMessage ? '8px 10px' : undefined,
                borderRadius: isSuccessMessage ? 6 : undefined,
                textAlign: isSuccessMessage ? 'center' : undefined,
                fontWeight: isSuccessMessage ? 600 : undefined
              }}
            >{message}</div>
          )}
          <button type="submit" className="create-btn gradient-btn auth-submit-btn" disabled={submitting}>
            {submitting ? 'Resetting...' : 'Reset Password'}
          </button>
        </form>
        )}

        <div style={{ marginTop: 12, display: 'flex', justifyContent: 'center' }}>
          <button type="button" className="btn-link-small" onClick={() => navigate('/signin')}>
            Back to Login
          </button>
        </div>
      </div>
    </div>
  );
};

export default ResetPassword;


