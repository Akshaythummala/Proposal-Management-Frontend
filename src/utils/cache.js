/**
 * Cache utility with TTL (Time To Live) and stale-while-revalidate support
 * Uses sessionStorage for persistence across page navigations
 */

const CACHE_PREFIX = 'app-cache:';
const DEFAULT_TTL = 5 * 60 * 1000; // 5 minutes default

/**
 * Get cached data if it exists and is not expired
 * @param {string} key - Cache key
 * @param {number} ttl - Time to live in milliseconds
 * @returns {any|null} - Cached data or null if expired/missing
 */
export const getCached = (key, ttl = DEFAULT_TTL) => {
  try {
    const cacheKey = `${CACHE_PREFIX}${key}`;
    const cached = sessionStorage.getItem(cacheKey);
    if (!cached) return null;

    const parsed = JSON.parse(cached);
    const now = Date.now();
    const age = now - (parsed.timestamp || 0);

    // Check if cache is expired
    if (age > ttl) {
      // Remove expired cache
      sessionStorage.removeItem(cacheKey);
      return null;
    }

    return parsed.data;
  } catch (e) {
    // If parsing fails, remove corrupted cache
    try {
      sessionStorage.removeItem(`${CACHE_PREFIX}${key}`);
    } catch {}
    return null;
  }
};

/**
 * Set cached data with timestamp
 * @param {string} key - Cache key
 * @param {any} data - Data to cache
 */
export const setCached = (key, data) => {
  try {
    const cacheKey = `${CACHE_PREFIX}${key}`;
    const cacheEntry = {
      timestamp: Date.now(),
      data,
    };
    sessionStorage.setItem(cacheKey, JSON.stringify(cacheEntry));
  } catch (e) {
    // Storage quota exceeded or other error - silently fail
    console.warn('Failed to cache data:', e);
  }
};

/**
 * Check if cached data exists and is fresh (not stale)
 * @param {string} key - Cache key
 * @param {number} ttl - Time to live in milliseconds
 * @returns {boolean} - True if cache exists and is fresh
 */
export const isCachedFresh = (key, ttl = DEFAULT_TTL) => {
  try {
    const cacheKey = `${CACHE_PREFIX}${key}`;
    const cached = sessionStorage.getItem(cacheKey);
    if (!cached) return false;

    const parsed = JSON.parse(cached);
    const now = Date.now();
    const age = now - (parsed.timestamp || 0);

    return age <= ttl;
  } catch {
    return false;
  }
};

/**
 * Check if cached data exists but is stale (expired but still available)
 * @param {string} key - Cache key
 * @param {number} ttl - Time to live in milliseconds
 * @returns {boolean} - True if cache exists but is stale
 */
export const isCachedStale = (key, ttl = DEFAULT_TTL) => {
  try {
    const cacheKey = `${CACHE_PREFIX}${key}`;
    const cached = sessionStorage.getItem(cacheKey);
    if (!cached) return false;

    const parsed = JSON.parse(cached);
    const now = Date.now();
    const age = now - (parsed.timestamp || 0);

    return age > ttl;
  } catch {
    return false;
  }
};

/**
 * Remove cached data
 * @param {string} key - Cache key
 */
export const removeCached = (key) => {
  try {
    const cacheKey = `${CACHE_PREFIX}${key}`;
    sessionStorage.removeItem(cacheKey);
  } catch {}
};

/**
 * Clear all cached data with the app prefix
 */
export const clearAllCache = () => {
  try {
    const keys = Object.keys(sessionStorage);
    keys.forEach((key) => {
      if (key.startsWith(CACHE_PREFIX)) {
        sessionStorage.removeItem(key);
      }
    });
  } catch {}
};

/**
 * Invalidate cache by pattern (e.g., all proposals)
 * @param {string} pattern - Pattern to match (e.g., 'proposals')
 */
export const invalidateCachePattern = (pattern) => {
  try {
    const keys = Object.keys(sessionStorage);
    keys.forEach((key) => {
      if (key.startsWith(CACHE_PREFIX) && key.includes(pattern)) {
        sessionStorage.removeItem(key);
      }
    });
  } catch {}
};

