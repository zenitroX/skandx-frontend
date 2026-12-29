import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { Routes, Route, Navigate, useNavigate, useLocation, useParams } from 'react-router-dom';
import Header from './components/Header';
import Footer from './components/Footer';
import ToastContainer from './components/Toast';
import ContactModal from './components/Modals/ContactModal';
import AuthModal from './components/Modals/AuthModal';
import CompleteProfileModal from './components/Modals/CompleteProfileModal';
import ShareModal from './components/Modals/ShareModal';
import PasswordRecoveryModal from './components/Modals/PasswordRecoveryModal';
import { saleNoticeHref } from './lib/saleNotice';

import HomeView from './views/HomeView';
import { supabase } from './lib/supabaseClient';
import { signOutOfThisBrowser } from './lib/signOut';

const PropertiesView = React.lazy(() => import('./views/PropertiesView'));
const PropertyDetailsView = React.lazy(() => import('./views/PropertyDetailsView'));
const ServicesView = React.lazy(() => import('./views/ServicesView'));
const AboutView = React.lazy(() => import('./views/AboutView'));
const PrivacyView = React.lazy(() => import('./views/PrivacyView'));
const DeleteAccountView = React.lazy(() => import('./views/DeleteAccountView'));
const DashboardView = React.lazy(() => import('./views/DashboardView'));
const CompareView = React.lazy(() => import('./views/CompareView'));
const AdminView = React.lazy(() => import('./views/AdminView'));
const AdminLoginView = React.lazy(() => import('./views/AdminLoginView'));

import {
  INITIAL_USER,
  INITIAL_WISHLIST,
} from './data/initialUserData';
import { scrollMainToTop, safeHttpUrl } from './data/propertiesData';
import {
  fetchLiveAuctions,
  fetchAuctionById,
  submitLeadApi,
  verifyPropertyApi,
  updateLeadStatusApi,
  fetchAdminLeadsApi,
  fetchAdminPropertiesApi,
  deletePropertyApi,
  triggerScrapeApi,
} from './data/api';
import { isSubdomainAdmin } from './utils/domain';
import { COMMON_CONTENT } from './content/common';

const PAGE_TO_PATH = {
  home: '/',
  properties: '/auctions',
  auctions: '/auctions',
  services: '/services',
  about: '/about',
  dashboard: '/profile',
  saved: '/profile',
  profile: '/profile',
};

function getActivePageFromPath(pathname) {
  if (pathname === '/') return 'home';
  if (pathname.startsWith('/auctions') || pathname === '/properties' || pathname === '/properties/') return 'auctions';
  if (pathname.startsWith('/properties/')) return 'properties';
  if (pathname.startsWith('/compare')) return 'compare';
  if (pathname.startsWith('/services')) return 'services';
  if (pathname.startsWith('/about')) return 'about';
  if (pathname.startsWith('/profile') || pathname.startsWith('/saved') || pathname.startsWith('/dashboard')) return 'dashboard';
  return 'home';
}

function PropertyDetailRoute({ properties, loading, apiError, onRetry, ...props }) {
  const { idOrSlug } = useParams();
  const listed = properties.find((p) => String(p.id) === idOrSlug || (p.slug && p.slug === idOrSlug));
  // The app-wide list holds only the first page of listings; fetch anything else directly.
  const [fetched, setFetched] = useState({ key: null, property: null, done: false });

  const hasListed = Boolean(listed);
  useEffect(() => {
    if (hasListed || loading || !idOrSlug) return undefined;
    let cancelled = false;
    fetchAuctionById(idOrSlug).then((p) => {
      if (!cancelled) setFetched({ key: idOrSlug, property: p, done: true });
    });
    return () => {
      cancelled = true;
    };
  }, [hasListed, loading, idOrSlug]);

  const property = listed || (fetched.key === idOrSlug ? fetched.property : null);
  const fetchingDirect = !listed && !loading && !(fetched.key === idOrSlug && fetched.done);

  if (!property && (loading || fetchingDirect)) {
    return (
      <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 space-y-6 animate-pulse">
        <div className="h-5 w-40 rounded bg-muted" />
        <div className="h-80 w-full rounded-xl bg-muted" />
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          <div className="lg:col-span-2 space-y-4">
            <div className="h-8 w-3/4 rounded bg-muted" />
            <div className="h-4 w-1/2 rounded bg-muted" />
            <div className="h-40 w-full rounded-xl bg-muted" />
          </div>
          <div className="h-64 rounded-xl bg-muted" />
        </div>
      </div>
    );
  }

  if (!property && apiError && properties.length === 0) {
    return (
      <div className="mx-auto max-w-xl px-4 py-20 text-center space-y-3">
        <h1 className="font-serif text-2xl font-medium text-foreground">Unable to load listings</h1>
        <p className="text-sm text-muted-foreground">{apiError}</p>
        {onRetry && (
          <button
            type="button"
            className="inline-flex h-9 items-center justify-center rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground hover:bg-primary/90"
            onClick={onRetry}
          >
            Retry
          </button>
        )}
      </div>
    );
  }

  if (!property) {
    return (
      <div className="mx-auto max-w-xl px-4 py-20 text-center space-y-3">
        <h1 className="font-serif text-2xl font-medium text-foreground">Property Listing Not Found</h1>
        <p className="text-sm text-muted-foreground">
          This auction listing may have expired, been removed, or is awaiting review.
        </p>
        <button
          type="button"
          className="inline-flex h-9 items-center justify-center rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground hover:bg-primary/90"
          onClick={() => props.onNavigate('auctions')}
        >
          Browse Listings
        </button>
      </div>
    );
  }

  return <PropertyDetailsView property={property} allProperties={properties} {...props} />;
}

