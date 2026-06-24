import React, { useEffect, useMemo, useState } from 'react';
import { Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import {
  LayoutDashboard,
  FilePlus,
  Boxes,
  BarChart2,
  Settings as SettingsIcon,
  Wrench,
  ScrollText,
  Plus,
  RotateCcw,
  Eye,
  Copy,
  Save,
  ArrowLeft,
  RefreshCw,
  Pause,
  Play,
  Loader2,
  Building2,
  UserCog,
  UserPlus,
  X,
  LogOut,
  Send as SendIcon,
  CheckCircle
} from 'lucide-react';
import newTopLogo from '../assets/new_top_logo1.png';
import createAnalyticsTracker from '../utils/analytics';
import { apiCall, API_ENDPOINTS } from '../config/api';

// Authorized emails for user management
const AUTHORIZED_USER_MANAGERS = ["admin@example.com"];

const Layout = () => {
  const location = useLocation();
  const navigate = useNavigate();
  const { signOut } = useAuth();
  const [showSignOutDialog, setShowSignOutDialog] = useState(false);
  const [loadingButton, setLoadingButton] = useState(null); // Track which specific button is loading
  const [companySaving, setCompanySaving] = useState(false); // Track company settings saving state
  const [currentUser, setCurrentUser] = useState(null); // Track current user for authorization

  // Listen for proposal submission events
  useEffect(() => {
    const handleSubmittingStart = (event) => {
      const buttonType = event.detail?.buttonType || 'save';
      setLoadingButton(buttonType);
    };
    const handleSubmittingEnd = () => setLoadingButton(null);
    const handleResettingStart = () => setLoadingButton('reset');
    const handleResettingEnd = () => setLoadingButton(null);

    window.addEventListener('proposal:submitting-start', handleSubmittingStart);
    window.addEventListener('proposal:submitting-end', handleSubmittingEnd);
    window.addEventListener('proposal:resetting-start', handleResettingStart);
    window.addEventListener('proposal:resetting-end', handleResettingEnd);

    return () => {
      window.removeEventListener('proposal:submitting-start', handleSubmittingStart);
      window.removeEventListener('proposal:submitting-end', handleSubmittingEnd);
      window.removeEventListener('proposal:resetting-start', handleResettingStart);
      window.removeEventListener('proposal:resetting-end', handleResettingEnd);
    };
  }, []);

  // Listen for company settings saving events
  useEffect(() => {
    const handleCompanySavingStart = () => setCompanySaving(true);
    const handleCompanySavingEnd = () => setCompanySaving(false);

    window.addEventListener('company:saving-start', handleCompanySavingStart);
    window.addEventListener('company:saving-end', handleCompanySavingEnd);

    return () => {
      window.removeEventListener('company:saving-start', handleCompanySavingStart);
      window.removeEventListener('company:saving-end', handleCompanySavingEnd);
    };
  }, []);

  const handleSignOut = () => {
    signOut();
    navigate('/signin', { replace: true });
    setMobileOpen(false);
    setShowSignOutDialog(false);
  };

  // Base navigation items
  const allNavItems = [
    { name: 'Dashboard', path: '/dashboard', icon: LayoutDashboard },
    { name: 'Create Proposal', path: '/proposals/new', icon: FilePlus },
    { name: 'Product Library', path: '/products', icon: Boxes },
    { name: 'Analytics', path: '/analytics', icon: BarChart2 },
    { name: 'Company Settings', path: '/company', icon: Building2 },
    { name: 'Add User', path: '/users/add', icon: UserPlus, requiresAuth: true }
  ];

  // Filter nav items based on user authorization
  const navItems = useMemo(() => {
    if (!currentUser) {
      // While loading, show all items except Add User
      return allNavItems.filter(item => !item.requiresAuth);
    }
    
    const userEmail = currentUser?.email?.toLowerCase();
    const isAdmin = currentUser?.is_admin || false;
    const isAuthorized = isAdmin || (userEmail && AUTHORIZED_USER_MANAGERS.some(email => email.toLowerCase() === userEmail));
    
    return allNavItems.filter(item => {
      if (item.requiresAuth) {
        return isAuthorized;
      }
      return true;
    });
  }, [currentUser]);

  const titles = {
    '/dashboard': { title: 'Dashboard', subtitle: 'Your central hub for proposal management.' },
    '/proposals/new': { title: 'Create Proposal', subtitle: 'Compose and send professional proposals.' },
    '/products': { title: 'Product Library', subtitle: 'Manage your crane products and technical specifications' },
    '/analytics': { title: 'Analytics', subtitle: 'Insights and reporting.' },
    '/company': { title: 'Company Settings', subtitle: 'Organization-wide configuration.' },
    '/users/add': { title: 'Add User', subtitle: 'Create a new user account for the application.' }
  };
  const searchParams = new URLSearchParams(location.search || '');
  const revisionParam = searchParams.get('revision');
  const sourceParam = searchParams.get('sourceId');
  const viewOnlyParam = searchParams.get('viewOnly');
  const isRevisionMode = location.pathname === '/proposals/new' && !!sourceParam;
  const isViewOnlyMode = location.pathname === '/proposals/new' && viewOnlyParam === 'true';
  
  const [mobileOpen, setMobileOpen] = useState(false);
  const [logsRefreshing, setLogsRefreshing] = useState(false);
  const [logsPaused, setLogsPaused] = useState(false);
  const [isProductsFormOpen, setIsProductsFormOpen] = useState(false);
  const [isPreparingRevision, setIsPreparingRevision] = useState(false);
  
  const currentBase = titles[location.pathname] || { title: 'Proposal App', subtitle: '' };
  const current = isPreparingRevision
    ? { title: 'Create Revision', subtitle: 'Make changes and save as a new revision' }
    : (isRevisionMode && revisionParam)
    ? { title: `${currentBase.title} (Revision ${revisionParam})`, subtitle: currentBase.subtitle }
    : isViewOnlyMode
    ? { title: 'View Proposal', subtitle: 'Read-only view of proposal content' }
    : currentBase;
  const tracker = useMemo(() => createAnalyticsTracker({}), []);

  const toggleSidebar = () => setMobileOpen((v) => !v);

  useEffect(() => {
    const onFormVisibility = (e) => {
      try {
        setIsProductsFormOpen(!!(e && e.detail));
      } catch { setIsProductsFormOpen(false); }
    };
    window.addEventListener('products:form-visibility', onFormVisibility);
    return () => window.removeEventListener('products:form-visibility', onFormVisibility);
  }, []);

  // Listen for revision mode changes from CreateProposal
  useEffect(() => {
    const handleRevisionModeChange = (e) => {
      try {
        const isPreparing = !!(e && e.detail && e.detail.isPreparingRevision);
        setIsPreparingRevision(isPreparing);
      } catch { setIsPreparingRevision(false); }
    };
    window.addEventListener('proposal:revision-mode-changed', handleRevisionModeChange);
    return () => window.removeEventListener('proposal:revision-mode-changed', handleRevisionModeChange);
  }, []);

  // Track route view time
  useEffect(() => {
    const route = location.pathname || '/';
    tracker.openRoute(route);
    return () => tracker.closeRoute();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [location.pathname]);

  // Listen for logs refresh start/stop events to spin the refresh icon
  useEffect(() => {
    const onStart = () => setLogsRefreshing(true);
    const onStop = () => setLogsRefreshing(false);
    const onPauseState = (e) => {
      try { setLogsPaused(!!(e && e.detail && e.detail.paused)); } catch { setLogsPaused(false); }
    };
    window.addEventListener('logs:auto-refresh-start', onStart);
    window.addEventListener('logs:auto-refresh-stop', onStop);
    window.addEventListener('logs:pause-state', onPauseState);
    return () => {
      window.removeEventListener('logs:auto-refresh-start', onStart);
      window.removeEventListener('logs:auto-refresh-stop', onStop);
      window.removeEventListener('logs:pause-state', onPauseState);
    };
  }, []);

  // Fetch current user for authorization
  useEffect(() => {
    const fetchCurrentUser = async () => {
      try {
        const user = await apiCall(API_ENDPOINTS.GET_CURRENT_USER, { method: 'GET' });
        setCurrentUser(user);
      } catch (err) {
        console.error('Failed to fetch current user:', err);
        // Don't set user on error, so menu items will be filtered conservatively
      }
    };
    
    fetchCurrentUser();
  }, []);

  return (
    <>
      <style>
        {`
          @keyframes spin {
            from { transform: rotate(0deg); }
            to { transform: rotate(360deg); }
          }
          .animate-spin {
            animation: spin 1s linear infinite;
          }
        `}
      </style>
      <div className="app">
      <div className={`sidebar ${mobileOpen ? 'open' : ''}`}>
        <div className="logo" style={{ padding: '8px', height: 'auto' }}>
          <img src={newTopLogo} alt="Company Logo" style={{ width: '100%', height: 80, objectFit: 'contain' }} />
        </div>
        
        <nav className="navigation">
          <div className="nav-section">
            <span>NAVIGATION</span>
            <button className="sidebar-close" onClick={toggleSidebar} aria-label="Close menu">
              <X size={18} />
            </button>
          </div>
          {navItems.map((item, index) => {
            const Icon = item.icon;
            return (
              <div 
                key={index} 
                className={`nav-item ${location.pathname === item.path ? 'active' : ''}`}
                onClick={() => { navigate(item.path); setMobileOpen(false); }}
              >
                <span className="nav-icon"><Icon size={16} /></span>
                <span className="nav-text">{item.name}</span>
              </div>
            );
          })}
        </nav>

        <div className="sidebar-footer">
          <div
            className="nav-item signout-btn"
            onClick={() => setShowSignOutDialog(true)}
          >
            <span className="nav-icon"><LogOut size={16} /></span>
            <span className="nav-text">Sign Out</span>
          </div>
        </div>
      </div>

      {/* Backdrop for mobile drawer */}
      <div className={`backdrop ${mobileOpen ? 'show' : ''}`} onClick={toggleSidebar} />

      {/* Main content area with common header */}
      <div className="main-content">
        <header className="header">
          <div className="header-left">
            <button className="hamburger" onClick={toggleSidebar}>
              <span />
              <span />
              <span />
            </button>
            <h1>{current.title}</h1>
            {current.subtitle && <p>{current.subtitle}</p>}
          </div>
          {location.pathname === '/products' && !isProductsFormOpen && (
            <button className="create-btn gradient-btn" onClick={() => window.dispatchEvent(new Event('products:primary'))}>
              <Plus size={16} />
              Add Product
            </button>
          )}
          {location.pathname === '/dashboard' && (
            <button className="create-btn gradient-btn" onClick={() => navigate('/proposals/new')}>
              <Plus size={16} />
              Create New Proposal
            </button>
          )}
          {location.pathname === '/proposals/new' && isViewOnlyMode && (
            <button className="btn-secondary" onClick={() => navigate('/dashboard')}>
              <ArrowLeft size={16} />
              Back to Dashboard
            </button>
          )}
          {location.pathname === '/proposals/new' && !isViewOnlyMode && (
            <div className="proposal-header-actions" style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 8 }}>
              {/* Primary actions row: Save and Checkout */}
              <div style={{ display: 'flex', gap: 12 }}>
                <button 
                  className="btn-save-gradient" 
                  onClick={() => window.dispatchEvent(new Event('proposal:save'))} 
                  disabled={loadingButton === 'save'}
                  style={{ 
                    padding: '8px 14px', 
                    borderRadius: 10,
                    opacity: loadingButton === 'save' ? 0.6 : 1,
                    cursor: loadingButton === 'save' ? 'not-allowed' : 'pointer',
                    fontSize: '14px'
                  }}
                >
                  {loadingButton === 'save' ? (
                    <Loader2 size={14} className="animate-spin" />
                  ) : (
                    <Save size={14} />
                  )}
                  {isPreparingRevision ? 'Save Revision' : 'Save'}
                </button>
                {/* Internal Prospect Preview - opens client view without OTP */}
                <button
                  className="btn-secondary"
                  onClick={() => {
                    try {
                      const params = new URLSearchParams(window.location.search || '');
                      const srcId = params.get('sourceId') || '';
                      const rev = params.get('revision');
                      if (!srcId) {
                        console.warn('Prospect preview requires a saved proposal with sourceId.');
                        return;
                      }
                      const qs = new URLSearchParams();
                      qs.set('id', srcId);
                      if (rev != null && String(rev).trim() !== '') {
                        qs.set('revision', String(rev));
                      }
                      qs.set('preview', '1');
                      const previewUrl = `/prospectview?${qs.toString()}`;
                      // Open in a new tab so user doesn't lose the editor
                      window.open(previewUrl, '_blank', 'noopener,noreferrer');
                    } catch (error) {
                      console.error('Error in Prospect Preview button handler:', error);
                    }
                  }}
                  style={{
                    padding: '8px 14px',
                    borderRadius: 10,
                    fontSize: '14px'
                  }}
                >
                  Prospect Preview
                </button>
                {isRevisionMode && (
                  <button
                    className="btn-success"
                    onClick={() => {
                      try {
                        // Validate before navigating
                        if (typeof window !== 'undefined' && window.validateProposalBeforeSend) {
                          const isValid = window.validateProposalBeforeSend();
                          if (!isValid) {
                            // Validation failed - errors are shown in CreateProposal
                            return;
                          }
                        }
                        
                        const params = new URLSearchParams(window.location.search || '');
                        const srcId = params.get('sourceId') || '';
                        const rev = params.get('revision');
                        if (srcId) {
                          const previewUrl = `/proposals/preview?sourceId=${encodeURIComponent(srcId)}${rev?`&revision=${encodeURIComponent(rev)}`:''}&viewOnly=true`;
                          navigate(previewUrl);
                        }
                      } catch (error) {
                        console.error('Error in Checkout button handler:', error);
                      }
                    }}
                    disabled={loadingButton === 'send'}
                    style={{ 
                      padding: '8px 14px', 
                      borderRadius: 10,
                      opacity: loadingButton === 'send' ? 0.6 : 1,
                      cursor: loadingButton === 'send' ? 'not-allowed' : 'pointer',
                      fontSize: '14px'
                    }}
                  >
                    {loadingButton === 'send' ? (
                      <Loader2 size={14} className="animate-spin" />
                    ) : (
                      <CheckCircle size={14} />
                    )}
                    Checkout
                  </button>
                )}
              </div>
              {/* Secondary actions row: Reset and Create New Revision */}
              <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                <button 
                  className="btn-reset-outline" 
                  onClick={() => window.dispatchEvent(new Event('proposal:reset'))} 
                  disabled={loadingButton === 'reset'}
                  style={{ 
                    padding: '8px 14px', 
                    borderRadius: 10,
                    opacity: loadingButton === 'reset' ? 0.6 : 1,
                    cursor: loadingButton === 'reset' ? 'not-allowed' : 'pointer',
                    fontSize: '14px'
                  }}
                >
                  {loadingButton === 'reset' ? (
                    <Loader2 size={14} className="animate-spin" />
                  ) : (
                    <RotateCcw size={14} />
                  )}
                  Reset
                </button>
                {isRevisionMode ? (
                  <>
                    {(function(){
                      try {
                        const params = new URLSearchParams(window.location.search || '');
                        const srcId = params.get('sourceId');
                        const rev = params.get('revision');
                        const latest = window.sessionStorage.getItem(`latestRevision:${srcId}`);
                        const latestNum = latest ? Number(latest) : undefined;
                        const currentNum = rev ? Number(rev) : undefined;
                        // Only show button if there are no newer revisions than the current one.
                        // If on base draft (no revision), require latestNum to be 0 to show; otherwise hide when newer versions exist.
                        let isLatest = true;
                        if (latestNum != null) {
                          if (currentNum == null || Number.isNaN(currentNum)) {
                            // base draft view
                            isLatest = (latestNum === 0);
                          } else {
                            isLatest = (currentNum >= latestNum);
                          }
                        }
                        if (isLatest && !isPreparingRevision) {
                          return (
                            <button
                              className="btn-outline"
                              onClick={() => window.dispatchEvent(new Event('proposal:create-revision'))}
                              disabled={loadingButton === 'create-revision'}
                              style={{ 
                                display: 'inline-flex', 
                                alignItems: 'center', 
                                gap: 6, 
                                border: '1px solid #60a5fa', 
                                color: '#2563eb', 
                                background: '#ffffff', 
                                padding: '8px 14px', 
                                borderRadius: 10, 
                                lineHeight: 1,
                                opacity: loadingButton === 'create-revision' ? 0.6 : 1,
                                cursor: loadingButton === 'create-revision' ? 'not-allowed' : 'pointer',
                                fontSize: '14px'
                              }}
                            >
                              {loadingButton === 'create-revision' ? (
                                <Loader2 size={14} className="animate-spin" />
                              ) : (
                                <Copy size={14} />
                              )}
                              Create New Revision
                            </button>
                          );
                        }
                        return null;
                      } catch(_) { return null; }
                    })()}
                    {isPreparingRevision && (
                      <button
                        className="btn-secondary"
                        onClick={() => {
                          window.dispatchEvent(new Event('proposal:cancel-revision'));
                        }}
                        style={{ 
                          display: 'inline-flex', 
                          alignItems: 'center', 
                          gap: 6, 
                          padding: '8px 14px', 
                          borderRadius: 10, 
                          fontSize: '14px'
                        }}
                      >
                        Cancel Revision
                      </button>
                    )}
                  </>
                ) : null}
              </div>
            </div>
          )}
          {location.pathname === '/analytics' && (
            <button className="btn-secondary" onClick={() => navigate('/dashboard')}>
              <ArrowLeft size={16} />
              Back to Dashboard
            </button>
          )}
          {location.pathname === '/company' && (
            <button 
              className="create-btn gradient-btn" 
              onClick={() => window.dispatchEvent(new Event('company:save'))}
              disabled={companySaving}
              style={{ 
                opacity: companySaving ? 0.7 : 1,
                cursor: companySaving ? 'not-allowed' : 'pointer',
                display: 'flex',
                alignItems: 'center',
                gap: 8
              }}
            >
              {companySaving ? (
                <Loader2 size={16} className="animate-spin" />
              ) : (
                <Save size={16} />
              )}
              {companySaving ? 'Saving...' : 'Save Changes'}
            </button>
          )}
          {location.pathname === '/debug' && (
            <button className="btn-logs-dark" onClick={() => window.dispatchEvent(new Event('debug:refresh'))}>
              <RefreshCw size={16} />
              Refresh
            </button>
          )}
          {/* Logs header actions removed */}
          {location.pathname === '/users/add' && (
            <button 
              className="btn-secondary" 
              onClick={() => window.dispatchEvent(new Event('users:view'))}
              style={{ display: 'flex', alignItems: 'center', gap: 8 }}
            >
              <Eye size={16} />
              View Users
            </button>
          )}
        </header>

        {/* Child routes render page-specific content */}
        <Outlet />
      </div>

      {/* Custom Sign Out Confirmation Dialog */}
      {showSignOutDialog && (
        <div style={{ 
          position: 'fixed', 
          inset: 0, 
          background: 'rgba(0,0,0,0.45)', 
          display: 'flex', 
          alignItems: 'center', 
          justifyContent: 'center', 
          zIndex: 1000 
        }}>
          <div style={{ 
            background: '#ffffff', 
            borderRadius: 12, 
            padding: 24, 
            width: 'min(400px, 90vw)', 
            boxShadow: '0 20px 50px rgba(0,0,0,0.3)', 
            textAlign: 'center' 
          }}>
            <div style={{ 
              fontWeight: 600, 
              fontSize: 18, 
              marginBottom: 12, 
              color: '#111827' 
            }}>
              Sign Out
            </div>
            <div style={{ 
              color: '#6b7280', 
              marginBottom: 24, 
              fontSize: 14,
              lineHeight: 1.5
            }}>
              Are you sure you want to sign out? You will need to sign in again to access your account.
            </div>
            <div style={{ display: 'flex', gap: 12, justifyContent: 'center' }}>
              <button
                className="btn-secondary"
                onClick={() => setShowSignOutDialog(false)}
                style={{ 
                  padding: '10px 20px', 
                  borderRadius: 8,
                  border: '1px solid #d1d5db',
                  background: '#ffffff',
                  color: '#374151',
                  cursor: 'pointer'
                }}
              >
                Cancel
              </button>
              <button
                className="btn-danger"
                onClick={handleSignOut}
                style={{ 
                  padding: '10px 20px', 
                  borderRadius: 8,
                  background: '#dc2626',
                  color: '#ffffff',
                  border: 'none',
                  cursor: 'pointer'
                }}
              >
                Sign Out
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
    </>
  );
};

export default Layout;


