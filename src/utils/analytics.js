// Lightweight frontend-only analytics tracker.
// Stores events in localStorage, coordinates active tab via BroadcastChannel, and exposes helpers.

/* eslint-disable no-unused-vars */

const STORAGE_NAMESPACE = 'app:analytics:'; // prefix for all keys
const CHANNEL_NAME = 'app-analytics-channel';

const now = () => Date.now();

function getStorageKey(orgId, userId) {
	const org = orgId ? String(orgId) : 'default-org';
	const user = userId ? String(userId) : 'anon';
	return `${STORAGE_NAMESPACE}${org}:${user}`;
}

function readAll(orgId, userId) {
	try {
		const raw = localStorage.getItem(getStorageKey(orgId, userId));
		return raw ? JSON.parse(raw) : { events: [], totals: {} };
	} catch (_) {
		return { events: [], totals: {} };
	}
}

function writeAll(orgId, userId, data) {
	try {
		localStorage.setItem(getStorageKey(orgId, userId), JSON.stringify(data));
	} catch (_) {}
}

function genId() {
	return `${Math.random().toString(36).slice(2)}${Math.random().toString(36).slice(2)}${Date.now().toString(36)}`;
}

function makeSession() {
	return {
		sessionId: genId(),
		startedAt: now(),
		lastActiveAt: now(),
		activeMs: 0,
		open: true
	};
}

