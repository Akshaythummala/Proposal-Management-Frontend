/**
 * Centralized date formatting utility
 * Formats dates as "November 18, 2025" across the entire application
 */

/**
 * Format a date string or Date object to "Month Day, Year" format
 * Example: "November 18, 2025"
 * 
 * @param {string|Date} dateInput - Date string or Date object
 * @returns {string} Formatted date string or empty string if invalid
 */
export const formatDate = (dateInput) => {
  if (!dateInput) return '';
  
  try {
    let date;
    
    // Handle ISO date strings (YYYY-MM-DD) to avoid timezone issues
    if (typeof dateInput === 'string' && /^\d{4}-\d{2}-\d{2}/.test(dateInput)) {
      // Parse ISO date string (YYYY-MM-DD) directly to avoid timezone conversion
      const parts = dateInput.split('T')[0].split('-');
      if (parts.length === 3) {
        const year = parseInt(parts[0], 10);
        const month = parseInt(parts[1], 10) - 1; // Month is 0-indexed
        const day = parseInt(parts[2], 10);
        date = new Date(year, month, day);
      } else {
        date = new Date(dateInput);
      }
    } else {
      date = new Date(dateInput);
    }
    
    // Check if date is valid
    if (Number.isNaN(date.getTime())) {
      return '';
    }
    
    // Format as "Month Day, Year" (e.g., "November 18, 2025")
    const options = { 
      year: 'numeric', 
      month: 'long', 
      day: 'numeric' 
    };
    
    return date.toLocaleDateString('en-US', options);
  } catch {
    return '';
  }
};

/**
 * Format a date for display with fallback
 * @param {string|Date} dateInput - Date string or Date object
 * @param {string} fallback - Fallback text if date is invalid (default: '—')
 * @returns {string} Formatted date or fallback
 */
export const formatDateWithFallback = (dateInput, fallback = '—') => {
  const formatted = formatDate(dateInput);
  return formatted || fallback;
};

