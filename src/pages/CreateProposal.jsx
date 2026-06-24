import React, { useEffect, useMemo, useRef, useState, useCallback } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import ReactQuill from 'react-quill';
import 'react-quill/dist/quill.snow.css';
import { Plus, Search, Calendar, Upload, Trash2, ArrowUp, ArrowDown, FileText, Download as DownloadIcon, Eye, Loader2, CheckCircle, BarChart2, Send } from 'lucide-react';
import { apiCall, API_ENDPOINTS, buildStorageUrl } from '../config/api';
import { openPdfSmart } from '../utils/pdf';
import { formatDate } from '../utils/dateUtils';
import { useProposals } from '../context/ProposalsContext';

// Available logo variations (matching backend LogoVariation enum)
const LOGO_VARIATIONS = [
  { value: 'Primary Logo (Primary)', label: 'Primary Logo (Primary)', backendValue: 'primary' },
  { value: 'Vertical White', label: 'Vertical White', backendValue: 'vertical_white' },
  { value: 'Just Logo', label: 'Just Logo', backendValue: 'just_logo' },
  { value: 'SDVOSB Logo', label: 'SDVOSB Logo', backendValue: 'sdvosb' },
];

// Map backend enum values to frontend display values
const mapBackendToFrontendLogoVariation = (backendValue) => {
  if (!backendValue) return 'Primary Logo (Primary)';
  const normalized = String(backendValue).trim().toLowerCase();
  const variation = LOGO_VARIATIONS.find(v => v.backendValue === normalized);
  return variation ? variation.value : 'Primary Logo (Primary)';
};

// Map frontend display values to backend enum values
const mapFrontendToBackendLogoVariation = (frontendValue) => {
  if (!frontendValue) return 'primary';
  const variation = LOGO_VARIATIONS.find(v => v.value === frontendValue);
  return variation ? variation.backendValue : 'primary';
};

