import React, { useEffect, useMemo, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { Copy, ExternalLink, ArrowLeft, Mail, Loader2, Send } from 'lucide-react';
import { apiCall, API_ENDPOINTS, API_HOST } from '../config/api';
import createAnalyticsTracker from '../utils/analytics';
import { formatDate } from '../utils/dateUtils';
import { useProposals } from '../context/ProposalsContext';

const SendProposal = () => {
  const { invalidateProposals } = useProposals();
  const tracker = useMemo(() => createAnalyticsTracker({}), []);
  const navigate = useNavigate();
  const location = useLocation();
  const params = useMemo(() => new URLSearchParams(location.search || ''), [location.search]);
  const sourceId = params.get('sourceId') || '';
  const revision = params.get('revision');

  const [toEmail, setToEmail] = useState('');
  const [subject, setSubject] = useState('');
  const [body, setBody] = useState('');
  const [manualLink, setManualLink] = useState('');
  const [expiryDate, setExpiryDate] = useState('');
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [isSent, setIsSent] = useState(false);
  const [toast, setToast] = useState({ message: '', type: '' });
  const [isCopied, setIsCopied] = useState(false);
  const [latestRevision, setLatestRevision] = useState(0);
  const [canSend, setCanSend] = useState(true);
  const [sendGuardMsg, setSendGuardMsg] = useState('');
  const [ccEmails, setCcEmails] = useState([]);
  const [showMarkPrompt, setShowMarkPrompt] = useState(false);
  const [preparedLink, setPreparedLink] = useState('');

  const showToast = (message, type = 'success') => {
    console.log('Showing toast:', message, type); // Debug log
    setToast({ message, type });
    // Auto-dismiss toast after 3 seconds
    setTimeout(() => {
      setToast({ message: '', type: '' });
    }, 3000);
  };

  useEffect(() => {
    const load = async () => {
      try {
        setLoading(true);
        setError('');
        if (!sourceId) return;
        // Load proposal (or specific revision) to prefill fields
        let base;
        if (typeof revision !== 'undefined' && revision !== null && String(revision).trim() !== '') {
          base = await apiCall(API_ENDPOINTS.PROPOSAL_REVISION_BY_NUM(sourceId, Number(revision)), { method: 'GET' });
        } else {
          base = await apiCall(API_ENDPOINTS.PROPOSAL_BY_ID(sourceId), { method: 'GET' });
        }
        base = (base && base.data) ? base.data : (base || {});
        const header = base.header || {};
        const title = header.title || 'Proposal';
        const clientEmail = header.client_poc_email || '';
        const validTill = header.valid_till || '';
        setExpiryDate(validTill);
        setToEmail(clientEmail);
        setSubject(`Proposal: ${title}${revision?` (Rev ${revision})`:''}`);
        // Set default email body template (leave closing/signature to the sender's Outlook)
        setBody(
          'Hello,\n\n' +
          'Please find your proposal at the secure link below:\n' +
          '[PROPOSAL_LINK]\n\n' +
          'This proposal remains valid until {{VALID_TILL}}. If you have any questions or would like to discuss next steps, please reply to this email.'
        );
        // Compute manual link (frontend deep-link). If your hosted access page differs, adjust here.
        const revQ = revision ? `&revision=${encodeURIComponent(revision)}` : '';
        const origin = window.location.origin;
        // pass client email to prefill on verification page
        const emailQ = clientEmail ? `&email=${encodeURIComponent(clientEmail)}` : '';
        setManualLink(`${origin}/ProposalAccess?id=${encodeURIComponent(sourceId)}${revQ}${emailQ}`);

        // Collect additional client personnel emails for CC
        try {
          const personnel = Array.isArray(base.personnel) ? base.personnel : [];
          const emails = personnel
            .map(p => (p && (p.email || p.client_email || p.to_email)) || '')
            .filter(e => /.+@.+\..+/.test(String(e)))
            .filter(e => String(e).toLowerCase() !== String(clientEmail || '').toLowerCase());
          setCcEmails(emails);
        } catch (_) {
          setCcEmails([]);
        }

        // Additionally, trigger GET /proposals/{id}/send-to-client to fetch prepared send details
        try {
          const prefillUrl = (() => {
            const baseUrl = API_ENDPOINTS.PROPOSAL_SEND_TO_CLIENT(sourceId);
            if (revision) return `${baseUrl}?revision_number=${encodeURIComponent(revision)}`;
            return baseUrl;
          })();
          const sendInfo = await apiCall(prefillUrl, { method: 'GET' });
          const data = (sendInfo && sendInfo.data) ? sendInfo.data : (sendInfo || {});
          // Try to map common field names defensively
          const to = data.to || data.to_email || data.email || data.client_email || '';
          const subj = data.subject || '';
          const bodyText = data.body || data.body_text || data.body_html || '';
          const link = data.link || data.proposal_link || data.url || '';
          const expiry = data.expires_on || data.expiry_date || data.valid_till || '';
          if (to) setToEmail(to);
          if (subj) setSubject(subj);
          if (bodyText) setBody(bodyText);
          if (link) setManualLink(link);
          if (expiry) setExpiryDate(expiry);
        } catch (_) {
          // Ignore if GET is not supported; fields already have sensible defaults
        }
      } catch (e) {
        setError('Failed to load proposal details');
      } finally {
        setLoading(false);
      }
    };
    load();
  }, [sourceId, revision]);

  // Gate sending to base if no revisions, else only latest revision is allowed
  useEffect(() => {
    const run = async () => {
      try {
        if (!sourceId) return;
        const list = await apiCall(API_ENDPOINTS.PROPOSAL_REVISIONS(sourceId), { method: 'GET' });
        const revisions = Array.isArray(list) ? list : (list?.data || list?.results || list?.items || []);
        const latest = Math.max(0, ...revisions.map(r => Number(r?.revision_number || 0) || 0));
        setLatestRevision(latest);
        if (latest > 0) {
          const current = (revision != null && String(revision).trim() !== '') ? Number(revision) : 0;
          const ok = current === latest;
          setCanSend(ok);
          setSendGuardMsg(ok ? '' : `Only latest revision ${latest} can be sent.`);
        } else {
          // No revisions exist → allow base to be sent
          setCanSend(true);
          setSendGuardMsg('');
        }
      } catch (_) {
        // On failure, default to allowing to avoid blocking, but no message
        setCanSend(true);
        setSendGuardMsg('');
      }
    };
    run();
  }, [sourceId, revision]);

  const onCopyLink = async () => {
    try { 
      await navigator.clipboard.writeText(manualLink);
      setIsCopied(true);
      // Reset to "Copy Link" after 2 seconds
      setTimeout(() => {
        setIsCopied(false);
      }, 2000);
    } catch (_) {}
  };

  const onSendFromOutlook = async () => {
    try {
      setSending(true);
      if (!toEmail) {
        setError('Please enter a recipient email address.');
        setSending(false);
        return;
      }

      // First, get a tokenized URL by calling the dispatch API. Require token for Outlook send.
      let tokenizedLink = '';
      try {
        const res = await apiCall(API_ENDPOINTS.PROPOSAL_PREPARE_LINK(sourceId), {
          method: 'POST',
          headers: { 'Accept': 'application/json', 'Content-Type': 'application/json' },
          body: JSON.stringify({
            proposal_link: manualLink,
            revision_number: revision ? Number(revision) : undefined,
            subject: subject || `Proposal: ${sourceId}`,
            to_email: toEmail
          })
        });
        if (res && res.proposal_link && res.token) {
          const url = new URL(res.proposal_link, window.location.origin);
          url.searchParams.set('token', String(res.token));
          tokenizedLink = url.toString();
          // Store the prepared link for display
          setPreparedLink(tokenizedLink);
        }
      } catch (e) {
        console.warn('Failed to get tokenized URL:', e);
      }

      if (!tokenizedLink) {
        setError('Could not generate a secure tokenized link. Please try again using "Send via System" or retry later.');
        setSending(false);
        return;
      }

      // Build a minimal, robust body for mailto (mailto has URL length limits)
      // Prefer frontend host in the link used in emails
      const safeLink = tokenizedLink.replace(API_HOST, window.location.origin);
      const minimalBody = `View your proposal:\n${safeLink}`;
      const formattedExpiryDate = expiryDate ? formatDate(expiryDate) : '';
      const fullBody = (body || '').replace('[PROPOSAL_LINK]', safeLink).replace('{{VALID_TILL}}', formattedExpiryDate);
      const plainTextBody = fullBody;
      
      // Create mailto URL with manual encoding to avoid + signs
      const subjectText = subject || `Proposal: ${sourceId}`;
      const bodyText = plainTextBody;
      
      // Manually encode only special characters, not spaces
      const encodeForMailto = (str) => {
        return str
          .replace(/%/g, '%25')
          .replace(/&/g, '%26')
          .replace(/\+/g, '%2B')
          .replace(/=/g, '%3D')
          .replace(/\?/g, '%3F')
          .replace(/#/g, '%23')
          .replace(/\n/g, '%0A')
          .replace(/\r/g, '%0D');
      };
      
      // Prefer minimal body to avoid mailto length issues
      const ccParam = (ccEmails && ccEmails.length > 0) ? `&cc=${encodeForMailto(ccEmails.join(','))}` : '';
      const mailtoMinimal = `mailto:${toEmail}?subject=${encodeForMailto(subjectText)}&body=${encodeForMailto(minimalBody)}${ccParam}`;
      const mailtoFull = `mailto:${toEmail}?subject=${encodeForMailto(subjectText)}&body=${encodeForMailto(bodyText)}${ccParam}`;
      const chosen = mailtoFull.length <= 1800 ? mailtoFull : mailtoMinimal;
      
      // Copy proposal link to clipboard as fallback in case Outlook is not installed
      try { 
        await navigator.clipboard.writeText(safeLink); 
      } catch {}
      
      // If even minimal exceeds threshold, fall back to subject-only and copy body to clipboard
      if (chosen.length > 1900) {
        try { await navigator.clipboard.writeText(plainTextBody); } catch {}
        const subjectOnly = `mailto:${toEmail}?subject=${encodeForMailto(subjectText)}${ccParam}`;
        window.open(subjectOnly, '_self');
        showToast('Email opened. Proposal link copied to clipboard. Paste into the email body.', 'success');
      } else {
        window.open(chosen, '_self');
      }
      // Show manual confirmation prompt to mark as sent
      setShowMarkPrompt(true);
      setSending(false);
      
      // Track the action
      try { 
        tracker.recordAction('proposal_dispatched_outlook', { proposalId: String(sourceId) }); 
      } catch {}
      
      showToast('Opening default email app. If Outlook is not installed, please copy the proposal link below.', 'success');
      
    } catch (err) {
      setError('Failed to open email app. Please try again.');
      setSending(false);
    }
  };

  const onConfirmMarkSent = async () => {
    try {
      setSending(true);
      await apiCall(API_ENDPOINTS.PROPOSAL_MARK_SENT(sourceId), {
        method: 'POST',
        headers: { 'Accept': 'application/json', 'Content-Type': 'application/json' },
        body: JSON.stringify({
          channel: 'outlook',
          revision_number: revision ? Number(revision) : undefined,
        })
      });
      setShowMarkPrompt(false);
      setIsSent(true);
      // Show toast directly
      setToast({ message: 'Sent', type: 'success' });
      // Auto-dismiss after 3 seconds
      setTimeout(() => {
        setToast({ message: '', type: '' });
      }, 3000);
      invalidateProposals(); // Invalidate cache to refresh dashboard
    } catch (e) {
      setError('Could not mark as sent. Please try again.');
    } finally {
      setSending(false);
    }
  };

  // Validation functions (same as CreateProposal)
  const validateRequired = (v) => {
    if (v == null) return 'Required';
    const s = String(v).trim();
    return s ? '' : 'Required';
  };
  const validateTitle = (v) => {
    if (v == null) return 'Required';
    const s = String(v).trim();
    if (!s) return 'Required';
    const withoutSpaces = s.replace(/\s+/g, '');
    if (!withoutSpaces) return 'Required';
    const emojiRegex = /[\u{1F300}-\u{1F9FF}\u{2600}-\u{26FF}\u{2700}-\u{27BF}\u{1F600}-\u{1F64F}\u{1F680}-\u{1F6FF}\u{1F1E0}-\u{1F1FF}\u{1F900}-\u{1F9FF}\u{1FA00}-\u{1FA6F}\u{1FA70}-\u{1FAFF}\u{2190}-\u{21FF}\u{2300}-\u{23FF}\u{2B50}-\u{2B55}\u{FE00}-\u{FE0F}\u{200D}\u{20E3}\u{E000}-\u{F8FF}]/u;
    if (emojiRegex.test(s)) return 'Proposal title should be entered in alphabets and alphanumeric values only, emojis are not allowed';
    if (!/^[a-zA-Z0-9\s]+$/.test(s)) return 'Proposal title should only contain alphabets, numbers, and spaces. Special characters are not allowed';
    if (!/[a-zA-Z0-9]/.test(s)) return 'Proposal title should contain at least some alphabetic or numeric characters';
    return '';
  };
  const validateEmail = (v) => {
    const s = String(v || '').trim();
    if (!s) return 'Required';
    return /.+@.+\..+/.test(s) ? '' : 'Invalid email';
  };
  const validateDate = (v) => {
    if (!v) return 'Required';
    const d = new Date(v);
    return Number.isNaN(d.getTime()) ? 'Invalid date' : (function(){
      const inputISO = d.toISOString().slice(0,10);
      const todayISO = new Date().toISOString().slice(0,10);
      if (inputISO === todayISO) return 'Valid Till cannot be today';
      return '';
    })();
  };
  const validateClientCompany = (v) => {
    const s = String(v || '').trim();
    if (!s) return 'Required';
    if (s.length > 50) return 'Client company must be at most 50 characters';
    if (/^\d$/.test(s)) return 'Client company should not be a single number';
    if (/^[a-zA-Z]$/.test(s)) return 'Client company should not be a single character';
    if (/^[^a-zA-Z0-9]$/.test(s)) return 'Client company should not be a single special character';
    const noSpaces = s.replace(/\s+/g, '');
    const emojiOnlyRegex = /^[\u{1F300}-\u{1F9FF}\u{2600}-\u{26FF}\u{2700}-\u{27BF}\u{1F600}-\u{1F64F}\u{1F680}-\u{1F6FF}\u{1F1E0}-\u{1F1FF}\u{1F900}-\u{1F9FF}\u{1FA00}-\u{1FA6F}\u{1FA70}-\u{1FAFF}\u{2190}-\u{21FF}\u{2300}-\u{23FF}\u{2B50}-\u{2B55}\u{FE00}-\u{FE0F}\u{200D}\u{20E3}\u{E000}-\u{F8FF}]+$/u;
    if (noSpaces && emojiOnlyRegex.test(noSpaces)) return 'Client company should not be only emojis';
    const containsEmoji = /[\u{1F300}-\u{1F9FF}\u{2600}-\u{26FF}\u{2700}-\u{27BF}\u{1F600}-\u{1F64F}\u{1F680}-\u{1F6FF}\u{1F1E0}-\u{1F1FF}\u{1F900}-\u{1F9FF}\u{1FA00}-\u{1FA6F}\u{1FA70}-\u{1FAFF}\u{2190}-\u{21FF}\u{2300}-\u{23FF}\u{2B50}-\u{2B55}\u{FE00}-\u{FE0F}\u{200D}\u{20E3}\u{E000}-\u{F8FF}]/u.test(s);
    const containsDigit = /\d/.test(s);
    if (containsEmoji && containsDigit) return 'Client company should not contain emojis with numbers';
    if (!/[a-zA-Z0-9]/.test(s)) return 'Client company should not be only special characters';
    return '';
  };

  const validateProposalBeforeSend = async () => {
    if (!sourceId) {
      setError('Proposal ID is required');
      return false;
    }

    try {
      // Fetch proposal data
      let proposalData;
      if (typeof revision !== 'undefined' && revision !== null && String(revision).trim() !== '') {
        proposalData = await apiCall(API_ENDPOINTS.PROPOSAL_REVISION_BY_NUM(sourceId, Number(revision)), { method: 'GET' });
      } else {
        proposalData = await apiCall(API_ENDPOINTS.PROPOSAL_BY_ID(sourceId), { method: 'GET' });
      }
      
      const data = (proposalData && proposalData.data) ? proposalData.data : (proposalData || {});
      const header = data.header || {};
      
      // Validate required fields (same validations as CreateProposal.jsx)
      const errors = [];
      
      // Title validation
      const titleError = validateTitle(header.title);
      if (titleError) errors.push(`Title: ${titleError}`);
      
      // Client company validation
      const companyError = validateClientCompany(header.client_company);
      if (companyError) errors.push(`Client Company: ${companyError}`);
      
      // Client POC name validation
      const pocError = validateRequired(header.client_poc_name);
      if (pocError) errors.push(`Client POC: ${pocError}`);
      
      // Client POC email validation
      const emailError = validateEmail(header.client_poc_email);
      if (emailError) errors.push(`Client POC Email: ${emailError}`);
      
      // Valid Till date validation
      const dateError = validateDate(header.valid_till);
      if (dateError) errors.push(`Valid Till: ${dateError}`);
      
      // Client phone validation (optional but if present, basic checks)
      if (header.client_poc_phone && String(header.client_poc_phone).trim().length < 7) {
        errors.push('Client phone looks too short');
      }
      
      // Sales person validation (recommended if sales people are configured)
      // Note: We can't check salesPeople list here, but we can validate if sales_person field exists and is required
      // This is a soft validation - won't block sending if missing
      
      // Check sections if custom sections are enabled
      if (data.structure && data.structure.include_custom_sections) {
        const sections = data.sections || [];
        const hasSection = sections.some((s) => {
          const titleOk = s && s.title && String(s.title).trim() !== '';
          const contentOk = s && s.content && String(s.content).trim() !== '';
          // Check for product/showcase sections
          const showcaseOk = (s.type === 'showcase' || s.type === 'product') && Array.isArray(s.products || s.items) && (s.products || s.items).length > 0;
          return titleOk || contentOk || showcaseOk;
        });
        if (!hasSection) {
          errors.push('Add at least one section or showcase item');
        }
      }
      
      // Check investment rows if investment table is enabled
      if (data.structure && data.structure.include_investment_table) {
        const investmentRows = data.investment_rows || [];
        const sections = data.sections || [];
        const hasRow = investmentRows.some((r) => {
          // Handle service rows
          if (r.row_type === 'service' || r.rowType === 'service') {
            const nameOk = (r.service_name || r.serviceName) && String(r.service_name || r.serviceName).trim() !== '';
            const priceOk = Number(r.price || r.servicePrice || 0) > 0 || Number(r.total || 0) > 0;
            return nameOk && priceOk;
          }
          // Handle regular product rows
          const itemOk = r.item && String(r.item).trim() !== '';
          const priceOk = Number(r.price || 0) > 0 || Number(r.total || 0) > 0;
          const qtyOk = (Number(r.qty || 0) || 0) >= 0; // allow 0 qty only if total > 0
          return (itemOk && priceOk) || (priceOk && qtyOk);
        });
        // Check for showcase products in sections
        const hasShowcase = sections.some((s) => {
          const isProductSection = s.type === 'showcase' || s.type === 'product';
          const hasProducts = Array.isArray(s.products || s.items) && (s.products || s.items).length > 0;
          return isProductSection && hasProducts;
        });
        if (!hasRow && !hasShowcase) {
          errors.push('Add at least one investment row or showcase product');
        }
      }
      
      if (errors.length > 0) {
        setError(`Please fix the following errors before sending:\n${errors.join('\n')}`);
        return false;
      }
      
      return true;
    } catch (err) {
      setError(`Failed to validate proposal: ${err?.message || 'Unknown error'}`);
      return false;
    }
  };

  const onSendToClient = async () => {
    try {
      setSending(true);
      setMessage('');
      setError('');
      
      // Validate proposal before sending
      const isValid = await validateProposalBeforeSend();
      if (!isValid) {
        setSending(false);
        return;
      }
      
      const formattedExpiryDate = expiryDate ? formatDate(expiryDate) : '';
      const finalBody = (body || '').replace('[PROPOSAL_LINK]', manualLink).replace('{{VALID_TILL}}', formattedExpiryDate);
      // Send directly to backend via API (dispatch-to-client)
      try {
        if (sourceId) {
          // Compute expires_in_minutes from valid till if available
          let expiresInMinutes = 20160; // default 14 days
          try {
            if (expiryDate) {
              const now = new Date();
              const d = new Date(expiryDate);
              d.setHours(23, 59, 59, 999);
              const diffMs = d.getTime() - now.getTime();
              if (!Number.isNaN(diffMs) && diffMs > 0) {
                expiresInMinutes = Math.ceil(diffMs / 60000);
              }
            }
          } catch (_) {}
          
          const formattedExpiryDate = expiryDate ? formatDate(expiryDate) : '';
          const htmlTemplate = `Hello,<br/><br/>` +
            `Please find your proposal at the secure link below:<br/>` +
            `<a href="${manualLink}" target="_blank" rel="noopener noreferrer">View Proposal</a><br/><br/>` +
            `This proposal remains valid until ${formattedExpiryDate}. If you have any questions or would like to discuss next steps, please reply to this email.`;
            
          const res = await apiCall(API_ENDPOINTS.PROPOSAL_DISPATCH_TO_CLIENT(sourceId), {
            method: 'POST',
            headers: { 'Accept': 'application/json', 'Content-Type': 'application/json' },
            body: JSON.stringify({
              body_html: htmlTemplate,
              expires_in_minutes: expiresInMinutes,
              proposal_link: manualLink,
              revision_number: revision ? Number(revision) : undefined,
              subject: subject || `Proposal: ${sourceId}`,
              to_email: toEmail
            })
          });
          
          try {
            const revisionNumber = (typeof revision !== 'undefined' && revision !== null && String(revision).trim() !== '')
              ? Number(revision)
              : null;
            tracker.recordAction('proposal_dispatched', { proposalId: String(sourceId), revisionNumber });
          } catch {}
          
          // Fire-and-forget cover price generation in background
          try {
            const url = API_ENDPOINTS.GENERATE_COVER_PRICE(sourceId);
            apiCall(url, { method: 'POST', headers: { 'Accept': 'application/json' } });
          } catch (_) {}
          
          // Handle response
          if (res && res.status === 'sent') {
            // Update proposal link with token from response
            const proposalLink = res.proposal_link;
            const token = res.token;
            
            if (proposalLink && token) {
              try {
                const url = new URL(proposalLink, window.location.origin);
                url.searchParams.set('token', String(token));
                setManualLink(url.toString());
                
                // Send updated email with tokenized URL
                const formattedExpiryDate = expiryDate ? formatDate(expiryDate) : '';
                const updatedHtmlTemplate = `Hello,<br/><br/>` +
                  `Please find your proposal at the secure link below:<br/>` +
                  `<a href="${url.toString()}" target="_blank" rel="noopener noreferrer">View Proposal</a><br/><br/>` +
                  `This proposal remains valid until ${formattedExpiryDate}. If you have any questions or would like to discuss next steps, please reply to this email.`;
                
                // Send updated email with tokenized URL
                try {
                  await apiCall(API_ENDPOINTS.PROPOSAL_DISPATCH_TO_CLIENT(sourceId), {
                    method: 'POST',
                    headers: { 'Accept': 'application/json', 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                      body_html: updatedHtmlTemplate,
                      expires_in_minutes: expiresInMinutes,
                      proposal_link: url.toString(),
                      revision_number: revision ? Number(revision) : undefined,
                      subject: subject || `Proposal: ${sourceId}`,
                      to_email: toEmail
                    })
                  });
                } catch (_) {
                  // If second email fails, continue with success
                }
              } catch (_) {
                setManualLink(proposalLink);
              }
            } else if (proposalLink) {
              setManualLink(proposalLink);
            }
            
            // Store token in session storage
            if (token) {
              try { 
                sessionStorage.setItem(`prospectDispatchToken:${sourceId}`, String(token)); 
              } catch (_) {}
            }
            
            // Stop loader animation and show success
            setSending(false);
            showToast('Sent', 'success');
            setIsSent(true);
            invalidateProposals(); // Invalidate cache to refresh dashboard
          } else {
            setSending(false);
            showToast('Proposal sent successfully!', 'success');
            setIsSent(true);
            invalidateProposals(); // Invalidate cache to refresh dashboard
          }
        }
      } catch (err) {
        setError('Failed to send proposal. Please try again.');
        setSending(false);
      }
    } catch (err) {
      setError('Failed to send proposal. Please try again.');
      setSending(false);
    }
  };

  if (loading) {
    return (
      <div className="proposal-section" style={{ maxWidth: 840, margin: '0 auto', paddingBottom: 16 }}>
        <div className="proposal-section-header" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <div className="skeleton-box" style={{ width: '160px', height: '24px', borderRadius: 6 }}></div>
          <div className="skeleton-box" style={{ width: '120px', height: '36px', borderRadius: 10 }}></div>
        </div>
        <div style={{ padding: 16, border: '1px solid #eef2f7', borderRadius: 12, background: '#ffffff' }}>
          <div className="form-group" style={{ margin: 0 }}>
            <div className="skeleton-box" style={{ width: '100px', height: '14px', marginBottom: 8 }}></div>
            <div className="skeleton-box" style={{ width: '100%', height: '42px', borderRadius: 6 }}></div>
          </div>
          <div className="form-group" style={{ marginTop: 14 }}>
            <div className="skeleton-box" style={{ width: '80px', height: '14px', marginBottom: 8 }}></div>
            <div className="skeleton-box" style={{ width: '100%', height: '42px', borderRadius: 6 }}></div>
          </div>
          <div className="form-group" style={{ marginTop: 14 }}>
            <div className="skeleton-box" style={{ width: '90px', height: '14px', marginBottom: 8 }}></div>
            <div className="skeleton-box" style={{ width: '100%', height: '160px', borderRadius: 6 }}></div>
          </div>
          <div style={{ display: 'flex', gap: 12, marginTop: 16 }}>
            <div className="skeleton-box" style={{ flex: 1, height: '44px', borderRadius: 8 }}></div>
            <div className="skeleton-box" style={{ flex: 1, height: '44px', borderRadius: 12 }}></div>
          </div>
        </div>
        <div className="personnel-card" style={{ padding: 16, marginTop: 16 }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <div className="skeleton-box" style={{ width: '120px', height: '16px' }}></div>
            <div className="skeleton-box" style={{ width: '100px', height: '32px', borderRadius: 8 }}></div>
          </div>
          <div style={{ marginTop: 8 }}>
            <div className="skeleton-box" style={{ width: '100%', height: '12px', marginBottom: 6 }}></div>
            <div className="skeleton-box" style={{ width: '80%', height: '12px' }}></div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="proposal-section" style={{ maxWidth: 840, margin: '0 auto', paddingBottom: 16 }}>
      <div className="proposal-section-header" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <h2>Send Proposal</h2>
        <button className="btn-check-outline" onClick={() => navigate(`/proposals/preview?sourceId=${encodeURIComponent(sourceId)}${revision?`&revision=${encodeURIComponent(revision)}`:''}&viewOnly=true`)} style={{ padding: '10px 16px', borderRadius: 10 }}>
          <ArrowLeft size={16} />
          Back to Preview
        </button>
      </div>

        {!canSend && (
          <div style={{ margin: '12px 0 0 0', padding: 12, border: '1px solid #fee2e2', background: '#fef2f2', color: '#991b1b', borderRadius: 8 }}>
            <div style={{ fontWeight: 700, marginBottom: 6 }}>{sendGuardMsg}</div>
            {Number(latestRevision) > 0 && (
              <button
                type="button"
                className="btn-check-outline"
                onClick={() => navigate(`/proposals/send?sourceId=${encodeURIComponent(sourceId)}&revision=${encodeURIComponent(latestRevision)}`)}
                style={{ padding: '8px 12px', borderRadius: 8 }}
              >
                Go to latest revision {latestRevision}
              </button>
            )}
          </div>
        )}

      {error && <div className="error-message" style={{ marginBottom: 16 }}>{error}</div>}
      
      {/* Toast */}
      {toast.message && (
        <div 
          style={{
            position: 'fixed',
            top: '20px',
            right: '20px',
            zIndex: 9999,
            padding: '12px 20px',
            borderRadius: '8px',
            backgroundColor: toast.type === 'success' ? '#10b981' : '#ef4444',
            color: '#ffffff',
            fontSize: '14px',
            fontWeight: 500,
            boxShadow: '0 4px 6px -1px rgba(0, 0, 0, 0.1), 0 2px 4px -1px rgba(0, 0, 0, 0.06)',
            display: 'flex',
            alignItems: 'center',
            gap: 8,
            minWidth: '200px',
            maxWidth: '400px',
            wordWrap: 'break-word',
            lineHeight: '1.5'
          }}
        >
          {toast.type === 'success' && <Send size={16} style={{ flexShrink: 0 }} />}
          <span style={{ 
            whiteSpace: 'normal', 
            wordBreak: 'break-word',
            wordSpacing: 'normal',
            letterSpacing: 'normal',
            display: 'inline-block'
          }}>
            {toast.message}
          </span>
        </div>
      )}
      
      {message && <div className="success-message" style={{ marginBottom: 16 }}>{message}</div>}

      <div style={{ padding: 16, border: '1px solid #eef2f7', borderRadius: 12, background: '#ffffff', display: 'flex', flexDirection: 'column', gap: 16 }}>
        <div className="form-group" style={{ margin: 0 }}>
          <label className="form-label" style={{ marginBottom: 6 }}>Send To</label>
          <input type="email" className="form-input" value={toEmail} onChange={(e)=>setToEmail(e.target.value)} placeholder="client@example.com" />
        </div>

        <div className="form-group" style={{ margin: 0 }}>
          <label className="form-label" style={{ marginBottom: 6 }}>Subject</label>
          <input type="text" className="form-input" value={subject} onChange={(e)=>setSubject(e.target.value)} />
        </div>

        <div className="form-group" style={{ margin: 0 }}>
          <label className="form-label" style={{ marginBottom: 6 }}>Email Body</label>
          <textarea className="form-textarea" value={body} onChange={(e)=>setBody(e.target.value)} style={{ minHeight: 220, padding: 12 }} />
          <p className="form-help" style={{ marginTop: 6 }}>The [PROPOSAL_LINK] placeholder will be replaced with the actual secure proposal URL.</p>
        </div>
        <div style={{ marginTop: 4, display: 'flex', gap: 12 }}>
          <button 
            className="btn-check-outline" 
            onClick={onSendFromOutlook} 
            disabled={sending || !canSend}
            style={{ 
              display: 'inline-flex', 
              alignItems: 'center', 
              gap: 10, 
              flex: 1,
              justifyContent: 'center',
              opacity: (sending || !canSend) ? 0.7 : 1,
              cursor: (sending || !canSend) ? 'not-allowed' : 'pointer',
              position: 'relative'
            }}
          >
            {sending ? <Loader2 size={16} className="animate-spin" /> : <Send size={16} />}
            {sending ? 'Preparing…' : 'Send from Outlook'}
          </button>
        </div>
        {sending && (
          <div style={{ marginTop: 8, color: '#6b7280', display: 'flex', alignItems: 'center', gap: 8 }}>
            <Loader2 size={14} className="animate-spin" />
            <span>Generating secure link…</span>
          </div>
        )}
        {showMarkPrompt && !sending && (
          <div style={{ marginTop: 10, padding: 12, border: '1px solid #e5e7eb', borderRadius: 8, background: '#f9fafb', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
            <div style={{ color: '#111827' }}>Did the email send successfully from Outlook?</div>
            <div style={{ display: 'flex', gap: 8 }}>
              <button className="btn-check-outline" onClick={() => setShowMarkPrompt(false)}>Not yet</button>
              <button className="btn-success" onClick={onConfirmMarkSent} disabled={sending}>
                {sending ? <Loader2 size={14} className="animate-spin" /> : null}
                {sending ? 'Marking…' : 'Mark as Sent'}
              </button>
            </div>
          </div>
        )}
        <div style={{ marginTop: 12, color: '#6b7280' }}>
          The proposal link is tokenized for secure access and prefilled in your default email app.
        </div>
      </div>

      <div className="personnel-card" style={{ padding: 16, marginTop: 16 }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <div style={{ fontWeight: 700 }}>Proposal Link</div>
          {(isSent || preparedLink) && (
            <button 
              type="button" 
              className="btn-check-outline" 
              onClick={async () => {
                const linkToCopy = preparedLink || manualLink;
                try { 
                  await navigator.clipboard.writeText(linkToCopy);
                  setIsCopied(true);
                  setTimeout(() => setIsCopied(false), 2000);
                } catch (_) {}
              }} 
              style={{ 
                display: 'inline-flex', 
                alignItems: 'center', 
                gap: 8,
                background: isCopied ? '#10b981' : undefined,
                color: isCopied ? 'white' : undefined,
                borderColor: isCopied ? '#10b981' : undefined
              }}
            >
              <Copy size={14} />
              {isCopied ? 'Copied!' : 'Copy Link'}
            </button>
          )}
        </div>
        <div style={{ marginTop: 8, color: '#6b7280', fontSize: 13, wordBreak: 'break-all' }}>
          {preparedLink ? (
            <a href={preparedLink} target="_blank" rel="noopener noreferrer" style={{ color: '#3b82f6', textDecoration: 'underline' }}>
              {preparedLink}
            </a>
          ) : isSent ? (
            manualLink
          ) : (
            'Proposal link will be generated after sending to client...'
          )}
        </div>
      </div>

      <div className="personnel-card" style={{ padding: 16, marginTop: 16, background: '#fffbeb', border: '1px solid #fef3c7' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, color: '#b45309', fontWeight: 700 }}>
          <span role="img" aria-label="alert">⏱️</span>
          Expiry Date
        </div>
        <div style={{ marginTop: 6, color: '#92400e' }}>Expires on {expiryDate ? formatDate(expiryDate) : '—'}.</div>
      </div>

      
    </div>
  );
};

export default SendProposal;


