import React, { useEffect, useMemo, useState, useRef, useCallback } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { Plus, Search as SearchIcon, FileText, Eye, Send, BarChart2, ClipboardList, TrendingUp, Package, CheckCircle } from 'lucide-react';
import { useProposals } from '../context/ProposalsContext';
import { formatDate } from '../utils/dateUtils';

// Utility function to calculate total value from proposal/revision data
const calculateTotalValue = (proposalOrRevision) => {
  // Check if it's a revision object with nested data
  const data = proposalOrRevision?.data || proposalOrRevision;
  
  // First check for pre-calculated total_value
  const preCalculated = Number(data?.total_value ?? data?.total ?? data?.value ?? proposalOrRevision?.total_value ?? 0);
  if (preCalculated > 0) return preCalculated;
  
  // Calculate from sections (showcase products)
  const sections = data?.sections || [];
  const showcaseItems = new Set();
  const sectionTotal = sections
    .filter(s => s.type === 'product' || s.type === 'showcase')
    .reduce((sum, section) => {
      const items = section.products || section.items || [];
      const sectionSum = items.reduce((itemSum, item) => {
        const qty = Number(item.qty || 0);
        const unitPrice = Number(item.unitPrice ?? item.price ?? 0);
        const discount = Number(item.discountPct ?? item.discount ?? 0);
        const total = Math.max(0, qty * unitPrice * (1 - discount / 100));
        
        const itemName = item.product_name || item.productName || item.name || item.item || item.title || item.description || '';
        if (itemName) {
          showcaseItems.add(itemName.toLowerCase().trim());
        }
        
        return itemSum + total;
      }, 0);
      return sum + sectionSum;
    }, 0);
  
  // Calculate from investment rows (excluding items already in showcase)
  const investmentRows = data?.investment_rows || [];
  const investmentTotal = investmentRows.reduce((sum, row) => {
    const itemName = (row.item || '').toLowerCase().trim();
    const isInShowcase = showcaseItems.has(itemName);
    
    if (isInShowcase) {
      return sum;
    }
    
    // Handle service rows
    if (row.row_type === 'service' || row.rowType === 'service') {
      const servicePrice = Number(row.service_price ?? row.servicePrice ?? row.total ?? 0);
      return sum + servicePrice;
    }
    
    const qty = Number(row.qty || 0);
    const price = Number(row.price || 0);
    const discount = Number(row.discount || 0);
    const rowTotal = row.total || Math.max(0, qty * price * (1 - discount / 100));
    return sum + rowTotal;
  }, 0);
  
  return investmentTotal + sectionTotal;
};

// Utility function to format value for display
const formatValue = (valueNum) => {
  return `$${(Number(valueNum) || 0).toLocaleString()}`;
};

