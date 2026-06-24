import React, { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import CreateProposal from './CreateProposal';
import { Send, ArrowLeft } from 'lucide-react';
import { apiCall, API_ENDPOINTS } from '../config/api';

const PreviewProposal = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const params = new URLSearchParams(location.search || '');
  const sourceId = params.get('sourceId') || '';
  const revision = params.get('revision');
  const [isDraft, setIsDraft] = useState(false);
  const [loadingStatus, setLoadingStatus] = useState(true);
  const [initialApiData, setInitialApiData] = useState(null);
  
  // Debug: Log sourceId to help diagnose navigation issues
  React.useEffect(() => {
    console.log('PreviewProposal - URL params:', { 
      sourceId, 
      revision, 
      fullUrl: location.pathname + location.search,
      allParams: Object.fromEntries(params.entries())
    });
  }, [sourceId, revision, location.pathname, location.search, params]);

  // Fetch proposal status to determine if it's draft
  useEffect(() => {
    const fetchProposalStatus = async () => {
      if (!sourceId) {
        setLoadingStatus(false);
        setIsDraft(true); // If no sourceId, assume it's a new draft
        return;
      }

      try {
        setLoadingStatus(true);
        let data;
        if (revision) {
          data = await apiCall(API_ENDPOINTS.PROPOSAL_REVISION_BY_NUM(sourceId, revision), { method: 'GET' });
        } else {
          data = await apiCall(API_ENDPOINTS.PROPOSAL_BY_ID(sourceId), { method: 'GET' });
        }
        // Share full API response with CreateProposal to avoid a second GET
        setInitialApiData(data);
        
        const base = (data && data.data) ? data.data : data || {};
        const statusRaw = String(data?.status || base?.status || base?.header?.status || '').trim().toLowerCase();
        
        // Check if proposal is accepted
        const accepted = statusRaw === 'accept' || statusRaw === 'accepted' || data?.accepted === true || base?.accepted === true;
        
        // Check if proposal is sent
        const sent = statusRaw === 'sent' || statusRaw === 'send' || data?.sent === true || base?.sent === true;
        
        // It's a draft if it's neither sent nor accepted
        const draft = !sent && !accepted;
        setIsDraft(draft);
      } catch (error) {
        console.error('Failed to fetch proposal status:', error);
        // On error, assume it's a draft to be safe
        setIsDraft(true);
      } finally {
        setLoadingStatus(false);
      }
    };

    fetchProposalStatus();
  }, [sourceId, revision]);

  // Ensure viewOnly=true is in the URL for CreateProposal to read
  useEffect(() => {
    const currentParams = new URLSearchParams(location.search);
    if (!currentParams.has('viewOnly') || currentParams.get('viewOnly') !== 'true') {
      currentParams.set('viewOnly', 'true');
      navigate({
        pathname: location.pathname,
        search: `?${currentParams.toString()}`
      }, { replace: true });
    }
  }, [location.search, navigate, location.pathname]);

  const handleProceedToSend = () => {
    // Read sourceId and revision directly from current URL to ensure we have the latest values
    const currentParams = new URLSearchParams(location.search || '');
    const currentSourceId = currentParams.get('sourceId') || '';
    const currentRevision = currentParams.get('revision');
    
    if (!currentSourceId) {
      console.warn('PreviewProposal: No sourceId found in URL for send');
      return;
    }
    
    const revQ = currentRevision ? `&revision=${encodeURIComponent(currentRevision)}` : '';
    navigate(`/proposals/send?sourceId=${encodeURIComponent(currentSourceId)}${revQ}`);
  };

  const handleBackToEdit = () => {
    // Navigate back to edit page without viewOnly mode
    const currentParams = new URLSearchParams(location.search || '');
    const currentSourceId = currentParams.get('sourceId') || '';
    const currentRevision = currentParams.get('revision');
    
    if (!currentSourceId) {
      // New proposal - navigate to create page
      navigate('/proposals/new');
    } else {
      // Existing proposal - navigate to edit page
      const revQ = currentRevision ? `&revision=${encodeURIComponent(currentRevision)}` : '';
      navigate(`/proposals/new?sourceId=${encodeURIComponent(currentSourceId)}${revQ}`);
    }
  };

  return (
    <div style={{ position: 'relative' }}>
      {/* Preview Header */}
      <div style={{
        position: 'sticky',
        top: 0,
        zIndex: 100,
        backgroundColor: '#ffffff',
        borderBottom: '1px solid #e5e7eb',
        padding: '16px 24px',
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        boxShadow: '0 1px 3px rgba(0, 0, 0, 0.1)'
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          {isDraft && !loadingStatus && (
          <button
              onClick={handleBackToEdit}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 8,
                padding: '10px 16px',
                backgroundColor: 'transparent',
              border: '1px solid #d1d5db',
              borderRadius: 8,
              cursor: 'pointer',
              fontSize: '14px',
              color: '#374151',
                fontWeight: 500,
                transition: 'all 0.2s'
              }}
              onMouseEnter={(e) => {
                e.currentTarget.style.backgroundColor = '#f9fafb';
                e.currentTarget.style.borderColor = '#9ca3af';
              }}
              onMouseLeave={(e) => {
                e.currentTarget.style.backgroundColor = 'transparent';
                e.currentTarget.style.borderColor = '#d1d5db';
            }}
          >
            <ArrowLeft size={16} />
            Back to Edit
          </button>
          )}
          <h2 style={{ margin: 0, fontSize: '20px', fontWeight: 600, color: '#111827' }}>
            Proposal Preview
          </h2>
        </div>
        {isDraft && !loadingStatus && (
        <button
          onClick={handleProceedToSend}
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 8,
            padding: '10px 20px',
            backgroundColor: '#10b981',
            border: 'none',
            borderRadius: 8,
            cursor: 'pointer',
            fontSize: '14px',
            color: '#ffffff',
            fontWeight: 600,
            boxShadow: '0 2px 4px rgba(16, 185, 129, 0.3)'
          }}
        >
          <Send size={16} />
          Proceed to Send
        </button>
        )}
      </div>

      {/* Render CreateProposal in view-only mode, reusing the same API data.
          We wait until loadingStatus is false so initialApiData is ready,
          which prevents CreateProposal from firing its own GET on mount. */}
      {!loadingStatus && (
        <CreateProposal initialApiData={initialApiData} />
      )}
    </div>
  );
};

export default PreviewProposal;

