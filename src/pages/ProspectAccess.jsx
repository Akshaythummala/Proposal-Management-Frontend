import React, { useEffect, useMemo, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { apiCall, API_ENDPOINTS, API_HOST } from '../config/api';

const ProspectAccess = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const params = useMemo(() => new URLSearchParams(location.search || ''), [location.search]);
  const sourceId = params.get('id') || params.get('proposalId') || '';
  const revision = params.get('revision');
  const emailFromLink = params.get('email') || '';
  const dispatchToken = (sessionStorage.getItem(`prospectDispatchToken:${sourceId}`) || params.get('token') || '').trim();

  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [step, setStep] = useState('request'); // 'request' | 'verify'
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [codeError, setCodeError] = useState('');
  const [emailError, setEmailError] = useState('');
  const [timeLeft, setTimeLeft] = useState(0); // Timer in seconds
  const [isTimerExpired, setIsTimerExpired] = useState(false);
  const [resendTimer, setResendTimer] = useState(0); // Resend timer in seconds

  // OTP expiration time in seconds (1 minute = 60 seconds)
  const OTP_EXPIRATION_TIME = 60;
  // Resend code cooldown time in seconds (1 minute = 60 seconds)
  const RESEND_COOLDOWN_TIME = 60;

  useEffect(() => {
    setError('');
    setMessage('');
    setEmailError('');
  }, [step]);

  // Timer effect - starts when step changes to 'verify'
  useEffect(() => {
    if (step === 'verify') {
      // Start timer when verification step is reached
      setTimeLeft(OTP_EXPIRATION_TIME);
      setResendTimer(RESEND_COOLDOWN_TIME);
      setIsTimerExpired(false);
    } else {
      // Reset timer when leaving verify step
      setTimeLeft(0);
      setResendTimer(0);
      setIsTimerExpired(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step]);

  // Countdown timer effect for OTP expiration
  useEffect(() => {
    let interval = null;
    if (step === 'verify' && timeLeft > 0) {
      interval = setInterval(() => {
        setTimeLeft((prevTime) => {
          if (prevTime <= 1) {
            setIsTimerExpired(true);
            return 0;
          }
          return prevTime - 1;
        });
      }, 1000);
    }

    return () => {
      if (interval) {
        clearInterval(interval);
      }
    };
  }, [step, timeLeft]);

  // Resend timer countdown effect
  useEffect(() => {
    let interval = null;
    if (step === 'verify' && resendTimer > 0) {
      interval = setInterval(() => {
        setResendTimer((prevTime) => {
          if (prevTime <= 1) {
            return 0;
          }
          return prevTime - 1;
        });
      }, 1000);
    }

    return () => {
      if (interval) {
        clearInterval(interval);
      }
    };
  }, [step, resendTimer]);

  useEffect(() => {
    if (emailFromLink && !email) setEmail(emailFromLink);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [emailFromLink]);

  // If arriving with a token, just normalize/derive missing proposal id; no API calls, no auto step changes
  useEffect(() => {
    const initializeFromToken = async () => {
      try {
        const emailVerifyToken = params.get('token') || '';
        let proposalIdFromUrl = params.get('id') || params.get('proposalId') || '';
        if (!emailVerifyToken) return;

        // If proposal id is missing but we have a JWT token, try to decode pid from token
        if (!proposalIdFromUrl) {
          try {
            const parts = emailVerifyToken.split('.');
            if (parts.length === 3) {
              const payloadJson = JSON.parse(atob(parts[1].replace(/-/g, '+').replace(/_/g, '/')));
              const pidFromToken = payloadJson?.pid || payloadJson?.proposal_id || payloadJson?.id;
              if (pidFromToken) proposalIdFromUrl = String(pidFromToken);
            }
          } catch {}
        }
        if (!proposalIdFromUrl) return;

        // Normalize proposal id: ensure it's a plain numeric id (do not auto-change UI state)
        const normalizeProposalId = (value) => {
          const trimmed = String(value || '').trim();
          if (/^\d+$/.test(trimmed)) return trimmed;
          try {
            const maybeUrl = new URL(trimmed);
            const idParam = maybeUrl.searchParams.get('id') || maybeUrl.searchParams.get('proposalId');
            if (idParam && /^\d+$/.test(idParam)) return idParam;
          } catch {}
          const digits = trimmed.match(/\d+/);
          return digits ? digits[0] : '';
        };
        const normalizedId = normalizeProposalId(proposalIdFromUrl);
        if (!normalizedId) return;
        // Keep page idle; user will click to request/verify OTP manually
      } catch (e) {
        // ignore and allow manual flow
      }
    };
    initializeFromToken();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [location.search]);

  const onRequestCode = async () => {
    // Validate email before making API call
    const trimmedEmail = (email || '').trim();
    if (!trimmedEmail) {
      setEmailError('Please enter your email address to receive the verification code.');
      setError('');
      return;
    }
    
    // Basic email format validation
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(trimmedEmail)) {
      setEmailError('Please enter a valid email address.');
      setError('');
      return;
    }
    
    // Store email in sessionStorage immediately when requesting code (for analytics)
    try {
      sessionStorage.setItem(`prospectEmail:${sourceId}`, trimmedEmail);
    } catch (_) {}
    
    // Clear email error if validation passes
    setEmailError('');
    
    try {
      setLoading(true);
      setError('');
      setMessage('');
      const payload = { token: dispatchToken, email: trimmedEmail, eula_accepted: acceptedTerms };
      let responseData = {};
      try {
        responseData = await apiCall(API_ENDPOINTS.PROSPECT_REQUEST_CODE_CLIENT_VIEW, {
          method: 'POST',
          headers: { 'Accept': 'application/json', 'Content-Type': 'application/json' },
          body: JSON.stringify(payload)
        });
      } catch (err) {
        const msg = err?.message || '';
        // If domain restriction error, do NOT fall back to legacy endpoint; surface it to the user
        if (msg.toLowerCase().includes('email domain must match the client email domain')) {
          throw err;
        }
        // Otherwise, fallback to legacy root path if client-view is not present
        responseData = await apiCall(API_ENDPOINTS.PROSPECT_REQUEST_CODE, {
          method: 'POST',
          headers: { 'Accept': 'application/json', 'Content-Type': 'application/json' },
          body: JSON.stringify(payload)
        });
      }
      
      setMessage('Verification code sent to your email.');
      try {
        const tracker = (await import('../utils/analytics')).default({});
        const revisionNumber = (typeof revision !== 'undefined' && revision !== null && String(revision).trim() !== '')
          ? Number(revision)
          : null;
        tracker.recordAction('verification_code_sent', { proposalId: String(sourceId), revisionNumber });
      } catch {}
      setStep('verify');
      // Reset timers - they will start automatically via useEffect when step changes to 'verify'
      setTimeLeft(OTP_EXPIRATION_TIME);
      setResendTimer(RESEND_COOLDOWN_TIME);
      setIsTimerExpired(false);
    } catch (e) {
      const msg = e?.message || 'Failed to send verification code';
      // If backend enforced domain restriction, show this as an email-specific error
      if (msg && msg.toLowerCase().includes('email domain must match the client email domain')) {
        setEmailError(msg);
        setError('');
      } else {
        setError(msg);
      }
    } finally {
      setLoading(false);
    }
  };

  const onVerifyCode = async () => {
    // Basic code validation before making API call
    if (!code || code.trim() === '') {
      setCodeError('Please enter a verification code');
      return;
    }
    
    try {
      setLoading(true);
      setError('');
      setMessage('');
      setCodeError('');
      const payload = {
        token: dispatchToken,
        email,
        otp: code
      };
      const res = await apiCall(API_ENDPOINTS.PROSPECT_VERIFY_OTP_CLIENT_VIEW, {
        method: 'POST', headers: { 'Accept': 'application/json', 'Content-Type': 'application/json' }, body: JSON.stringify(payload)
      });
      // Debug: log response shape
      try { console.log('verify-otp response:', res); } catch {}
      
      // Handle invalid OTP reason explicitly if backend returns 200 with reason
      try {
        const reason = String(res?.reason || '').toLowerCase();
        if (reason === 'otp_invalid' || reason === 'invalid_otp' || reason === 'invalid_code') {
          setCodeError('Invalid verification code. Please check and try again.');
          setLoading(false);
          return;
        }
      } catch {}
      
      const emailVerifyToken = params.get('token') || '';
      
      // Try multiple possible token field names
      const token = res?.viewer_token || res?.viewerToken || res?.token || res?.access_token || res?.accessToken || '';
      
      // If we have a token, use it to fetch the proposal
      if (token) {
        // Persist viewer token for subsequent client-view actions (e.g., accept)
        try { sessionStorage.setItem(`prospectToken:${sourceId}`, String(token)); } catch (_) {}
        // Store email for analytics tracking (use trimmed email from state)
        const trimmedEmail = (email || '').trim();
        if (trimmedEmail) {
          try { sessionStorage.setItem(`prospectEmail:${sourceId}`, trimmedEmail); } catch (_) {}
        }
        
        try {
          // Backend expects GET /client-view/proposals/access/{proposal_id}?viewer_token=...
          const url = API_ENDPOINTS.PROSPECT_ACCESS_PROPOSAL_BY_ID(Number(sourceId), token);
          const proposal = await apiCall(url, { method: 'GET' });
          navigate(`/prospectview?id=${encodeURIComponent(sourceId)}${revision?`&revision=${encodeURIComponent(revision)}`:''}${emailVerifyToken?`&token=${encodeURIComponent(emailVerifyToken)}`:''}`, {
            replace: true,
            state: { prospectData: (proposal && (proposal.data || proposal)) || null, verified: true }
          });
          return;
        } catch (fetchError) {
          // If fetching proposal fails but we have a token, still navigate (proposal will load in viewer)
          console.warn('Failed to fetch proposal data, navigating anyway:', fetchError);
          navigate(`/prospectview?id=${encodeURIComponent(sourceId)}${revision?`&revision=${encodeURIComponent(revision)}`:''}${emailVerifyToken?`&token=${encodeURIComponent(emailVerifyToken)}`:''}`, {
            replace: true,
            state: { verified: true }
          });
          return;
        }
      }
      
      // If backend returned proposal data directly, forward it
      if (res && (res.id || res.header || res.sections || res.data || res.proposal)) {
        // Store email for analytics tracking
        const trimmedEmail = (email || '').trim();
        if (trimmedEmail) {
          try { sessionStorage.setItem(`prospectEmail:${sourceId}`, trimmedEmail); } catch (_) {}
        }
        const proposalData = res?.data || res?.proposal || res;
        navigate(`/prospectview?id=${encodeURIComponent(sourceId)}${revision?`&revision=${encodeURIComponent(revision)}`:''}${emailVerifyToken?`&token=${encodeURIComponent(emailVerifyToken)}`:''}`, {
          replace: true,
          state: { prospectData: proposalData, verified: true }
        });
        return;
      }
      
      // If verification succeeded (no error reason) but no token/data, check if response indicates success
      const isSuccess = res && (
        res.success === true || 
        res.status === 'success' || 
        res.verified === true ||
        (res.message && (res.message.toLowerCase().includes('success') || res.message.toLowerCase().includes('verified'))) ||
        (!res.reason && !res.error && !res.message?.toLowerCase().includes('invalid'))
      );
      
      if (isSuccess) {
        // Store email for analytics tracking
        const trimmedEmail = (email || '').trim();
        if (trimmedEmail) {
          try { sessionStorage.setItem(`prospectEmail:${sourceId}`, trimmedEmail); } catch (_) {}
        }
        // Verification succeeded - navigate even without explicit token/data
        // The ProspectViewer will handle loading the proposal using the emailVerifyToken
        navigate(`/prospectview?id=${encodeURIComponent(sourceId)}${revision?`&revision=${encodeURIComponent(revision)}`:''}${emailVerifyToken?`&token=${encodeURIComponent(emailVerifyToken)}`:''}`, {
          replace: true,
          state: { verified: true }
        });
        return;
      }
      
      // If we get here, something unexpected happened
      throw new Error('Verification succeeded but no access token or data returned');
    } catch (e) {
      // Try to surface backend reason when available
      let msg = '';
      try {
        const errorMessage = e?.message || '';
        const reason = String(e?.reason || e?.data?.reason || e?.response?.reason || '').toLowerCase();
        
        // Check for specific error types
        if (reason === 'otp_invalid' || errorMessage.toLowerCase().includes('invalid') || errorMessage.toLowerCase().includes('otp')) {
          msg = 'Invalid verification code. Please check and try again.';
        } else if (errorMessage.includes('Network/CORS error') || errorMessage.includes('Failed to fetch') || errorMessage.includes('NetworkError')) {
          // For network errors, check if it's likely an invalid OTP (401/403) vs actual network issue
          msg = 'Invalid verification code. Please check and try again.';
        } else if (errorMessage.includes('401') || errorMessage.includes('Unauthorized')) {
          msg = 'Invalid verification code. Please check and try again.';
        } else if (errorMessage.includes('403') || errorMessage.includes('Forbidden')) {
          msg = 'Invalid verification code. Please check and try again.';
        } else if (errorMessage.includes('404')) {
          msg = 'Verification code expired. Please request a new code.';
        } else {
          // For other errors, show a generic but user-friendly message
          msg = 'Invalid verification code. Please check and try again.';
        }
      } catch {}
      
      // Default to user-friendly message if we couldn't determine the error
      if (!msg) {
        msg = 'Invalid verification code. Please check and try again.';
      }
      
      setCodeError(msg);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="prospect-access-container" style={{ 
      minHeight: '100vh', 
      display: 'flex', 
      alignItems: 'center', 
      justifyContent: 'center',
      padding: '20px',
      background: '#f5f6fa'
    }}>
      <div className="proposal-section" style={{ maxWidth: 520, margin: 0, width: '100%' }}>
        <div className="proposal-section-header"><h2>Access Proposal</h2></div>
        {error && <div className="error-message" style={{ marginBottom: 12 }}>{error}</div>}
        {message && <div className="success-message" style={{ marginBottom: 12 }}>{message}</div>}
        {step === 'request' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12, border: '1px solid #eef2f7', borderRadius: 12, padding: 16, background: '#fff' }}>
            <label className="form-label">Email</label>
            {emailError && (
              <div className="error-message" style={{ 
                marginBottom: 0, 
                fontSize: '13px', 
                color: '#ef4444', 
                padding: '8px 12px', 
                background: '#fef2f2', 
                borderRadius: '6px',
                border: '1px solid #fecaca'
              }}>
                {emailError}
              </div>
            )}
            <input
              className="form-input"
              type="email"
              value={email}
              onChange={(e)=>{
                setEmail(e.target.value);
                // Clear email error when user starts typing
                if (emailError) setEmailError('');
              }}
              placeholder="you@example.com"
              onKeyDown={(e)=>{
                if (e.key === 'Enter' && !loading && acceptedTerms) {
                  onRequestCode();
                }
              }}
              style={{
                border: emailError ? '1px solid #dc2626' : undefined
              }}
            />
            <label style={{ display: 'flex', alignItems: 'center', gap: 8, userSelect: 'none' }}>
              <input
                type="checkbox"
                checked={acceptedTerms}
                onChange={(e)=>setAcceptedTerms(e.target.checked)}
              />
              <span>
                Accept the
                {' '}
                <a
                  href={API_ENDPOINTS.COMPANY_SETTINGS_EULA || `${API_HOST}/company-settings/eula`}
                  onClick={async (e) => {
                    e.preventDefault();
                    try {
                      const res = await apiCall(API_ENDPOINTS.COMPANY_SETTINGS_EULA, { method: 'GET' });
                      // Safely extract URL from response - check if it's a string
                      let direct = '';
                      if (res) {
                        const urlValue = res.url || res.file_url || res.pdf_url || res.document_url;
                        // Only use if it's a string and not a function
                        if (urlValue && typeof urlValue === 'string' && urlValue.trim()) {
                          direct = urlValue.trim();
                        }
                        // Also check for link, but ensure it's a string
                        if (!direct && res.link && typeof res.link === 'string' && res.link.trim()) {
                          direct = res.link.trim();
                        }
                      }
                      // Build full URL if it's a relative path
                      let url = direct || (API_ENDPOINTS.COMPANY_SETTINGS_EULA || `${API_HOST}/company-settings/eula`);
                      if (direct && !direct.startsWith('http://') && !direct.startsWith('https://')) {
                        if (direct.startsWith('/')) {
                          url = `${API_HOST}${direct}`;
                        } else {
                          url = `${API_HOST}/${direct}`;
                        }
                      }
                      try { window.open(url, '_blank', 'noopener,noreferrer'); } catch { window.location.href = url; }
                    } catch {
                      const fallback = API_ENDPOINTS.COMPANY_SETTINGS_EULA || `${API_HOST}/company-settings/eula`;
                      try { window.open(fallback, '_blank', 'noopener,noreferrer'); } catch { window.location.href = fallback; }
                    }
                  }}
                  style={{ color: '#2563eb', textDecoration: 'underline' }}
                >
                  End User License Agreement
                </a>
              </span>
            </label>
            <button
              className="btn-save-gradient"
              onClick={onRequestCode}
              disabled={loading || !acceptedTerms}
              style={{
                alignSelf: 'flex-start',
                opacity: (loading || !acceptedTerms) ? 0.6 : 1,
                cursor: (loading || !acceptedTerms) ? 'not-allowed' : 'pointer'
              }}
            >
              {loading ? 'Sending…' : 'Accept and Send Verification Code'}
            </button>
          </div>
        )}
        {step === 'verify' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16, border: '1px solid #eef2f7', borderRadius: 12, padding: 24, background: '#fff' }}>
            {/* Email sent confirmation */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <div style={{ fontSize: '14px', color: '#2c3e50', lineHeight: '1.5' }}>
                Verification code sent to <strong style={{ fontWeight: 600 }}>{email}</strong>
              </div>
              <div style={{ fontSize: '13px', color: '#6b7280' }}>
                Not you?{' '}
                <button
                  type="button"
                  onClick={() => {
                    setStep('request');
                    setCode('');
                    setError('');
                    setMessage('');
                    setCodeError('');
                    setTimeLeft(0);
                    setResendTimer(0);
                    setIsTimerExpired(false);
                  }}
                  style={{
                    background: 'none',
                    border: 'none',
                    color: '#2563eb',
                    textDecoration: 'underline',
                    cursor: 'pointer',
                    padding: 0,
                    fontSize: '13px',
                    fontWeight: 500
                  }}
                >
                  Change email
                </button>
              </div>
            </div>

            {codeError && <div className="error-message" style={{ marginBottom: 0, fontSize: '13px', color: '#ef4444', padding: '8px 12px', background: '#fef2f2', borderRadius: '6px' }}>{codeError}</div>}
            {/* OTP Input Field */}
            <div style={{ marginBottom: '4px' }}>
              <label className="form-label" style={{ marginBottom: '8px', fontSize: '14px', fontWeight: 500, color: '#2c3e50' }}>
                Enter the verification code
              </label>
            </div>
            <input
              className="form-input"
              type="tel"
              inputMode="numeric"
              pattern="[0-9]*"
              maxLength={6}
              value={code}
              onChange={(e)=>{
                // Only allow numeric characters - strip out any non-numeric characters
                const inputValue = e.target.value;
                const numericOnly = inputValue.replace(/[^0-9]/g, '');
                
                // Clear code-specific error when user types
                if (codeError) setCodeError('');
                
                // Limit to 6 digits without showing length-specific errors
                if (numericOnly.length > 6) {
                  setCode(numericOnly.substring(0, 6));
                } else {
                  setCode(numericOnly);
                }
              }}
              onInput={(e)=>{
                // Additional safeguard - ensure only numbers in the input
                const inputValue = e.target.value;
                const numericOnly = inputValue.replace(/[^0-9]/g, '');
                if (inputValue !== numericOnly) {
                  e.target.value = numericOnly;
                  setCode(numericOnly);
                }
              }}
              placeholder="Enter your code"
              onKeyDown={(e)=>{
                // Prevent non-numeric keys (except backspace, delete, tab, enter, arrow keys, home, end)
                const allowedKeys = ['Backspace', 'Delete', 'Tab', 'Enter', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End'];
                const isNumeric = /^[0-9]$/.test(e.key);
                const isAllowedKey = allowedKeys.includes(e.key);
                const isModifierKey = e.ctrlKey || e.metaKey || e.altKey;
                
                // Clear error when user starts typing
                if (codeError && isNumeric) {
                  setCodeError('');
                }
                
                if (e.key === 'Enter' && !loading && code && !isTimerExpired) {
                  onVerifyCode();
                } else if (!isAllowedKey && !isNumeric && !isModifierKey) {
                  e.preventDefault();
                  e.stopPropagation();
                }
              }}
              onKeyPress={(e)=>{
                // Additional layer - prevent non-numeric key presses
                if (!/^[0-9]$/.test(e.key) && e.key !== 'Enter') {
                  e.preventDefault();
                  e.stopPropagation();
                }
              }}
              onPaste={(e)=>{
                // Filter out non-numeric characters from pasted content
                e.preventDefault();
                const pastedText = (e.clipboardData || window.clipboardData).getData('text');
                const numericOnly = pastedText.replace(/[^0-9]/g, '');
                setCode(numericOnly);
              }}
              autoComplete="one-time-code"
              style={{
                width: '100%',
                padding: '14px 16px',
                fontSize: '16px',
                border: codeError ? '1px solid #dc2626' : '1px solid #e2e8f0',
                borderRadius: '8px',
                outline: 'none'
              }}
            />

            {/* Verify Button */}
            <button 
              className="btn-success"
              onClick={onVerifyCode} 
              disabled={loading || !code || isTimerExpired} 
              style={{ 
                width: '100%',
                padding: '14px 24px',
                fontSize: '16px',
                fontWeight: 600,
                alignSelf: 'flex-start',
                opacity: (loading || !code || isTimerExpired) ? 0.6 : 1,
                cursor: (loading || !code || isTimerExpired) ? 'not-allowed' : 'pointer'
              }}
            >
              {loading ? 'Verifying…' : isTimerExpired ? 'Code Expired' : 'Verify Code'}
            </button>

            {/* Resend Code Section */}
            <div style={{ 
              display: 'flex', 
              alignItems: 'center', 
              justifyContent: 'center',
              gap: '8px',
              marginTop: '8px'
            }}>
              {resendTimer > 0 ? (
                <div style={{
                  padding: '8px 16px',
                  border: '1px solid #e2e8f0',
                  borderRadius: '8px',
                  background: '#f8f9fa',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '8px',
                  justifyContent: 'center'
                }}>
                  <span style={{ 
                    fontSize: '13px', 
                    color: '#6b7280',
                    opacity: 0.8
                  }}>
                    Resend verification code in
                  </span>
                  <span style={{ 
                    fontSize: '14px', 
                    fontWeight: 600,
                    fontFamily: 'monospace',
                    color: '#3b82f6'
                  }}>
                    {resendTimer}s
                  </span>
                </div>
              ) : (
                <button
                  type="button"
                  className="btn-secondary"
                  onClick={async () => {
                    try {
                      setLoading(true);
                      setError('');
                      setMessage('');
                      setCodeError('');
                      const payload = { token: dispatchToken, email, eula_accepted: acceptedTerms };
                      let responseData = {};
                      try {
                        responseData = await apiCall(API_ENDPOINTS.PROSPECT_REQUEST_CODE_CLIENT_VIEW, {
                          method: 'POST', headers: { 'Accept': 'application/json', 'Content-Type': 'application/json' }, body: JSON.stringify(payload)
                        });
                      } catch (err) {
                        responseData = await apiCall(API_ENDPOINTS.PROSPECT_REQUEST_CODE, {
                          method: 'POST', headers: { 'Accept': 'application/json', 'Content-Type': 'application/json' }, body: JSON.stringify(payload)
                        });
                      }
                      // Update OTP length from response if available
                      if (responseData) {
                        const length = responseData.otp_length || responseData.data?.otp_length;
                        if (length) {
                          setOtpLength(Number(length));
                        }
                      }
                      setMessage('Verification code sent to your email.');
                      // Reset timers
                      setTimeLeft(OTP_EXPIRATION_TIME);
                      setResendTimer(RESEND_COOLDOWN_TIME);
                      setIsTimerExpired(false);
                      setCode(''); // Clear the code input
                    } catch (e) {
                      setError(e?.message || 'Failed to send verification code');
                    } finally {
                      setLoading(false);
                    }
                  }}
                  disabled={loading}
                  style={{
                    padding: '6px 12px',
                    fontSize: '13px',
                    opacity: loading ? 0.6 : 1,
                    cursor: loading ? 'not-allowed' : 'pointer'
                  }}
                >
                  {loading ? 'Sending…' : 'Resend verification code'}
                </button>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default ProspectAccess;