const Dashboard = () => {
  const navigate = useNavigate();
  const location = useLocation();

  // Get data from ProposalsContext (cached and shared across components)
  const {
    allProposals,
    sentOnly,
    recentProducts,
    productsCount,
    revisionsMap,
    revisionsCounts,
    loading,
    error: proposalsError,
    loadRevisions,
    loadProposals,
    invalidateProposals,
  } = useProposals();

  const [successMessage, setSuccessMessage] = useState('');

  // Check for success message from navigation state or sessionStorage
  useEffect(() => {
    const messageFromState = location.state?.successMessage;
    if (messageFromState) {
      setSuccessMessage(messageFromState);
      // Clear navigation state to prevent showing message on refresh
      window.history.replaceState({}, document.title);
      // Auto-hide after 5 seconds
      setTimeout(() => setSuccessMessage(''), 5000);
    } else {
      // Check sessionStorage as fallback
      try {
        const storedMessage = sessionStorage.getItem('proposalSuccessMessage');
        if (storedMessage) {
          setSuccessMessage(storedMessage);
          sessionStorage.removeItem('proposalSuccessMessage');
          // Auto-hide after 5 seconds
          setTimeout(() => setSuccessMessage(''), 5000);
        }
      } catch {}
    }
  }, [location.state]);

  // Utility function to determine revision status and information
  const getRevisionInfo = (proposal) => {
    const hasRevisions = proposal.isRevision || proposal.revisionNumber > 0;
    const acceptedRevision = proposal.acceptedRevision || 0;
    const isBaseProposalAccepted = !hasRevisions && proposal.accepted;
    const isRevisionAccepted = hasRevisions && proposal.accepted && proposal.revisionNumber === acceptedRevision;
    const isAnyRevisionAccepted = hasRevisions && proposal.accepted && acceptedRevision > 0;
    
    return {
      hasRevisions,
      acceptedRevision,
      isBaseProposalAccepted,
      isRevisionAccepted,
      isAnyRevisionAccepted,
      revisionNumber: proposal.revisionNumber || 0
    };
  };


  const quickActions = [
    { name: 'New Proposal', icon: Plus, to: '/proposals/new' },
    { name: 'Manage Products', icon: BarChart2, to: '/products' },
    { name: 'View Analytics', icon: BarChart2, to: '/analytics' }
  ];

  // Search state
  const [draftQuery, setDraftQuery] = useState('');
  const [sentQuery, setSentQuery] = useState('');
  const [acceptedQuery, setAcceptedQuery] = useState('');

  const normalize = (v) => String(v || '').toLowerCase();
  const filterMatch = (proposal, q) => {
    if (!q) return true;
    const s = normalize(q);
    const hay = [
      proposal.name,
      proposal.version,
      proposal.client,
      proposal.created,
      proposal.value,
      proposal.notes,
      proposal.proposalNumber,
      proposal.id
    ]
      .map(normalize)
      .join(' ');
    return hay.includes(s);
  };

  // Enhanced proposal filtering with revision handling
  const draftProposals = useMemo(() => allProposals.filter(p => String(p.status || '').trim().toLowerCase() === 'draft'), [allProposals]);
  const sentProposals = useMemo(() => {
    if (sentOnly && sentOnly.length > 0) return sentOnly;
    return allProposals.filter(p => String(p.status || '').trim().toLowerCase() === 'sent');
  }, [allProposals, sentOnly]);
  
  const acceptedProposals = useMemo(() => {
    const filtered = allProposals.filter(p => {
      const s = String(p.status || '').trim().toLowerCase();
      const isAccepted = s === 'accept' || s === 'accepted';
      const hasAcceptedFlag = p.accepted === true;
      
      // Include if status is accepted OR if accepted flag is true
      return isAccepted || hasAcceptedFlag;
    });
    
    // Sort by acceptedAt in descending order (most recently accepted first)
    return filtered.sort((a, b) => {
      const dateA = a.acceptedAt ? new Date(a.acceptedAt).getTime() : 0;
      const dateB = b.acceptedAt ? new Date(b.acceptedAt).getTime() : 0;
      return dateB - dateA; // Descending order (newest first)
    });
  }, [allProposals]);
  const filteredDrafts = useMemo(() => {
    const q = normalize(draftQuery);
    if (!q) return draftProposals;
    return draftProposals.filter((p) => {
      if (filterMatch(p, q)) return true;
      // Also match revision-specific queries like "BAC-1.1" or "v2"
      const revs = (revisionsMap || {})[String(p.id)] || [];
      const proposalNum = normalize(p.proposalNumber);
      const isCompoundQuery = /^\d+\.\d+$/.test(q);
      const isVersionQuery = /^v\d+$/.test(q);
      for (const r of revs) {
        const num = Number(r?.revision_number || 0);
        const compound = normalize(`${p.proposalNumber || ''}.${num}`);
        const tag = normalize(`v${num}`);
        if (isCompoundQuery) {
          if (compound === q) return true;
        } else if (compound && compound.includes(q)) {
          return true;
        }
        if (isVersionQuery) {
          if (tag === q) return true;
        } else if (tag && tag.includes(q)) {
          return true;
        }
        // Also support searching full label "BAC-1 v2"
        const label = normalize(`${p.proposalNumber || p.name} v${num}`);
        if (!isCompoundQuery && !isVersionQuery && label.includes(q)) return true;
      }
      return false;
    });
  }, [draftProposals, draftQuery, revisionsMap]);
  const filteredSents = useMemo(() => sentProposals.filter((p) => filterMatch(p, sentQuery)), [sentProposals, sentQuery]);
  const filteredAccepted = useMemo(() => acceptedProposals.filter((p) => filterMatch(p, acceptedQuery)), [acceptedProposals, acceptedQuery]);

  // Debug: log how many revisions Dashboard sees for each draft
  useEffect(() => {
    try {
      const snapshot = (draftProposals || []).map((p) => {
        const revs = (revisionsMap && revisionsMap[String(p.id)]) || [];
        return {
          id: p.id,
          proposalNumber: p.proposalNumber,
          revisionCount: Array.isArray(revs) ? revs.length : 0,
        };
      });
      console.log('[Dashboard] draft revisions snapshot', snapshot);
    } catch (_) {
      // ignore
    }
  }, [draftProposals, revisionsMap]);

  // Helper function to get the correct value for a proposal (revision value if revision, base value otherwise)
  const getProposalValue = useCallback((proposal) => {
    // If it's a revision, try to get the revision's total_value
    if ((proposal.revisionNumber || 0) > 0) {
      const revs = (revisionsMap || {})[String(proposal.id)] || [];
      const matchingRev = revs.find(r => Number(r?.revision_number || 0) === Number(proposal.revisionNumber || 0));
      if (matchingRev) {
        const revValue = calculateTotalValue(matchingRev);
        if (revValue > 0) {
          return revValue;
        }
      }
    }
    // Otherwise, use the base proposal's value
    return Number(proposal.valueNum) || 0;
  }, [revisionsMap]);

  const statsData = useMemo(() => {
    const fmtCurrency = (n) => `$${(Number(n) || 0).toLocaleString()}`;
    
    // Count rows exactly as rendered: base draft (1) + each revision
    const draftCount = draftProposals.reduce((acc, p) => {
      const revs = (revisionsMap && revisionsMap[String(p.id)]) || [];
      const c = Array.isArray(revs) ? revs.length : 0;
      return acc + 1 + c;
    }, 0);
    
    // Calculate draft total: base proposal value + each revision's own value
    const draftTotal = draftProposals.reduce((acc, p) => {
      const baseValue = Number(p.valueNum) || 0;
      const revs = (revisionsMap && revisionsMap[String(p.id)]) || [];
      const revisionsTotal = revs.reduce((revSum, rev) => {
        const revValue = calculateTotalValue(rev);
        return revSum + revValue;
      }, 0);
      return acc + baseValue + revisionsTotal;
    }, 0);
    
    const sentCount = sentProposals.length;
    // Sum sent proposals by their own value (each proposal/revision counts separately)
    // For revisions, use the revision's total_value instead of base proposal's value
    const sentTotal = sentProposals.reduce((acc, p) => {
      return acc + getProposalValue(p);
    }, 0);
    
    // Sum accepted proposals by their own value (each proposal/revision counts separately)
    // For revisions, use the revision's total_value instead of base proposal's value
    const acceptedTotal = acceptedProposals.reduce((acc, p) => {
      return acc + getProposalValue(p);
    }, 0);
    
    const allTotal = draftTotal + sentTotal + acceptedTotal;
    return [
      { title: 'Draft Proposals', count: String(draftCount), subtitle: fmtCurrency(draftTotal), icon: FileText },
      { title: 'Sent Proposals', count: String(sentCount), subtitle: fmtCurrency(sentTotal), icon: Send },
      { title: 'Accepted Proposals', count: String(acceptedProposals.length), subtitle: fmtCurrency(acceptedTotal), icon: TrendingUp },
      { title: 'Total Value', count: fmtCurrency(allTotal), subtitle: 'All proposals', icon: TrendingUp },
      { title: 'Products', count: String(productsCount), subtitle: 'In catalog', icon: Package }
    ];
  }, [draftProposals, sentProposals, acceptedProposals, productsCount, revisionsMap, getProposalValue]);

  return (
    <>
      {/* Success Message Banner */}
      {successMessage && (
        <div style={{
          marginBottom: 20,
          padding: '16px 20px',
          backgroundColor: '#ecfdf5',
          border: '1px solid #10b981',
          borderRadius: '12px',
          display: 'flex',
          alignItems: 'center',
          gap: 12,
          boxShadow: '0 4px 6px -1px rgba(0, 0, 0, 0.1)'
        }}>
          <CheckCircle size={24} style={{ color: '#10b981', flexShrink: 0 }} />
          <div style={{ flex: 1, color: '#065f46', fontSize: '15px', fontWeight: '500' }}>
            {successMessage}
          </div>
          <button
            onClick={() => setSuccessMessage('')}
            style={{
              background: 'none',
              border: 'none',
              color: '#065f46',
              cursor: 'pointer',
              padding: '4px 8px',
              fontSize: '18px',
              fontWeight: 'bold',
              opacity: 0.7,
              transition: 'opacity 0.2s'
            }}
            onMouseOver={(e) => e.currentTarget.style.opacity = '1'}
            onMouseOut={(e) => e.currentTarget.style.opacity = '0.7'}
            aria-label="Close"
          >
            ×
          </button>
        </div>
      )}
      {/* Stats Grid */}
        <div className="stats-grid">
        {loading ? (
          // Skeleton stat cards
          Array.from({ length: 5 }).map((_, index) => (
            <div key={`stat-skeleton-${index}`} className="stat-card">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '8px' }}>
                <div className="skeleton-box" style={{ width: '120px', height: '12px' }}></div>
                <div className="skeleton-box" style={{ width: '16px', height: '16px', borderRadius: '4px' }}></div>
              </div>
              <div className="skeleton-box" style={{ width: '80px', height: '24px', marginBottom: '4px' }}></div>
              <div className="skeleton-box" style={{ width: '100px', height: '11px' }}></div>
            </div>
          ))
        ) : (
          statsData.map((stat, index) => (
          <div key={index} className="stat-card">
            <div className="stat-content">
              <div className="stat-header">
                <span className="stat-title">{stat.title}</span>
                <span className="stat-icon"><stat.icon size={16} /></span>
              </div>
              <div className="stat-count">{stat.count}</div>
              <div className="stat-subtitle">{stat.subtitle}</div>
            </div>
          </div>
          ))
        )}
      </div>

      <div className="content-grid dashboard-grid">
        <div className="proposals-section">
          {loading ? (
            <>
              <div className="section-header">
                <div className="skeleton-box" style={{ width: '150px', height: '20px' }}></div>
                <div className="skeleton-box" style={{ width: '200px', height: '32px', borderRadius: '6px' }}></div>
              </div>
              <div className="proposals-list">
                {Array.from({ length: 3 }).map((_, index) => (
                  <div key={`draft-skeleton-${index}`} className="proposal-item" style={{ pointerEvents: 'none' }}>
                    <div className="proposal-icon"><div className="skeleton-box" style={{ width: '28px', height: '28px', borderRadius: '6px' }}></div></div>
                    <div className="proposal-info" style={{ flex: 1 }}>
                      <div className="skeleton-box" style={{ width: '150px', height: '14px', marginBottom: '6px' }}></div>
                      <div className="skeleton-box" style={{ width: '120px', height: '11px' }}></div>
                    </div>
                    <div className="skeleton-box" style={{ width: '50px', height: '20px', borderRadius: '12px', marginRight: '8px' }}></div>
                    <div className="skeleton-box" style={{ width: '70px', height: '14px' }}></div>
                  </div>
                ))}
              </div>
            </>
          ) : (
            <>
          <div className="section-header">
            <h2>Draft Proposals</h2>
            <div className="search-box">
              <input type="text" placeholder="Search drafts..." value={draftQuery} onChange={(e) => setDraftQuery(e.target.value)} />
              <span className="search-icon"><SearchIcon size={16} /></span>
            </div>
          </div>
          
          <div className="proposals-list">
            {filteredDrafts.length === 0 && (
              <div className="empty-state" style={{
                textAlign: 'center',
                padding: '40px 20px',
                color: '#6b7280',
                fontSize: '14px',
                fontStyle: 'italic',
                border: '1px solid #e5e7eb',
                borderRadius: '8px',
                margin: '16px 0',
                background: '#f9fafb'
              }}>
                No drafts match your search.
              </div>
            )}
            {filteredDrafts.flatMap((proposal, index) => {
              const revs = (revisionsMap || {})[String(proposal.id)] || [];
              const rows = [];
              const q = normalize(draftQuery);
              const isCompoundQuery = /.+\.[0-9]+$/.test(q);
              const isVersionQuery = /^v[0-9]+$/.test(q);
              const sorted = [...revs].sort((a, b) => (Number(b?.revision_number||0) - Number(a?.revision_number||0)));
              sorted.forEach((rev) => {
                const revNum = Number(rev?.revision_number || 0);
                const revCreated = rev?.created_at || proposal.created || '';
                // Calculate revision's own total value
                const revValueNum = calculateTotalValue(rev);
                const revValue = formatValue(revValueNum);
                
                // If searching, only include matching revision rows
                if (q) {
                  const compound = normalize(`${proposal.proposalNumber || ''}.${revNum}`);
                  const tag = normalize(`v${revNum}`);
                  const label = normalize(`${proposal.proposalNumber || proposal.name} v${revNum}`);
                  let match = false;
                  if (isCompoundQuery) match = (compound === q);
                  else if (isVersionQuery) match = (tag === q);
                  else match = (compound.includes(q) || tag.includes(q) || label.includes(q));
                  if (!match) return;
                }
                rows.push(
                  <div
                    key={`p-${proposal.id}-r-${revNum}`}
                    className="proposal-item"
                    onClick={() => navigate(`/proposals/new?sourceId=${encodeURIComponent(proposal.id)}&revision=${revNum}`)}
                    style={{ cursor: 'pointer' }}
                  >
                    <div className="proposal-icon"><FileText size={16} /></div>
                    <div className="proposal-info">
                      <div className="proposal-name">
                        {proposal.proposalNumber ? `${proposal.proposalNumber}.${revNum}` : (proposal.name || '')}
                        {revNum > 0 && <span className="version">{`v${revNum}`}</span>}
                      </div>
                      <div className="proposal-client">{proposal.client} • {revCreated || '—'}</div>
                    </div>
                    <div className="proposal-status"><span className="status-badge draft">draft</span></div>
                    <div className="proposal-value">{revValue}</div>
                    <div className="proposal-actions">
                      <button className="action-btn" title="Open">
                        <Eye size={16} />
                      </button>
                      <button
                        className="action-btn success"
                        title="Send to client"
                        onClick={(e) => {
                          e.stopPropagation();
                          navigate(`/proposals/send?sourceId=${encodeURIComponent(proposal.id)}&revision=${revNum}`);
                        }}
                      >
                        <Send size={16} />
                      </button>
                    </div>
                  </div>
                );
              });
              // Include base row only if no query or base matches query
              const includeBase = !q || filterMatch(proposal, q);
              if (includeBase) {
                rows.push(
                  <div
                    key={`p-${proposal.id}-base`}
                    className="proposal-item"
                    onClick={() => navigate(`/proposals/new?sourceId=${encodeURIComponent(proposal.id)}`)}
                    style={{ cursor: 'pointer' }}
                  >
                    <div className="proposal-icon"><FileText size={16} /></div>
                    <div className="proposal-info">
                      <div className="proposal-name">
                        {proposal.proposalNumber || proposal.name}
                        <span className="version" style={{ 
                          fontSize: '11px', 
                          color: '#6b7280', 
                          marginLeft: '6px',
                          fontWeight: '500'
                        }}>
                          base
                        </span>
                      </div>
                      <div className="proposal-client">{proposal.client} • {proposal.created || '—'}</div>
                    </div>
                    <div className="proposal-status"><span className="status-badge draft">draft</span></div>
                    <div className="proposal-value">{proposal.value}</div>
                    <div className="proposal-actions">
                      <button className="action-btn" title="Open">
                        <Eye size={16} />
                      </button>
                      <button
                        className="action-btn success"
                        title="Send to client"
                        onClick={(e) => {
                          e.stopPropagation();
                          navigate(`/proposals/send?sourceId=${encodeURIComponent(proposal.id)}`);
                        }}
                      >
                        <Send size={16} />
                      </button>
                    </div>
                  </div>
                );
              }
              return rows;
            })}
          </div>
            </>
          )}
        </div>

        <div className="dashboard-widgets">
          {loading ? (
            <>
              <div className="quick-actions">
                <div className="skeleton-box" style={{ width: '120px', height: '18px', marginBottom: '12px' }}></div>
                <div className="actions-list">
                  {Array.from({ length: 3 }).map((_, idx) => (
                    <div key={`action-skeleton-${idx}`} className="quick-action-btn" style={{ pointerEvents: 'none' }}>
                      <div className="skeleton-box" style={{ width: '16px', height: '16px', borderRadius: '4px' }}></div>
                      <div className="skeleton-box" style={{ width: '100px', height: '12px' }}></div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="recent-products">
                <div className="skeleton-box" style={{ width: '120px', height: '18px', marginBottom: '12px' }}></div>
                <div className="products-list">
                  {Array.from({ length: 2 }).map((_, idx) => (
                    <div key={`product-skeleton-${idx}`} className="product-item" style={{ pointerEvents: 'none' }}>
                      <div className="skeleton-box" style={{ width: '24px', height: '24px', borderRadius: '4px' }}></div>
                      <div style={{ flex: 1 }}>
                        <div className="skeleton-box" style={{ width: '100px', height: '12px', marginBottom: '4px' }}></div>
                        <div className="skeleton-box" style={{ width: '60px', height: '11px' }}></div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </>
          ) : (
            <>
          <div className="quick-actions">
            <h3>Quick Actions</h3>
            <div className="actions-list">
              {quickActions.map((action, index) => {
                const Icon = action.icon;
                return (
                  <button
                    key={index}
                    className="quick-action-btn"
                    onClick={() => navigate(action.to)}
                  >
                    <span className="action-icon"><Icon size={16} /></span>
                    <span className="action-text">{action.name}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="recent-products">
            <h3>Recent Products</h3>
            <div className="products-list">
              {recentProducts.map((product, index) => (
                <div key={index} className="product-item">
                  <div className="product-icon"><Package size={16} /></div>
                  <div className="product-info">
                    <div className="product-name">{product.name}</div>
                    <div className="product-price">{product.price}</div>
                  </div>
                </div>
              ))}
            </div>
          </div>
            </>
          )}
        </div>

        <div className="proposals-section sent-proposals" style={{ gridColumn: '1 / 2' }}>
          {loading ? (
            <>
              <div className="section-header">
                <div className="skeleton-box" style={{ width: '150px', height: '20px' }}></div>
                <div className="skeleton-box" style={{ width: '200px', height: '32px', borderRadius: '6px' }}></div>
              </div>
              <div className="proposals-list">
                {Array.from({ length: 3 }).map((_, index) => (
                  <div key={`sent-skeleton-${index}`} className="proposal-item" style={{ pointerEvents: 'none' }}>
                    <div className="proposal-icon"><div className="skeleton-box" style={{ width: '28px', height: '28px', borderRadius: '6px' }}></div></div>
                    <div className="proposal-info" style={{ flex: 1 }}>
                      <div className="skeleton-box" style={{ width: '150px', height: '14px', marginBottom: '6px' }}></div>
                      <div className="skeleton-box" style={{ width: '120px', height: '11px' }}></div>
                    </div>
                    <div className="skeleton-box" style={{ width: '50px', height: '20px', borderRadius: '12px', marginRight: '8px' }}></div>
                    <div className="skeleton-box" style={{ width: '70px', height: '14px' }}></div>
                  </div>
                ))}
              </div>
            </>
          ) : (
            <>
          <div className="section-header">
            <h2>Sent Proposals</h2>
            <div className="search-box">
              <input type="text" placeholder="Search sent proposals..." value={sentQuery} onChange={(e) => setSentQuery(e.target.value)} />
              <span className="search-icon"><SearchIcon size={16} /></span>
            </div>
          </div>
          
          <div className="proposals-list">
            {filteredSents.length === 0 && (
              <div className="empty-state" style={{
                textAlign: 'center',
                padding: '40px 20px',
                color: '#6b7280',
                fontSize: '14px',
                fontStyle: 'italic',
                border: '1px solid #e5e7eb',
                borderRadius: '8px',
                margin: '16px 0',
                background: '#f9fafb'
              }}>
                No sent proposals match your search.
              </div>
            )}
            {filteredSents.map((proposal, index) => {
              // Get revision information using utility function
              const revisionInfo = getRevisionInfo(proposal);
              
              return (
                <div 
                  key={index} 
                  className="proposal-item sent"
                  onClick={() => {
                    const url = revisionInfo.hasRevisions 
                      ? `/proposals/new?sourceId=${encodeURIComponent(proposal.id)}&revision=${revisionInfo.revisionNumber}&viewOnly=true`
                      : `/proposals/new?sourceId=${encodeURIComponent(proposal.id)}&viewOnly=true`;
                    navigate(url);
                  }}
                  style={{ cursor: 'pointer' }}
                >
                  <div className="proposal-icon sent"><Send size={16} /></div>
                  <div className="proposal-info">
                    <div className="proposal-name">
                      {proposal.proposalNumber || proposal.name} 
                      {proposal.version && <span className="version">{proposal.version}</span>}
                      {revisionInfo.hasRevisions && (
                        <span className="revision-info" style={{ 
                          fontSize: '12px', 
                          color: '#6b7280', 
                          marginLeft: '8px',
                          fontWeight: '500'
                        }}>
                          v{revisionInfo.revisionNumber}
                        </span>
                      )}
                    </div>
                    <div className="proposal-client">{proposal.client} • {proposal.created || '—'}</div>
                    {proposal.notes && <div className="proposal-notes">Notes: {proposal.notes}</div>}
                    {/* Show if this is a revision */}
                    {revisionInfo.hasRevisions && (
                      <div className="revision-sent-info" style={{ 
                        fontSize: '11px', 
                        color: '#3b82f6',
                        fontWeight: '500',
                        marginTop: '2px',
                        padding: '2px 6px',
                        backgroundColor: '#eff6ff',
                        borderRadius: '4px',
                        display: 'inline-block'
                      }}>
                        Version {revisionInfo.revisionNumber} Sent
                      </div>
                    )}
                  </div>
                  <div className="proposal-status">
                    <span className="status-badge sent">sent</span>
                  </div>
                  <div className="proposal-value">{formatValue(getProposalValue(proposal))}</div>
                  <div className="proposal-actions">
                    <button 
                      className="action-btn" 
                      title="View Proposal"
                      onClick={(e) => {
                        e.stopPropagation();
                        const url = revisionInfo.hasRevisions 
                          ? `/proposals/new?sourceId=${encodeURIComponent(proposal.id)}&revision=${revisionInfo.revisionNumber}&viewOnly=true`
                          : `/proposals/new?sourceId=${encodeURIComponent(proposal.id)}&viewOnly=true`;
                        navigate(url);
                      }}
                    >
                      <Eye size={16} />
                    </button>
                    <button 
                      className="action-btn success" 
                      title="Resend Proposal"
                      onClick={(e) => {
                        e.stopPropagation();
                        const url = revisionInfo.hasRevisions 
                          ? `/proposals/preview?sourceId=${encodeURIComponent(proposal.id)}&revision=${revisionInfo.revisionNumber}&viewOnly=true&fromSent=true`
                          : `/proposals/preview?sourceId=${encodeURIComponent(proposal.id)}&viewOnly=true&fromSent=true`;
                        navigate(url);
                      }}
                    >
                      <Send size={16} />
                    </button>
                    <button 
                      className="action-btn" 
                      title="View Analytics"
                      onClick={(e) => {
                        e.stopPropagation();
                        navigate(`/analytics?proposalId=${encodeURIComponent(proposal.id)}`);
                      }}
                    >
                      <BarChart2 size={16} />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
            </>
          )}
        </div>

        <div className="proposals-section sent-proposals" style={{ gridColumn: '1 / 2' }}>
          {loading ? (
            <>
              <div className="section-header">
                <div className="skeleton-box" style={{ width: '170px', height: '20px' }}></div>
                <div className="skeleton-box" style={{ width: '200px', height: '32px', borderRadius: '6px' }}></div>
              </div>
              <div className="proposals-list">
                {Array.from({ length: 2 }).map((_, index) => (
                  <div key={`accepted-skeleton-${index}`} className="proposal-item" style={{ pointerEvents: 'none' }}>
                    <div className="proposal-icon"><div className="skeleton-box" style={{ width: '28px', height: '28px', borderRadius: '6px' }}></div></div>
                    <div className="proposal-info" style={{ flex: 1 }}>
                      <div className="skeleton-box" style={{ width: '150px', height: '14px', marginBottom: '6px' }}></div>
                      <div className="skeleton-box" style={{ width: '120px', height: '11px' }}></div>
                    </div>
                    <div className="skeleton-box" style={{ width: '50px', height: '20px', borderRadius: '12px', marginRight: '8px' }}></div>
                    <div className="skeleton-box" style={{ width: '70px', height: '14px' }}></div>
                  </div>
                ))}
              </div>
            </>
          ) : (
            <>
          <div className="section-header">
            <h2>Accepted Proposals</h2>
            <div className="search-box">
              <input type="text" placeholder="Search accepted proposals..." value={acceptedQuery} onChange={(e) => setAcceptedQuery(e.target.value)} />
              <span className="search-icon"><SearchIcon size={16} /></span>
            </div>
          </div>
          <div className="proposals-list">
            {filteredAccepted.length === 0 && (
              <div className="empty-state" style={{
                textAlign: 'center',
                padding: '40px 20px',
                color: '#6b7280',
                fontSize: '14px',
                fontStyle: 'italic',
                border: '1px solid #e5e7eb',
                borderRadius: '8px',
                margin: '16px 0',
                background: '#f9fafb'
              }}>
                No accepted proposals match your search.
              </div>
            )}
            {filteredAccepted.map((proposal, index) => {
              // Get revision information using utility function
              const revisionInfo = getRevisionInfo(proposal);
              
              return (
                <div 
                  key={index} 
                  className="proposal-item sent"
                  onClick={() => {
                    const url = revisionInfo.hasRevisions 
                      ? `/proposals/new?sourceId=${encodeURIComponent(proposal.id)}&revision=${revisionInfo.revisionNumber}&viewOnly=true`
                      : `/proposals/new?sourceId=${encodeURIComponent(proposal.id)}&viewOnly=true`;
                    navigate(url);
                  }}
                  style={{ cursor: 'pointer' }}
                >
                  <div className="proposal-icon sent"><TrendingUp size={16} /></div>
                  <div className="proposal-info">
                    <div className="proposal-name">
                      {proposal.proposalNumber || proposal.name} 
                      {proposal.version && <span className="version">{proposal.version}</span>}
                      {revisionInfo.hasRevisions && (
                        <span className="revision-info" style={{ 
                          fontSize: '12px', 
                          color: '#6b7280', 
                          marginLeft: '8px',
                          fontWeight: '500'
                        }}>
                          v{revisionInfo.revisionNumber}
                        </span>
                      )}
                    </div>
                    <div className="proposal-client">{proposal.client} • {proposal.created || '—'}</div>
                    {proposal.acceptedAt && (
                      <div className="proposal-accepted-info" style={{ 
                        fontSize: '12px', 
                        color: '#059669',
                        fontWeight: '500',
                        marginTop: '2px'
                      }}>
                        Accepted: {formatDate(proposal.acceptedAt)}
                        {proposal.acceptedByEmail && ` by ${proposal.acceptedByEmail}`}
                      </div>
                    )}
                    {proposal.notes && <div className="proposal-notes">Notes: {proposal.notes}</div>}
                    {/* Show which revision was accepted */}
                    {revisionInfo.hasRevisions && revisionInfo.acceptedRevision > 0 && (
                      <div className="revision-accepted-info" style={{ 
                        fontSize: '11px', 
                        color: '#10b981',
                        fontWeight: '600',
                        marginTop: '2px',
                        padding: '2px 6px',
                        backgroundColor: '#ecfdf5',
                        borderRadius: '4px',
                        display: 'inline-block'
                      }}>
                        ✓ Version {revisionInfo.acceptedRevision} Accepted
                      </div>
                    )}
                    {revisionInfo.isBaseProposalAccepted && (
                      <div className="base-accepted-info" style={{ 
                        fontSize: '11px', 
                        color: '#10b981',
                        fontWeight: '600',
                        marginTop: '2px',
                        padding: '2px 6px',
                        backgroundColor: '#ecfdf5',
                        borderRadius: '4px',
                        display: 'inline-block'
                      }}>
                        ✓ Base Proposal Accepted
                      </div>
                    )}
                  </div>
                  <div className="proposal-status">
                    <span className="status-badge sent">accepted</span>
                  </div>
                  <div className="proposal-value">{formatValue(getProposalValue(proposal))}</div>
                  <div className="proposal-actions">
                    <button 
                      className="action-btn" 
                      title="View Proposal"
                      onClick={(e) => {
                        e.stopPropagation();
                        const url = revisionInfo.hasRevisions 
                          ? `/proposals/new?sourceId=${encodeURIComponent(proposal.id)}&revision=${revisionInfo.revisionNumber}&viewOnly=true`
                          : `/proposals/new?sourceId=${encodeURIComponent(proposal.id)}&viewOnly=true`;
                        navigate(url);
                      }}
                    >
                      <Eye size={16} />
                    </button>
                    <button 
                      className="action-btn" 
                      title="View Analytics"
                      onClick={(e) => {
                        e.stopPropagation();
                        navigate(`/analytics?proposalId=${encodeURIComponent(proposal.id)}`);
                      }}
                    >
                      <BarChart2 size={16} />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
            </>
          )}
        </div>
      </div>
    </>
  );
};

export default Dashboard;


