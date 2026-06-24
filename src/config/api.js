// API Configuration
// Some backend endpoints are under /api and some are at root.
// Use API_HOST for root-level endpoints and API_BASE_URL for /api-prefixed endpoints.
// Backend URL is configured via VITE_API_BASE_URL in .env file
const API_HOST = import.meta.env.VITE_API_BASE_URL || 'https://proposal-app-uat-backend.up.railway.app';
const API_BASE_URL = `${API_HOST}/api`;

// API Endpoints
export const API_ENDPOINTS = {
  // Authentication
  SIGN_IN: `${API_BASE_URL}/employee/auth/token`,
  GET_CURRENT_USER: `${API_BASE_URL}/employee/auth/me`,
  PASSWORD_OTP_REQUEST: `${API_BASE_URL}/employee/auth/password/otp-request`,
  PASSWORD_OTP_VERIFY: `${API_BASE_URL}/employee/auth/password/otp-verify`,
  PASSWORD_RESET: `${API_BASE_URL}/employee/auth/password/reset`,
  // Sign up endpoint lives at root (no /api prefix)
  SIGN_UP: `${API_HOST}/users/employees`,
  CHECK_EMAIL: `${API_HOST}/users/check-email`,
  LIST_EMPLOYEES: `${API_HOST}/users/employees`,
  DELETE_EMPLOYEE: (id) => `${API_HOST}/users/employees/${id}`,
  TOGGLE_EMPLOYEE_STATUS: (id) => `${API_HOST}/users/employees/${id}/deactivate`,
  TOGGLE_ADMIN_STATUS: (id) => `${API_HOST}/users/employees/${id}/admin`,
  
  // Users
  USERS: `${API_BASE_URL}/users`,
  USER_PROFILE: `${API_BASE_URL}/users/profile`,
  
  // Proposals (root endpoint - no /api prefix)
  PROPOSALS: `${API_HOST}/proposals`,
  // Multipart create proposal (root)
  CREATE_PROPOSAL: `${API_HOST}/create-proposal-multipart`,
  PROPOSAL_BY_ID: (id) => `${API_HOST}/proposals/${id}`,
  PROPOSAL_REVISIONS: (id) => `${API_HOST}/proposals/${id}/revisions`,
  // Bulk revisions endpoint - fetch revisions for multiple proposals at once
  PROPOSAL_REVISIONS_BULK: (proposalIds) => {
    const ids = Array.isArray(proposalIds) ? proposalIds.join(',') : String(proposalIds);
    return `${API_HOST}/proposals/revisions/bulk?proposal_ids=${ids}`;
  },
  PROPOSAL_REVISION_BY_NUM: (id, revision_number) => `${API_HOST}/proposals/${id}/revisions/${revision_number}`,
  // Optional: explicit PUT endpoint alias (same as BY_NUM)
  PROPOSAL_REVISION_UPDATE: (id, revision_number) => `${API_HOST}/proposals/${id}/revisions/${revision_number}`,
  UPDATE_PROPOSAL: (id) => `${API_HOST}/proposals/${id}`,
  PATCH_PROPOSAL: (id) => `${API_HOST}/proposals/${id}`, // PATCH for auto-save
  // Removed separate final PDF endpoints; handled in create multipart
  // Send proposal to client
  PROPOSAL_SEND_TO_CLIENT: (id) => `${API_HOST}/proposals/${id}/send-to-client`,
  // Dispatch proposal email to client
  PROPOSAL_DISPATCH_TO_CLIENT: (id) => `${API_HOST}/proposals/${id}/dispatch-to-client`,
  // Prepare tokenized link without sending
  PROPOSAL_PREPARE_LINK: (id) => `${API_HOST}/proposals/${id}/prepare-link`,
  // Mark sent after external send (Outlook)
  PROPOSAL_MARK_SENT: (id) => `${API_HOST}/proposals/${id}/mark-sent`,
  // Generate cover price (root path) - expects proposal_id as query
  GENERATE_COVER_PRICE: (proposalId) => `${API_HOST}/generate-cover-price?proposal_id=${encodeURIComponent(proposalId)}`,

  // Prospect access (root endpoints)
  PROSPECT_REQUEST_CODE: `${API_HOST}/proposals/access/request-otp`,
  PROSPECT_VERIFY_OTP: `${API_HOST}/proposals/access/verify-otp`,
  // Client-view aliases (some deployments expose these paths instead)
  PROSPECT_REQUEST_CODE_CLIENT_VIEW: `${API_HOST}/client-view/proposals/access/request-otp`,
  PROSPECT_VERIFY_OTP_CLIENT_VIEW: `${API_HOST}/client-view/proposals/access/verify-otp`,
  PROSPECT_VIEW: (id, revision) => `${API_HOST}/proposal-access/view/${id}${revision!=null?`?revision=${revision}`:''}`,
  // Direct access after verification
  // Preferred (browser-safe): GET with query params
  PROSPECT_ACCESS_PROPOSAL_QS: (token, proposalId, revisionNumber) =>
    `${API_HOST}/client-view/proposals/access/proposal?token=${encodeURIComponent(token)}&proposal_id=${encodeURIComponent(proposalId)}${revisionNumber!=null?`&revision_number=${encodeURIComponent(revisionNumber)}`:''}`,
  // Fallback alias kept for compatibility (same GET endpoint)
  PROSPECT_ACCESS_PROPOSAL: `${API_HOST}/client-view/proposals/access/proposal`,
  // New: Access proposal by id path with viewer_token query
  PROSPECT_ACCESS_PROPOSAL_BY_ID: (proposalId, viewerToken) =>
    `${API_HOST}/client-view/proposals/access/${encodeURIComponent(proposalId)}?viewer_token=${encodeURIComponent(viewerToken)}`,
  // Internal prospect preview (employee side, no OTP)
  PROSPECT_PREVIEW_BY_ID: (proposalId, qs) => {
    const base = `${API_HOST}/proposals/prospect-preview/${encodeURIComponent(proposalId)}`;
    if (!qs) return base;
    const qp = new URLSearchParams(qs);
    return `${base}?${qp.toString()}`;
  },
  // (Removed) Prospect accept endpoint is no longer used by the frontend
  // Accept-and-sign endpoint (root) - use proposal_id in path
  ACCEPT_AND_SIGN_PROPOSAL_BY_ID: (proposalId) => `${API_HOST}/accept-and-sign/proposals/${encodeURIComponent(proposalId)}/accept`,
  // Acceptance status polling (client-view)
  PROSPECT_ACCEPTANCE_STATUS_BY_ID: (proposalId, qs) => {
    const base = `${API_HOST}/client-view/proposals/access/${encodeURIComponent(proposalId)}/acceptance-status`;
    if (!qs) return base;
    const qp = new URLSearchParams(qs);
    return `${base}?${qp.toString()}`;
  },

  // Clients - lookup by email
  CLIENT_LOOKUP: `${API_HOST}/proposals/client-lookup`,
  
  // Products
  PRODUCTS: `${API_HOST}/products`,
  // Get a product by its product_id
  PRODUCT_BY_ID: (product_id) => `${API_HOST}/products/${product_id}`,
  // Update a product by its product_id (PUT, multipart accepted)
  UPDATE_PRODUCT: (product_id) => `${API_HOST}/products/${product_id}`,
  // Delete a product by its product_id (DELETE)
  DELETE_PRODUCT: (product_id) => `${API_HOST}/products/${product_id}`,
  // Create product with files (single endpoint)
  ADD_PRODUCT_WITH_FILES: `${API_HOST}/add-the-product`,
  // Get product image (authenticated)
  PRODUCT_IMAGE_GET: (product_id) => `${API_HOST}/products/${product_id}/image`,
  // Get product image for prospect viewer with token and optional base url
  PRODUCT_IMAGE_FOR_PROSPECT: (product_id, viewer_token, baseUrl) => {
    const host = (baseUrl && String(baseUrl).trim()) || API_HOST;
    const tokenQs = viewer_token ? `?viewer_token=${encodeURIComponent(viewer_token)}` : '';
    return `${host}/products/${product_id}/image${tokenQs}`;
  },
  // (Removed) product tech sheet GET; use technical_sheet_url from product payload
  
  // Analytics
  ANALYTICS: `${API_BASE_URL}/analytics`,
  // Root endpoint variant for analytics by proposal (preferred if backend exposes without /api)
  PROPOSAL_ANALYTICS_ROOT: `${API_HOST}/analytics/proposals`,
  PROPOSAL_ANALYTICS: `${API_BASE_URL}/analytics/proposals`,
  // Get analytics for a specific proposal
  PROPOSAL_ANALYTICS_BY_ID: (proposalId) => `${API_HOST}/analytics/proposals/${proposalId}`,
  // New analytics endpoints for session and section logs
  ANALYTICS_SESSION: `${API_HOST}/analytics/session`,
  ANALYTICS_SECTION: `${API_HOST}/analytics/section`,
  ANALYTICS_PROPOSAL_AGGREGATED: (proposalId, revisionNumber) => {
    const base = `${API_HOST}/analytics/proposal/${proposalId}`;
    if (revisionNumber != null && revisionNumber !== undefined && revisionNumber !== 0) {
      return `${base}?revision_number=${encodeURIComponent(revisionNumber)}`;
    }
    return base;
  },
  ANALYTICS_VIEWER: (proposalId, email) => `${API_HOST}/analytics/viewer/${proposalId}/${encodeURIComponent(email)}`,

  // DocuSign - download signed PDF (GET) with query params
  DOCUSIGN_DOWNLOAD_SIGNED: (envelopeId, store = true) => `${API_HOST}/docusign/download-signed?envelope_id=${encodeURIComponent(envelopeId)}&store=${store ? 'true' : 'false'}`,
  // Accept & Sign callbacks
  MARK_SIGNED: `${API_HOST}/accept-and-sign/mark-signed`,
  
  // Company Settings
  COMPANY_SETTINGS: `${API_BASE_URL}/company/settings`,
  COMPANY_SETTINGS_POST: `${API_HOST}/company-settings/multipart`,
  COMPANY_SETTINGS_GET: `${API_HOST}/company-settings`,
  COMPANY_SETTINGS_SDVOSB_LOGO_GET: `${API_HOST}/company-settings/sdvosb-logo`,
  COMPANY_SETTINGS_SDVOSB_LOGO_POST: `${API_HOST}/company-settings/sdvosb-logo`,
  COMPANY_SETTINGS_EULA: `${API_HOST}/company-settings/eula`,
  COMPANY_LOGO: `${API_BASE_URL}/company/logo`,
  
  // System
  SYSTEM_LOGS: `${API_BASE_URL}/system/logs`,
  // Root logs endpoint
  LOGS: `${API_HOST}/logs`,
  PIN_DEBUG: `${API_BASE_URL}/system/pin-debug`,
  // Employee UI - PIN dashboard debug logs (root endpoint)
  LOGS_DEBUG_PIN_DASHBOARD: (page = 1, limit = 50) => {
    const safePage = Math.max(1, Number(page) || 1);
    const safeLimit = Math.min(100, Math.max(1, Number(limit) || 50));
    const qs = new URLSearchParams({ page: String(safePage), limit: String(safeLimit) });
    return `${API_HOST}/logs/debug/pin-dashboard?${qs.toString()}`;
  },
  
  // Settings
  USER_SETTINGS: `${API_BASE_URL}/settings`,
  // Email settings lives at root
  EMAIL_SETTINGS: `${API_HOST}/email-settings`,
  // Security settings lives at root
  SECURITY_SETTINGS: `${API_HOST}/security-settings`,
};

