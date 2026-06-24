import React, { useState, useEffect, useRef } from 'react';
import { FileText, Plus, Trash2, Save, Upload, X, ArrowUp, Loader2 } from 'lucide-react';
import { apiCall, API_ENDPOINTS, buildStorageUrl } from '../config/api';
import ReactQuill from 'react-quill';
import 'react-quill/dist/quill.snow.css';

const CompanySettings = () => {
  const [companyData, setCompanyData] = useState({
    yearsOfExperience: '',
    companyOverview: '',
    footerTextLeft: '',
    footerTextRight: ''
  });

  const [certifications, setCertifications] = useState([]);
  const [newCertification, setNewCertification] = useState({ code: '', text: '' });
  const [sdvosbLogo, setSdvosbLogo] = useState(null);
  const [sdvosbLogoPreview, setSdvosbLogoPreview] = useState('');
  const [sdvosbLogoRemoved, setSdvosbLogoRemoved] = useState(false);
  const [eulaFile, setEulaFile] = useState(null);
  const eulaFileRef = useRef(null);
  const [eulaUrl, setEulaUrl] = useState('');
  const [eulaRemoved, setEulaRemoved] = useState(false);
  const [termsAndConditionsFile, setTermsAndConditionsFile] = useState(null);
  const termsAndConditionsFileRef = useRef(null);
  const [termsAndConditionsUrl, setTermsAndConditionsUrl] = useState('');
  const [termsAndConditionsRemoved, setTermsAndConditionsRemoved] = useState(false);
  const [provenTitleImage, setProvenTitleImage] = useState(null);
  const [provenTitleImagePreview, setProvenTitleImagePreview] = useState('');
  const [provenTitleImageRemoved, setProvenTitleImageRemoved] = useState(false);
  const [showBottomToTop, setShowBottomToTop] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState('');
  const [showSuccessDialog, setShowSuccessDialog] = useState(false);
  const [validationErrors, setValidationErrors] = useState({});
  const [salesPersonnel, setSalesPersonnel] = useState([]);
  const [loading, setLoading] = useState(true);
  
  // Ref to prevent duplicate API calls
  const fetchingSettingsRef = useRef(false);

  // Debug: Track eulaFile state changes
  useEffect(() => {
    console.log('EULA file state changed:', {
      eulaFile: eulaFile ? { name: eulaFile.name, size: eulaFile.size, type: eulaFile.type } : null,
      eulaRemoved,
      timestamp: new Date().toISOString()
    });
  }, [eulaFile, eulaRemoved]);

  // Debug: Track validationErrors state changes
  useEffect(() => {
    console.log('📊 [STATE] validationErrors state changed:', {
      errorCount: Object.keys(validationErrors).length,
      errors: validationErrors,
      errorKeys: Object.keys(validationErrors),
      timestamp: new Date().toISOString()
    });
  }, [validationErrors]);

  const addCertification = () => {
    if (newCertification.code.trim() && newCertification.text.trim()) {
      setCertifications([...certifications, { ...newCertification }]);
      setNewCertification({ code: '', text: '' });
    }
  };

  const removeCertification = (index) => {
    setCertifications(certifications.filter((_, i) => i !== index));
  };

  const addSalesPerson = () => {
    const newPerson = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2,8)}`,
      name: '',
      email: '',
      phone: '',
      phone_ext: '',
      is_default: false,
      is_new: true
    };
    // Show newly added row at the top for immediate editing clarity
    setSalesPersonnel([newPerson, ...salesPersonnel]);
  };

  const updateSalesPerson = (id, field, value) => {
    setSalesPersonnel(salesPersonnel.map(person => 
      person.id === id ? { ...person, [field]: value } : person
    ));
  };

  const setDefaultSalesPerson = (id) => {
    setSalesPersonnel(salesPersonnel.map(person => ({
      ...person,
      is_default: person.id === id
    })));
  };

  const removeSalesPerson = (id) => {
    setSalesPersonnel(salesPersonnel.filter(person => person.id !== id));
  };

  // Validation functions
  const validateEmail = (email) => {
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    return emailRegex.test(email);
  };

  // Real-time validation for specific fields
  const validateField = (field, value) => {
    const errors = {...validationErrors};
    
    switch(field) {
      case 'footerTextLeft':
        delete errors.footerTextLeft;
        break;
        
      case 'footerTextRight':
        delete errors.footerTextRight;
        break;
        
      case 'salesPersonName':
      case 'salesPersonEmail':
        // These are handled separately with person.id
        break;
    }
    
    setValidationErrors(errors);
  };

  const validateForm = () => {
    console.log('🔍 [VALIDATION] Starting form validation...');
    console.log('🔍 [VALIDATION] Current companyData:', {
      yearsOfExperience: companyData.yearsOfExperience,
      companyOverview: companyData.companyOverview ? 'Has content' : 'Empty',
      footerTextLeft: companyData.footerTextLeft,
      footerTextRight: companyData.footerTextRight
    });
    console.log('🔍 [VALIDATION] Current salesPersonnel count:', salesPersonnel.length);
    console.log('🔍 [VALIDATION] Current validationErrors (before validation):', validationErrors);
    
    const errors = {};

    // Validate sales personnel
    salesPersonnel.forEach((person, index) => {
      if (!person.name?.trim()) {
        errors[`salesPerson_${person.id}_name`] = 'Name is required';
        console.log(`🔍 [VALIDATION] Sales person ${index} name validation failed`);
      }
      
      if (!person.email?.trim()) {
        errors[`salesPerson_${person.id}_email`] = 'Email is required';
        console.log(`🔍 [VALIDATION] Sales person ${index} email validation failed (empty)`);
      } else if (!validateEmail(person.email)) {
        errors[`salesPerson_${person.id}_email`] = 'Please enter a valid email address';
        console.log(`🔍 [VALIDATION] Sales person ${index} email validation failed (invalid format)`);
      }
    });

    // Validate at least one sales person
    if (salesPersonnel.length === 0) {
      errors.salesPersonnel = 'At least one sales person is required';
      console.log('🔍 [VALIDATION] Sales personnel count validation failed');
    }

    // Clear any old validation errors for fields that no longer have validation
    const cleanedErrors = { ...errors };
    delete cleanedErrors.yearsOfExperience;
    delete cleanedErrors.companyOverview;
    delete cleanedErrors.footerTextLeft;
    delete cleanedErrors.footerTextRight;

    console.log('🔍 [VALIDATION] Errors found:', cleanedErrors);
    console.log('🔍 [VALIDATION] Error count:', Object.keys(cleanedErrors).length);
    console.log('🔍 [VALIDATION] Validation result:', Object.keys(cleanedErrors).length === 0 ? 'PASSED' : 'FAILED');

    setValidationErrors(cleanedErrors);
    return Object.keys(cleanedErrors).length === 0;
  };

  const handleFileUpload = (event) => {
    const file = event.target.files[0];
    if (file) {
      // Validate file type
      const allowedTypes = ['image/jpeg', 'image/jpg', 'image/png'];
      const fileExtension = file.name.split('.').pop().toLowerCase();
      const isAllowedExtension = ['jpg', 'jpeg', 'png'].includes(fileExtension);
      
      if (!allowedTypes.includes(file.type) && !isAllowedExtension) {
        setValidationErrors(prev => ({
          ...prev,
          sdvosbLogo: 'Only jpg, jpeg, png format of files are allowed to upload'
        }));
        event.target.value = null; // Clear the input
        setSdvosbLogo(null);
        setSdvosbLogoRemoved(false);
        return;
      }
      
      // Clear any previous errors
      setValidationErrors(prev => {
        const updated = { ...prev };
        delete updated.sdvosbLogo;
        return updated;
      });
      
      setSdvosbLogo(file);
      setSdvosbLogoRemoved(false);
    }
  };

  const handleProvenTitleImageUpload = (event) => {
    const file = event.target.files[0];
    if (file) {
      // Validate file type
      const allowedTypes = ['image/jpeg', 'image/jpg', 'image/png'];
      const fileExtension = file.name.split('.').pop().toLowerCase();
      const isAllowedExtension = ['jpg', 'jpeg', 'png'].includes(fileExtension);
      
      if (!allowedTypes.includes(file.type) && !isAllowedExtension) {
        setValidationErrors(prev => ({
          ...prev,
          provenTitleImage: 'Only jpg, jpeg, png format of files are allowed to upload'
        }));
        event.target.value = null; // Clear the input
        setProvenTitleImage(null);
        setProvenTitleImageRemoved(false);
        return;
      }
      
      // Clear any previous errors
      setValidationErrors(prev => {
        const updated = { ...prev };
        delete updated.provenTitleImage;
        return updated;
      });
      
      setProvenTitleImage(file);
      setProvenTitleImageRemoved(false);
    }
  };

  const convertFileToBase64 = (file) => {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.readAsDataURL(file);
      reader.onload = () => resolve(reader.result.split(',')[1]);
      reader.onerror = error => reject(error);
    });
  };

  // Fetch existing company settings on mount
  useEffect(() => {
    const fetchSettings = async () => {
      // Prevent duplicate calls
      if (fetchingSettingsRef.current) {
        return;
      }
      
      fetchingSettingsRef.current = true;
      try {
        const data = await apiCall(API_ENDPOINTS.COMPANY_SETTINGS_GET, { method: 'GET' });
        // Map API fields to local state shape
        setCompanyData({
          yearsOfExperience: String(data.years_experience ?? ''),
          companyOverview: data.company_overview ?? '',
          footerTextLeft: data.footer_left ?? '',
          footerTextRight: data.footer_right ?? ''
        });

        const certs = Array.isArray(data.certifications) ? data.certifications.map(c => ({
          id: c.id,
          code: c.code,
          text: c.text
        })) : [];
        setCertifications(certs);

        const sales = Array.isArray(data.sales_personnel) ? data.sales_personnel.map((s, index) => ({
          id: s.id ?? `${Date.now()}-${index}`,
          name: s.name ?? '',
          email: s.email ?? '',
          phone: s.phone ?? '',
          phone_ext: s.phone_ext ?? '',
          is_default: !!s.is_default,
          is_new: false
        })) : [];
        setSalesPersonnel(sales);

        // SDVOSB logo is included in company settings response
        const logoB64 = data?.sdvosb_logo_b64 || data?.logo_b64 || '';
        const logoUrl = data?.sdvosb_logo_url || data?.logo_url || '';
        if (logoB64) setSdvosbLogoPreview(`data:image/*;base64,${logoB64}`);
        else if (logoUrl) setSdvosbLogoPreview(buildStorageUrl(logoUrl));
        else setSdvosbLogoPreview('');

        // EULA PDF URL if configured
        const incomingEula = data?.eula_pdf_url || '';
        setEulaUrl(incomingEula ? buildStorageUrl(incomingEula) : '');

        // Terms and Conditions PDF URL if configured
        const incomingTerms = data?.terms_and_conditions_pdf_url || '';
        setTermsAndConditionsUrl(incomingTerms ? buildStorageUrl(incomingTerms) : '');

        // Proven Process Title image
        const pptUrl = data?.proven_process_title_image_url || '';
        if (pptUrl) setProvenTitleImagePreview(buildStorageUrl(pptUrl)); else setProvenTitleImagePreview('');
      } catch (e) {
        console.error('Failed to load company settings', e);
      } finally {
        setLoading(false);
        fetchingSettingsRef.current = false;
      }
    };
    fetchSettings();
  }, []);

  // Rich text editor configuration
  const quillModules = {
    toolbar: [
      [{ 'header': [1, 2, 3, false] }],
      ['bold', 'italic', 'underline', 'strike'],
      [{ 'list': 'ordered'}, { 'list': 'bullet' }],
      [{ 'indent': '-1'}, { 'indent': '+1' }],
      [{ 'color': [] }, { 'background': [] }],
      ['link'],
      ['clean']
    ],
  };

  const quillFormats = [
    'header', 'bold', 'italic', 'underline', 'strike',
    'list', 'bullet', 'indent', 'color', 'background', 'link'
  ];

  // Utility function to scroll to first validation error with improved accuracy and smoothness
  const scrollToFirstError = () => {
    // Wait for DOM to update with error messages and ensure React has rendered
    requestAnimationFrame(() => {
      setTimeout(() => {
        // Try multiple strategies to find the first error
        let targetElement = null;
        
        // Strategy 1: Find error message elements
        const errorMessages = document.querySelectorAll('.error-message');
        if (errorMessages.length > 0) {
          const firstError = errorMessages[0];
          
          // Try to find the associated input/field
          let current = firstError;
          let attempts = 0;
          const maxAttempts = 5;
          
          while (current && attempts < maxAttempts) {
            // Check if current element is an input field
            if (current.tagName === 'INPUT' || current.tagName === 'TEXTAREA' || current.tagName === 'SELECT') {
              targetElement = current;
              break;
            }
            
            // Check for input fields in current element
            const input = current.querySelector('input, textarea, select');
            if (input) {
              targetElement = input;
              break;
            }
            
            // Check for rich text editor
            const richTextEditor = current.closest('.rich-text-editor') || current.querySelector('.rich-text-editor');
            if (richTextEditor) {
              const qlContainer = richTextEditor.querySelector('.ql-container, .ql-editor');
              if (qlContainer) {
                targetElement = qlContainer;
                break;
              }
              targetElement = richTextEditor;
              break;
            }
            
            // Move to parent
            current = current.parentElement;
            attempts++;
          }
          
          // If no input found, use the error message's parent container
          if (!targetElement && firstError.parentElement) {
            targetElement = firstError.parentElement;
          }
        }
        
        // Strategy 2: Find fields with error class or error border
        if (!targetElement) {
          const errorFields = document.querySelectorAll('.form-input.error, input[style*="border-color: rgb(220, 38, 38)"], textarea[style*="border-color: rgb(220, 38, 38)"], .rich-text-editor[style*="border"]');
          if (errorFields.length > 0) {
            targetElement = errorFields[0];
          }
        }
        
        // Strategy 3: Find error summary at top
        if (!targetElement) {
          const errorSummary = document.querySelector('.error-message');
          if (errorSummary) {
            targetElement = errorSummary;
          }
        }
        
        // Scroll to the element with smooth animation and proper offset
        if (targetElement) {
          // Calculate offset for fixed headers (adjust based on your header height)
          const headerOffset = 80;
          const elementPosition = targetElement.getBoundingClientRect().top;
          const offsetPosition = elementPosition + window.pageYOffset - headerOffset;
          
          // Use smooth scroll with custom offset
          window.scrollTo({
            top: offsetPosition,
            behavior: 'smooth'
          });
          
          // Also try scrolling the main content container if it exists
          const mainContent = document.querySelector('.main-content');
          if (mainContent) {
            const containerRect = mainContent.getBoundingClientRect();
            const elementRect = targetElement.getBoundingClientRect();
            const scrollTop = mainContent.scrollTop + (elementRect.top - containerRect.top) - headerOffset;
            mainContent.scrollTo({
              top: Math.max(0, scrollTop),
              behavior: 'smooth'
            });
          }
          
          // Highlight the field briefly with focus and visual feedback
          if (targetElement && (targetElement.tagName === 'INPUT' || targetElement.tagName === 'TEXTAREA' || targetElement.tagName === 'SELECT')) {
            // Add a brief highlight animation
            targetElement.style.transition = 'box-shadow 0.3s ease';
            targetElement.style.boxShadow = '0 0 0 3px rgba(220, 38, 38, 0.3)';
            
            setTimeout(() => {
              targetElement.focus();
              setTimeout(() => {
                targetElement.style.boxShadow = '';
                if (targetElement.blur) targetElement.blur();
              }, 2500);
            }, 300);
          } else if (targetElement) {
            // For non-input elements, add a brief highlight
            const originalOutline = targetElement.style.outline;
            targetElement.style.transition = 'outline 0.3s ease';
            targetElement.style.outline = '2px solid rgba(220, 38, 38, 0.5)';
            setTimeout(() => {
              targetElement.style.outline = originalOutline;
            }, 2000);
          }
        }
      }, 150);
    });
  };

  const handleSave = async () => {
    console.log('💾 [SAVE] Save button clicked');
    if (saving) {
      console.log('💾 [SAVE] Already saving, preventing double submission');
      return; // Prevent double submission
    }
    
    console.log('💾 [SAVE] Current validationErrors state:', validationErrors);
    
    // Check for file validation errors
    const fileErrors = ['provenTitleImage', 'sdvosbLogo', 'eulaFile', 'termsAndConditionsFile'];
    const hasFileErrors = fileErrors.some(key => validationErrors[key]);
    console.log('💾 [SAVE] File errors check:', { fileErrors, hasFileErrors });
    if (hasFileErrors) {
      console.log('💾 [SAVE] File validation errors found, aborting save');
      setSaveError('Please fix the file upload errors below before saving.');
      scrollToFirstError();
      return;
    }
    
    // Validate form before saving
    console.log('💾 [SAVE] Running form validation...');
    const isValid = validateForm();
    console.log('💾 [SAVE] Form validation result:', isValid);
    if (!isValid) {
      console.log('💾 [SAVE] Form validation failed, aborting save');
      setSaveError('Please fix the errors below before saving.');
      scrollToFirstError();
      return;
    }
    
    console.log('💾 [SAVE] Validation passed, proceeding with save...');
    
    setSaving(true);
    setSaveError('');
    
    // Dispatch saving start event
    window.dispatchEvent(new Event('company:saving-start'));
    
    try {
      // Order: existing first, then any newly added ones
      const orderedSales = [...salesPersonnel].sort((a, b) => {
        if (!!a.is_new === !!b.is_new) return 0;
        return a.is_new ? 1 : -1;
      });

      const requestBody = {
        certifications: certifications,
        company_overview: companyData.companyOverview,
        footer_left: companyData.footerTextLeft,
        footer_right: companyData.footerTextRight,
        sales_personnel: orderedSales.map(person => ({
          email: person.email,
          is_default: person.is_default,
          name: person.name,
          phone: person.phone,
          phone_ext: person.phone_ext
        })),
        years_experience: parseInt(companyData.yearsOfExperience)
      };

      // Build multipart form: data + optional file uploads and delete flags
      // NOTE: Multiple file operations are supported:
      // - Multiple file uploads can be sent in the same request
      // - Multiple file deletions can be sent in the same request
      // - Mixed operations (some uploads, some deletions) are supported
      // Each file type is handled independently, so all operations will be included in the payload
      const fd = new FormData();
      fd.append('data', JSON.stringify(requestBody));
      if (sdvosbLogo) {
        fd.append('sdvosb_logo_file', sdvosbLogo);
        // If a new file is uploaded, clear the removed flag
        if (sdvosbLogoRemoved) {
          setSdvosbLogoRemoved(false);
        }
      } else if (sdvosbLogoRemoved) {
        // signal deletion when no file selected
        console.log('SDVOSB Logo marked for deletion - appending delete flag');
        fd.append('delete_sdvosb_logo', 'true');
        console.log('delete_sdvosb_logo flag appended to FormData');
      }
      if (provenTitleImage) {
        fd.append('proven_process_title_image_file', provenTitleImage);
        // If a new file is uploaded, clear the removed flag
        if (provenTitleImageRemoved) {
          setProvenTitleImageRemoved(false);
        }
      } else if (provenTitleImageRemoved) {
        console.log('Proven Process Title Image marked for deletion - appending delete flag');
        fd.append('delete_proven_process_title_image', 'true');
        console.log('delete_proven_process_title_image flag appended to FormData');
      }
      // Handle EULA PDF file
      // Use ref value as fallback in case state hasn't updated yet
      const currentEulaFile = eulaFile || eulaFileRef.current;
      console.log('EULA file state check:', { 
        eulaFile: eulaFile ? { name: eulaFile.name, size: eulaFile.size, type: eulaFile.type } : null,
        eulaFileRef: eulaFileRef.current ? { name: eulaFileRef.current.name, size: eulaFileRef.current.size, type: eulaFileRef.current.type } : null,
        currentEulaFile: currentEulaFile ? { name: currentEulaFile.name, size: currentEulaFile.size, type: currentEulaFile.type } : null,
        eulaRemoved,
        eulaFileExists: !!eulaFile,
        refExists: !!eulaFileRef.current
      });
      if (currentEulaFile) {
        console.log('Appending EULA PDF file to FormData:', { 
          fileName: currentEulaFile.name, 
          fileSize: currentEulaFile.size, 
          fileType: currentEulaFile.type,
          isFile: currentEulaFile instanceof File,
          constructor: currentEulaFile.constructor?.name
        });
        // Ensure we're appending the actual File object
        if (currentEulaFile instanceof File || currentEulaFile instanceof Blob) {
          fd.append('eula_pdf_file', currentEulaFile, currentEulaFile.name || 'eula.pdf');
          console.log('EULA PDF file appended successfully');
        } else {
          console.error('EULA file is not a File or Blob object:', typeof currentEulaFile, currentEulaFile);
        }
        // If a new file is uploaded, clear the removed flag
        if (eulaRemoved) {
          setEulaRemoved(false);
        }
      } else if (eulaRemoved) {
        console.log('EULA PDF marked for deletion - appending delete flag');
        fd.append('delete_eula_pdf', 'true');
        console.log('delete_eula_pdf flag appended to FormData');
      } else {
        console.log('No EULA PDF file to upload and not marked for deletion');
      }
      
      // Handle Terms and Conditions PDF file
      // Use ref value as fallback in case state hasn't updated yet
      const currentTermsFile = termsAndConditionsFile || termsAndConditionsFileRef.current;
      console.log('Terms and Conditions file state check:', { 
        termsAndConditionsFile: termsAndConditionsFile ? { name: termsAndConditionsFile.name, size: termsAndConditionsFile.size, type: termsAndConditionsFile.type } : null,
        termsAndConditionsFileRef: termsAndConditionsFileRef.current ? { name: termsAndConditionsFileRef.current.name, size: termsAndConditionsFileRef.current.size, type: termsAndConditionsFileRef.current.type } : null,
        currentTermsFile: currentTermsFile ? { name: currentTermsFile.name, size: currentTermsFile.size, type: currentTermsFile.type } : null,
        termsAndConditionsRemoved,
        termsFileExists: !!termsAndConditionsFile,
        refExists: !!termsAndConditionsFileRef.current
      });
      if (currentTermsFile) {
        console.log('Appending Terms and Conditions PDF file to FormData:', { 
          fileName: currentTermsFile.name, 
          fileSize: currentTermsFile.size, 
          fileType: currentTermsFile.type,
          isFile: currentTermsFile instanceof File,
          constructor: currentTermsFile.constructor?.name
        });
        // Ensure we're appending the actual File object
        if (currentTermsFile instanceof File || currentTermsFile instanceof Blob) {
          fd.append('terms_and_conditions_pdf_file', currentTermsFile, currentTermsFile.name || 'terms_and_conditions.pdf');
          console.log('Terms and Conditions PDF file appended successfully');
        } else {
          console.error('Terms and Conditions file is not a File or Blob object:', typeof currentTermsFile, currentTermsFile);
        }
        // If a new file is uploaded, clear the removed flag
        if (termsAndConditionsRemoved) {
          setTermsAndConditionsRemoved(false);
        }
      } else if (termsAndConditionsRemoved) {
        console.log('Terms and Conditions PDF marked for deletion - appending delete flag');
        fd.append('delete_terms_and_conditions_pdf', 'true');
        console.log('delete_terms_and_conditions_pdf flag appended to FormData');
      } else {
        console.log('No Terms and Conditions PDF file to upload and not marked for deletion');
      }

      // Debug: Log FormData contents - verify all files and deletions are included
      console.log('=== FormData Summary Before Sending ===');
      console.log('File Uploads:', {
        sdvosb_logo_file: sdvosbLogo ? { name: sdvosbLogo.name, size: sdvosbLogo.size } : null,
        proven_process_title_image_file: provenTitleImage ? { name: provenTitleImage.name, size: provenTitleImage.size } : null,
        eula_pdf_file: currentEulaFile ? { name: currentEulaFile.name, size: currentEulaFile.size } : null,
        terms_and_conditions_pdf_file: currentTermsFile ? { name: currentTermsFile.name, size: currentTermsFile.size } : null
      });
      console.log('Delete Flags:', { 
        delete_sdvosb_logo: sdvosbLogoRemoved && !sdvosbLogo,
        delete_proven_process_title_image: provenTitleImageRemoved && !provenTitleImage,
        delete_eula_pdf: eulaRemoved && !currentEulaFile,
        delete_terms_and_conditions_pdf: termsAndConditionsRemoved && !currentTermsFile
      });
      console.log('FormData entries:');
      let fileCount = 0;
      let deleteFlagCount = 0;
      for (const [key, value] of fd.entries()) {
        if (value instanceof File) {
          fileCount++;
          console.log(`  [FILE ${fileCount}] ${key}:`, { name: value.name, size: value.size, type: value.type });
        } else if (key.startsWith('delete_')) {
          deleteFlagCount++;
          console.log(`  [DELETE ${deleteFlagCount}] ${key}:`, value);
        } else {
          console.log(`  [DATA] ${key}:`, typeof value === 'string' && value.length > 100 ? value.substring(0, 100) + '...' : value);
        }
      }
      console.log(`Total: ${fileCount} file(s) to upload, ${deleteFlagCount} file(s) to delete`);
      console.log('=== End FormData Summary ===');

      const response = await apiCall(API_ENDPOINTS.COMPANY_SETTINGS_POST, {
        method: 'POST',
        body: fd
      });

      console.log('Company settings saved successfully:', response);
      // After saving, sort in-memory list to place newly added after existing and clear new flags
      try {
        const normalized = orderedSales.map(p => ({ ...p, is_new: false }));
        setSalesPersonnel(normalized);
      } catch {}
      // Refresh all data with a single API call instead of multiple calls
      try {
        const latest = await apiCall(API_ENDPOINTS.COMPANY_SETTINGS_GET, { method: 'GET' });
        
        // Refresh SDVOSB logo preview
        const latestLogoB64 = latest?.sdvosb_logo_b64 || latest?.logo_b64 || '';
        const latestLogoUrl = latest?.sdvosb_logo_url || latest?.logo_url || '';
      if (sdvosbLogoRemoved && !sdvosbLogo) {
          // If deletion was requested and no new file was uploaded
          // Always keep preview cleared when deletion was requested
        setSdvosbLogoPreview('');
          if (!latestLogoB64 && !latestLogoUrl) {
            // Backend confirmed deletion - image is gone, reset flag
            setSdvosbLogoRemoved(false);
          }
          // If latestLogoB64 or latestLogoUrl still exists, keep sdvosbLogoRemoved = true so deletion can be retried
        } else if (sdvosbLogo) {
          // New file was uploaded - use the new file, ignore backend image
          // Clear file from state after successful save
          setSdvosbLogo(null);
          // Get the preview from backend response (should be the newly uploaded image)
          if (latestLogoB64) {
            setSdvosbLogoPreview(`data:image/*;base64,${latestLogoB64}`);
          } else if (latestLogoUrl) {
            setSdvosbLogoPreview(buildStorageUrl(latestLogoUrl));
      } else {
            setSdvosbLogoPreview('');
          }
          // Reset removed flag since we have a new file
          setSdvosbLogoRemoved(false);
        } else {
          // No deletion requested and no new file - restore from backend
          if (latestLogoB64) {
            setSdvosbLogoPreview(`data:image/*;base64,${latestLogoB64}`);
          } else if (latestLogoUrl) {
            setSdvosbLogoPreview(buildStorageUrl(latestLogoUrl));
          } else {
            setSdvosbLogoPreview('');
          }
          // Reset removed flag if we have an image
          if (latestLogoB64 || latestLogoUrl) {
            setSdvosbLogoRemoved(false);
          }
      }
        
        // Refresh Proven Process Title image
        const latestPptUrl = latest?.proven_process_title_image_url || '';
      if (provenTitleImageRemoved && !provenTitleImage) {
          // If deletion was requested and no new file was uploaded
          // Always keep preview cleared when deletion was requested
        setProvenTitleImagePreview('');
          if (!latestPptUrl) {
            // Backend confirmed deletion - image is gone, reset flag
            setProvenTitleImageRemoved(false);
          }
          // If latestPptUrl still exists, keep provenTitleImageRemoved = true so deletion can be retried
        } else if (provenTitleImage) {
          // New file was uploaded - use the new file, ignore backend image
          // Clear file from state after successful save
          setProvenTitleImage(null);
          // Get the preview from backend response (should be the newly uploaded image)
          setProvenTitleImagePreview(latestPptUrl ? buildStorageUrl(latestPptUrl) : '');
          // Reset removed flag since we have a new file
          setProvenTitleImageRemoved(false);
      } else {
          // No deletion requested and no new file - restore from backend
          setProvenTitleImagePreview(latestPptUrl ? buildStorageUrl(latestPptUrl) : '');
          // Reset removed flag if we have an image
          if (latestPptUrl) {
            setProvenTitleImageRemoved(false);
          }
      }
        
      // Refresh EULA link
        const latestEula = latest?.eula_pdf_url || '';
        if (eulaRemoved && !eulaFile && !eulaFileRef.current) {
          // If deletion was requested and no new file was uploaded
          // Always keep URL cleared when deletion was requested
        setEulaUrl('');
          if (!latestEula) {
            // Backend confirmed deletion - URL is gone, reset flag
            setEulaRemoved(false);
          }
          // If latestEula still exists, keep eulaRemoved = true so deletion can be retried
        } else if (eulaFile || eulaFileRef.current) {
          // New file was uploaded - use the new file, ignore backend URL
          // Clear file from state after successful save
            setEulaFile(null);
            eulaFileRef.current = null;
            // Reset the file input
            const fileInput = document.getElementById('eula-pdf');
            if (fileInput) {
              fileInput.value = '';
            }
          // Get the URL from backend response (should be the newly uploaded file)
          setEulaUrl(latestEula ? buildStorageUrl(latestEula) : '');
          // Reset removed flag since we have a new file
          setEulaRemoved(false);
        } else {
          // No deletion requested and no new file - restore from backend
          setEulaUrl(latestEula ? buildStorageUrl(latestEula) : '');
          // Reset removed flag if we have a URL
          if (latestEula) {
            setEulaRemoved(false);
          }
      }
        
      // Refresh Terms and Conditions link
        const latestTerms = latest?.terms_and_conditions_pdf_url || '';
        if (termsAndConditionsRemoved && !termsAndConditionsFile && !termsAndConditionsFileRef.current) {
          // If deletion was requested and no new file was uploaded
          // Always keep URL cleared when deletion was requested
        setTermsAndConditionsUrl('');
          if (!latestTerms) {
            // Backend confirmed deletion - URL is gone, reset flag
            setTermsAndConditionsRemoved(false);
          }
          // If latestTerms still exists, keep termsAndConditionsRemoved = true so deletion can be retried
        } else if (termsAndConditionsFile || termsAndConditionsFileRef.current) {
          // New file was uploaded - use the new file, ignore backend URL
          // Clear file from state after successful save
            setTermsAndConditionsFile(null);
          termsAndConditionsFileRef.current = null;
            // Reset the file input
            const fileInput = document.getElementById('terms-and-conditions-pdf');
            if (fileInput) {
              fileInput.value = '';
            }
          // Get the URL from backend response (should be the newly uploaded file)
          setTermsAndConditionsUrl(latestTerms ? buildStorageUrl(latestTerms) : '');
          // Reset removed flag since we have a new file
          setTermsAndConditionsRemoved(false);
        } else {
          // No deletion requested and no new file - restore from backend
          setTermsAndConditionsUrl(latestTerms ? buildStorageUrl(latestTerms) : '');
          // Reset removed flag if we have a URL
          if (latestTerms) {
            setTermsAndConditionsRemoved(false);
          }
          }
      } catch (err) {
        console.error('Failed to refresh company settings after save:', err);
      }
      setShowSuccessDialog(true);
    } catch (error) {
      console.error('Error saving company settings:', error);
      setSaveError(error.message || 'Failed to save company settings. Please try again.');
    } finally {
      setSaving(false);
      // Dispatch saving end event
      window.dispatchEvent(new Event('company:saving-end'));
    }
  };

  // Listen for save events from the header button
  useEffect(() => {
    const handleSaveEvent = () => {
      handleSave();
    };

    window.addEventListener('company:save', handleSaveEvent);
    
    return () => {
      window.removeEventListener('company:save', handleSaveEvent);
    };
  }, [companyData, certifications, salesPersonnel, sdvosbLogo, provenTitleImage]);

  // Toggle visibility of the bottom-right to-top button only near page end
  useEffect(() => {
    const container = document.querySelector('.main-content');
    const target = container || window;
    const getMetrics = () => {
      if (container) {
        return { scrollTop: container.scrollTop, clientHeight: container.clientHeight, scrollHeight: container.scrollHeight };
      }
      const doc = document.documentElement;
      return { scrollTop: window.pageYOffset || doc.scrollTop, clientHeight: window.innerHeight, scrollHeight: doc.scrollHeight };
    };
    const onScroll = () => {
      try {
        const m = getMetrics();
        const nearBottom = (m.scrollTop + m.clientHeight) >= (m.scrollHeight - 120);
        setShowBottomToTop(nearBottom);
      } catch {}
    };
    onScroll();
    target.addEventListener('scroll', onScroll, { passive: true });
    return () => target.removeEventListener('scroll', onScroll);
  }, []);

  // Custom Success Dialog
  const SuccessDialog = () => {
    const handleClose = () => {
      setShowSuccessDialog(false);
    };

    const handleBackdropClick = (e) => {
      if (e.target === e.currentTarget) {
        handleClose();
      }
    };

    // Handle Escape key
    React.useEffect(() => {
      const handleKeyDown = (e) => {
        if (e.key === 'Escape') {
          handleClose();
        }
      };
      
      if (showSuccessDialog) {
        document.addEventListener('keydown', handleKeyDown);
        return () => document.removeEventListener('keydown', handleKeyDown);
      }
    }, [showSuccessDialog]);

    if (!showSuccessDialog) return null;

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
              backgroundColor: '#ecfdf5',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              marginRight: '12px'
            }}>
              <Save size={20} style={{ color: '#10b981' }} />
            </div>
            <h3 style={{ margin: 0, fontSize: '18px', fontWeight: '600', color: '#111827' }}>
              Settings Saved
            </h3>
          </div>
          
          <p style={{ 
            margin: '0 0 20px 0', 
            color: '#6b7280', 
            lineHeight: '1.5',
            fontSize: '14px'
          }}>
            Your company settings have been saved successfully!
          </p>
          
          <div style={{ display: 'flex', gap: '12px', justifyContent: 'flex-end' }}>
            <button
              onClick={handleClose}
              style={{
                padding: '8px 16px',
                backgroundColor: '#3b82f6',
                color: 'white',
                border: 'none',
                borderRadius: '6px',
                cursor: 'pointer',
                fontSize: '14px',
                fontWeight: '500',
                transition: 'background-color 0.2s'
              }}
              onMouseOver={(e) => e.currentTarget.style.backgroundColor = '#2563eb'}
              onMouseOut={(e) => e.currentTarget.style.backgroundColor = '#3b82f6'}
            >
              OK
            </button>
          </div>
        </div>
      </div>
    );
  };

  return (
    <>
      {/* Custom Success Dialog */}
      <SuccessDialog />
      
      {/* Error Display */}
      {saveError && (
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
          {saveError}
        </div>
      )}

      {/* Validation Errors Summary - Only show if there are 2 or more errors */}
      {(() => {
        const errorCount = Object.keys(validationErrors).length;
        if (errorCount >= 2) {
          console.log('⚠️ [UI] Displaying validation errors summary:', {
            errorCount,
            errors: validationErrors,
            errorKeys: Object.keys(validationErrors)
          });
        }
        return errorCount >= 2 ? (
        <div style={{ 
          marginBottom: 16, 
          padding: '16px', 
          backgroundColor: '#fffbeb', 
          border: '1px solid #fde68a', 
          borderRadius: '8px', 
          color: '#92400e',
          fontSize: '14px'
        }}>
          <div style={{ fontWeight: '600', marginBottom: '8px', display: 'flex', alignItems: 'center', gap: '8px' }}>
            <span style={{ fontSize: '18px' }}>⚠️</span>
              {errorCount} errors found. Please review the highlighted fields below:
          </div>
        </div>
        ) : null;
      })()}

      {/* Conditional rendering based on loading state */}
      {loading ? (
        <>
          {/* Company Information Section Skeleton */}
          <div className="settings-section">
            <div className="settings-section-header">
              <div className="skeleton-box" style={{ width: '180px', height: '20px' }}></div>
            </div>
            <div className="settings-section-content">
              <div className="form-group">
                <div className="skeleton-box" style={{ width: '150px', height: '14px', marginBottom: '8px' }}></div>
                <div className="skeleton-box" style={{ width: '100%', height: '42px' }}></div>
              </div>
              <div className="form-group">
                <div className="skeleton-box" style={{ width: '140px', height: '14px', marginBottom: '8px' }}></div>
                <div className="skeleton-box" style={{ width: '100%', height: '180px' }}></div>
              </div>
            </div>
          </div>

          {/* Proven Process Section Skeleton */}
          <div className="settings-section">
            <div className="settings-section-content">
              <div className="form-group">
                <div className="skeleton-box" style={{ width: '220px', height: '14px', marginBottom: '8px' }}></div>
                <div className="skeleton-box" style={{ width: '100%', height: '42px' }}></div>
              </div>
              <div className="form-group">
                <div className="skeleton-box" style={{ width: '180px', height: '14px', marginBottom: '8px' }}></div>
                <div className="skeleton-box" style={{ width: '100%', height: '180px' }}></div>
              </div>
            </div>
          </div>

          {/* Certifications Section Skeleton */}
          <div className="settings-section">
            <div className="settings-section-content">
              <div className="skeleton-box" style={{ width: '200px', height: '14px', marginBottom: '16px' }}></div>
              <div className="skeleton-box" style={{ width: '100%', height: '100px', marginBottom: '12px', borderRadius: '6px' }}></div>
              <div style={{ display: 'flex', gap: '8px' }}>
                <div className="skeleton-box" style={{ flex: 1, height: '42px' }}></div>
                <div className="skeleton-box" style={{ flex: 1, height: '42px' }}></div>
                <div className="skeleton-box" style={{ width: '50px', height: '42px' }}></div>
              </div>
            </div>
          </div>

          {/* SDVOSB Logo Section Skeleton */}
          <div className="settings-section">
            <div className="settings-section-content">
              <div className="skeleton-box" style={{ width: '150px', height: '14px', marginBottom: '16px' }}></div>
              <div className="skeleton-box" style={{ width: '120px', height: '36px', borderRadius: '6px' }}></div>
            </div>
          </div>

          {/* Footer Text Section Skeleton */}
          <div className="settings-section">
            <div className="settings-section-content">
              <div className="settings-grid-2col" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '20px' }}>
                <div className="form-group">
                  <div className="skeleton-box" style={{ width: '100px', height: '14px', marginBottom: '8px' }}></div>
                  <div className="skeleton-box" style={{ width: '100%', height: '42px' }}></div>
                </div>
                <div className="form-group">
                  <div className="skeleton-box" style={{ width: '100px', height: '14px', marginBottom: '8px' }}></div>
                  <div className="skeleton-box" style={{ width: '100%', height: '42px' }}></div>
                </div>
              </div>
            </div>
          </div>

          {/* Sales Personnel Section Skeleton */}
          <div className="settings-section">
            <div className="settings-section-header">
              <div className="skeleton-box" style={{ width: '140px', height: '20px' }}></div>
              <div className="skeleton-box" style={{ width: '130px', height: '36px', borderRadius: '6px' }}></div>
            </div>
            <div className="settings-section-content">
              <div style={{ background: '#f8f9fa', border: '1px solid #e2e8f0', borderRadius: '8px', padding: '20px', marginBottom: '16px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '16px' }}>
                  <div className="skeleton-box" style={{ width: '100px', height: '16px' }}></div>
                  <div className="skeleton-box" style={{ width: '100px', height: '24px' }}></div>
                </div>
                <div className="settings-grid-2col" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px', marginBottom: '16px' }}>
                  <div className="skeleton-box" style={{ width: '100%', height: '42px' }}></div>
                  <div className="skeleton-box" style={{ width: '100%', height: '42px' }}></div>
                </div>
                <div className="settings-grid-2col" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px' }}>
                  <div className="skeleton-box" style={{ width: '100%', height: '42px' }}></div>
                  <div className="skeleton-box" style={{ width: '100%', height: '42px' }}></div>
                </div>
              </div>
            </div>
          </div>
        </>
      ) : (
        <>
      {/* Company Information Section */}
      <div className="settings-section">
        <div className="settings-section-header">
          <div className="settings-section-title">
            <FileText size={16} />
            Company Information
          </div>
        </div>
        <div className="settings-section-content">
          <div className="form-group">
            <label>Years of Experience</label>
            <input
              type="number"
              value={companyData.yearsOfExperience}
              onChange={(e) => {
                setCompanyData({...companyData, yearsOfExperience: e.target.value});
              }}
              className="form-input"
              min="0"
            />
          </div>
          
          <div className="form-group">
            <label>Company Overview</label>
            <div className="rich-text-editor">
              <ReactQuill
                value={companyData.companyOverview}
                onChange={(value) => {
                  setCompanyData({...companyData, companyOverview: value});
                }}
                modules={quillModules}
                formats={quillFormats}
                theme="snow"
                placeholder="Enter company overview..."
              />
            </div>
          </div>
        </div>
      </div>

      {/* Proven Process Section */}
      
      {/* Proven Process Section Title Image (moved just below Company Information) */}
      <div className="settings-section">
        <div className="settings-section-content">
          <div className="form-group">
            <label>Proven Process Section Title Image</label>
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 16 }}>
              <div className="file-upload" style={{ alignSelf: 'center' }}>
                <input
                  type="file"
                  id="proven-title-image"
                  onChange={handleProvenTitleImageUpload}
                  className="file-input"
                  accept="image/*"
                />
                <label htmlFor="proven-title-image" className="file-upload-btn">
                  <Upload size={16} />
                  Choose file
                </label>
                <span className="file-name">
                  {provenTitleImage ? provenTitleImage.name : 'No file chosen'}
                </span>
              </div>
              {validationErrors.provenTitleImage && (
                <span className="error-message" style={{color: '#dc2626', fontSize: '14px', marginTop: '4px', display: 'block', textAlign: 'center'}}>
                  {validationErrors.provenTitleImage}
                </span>
              )}
              {(provenTitleImage || provenTitleImagePreview) && (
                <div 
                  className="logo-preview"
                  style={{ position: 'relative', display: 'inline-block' }}
                >
                  <img 
                    src={provenTitleImage ? URL.createObjectURL(provenTitleImage) : provenTitleImagePreview} 
                    alt="Proven Process Title" 
                    className="preview-image"
                    style={{ maxWidth: 260, height: 'auto', borderRadius: 10, boxShadow: '0 6px 16px rgba(0,0,0,0.08)' }}
                  />
                  <button
                    type="button"
                    onClick={() => {
                      setProvenTitleImage(null);
                      setProvenTitleImagePreview('');
                      setProvenTitleImageRemoved(true);
                      // Reset the file input
                      const fileInput = document.getElementById('proven-title-image');
                      if (fileInput) {
                        fileInput.value = '';
                      }
                    }}
                    aria-label="Remove Proven Process Title Image"
                    style={{
                      position: 'absolute',
                      top: -10,
                      right: -10,
                      width: 28,
                      height: 28,
                      borderRadius: '50%',
                      backgroundColor: '#ef4444',
                      color: 'white',
                      border: 'none',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      boxShadow: '0 2px 6px rgba(0,0,0,0.15)',
                      cursor: 'pointer'
                    }}
                  >
                    <X size={16} />
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Certifications & Credentials Section */}
      <div className="settings-section">
        <div className="settings-section-content">
          <div className="form-group">
            <label>Certifications & Credentials</label>
            <div className="certifications-container">
              <div className="certifications-list">
                {certifications.map((cert, index) => (
                  <div key={index} className="certification-item">
                    <span><strong>{cert.code}:</strong> {cert.text}</span>
                    <button 
                      onClick={() => removeCertification(index)}
                      className="remove-btn"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                ))}
              </div>
              <div className="add-certification">
                <input
                  type="text"
                  placeholder="Certification code (e.g., ISO9001)"
                  value={newCertification.code}
                  onChange={(e) => setNewCertification({...newCertification, code: e.target.value})}
                  className="form-input"
                />
                <input
                  type="text"
                  placeholder="Certification text (e.g., ISO 9001 Certified)"
                  value={newCertification.text}
                  onChange={(e) => setNewCertification({...newCertification, text: e.target.value})}
                  className="form-input"
                />
                <button onClick={addCertification} className="add-btn">
                  <Plus size={16} />
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* SDVOSB Logo Section */}
      <div className="settings-section">
        <div className="settings-section-content">
          <div className="form-group">
            <label>SDVOSB Logo (Optional)</label>
            <div className="file-upload">
              <input
                type="file"
                id="sdvosb-logo"
                onChange={handleFileUpload}
                className="file-input"
                accept="image/*"
              />
              <label htmlFor="sdvosb-logo" className="file-upload-btn">
                <Upload size={16} />
                Choose file
              </label>
              <span className="file-name">
                {sdvosbLogo ? sdvosbLogo.name : 'No file chosen'}
              </span>
            </div>
            {validationErrors.sdvosbLogo && (
              <span className="error-message" style={{color: '#dc2626', fontSize: '14px', marginTop: '4px', display: 'block'}}>
                {validationErrors.sdvosbLogo}
              </span>
            )}
            {(sdvosbLogo || sdvosbLogoPreview) && (
              <div style={{ display: 'flex', justifyContent: 'center', marginTop: 12 }}>
                <div 
                  className="logo-preview"
                  style={{ position: 'relative', display: 'inline-block' }}
                >
                <img 
                  src={sdvosbLogo ? URL.createObjectURL(sdvosbLogo) : sdvosbLogoPreview} 
                  alt="SDVOSB Logo" 
                  className="preview-image"
                  style={{ maxWidth: 260, height: 'auto', borderRadius: 10, boxShadow: '0 6px 16px rgba(0,0,0,0.08)' }}
                />
                <button
                  type="button"
                  onClick={async () => {
                    try {
                      await apiCall(API_ENDPOINTS.COMPANY_SETTINGS_SDVOSB_LOGO_POST, { method: 'DELETE' });
                    } catch {}
                    setSdvosbLogo(null);
                    setSdvosbLogoPreview('');
                    setSdvosbLogoRemoved(true);
                    // Reset the file input
                    const fileInput = document.getElementById('sdvosb-logo');
                    if (fileInput) {
                      fileInput.value = '';
                    }
                  }}
                  aria-label="Remove SDVOSB Logo"
                  style={{
                    position: 'absolute',
                    top: -10,
                    right: -10,
                    width: 28,
                    height: 28,
                    borderRadius: '50%',
                    backgroundColor: '#ef4444',
                    color: 'white',
                    border: 'none',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    boxShadow: '0 2px 6px rgba(0,0,0,0.15)',
                    cursor: 'pointer'
                  }}
                >
                  <X size={14} />
                </button>
              </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* End User License Agreement (PDF) */}
      <div className="settings-section">
        <div className="settings-section-content">
          <div className="form-group">
            <label>End User License Agreement (PDF)</label>
            <div className="file-upload">
              <input
                type="file"
                id="eula-pdf"
                onChange={(e) => {
                  const f = e.target.files[0];
                  console.log('EULA file input onChange triggered:', {
                    fileSelected: !!f,
                    fileName: f?.name,
                    fileSize: f?.size,
                    fileType: f?.type,
                    filesLength: e.target.files?.length
                  });
                  if (f) {
                    // Validate file type
                    const allowedTypes = ['application/pdf'];
                    const fileExtension = f.name.split('.').pop().toLowerCase();
                    const isAllowedExtension = fileExtension === 'pdf';
                    
                    if (!allowedTypes.includes(f.type) && !isAllowedExtension) {
                      console.log('EULA file validation failed - not a PDF');
                      setValidationErrors(prev => ({
                        ...prev,
                        eulaFile: 'Only PDF format of files are allowed to upload'
                      }));
                      e.target.value = null; // Clear the input
                      setEulaFile(null);
                      setEulaRemoved(false);
                      return;
                    }
                    
                    // Clear any previous errors
                    setValidationErrors(prev => {
                      const updated = { ...prev };
                      delete updated.eulaFile;
                      return updated;
                    });
                    
                    console.log('Setting EULA file in state:', { name: f.name, size: f.size, type: f.type });
                    setEulaFile(f);
                    eulaFileRef.current = f; // Also store in ref for immediate access
                    setEulaRemoved(false);
                    console.log('EULA file state should be updated now');
                  } else {
                    console.log('No file selected in EULA input');
                  }
                }}
                className="file-input"
                accept=".pdf,application/pdf,application/octet-stream"
              />
              <label htmlFor="eula-pdf" className="file-upload-btn">
                <Upload size={16} />
                Choose PDF
              </label>
              <span className="file-name">
                {eulaFile ? eulaFile.name : 'No file chosen'}
              </span>
            </div>
            {validationErrors.eulaFile && (
              <span className="error-message" style={{color: '#dc2626', fontSize: '14px', marginTop: '4px', display: 'block'}}>
                {validationErrors.eulaFile}
              </span>
            )}
            {(eulaFile || eulaUrl) && (
              <div style={{ display: 'flex', justifyContent: 'center', marginTop: 12 }}>
                <div 
                  className="logo-preview"
                  style={{ position: 'relative', display: 'inline-block' }}
                >
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 12,
                    padding: '12px 16px',
                    backgroundColor: '#f7fafc',
                    border: '1px solid #e2e8f0',
                    borderRadius: 10,
                    boxShadow: '0 6px 16px rgba(0,0,0,0.08)',
                    minWidth: 260,
                    maxWidth: 300
                  }}
                >
                  <FileText size={32} style={{ color: '#ef4444', flexShrink: 0 }} />
                  <div style={{ flex: 1, minWidth: 0 }}>
                    {eulaFile ? (
                      <div style={{ fontSize: '14px', fontWeight: '500', color: '#2d3748', wordBreak: 'break-word' }}>
                        {eulaFile.name}
                      </div>
                    ) : (
                      <a 
                        href={eulaUrl} 
                        target="_blank" 
                        rel="noopener noreferrer" 
                        style={{ 
                          fontSize: '14px', 
                          fontWeight: '500', 
                          color: '#2563eb', 
                          textDecoration: 'underline',
                          wordBreak: 'break-word',
                          display: 'block'
                        }}
                      >
                        View current EULA
                      </a>
                    )}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => { 
                    setEulaFile(null); 
                    eulaFileRef.current = null;
                    setEulaUrl(''); 
                    setEulaRemoved(true);
                    // Reset the file input
                    const fileInput = document.getElementById('eula-pdf');
                    if (fileInput) {
                      fileInput.value = '';
                    }
                  }}
                  aria-label="Remove EULA PDF"
                  style={{
                    position: 'absolute',
                    top: -10,
                    right: -10,
                    width: 28,
                    height: 28,
                    borderRadius: '50%',
                    backgroundColor: '#ef4444',
                    color: 'white',
                    border: 'none',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    boxShadow: '0 2px 6px rgba(0,0,0,0.15)',
                    cursor: 'pointer'
                  }}
                >
                  <X size={14} />
                </button>
              </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Terms and Conditions (PDF) - Added to all proposal PDFs */}
      <div className="settings-section">
        <div className="settings-section-content">
          <div className="form-group">
            <label>Terms and Conditions (PDF)</label>
            <p style={{ fontSize: '14px', color: '#666', marginTop: '4px', marginBottom: '12px' }}>
              This PDF will be automatically appended to every generated proposal PDF after the pricing page.
            </p>
            <div className="file-upload">
              <input
                type="file"
                id="terms-and-conditions-pdf"
                onChange={(e) => {
                  const f = e.target.files[0];
                  if (f) {
                    // Validate file type
                    const allowedTypes = ['application/pdf'];
                    const fileExtension = f.name.split('.').pop().toLowerCase();
                    const isAllowedExtension = fileExtension === 'pdf';
                    
                    if (!allowedTypes.includes(f.type) && !isAllowedExtension) {
                      setValidationErrors(prev => ({
                        ...prev,
                        termsAndConditionsFile: 'Only PDF format of files are allowed to upload'
                      }));
                      e.target.value = null; // Clear the input
                      setTermsAndConditionsFile(null);
            termsAndConditionsFileRef.current = null;
                      termsAndConditionsFileRef.current = null;
                      setTermsAndConditionsRemoved(false);
                      return;
                    }
                    
                    // Clear any previous errors
                    setValidationErrors(prev => {
                      const updated = { ...prev };
                      delete updated.termsAndConditionsFile;
                      return updated;
                    });
                    
                    console.log('Terms and Conditions file selected:', f.name, f.size, f.type);
                    setTermsAndConditionsFile(f);
                    termsAndConditionsFileRef.current = f; // Also store in ref for immediate access
                    setTermsAndConditionsRemoved(false);
                  } else {
                    console.log('No file selected in Terms and Conditions input');
                  }
                }}
                className="file-input"
                accept=".pdf,application/pdf,application/octet-stream"
              />
              <label htmlFor="terms-and-conditions-pdf" className="file-upload-btn">
                <Upload size={16} />
                Choose PDF
              </label>
              <span className="file-name">
                {termsAndConditionsFile ? termsAndConditionsFile.name : 'No file chosen'}
              </span>
            </div>
            {validationErrors.termsAndConditionsFile && (
              <span className="error-message" style={{color: '#dc2626', fontSize: '14px', marginTop: '4px', display: 'block'}}>
                {validationErrors.termsAndConditionsFile}
              </span>
            )}
            {(termsAndConditionsFile || termsAndConditionsUrl) && (
              <div style={{ display: 'flex', justifyContent: 'center', marginTop: 12 }}>
                <div 
                  className="logo-preview"
                  style={{ position: 'relative', display: 'inline-block' }}
                >
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 12,
                    padding: '12px 16px',
                    backgroundColor: '#f7fafc',
                    border: '1px solid #e2e8f0',
                    borderRadius: 10,
                    boxShadow: '0 6px 16px rgba(0,0,0,0.08)',
                    minWidth: 260,
                    maxWidth: 300
                  }}
                >
                  <FileText size={32} style={{ color: '#ef4444', flexShrink: 0 }} />
                  <div style={{ flex: 1, minWidth: 0 }}>
                    {termsAndConditionsFile ? (
                      <div style={{ fontSize: '14px', fontWeight: '500', color: '#2d3748', wordBreak: 'break-word' }}>
                        {termsAndConditionsFile.name}
                      </div>
                    ) : (
                      <a 
                        href={termsAndConditionsUrl} 
                        target="_blank" 
                        rel="noopener noreferrer" 
                        style={{ 
                          fontSize: '14px', 
                          fontWeight: '500', 
                          color: '#2563eb', 
                          textDecoration: 'underline',
                          wordBreak: 'break-word',
                          display: 'block'
                        }}
                      >
                        View current Terms and Conditions
                      </a>
                    )}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => { 
                    setTermsAndConditionsFile(null);
                    termsAndConditionsFileRef.current = null;
                    setTermsAndConditionsUrl(''); 
                    setTermsAndConditionsRemoved(true);
                    // Reset the file input
                    const fileInput = document.getElementById('terms-and-conditions-pdf');
                    if (fileInput) {
                      fileInput.value = '';
                    }
                  }}
                  aria-label="Remove Terms and Conditions PDF"
                  style={{
                    position: 'absolute',
                    top: -10,
                    right: -10,
                    width: 28,
                    height: 28,
                    borderRadius: '50%',
                    backgroundColor: '#ef4444',
                    color: 'white',
                    border: 'none',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    boxShadow: '0 2px 6px rgba(0,0,0,0.15)',
                    cursor: 'pointer'
                  }}
                >
                  <X size={14} />
                </button>
              </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Footer Text Sections */}
      <div className="settings-section">
        <div className="settings-section-content">
          <div className="form-row">
            <div className="form-group">
              <label>Footer Text (Left)</label>
              <input
                type="text"
                value={companyData.footerTextLeft}
                onChange={(e) => setCompanyData({...companyData, footerTextLeft: e.target.value})}
                className="form-input"
              />
            </div>
            <div className="form-group">
              <label>Footer Text (Right)</label>
              <input
                type="text"
                value={companyData.footerTextRight}
                onChange={(e) => setCompanyData({...companyData, footerTextRight: e.target.value})}
                className="form-input"
              />
            </div>
          </div>
        </div>
      </div>

      {/* Sales Personnel Section */}
      <div className="settings-section">
        <div className="settings-section-header">
          <div className="settings-section-title">
            Sales Personnel
          </div>
          <button onClick={addSalesPerson} className="add-sales-btn">
            <Plus size={16} />
            Add Sales Person
          </button>
        </div>
        {validationErrors.salesPersonnel && (
          <div style={{ 
            marginBottom: 16, 
            padding: '12px 16px', 
            backgroundColor: '#fef2f2', 
            border: '1px solid #fecaca', 
            borderRadius: '8px', 
            color: '#dc2626',
            fontSize: '14px',
            fontWeight: '500'
          }}>
            {validationErrors.salesPersonnel}
          </div>
        )}
        <div className="settings-section-content">
          {salesPersonnel.map((person, idx) => (
            <div key={person.id || idx} className="sales-person-card">
              <div className="sales-person-header">
                {(() => {
                  const displayNumber = person.is_new ? null : salesPersonnel.filter((p, i) => !p.is_new && i <= idx).length;
                  return (
                    <h4>
                      {person.is_new ? 'Sales Person (New)' : `Sales Person #${displayNumber}`}
                    </h4>
                  );
                })()}
                <div className="sales-person-actions">
                  {person.is_default ? (
                    <span className="default-badge">Default</span>
                  ) : (
                    <button 
                      onClick={() => setDefaultSalesPerson(person.id)}
                      className="set-default-btn"
                    >
                      Set as Default
                    </button>
                  )}
                  <button 
                    onClick={() => removeSalesPerson(person.id)}
                    className="remove-btn"
                  >
                    <Trash2 size={16} />
                  </button>
                </div>
              </div>
              <div className="sales-person-form">
                <div className="form-row">
                  <div className="form-group">
                    <label>Name *</label>
                    <input
                      type="text"
                      value={person.name}
                      onChange={(e) => {
                        updateSalesPerson(person.id, 'name', e.target.value);
                        // Clear error when user starts typing
                        const errorKey = `salesPerson_${person.id}_name`;
                        if (validationErrors[errorKey]) {
                          setValidationErrors({...validationErrors, [errorKey]: undefined});
                        }
                      }}
                      onBlur={(e) => {
                        const errorKey = `salesPerson_${person.id}_name`;
                        const errors = {...validationErrors};
                        if (!e.target.value?.trim()) {
                          errors[errorKey] = 'Name is required';
                        } else {
                          delete errors[errorKey];
                        }
                        setValidationErrors(errors);
                      }}
                      className={`form-input ${validationErrors[`salesPerson_${person.id}_name`] ? 'error' : ''}`}
                      style={validationErrors[`salesPerson_${person.id}_name`] ? {borderColor: '#dc2626'} : {}}
                    />
                    {validationErrors[`salesPerson_${person.id}_name`] && (
                      <span className="error-message" style={{color: '#dc2626', fontSize: '14px', marginTop: '4px', display: 'block'}}>
                        {validationErrors[`salesPerson_${person.id}_name`]}
                      </span>
                    )}
                  </div>
                  <div className="form-group">
                    <label>Email *</label>
                    <input
                      type="email"
                      value={person.email}
                      onChange={(e) => {
                        updateSalesPerson(person.id, 'email', e.target.value);
                        // Clear error when user starts typing
                        const errorKey = `salesPerson_${person.id}_email`;
                        if (validationErrors[errorKey]) {
                          setValidationErrors({...validationErrors, [errorKey]: undefined});
                        }
                      }}
                      onBlur={(e) => {
                        const errorKey = `salesPerson_${person.id}_email`;
                        const errors = {...validationErrors};
                        if (!e.target.value?.trim()) {
                          errors[errorKey] = 'Email is required';
                        } else if (!validateEmail(e.target.value)) {
                          errors[errorKey] = 'Please enter a valid email address';
                        } else {
                          delete errors[errorKey];
                        }
                        setValidationErrors(errors);
                      }}
                      className={`form-input ${validationErrors[`salesPerson_${person.id}_email`] ? 'error' : ''}`}
                      style={validationErrors[`salesPerson_${person.id}_email`] ? {borderColor: '#dc2626'} : {}}
                    />
                    {validationErrors[`salesPerson_${person.id}_email`] && (
                      <span className="error-message" style={{color: '#dc2626', fontSize: '14px', marginTop: '4px', display: 'block'}}>
                        {validationErrors[`salesPerson_${person.id}_email`]}
                      </span>
                    )}
                  </div>
                </div>
                <div className="form-row">
                  <div className="form-group">
                    <label>Phone</label>
                    <input
                      type="tel"
                      value={person.phone}
                      onChange={(e) => updateSalesPerson(person.id, 'phone', e.target.value)}
                      className="form-input"
                      placeholder="(555) 123-4567"
                    />
                  </div>
                  <div className="form-group">
                    <label>Extension</label>
                    <input
                      type="text"
                      value={String(person.phone_ext || '').replace(/\D/g, '')}
                      onChange={(e) => {
                        const digits = e.target.value.replace(/\D/g, '').slice(0, 5);
                        updateSalesPerson(person.id, 'phone_ext', digits);
                      }}
                      onKeyDown={(e) => {
                        const allowed = ['Backspace', 'Delete', 'ArrowLeft', 'ArrowRight', 'Tab'];
                        if (!allowed.includes(e.key) && /\D/.test(e.key)) {
                          e.preventDefault();
                        }
                      }}
                      className="form-input"
                      placeholder="123"
                      inputMode="numeric"
                      maxLength={5}
                    />
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Bottom Actions: Save Changes */}
      <div style={{ 
        display: 'flex', 
        justifyContent: 'flex-end', 
        gap: 12, 
        marginTop: 24, 
        marginBottom: 24, 
        padding: '12px 0', 
        borderTop: '1px solid #eef2f7' 
      }}>
        <button
          type="button"
          className="create-btn gradient-btn"
          onClick={handleSave}
          disabled={saving}
          style={{ 
            opacity: saving ? 0.7 : 1,
            cursor: saving ? 'not-allowed' : 'pointer',
            display: 'flex',
            alignItems: 'center',
            gap: 8
          }}
        >
          {saving ? (
            <Loader2 size={16} className="animate-spin" />
          ) : (
            <Save size={16} />
          )}
          {saving ? 'Saving...' : 'Save Changes'}
        </button>
      </div>

      {/* Move to Top - compact button, only visible near page end */}
      {showBottomToTop && (
        <div style={{ position: 'sticky', bottom: 8, display: 'flex', justifyContent: 'flex-end', paddingRight: 8, zIndex: 10 }}>
          <button
            type="button"
            aria-label="Move to top"
            title="Move to top"
            onClick={() => {
              try {
                const el = document.querySelector('.main-content');
                if (el && typeof el.scrollTo === 'function') {
                  el.scrollTo({ top: 0, behavior: 'smooth' });
                } else {
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }
              } catch (_) {
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }
            }}
            className="btn-save-gradient"
            style={{ width: 44, height: 44, borderRadius: 10, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', padding: 0, boxShadow: '0 8px 24px rgba(0,0,0,0.12)' }}
          >
            <ArrowUp size={18} />
          </button>
        </div>
      )}
        </>
      )}
    </>
  );
};

export default CompanySettings;


