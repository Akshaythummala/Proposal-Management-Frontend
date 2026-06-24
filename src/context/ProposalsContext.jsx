import React, { createContext, useContext, useState, useCallback, useEffect, useRef } from 'react';
import { apiCall, API_ENDPOINTS } from '../config/api';
import { useAuth } from './AuthContext';

const ProposalsContext = createContext();

export const useProposals = () => {
  const context = useContext(ProposalsContext);
  if (!context) {
    throw new Error('useProposals must be used within a ProposalsProvider');
  }
  return context;
};

export const ProposalsProvider = ({ children }) => {
  const { isAuthenticated } = useAuth();
  const [allProposals, setAllProposals] = useState([]);
  const [sentOnly, setSentOnly] = useState([]);
  const [recentProducts, setRecentProducts] = useState([]);
  const [productsCount, setProductsCount] = useState(0);
  const [revisionsMap, setRevisionsMap] = useState({});
  const [revisionsCounts, setRevisionsCounts] = useState({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  
  // Refs to prevent duplicate API calls
  const loadingProposalsRef = useRef(false);
  const loadingProductsRef = useRef(false);
  const backgroundRefreshRef = useRef(false);

  // Utility function to calculate total value from proposal data
  const calculateTotalValue = (proposal) => {
    const preCalculated = Number(proposal.total_value ?? proposal.total ?? proposal.value ?? 0);
    if (preCalculated > 0) return preCalculated;
    
    const sections = proposal.sections || [];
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
    
    const investmentRows = proposal.investment_rows || [];
    const investmentTotal = investmentRows.reduce((sum, row) => {
      const itemName = (row.item || '').toLowerCase().trim();
      const isInShowcase = showcaseItems.has(itemName);
      
      if (isInShowcase) {
        return sum;
      }
      
      const qty = Number(row.qty || 0);
      const price = Number(row.price || 0);
      const rowTotal = qty * price;
      return sum + rowTotal;
    }, 0);
    
    return investmentTotal + sectionTotal;
  };

  // Normalize proposal data
  const normalizeProposal = (p, idx) => {
    const statusRaw = String(p.status || p.proposal_status || (p.header && p.header.status) || '').trim().toLowerCase();
    const status = statusRaw === 'send' ? 'sent' : (statusRaw === 'accepted' ? 'accept' : statusRaw);
    const name = p.title || p.name || `Proposal ${p.id ?? idx}`;
    const version = p.version ? `v${p.version}` : (p.rev ? `v${p.rev}` : '');
    const client =
      p.client_company ||
      p.client ||
      p.companyName ||
      (p.header && (p.header.client_company || p.header.clientCompany)) ||
      (p.metadata && (p.metadata.client_company || p.metadata.clientCompany)) ||
      '';
    const created = p.created_at || p.createdAt || p.created || p.timestamp || '';
    const valueNum = calculateTotalValue(p);
    const value = `$${valueNum.toLocaleString()}`;
    const notes = p.notes || '';
    const proposalNumber =
      p.proposal_number ||
      p.proposalNumber ||
      p.proposal_no ||
      p.number ||
      (p.header && (p.header.proposal_number || p.header.proposalNumber)) ||
      (p.metadata && (p.metadata.proposal_number || p.metadata.proposalNumber)) ||
      '';
    const id =
      p.id || p.proposal_id || p.proposalId ||
      (p.header && (p.header.id || p.header.proposal_id || p.header.proposalId)) ||
      (p.metadata && (p.metadata.id || p.metadata.proposal_id || p.metadata.proposalId)) ||
      idx;
    
    const isRevision = p.is_revision === true;
    const revisionNumber = p.revision_number || 0;
    const accepted = p.accepted === true;
    const acceptedAt = p.accepted_at || '';
    const acceptedByEmail = p.accepted_by_email || '';
    const acceptedRevision = p.accepted_revision || 0;
    const signed = p.signed === true;
    
    return { 
      id, 
      name, 
      version, 
      client, 
      created, 
      value, 
      valueNum, 
      status, 
      notes, 
      proposalNumber,
      isRevision,
      revisionNumber,
      accepted,
      acceptedAt,
      acceptedByEmail,
      acceptedRevision,
      signed
    };
  };

  // Load proposals (no caching)
  const loadProposals = useCallback(async (forceRefresh = false) => {
    // Prevent duplicate calls
    if (loadingProposalsRef.current && !forceRefresh) {
      return;
    }
    
    try {
      loadingProposalsRef.current = true;
      if (forceRefresh) {
        setLoading(false); // Don't show loading for background refresh
      } else {
        setLoading(true);
      }
      setError('');

      const data = await apiCall(API_ENDPOINTS.PROPOSALS, { method: 'GET' });
      const list = Array.isArray(data) ? data : (data?.items || data?.results || data?.data || []);
      const normalized = list.map((p, idx) => normalizeProposal(p, idx));
      setAllProposals(normalized);

      // Filter sent proposals from all proposals (no need for separate API call)
      const sentProposals = normalized.filter(p => String(p.status || '').trim().toLowerCase() === 'sent');
      setSentOnly(sentProposals);
    } catch (e) {
      setError('Failed to load proposals');
      setAllProposals([]);
      setSentOnly([]);
    } finally {
      setLoading(false);
      loadingProposalsRef.current = false;
    }
  }, []);

  // Load products (no caching)
  const loadProducts = useCallback(async (forceRefresh = false) => {
    // Prevent duplicate calls
    if (loadingProductsRef.current && !forceRefresh) {
      return;
    }
    
    try {
      loadingProductsRef.current = true;
      const data = await apiCall(API_ENDPOINTS.PRODUCTS, { method: 'GET' });
      const list = Array.isArray(data) ? data : (data?.items || data?.results || data?.data || data?.products || []);
      const normalized = list.map((p, idx) => ({
        id: p.product_id || p.id || idx,
        name: p.name || 'Product',
        price: Number(p.base_price || p.price || 0) || 0,
        createdAt: p.created_at || p.createdAt || p.created || p.added_at || 0,
      }));
      
      setProductsCount(Array.isArray(list) ? list.length : normalized.length);
      
      normalized.sort((a, b) => {
        const ta = new Date(a.createdAt).getTime() || 0;
        const tb = new Date(b.createdAt).getTime() || 0;
        if (tb !== ta) return tb - ta;
        return String(b.id).localeCompare(String(a.id));
      });
      
      const topTwo = normalized.slice(0, 2).map(p => ({ 
        name: p.name, 
        price: `$${p.price.toLocaleString(undefined, { minimumFractionDigits: 0 })}` 
      }));
      
      setRecentProducts(topTwo);
    } catch (_) {
      setRecentProducts([]);
      setProductsCount(0);
    } finally {
      loadingProductsRef.current = false;
    }
  }, []);

  // Loading guard to prevent concurrent revision API calls
  const revisionsLoadingRef = useRef(false);
  const revisionsDebounceRef = useRef(null);

  // Load revisions for proposals (no caching, but debounced + bulked)
  const loadRevisions = useCallback(async (draftProposals, forceRefresh = false) => {
    try {
      console.log('[Revisions] loadRevisions called', {
        forceRefresh,
        draftIds: (draftProposals || []).map(p => p && p.id).filter(Boolean)
      });
    } catch {}
    if (!draftProposals || draftProposals.length === 0) {
      setRevisionsMap({});
      setRevisionsCounts({});
      return;
    }

    // Clear any pending debounced call
    if (revisionsDebounceRef.current) {
      clearTimeout(revisionsDebounceRef.current);
      revisionsDebounceRef.current = null;
    }

    // Debounce: wait 300ms before loading to avoid rapid successive calls
    return new Promise((resolve) => {
      revisionsDebounceRef.current = setTimeout(async () => {
        // Prevent concurrent calls
        if (revisionsLoadingRef.current) {
          resolve();
          return;
        }

        revisionsLoadingRef.current = true;

        try {
          // Build list of proposal IDs to fetch revisions for
          const proposalsToFetch = [];

          draftProposals.forEach((p) => {
            const id = p.id;
            if (id == null) return;
            proposalsToFetch.push(p);
          });

          if (proposalsToFetch.length === 0) {
            revisionsLoadingRef.current = false;
            resolve();
            return;
          }

          // Always use bulk API for revisions (even for a small number of proposals)
          // Handle 100 proposal limit by chunking into batches
          const proposalIds = proposalsToFetch.map(p => p.id).filter(id => id != null);
          if (proposalIds.length > 0) {
            try {
              const BULK_LIMIT = 100; // API limit per request
              let bulkResults = {};
              // Chunk proposal IDs into batches of 100 to respect API limit
              for (let i = 0; i < proposalIds.length; i += BULK_LIMIT) {
                const batch = proposalIds.slice(i, i + BULK_LIMIT);
                console.log('[Revisions] calling BULK revisions API for batch', batch);
                const bulkData = await apiCall(API_ENDPOINTS.PROPOSAL_REVISIONS_BULK(batch), { method: 'GET' });
                
                // Bulk response format: { proposal_id: [revisions], ... } or array of { proposal_id, revisions }
                if (Array.isArray(bulkData)) {
                  // If response is array of objects with proposal_id and revisions
                  bulkData.forEach(item => {
                    const pid = String(item.proposal_id || item.id);
                    const revs = item.revisions || item.data || [];
                    bulkResults[pid] = Array.isArray(revs) ? revs : [];
                  });
                } else if (typeof bulkData === 'object' && bulkData !== null) {
                  // If response is object with proposal_id as keys
                  Object.entries(bulkData).forEach(([pid, revs]) => {
                    const revisions = Array.isArray(revs) ? revs : [];
                    bulkResults[String(pid)] = revisions;
                  });
                }
              }
              
              // Convert to entries format
              const entries = Object.entries(bulkResults).map(([k, arr]) => [k, arr]);
              
              // Build revisionsMap and counts from bulk results
              const counts = {};
              const map = {};
              entries.forEach(([k, arr]) => {
                if (k !== undefined) {
                  map[k] = arr;
                  counts[k] = arr.length;
                }
              });

              setRevisionsMap(map);
              setRevisionsCounts(counts);
              try {
                console.log('[Revisions] bulk revisions loaded', {
                  fromBulk: Object.keys(bulkResults),
                  finalKeys: Object.keys(map)
                });
              } catch {}
            } catch (bulkError) {
              console.warn('Bulk revisions API failed:', bulkError);
            }
          }
        } catch (_) {
          // If something goes wrong, leave existing revisionsMap/revisionsCounts as-is
        } finally {
          revisionsLoadingRef.current = false;
          resolve();
        }
      }, 300); // 300ms debounce
    });
  }, []);

  // Ensure revisions are loaded whenever proposals list changes (for Dashboard and other views)
  useEffect(() => {
    try {
      // Only trigger when we have proposals with valid IDs
      const proposalsWithIds = (allProposals || []).filter(p => p && p.id != null);
      if (proposalsWithIds.length === 0) {
        return;
      }
      // Load revisions for all proposals that can have revisions (draft/sent/accepted)
      // This guarantees the revisions APIs are called even if a specific page's effect doesn't fire.
      loadRevisions(proposalsWithIds);
    } catch {
      // Fail silently; Dashboard will still work with whatever revisions are already cached
    }
    // We intentionally do NOT depend on loadRevisions' identity here beyond the hook,
    // because it is stable (useCallback with empty deps).
  }, [allProposals, loadRevisions]);

  // Refresh proposals and revisions after creating/updating
  const invalidateProposals = useCallback(() => {
    // Reset refs to allow fresh calls
    loadingProposalsRef.current = false;
    loadingProductsRef.current = false;
    loadProposals(true);
    loadProducts(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []); // Remove loadProposals and loadProducts from deps

  // Initial load - only when authenticated
  // Initial load - only when authenticated changes from false to true
  const initialLoadRef = useRef(false);
  const prevAuthRef = useRef(isAuthenticated);
  
  useEffect(() => {
    // Check if user is authenticated (either from context or sessionStorage)
    const hasToken = !!sessionStorage.getItem('authToken');
    const isAuth = isAuthenticated || hasToken;
    
    // Only load if:
    // 1. User just became authenticated (wasn't before, now is)
    // 2. OR this is the first time and user is authenticated
    const justBecameAuthenticated = !prevAuthRef.current && isAuth;
    const shouldLoad = (justBecameAuthenticated || (!initialLoadRef.current && isAuth)) && !initialLoadRef.current;
    
    prevAuthRef.current = isAuth;
    
    if (isAuth && shouldLoad) {
      // Small delay to ensure token is fully available in sessionStorage
      // This handles race conditions during signin
      const timer = setTimeout(() => {
        const tokenCheck = sessionStorage.getItem('authToken');
        if (tokenCheck && !initialLoadRef.current) {
          initialLoadRef.current = true;
    loadProposals();
    loadProducts();
        } else {
          setLoading(false);
        }
      }, 50);
      return () => clearTimeout(timer);
    } else if (!isAuth) {
      // If not authenticated, set loading to false and clear data
      initialLoadRef.current = false;
      setLoading(false);
      setAllProposals([]);
      setSentOnly([]);
      setRecentProducts([]);
      setProductsCount(0);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isAuthenticated]); // Remove loadProposals and loadProducts from deps

  const value = {
    allProposals,
    sentOnly,
    recentProducts,
    productsCount,
    revisionsMap,
    revisionsCounts,
    loading,
    error,
    loadProposals,
    loadProducts,
    loadRevisions,
    invalidateProposals,
  };

  return (
    <ProposalsContext.Provider value={value}>
      {children}
    </ProposalsContext.Provider>
  );
};