// Helper function to make API calls
export const apiCall = async (endpoint, options = {}) => {

  const url = typeof endpoint === 'function' ? endpoint() : endpoint;
  
  const defaultOptions = {
    headers: {
      'Content-Type': 'application/json',
      'Accept': 'application/json',
    },
  };

  // Add authentication token if available (sessionStorage only)
  const token = sessionStorage.getItem('authToken');
  const scheme = sessionStorage.getItem('authScheme') || 'Bearer';
  const authScheme = (scheme || 'Bearer').toLowerCase() === 'bearer' ? 'Bearer' : scheme;
  if (token) {
    defaultOptions.headers.Authorization = `${authScheme} ${token}`;
  } else {
    // Log warning if no token for protected endpoints (but don't block public endpoints)
    // Check the actual URL string for public endpoints
    const urlString = typeof url === 'string' ? url : String(url);
    const isProtectedEndpoint = !urlString.includes('/proposals/access') && 
                                 !urlString.includes('/client-view') &&
                                 !urlString.includes('/check-email') &&
                                 !urlString.includes('/analytics/section') &&
                                 !urlString.includes('/analytics/session') &&
                                 !urlString.includes('/analytics/proposals');
    if (isProtectedEndpoint) {
      console.warn('API call to protected endpoint without auth token:', url);
    }
  }

  const isFormData = typeof FormData !== 'undefined' && options?.body instanceof FormData;

  const mergedHeaders = {
    ...defaultOptions.headers,
    ...options.headers,
  };

  if (isFormData) {
    // Let the browser set the correct multipart/form-data boundary
    delete mergedHeaders['Content-Type'];
  }

  const config = {
    ...defaultOptions,
    ...options,
    headers: mergedHeaders,
  };

  const isGet = (config.method || 'GET').toUpperCase() === 'GET';

  const fetchWithRetry = async () => {
    const maxAttempts = 3;
    let lastErr;
    for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
      try {
        const resp = await fetch(url, config);
        return resp;
      } catch (e) {
        lastErr = e;
        // exponential backoff: 200ms, 500ms
        const delay = attempt === 1 ? 200 : 500;
        await new Promise(r => setTimeout(r, delay));
      }
    }
    throw lastErr;
  };

  try {
    // Debug logging (only log errors or when explicitly needed)
    // Uncomment the lines below for debugging:
    // console.log('Making API call to:', url);
    // console.log('Request config:', config);
    // console.log('Auth token present:', !!token);
    
    const response = await fetchWithRetry();
    
    // Debug response (only log on errors)
    // Uncomment for debugging:
    // console.log('Response status:', response.status);
    
    if (!response.ok) {
      let errorMessage = `HTTP error! status: ${response.status}`;
      
      // Try to get response body and extract error detail
      try {
        const contentType = response.headers.get('content-type') || '';
        let errorBody;
        
        if (contentType.includes('application/json')) {
          errorBody = await response.json();
          // FastAPI returns errors in {detail: "message"} format
          if (errorBody && errorBody.detail) {
            errorMessage = errorBody.detail;
          } else if (errorBody && typeof errorBody === 'string') {
            errorMessage = errorBody;
          }
        } else {
          errorBody = await response.text();
          // Try to parse as JSON if it looks like JSON
          try {
            const parsed = JSON.parse(errorBody);
            if (parsed && parsed.detail) {
              errorMessage = parsed.detail;
            }
          } catch {
            // Not JSON, use text as fallback
            if (errorBody && errorBody.trim()) {
              errorMessage = errorBody.trim();
            }
          }
        }
        
        console.log('Error response body:', errorBody);
      } catch (e) {
        console.log('Could not read error response body:', e);
        // Fall back to status code based messages
        switch (response.status) {
          case 404:
            errorMessage = `API endpoint not found (404). Please check if the backend server is running and the API endpoint is correct. URL: ${url}`;
            break;
          case 401:
            errorMessage = 'Unauthorized (401). Please check your credentials.';
            break;
          case 403:
            errorMessage = 'Forbidden (403). You do not have permission to access this resource.';
            break;
          case 422:
            errorMessage = 'Validation error (422). Please check your input data.';
            break;
          case 500:
            errorMessage = 'Internal server error (500). Please try again later.';
            break;
          default:
            errorMessage = `HTTP error! status: ${response.status}. URL: ${url}`;
        }
      }
      
      throw new Error(errorMessage);
    }
    
    // Return format based on explicit responseType or content-type
    if (options.responseType === 'blob') {
      const blob = await response.blob();
      return blob;
    }
    if (options.responseType === 'text') {
      const txt = await response.text();
      return txt;
    }
    const contentType = response.headers.get('content-type') || '';
    if (contentType.includes('application/json')) {
      const json = await response.json();
      return json;
    }
    if (contentType.startsWith('image/')) {
      const blob = await response.blob();
      return blob;
    }
    const text = await response.text();
    return text;
  } catch (error) {
    console.error('API call failed:', error);
    const message = (error && error.message) || '';
    const isNetworkError =
      error?.name === 'TypeError' ||
      message.includes('Failed to fetch') ||
      message.includes('NetworkError') ||
      message.includes('Load failed');
    if (isNetworkError) {
      throw new Error('Network/CORS error: Request could not reach the server. Check your internet, backend availability, and CORS configuration.');
    }
    throw error;
  }
};

// HEAD helper with auth; returns the raw Response
// (Removed) HEAD helper no longer required

// Helper function to build full URLs for storage paths
export const buildStorageUrl = (path) => {
  if (!path) return '';
  if (path.startsWith('http://') || path.startsWith('https://')) return path;
  if (path.startsWith('data:')) return path;
  if (path.startsWith('/')) return `${API_HOST}${path}`;
  return `${API_HOST}/${path}`;
};

// Convenience helper specific to products: check if a tech sheet (PDF) exists
// (Removed) productHasTechSheet; rely on technical_sheet_url/b64 presence

export default API_BASE_URL;
export { API_HOST };