const PROFILE_STORAGE_KEY = 'skandx_user_profile';

function loadSavedProfile() {
  try {
    const raw = localStorage.getItem(PROFILE_STORAGE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export default function App() {
  const navigate = useNavigate();
  const location = useLocation();
  const activePage = getActivePageFromPath(location.pathname);

  const [dashTab, setDashTab] = useState('overview');
  const [adminActiveTab, setAdminActiveTab] = useState('dashboard');

  const [isSubdomainMode, setIsSubdomainMode] = useState(() => isSubdomainAdmin());
  const [viewMode, setViewMode] = useState(() =>
    isSubdomainAdmin() || location.pathname.startsWith('/admin') || window.location.hash === '#admin'
      ? 'admin'
      : 'customer'
  );

  const [adminSession, setAdminSession] = useState(() => {
    try {
      const saved = sessionStorage.getItem('skandx_admin_session');
      if (!saved) return null;
      const parsed = JSON.parse(saved);
      if (Boolean(parsed?.token)) {
        return parsed;
      }
      sessionStorage.removeItem('skandx_admin_session');
      return null;
    } catch {
      return null;
    }
  });

  const [properties, setProperties] = useState([]);
  // Listings outside the first page that a saved list, compare view or detail page needed.
  const [extraProperties, setExtraProperties] = useState([]);
  const requestedExtraIds = React.useRef(new Set());
  // The customer whose session is live: a saved-listings reply that lands after sign-out is dropped.
  const activeAuthUserId = React.useRef(null);
  // Bumped on every admin sign-out, so a late lead reply cannot put the last session's leads back on screen.
  const adminEpoch = React.useRef(0);
  const [adminProperties, setAdminProperties] = useState([]);
  const [apiSource, setApiSource] = useState('LOADING');
  const [apiError, setApiError] = useState(null);
  const [leads, setLeads] = useState([]);

  const [user, setUser] = useState(() => {
    const saved = loadSavedProfile();
    return saved ? { ...INITIAL_USER, ...saved } : INITIAL_USER;
  });
  const [wishlist, setWishlist] = useState(INITIAL_WISHLIST);
  const [notifications, setNotifications] = useState([]);

  const [filters, setFilters] = useState({
    location: '',
    cities: [],
    types: ['residential', 'commercial', 'land', 'industrial'],
    minBudget: 0,
    maxBudget: 100000000,
    banks: [],
    sort: 'ending',
  });

  useEffect(() => {
    const p = location.pathname;
    if (p === '/') {
      document.title = 'Skandaxis — Bank Auction Properties in India';
    } else if (p.startsWith('/auctions') || p === '/properties' || p === '/properties/') {
      document.title = 'Live Bank Auctions & SARFAESI Properties | Skandaxis';
    } else if (p.startsWith('/services')) {
      document.title = 'Legal Scrutiny, Valuation & Auction Services | Skandaxis';
    } else if (p.startsWith('/about')) {
      document.title = 'About Skandaxis — Transparent Bank Property Auctions';
    } else if (p.startsWith('/profile') || p.startsWith('/saved') || p.startsWith('/dashboard')) {
      document.title = 'Bidder Profile & Portal | Skandaxis';
    } else if (p.startsWith('/compare')) {
      document.title = 'Compare Auction Properties | Skandaxis';
    } else if (p.startsWith('/admin')) {
      document.title = 'Admin Verification Desk | Skandaxis';
    }
  }, [location.pathname]);

  const [authModalMode, setAuthModalMode] = useState(null);
  const [recoveryOpen, setRecoveryOpen] = useState(false);
  const [showCompleteProfile, setShowCompleteProfile] = useState(false);
  const [contactTarget, setContactTarget] = useState(null);
  const [contactInitialType, setContactInitialType] = useState('General Auction Guidance');
  const [shareTarget, setShareTarget] = useState(null);
  const [toasts, setToasts] = useState([]);

  const addToast = useCallback((title, message = '', type = 'info') => {
    const id = Date.now() + Math.random().toString(36).substring(2, 6);
    setToasts((prev) => [...prev.slice(-1), { id, title, message, type }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 2500);
  }, []);

  const dismissToast = (id) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  };

  const loadAuctions = useCallback(async () => {
    setApiSource('LOADING');
    setApiError(null);
    const res = await fetchLiveAuctions();
    if (res.error) {
      setApiSource('ERROR');
      setApiError(res.error);
      setProperties([]);
      return;
    }
    setProperties(res.properties || []);
    setApiSource(res.source);
  }, []);

  useEffect(() => {
    loadAuctions();
  }, [loadAuctions]);

  const knownProperties = useMemo(() => {
    const ids = new Set(properties.map((p) => String(p.id)));
    return [...properties, ...extraProperties.filter((p) => !ids.has(String(p.id)))];
  }, [properties, extraProperties]);

  // Load listings by id that are not on the first page (the API returns 20 per page by default).
  const ensurePropertiesLoaded = useCallback(
    async (ids) => {
      const known = new Set(knownProperties.map((p) => String(p.id)));
      const missing = Array.from(new Set((ids || []).map(String))).filter(
        (id) => id && !known.has(id) && !requestedExtraIds.current.has(id)
      );
      if (missing.length === 0) return;
      missing.forEach((id) => requestedExtraIds.current.add(id));
      const loaded = [];
      for (let i = 0; i < missing.length; i += 50) {
        const chunk = missing.slice(i, i + 50);
        const res = await fetchLiveAuctions({ ids: chunk.join(','), limit: 50 });
        if (!res.error) loaded.push(...(res.properties || []));
      }
      if (loaded.length === 0) return;
      setExtraProperties((prev) => {
        const have = new Set(prev.map((p) => String(p.id)));
        return [...prev, ...loaded.filter((p) => !have.has(String(p.id)))];
      });
    },
    [knownProperties]
  );

  // Sync Supabase customer session and saved_properties
  useEffect(() => {
    if (!supabase) return undefined;

    const hadOAuthCallback =
      window.location.hash.includes('access_token=') ||
      new URLSearchParams(window.location.search).has('code');

    const syncUser = async (sbUser, promptMissing = false) => {
      activeAuthUserId.current = sbUser?.id || null;
      const stored = loadSavedProfile() || {};
      if (!sbUser) {
        // Session ended (logout, expiry): drop the cached profile so the next person on this browser never sees it.
        try { localStorage.removeItem(PROFILE_STORAGE_KEY); } catch { /* ignore storage errors */ }
        setUser({ ...INITIAL_USER, isLoggedIn: false });
        setWishlist([]);
        return;
      }
      const saved = stored.id === sbUser.id ? stored : {};
      const meta = sbUser.user_metadata || {};
      const fullName = meta.name || meta.full_name || saved.name || sbUser.email || 'Skandaxis Buyer';
      const resolvedPhone = meta.phone || saved.phone || '';
      const resolvedCity = meta.city || saved.city || '';
      setUser({
        ...saved,
        id: sbUser.id,
        name: fullName,
        email: meta.email || sbUser.email || saved.email || '',
        avatarUrl: safeHttpUrl(meta.avatar_url || meta.picture) || saved.avatarUrl || '',
        phone: resolvedPhone,
        city: resolvedCity,
        preferredAssetType: meta.preferredAssetType || saved.preferredAssetType || '',
        preferredBudget: meta.preferredBudget || saved.preferredBudget || '',
        initials: fullName.split(' ').filter(Boolean).map((w) => w[0]).slice(0, 2).join('').toUpperCase(),
        isLoggedIn: true,
      });
      if (promptMissing && (!resolvedPhone || !resolvedCity)) {
        try {
          if (!sessionStorage.getItem('skandx_profile_prompted')) {
            sessionStorage.setItem('skandx_profile_prompted', '1');
            setShowCompleteProfile(true);
          }
        } catch {
          setShowCompleteProfile(true);
        }
      }
      const { data: savedRows } = await supabase
        .from('saved_properties')
        .select('property_id')
        .eq('user_id', sbUser.id);
      if (activeAuthUserId.current !== sbUser.id) return; // signed out, or another user took over, while this loaded
      if (Array.isArray(savedRows)) {
        setWishlist(savedRows.map((r) => r.property_id));
      }
    };

    supabase.auth.getSession().then(({ data }) => {
      syncUser(data?.session?.user || null, hadOAuthCallback);
      if (hadOAuthCallback && window.location.hash.includes('access_token=')) {
        window.history.replaceState(null, '', window.location.pathname + window.location.search);
      }
    });
    const { data: listener } = supabase.auth.onAuthStateChange((event, session) => {
      syncUser(session?.user || null, event === 'SIGNED_IN');
      // A reset link also signs the buyer in. Until they choose a new password, the old one still works.
      if (event === 'PASSWORD_RECOVERY') setRecoveryOpen(true);
    });
    return () => listener?.subscription?.unsubscribe();
  }, []);

  useEffect(() => {
    if (!adminSession?.token) return;
    // Replies that arrive after this session ends (sign-out, or a new login) are ignored.
    let active = true;
    // Start clean, so a late reply or a failed fetch can never leave the previous admin's data on screen.
    setLeads([]);
    setAdminProperties([]);
    // Only these roles may read customer leads; the server refuses the rest, so do not ask.
    const canReadLeads = !adminSession.role || ['SUPER_ADMIN', 'RELATIONSHIP_TEAM'].includes(adminSession.role);
    (canReadLeads ? fetchAdminLeadsApi() : Promise.resolve({ leads: [] }))
      .then((res) => {
        if (active && res && Array.isArray(res.leads)) setLeads(res.leads);
      })
      .catch((err) => {
        if (!active) return;
        setLeads([]);
        if (err?.status === 401) {
          adminEpoch.current += 1;
          sessionStorage.removeItem('skandx_admin_session');
          setAdminSession(null);
          setLeads([]);
          setAdminProperties([]);
        }
      });
    const refreshAdminQueue = () => {
      fetchAdminPropertiesApi()
        .then((items) => { if (active && Array.isArray(items)) setAdminProperties(items); })
        .catch(() => {});
    };
    refreshAdminQueue();
    window.addEventListener('focus', refreshAdminQueue);
    return () => {
      active = false;
      window.removeEventListener('focus', refreshAdminQueue);
    };
  }, [adminSession]);

  // Sync viewMode with /admin route and #admin hash so browser Back exits Admin Portal
  useEffect(() => {
    const isAdminRoute = location.pathname.startsWith('/admin') || location.hash === '#admin';
    setViewMode(isSubdomainMode || isAdminRoute ? 'admin' : 'customer');
  }, [location.pathname, location.hash, isSubdomainMode]);

  // Legacy hash URL redirect (#property/:id -> /properties/:id, #admin -> admin mode)
  useEffect(() => {
    const hash = window.location.hash.replace('#', '');
    if (hash.startsWith('property/')) {
      const id = hash.split('/')[1];
      if (id) navigate(`/properties/${encodeURIComponent(id)}`, { replace: true });
    } else if (hash === 'admin') {
      setViewMode('admin');
    } else if (['properties', 'auctions', 'services', 'about', 'dashboard'].includes(hash)) {
      navigate(PAGE_TO_PATH[hash] || '/', { replace: true });
    }
  }, [navigate]);

  const navigateTo = useCallback(
    (page, propId = null) => {
      if (page === 'property' && propId) {
        navigate(`/properties/${encodeURIComponent(propId)}`);
      } else {
        navigate(PAGE_TO_PATH[page] || '/');
      }
      scrollMainToTop(true);
    },
    [navigate]
  );

  const handleViewProperty = useCallback(
    (id) => {
      if (supabase && user?.isLoggedIn && user?.id) {
        supabase
          .from('recently_viewed')
          .upsert({ user_id: user.id, property_id: String(id), viewed_at: new Date().toISOString() }, { onConflict: 'user_id,property_id' })
          .then(() => {});
      }
      navigate(`/properties/${encodeURIComponent(id)}`);
      scrollMainToTop(true);
    },
    [navigate, user]
  );

  const handleOpenContact = (property, inquiryType = 'General Auction Guidance', signInReason = 'contact an auction advisor') => {
    if (!user?.isLoggedIn) {
      addToast('Sign In Required', `Please sign in to ${signInReason}.`, 'info');
      setAuthModalMode('login');
      return;
    }
    setContactTarget(property);
    setContactInitialType(inquiryType);
  };

  // The bank's sale notice is public, so it opens without sign-in, as it does in the app.
  const openSaleNotice = (property) => {
    const href = saleNoticeHref(property?.sourceUrl);
    if (!href) {
      addToast('Sale Notice', 'No bank notice is available for this property yet.', 'info');
      return;
    }
    window.open(href, '_blank', 'noopener,noreferrer');
  };

  const handleSubmitContact = async (leadData) => {
    const result = await submitLeadApi(leadData);
    const newLead = {
      ...leadData,
      id: result?.leadId || `lead-${Date.now()}`,
      leadCode: result?.leadCode || null,
      time: 'Just now',
      status: result?.leadStatus || 'REQUEST_RECEIVED',
    };
    setLeads((prev) => [newLead, ...prev]);
    addToast(
      'Request Received!',
      `Advisor request recorded for ${leadData.propertyTitle}.`,
      'success'
    );
    return result;
  };

  const handleAdminAuthError = (err) => {
    if (err?.status === 401) {
      adminEpoch.current += 1;
      sessionStorage.removeItem('skandx_admin_session');
      setAdminSession(null);
      setLeads([]);
      setAdminProperties([]);
      addToast('Session Expired', 'Please sign in again to continue.', 'error');
      return true;
    }
    return false;
  };

  const handleVerifyProperty = async (id, updatedFields = {}) => {
    const targetStatus = updatedFields.status || updatedFields.publication_status || 'PUBLISHED';
    const isVerified = targetStatus === 'PUBLISHED';
    const previousProperties = properties;
    const previousAdminProperties = adminProperties;

    const patchItem = (item) => ({
      ...item,
      ...updatedFields,
      reviewNotes: updatedFields.review_notes ?? updatedFields.reviewNotes ?? item.reviewNotes,
      verificationDimensions:
        updatedFields.verification_dimensions ?? updatedFields.verificationDimensions ?? item.verificationDimensions,
      verified: isVerified,
      status: targetStatus,
      verifiedDate: 'Just now',
    });

    setAdminProperties((prev) => prev.map((p) => (p.id === id ? patchItem(p) : p)));
    setProperties((prev) => {
      const exists = prev.some((p) => p.id === id);
      if (exists) {
        return isVerified ? prev.map((p) => (p.id === id ? patchItem(p) : p)) : prev.filter((p) => p.id !== id);
      }
      if (!isVerified) return prev;
      const source = previousAdminProperties.find((p) => p.id === id);
      return source ? [patchItem(source), ...prev] : prev;
    });

    try {
      await verifyPropertyApi(id, targetStatus, updatedFields);
      const toastTitle = isVerified
        ? 'Listing Verified & Published!'
        : targetStatus === 'PENDING_ADMIN_APPROVAL'
          ? 'Sent to Admin for Final Approval'
          : targetStatus === 'REJECTED' || targetStatus === 'HIDDEN'
            ? 'Listing Held / Rejected'
            : 'Property Updated Successfully';
      const toastDesc = targetStatus === 'PENDING_ADMIN_APPROVAL'
        ? 'Legal & detail check saved. Queued for Admin business approval.'
        : 'Asset details, verification notes, and media saved to database.';
      addToast(toastTitle, toastDesc, 'success');
      fetchAdminPropertiesApi(id).then((items) => {
        const saved = items.find((item) => item.id === String(id));
        if (saved) setAdminProperties((current) => current.map((item) => item.id === saved.id ? saved : item));
      }).catch(() => {});
      if (isVerified || previousProperties.some((property) => property.id === id)) {
        loadAuctions();
      }
    } catch (err) {
      setProperties(previousProperties);
      setAdminProperties(previousAdminProperties);
      if (!handleAdminAuthError(err)) {
        addToast(err?.status === 403 ? 'Permission Denied' : 'Update Failed', err.message || 'Could not update property.', 'error');
      }
    }
  };

  const handleDeleteProperty = async (id) => {
    const prevProps = properties;
    const prevAdminProps = adminProperties;
    setProperties((prev) => prev.filter((p) => p.id !== id));
    setAdminProperties((prev) => prev.filter((p) => p.id !== id));
    try {
      await deletePropertyApi(id);
      addToast('Listing Deleted', 'The property listing has been removed.', 'info');
    } catch (err) {
      setProperties(prevProps);
      setAdminProperties(prevAdminProps);
      if (!handleAdminAuthError(err)) {
        addToast('Delete Failed', err.message || 'Could not delete property.', 'error');
      }
    }
  };

  const handleTriggerScrape = async (selection = 'all') => {
    try {
      const res = await triggerScrapeApi(selection);
      addToast(
        'Scraper Pipeline Triggered',
        'The scraper job is queued. Follow its progress in the Admin Desk.',
        'info'
      );
      return res;
    } catch (err) {
      if (!handleAdminAuthError(err)) {
        addToast('Scraper Error', err.message || 'Could not trigger scraper.', 'error');
      }
      throw err;
    }
  };

  const handleUpdateLeadStatus = async (leadId, newStatus) => {
    const previousLeads = leads;
    const epoch = adminEpoch.current;
    setLeads((prev) => prev.map((l) => (l.id === leadId ? { ...l, status: newStatus } : l)));
    try {
      await updateLeadStatusApi(leadId, newStatus);
      addToast('Lead Status Updated', `Inquiry status changed to ${newStatus}.`, 'info');
    } catch (err) {
      if (epoch === adminEpoch.current) setLeads(previousLeads); // a sign-out in the meantime already cleared the leads
      if (!handleAdminAuthError(err)) {
        addToast('Lead Update Failed', err.message || 'Could not update lead status.', 'error');
      }
    }
  };

  const handleAdminLogout = () => {
    adminEpoch.current += 1;
    sessionStorage.removeItem('skandx_admin_session');
    setAdminSession(null);
    // Clear the last session's back-office data so the next login in this tab never sees it.
    setLeads([]);
    setAdminProperties([]);
    addToast('Admin Logged Out', 'Your back-office session has been safely closed.', 'info');
  };

  const handleGoogleSignIn = useCallback(async () => {
    if (!supabase) {
      setAuthModalMode('login');
      return;
    }
    const { error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: {
        redirectTo: `${window.location.origin}${window.location.pathname}`,
      },
    });
    if (error) {
      addToast('Sign In Failed', error.message || 'Could not start Google sign-in.', 'error');
    }
  }, [addToast]);

  const handleUpdateProfile = useCallback(async (updated) => {
    setUser((prev) => {
      const next = { ...prev, ...updated };
      try {
        localStorage.setItem(PROFILE_STORAGE_KEY, JSON.stringify({
          id: next.id,
          name: next.name,
          email: next.email,
          phone: next.phone,
          city: next.city,
          preferredAssetType: next.preferredAssetType,
          preferredBudget: next.preferredBudget,
          avatarUrl: next.avatarUrl,
        }));
      } catch {
        // ignore storage quota errors
      }
      return next;
    });
    if (supabase && user?.isLoggedIn) {
      try {
        await supabase.auth.updateUser({ data: updated });
      } catch {
        // ignore auth metadata sync failure when offline
      }
    }
    addToast('Profile Updated', 'Your bidder contact profile has been saved.', 'success');
  }, [user?.isLoggedIn, addToast]);

  // The account is gone on the server; forget it in this browser too.
  const clearCustomerSession = async () => {
    await supabase?.auth.signOut({ scope: 'local' }).catch(() => {});
    try {
      localStorage.removeItem(PROFILE_STORAGE_KEY);
    } catch {
      // ignore storage errors
    }
    setUser(INITIAL_USER);
    setWishlist([]);
  };

  const handleCustomerLogout = async () => {
    if (supabase) {
      try {
        await signOutOfThisBrowser(supabase.auth);
      } catch {
        addToast('Sign-out Failed', 'Your session is still active on this browser. Please try again.', 'error');
        return;
      }
    }
    try {
      localStorage.removeItem(PROFILE_STORAGE_KEY);
    } catch {
      // ignore storage errors
    }
    setUser(INITIAL_USER);
    setWishlist([]);
    addToast('Logged Out', 'You have been safely logged out.', 'info');
    navigateTo('home');
  };

  const handleToggleWishlist = async (id) => {
    const isSaved = wishlist.includes(id);
    const target = knownProperties.find((p) => p.id === id);
    const name = target ? target.title : 'Property';

    setWishlist((prev) => (isSaved ? prev.filter((item) => item !== id) : [...prev, id]));

    if (supabase && user?.isLoggedIn && user?.id) {
      const { error } = isSaved
        ? await supabase.from('saved_properties').delete().eq('user_id', user.id).eq('property_id', String(id))
        : await supabase.from('saved_properties').upsert({ user_id: user.id, property_id: String(id) }, { onConflict: 'user_id,property_id' });
      if (error) {
        setWishlist((prev) => (isSaved ? (prev.includes(id) ? prev : [...prev, id]) : prev.filter((item) => item !== id)));
        addToast('Watchlist Update Failed', error.message || 'Could not update your watchlist.', 'error');
        return;
      }
    }

    if (isSaved) {
      addToast('Removed from Watchlist', `${name} removed from your tracked auctions.`, 'info');
    } else {
      addToast('Added to Watchlist', `${name} added to your tracked auctions.`, 'success');
    }
  };

  const isSuperAdmin = !adminSession?.role || adminSession.role === 'SUPER_ADMIN';
  const pendingCount =
    adminProperties.length > 0
      ? adminProperties.filter((p) =>
          isSuperAdmin
            ? p.status === 'PENDING_ADMIN_APPROVAL'
            : p.status === 'PENDING_REVIEW' || p.status === 'NEEDS_MANUAL_REVIEW' || p.status === 'PENDING_STAFF_REVIEW' || !p.verified
        ).length
      : 0;
  const isAdminPortal =
    isSubdomainMode ||
    viewMode === 'admin' ||
    location.pathname.startsWith('/admin') ||
    location.hash === '#admin';
  const isLoadingListings = apiSource === 'LOADING';

  useEffect(() => {
    if (!isLoadingListings && wishlist.length > 0) ensurePropertiesLoaded(wishlist);
  }, [wishlist, isLoadingListings, ensurePropertiesLoaded]);
  const listingsError = apiSource === 'ERROR' && properties.length === 0 ? apiError : null;

  if (isAdminPortal && !adminSession) {
    return (
      <div className="app-root h-dvh overflow-y-auto" translate="no">
        <React.Suspense
          fallback={
            <div className="view-loading" style={{ minHeight: '60vh', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#94A3B8' }}>
              Loading Admin Desk...
            </div>
          }
        >
          <AdminLoginView
            onLoginSuccess={(tokenOrSession, maybeUser) => {
              const session =
                typeof tokenOrSession === 'string'
                  ? {
                      token: tokenOrSession,
                      name: maybeUser?.name || 'Administrator',
                      email: maybeUser?.email || '',
                      // The server always returns the role; never assume the highest one.
                      role: maybeUser?.role || 'VERIFICATION_OFFICER',
                      loginTime: Date.now(),
                    }
                  : tokenOrSession;
              sessionStorage.setItem('skandx_admin_session', JSON.stringify(session));
              setAdminSession(session);
              if (session.role === 'SUPER_ADMIN') {
                setAdminActiveTab('dashboard');
              } else {
                setAdminActiveTab('staff-candidates');
              }
              addToast('Authenticated', `Welcome back, ${session.name || 'User'}.`, 'success');
            }}
            onReturnToCustomer={() => {
              setViewMode('customer');
              setIsSubdomainMode(false);
              navigate('/');
            }}
          />
        </React.Suspense>
        <ToastContainer toasts={toasts} onDismiss={dismissToast} />
      </div>
    );
  }

  const useLockedViewport = isAdminPortal || activePage === 'dashboard';

  return (
    <div
      className={
        useLockedViewport
          ? 'app-root relative h-dvh overflow-hidden flex flex-col'
          : 'app-root relative min-h-dvh flex flex-col'
      }
    >
      <Header
        activePage={activePage}
        setActivePage={(page) => navigateTo(page)}
        user={user}
        onOpenAuth={(mode) => setAuthModalMode(mode)}
        onGoogleSignIn={handleGoogleSignIn}
        onOpenProfile={() => {
          setDashTab('overview');
          navigateTo('dashboard');
        }}
        onLogout={handleCustomerLogout}
        notifications={notifications}
        onMarkAllRead={() => {
          setNotifications((prev) => prev.map((n) => ({ ...n, unread: false })));
          addToast('Notifications Updated', 'All alerts marked as read.', 'info');
        }}
        viewMode={viewMode}
        onSetViewMode={(mode) => {
          setViewMode(mode);
          if (mode === 'admin' && !location.pathname.startsWith('/admin')) {
            navigate('/admin');
          } else if (mode === 'customer' && location.pathname.startsWith('/admin')) {
            navigate('/');
          }
        }}
        pendingCount={pendingCount}
        isAdminPortal={isAdminPortal}
        adminSession={adminSession}
        onAdminLogout={handleAdminLogout}
        showDevSwitcher={import.meta.env.DEV}
        adminActiveTab={adminActiveTab}
        onSetAdminTab={setAdminActiveTab}
      />

      <main
        id="main"
        className={
          useLockedViewport
            ? 'flex-1 min-h-0 overflow-y-auto overscroll-y-contain flex flex-col pt-12'
            : activePage === 'home'
              ? 'flex-1 flex flex-col'
              : 'flex-1 flex flex-col pt-12'
        }
      >
        <div className="flex-1" translate={isAdminPortal ? 'no' : undefined}>
        {isAdminPortal ? (
          <React.Suspense
            fallback={
              <div className="view-loading" style={{ minHeight: '60vh', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#94A3B8' }}>
                Loading Admin Desk...
              </div>
            }
          >
            <AdminView
              properties={adminProperties.length > 0 ? adminProperties : properties}
              leads={leads}
              onVerifyProperty={handleVerifyProperty}
              onDeleteProperty={handleDeleteProperty}
              onTriggerScrape={handleTriggerScrape}
              onCandidateConfirmed={async (propertyId) => {
                if (!propertyId) throw new Error('The saved draft ID was missing.');
                const items = await fetchAdminPropertiesApi(propertyId);
                const property = items.find(({ id }) => id === String(propertyId));
                if (!property) throw new Error('The saved draft is not available yet.');
                setAdminProperties((current) => [property, ...current.filter(({ id }) => id !== property.id)]);
              }}
              onViewProperty={(id) => {
                setViewMode('customer');
                setIsSubdomainMode(false);
                handleViewProperty(id);
              }}
              onUpdateLeadStatus={handleUpdateLeadStatus}
              adminSession={adminSession}
              onAdminLogout={handleAdminLogout}
              onSwitchToCustomer={() => {
                setViewMode('customer');
                setIsSubdomainMode(false);
                navigate('/');
              }}
              activeTab={adminActiveTab}
              setActiveTab={setAdminActiveTab}
            />
          </React.Suspense>
        ) : (
          <React.Suspense
            fallback={
              <div className="view-loading" style={{ minHeight: '60vh', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#94A3B8' }}>
                Loading...
              </div>
            }
          >
            <Routes>
            <Route
              path="/"
              element={
                <HomeView
                  properties={properties}
                  user={user}
                  loading={isLoadingListings}
                  apiError={listingsError}
                  onRetry={loadAuctions}
                  onNavigate={navigateTo}
                  onViewProperty={handleViewProperty}
                />
              }
            />
            <Route
              path="/auctions"
              element={
                <PropertiesView
                  onViewProperty={handleViewProperty}
                  onContact={handleOpenContact}
                  wishlist={wishlist}
                  onToggleWishlist={handleToggleWishlist}
                  onOpenShare={(p) => setShareTarget(p)}
                  filters={filters}
                  setFilters={setFilters}
                />
              }
            />
            <Route
              path="/properties"
              element={
                <PropertiesView
                  onViewProperty={handleViewProperty}
                  onContact={handleOpenContact}
                  wishlist={wishlist}
                  onToggleWishlist={handleToggleWishlist}
                  onOpenShare={(p) => setShareTarget(p)}
                  filters={filters}
                  setFilters={setFilters}
                />
              }
            />
            <Route
              path="/properties/:idOrSlug"
              element={
                <PropertyDetailRoute
                  properties={knownProperties}
                  loading={isLoadingListings}
                  apiError={listingsError}
                  onRetry={loadAuctions}
                  onNavigate={navigateTo}
                  onViewProperty={handleViewProperty}
                  onContact={handleOpenContact}
                  wishlist={wishlist}
                  onToggleWishlist={handleToggleWishlist}
                  onOpenShare={(p) => setShareTarget(p)}
                  onOpenSiteVisit={(p) => handleOpenContact(p, 'Physical Property Inspection', 'schedule a site visit')}
                  onDownloadBrochure={openSaleNotice}
                />
              }
            />
            <Route
              path="/compare"
              element={
                <CompareView
                  properties={knownProperties}
                  onEnsureProperties={ensurePropertiesLoaded}
                  onNavigate={navigateTo}
                  onViewProperty={handleViewProperty}
                  onContact={handleOpenContact}
                />
              }
            />
            <Route
              path="/services"
              element={<ServicesView onOpenAuth={(mode) => setAuthModalMode(mode)} onNavigate={navigateTo} />}
            />
            <Route path="/about" element={<AboutView onNavigate={navigateTo} />} />
            <Route path="/privacy" element={<PrivacyView />} />
            <Route
              path="/delete-account"
              element={
                <DeleteAccountView
                  user={user}
                  onSignIn={() => setAuthModalMode('login')}
                  onDeleted={clearCustomerSession}
                />
              }
            />
            <Route
              path="/profile"
              element={
                <DashboardView
                  user={user}
                  wishlist={wishlist}
                  properties={knownProperties}
                  onNavigate={navigateTo}
                  onViewProperty={handleViewProperty}
                  onContact={handleOpenContact}
                  onToggleWishlist={handleToggleWishlist}
                  onOpenShare={(p) => setShareTarget(p)}
                  onMarkAllNotificationsRead={() => {
                    setNotifications((prev) => prev.map((n) => ({ ...n, unread: false })));
                    addToast('Notifications Updated', 'All alerts marked as read.', 'info');
                  }}
                  onUpdateProfile={handleUpdateProfile}
                  onUploadKyc={() => {
                    addToast('KYC Document Submitted', 'Bank verification proof submitted for compliance approval.', 'success');
                  }}
                  onLogout={handleCustomerLogout}
                  activeTab={dashTab}
                  setActiveTab={setDashTab}
                />
              }
            />
            <Route path="/saved" element={<Navigate to="/profile" replace />} />
            <Route path="/dashboard" element={<Navigate to="/profile" replace />} />
            <Route
              path="*"
              element={
                <div className="mx-auto max-w-xl px-4 py-20 text-center space-y-3">
                  <h1 className="font-serif text-2xl font-medium text-foreground">404 — Page Not Found</h1>
                  <p className="text-sm text-muted-foreground">
                    The requested auction page does not exist.
                  </p>
                  <button
                    type="button"
                    className="inline-flex h-9 items-center justify-center rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground hover:bg-primary/90"
                    onClick={() => navigateTo('home')}
                  >
                    Return Home
                  </button>
                </div>
              }
            />
          </Routes>
          </React.Suspense>
        )}
        </div>
        {!isAdminPortal && activePage !== 'dashboard' && (
          <Footer setActivePage={navigateTo} />
        )}
        {/* The property page's mobile sticky action bar (PropertyDetailsView) covers the
            last ~64px of whatever is scrolled to the bottom of the viewport. Reserve that
            much space below the footer so its last row, including the Privacy policy link,
            can scroll clear of the bar instead of sitting underneath it. */}
        {!isAdminPortal && activePage === 'properties' && (
          <div className="h-16 lg:hidden" aria-hidden="true" />
        )}
      </main>

      {!isAdminPortal && (
        <div className="fixed bottom-5 right-5 z-40 flex flex-col items-end gap-2.5">
          {apiError && (
            <button
              type="button"
              onClick={loadAuctions}
              title={apiError}
              className="inline-flex items-center gap-2 rounded-full border border-amber-200 bg-amber-50/95 px-3.5 py-2 text-xs font-medium text-amber-900 backdrop-blur-sm transition-colors hover:bg-amber-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <span className="material-icons-outlined size-3.5 animate-spin text-amber-700" aria-hidden="true">autorenew</span>
              <span>{COMMON_CONTENT.floating.connectingBackend}</span>
            </button>
          )}
          <button
            type="button"
            onClick={() =>
              handleOpenContact(
                {
                  id: 'general-advisory',
                  title: COMMON_CONTENT.brand.advisoryTitle,
                  bank: COMMON_CONTENT.brand.advisoryBank,
                  locality: COMMON_CONTENT.brand.advisoryLocation,
                },
                'General Auction Guidance'
              )
            }
            aria-label={COMMON_CONTENT.floating.contactAriaLabel}
            className={`${
              // Buyer portal already has call/WhatsApp in its advisory card.
              activePage === 'dashboard'
                ? 'hidden'
                : activePage === 'properties'
                  ? 'hidden lg:inline-flex'
                  : 'inline-flex'
            } items-center gap-2 rounded-full bg-brand-amber px-4 py-2.5 text-sm font-semibold text-brand-amber-on-solid shadow-[0_8px_24px_rgba(240,200,17,0.45)] transition-[filter,box-shadow,transform] hover:brightness-95 hover:shadow-[0_10px_28px_rgba(240,200,17,0.55)] active:scale-[0.98] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2`}
          >
            <span className="material-icons-outlined size-4" aria-hidden="true">call</span>
            <span>{COMMON_CONTENT.floating.contactLabel}</span>
          </button>
        </div>
      )}

      <ContactModal
        isOpen={Boolean(contactTarget)}
        onClose={() => setContactTarget(null)}
        property={contactTarget}
        currentUser={user}
        initialInquiryType={contactInitialType}
        onSubmitContact={handleSubmitContact}
      />

      {recoveryOpen && <PasswordRecoveryModal onClose={() => setRecoveryOpen(false)} />}

      <AuthModal
        isOpen={Boolean(authModalMode)}
        initialMode={authModalMode || 'login'}
        onClose={() => setAuthModalMode(null)}
        onLogin={(loggedInUser) => {
          setUser((prev) => ({ ...prev, ...loggedInUser, isLoggedIn: true }));
          if (!loggedInUser?.phone || !loggedInUser?.city) {
            setShowCompleteProfile(true);
          }
          addToast('Welcome Back!', `Logged in as ${loggedInUser.name}.`, 'success');
        }}
      />

      <CompleteProfileModal
        isOpen={showCompleteProfile}
        user={user}
        onSave={handleUpdateProfile}
        onClose={() => setShowCompleteProfile(false)}
      />

      <ShareModal
        isOpen={Boolean(shareTarget)}
        onClose={() => setShareTarget(null)}
        property={shareTarget}
        onCopyLink={() => addToast('Link Copied', 'Property auction URL copied to clipboard.', 'success')}
      />

      <ToastContainer toasts={toasts} onDismiss={dismissToast} />

      <svg width="0" height="0" aria-hidden="true" className="pointer-events-none absolute">
        <filter id="liquid-glass-filter" x="0" y="0" width="100%" height="100%" colorInterpolationFilters="sRGB">
          <feTurbulence type="fractalNoise" baseFrequency="0.012 0.018" numOctaves="2" seed="4" result="noise" />
          <feGaussianBlur stdDeviation="3" result="softNoise" />
          <feDisplacementMap in="SourceGraphic" in2="softNoise" scale="18" xChannelSelector="R" yChannelSelector="G" />
        </filter>
      </svg>
    </div>
  );
}
