import React, { useEffect, useMemo, useRef, useState } from 'react';
import newTopLogo from '../assets/new_top_logo1.png';
import newWatermark from '../assets/new_watermark.png';
import { Loader2, Menu, X } from 'lucide-react';
import { useLocation, useNavigate } from 'react-router-dom';
import { apiCall, API_ENDPOINTS, buildStorageUrl, API_HOST } from '../config/api';
import createAnalyticsTracker from '../utils/analytics';
import { formatDate } from '../utils/dateUtils';

const ProspectViewer = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const params = useMemo(() => new URLSearchParams(location.search || ''), [location.search]);
  const sourceId = params.get('id') || '';
  const revision = params.get('revision');
  const previewMode = params.get('preview') === '1' || params.get('mode') === 'preview';
  const tokenKey = `prospectToken:${sourceId}`;

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [data, setData] = useState(() => {
    const st = (location && location.state) || {};
    if (st && st.preview && st.prospectData) {
      return st.prospectData;
    }
    return st && st.verified && st.prospectData ? (st.prospectData.data || st.prospectData) : null;
  });
  const [active, setActive] = useState('summary');
  const [acceptMessage, setAcceptMessage] = useState('');
  const [signingUrl, setSigningUrl] = useState('');
  const [acceptLoading, setAcceptLoading] = useState(false);
  const acceptBtnRef = useRef(null);
  const [isAccepted, setIsAccepted] = useState(false);
  const [signedPdfUrl, setSignedPdfUrl] = useState('');
  const [showFloatingAccept, setShowFloatingAccept] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [sdvosbLogoUrl, setSdvosbLogoUrl] = useState('');
  const tracker = useMemo(() => createAnalyticsTracker({}), []);
  
  // Prospect view no longer supports sign-out action in UI

  useEffect(() => {
    const run = async () => {
      try {
        setLoading(true);
        setError('');
        if (data) return; // already have data via navigation state

        // Internal preview: fetch prospect payload directly via employee endpoint
        if (previewMode && sourceId) {
          try {
            const qs = {};
            if (typeof revision !== 'undefined' && revision !== null && String(revision).trim() !== '') {
              qs.revision_number = String(revision);
            }
            const previewData = await apiCall(API_ENDPOINTS.PROSPECT_PREVIEW_BY_ID(sourceId, Object.keys(qs).length ? qs : undefined), {
              method: 'GET',
              headers: { 'Accept': 'application/json' },
            });
            if (previewData) {
              setData(previewData);
        return;
            }
          } catch (err) {
            console.error('Failed to load internal prospect preview:', err);
            setError('Unable to load prospect preview. Please try again or check the proposal status.');
            return;
          } finally {
            setLoading(false);
          }
        }

        // Default public behavior: require email verification first
        setError('Please verify your email to view this proposal.');
      } catch (e) {
        setError('Could not load proposal. Please verify your access again.');
      } finally {
        setLoading(false);
      }
    };
    run();
  }, [sourceId, revision, previewMode, data]);

  // Persist viewer token from URL only if we don't already have a stored viewer token
  useEffect(() => {
    try {
      const qs = new URLSearchParams(location.search || '');
      const t = qs.get('token') || '';
      if (t) {
        const existing = sessionStorage.getItem(tokenKey) || '';
        if (!existing) sessionStorage.setItem(tokenKey, t);
      }
    } catch {}
  }, [location.search, tokenKey]);

  // Set SDVOSB logo URL - use public endpoint (no auth required)
  useEffect(() => {
    // Directly set the public endpoint URL - browser will handle loading
    // If logo doesn't exist, onError handler will hide it
    if (data) {
      const publicLogoUrl = `${API_HOST}/company-settings/sdvosb-logo`;
      setSdvosbLogoUrl(publicLogoUrl);
    }
  }, [data]);

  // Start/stop analytics tracking for prospect viewing (only until accepted)
  useEffect(() => {
    if (previewMode) return; // skip analytics in internal preview
    if (!data) return; // only when proposal is visible
    if (isAccepted) return; // do not track after acceptance
    // Get email from sessionStorage (stored during verification), fallback to 'anon'
    const viewerEmail = (() => {
      try {
        const storedEmail = sessionStorage.getItem(`prospectEmail:${sourceId}`);
        // Only use stored email if it's a valid email (not a JWT token)
        // JWT tokens don't contain '@' in a valid email format, so check for @ and .
        if (storedEmail && storedEmail.includes('@') && storedEmail.includes('.')) {
          return storedEmail;
        }
      } catch {}
      // Fallback: if no valid email, use 'anon' instead of token
      return 'anon';
    })();
    tracker.recordFirstView(sourceId, viewerEmail);
    const revisionNumber = (typeof revision !== 'undefined' && revision !== null && String(revision).trim() !== '') ? Number(revision) : null;
    tracker.startProposalSession(sourceId, viewerEmail, revisionNumber);
    return () => {
      tracker.endProposalSession(sourceId, viewerEmail);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data, sourceId, isAccepted]);

  // Track time spent per visible section until accepted
  useEffect(() => {
    if (previewMode) return; // skip analytics in internal preview
    if (!data) return;
    if (isAccepted) return; // stop tracking after acceptance
    // Get email from sessionStorage (stored during verification), fallback to 'anon'
    const viewerEmail = (() => {
      try {
        const storedEmail = sessionStorage.getItem(`prospectEmail:${sourceId}`);
        // Only use stored email if it's a valid email (not a JWT token)
        if (storedEmail && storedEmail.includes('@') && storedEmail.includes('.')) {
          return storedEmail;
        }
      } catch {}
      // Fallback: if no valid email, use 'anon' instead of token
      return 'anon';
    })();
    const label = String(active);
    tracker.openSection(label, { proposalId: sourceId, viewerId: viewerEmail, key: active });
    return () => {
      tracker.closeSection().catch(err => console.error('Error closing section:', err));
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, data, sourceId, isAccepted]);

  // When proposal becomes accepted during viewing, ensure timers are stopped
  useEffect(() => {
    if (previewMode) return; // skip analytics in internal preview
    if (!isAccepted) return;
    try { tracker.closeSection(); } catch {}
    try {
      // Get email from sessionStorage (stored during verification), fallback to 'anon'
      const viewerEmail = (() => {
        try {
          const storedEmail = sessionStorage.getItem(`prospectEmail:${sourceId}`);
          // Only use stored email if it's a valid email (not a JWT token)
          if (storedEmail && storedEmail.includes('@') && storedEmail.includes('.')) {
            return storedEmail;
          }
        } catch {}
        // Fallback: if no valid email, use 'anon' instead of token
        return 'anon';
      })();
      tracker.endProposalSession(sourceId, viewerEmail);
    } catch {}
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isAccepted, sourceId]);

  
  // Observe sidebar accept button visibility; show floating button if not visible
  useEffect(() => {
    const el = acceptBtnRef.current;
    if (!el) return;
    const observer = new IntersectionObserver((entries) => {
      const entry = entries[0];
      setShowFloatingAccept(!(entry && entry.isIntersecting));
    }, { root: null, threshold: 0.6 });
    observer.observe(el);
    return () => observer.disconnect();
  }, [acceptBtnRef]);
  
  // On load, check acceptance status and poll for signed PDF URL if accepted
  useEffect(() => {
    let pollInterval = null;
    let pollTimeout = null;
    const maxPollTime = 5 * 60 * 1000; // Poll for up to 5 minutes
    const startTime = Date.now();
    
    const checkAcceptanceAndPoll = async () => {
      try {
        if (!sourceId) return;
        
        // Get viewer token for the API call
        const viewerToken = (() => {
          try { 
            return sessionStorage.getItem(tokenKey) || 
                   new URLSearchParams(location.search || '').get('token') || 
                   ''; 
          } catch { return ''; }
        })();
        
        // Build query string with revision and viewer token
        const qsParams = {};
        if (typeof revision !== 'undefined' && revision !== null && String(revision).trim() !== '') {
          qsParams.revision_number = String(revision);
        }
        if (viewerToken) {
          qsParams.viewer_token = viewerToken;
        }
        const qs = Object.keys(qsParams).length > 0 ? qsParams : undefined;
        const url = API_ENDPOINTS.PROSPECT_ACCEPTANCE_STATUS_BY_ID(sourceId, qs);
        const status = await apiCall(url, { method: 'GET' });
        
        // Check multiple ways the backend might indicate acceptance
        const s = (status && (status.status || status.acceptance_status || status.state)) || '';
        const acceptedBool = !!(status && status.accepted === true);
        const hasSignedPdf = !!(status && (
          status.signed_pdf_url || 
          status.signedPdfUrl || 
          status.final_signed_pdf_url ||
          status.final_pdf_url ||
          status.signed_document_url
        ));
        
        // If accepted or has signed PDF, mark as accepted
        if (acceptedBool || String(s).toLowerCase() === 'accepted' || hasSignedPdf) {
          setIsAccepted(true);
          try {
            // Prioritize signed PDF fields over generic file_url
            const signedPdf = (status && (
              status.signed_pdf_url || 
              status.signedPdfUrl || 
              status.final_signed_pdf_url ||
              status.final_pdf_url ||
              status.signed_document_url
            )) || '';
            const genericPdf = signedPdf ? '' : (status && (status.file_url || status.pdf_url)) || '';
            const finalPdf = signedPdf || genericPdf;
            if (finalPdf) {
              const pdfUrl = buildStorageUrl(String(finalPdf)) || String(finalPdf);
              setSignedPdfUrl(pdfUrl);
              // Stop polling if we have the signed PDF URL
              if (pollInterval) {
                clearInterval(pollInterval);
                pollInterval = null;
              }
              if (pollTimeout) {
                clearTimeout(pollTimeout);
                pollTimeout = null;
              }
              return;
            }
            
            // If accepted but no signed PDF yet, start polling
            if (!finalPdf && (Date.now() - startTime < maxPollTime)) {
              // Poll every 3 seconds for signed PDF URL
              if (!pollInterval) {
                pollInterval = setInterval(async () => {
                  try {
                    const pollStatus = await apiCall(url, { method: 'GET' });
                    const pollSignedPdf = (pollStatus && (
                      pollStatus.signed_pdf_url || 
                      pollStatus.signedPdfUrl || 
                      pollStatus.final_signed_pdf_url ||
                      pollStatus.final_pdf_url ||
                      pollStatus.signed_document_url
                    )) || '';
                    const pollGenericPdf = pollSignedPdf ? '' : (pollStatus && (pollStatus.file_url || pollStatus.pdf_url)) || '';
                    const pollFinalPdf = pollSignedPdf || pollGenericPdf;
                    
                    if (pollFinalPdf) {
                      const pdfUrl = buildStorageUrl(String(pollFinalPdf)) || String(pollFinalPdf);
                      setSignedPdfUrl(pdfUrl);
                      // Stop polling once we have the URL
                      if (pollInterval) {
                        clearInterval(pollInterval);
                        pollInterval = null;
                      }
                      if (pollTimeout) {
                        clearTimeout(pollTimeout);
                        pollTimeout = null;
                      }
                    } else if (Date.now() - startTime >= maxPollTime) {
                      // Stop polling after max time
                      if (pollInterval) {
                        clearInterval(pollInterval);
                        pollInterval = null;
                      }
                      if (pollTimeout) {
                        clearTimeout(pollTimeout);
                        pollTimeout = null;
                      }
                    }
                  } catch (err) {
                    console.warn('Error polling for signed PDF:', err);
                  }
                }, 3000); // Poll every 3 seconds
                
                // Set timeout to stop polling after max time
                pollTimeout = setTimeout(() => {
                  if (pollInterval) {
                    clearInterval(pollInterval);
                    pollInterval = null;
                  }
                }, maxPollTime);
              }
            }
          } catch (err) {
            console.warn('Error setting signed PDF URL:', err);
          }
        }
      } catch (err) {
        // If API call fails, don't show error - just proceed with normal flow
        console.warn('Could not check acceptance status:', err);
      }
    };
    
    checkAcceptanceAndPoll();
    
    // Cleanup on unmount
    return () => {
      if (pollInterval) {
        clearInterval(pollInterval);
      }
      if (pollTimeout) {
        clearTimeout(pollTimeout);
      }
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sourceId, revision, location.search]);
  

  if (loading) {
    return (
      <div className="proposal-section full-screen" style={{ padding: 0 }}>
        <div className="prospect-viewer-layout" style={{ display: 'grid', gridTemplateColumns: '260px 1fr', height: '100vh' }}>
          <div style={{ background: '#ffffff', borderRight: '1px solid #f3f4f6', display: 'flex', flexDirection: 'column' }}>
            <div style={{ padding: 8, borderBottom: '1px solid #f3f4f6', display: 'flex', justifyContent: 'center', alignItems: 'center' }}>
              <div className="skeleton-box" style={{ width: 140, height: 40, borderRadius: 6 }}></div>
            </div>
            <div style={{ padding: 16, borderBottom: '1px solid #f3f4f6' }}>
              <div className="skeleton-box" style={{ width: 200, height: 18, marginBottom: 6 }}></div>
              <div className="skeleton-box" style={{ width: 160, height: 12 }}></div>
              <div className="skeleton-box" style={{ width: 100, height: 12, marginTop: 8 }}></div>
            </div>
            <div style={{ padding: 12 }}>
              {Array.from({ length: 6 }).map((_, i) => (
                <div key={`nav-skel-${i}`} className="skeleton-box" style={{ width: '90%', height: 16, margin: '6px 0', borderRadius: 8 }}></div>
              ))}
            </div>
          </div>
          <div>
            <div style={{ padding: '16px 20px', borderBottom: '2px solid #ef4444', background: '#111827', color: '#ffffff', minHeight: '60px', display: 'flex', alignItems: 'center', gap: 12 }}>
              <div className="skeleton-box" style={{ width: 120, height: 24, borderRadius: 6 }}></div>
            </div>
            <div style={{ padding: 16 }}>
              <div className="skeleton-box" style={{ width: '60%', height: 18, marginBottom: 12 }}></div>
              <div className="skeleton-box" style={{ width: '100%', height: 12, marginBottom: 8 }}></div>
              <div className="skeleton-box" style={{ width: '90%', height: 12, marginBottom: 8 }}></div>
              <div className="skeleton-box" style={{ width: '80%', height: 12 }}></div>
            </div>
          </div>
        </div>
      </div>
    );
  }
  if (error) {
    return (
      <div className="proposal-section" style={{ maxWidth: 720, margin: '0 auto' }}>
        <div className="proposal-section-header"><h2>Proposal</h2></div>
        <div className="error-message">{error}</div>
        <button className="btn-check-outline" onClick={() => {
          const params = new URLSearchParams(location.search || '');
          const emailToken = params.get('token') || '';
          const tokenQuery = emailToken ? `&token=${encodeURIComponent(emailToken)}` : '';
          navigate(`/ProposalAccess?id=${encodeURIComponent(sourceId)}${revision?`&revision=${encodeURIComponent(revision)}`:''}${tokenQuery}`);
        }} style={{ marginTop: 12 }}>Verify email</button>
      </div>
    );
  }

  const header = (data && data.header) || {};
  const sections = (data && data.sections) || [];
  const exec = (data && data.exec_summary) || {};
  const investments = (data && data.investment_rows) || [];
  const validTill = header.valid_till;
  const processImageUrl = buildStorageUrl((data && (data.proven_process_image_url || data.provenProcessImageUrl)) || '');

  const hasExec = !!(exec && (exec.situation || exec.desired_future_state || exec.challenge || exec.recommendation));
  const hasProducts = sections.some(s => s.type === 'product');
  // Merge duplicate process sections (explicit type or text titled Our Proven Process)
  const processCandidates = sections
    .map((s, idx) => ({ s, idx }))
    .filter(({ s }) => {
      const t = (s.title || '').trim().toLowerCase();
      const isNamedProcess = t === 'our proven process' || t === 'proven process';
      return s.type === 'process' || (s.type !== 'product' && isNamedProcess);
    });
  const mergedProcess = (() => {
    if (processCandidates.length === 0 && !(data && data.structure && data.structure.include_proven_process) && !processImageUrl) return null;
    const parts = processCandidates.map(({ s }) => ({ title: s.title || 'Our Proven Process', content: s.content || '' }))
      .filter(p => (p.title || p.content));
    // If only image URL is present (no text parts), still create a section
    if (parts.length === 0 && !processImageUrl) return null;
    return { title: 'Our Proven Process', parts };
  })();
  // Exclude process-like entries and products from generic content list
  const contentSections = sections
    .map((s, idx) => ({ s, idx }))
    .filter(({ s }) => {
      const t = (s.title || '').trim().toLowerCase();
      const isNamedProcess = t === 'our proven process' || t === 'proven process';
      return s.type !== 'product' && s.type !== 'process' && !isNamedProcess;
    });
  const leftNav = [
    { key: 'cover', label: `Proposal for ${header.client_company || ''}` },
    { key: 'exec', label: 'Executive Summary' },
    (mergedProcess || processImageUrl) ? { key: 'process', label: 'Our Proven Process' } : null,
    { key: 'products', label: 'Products' },
    ...contentSections.map(({ s, idx }) => ({ key: `s-${idx}`, label: s.title || 'Section' })),
    investments.length > 0 ? { key: 'investment', label: 'Investment' } : null,
    { key: 'summary', label: 'Project Summary' },
  ].filter(Boolean);

  

  const renderBody = () => {
    // Determine base URL for asset fetching (falls back to backend host)
    const baseUrl = (() => {
      const candidate = (data && (data.base_url || data.baseUrl)) || (header && (header.base_url || header.baseUrl)) || '';
      if (candidate && typeof candidate === 'string') return candidate;
      try {
        // Derive origin from a known absolute API endpoint
        const u = new URL(API_ENDPOINTS.PROPOSALS);
        return u.origin;
      } catch {
        return undefined;
      }
    })();
    if (active === 'cover') {
      const clientLogoSrc = (() => {
        const raw = (header && (header.client_logo_url || header.client_logo))
          || (data && (data.client_logo_url || data.client_logo))
          || '';
        return buildStorageUrl(raw);
      })();
      const proposalNumber = header.proposal_number || header.proposalNumber || '';
      const validTill = header.valid_till || header.validTill || '';
      const salesPerson = header.sales_person || header.salesPerson || '';
      const personnelList = Array.isArray(data?.personnel) ? data.personnel : [];
      // Use centralized date formatting utility
      const fmtDate = formatDate;
      return (
        <div>
          {/* Client Logo - only if exists */}
          {clientLogoSrc && (
            <div style={{ marginBottom: 16, display: 'flex', justifyContent: 'center' }}>
              <img
                src={clientLogoSrc}
                alt={header.client_company || 'Client'}
                style={{ maxHeight: 80, maxWidth: '100%', objectFit: 'contain', display: 'block' }}
                onError={(e)=>{e.currentTarget.style.display='none';}}
              />
            </div>
          )}
          {/* Details cards (stacked vertically: Prepared For, then Prepared By) */}
          <div className="prospect-details-grid" style={{ display: 'grid', gridTemplateColumns: '1fr', rowGap: 16 }}>
            {/* Left: Prepared For */}
            <div style={{ background: '#ffffff', border: '1px solid #f0f1f3', borderRadius: 8, padding: 16 }}>
              <div style={{ color: '#6b7280', fontWeight: 700, marginBottom: 8 }}>Prepared For</div>
              <div style={{ fontWeight: 800, marginBottom: 6 }}>{header.client_company || '—'}</div>
              <div style={{ color: '#6b7280', marginBottom: 10 }}>Main POC, Project Manager</div>
              {(header.client_poc_name || header.client_poc_email || header.client_poc_phone) ? (
                <div style={{ marginBottom: 14 }}>
                  {header.client_poc_name && <div style={{ color: '#111827' }}>{header.client_poc_name}</div>}
                  {header.client_poc_email && <div style={{ color: '#6b7280' }}>{header.client_poc_email}</div>}
                  {header.client_poc_phone && <div style={{ color: '#6b7280' }}>{header.client_poc_phone}{header.client_poc_ext?` ext ${header.client_poc_ext}`:''}</div>}
                </div>
              ) : null}
              {personnelList && personnelList.length > 0 && (
                <div>
                  <div style={{ fontWeight: 700, marginBottom: 8, color: '#111827' }}>Additional Personnel:</div>
                  {personnelList.map((p, i) => (
                    <div key={i} style={{ marginBottom: 12 }}>
                      {p.name && <div style={{ fontWeight: 600 }}>{p.name}</div>}
                      {p.title_role && <div style={{ color: '#6b7280' }}>{p.title_role}</div>}
                      {(p.phone || p.ext) && <div style={{ color: '#6b7280' }}>{p.phone}{p.ext?` ext ${p.ext}`:''}</div>}
                      {p.email && <div style={{ color: '#6b7280' }}>{p.email}</div>}
                    </div>
                  ))}
                </div>
              )}
            </div>
            {/* Right: Prepared By */}
            <div style={{ background: '#ffffff', border: '1px solid #f0f1f3', borderRadius: 8, padding: 16 }}>
              <div style={{ color: '#6b7280', fontWeight: 700, marginBottom: 8 }}>Prepared By</div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 10 }}>
                <div style={{ fontWeight: 800, color: '#ef4444' }}>Company</div>
                <div style={{ color: '#6b7280' }}>Safety • Engineering • Performance</div>
              </div>
              <div className="prospect-info-grid" style={{ display: 'grid', gridTemplateColumns: 'auto 1fr', rowGap: 6, columnGap: 8 }}>
                <div style={{ color: '#6b7280' }}>Proposal #</div>
                <div style={{ fontWeight: 700 }}>{proposalNumber || '—'}</div>
                <div style={{ color: '#6b7280' }}>Revision</div>
                <div style={{ fontWeight: 700 }}>{revision || '0'}</div>
                <div style={{ color: '#6b7280' }}>Valid Till</div>
                <div style={{ fontWeight: 700 }}>{fmtDate(validTill) || '—'}</div>
              </div>
              <div style={{ marginTop: 12 }}>
                {salesPerson && (
                  <div>
                    <div style={{ fontWeight: 700 }}>{salesPerson}</div>
                    <div style={{ color: '#6b7280' }}>Director of Sales</div>
                  </div>
                )}
                {/* Optional contact fields from company settings could be added here if present in payload */}
              </div>
            </div>
          </div>
        </div>
      );
    }
    if (active === 'exec') {
      if (!hasExec) return <div style={{ color: '#6b7280' }}>—</div>;
      const Row = ({ label, value }) => {
        const htmlContent = value || '';
        return (
          <div style={{ marginBottom: 16 }}>
            <div style={{ fontWeight: 700, marginBottom: 6 }}>{label}</div>
            {htmlContent ? (
              <div 
                style={{ color: '#111827' }} 
                dangerouslySetInnerHTML={{ __html: htmlContent }}
              />
            ) : (
              <div style={{ color: '#111827' }}>—</div>
            )}
          </div>
        );
      };
      return (
        <div>
          <Row label="Situation" value={exec.situation} />
          <Row label="Desired Future State" value={exec.desired_future_state} />
          <Row label="Challenge" value={exec.challenge} />
          <Row label="Our Recommendation" value={exec.recommendation} />
        </div>
      );
    }
    if (active === 'process') {
      if (!mergedProcess && !processImageUrl) return <div style={{ color: '#6b7280' }}>—</div>;
      return (
        <div>
          {processImageUrl && (
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', marginBottom: 16 }}>
              <div style={{ fontWeight: 700, marginBottom: 8, fontSize: 18 }}>Our Proven Process</div>
              <img
                src={processImageUrl}
                alt="Our Proven Process"
                style={{
                  width: '100%',
                  maxWidth: 'min(960px, 92vw)',
                  maxHeight: 'calc(100vh - 200px)',
                  height: 'auto',
                  objectFit: 'contain',
                  borderRadius: 8,
                  boxShadow: '0 4px 16px rgba(0,0,0,0.06)'
                }}
                onError={(e)=>{ e.currentTarget.style.display = 'none'; }}
              />
            </div>
          )}
          {(mergedProcess && mergedProcess.parts && mergedProcess.parts.length > 0 ? mergedProcess.parts : []).map((p, i) => (
            <div key={i} style={{ marginBottom: 12 }}>
              {p.title && <div style={{ fontWeight: 700, marginBottom: 6 }}>{p.title}</div>}
              <div style={{ color: '#111827' }}>{p.content || '—'}</div>
            </div>
          ))}
        </div>
      );
    }
    if (active === 'products') {
      const productSections = sections.filter(s => s.type === 'product');
      if (!hasProducts || productSections.length === 0) return <div style={{ color: '#6b7280' }}>No products</div>;
      return (
        <div>
          {productSections.map((s, i) => (
            <div key={i} style={{ marginBottom: 16 }}>
              {s.title && <div style={{ fontWeight: 700, marginBottom: 8 }}>{s.title}</div>}
              <div>
                {(s.products || []).map((p, idx) => {
                  // Try multiple possible keys for product id coming from proposal payloads
                  const productId = p.product_id || p.id || p.productId || p.pid;
                  // Build full URL for product image if relative path is provided
                  const imageDirect = (() => {
                    if (p.product_image_b64) return `data:image/*;base64,${p.product_image_b64}`;
                    const raw = p.product_image_url || p.image_url || p.image || '';
                    return buildStorageUrl(raw);
                  })();
                  // Do NOT fetch dynamically; rely solely on proposal-provided media
                  const imageSrc = imageDirect || '';
                  // Build full URL for technical sheet (PDF)
                  const techUrl = (() => {
                    if (p.technical_sheet_b64) return `data:application/pdf;base64,${p.technical_sheet_b64}`;
                    const raw = p.technical_sheet_url || '';
                    return buildStorageUrl(raw);
                  })();
                  return (
                    <div
                      key={idx}
                      className="prospect-product-row"
                      style={{
                        display: 'grid',
                        gridTemplateColumns: '96px 1fr',
                        gap: 12,
                        padding: '10px 0',
                        borderBottom: '1px solid #f0f1f3',
                        alignItems: 'center'
                      }}
                    >
                      <div style={{ width: 96, height: 72, background: '#f3f4f6', borderRadius: 6, overflow: 'hidden', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                        {imageSrc ? (
                          <img
                            src={imageSrc}
                            alt={p.product_name || 'Product'}
                            style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
                            onError={(e) => { e.currentTarget.style.display = 'none'; }}
                          />
                        ) : null}
                      </div>
                      <div style={{ fontWeight: 500, display: 'flex', flexDirection: 'column' }}>
                        <span>{p.product_name}</span>
                        {techUrl ? (
                          <button
                            type="button"
                            className="product-link"
                            onClick={() => window.open(techUrl, '_blank', 'noopener,noreferrer')}
                            style={{ marginTop: 4, alignSelf: 'flex-start' }}
                          >
                            Technical Sheet
                          </button>
                        ) : null}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      );
    }
    if (active === 'investment') {
      const hasServiceRows = (investments || []).some(r => r.row_type === 'service');
      const hasProductRows = (investments || []).some(r => r.row_type !== 'service');
      const grandTotal = (investments || []).reduce((acc, r) => {
        if (r.row_type === 'service') {
          const total = Number(r.total || r.price || 0);
          return acc + (Number.isFinite(total) ? total : 0);
        }
        const qty = Number(r.qty || 0);
        const price = Number(r.price || 0);
        const disc = Number(r.discount || 0);
        const total = (r.total != null) ? Number(r.total) : (qty * price * (1 - (disc / 100)));
        return acc + (Number.isFinite(total) ? total : 0);
      }, 0);
      const fmt = (n) => {
        const num = Number(n) || 0;
        return `$${num.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
      };
      return (
        <div>
          {hasProductRows && (
            <div>
              <div className="prospect-investment-header" style={{ display: 'grid', gridTemplateColumns: '1fr 2fr 1fr 1fr 1fr 1fr', gap: 16, padding: '10px 0', borderBottom: '1px solid #e5e7eb', fontSize: 12, fontWeight: 700, color: '#4b5563', textTransform: 'uppercase', letterSpacing: 0.5 }}>
            <div>Item</div>
            <div>Description</div>
            <div>Qty</div>
            <div>Price</div>
                <div>Discount %</div>
            <div>Total</div>
          </div>
              {investments.filter(r => r.row_type !== 'service').map((r, i) => {
                const qty = Number(r.qty || 0);
                const price = Number(r.price || 0);
                const disc = Number(r.discount || 0);
                const rowTotal = (r.total != null) ? Number(r.total) : (qty * price * (1 - (disc / 100)));
                return (
                  <div key={`product-${i}`} className="prospect-investment-row" style={{ display: 'grid', gridTemplateColumns: '1fr 2fr 1fr 1fr 1fr 1fr', gap: 16, padding: '8px 0', borderBottom: '1px solid #f0f1f3' }}>
              <div>{r.item}</div>
                    <div style={{ color: '#6b7280' }}>{r.description || '—'}</div>
                    <div>{qty}</div>
                    <div>{fmt(price)}</div>
                    <div>{Number.isFinite(disc) ? `${disc}%` : '0%'}</div>
                    <div style={{ fontWeight: 700 }}>{fmt(Number.isFinite(rowTotal) ? rowTotal : 0)}</div>
                  </div>
                );
              })}
            </div>
          )}
          {hasServiceRows && (
            <div style={{ marginTop: hasProductRows ? 24 : 0 }}>
              <div className="prospect-service-header" style={{ display: 'grid', gridTemplateColumns: '2fr 1fr 1fr', gap: 16, padding: '10px 0', borderBottom: '1px solid #e5e7eb', fontSize: 12, fontWeight: 700, color: '#4b5563', textTransform: 'uppercase', letterSpacing: 0.5 }}>
                <div>Service</div>
                <div>Price</div>
                <div>Total</div>
              </div>
              {investments.filter(r => r.row_type === 'service').map((r, i) => {
                const total = Number(r.total || r.price || 0);
                return (
                  <div key={`service-${i}`} className="prospect-service-row" style={{ display: 'grid', gridTemplateColumns: '2fr 1fr 1fr', gap: 16, padding: '8px 0', borderBottom: '1px solid #f0f1f3' }}>
                    <div>{r.service_name}</div>
                    <div>{fmt(Number(r.price || 0))}</div>
                    <div style={{ fontWeight: 700 }}>{fmt(Number.isFinite(total) ? total : 0)}</div>
                  </div>
                );
              })}
            </div>
          )}
          {(Array.isArray(investments) && investments.length > 0) && (
            <div className="prospect-total-row" style={{ display: 'grid', gridTemplateColumns: hasProductRows ? '1fr 2fr 1fr 1fr 1fr 1fr' : '2fr 1fr 1fr', gap: 16, padding: '12px 0', borderTop: '2px solid #e5e7eb', marginTop: 6 }}>
              <div style={{ fontWeight: 700 }}>Total Investment:</div>
              {hasProductRows && (
                <>
                  <div />
              <div />
              <div />
              <div />
                </>
              )}
              <div style={{ fontWeight: 800, color: '#111827' }}>{fmt(grandTotal)}</div>
            </div>
          )}
        </div>
      );
    }
    if (active === 'summary') {
      const projectSummary = (data && data.project_summary) || '';
      return (
        <div>
          <div style={{ fontWeight: 700, marginBottom: 8 }}>Project Summary</div>
          {projectSummary ? (
            <div 
              style={{ color: '#6b7280' }} 
              dangerouslySetInnerHTML={{ __html: projectSummary }}
            />
          ) : (
            <div style={{ color: '#6b7280' }}>—</div>
          )}
        </div>
      );
    }
    const sec = leftNav.find(s => s.key === active);
    if (sec && String(sec.key).startsWith('s-')) {
      const idx = Number(String(sec.key).split('-')[1]);
      const s = sections[idx];
      if (!s) return null;
      const sectionContent = s.content || '';
      return (
        <div>
          <div style={{ fontWeight: 700, marginBottom: 8 }}>{s.title}</div>
          {sectionContent ? (
            <div 
              style={{ color: '#111827' }} 
              dangerouslySetInnerHTML={{ __html: sectionContent }}
            />
          ) : (
            <div style={{ color: '#111827' }}>—</div>
          )}
        </div>
      );
    }
    return null;
  };

  // Shared accept handler for both sidebar and floating button
  const handleAccept = async () => {
    try {
      setAcceptLoading(true);
      const viewerToken = (() => {
        try { return sessionStorage.getItem(tokenKey) || ''; } catch { return ''; }
      })();
      if (!viewerToken) {
        alert('Session expired. Please verify your access again to continue.');
        setAcceptLoading(false);
        return;
      }
      const payload = {
        base_url: (() => { try { return new URL(API_ENDPOINTS.PROPOSALS).origin; } catch { return window.location.origin; } })(),
        proposal_id: Number(sourceId),
        revision_number: (typeof revision !== 'undefined' && revision !== null && String(revision).trim() !== '') ? Number(revision) : undefined
      };
      const res = await apiCall(API_ENDPOINTS.ACCEPT_AND_SIGN_PROPOSAL_BY_ID(sourceId), {
        method: 'POST',
        headers: { 'Accept': 'application/json', 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      try {
        // Get email from sessionStorage for analytics, fallback to 'anon'
        const viewerEmail = (() => {
          try {
            const storedEmail = sessionStorage.getItem(`prospectEmail:${sourceId}`);
            // Only use stored email if it's a valid email (not a JWT token)
            if (storedEmail && storedEmail.includes('@') && storedEmail.includes('.')) {
              return storedEmail;
            }
          } catch {}
          // Fallback: if no valid email, use 'anon' instead of token
          return 'anon';
        })();
        tracker.recordAction('proposal_accepted', { proposalId: sourceId, viewerId: viewerEmail });
      } catch {}
      try {
        const url = (res && (res.signing_url || res.signingUrl)) || '';
        if (url) setSigningUrl(String(url));
        // Prioritize signed PDF fields - don't use generic file_url immediately after accept
        // as it might be the unsigned PDF. Wait for polling to get the signed version.
        const signedPdf = (res && (
          res.signed_pdf_url || 
          res.signedPdfUrl || 
          res.final_signed_pdf_url ||
          res.final_pdf_url ||
          res.signed_document_url
        )) || '';
        // Only use generic file_url if it's explicitly marked as signed
        const genericPdf = signedPdf ? '' : (res && res.file_url && res.is_signed ? res.file_url : '') || '';
        const finalPdf = signedPdf || genericPdf;
        if (finalPdf) setSignedPdfUrl(buildStorageUrl(String(finalPdf)) || String(finalPdf));
      } catch {}
      setAcceptMessage('To complete the acceptance, please sign the document. The proposal will be accepted once you finish signing.');

      // Start lightweight polling for acceptance status until backend confirms AND signed PDF is available
      // Keep acceptLoading true until we have both accepted status and signed PDF URL
      try {
        const qs = (typeof revision !== 'undefined' && revision !== null && String(revision).trim() !== '')
          ? { revision_number: String(revision) }
          : undefined;
        let cancelled = false;
        const start = Date.now();
        const maxMs = 120 * 1000; // 120s max (increased for signing process)
        const poll = async () => {
          if (cancelled) {
            setAcceptLoading(false);
            return;
          }
          try {
            const url = API_ENDPOINTS.PROSPECT_ACCEPTANCE_STATUS_BY_ID(sourceId, qs);
            const status = await apiCall(url, { method: 'GET' });
            // Expect 'accepted' true or status text 'accepted'
            const s = (status && (status.status || status.acceptance_status || status.state)) || '';
            const acceptedBool = !!(status && status.accepted === true);
            if (acceptedBool || String(s).toLowerCase() === 'accepted') {
              setIsAccepted(true);
              // ONLY check for signed_pdf_url specifically - wait until it transitions from null to a valid URL
              const signedPdfUrlValue = status?.signed_pdf_url;
              
              // Check if signed_pdf_url has transitioned from null to a valid URL
              // Must be: not null, not undefined, not empty string, and a valid URL string
              const hasValidSignedPdfUrl = signedPdfUrlValue !== null && 
                                          signedPdfUrlValue !== undefined && 
                                          String(signedPdfUrlValue).trim() !== '' &&
                                          signedPdfUrlValue !== 'null' &&
                                          signedPdfUrlValue !== 'undefined';
                
              if (hasValidSignedPdfUrl) {
                // We have a valid signed_pdf_url - transition complete, stop loading
                const pdfUrl = buildStorageUrl(String(signedPdfUrlValue)) || String(signedPdfUrlValue);
                  setSignedPdfUrl(pdfUrl);
                setAcceptLoading(false);
                setAcceptMessage(''); // Close the popup if still open
                cancelled = true; // Stop polling
                return;
              }
              
              // signed_pdf_url is still null/undefined/empty - continue polling
              // Keep acceptLoading true and continue polling until we get the URL
              console.log('signed_pdf_url is still null, continuing to poll...', { signedPdfUrlValue, status });
              if (Date.now() - start < maxMs) {
                setTimeout(poll, 2000); // Poll every 2 seconds until signed_pdf_url is available
                return;
              } else {
                // Timeout reached but still no signed_pdf_url - extend timeout and keep polling
                console.warn('Initial timeout reached but signed_pdf_url is still null, extending polling time');
                // Extend max time by another 60 seconds
                const extendedMaxMs = maxMs + 60000;
                if (Date.now() - start < extendedMaxMs) {
                  setTimeout(poll, 2000);
                  return;
                } else {
                  // Final timeout - but still keep loading to show we're waiting
                  console.warn('Extended timeout reached but signed_pdf_url is still not available');
                  // Keep acceptLoading true - user should see we're still waiting
                  return;
                }
              }
            }
          } catch (err) {
            console.warn('Error polling for acceptance status:', err);
            // On error, continue polling if we haven't timed out
              if (Date.now() - start < maxMs) {
              setTimeout(poll, 2000);
                return;
              }
            }
          
          // If not accepted yet, continue polling
          if (Date.now() - start < maxMs) {
            setTimeout(poll, 2000);
          } else {
            // Timeout - but keep loading if we're still waiting for signed_pdf_url
            // Only stop if we're sure we won't get it
            console.warn('Polling timeout reached');
            // Keep acceptLoading true - user should see that we're still waiting
          }
        };
        poll();
        // Note: Don't set a cleanup timeout that stops loading - let polling control it
        // The loader will continue until signed_pdf_url transitions from null to a valid URL
      } catch (err) {
        // Only stop loading on error if it's a critical error
        // Otherwise, let polling continue
        console.error('Error starting acceptance polling:', err);
      }
    } catch (e) {
      alert(e?.message || 'Could not record acceptance.');
      setAcceptLoading(false);
    }
    // Note: Don't set acceptLoading to false in finally - let polling control it
  };

  

  return (
    <div className="proposal-section full-screen" style={{ padding: 0 }}>
      <div className="prospect-viewer-layout" style={{ display: 'grid', gridTemplateColumns: '260px 1fr', height: '100vh' }}>
          <div className={`prospect-viewer-sidebar ${sidebarOpen ? 'open' : ''}`} style={{ background: '#ffffff', borderRight: '1px solid #f3f4f6', display: 'flex', flexDirection: 'column', height: '100vh', maxHeight: '100vh', overflowY: 'auto' }}>
            <button 
              className="prospect-viewer-sidebar-close"
              onClick={() => setSidebarOpen(false)}
              style={{ display: 'none', position: 'absolute', top: '12px', right: '12px', background: 'transparent', border: 'none', cursor: 'pointer', padding: '8px', zIndex: 10 }}
              aria-label="Close menu"
            >
              <X size={20} />
            </button>
          {/* Company Logo */}
          <div style={{ padding: 8, borderBottom: '1px solid #f3f4f6', display: 'flex', justifyContent: 'center', alignItems: 'center' }}>
            <img
              src={newTopLogo}
              alt="Company Logo"
              style={{ height: 60, maxWidth: '100%', objectFit: 'contain' }}
            />
          </div>
          <div style={{ padding: 16, borderBottom: '1px solid #f3f4f6' }}>
            <div style={{ fontWeight: 600, fontSize: 16, color: '#ef4444', marginBottom: 6 }}>{header.title || '—'}</div>
            {header.client_company && <div style={{ color: '#6b7280' }}>For: {header.client_company}</div>}
            {typeof revision !== 'undefined' && <div style={{ color: '#ef4444', fontWeight: 500, marginTop: 6 }}>Revision {revision}</div>}
            {validTill && (
              <div style={{ marginTop: 10, background: '#f3f4f6', borderRadius: 8, padding: 10 }}>
                <div style={{ fontSize: 10, color: '#6b7280' }}>VALID UNTIL:</div>
                <div style={{ color: '#ef4444', fontWeight: 600 }}>{(() => {
                  try {
                    return formatDate(validTill) || validTill;
                  } catch { return validTill; }
                })()}</div>
              </div>
            )}
          </div>
          <div style={{ padding: 12 }}>
            {leftNav.map((item) => (
              <div
                key={item.key}
                onClick={() => {
                  setActive(item.key);
                  setSidebarOpen(false);
                }}
                className={active === item.key ? 'nav-item active' : 'nav-item'}
                style={{ margin: '6px 0', padding: '10px 12px' }}
              >
                <span className="nav-text">{item.label}</span>
              </div>
            ))}
          </div>
          {!previewMode && (
          <div className="prospect-viewer-sidebar-footer" style={{ marginTop: 'auto', position: 'sticky', bottom: 0, background: '#ffffff', borderTop: '1px solid #f3f4f6', padding: 12, zIndex: 5 }}>
            {isAccepted ? (
              <button
                className="btn-success"
                onClick={() => { 
                  if (signedPdfUrl) {
                    try { window.open(signedPdfUrl, '_blank', 'noopener,noreferrer'); } catch {} 
                  } else {
                    // If signedPdfUrl is not available yet, try to fetch it
                    const fetchPdf = async () => {
                      try {
                        const qs = (typeof revision !== 'undefined' && revision !== null && String(revision).trim() !== '')
                          ? { revision_number: String(revision) }
                          : undefined;
                        const url = API_ENDPOINTS.PROSPECT_ACCEPTANCE_STATUS_BY_ID(sourceId, qs);
                        const status = await apiCall(url, { method: 'GET' });
                        const finalPdf = (status && (status.file_url || status.signed_pdf_url || status.signedPdfUrl || status.final_pdf_url || status.pdf_url)) || '';
                        if (finalPdf) {
                          const pdfUrl = buildStorageUrl(String(finalPdf)) || String(finalPdf);
                          setSignedPdfUrl(pdfUrl);
                          try { window.open(pdfUrl, '_blank', 'noopener,noreferrer'); } catch {}
                        } else {
                          alert('Final PDF is not available yet. Please try again in a moment.');
                        }
                      } catch (err) {
                        alert('Unable to load final PDF. Please try again later.');
                      }
                    };
                    fetchPdf();
                  }
                  setSidebarOpen(false);
                }}
                style={{ width: '100%', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 8 }}
              >
                View Accepted Proposal
              </button>
            ) : (
            <button
              className="btn-success"
              onClick={() => {
                handleAccept();
                setSidebarOpen(false);
              }}
                disabled={acceptLoading || isAccepted}
              style={{ width: '100%', opacity: acceptLoading ? 0.7 : 1, cursor: acceptLoading ? 'not-allowed' : 'pointer', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 8 }}
              ref={acceptBtnRef}
            >
              {acceptLoading && <Loader2 size={16} className="animate-spin" />}
                {acceptLoading ? 'Processing...' : 'Accept Proposal'}
            </button>
            )}
          </div>
          )}
        </div>
        <div className="prospect-viewer-content" style={{ background: '#f9fafb' }}>
          <div className="prospect-viewer-header" style={{ padding: '16px 20px', borderBottom: '2px solid #ef4444', background: '#111827', color: '#ffffff', fontWeight: 600, display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, minHeight: '60px' }}>
            <button 
              className="prospect-viewer-menu-toggle"
              onClick={() => setSidebarOpen(!sidebarOpen)}
              style={{ display: 'none', background: 'transparent', border: 'none', color: '#ffffff', cursor: 'pointer', padding: '8px' }}
              aria-label="Toggle menu"
            >
              {sidebarOpen ? <X size={20} /> : <Menu size={20} />}
            </button>
            <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
              {/* Company Logo */}
              <img
                src={newWatermark}
                alt="Company Logo"
                style={{ height: 32, maxWidth: 120, objectFit: 'contain', display: 'block' }}
              />
              {(() => {
                const rawLogo = (header && (header.client_logo_url || header.client_logo)) || '';
                const logoUrl = buildStorageUrl(rawLogo);
                if (!logoUrl) return null;
                return (
                  <img
                    src={logoUrl}
                    alt={header.client_company || 'Client'}
                    style={{ height: 32, maxWidth: 140, objectFit: 'contain', display: 'block', background: '#fff', borderRadius: 4, padding: 4 }}
                    onError={(e)=>{ e.currentTarget.style.display = 'none'; }}
                  />
                );
              })()}
              <span style={{ fontSize: 18, fontWeight: 600 }}>{(() => {
                const current = leftNav.find(i => i.key === active);
                return current ? current.label : 'Proposal';
              })()}</span>
            </div>
          </div>
          <div className="prospect-viewer-body" style={{ padding: 16, color: '#111827' }}>
            {renderBody()}
          </div>
        </div>
      </div>
      {/* Backdrop for mobile sidebar */}
      {sidebarOpen && (
        <div 
          className="prospect-viewer-backdrop"
          onClick={() => setSidebarOpen(false)}
          style={{ display: 'none', position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.5)', zIndex: 998 }}
        />
      )}
      {!previewMode && showFloatingAccept && (
        isAccepted ? (
          <button
            className="btn-success"
            onClick={() => { 
              if (signedPdfUrl) {
                try { window.open(signedPdfUrl, '_blank', 'noopener,noreferrer'); } catch {} 
              } else {
                // If signedPdfUrl is not available yet, try to fetch it
                const fetchPdf = async () => {
                  try {
                    const qs = (typeof revision !== 'undefined' && revision !== null && String(revision).trim() !== '')
                      ? { revision_number: String(revision) }
                      : undefined;
                    const url = API_ENDPOINTS.PROSPECT_ACCEPTANCE_STATUS_BY_ID(sourceId, qs);
                    const status = await apiCall(url, { method: 'GET' });
                    // Prioritize signed PDF fields
                    const signedPdf = (status && (
                      status.signed_pdf_url || 
                      status.signedPdfUrl || 
                      status.final_signed_pdf_url ||
                      status.final_pdf_url ||
                      status.signed_document_url
                    )) || '';
                    const genericPdf = signedPdf ? '' : (status && (status.file_url || status.pdf_url)) || '';
                    const finalPdf = signedPdf || genericPdf;
                    
                    if (finalPdf) {
                      const pdfUrl = buildStorageUrl(String(finalPdf)) || String(finalPdf);
                      setSignedPdfUrl(pdfUrl);
                      try { window.open(pdfUrl, '_blank', 'noopener,noreferrer'); } catch {}
                    } else {
                      alert('Signed PDF is not available yet. Please try again in a moment.');
                    }
                  } catch (err) {
                    alert('Unable to load signed PDF. Please try again later.');
                  }
                };
                fetchPdf();
              }
            }}
            style={{ position: 'fixed', left: 16, bottom: 16, zIndex: 20, boxShadow: '0 10px 20px rgba(0,0,0,0.15)', padding: '10px 16px', borderRadius: 8 }}
          >
            View Accepted Proposal
          </button>
        ) : (
        <button
          className="btn-success"
          onClick={handleAccept}
            disabled={acceptLoading || isAccepted}
          style={{ 
            position: 'fixed', 
            left: 16, 
            bottom: 16, 
            zIndex: 20, 
            boxShadow: '0 10px 20px rgba(0,0,0,0.15)', 
            padding: '10px 16px', 
            borderRadius: 8,
            opacity: acceptLoading ? 0.7 : 1,
            cursor: acceptLoading ? 'not-allowed' : 'pointer',
            display: 'inline-flex',
            alignItems: 'center',
            gap: 8
          }}
        >
          {acceptLoading && <Loader2 size={16} className="animate-spin" />}
          {acceptLoading ? 'Processing...' : 'Accept Proposal'}
        </button>
        )
      )}
      {acceptMessage && (
          <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.45)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000 }}>
          <div style={{ background: '#ffffff', borderRadius: 12, padding: 20, width: 'min(460px, 92vw)', boxShadow: '0 20px 50px rgba(0,0,0,0.3)', textAlign: 'center' }}>
            <div style={{ fontWeight: 800, fontSize: 16, marginBottom: 8, color: '#3b82f6', textAlign: 'center' }}>Signing Required</div>
            <div style={{ color: '#111827', marginBottom: 16, textAlign: 'center', lineHeight: '1.5' }}>{acceptMessage}</div>
            <div style={{ display: 'flex', gap: 8, justifyContent: 'center' }}>
              {signingUrl ? (
                <button
                  className="btn-success"
                  onClick={() => { 
                    try { 
                      window.open(signingUrl, '_blank', 'noopener,noreferrer'); 
                    } catch {} 
                    // Close popup when user clicks "Continue to Sign"
                    // But keep acceptLoading true - button will stay in loading state until signed PDF is available
                    setAcceptMessage(''); 
                    setSigningUrl(''); 
                  }}
                  style={{ padding: '10px 16px', borderRadius: 8 }}
                >
                  Continue to Sign
                </button>
              ) : null}
              <button
                className="btn-secondary"
                onClick={() => { 
                  setAcceptMessage(''); 
                  setSigningUrl(''); 
                }}
                style={{ padding: '10px 16px', borderRadius: 8 }}
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
      {/* SDVOSB Logo - Fixed position in bottom right */}
      {sdvosbLogoUrl && (
        <div
          style={{
            position: 'fixed',
            bottom: 20,
            right: 20,
            zIndex: 1000,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            pointerEvents: 'none'
          }}
        >
          <img
            src={sdvosbLogoUrl}
            alt="SDVOSB Logo"
            style={{
              maxHeight: '60px',
              maxWidth: '120px',
              height: 'auto',
              width: 'auto',
              objectFit: 'contain',
              display: 'block'
            }}
            onError={(e) => {
              console.error('SDVOSB logo failed to load:', e);
              e.currentTarget.style.display = 'none';
            }}
            onLoad={() => {
              console.log('SDVOSB logo loaded successfully');
            }}
          />
        </div>
      )}
    </div>
  );
};

export default ProspectViewer;


