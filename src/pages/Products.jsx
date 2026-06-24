import React, { useEffect, useRef, useState } from 'react';
import ReactQuill from 'react-quill';
import 'react-quill/dist/quill.snow.css';
import { useLocation, useNavigate } from 'react-router-dom';
import { Search as SearchIcon, FileText, Edit, Trash2, Plus, Upload, Loader2, X, ArrowUpDown, Eye } from 'lucide-react';
import { apiCall, API_ENDPOINTS, buildStorageUrl } from '../config/api';
import { openPdfSmart } from '../utils/pdf';

const Products = () => {
  // Inline placeholder to avoid network requests
  const PLACEHOLDER_IMG = 'data:image/svg+xml;utf8,\
%3Csvg xmlns=%22http://www.w3.org/2000/svg%22 width=%22400%22 height=%22300%22 viewBox=%220 0 400 300%22%3E%3Crect width=%22400%22 height=%22300%22 fill=%22%23f3f4f6%22/%3E%3Ctext x=%2250%25%22 y=%2250%25%22 dominant-baseline=%22middle%22 text-anchor=%22middle%22 fill=%22%239ca3af%22 font-family=%22Arial, sans-serif%22 font-size=%2220%22%3EProduct%3C/text%3E%3C/svg%3E';
  const stripHtmlQuick = (html) => String(html || '').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
  const [searchTerm, setSearchTerm] = useState('');
  const [sortBy, setSortBy] = useState('name'); // 'name', 'category', 'price'
  const [sortOrder, setSortOrder] = useState('asc'); // 'asc', 'desc'
  const location = useLocation();
  const navigate = useNavigate();

  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [successMessage, setSuccessMessage] = useState('');
  const [editingId, setEditingId] = useState(null);
  const [showForm, setShowForm] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [operationType, setOperationType] = useState(null); // 'create' or 'update'
  const [deleteDialog, setDeleteDialog] = useState({ show: false, product: null });
  const [deleting, setDeleting] = useState(false);
  const [viewDialog, setViewDialog] = useState({ show: false, product: null });
  const [formValues, setFormValues] = useState({
    name: '',
    category: '',
    description: '',
    base_price: ''
  });
  const [currentProductData, setCurrentProductData] = useState(null);
  const [removeImage, setRemoveImage] = useState(false);
  const [removeTech, setRemoveTech] = useState(false);
  const [validationErrors, setValidationErrors] = useState({
    name: '',
    category: '',
    description: '',
    base_price: '',
    technical_sheet: '',
    product_image: ''
  });
  const formSectionRef = useRef(null);
  const nameInputRef = useRef(null);

  // Validation functions
  const validateName = (value) => {
    if (!value || !String(value).trim()) {
      return 'Product name is required';
    }
    return '';
  };

  const validateCategory = (value) => {
    if (!value || !String(value).trim()) {
      return 'Category is required';
    }
    return '';
  };

  const validateDescription = (value) => {
    if (!value || !String(value).trim()) {
      return 'Description is required';
    }
    return '';
  };

  const validateBasePrice = (value) => {
    if (!value || !String(value).trim()) {
      return 'Base price is required';
    }
    const numValue = parseFloat(String(value).replace(/,/g, ''));
    if (isNaN(numValue)) {
      return 'Base price must be a valid number';
    }
    if (numValue < 0) {
      return 'Base price cannot be negative';
    }
    return '';
  };

  const validateForm = () => {
    const errors = {
      name: validateName(formValues.name),
      category: validateCategory(formValues.category),
      description: validateDescription(formValues.description),
      base_price: validateBasePrice(formValues.base_price)
    };
    setValidationErrors(errors);
    return !Object.values(errors).some(error => error);
  };

  // Real-time field validation
  const handleFieldBlur = React.useCallback((field, validator) => {
    const error = validator(formValues[field]);
    setValidationErrors(prev => ({
      ...prev,
      [field]: error
    }));
  }, [formValues]);

  // Rich text editor config (consistent with settings/editor usage)
  const quillModules = {
    toolbar: [
      [{ header: [1, 2, 3, false] }],
      ['bold', 'italic', 'underline', 'strike'],
      [{ list: 'ordered' }, { list: 'bullet' }],
      [{ indent: '-1' }, { indent: '+1' }],
      ['link'],
      ['clean']
    ],
  };
  const quillFormats = [
    'header', 'bold', 'italic', 'underline', 'strike',
    'list', 'bullet', 'indent', 'link'
  ];

  const PRODUCTS_CACHE_KEY = 'productsCacheV1';
  const PRODUCTS_CACHE_TTL_MS = 2 * 60 * 1000; // 2 minutes

  // Debounce guard to avoid duplicate GETs
  const loadGuardRef = useRef(false);
  const loadProducts = async (opts = { silent: false }) => {
    if (loadGuardRef.current && opts.silent) return; // skip overlapping silent refresh
    loadGuardRef.current = true;
    if (!opts.silent) setLoading(true);
    setError('');
    try {
      const data = await apiCall(API_ENDPOINTS.PRODUCTS, { method: 'GET' });
      const list = Array.isArray(data) ? data : (data?.items || data?.results || data?.data || data?.products || []);
      // Map to only needed fields to reduce memory/paint
      const mapped = list.map((p, idx) => ({
        id: p.product_id || p.id || idx,
        name: p.name || '',
        category: p.category || '',
        description: stripHtmlQuick(p.description || ''),
        base_price: p.base_price || p.price || undefined,
        product_image_b64: p.product_image_b64,
        product_image_url: buildStorageUrl(p.product_image_url || p.image),
        technical_sheet_b64: p.technical_sheet_b64,
        technical_sheet_url: buildStorageUrl(p.technical_sheet_url),
      }));
      setProducts(mapped);
      // Cache
      try {
        sessionStorage.setItem(PRODUCTS_CACHE_KEY, JSON.stringify({ ts: Date.now(), items: mapped }));
      } catch {}
    } catch (err) {
      setError('Failed to load products.');
    } finally {
      if (!opts.silent) setLoading(false);
      // release guard after a tick to collapse bursts
      setTimeout(() => { loadGuardRef.current = false; }, 50);
    }
  };

  useEffect(() => {
    // Try cache first for instant paint
    try {
      const cachedRaw = sessionStorage.getItem(PRODUCTS_CACHE_KEY);
      if (cachedRaw) {
        const cached = JSON.parse(cachedRaw);
        if (cached && Array.isArray(cached.items) && (Date.now() - (cached.ts || 0)) < PRODUCTS_CACHE_TTL_MS) {
          setProducts(cached.items);
          // Refresh in background silently
          loadProducts({ silent: true });
          return;
        }
      }
    } catch {}
    loadProducts();
  }, []);

  // Open form when ?add=1 is present in the URL
  useEffect(() => {
    const params = new URLSearchParams(location.search);
    const shouldAdd = params.get('add') === '1';
    if (shouldAdd) {
      setShowForm(true);
      requestAnimationFrame(() => {
        formSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        setTimeout(() => nameInputRef.current?.focus(), 250);
      });
      // Clean param so refresh doesn’t keep forcing open unless user clicks again
      params.delete('add');
      navigate({ pathname: location.pathname, search: params.toString() }, { replace: true });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [location.search]);

  // Listen for primary header action: open form or submit if already open
  useEffect(() => {
    const onPrimary = async () => {
      if (!showForm) {
        setShowForm(true);
        try { window.dispatchEvent(new CustomEvent('products:form-visibility', { detail: true })); } catch {}
        requestAnimationFrame(() => {
          formSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
          setTimeout(() => nameInputRef.current?.focus(), 250);
        });
        return;
      }
      // If form visible, trigger submit programmatically
      const formEl = formSectionRef.current?.querySelector('form');
      if (formEl && !submitting) {
        try {
          setSubmitting(true);
          formEl.requestSubmit ? formEl.requestSubmit() : formEl.dispatchEvent(new Event('submit', { cancelable: true, bubbles: true }));
        } finally {
          setTimeout(() => setSubmitting(false), 50);
        }
      }
    };
    window.addEventListener('products:primary', onPrimary);
    return () => window.removeEventListener('products:primary', onPrimary);
  }, [showForm, submitting]);

  // Track if at least one product card has finished preloading its image
  const [firstCardReady, setFirstCardReady] = useState(false);

  // Memoized callbacks to prevent unnecessary re-renders
  const handleCardReady = React.useCallback(() => {
    setFirstCardReady(true);
  }, []);

  const handleEditProduct = React.useCallback(async (product) => {
    try {
      const data = await apiCall(API_ENDPOINTS.PRODUCT_BY_ID(product.product_id || product.id), { 
        method: 'GET'
      });
      const p = data || {};
      setCurrentProductData({
        ...p,
        product_image_url: buildStorageUrl(p.product_image_url || p.image),
        technical_sheet_url: buildStorageUrl(p.technical_sheet_url),
      });
      // Ensure form is visible before populating values
      setShowForm(true);
      try { window.dispatchEvent(new CustomEvent('products:form-visibility', { detail: true })); } catch {}
      setFormValues({
        name: p.name || '',
        category: p.category || '',
        description: p.description || '',
        base_price: p.base_price || ''
      });
      setValidationErrors({ name: '', category: '', description: '', base_price: '', technical_sheet: '', product_image: '' });
      setEditingId(p.product_id || product.product_id || product.id);
      requestAnimationFrame(() => {
        formSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        setTimeout(() => nameInputRef.current?.focus(), 300);
      });
    } catch (err) {
      console.error('Failed to load product for editing:', err);
      setError('Failed to load product for editing. Please try again.');
    }
  }, []);

  const handleDeleteProduct = React.useCallback((product) => {
    setDeleteDialog({ show: true, product });
  }, []);

  const handleViewProduct = React.useCallback(async (product) => {
    try {
      // Fetch full product details
      const data = await apiCall(API_ENDPOINTS.PRODUCT_BY_ID(product.product_id || product.id), { 
        method: 'GET'
      });
      const p = data || {};
      setViewDialog({ 
        show: true, 
        product: {
          ...p,
          product_image_url: buildStorageUrl(p.product_image_url || p.image),
          technical_sheet_url: buildStorageUrl(p.technical_sheet_url),
        }
      });
    } catch (err) {
      console.error('Failed to load product for viewing:', err);
      setError('Failed to load product details. Please try again.');
    }
  }, []);

  const handleOpenTech = React.useCallback(async (product) => {
    const raw = product.technical_sheet_url || (product.technical_sheet_b64 ? `data:application/pdf;base64,${product.technical_sheet_b64}` : '');
    try {
      if (raw) return openPdfSmart(raw);
    } catch {}
  }, []);

  // Memoized form input handlers to prevent re-renders
  const handleNameChange = React.useCallback((e) => {
    setFormValues(v => ({ ...v, name: e.target.value }));
  }, []);

  const handleCategoryChange = React.useCallback((e) => {
    setFormValues(v => ({ ...v, category: e.target.value }));
  }, []);

  const handleDescriptionChange = React.useCallback((val) => {
    setFormValues(v => ({ ...v, description: val }));
  }, []);

  const handleDescriptionBlur = React.useCallback(() => {
    const error = validateDescription(formValues.description);
    setValidationErrors(prev => ({
      ...prev,
      description: error
    }));
  }, [formValues.description]);

  const handleBasePriceChange = React.useCallback((e) => {
    const val = e.target.value;
    const cleaned = val
      .replace(/[^0-9.]/g, '')
      .replace(/(\..*)\./g, '$1');
    setFormValues(v => ({ ...v, base_price: cleaned }));
  }, []);

  const handleSearchChange = React.useCallback((e) => {
    setSearchTerm(e.target.value);
  }, []);


  // Product card that preloads image before showing the card
  const ProductCard = React.memo(({ product, onEdit, onDelete, onView, onOpenTech, onReady }) => {
    const [ready, setReady] = useState(false);
    const [imgSrc, setImgSrc] = useState('');
    const [hasTech, setHasTech] = useState(() => !!(product.technical_sheet_b64 || product.technical_sheet_url));

    useEffect(() => {
      let fired = false;
      const preload = async () => {
        const inline = product.product_image_b64
          ? `data:image/*;base64,${product.product_image_b64}`
          : (product.product_image_url || '');
        if (inline) {
          setImgSrc(inline);
        }
        setReady(true);
        if (!fired) { fired = true; onReady && onReady(); }
      };
      preload();
    }, [product.product_id, product.id, onReady]);

    if (!ready) return null;

    return (
      <div className="product-card product-card-appear">
        <div className="product-image-container">
          <img
            src={imgSrc || PLACEHOLDER_IMG}
            alt={product.name}
            className="product-image"
            loading="lazy"
            decoding="async"
            fetchpriority="low"
            onError={(e)=>{ if (e.currentTarget.src !== PLACEHOLDER_IMG) { e.currentTarget.onerror = null; e.currentTarget.src = PLACEHOLDER_IMG; } }}
          />
          <div className="product-actions">
            <button className="product-action-btn" onClick={onView} title="View Product">
              <Eye size={16} />
            </button>
            <button className="product-action-btn" onClick={onEdit} title="Edit Product">
              <Edit size={16} />
            </button>
            <button className="product-action-btn delete" onClick={onDelete} title="Delete Product">
              <Trash2 size={16} />
            </button>
          </div>
        </div>
        <div className="product-content">
          <div className="product-header">
            <h3 className="product-name">{product.name}</h3>
            <span className="product-category">{product.category}</span>
          </div>
          <div className="product-price">{product.base_price ? `$${Number(product.base_price).toLocaleString()}` : ''}</div>
          <p className="product-description">{product.description}</p>
          {hasTech && (
            <button type="button" className="product-link" onClick={onOpenTech}>
              <FileText size={14} />
              Technical Sheet
            </button>
          )}
        </div>
      </div>
    );
  });

  // unified pdf opener imported

  // Memoized filtered and sorted products
  const filteredProducts = React.useMemo(() => {
    if (!products || products.length === 0) return [];
    
    // First filter by search term
    let filtered = products;
    if (String(searchTerm).trim()) {
    const term = searchTerm.toLowerCase();
      filtered = products.filter(product =>
      (product.name || '').toLowerCase().includes(term) ||
      (product.category || '').toLowerCase().includes(term) ||
      (product.description || '').toLowerCase().includes(term)
    );
    }
    
    // Then sort
    const sorted = [...filtered].sort((a, b) => {
      let aVal, bVal;
      
      switch (sortBy) {
        case 'name':
          aVal = (a.name || '').toLowerCase();
          bVal = (b.name || '').toLowerCase();
          break;
        case 'category':
          aVal = (a.category || '').toLowerCase();
          bVal = (b.category || '').toLowerCase();
          break;
        case 'price':
          aVal = Number(a.base_price) || 0;
          bVal = Number(b.base_price) || 0;
          break;
        default:
          aVal = (a.name || '').toLowerCase();
          bVal = (b.name || '').toLowerCase();
      }
      
      if (sortBy === 'price') {
        return sortOrder === 'asc' ? aVal - bVal : bVal - aVal;
      } else {
        if (aVal < bVal) return sortOrder === 'asc' ? -1 : 1;
        if (aVal > bVal) return sortOrder === 'asc' ? 1 : -1;
        return 0;
      }
    });
    
    return sorted;
  }, [products, searchTerm, sortBy, sortOrder]);

  // Precompute product cards list; avoid calling hooks inside conditional JSX branches
  const productCards = React.useMemo(() => (
    filteredProducts.map((product, idx) => (
      <ProductCard
        key={product.product_id || product.id || idx}
        product={product}
        onReady={handleCardReady}
        onView={() => handleViewProduct(product)}
        onEdit={() => handleEditProduct(product)}
        onDelete={() => handleDeleteProduct(product)}
        onOpenTech={() => handleOpenTech(product)}
      />
    ))
  ), [filteredProducts, handleCardReady, handleViewProduct, handleEditProduct, handleDeleteProduct, handleOpenTech]);

  // Handle Escape key for delete dialog
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'Escape' && deleteDialog.show && !deleting) {
        setDeleteDialog({ show: false, product: null });
        setDeleting(false);
      }
    };
    
    if (deleteDialog.show) {
      document.addEventListener('keydown', handleKeyDown);
      return () => document.removeEventListener('keydown', handleKeyDown);
    }
  }, [deleteDialog.show, deleting]);

  // Custom Delete Confirmation Dialog
  const DeleteConfirmationDialog = () => {
    if (!deleteDialog.show || !deleteDialog.product) return null;

    const handleDelete = async () => {
      if (deleting) return; // Prevent double submission
      
      setDeleting(true);
      
      try {
        const productName = deleteDialog.product.name || 'Product';
        await apiCall(API_ENDPOINTS.DELETE_PRODUCT(deleteDialog.product.product_id || deleteDialog.product.id), { method: 'DELETE' });
        // Close dialog first
        setDeleteDialog({ show: false, product: null });
        setDeleting(false);
        
        // Show success message
        setSuccessMessage(`"${productName}" has been deleted successfully.`);
        setError(''); // Clear any previous errors
        
        // Auto-hide success message after 3 seconds
        setTimeout(() => {
          setSuccessMessage('');
        }, 3000);
        
        // Add small delay to ensure dialog closes completely before refreshing
        setTimeout(async () => {
          await loadProducts();
        }, 100);
      } catch (err) {
        console.error('Failed to delete product:', err);
        setError('Failed to delete product. Please try again.');
        setSuccessMessage(''); // Clear success message on error
        setDeleteDialog({ show: false, product: null });
        setDeleting(false);
      }
    };

    const handleClose = () => {
      if (deleting) return; // Prevent closing during deletion
      setDeleteDialog({ show: false, product: null });
      setDeleting(false);
    };

    const handleBackdropClick = (e) => {
      if (e.target === e.currentTarget && !deleting) {
        handleClose();
      }
    };

    return (
      <div 
        onClick={handleBackdropClick}
        style={{
          position: 'fixed',
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          backgroundColor: 'rgba(0, 0, 0, 0.5)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          zIndex: 1000,
          padding: '20px'
        }}
      >
        <div style={{
          backgroundColor: 'white',
          borderRadius: '12px',
          padding: '24px',
          maxWidth: '400px',
          width: '100%',
          boxShadow: '0 20px 25px -5px rgba(0, 0, 0, 0.1), 0 10px 10px -5px rgba(0, 0, 0, 0.04)'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', marginBottom: '16px' }}>
            <div style={{
              width: '40px',
              height: '40px',
              borderRadius: '50%',
              backgroundColor: '#fef2f2',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              marginRight: '12px'
            }}>
              <Trash2 size={20} style={{ color: '#ef4444' }} />
            </div>
            <h3 style={{ margin: 0, fontSize: '18px', fontWeight: '600', color: '#111827' }}>
              Delete Product
            </h3>
          </div>
          
          <p style={{ 
            margin: '0 0 20px 0', 
            color: '#6b7280', 
            lineHeight: '1.5',
            fontSize: '14px'
          }}>
            Are you sure you want to delete <strong>"{deleteDialog.product.name}"</strong>? This action cannot be undone.
          </p>
          
          <div style={{ display: 'flex', gap: '12px', justifyContent: 'flex-end' }}>
            <button
              onClick={handleClose}
              disabled={deleting}
              style={{
                padding: '8px 16px',
                backgroundColor: deleting ? '#f3f4f6' : '#f3f4f6',
                color: deleting ? '#9ca3af' : '#374151',
                border: 'none',
                borderRadius: '6px',
                cursor: deleting ? 'not-allowed' : 'pointer',
                fontSize: '14px',
                fontWeight: '500',
                transition: 'background-color 0.2s',
                opacity: deleting ? 0.6 : 1,
                whiteSpace: 'nowrap',
                lineHeight: '1.5'
              }}
              onMouseOver={(e) => !deleting && (e.currentTarget.style.backgroundColor = '#e5e7eb')}
              onMouseOut={(e) => !deleting && (e.currentTarget.style.backgroundColor = '#f3f4f6')}
            >
              Cancel
            </button>
            <button
              onClick={handleDelete}
              disabled={deleting}
              style={{
                padding: '8px 16px',
                backgroundColor: deleting ? '#9ca3af' : '#ef4444',
                color: 'white',
                border: 'none',
                borderRadius: '6px',
                cursor: deleting ? 'not-allowed' : 'pointer',
                fontSize: '14px',
                fontWeight: '500',
                transition: 'background-color 0.2s',
                display: deleting ? 'flex' : 'inline-block',
                alignItems: 'center',
                gap: deleting ? 8 : 0,
                opacity: deleting ? 0.7 : 1,
                whiteSpace: 'nowrap',
                lineHeight: '1.5'
              }}
              onMouseOver={(e) => !deleting && (e.currentTarget.style.backgroundColor = '#dc2626')}
              onMouseOut={(e) => !deleting && (e.currentTarget.style.backgroundColor = '#ef4444')}
            >
              {deleting ? (
                <>
                  <Loader2 size={16} className="animate-spin" />
                  Deleting...
                </>
              ) : (
                'Delete Product'
              )}
            </button>
          </div>
        </div>
      </div>
    );
  };

  // Product View Dialog
  const ProductViewDialog = () => {
    if (!viewDialog.show || !viewDialog.product) return null;

    const product = viewDialog.product;
    const handleClose = () => {
      setViewDialog({ show: false, product: null });
    };

    const handleBackdropClick = (e) => {
      if (e.target === e.currentTarget) {
        handleClose();
      }
    };

    return (
      <div 
        onClick={handleBackdropClick}
        style={{
          position: 'fixed',
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          backgroundColor: 'rgba(0, 0, 0, 0.5)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          zIndex: 1000,
          padding: '20px'
        }}
      >
        <div style={{
          backgroundColor: 'white',
          borderRadius: '12px',
          padding: '24px',
          maxWidth: '800px',
          width: '100%',
          maxHeight: '90vh',
          overflowY: 'auto',
          boxShadow: '0 20px 25px -5px rgba(0, 0, 0, 0.1), 0 10px 10px -5px rgba(0, 0, 0, 0.04)'
        }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '24px' }}>
            <h2 style={{ margin: 0, fontSize: '24px', fontWeight: '700', color: '#111827' }}>Product Details</h2>
            <button
              onClick={handleClose}
              style={{
                background: 'transparent',
                border: 'none',
                cursor: 'pointer',
                padding: '8px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: '#6b7280',
                borderRadius: '6px',
                transition: 'background-color 0.2s'
              }}
              onMouseOver={(e) => e.currentTarget.style.backgroundColor = '#f3f4f6'}
              onMouseOut={(e) => e.currentTarget.style.backgroundColor = 'transparent'}
              aria-label="Close"
            >
              <X size={20} />
            </button>
          </div>

          <div className="product-view-grid" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '24px', marginBottom: '24px' }}>
            {/* Product Image */}
            <div>
              <label style={{ display: 'block', fontSize: '14px', fontWeight: '600', color: '#374151', marginBottom: '8px' }}>Product Image</label>
              {product.product_image_url || product.product_image_b64 ? (
                <img
                  src={product.product_image_b64 ? `data:image/*;base64,${product.product_image_b64}` : product.product_image_url}
                  alt={product.name}
                  style={{
                    width: '100%',
                    maxHeight: '300px',
                    objectFit: 'contain',
                    borderRadius: '8px',
                    border: '1px solid #e5e7eb',
                    backgroundColor: '#f9fafb'
                  }}
                />
              ) : (
                <div style={{
                  width: '100%',
                  height: '200px',
                  backgroundColor: '#f3f4f6',
                  borderRadius: '8px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  color: '#9ca3af',
                  fontSize: '14px'
                }}>
                  No image available
                </div>
              )}
            </div>

            {/* Product Details */}
            <div>
              <div style={{ marginBottom: '16px' }}>
                <label style={{ display: 'block', fontSize: '14px', fontWeight: '600', color: '#374151', marginBottom: '4px' }}>Name</label>
                <div style={{ fontSize: '16px', color: '#111827', fontWeight: '500' }}>{product.name || 'N/A'}</div>
              </div>

              <div style={{ marginBottom: '16px' }}>
                <label style={{ display: 'block', fontSize: '14px', fontWeight: '600', color: '#374151', marginBottom: '4px' }}>Category</label>
                <div style={{ fontSize: '16px', color: '#111827' }}>{product.category || 'N/A'}</div>
              </div>

              <div style={{ marginBottom: '16px' }}>
                <label style={{ display: 'block', fontSize: '14px', fontWeight: '600', color: '#374151', marginBottom: '4px' }}>Base Price</label>
                <div style={{ fontSize: '16px', color: '#111827', fontWeight: '500' }}>
                  {product.base_price ? `$${Number(product.base_price).toLocaleString()}` : 'N/A'}
                </div>
              </div>

              {product.technical_sheet_url || product.technical_sheet_b64 ? (
                <div style={{ marginBottom: '16px' }}>
                  <label style={{ display: 'block', fontSize: '14px', fontWeight: '600', color: '#374151', marginBottom: '8px' }}>Technical Sheet</label>
                  <button
                    type="button"
                    onClick={() => {
                      const url = product.technical_sheet_b64 
                        ? `data:application/pdf;base64,${product.technical_sheet_b64}` 
                        : product.technical_sheet_url;
                      openPdfSmart(url);
                    }}
                    style={{
                      padding: '8px 16px',
                      background: '#2563eb',
                      color: 'white',
                      border: 'none',
                      borderRadius: '6px',
                      cursor: 'pointer',
                      fontSize: '14px',
                      fontWeight: '500',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '8px',
                      transition: 'background-color 0.2s',
                      whiteSpace: 'nowrap'
                    }}
                    onMouseOver={(e) => e.currentTarget.style.background = '#1e40af'}
                    onMouseOut={(e) => e.currentTarget.style.background = '#2563eb'}
                  >
                    <FileText size={16} />
                    View Technical Sheet
                  </button>
                </div>
              ) : null}
            </div>
          </div>

          {/* Description */}
          {product.description && (
            <div style={{ marginBottom: '24px' }}>
              <label style={{ display: 'block', fontSize: '14px', fontWeight: '600', color: '#374151', marginBottom: '8px' }}>Description</label>
              <div 
                style={{
                  padding: '16px',
                  backgroundColor: '#f9fafb',
                  borderRadius: '8px',
                  border: '1px solid #e5e7eb',
                  fontSize: '14px',
                  color: '#374151',
                  lineHeight: '1.6',
                  minHeight: '100px'
                }}
                dangerouslySetInnerHTML={{ __html: product.description || 'No description available' }}
              />
            </div>
          )}

          {/* Action Buttons */}
          <div style={{ display: 'flex', gap: '12px', justifyContent: 'flex-end', paddingTop: '16px', borderTop: '1px solid #e5e7eb' }}>
            <button
              onClick={() => {
                handleClose();
                handleEditProduct(product);
              }}
              style={{
                padding: '10px 20px',
                background: '#2563eb',
                color: 'white',
                border: 'none',
                borderRadius: '6px',
                cursor: 'pointer',
                fontSize: '14px',
                fontWeight: '500',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '8px',
                transition: 'background-color 0.2s'
              }}
              onMouseOver={(e) => e.currentTarget.style.background = '#1e40af'}
              onMouseOut={(e) => e.currentTarget.style.background = '#2563eb'}
            >
              <Edit size={16} />
              Edit Product
            </button>
            <button
              onClick={handleClose}
              style={{
                padding: '10px 20px',
                background: '#f3f4f6',
                color: '#374151',
                border: 'none',
                borderRadius: '6px',
                cursor: 'pointer',
                fontSize: '14px',
                fontWeight: '500',
                transition: 'background-color 0.2s'
              }}
              onMouseOver={(e) => e.currentTarget.style.background = '#e5e7eb'}
              onMouseOut={(e) => e.currentTarget.style.background = '#f3f4f6'}
            >
              Close
            </button>
          </div>
        </div>
      </div>
    );
  };

  return (
    <>
      {/* Product View Dialog */}
      <ProductViewDialog />
      
      {/* Custom Delete Confirmation Dialog */}
      <DeleteConfirmationDialog />
      
      {/* Search Bar and Sort Controls - Hide when form is visible */}
      {!showForm && (
      <div className="products-controls-container" style={{ display: 'flex', gap: 12, marginBottom: 20, flexWrap: 'wrap', alignItems: 'flex-start' }}>
        <div className="products-search" style={{ flex: '1 1 300px', minWidth: '250px', marginBottom: 0 }}>
          <div className="search-container" style={{ position: 'relative' }}>
          <SearchIcon size={20} className="search-icon" />
            <input
              type="text"
              placeholder="Search products by name, model, or category..."
              value={searchTerm}
              onChange={handleSearchChange}
              className="search-input"
                style={{ paddingRight: searchTerm ? '40px' : undefined }}
              />
              {searchTerm && (
                <button
                  type="button"
                  onClick={() => setSearchTerm('')}
                  style={{
                    position: 'absolute',
                    right: '12px',
                    top: '50%',
                    transform: 'translateY(-50%)',
                    background: 'transparent',
                    border: 'none',
                    cursor: 'pointer',
                    padding: '4px',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    color: '#6b7280',
                    transition: 'color 0.2s'
                  }}
                  onMouseOver={(e) => e.currentTarget.style.color = '#374151'}
                  onMouseOut={(e) => e.currentTarget.style.color = '#6b7280'}
                  aria-label="Clear search"
                >
                  <X size={18} />
                </button>
              )}
        </div>
      </div>
        
        {/* Sort Controls */}
        <div className="products-sort-controls" style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <ArrowUpDown size={16} style={{ color: '#6b7280' }} />
            <label style={{ fontSize: '14px', color: '#6b7280', fontWeight: '500' }}>Sort by:</label>
          </div>
          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value)}
            style={{
              padding: '12px 12px',
              border: '1px solid #e2e8f0',
              borderRadius: '8px',
              fontSize: '14px',
              color: '#374151',
              backgroundColor: 'white',
              cursor: 'pointer',
              outline: 'none',
              minWidth: '120px',
              height: '44px',
              boxSizing: 'border-box',
              transition: 'all 0.2s ease'
            }}
            onFocus={(e) => {
              e.target.style.borderColor = '#3182ce';
              e.target.style.boxShadow = '0 0 0 3px rgba(49, 130, 206, 0.1)';
            }}
            onBlur={(e) => {
              e.target.style.borderColor = '#e2e8f0';
              e.target.style.boxShadow = 'none';
            }}
          >
            <option value="name">Name</option>
            <option value="category">Category</option>
            <option value="price">Price</option>
          </select>
          <select
            value={sortOrder}
            onChange={(e) => setSortOrder(e.target.value)}
            style={{
              padding: '12px 12px',
              border: '1px solid #e2e8f0',
              borderRadius: '8px',
              fontSize: '14px',
              color: '#374151',
              backgroundColor: 'white',
              cursor: 'pointer',
              outline: 'none',
              minWidth: '100px',
              height: '44px',
              boxSizing: 'border-box',
              transition: 'all 0.2s ease'
            }}
            onFocus={(e) => {
              e.target.style.borderColor = '#3182ce';
              e.target.style.boxShadow = '0 0 0 3px rgba(49, 130, 206, 0.1)';
            }}
            onBlur={(e) => {
              e.target.style.borderColor = '#e2e8f0';
              e.target.style.boxShadow = 'none';
            }}
          >
            <option value="asc">
              {sortBy === 'price' ? 'Low to High' : 'A to Z'}
            </option>
            <option value="desc">
              {sortBy === 'price' ? 'High to Low' : 'Z to A'}
            </option>
          </select>
        </div>
      </div>
      )}

      {/* Add Product Form */}
      {showForm && (
      <div ref={formSectionRef} className="proposal-section" style={{ marginBottom: 16, position: 'relative' }}>
        <div className="proposal-section-header">
          <h2>{editingId ? 'Edit Product' : 'Add Product'}</h2>
        </div>
        
        {/* Loading Overlay */}
        {submitting && (
          <div style={{
            position: 'absolute',
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            backgroundColor: 'rgba(255, 255, 255, 0.8)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 10,
            borderRadius: '8px'
          }}>
            <div style={{
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              gap: '12px',
              padding: '20px',
              backgroundColor: 'white',
              borderRadius: '8px',
              boxShadow: '0 4px 12px rgba(0, 0, 0, 0.1)'
            }}>
              <Loader2 size={32} className="animate-spin" style={{ color: '#3b82f6' }} />
              <div style={{ fontSize: '14px', fontWeight: '600', color: '#374151' }}>
                {operationType === 'update' ? 'Updating Product...' : 'Creating Product...'}
              </div>
              <div style={{ fontSize: '12px', color: '#6b7280' }}>
                Please wait while we process your request
              </div>
            </div>
          </div>
        )}
        
        {/* Error Display */}
        {error && (
          <div className="error-message" style={{ 
            marginBottom: 16, 
            padding: '12px 16px', 
            backgroundColor: '#fef2f2', 
            border: '1px solid #fecaca', 
            borderRadius: '8px', 
            color: '#dc2626',
            fontSize: '14px',
            fontWeight: '500'
          }}>
            {error}
          </div>
        )}
        <form
          className="proposal-details-grid"
          onSubmit={async (e) => {
            e.preventDefault();
            if (submitting) return; // Prevent double submission
            
            // Validate form before submission
            if (!validateForm()) {
              setError('Please fix the validation errors before submitting.');
              return;
            }
            
            // Check for file validation errors
            if (validationErrors.technical_sheet || validationErrors.product_image) {
              setError('Please fix the validation errors before submitting.');
              return;
            }
            
            setSubmitting(true);
            setError('');
            setOperationType(editingId ? 'update' : 'create');
            
            try {
              const form = e.currentTarget;
              const payload = {
                name: formValues.name,
                category: formValues.category,
                description: formValues.description,
                base_price: formValues.base_price ? parseFloat(formValues.base_price) : undefined,
              };

              // prune undefined keys
              Object.keys(payload).forEach((k) => payload[k] === undefined && delete payload[k]);

              if (editingId) {
                // For editing, use PUT /products/{product_id}
                const formData = new FormData();
                const payloadWithDeletes = { ...payload };
                if (removeImage) payloadWithDeletes.delete_image = true;
                if (removeTech) payloadWithDeletes.delete_tech_sheet = true;
                // JSON payload
                formData.append('data', JSON.stringify(payloadWithDeletes));
                // Also include delete flags as top-level fields (for backends that expect form flags)
                if (removeImage) formData.append('delete_image', 'true');
                if (removeTech) formData.append('delete_tech_sheet', 'true');

                // Files: append only when a real file is chosen
                const imgFile = form.product_image.files[0];
                if (imgFile) formData.append('image_file', imgFile);

                const pdfFile = form.technical_sheet.files[0];
                if (pdfFile) formData.append('tech_sheet_file', pdfFile);

                await apiCall(API_ENDPOINTS.UPDATE_PRODUCT(editingId), {
                  method: 'PUT',
                  body: formData,
                });
                setEditingId(null);
                setCurrentProductData(null);
              } else {
                // For creating new product, use the single endpoint with all data
                const formData = new FormData();
                
                // Add the JSON data as a string
                formData.append('data', JSON.stringify(payload));
                
                // Add image file if selected
                const imgFile = form.product_image.files[0];
                if (imgFile) {
                  formData.append('image_file', imgFile);
                }
                
                // Add tech sheet file if selected
                const pdfFile = form.technical_sheet.files[0];
                if (pdfFile) {
                  formData.append('tech_sheet_file', pdfFile);
                }

                await apiCall(API_ENDPOINTS.ADD_PRODUCT_WITH_FILES, {
                  method: 'POST',
                  body: formData,
                });
              }
              
              // Success - reset form and refresh data
              setFormValues({ name: '', category: '', description: '', base_price: '' });
              setValidationErrors({ name: '', category: '', description: '', base_price: '', technical_sheet: '', product_image: '' });
              form.reset();
              await loadProducts({ silent: true });
              try { window.dispatchEvent(new CustomEvent('products:form-visibility', { detail: false })); } catch {}
              setShowForm(false);
              setRemoveImage(false);
              setRemoveTech(false);
              // Show success message
              setError('');
              setSuccessMessage(editingId ? 'Product updated successfully' : 'Product created successfully');
              setTimeout(() => setSuccessMessage(''), 3000);
              
            } catch (err) {
              console.error('Failed to save product:', err);
              // Show user-friendly error message
              const errorMessage = err?.message || err?.error || String(err || '');
              let friendlyMessage = 'Failed to save product. Please try again.';
              
              // Check for specific error patterns and provide user-friendly messages
              if (errorMessage.includes('400') || errorMessage.includes('Bad Request')) {
                friendlyMessage = 'Invalid data provided. Please check all fields and try again.';
              } else if (errorMessage.includes('413') || errorMessage.includes('too large') || errorMessage.includes('size') || errorMessage.includes('exceed')) {
                friendlyMessage = 'File size is too large. Please upload smaller files (max 5MB for images and PDFs).';
              } else if (errorMessage.includes('415') || errorMessage.includes('Unsupported Media Type') || errorMessage.includes('content type')) {
                // Check if it's about image or PDF
                const lowerError = errorMessage.toLowerCase();
                if (lowerError.includes('image') || lowerError.includes('png') || lowerError.includes('jpg') || lowerError.includes('jpeg')) {
                  friendlyMessage = 'Invalid image file type. Only PNG/JPG files are allowed for product images.';
                } else if (lowerError.includes('pdf')) {
                  friendlyMessage = 'Invalid file type. Only PDF files are allowed for technical sheets.';
                } else {
                  friendlyMessage = 'Invalid file type. Please check the file format requirements.';
                }
              } else if (errorMessage.includes('500') || errorMessage.includes('Internal Server Error')) {
                friendlyMessage = 'Server error occurred. Please try again later.';
              } else if (errorMessage.includes('network') || errorMessage.includes('fetch')) {
                friendlyMessage = 'Network error. Please check your connection and try again.';
              } else if (errorMessage && !errorMessage.match(/^\d+$/)) {
                // If it's not just a number, use the error message if it's user-friendly
                friendlyMessage = errorMessage.length > 100 ? 'Failed to save product. Please try again.' : errorMessage;
              }
              
              setError(friendlyMessage);
              setSuccessMessage(''); // Clear success message on error
            } finally {
              setSubmitting(false);
              setOperationType(null);
            }
          }}
        >
          <div className="proposal-details-left">
            <div className="form-group">
              <label className="form-label">Name</label>
              <input 
                ref={nameInputRef} 
                name="name" 
                className="form-input" 
                placeholder="All-Terrain Crane 50T" 
                required 
                value={formValues.name} 
                onChange={handleNameChange}
                onBlur={() => handleFieldBlur('name', validateName)}
                disabled={submitting}
                style={validationErrors.name ? { borderColor: '#dc2626' } : {}}
              />
              {validationErrors.name && (
                <div style={{ color: '#dc2626', fontSize: '13px', marginTop: '4px' }}>
                  {validationErrors.name}
                </div>
              )}
            </div>
          </div>
          <div className="proposal-details-right">
            <div className="form-group">
              <label className="form-label">Category</label>
              <input 
                name="category" 
                className="form-input" 
                placeholder="Crane" 
                required 
                value={formValues.category} 
                onChange={handleCategoryChange}
                onBlur={() => handleFieldBlur('category', validateCategory)}
                disabled={submitting}
                style={validationErrors.category ? { borderColor: '#dc2626' } : {}}
              />
              {validationErrors.category && (
                <div style={{ color: '#dc2626', fontSize: '13px', marginTop: '4px' }}>
                  {validationErrors.category}
                </div>
              )}
            </div>
          </div>
          <div className="proposal-details-left" style={{ gridColumn: '1 / -1' }}>
            <div className="form-group">
              <label className="form-label">Description</label>
              <div 
                className="rich-text-editor product-desc-editor" 
                style={validationErrors.description ? { border: '1px solid #dc2626', borderRadius: '6px' } : {}}
                onBlur={handleDescriptionBlur}
              >
                <ReactQuill
                  value={formValues.description}
                  onChange={handleDescriptionChange}
                  modules={quillModules}
                  formats={quillFormats}
                  theme="snow"
                  placeholder="50T capacity AT crane"
                  readOnly={submitting}
                />
              </div>
              {validationErrors.description && (
                <div style={{ color: '#dc2626', fontSize: '13px', marginTop: '4px' }}>
                  {validationErrors.description}
                </div>
              )}
            </div>
            <div className="form-group">
              <label className="form-label">Base Price</label>
              <div className="currency-input">
                <span className="currency-prefix">$</span>
                <input
                  name="base_price"
                  type="text"
                  inputMode="decimal"
                  className="form-input currency-input-field"
                  placeholder="149,999.99"
                  disabled={submitting}
                  value={(function(){
                    const raw = String(formValues.base_price || '');
                    if (!raw) return '';
                    const parts = raw.split('.');
                    const intPart = parts[0].replace(/\D/g, '');
                    const withCommas = intPart.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
                    const frac = (parts[1] || '').replace(/\D/g, '').slice(0, 2);
                    return frac ? `${withCommas}.${frac}` : withCommas;
                  })()}
                  onChange={handleBasePriceChange}
                  onBlur={() => handleFieldBlur('base_price', validateBasePrice)}
                  style={validationErrors.base_price ? { borderColor: '#dc2626' } : {}}
                />
              </div>
              {validationErrors.base_price && (
                <div style={{ color: '#dc2626', fontSize: '13px', marginTop: '4px' }}>
                  {validationErrors.base_price}
                </div>
              )}
            </div>
          </div>
          <div className="proposal-details-left" style={{ gridColumn: '1 / -1' }}>
            <div className="form-group">
              <label className="form-label">{editingId && currentProductData?.product_image_url ? 'Update Product Image (PNG/JPG)' : 'Upload Product Image (PNG/JPG)'}</label>
              <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                <input 
                  name="product_image" 
                  type="file" 
                  accept="image/png,image/jpeg,image/jpg,.png,.jpg,.jpeg" 
                  className="native-file-input" 
                  disabled={submitting}
                  onChange={(e) => {
                    const file = e.target.files && e.target.files[0];
                    if (file) {
                      // Validate file type - only PNG and JPG allowed
                      const allowedTypes = ['image/png', 'image/jpeg', 'image/jpg'];
                      const fileExtension = file.name.split('.').pop().toLowerCase();
                      const isAllowedExtension = ['png', 'jpg', 'jpeg'].includes(fileExtension);
                      const isValidType = allowedTypes.includes(file.type) || isAllowedExtension;
                      
                      if (!isValidType) {
                        setValidationErrors(prev => ({
                          ...prev,
                          product_image: 'Only PNG/JPG files are allowed'
                        }));
                        e.target.value = ''; // Clear the invalid file
                      } else {
                        // Check file size (max 5MB)
                        const MAX_FILE_SIZE_MB = 5;
                        if (file.size > MAX_FILE_SIZE_MB * 1024 * 1024) {
                          setValidationErrors(prev => ({
                            ...prev,
                            product_image: `File size exceeds limit (${MAX_FILE_SIZE_MB} MB)`
                          }));
                          e.target.value = ''; // Clear the oversized file
                        } else {
                          setValidationErrors(prev => ({
                            ...prev,
                            product_image: ''
                          }));
                        }
                      }
                    } else {
                      setValidationErrors(prev => ({
                        ...prev,
                        product_image: ''
                      }));
                    }
                  }}
                />
                {editingId && currentProductData?.product_image_url && (
                  <>
                    <button
                      type="button"
                      disabled={submitting}
                      onClick={() => {
                        if (submitting) return;
                        const imageUrl = buildStorageUrl(currentProductData.product_image_url);
                        window.open(imageUrl, '_blank', 'noopener,noreferrer');
                      }}
                      style={{
                        padding: '8px 12px',
                        background: submitting ? '#9ca3af' : '#2563eb',
                        color: 'white',
                        border: 'none',
                        borderRadius: 6,
                        cursor: submitting ? 'not-allowed' : 'pointer',
                        fontSize: 13,
                        fontWeight: 600,
                        opacity: submitting ? 0.6 : 1,
                        whiteSpace: 'nowrap'
                      }}
                      onMouseOver={(e) => !submitting && (e.currentTarget.style.background = '#1e40af')}
                      onMouseOut={(e) => !submitting && (e.currentTarget.style.background = '#2563eb')}
                    >
                      View Image
                    </button>
                    <button
                      type="button"
                      disabled={submitting}
                      onClick={() => {
                        if (submitting) return;
                        setRemoveImage(true);
                        setCurrentProductData(v => v ? { ...v, product_image_url: '' } : v);
                      }}
                      title="Remove image"
                      style={{
                        width: 36,
                        height: 36,
                        display: 'inline-flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        background: submitting ? '#9ca3af' : '#ef4444',
                        color: 'white',
                        border: 'none',
                        borderRadius: 6,
                        cursor: submitting ? 'not-allowed' : 'pointer',
                        opacity: submitting ? 0.6 : 1
                      }}
                      onMouseOver={(e) => !submitting && (e.currentTarget.style.background = '#b91c1c')}
                      onMouseOut={(e) => !submitting && (e.currentTarget.style.background = '#ef4444')}
                    >
                      <Trash2 size={16} />
                    </button>
                  </>
                )}
              </div>
              {editingId && currentProductData?.product_image_url && (
                <div style={{ fontSize: 12, color: '#6b7280', marginTop: 6 }}>Leave empty to keep current image</div>
              )}
              {validationErrors.product_image && (
                <div style={{ color: '#dc2626', fontSize: '13px', marginTop: '4px' }}>
                  {validationErrors.product_image}
                </div>
              )}
            </div>
            <div className="form-group">
              <label className="form-label">{editingId && currentProductData?.technical_sheet_url ? 'Update Technical Sheet (PDF)' : 'Upload Technical Sheet (PDF)'}</label>
              <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                <input 
                  name="technical_sheet" 
                  type="file" 
                  accept="application/pdf,.pdf" 
                  className="native-file-input" 
                  disabled={submitting}
                  onChange={(e) => {
                    const file = e.target.files && e.target.files[0];
                    if (file) {
                      // Validate file type - only PDF allowed
                      const allowedTypes = ['application/pdf'];
                      const fileExtension = file.name.split('.').pop().toLowerCase();
                      const isAllowedExtension = fileExtension === 'pdf';
                      const isValidType = allowedTypes.includes(file.type) || isAllowedExtension;
                      
                      if (!isValidType) {
                        setValidationErrors(prev => ({
                          ...prev,
                          technical_sheet: 'Only PDF files are allowed'
                        }));
                        e.target.value = ''; // Clear the invalid file
                      } else {
                        // Check file size (max 5MB)
                        const MAX_FILE_SIZE_MB = 5;
                        if (file.size > MAX_FILE_SIZE_MB * 1024 * 1024) {
                          setValidationErrors(prev => ({
                            ...prev,
                            technical_sheet: `File size exceeds limit (${MAX_FILE_SIZE_MB} MB)`
                          }));
                          e.target.value = ''; // Clear the oversized file
                        } else {
                          setValidationErrors(prev => ({
                            ...prev,
                            technical_sheet: ''
                          }));
                        }
                      }
                    } else {
                      setValidationErrors(prev => ({
                        ...prev,
                        technical_sheet: ''
                      }));
                    }
                  }}
                />
                {editingId && currentProductData?.technical_sheet_url && (
                  <>
                    <button
                      type="button"
                      disabled={submitting}
                      onClick={() => {
                        if (submitting) return;
                        const pdfUrl = buildStorageUrl(currentProductData.technical_sheet_url);
                        window.open(pdfUrl, '_blank', 'noopener,noreferrer');
                      }}
                      style={{
                        padding: '8px 12px',
                        background: submitting ? '#9ca3af' : '#ef4444',
                        color: 'white',
                        border: 'none',
                        borderRadius: 6,
                        cursor: submitting ? 'not-allowed' : 'pointer',
                        fontSize: 13,
                        fontWeight: 600,
                        opacity: submitting ? 0.6 : 1,
                        whiteSpace: 'nowrap'
                      }}
                      onMouseOver={(e) => !submitting && (e.currentTarget.style.background = '#b91c1c')}
                      onMouseOut={(e) => !submitting && (e.currentTarget.style.background = '#ef4444')}
                    >
                      View Tech Sheet
                    </button>
                    <button
                      type="button"
                      disabled={submitting}
                      onClick={() => {
                        if (submitting) return;
                        setRemoveTech(true);
                        setCurrentProductData(v => v ? { ...v, technical_sheet_url: '' } : v);
                      }}
                      title="Remove technical sheet"
                      style={{
                        width: 36,
                        height: 36,
                        display: 'inline-flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        background: submitting ? '#9ca3af' : '#ef4444',
                        color: 'white',
                        border: 'none',
                        borderRadius: 6,
                        cursor: submitting ? 'not-allowed' : 'pointer',
                        opacity: submitting ? 0.6 : 1
                      }}
                      onMouseOver={(e) => !submitting && (e.currentTarget.style.background = '#b91c1c')}
                      onMouseOut={(e) => !submitting && (e.currentTarget.style.background = '#ef4444')}
                    >
                      <Trash2 size={16} />
                    </button>
                  </>
                )}
              </div>
              {editingId && currentProductData?.technical_sheet_url && (
                <div style={{ fontSize: 12, color: '#6b7280', marginTop: 6 }}>Leave empty to keep current PDF</div>
              )}
              {validationErrors.technical_sheet && (
                <div style={{ color: '#dc2626', fontSize: '13px', marginTop: '4px' }}>
                  {validationErrors.technical_sheet}
                </div>
              )}
            </div>
            {/* actions moved to a unified footer below */}
          </div>
          {/* Actions footer */}
          <div style={{ gridColumn: '1 / -1', display: 'flex', gap: 12, paddingTop: 8 }}>
            <button 
              type="submit" 
              className="btn-save-gradient" 
              disabled={submitting}
              style={{ 
                display: 'flex', 
                alignItems: 'center', 
                gap: 8,
                opacity: submitting ? 0.7 : 1,
                cursor: submitting ? 'not-allowed' : 'pointer'
              }}
            >
              {submitting ? (
                <>
                  <Loader2 size={16} className="animate-spin" />
                  {operationType === 'update' ? 'Updating...' : 'Creating...'}
                </>
              ) : (
                editingId ? 'Update Product' : 'Create Product'
              )}
            </button>
            <button
              type="button"
              className="btn-reset-outline"
              disabled={submitting}
              onClick={() => {
                if (submitting) return;
                try {
                  setEditingId(null);
                  setCurrentProductData(null);
                  setFormValues({ name: '', category: '', description: '', base_price: '' });
                  setValidationErrors({ name: '', category: '', description: '', base_price: '', technical_sheet: '', product_image: '' });
                  const formEl = formSectionRef.current?.querySelector('form');
                  formEl && formEl.reset();
                  window.dispatchEvent(new CustomEvent('products:form-visibility', { detail: false }));
                  setShowForm(false);
                  setError('');
                  setOperationType(null);
                } catch {}
              }}
              style={{ 
                opacity: submitting ? 0.5 : 1,
                cursor: submitting ? 'not-allowed' : 'pointer'
              }}
            >
              Cancel
            </button>
          </div>
        </form>
      </div>
      )}

      {/* Error and Success Messages - Hide when form is visible */}
      {!showForm && (
        <>
          {error && (
            <div className="error-message" style={{ 
              marginBottom: 16, 
              padding: '12px 16px', 
              backgroundColor: '#fef2f2', 
              border: '1px solid #fecaca', 
              borderRadius: '8px', 
              color: '#dc2626',
              fontSize: '14px',
              fontWeight: '500'
            }}>
              {error}
            </div>
          )}
          
          {successMessage && (
            <div style={{ 
              marginBottom: 16, 
              padding: '12px 16px', 
              backgroundColor: '#ecfdf5', 
              border: '1px solid #a7f3d0', 
              borderRadius: '8px', 
              color: '#065f46',
              fontSize: '14px',
              fontWeight: '500',
              display: 'flex',
              alignItems: 'center',
              gap: 8
            }}>
              <div style={{ 
                width: '20px', 
                height: '20px', 
                borderRadius: '50%', 
                backgroundColor: '#10b981', 
                display: 'flex', 
                alignItems: 'center', 
                justifyContent: 'center',
                flexShrink: 0
              }}>
                <span style={{ color: 'white', fontSize: '12px', fontWeight: 'bold' }}>✓</span>
              </div>
              {successMessage}
            </div>
          )}
        </>
      )}
      
      {/* Products Grid - Hide when form is visible */}
      {!showForm && (
      <div className="products-grid">
        {loading ? (
          // Skeleton product cards
          Array.from({ length: 6 }).map((_, index) => (
            <div key={`skeleton-${index}`} className="product-card" style={{ background: 'white', borderRadius: '12px', border: '1px solid #e2e8f0', overflow: 'hidden', boxShadow: '0 1px 3px rgba(0, 0, 0, 0.1)' }}>
              <div className="product-image-container">
                <div className="skeleton-box" style={{ width: '100%', height: '160px', borderRadius: '0' }}></div>
              </div>
              <div style={{ padding: '16px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '12px' }}>
                  <div className="skeleton-box" style={{ width: '180px', height: '20px' }}></div>
                  <div className="skeleton-box" style={{ width: '80px', height: '24px', borderRadius: '12px' }}></div>
                </div>
                <div className="skeleton-box" style={{ width: '100px', height: '24px', marginBottom: '12px' }}></div>
                <div className="skeleton-box" style={{ width: '100%', height: '14px', marginBottom: '8px' }}></div>
                <div className="skeleton-box" style={{ width: '80%', height: '14px' }}></div>
              </div>
            </div>
          ))
        ) : (
          productCards
        )}
      </div>
      )}

      {!showForm && !loading && !error && filteredProducts.length === 0 && (
        <div className="products-empty">
          <div className="empty-icon">📦</div>
          <h3>No products found</h3>
          <p>Try adjusting your search terms or add a new product.</p>
          <button className="create-btn" onClick={() => window.dispatchEvent(new Event('products:primary'))}>
            <Plus size={16} />
            Add Your First Product
          </button>
        </div>
      )}
    </>
  );
};

export default Products;