const CreateProposal = ({ initialApiData }) => {
  const { invalidateProposals } = useProposals();
  const initialProposalData = {
    title: '',
    clientCompany: '',
    clientPOCTitle: '',
    clientPOCPhone: '',
    clientPOCPhoneExt: '',
    logoVariation: 'Primary Logo (Primary)',
    proposalNumber: '',
    clientPOC: '',
    clientPOCEmail: '',
    validTill: '',
    salesPerson: '',
    clientLogo: '',
    includeExecutiveSummary: true,
    includeCustomProposalSections: true,
    includeProjectSummary: true,
    includeOurProvenProcess: false,
    includeInvestmentTable: true,
    includeExtraInformation: true
  };
  const [proposalData, setProposalData] = useState(initialProposalData);
  // Refs to store latest values for auto-save (updated synchronously)
  const proposalDataRef = useRef(proposalData);
  const executiveSummaryRef = useRef({
    situation: '',
    desiredFutureState: '',
    challenge: '',
    ourRecommendation: ''
  });
  const projectSummaryRef = useRef('');
  
  // Helper function to generate default extra information with validTill date if available
  const getDefaultExtraInformation = (validTillDate = null) => {
    const dateStr = validTillDate ? formatDate(validTillDate) : '[Date]';
    return `<ul>
<li>Included is a 2 year Warranty and 1 year complimentary inspection</li>
<li>Special Price: Only valid if PO received by ${dateStr}</li>
<li>Delivery: 8-10 weeks from ARO</li>
</ul>`;
  };
  
  const extraInformationRef = useRef(getDefaultExtraInformation());
  const investmentRowsRef = useRef([]);
  const personnelRef = useRef([]);
  const sectionsRef = useRef([]);

  const [executiveSummary, setExecutiveSummary] = useState({
    situation: '',
    desiredFutureState: '',
    challenge: '',
    ourRecommendation: ''
  });

  const [projectSummary, setProjectSummary] = useState('');
  const [extraInformation, setExtraInformation] = useState(getDefaultExtraInformation());
  const validTillInputRef = useRef(null);
  const validTillDatePickerRef = useRef(null);
  
  // Helper function to convert ISO date (yyyy-mm-dd) to mm-dd-yyyy format
  // Parsed manually (not via new Date) to avoid timezone-related off-by-one issues
  const formatDateToMMDDYYYY = (isoDate) => {
    if (!isoDate) return '';
    
    try {
      // Support both "yyyy-mm-dd" and "yyyy-mm-ddTHH:MM:SS" by stripping time
      const datePart = String(isoDate).split('T')[0];
      const parts = datePart.split('-');
      if (parts.length !== 3) return '';

      const year = parseInt(parts[0], 10);
      const month = parseInt(parts[1], 10);
      const day = parseInt(parts[2], 10);

      if (
        !Number.isFinite(year) ||
        !Number.isFinite(month) ||
        !Number.isFinite(day) ||
        month < 1 || month > 12 ||
        day < 1 || day > 31
      ) {
        return '';
      }

      const monthStr = String(month).padStart(2, '0');
      const dayStr = String(day).padStart(2, '0');
      return `${monthStr}-${dayStr}-${year}`;
    } catch {
      return '';
    }
  };
  
  // Helper function to convert mm-dd-yyyy to ISO date (yyyy-mm-dd)
  const parseMMDDYYYYToISO = (mmddyyyy) => {
    if (!mmddyyyy) return '';
    // Remove any non-digit characters except dashes
    const cleaned = mmddyyyy.replace(/[^\d-]/g, '');
    // Match mm-dd-yyyy pattern
    const match = cleaned.match(/^(\d{1,2})-(\d{1,2})-(\d{4})$/);
    if (!match) return '';
    const [, month, day, year] = match;
    const monthNum = parseInt(month, 10);
    const dayNum = parseInt(day, 10);
    const yearNum = parseInt(year, 10);
    
    // Validate month and day
    if (monthNum < 1 || monthNum > 12 || dayNum < 1 || dayNum > 31) return '';
    
    // Create date and validate
    const date = new Date(yearNum, monthNum - 1, dayNum);
    if (date.getFullYear() !== yearNum || date.getMonth() !== monthNum - 1 || date.getDate() !== dayNum) {
      return ''; // Invalid date
    }
    
    return date.toISOString().slice(0, 10); // Return yyyy-mm-dd
  };
  const formRef = useRef(null);

  // New state aligned to API schema
  const initialInvestmentRows = [];
  const initialPersonnel = [];
  const initialSections = [];

  const [investmentRows, setInvestmentRows] = useState(initialInvestmentRows);
  const [newCustomRowType, setNewCustomRowType] = useState('service');
  const [personnel, setPersonnel] = useState(initialPersonnel);
  const [sections, setSections] = useState(initialSections);
  
  // Update refs whenever state changes (backup - helper functions update refs synchronously)
  useEffect(() => {
    proposalDataRef.current = proposalData;
  }, [proposalData]);
  
  useEffect(() => {
    executiveSummaryRef.current = executiveSummary;
  }, [executiveSummary]);
  
  useEffect(() => {
    projectSummaryRef.current = projectSummary;
  }, [projectSummary]);
  
  useEffect(() => {
    extraInformationRef.current = extraInformation;
  }, [extraInformation]);
  
  useEffect(() => {
    investmentRowsRef.current = investmentRows;
  }, [investmentRows]);
  
  useEffect(() => {
    personnelRef.current = personnel;
  }, [personnel]);
  
  useEffect(() => {
    sectionsRef.current = sections;
  }, [sections]);
  // Proven process now uses image from Company Settings only (no legacy text)
  const [provenProcessImageUrl, setProvenProcessImageUrl] = useState('');
  const [showSectionForm, setShowSectionForm] = useState(false);
  // Default new section title
  const [newSectionTitle, setNewSectionTitle] = useState('Products');
  // Default new proposal sections to "Product Showcase"
  const [newSectionType, setNewSectionType] = useState('showcase');
  const [newSectionContent, setNewSectionContent] = useState('');
  const [catalogProducts, setCatalogProducts] = useState([]);
  const [salesPeople, setSalesPeople] = useState([]);
  

  // Auto-save state
  const [isSaving, setIsSaving] = useState(false);
  const [lastSaveTime, setLastSaveTime] = useState(null);
  const autoSaveTimerRef = useRef(null);
  const autoSaveDebounceRef = useRef(null);
  const isCreatingProposalRef = useRef(false); // Track if proposal creation is in progress
  const proposalCreationPromiseRef = useRef(null); // Store the creation promise to prevent duplicates
  const sourceProposalIdRef = useRef(null); // Store proposal ID synchronously to avoid race conditions
  
  // Validators (kept for validation before sending, not for display)
  const validateRequired = (v) => {
    if (v == null) return 'Required';
    const s = String(v).trim();
    return s ? '' : 'Required';
  };
  // Helper function to check if a string contains only alphanumeric characters and spaces
  // Note: Supports both uppercase (A-Z) and lowercase (a-z) letters
  const isTitleValid = (str) => {
    if (!str || typeof str !== 'string') return false;
    const trimmed = str.trim();
    if (!trimmed) return false;
    
    // Check if string contains ONLY alphanumeric characters and spaces
    // This will catch emojis, special characters, and any other non-alphanumeric characters
    // Supports both uppercase (A-Z) and lowercase (a-z) letters
    const alphanumericOnly = /^[a-zA-Z0-9\s]+$/.test(trimmed);
    
    if (!alphanumericOnly) return false;
    
    // Must have at least 2 alphabets (uppercase or lowercase)
    const alphabetCount = (trimmed.match(/[a-zA-Z]/g) || []).length;
    if (alphabetCount < 2) return false;
    
    return true;
  };

  const validateTitle = (v) => {
    if (v == null) return 'Required';
    const s = String(v).trim();
    if (!s) return 'Required';
    
    // Remove spaces for validation check
    const withoutSpaces = s.replace(/\s+/g, '');
    if (!withoutSpaces) return 'Required';
    
    // Use the helper function to validate
    if (!isTitleValid(s)) {
      return 'Proposal title should be entered in alphabets as well as using alpha numeric value';
    }
    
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
    {
      const noSpaces = s.replace(/\s+/g, '');
      const emojiOnlyRegex = /^[\u{1F300}-\u{1F9FF}\u{2600}-\u{26FF}\u{2700}-\u{27BF}\u{1F600}-\u{1F64F}\u{1F680}-\u{1F6FF}\u{1F1E0}-\u{1F1FF}\u{1F900}-\u{1F9FF}\u{1FA00}-\u{1FA6F}\u{1FA70}-\u{1FAFF}\u{2190}-\u{21FF}\u{2300}-\u{23FF}\u{2B50}-\u{2B55}\u{FE00}-\u{FE0F}\u{200D}\u{20E3}\u{E000}-\u{F8FF}]+$/u;
      if (noSpaces && emojiOnlyRegex.test(noSpaces)) return 'Client company should not be only emojis';
    }
    {
      const containsEmoji = /[\u{1F300}-\u{1F9FF}\u{2600}-\u{26FF}\u{2700}-\u{27BF}\u{1F600}-\u{1F64F}\u{1F680}-\u{1F6FF}\u{1F1E0}-\u{1F1FF}\u{1F900}-\u{1F9FF}\u{1FA00}-\u{1FA6F}\u{1FA70}-\u{1FAFF}\u{2190}-\u{21FF}\u{2300}-\u{23FF}\u{2B50}-\u{2B55}\u{FE00}-\u{FE0F}\u{200D}\u{20E3}\u{E000}-\u{F8FF}]/u.test(s);
      const containsDigit = /\d/.test(s);
      if (containsEmoji && containsDigit) return 'Client company should not contain emojis with numbers';
    }
    if (!/[a-zA-Z0-9]/.test(s)) return 'Client company should not be only special characters';
    return '';
  };

  // Auto-save function
  const autoSave = async (immediate = false) => {
    // Use ref for synchronous check (state updates are async)
    const currentProposalId = sourceProposalIdRef.current || sourceProposalId;
    
    // Skip autosave if user is preparing a revision - we don't want to save changes to the base proposal
    if (isPreparingRevisionRef.current) {
      console.log('Auto-save skipped: Preparing new revision (changes will be saved only when revision is created)');
      return;
    }
    
    console.log('Auto-save called:', { 
      immediate, 
      sourceProposalId, 
      refValue: sourceProposalIdRef.current,
      currentProposalId,
      isCreating: isCreatingProposalRef.current
    });
    
    // If proposal already exists, proceed with normal auto-save (PATCH/PUT)
    if (currentProposalId) {
      // Check if we're editing a revision
      const isRevision = currentRevisionNumber !== null && currentRevisionNumber !== undefined;
      
      console.log('Auto-save: Proposal exists, using PATCH/PUT', { 
        proposalId: currentProposalId, 
        isRevision, 
        revisionNumber: currentRevisionNumber 
      });
      
      // Clear existing debounce timer (this cancels any pending save)
      if (autoSaveDebounceRef.current) {
        clearTimeout(autoSaveDebounceRef.current);
        autoSaveDebounceRef.current = null;
      }
      
      const performSave = async () => {
        if (isSaving) {
          console.log('Auto-save skipped: Already saving');
          return;
        }
        
        // Re-check revision number inside performSave to get latest state value
        // (state might have changed between when autosave was called and when performSave runs)
        const latestRevisionNumber = currentRevisionNumber;
        const isEditingRevision = latestRevisionNumber !== null && latestRevisionNumber !== undefined;
        
        // Validate title before updating (prevent saving invalid titles) - ALWAYS validate if title is provided
        const currentTitle = proposalDataRef.current?.title || '';
        const titleStr = String(currentTitle || '').trim();
        
        // If title is provided, it MUST be valid (no emojis, alphanumeric only, at least 2 alphabets)
        if (titleStr && titleStr.length > 0) {
          if (!isTitleValid(titleStr)) {
            console.log('Auto-save skipped: Title is invalid (update check)', { title: titleStr });
            return; // Don't update proposal with invalid title
          }
        }
        
        // Validate email format if email is provided
        const emailRegex = /.+@.+\..+/;
        const currentEmail = proposalDataRef.current?.clientPOCEmail || '';
        const emailStr = String(currentEmail || '').trim();
        
        if (emailStr && emailStr.length > 0) {
          if (!emailRegex.test(emailStr)) {
            console.log('Auto-save skipped: Email format is invalid (update check)', { email: emailStr });
            return; // Don't update proposal with invalid email format
          }
        }
        
        setIsSaving(true);
        try {
          const cleanedPayload = buildCleanedPayload();
          
          // For revisions, we need to wrap the payload in ProposalRevisionCreate format
          if (isEditingRevision) {
            const revisionPayload = {
              data: cleanedPayload,
              revision_notes: revisionNotes || loadedRevisionNotes || undefined,
            };
            
            // Revisions endpoint expects JSON body, not FormData
            console.log('Auto-save: Calling revision UPDATE endpoint', { 
              proposalId: currentProposalId, 
              revisionNumber: latestRevisionNumber,
              endpoint: API_ENDPOINTS.PROPOSAL_REVISION_UPDATE(currentProposalId, latestRevisionNumber)
            });
            
            await apiCall(API_ENDPOINTS.PROPOSAL_REVISION_UPDATE(currentProposalId, latestRevisionNumber), {
              method: 'PUT',
              headers: {
                'Content-Type': 'application/json',
              },
              body: JSON.stringify(revisionPayload),
            });
            
            console.log('Auto-save: Revision UPDATE call successful');
          } else {
            // Regular proposal update (non-revision) - always use PUT multipart
            const fd = new FormData();
            const payloadWithDeletes = { ...cleanedPayload };
            
            // Include explicit delete flag if user removed the logo
            const shouldDeleteLogo = removeClientLogoRef.current || removeClientLogo;
            if (shouldDeleteLogo) {
              payloadWithDeletes.delete_client_logo = true;
                fd.append('delete_client_logo', 'true');
              }
            
            fd.append('data', JSON.stringify(payloadWithDeletes));
            
            // Attach client logo file if available
              try {
                const logoInput = document.querySelector('input[name="client_logo_file"]');
                const logoFile = logoInput && logoInput.files ? logoInput.files[0] : null;
                if (logoFile) {
                  fd.append('client_logo_file', logoFile);
                } else if (clientLogoB64 && /^data:image\//.test(clientLogoB64)) {
                  const res = await fetch(clientLogoB64);
                  const blob = await res.blob();
                  fd.append('client_logo_file', new File([blob], 'client_logo.png', { type: blob.type || 'image/png' }));
                }
              } catch {}
              
            await apiCall(API_ENDPOINTS.UPDATE_PROPOSAL(currentProposalId), {
                method: 'PUT',
                body: fd,
              });
            
            if (shouldDeleteLogo) {
              setRemoveClientLogo(false);
              removeClientLogoRef.current = false;
            }
          }
          
          // Invalidate and refresh proposals/revisions cache so Dashboard reflects every change
          try {
            invalidateProposals();
          } catch (_) {}
          setLastSaveTime(new Date());
          console.log(`Auto-save successful (updated ${isRevision ? 'revision' : 'proposal'})`);
        } catch (err) {
          console.error('Auto-save failed:', err);
        } finally {
          setIsSaving(false);
        }
      };
      
      if (immediate) {
        return performSave(); // Return promise for immediate saves
      } else {
        autoSaveDebounceRef.current = setTimeout(() => {
          autoSaveDebounceRef.current = null;
          performSave();
        }, 300);
        return Promise.resolve(); // Return resolved promise for debounced saves
      }
    }
    
    // For new proposals - require valid email and valid title before creating
    // Check if we have a valid email address
    const emailRegex = /.+@.+\..+/;
    const currentEmail = proposalDataRef.current?.clientPOCEmail || '';
    const hasValidEmail = currentEmail && emailRegex.test(String(currentEmail).trim());
    
    if (!hasValidEmail) {
      console.log('Auto-save skipped: Valid email required before creating proposal', { email: currentEmail });
      return; // Don't create proposal until valid email is entered
    }
    
    // Validate title before creating proposal - ALWAYS validate if title is provided
    const currentTitle = proposalDataRef.current?.title || '';
    const titleStr = String(currentTitle || '').trim();
    
    // If title is provided, it MUST be valid (no emojis, alphanumeric only, at least 2 alphabets)
    if (titleStr && titleStr.length > 0) {
      if (!isTitleValid(titleStr)) {
        console.log('Auto-save skipped: Title is invalid', { title: titleStr });
        return; // Don't create proposal with invalid title
      }
    }
    
    // CRITICAL: Check if creation is in progress BEFORE setting up debounce
    // This prevents multiple debounced saves from queuing
    if (isCreatingProposalRef.current) {
      console.log('Auto-save skipped: Proposal creation already in progress');
      return;
    }
    
    // If there's already a pending debounced save, don't create another one
    if (autoSaveDebounceRef.current) {
      console.log('Auto-save skipped: Already have a pending save queued');
      return;
    }
    
    // Set up the debounced save
    const performSave = async () => {
      // Final check: if proposal was created while we were waiting, skip creation
      // Use ref for synchronous check
      const checkProposalId = sourceProposalIdRef.current || sourceProposalId;
      if (checkProposalId) {
        console.log('Auto-save: Proposal exists now, will use PATCH/PUT instead');
        // Actually, if proposal exists now, we should update it instead
        // But since we're in the new proposal path, let's just skip this save
        // The next auto-save will use the update path
        return;
      }
      
      // Final check: if creation started while we were waiting, skip
      if (isCreatingProposalRef.current) {
        console.log('Auto-save skipped: Proposal creation started while waiting');
        return;
      }
      
      // Re-check email validity before creating (in case it changed)
      const emailCheck = proposalDataRef.current?.clientPOCEmail || '';
      const emailValid = emailCheck && emailRegex.test(String(emailCheck).trim());
      if (!emailValid) {
        console.log('Auto-save skipped: Valid email required (email check failed)', { email: emailCheck });
        isCreatingProposalRef.current = false; // Clear flag since we're not creating
        return;
      }
      
      // Re-validate title before creating (in case it changed) - ALWAYS validate if title is provided
      const titleCheck = proposalDataRef.current?.title || '';
      const titleCheckStr = String(titleCheck || '').trim();
      
      // If title is provided, it MUST be valid (no emojis, alphanumeric only, at least 2 alphabets)
      if (titleCheckStr && titleCheckStr.length > 0) {
        if (!isTitleValid(titleCheckStr)) {
          console.log('Auto-save skipped: Title is invalid (final check)', { title: titleCheckStr });
          isCreatingProposalRef.current = false;
          return;
        }
      }
      
      if (isSaving) {
        console.log('Auto-save skipped: Already saving');
        return;
      }
      
      // ATOMIC CHECK-AND-SET: Set flag immediately to prevent other saves
      if (isCreatingProposalRef.current) {
        console.log('Auto-save skipped: Another creation already started');
        return;
      }
      
      // Set flag synchronously BEFORE any async operations
      isCreatingProposalRef.current = true;
      console.log('Auto-save: Creating new proposal (POST - valid email entered)...', { 
        hasProposalId: !!sourceProposalIdRef.current,
        proposalIdState: sourceProposalId,
        email: emailCheck
      });
      
      setIsSaving(true);
      try {
        const cleanedPayload = buildCleanedPayload();
        const fd = new FormData();
        fd.append('data', JSON.stringify(cleanedPayload));
        
        // Attach client logo file if available
        try {
          const logoInput = document.querySelector('input[name="client_logo_file"]');
          const logoFile = logoInput && logoInput.files ? logoInput.files[0] : null;
          if (logoFile) {
            fd.append('client_logo_file', logoFile);
          } else if (clientLogoB64 && /^data:image\//.test(clientLogoB64)) {
            const res = await fetch(clientLogoB64);
            const blob = await res.blob();
            fd.append('client_logo_file', new File([blob], 'client_logo.png', { type: blob.type || 'image/png' }));
          }
        } catch {}
        
        // Create proposal (POST - only called once on first field change)
        const created = await apiCall(API_ENDPOINTS.CREATE_PROPOSAL, {
          method: 'POST',
          body: fd,
        });
        
        // Set sourceProposalId so future auto-saves will update instead of create
        // Update both ref (synchronously) and state (for UI)
        // Response structure: { proposal: { id: ... }, data: ..., client_logo_url: ... }
        const proposalId = created?.proposal?.id || created?.id;
        if (proposalId) {
          const proposalIdStr = String(proposalId);
          sourceProposalIdRef.current = proposalIdStr; // Update ref immediately (synchronous)
          setSourceProposalId(proposalIdStr); // Update state (for UI)
          console.log('Auto-save: Proposal created successfully', { proposalId: proposalIdStr, response: created });
          console.log('Auto-save: All subsequent changes will use PATCH/PUT');
          
          // Update URL to include sourceId for data persistence on refresh
          try {
            const currentUrl = new URL(window.location.href);
            const currentParams = new URLSearchParams(currentUrl.search);
            // Only update if sourceId is not already in URL (to avoid unnecessary navigation)
            if (!currentParams.has('sourceId') || currentParams.get('sourceId') !== proposalIdStr) {
              currentParams.set('sourceId', proposalIdStr);
              const newUrl = `${currentUrl.pathname}?${currentParams.toString()}`;
              // Use replaceState to update URL without page reload and without adding to history
              window.history.replaceState({}, '', newUrl);
              console.log('Auto-save: URL updated with sourceId for data persistence:', newUrl);
            }
          } catch (urlErr) {
            console.warn('Auto-save: Failed to update URL with sourceId:', urlErr);
          }
          
          // Update proposal number from response if available (auto-generated by backend)
          const proposalNumber = created?.proposal?.proposal_number || created?.data?.header?.proposal_number || created?.proposal_number;
          if (proposalNumber) {
            updateProposalData({
              ...proposalDataRef.current,
              proposalNumber: String(proposalNumber)
            });
            console.log('Auto-save: Proposal number auto-generated:', proposalNumber);
          }
          
          // Cancel any pending debounced saves - they will be re-triggered with the new proposal ID
          // and will use PATCH/PUT instead of POST
          if (autoSaveDebounceRef.current) {
            clearTimeout(autoSaveDebounceRef.current);
            autoSaveDebounceRef.current = null;
            console.log('Auto-save: Cancelled pending debounced saves (proposal now exists)');
          }
        } else {
          console.error('Auto-save: Failed to extract proposal ID from response', { created });
        }
        
        // Reset removeClientLogo flag after successful create
        if (removeClientLogo) {
          setRemoveClientLogo(false);
        }
        
        setLastSaveTime(new Date());
        console.log('Auto-save successful (created new proposal)');
      } catch (createErr) {
        console.error('Proposal creation failed:', createErr);
        // Clear flag on error so user can retry
        isCreatingProposalRef.current = false;
        throw createErr;
      } finally {
        setIsSaving(false);
        // Clear flag after a short delay to prevent immediate retries
        setTimeout(() => {
          isCreatingProposalRef.current = false;
        }, 100);
      }
    };
    
    if (immediate) {
      performSave();
    } else {
      // Set debounce timer - but we already checked above that there isn't one
      autoSaveDebounceRef.current = setTimeout(() => {
        autoSaveDebounceRef.current = null;
        performSave();
      }, 300);
    }
  };

  // Helper functions to update both ref and state synchronously
  const updateProposalData = (updater) => {
    const newData = typeof updater === 'function' ? updater(proposalDataRef.current) : updater;
    proposalDataRef.current = newData;
    setProposalData(newData);
  };
  
  const updateExecutiveSummary = (updater) => {
    const newData = typeof updater === 'function' ? updater(executiveSummaryRef.current) : updater;
    executiveSummaryRef.current = newData;
    setExecutiveSummary(newData);
  };
  
  const updateProjectSummary = (value) => {
    projectSummaryRef.current = value;
    setProjectSummary(value);
  };
  
  const updateExtraInformation = (value) => {
    extraInformationRef.current = value;
    setExtraInformation(value);
  };
  
  const updateInvestmentRows = (updater) => {
    const newData = typeof updater === 'function' ? updater(investmentRowsRef.current) : updater;
    investmentRowsRef.current = newData;
    setInvestmentRows(newData);
  };
  
  const updatePersonnel = (updater) => {
    const newData = typeof updater === 'function' ? updater(personnelRef.current) : updater;
    personnelRef.current = newData;
    setPersonnel(newData);
  };
  
  const updateSections = (updater) => {
    const newData = typeof updater === 'function' ? updater(sectionsRef.current) : updater;
    sectionsRef.current = newData;
    setSections(newData);
  };

  // Handle field blur - trigger immediate auto-save
  const handleFieldBlur = () => {
    autoSave(true);
  };

  // Cleanup auto-save timer on unmount
  useEffect(() => {
    return () => {
      if (autoSaveDebounceRef.current) {
        clearTimeout(autoSaveDebounceRef.current);
      }
    };
  }, []);
  const [defaultExtraInformation, setDefaultExtraInformation] = useState('');
  const [clientLogoB64, setClientLogoB64] = useState('');
  const [clientLogoMime, setClientLogoMime] = useState('image/png');
  const [existingClientLogoUrl, setExistingClientLogoUrl] = useState('');
  const [removeClientLogo, setRemoveClientLogo] = useState(false);
  const removeClientLogoRef = useRef(false);
  const [logoError, setLogoError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const [submitSuccess, setSubmitSuccess] = useState('');
  const [toast, setToast] = useState({ message: '', type: '' });
  const [operationType, setOperationType] = useState(null); // 'create', 'update', 'revision'
  const [loadingMessage, setLoadingMessage] = useState('');
  const [loadingProposal, setLoadingProposal] = useState(false);
  const emailLookupTimerRef = useRef(null);
  const lastLookedUpEmailRef = useRef('');
  const initialEmailRef = useRef(null); // Track initial email when proposal is loaded
  const [isClientLookupLoading, setIsClientLookupLoading] = useState(false);
  const [clientLookupMessage, setClientLookupMessage] = useState('');
  const [clientLookupStatus, setClientLookupStatus] = useState(''); // '', 'success', 'error'
  const [clientLookupFadeOut, setClientLookupFadeOut] = useState(false);
  const clientLookupFadeTimerRef = useRef(null);
  const clientLookupClearTimerRef = useRef(null);
  const successMessageTimerRef = useRef(null);
  const [showBottomToTop, setShowBottomToTop] = useState(false);
  const [sourceProposalId, setSourceProposalId] = useState('');
  
  // Sync ref with state whenever sourceProposalId changes (must be after state declaration)
  useEffect(() => {
    if (sourceProposalId) {
      sourceProposalIdRef.current = sourceProposalId;
      console.log('Synced ref with state:', { proposalId: sourceProposalId, refValue: sourceProposalIdRef.current });
    } else {
      sourceProposalIdRef.current = null;
    }
  }, [sourceProposalId]);
  
  const location = useLocation();
  const [showRevisionModal, setShowRevisionModal] = useState(false);
  const [revisionNotes, setRevisionNotes] = useState('');
  const [loadedRevisionNotes, setLoadedRevisionNotes] = useState('');
  const [currentRevisionNumber, setCurrentRevisionNumber] = useState(null);
  const [isPreparingRevision, setIsPreparingRevision] = useState(false);
  const isPreparingRevisionRef = useRef(false);
  const [formResetKey, setFormResetKey] = useState(0); // Key to force re-render of form components on reset
  const [isViewOnly, setIsViewOnly] = useState(false);
  const [isAccepted, setIsAccepted] = useState(false);
  const [signedPdfUrl, setSignedPdfUrl] = useState('');
  const [isSent, setIsSent] = useState(false);
  const [fieldErrors, setFieldErrors] = useState({}); // Field-level validation errors
  const [sectionsErrorMsg, setSectionsErrorMsg] = useState('');
  const [investmentErrorMsg, setInvestmentErrorMsg] = useState('');
  const navigate = useNavigate();

  // Utility to check if form should be disabled
  const isFormDisabled = isViewOnly || submitting;

  // Function to show success message without redirecting (stays on page)
  const showSuccessMessage = (message) => {
    // Clear any existing timeout
    if (successMessageTimerRef.current) {
      clearTimeout(successMessageTimerRef.current);
    }
    // Show toast message
    showToast(message);
    // Also set success message to show prominently
    setSubmitSuccess(message);
    // Auto-hide after 5 seconds
    successMessageTimerRef.current = setTimeout(() => {
      setSubmitSuccess('');
      successMessageTimerRef.current = null;
    }, 5000);
  };

  // Function to redirect to dashboard after successful operation (kept for backward compatibility if needed elsewhere)
  const redirectToDashboard = (message) => {
    // Show toast message
    showToast(message);
    // Also set success message to show prominently
    setSubmitSuccess(message);
    // Store message in sessionStorage for dashboard to display
    try {
      sessionStorage.setItem('proposalSuccessMessage', message);
    } catch {}
    // Navigate after a delay to ensure user sees the message
    setTimeout(() => {
      navigate('/dashboard', { state: { successMessage: message } });
    }, 2500); // 2.5 second delay to show success message
  };

  // Utility function to strip HTML tags
  const stripHtmlQuick = (html) => String(html || '').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();


  // Calculate investment table rows from showcase sections
  const showcaseInvestmentRows = useMemo(() => {
    const rows = (sections || [])
      .filter((s) => s.type === 'showcase')
      .flatMap((s) => (s.items || []).map((it) => {
        const product = catalogProducts.find(p => String(p.id) === String(it.productId));
        if (!product) return null; // skip placeholder rows with no product selected
        const qty = Number(it.qty) || 0;
        const unit = Number(it.unitPrice ?? (product?.price || 0)) || 0;
        const disc = Number(it.discountPct) || 0;
        const total = Math.max(0, qty * unit * (1 - disc / 100));
        return {
          key: `${s.title || 'Section'}-${it.productId}-${qty}-${unit}-${disc}`,
          item: product?.name || 'Product',
          description: product?.descriptionHtml ? stripHtmlQuick(product.descriptionHtml) : (s.title ? `${s.title}` : ''),
          qty,
          price: unit,
          discount: disc,
          total,
        };
      }).filter(Boolean));
    return rows;
  }, [sections, catalogProducts]);

  // Store backend total_value when loading proposal
  const [backendTotalValue, setBackendTotalValue] = useState(null);
  
  // Calculate total proposal value in real-time from investment rows
  // Use same logic as backend: sum all investment rows (products are already included in investment_rows)
  // In view-only mode, prefer backend's total_value if available
  const totalProposalValue = useMemo(() => {
    // In view-only mode, use backend's total_value if available (more accurate for sent/accepted proposals)
    if (isViewOnly && backendTotalValue !== null && backendTotalValue !== undefined) {
      return Number(backendTotalValue) || 0;
    }
    
    // Sum all investment rows (includes custom + API rows)
    // Filter to only include valid rows (same as backend calculation)
    const validInvestmentRows = (investmentRows || []).filter((r) => {
      if (r.rowType === 'service') {
        return (r.serviceName && String(r.serviceName).trim()) || (r.servicePrice && Number(r.servicePrice) > 0);
      }
      return (r.item && String(r.item).trim()) || (r.price && Number(r.price) > 0);
    });
    
    const investmentTotal = validInvestmentRows.reduce((sum, r) => {
      // Service rows: use servicePrice or total if present
      if (r.rowType === 'service') {
        const svc = Number(r.servicePrice) || Number(r.total) || 0;
        return sum + Math.max(0, svc);
      }
      const qty = Number(r.qty) || 0;
      const price = Number(r.price) || 0;
      const discount = Number(r.discount) || 0;
      // Use existing total if available, otherwise calculate with discount
      const rowTotal = r.total || Math.max(0, qty * price * (1 - discount / 100));
      return sum + rowTotal;
    }, 0);
    
    // Add showcase products (these appear in sections but not yet in investmentRows when calculating)
    const showcaseTotal = (showcaseInvestmentRows || []).reduce((sum, r) => {
      return sum + (Number(r.total) || 0);
    }, 0);
    
    const finalTotal = investmentTotal + showcaseTotal;
    // Round to 2 decimal places to match backend precision
    return Math.round(finalTotal * 100) / 100;
  }, [investmentRows, showcaseInvestmentRows, isViewOnly, backendTotalValue]);

  const showToast = (message, type = 'success') => {
    setToast({ message, type });
    window.clearTimeout(showToast._t);
    showToast._t = window.setTimeout(() => setToast({ message: '', type: '' }), 2000);
  };

  // Removed draft load/resume logic

  // Detect if coming from a draft via query param and prefill
  useEffect(() => {
    try {
      const params = new URLSearchParams(location.search);
      const srcId = params.get('sourceId');
      const revNum = params.get('revision');
      const viewOnly = params.get('viewOnly') === 'true';
      setIsViewOnly(viewOnly);
      if (!srcId) {
        // Ensure clean state for brand new create - reset all form data
        sourceProposalIdRef.current = null;
        initialEmailRef.current = null; // Clear initial email for new proposals
        setSourceProposalId('');
        setLoadedRevisionNotes('');
        setIsAccepted(false);
        setIsSent(false);
        setIsViewOnly(false); // Reset view-only mode for new proposals
        // Clear revision creation mode for new proposals
        setIsPreparingRevision(false);
        isPreparingRevisionRef.current = false;
        window.dispatchEvent(new CustomEvent('proposal:revision-mode-changed', { detail: { isPreparingRevision: false } }));
        
        // Reset all form data to initial state
        const defaultPerson = (salesPeople && salesPeople.length > 0) 
          ? salesPeople.find(p => p.is_default) 
          : null;
        const defaultSalesPerson = defaultPerson ? defaultPerson.name : '';
        
        // Use current validTill if available when generating default extra info
        const currentValidTill = proposalDataRef.current?.validTill || null;
        const defaultExtraInfo = defaultExtraInformation || getDefaultExtraInformation(currentValidTill);
        
        // Reset all state
        const resetProposalData = {
          ...initialProposalData,
          salesPerson: defaultSalesPerson
        };
        setProposalData(resetProposalData);
        
        const resetExecutiveSummary = { situation: '', desiredFutureState: '', challenge: '', ourRecommendation: '' };
        setExecutiveSummary(resetExecutiveSummary);
        
        setProjectSummary('');
        setExtraInformation(defaultExtraInfo);
        
        updateInvestmentRows(initialInvestmentRows);
        updatePersonnel(initialPersonnel);
        updateSections(initialSections);
        setBackendTotalValue(null); // Reset backend total value for new proposals
        
        // Reset all refs synchronously
        proposalDataRef.current = resetProposalData;
        executiveSummaryRef.current = resetExecutiveSummary;
        projectSummaryRef.current = '';
        extraInformationRef.current = defaultExtraInfo;
        investmentRowsRef.current = initialInvestmentRows;
        personnelRef.current = initialPersonnel;
        sectionsRef.current = initialSections;
        
        // Increment reset key to force re-render of form components
        setFormResetKey(prev => prev + 1);
        
        return;
      }
      const proposalIdStr = String(srcId);
      sourceProposalIdRef.current = proposalIdStr; // Update ref immediately
      setSourceProposalId(proposalIdStr);
      console.log('Proposal ID set from URL:', { proposalId: proposalIdStr, refValue: sourceProposalIdRef.current });
      
      // Restore revision creation mode from sessionStorage ONLY if coming back from preview/checkout
      // If coming from dashboard or other pages, clear the flag instead
      try {
        const wasPreparingRevision = sessionStorage.getItem(`isPreparingRevision:${proposalIdStr}`) === 'true';
        // Check if we're coming back from preview/checkout by checking referrer
        const referrer = typeof document !== 'undefined' ? (document.referrer || '') : '';
        const isComingFromPreview = referrer.includes('/proposals/preview') || referrer.includes('/proposals/send');
        
        // Also check if we have a revision parameter (which suggests we might be editing a specific revision, not creating new)
        const hasRevisionParam = revNum !== null && revNum !== undefined;
        
        if (wasPreparingRevision && !viewOnly) {
          // Only restore if:
          // 1. Coming back from preview/checkout (has referrer pointing to preview/send), AND
          // 2. Not editing a specific revision (no revision param means we're on base proposal)
          if (isComingFromPreview && !hasRevisionParam && referrer) {
            // Only restore if coming back from preview/checkout and not editing a specific revision
            setIsPreparingRevision(true);
            isPreparingRevisionRef.current = true;
            window.dispatchEvent(new CustomEvent('proposal:revision-mode-changed', { detail: { isPreparingRevision: true } }));
            console.log('Restored revision creation mode from sessionStorage (coming from preview/checkout)');
          } else {
            // Coming from dashboard (no referrer or referrer doesn't point to preview), 
            // editing a specific revision, or other scenario - clear the flag
            sessionStorage.removeItem(`isPreparingRevision:${proposalIdStr}`);
            // Also clear the state and notify Layout component
            setIsPreparingRevision(false);
            isPreparingRevisionRef.current = false;
            window.dispatchEvent(new CustomEvent('proposal:revision-mode-changed', { detail: { isPreparingRevision: false } }));
            console.log('Cleared revision creation mode (not coming from preview/checkout or editing specific revision)', {
              referrer,
              isComingFromPreview,
              hasRevisionParam
            });
          }
        } else {
          // No flag in sessionStorage, but ensure state is cleared
          setIsPreparingRevision(false);
          isPreparingRevisionRef.current = false;
          window.dispatchEvent(new CustomEvent('proposal:revision-mode-changed', { detail: { isPreparingRevision: false } }));
        }
      } catch {
        // On error, ensure state is cleared
        setIsPreparingRevision(false);
        isPreparingRevisionRef.current = false;
        window.dispatchEvent(new CustomEvent('proposal:revision-mode-changed', { detail: { isPreparingRevision: false } }));
      }
      (async () => {
        try {
          setLoadingProposal(true);
          let data = initialApiData;
          if (!data) {
          if (revNum) {
            setCurrentRevisionNumber(Number(revNum));
            data = await apiCall(API_ENDPOINTS.PROPOSAL_REVISION_BY_NUM(srcId, revNum), { method: 'GET' });
          } else {
            setCurrentRevisionNumber(null);
            data = await apiCall(API_ENDPOINTS.PROPOSAL_BY_ID(srcId), { method: 'GET' });
            }
          } else {
            // When initialApiData is provided (e.g. from PreviewProposal),
            // ensure currentRevisionNumber is set consistently
            if (revNum) {
              setCurrentRevisionNumber(Number(revNum));
            } else {
              setCurrentRevisionNumber(null);
            }
          }
          const base = (data && data.data) ? data.data : data || {};
          const header = base?.header || {};
          const exec = base?.exec_summary || {};
          const structure = base?.structure || {};
          
          // Debug: Log header to verify client_poc_title is present
          console.log('Loading proposal - header data:', {
            header,
            client_poc_title: header?.client_poc_title,
            client_poc_title_type: typeof header?.client_poc_title,
            full_base: base
          });
          
          // Check if proposal is accepted
          const statusRaw = String(data?.status || base?.status || header?.status || '').trim().toLowerCase();
          const accepted = statusRaw === 'accept' || statusRaw === 'accepted' || data?.accepted === true || base?.accepted === true;
          setIsAccepted(accepted);
          
          // Capture signed PDF URL for accepted proposals/revisions (if available)
          try {
            const signedUrlRaw =
              data?.signed_pdf_url ||
              data?.signedPdfUrl ||
              base?.signed_pdf_url ||
              base?.signedPdfUrl ||
              data?.file_url ||
              data?.pdf_url;
            if (accepted && signedUrlRaw) {
              const safeUrl = buildStorageUrl(String(signedUrlRaw)) || String(signedUrlRaw);
              setSignedPdfUrl(safeUrl);
            } else {
              setSignedPdfUrl('');
            }
          } catch {
            setSignedPdfUrl('');
          }
          
          // Check if proposal is sent
          const sent = statusRaw === 'sent' || statusRaw === 'send' || data?.sent === true || base?.sent === true;
          setIsSent(sent);
          
          // Automatically set viewOnly mode if proposal is sent or accepted (unless explicitly overridden)
          // This ensures sent/accepted proposals cannot be edited even if viewOnly is not in URL
          if ((sent || accepted) && !viewOnly) {
            setIsViewOnly(true);
            // Update URL to include viewOnly=true (use setTimeout to avoid navigation during render)
            setTimeout(() => {
              const newParams = new URLSearchParams(location.search);
              newParams.set('viewOnly', 'true');
              navigate({
                pathname: location.pathname,
                search: `?${newParams.toString()}`
              }, { replace: true });
            }, 0);
          }
          const revNotes =
            data?.revision_notes ||
            data?.revisionNotes ||
            data?.notes ||
            (data?.data && (data.data.revision_notes || data.data.revisionNotes || data.data.notes)) ||
            (data?.metadata && (data.metadata.revision_notes || data.metadata.revisionNotes)) ||
            '';
          setLoadedRevisionNotes(revNotes || '');
          const sectionsIn = Array.isArray(base?.sections) ? base.sections : [];
          const personnelIn = Array.isArray(base?.personnel) ? base.personnel : [];
          const investmentsIn = Array.isArray(base?.investment_rows) ? base.investment_rows : [];
          const projSummaryIn = base?.project_summary || '';
          const extraInfoIn = base?.extra_information || '';
          
          // Store backend's total_value for accurate display in view-only mode
          const backendTotal = Number(base?.total_value ?? data?.total_value ?? 0);
          setBackendTotalValue(backendTotal > 0 ? backendTotal : null);

          // Existing asset URLs for view buttons
          try {
            let logoUrl = base?.client_logo_url || header?.client_logo_url;

            // For revisions, some backends only expose the logo URL on the base proposal,
            // not on each revision payload. If it's missing here but we know this is a
            // specific revision, fetch the base proposal once to inherit its logo URL.
            if (!logoUrl && revNum) {
              try {
                const baseProposal = await apiCall(API_ENDPOINTS.PROPOSAL_BY_ID(srcId), { method: 'GET' });
                const baseData = (baseProposal && baseProposal.data) ? baseProposal.data : (baseProposal || {});
                const baseHeader = baseData?.header || {};
                logoUrl = baseData?.client_logo_url || baseHeader?.client_logo_url;
              } catch {
                // If this fallback fails, we just leave logoUrl as empty
              }
            }

            setExistingClientLogoUrl(logoUrl ? buildStorageUrl(logoUrl) : '');
          } catch {}

          // Use updateProposalData to ensure ref is updated synchronously
          updateProposalData((prev) => {
            // Clean up any legacy placeholder values that might have been saved as actual data
            const rawSalesPerson = header.sales_person !== undefined && header.sales_person !== null
              ? String(header.sales_person)
              : prev.salesPerson;
            const cleanedSalesPerson = (() => {
              const trimmed = String(rawSalesPerson || '').trim();
              // If backend ever stored the placeholder label itself, treat it as "no selection"
              if (trimmed === 'Select sales personnel...') return '';
              return trimmed;
            })();

            const newData = {
              ...prev,
              title: header.title !== undefined && header.title !== null ? String(header.title) : prev.title,
              clientCompany: header.client_company !== undefined && header.client_company !== null ? String(header.client_company) : prev.clientCompany,
              clientPOC: header.client_poc_name !== undefined && header.client_poc_name !== null ? String(header.client_poc_name) : prev.clientPOC,
              clientPOCTitle: header.client_poc_title !== undefined && header.client_poc_title !== null ? String(header.client_poc_title) : prev.clientPOCTitle,
              clientPOCPhone: header.client_poc_phone !== undefined && header.client_poc_phone !== null ? String(header.client_poc_phone) : prev.clientPOCPhone,
              clientPOCPhoneExt: header.client_poc_ext !== undefined && header.client_poc_ext !== null ? String(header.client_poc_ext) : prev.clientPOCPhoneExt,
              clientPOCEmail: header.client_poc_email !== undefined && header.client_poc_email !== null ? String(header.client_poc_email) : prev.clientPOCEmail,
              logoVariation: header.logo_variation ? mapBackendToFrontendLogoVariation(header.logo_variation) : (prev.logoVariation || 'Primary Logo (Primary)'),
              proposalNumber: header.proposal_number !== undefined && header.proposal_number !== null ? String(header.proposal_number) : prev.proposalNumber,
              // Use cleanedSalesPerson so placeholder text is never shown as an actual name
              salesPerson: cleanedSalesPerson,
              validTill: header.valid_till !== undefined && header.valid_till !== null ? header.valid_till : prev.validTill,
              includeCustomProposalSections: !!(structure.include_custom_sections ?? prev.includeCustomProposalSections),
              includeExecutiveSummary: !!(structure.include_exec_summary ?? prev.includeExecutiveSummary),
              includeInvestmentTable: !!(structure.include_investment_table ?? prev.includeInvestmentTable),
              includeProjectSummary: !!(structure.include_project_summary ?? prev.includeProjectSummary),
              includeOurProvenProcess: !!(structure.include_proven_process ?? prev.includeOurProvenProcess),
              includeExtraInformation: !!(structure.include_extra_information ?? prev.includeExtraInformation),
            };
            // Debug: Log the updated clientPOCTitle value
            console.log('Updated proposalData - clientPOCTitle:', {
              fromHeader: header.client_poc_title,
              inNewData: newData.clientPOCTitle,
              prevValue: prev.clientPOCTitle
            });
            return newData;
          });
          
          // Store initial email to allow client lookup when user changes it
          const initialEmail = header.client_poc_email !== undefined && header.client_poc_email !== null ? String(header.client_poc_email).trim() : '';
          initialEmailRef.current = initialEmail;

          // Helper function to convert plain text to HTML if needed
          const toRichText = (text) => {
            if (!text) return '';
            // If already HTML (contains tags), return as-is
            if (/<[^>]+>/.test(text)) return text;
            // Otherwise, wrap in paragraph
            return `<p>${text}</p>`;
          };

          const situationText = toRichText(exec.situation || '');
          const desiredFutureStateText = toRichText(exec.desired_future_state || '');
          const challengeText = toRichText(exec.challenge || '');
          const recommendationText = toRichText(exec.recommendation || '');

          // Keep state AND ref in sync so any immediate auto-save after load
          // sends the full, correct executive summary back to the API
          const loadedExecutiveSummary = {
            situation: situationText,
            desiredFutureState: desiredFutureStateText,
            challenge: challengeText,
            ourRecommendation: recommendationText,
          };
          setExecutiveSummary(loadedExecutiveSummary);
          executiveSummaryRef.current = loadedExecutiveSummary;

          if (projSummaryIn) {
            // Preserve HTML formatting from backend
            const projSummaryText = String(projSummaryIn);
            setProjectSummary(projSummaryText);
            projectSummaryRef.current = projSummaryText;
          }
          if (extraInfoIn) {
            // Preserve HTML formatting from backend
            const extraInfoText = String(extraInfoIn);
            setExtraInformation(extraInfoText);
            extraInformationRef.current = extraInfoText;
          }

          const mappedSections = sectionsIn.map((s) => {
            // Handle both s.items (frontend state) and s.products (API response)
            const productsArray = Array.isArray(s.items) ? s.items : (Array.isArray(s.products) ? s.products : []);
            
            return {
            title: String(s.title || ''),
              type: (s.type === 'product' ? 'showcase' : (s.type || 'text')),
            content: String(s.content || ''),
              items: productsArray.map((it) => {
                const qty = it.qty || 1;
                const unitPrice = it.unitPrice ?? it.price ?? 0;
                const discountPct = it.discountPct ?? it.discount ?? 0;
                const total = it.total || (qty * unitPrice * (1 - discountPct / 100));
                
                // Try multiple sources for productId and productName
                // Convert to string for consistent matching with catalogProducts
                const productId = String(it.productId || it.product_id || it.id || '');
                const productName = it.name || it.product_name || '';
                
                return {
                  productId: productId,
                  productName: productName,
                  qty: qty,
                  unitPrice: unitPrice,
                  discountPct: discountPct,
                  total: total,
                };
              }),
            };
          });
          setSections(mappedSections);

          setPersonnel(personnelIn.map((p) => ({
            name: p.name || '',
            title_role: p.title_role || p.title || '',
            email: p.email || '',
            phone: p.phone || '',
            ext: p.ext || '',
          })));

          // For view-only mode (sent/accepted proposals), show ALL investment rows without filtering
          // For edit mode, filter out investment rows that correspond to product showcase items to avoid duplicates
          const isViewOnlyMode = viewOnly || sent || accepted;
          
          try {
            if (isViewOnlyMode) {
              // View-only mode: show all investment rows exactly as saved (no filtering)
              // Separate products and services, then sort: products first, then services
              const productRows = [];
              const serviceRows = [];
              
              (investmentsIn || []).forEach((r) => {
                if (r.row_type === 'service') {
                  const priceNum = Number(r.price || r.total || 0) || 0;
                  serviceRows.push({ rowType: 'service', serviceName: r.service_name || r.item || '', servicePrice: priceNum, total: priceNum, source: 'custom' });
                } else {
                  // Product rows should NOT be marked as custom - they're regular products
                  productRows.push({
                  item: r.item || '',
                  description: r.description || '',
                  qty: Number(r.qty || 0),
                  price: Number(r.price || 0),
                  discount: Number(r.discount || 0),
                  total: Number(r.total || (Number(r.qty || 0) * Number(r.price || 0) * (1 - (Number(r.discount || 0) / 100)))),
                    rowType: 'product',
                    source: 'product', // Mark as product, not custom
                  });
                }
              });
              
              // Sort: products first, then services
              setInvestmentRows([...productRows, ...serviceRows]);
            } else if (revNum) {
              // For revisions in edit mode: avoid duplicates by removing rows that correspond to showcase products
              const showcaseNames = new Set(
                (sectionsIn || [])
                  .filter((s) => s.type === 'product')
                  .flatMap((s) => {
                    const arr = Array.isArray(s.products) ? s.products : (Array.isArray(s.items) ? s.items : []);
                    return arr.map((it) => String(it.product_name || it.name || '').toLowerCase().trim());
                  })
                  .filter(Boolean)
              );
              const cleanedInvestments = (investmentsIn || []).filter((r) => {
                const name = String(r.item || '').toLowerCase().trim();
                if (!name) return true;
                return !showcaseNames.has(name);
              }).map((r) => {
                if (r.row_type === 'service') {
                  const priceNum = Number(r.price || r.total || 0) || 0;
                  return { rowType: 'service', serviceName: r.service_name || '', servicePrice: priceNum, source: 'custom' };
                }
                return {
                  item: r.item || '',
                  description: r.description || '',
                  qty: r.qty || 0,
                  price: r.price || 0,
                  discount: r.discount || 0,
                  total: r.total || (r.qty * r.price * (1 - (r.discount || 0) / 100)),
                  source: 'custom',
                };
              });
              setInvestmentRows(cleanedInvestments);
            } else {
              // For base proposal (non-revision) in edit mode: filter out rows that correspond to product showcase items to avoid duplicates
              const showcaseNames = new Set(
                (sectionsIn || [])
                  .filter((s) => s.type === 'product')
                  .flatMap((s) => {
                    const arr = Array.isArray(s.products) ? s.products : (Array.isArray(s.items) ? s.items : []);
                    return arr.map((it) => String(it.product_name || it.name || '').toLowerCase().trim());
                  })
                  .filter(Boolean)
              );
              const cleanedInvestments = (investmentsIn || []).filter((r) => {
                const name = String(r.item || '').toLowerCase().trim();
                if (!name) return true;
                return !showcaseNames.has(name);
              }).map((r) => {
                if (r.row_type === 'service') {
                  const priceNum = Number(r.price || r.total || 0) || 0;
                  return { rowType: 'service', serviceName: r.service_name || '', servicePrice: priceNum, source: 'custom' };
                }
                return {
                  item: r.item || '',
                  description: r.description || '',
                  qty: r.qty || 0,
                  price: r.price || 0,
                  discount: r.discount || 0,
                  total: r.total || (r.qty * r.price * (1 - (r.discount || 0) / 100)),
                  source: 'custom',
                };
              });
              setInvestmentRows(cleanedInvestments);
            }
          } catch (_) {
            // Fallback: show all investment rows if error occurs
            // Separate products and services, then sort: products first, then services
            const productRows = [];
            const serviceRows = [];
            
            (investmentsIn || []).forEach((r) => {
              if (r.row_type === 'service') {
                const priceNum = Number(r.price || r.total || 0) || 0;
                serviceRows.push({ rowType: 'service', serviceName: r.service_name || r.item || '', servicePrice: priceNum, total: priceNum, source: 'custom' });
              } else {
                // Product rows should NOT be marked as custom - they're regular products
                productRows.push({
                item: r.item || '',
                description: r.description || '',
                qty: Number(r.qty || 0),
                price: Number(r.price || 0),
                discount: Number(r.discount || 0),
                total: Number(r.total || (Number(r.qty || 0) * Number(r.price || 0) * (1 - (Number(r.discount || 0) / 100)))),
                  rowType: 'product',
                  source: 'product', // Mark as product, not custom
                });
              }
            });
            
            // Sort: products first, then services
            setInvestmentRows([...productRows, ...serviceRows]);
          }
          // Persist latest revision number for this proposal id
          try {
            const revs = await apiCall(API_ENDPOINTS.PROPOSAL_REVISIONS(srcId), { method: 'GET' });
            const list = Array.isArray(revs) ? revs : (revs?.items || revs?.results || revs?.data || []);
            const latest = Math.max(0, ...list.map(r => Number(r?.revision_number || 0) || 0));
            window.sessionStorage.setItem(`latestRevision:${srcId}`, String(latest));
          } catch (_) {}
          // Final PDF preview handled via existingFinalPdfUrl view button
    } catch (_) {
          // ignore
        } finally {
          setLoadingProposal(false);
        }
      })();
    } catch (_) {}
  }, [location.search]);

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


  // Load sales personnel and proven process from company settings (guarded to avoid duplicate calls)
  const companySettingsLoadedRef = useRef(false);
  useEffect(() => {
    if (companySettingsLoadedRef.current) return;
    
    // Check if this is viewOnly mode - if so, don't load company settings
    const params = new URLSearchParams(location.search);
    const viewOnly = params.get('viewOnly') === 'true';
    if (viewOnly) {
      // In viewOnly mode, we don't need company settings (sales people dropdown)
      return;
    }
    
    companySettingsLoadedRef.current = true;
    const loadSalesPeople = async () => {
      try {
        // Check if this is a new proposal (no sourceId in URL)
        const srcId = params.get('sourceId');
        const isNewProposal = !srcId;
        
        const data = await apiCall(API_ENDPOINTS.COMPANY_SETTINGS_GET, { method: 'GET' });
        const list = Array.isArray(data?.sales_personnel) ? data.sales_personnel : [];
        const mapped = list.map((p, idx) => ({
          id: p.id ?? idx,
          name: p.name || '',
          email: p.email || '',
          is_default: !!p.is_default,
        })).filter(p => p.name);
        setSalesPeople(mapped);
        // Legacy proven process text is ignored; only image is used now
        const ppImgUrl = (data && (data.proven_process_title_image_url || data.provenProcessTitleImageUrl)) || '';
        if (ppImgUrl) setProvenProcessImageUrl(buildStorageUrl(ppImgUrl));
        
        // Default extra information from company settings
        const defaultExtra = (data && (data.default_extra_information || data.defaultExtraInformation)) || '';
        if (defaultExtra) {
          setDefaultExtraInformation(defaultExtra);
          // Only set as current content if we don't already have content (not editing existing proposal)
          const defaultTemplate = getDefaultExtraInformation(proposalData.validTill || null);
          if (!extraInformation || extraInformation === '' || extraInformation === defaultTemplate) {
            updateExtraInformation(defaultExtra);
          }
        } else {
          // If no default is set, use the template default with current validTill if available
          const hardcodedDefault = getDefaultExtraInformation(proposalData.validTill || null);
          setDefaultExtraInformation(hardcodedDefault);
          // For new proposals, always set the default content
          if (isNewProposal && (!extraInformation || extraInformation === '')) {
            updateExtraInformation(hardcodedDefault);
          }
        }
        // If there is a default sales person configured, always apply for new proposals
        if (mapped.length > 0) {
          const defaultPerson = mapped.find(p => p.is_default);
          if (defaultPerson) {
            // For new proposals, always set the default sales person immediately
            if (isNewProposal) {
              // Set default sales person immediately for new proposals
              updateProposalData({
                ...proposalDataRef.current,
                salesPerson: defaultPerson.name
              });
            } else {
              // For existing proposals, only set if field is empty
              const currentSalesPerson = proposalDataRef.current?.salesPerson || '';
              if (!currentSalesPerson || String(currentSalesPerson).trim() === '') {
                updateProposalData({
                  ...proposalDataRef.current,
                  salesPerson: defaultPerson.name
                });
              }
            }
          }
        }
        if (mapped.length === 0) {
          // No configured sales people → clear any stale value
          setProposalData(prev => ({ ...prev, salesPerson: '' }));
        }
      } catch (_) {
        // On error, ensure no stale values are shown
        setSalesPeople([]);
        setProposalData(prev => ({ ...prev, salesPerson: '' }));
      }
    };
    loadSalesPeople();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Removed autosave draft logic

  // Update extra information special price date when validTill changes
  useEffect(() => {
    // Check if extra information contains a special price line
    // Match the pattern: <li>Special Price: Only valid if PO received by [any date or placeholder]</li>
    const specialPricePattern = /(<li>Special Price: Only valid if PO received by )[^<]*(<\/li>)/i;
    
    const currentExtraInfo = extraInformationRef.current || extraInformation;
    if (!specialPricePattern.test(currentExtraInfo)) return;
    
    if (proposalData.validTill) {
      // Format the validTill date
      const formattedDate = formatDate(proposalData.validTill);
      if (formattedDate) {
        // Replace the date (or placeholder) in the special price line with the formatted validTill date
        const updatedExtraInfo = currentExtraInfo.replace(
          specialPricePattern,
          `$1${formattedDate}$2`
        );
        
        // Only update if the content actually changed to avoid infinite loops
        if (updatedExtraInfo !== currentExtraInfo) {
          updateExtraInformation(updatedExtraInfo);
        }
      }
    } else {
      // If no validTill date, ensure placeholder is used
      const updatedExtraInfo = currentExtraInfo.replace(
        specialPricePattern,
        `$1[Date]$2`
      );
      
      // Only update if the content actually changed and contains placeholder
      if (updatedExtraInfo !== currentExtraInfo && updatedExtraInfo.includes('[Date]')) {
        updateExtraInformation(updatedExtraInfo);
      }
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [proposalData.validTill]);

  // Debounced client lookup on email change
  useEffect(() => {
    const email = (proposalData.clientPOCEmail || '').trim();
    
    // For new proposals (no sourceProposalIdRef), always allow lookup
    // For existing proposals: only skip lookup if this is the initial load (email matches initial email)
    const isNewProposal = !sourceProposalIdRef.current;
    
    if (!isNewProposal) {
      // Existing proposal - check if this is initial load
      // If initial email hasn't been set yet, this might be a newly created proposal
      // that just got an ID assigned - allow lookup in this case
      if (initialEmailRef.current === null) {
        // This is a newly created proposal that just got an ID - allow lookup
        // Set the initial email to current email so future changes trigger lookup
        initialEmailRef.current = email;
        // Continue to lookup
      } else if (email === initialEmailRef.current) {
      // If email matches initial email, this is still the initial load - skip lookup
        return;
      }
      // Email has changed from initial value - allow lookup
    }
    // For new proposals, always proceed to lookup
    
    // basic email check
    const emailRegex = /.+@.+\..+/;
    window.clearTimeout(emailLookupTimerRef.current);
    window.clearTimeout(clientLookupFadeTimerRef.current);
    window.clearTimeout(clientLookupClearTimerRef.current);
    setClientLookupMessage('');
    setClientLookupStatus('');
    setClientLookupFadeOut(false);
    if (!email || !emailRegex.test(email)) {
      setIsClientLookupLoading(false);
      return;
    }
    // Always perform lookup for every email change - no duplicate prevention
    // This ensures client lookup happens for every email entered, including different emails
    // Works for both new proposals and when email changes in existing proposals
    emailLookupTimerRef.current = window.setTimeout(async () => {
      try {
        console.log('Client lookup triggered:', { email, isNewProposal, hasSourceId: !!sourceProposalIdRef.current });
        setIsClientLookupLoading(true);
        setClientLookupMessage('Fetching client data...');
        setClientLookupStatus('');
        const res = await apiCall(API_ENDPOINTS.CLIENT_LOOKUP, {
          method: 'POST',
          headers: { 'Accept': 'application/json', 'Content-Type': 'application/json' },
          body: JSON.stringify({ email }),
        });
        if (res && res.success === true) {
          updateProposalData(prev => ({
            ...prev,
            clientCompany: res.companyName !== undefined && res.companyName !== null ? String(res.companyName) : prev.clientCompany,
            clientPOC: res.name !== undefined && res.name !== null ? String(res.name) : prev.clientPOC,
            clientPOCTitle: res.pocTitle !== undefined && res.pocTitle !== null ? String(res.pocTitle) : prev.clientPOCTitle,
            clientPOCPhone: res.phone !== undefined && res.phone !== null ? String(res.phone) : prev.clientPOCPhone,
          }));
          setClientLookupMessage('Client found and populated.');
          setClientLookupStatus('success');
          setClientLookupFadeOut(false);
          window.clearTimeout(clientLookupFadeTimerRef.current);
          window.clearTimeout(clientLookupClearTimerRef.current);
          clientLookupFadeTimerRef.current = window.setTimeout(() => setClientLookupFadeOut(true), 1500);
          clientLookupClearTimerRef.current = window.setTimeout(() => { setClientLookupMessage(''); setClientLookupStatus(''); setClientLookupFadeOut(false); }, 2000);
        } else {
          setClientLookupMessage('No existing client found. Enter details manually.');
          setClientLookupStatus('error');
          setClientLookupFadeOut(false);
          window.clearTimeout(clientLookupFadeTimerRef.current);
          window.clearTimeout(clientLookupClearTimerRef.current);
          clientLookupFadeTimerRef.current = window.setTimeout(() => setClientLookupFadeOut(true), 1500);
          clientLookupClearTimerRef.current = window.setTimeout(() => { setClientLookupMessage(''); setClientLookupStatus(''); setClientLookupFadeOut(false); }, 2000);
        }
      } catch (err) {
        setClientLookupMessage('No existing client found. Enter details manually.');
        setClientLookupStatus('error');
        setClientLookupFadeOut(false);
        window.clearTimeout(clientLookupFadeTimerRef.current);
        window.clearTimeout(clientLookupClearTimerRef.current);
        clientLookupFadeTimerRef.current = window.setTimeout(() => setClientLookupFadeOut(true), 1500);
        clientLookupClearTimerRef.current = window.setTimeout(() => { setClientLookupMessage(''); setClientLookupStatus(''); setClientLookupFadeOut(false); }, 2000);
      } finally {
        setIsClientLookupLoading(false);
      }
    }, 600);
    return () => window.clearTimeout(emailLookupTimerRef.current);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [proposalData.clientPOCEmail]);

  const structurePayload = useMemo(() => ({
    include_custom_sections: proposalData.includeCustomProposalSections,
    include_exec_summary: proposalData.includeExecutiveSummary,
    include_investment_table: proposalData.includeInvestmentTable,
    include_project_summary: proposalData.includeProjectSummary,
    include_proven_process: proposalData.includeOurProvenProcess,
    include_extra_information: proposalData.includeExtraInformation,
  }), [proposalData]);

  // Load products for product showcase sections with cache for fast dropdown (guarded)
  const productsLoadedRef = useRef(false);
  useEffect(() => {
    if (productsLoadedRef.current) return;
    
    // Check if this is viewOnly mode - if so, don't load products
    const params = new URLSearchParams(location.search);
    const viewOnly = params.get('viewOnly') === 'true';
    if (viewOnly) {
      // In viewOnly mode, we don't need products (can't edit/add products)
      return;
    }
    
    productsLoadedRef.current = true;
    const CACHE_KEY = 'productsCacheV1';
    const TTL_MS = 2 * 60 * 1000; // 2 minutes

    const mapList = (list) => (list || []).map((p, idx) => ({
      id: p.product_id || p.id || idx,
      name: p.name,
      price: Number(p.base_price || p.price || 0) || 0,
      imageUrl: p.product_image_b64 ? `data:image/*;base64,${p.product_image_b64}` : buildStorageUrl(p.image || p.product_image_url || ''),
      category: p.category || '',
      descriptionHtml: p.description || '',
      techSheetUrl: p.technical_sheet_b64 ? `data:application/pdf;base64,${p.technical_sheet_b64}` : buildStorageUrl(p.technical_sheet_url || ''),
    }));

    try {
      const cachedRaw = sessionStorage.getItem(CACHE_KEY);
      if (cachedRaw) {
        const cached = JSON.parse(cachedRaw);
        if (cached && Array.isArray(cached.items) && (Date.now() - (cached.ts || 0)) < TTL_MS) {
          setCatalogProducts(cached.items);
        }
      }
    } catch {}

    const loadFresh = async () => {
      try {
        const data = await apiCall(API_ENDPOINTS.PRODUCTS, { method: 'GET' });
        const list = Array.isArray(data) ? data : (data?.items || data?.results || data?.data || data?.products || []);
        const mapped = mapList(list);
        setCatalogProducts(mapped);
        try { sessionStorage.setItem(CACHE_KEY, JSON.stringify({ ts: Date.now(), items: mapped })); } catch {}
      } catch {
        // keep cache if fetch fails
      }
    };
    loadFresh();
  }, []);

  // Simple image component using provided URL/base64 only
  const CatalogProductImage = ({ product, size = 120 }) => {
    const fallback = 'data:image/svg+xml;utf8,%3Csvg xmlns=%22http://www.w3.org/2000/svg%22 width=%22240%22 height=%22180%22 viewBox=%220 0 240 180%22%3E%3Crect width=%22240%22 height=%22180%22 fill=%22%23f3f4f6%22/%3E%3Ctext x=%2250%25%22 y=%2250%25%22 dominant-baseline=%22middle%22 text-anchor=%22middle%22 fill=%22%239ca3af%22 font-family=%22Arial, sans-serif%22 font-size=%2216%22%3EProduct%3C/text%3E%3C/svg%3E';
    const src = product?.imageUrl || fallback;
    return (
      <img
        alt={product?.name || 'Product'}
        src={src}
        onError={(e) => { if (e.currentTarget.src !== fallback) { e.currentTarget.onerror = null; e.currentTarget.src = fallback; } }}
        style={{ width: size, height: size, objectFit: 'cover', borderRadius: 6, border: '1px solid #e5e7eb' }}
      />
    );
  };
  const formatCurrency = (num) => {
    const n = Number(num) || 0;
    return `$${n.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  };


  const openPdfSmart = async (maybeUrlOrData) => {
    try {
      if (!maybeUrlOrData) return;
      // If already a data URL (base64), convert to Blob URL then open
      if (String(maybeUrlOrData).startsWith('data:application/pdf;base64,')) {
        const b64 = String(maybeUrlOrData).split(',')[1] || '';
        const binary = atob(b64);
        const bytes = new Uint8Array(binary.length);
        for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
        const blob = new Blob([bytes], { type: 'application/pdf' });
        const url = URL.createObjectURL(blob);
        const w = window.open(url, '_blank', 'noopener,noreferrer');
        if (w) w.opener = null;
        setTimeout(() => URL.revokeObjectURL(url), 15000);
        return;
      }
      // Try to fetch and convert to blob -> object URL
      const res = await fetch(maybeUrlOrData, { mode: 'cors' });
      const blob = await res.blob();
      if (blob && blob.type === 'application/pdf') {
        const url = URL.createObjectURL(blob);
        const w = window.open(url, '_blank', 'noopener,noreferrer');
        if (w) w.opener = null;
        setTimeout(() => URL.revokeObjectURL(url), 15000);
        return;
      }
      // If not a pdf type, still try to open
      const url = URL.createObjectURL(blob);
      const w = window.open(url, '_blank', 'noopener,noreferrer');
      if (w) w.opener = null;
      setTimeout(() => URL.revokeObjectURL(url), 15000);
    } catch (_) {
      // Fallback to Google Docs viewer for CORS-restricted URLs
      const viewer = `https://docs.google.com/gview?embedded=1&url=${encodeURIComponent(maybeUrlOrData)}`;
      const w = window.open(viewer, '_blank', 'noopener,noreferrer');
      if (w) w.opener = null;
    }
  };

  const toBase64FromDataUrl = (dataUrl) => {
    if (!dataUrl) return '';
    const commaIdx = dataUrl.indexOf(',');
    return commaIdx >= 0 ? dataUrl.substring(commaIdx + 1) : dataUrl;
  };

  const handleImageToB64 = (file) => new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(toBase64FromDataUrl(reader.result));
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });

  const handlePdfToB64 = (file) => new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      // reader.result is ArrayBuffer -> convert to base64
      const bytes = new Uint8Array(reader.result);
      let binary = '';
      for (let i = 0; i < bytes.byteLength; i += 1) {
        binary += String.fromCharCode(bytes[i]);
      }
      resolve(btoa(binary));
    };
    reader.onerror = reject;
    reader.readAsArrayBuffer(file);
  });

  const MAX_LOGO_BYTES = 2 * 1024 * 1024; // 2 MB

  const openBase64ImageInNewTab = (b64, mime = 'image/png') => {
    try {
      const byteChars = atob(b64);
      const byteNumbers = new Array(byteChars.length);
      for (let i = 0; i < byteChars.length; i += 1) byteNumbers[i] = byteChars.charCodeAt(i);
      const byteArray = new Uint8Array(byteNumbers);
      const blob = new Blob([byteArray], { type: mime });
      const url = URL.createObjectURL(blob);
      const w = window.open(url, '_blank', 'noopener,noreferrer');
      if (w) w.opener = null;
      setTimeout(() => URL.revokeObjectURL(url), 15000);
    } catch (_) {
      // no-op
    }
  };

  const onClientLogoChange = async (e) => {
    const file = e.target.files && e.target.files[0];
    if (!file) {
      // Clear any previous errors if no file selected
      setLogoError('');
      return;
    }
    
    // Validate type: allow only PNG/JPG
    const mime = String(file.type || '').toLowerCase();
    const fileName = String(file.name || '').toLowerCase();
    const nameOk = /\.(png|jpe?g)$/i.test(file.name || '');
    const typeOk = mime === 'image/png' || mime === 'image/jpeg' || mime === 'image/jpg';
    
    // Check if file type is unsupported
    if (!typeOk && !nameOk) {
      setLogoError('Only PNG/JPG files are allowed');
      try { 
        e.target.value = ''; 
      } catch {}
      setClientLogoB64('');
      setClientLogoMime('image/png');
      return;
    }
    
    // Validate size (<= 2 MB)
    if (typeof file.size === 'number' && file.size > MAX_LOGO_BYTES) {
      setLogoError('File size exceeds limit. Maximum file size is 2 MB.');
      try { 
        e.target.value = ''; 
      } catch {}
      setClientLogoB64('');
      return;
    }
    
    // Clear any previous errors
    setLogoError('');
    
    try {
      const b64 = await handleImageToB64(file);
      setClientLogoB64(b64);
      setClientLogoMime(file.type || 'image/png');
      setRemoveClientLogo(false);
      // Auto-save after logo upload (will use PUT endpoint for file uploads)
      autoSave(true);
    } catch (err) {
      console.error('Error processing logo file:', err);
      setLogoError('Failed to process image file. Please try again.');
      try { 
        e.target.value = ''; 
      } catch {}
      setClientLogoB64('');
    }
  };


  const buildCleanedPayload = (options = {}) => {
    const { omitAttachments = false } = options;
    
    // Sanitize HTML while preserving formatting tags (for rich text editor content)
    const sanitizeRich = (val) => {
      if (!val || typeof val !== 'string') return '';
      
      // If content is empty or only whitespace/HTML tags, return empty string
      const trimmed = val.trim();
      if (!trimmed || trimmed === '<p></p>' || trimmed === '<p><br></p>' || trimmed === '<br>') {
        return '';
      }
      
      // Preserve HTML formatting but sanitize dangerous content
      // Allow safe formatting tags used by ReactQuill, including inline images
      const allowedTags = [
        'p', 'br', 'strong', 'b', 'em', 'i', 'u', 's', 'strike', 'blockquote',
        'ul', 'ol', 'li', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'pre', 'code',
        'img'
      ];
      // Allow a small, safe subset of attributes (especially for <img>)
      const allowedAttributes = ['src', 'alt', 'title', 'width', 'height', 'style'];
      
      // Create a temporary DOM element to parse and sanitize
      const tempDiv = document.createElement('div');
      tempDiv.innerHTML = trimmed;
      
      // Remove dangerous tags and attributes while preserving formatting
      const walker = document.createTreeWalker(
        tempDiv,
        NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT,
        null
      );
      
      const nodesToRemove = [];
      let node;
      while (node = walker.nextNode()) {
        if (node.nodeType === Node.ELEMENT_NODE) {
          const tagName = node.tagName.toLowerCase();
          if (!allowedTags.includes(tagName)) {
            nodesToRemove.push(node);
          } else {
            // Special handling for <img> to ensure src is safe
            if (tagName === 'img') {
              const src = node.getAttribute('src') || '';
              const safeSrc =
                typeof src === 'string' &&
                (src.startsWith('data:image/') ||
                 src.startsWith('https://') ||
                 src.startsWith('http://'));
              if (!safeSrc) {
                nodesToRemove.push(node);
                continue;
              }
            }

            // Remove all attributes except allowed ones
            Array.from(node.attributes).forEach(attr => {
              if (!allowedAttributes.includes(attr.name.toLowerCase())) {
                node.removeAttribute(attr.name);
              }
            });
          }
        }
      }
      
      // Remove disallowed nodes
      nodesToRemove.forEach(n => {
        const parent = n.parentNode;
        if (parent) {
          while (n.firstChild) {
            parent.insertBefore(n.firstChild, n);
          }
          parent.removeChild(n);
        }
      });
      
      const sanitized = tempDiv.innerHTML.trim();
      
      // Return empty string if content is empty after sanitization
      const textOnly = sanitized.replace(/<[^>]*>/g, '').replace(/&nbsp;/g, ' ').trim();
      const hasImage = /<img\b[^>]*>/i.test(sanitized);
      // Treat pure-image content as valid (so image-only blocks are preserved)
      return (textOnly.length > 0 || hasImage) ? sanitized : '';
    };

    const isLikelyBase64 = (str) => {
      if (!str || typeof str !== 'string') return false;
      const s = str.replace(/\s+/g, '');
      // Basic base64 validity check (chars and padding)
      if (!/^([A-Za-z0-9+/]{4})*([A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(s)) return false;
      return s.length % 4 === 0;
    };

    const sanitizeBase64 = (str) => {
      if (!str) return '';
      let s = String(str).trim();
      // Strip data URL prefix if present
      const comma = s.indexOf(',');
      if (s.startsWith('data:') && comma > -1) s = s.slice(comma + 1);
      // Remove whitespace/newlines
      s = s.replace(/\s+/g, '');
      return s;
    };
    // Ensure valid date in YYYY-MM-DD
    const toISODate = (val) => {
      if (!val) return null;
      const d = new Date(val);
      return Number.isNaN(d.getTime()) ? null : d.toISOString().slice(0, 10);
    };

    // Use refs to get latest values (updated synchronously)
    const currentProposalData = proposalDataRef.current;
    const currentExecutiveSummary = executiveSummaryRef.current;
    const currentProjectSummary = projectSummaryRef.current;
    const currentExtraInformation = extraInformationRef.current;
    const currentInvestmentRows = investmentRowsRef.current;
    const currentPersonnel = personnelRef.current;
    const currentSections = sectionsRef.current;
    
    // Only set validTill if it exists - don't use fallback for auto-save
    // Fallback is only used during initial creation/submission, not for auto-save
    let validTillISO = toISODate(currentProposalData.validTill);
    // For auto-save, send null if empty (backend will handle it)
    // Don't set fallback here as it would prevent clearing the field

    // Filter personnel to only include rows with a valid email
    const emailRegex = /.+@.+\..+/;
    const cleanedPersonnel = (currentPersonnel || []).filter((p) => p.email && emailRegex.test(p.email));

    // Prepare extension as trimmed string (backend expects empty string, not undefined)
    const pocExtStr = (() => {
      const raw = (currentProposalData.clientPOCPhoneExt || '').trim();
      return raw || ''; // Return empty string instead of undefined
    })();

    // Build payload and strip empty optional values to reduce 500 risk
    const showcaseAsInvestment = (currentSections || [])
      .filter((s) => s.type === 'showcase')
      .flatMap((s) => (s.items || [])
        .map((it) => {
          const product = catalogProducts.find(p => String(p.id) === String(it.productId));
          if (!product) return null; // skip rows where a product has not been selected
          const qty = Number(it.qty) || 0;
          const price = Number(it.unitPrice ?? (product.price || 0)) || 0;
          const discount = Number(it.discountPct) || 0;
          const total = Math.max(0, qty * price * (1 - discount / 100));
          return {
            description: product?.descriptionHtml ? stripHtmlQuick(product.descriptionHtml) : undefined,
            item: product.name,
            price: price,
            qty: qty,
            discount: discount,
            total: total,
          };
        })
        .filter(Boolean)
      );

    // Start building payload
    // Calculate total_value from all investment rows (includes showcase products)
    const calculatedTotal = [...currentInvestmentRows
      .filter((r) => r.source === 'custom' || r.source === 'api')
      .filter((r) => {
        if (r.rowType === 'service') {
          return (r.serviceName && String(r.serviceName).trim()) || (r.servicePrice && Number(r.servicePrice) > 0);
        }
        return (r.item && String(r.item).trim()) || (r.price && Number(r.price) > 0);
      }),
      ...showcaseAsInvestment
    ].reduce((sum, r) => {
      if (r.rowType === 'service') {
        // For service rows, use total if available, otherwise use servicePrice
        const serviceTotal = r.total || Number(r.servicePrice) || 0;
        return sum + serviceTotal;
      }
      const qty = Number(r.qty) || 0;
      const price = Number(r.price) || 0;
      const discount = Number(r.discount) || 0;
      const rowTotal = r.total || Math.max(0, qty * price * (1 - discount / 100));
      return sum + rowTotal;
    }, 0);
    
    const payload = {
      total_value: calculatedTotal,
      client_logo_b64: omitAttachments ? undefined : (isLikelyBase64(sanitizeBase64(clientLogoB64)) ? sanitizeBase64(clientLogoB64) : undefined),
      exec_summary: {
        // sanitizeRich now returns empty string directly, so no need for || ''
        challenge: sanitizeRich(currentExecutiveSummary.challenge),
        desired_future_state: sanitizeRich(currentExecutiveSummary.desiredFutureState),
        recommendation: sanitizeRich(currentExecutiveSummary.ourRecommendation),
        situation: sanitizeRich(currentExecutiveSummary.situation),
      },
      header: {
        // Explicitly handle null/undefined/empty - send empty string, not undefined
        // Use String() to safely convert, then trim
        client_company: String(currentProposalData.clientCompany || '').trim() || '',
        client_poc_email: String(currentProposalData.clientPOCEmail || '').trim() || '',
        client_poc_ext: pocExtStr,
        client_poc_name: String(currentProposalData.clientPOC || '').trim() || '',
        client_poc_phone: String(currentProposalData.clientPOCPhone || '').trim() || '',
        client_poc_title: String(currentProposalData.clientPOCTitle || '').trim() || '',
        logo_variation: mapFrontendToBackendLogoVariation(currentProposalData.logoVariation),
        // Proposal number: Only include for existing proposals (updates), not for new proposals
        // For new proposals, backend will auto-generate it in YYMMXX format
        ...(sourceProposalIdRef.current ? {
          proposal_number: String(currentProposalData.proposalNumber || '').trim() || ''
        } : {}),
        // Never persist the placeholder label as a real sales_person value
        sales_person: (() => {
          const raw = String(currentProposalData.salesPerson || '').trim();
          return raw && raw !== 'Select sales personnel...' ? raw : '';
        })(),
        title: String(currentProposalData.title || '').trim() || '',
        valid_till: validTillISO || null, // Send null if empty, not a fallback date
      },
      // Include custom rows and API-loaded rows (custom rows only)
      investment_rows: [
        ...currentInvestmentRows
          .filter((r) => r.source === 'custom' || r.source === 'api')
          .flatMap((r) => {
            if (r.rowType === 'service') {
              const servicePrice = Number(r.servicePrice) || 0;
              const serviceTotal = r.total || servicePrice;
              // Include service row if it has a name or a price/total > 0
              if (serviceTotal <= 0 && servicePrice <= 0 && !(r.serviceName && String(r.serviceName).trim())) return [];
              // Return minimal service row shape as requested
              return [{ service_name: r.serviceName || '', price: servicePrice, total: serviceTotal, row_type: 'service' }];
            }
            if (!((r.item && String(r.item).trim()) || (r.price && Number(r.price) > 0))) return [];
            const qty = Number(r.qty) || 0;
            const price = Number(r.price) || 0;
            const discount = Number(r.discount) || 0;
            const total = r.total || Math.max(0, qty * price * (1 - discount / 100));
            const baseRow = { description: r.description ? sanitizeRich(r.description) : undefined, item: r.item || '', price, qty, discount, total };
            return [baseRow];
          }),
        ...showcaseAsInvestment
      ],
      personnel: cleanedPersonnel.map((p) => ({
        email: p.email,
        ext: p.ext || undefined,
        name: p.name || undefined,
        phone: p.phone || undefined,
        title_role: p.title_role || undefined,
      })),
      // sanitizeRich now returns empty string directly, so no need for || ''
      project_summary: sanitizeRich(currentProjectSummary),
      extra_information: sanitizeRich(currentExtraInformation),
      sections: currentSections
        .filter((s) => {
          // For showcase/product sections, allow if they have a title (even without items, so users can add products later)
          if (s.type === 'showcase' || s.type === 'product') {
            // Allow showcase sections with title, even if items array is empty (user can add products later)
            return (s.title && String(s.title).trim()) ? true : (Array.isArray(s.items) && s.items.length > 0);
          }
          // For text sections, require title or content
          return (s.title && String(s.title).trim()) || (s.content && String(s.content).trim());
        })
        .map((s) => {
          const base = {
            content: sanitizeRich(s.content),
            title: (s.title && String(s.title).trim()) || undefined,
            // Backend expects 'product' instead of our internal 'showcase'
            type: s.type === 'showcase' ? 'product' : 'text',
          };
          if (s.type === 'showcase') {
            const items = (s.items || []).map((it) => {
              const product = catalogProducts.find(p => String(p.id) === String(it.productId));
              const qtyNum = Number(it.qty) || 0;
              const priceNum = Number(it.unitPrice ?? (product?.price || 0)) || 0;
              const discountNum = Number(it.discountPct || 0) || 0;
              const total = it.total || (qtyNum * priceNum * (1 - discountNum / 100));
              const resolvedId = (it.productId != null && it.productId !== '') ? Number(it.productId) : undefined;
              const resolvedName = product?.name || (it.productName || '');
              return {
                product_id: resolvedId,
                product_name: resolvedName || undefined,
                name: resolvedName || undefined,
                qty: qtyNum,
                price: priceNum,
                discount: discountNum,
                total: total,
              };
            });
            // Backend expects key 'products' within product sections
            return { ...base, products: items };
          }
          return base;
        }),
      structure: {
        // Build structure from ref to ensure latest values (not from state which may be stale)
        include_custom_sections: currentProposalData.includeCustomProposalSections ?? false,
        include_exec_summary: currentProposalData.includeExecutiveSummary ?? false,
        include_investment_table: currentProposalData.includeInvestmentTable ?? false,
        include_project_summary: currentProposalData.includeProjectSummary ?? false,
        include_proven_process: currentProposalData.includeOurProvenProcess ?? false,
        include_extra_information: currentProposalData.includeExtraInformation ?? false,
      },
    };

    // Do not inject a Proven Process section; backend exposes proven_process_image_url separately
    try { /* no-op */ } catch {}

    // Remove undefined keys recursively
    const pruneUndefined = (obj) => {
      if (Array.isArray(obj)) {
        const arr = obj.map(pruneUndefined).filter((v) => v !== undefined);
        return arr.length === 0 ? undefined : arr;
      }
      if (obj && typeof obj === 'object') {
        const out = {};
        Object.keys(obj).forEach((k) => {
          const v = pruneUndefined(obj[k]);
          if (v === undefined) return;
          out[k] = v;
        });
        return Object.keys(out).length === 0 ? undefined : out;
      }
      return obj;
    };

    const cleanedPayload = pruneUndefined(payload);
    
    // Always include investment_rows and sections arrays even if empty (to allow deletion of all rows/sections)
    // This ensures the backend receives empty arrays when all rows/sections are deleted
    if (cleanedPayload && typeof cleanedPayload === 'object') {
      cleanedPayload.investment_rows = payload.investment_rows || [];
      cleanedPayload.sections = payload.sections || [];
    }
    
    return cleanedPayload;
  };

  // Field-level validation function (returns field errors object)
  const validateFields = () => {
    const errors = {};
    const required = (v) => typeof v === 'string' ? v.trim() !== '' : v != null && String(v).trim() !== '';
    const emailRegex = /.+@.+\..+/;
    const toISODate = (val) => {
      if (!val) return null;
      const d = new Date(val);
      return Number.isNaN(d.getTime()) ? null : d.toISOString().slice(0, 10);
    };

    // Title validation
    // Allows: alphabets (letters), numbers, and spaces (alphanumeric values)
    // Requires: at least two alphabets (letters)
    // Max length: 100 characters
    // Disallows: special characters and emojis
    if (!required(proposalData.title)) {
      errors.title = 'Proposal title is required';
    } else {
      const titleStr = String(proposalData.title || '').trim();
      const withoutSpaces = titleStr.replace(/\s+/g, '');
      
      if (!withoutSpaces) {
        errors.title = 'Proposal title is required';
      } else if (titleStr.length > 100) {
        errors.title = 'Proposal title must not exceed 100 characters';
      } else {
        // Use the helper function to validate title
        // This checks: alphanumeric + spaces only, at least 2 alphabets
        if (!isTitleValid(titleStr)) {
          errors.title = 'Proposal title should be entered in alphabets as well as using alpha numeric value';
        }
      }
    }

    // Client company validation
    if (!required(proposalData.clientCompany)) {
      errors.clientCompany = 'Client company is required';
    } else {
      const cc = String(proposalData.clientCompany || '').trim();
      if (cc.length > 50) {
        errors.clientCompany = 'Client company must be at most 50 characters';
      } else if (cc.length === 1) {
        // Block any single character (alphabet, number, or special character)
        errors.clientCompany = 'Client company should not be only one character';
      } else if (/^\d+$/.test(cc)) {
        // Block numeric-only values (multiple digits)
        errors.clientCompany = 'Client company should not be only numeric values';
      } else {
        // Use Unicode-aware regex to check for letters (supports Hindi/Devanagari, Tamil, Spanish, French, and other languages)
        // \p{L} matches any Unicode letter (including accented characters like á, é, ñ, ç, etc.), \p{N} matches any Unicode number
        const hasUnicodeLetters = /\p{L}/u.test(cc);
        const hasUnicodeNumbers = /\p{N}/u.test(cc);
        const hasAsciiNumbers = /[0-9]/.test(cc);
        
        // Block if only special characters (no letters, no numbers)
        // Allow Unicode letters (including Hindi/Devanagari, Tamil, Spanish, French, and other scripts), ASCII letters, and numbers
        if (!hasUnicodeLetters && !hasUnicodeNumbers && !hasAsciiNumbers) {
          // Check if it's only emojis
      const noSpaces = cc.replace(/\s+/g, '');
      const emojiOnlyRegex = /^[\u{1F300}-\u{1F9FF}\u{2600}-\u{26FF}\u{2700}-\u{27BF}\u{1F600}-\u{1F64F}\u{1F680}-\u{1F6FF}\u{1F1E0}-\u{1F1FF}\u{1F900}-\u{1F9FF}\u{1FA00}-\u{1FA6F}\u{1FA70}-\u{1FAFF}\u{2190}-\u{21FF}\u{2300}-\u{23FF}\u{2B50}-\u{2B55}\u{FE00}-\u{FE0F}\u{200D}\u{20E3}\u{E000}-\u{F8FF}]+$/u;
          if (noSpaces && emojiOnlyRegex.test(noSpaces)) {
            errors.clientCompany = 'Client company should not be only emojis';
          } else {
            errors.clientCompany = 'Client company should not be only special characters';
          }
        } else {
          // Check for emoji-only (no letters or numbers)
          const noSpaces = cc.replace(/\s+/g, '');
          const emojiOnlyRegex = /^[\u{1F300}-\u{1F9FF}\u{2600}-\u{26FF}\u{2700}-\u{27BF}\u{1F600}-\u{1F64F}\u{1F680}-\u{1F6FF}\u{1F1E0}-\u{1F1FF}\u{1F900}-\u{1F9FF}\u{1FA00}-\u{1FA6F}\u{1FA70}-\u{1FAFF}\u{2190}-\u{21FF}\u{2300}-\u{23FF}\u{2B50}-\u{2B55}\u{FE00}-\u{FE0F}\u{200D}\u{20E3}\u{E000}-\u{F8FF}]+$/u;
          if (noSpaces && emojiOnlyRegex.test(noSpaces)) {
            // Block emoji-only values (no letters or numbers)
            errors.clientCompany = 'Client company should not be only emojis';
          }
          // Allow Unicode letters (including Hindi/Devanagari, Tamil, Spanish, French, and other scripts), ASCII letters, numbers, emojis when combined with letters/numbers
        }
      }
    }

    // Client POC name validation
    if (!required(proposalData.clientPOC)) {
      errors.clientPOC = 'Client POC name is required';
    }

    // Client POC email validation
    if (!required(proposalData.clientPOCEmail)) {
      errors.clientPOCEmail = 'Client POC email is required';
    } else if (!emailRegex.test(String(proposalData.clientPOCEmail || '').trim())) {
      errors.clientPOCEmail = 'Invalid email';
    }

    // Client phone validation (required field)
    // Show error if phone is empty or if provided but less than 7 digits (standard phone length)
    const phoneValue = String(proposalData.clientPOCPhone || '').trim();
    if (!phoneValue || phoneValue.length === 0) {
      errors.clientPOCPhone = 'Client phone is required';
    } else if (phoneValue.length < 7) {
      // Show warning for short phone numbers (but don't block checkout)
      errors.clientPOCPhone = 'Client phone looks too short';
    }

    // Valid Till date validation
    const validTillISO = toISODate(proposalData.validTill);
    if (!validTillISO) {
      errors.validTill = 'Valid Till date is required';
    } else {
      const todayISO = new Date().toISOString().slice(0,10);
      const tomorrowISO = new Date(Date.now() + 24*60*60*1000).toISOString().slice(0,10);
      
      // Prevent today's date
      if (validTillISO === todayISO) {
        errors.validTill = 'Valid Till cannot be today';
      } 
      // Prevent past dates
      else if (validTillISO < tomorrowISO) {
        errors.validTill = 'Valid Till cannot be a past date or today';
      }
    }

    // Sales person validation (recommended if sales people are configured)
    if (salesPeople && salesPeople.length > 0 && !required(proposalData.salesPerson)) {
      errors.salesPerson = 'Sales person is required';
    }

    // Sections validation when enabled
    if (proposalData.includeCustomProposalSections) {
      // Check for showcase sections with no products
      const emptyShowcaseSections = Array.isArray(sections) && sections.some((s) => {
        return (s.type === 'showcase' || s.type === 'product') && 
               (!Array.isArray(s.items) || s.items.length === 0);
      });
      
      if (emptyShowcaseSections) {
        errors.sections = 'Add at least one product to showcase sections';
      } else {
        // Check if there's any valid section
        const hasAnySection = Array.isArray(sections) && sections.some((s) => {
          const titleOk = s && s.title && String(s.title).trim() !== '';
          const contentOk = s && s.content && String(s.content).trim() !== '';
          const showcaseOk = s && (s.type === 'showcase' || s.type === 'product') && Array.isArray(s.items) && s.items.length > 0;
          return titleOk || contentOk || showcaseOk;
        });
        if (!hasAnySection) {
          errors.sections = 'Add at least one section or showcase item';
        }
      }
    }

    // Investment rows validation when table included
    if (proposalData.includeInvestmentTable) {
      const hasRow = Array.isArray(investmentRows) && investmentRows.some((r) => {
        if (r.rowType === 'service') {
          const nameOk = r.serviceName && String(r.serviceName).trim() !== '';
          const priceOk = Number(r.servicePrice) > 0 || Number(r.total) > 0;
          return nameOk && priceOk;
        }
        const itemOk = r.item && String(r.item).trim() !== '';
        const priceOk = Number(r.price) > 0 || Number(r.total) > 0;
        const qtyOk = (Number(r.qty) || 0) >= 0;
        return (itemOk && priceOk) || (priceOk && qtyOk);
      });
      const hasShowcase = Array.isArray(sections) && sections.some((s) => s.type === 'showcase' && Array.isArray(s.items) && s.items.length > 0);
      if (!hasRow && !hasShowcase) {
        errors.investmentRows = 'Add at least one investment row or showcase product';
      }
    }

    return errors;
  };

  // Lightweight validation without UI changes (kept for backward compatibility)
  const validateBeforeSubmit = () => {
    // Use validateFields instead of duplicating logic
    const fieldErrors = validateFields();
    const validationMessages = Object.values(fieldErrors);
    return { ok: validationMessages.length === 0, messages: validationMessages, flags: { sectionsMissing: !!fieldErrors.sections, investmentMissing: !!fieldErrors.investmentRows } };
  };

  // Function to scroll to proposal sections
  const scrollToProposalSections = () => {
    requestAnimationFrame(() => {
      setTimeout(() => {
        // Strategy 1: Try to find by ID (most reliable)
        const proposalSectionById = document.getElementById('proposal-sections-section');
        if (proposalSectionById) {
          const headerOffset = 80;
          const elementPosition = proposalSectionById.getBoundingClientRect().top;
          const offsetPosition = elementPosition + window.pageYOffset - headerOffset;
          
          window.scrollTo({
            top: offsetPosition,
            behavior: 'smooth'
          });
          
          // Also try scrolling the main content container if it exists
          const mainContent = document.querySelector('.main-content');
          if (mainContent) {
            const containerRect = mainContent.getBoundingClientRect();
            const elementRect = proposalSectionById.getBoundingClientRect();
            const scrollTop = mainContent.scrollTop + (elementRect.top - containerRect.top) - headerOffset;
            mainContent.scrollTo({
              top: Math.max(0, scrollTop),
              behavior: 'smooth'
            });
          }
          return;
        }
        
        // Strategy 2: Find the proposal sections header - search for h2 containing "Proposal Sections"
        const allHeaders = document.querySelectorAll('.proposal-section h2');
        let proposalSectionsHeader = null;
        for (const header of allHeaders) {
          if (header.textContent && header.textContent.trim() === 'Proposal Sections') {
            proposalSectionsHeader = header;
            break;
          }
        }
        
        if (proposalSectionsHeader) {
          const proposalSection = proposalSectionsHeader.closest('.proposal-section');
          if (proposalSection) {
            const headerOffset = 80;
            const elementPosition = proposalSection.getBoundingClientRect().top;
            const offsetPosition = elementPosition + window.pageYOffset - headerOffset;
            
            window.scrollTo({
              top: offsetPosition,
              behavior: 'smooth'
            });
            
            // Also try scrolling the main content container if it exists
            const mainContent = document.querySelector('.main-content');
            if (mainContent) {
              const containerRect = mainContent.getBoundingClientRect();
              const elementRect = proposalSection.getBoundingClientRect();
              const scrollTop = mainContent.scrollTop + (elementRect.top - containerRect.top) - headerOffset;
              mainContent.scrollTo({
                top: Math.max(0, scrollTop),
                behavior: 'smooth'
              });
            }
            return;
          }
        }
        
        // Strategy 3: Try to find by error message location (look for error-message class near proposal sections)
        const errorMessages = document.querySelectorAll('.error-message');
        for (const errorMsg of errorMessages) {
          const proposalSection = errorMsg.closest('.proposal-section');
          if (proposalSection) {
            // Check if this section contains "Proposal Sections" header
            const header = proposalSection.querySelector('h2');
            if (header && (header.textContent && header.textContent.trim() === 'Proposal Sections')) {
              const headerOffset = 80;
              const elementPosition = proposalSection.getBoundingClientRect().top;
              const offsetPosition = elementPosition + window.pageYOffset - headerOffset;
              
              window.scrollTo({
                top: offsetPosition,
                behavior: 'smooth'
              });
              
              const mainContent = document.querySelector('.main-content');
              if (mainContent) {
                const containerRect = mainContent.getBoundingClientRect();
                const elementRect = proposalSection.getBoundingClientRect();
                const scrollTop = mainContent.scrollTop + (elementRect.top - containerRect.top) - headerOffset;
                mainContent.scrollTo({
                  top: Math.max(0, scrollTop),
                  behavior: 'smooth'
                });
              }
              return;
            }
          }
        }
        
        // Fallback: scroll to first error if proposal sections not found
        scrollToFirstError();
      }, 300);
    });
  };

  // Function to check if at least one product is added
  const hasAtLeastOneProduct = () => {
    // Check for investment rows
    const hasRow = Array.isArray(investmentRows) && investmentRows.some((r) => {
      if (r.rowType === 'service') {
        const nameOk = r.serviceName && String(r.serviceName).trim() !== '';
        const priceOk = Number(r.servicePrice) > 0 || Number(r.total) > 0;
        return nameOk && priceOk;
      }
      const itemOk = r.item && String(r.item).trim() !== '';
      const priceOk = Number(r.price) > 0 || Number(r.total) > 0;
      const qtyOk = (Number(r.qty) || 0) >= 0;
      return (itemOk && priceOk) || (priceOk && qtyOk);
    });
    
    // Check for showcase products
    const hasShowcase = Array.isArray(sections) && sections.some((s) => s.type === 'showcase' && Array.isArray(s.items) && s.items.length > 0);
    
    return hasRow || hasShowcase;
  };

  // Function to scroll to a specific section based on error field
  const scrollToErrorSection = (errorField) => {
    requestAnimationFrame(() => {
      setTimeout(() => {
        let targetElement = null;
        const headerOffset = 80;
        
        // Map error fields to their corresponding sections
        switch (errorField) {
          case 'title':
          case 'clientCompany':
          case 'clientEmail':
          case 'validTill':
          case 'salesPerson':
            // These are in the Proposal Details section (form)
            targetElement = formRef.current || document.querySelector('form.proposal-section');
            break;
          
          case 'sections':
            // Proposal Sections section
            targetElement = document.getElementById('proposal-sections-section');
            if (!targetElement) {
              // Fallback: find by header text
              const allHeaders = document.querySelectorAll('.proposal-section h2');
              for (const header of allHeaders) {
                if (header.textContent && header.textContent.trim() === 'Proposal Sections') {
                  targetElement = header.closest('.proposal-section');
                  break;
                }
              }
            }
            break;
          
          case 'investmentRows':
            // Investment Rows section - find by looking for "$ Investment Table" header
            const allHeaders = document.querySelectorAll('.proposal-section h2');
            for (const header of allHeaders) {
              if (header.textContent && (header.textContent.includes('Investment Table') || header.textContent.includes('$ Investment'))) {
                targetElement = header.closest('.proposal-section');
                break;
              }
            }
            // Fallback: find by error message
            if (!targetElement) {
              const investmentErrorMsg = document.querySelector('.error-message');
              if (investmentErrorMsg && investmentErrorMsg.textContent && investmentErrorMsg.textContent.includes('investment')) {
                targetElement = investmentErrorMsg.closest('.proposal-section');
              }
            }
            break;
          
          default:
            // For any other error, try to find the error message and scroll to its section
            const errorMessages = document.querySelectorAll('.error-message');
            for (const errorMsg of errorMessages) {
              const section = errorMsg.closest('.proposal-section');
              if (section) {
                targetElement = section;
                break;
              }
            }
        }
        
        // If we found a target element, scroll to it
        if (targetElement) {
          const elementPosition = targetElement.getBoundingClientRect().top;
          const offsetPosition = elementPosition + window.pageYOffset - headerOffset;
          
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
          return;
        }
        
        // Fallback: use the existing scrollToFirstError function
        scrollToFirstError();
      }, 300);
    });
  };

  // Function to validate before sending (exposed for Layout to call)
  const validateBeforeSend = () => {
    const errors = validateFields();
    
    // Show all errors in the UI
    setFieldErrors(errors);
    
    // Set section and investment error messages for display
    setSectionsErrorMsg(errors.sections || '');
    setInvestmentErrorMsg(errors.investmentRows || '');
    
    // If there are any validation errors, block checkout and scroll to first error
    if (Object.keys(errors).length > 0) {
      // Get the first error field and scroll to its section
      const firstErrorField = Object.keys(errors)[0];
      scrollToErrorSection(firstErrorField);
      return false;
    }
    
    // Check if at least one product is added
    const hasProduct = hasAtLeastOneProduct();
    if (!hasProduct) {
      // No product added - scroll to proposal sections instead of navigating
      setInvestmentErrorMsg('Add at least one investment row or showcase product');
      scrollToErrorSection('investmentRows');
      return false;
    }
    
    // Validation passed
    return true;
  };

  // Expose validateBeforeSend function to window for Layout to access
  useEffect(() => {
    if (typeof window !== 'undefined') {
      window.validateProposalBeforeSend = validateBeforeSend;
    }
    return () => {
      if (typeof window !== 'undefined') {
        delete window.validateProposalBeforeSend;
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [proposalData, sections, investmentRows, salesPeople]);

  // Function to save custom extra information as new default
  const saveCustomExtraInformationAsDefault = async () => {
    try {
      // Only save if the current content is different from the default
      if (extraInformation && extraInformation !== defaultExtraInformation && String(extraInformation).trim() !== '') {
        // Get current company settings
        const currentSettings = await apiCall(API_ENDPOINTS.COMPANY_SETTINGS_GET, { method: 'GET' });
        
        // Update the default extra information
        const updatedSettings = {
          ...currentSettings,
          default_extra_information: extraInformation
        };
        
        // Save updated settings
        const fd = new FormData();
        fd.append('data', JSON.stringify(updatedSettings));
        
        await apiCall(API_ENDPOINTS.COMPANY_SETTINGS_POST, {
          method: 'POST',
          body: fd
        });
        
        // Update local default
        setDefaultExtraInformation(extraInformation);
        
        console.log('Default extra information updated successfully');
      }
    } catch (error) {
      console.error('Failed to save default extra information:', error);
      // Don't show error to user as this is a background operation
    }
  };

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

  const onSubmit = async (e, opts = {}) => {
    e.preventDefault();
    setSubmitError('');
    setSubmitSuccess('');
    
    // Validate before saving
    const errors = validateFields();
    
    // For create revision, phone validation is optional (don't block)
    // For checkout and other operations, phone validation blocks
    const isCreateRevision = opts?.isCreateRevision || !!(formRef.current && formRef.current.dataset.isCreateRevision === '1') || isPreparingRevision || isPreparingRevisionRef.current;
    const blockingErrors = { ...errors };
    
    if (isCreateRevision && blockingErrors.clientPOCPhone) {
      // Remove phone error from blocking errors for create revision
      // Keep it in fieldErrors to show as warning
      delete blockingErrors.clientPOCPhone;
    }
    
    // Show all errors in UI (including phone warning for revisions)
    setFieldErrors(errors);
    // Set section and investment error messages for display
    setSectionsErrorMsg(errors.sections || '');
    setInvestmentErrorMsg(errors.investmentRows || '');
    
    // Only block if there are blocking errors (phone excluded for revisions)
    if (Object.keys(blockingErrors).length > 0) {
      scrollToFirstError();
      return; // Prevent save if validation fails
    }
    
    // Clear errors if validation passes
    setFieldErrors({});
    setSectionsErrorMsg('');
    setInvestmentErrorMsg('');
    
    setSubmitting(true);
    
    // pick flag from dataset if present
    if (!opts || typeof opts.isCreateRevision === 'undefined') {
      opts = { ...opts, isCreateRevision: !!(formRef.current && formRef.current.dataset.isCreateRevision === '1') };
    }
    // Also check isPreparingRevision state - if user is in revision creation mode, always create new revision
    // This handles the case where user navigates to preview and comes back (state might be preserved)
    const shouldCreateRevision = opts?.isCreateRevision || isPreparingRevision || isPreparingRevisionRef.current;
    
    // Determine operation type and set loading message
    if (sourceProposalId) {
      if (shouldCreateRevision) {
        setOperationType('revision');
        setLoadingMessage('Creating revision...');
      } else {
        setOperationType('update');
        setLoadingMessage('Updating proposal...');
      }
    } else {
      setOperationType('create');
      setLoadingMessage('Creating proposal...');
    }
    
    // Dispatch event to notify Layout component that submitting has started
    const buttonType = shouldCreateRevision ? 'create-revision' : 'save';
    window.dispatchEvent(new CustomEvent('proposal:submitting-start', { detail: { buttonType } }));
    const cleanedPayload = buildCleanedPayload();
    const revisionNotesPayload = opts?.revisionNotes ? String(opts.revisionNotes) : undefined;
    // Guard against oversized payloads (large PDFs/images)
    try {
      const bodyStr = JSON.stringify(cleanedPayload);
      const approxBytes = new Blob([bodyStr]).size;
      if (approxBytes > 5 * 1024 * 1024) { // 5MB
        setSubmitError('Payload too large (>5MB). Please reduce file sizes or remove large attachments.');
        setSubmitting(false);
        return;
      }
    } catch (_) { /* ignore size calc errors */ }
    try {
      if (sourceProposalId) {
        if (shouldCreateRevision) {
          // Fetch latest revision number to avoid duplicate key errors
          let nextNotes = revisionNotesPayload;
          try {
            const revs = await apiCall(API_ENDPOINTS.PROPOSAL_REVISIONS(sourceProposalId), { method: 'GET' });
            const list = Array.isArray(revs) ? revs : (revs?.items || revs?.results || revs?.data || []);
            // backend should auto-increment; we just post data+notes. We fetch only to ensure backend is reachable
            // no client-side number sent
          } catch {}
          await apiCall(API_ENDPOINTS.PROPOSAL_REVISIONS(sourceProposalId), {
            method: 'POST',
            headers: { 'Accept': 'application/json', 'Content-Type': 'application/json' },
            body: JSON.stringify({ data: cleanedPayload, revision_notes: nextNotes }),
          });
          // Save custom extra information as new default if it was modified
          await saveCustomExtraInformationAsDefault();
          
          // Show success message and stay on page
          showSuccessMessage('Revision submitted successfully.');
          invalidateProposals(); // Invalidate cache to refresh dashboard
          // Close modal and clear revision creation mode
          setShowRevisionModal(false);
          setIsPreparingRevision(false);
          isPreparingRevisionRef.current = false;
          // Clear sessionStorage flag
          try {
            if (sourceProposalId) {
              sessionStorage.removeItem(`isPreparingRevision:${sourceProposalId}`);
            }
          } catch {}
          window.dispatchEvent(new CustomEvent('proposal:revision-mode-changed', { detail: { isPreparingRevision: false } }));
        } else {
          if (currentRevisionNumber !== null && currentRevisionNumber !== undefined) {
            await apiCall(API_ENDPOINTS.PROPOSAL_REVISION_BY_NUM(sourceProposalId, currentRevisionNumber), {
              method: 'PUT',
              headers: { 'Accept': 'application/json', 'Content-Type': 'application/json' },
              body: JSON.stringify({ data: cleanedPayload }),
            });
            
            // Save custom extra information as new default if it was modified
            await saveCustomExtraInformationAsDefault();
            
            // Show success message and stay on page
            showSuccessMessage('Revision updated successfully.');
            invalidateProposals(); // Invalidate cache to refresh dashboard
            return; // Exit early to prevent showing proposal update message
          } else {
            // Update proposal via multipart: 'data' + optional files
            const fdUpdate = new FormData();
            const payloadWithDeletes = { ...cleanedPayload };
            if (removeClientLogo) payloadWithDeletes.delete_client_logo = true;
            fdUpdate.append('data', JSON.stringify(payloadWithDeletes));
            if (removeClientLogo) fdUpdate.append('delete_client_logo', 'true');
            // Optional client logo file
            try {
              const logoInput = document.querySelector('input[name="client_logo_file"]');
              const logoFile = logoInput && logoInput.files ? logoInput.files[0] : null;
              if (logoFile) {
                fdUpdate.append('client_logo_file', logoFile);
              } else if (clientLogoB64 && /^data:image\//.test(clientLogoB64)) {
                const res = await fetch(clientLogoB64);
                const blob = await res.blob();
                fdUpdate.append('client_logo_file', new File([blob], 'client_logo.png', { type: blob.type || 'image/png' }));
              }
            } catch {}
            await apiCall(API_ENDPOINTS.UPDATE_PROPOSAL(sourceProposalId), {
              method: 'PUT',
              body: fdUpdate,
            });
            // Reset delete flags after successful update
            setRemoveClientLogo(false);
            
          // Removed: final PDF upload via separate endpoint; handled in multipart
          // Save custom extra information as new default if it was modified
          await saveCustomExtraInformationAsDefault();
          
            // Show success message and stay on page
            showSuccessMessage('Proposal updated successfully.');
            invalidateProposals(); // Invalidate cache to refresh dashboard
          }
        }
      } else {
        // Create proposal via multipart endpoint: 'data' + optional files
        const fd = new FormData();
        fd.append('data', JSON.stringify(cleanedPayload));
        // Attach client logo (prefer file if provided in UI, else b64 converted)
        try {
          const logoInput = document.querySelector('input[name="client_logo_file"]');
          const logoFile = logoInput && logoInput.files ? logoInput.files[0] : null;
          if (logoFile) {
            fd.append('client_logo_file', logoFile);
          } else if (clientLogoB64 && /^data:image\//.test(clientLogoB64)) {
            const res = await fetch(clientLogoB64);
            const blob = await res.blob();
            fd.append('client_logo_file', new File([blob], 'client_logo.png', { type: blob.type || 'image/png' }));
          }
        } catch {}
        const created = await apiCall(API_ENDPOINTS.CREATE_PROPOSAL, {
          method: 'POST',
          body: fd,
        });
        // Removed: separate upload after create; already included in multipart
        
        // Set sourceProposalId so auto-save can work for future edits
        if (created && created.id) {
          const proposalIdStr = String(created.id);
          sourceProposalIdRef.current = proposalIdStr;
          setSourceProposalId(proposalIdStr);
        }
        
        // Save custom extra information as new default if it was modified
        await saveCustomExtraInformationAsDefault();
        
        // Show success message and stay on page
        showSuccessMessage('Proposal created successfully.');
        invalidateProposals(); // Invalidate cache to refresh dashboard
      }
    } catch (err) {
      const message = err?.message || '';
      // Fallback retry without attachments if network/CORS issue encountered
      if (
        message.includes('Network/CORS error') ||
        message.includes('Failed to fetch') ||
        message.includes('500') ||
        message.includes('502') ||
        message.toLowerCase().includes('bad gateway')
      ) {
        try {
          const litePayload = buildCleanedPayload({ omitAttachments: true });
          if (sourceProposalId) {
            if (shouldCreateRevision) {
              await apiCall(API_ENDPOINTS.PROPOSAL_REVISIONS(sourceProposalId), {
                method: 'POST',
                headers: { 'Accept': 'application/json', 'Content-Type': 'application/json' },
                body: JSON.stringify({ data: litePayload, revision_notes: revisionNotesPayload }),
              });
              setSubmitError('');
              
              // Save custom extra information as new default if it was modified
              await saveCustomExtraInformationAsDefault();
              
              // Show success message and stay on page (fallback)
              showSuccessMessage('Revision submitted successfully.');
              invalidateProposals(); // Invalidate cache to refresh dashboard
              // Close modal and clear revision creation mode
              setShowRevisionModal(false);
              setIsPreparingRevision(false);
              isPreparingRevisionRef.current = false;
              // Clear sessionStorage flag
              try {
                if (sourceProposalId) {
                  sessionStorage.removeItem(`isPreparingRevision:${sourceProposalId}`);
                }
              } catch {}
              window.dispatchEvent(new CustomEvent('proposal:revision-mode-changed', { detail: { isPreparingRevision: false } }));
            } else {
              await apiCall(API_ENDPOINTS.UPDATE_PROPOSAL(sourceProposalId), {
                method: 'PUT',
                headers: { 'Accept': 'application/json', 'Content-Type': 'application/json' },
                body: JSON.stringify(litePayload),
              });
              setSubmitError('');
              
              // Save custom extra information as new default if it was modified
              await saveCustomExtraInformationAsDefault();
              
              // Show success message and stay on page (fallback)
              showSuccessMessage('Proposal updated successfully.');
              invalidateProposals(); // Invalidate cache to refresh dashboard
            }
          } else {
            const fdLite = new FormData();
            fdLite.append('data', JSON.stringify(litePayload));
            await apiCall(API_ENDPOINTS.CREATE_PROPOSAL, {
              method: 'POST',
              body: fdLite,
            });
            setSubmitError('');
            
            // Save custom extra information as new default if it was modified
            await saveCustomExtraInformationAsDefault();
            
            // Show success message and stay on page (fallback)
            showSuccessMessage('Proposal created successfully.');
            invalidateProposals(); // Invalidate cache to refresh dashboard
          }
        } catch (err2) {
          setSubmitError(err2?.message || 'Failed to create proposal.');
        }
      } else {
        setSubmitError(message || 'Failed to create proposal.');
      }
    } finally {
      setSubmitting(false);
      setOperationType(null);
      setLoadingMessage('');
      // Dispatch event to notify Layout component that submitting has ended
      window.dispatchEvent(new Event('proposal:submitting-end'));
    }
  };

  const onResetForm = () => {
    // Dispatch event to notify Layout component that reset has started
    window.dispatchEvent(new Event('proposal:resetting-start'));
    
    // Set loading state for reset
    setSubmitting(true);
    setOperationType('reset');
    setLoadingMessage('Resetting form...');
    
    // Clear all timers first
    if (autoSaveDebounceRef.current) {
      clearTimeout(autoSaveDebounceRef.current);
      autoSaveDebounceRef.current = null;
    }
    if (emailLookupTimerRef.current) {
      clearTimeout(emailLookupTimerRef.current);
      emailLookupTimerRef.current = null;
    }
    if (clientLookupFadeTimerRef.current) {
      clearTimeout(clientLookupFadeTimerRef.current);
      clientLookupFadeTimerRef.current = null;
    }
    if (clientLookupClearTimerRef.current) {
      clearTimeout(clientLookupClearTimerRef.current);
      clientLookupClearTimerRef.current = null;
    }
    if (successMessageTimerRef.current) {
      clearTimeout(successMessageTimerRef.current);
      successMessageTimerRef.current = null;
    }
    
    // Add a small delay to show the loading state
    setTimeout(() => {
      // Determine default sales person before resetting
      const defaultPerson = (salesPeople && salesPeople.length > 0) 
        ? salesPeople.find(p => p.is_default) 
        : null;
      const defaultSalesPerson = defaultPerson ? defaultPerson.name : '';
      
      // Get default extra information (from company settings or template) with current validTill if available
      const currentValidTill = proposalDataRef.current?.validTill || null;
      const defaultExtraInfo = defaultExtraInformation || getDefaultExtraInformation(currentValidTill);
      
      // Reset all state
      const resetProposalData = {
        ...initialProposalData,
        salesPerson: defaultSalesPerson
      };
      setProposalData(resetProposalData);
      
      const resetExecutiveSummary = { situation: '', desiredFutureState: '', challenge: '', ourRecommendation: '' };
      setExecutiveSummary(resetExecutiveSummary);
      
      setProjectSummary('');
      setExtraInformation(defaultExtraInfo);
      
      updateInvestmentRows(initialInvestmentRows);
      updatePersonnel(initialPersonnel);
      updateSections(initialSections);
      
      // Reset all refs synchronously
      proposalDataRef.current = resetProposalData;
      executiveSummaryRef.current = resetExecutiveSummary;
      projectSummaryRef.current = '';
      extraInformationRef.current = defaultExtraInfo;
      investmentRowsRef.current = initialInvestmentRows;
      personnelRef.current = initialPersonnel;
      sectionsRef.current = initialSections;
      
      // Increment reset key to force re-render of form components (especially RichTextEditor)
      setFormResetKey(prev => prev + 1);
      
      // Check if we're editing a proposal or revision - if so, preserve proposal ID and revision number
      const params = new URLSearchParams(location.search);
      const urlSourceId = params.get('sourceId');
      const urlRevision = params.get('revision');
      const isEditingProposal = urlSourceId; // Has sourceId means we're editing an existing proposal
      const isEditingRevision = urlSourceId && urlRevision; // Has both means we're editing a specific revision
      
      if (isEditingProposal) {
        // We're editing a proposal or revision - preserve the proposal ID
        const proposalIdStr = String(urlSourceId);
        sourceProposalIdRef.current = proposalIdStr;
        setSourceProposalId(proposalIdStr);
        
        if (isEditingRevision) {
          // We're editing a specific revision - preserve the revision number
          const revisionNum = Number(urlRevision);
          setCurrentRevisionNumber(revisionNum);
          console.log('Reset: Preserving revision context', { proposalId: proposalIdStr, revision: revisionNum });
        } else {
          // We're editing base proposal - clear revision number
          setCurrentRevisionNumber(null);
          console.log('Reset: Preserving proposal context, clearing revision', { proposalId: proposalIdStr });
        }
        // Don't clear sourceId or revision from URL - keep the context
      } else {
        // We're creating a new proposal - clear everything
        setSourceProposalId('');
        sourceProposalIdRef.current = null;
        initialEmailRef.current = null; // Clear initial email ref
        isCreatingProposalRef.current = false;
        setCurrentRevisionNumber(null); // Clear revision number
        
        // Clear sourceId from URL to prevent loading old proposal data on reload
        try {
          const currentUrl = new URL(window.location.href);
          const currentParams = new URLSearchParams(currentUrl.search);
          if (currentParams.has('sourceId')) {
            currentParams.delete('sourceId');
            currentParams.delete('revision'); // Also clear revision parameter
            const newUrl = `${currentUrl.pathname}${currentParams.toString() ? '?' + currentParams.toString() : ''}`;
            window.history.replaceState({}, '', newUrl);
            console.log('Reset: Cleared sourceId from URL to prevent loading old proposal data');
          }
        } catch (urlErr) {
          console.warn('Reset: Failed to clear sourceId from URL:', urlErr);
        }
      }
      
      // Reset client logo
      setClientLogoB64('');
      setClientLogoMime('image/png');
      setExistingClientLogoUrl('');
      setRemoveClientLogo(false);
      setLogoError('');
      
      // Clear the file input element
      try {
        const logoInput = document.querySelector('input[name="client_logo_file"]');
        if (logoInput) logoInput.value = '';
      } catch {}
      
      // Clear validation errors
      setFieldErrors({});
      setSectionsErrorMsg('');
      setInvestmentErrorMsg('');
      
      // Clear client lookup state
      setClientLookupMessage('');
      setClientLookupStatus('');
      setClientLookupFadeOut(false);
      setIsClientLookupLoading(false);
      lastLookedUpEmailRef.current = '';
      
      // Clear success/error messages
      setSubmitError('');
      setSubmitSuccess('');
      setToast({ message: '', type: '' });
      
      // Reset auto-save state
      setIsSaving(false);
      setLastSaveTime(null);
      
      // Reset form helper states (for adding new rows/sections)
      setNewCustomRowType('service');
      // Default title and type for new sections
      setNewSectionTitle('Products');
      // Default back to "Product Showcase" when resetting the add-section form
      setNewSectionType('showcase');
      setNewSectionContent('');
      setShowSectionForm(false);
      
      // Reset loading states
      setSubmitting(false);
      setOperationType(null);
      setLoadingMessage('');
      
      // Dispatch event to notify Layout component that reset has ended
      window.dispatchEvent(new Event('proposal:resetting-end'));
    }, 500); // 500ms delay to show loading state
  };

  // Removed manual draft save logic

  // Create revision handler - use useCallback to ensure it has latest state
  const handleCreateRevision = useCallback((e) => {
    // Prevent default if it's an event
    if (e && e.preventDefault) {
      e.preventDefault();
    }
    if (e && e.stopPropagation) {
      e.stopPropagation();
    }
    // Enter revision creation mode - don't open modal yet
    setIsPreparingRevision(true);
    isPreparingRevisionRef.current = true;
    // Persist revision creation mode in sessionStorage to survive navigation
    try {
      const params = new URLSearchParams(location.search);
      const srcId = params.get('sourceId');
      if (srcId) {
        sessionStorage.setItem(`isPreparingRevision:${srcId}`, 'true');
      }
    } catch {}
    // Notify Layout component about revision mode
    window.dispatchEvent(new CustomEvent('proposal:revision-mode-changed', { detail: { isPreparingRevision: true } }));
  }, [location.search]);

  // Listen for cancel revision mode event
  useEffect(() => {
    const handleCancelRevision = () => {
      setIsPreparingRevision(false);
      isPreparingRevisionRef.current = false;
      // Clear sessionStorage flag
      try {
        const params = new URLSearchParams(location.search);
        const srcId = params.get('sourceId');
        if (srcId) {
          sessionStorage.removeItem(`isPreparingRevision:${srcId}`);
        }
      } catch {}
      window.dispatchEvent(new CustomEvent('proposal:revision-mode-changed', { detail: { isPreparingRevision: false } }));
    };
    window.addEventListener('proposal:cancel-revision', handleCancelRevision);
    return () => window.removeEventListener('proposal:cancel-revision', handleCancelRevision);
  }, [location.search]);

  // Wire top header buttons via window events
  useEffect(() => {
    const handleReset = () => onResetForm();
    const handleSave = async (_e, detail = {}) => {
      // If we're preparing a revision, show notes modal instead of saving
      if (isPreparingRevisionRef.current) {
        setShowRevisionModal(true);
        return;
      }
      
      // For existing proposals, trigger immediate auto-save for faster feedback
      // For new proposals, use form submit to create the proposal (with validation)
      if (sourceProposalIdRef.current) {
        // Existing proposal - only validate email format, skip all other validations
        const currentProposalData = proposalDataRef.current || proposalData;
        const emailRegex = /.+@.+\..+/;
        const clientPOCEmail = String(currentProposalData?.clientPOCEmail || '').trim();
        
        // Only validate email format if email is provided
        if (clientPOCEmail && !emailRegex.test(clientPOCEmail)) {
          // Email format is invalid - show error
          setFieldErrors({ clientPOCEmail: 'Invalid email format' });
          scrollToErrorSection('clientPOCEmail');
          return;
        }
        
        // Clear any previous errors
        setFieldErrors({});
        
        // Trigger immediate save (no other validations)
        try {
          await autoSave(true);
          // Show success feedback
          showSuccessMessage('Proposal saved successfully.');
          // Note: Don't invalidate cache on auto-save to avoid excessive refreshes
          // Cache will be invalidated on explicit form submission
        } catch (err) {
          console.error('Save failed:', err);
          showToast('Failed to save proposal. Please try again.', 'error');
        }
      } else {
        // New proposal - use form submit to create it (includes full validation)
        try {
          // Attach flag to form element for this submit cycle
          if (formRef.current) {
            formRef.current.dataset.isCreateRevision = detail.isCreateRevision ? '1' : '';
            formRef.current?.requestSubmit?.();
          }
        } catch (err) {
          console.error('Form submit failed:', err);
          if (formRef.current) {
            formRef.current.dispatchEvent(new Event('submit', { cancelable: true, bubbles: true }));
          }
        } finally {
          // clear flag after submit attempt
          if (formRef.current) delete formRef.current.dataset.isCreateRevision;
        }
      }
    };
    const handlePreview = () => {
      // placeholder for preview behavior
    };
    const handleSend = () => {
      // placeholder: could trigger a send flow; currently does a submit
      try {
        formRef.current?.requestSubmit?.();
      } catch (_) {
        if (formRef.current) formRef.current.dispatchEvent(new Event('submit', { cancelable: true, bubbles: true }));
      }
    };
    window.addEventListener('proposal:reset', handleReset);
    const onProposalSave = (ev) => {
      const detail = ev?.detail || {};
      handleSave(ev, detail);
    };
    window.addEventListener('proposal:save', onProposalSave);
    window.addEventListener('proposal:create-revision', handleCreateRevision);
    window.addEventListener('proposal:preview', handlePreview);
    window.addEventListener('proposal:send', handleSend);
    return () => {
      window.removeEventListener('proposal:reset', handleReset);
      window.removeEventListener('proposal:save', onProposalSave);
      window.removeEventListener('proposal:create-revision', handleCreateRevision);
      window.removeEventListener('proposal:preview', handlePreview);
      window.removeEventListener('proposal:send', handleSend);
    };
  }, [handleCreateRevision]);

  // Cleanup success message timer on unmount
  useEffect(() => {
    return () => {
      if (successMessageTimerRef.current) {
        clearTimeout(successMessageTimerRef.current);
      }
    };
  }, []);

  return (
    <>
      {/* View-only banner - Hidden on preview page */}
      {isViewOnly && location.pathname !== '/proposals/preview' && (
        <div style={{ 
          marginTop: '20px', 
          padding: '12px 16px', 
          background: 'linear-gradient(135deg, #3b82f6 0%, #1d4ed8 100%)', 
          color: 'white', 
          borderRadius: '8px',
          marginBottom: '16px',
          display: 'flex', 
          alignItems: 'center', 
          justifyContent: 'space-between',
          gap: 8,
          boxShadow: '0 4px 12px rgba(59, 130, 246, 0.3)'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flex: 1 }}>
            <Eye size={20} />
            <div>
              <div style={{ fontWeight: 700, fontSize: 16 }}>View-Only Mode</div>
              <div style={{ fontSize: 14, opacity: 0.9 }}>This proposal is read-only. You cannot make changes to sent or accepted proposals.</div>
            </div>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            {isSent && sourceProposalId && (
              <button
                onClick={() => {
                  const revNum = currentRevisionNumber;
                  const url = revNum 
                    ? `/proposals/preview?sourceId=${encodeURIComponent(sourceProposalId)}&revision=${revNum}&viewOnly=true&fromSent=true`
                    : `/proposals/preview?sourceId=${encodeURIComponent(sourceProposalId)}&viewOnly=true&fromSent=true`;
                  navigate(url);
                }}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 8,
                  padding: '8px 16px',
                  background: 'rgba(255, 255, 255, 0.2)',
                  border: '1px solid rgba(255, 255, 255, 0.3)',
                  borderRadius: '6px',
                  color: 'white',
                  fontSize: '14px',
                  fontWeight: 600,
                  cursor: 'pointer',
                  transition: 'all 0.2s',
                  whiteSpace: 'nowrap'
                }}
                onMouseEnter={(e) => {
                  e.currentTarget.style.background = 'rgba(255, 255, 255, 0.3)';
                  e.currentTarget.style.borderColor = 'rgba(255, 255, 255, 0.5)';
                }}
                onMouseLeave={(e) => {
                  e.currentTarget.style.background = 'rgba(255, 255, 255, 0.2)';
                  e.currentTarget.style.borderColor = 'rgba(255, 255, 255, 0.3)';
                }}
              >
                <Send size={16} />
                Resend
              </button>
            )}
            {isAccepted && signedPdfUrl && (
              <button
                type="button"
                onClick={() => openPdfSmart(signedPdfUrl)}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 8,
                  padding: '8px 16px',
                  background: 'rgba(255, 255, 255, 0.2)',
                  border: '1px solid rgba(255, 255, 255, 0.3)',
                  borderRadius: '6px',
                  color: 'white',
                  fontSize: '14px',
                  fontWeight: 600,
                  cursor: 'pointer',
                  transition: 'all 0.2s',
                  whiteSpace: 'nowrap'
                }}
                onMouseEnter={(e) => {
                  e.currentTarget.style.background = 'rgba(255, 255, 255, 0.3)';
                  e.currentTarget.style.borderColor = 'rgba(255, 255, 255, 0.5)';
                }}
                onMouseLeave={(e) => {
                  e.currentTarget.style.background = 'rgba(255, 255, 255, 0.2)';
                  e.currentTarget.style.borderColor = 'rgba(255, 255, 255, 0.3)';
                }}
              >
                <DownloadIcon size={16} />
                View Accepted Proposal PDF
              </button>
            )}
            {isAccepted && sourceProposalId && (
              <button
                onClick={() => navigate(`/analytics?proposalId=${encodeURIComponent(sourceProposalId)}`)}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 8,
                  padding: '8px 16px',
                  background: 'rgba(255, 255, 255, 0.2)',
                  border: '1px solid rgba(255, 255, 255, 0.3)',
                  borderRadius: '6px',
                  color: 'white',
                  fontSize: '14px',
                  fontWeight: 600,
                  cursor: 'pointer',
                  transition: 'all 0.2s',
                  whiteSpace: 'nowrap'
                }}
                onMouseEnter={(e) => {
                  e.currentTarget.style.background = 'rgba(255, 255, 255, 0.3)';
                  e.currentTarget.style.borderColor = 'rgba(255, 255, 255, 0.5)';
                }}
                onMouseLeave={(e) => {
                  e.currentTarget.style.background = 'rgba(255, 255, 255, 0.2)';
                  e.currentTarget.style.borderColor = 'rgba(255, 255, 255, 0.3)';
                }}
              >
                <BarChart2 size={16} />
                Analytics
              </button>
            )}
          </div>
        </div>
      )}
      {/* Revision notes banner (for loaded revisions) */}
      {!!sourceProposalId && !!loadedRevisionNotes && (
        <div style={{ marginTop: isViewOnly ? '0' : '-30px', padding: '0 0 8px', display: 'flex', alignItems: 'baseline', gap: 6 }}>
          <span style={{ color: '#b45309', fontWeight: 800, fontSize: 14 }}>Revision Notes:</span>
          <span style={{ color: '#f59e0b', fontSize: 14 }}>{loadedRevisionNotes}</span>
        </div>
      )}
      {/* Create Revision Modal */}
      {showRevisionModal && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.35)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 50 }}>
          <div style={{ width: 'min(720px, 92vw)', background: '#fff', borderRadius: 12, boxShadow: '0 20px 50px rgba(0,0,0,0.25)' }}>
            <div style={{ padding: 24, borderBottom: '1px solid #eef2f7' }}>
              <h2 style={{ margin: 0, fontSize: 22, fontWeight: 800 }}>Create New Revision</h2>
            </div>
            <div style={{ padding: 24 }}>
              <p style={{ marginTop: 0, color: '#374151' }}>
                This will create revision {Number(new URLSearchParams(location.search).get('revision') || 0) + 1} of your proposal. The previous revision will be archived.
              </p>
              <div style={{ marginTop: 12 }}>
                <div style={{ fontWeight: 700, marginBottom: 8 }}>Revision Notes (Optional)</div>
                <textarea
                  value={revisionNotes}
                  onChange={(e)=>setRevisionNotes(e.target.value)}
                  placeholder="What changes are you making in this revision?"
                  style={{ width: '100%', minHeight: 120, border: '1px solid #e5e7eb', borderRadius: 8, padding: 12, outline: 'none' }}
                />
              </div>
            </div>
            <div style={{ padding: 16, display: 'flex', gap: 12, justifyContent: 'space-between', borderTop: '1px solid #eef2f7' }}>
              <button
                type="button"
                className="btn-save-gradient"
                onClick={(e) => {
                  setShowRevisionModal(false);
                  // submit with notes
                  try {
                    onSubmit(e, { revisionNotes, isCreateRevision: true });
                  } catch (_) {}
                }}
                style={{ display: 'inline-flex', alignItems: 'center', gap: 10 }}
              >
                Create Revision
              </button>
              <button 
                type="button" 
                className="btn-secondary" 
                onClick={() => {
                  setShowRevisionModal(false);
                  // Exit revision creation mode on cancel
                  setIsPreparingRevision(false);
                  isPreparingRevisionRef.current = false;
                  // Clear sessionStorage flag
                  try {
                    const params = new URLSearchParams(location.search);
                    const srcId = params.get('sourceId');
                    if (srcId) {
                      sessionStorage.removeItem(`isPreparingRevision:${srcId}`);
                    }
                  } catch {}
                  window.dispatchEvent(new CustomEvent('proposal:revision-mode-changed', { detail: { isPreparingRevision: false } }));
                }}
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}
      {/* Toast */}
      {toast.message && (
        <div className={`toast ${toast.type === 'success' ? 'toast-success' : ''}`}>{toast.message}</div>
      )}

      {/* Success Display */}
      {submitSuccess && (
        <div className="success-message" style={{ 
          marginBottom: 16, 
          padding: '16px 20px', 
          backgroundColor: '#ecfdf5', 
          border: '1px solid #10b981', 
          borderRadius: '8px', 
          color: '#065f46',
          fontSize: '15px',
          fontWeight: '500',
          display: 'flex',
          alignItems: 'center',
          gap: 10
        }}>
          <CheckCircle size={20} style={{ color: '#10b981', flexShrink: 0 }} />
          <div style={{ flex: 1 }}>
          {submitSuccess}
          </div>
          <button
            onClick={() => {
              setSubmitSuccess('');
              if (successMessageTimerRef.current) {
                clearTimeout(successMessageTimerRef.current);
                successMessageTimerRef.current = null;
              }
            }}
            style={{
              background: 'none',
              border: 'none',
              color: '#065f46',
              cursor: 'pointer',
              padding: '4px 8px',
              fontSize: '18px',
              fontWeight: 'bold',
              opacity: 0.7,
              transition: 'opacity 0.2s',
              flexShrink: 0
            }}
            onMouseOver={(e) => e.currentTarget.style.opacity = '1'}
            onMouseOut={(e) => e.currentTarget.style.opacity = '0.7'}
            aria-label="Close"
          >
            ×
          </button>
        </div>
      )}
      {/* Error Display */}
      {submitError && (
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
          {submitError}
        </div>
      )}
      {/* Proposal Details Section */}
      <form ref={formRef} onSubmit={onSubmit} className="proposal-section" style={{ position: 'relative' }}>
        {/* Loading Overlay */}
        {submitting && (
          <div style={{
            position: 'absolute',
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            backgroundColor: 'rgba(255, 255, 255, 0.9)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 100,
            borderRadius: '8px'
          }}>
            <div style={{
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              gap: '16px',
              padding: '32px',
              backgroundColor: 'white',
              borderRadius: '12px',
              boxShadow: '0 8px 32px rgba(0, 0, 0, 0.1)',
              border: '1px solid #e5e7eb'
            }}>
              <Loader2 size={40} className="animate-spin" style={{ color: '#3b82f6' }} />
              <div style={{ fontSize: '16px', fontWeight: '600', color: '#374151' }}>
                {loadingMessage}
              </div>
              <div style={{ fontSize: '14px', color: '#6b7280', textAlign: 'center' }}>
                Please wait while we process your request
              </div>
            </div>
          </div>
        )}
        
        {loadingProposal ? (
          <>
            <div className="proposal-section-header">
              <div className="skeleton-box" style={{ width: '180px', height: '24px' }}></div>
            </div>
            <div className="proposal-details-grid">
              <div className="proposal-details-left">
                <div className="form-group">
                  <div className="skeleton-box" style={{ width: '130px', height: '14px', marginBottom: 8 }}></div>
                  <div className="skeleton-box" style={{ width: '100%', height: '42px' }}></div>
                </div>
                <div className="form-group">
                  <div className="skeleton-box" style={{ width: '150px', height: '14px', marginBottom: 8 }}></div>
                  <div className="skeleton-box" style={{ width: '100%', height: '42px' }}></div>
                </div>
                <div className="form-group">
                  <div className="skeleton-box" style={{ width: '120px', height: '14px', marginBottom: 8 }}></div>
                  <div className="skeleton-box" style={{ width: '100%', height: '42px' }}></div>
                </div>
                <div className="form-group">
                  <div className="skeleton-box" style={{ width: '100px', height: '14px', marginBottom: 8 }}></div>
                  <div className="skeleton-box" style={{ width: '100%', height: '42px' }}></div>
                </div>
                <div className="form-group">
                  <div className="skeleton-box" style={{ width: '130px', height: '14px', marginBottom: 8 }}></div>
                  <div className="skeleton-box" style={{ width: '100%', height: '42px' }}></div>
                </div>
              </div>
              <div className="proposal-details-right">
                <div className="form-group">
                  <div className="skeleton-box" style={{ width: '140px', height: '14px', marginBottom: 8 }}></div>
                  <div className="skeleton-box" style={{ width: '100%', height: '42px' }}></div>
                </div>
                <div className="form-group">
                  <div className="skeleton-box" style={{ width: '100px', height: '14px', marginBottom: 8 }}></div>
                  <div className="skeleton-box" style={{ width: '100%', height: '42px' }}></div>
                </div>
                <div className="form-group">
                  <div className="skeleton-box" style={{ width: '120px', height: '14px', marginBottom: 8 }}></div>
                  <div className="skeleton-box" style={{ width: '100%', height: '42px' }}></div>
                </div>
                <div className="form-group">
                  <div className="skeleton-box" style={{ width: '100px', height: '14px', marginBottom: 8 }}></div>
                  <div className="skeleton-box" style={{ width: '100%', height: '42px' }}></div>
                </div>
                <div className="form-group">
                  <div className="skeleton-box" style={{ width: '150px', height: '14px', marginBottom: 8 }}></div>
                  <div className="skeleton-box" style={{ width: '100%', height: '120px' }}></div>
                </div>
              </div>
            </div>
          </>
        ) : (
          <>
            <div className="proposal-section-header" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <h2>Proposal Details</h2>
              {isSaving && (
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, color: '#6b7280', fontSize: '14px' }}>
                  <Loader2 size={16} className="animate-spin" />
                  <span>Saving...</span>
                </div>
              )}
              {!isSaving && lastSaveTime && (
                <div style={{ color: '#059669', fontSize: '14px', display: 'flex', alignItems: 'center', gap: 6 }}>
                  <CheckCircle size={16} />
                  <span>Draft Saved</span>
                  <span style={{ color: '#6b7280', fontSize: '12px' }}>
                    ({new Date(lastSaveTime).toLocaleTimeString()})
                  </span>
                </div>
              )}
            </div>
            <div className="proposal-details-grid">
          <div className="proposal-details-left">
            <div className="form-group">
              <label className="form-label">Proposal Title *</label>
              <input 
                type="text" 
                className={`form-input ${fieldErrors.title ? 'error' : ''}`}
                style={{
                  borderColor: fieldErrors.title ? '#dc2626' : undefined
                }}
                value={proposalData.title}
                maxLength={100}
                onKeyDown={(e) => {
                  // Prevent typing emojis and special characters at input level
                  const key = e.key;
                  // Allow: letters (both uppercase A-Z and lowercase a-z), numbers, spaces, backspace, delete, arrow keys, tab
                  if (/^[a-zA-Z0-9\s]$/.test(key) || 
                      ['Backspace', 'Delete', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Tab', 'Home', 'End'].includes(key) ||
                      (e.ctrlKey || e.metaKey) && ['a', 'c', 'v', 'x', 'z'].includes(key.toLowerCase())) {
                    return; // Allow the key
                  }
                  // Block everything else (emojis, special characters)
                  e.preventDefault();
                }}
                onPaste={(e) => {
                  // Allow paste and clean invalid characters automatically
                  const pastedText = (e.clipboardData || window.clipboardData).getData('text');
                  
                  if (!pastedText) {
                    return; // No text to paste
                  }
                  
                  // Filter out any invalid characters (emojis, special characters)
                  const cleanedText = pastedText.replace(/[^a-zA-Z0-9\s]/g, '');
                  
                  // If there were invalid characters, prevent default paste and insert cleaned text
                  if (cleanedText !== pastedText) {
                    e.preventDefault();
                    // Get current selection
                    const input = e.target;
                    const start = input.selectionStart;
                    const end = input.selectionEnd;
                    const currentValue = input.value;
                    
                    // Insert cleaned text at cursor position
                    const newValue = currentValue.substring(0, start) + cleanedText + currentValue.substring(end);
                    
                    // Update with cleaned value
                    updateProposalData({...proposalDataRef.current, title: newValue});
                    
                    // Set cursor position after pasted text
                    setTimeout(() => {
                      input.setSelectionRange(start + cleanedText.length, start + cleanedText.length);
                    }, 0);
                    
                    // Show error if invalid characters were removed
                    setFieldErrors(prev => ({
                      ...prev,
                      title: 'Proposal title should be entered in alphabets as well as using alpha numeric value'
                    }));
                    
                    // Trigger auto-save
                    autoSave();
                    return;
                  }
                  
                  // If cleaned text is invalid (e.g., less than 2 alphabets), allow paste but show error
                  // The onChange handler will handle validation
                  if (cleanedText && !isTitleValid(cleanedText)) {
                    // Allow the paste, but show error - validation will happen in onChange
                    setFieldErrors(prev => ({
                      ...prev,
                      title: 'Proposal title should be entered in alphabets as well as using alpha numeric value'
                    }));
                  } else {
                    // Clear error if paste is valid
                    if (fieldErrors.title) {
                      setFieldErrors(prev => {
                        const newErrors = {...prev};
                        delete newErrors.title;
                        return newErrors;
                      });
                    }
                  }
                }}
                onChange={(e) => {
                  const newValue = e.target.value;
                  
                  // Filter out any characters that are not alphanumeric or spaces
                  // This catches emojis, special characters, and any other invalid characters
                  const cleanedValue = newValue.replace(/[^a-zA-Z0-9\s]/g, '');
                  
                  // If the value was changed (had invalid characters), update with cleaned value
                  if (cleanedValue !== newValue) {
                    updateProposalData({...proposalDataRef.current, title: cleanedValue});
                    // Show error
                    setFieldErrors(prev => ({
                      ...prev,
                      title: 'Proposal title should be entered in alphabets as well as using alpha numeric value'
                    }));
                    return;
                  }
                  
                  // Validate the cleaned/already-clean value
                  if (cleanedValue && !isTitleValid(cleanedValue)) {
                    // If invalid (e.g., less than 2 alphabets), show error but allow typing
                    setFieldErrors(prev => ({
                      ...prev,
                      title: 'Proposal title should be entered in alphabets as well as using alpha numeric value'
                    }));
                  }
                  
                  // Save the value (trimming will happen on blur and before saving to API)
                  updateProposalData({...proposalDataRef.current, title: newValue});
                  // Clear error when user starts typing valid characters
                  if (fieldErrors.title) {
                    setFieldErrors(prev => {
                      const newErrors = {...prev};
                      delete newErrors.title;
                      return newErrors;
                    });
                  }
                  autoSave();
                }}
                onBlur={(e) => {
                  // Trim leading and trailing spaces when user leaves the field
                  const trimmedValue = e.target.value.trim();
                  if (trimmedValue !== e.target.value) {
                    updateProposalData({...proposalDataRef.current, title: trimmedValue});
                    // Trigger auto-save with trimmed value
                    autoSave(true);
                  } else {
                    // Call the standard blur handler for auto-save
                    handleFieldBlur();
                  }
                }}
                disabled={isFormDisabled}
              />
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '4px' }}>
              {fieldErrors.title && (
                  <div className="error-message" style={{ color: '#dc2626', fontSize: '12px' }}>
                  {fieldErrors.title}
                </div>
              )}
                <div style={{ 
                  fontSize: '12px', 
                  color: proposalData.title.length > 100 ? '#dc2626' : proposalData.title.length > 90 ? '#f59e0b' : '#6b7280',
                  marginLeft: 'auto'
                }}>
                  {proposalData.title.length}/100
                </div>
              </div>
            </div>
            <div className="form-group">
              <label className="form-label">Proposal Number</label>
              <input 
                type="text" 
                className="form-input" 
                placeholder={proposalData.proposalNumber ? '' : 'Auto-generated upon save'}
                value={(proposalData.proposalNumber || '') + ((currentRevisionNumber !== null && currentRevisionNumber !== undefined && Number(currentRevisionNumber) > 0) ? `.${currentRevisionNumber}` : '')}
                readOnly
                disabled
                style={{ backgroundColor: '#f3f4f6', color: '#6b7280', borderColor: '#e5e7eb', cursor: 'not-allowed' }}
                title="Proposal number is auto-generated by the system"
              />
            </div>
            <div className="form-group">
              <label className="form-label" style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                Client POC Email *
                {isClientLookupLoading ? (
                  <>
                    <span className="spinner" aria-label="Loading" style={{ width: 14, height: 14, borderRadius: '50%', border: '2px solid #e5e7eb', borderTopColor: '#3b82f6', display: 'inline-block', animation: 'spin 0.9s linear infinite' }} />
                    <span style={{ fontSize: 12, color: '#6b7280' }}>Fetching client data...</span>
                  </>
                ) : (
                  !!clientLookupMessage && (
                    <span
                      style={{
                        fontSize: 12,
                        color: clientLookupStatus === 'success' ? '#059669' : clientLookupStatus === 'error' ? '#dc2626' : '#6b7280',
                        opacity: clientLookupFadeOut ? 0 : 1,
                        transition: 'opacity 0.5s ease',
                      }}
                    >
                      {clientLookupMessage}
                    </span>
                  )
                )}
              </label>
              <input 
                type="email" 
                className={`form-input ${fieldErrors.clientPOCEmail ? 'error' : ''}`}
                style={{
                  borderColor: fieldErrors.clientPOCEmail ? '#dc2626' : undefined
                }}
                value={proposalData.clientPOCEmail}
                onChange={(e) => {
                  updateProposalData({...proposalDataRef.current, clientPOCEmail: e.target.value});
                  if (fieldErrors.clientPOCEmail) {
                    setFieldErrors(prev => {
                      const newErrors = {...prev};
                      delete newErrors.clientPOCEmail;
                      return newErrors;
                    });
                  }
                  autoSave();
                }}
                onBlur={handleFieldBlur}
                disabled={isViewOnly}
              />
              {fieldErrors.clientPOCEmail && (
                <div className="error-message" style={{ color: '#dc2626', fontSize: '12px', marginTop: '4px' }}>
                  {fieldErrors.clientPOCEmail}
                </div>
              )}
            </div>
            <div className="form-group">
              <label className="form-label">Client POC</label>
              <input 
                type="text" 
                className={`form-input ${fieldErrors.clientPOC ? 'error' : ''}`}
                style={{
                  borderColor: fieldErrors.clientPOC ? '#dc2626' : undefined
                }}
                value={proposalData.clientPOC}
                onChange={(e) => {
                  updateProposalData({...proposalDataRef.current, clientPOC: e.target.value});
                  if (fieldErrors.clientPOC) {
                    setFieldErrors(prev => {
                      const newErrors = {...prev};
                      delete newErrors.clientPOC;
                      return newErrors;
                    });
                  }
                  autoSave();
                }}
                onBlur={handleFieldBlur}
                disabled={isViewOnly}
              />
              {fieldErrors.clientPOC && (
                <div className="error-message" style={{ color: '#dc2626', fontSize: '12px', marginTop: '4px' }}>
                  {fieldErrors.clientPOC}
                </div>
              )}
            </div>
            <div className="form-group">
              <label className="form-label">Client Company *</label>
              <input 
                type="text" 
                className={`form-input ${fieldErrors.clientCompany ? 'error' : ''}`}
                style={{
                  borderColor: fieldErrors.clientCompany ? '#dc2626' : undefined
                }}
                value={proposalData.clientCompany}
                onChange={(e) => {
                  updateProposalData({...proposalDataRef.current, clientCompany: e.target.value});
                  if (fieldErrors.clientCompany) {
                    setFieldErrors(prev => {
                      const newErrors = {...prev};
                      delete newErrors.clientCompany;
                      return newErrors;
                    });
                  }
                  autoSave();
                }}
                onPaste={(e) => {
                  // Allow paste operation - get pasted text
                  const pastedText = (e.clipboardData || window.clipboardData).getData('text');
                  
                  if (!pastedText) {
                    return; // No text to paste, allow default behavior
                  }
                  
                  // Get current selection and value
                  const input = e.target;
                  const start = input.selectionStart;
                  const end = input.selectionEnd;
                  const currentValue = input.value;
                  
                  // Calculate new value after paste
                  const newValue = currentValue.substring(0, start) + pastedText + currentValue.substring(end);
                  
                  // Respect maxLength (50 characters)
                  const truncatedValue = newValue.substring(0, 50);
                  
                  // If paste would exceed maxLength, prevent default and insert truncated value
                  if (newValue.length > 50) {
                    e.preventDefault();
                    updateProposalData({...proposalDataRef.current, clientCompany: truncatedValue});
                    
                    // Set cursor position after pasted text (at maxLength if truncated)
                    setTimeout(() => {
                      input.setSelectionRange(50, 50);
                    }, 0);
                    
                    // Trigger auto-save
                    autoSave();
                  } else {
                    // Normal paste within limits - onChange will handle it
                    // Clear any existing errors on paste
                    if (fieldErrors.clientCompany) {
                      setFieldErrors(prev => {
                        const newErrors = {...prev};
                        delete newErrors.clientCompany;
                        return newErrors;
                      });
                    }
                  }
                }}
                onBlur={(e) => {
                  // Trim leading and trailing spaces when user leaves the field
                  const trimmedValue = e.target.value.trim();
                  if (trimmedValue !== e.target.value) {
                    updateProposalData({...proposalDataRef.current, clientCompany: trimmedValue});
                    // Trigger auto-save with trimmed value
                    autoSave(true);
                  } else {
                    // Call the standard blur handler for auto-save
                    handleFieldBlur();
                  }
                }}
                disabled={isViewOnly}
                maxLength={50}
              />
              {fieldErrors.clientCompany && (
                <div className="error-message" style={{ color: '#dc2626', fontSize: '12px', marginTop: '4px' }}>
                  {fieldErrors.clientCompany}
                </div>
              )}
            </div>
            <div className="form-group">
              <label className="form-label">Valid Till</label>
              <div className="form-input-group" style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
                {/* Visible text input showing mm-dd-yyyy format */}
                <input 
                  ref={validTillInputRef}
                  type="text" 
                  className={`form-input ${fieldErrors.validTill ? 'error' : ''}`}
                  style={{
                    borderColor: fieldErrors.validTill ? '#dc2626' : undefined,
                    flex: 1,
                    paddingRight: '40px'
                  }}
                  placeholder="MM-DD-YYYY"
                  value={formatDateToMMDDYYYY(proposalData.validTill)}
                  onChange={(e) => {
                    const inputValue = e.target.value;
                    // Allow typing in mm-dd-yyyy format
                    // Auto-format as user types
                    let formatted = inputValue.replace(/[^\d-]/g, '');
                    // Add dashes automatically
                    if (formatted.length > 2 && formatted[2] !== '-') {
                      formatted = formatted.slice(0, 2) + '-' + formatted.slice(2);
                    }
                    if (formatted.length > 5 && formatted[5] !== '-') {
                      formatted = formatted.slice(0, 5) + '-' + formatted.slice(5);
                    }
                    // Limit to mm-dd-yyyy format (10 chars: mm-dd-yyyy)
                    if (formatted.length > 10) {
                      formatted = formatted.slice(0, 10);
                    }
                    
                    // Update the visible input
                    if (validTillInputRef.current) {
                      validTillInputRef.current.value = formatted;
                    }
                    
                    // Parse and update the actual date value
                    const isoDate = parseMMDDYYYYToISO(formatted);
                    if (isoDate) {
                      const todayISO = new Date().toISOString().slice(0, 10);
                      const tomorrowISO = new Date(Date.now() + 24*60*60*1000).toISOString().slice(0, 10);
                      
                      // Validate date
                      if (isoDate === todayISO) {
                        setFieldErrors(prev => ({
                          ...prev,
                          validTill: 'Valid Till cannot be today'
                        }));
                        return;
                      }
                      
                      if (isoDate < tomorrowISO) {
                        setFieldErrors(prev => ({
                          ...prev,
                          validTill: 'Valid Till cannot be a past date or today'
                        }));
                        return;
                      }
                      
                      updateProposalData({...proposalDataRef.current, validTill: isoDate});
                      // Sync the hidden date picker
                      if (validTillDatePickerRef.current) {
                        validTillDatePickerRef.current.value = isoDate;
                      }
                      
                      if (fieldErrors.validTill) {
                        setFieldErrors(prev => {
                          const newErrors = {...prev};
                          delete newErrors.validTill;
                          return newErrors;
                        });
                      }
                      autoSave();
                    } else if (formatted.length === 10) {
                      // Invalid date format
                      setFieldErrors(prev => ({
                        ...prev,
                        validTill: 'Invalid date format'
                      }));
                    } else {
                      // Clear error while typing
                      if (fieldErrors.validTill && fieldErrors.validTill !== 'Valid Till date is required') {
                        setFieldErrors(prev => {
                          const newErrors = {...prev};
                          delete newErrors.validTill;
                          return newErrors;
                        });
                      }
                    }
                  }}
                  onBlur={(e) => {
                    handleFieldBlur(e);
                    // On blur, if the value is incomplete, try to parse it or clear it
                    const currentValue = e.target.value;
                    if (currentValue && currentValue.length < 10) {
                      // Incomplete date, clear it
                      updateProposalData({...proposalDataRef.current, validTill: ''});
                      if (validTillInputRef.current) {
                        validTillInputRef.current.value = '';
                      }
                      if (validTillDatePickerRef.current) {
                        validTillDatePickerRef.current.value = '';
                      }
                    }
                  }}
                  disabled={isViewOnly}
                />
                {/* Calendar icon button to trigger date picker */}
                <button
                  type="button"
                  onClick={(e) => {
                    e.preventDefault();
                    if (validTillDatePickerRef.current && !isViewOnly) {
                      validTillDatePickerRef.current.showPicker?.();
                    }
                  }}
                  disabled={isViewOnly}
                  style={{
                    position: 'absolute',
                    right: '8px',
                    background: 'none',
                    border: 'none',
                    cursor: isViewOnly ? 'not-allowed' : 'pointer',
                    padding: '4px',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    color: '#6b7280',
                    zIndex: 2
                  }}
                  title="Open date picker"
                >
                  <Calendar size={18} />
                </button>
                {/* Hidden date picker for native date selection */}
                <input 
                  ref={validTillDatePickerRef}
                  type="date" 
                  style={{
                    position: 'absolute',
                    opacity: 0,
                    width: 0,
                    height: 0,
                    pointerEvents: 'none'
                  }}
                  min={new Date(Date.now() + 24*60*60*1000).toISOString().slice(0, 10)}
                  value={proposalData.validTill || ''}
                  onChange={(e) => {
                    const selectedDate = e.target.value;
                    const todayISO = new Date().toISOString().slice(0, 10);
                    const tomorrowISO = new Date(Date.now() + 24*60*60*1000).toISOString().slice(0, 10);
                    
                    // Prevent selecting today's date
                    if (selectedDate === todayISO) {
                      setFieldErrors(prev => ({
                        ...prev,
                        validTill: 'Valid Till cannot be today'
                      }));
                      return; // Don't update the value
                    }
                    
                    // Prevent selecting past dates
                    if (selectedDate && selectedDate < tomorrowISO) {
                      setFieldErrors(prev => ({
                        ...prev,
                        validTill: 'Valid Till cannot be a past date or today'
                      }));
                      return; // Don't update the value
                    }
                    
                    updateProposalData({...proposalDataRef.current, validTill: selectedDate});
                    if (fieldErrors.validTill) {
                      setFieldErrors(prev => {
                        const newErrors = {...prev};
                        delete newErrors.validTill;
                        return newErrors;
                      });
                    }
                    autoSave();
                  }}
                  disabled={isViewOnly}
                />
              </div>
              {fieldErrors.validTill && (
                <div className="error-message" style={{ color: '#dc2626', fontSize: '12px', marginTop: '4px' }}>
                  {fieldErrors.validTill}
                </div>
              )}
              {!fieldErrors.validTill && proposalData.validTill && (
                <div className="form-help" style={{ marginTop: 4, color: '#6b7280' }}>
                  Expires: {formatDate(proposalData.validTill)}
                </div>
              )}
            </div>
            <div className="form-group">
              <label className="form-label">Client POC Title</label>
              <input 
                type="text" 
                className="form-input" 
                value={proposalData.clientPOCTitle}
                onChange={(e) => {
                  updateProposalData({...proposalDataRef.current, clientPOCTitle: e.target.value});
                  autoSave();
                }}
                disabled={isViewOnly}
              />
            </div>
            <div className="form-group">
              <label className="form-label">Client POC Phone</label>
              <div className={`form-input-group ${fieldErrors.clientPOCPhone ? 'error' : ''}`} style={fieldErrors.clientPOCPhone ? { borderColor: '#dc2626' } : {}}>
                <input 
                  type="text" 
                  className={`form-input ${fieldErrors.clientPOCPhone ? 'error' : ''}`}
                  style={fieldErrors.clientPOCPhone ? { borderColor: '#dc2626' } : {}} 
                  value={String(proposalData.clientPOCPhone || '').replace(/\D/g, '')}
                  inputMode="numeric"
                  onKeyDown={(e) => { 
                    const allowed = ['Backspace','Delete','ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Tab','Home','End'];
                    // Allow Ctrl/Cmd + A, C, V, X, Z for copy/paste/cut/undo
                    if ((e.ctrlKey || e.metaKey) && ['a', 'c', 'v', 'x', 'z'].includes(e.key.toLowerCase())) {
                      return;
                    }
                    // Block any non-numeric key
                    if (!allowed.includes(e.key) && !/^\d$/.test(e.key)) {
                      e.preventDefault();
                    }
                  }}
                  onPaste={(e) => {
                    // Prevent default paste and only allow numeric characters
                    e.preventDefault();
                    const pastedText = (e.clipboardData || window.clipboardData).getData('text');
                    const digits = pastedText.replace(/\D/g, '');
                    if (digits) {
                      updateProposalData({...proposalDataRef.current, clientPOCPhone: digits});
                      autoSave();
                    }
                  }}
                  onChange={(e) => {
                    const digits = e.target.value.replace(/\D/g, '');
                    updateProposalData({...proposalDataRef.current, clientPOCPhone: digits});
                    // Clear phone error when user types
                    if (fieldErrors.clientPOCPhone) {
                      setFieldErrors(prev => {
                        const newErrors = {...prev};
                        delete newErrors.clientPOCPhone;
                        return newErrors;
                      });
                    }
                    autoSave();
                  }}
                  disabled={isViewOnly}
                />
                <input 
                  type="text" 
                  className="form-input form-input-small" 
                  placeholder="Ext."
                  value={String(proposalData.clientPOCPhoneExt || '').replace(/\D/g, '')}
                  inputMode="numeric"
                  maxLength={5}
                  onKeyDown={(e) => { const allowed = ['Backspace','Delete','ArrowLeft','ArrowRight','Tab']; if (!allowed.includes(e.key) && /\D/.test(e.key)) e.preventDefault(); }}
                  onChange={(e) => {
                    const digits = e.target.value.replace(/\D/g, '').slice(0, 5);
                    updateProposalData({...proposalDataRef.current, clientPOCPhoneExt: digits});
                    autoSave();
                  }}
                  disabled={isViewOnly}
                />
              </div>
              {fieldErrors.clientPOCPhone && (
                <div className="error-message" style={{ color: '#dc2626', fontSize: '12px', marginTop: '4px' }}>
                  {fieldErrors.clientPOCPhone}
                </div>
              )}
            </div>
            <div className="form-group">
              <label className="form-label">Sales Personnel</label>
              <select 
                className={`form-select ${fieldErrors.salesPerson ? 'error' : ''}`}
                style={{
                  borderColor: fieldErrors.salesPerson ? '#dc2626' : undefined
                }}
                value={proposalData.salesPerson}
                onChange={(e) => {
                  updateProposalData({...proposalDataRef.current, salesPerson: e.target.value});
                  if (fieldErrors.salesPerson) {
                    setFieldErrors(prev => {
                      const newErrors = {...prev};
                      delete newErrors.salesPerson;
                      return newErrors;
                    });
                  }
                  autoSave();
                }}
                onBlur={handleFieldBlur}
                disabled={isViewOnly}
              >
                <option value="">{isViewOnly ? '' : 'Select sales personnel...'}</option>
                {/* Ensure current saved sales person is always visible, even if not in salesPeople list */}
                {proposalData.salesPerson &&
                  !salesPeople.some(sp => sp.name === proposalData.salesPerson) && (
                    <option value={proposalData.salesPerson}>{proposalData.salesPerson}</option>
                )}
                {salesPeople.length > 0 ? (
                  salesPeople.map((sp) => (
                    <option key={sp.id} value={sp.name}>{sp.name}</option>
                  ))
                ) : (
                  !proposalData.salesPerson && (
                  <option value="" disabled>No sales personnel available</option>
                  )
                )}
              </select>
              {fieldErrors.salesPerson && (
                <div className="error-message" style={{ color: '#dc2626', fontSize: '12px', marginTop: '4px' }}>
                  {fieldErrors.salesPerson}
                </div>
              )}
              {!fieldErrors.salesPerson &&
                !isViewOnly &&
                salesPeople.length === 0 &&
                !proposalData.salesPerson && (
                <p className="form-help">No sales personnel configured in Company Settings.</p>
              )}
            </div>
            <div className="form-group">
              <label className="form-label">Logo Variation</label>
              <select 
                className="form-select" 
                value={proposalData.logoVariation}
                onChange={(e) => {
                  const newLogoVariation = e.target.value;
                  console.log('Logo variation changed:', { old: proposalDataRef.current.logoVariation, new: newLogoVariation });
                  updateProposalData({...proposalDataRef.current, logoVariation: newLogoVariation});
                  autoSave();
                }}
                onBlur={handleFieldBlur}
                disabled={isViewOnly}
              >
                {LOGO_VARIATIONS.map((variation) => (
                  <option key={variation.value} value={variation.value}>
                    {variation.label}
                  </option>
                ))}
              </select>
            </div>
            <div className="form-group">
              <label className="form-label">Client Logo</label>
              <div className="form-input-group" style={{ display: 'flex', alignItems: 'center', gap: 8, width: '100%' }}>
                <input name="client_logo_file" type="file" accept="image/png, image/jpeg" className="native-file-input" style={{ flex: '1 1 auto' }} disabled={isViewOnly} onChange={onClientLogoChange} />
                {existingClientLogoUrl && sourceProposalId && (
                  <>
                    <button
                      type="button"
                      className="btn-reset-outline"
                      onClick={() => {
                        setRemoveClientLogo(true);
                        removeClientLogoRef.current = true;
                        setExistingClientLogoUrl('');
                        autoSave(true);
                      }}
                      title="Remove existing logo"
                      disabled={isViewOnly}
                      style={isViewOnly ? { 
                        opacity: 0.5, 
                        cursor: 'not-allowed',
                        pointerEvents: 'none'
                      } : {}}
                    >
                      <Trash2 size={14} /> Remove
                    </button>
                  </>
                )}
              </div>
              {logoError && (
                <div style={{ color: '#dc2626', fontSize: '13px', marginTop: 4 }}>{logoError}</div>
              )}
              {(clientLogoB64 || (existingClientLogoUrl && !removeClientLogo)) && (
                <div className="logo-preview" style={{ marginTop: 8 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 }}>
                  <img
                      src={clientLogoB64 ? (clientLogoB64.startsWith('data:') ? clientLogoB64 : `data:${clientLogoMime};base64,${clientLogoB64}`) : existingClientLogoUrl}
                    alt="Client Logo Preview"
                    className="preview-image"
                      style={{ maxWidth: 200, maxHeight: 100, objectFit: 'contain', borderRadius: 6, border: '1px solid #e2e8f0', display: 'block', cursor: 'pointer' }}
                      onClick={() => {
                        if (clientLogoB64) {
                          // Extract base64 data if it's a data URL
                          const base64Data = clientLogoB64.startsWith('data:') 
                            ? clientLogoB64.split(',')[1] 
                            : clientLogoB64;
                          openBase64ImageInNewTab(base64Data, clientLogoMime);
                        } else if (existingClientLogoUrl) {
                          window.open(existingClientLogoUrl, '_blank', 'noopener,noreferrer');
                        }
                      }}
                      title="Click to preview in full size"
                      onError={(e) => {
                        console.error('Logo preview failed to load', e);
                        e.target.style.display = 'none';
                      }}
                      onLoad={() => {
                        console.log('Logo preview loaded successfully');
                      }}
                    />
                    <button
                      type="button"
                      className="btn-secondary"
                      onClick={() => {
                        if (clientLogoB64) {
                          // Extract base64 data if it's a data URL
                          const base64Data = clientLogoB64.startsWith('data:') 
                            ? clientLogoB64.split(',')[1] 
                            : clientLogoB64;
                          openBase64ImageInNewTab(base64Data, clientLogoMime);
                        } else if (existingClientLogoUrl) {
                          window.open(existingClientLogoUrl, '_blank', 'noopener,noreferrer');
                        }
                      }}
                      title="Preview logo in full size"
                      disabled={isViewOnly}
                      style={{ display: 'inline-flex', alignItems: 'center', gap: 6, padding: '6px 12px', fontSize: '13px' }}
                    >
                      <Eye size={14} />
                      Preview
                    </button>
                  </div>
                  {clientLogoB64 && (
                    <div style={{ marginTop: 6 }}>
                    <button
                      type="button"
                      className="btn-reset-outline"
                        onClick={() => {
                          try {
                            const input = document.querySelector('input[name="client_logo_file"]');
                            if (input) input.value = '';
                          } catch {}
                          setClientLogoB64('');
                          setLogoError('');
                          // If there's an existing logo, mark it for deletion
                          if (existingClientLogoUrl) {
                            setRemoveClientLogo(true);
                            setExistingClientLogoUrl('');
                            autoSave(true);
                          }
                        }}
                        title="Remove uploaded logo"
                        disabled={isViewOnly}
                        style={{ 
                          display: 'inline-flex', 
                          alignItems: 'center', 
                          gap: 6,
                          ...(isViewOnly ? { 
                            opacity: 0.5, 
                            cursor: 'not-allowed',
                            pointerEvents: 'none'
                          } : {})
                        }}
                    >
                      <Trash2 size={14} /> Remove
                    </button>
                    </div>
                )}
              </div>
              )}
              <p className="form-help">Upload a client logo image to be shown on the proposal cover.</p>
            </div>
          </div>
          
        </div>

        <div className="additional-personnel">
          <h3>Additional Client Personnel</h3>
          <button
            type="button"
            className="btn-add"
            onClick={() => {
              // Add new empty personnel row
              const newPersonnel = [...personnelRef.current, { name: '', title_role: '', email: '', phone: '', ext: '' }];
              updatePersonnel(newPersonnel);
              autoSave();
            }}
            disabled={isViewOnly}
            style={isViewOnly ? { 
              opacity: 0.5, 
              cursor: 'not-allowed',
              pointerEvents: 'none'
            } : {}}
          >
            <Plus size={16} />
            Add Personnel
          </button>
        </div>

        {personnel.map((p, idx) => (
          <div key={idx} className="personnel-card">
            <div className="personnel-card-header">
              <div className="personnel-title">Personnel #{idx + 1}</div>
              <button
                type="button"
                className="personnel-remove-btn"
                onClick={() => {
                  setPersonnel(personnel.filter((_, i) => i !== idx));
                  autoSave();
                }}
                aria-label="Remove personnel"
                disabled={isViewOnly}
                style={isViewOnly ? { 
                  opacity: 0.5, 
                  cursor: 'not-allowed',
                  pointerEvents: 'none'
                } : {}}
              >
                <Trash2 size={16} />
              </button>
            </div>
            <div className="personnel-grid">
              <div className="form-group" style={{ gridColumn: 'span 2' }}>
                <label className="form-label">Name *</label>
                  <input
                    type="text"
                    className="form-input"
                    placeholder="Jane Doe"
                    value={p.name}
                    onChange={(e) => {
                      const copy = [...personnel];
                      copy[idx] = { ...copy[idx], name: e.target.value };
                      setPersonnel(copy);
                      autoSave();
                    }}
                    disabled={isViewOnly}
                  />
              </div>
              <div className="form-group">
                <label className="form-label">Title/Role</label>
                  <input
                    type="text"
                    className="form-input"
                    placeholder="Project Manager"
                    value={p.title_role}
                    onChange={(e) => {
                      const copy = [...personnel];
                      copy[idx] = { ...copy[idx], title_role: e.target.value };
                      setPersonnel(copy);
                      autoSave();
                    }}
                    disabled={isViewOnly}
                  />
              </div>
              <div className="form-group">
                <label className="form-label">Phone Number</label>
                  <input
                    type="text"
                    className="form-input"
                    placeholder="(555) 123-4567"
                    value={String(p.phone || '').replace(/\D/g, '')}
                    inputMode="numeric"
                    onKeyDown={(e) => { 
                      const allowed = ['Backspace','Delete','ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Tab','Home','End'];
                      // Allow Ctrl/Cmd + A, C, V, X, Z for copy/paste/cut/undo
                      if ((e.ctrlKey || e.metaKey) && ['a', 'c', 'v', 'x', 'z'].includes(e.key.toLowerCase())) {
                        return;
                      }
                      // Block any non-numeric key
                      if (!allowed.includes(e.key) && !/^\d$/.test(e.key)) {
                        e.preventDefault();
                      }
                    }}
                    onPaste={(e) => {
                      // Prevent default paste and only allow numeric characters
                      e.preventDefault();
                      const pastedText = (e.clipboardData || window.clipboardData).getData('text');
                      const digits = pastedText.replace(/\D/g, '');
                      if (digits) {
                        const copy = [...personnel];
                        copy[idx] = { ...copy[idx], phone: digits };
                        updatePersonnel(copy);
                        autoSave();
                      }
                    }}
                    onChange={(e) => {
                      const copy = [...personnel];
                      copy[idx] = { ...copy[idx], phone: e.target.value.replace(/\D/g, '') };
                      updatePersonnel(copy);
                      autoSave();
                    }}
                    disabled={isViewOnly}
                  />
              </div>
              <div className="form-group">
                <label className="form-label">Ext.</label>
                  <input
                    type="text"
                    className="form-input"
                    placeholder="123"
                    value={String(p.ext || '').replace(/\D/g, '')}
                    inputMode="numeric"
                    maxLength={5}
                    onKeyDown={(e) => { const allowed = ['Backspace','Delete','ArrowLeft','ArrowRight','Tab']; if (!allowed.includes(e.key) && /\D/.test(e.key)) e.preventDefault(); }}
                    onChange={(e) => {
                      const copy = [...personnel];
                      const digits = e.target.value.replace(/\D/g, '').slice(0, 5);
                      copy[idx] = { ...copy[idx], ext: digits };
                      setPersonnel(copy);
                      autoSave();
                    }}
                    disabled={isViewOnly}
                  />
              </div>
              <div className="form-group" style={{ gridColumn: 'span 1' }}>
                <label className="form-label">Email</label>
                  <input
                    type="email"
                    className="form-input"
                    placeholder="jane@abcconstruction.com"
                    value={p.email}
                    onChange={(e) => {
                      const copy = [...personnel];
                      copy[idx] = { ...copy[idx], email: e.target.value };
                      setPersonnel(copy);
                      autoSave();
                    }}
                    disabled={isViewOnly}
                  />
              </div>
            </div>
          </div>
        ))}
        {/* Actions handled by header buttons; feedback shown via toasts or header area */}
        {submitError && <div className="error-message">{submitError}</div>}
          </>
        )}
      </form>

      {/* Proposal Structure Section */}
      <div className="proposal-section">
        <div className="proposal-section-header">
          <h2>Proposal Structure</h2>
          <p className="proposal-section-subtitle">Select which sections to include in the proposal.</p>
        </div>
        <div className="proposal-structure-grid">
          <label className="checkbox-item">
            <input 
              type="checkbox" 
              checked={proposalData.includeExecutiveSummary}
              onChange={(e) => {
                updateProposalData({...proposalDataRef.current, includeExecutiveSummary: e.target.checked});
                autoSave();
              }}
              disabled={isViewOnly}
            />
            <span className="checkbox-label">Include Executive Summary</span>
          </label>
          <label className="checkbox-item">
            <input 
              type="checkbox" 
              checked={proposalData.includeCustomProposalSections}
              onChange={(e) => {
                updateProposalData({...proposalDataRef.current, includeCustomProposalSections: e.target.checked});
                autoSave();
              }}
              disabled={isViewOnly}
            />
            <span className="checkbox-label">Include Custom Proposal Sections</span>
          </label>
          <label className="checkbox-item">
            <input 
              type="checkbox" 
              checked={proposalData.includeProjectSummary}
              onChange={(e) => {
                updateProposalData({...proposalDataRef.current, includeProjectSummary: e.target.checked});
                autoSave();
              }}
              disabled={isViewOnly}
            />
            <span className="checkbox-label">Include Project Summary</span>
          </label>
          <label className="checkbox-item">
            <input 
              type="checkbox" 
              checked={proposalData.includeOurProvenProcess}
              onChange={(e) => {
                updateProposalData({...proposalDataRef.current, includeOurProvenProcess: e.target.checked});
                autoSave();
              }}
              disabled={isViewOnly}
            />
            <span className="checkbox-label">Include 'Our Proven Process'</span>
          </label>
          <label className="checkbox-item">
            <input 
              type="checkbox" 
              checked={proposalData.includeInvestmentTable}
              onChange={(e) => {
                updateProposalData({...proposalDataRef.current, includeInvestmentTable: e.target.checked});
                autoSave();
              }}
              disabled={isViewOnly}
            />
            <span className="checkbox-label">Include Investment Table</span>
          </label>
          <label className="checkbox-item">
            <input 
              type="checkbox" 
              checked={proposalData.includeExtraInformation}
              onChange={(e) => {
                updateProposalData({...proposalDataRef.current, includeExtraInformation: e.target.checked});
                autoSave();
              }}
              disabled={isViewOnly}
            />
            <span className="checkbox-label">Include Extra Information (Warranty, Delivery, Special Pricing)</span>
          </label>
        </div>
      </div>

      {proposalData.includeOurProvenProcess && provenProcessImageUrl && (
        <div className="proposal-section" style={{ marginTop: 12 }}>
          <div className="proposal-section-header">
            <h3 style={{ margin: 0 }}>Proven Process Preview</h3>
          </div>
          <div className="proposal-section-content" style={{ display: 'flex', justifyContent: 'center', padding: '12px 0' }}>
            <img src={provenProcessImageUrl} alt="Our Proven Process" style={{ maxWidth: 360, width: '100%', height: 'auto', borderRadius: 8, boxShadow: '0 6px 16px rgba(0,0,0,0.06)' }} />
          </div>
        </div>
      )}

      {/* Executive Summary Section */}
      {proposalData.includeExecutiveSummary && (
        <div className="proposal-section">
          <div className="proposal-section-header">
            <h2>Executive Summary</h2>
          </div>
          <div className="executive-summary-sections">
            <div className="summary-section">
              <h3>Situation</h3>
              <RichTextEditor 
                key={`situation-${formResetKey}`}
                value={executiveSummary.situation}
                onChange={(value) => {
                  updateExecutiveSummary(prev => ({ ...prev, situation: value }));
                  autoSave();
                }}
                readOnly={isViewOnly}
              />
            </div>
            <div className="summary-section">
              <h3>Desired Future State</h3>
              <RichTextEditor 
                key={`desiredFutureState-${formResetKey}`}
                value={executiveSummary.desiredFutureState}
                onChange={(value) => {
                  updateExecutiveSummary(prev => ({ ...prev, desiredFutureState: value }));
                  autoSave();
                }}
                readOnly={isViewOnly}
              />
            </div>
            <div className="summary-section">
              <h3>Challenge</h3>
              <RichTextEditor 
                key={`challenge-${formResetKey}`}
                value={executiveSummary.challenge}
                onChange={(value) => {
                  updateExecutiveSummary(prev => ({ ...prev, challenge: value }));
                  autoSave();
                }}
                readOnly={isViewOnly}
              />
            </div>
            <div className="summary-section">
              <h3>Our Recommendation</h3>
              <RichTextEditor 
                key={`ourRecommendation-${formResetKey}`}
                value={executiveSummary.ourRecommendation}
                onChange={(value) => {
                  updateExecutiveSummary(prev => ({ ...prev, ourRecommendation: value }));
                  autoSave();
                }}
                readOnly={isViewOnly}
              />
            </div>
          </div>
          <p className="form-help exec-help">This will appear at the beginning of your proposal to give clients a quick overview.</p>
        </div>
      )}

      {/* Proposal Sections */}
      {proposalData.includeCustomProposalSections && (
        <div id="proposal-sections-section" className="proposal-section">
          <div className="proposal-section-header">
            <h2>Proposal Sections</h2>
            <button
              type="button"
              className="btn-add"
              onClick={() => setShowSectionForm(true)}
              disabled={isViewOnly}
              style={isViewOnly ? { 
                opacity: 0.5, 
                cursor: 'not-allowed',
                pointerEvents: 'none'
              } : {}}
            >
              <Plus size={16} />
              Add Section
            </button>
          </div>
          {sectionsErrorMsg && (
            <div
              className="error-message"
              style={{ color: '#dc2626', fontSize: '13px', margin: '6px 0 0 0', paddingLeft: '24px' }}
            >
              {sectionsErrorMsg}
            </div>
          )}
          <div style={{ padding: 24, display: 'flex', flexDirection: 'column', gap: 16 }}>
            {showSectionForm && !isViewOnly && (
              <div className="section-form-card">
                <div className="section-form-header">
                  <div className="section-form-title">Add New Section</div>
                </div>
                <div className="section-form-grid">
                  <div className="form-group">
                    <label className="form-label">Section Title</label>
                    <input
                      type="text"
                      className="form-input"
                      placeholder="e.g., Project Overview, Equipment List"
                      value={newSectionTitle}
                      onChange={(e) => setNewSectionTitle(e.target.value)}
                      disabled={isViewOnly}
                    />
                  </div>
                  <div className="form-group">
                    <label className="form-label">Section Type</label>
                    <select
                      className="form-select"
                      value={newSectionType}
                      onChange={(e) => setNewSectionType(e.target.value)}
                      disabled={isViewOnly}
                    >
                      <option value="text">Text Content</option>
                      <option value="showcase">Product Showcase</option>
                    </select>
                  </div>
                </div>
                {newSectionType === 'text' && (
                  <div className="form-group" style={{ marginTop: 12 }}>
                    <label className="form-label">Content</label>
                    <RichTextEditor value={newSectionContent} onChange={setNewSectionContent} readOnly={isViewOnly} />
                  </div>
                )}
                <div className="section-form-actions" style={{ display: 'flex', gap: 12, marginTop: 12, justifyContent: 'flex-start' }}>
                  <button
                    type="button"
                    className="btn-secondary"
                    onClick={() => {
                      const title = String(newSectionTitle).trim();
                      if (!title) return;
                      
                      // Create new section based on type
                      const newSection = newSectionType === 'showcase' 
                        ? { title, type: 'showcase', items: [] }
                        : { title, type: 'text', content: newSectionContent || '' };
                      
                      // Add new section using updateSections for consistency with auto-save
                      const updatedSections = [...sectionsRef.current, newSection];
                      updateSections(updatedSections);
                      
                      // Reset form
                      // Default title and type for next new section
                      setNewSectionTitle('Products');
                      // When user adds a section, next default should again be "Product Showcase"
                      setNewSectionType('showcase');
                      setNewSectionContent('');
                      setShowSectionForm(false);
                      
                      // Ensure ref is updated and then trigger autoSave
                      setTimeout(() => {
                        autoSave(true);
                      }, 0);
                    }}
                    disabled={isViewOnly}
                    style={isViewOnly ? { 
                      opacity: 0.5, 
                      cursor: 'not-allowed',
                      pointerEvents: 'none'
                    } : {}}
                  >
                    Add Section
                  </button>
                  <button
                    type="button"
                    className="btn-secondary"
                    onClick={() => { setShowSectionForm(false); setNewSectionTitle('Products'); setNewSectionType('showcase'); setNewSectionContent(''); }}
                    disabled={isViewOnly}
                    style={isViewOnly ? { 
                      opacity: 0.5, 
                      cursor: 'not-allowed',
                      pointerEvents: 'none'
                    } : {}}
                  >
                    Cancel
                  </button>
                </div>
              </div>
            )}
            {sections.length === 0 && !showSectionForm && (
              <div className="empty-sections">
                <div className="empty-sections-icon"><FileText size={16} /></div>
                <p>No sections added yet</p>
                {!isViewOnly && (
                  <button
                    type="button"
                    className="btn-primary-large"
                    onClick={() => setShowSectionForm(true)}
                    disabled={isViewOnly}
                    style={isViewOnly ? { 
                      opacity: 0.5, 
                      cursor: 'not-allowed',
                      pointerEvents: 'none'
                    } : {}}
                  >
                    Add Your First Section
                  </button>
                )}
              </div>
            )}
            {sections.map((s, idx) => (
              <div key={idx} className="personnel-card">
                <div className="personnel-card-header">
                  <div className="personnel-title">Section #{idx + 1}</div>
                  <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
                    <button
                      type="button"
                      className="personnel-remove-btn"
                      title="Move up"
                      onClick={() => {
                        if (idx === 0) return;
                        const copy = [...sections];
                        const [moved] = copy.splice(idx, 1);
                        copy.splice(idx - 1, 0, moved);
                        setSections(copy);
                        autoSave();
                      }}
                      disabled={isViewOnly}
                      style={isViewOnly ? { 
                        opacity: 0.5, 
                        cursor: 'not-allowed',
                        pointerEvents: 'none'
                      } : {}}
                    ><ArrowUp size={14} /></button>
                    <button
                      type="button"
                      className="personnel-remove-btn"
                      title="Move down"
                      onClick={() => {
                        if (idx === sections.length - 1) return;
                        const copy = [...sections];
                        const [moved] = copy.splice(idx, 1);
                        copy.splice(idx + 1, 0, moved);
                        setSections(copy);
                        autoSave();
                      }}
                      disabled={isViewOnly}
                      style={isViewOnly ? { 
                        opacity: 0.5, 
                        cursor: 'not-allowed',
                        pointerEvents: 'none'
                      } : {}}
                    ><ArrowDown size={14} /></button>
                    <button
                      type="button"
                      className="personnel-remove-btn"
                      onClick={() => {
                        const updatedSections = sectionsRef.current.filter((_, i) => i !== idx);
                        updateSections(updatedSections);
                        // Ensure ref is updated and then trigger autoSave
                        setTimeout(() => {
                          autoSave(true);
                        }, 0);
                      }}
                      aria-label="Remove section"
                      disabled={isViewOnly}
                      style={isViewOnly ? { 
                        opacity: 0.5, 
                        cursor: 'not-allowed',
                        pointerEvents: 'none'
                      } : {}}
                    >
                      <Trash2 size={16} />
                    </button>
                  </div>
                </div>
                <div className="personnel-grid">
                  <div className="form-group">
                    <label className="form-label">Title</label>
                    <input
                      type="text"
                      className="form-input"
                      placeholder="Section title"
                      value={s.title}
                      onChange={(e) => {
                        if (isViewOnly) return;
                        const copy = [...sections];
                        copy[idx] = { ...copy[idx], title: e.target.value };
                        setSections(copy);
                        autoSave();
                      }}
                      disabled={isViewOnly}
                    />
                  </div>
                  <div className="form-group">
                    <label className="form-label">Type</label>
                    <select
                      className="form-select"
                      value={s.type}
                      onChange={(e) => {
                        if (isViewOnly) return;
                        const newType = e.target.value;
                        const copy = [...sections];
                        if (newType === 'showcase') {
                          copy[idx] = { title: s.title || '', type: 'showcase', items: Array.isArray(s.items) ? s.items : [] };
                        } else {
                          copy[idx] = { title: s.title || '', type: 'text', content: s.content || '' };
                        }
                        setSections(copy);
                        autoSave();
                      }}
                      disabled={isViewOnly}
                    >
                      <option value="text">Text Content</option>
                      <option value="showcase">Product Showcase</option>
                    </select>
                  </div>
                </div>
                {s.type === 'text' && (
                  <div className="form-group" style={{ marginTop: 8 }}>
                    <label className="form-label">Content</label>
                    <RichTextEditor
                      value={s.content}
                      onChange={(val) => {
                        if (isViewOnly) return;
                        const copy = [...sections];
                        copy[idx] = { ...copy[idx], content: val };
                        setSections(copy);
                        autoSave();
                      }}
                      readOnly={isViewOnly}
                    />
                  </div>
                )}
                {s.type === 'showcase' && (
                  <div style={{ marginTop: 12 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
                      <h3 style={{ margin: 0 }}>Products</h3>
                      <button
                        type="button"
                        className="btn-add"
                        onClick={() => {
                          if (isViewOnly) return; // Prevent action in view-only mode
                          
                          // Check if all products are already added in this section
                          const currentItems = s.items || [];
                          const selectedProductIds = currentItems
                            .filter(item => item.productId)
                            .map(item => String(item.productId));
                          
                          // Find products not yet added
                          const availableProducts = catalogProducts.filter(p => 
                            !selectedProductIds.includes(String(p.id))
                          );
                          
                          if (availableProducts.length === 0) {
                            // All products already added, show message row in table
                            const copy = [...sections];
                            const items = Array.isArray(copy[idx].items) ? copy[idx].items : [];
                            items.push({ 
                              productId: '__MESSAGE__', 
                              qty: '', 
                              unitPrice: '', 
                              discountPct: '' 
                            });
                            copy[idx] = { ...copy[idx], items };
                            setSections(copy);
                            autoSave();
                            
                            // Auto-remove message after 3 seconds
                            setTimeout(() => {
                              const currentSections = [...sections];
                              const currentItems = Array.isArray(currentSections[idx].items) ? currentSections[idx].items : [];
                              const filteredItems = currentItems.filter(item => item.productId !== '__MESSAGE__');
                              currentSections[idx] = { ...currentSections[idx], items: filteredItems };
                              setSections(currentSections);
                              autoSave();
                            }, 3000);
                            return;
                          }
                          
                          // Add new row only if products are available
                          const copy = [...sections];
                          const items = Array.isArray(copy[idx].items) ? copy[idx].items : [];
                          items.push({ productId: '', qty: 1, unitPrice: '', discountPct: '' });
                          copy[idx] = { ...copy[idx], items };
                          setSections(copy);
                          autoSave();
                        }}
                        disabled={isViewOnly}
                        style={isViewOnly ? { 
                          opacity: 0.5, 
                          cursor: 'not-allowed',
                          pointerEvents: 'none'
                        } : {}}
                      >
                        <Plus size={16} />
                        Add Product
                      </button>
                    </div>
                    <div className="investment-table">
                      <div className="table-header" style={{ display: 'grid', gridTemplateColumns: '2fr 1fr 1fr 1fr 1fr', gap: 16, alignItems: 'center', padding: '12px 0', borderBottom: '1px solid #e5e7eb', fontWeight: 600, backgroundColor: '#f8fafc' }}>
                        <div className="table-cell">Product</div>
                        <div className="table-cell">Quantity</div>
                        <div className="table-cell">Unit Price</div>
                        <div className="table-cell">Discount %</div>
                        <div className="table-cell">Total</div>
                      </div>
                      {(!s.items || s.items.length === 0) ? (
                        <div style={{ 
                          display: 'grid', 
                          gridTemplateColumns: '1fr', 
                          gap: 16, 
                          alignItems: 'center', 
                          padding: '24px 0', 
                          textAlign: 'center',
                          color: '#6b7280',
                          fontSize: '14px',
                          borderBottom: '1px solid #f0f1f3'
                        }}>
                          No products added yet. Click "Add Product" to add products to this section.
                        </div>
                      ) : (
                        (s.items || []).map((row, rIdx) => {
                        // Handle message row
                        if (row.productId === '__MESSAGE__') {
                          return (
                            <div key={rIdx}>
                              <div style={{ 
                                display: 'grid', 
                                gridTemplateColumns: '1fr', 
                                gap: 16, 
                                alignItems: 'center', 
                                padding: '16px 0', 
                                borderBottom: '1px solid #f0f1f3' 
                              }}>
                                <div style={{ 
                                  textAlign: 'center', 
                                  color: '#ef4444', 
                                  fontWeight: 500,
                                  fontSize: '14px'
                                }}>
                                  ⚠️ All products are already added to this section
                                </div>
                              </div>
                            </div>
                          );
                        }
                        
                        const product = catalogProducts.find(p => String(p.id) === String(row.productId));
                        // In view-only mode, use productName from row data if available (for sent/accepted proposals)
                        const displayProductName = isViewOnly && row.productName 
                          ? row.productName 
                          : (product?.name || row.productName || '');
                        const qty = Number(row.qty) || 0;
                        const unitPrice = Number(row.unitPrice ?? row.price ?? (product?.price || 0)) || 0;
                        const discountPct = Number(row.discountPct ?? row.discount ?? 0) || 0;
                        // Always compute total from current qty, price and discount, so UI reflects changes immediately
                        const total = Math.max(0, qty * unitPrice * (1 - discountPct / 100));
                        
                        // Filter products: show only products not selected in other rows of this section
                        // Allow the current row's selected product to remain visible
                        const availableProducts = catalogProducts.filter((p) => {
                          const isCurrentlySelected = String(p.id) === String(row.productId);
                          if (isCurrentlySelected) return true; // Always show the current selection
                          
                          // Check if this product is selected in any other row in this section
                          const isSelectedElsewhere = (s.items || []).some((otherRow, otherIdx) => 
                            otherIdx !== rIdx && String(otherRow.productId) === String(p.id)
                          );
                          return !isSelectedElsewhere;
                        });
                        
                        return (
                          <div key={rIdx}>
                            <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr 1fr 1fr 1fr', gap: 16, alignItems: 'center', padding: '12px 0', borderBottom: '1px solid #f0f1f3' }}>
                              {isViewOnly ? (
                                // View-only mode: display product name as text
                                <div style={{ 
                                  padding: '8px 12px', 
                                  backgroundColor: '#f9fafb', 
                                  borderRadius: '6px',
                                  color: '#111827',
                                  fontWeight: 500
                                }}>
                                  {displayProductName || 'Unknown Product'}
                                </div>
                              ) : (
                                <select
                                  className="form-select"
                                  value={row.productId !== undefined && row.productId !== null && row.productId !== '' ? String(row.productId) : ''}
                                  onChange={(e) => {
                                    if (isViewOnly) return;
                                    const copy = [...sections];
                                    const items = [...(copy[idx].items || [])];
                                    const selectedId = e.target.value;
                                    const selectedIdNum = selectedId === '' ? '' : Number(selectedId);
                                    const prod = catalogProducts.find(p => String(p.id) === String(selectedIdNum));
                                    try {
                                      console.log('DEBUG select product in section', {
                                        sectionIndex: idx,
                                        rowIndex: rIdx,
                                        selectedId: selectedIdNum,
                                        foundProductId: prod && prod.id,
                                        foundProductName: prod && prod.name
                                      });
                                    } catch {}
                                    items[rIdx] = {
                                      ...items[rIdx],
                                      productId: selectedIdNum,
                                      productName: prod?.name || items[rIdx].productName || '',
                                      unitPrice: Number(prod?.price || 0) || 0,
                                      qty: Number(items[rIdx].qty || 1) || 1,
                                      discountPct: Number(items[rIdx].discountPct || 0) || 0,
                                    };
                                    copy[idx] = { ...copy[idx], items };
                                    setSections(copy);
                                    autoSave();
                                  }}
                                  disabled={isViewOnly}
                                >
                                  <option value="">Select product</option>
                                  {availableProducts.map((p) => (
                                    <option key={p.id} value={String(p.id)}>{p.name}</option>
                                  ))}
                                </select>
                              )}
                              {isViewOnly ? (
                                <>
                                  <div style={{ 
                                    padding: '8px 12px', 
                                    backgroundColor: '#f9fafb', 
                                    borderRadius: '6px',
                                    color: '#111827'
                                  }}>
                                    {qty}
                                  </div>
                                  <div style={{ 
                                    padding: '8px 12px', 
                                    backgroundColor: '#f9fafb', 
                                    borderRadius: '6px',
                                    color: '#111827'
                                  }}>
                                    {formatCurrency(unitPrice)}
                                  </div>
                                  <div style={{ 
                                    padding: '8px 12px', 
                                    backgroundColor: '#f9fafb', 
                                    borderRadius: '6px',
                                    color: '#111827'
                                  }}>
                                    {discountPct}%
                                  </div>
                                </>
                              ) : (
                                <>
                                  <input
                                    type="number"
                                    className="form-input"
                                    min="1"
                                    value={row.qty ?? ''}
                                    onChange={(e) => {
                                      if (isViewOnly) return;
                                      const copy = [...sections];
                                      const items = [...(copy[idx].items || [])];
                                      items[rIdx] = { ...items[rIdx], qty: e.target.value };
                                      copy[idx] = { ...copy[idx], items };
                                      setSections(copy);
                                      autoSave();
                                    }}
                                    onWheel={(e) => e.target.blur()}
                                    disabled={isViewOnly}
                                  />
                                  <input
                                    type="number"
                                    className="form-input"
                                    min="0"
                                    value={(row.unitPrice === '' || row.unitPrice === undefined) ? '' : unitPrice}
                                    onChange={(e) => {
                                      if (isViewOnly) return;
                                      const copy = [...sections];
                                      const items = [...(copy[idx].items || [])];
                                      items[rIdx] = { ...items[rIdx], unitPrice: e.target.value };
                                      copy[idx] = { ...copy[idx], items };
                                      setSections(copy);
                                      autoSave();
                                    }}
                                    onWheel={(e) => e.target.blur()}
                                    disabled={isViewOnly}
                                  />
                                  <input
                                    type="number"
                                    className="form-input"
                                    min="0"
                                    max="100"
                                    value={(row.discountPct === '' || row.discountPct === undefined) ? '' : discountPct}
                                    onChange={(e) => {
                                      if (isViewOnly) return;
                                      const copy = [...sections];
                                      const items = [...(copy[idx].items || [])];
                                      items[rIdx] = { ...items[rIdx], discountPct: e.target.value };
                                      copy[idx] = { ...copy[idx], items };
                                      setSections(copy);
                                      autoSave();
                                    }}
                                    onWheel={(e) => e.target.blur()}
                                    disabled={isViewOnly}
                                  />
                                </>
                              )}
                              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                                <span style={{ color: '#059669', fontWeight: 600 }}>{formatCurrency(total)}</span>
                                <button
                                  type="button"
                                  className="personnel-remove-btn"
                                  onClick={() => {
                                    if (isViewOnly) return;
                                    const copy = [...sections];
                                    const items = [...(copy[idx].items || [])];
                                    copy[idx] = { ...copy[idx], items: items.filter((_, i) => i !== rIdx) };
                                    setSections(copy);
                                    autoSave();
                                  }}
                                  aria-label="Remove row"
                                  disabled={isViewOnly}
                                >
                                  <Trash2 size={16} />
                                </button>
                              </div>
                            </div>
                            {product && (
                              <div style={{ background: '#f9fafb', border: '1px solid #eef2f7', borderRadius: 8, padding: 16, margin: '12px 0' }}>
                                <div style={{ display: 'flex', gap: 16 }}>
                                  <CatalogProductImage product={product} />
                                  <div style={{ flex: 1 }}>
                                    <div style={{ fontWeight: 700, marginBottom: 6 }}>Product Details</div>
                                    <div style={{ marginBottom: 4 }}><strong>Name:</strong> {product.name}</div>
                                    {product.category && <div style={{ marginBottom: 4 }}><strong>Category:</strong> {product.category}</div>}
                                    {product.descriptionHtml && <div style={{ marginBottom: 4 }}><strong>Description:</strong> {stripHtmlQuick(product.descriptionHtml)}</div>}
                                    {product.techSheetUrl && (
                                      <div style={{ marginBottom: 4 }}>
                                        <strong>Technical Sheet:</strong> <button type="button" className="product-link" onClick={() => openPdfSmart(product.techSheetUrl)}>View PDF</button>
                                      </div>
                                    )}
                                  </div>
                                </div>
                              </div>
                            )}
                          </div>
                        );
                      }))}
                    </div>
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Investment Table */}
      {proposalData.includeInvestmentTable && (
        <div className="proposal-section">
          <div className="proposal-section-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
            <h2>$ Investment Table</h2>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <label style={{ fontSize: 12, color: '#6b7280' }}>New row type</label>
              <select
                className="form-input"
                style={{ width: 180 }}
                value={newCustomRowType}
                onChange={(e) => setNewCustomRowType(e.target.value)}
                disabled={isViewOnly}
              >
                <option value="service">Custom Service</option>
                <option value="product">Custom Product</option>
              </select>
            <button
              type="button"
                aria-label="Add custom row"
              onClick={() => {
                const base = { source: 'custom', rowType: newCustomRowType };
                const row = newCustomRowType === 'service'
                  ? { ...base, serviceName: '', servicePrice: '' }
                  : { ...base, item: '', description: '', qty: '', price: '', discount: '' };
                updateInvestmentRows((current) => [...(current || []), row]);
                autoSave();
              }}
              disabled={isViewOnly}
                style={{
                  backgroundColor: '#3b82f6',
                  color: '#ffffff',
                  border: 'none',
                  borderRadius: 6,
                  width: 36,
                  height: 36,
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  cursor: isViewOnly ? 'not-allowed' : 'pointer',
                  opacity: isViewOnly ? 0.5 : 1,
                  pointerEvents: isViewOnly ? 'none' : 'auto'
                }}
            >
              <Plus size={16} />
            </button>
          </div>
          </div>
          {investmentErrorMsg && (
            <div style={{ color: '#dc2626', fontSize: '13px', margin: '6px 0 0 0', paddingLeft: '24px' }}>{investmentErrorMsg}</div>
          )}
          <div className="investment-table">
            <div className="table-header" style={{ display: 'grid', gridTemplateColumns: '1fr 2fr 1fr 1fr 1fr 1fr', gap: 16, alignItems: 'center', padding: '12px 0', borderBottom: '1px solid #e5e7eb', fontWeight: 600, backgroundColor: '#f8fafc' }}>
              <div className="table-cell">Item</div>
              <div className="table-cell">Description</div>
              <div className="table-cell">Qty</div>
              <div className="table-cell">Price</div>
              <div className="table-cell">Discount %</div>
              <div className="table-cell">Total</div>
            </div>
            {((!showcaseInvestmentRows || showcaseInvestmentRows.length === 0) && (!investmentRows || investmentRows.length === 0)) ? (
              <div style={{ 
                display: 'grid', 
                gridTemplateColumns: '1fr', 
                gap: 16, 
                alignItems: 'center', 
                padding: '24px 0', 
                textAlign: 'center',
                color: '#6b7280',
                fontSize: '14px',
                borderBottom: '1px solid #f0f1f3'
              }}>
                Add products or custom rows to build the investment table.
              </div>
            ) : (
              <>
                {/* Rows sourced from Product Showcase sections (read-only) */}
                {showcaseInvestmentRows.map((r) => (
                  <div key={`showcase-${r.key}`} style={{ display: 'grid', gridTemplateColumns: '1fr 2fr 1fr 1fr 1fr 1fr', gap: 16, alignItems: 'center', padding: '12px 0', borderBottom: '1px dashed #e5e7eb', opacity: 0.95 }}>
                    <input type="text" className="form-input" value={r.item} readOnly />
                    <input type="text" className="form-input" value={r.description || ''} readOnly />
                    <input type="number" className="form-input" value={r.qty} readOnly />
                    <input type="number" className="form-input" value={r.price} readOnly />
                    <input type="number" className="form-input" value={r.discount || 0} readOnly />
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-start' }}>
                      <span style={{ color: '#059669', fontWeight: 600 }}>{formatCurrency(r.total)}</span>
                    </div>
                  </div>
                ))}
                {investmentRows.map((r, idx) => {
              const qty = Number(r.qty) || 0;
              const price = Number(r.price) || 0;
              const discount = Number(r.discount) || 0;
              const servicePrice = Number(r.servicePrice) || 0;
              const serviceTotal = servicePrice;
              const total = r.rowType === 'service' ? serviceTotal : (r.total || Math.max(0, qty * price * (1 - discount / 100)));
              const currentRowType = r.rowType || 'product'; // Default to product if rowType is missing
              return (
                <div key={idx} style={{ padding: '12px 0', borderBottom: '1px solid #f0f1f3' }}>
                  {/* Row Type Selector for custom rows */}
                  {r.source === 'custom' && (
                    <div style={{ marginBottom: 8, display: 'flex', alignItems: 'center', gap: 8 }}>
                      <label style={{ fontSize: 12, color: '#6b7280' }}>Row Type:</label>
                      <select
                        className="form-input"
                        style={{ width: 150, fontSize: 12 }}
                        value={currentRowType}
                        onChange={(e) => {
                          if (isViewOnly) return;
                          const newType = e.target.value;
                          const copy = [...investmentRows];
                          if (newType === 'service') {
                            // Convert to service: keep serviceName/servicePrice if they exist, otherwise initialize
                            copy[idx] = {
                              ...copy[idx],
                              rowType: 'service',
                              source: 'custom',
                              serviceName: copy[idx].serviceName || '',
                              servicePrice: copy[idx].servicePrice || '',
                              // Clear product fields
                              item: undefined,
                              description: undefined,
                              qty: undefined,
                              price: undefined,
                              discount: undefined
                            };
                          } else {
                            // Convert to product: keep product fields if they exist, otherwise initialize
                            copy[idx] = {
                              ...copy[idx],
                              rowType: 'product',
                              source: 'custom',
                              item: copy[idx].item || '',
                              description: copy[idx].description || '',
                              qty: copy[idx].qty || '',
                              price: copy[idx].price || '',
                              discount: copy[idx].discount || '',
                              // Clear service fields
                              serviceName: undefined,
                              servicePrice: undefined
                            };
                          }
                          updateInvestmentRows(copy);
                          autoSave();
                        }}
                        disabled={isViewOnly}
                      >
                        <option value="service">Custom Service</option>
                        <option value="product">Custom Product</option>
                      </select>
                    </div>
                  )}
                  {currentRowType === 'service' ? (
                    <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr 1fr', gap: 16, alignItems: 'center' }}>
                      <input
                        type="text"
                        className="form-input"
                        placeholder="Service name"
                        value={r.serviceName ?? ''}
                        readOnly={r.source !== 'custom' || isViewOnly}
                        onChange={(e) => {
                          if (r.source !== 'custom' || isViewOnly) return;
                          updateInvestmentRows((current) => {
                            const copy = [...current];
                          copy[idx] = { ...copy[idx], serviceName: e.target.value };
                            return copy;
                          });
                          autoSave();
                        }}
                      />
                      <input
                        type="number"
                        className="form-input"
                        min="0"
                        placeholder="Price"
                        value={r.servicePrice ?? ''}
                        readOnly={r.source !== 'custom' || isViewOnly}
                        onChange={(e) => {
                          if (r.source !== 'custom' || isViewOnly) return;
                          const newServicePrice = e.target.value;
                          const serviceTotal = Number(newServicePrice) || 0;
                          updateInvestmentRows((current) => {
                            const copy = [...current];
                            copy[idx] = { ...copy[idx], servicePrice: newServicePrice, total: serviceTotal };
                            return copy;
                          });
                          autoSave();
                        }}
                        onWheel={(e) => e.target.blur()}
                      />
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                        <span style={{ color: '#059669', fontWeight: 600 }}>{formatCurrency(serviceTotal)}</span>
                        {r.source === 'custom' && !isViewOnly && (
                          <button
                            type="button"
                            className="personnel-remove-btn"
                            onClick={() => {
                              const updatedRows = investmentRowsRef.current.filter((_, i) => i !== idx);
                              updateInvestmentRows(updatedRows);
                              // Ensure ref is updated and then trigger autoSave
                              setTimeout(() => {
                                autoSave(true);
                              }, 0);
                            }}
                            aria-label="Remove row"
                            disabled={isViewOnly}
                          >
                            <Trash2 size={16} />
                          </button>
                        )}
                      </div>
                    </div>
                  ) : (
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 2fr 1fr 1fr 1fr 1fr', gap: 16, alignItems: 'center' }}>
                      <input type="text" className="form-input" placeholder="Item name" value={r.item ?? ''}
                        readOnly={r.source !== 'custom' || isViewOnly}
                        onChange={(e) => { if (r.source !== 'custom' || isViewOnly) return; updateInvestmentRows((current) => { const copy = [...current]; copy[idx] = { ...copy[idx], item: e.target.value }; return copy; }); autoSave(); }} />
                      <input type="text" className="form-input" placeholder="Description" value={r.description ?? ''}
                        readOnly={r.source !== 'custom' || isViewOnly}
                        onChange={(e) => { if (r.source !== 'custom' || isViewOnly) return; updateInvestmentRows((current) => { const copy = [...current]; copy[idx] = { ...copy[idx], description: e.target.value }; return copy; }); autoSave(); }} />
                      <input type="number" className="form-input" min="0" placeholder="Qty" value={r.qty ?? ''}
                        readOnly={r.source !== 'custom' || isViewOnly}
                        onChange={(e) => { 
                          if (r.source !== 'custom' || isViewOnly) return; 
                          const newQty = e.target.value;
                          updateInvestmentRows((current) => { 
                            const copy = [...current]; 
                            const newPrice = Number(copy[idx].price) || 0;
                            const newDiscount = Number(copy[idx].discount) || 0;
                            const calculatedTotal = Math.max(0, Number(newQty) * newPrice * (1 - newDiscount / 100));
                            copy[idx] = { ...copy[idx], qty: newQty, total: calculatedTotal }; 
                            return copy; 
                          }); 
                          autoSave(); 
                        }} onWheel={(e) => e.target.blur()} />
                      <input type="number" className="form-input" min="0" placeholder="Price" value={r.price ?? ''}
                        readOnly={r.source !== 'custom' || isViewOnly}
                        onChange={(e) => { 
                          if (r.source !== 'custom' || isViewOnly) return; 
                          const newPrice = e.target.value;
                          updateInvestmentRows((current) => { 
                            const copy = [...current]; 
                            const newQty = Number(copy[idx].qty) || 0;
                            const newDiscount = Number(copy[idx].discount) || 0;
                            const calculatedTotal = Math.max(0, newQty * Number(newPrice) * (1 - newDiscount / 100));
                            copy[idx] = { ...copy[idx], price: newPrice, total: calculatedTotal }; 
                            return copy; 
                          }); 
                          autoSave(); 
                        }} onWheel={(e) => e.target.blur()} />
                      <input type="number" className="form-input" min="0" max="100" placeholder="Discount %" value={r.discount ?? ''}
                        readOnly={r.source !== 'custom' || isViewOnly}
                        onChange={(e) => { 
                          if (r.source !== 'custom' || isViewOnly) return; 
                          const newDiscount = e.target.value;
                          updateInvestmentRows((current) => { 
                            const copy = [...current]; 
                            const newQty = Number(copy[idx].qty) || 0;
                            const newPrice = Number(copy[idx].price) || 0;
                            const calculatedTotal = Math.max(0, newQty * newPrice * (1 - Number(newDiscount) / 100));
                            copy[idx] = { ...copy[idx], discount: newDiscount, total: calculatedTotal }; 
                            return copy; 
                          }); 
                          autoSave(); 
                        }} onWheel={(e) => e.target.blur()} />
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                        <span style={{ color: '#059669', fontWeight: 600 }}>{formatCurrency(total)}</span>
                        {r.source === 'custom' && !isViewOnly && (
                          <button type="button" className="personnel-remove-btn" onClick={() => {
                            const updatedRows = investmentRowsRef.current.filter((_, i) => i !== idx);
                            updateInvestmentRows(updatedRows);
                            // Ensure ref is updated and then trigger autoSave
                            setTimeout(() => {
                              autoSave(true);
                            }, 0);
                          }} aria-label="Remove row" disabled={isViewOnly}>
                            <Trash2 size={16} />
                          </button>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
              </>
            )}
          </div>
        </div>
      )}

      {/* Project Summary */}
      {proposalData.includeProjectSummary && (
        <div className="proposal-section">
          <div className="proposal-section-header">
            <h2>Project Summary</h2>
          </div>
          <div className="project-summary-body">
            <RichTextEditor 
              key={`projectSummary-${formResetKey}`}
              value={projectSummary}
              onChange={(val) => {
                updateProjectSummary(val);
                autoSave();
              }}
              readOnly={isViewOnly}
            />
            <p className="form-help exec-help">This will appear at the end of your proposal as a project overview.</p>
          </div>
        </div>
      )}

      {/* Extra Information Section */}
      {proposalData.includeExtraInformation && (
        <div className="proposal-section">
          <div className="proposal-section-header">
            <h2>Extra Information</h2>
          </div>
          <div className="executive-summary-sections">
            <div className="summary-section">
              <h3>Warranty, Pricing & Delivery</h3>
              <RichTextEditor 
                key={`extraInformation-${formResetKey}`}
                value={extraInformation}
                onChange={(val) => {
                  updateExtraInformation(val);
                  autoSave();
                }}
                placeholder="Enter warranty information, delivery details, special pricing terms, and other important information..."
                readOnly={isViewOnly}
              />
            </div>
          </div>
          <p className="form-help exec-help">
            <strong>Default content is prepopulated above.</strong> Any changes you make will be saved as the new default for future proposals. This information will be displayed prominently in your proposal to highlight important terms and conditions.
          </p>
        </div>
      )}

      {/* Total Proposal Value */}
      <div className="proposal-total">
        <span className="proposal-total-label">Total Proposal Value:</span>
        <span className="proposal-total-value">{formatCurrency(totalProposalValue)}</span>
      </div>

      {/* Bottom Actions: Reset and Save - Hidden in view-only mode (sent/accepted proposals) */}
      {!isViewOnly && (
        <div className="proposal-footer-actions" style={{ display: 'flex', justifyContent: 'flex-end', gap: 12, marginTop: 16, marginBottom: 24, padding: '12px 0', borderTop: '1px solid #eef2f7' }}>
          <button
            type="button"
            className="btn-reset-outline"
            onClick={onResetForm}
            disabled={isFormDisabled}
            style={isFormDisabled ? { 
              opacity: 0.5, 
              cursor: 'not-allowed',
              pointerEvents: 'none'
            } : {}}
          >
            Reset
          </button>
          <button
            type="button"
            className="btn-save-gradient"
            onClick={() => {
              try {
                formRef.current?.requestSubmit?.();
              } catch (_) {
                if (formRef.current) formRef.current.dispatchEvent(new Event('submit', { cancelable: true, bubbles: true }));
              }
            }}
            disabled={isFormDisabled}
            style={{ 
              display: 'inline-flex', 
              alignItems: 'center', 
              gap: 10,
              ...(isFormDisabled ? { 
                opacity: 0.5, 
                cursor: 'not-allowed',
                pointerEvents: 'none'
              } : {})
            }}
          >
            Save
          </button>
        </div>
      )}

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
  );
};

// Rich Text Editor Component (lightweight Markdown-style formatting)
const RichTextEditor = ({ value, onChange, placeholder, readOnly = false }) => {
  const safeValue = typeof value === 'string' ? value : (value == null ? '' : String(value));
  
  // In readOnly mode, render HTML directly instead of using ReactQuill
  if (readOnly) {
    return (
      <div 
        className="rte-readonly" 
        style={{ 
          minHeight: '100px', 
          padding: '12px', 
          border: '1px solid #e5e7eb', 
          borderRadius: '6px',
          backgroundColor: '#f9fafb'
        }}
        dangerouslySetInnerHTML={{ __html: safeValue || '' }}
      />
    );
  }

  const modules = {
    toolbar: [
      [{ header: [1, 2, 3, false] }],
      ['bold', 'italic', 'underline', 'strike', 'blockquote'],
      [{ list: 'ordered' }, { list: 'bullet' }],
      ['image', 'code-block'],
      ['clean']
    ]
  };
  const formats = [
    'header', 'bold', 'italic', 'underline', 'strike', 'blockquote',
    'list', 'bullet', 'image', 'code-block'
  ];

  const handleChange = (val) => {
    const next = typeof val === 'string' ? val : (val == null ? '' : String(val));
    onChange && onChange(next);
  };

  return (
    <ReactQuill 
      className="rte" 
      theme="snow" 
      value={safeValue} 
      onChange={handleChange} 
      modules={modules} 
      formats={formats}
      placeholder={placeholder}
      readOnly={readOnly}
    />
  );
};

export default CreateProposal;