export function createAnalyticsTracker({ orgId, userId } = {}) {
	const channel = (() => {
		try { return new BroadcastChannel(CHANNEL_NAME); } catch { return null; }
	})();

	let currentRoute = '';
	let routeStart = 0;
	let idle = false;
	let session = makeSession();
	let heartbeatTimer = null;
	let idleTimer = null;
	// Section-level tracking state (client-view sections within a proposal)
	let currentSection = '';
	let sectionStart = 0;
	let sectionMeta = {};

	// Proposal-scoped session timer (hidden to prospect)
	let proposalSession = { open: false, proposalId: null, viewerId: null, startedAt: 0, lastActiveAt: 0, activeMs: 0 };
	let flushTimer = null; // Timer for periodic analytics flushing

  const IDLE_TIMEOUT_MS = 30_000; // 30s of no input = idle
	const HEARTBEAT_MS = 15_000;
	const FLUSH_INTERVAL_MS = 20_000; // 20s - flush analytics data to backend periodically

	function saveEvent(evt) {
		const data = readAll(orgId, userId);
		data.events.push(evt);
		// cap stored events to avoid unbounded growth
		if (data.events.length > 5000) data.events = data.events.slice(-2500);
		writeAll(orgId, userId, data);
	}

	function markActive() {
		idle = false;
		session.lastActiveAt = now();
		resetIdleTimer();
	}

	function resetIdleTimer() {
		clearTimeout(idleTimer);
		idleTimer = setTimeout(() => { idle = true; }, IDLE_TIMEOUT_MS);
	}

	function startHeartbeat() {
		clearInterval(heartbeatTimer);
		heartbeatTimer = setInterval(() => {
			if (document.hidden || idle || !session.open) return;
			const ts = now();
			const delta = Math.min(HEARTBEAT_MS, Math.max(0, ts - session.lastActiveAt));
			session.activeMs += delta;
			session.lastActiveAt = ts;
			saveEvent({ type: 'heartbeat', route: currentRoute, ts, sessionId: session.sessionId, delta });
			// If a proposal session is active, accumulate proposal-scoped time quietly
			if (proposalSession.open && proposalSession.proposalId != null) {
				const pDelta = Math.min(HEARTBEAT_MS, Math.max(0, ts - (proposalSession.lastActiveAt || proposalSession.startedAt || ts)));
				proposalSession.activeMs += pDelta;
				proposalSession.lastActiveAt = ts;
				saveEvent({ type: 'proposal_heartbeat', ts, sessionId: session.sessionId, proposalId: proposalSession.proposalId, viewerId: proposalSession.viewerId, delta: pDelta });
			}
		}, HEARTBEAT_MS);
	}

	function stopHeartbeat() { clearInterval(heartbeatTimer); }

	// Calculate aggregate data from events for a specific proposal
	function calculateAggregateFromEvents(events, proposalId) {
		const byProposal = {};
		const pid = String(proposalId);
		
		console.log('Calculating aggregates for proposal:', pid, 'with events:', events.length);
		
    // Process events to calculate aggregates (only those explicitly tagged with this proposal)
    for (const e of events) {
      if (String(e.proposalId) === pid) {
				byProposal[pid] = byProposal[pid] || { 
					totalActiveMs: 0, 
					sessions: 0, 
					viewers: new Set(), 
					firstViewTs: null, 
					sectionDurations: {}, 
					decisionAcceptTs: null, 
					sentTs: null 
				};
				const p = byProposal[pid];
				
				console.log('Processing event:', e.type, 'for proposal:', e.proposalId, 'ts:', e.ts, 'viewerId:', e.viewerId);
				
				if (e.type === 'proposal_view_end') {
					p.totalActiveMs += Number(e.activeMs || 0);
					p.sessions += 1;
					if (e.viewerId) p.viewers.add(String(e.viewerId));
					console.log('Added proposal_view_end: activeMs=', e.activeMs, 'total=', p.totalActiveMs);
				}
				if (e.type === 'first_view') {
					p.firstViewTs = p.firstViewTs || e.ts;
					if (e.viewerId) p.viewers.add(String(e.viewerId));
					console.log('Set firstViewTs:', p.firstViewTs);
				}
				if (e.type === 'section_close' && e.section) {
					const name = String(e.section);
					p.sectionDurations[name] = (p.sectionDurations[name] || 0) + Math.max(0, Number(e.elapsed || 0));
					if (e.viewerId) p.viewers.add(String(e.viewerId));
					console.log('Added section duration:', name, 'elapsed=', e.elapsed, 'total=', p.sectionDurations[name], 'viewerId:', e.viewerId);
				}
				if (e.type === 'section_open' && e.viewerId) {
					// Track viewer for section opens too
					p.viewers.add(String(e.viewerId));
				}
				if (e.type === 'proposal_accepted') {
					p.decisionAcceptTs = p.decisionAcceptTs == null ? e.ts : Math.min(p.decisionAcceptTs, e.ts);
					if (e.viewerId) p.viewers.add(String(e.viewerId));
					console.log('Set decisionAcceptTs:', p.decisionAcceptTs);
				}
				if (e.type === 'proposal_dispatched' || e.type === 'verification_code_sent') {
					p.sentTs = (p.sentTs == null) ? e.ts : Math.min(p.sentTs, e.ts);
					console.log('Set sentTs:', p.sentTs);
				}
			}
		}
		
		// Convert to final aggregate format
		const proposalData = byProposal[pid] || { 
			totalActiveMs: 0, 
			sessions: 0, 
			viewers: new Set(), 
			firstViewTs: null, 
			sectionDurations: {}, 
			decisionAcceptTs: null, 
			sentTs: null 
		};
		
		const result = {
			totalActiveMs: proposalData.totalActiveMs,
			avgSessionMs: proposalData.sessions ? Math.round(proposalData.totalActiveMs / proposalData.sessions) : 0,
			uniqueViewers: proposalData.viewers.size,
			firstViewTs: proposalData.firstViewTs,
			sentTs: proposalData.sentTs,
			sessions: proposalData.sessions,
			sectionDurations: proposalData.sectionDurations,
			decisionTimeMs: (proposalData.firstViewTs && proposalData.decisionAcceptTs) ? 
				Math.max(0, proposalData.decisionAcceptTs - proposalData.firstViewTs) : null
		};
		
		console.log('Calculated aggregate result:', result);
		return result;
	}

  async function flushProposalAnalytics(proposalId, options = {}) {
    try {
      const { apiCall, API_ENDPOINTS } = await import('../config/api');
      const pid = String(proposalId);
      const all = readAll(orgId, userId);
      const sessionId = session.sessionId;
      // Get all events for this session
      const sessionEvents = (all.events || []).filter((e) => (
        e && e.sessionId === sessionId
      ));
      
    // Only include events explicitly tagged with this proposalId
    let events = sessionEvents.filter((e) => String(e.proposalId) === pid);
    
    // For revisions, further filter by revisionNumber when provided
    const revisionFilter = (options && options.revisionNumber != null && options.revisionNumber !== undefined)
      ? String(options.revisionNumber)
      : null;
    if (revisionFilter !== null) {
      events = events.filter((e) => {
        if (e.revisionNumber == null || e.revisionNumber === undefined) return false;
        return String(e.revisionNumber) === revisionFilter;
      });
    }
    
    // For periodic flushes, only send events that haven't been sent yet
    // Track last flush timestamp to avoid sending duplicate data
    if (options.periodic) {
      const lastFlushKey = `${STORAGE_NAMESPACE}lastFlush:${pid}:${sessionId}`;
      const lastFlushTs = parseInt(localStorage.getItem(lastFlushKey) || '0', 10);
      // Only include events after the last flush timestamp
      const newEvents = events.filter((e) => (e.ts || 0) > lastFlushTs);
      if (newEvents.length === 0) {
        // No new events to send
        console.log('No new events since last periodic flush; skipping', pid);
        return;
      }
      // Update last flush timestamp
      const maxTs = Math.max(...newEvents.map(e => e.ts || 0), lastFlushTs);
      localStorage.setItem(lastFlushKey, String(maxTs));
      // Use only new events for this periodic flush
      events = newEvents;
    }
      
      console.log('Filtered events for proposal:', {
        proposalId: pid,
        sessionId,
        totalEvents: all.events?.length || 0,
        filteredEvents: events.length,
        events: events.map(e => ({ type: e.type, ts: e.ts, proposalId: e.proposalId }))
      });
      
    // If no proposal-scoped events, do not send analytics to avoid phantom data
    if (events.length === 0) {
      console.log('No proposal-scoped events to send; skipping analytics POST for proposal', pid);
      return;
    }
    // Calculate aggregate data from events
    const aggregate = calculateAggregateFromEvents(events, pid);
      
      // Format helpers expected by backend schema
      const fmt = (ms) => {
        const n = Number(ms || 0);
        if (!Number.isFinite(n) || n <= 0) return 'N/A';
        const s = Math.round(n / 1000);
        if (s < 60) return `${s}s`;
        const m = Math.floor(s / 60);
        const rs = s % 60;
        return `${m}m ${rs}s`;
      };
      const toIso = (ts) => {
        try { return new Date(Number(ts)).toISOString(); } catch { return new Date().toISOString(); }
      };
      const timeBySection = (() => {
        const secs = aggregate.sectionDurations || {};
        const obj = { summary: fmt(aggregate.totalActiveMs) };
        Object.keys(secs).forEach((k) => { obj[k] = fmt(secs[k]); });
        return obj;
      })();
      
      // Only send analytics if we have meaningful data (prevents overwriting with empty data)
      const hasMeaningfulData = aggregate.totalActiveMs > 0 || 
                                Object.keys(aggregate.sectionDurations || {}).length > 0 ||
                                aggregate.sessions > 0;
      
      if (!hasMeaningfulData) {
        console.log('No meaningful analytics data to send; skipping POST to avoid overwriting existing data', pid);
        return;
      }
      
      // Extract unique viewers from events
      const uniqueViewersSet = new Set();
      events.forEach(e => {
        if (e.viewerId) {
          uniqueViewersSet.add(String(e.viewerId));
        }
      });
      const uniqueViewersList = Array.from(uniqueViewersSet);
      
      const payload = {
        proposalId: pid,
        proposal_number: '',
        client_company: '',
        date: new Date().toISOString(),
        status: '',
        revision_number: (proposalSession && proposalSession.revisionNumber != null && proposalSession.revisionNumber !== undefined) ? Number(proposalSession.revisionNumber) : null,
        metrics: {
          time_to_first_view: aggregate.firstViewTs ? fmt(Math.max(0, (aggregate.firstViewTs - (aggregate.sentTs || aggregate.firstViewTs)))) : 'N/A',
          total_view_time: fmt(aggregate.totalActiveMs),
          avg_session_time: fmt(aggregate.avgSessionMs),
          unique_viewers: uniqueViewersList.length || Number(aggregate.uniqueViewers || 0),
          decision_time: aggregate.decisionTimeMs == null ? 'N/A' : fmt(aggregate.decisionTimeMs),
        },
        time_by_section: timeBySection,
        server_analytics: {
          total_events: (events || []).length,
          sessions: Number(aggregate.sessions || 0),
          unique_viewers: uniqueViewersList.length || Number(aggregate.uniqueViewers || 0),
          total_active_time: fmt(aggregate.totalActiveMs),
        },
        unique_viewers_list: uniqueViewersList,  // Include list of unique viewer emails/IDs
        access_log: (events || []).map((e) => ({
          timestamp: toIso(e.ts || Date.now()),
          event: String(e.type || ''),
          section: e.section ? String(e.section) : undefined,
          duration: (e.elapsed != null) ? fmt(e.elapsed) : undefined,
          viewer_email: e.viewerId ? String(e.viewerId) : undefined,  // Include viewer email/ID in logs
        })),
      };
      
      console.log('Sending analytics data to server:', {
        proposalId: pid,
        eventsCount: events.length,
        aggregate,
        payload,
        hasMeaningfulData
      });
      
      // Post to the canonical analytics endpoint
      try {
      const response = await apiCall(API_ENDPOINTS.PROPOSAL_ANALYTICS_ROOT, {
        method: 'POST',
        headers: { 'Accept': 'application/json', 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      console.log('Analytics POST successful:', response);
      } catch (err) {
        console.error('Failed to send analytics data:', err);
        // Don't throw - analytics failures shouldn't break the app
      }
    } catch (err) {
      console.error('Error in flushProposalAnalytics:', err);
    }
  }

	function openRoute(route, meta = {}) {
		closeRoute();
		currentRoute = route;
		routeStart = now();
		saveEvent({ type: 'route_open', route, ts: routeStart, sessionId: session.sessionId, meta });
		startHeartbeat();
	}

	function closeRoute() {
		if (!currentRoute || !routeStart) return;
		const ts = now();
		const elapsed = Math.max(0, ts - routeStart);
		stopHeartbeat();
		saveEvent({ type: 'route_close', route: currentRoute, ts, sessionId: session.sessionId, elapsed });
		currentRoute = '';
		routeStart = 0;
	}

	// Section open/close helpers for fine-grained time spent on proposal sections
	function openSection(sectionName, meta = {}) {
		// Close previous section (fire-and-forget async call)
		closeSection().catch(err => console.error('Error closing section:', err));
		currentSection = String(sectionName || '');
		sectionStart = now();
		sectionMeta = meta || {};
		// Include proposalId and viewerId if available in proposalSession
		const eventData = {
			type: 'section_open',
			section: currentSection,
			ts: sectionStart,
			sessionId: session.sessionId,
			...sectionMeta
		};
		if (proposalSession.proposalId) {
			eventData.proposalId = proposalSession.proposalId;
		}
		if (proposalSession.viewerId) {
			eventData.viewerId = proposalSession.viewerId;
	}
		saveEvent(eventData);
	}

	async function closeSection() {
		if (!currentSection || !sectionStart) return;
		const ts = now();
		const elapsed = Math.max(0, ts - sectionStart);
		
		// Store section info before resetting state (to prevent duplicate sends)
		const sectionToClose = currentSection;
		const sectionMetaToUse = { ...sectionMeta };
		
		// Reset state immediately to prevent duplicate calls
		currentSection = '';
		sectionStart = 0;
		sectionMeta = {};
		
		// Include proposalId and viewerId if available in proposalSession
		const eventData = {
			type: 'section_close',
			section: sectionToClose,
			ts,
			elapsed,
			sessionId: session.sessionId,
			...sectionMetaToUse
		};
		if (proposalSession.proposalId) {
			eventData.proposalId = proposalSession.proposalId;
		}
		if (proposalSession.viewerId) {
			eventData.viewerId = proposalSession.viewerId;
		}
		saveEvent(eventData);
		
		// Send section log to backend immediately (no existence check - always send)
		if (proposalSession.proposalId && proposalSession.viewerId && elapsed > 0) {
			try {
				const { apiCall, API_ENDPOINTS } = await import('../config/api');
				// Get email from sessionStorage (stored during verification), fallback to viewerId
				let emailToUse = String(proposalSession.viewerId);
				try {
					const storedEmail = sessionStorage.getItem(`prospectEmail:${proposalSession.proposalId}`);
					// Only use stored email if it's a valid email (not a JWT token)
					if (storedEmail && storedEmail.includes('@') && storedEmail.includes('.')) {
						emailToUse = storedEmail;
					}
				} catch {}
				const sectionPayload = {
					proposalId: String(proposalSession.proposalId),
					email: emailToUse,
					sectionName: sectionToClose,
					timeSpent: elapsed,
					revision_number: (proposalSession.revisionNumber != null && proposalSession.revisionNumber !== undefined) ? Number(proposalSession.revisionNumber) : null
				};
				await apiCall(API_ENDPOINTS.ANALYTICS_SECTION, {
					method: 'POST',
					headers: { 'Accept': 'application/json', 'Content-Type': 'application/json' },
					body: JSON.stringify(sectionPayload)
				});
			} catch (err) {
				console.error('Failed to send section log:', err);
				// Don't throw - analytics failures shouldn't break the app
			}
		}
	}

	function startProposalSession(proposalId, viewerId, revisionNumber = null) {
		const ts = now();
		proposalSession = { open: true, proposalId, viewerId, revisionNumber, startedAt: ts, lastActiveAt: ts, activeMs: 0 };
		saveEvent({ type: 'proposal_view_start', proposalId, ts, sessionId: session.sessionId, viewerId });
		// Ensure heartbeat is running to accumulate activeMs even without route tracking
		startHeartbeat();
		// Start periodic flushing of analytics data (every 20 seconds)
		startPeriodicFlush(proposalId);
	}

	function startPeriodicFlush(proposalId) {
		// Clear any existing flush timer
		if (flushTimer) {
			clearInterval(flushTimer);
		}
		// Set up periodic flush every 20 seconds
		flushTimer = setInterval(() => {
			if (proposalSession.open && proposalSession.proposalId === proposalId) {
				try {
					flushProposalAnalytics(proposalId);
					console.log('Periodic analytics flush completed for proposal:', proposalId);
				} catch (err) {
					console.error('Periodic analytics flush failed:', err);
					// Don't throw - analytics failures shouldn't break the app
				}
			} else {
				// Session ended, stop periodic flushing
				stopPeriodicFlush();
			}
		}, FLUSH_INTERVAL_MS);
	}
	
	function stopPeriodicFlush() {
		if (flushTimer) {
			clearInterval(flushTimer);
			flushTimer = null;
		}
	}

  async function endProposalSession(proposalId, viewerId) {
		const ts = now();
		const activeMs = (proposalSession && proposalSession.open && proposalSession.proposalId === proposalId)
			? proposalSession.activeMs
			: 0;
		
		// Close any open section before ending session
		await closeSection();
		
		saveEvent({ type: 'proposal_view_end', proposalId, ts, sessionId: session.sessionId, viewerId, activeMs });
		
		// Send session log to backend immediately (no existence check - always send)
		if (proposalSession.open && proposalSession.proposalId === proposalId && proposalSession.startedAt > 0 && activeMs > 0) {
			try {
				const { apiCall, API_ENDPOINTS } = await import('../config/api');
				// Get email from sessionStorage (stored during verification), fallback to viewerId
				let emailToUse = String(viewerId || 'anon');
				try {
					const storedEmail = sessionStorage.getItem(`prospectEmail:${proposalId}`);
					// Only use stored email if it's a valid email (not a JWT token)
					if (storedEmail && storedEmail.includes('@') && storedEmail.includes('.')) {
						emailToUse = storedEmail;
					}
				} catch {}
				const sessionStart = new Date(proposalSession.startedAt).toISOString();
				const sessionEnd = new Date(ts).toISOString();
				const sessionPayload = {
					proposalId: String(proposalId),
					email: emailToUse,
					sessionStart: sessionStart,
					sessionEnd: sessionEnd,
					screenTime: activeMs,
					revision_number: (proposalSession.revisionNumber != null && proposalSession.revisionNumber !== undefined) ? Number(proposalSession.revisionNumber) : null
				};
				await apiCall(API_ENDPOINTS.ANALYTICS_SESSION, {
					method: 'POST',
					headers: { 'Accept': 'application/json', 'Content-Type': 'application/json' },
					body: JSON.stringify(sessionPayload)
				});
			} catch (err) {
				console.error('Failed to send session log:', err);
				// Don't throw - analytics failures shouldn't break the app
			}
		}
		
		// Stop periodic flushing
		stopPeriodicFlush();
		// Final flush before ending session (include revision when available)
    try { flushProposalAnalytics(proposalId, { revisionNumber: proposalSession.revisionNumber }); } catch {}
    proposalSession = { open: false, proposalId: null, viewerId: null, startedAt: 0, lastActiveAt: 0, activeMs: 0 };
		// Stop heartbeat if no route tracking is active
		stopHeartbeat();
	}

	function recordFirstView(proposalId, viewerId, revisionNumber = null) {
		const revPart = (revisionNumber != null && revisionNumber !== undefined) ? `:rev-${revisionNumber}` : ':base';
		const key = `${STORAGE_NAMESPACE}firstView:${proposalId}${revPart}:${viewerId || 'anon'}`;
		if (!localStorage.getItem(key)) {
			localStorage.setItem(key, String(now()));
			saveEvent({ type: 'first_view', proposalId, ts: now(), sessionId: session.sessionId, viewerId, revisionNumber });
		}
	}

	function recordAction(action, fields = {}) {
		const evt = { type: action, ts: now(), sessionId: session.sessionId, ...fields };
		// If a proposal session is active, attach its revisionNumber by default when not provided
		if (proposalSession && proposalSession.proposalId && evt.proposalId && proposalSession.proposalId === evt.proposalId) {
			if (evt.revisionNumber == null && proposalSession.revisionNumber != null && proposalSession.revisionNumber !== undefined) {
				evt.revisionNumber = proposalSession.revisionNumber;
			}
		}
		saveEvent(evt);
	}

	function getAggregates() {
		const data = readAll(orgId, userId);
		const byProposal = {};
		for (const e of data.events) {
			if (e.proposalId == null) continue;
			const key = String(e.proposalId);
			byProposal[key] = byProposal[key] || { totalActiveMs: 0, sessions: 0, viewers: new Set(), firstViewTs: null, accessLog: [], sectionDurations: {}, decisionAcceptTs: null, sentTs: null };
			const p = byProposal[key];
			if (e.type === 'proposal_view_end') {
				p.totalActiveMs += Number(e.activeMs || 0);
				p.sessions += 1;
				if (e.viewerId) p.viewers.add(String(e.viewerId));
			}
			if (e.type === 'first_view') {
				p.firstViewTs = p.firstViewTs || e.ts;
			}
			if (e.type === 'section_close' && e.section) {
				const name = String(e.section);
				p.sectionDurations[name] = (p.sectionDurations[name] || 0) + Math.max(0, Number(e.elapsed || 0));
			}
			if (e.type === 'proposal_accepted') {
				p.decisionAcceptTs = p.decisionAcceptTs == null ? e.ts : Math.min(p.decisionAcceptTs, e.ts);
			}
			if (e.type === 'proposal_dispatched' || e.type === 'verification_code_sent') {
				p.sentTs = (p.sentTs == null) ? e.ts : Math.min(p.sentTs, e.ts);
			}
			if (e.type && e.ts) p.accessLog.push(e);
		}
		// Convert Sets and compute derived
		const result = {};
		Object.entries(byProposal).forEach(([pid, p]) => {
			result[pid] = {
				totalActiveMs: p.totalActiveMs,
				avgSessionMs: p.sessions ? Math.round(p.totalActiveMs / p.sessions) : 0,
				uniqueViewers: p.viewers.size,
				firstViewTs: p.firstViewTs,
				sentTs: p.sentTs,
				sessions: p.sessions,
				sectionDurations: p.sectionDurations,
				decisionTimeMs: (p.firstViewTs && p.decisionAcceptTs) ? Math.max(0, p.decisionAcceptTs - p.firstViewTs) : null,
				accessLog: p.accessLog.sort((a, b) => (a.ts || 0) - (b.ts || 0))
			};
		});
		return result;
	}

	// input listeners to mark active
	['mousemove','keydown','click','scroll','touchstart'].forEach((evt) => {
		window.addEventListener(evt, markActive, { passive: true });
	});
	window.addEventListener('focus', markActive);
	window.addEventListener('visibilitychange', () => { if (!document.hidden) markActive(); });

	resetIdleTimer();

	window.addEventListener('pagehide', async () => {
		closeRoute();
		await closeSection();
		session.open = false;
		// Ensure any open proposal session is finalized with current accumulated time
		if (proposalSession.open && proposalSession.proposalId != null) {
			try { await endProposalSession(proposalSession.proposalId, proposalSession.viewerId); } catch {}
		}
		saveEvent({ type: 'session_end', ts: now(), sessionId: session.sessionId, activeMs: session.activeMs });
		stopHeartbeat();
	});

	// Fetch analytics data for a specific proposal from the backend
	async function fetchProposalAnalytics(proposalId) {
		try {
			const { apiCall, API_ENDPOINTS } = await import('../config/api');
			const pid = String(proposalId);
			console.log('Fetching analytics for proposal:', pid);
			const response = await apiCall(API_ENDPOINTS.PROPOSAL_ANALYTICS_BY_ID(pid), {
				method: 'GET',
				headers: { 'Accept': 'application/json' }
			});
			console.log('Analytics GET response:', response);
			return response;
		} catch (error) {
			console.error('Failed to fetch proposal analytics:', error);
			throw error;
		}
	}

	return {
		openRoute,
		closeRoute,
		openSection,
		closeSection,
		startProposalSession,
		endProposalSession,
		recordFirstView,
		recordAction,
		getAggregates,
    flushProposalAnalytics,
		fetchProposalAnalytics,
	};
}

export default createAnalyticsTracker;


