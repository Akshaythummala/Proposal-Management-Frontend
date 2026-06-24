import React, { useEffect, useMemo, useState } from 'react';
import newTopLogo from '../assets/new_top_logo1.png';
import { useLocation } from 'react-router-dom';
import { apiCall, API_ENDPOINTS } from '../config/api';

const SignComplete = () => {
  const [viewing, setViewing] = useState(false);
  const [error, setError] = useState('');
  const location = useLocation();
  const params = useMemo(() => new URLSearchParams(location.search || ''), [location.search]);
  const envelopeId = params.get('envelopeId') || params.get('envelope_id') || '';
  
  const proposalId = useMemo(() => {
    let id = params.get('proposalId') || params.get('proposal_id') || '';
    const stateRaw = params.get('state') || '';
    if (!id && stateRaw) {
      try {
        const clean = decodeURIComponent(stateRaw);
        const parts = String(clean).split(':');
        if (parts[0]) id = parts[0];
      } catch (_) {}
    }
    return id;
  }, [params]);
  
  const revision = useMemo(() => {
    let rev = params.get('revision') || params.get('revision_number') || '';
    const stateRaw = params.get('state') || '';
    if (!rev && stateRaw) {
      try {
        const clean = decodeURIComponent(stateRaw);
        const parts = String(clean).split(':');
        if (parts[1]) rev = parts[1];
      } catch (_) {}
    }
    return rev;
  }, [params]);
  const [marking, setMarking] = useState(false);

  const onView = async () => {
    if (!envelopeId) { setError('Missing envelopeId.'); return; }
    setError('');
    setViewing(true);
    try {
      const url = API_ENDPOINTS.DOCUSIGN_DOWNLOAD_SIGNED(envelopeId, true);
      const response = await apiCall(url, { method: 'GET' });
      
      // Check if response has file_url property
      if (response && response.file_url) {
        // Open the PDF in a new tab
        window.open(response.file_url, '_blank');
      } else {
        setError('No file URL found in response.');
      }
    } catch (e) {
      setError(e?.message || 'Failed to view signed PDF.');
    } finally {
      setViewing(false);
    }
  };

  useEffect(() => {
    // Automatically mark proposal as signed when redirected from DocuSign
    const autoMarkSigned = async () => {
      // Only proceed if we have at least envelopeId or proposalId
      if (!envelopeId && !proposalId) return;
      
      setMarking(true);
      try {
        await apiCall(API_ENDPOINTS.MARK_SIGNED, {
          method: 'POST',
          headers: { 'Accept': 'application/json', 'Content-Type': 'application/json' },
          body: JSON.stringify({
            envelope_id: envelopeId || undefined,
            proposal_id: proposalId ? Number(proposalId) : undefined,
            revision_number: revision ? Number(revision) : undefined,
          }),
        });
      } catch (e) {
        // Don't show error to user - page still shows success
        console.error('Failed to mark as signed:', e);
      } finally {
        setMarking(false);
      }
    };
    
    autoMarkSigned();
  }, [envelopeId, proposalId, revision]);
  return (
    <div style={{ minHeight: '100vh', background: '#f5f6fa', padding: 0 }}>
      {/* Header with Company Logo - matching ProspectViewer theme */}
      <div style={{ 
        background: '#111827', 
        padding: '16px 20px', 
        borderBottom: '2px solid #ef4444',
        display: 'flex',
        justifyContent: 'center',
        alignItems: 'center',
        minHeight: '60px'
      }}>
        <img
          src={newTopLogo}
          alt="Company Logo"
          style={{ height: 50, maxWidth: 200, objectFit: 'contain', display: 'block' }}
        />
      </div>

      {/* Main content area */}
      <div style={{ 
        background: '#f5f6fa', 
        padding: '40px 20px',
        minHeight: 'calc(100vh - 60px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center'
      }}>
        <div style={{ 
          maxWidth: 640, 
          width: '100%',
          background: '#ffffff', 
          border: '1px solid #e6eaf0', 
          borderRadius: 12, 
          padding: 40, 
          boxShadow: '0 12px 30px rgba(17, 24, 39, 0.06)',
          textAlign: 'center'
        }}>
          {/* Success icon/checkmark */}
          <div style={{ 
            width: 64, 
            height: 64, 
            borderRadius: '50%', 
            background: 'linear-gradient(90deg, #10b981, #059669)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            margin: '0 auto 24px',
            boxShadow: '0 10px 20px rgba(16, 185, 129, 0.25)'
          }}>
            <span style={{ fontSize: 32, color: '#ffffff', fontWeight: 700 }}>✓</span>
          </div>

          <div style={{ fontSize: 28, fontWeight: 700, color: '#2c3e50', marginBottom: 12 }}>
            Thank You
          </div>
          <div style={{ fontSize: 18, fontWeight: 600, color: '#10b981', marginBottom: 16 }}>
            Signature Completed
          </div>
          <div style={{ color: '#718096', marginBottom: 32, fontSize: 15, lineHeight: '1.6' }}>
            Thank you for accepting our proposal by signing. You may safely close this tab.
          </div>
          
          {envelopeId && (
            <div style={{ 
              background: '#f5f6fa', 
              border: '1px solid #e6eaf0',
              borderRadius: 8,
              padding: '12px 16px',
              marginBottom: 32, 
              fontSize: 13,
              color: '#718096'
            }}>
              Envelope ID: <span style={{ color: '#2c3e50', fontFamily: 'monospace', fontWeight: 600 }}>{envelopeId}</span>
            </div>
          )}
          
          <button
            className="btn-success"
            onClick={onView}
            disabled={viewing || !envelopeId}
            style={{ 
              padding: '12px 24px', 
              fontSize: 15,
              fontWeight: 600
            }}
          >
            {viewing ? 'Opening…' : 'View Accepted Proposal'}
          </button>
          
          {error && (
            <div className="error-message" style={{ 
              marginTop: 20, 
              color: '#dc2626', 
              fontSize: 14,
              background: '#fef2f2',
              border: '1px solid #fecaca',
              borderRadius: 8,
              padding: '12px 16px'
            }}>
              {error}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default SignComplete;


