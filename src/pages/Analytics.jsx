import React, { useEffect, useMemo, useState, useRef } from 'react';
import { useLocation } from 'react-router-dom';
import { BarChart3, TrendingUp, Clock, Filter, ChevronDown } from 'lucide-react';
import { apiCall, API_ENDPOINTS } from '../config/api';
import createAnalyticsTracker from '../utils/analytics';
import { formatDate } from '../utils/dateUtils';

const Analytics = () => {
  const location = useLocation();
  const [selectedStatus, setSelectedStatus] = useState('All');
  const [expanded, setExpanded] = useState({});
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [proposals, setProposals] = useState([]);
  const [metrics, setMetrics] = useState([]);
  const [aggregatedAnalytics, setAggregatedAnalytics] = useState({}); // Store aggregated analytics per proposal
  const tracker = useMemo(() => createAnalyticsTracker({}), []);

  // Get proposalId from URL parameters
  const searchParams = new URLSearchParams(location.search || '');
  const selectedProposalId = searchParams.get('proposalId');


  // Gate for showing local (browser) analytics aggregates
  const USE_LOCAL_ANALYTICS = false;

  useEffect(() => {
    const load = async () => {
      try {
        setLoading(true);
        setError('');
        const res = await apiCall(API_ENDPOINTS.PROPOSALS, { method: 'GET' });
        const list = Array.isArray(res) ? res : (res?.items || res?.results || res?.data || []);
        const normalized = list.map((p, idx) => {
          const id = p.id || p.proposal_id || idx;
          const proposalNumber = (
            p.proposal_number || p.proposalNumber || p.proposal_no || p.number ||
            (p.header && (p.header.proposal_number || p.header.proposalNumber)) ||
            (p.metadata && (p.metadata.proposal_number || p.metadata.proposalNumber)) ||
            ''
          );
          const nameBase = p.title || p.name || `Proposal ${id}`;
          const name = proposalNumber ? proposalNumber : nameBase;
          const client = p.client_company || p.client || (p.header && p.header.client_company) || '';
          const sentDateRaw = p.sent_at || p.sentAt || p.dispatched_at || p.created_at || p.createdAt || '';
          const sentDateTs = sentDateRaw ? new Date(sentDateRaw).getTime() : undefined;
          const sentDate = sentDateTs ? formatDate(sentDateTs) : '';
          const expiryRaw =
            p.valid_till || p.validTill || p.valid_until || p.validUntil || p.expires_at || p.expiresAt ||
            (p.header && (p.header.valid_till || p.header.validTill || p.header.expires_at || p.header.expiresAt)) ||
            (p.metadata && (p.metadata.valid_till || p.metadata.validTill || p.metadata.expires_at || p.metadata.expiresAt)) ||
            '';
          const expiryTs = expiryRaw ? new Date(expiryRaw).getTime() : undefined;
          const isExpired = expiryTs ? (Date.now() > expiryTs) : false;
          const expiresIn = expiryTs ? formatDate(expiryTs) || '—' : '—';
          const statusRaw = (p.status || p.proposal_status || '').toString().toLowerCase();
          const norm = statusRaw === 'send' ? 'sent' : statusRaw;
          const status = norm.charAt(0).toUpperCase() + norm.slice(1);
          const valueNum = Number(p.total_value ?? p.total ?? p.value ?? (p.header && p.header.total_value) ?? 0) || 0;
          const revisionNumber = p.revision_number || p.revisionNumber || (p.is_revision ? (p.revision_number || null) : null);
          return { id, name, client, sentDate, sentDateTs, expiresIn, expiryTs, isExpired, status, statusNorm: norm, valueNum, views: 0, proposalNumber, revisionNumber };
        });

        // Fetch aggregated analytics for ALL proposals (single API call)
        let serverAggMap = {};
        try {
          const resp = await apiCall(API_ENDPOINTS.PROPOSAL_ANALYTICS_ROOT, {
            method: 'GET',
            headers: { 'Accept': 'application/json' }
          });
          const arr = Array.isArray(resp) ? resp : (resp?.items || resp?.results || resp?.data || []);
          serverAggMap = (arr || []).reduce((map, r) => {
            const pid = String(r.proposal_id || r.proposalId || r.id || r.proposal);
            if (!pid) return map;
            // Store aggregated analytics per proposal id
            map[pid] = r;
            return map;
          }, {});
        } catch (err) {
          console.error('Failed to fetch analytics list:', err);
          setError('Failed to load analytics data');
        }

        // Merge local analytics aggregates (gated) and server analytics for views
        // Server-side analytics are more accurate and reliable
        const aggs = USE_LOCAL_ANALYTICS ? tracker.getAggregates() : {};
        const withViews = normalized.map((p) => {
          const pid = String(p.id);
          const local = aggs[pid] || {};
          const server = serverAggMap[pid] || {};
          // Prefer server-side totalViews field (from /analytics/proposals); fall back to local sessions
          const views = Number(server.totalViews != null ? server.totalViews : (local.sessions || 0)) || 0;
          return { ...p, views, _agg: local, _serverAgg: server };
        });
        setProposals(withViews);
        // Also store aggregated analytics per proposal for expanded rows
        setAggregatedAnalytics(serverAggMap);

        // Auto-expand selected proposal if specified
        // Don't fetch here - let the useEffect handle it to avoid duplicate calls
        if (selectedProposalId) {
          const proposalExists = withViews.some(p => String(p.id) === String(selectedProposalId));
          if (proposalExists) {
            setExpanded({ [String(selectedProposalId)]: true });
          }
        }

        // Helper to parse decisionTime strings (e.g. "1d 2h", "3h 15m", "45m 10s", "12.3s", "500ms") into milliseconds
        const parseDecisionTimeMs = (str) => {
          if (!str || typeof str !== 'string') return null;
          const trimmed = str.trim();
          if (!trimmed || trimmed.toUpperCase() === 'N/A') return null;
          const parts = trimmed.split(/\s+/);
          let totalMs = 0;
          for (const part of parts) {
            const m = part.match(/^(\d+(\.\d+)?)(ms|s|m|h|d)$/);
            if (!m) continue;
            const value = parseFloat(m[1]);
            const unit = m[3];
            if (Number.isNaN(value)) continue;
            if (unit === 'ms') totalMs += value;
            else if (unit === 's') totalMs += value * 1000;
            else if (unit === 'm') totalMs += value * 60 * 1000;
            else if (unit === 'h') totalMs += value * 60 * 60 * 1000;
            else if (unit === 'd') totalMs += value * 24 * 60 * 60 * 1000;
          }
          return totalMs > 0 ? totalMs : null;
        };

        // Summary metrics
        const sent = normalized.filter((p) => p.statusNorm === 'sent');
        // Deduplicate by proposal id (latest only)
        const uniqueById = (arr) => {
          const map = {};
          arr.forEach((p) => { map[String(p.id)] = p; });
          return Object.values(map);
        };
        const sentUnique = uniqueById(sent);
        const totalSent = sentUnique.length;
        const acceptanceRate = (() => {
          const accepted = list.filter((p) => String(p.status || p.proposal_status || '').toLowerCase() === 'accepted').length;
          const decided = list.filter((p) => ['accepted','rejected'].includes(String(p.status || p.proposal_status || '').toLowerCase())).length;
          return decided ? `${((accepted/decided)*100).toFixed(1)}%` : '0.0%';
        })();
        const valueOfSent = (() => {
          const sum = sentUnique.reduce((acc, p) => acc + (Number(p.valueNum) || 0), 0);
          return `$${(Number(sum) || 0).toLocaleString()}`;
        })();
        // Calculate average decision time from ALL accepted proposals using server-side analytics
        // We use the normalized proposals list to determine which proposals are accepted
        const acceptedProposals = list.filter((p) => {
          const statusRaw = String(p.status || p.proposal_status || '').toLowerCase();
          return statusRaw === 'accepted' || statusRaw === 'accept';
        });

        // Use ONLY the backend's decisionTime field for averaging
        const serverDecisionTimes = acceptedProposals
          .map((p) => {
            const pid = String(p.id);
            const server = (serverAggMap && serverAggMap[pid]) || {};
            // Prefer top-level decisionTime, fall back to nested data.decisionTime if needed
            const raw =
              server.decisionTime ||
              (server.data && server.data.decisionTime) ||
              null;
            return parseDecisionTimeMs(raw);
          })
          .filter((v) => v != null && v >= 0);

        const avgDecisionTime = (() => {
          // Use ONLY server-side decisionTime values (computed from sent_at -> accepted_at in backend)
          // This ensures the number matches backend logic exactly.
          if (!serverDecisionTimes.length) return '—';
          const avgMs = Math.round(serverDecisionTimes.reduce((acc, v) => acc + v, 0) / serverDecisionTimes.length);
          const days = avgMs / (1000 * 60 * 60 * 24);
          if (days >= 1) return `${days.toFixed(1)} Days`;
          const hrs = avgMs / (1000 * 60 * 60);
          if (hrs >= 1) return `${hrs.toFixed(1)} Hours`;
          const mins = avgMs / (1000 * 60);
          return `${Math.max(1, Math.round(mins))} Minutes`;
        })();
        setMetrics([
          { title: 'Total Sent', value: String(totalSent), subtitle: 'proposals', icon: BarChart3 },
          { title: 'Acceptance Rate', value: acceptanceRate, subtitle: 'of proposals accepted', icon: TrendingUp },
          { title: 'Value of Sent Proposals', value: valueOfSent, subtitle: 'total potential value', icon: TrendingUp },
          { title: 'Avg. Decision Time', value: avgDecisionTime, subtitle: 'from sent to decision', icon: Clock }
        ]);
      } catch (e) {
        setError('Failed to load analytics');
      } finally {
        setLoading(false);
      }
    };
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedProposalId]);

        // We now receive aggregated analytics for all proposals in /analytics/proposals,
        // so there's no need for a separate per-proposal aggregated fetch.

  // Filter proposals based on selectedProposalId and selectedStatus
  const filteredProposals = useMemo(() => {
    let filtered = proposals;
    
    // First filter by proposalId if selected
    if (selectedProposalId) {
      filtered = filtered.filter(p => String(p.id) === String(selectedProposalId));
    }
    
    // Then filter by status if not "All"
    if (selectedStatus && selectedStatus !== 'All') {
      const statusLower = selectedStatus.toLowerCase();
      filtered = filtered.filter(p => {
        const proposalStatus = p.statusNorm || '';
        // Handle different status formats
        if (statusLower === 'draft') {
          return proposalStatus === 'draft';
        } else if (statusLower === 'sent') {
          return proposalStatus === 'sent' || proposalStatus === 'send';
        } else if (statusLower === 'accepted') {
          return proposalStatus === 'accepted' || proposalStatus === 'accept';
        }
        return false;
      });
    }
    
    return filtered;
  }, [proposals, selectedProposalId, selectedStatus]);

  return (
    <>
      {/* Metrics Cards */}
      <div className="analytics-metrics">
        {loading ? (
          Array.from({ length: 4 }).map((_, index) => (
            <div key={index} className="metric-card">
              <div className="metric-header">
                <div className="skeleton-box" style={{ width: '120px', height: '16px' }}></div>
                <div className="skeleton-box" style={{ width: '16px', height: '16px', borderRadius: '4px' }}></div>
              </div>
              <div className="skeleton-box" style={{ width: '100px', height: '32px', marginTop: '12px' }}></div>
              <div className="skeleton-box" style={{ width: '140px', height: '14px', marginTop: '8px' }}></div>
            </div>
          ))
        ) : (
          metrics.map((metric, index) => {
          const Icon = metric.icon;
          return (
            <div key={index} className="metric-card">
              <div className="metric-header">
                <h3 className="metric-title">{metric.title}</h3>
                <Icon size={16} className="metric-icon" />
              </div>
              <div className="metric-value">{metric.value}</div>
              <div className="metric-subtitle">{metric.subtitle}</div>
            </div>
          );
          })
        )}
      </div>

      {/* Sent Proposals Analysis */}
      <div className="analytics-section">
        <div className="analytics-section-header">
          {loading ? (
            <>
              <div>
                <div className="skeleton-box" style={{ width: '250px', height: '24px', marginBottom: '8px' }}></div>
                <div className="skeleton-box" style={{ width: '400px', height: '16px' }}></div>
              </div>
              <div className="skeleton-box" style={{ width: '140px', height: '36px', borderRadius: '6px' }}></div>
            </>
          ) : (
            <>
          <div>
            <h2>{selectedProposalId ? 'Proposal Analytics' : 'Sent Proposals Analysis'}</h2>
            <p>
              {selectedProposalId 
                ? 'Detailed analytics for the selected proposal.' 
                : 'Click on a proposal to see detailed access logs and time tracking.'
              }
            </p>
          </div>
          {!selectedProposalId && (
            <div className="analytics-filter">
              <Filter size={16} />
              <select 
                value={selectedStatus} 
                onChange={(e) => setSelectedStatus(e.target.value)}
                className="filter-select"
              >
                <option value="All">All</option>
                <option value="Draft">Draft</option>
                <option value="Sent">Sent</option>
                <option value="Accepted">Accepted</option>
              </select>
            </div>
              )}
            </>
          )}
        </div>

        <div className="analytics-table-container">
          {loading ? (
            // Skeleton table rows
            <table className="analytics-table" style={{ borderCollapse: 'collapse' }}>
              <thead>
                <tr>
                  <th>Proposal</th>
                  <th>Client</th>
                  <th>Sent Date</th>
                  <th>Expires In</th>
                  <th>Status</th>
                  <th>Views</th>
                </tr>
              </thead>
              <tbody>
                {Array.from({ length: 6 }).map((_, index) => (
                  <tr key={index} className="analytics-table-row">
                    <td><div className="skeleton-box" style={{ width: '120px', height: '16px', margin: '8px 0' }}></div></td>
                    <td><div className="skeleton-box" style={{ width: '150px', height: '16px', margin: '8px 0' }}></div></td>
                    <td><div className="skeleton-box" style={{ width: '100px', height: '16px', margin: '8px 0' }}></div></td>
                    <td><div className="skeleton-box" style={{ width: '90px', height: '16px', margin: '8px 0' }}></div></td>
                    <td><div className="skeleton-box" style={{ width: '70px', height: '22px', margin: '8px auto', borderRadius: '12px' }}></div></td>
                    <td><div className="skeleton-box" style={{ width: '50px', height: '16px', margin: '8px auto' }}></div></td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
          <table className="analytics-table">
            <thead>
              <tr>
                <th>Proposal</th>
                <th>Client</th>
                <th>Sent Date</th>
                <th>Expires In</th>
                <th>Status</th>
                <th>Views</th>
              </tr>
            </thead>
            <tbody>
              {filteredProposals.map((proposal) => {
                const isOpen = !!expanded[String(proposal.id)];
                
                // ONLY use aggregated analytics from new endpoint - no fallbacks
                const aggregated = aggregatedAnalytics[String(proposal.id)];
                
                // If no aggregated data, show nothing or loading state
                if (!aggregated) {
                  return (
                    <React.Fragment key={proposal.id}>
                      <tr className="analytics-table-row" onClick={() => {
                        const newExpanded = { ...expanded, [String(proposal.id)]: !isOpen };
                        setExpanded(newExpanded);
                        // Don't fetch here - the useEffect will handle it when expanded state changes
                        // This prevents duplicate API calls
                      }} style={{ cursor: 'pointer' }}>
                        <td className="proposal-cell" data-label="Proposal">
                          <span className="proposal-name">{proposal.name}</span>
                          <ChevronDown size={12} className="expand-icon" />
                        </td>
                        <td data-label="Client">{proposal.client}</td>
                        <td data-label="Sent Date">{proposal.sentDate}</td>
                        <td className="expires-cell" data-label="Expires In">
                          {proposal.isExpired ? (
                            <span className="expires-text" style={{ color: '#ef4444', fontWeight: 700 }}>Expired</span>
                          ) : (
                            <span className="expires-date">{proposal.expiresIn}</span>
                          )}
                        </td>
                        <td data-label="Status">
                          <span className="status-badge">{proposal.status}</span>
                        </td>
                        <td data-label="Views">{proposal.views}</td>
                      </tr>
                      {isOpen && (
                        <tr className="analytics-expand-row">
                          <td colSpan={6}>
                            <div style={{ padding: '20px', textAlign: 'center', color: '#6b7280' }}>
                              {isOpen && !aggregated ? 'Loading analytics...' : 'No analytics data available'}
                            </div>
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  );
                }
                
                // ONLY use aggregated endpoint data - no fallbacks
                const sectionDurations = aggregated.timePerSection || {};
                const timeBySectionPerEmail = aggregated.timeBySectionPerEmail || {};
                
                // Views count - ONLY from aggregated endpoint (use aggregated data when available)
                const viewsCount = aggregated.totalViews !== undefined ? Number(aggregated.totalViews) : proposal.views;
                
                // Predefined section order: investment, summary, cover, products, exec
                const sectionOrder = ['investment', 'summary', 'cover', 'products', 'exec', 'process', 'pricing', 'personnel'];
                
                // Helper to parse time string to milliseconds
                const parseTimeToMs = (timeStr) => {
                  if (!timeStr || timeStr === 'N/A' || timeStr === '0s' || timeStr === '0ms') return 0;
                  if (typeof timeStr === 'number') return timeStr;
                  const str = String(timeStr).toLowerCase().trim();
                  let ms = 0;
                  // Parse formats like "15.0s", "1m 30s", "2h 15m", etc.
                  const dMatch = str.match(/(\d+)d/);
                  const hMatch = str.match(/(\d+)h/);
                  const mMatch = str.match(/(\d+)m/);
                  const sMatch = str.match(/(\d+\.?\d*)s/);
                  const msMatch = str.match(/(\d+)ms/);
                  if (dMatch) ms += parseInt(dMatch[1]) * 24 * 60 * 60 * 1000;
                  if (hMatch) ms += parseInt(hMatch[1]) * 60 * 60 * 1000;
                  if (mMatch) ms += parseInt(mMatch[1]) * 60 * 1000;
                  if (sMatch) ms += parseFloat(sMatch[1]) * 1000;
                  if (msMatch) ms += parseInt(msMatch[1]);
                  return Math.round(ms);
                };
                
                // Get all sections from aggregated data ONLY
                const perEmailSections = timeBySectionPerEmail ? Object.keys(timeBySectionPerEmail) : [];
                const allSectionKeys = new Set([
                  ...Object.keys(sectionDurations),
                  ...perEmailSections
                ]);
                
                // Calculate section entries from aggregated data ONLY
                const sectionEntries = Array.from(allSectionKeys)
                  .filter((k) => k !== 'pricing' && k !== 'personnel') // Exclude pricing and personnel
                  .map((k) => {
                    // Get duration from aggregated sectionDurations
                    const duration = sectionDurations[k];
                    let durationMs = 0;
                    
                    // Sum all emails' times for this section from per-email data
                    const perEmailData = timeBySectionPerEmail[k];
                    if (perEmailData) {
                      const perEmailTotalMs = Object.values(perEmailData).reduce((sum, time) => {
                        if (time == null || time === '' || time === '0s' || time === 0) return sum;
                        const ms = typeof time === 'number' ? time : parseTimeToMs(String(time));
                        return sum + (ms || 0);
                      }, 0);
                      durationMs = perEmailTotalMs;
                    } else if (duration) {
                      // Use aggregated duration if per-email data not available
                      durationMs = typeof duration === 'number' ? duration : parseTimeToMs(String(duration));
                    }
                    
                    return [k, durationMs];
                  })
                  .filter(([, durationMs]) => durationMs > 0) // Only include sections with non-zero duration
                  .sort((a, b) => {
                    // Sort by predefined order first, then by value
                    const aOrder = sectionOrder.indexOf(a[0]);
                    const bOrder = sectionOrder.indexOf(b[0]);
                    if (aOrder !== -1 && bOrder !== -1) {
                      return aOrder - bOrder; // Use predefined order
                    }
                    if (aOrder !== -1) return -1; // a comes first
                    if (bOrder !== -1) return 1; // b comes first
                    // If neither in order, sort by value (descending)
                    return b[1] - a[1];
                  });
                
                // Total view time - ONLY from aggregated endpoint
                const totalViewTime = aggregated.totalViewTime || '0s';
                
                // Average view time - ONLY from aggregated endpoint
                const avgSession = aggregated.avgViewTime || '0s';
                
                // Unique viewers - ONLY from aggregated endpoint
                const uniqueViewers = Number(aggregated.uniqueEmailsCount || 0);
                
                // Decision time - ONLY from aggregated endpoint
                const decisionTime = aggregated.decisionTime || null;
                
                // Time to first view - ONLY from aggregated endpoint
                const timeToFirstView = aggregated.timeToFirstView || null;
                const fmtMs = (ms) => {
                  // Handle both number (milliseconds) and string (formatted) inputs
                  if (typeof ms === 'string') return ms; // Already formatted
                  const n = Math.max(0, Number(ms || 0));
                  if (n < 1000) return `${n}ms`;
                  const sFloat = n / 1000;
                  if (sFloat < 60) return `${sFloat.toFixed(1)}s`;
                  const s = Math.floor(sFloat);
                  const m = Math.floor(s / 60);
                  if (m < 60) return `${m}m ${s % 60}s`;
                  const h = Math.floor(m / 60);
                  return `${h}h ${m % 60}m ${s % 60}s`;
                };
                // sectionEntries is already calculated above - it's used for both display and total calculation
                return (
                  <React.Fragment key={proposal.id}>
                    <tr className="analytics-table-row" onClick={() => {
                      const newExpanded = { ...expanded, [String(proposal.id)]: !isOpen };
                      setExpanded(newExpanded);
                      // Don't fetch here - the useEffect will handle it when expanded state changes
                      // This prevents duplicate API calls
                    }} style={{ cursor: 'pointer' }}>
                  <td className="proposal-cell" data-label="Proposal">
                    <span className="proposal-name">{proposal.name}</span>
                    <ChevronDown size={12} className="expand-icon" />
                  </td>
                  <td data-label="Client">{proposal.client}</td>
                  <td data-label="Sent Date">{proposal.sentDate}</td>
                      <td className="expires-cell" data-label="Expires In">
                        {proposal.isExpired ? (
                          <span className="expires-text" style={{ color: '#ef4444', fontWeight: 700 }}>Expired</span>
                        ) : (
                          <span className="expires-date">{proposal.expiresIn}</span>
                        )}
                      </td>
                  <td data-label="Status">
                    <span className="status-badge">{proposal.status}</span>
                  </td>
                  <td data-label="Views">{viewsCount}</td>
                </tr>
                    {isOpen && (
                      <tr className="analytics-expand-row">
                        <td colSpan={6}>
                          <div className="expand-grid">
                            <div className="expand-card">
                              <div className="expand-title">Time to First View</div>
                              <div className="expand-value">{timeToFirstView || 'N/A'}</div>
                            </div>
                            <div className="expand-card">
                              <div className="expand-title">Total View Time</div>
                              <div className="expand-value">{typeof totalViewTime === 'string' ? totalViewTime : fmtMs(totalViewTime)}</div>
                            </div>
                            <div className="expand-card">
                              <div className="expand-title">Avg. Session Time</div>
                              <div className="expand-value">{typeof avgSession === 'string' ? avgSession : fmtMs(avgSession)}</div>
                            </div>
                            <div className="expand-card">
                              <div className="expand-title">Unique Viewers</div>
                              <div className="expand-value">{uniqueViewers}</div>
                            </div>
                          <div className="expand-card" style={{ gridColumn: 'span 2' }}>
                            <div className="expand-title">Time by Section</div>
                            {sectionEntries.length ? (
                              <div style={{ marginTop: 8 }}>
                                {/* Show aggregated section times (sum of all unique emails) */}
                                <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr', gap: 6, marginBottom: 12 }}>
                                  {sectionEntries.map(([name, durationMs]) => (
                                  <React.Fragment key={name}>
                                      <div style={{ color: '#6b7280', textTransform: 'capitalize' }}>{name}</div>
                                      <div style={{ fontWeight: 700 }}>{fmtMs(durationMs)}</div>
                                  </React.Fragment>
                                ))}
                                </div>
                                
                                {/* Show detailed section times per email if available */}
                                {(() => {
                                  const hasPerEmailData = timeBySectionPerEmail && 
                                    typeof timeBySectionPerEmail === 'object' &&
                                    Object.keys(timeBySectionPerEmail).length > 0;
                                  
                                  if (!hasPerEmailData) return null;
                                  
                                  return (
                                    <div style={{ marginTop: 16, paddingTop: 12, borderTop: '1px solid #e5e7eb' }}>
                                      <div style={{ fontSize: '0.875rem', fontWeight: 600, color: '#374151', marginBottom: 8 }}>
                                        Time by Section per Viewer:
                                      </div>
                                      {/* Sort sections by predefined order */}
                                      {Object.entries(timeBySectionPerEmail)
                                        .filter(([sectionName]) => sectionName !== 'pricing' && sectionName !== 'personnel')
                                        .sort((a, b) => {
                                          const aOrder = sectionOrder.indexOf(a[0]);
                                          const bOrder = sectionOrder.indexOf(b[0]);
                                          if (aOrder !== -1 && bOrder !== -1) {
                                            return aOrder - bOrder;
                                          }
                                          if (aOrder !== -1) return -1;
                                          if (bOrder !== -1) return 1;
                                          return a[0].localeCompare(b[0]);
                                        })
                                        .map(([sectionName, emailTimes]) => {
                                          // Ensure emailTimes is an object with entries
                                          if (!emailTimes || typeof emailTimes !== 'object' || Object.keys(emailTimes).length === 0) {
                                            return null;
                                          }
                                          
                                          return (
                                            <div key={sectionName} style={{ marginBottom: 12 }}>
                                              <div style={{ fontWeight: 600, color: '#6b7280', marginBottom: 4, fontSize: '0.875rem', textTransform: 'capitalize' }}>
                                                {sectionName}:
                                              </div>
                                              <div style={{ paddingLeft: 12, fontSize: '0.8125rem' }}>
                                                {Object.entries(emailTimes)
                                                  .filter(([email, time]) => email && time && time !== '0s' && time !== 0)
                                                  .sort((a, b) => {
                                                    // Sort emails by time (descending)
                                                    const aMs = typeof a[1] === 'number' ? a[1] : parseTimeToMs(String(a[1]));
                                                    const bMs = typeof b[1] === 'number' ? b[1] : parseTimeToMs(String(b[1]));
                                                    return bMs - aMs;
                                                  })
                                                  .map(([email, time]) => (
                                                    <div key={email} style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 2 }}>
                                                      <span style={{ color: '#9ca3af' }}>{email}</span>
                                                      <span style={{ fontWeight: 600, color: '#374151' }}>{typeof time === 'string' ? time : fmtMs(time)}</span>
                                                    </div>
                                                  ))}
                                              </div>
                                            </div>
                                          );
                                        })}
                                    </div>
                                  );
                                })()}
                                
                                {/* Show viewers list if available */}
                                {aggregated.viewers && aggregated.viewers.length > 0 && (
                                  <div style={{ marginTop: 16, paddingTop: 12, borderTop: '1px solid #e5e7eb' }}>
                                    <div style={{ fontSize: '0.875rem', fontWeight: 600, color: '#374151', marginBottom: 8 }}>
                                      Viewers:
                                    </div>
                                    <div style={{ maxHeight: '200px', overflowY: 'auto', fontSize: '0.75rem' }}>
                                      {aggregated.viewers.map((viewer, idx) => (
                                        <div key={viewer.email || idx} style={{ 
                                          padding: '8px 12px', 
                                          marginBottom: 8, 
                                          backgroundColor: idx % 2 === 0 ? '#f9fafb' : 'transparent',
                                          borderRadius: 4,
                                          border: '1px solid #e5e7eb'
                                        }}>
                                          <div style={{ fontWeight: 600, color: '#374151', marginBottom: 4 }}>
                                            {viewer.email}
                                          </div>
                                          <div style={{ fontSize: '0.7rem', color: '#6b7280', display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 4 }}>
                                            <div>Total Time: <span style={{ fontWeight: 600 }}>{viewer.totalScreenTime || '0s'}</span></div>
                                            <div>Sessions: <span style={{ fontWeight: 600 }}>{viewer.numberOfSessions || 0}</span></div>
                                            {viewer.lastViewedTimestamp && (
                                              <div style={{ gridColumn: 'span 2' }}>
                                                Last Viewed: {(() => {
                                                  try {
                                                    const ts = viewer.lastViewedTimestamp.endsWith('Z') ? viewer.lastViewedTimestamp : viewer.lastViewedTimestamp + 'Z';
                                                    const date = new Date(ts);
                                                    return date.toLocaleString('en-GB', { 
                                                      day: '2-digit', 
                                                      month: '2-digit', 
                                                      year: 'numeric',
                                                      hour: '2-digit',
                                                      minute: '2-digit',
                                                      second: '2-digit',
                                                      hour12: false
                                                    });
                                                  } catch (e) {
                                                    return viewer.lastViewedTimestamp;
                                                  }
                                                })()}
                                              </div>
                                            )}
                                          </div>
                                        </div>
                                      ))}
                                    </div>
                                  </div>
                                )}
                              </div>
                            ) : (
                              <div className="expand-value">No section activity</div>
                            )}
                          </div>
                          <div className="expand-card">
                            <div className="expand-title">Decision Time</div>
                            <div className="expand-value">{decisionTime || 'N/A'}</div>
                          </div>
                          </div>
                          
                          {USE_LOCAL_ANALYTICS && (
                            <div className="access-log">
                              <div className="access-log-title">Local Analytics - Access Log & Time Tracking</div>
                              {Array.isArray(agg.accessLog) && agg.accessLog.length > 0 ? (
                                <div className="access-log-list">
                                  {agg.accessLog.map((ev, i) => (
                                    <div key={i} className="access-log-item">
                                      <div className="access-log-time">{formatDate(ev.ts)}</div>
                                      <div className="access-log-desc">{ev.type}</div>
                                    </div>
                                  ))}
                                </div>
                              ) : (
                                <div className="access-log-empty">
                                  <span style={{ opacity: 0.6 }}>This proposal has not been viewed yet.</span>
                                </div>
                              )}
                            </div>
                          )}
                        </td>
                      </tr>
                    )}
                  </React.Fragment>
                );
              })}
            </tbody>
          </table>
          )}
        </div>
      </div>
    </>
  );
};

export default Analytics;


