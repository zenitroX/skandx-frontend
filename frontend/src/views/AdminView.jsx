import React, { useState, useRef, useEffect, useMemo } from 'react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  formatPriceShort,
  formatLocation,
  safeHttpUrl,
  getYoutubeEmbedUrl,
} from '../data/propertiesData';
import {
  API_BASE,
  fetchAdminPdfBlobApi,
  fetchScrapeRunsStatusApi,
  fetchScrapeScheduleApi,
  fetchScrapeTemplatesApi,
  getAdminAuthHeader,
  updateScrapeScheduleApi,
  fetchAdminUsersApi,
} from '../data/api';
import LeadsTab from './admin/LeadsTab';
import StaffWorkspace from './StaffWorkspace';
import StaffGeminiSettings from './StaffGeminiSettings';
import CrawlerTab from './admin/CrawlerTab';
import TeamTab from './admin/TeamTab';

function formatScrapedAt(prop) {
  const raw = prop?.createdAt || prop?.created_at || prop?.lastSourceConfirmedAt;
  if (!raw) {
    return prop?.verifiedDate && prop.verifiedDate !== 'Not yet confirmed' ? prop.verifiedDate : '—';
  }
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) return String(raw);
  return d.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

const LEAD_STATUSES = ['REQUEST_RECEIVED', 'CONTACTED', 'IN_PROGRESS', 'CLOSED'];

const LEAD_STATUS_STYLE = {
  REQUEST_RECEIVED: 'border-info-border bg-info-soft text-info-foreground',
  CONTACTED: 'border-indigo-border bg-indigo-soft text-indigo-foreground',
  IN_PROGRESS: 'border-pending-border bg-pending-soft text-pending-foreground',
  CLOSED: 'border-neutral-border bg-neutral-soft text-neutral-foreground',
};

const PROPERTY_STATUS_VARIANT = {
  PUBLISHED: 'verified',
  PENDING_REVIEW: 'pending',
  NEEDS_MANUAL_REVIEW: 'pending',
  PENDING_STAFF_REVIEW: 'pending',
  needs_review: 'pending',
  PENDING_ADMIN_APPROVAL: 'info',
  ARCHIVED: 'neutral',
  HIDDEN: 'neutral',
  REJECTED: 'danger',
};

const PROPERTY_STATUS_BADGE = {
  PUBLISHED: 'border-verified-border bg-verified-soft text-verified-foreground',
  PENDING_REVIEW: 'border-pending-border bg-pending-soft text-pending-foreground',
  NEEDS_MANUAL_REVIEW: 'border-pending-border bg-pending-soft text-pending-foreground',
  PENDING_STAFF_REVIEW: 'border-pending-border bg-pending-soft text-pending-foreground',
  needs_review: 'border-pending-border bg-pending-soft text-pending-foreground',
  PENDING_ADMIN_APPROVAL: 'border-info-border bg-info-soft text-info-foreground',
  ARCHIVED: 'border-neutral-border bg-neutral-soft text-neutral-foreground',
  HIDDEN: 'border-neutral-border bg-neutral-soft text-neutral-foreground',
  REJECTED: 'border-destructive-border bg-destructive-soft text-destructive-soft-foreground',
};

const SCRAPE_RUN_STATUS_BADGE = {
  completed: 'border-verified-border bg-verified-soft text-verified-foreground',
  running: 'border-info-border bg-info-soft text-info-foreground',
  queued: 'border-info-border bg-info-soft text-info-foreground',
  blocked: 'border-pending-border bg-pending-soft text-pending-foreground',
  login_required: 'border-pending-border bg-pending-soft text-pending-foreground',
  failed: 'border-destructive-border bg-destructive-soft text-destructive-soft-foreground',
};

export default function AdminView({
  properties = [],
  leads = [],
  onVerifyProperty,
  onDeleteProperty,
  onTriggerScrape,
  onCandidateConfirmed,
  onViewProperty,
  onUpdateLeadStatus,
  adminSession,
  onAdminLogout,
  onSwitchToCustomer,
  activeTab: controlledTab,
  setActiveTab: controlledSetTab,
}) {
  const userRole = adminSession?.role || 'SUPER_ADMIN';
  const isSuperAdmin = userRole === 'SUPER_ADMIN';
  const canReviewCandidates = ['ACQUISITION_TEAM', 'VERIFICATION_OFFICER', 'LEGAL_REVIEWER'].includes(userRole);

  const [internalTab, setInternalTab] = useState(isSuperAdmin ? 'dashboard' : 'verification');
  const activeTab = controlledTab !== undefined ? controlledTab : internalTab;
  const setActiveTab = controlledSetTab || setInternalTab;

  useEffect(() => {
    if (!isSuperAdmin && !['verification', 'staff-candidates', 'leads', 'profile'].includes(activeTab)) {
      setActiveTab('staff-candidates');
    }
  }, [isSuperAdmin, activeTab, setActiveTab]);

  const [editingProperty, setEditingProperty] = useState(null);
  const [previewTab, setPreviewTab] = useState('photos');
  const [previewImgIdx, setPreviewImgIdx] = useState(0);
  const [confirmVerifyTarget, setConfirmVerifyTarget] = useState(null);
  const [confirmStaffTarget, setConfirmStaffTarget] = useState(null);
  const [staffCheckOk, setStaffCheckOk] = useState(true);
  const [staffNotes, setStaffNotes] = useState('');
  const [confirmDeleteTarget, setConfirmDeleteTarget] = useState(null);
  const [queueFilter, setQueueFilter] = useState(isSuperAdmin ? 'admin_approval' : 'staff_pending');
  const [teamUsers, setTeamUsers] = useState([]);
  const [loadingTeam, setLoadingTeam] = useState(false);
  const [teamError, setTeamError] = useState('');
  const [newMember, setNewMember] = useState({ full_name: '', email: '', role: 'VERIFICATION_OFFICER', phone: '' });
  const [creatingMember, setCreatingMember] = useState(false);
  const [editPdfPreview, setEditPdfPreview] = useState({
    url: null,
    blobUrl: null,
    isLoading: false,
    error: null,
  });
  const [searchQuery, setSearchQuery] = useState('');
  const [filterOpen, setFilterOpen] = useState(false);
  const [adminFilters, setAdminFilters] = useState({
    bank: 'ALL',
    type: 'ALL',
    district: 'ALL',
    budget: 'ALL',
    sort: 'default',
  });
  const [leadStatusFilter, setLeadStatusFilter] = useState('ALL');
  const [pdfModalData, setPdfModalData] = useState(null);
  const [isScrapingRunning, setIsScrapingRunning] = useState(false);
  const [scrapeRuns, setScrapeRuns] = useState([]);
  const [loadingRuns, setLoadingRuns] = useState(false);
  const [liveBackendLogs, setLiveBackendLogs] = useState([]);
  const [localCrawlerActive, setLocalCrawlerActive] = useState(false);
  const [scrapeSchedule, setScrapeSchedule] = useState({
    enabled: true,
    interval_hours: 8,
    portal: 'all',
    template_id: null,
  });
  const [templateCatalog, setTemplateCatalog] = useState(null);
  const [templateError, setTemplateError] = useState('');
  const [manualTemplate, setManualTemplate] = useState('');
  const [isSavingSchedule, setIsSavingSchedule] = useState(false);
  const [scrapeLogs, setScrapeLogs] = useState([
    'Ready to start a scraper run.',
  ]);
  const logEndRef = useRef(null);

  const loadScrapeRuns = async () => {
    setLoadingRuns(true);
    try {
      const { runs, logs, localCrawlerRunning } = await fetchScrapeRunsStatusApi(10);
      setScrapeRuns(runs);
      setLiveBackendLogs(logs);
      setLocalCrawlerActive(localCrawlerRunning);
    } catch (err) {
      setScrapeLogs((prev) => [
        ...prev,
        `[${new Date().toLocaleTimeString()}] Failed to load scrape runs: ${err instanceof Error ? err.message : 'Unknown error'}`,
      ]);
    } finally {
      setLoadingRuns(false);
    }
  };

  const loadScrapeTemplates = async () => {
    setTemplateError('');
    setTemplateCatalog(null);
    try {
      const catalog = await fetchScrapeTemplatesApi();
      setTemplateCatalog(catalog);
      setManualTemplate((current) => catalog.templates.some((item) => String(item.id) === current) ? current : '');
    } catch (error) {
      setTemplateError(error.message || 'Could not load scraper templates.');
    }
  };
  const directScraper = templateCatalog?.enabled === true;

  const loadScrapeSchedule = async () => {
    try {
      const sched = await fetchScrapeScheduleApi();
      if (sched) {
        setScrapeSchedule({
          enabled: Boolean(sched.enabled),
          interval_hours: Number(sched.interval_hours || 8),
          portal: sched.portal || 'all',
          template_id: sched.zenscrape_template_id ?? null,
        });
      }
    } catch {
      // Ignore offline/unconfigured schedule fetch
    }
  };

  const handleSaveSchedule = async () => {
    setIsSavingSchedule(true);
    try {
      const saved = await updateScrapeScheduleApi({
        ...scrapeSchedule,
        updated_by: adminSession?.email || 'admin',
      });
      if (saved) {
        setScrapeSchedule({
          enabled: Boolean(saved.enabled),
          interval_hours: Number(saved.interval_hours || 8),
          portal: saved.portal || 'all',
          template_id: saved.zenscrape_template_id ?? null,
        });
      }
      setScrapeLogs((prev) => [
        ...prev,
        `[${new Date().toLocaleTimeString()}] Schedule updated: ${scrapeSchedule.enabled ? `Every ${scrapeSchedule.interval_hours}h (${scrapeSchedule.portal})` : 'Paused'}.`,
      ]);
    } catch (err) {
      setScrapeLogs((prev) => [
        ...prev,
        `[${new Date().toLocaleTimeString()}] Schedule save error: ${err instanceof Error ? err.message : 'Failed'}`,
      ]);
    } finally {
      setIsSavingSchedule(false);
    }
  };

  useEffect(() => {
    logEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [scrapeLogs, liveBackendLogs]);

  useEffect(() => {
    setQueueFilter(isSuperAdmin ? 'admin_approval' : 'staff_pending');
  }, [isSuperAdmin]);

  const loadTeamUsers = async () => {
    if (!isSuperAdmin) return;
    setLoadingTeam(true);
    setTeamError('');
    try {
      const res = await fetchAdminUsersApi();
      setTeamUsers(Array.isArray(res?.users) ? res.users : []);
    } catch (err) {
      setTeamError(err instanceof Error ? err.message : 'Failed to load team accounts');
    } finally {
      setLoadingTeam(false);
    }
  };

  useEffect(() => {
    if (activeTab === 'scrapers' && isSuperAdmin) {
      loadScrapeRuns();
      loadScrapeSchedule();
      loadScrapeTemplates();
    }
    if (activeTab === 'team' && isSuperAdmin) {
      loadTeamUsers();
    }
  }, [activeTab, isSuperAdmin]);

  // Auto-poll every 2.5s while on the Crawler tab and a run is active/queued
  const hasActiveRun = localCrawlerActive || scrapeRuns.some((r) => r.status === 'running' || r.status === 'queued');
  useEffect(() => {
    if (activeTab !== 'scrapers' || !hasActiveRun) return undefined;
    const timer = setInterval(() => {
      loadScrapeRuns();
    }, 2500);
    return () => clearInterval(timer);
  }, [activeTab, hasActiveRun]);

  const isStaffQueueStatus = (s) =>
    ['PENDING_REVIEW', 'NEEDS_MANUAL_REVIEW', 'PENDING_STAFF_REVIEW', 'needs_review'].includes(s);

  const pendingProperties = useMemo(
    () => properties.filter((p) => p.status !== 'PUBLISHED' || !p.verified),
    [properties]
  );
  const staffPendingProperties = useMemo(
    () => pendingProperties.filter((p) => isStaffQueueStatus(p.status || 'PENDING_REVIEW')),
    [pendingProperties]
  );
  const adminApprovalProperties = useMemo(
    () => pendingProperties.filter((p) => p.status === 'PENDING_ADMIN_APPROVAL'),
    [pendingProperties]
  );
  const heldRejectedProperties = useMemo(
    () => pendingProperties.filter((p) => ['REJECTED', 'HIDDEN', 'ARCHIVED'].includes(p.status)),
    [pendingProperties]
  );
  const publishedProperties = useMemo(
    () => properties.filter((p) => p.status === 'PUBLISHED' && p.verified),
    [properties]
  );

  const bankOptions = useMemo(() => {
    const set = new Set();
    properties.forEach((p) => { if (p.bank) set.add(p.bank); });
    return Array.from(set).sort();
  }, [properties]);

  const districtOptions = useMemo(() => {
    const set = new Set();
    properties.forEach((p) => {
      const d = p.district || (p.locality ? String(p.locality).split(',')[0].trim() : '');
      if (d && d.toLowerCase() !== 'tamil nadu') set.add(d);
    });
    return Array.from(set).sort();
  }, [properties]);

  const activeFilterCount =
    (adminFilters.bank !== 'ALL' ? 1 : 0) +
    (adminFilters.type !== 'ALL' ? 1 : 0) +
    (adminFilters.district !== 'ALL' ? 1 : 0) +
    (adminFilters.budget !== 'ALL' ? 1 : 0) +
    (adminFilters.sort !== 'default' ? 1 : 0);

  const filterByQuery = (list) => {
    const q = searchQuery.trim().toLowerCase();
    const filtered = list.filter((p) => {
      if (q && !`${p.title || ''} ${p.locality || ''} ${p.bank || ''}`.toLowerCase().includes(q)) {
        return false;
      }
      if (adminFilters.bank !== 'ALL' && p.bank !== adminFilters.bank) return false;
      if (adminFilters.type !== 'ALL' && (p.type || '').toLowerCase() !== adminFilters.type) return false;
      if (adminFilters.district !== 'ALL') {
        const d = (p.district || p.locality || '').toLowerCase();
        if (!d.includes(adminFilters.district.toLowerCase())) return false;
      }
      if (adminFilters.budget !== 'ALL') {
        const rawRes = Number(p.reserve);
        const res = Number.isFinite(rawRes) ? rawRes : 0;
        if (adminFilters.budget === 'under25' && res >= 2500000) return false;
        if (adminFilters.budget === '25to75' && (res < 2500000 || res > 7500000)) return false;
        if (adminFilters.budget === '75to2cr' && (res <= 7500000 || res > 20000000)) return false;
        if (adminFilters.budget === 'above2cr' && res <= 20000000) return false;
      }
      return true;
    });

    const safeReserve = (p) => {
      const n = Number(p.reserve);
      return Number.isFinite(n) ? n : 0;
    };
    if (adminFilters.sort === 'price-asc') {
      return [...filtered].sort((a, b) => safeReserve(a) - safeReserve(b));
    }
    if (adminFilters.sort === 'price-desc') {
      return [...filtered].sort((a, b) => safeReserve(b) - safeReserve(a));
    }
    if (adminFilters.sort === 'scraped-desc') {
      return [...filtered].sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0));
    }
    return filtered;
  };

  const activeQueueList = useMemo(() => {
    if (queueFilter === 'admin_approval') return adminApprovalProperties;
    if (queueFilter === 'staff_pending') return staffPendingProperties;
    if (queueFilter === 'held') return heldRejectedProperties;
    return pendingProperties;
  }, [queueFilter, adminApprovalProperties, staffPendingProperties, heldRejectedProperties, pendingProperties]);

  const filteredPending = useMemo(
    () => filterByQuery(activeQueueList),
    [activeQueueList, searchQuery, adminFilters]
  );
  const filteredPublished = useMemo(
    () => filterByQuery(publishedProperties),
    [publishedProperties, searchQuery, adminFilters]
  );

  const filteredLeads = useMemo(
    () =>
      leadStatusFilter === 'ALL'
        ? leads
        : leads.filter((l) => (l.status || 'REQUEST_RECEIVED') === leadStatusFilter),
    [leads, leadStatusFilter]
  );

  const getRawPdfUrl = (prop) =>
    safeHttpUrl(
      prop?.source_pdf_url || prop?.sourcePdfUrl || prop?.source_url || prop?.sourceUrl || ''
    );

  const editPdfRawUrl = editingProperty ? getRawPdfUrl(editingProperty) : null;

  useEffect(() => {
    if (previewTab !== 'pdf' || !editPdfRawUrl) {
      setEditPdfPreview((prev) => {
        if (prev.blobUrl) URL.revokeObjectURL(prev.blobUrl);
        return { url: null, blobUrl: null, isLoading: false, error: null };
      });
      return;
    }

    let cancelled = false;
    let createdBlobUrl = null;
    setEditPdfPreview((prev) => {
      if (prev.blobUrl) URL.revokeObjectURL(prev.blobUrl);
      return { url: editPdfRawUrl, blobUrl: null, isLoading: true, error: null };
    });

    const proxyUrl = `${API_BASE}/api/admin/pdf-proxy?url=${encodeURIComponent(editPdfRawUrl)}`;
    fetch(proxyUrl, { headers: { ...getAdminAuthHeader() } })
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.blob();
      })
      .then((blob) => {
        if (cancelled) return;
        createdBlobUrl = URL.createObjectURL(blob);
        setEditPdfPreview({
          url: editPdfRawUrl,
          blobUrl: createdBlobUrl,
          isLoading: false,
          error: null,
        });
      })
      .catch((err) => {
        if (cancelled) return;
        setEditPdfPreview({
          url: editPdfRawUrl,
          blobUrl: null,
          isLoading: false,
          error: err instanceof Error ? err.message : 'Unable to stream PDF notice',
        });
      });

    return () => {
      cancelled = true;
      if (createdBlobUrl) URL.revokeObjectURL(createdBlobUrl);
    };
  }, [previewTab, editPdfRawUrl]);

  const handleOpenPdfViewer = async (prop) => {
    const rawUrl = getRawPdfUrl(prop);
    if (!rawUrl) return;
    setPdfModalData({ property: prop, blobUrl: null, isLoading: true, error: null });

    try {
      const blob = await fetchAdminPdfBlobApi(rawUrl);
      const blobUrl = URL.createObjectURL(blob);
      setPdfModalData((prev) => {
        if (!prev) {
          URL.revokeObjectURL(blobUrl);
          return null;
        }
        return { ...prev, blobUrl, isLoading: false };
      });
    } catch (err) {
      setPdfModalData((prev) =>
        prev
          ? {
              ...prev,
              blobUrl: null,
              isLoading: false,
              error: err instanceof Error ? err.message : 'Unable to stream PDF notice',
            }
          : null
      );
    }
  };

  useEffect(() => {
    const url = pdfModalData?.blobUrl;
    return () => {
      if (url) URL.revokeObjectURL(url);
    };
  }, [pdfModalData?.blobUrl]);

  const handleClosePdfViewer = () => {
    setPdfModalData(null);
  };

  const buildPublishedDimensions = (prop, markLegal = false) => ({
    ...(prop?.verificationDimensions || {}),
    source_checked: { status: 'COMPLETED' },
    auction_details_checked: { status: 'COMPLETED' },
    ...(markLegal
      ? {
          legal_title_checked: {
            status: 'COMPLETED',
            reviewed_by: adminSession?.email || 'staff@skandx.com',
            reviewed_at: new Date().toISOString(),
          },
        }
      : {}),
  });

  const handleSaveEdit = (e) => {
    e.preventDefault();
    if (!editingProperty) return;
    const parsedImages =
      typeof editingProperty.imagesText === 'string'
        ? editingProperty.imagesText
            .split(/[\n,]+/)
            .map((s) => safeHttpUrl(s))
            .filter(Boolean)
        : Array.isArray(editingProperty.images)
          ? editingProperty.images.map((s) => safeHttpUrl(s)).filter(Boolean)
          : editingProperty.images;

    const parsedDocs =
      typeof editingProperty.docsText === 'string'
        ? editingProperty.docsText
            .split(/[\n,]+/)
            .map((s) => s.trim())
            .filter(Boolean)
        : editingProperty.docs;

    let nextStatus = editingProperty.status || (isSuperAdmin ? 'PUBLISHED' : 'PENDING_ADMIN_APPROVAL');
    if (!isSuperAdmin && nextStatus === 'PUBLISHED') {
      nextStatus = 'PENDING_ADMIN_APPROVAL';
    }
    const markLegalOk = Boolean(editingProperty.legalCheckOk);
    const dims =
      nextStatus === 'PUBLISHED' || nextStatus === 'PENDING_ADMIN_APPROVAL' || markLegalOk
        ? buildPublishedDimensions(editingProperty, markLegalOk || nextStatus === 'PENDING_ADMIN_APPROVAL')
        : editingProperty.verificationDimensions;

    onVerifyProperty?.(editingProperty.id, {
      title: editingProperty.title,
      type: editingProperty.type || 'residential',
      possessionType: editingProperty.possessionType || 'Physical',
      status: nextStatus,
      bank: editingProperty.bank,
      branch: editingProperty.branch,
      assetCode: editingProperty.assetCode,
      officer: editingProperty.officer,
      contact: editingProperty.contact,
      locality: editingProperty.locality,
      district: editingProperty.district,
      pincode: editingProperty.pincode,
      address: editingProperty.address,
      reserve: editingProperty.reserve !== '' && editingProperty.reserve != null && Number.isFinite(Number(editingProperty.reserve)) ? Number(editingProperty.reserve) : undefined,
      emd: editingProperty.emd !== '' && editingProperty.emd != null ? Number(editingProperty.emd) : undefined,
      increment: editingProperty.increment !== '' && editingProperty.increment != null ? Number(editingProperty.increment) : undefined,
      area: editingProperty.area !== '' && editingProperty.area != null ? Number(editingProperty.area) : undefined,
      builtUpArea: editingProperty.builtUpArea || undefined,
      beds: editingProperty.beds !== '' && editingProperty.beds != null ? Number(editingProperty.beds) : undefined,
      baths: editingProperty.baths !== '' && editingProperty.baths != null ? Number(editingProperty.baths) : undefined,
      auctionDateIso: editingProperty.auctionDateIso || undefined,
      emdLastDate: editingProperty.emdLastDate || undefined,
      images: parsedImages,
      docs: parsedDocs,
      videoUrl: editingProperty.videoUrl || '',
      sourceUrl: editingProperty.sourceUrl || '',
      biddingPortalUrl: editingProperty.biddingPortalUrl || '',
      desc: editingProperty.desc || '',
      review_notes: editingProperty.reviewNotes || '',
      ...(dims ? { verification_dimensions: dims } : {}),
    });
    setEditingProperty(null);
    if (nextStatus === 'PUBLISHED' && activeTab === 'verification' && isSuperAdmin) {
      setActiveTab('published');
    }
  };

  const handleTriggerScrapeClick = async () => {
    setIsScrapingRunning(true);
    setScrapeLogs((prev) => [
      ...prev,
      `[${new Date().toLocaleTimeString()}] Queueing scraper job...`,
    ]);
    try {
      const res = await onTriggerScrape?.(directScraper ? Number(manualTemplate) : scrapeSchedule.portal);
      setScrapeLogs((prev) => [
        ...prev,
        `[${new Date().toLocaleTimeString()}] Job accepted (mode: ${res?.dispatch_mode || 'async'}, status: ${res?.status || 'queued'}).`,
      ]);
      loadScrapeRuns();
    } catch (err) {
      setScrapeLogs((prev) => [
        ...prev,
        `[${new Date().toLocaleTimeString()}] ERROR: ${err instanceof Error ? err.message : 'Failed to trigger crawler'}`,
      ]);
    } finally {
      setIsScrapingRunning(false);
    }
  };

  const adminTextareaClass =
    'flex w-full rounded-md border border-input bg-card px-3 py-2 text-sm text-foreground shadow-xs transition-[color,border-color,box-shadow] placeholder:text-muted-foreground hover:border-border-strong focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/20 outline-none';

  const openEditPropertyModal = (prop) => {
    const legalOk = prop.verificationDimensions?.legal_title_checked?.status === 'COMPLETED';
    setPreviewTab('photos');
    setPreviewImgIdx(0);
    setEditingProperty({
      ...prop,
      legalCheckOk: legalOk,
      reviewNotes: prop.reviewNotes || '',
      imagesText: Array.isArray(prop.images) ? prop.images.join('\n') : '',
      docsText: Array.isArray(prop.docs) ? prop.docs.join('\n') : '',
    });
  };

  const resetAdminFilters = () => {
    setAdminFilters({
      bank: 'ALL',
      type: 'ALL',
      district: 'ALL',
      budget: 'ALL',
      sort: 'default',
    });
  };

  const navItems = isSuperAdmin
    ? [
        { id: 'dashboard', label: 'Dashboard', icon: 'dashboard' },
        {
          id: 'verification',
          label: 'Admin Approval',
          icon: 'verified_user',
          count: adminApprovalProperties.length,
          attention: adminApprovalProperties.length > 0,
        },
        {
          id: 'published',
          label: 'Published Properties',
          icon: 'check_circle_outline',
          count: publishedProperties.length,
        },
        { id: 'leads', label: 'Buyer Leads', icon: 'group', count: leads.length },
        { id: 'team', label: 'Staff & Team', icon: 'person_add_alt' },
        { id: 'scrapers', label: 'Crawler', icon: 'terminal', live: hasActiveRun },
      ]
    : [
        { id: 'staff-candidates', label: 'Imported Candidates', icon: 'description' },
        {
          id: 'verification',
          label: 'Staff Verification',
          icon: 'fact_check',
          count: staffPendingProperties.length,
          attention: staffPendingProperties.length > 0,
        },
        { id: 'leads', label: 'Buyer Leads', icon: 'group', count: leads.length },
        { id: 'profile', label: 'My Profile', icon: 'person_outline' },
      ];

  const kpiCards = [
    {
      label: 'Admin Approval Queue',
      value: adminApprovalProperties.length,
      helper:
        adminApprovalProperties.length > 0
          ? 'Awaiting final publish sign-off'
          : 'No notices awaiting approval',
      targetTab: 'verification',
      targetQueue: 'admin_approval',
      icon: 'verified_user',
      iconTone:
        adminApprovalProperties.length > 0
          ? 'border-brand-amber-border bg-brand-amber-soft text-brand-amber-foreground'
          : 'border-border bg-secondary text-muted-foreground',
    },
    {
      label: 'Staff Verification Pending',
      value: staffPendingProperties.length,
      helper: 'In legal & notice verification',
      targetTab: 'verification',
      targetQueue: 'staff_pending',
      icon: 'fact_check',
      iconTone: 'border-brand-dusty-border bg-brand-dusty-soft text-indigo-foreground',
    },
    {
      label: 'Published Live',
      value: publishedProperties.length,
      helper: 'Active on buyer marketplace',
      targetTab: 'published',
      icon: 'check_circle_outline',
      iconTone: 'border-brand-navy-border bg-brand-navy-soft text-brand-navy',
    },
    {
      label: 'Buyer Leads',
      value: leads.length,
      helper: 'Total inquiries & requests',
      targetTab: 'leads',
      icon: 'group',
      iconTone: 'border-brand-beige-border bg-brand-beige text-brand-beige-foreground',
    },
  ];

  const officerInitials = (adminSession?.name || 'CA').slice(0, 2).toUpperCase();
  const officerName =
    adminSession?.name || (isSuperAdmin ? 'Chief Auction Officer' : 'Verification Staff');
  const officerRoleLabel = isSuperAdmin ? 'Business Admin' : userRole;

  const renderProfileDropdownContent = (side = 'top', align = 'start') => (
    <DropdownMenuContent side={side} align={align} className="w-60">
      <div className="flex items-center gap-3 px-2.5 py-2">
        <div className="flex size-9 shrink-0 items-center justify-center rounded-full bg-brand-navy-solid text-xs font-semibold text-brand-navy-solid-foreground">
          {officerInitials}
        </div>
        <div className="min-w-0">
          <p className="text-sm font-semibold text-foreground truncate">{officerName}</p>
          <p className="text-xs text-muted-foreground truncate">
            @{adminSession?.username || 'admin'}
          </p>
        </div>
      </div>
      <DropdownMenuSeparator />
      <DropdownMenuItem onClick={() => setActiveTab('profile')} className="gap-2.5 rounded-md py-2">
        <span className="material-icons-outlined size-4 text-muted-foreground" aria-hidden="true">person_outline</span>
        <span>Profile</span>
      </DropdownMenuItem>
      {onAdminLogout && (
        <DropdownMenuItem
          variant="destructive"
          onClick={onAdminLogout}
          className="gap-2.5 rounded-md py-2"
        >
          <span className="material-icons-outlined size-4" aria-hidden="true">logout</span>
          <span>Log out</span>
        </DropdownMenuItem>
      )}
    </DropdownMenuContent>
  );

  return (
    <div
      className={
        isSuperAdmin
          ? 'bg-background text-foreground grid lg:grid-cols-[240px_1fr] lg:h-[calc(100dvh-3rem)] lg:overflow-hidden'
          : 'staff-desk staff-console-layout grid lg:h-[calc(100dvh-3rem)] lg:overflow-hidden'
      }
    >
      {/* Left Vertical Navigation Sidebar (Non-scrollable / Locked on Desktop) */}
      <aside
        className={
          isSuperAdmin
            ? 'border-b lg:border-b-0 lg:border-r border-sidebar-border bg-sidebar-bg flex flex-col justify-between lg:h-full lg:overflow-hidden'
            : 'staff-console-sidebar'
        }
      >
        <div className="min-w-0">
          {!isSuperAdmin && (
            <div className="staff-console-brand">
              <span className="material-icons-outlined size-5" aria-hidden="true">account_balance</span> SKANDX
            </div>
          )}
          <div className="p-3 space-y-2.5">
          <div className="flex items-center justify-between gap-2 px-2">
            <p
              className={
                isSuperAdmin
                  ? 'text-[11px] font-semibold uppercase tracking-wider text-muted-foreground'
                  : 'staff-sidebar-label'
              }
            >
              {isSuperAdmin ? 'Operations' : 'Pipeline'}
            </p>
            <div className="flex items-center gap-1.5 lg:hidden">
              {onSwitchToCustomer && (
                <Button
                  type="button"
                  variant="outline"
                  size="icon-xs"
                  onClick={onSwitchToCustomer}
                  aria-label="Open customer site"
                  title="Customer Site"
                >
                  <span className="material-icons-outlined size-3.5" aria-hidden="true">open_in_new</span>
                </Button>
              )}
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <button
                    type="button"
                    aria-label="Open officer menu"
                    className="flex size-7 cursor-pointer items-center justify-center rounded-full bg-brand-navy-solid text-[11px] font-semibold text-brand-navy-solid-foreground shadow-xs"
                  >
                    {officerInitials}
                  </button>
                </DropdownMenuTrigger>
                {renderProfileDropdownContent('bottom', 'end')}
              </DropdownMenu>
            </div>
          </div>

          <nav className="flex flex-wrap gap-1 lg:flex-col" aria-label="Admin sections">
            {navItems.map((item) => {
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  aria-current={active ? 'page' : undefined}
                  className={
                    isSuperAdmin
                      ? `relative flex items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left text-[13px] transition-colors cursor-pointer lg:w-full ${
                          active
                            ? 'bg-sidebar-item-active-bg text-sidebar-item-active-fg font-semibold lg:before:absolute lg:before:left-0 lg:before:top-1.5 lg:before:bottom-1.5 lg:before:w-[3px] lg:before:rounded-r-full lg:before:bg-primary'
                            : 'font-medium text-muted-foreground hover:bg-sidebar-item-hover hover:text-foreground'
                        }`
                      : `flex items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left text-[13px] transition-colors lg:w-full ${
                          active ? 'font-semibold' : 'font-medium'
                        }`
                  }
                >
                  <span className="flex items-center gap-2.5 min-w-0">
                    <span
                      className={`material-icons-outlined size-4 shrink-0 ${
                        isSuperAdmin
                          ? active
                            ? 'text-primary'
                            : 'text-brand-dusty-hover'
                          : ''
                      }`}
                      aria-hidden="true"
                    >
                      {item.icon}
                    </span>
                    <span className="whitespace-nowrap truncate">{item.label}</span>
                  </span>
                  {item.attention && item.count > 0 ? (
                    <span className="ml-auto inline-flex items-center rounded-full border border-brand-amber-border bg-brand-amber-soft px-1.5 py-0.5 text-[10px] font-semibold leading-none tabular-nums text-brand-amber-foreground">
                      {item.count}
                    </span>
                  ) : typeof item.count === 'number' ? (
                    <span
                      className={`ml-auto inline-flex items-center rounded-full px-1.5 py-0.5 text-[10px] font-medium leading-none tabular-nums ${
                        isSuperAdmin
                          ? active
                            ? 'bg-card/85 text-sidebar-item-active-fg'
                            : 'bg-secondary text-muted-foreground'
                          : 'bg-secondary/80 text-secondary-foreground'
                      }`}
                    >
                      {item.count}
                    </span>
                  ) : item.live ? (
                    <span
                      className="ml-auto size-2 rounded-full bg-verified animate-pulse"
                      aria-label="Crawler running"
                    />
                  ) : null}
                </button>
              );
            })}
          </nav>
          </div>
        </div>

        <div className="hidden lg:block border-t border-sidebar-border p-3 space-y-2">
          {onSwitchToCustomer && (
            <button
              type="button"
              onClick={onSwitchToCustomer}
              className={
                isSuperAdmin
                  ? 'flex w-full cursor-pointer items-center gap-2.5 rounded-lg px-2.5 py-2 text-[13px] font-medium text-muted-foreground hover:bg-sidebar-item-hover hover:text-foreground transition-colors'
                  : 'flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-[13px] font-medium transition-colors'
              }
            >
              <span className="material-icons-outlined size-4 shrink-0 text-brand-dusty-hover" aria-hidden="true">open_in_new</span>
              <span>Customer Site</span>
            </button>
          )}
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button
                type="button"
                className="flex w-full cursor-pointer items-center gap-2.5 rounded-lg border border-border/80 bg-card-subtle px-2.5 py-2 text-left transition-colors hover:border-border-strong hover:bg-sidebar-item-hover"
              >
                <div className="flex size-8 shrink-0 items-center justify-center rounded-full bg-brand-navy-solid text-xs font-semibold text-brand-navy-solid-foreground">
                  {officerInitials}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-semibold text-foreground truncate">
                    {officerName}
                  </p>
                  <p className="text-[11px] text-muted-foreground truncate">
                    {officerRoleLabel}
                  </p>
                </div>
                <span className="material-icons-outlined size-3.5 shrink-0 text-muted-foreground" aria-hidden="true">unfold_more</span>
              </button>
            </DropdownMenuTrigger>
            {renderProfileDropdownContent('top', 'start')}
          </DropdownMenu>
        </div>
      </aside>

      {/* Right Main Content (Scrollable) */}
      <div
        className={
          isSuperAdmin
            ? 'p-4 sm:p-6 lg:p-7 space-y-6 min-w-0 lg:h-full lg:overflow-y-auto overscroll-y-contain'
            : 'staff-console-main space-y-5 lg:h-full lg:overflow-y-auto overscroll-y-contain'
        }
      >
        {!isSuperAdmin && (
          <header className="staff-console-top">
            <span>Staff Workflow / {navItems.find(({ id }) => id === activeTab)?.label}</span>
            <span className="staff-console-account">
              <span className="staff-avatar" aria-hidden="true">
                {(adminSession?.name || adminSession?.email || 'S').charAt(0).toUpperCase()}
              </span>
              {adminSession?.name || adminSession?.email}
            </span>
          </header>
        )}

        {activeTab === 'dashboard' && (
          <div className="fintech-section-header flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-widest text-indigo-foreground mb-1">
                SKANDX Operations
              </p>
              <h1 className="font-serif text-2xl sm:text-3xl font-medium tracking-tight text-foreground">
                Admin Operations Desk
              </h1>
              <p className="mt-1 text-sm text-muted-foreground">
                Review OCR-extracted auction notices, manage live listings, and monitor scraper runs.
              </p>
            </div>
            <div className="flex items-center gap-2">
              {adminApprovalProperties.length > 0 ? (
                <Button
                  size="sm"
                  onClick={() => {
                    setQueueFilter('admin_approval');
                    setActiveTab('verification');
                  }}
                >
                  <span className="material-icons-outlined size-3.5" aria-hidden="true">verified_user</span>
                  Review Pending ({adminApprovalProperties.length})
                </Button>
              ) : (
                <Button variant="outline" size="sm" onClick={() => setActiveTab('published')}>
                  <span className="material-icons-outlined size-3.5 text-verified" aria-hidden="true">check_circle_outline</span>
                  View Live Listings
                </Button>
              )}
            </div>
          </div>
        )}

        {activeTab === 'verification' && (
          <div className="fintech-section-header flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-widest text-indigo-foreground mb-1">
                Operations / Verification
              </p>
              <h1 className="font-serif text-2xl sm:text-3xl font-medium tracking-tight text-foreground">
                {isSuperAdmin ? 'Admin Approval Queue' : 'Staff Verification Queue'}
              </h1>
              <p className="mt-1 text-sm text-muted-foreground">
                {isSuperAdmin
                  ? 'Review properties verified by Staff (legal & detail check), then Publish to live site or Hold/Reject.'
                  : 'Verify scraped notices, fix property details, complete Legal & Document Check, and send to Admin.'}
              </p>
            </div>
            <Badge
              variant={
                (isSuperAdmin ? adminApprovalProperties.length : staffPendingProperties.length) > 0
                  ? 'pending'
                  : 'neutral'
              }
              className="tabular-nums"
            >
              <span className="fintech-badge-dot" aria-hidden="true" />
              {isSuperAdmin
                ? `${adminApprovalProperties.length} Ready for Admin`
                : `${staffPendingProperties.length} Pending Check`}
            </Badge>
          </div>
        )}

        {activeTab === 'published' && (
          <div className="fintech-section-header flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-widest text-indigo-foreground mb-1">
                Operations / Inventory
              </p>
              <h1 className="font-serif text-2xl sm:text-3xl font-medium tracking-tight text-foreground">
                Published Properties
              </h1>
              <p className="mt-1 text-sm text-muted-foreground">
                Live listings visible on the customer marketplace.
              </p>
            </div>
            <Badge variant="verified" className="tabular-nums">
              <span className="fintech-badge-dot" aria-hidden="true" />
              {filteredPublished.length} Published
            </Badge>
          </div>
        )}

        <div className="space-y-5 min-w-0">
          {/* TAB 0: DASHBOARD OVERVIEW */}
          {activeTab === 'dashboard' && (
            <div className="space-y-6">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
                {kpiCards.map((item) => (
                    <button
                      key={item.label}
                      type="button"
                      onClick={() => {
                        if (item.targetQueue) setQueueFilter(item.targetQueue);
                        setActiveTab(item.targetTab);
                      }}
                      className="fintech-kpi-card group flex cursor-pointer flex-col justify-between gap-3 p-4 sm:p-5 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <p className="text-xs font-medium text-muted-foreground leading-snug">
                          {item.label}
                        </p>
                        <span
                          className={`flex size-8 shrink-0 items-center justify-center rounded-lg border ${item.iconTone}`}
                        >
                          <span className="material-icons-outlined size-4" aria-hidden="true">{item.icon}</span>
                        </span>
                      </div>
                      <p className="tabular-nums text-2xl sm:text-3xl font-semibold tracking-tight text-foreground">
                        {item.value}
                      </p>
                      <div className="flex items-center justify-between gap-2 pt-0.5">
                        <span className="text-[11px] text-muted-foreground truncate">
                          {item.helper}
                        </span>
                        <span
                          className="material-icons-outlined size-3.5 shrink-0 text-muted-foreground opacity-60 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-primary group-hover:opacity-100"
                          aria-hidden="true"
                        >
                          north_east
                        </span>
                      </div>
                    </button>
                ))}
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                <Card className="py-0 gap-0 overflow-hidden">
                  <div className="fintech-toolbar flex items-center justify-between gap-3 px-5 py-3.5">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <h2 className="font-serif text-lg font-medium text-foreground truncate">
                        Verification Queue Snapshot
                      </h2>
                      <Badge
                        variant={pendingProperties.length > 0 ? 'pending' : 'neutral'}
                        className="tabular-nums"
                      >
                        {pendingProperties.length}
                      </Badge>
                    </div>
                    <Button
                      variant="ghost"
                      size="xs"
                      onClick={() => setActiveTab('verification')}
                      className="shrink-0 text-brand-dusty-hover hover:text-brand-navy"
                    >
                      View all
                      <span className="material-icons-outlined size-3.5" aria-hidden="true">chevron_right</span>
                    </Button>
                  </div>
                  <CardContent className="p-0">
                    {pendingProperties.length === 0 ? (
                      <div className="flex flex-col items-center justify-center gap-2 py-10 px-4 text-center">
                        <span className="flex size-9 items-center justify-center rounded-full bg-brand-beige text-brand-beige-foreground">
                          <span className="material-icons-outlined size-4" aria-hidden="true">check_circle_outline</span>
                        </span>
                        <p className="text-xs font-medium text-muted-foreground">
                          Verification queue is clear.
                        </p>
                      </div>
                    ) : (
                      <div className="divide-y divide-border">
                        {pendingProperties.slice(0, 5).map((p) => {
                          const statusKey = p.status || 'PENDING_REVIEW';
                          return (
                            <div
                              key={p.id}
                              className="flex items-center justify-between gap-3 px-5 py-3 text-xs transition-colors hover:bg-surface-hover/75"
                            >
                              <div className="min-w-0">
                                <p className="text-[13px] font-medium text-foreground truncate">
                                  {p.title}
                                </p>
                                <p className="mt-0.5 text-muted-foreground truncate">
                                  {formatLocation(p.locality)}
                                  {p.bank ? ` · ${p.bank}` : ''}
                                </p>
                              </div>
                              <div className="flex items-center gap-2.5 shrink-0">
                                <Badge
                                  variant={PROPERTY_STATUS_VARIANT[statusKey] || 'pending'}
                                  className="hidden sm:inline-flex text-[10px]"
                                >
                                  <span className="fintech-badge-dot" aria-hidden="true" />
                                  {statusKey}
                                </Badge>
                                <span className="font-semibold tabular-nums text-[13px] text-foreground">
                                  {formatPriceShort(p.reserve)}
                                </span>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </CardContent>
                </Card>

                <Card className="py-0 gap-0 overflow-hidden">
                  <div className="fintech-toolbar flex items-center justify-between gap-3 px-5 py-3.5">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <h2 className="font-serif text-lg font-medium text-foreground truncate">
                        Recent Published Listings
                      </h2>
                      <Badge variant="verified" className="tabular-nums">
                        {publishedProperties.length}
                      </Badge>
                    </div>
                    <Button
                      variant="ghost"
                      size="xs"
                      onClick={() => setActiveTab('published')}
                      className="shrink-0 text-brand-dusty-hover hover:text-brand-navy"
                    >
                      View all
                      <span className="material-icons-outlined size-3.5" aria-hidden="true">chevron_right</span>
                    </Button>
                  </div>
                  <CardContent className="p-0">
                    {publishedProperties.length === 0 ? (
                      <div className="flex flex-col items-center justify-center gap-2 py-10 px-4 text-center">
                        <span className="flex size-9 items-center justify-center rounded-full bg-brand-beige text-brand-beige-foreground">
                          <span className="material-icons-outlined size-4" aria-hidden="true">apartment</span>
                        </span>
                        <p className="text-xs font-medium text-muted-foreground">
                          No published listings yet.
                        </p>
                      </div>
                    ) : (
                      <div className="divide-y divide-border">
                        {publishedProperties.slice(0, 5).map((p) => (
                          <div
                            key={p.id}
                            className="flex items-center justify-between gap-3 px-5 py-3 text-xs transition-colors hover:bg-surface-hover/75"
                          >
                            <div className="min-w-0">
                              <p className="text-[13px] font-medium text-foreground truncate">
                                {p.title}
                              </p>
                              <p className="mt-0.5 text-muted-foreground truncate">
                                {p.bank}
                                {p.locality ? ` · ${formatLocation(p.locality)}` : ''}
                              </p>
                            </div>
                            <div className="flex items-center gap-2.5 shrink-0">
                              <Badge variant="verified" className="hidden sm:inline-flex text-[10px]">
                                <span className="fintech-badge-dot" aria-hidden="true" />
                                Live
                              </Badge>
                              <span className="font-semibold tabular-nums text-[13px] text-foreground">
                                {formatPriceShort(p.reserve)}
                              </span>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </CardContent>
                </Card>
              </div>
            </div>
          )}

          {/* Search & Filter Bar for Queue & Published Tabs */}
          {(activeTab === 'verification' || activeTab === 'published') && (
            <div className="space-y-2.5">
              <div className="relative flex flex-col sm:flex-row sm:items-center gap-2.5">
                <div className="relative flex-1">
                  <span className="material-icons-outlined size-4 pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" aria-hidden="true">search</span>
                  <Input
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search by property title, locality, or bank..."
                    className="pl-9 pr-8 bg-card"
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      onClick={() => setSearchQuery('')}
                      aria-label="Clear search"
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-0.5 text-muted-foreground hover:text-foreground"
                    >
                      <span className="material-icons-outlined size-4" aria-hidden="true">close</span>
                    </button>
                  )}
                </div>

                <div className="relative self-start sm:self-auto">
                  <Button
                    type="button"
                    variant={activeFilterCount > 0 ? 'soft' : 'outline'}
                    size="default"
                    onClick={() => setFilterOpen((prev) => !prev)}
                    className="gap-2"
                  >
                    <span className="material-icons-outlined size-4" aria-hidden="true">tune</span>
                    <span>Filter</span>
                    {activeFilterCount > 0 && (
                      <span className="rounded-full bg-primary text-primary-foreground px-1.5 py-0.5 text-[10px] font-semibold leading-none tabular-nums">
                        {activeFilterCount}
                      </span>
                    )}
                  </Button>

                  {filterOpen && (
                    <div className="absolute right-0 top-full mt-2 z-30 w-80 max-w-[calc(100vw-2rem)] rounded-xl border border-border bg-popover p-4 text-popover-foreground shadow-[var(--shadow-popover)] space-y-3.5">
                      <div className="flex items-center justify-between border-b border-border pb-2.5">
                        <p className="text-sm font-semibold text-foreground">Filter Listings</p>
                        <div className="flex items-center gap-2">
                          {activeFilterCount > 0 && (
                            <button
                              type="button"
                              onClick={resetAdminFilters}
                              className="text-xs font-medium text-brand-dusty-hover hover:text-brand-navy cursor-pointer"
                            >
                              Reset
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => setFilterOpen(false)}
                            aria-label="Close filter popup"
                            className="rounded p-0.5 text-muted-foreground hover:text-foreground cursor-pointer"
                          >
                            <span className="material-icons-outlined size-4" aria-hidden="true">close</span>
                          </button>
                        </div>
                      </div>

                      <div className="space-y-1">
                        <Label htmlFor="admin-filter-bank" className="text-xs">
                          Bank
                        </Label>
                        <select
                          id="admin-filter-bank"
                          value={adminFilters.bank}
                          onChange={(e) => setAdminFilters((f) => ({ ...f, bank: e.target.value }))}
                          className="flex h-8 w-full rounded-md border border-input bg-card px-2.5 text-xs text-foreground shadow-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring [&>option]:bg-card [&>option]:text-foreground"
                        >
                          <option value="ALL">All Banks</option>
                          {bankOptions.map((b) => (
                            <option key={b} value={b}>
                              {b}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div className="grid grid-cols-2 gap-2.5">
                        <div className="space-y-1">
                          <Label htmlFor="admin-filter-type" className="text-xs">
                            Asset Type
                          </Label>
                          <select
                            id="admin-filter-type"
                            value={adminFilters.type}
                            onChange={(e) => setAdminFilters((f) => ({ ...f, type: e.target.value }))}
                            className="flex h-8 w-full rounded-md border border-input bg-card px-2.5 text-xs text-foreground shadow-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring [&>option]:bg-card [&>option]:text-foreground"
                          >
                            <option value="ALL">All Types</option>
                            <option value="residential">Residential</option>
                            <option value="commercial">Commercial</option>
                            <option value="land">Land / Plot</option>
                            <option value="industrial">Industrial</option>
                          </select>
                        </div>
                        <div className="space-y-1">
                          <Label htmlFor="admin-filter-district" className="text-xs">
                            District
                          </Label>
                          <select
                            id="admin-filter-district"
                            value={adminFilters.district}
                            onChange={(e) =>
                              setAdminFilters((f) => ({ ...f, district: e.target.value }))
                            }
                            className="flex h-8 w-full rounded-md border border-input bg-card px-2.5 text-xs text-foreground shadow-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring [&>option]:bg-card [&>option]:text-foreground"
                          >
                            <option value="ALL">All Districts</option>
                            {districtOptions.map((d) => (
                              <option key={d} value={d}>
                                {d}
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>

                      <div className="grid grid-cols-2 gap-2.5">
                        <div className="space-y-1">
                          <Label htmlFor="admin-filter-budget" className="text-xs">
                            Reserve Price
                          </Label>
                          <select
                            id="admin-filter-budget"
                            value={adminFilters.budget}
                            onChange={(e) =>
                              setAdminFilters((f) => ({ ...f, budget: e.target.value }))
                            }
                            className="flex h-8 w-full rounded-md border border-input bg-card px-2.5 text-xs text-foreground shadow-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring [&>option]:bg-card [&>option]:text-foreground"
                          >
                            <option value="ALL">Any Budget</option>
                            <option value="under25">Under ₹25L</option>
                            <option value="25to75">₹25L – ₹75L</option>
                            <option value="75to2cr">₹75L – ₹2 Cr</option>
                            <option value="above2cr">Above ₹2 Cr</option>
                          </select>
                        </div>
                        <div className="space-y-1">
                          <Label htmlFor="admin-filter-sort" className="text-xs">
                            Sort By
                          </Label>
                          <select
                            id="admin-filter-sort"
                            value={adminFilters.sort}
                            onChange={(e) => setAdminFilters((f) => ({ ...f, sort: e.target.value }))}
                            className="flex h-8 w-full rounded-md border border-input bg-card px-2.5 text-xs text-foreground shadow-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring [&>option]:bg-card [&>option]:text-foreground"
                          >
                            <option value="default">Default Order</option>
                            <option value="scraped-desc">Latest Scraped</option>
                            <option value="price-asc">Reserve: Low → High</option>
                            <option value="price-desc">Reserve: High → Low</option>
                          </select>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              </div>

              {activeFilterCount > 0 && (
                <div className="flex flex-wrap items-center gap-1.5 text-xs">
                  <span className="text-[11px] font-medium text-muted-foreground mr-1">
                    Active filters:
                  </span>
                  {adminFilters.bank !== 'ALL' && (
                    <Badge variant="info" className="gap-1 pr-1">
                      Bank: {adminFilters.bank}
                      <button
                        type="button"
                        onClick={() => setAdminFilters((f) => ({ ...f, bank: 'ALL' }))}
                        aria-label="Remove bank filter"
                        className="rounded-full p-0.5 hover:bg-brand-navy-border/40"
                      >
                        <span className="material-icons-outlined size-2.5" aria-hidden="true">close</span>
                      </button>
                    </Badge>
                  )}
                  {adminFilters.type !== 'ALL' && (
                    <Badge variant="info" className="gap-1 pr-1 capitalize">
                      Type: {adminFilters.type}
                      <button
                        type="button"
                        onClick={() => setAdminFilters((f) => ({ ...f, type: 'ALL' }))}
                        aria-label="Remove type filter"
                        className="rounded-full p-0.5 hover:bg-brand-navy-border/40"
                      >
                        <span className="material-icons-outlined size-2.5" aria-hidden="true">close</span>
                      </button>
                    </Badge>
                  )}
                  {adminFilters.district !== 'ALL' && (
                    <Badge variant="info" className="gap-1 pr-1">
                      District: {adminFilters.district}
                      <button
                        type="button"
                        onClick={() => setAdminFilters((f) => ({ ...f, district: 'ALL' }))}
                        aria-label="Remove district filter"
                        className="rounded-full p-0.5 hover:bg-brand-navy-border/40"
                      >
                        <span className="material-icons-outlined size-2.5" aria-hidden="true">close</span>
                      </button>
                    </Badge>
                  )}
                  {adminFilters.budget !== 'ALL' && (
                    <Badge variant="info" className="gap-1 pr-1">
                      Budget: {adminFilters.budget}
                      <button
                        type="button"
                        onClick={() => setAdminFilters((f) => ({ ...f, budget: 'ALL' }))}
                        aria-label="Remove budget filter"
                        className="rounded-full p-0.5 hover:bg-brand-navy-border/40"
                      >
                        <span className="material-icons-outlined size-2.5" aria-hidden="true">close</span>
                      </button>
                    </Badge>
                  )}
                  {adminFilters.sort !== 'default' && (
                    <Badge variant="dusty" className="gap-1 pr-1">
                      Sort: {adminFilters.sort}
                      <button
                        type="button"
                        onClick={() => setAdminFilters((f) => ({ ...f, sort: 'default' }))}
                        aria-label="Reset sort"
                        className="rounded-full p-0.5 hover:bg-brand-dusty-border/40"
                      >
                        <span className="material-icons-outlined size-2.5" aria-hidden="true">close</span>
                      </button>
                    </Badge>
                  )}
                  <button
                    type="button"
                    onClick={resetAdminFilters}
                    className="ml-1 text-[11px] font-medium text-brand-dusty-hover hover:text-brand-navy cursor-pointer"
                  >
                    Clear all
                  </button>
                </div>
              )}
            </div>
          )}

          {/* TAB 1: VERIFICATION QUEUE (Staff) / ADMIN APPROVAL QUEUE (Admin) */}
          {activeTab === 'staff-candidates' && !isSuperAdmin && (
            <div className="staff-console-body">
              <StaffWorkspace
                readOnly={!canReviewCandidates}
                onConfirmed={async (propertyId) => {
                  await onCandidateConfirmed?.(propertyId);
                  setQueueFilter('staff_pending');
                  setActiveTab('verification');
                }}
              />
            </div>
          )}
          {activeTab === 'verification' && queueFilter === 'staff_pending' && isSuperAdmin && (
            <StaffWorkspace allowAll onConfirmed={onCandidateConfirmed} />
          )}
          {activeTab === 'verification' && (
            <Card className="py-0 gap-0 overflow-hidden">
              <div className="fintech-toolbar flex flex-wrap items-center justify-between gap-3 px-5 py-3.5">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                    Queue View
                  </span>
                  <span className="text-xs text-muted-foreground tabular-nums">
                    · {filteredPending.length} shown
                  </span>
                </div>
                <div className="inline-flex flex-wrap items-center gap-1 rounded-lg border border-border bg-card p-1">
                  {(isSuperAdmin
                    ? [
                        { id: 'all', label: `All (${pendingProperties.length})` },
                        { id: 'admin_approval', label: `Ready for Admin (${adminApprovalProperties.length})` },
                        { id: 'staff_pending', label: `With Staff (${staffPendingProperties.length})` },
                        { id: 'held', label: `Held / Rejected (${heldRejectedProperties.length})` },
                      ]
                    : [
                        { id: 'staff_pending', label: `Pending Check (${staffPendingProperties.length})` },
                        { id: 'admin_approval', label: `Sent to Admin (${adminApprovalProperties.length})` },
                      ]
                  ).map((qTab) => (
                    <Button
                      key={qTab.id}
                      type="button"
                      size="xs"
                      variant={queueFilter === qTab.id ? 'default' : 'ghost'}
                      onClick={() => setQueueFilter(qTab.id)}
                    >
                      {qTab.label}
                    </Button>
                  ))}
                </div>
              </div>

              <Table>
                <TableHeader>
                  <TableRow className="hover:bg-transparent">
                    <TableHead className="w-9 px-2 pl-4">#</TableHead>
                    <TableHead className="px-2">Property</TableHead>
                    <TableHead className="px-2">Bank</TableHead>
                    <TableHead className="px-2">Reserve</TableHead>
                    <TableHead className="px-2">Legal / Notes</TableHead>
                    <TableHead className="px-2">Status</TableHead>
                    <TableHead className="px-2 pr-4 text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredPending.length === 0 ? (
                    <TableRow className="hover:bg-transparent">
                      <TableCell colSpan={7} className="py-12 text-center text-sm text-muted-foreground">
                        {isSuperAdmin && queueFilter === 'admin_approval'
                          ? 'No properties awaiting final Admin approval.'
                          : 'Verification queue is clear.'}
                      </TableCell>
                    </TableRow>
                  ) : (
                    filteredPending.map((prop, idx) => {
                      const statusKey = prop.status || 'PENDING_REVIEW';
                      const legalOk = prop.verificationDimensions?.legal_title_checked?.status === 'COMPLETED';
                      const locationLabel = `${formatLocation(prop.locality) || 'Tamil Nadu'} · ${formatScrapedAt(prop)}`;
                      return (
                        <TableRow key={prop.id}>
                          <TableCell className="px-2 pl-4 tabular-nums text-xs text-muted-foreground">
                            {idx + 1}
                          </TableCell>
                          <TableCell className="px-2 max-w-[175px] xl:max-w-[200px]">
                            <p className="font-medium text-foreground truncate" title={prop.title}>
                              {prop.title}
                            </p>
                            <p className="mt-0.5 text-xs text-muted-foreground truncate" title={locationLabel}>
                              {locationLabel}
                            </p>
                          </TableCell>
                          <TableCell className="px-2 max-w-[115px] xl:max-w-[135px] text-xs font-medium text-muted-foreground">
                            <span className="block truncate" title={prop.bank}>
                              {prop.bank}
                            </span>
                          </TableCell>
                          <TableCell className="px-2 tabular-nums text-xs font-semibold text-foreground whitespace-nowrap">
                            {prop.reserve ? formatPriceShort(prop.reserve) : '—'}
                          </TableCell>
                          <TableCell className="px-2 max-w-[135px] xl:max-w-[155px] text-xs">
                            {legalOk ? (
                              <Badge variant="verified" className="text-[11px]">
                                <span className="material-icons-outlined size-3 shrink-0" aria-hidden="true">fact_check</span>
                                Legal OK
                              </Badge>
                            ) : (
                              <span className="inline-flex max-w-full items-center gap-1.5 text-muted-foreground">
                                <span className="material-icons-outlined size-3.5 shrink-0 text-brand-dusty-hover" aria-hidden="true">schedule</span>
                                <span className="truncate">Pending Legal Check</span>
                              </span>
                            )}
                            {prop.reviewNotes && (
                              <p
                                className="mt-1 text-[11px] text-muted-foreground truncate"
                                title={prop.reviewNotes}
                              >
                                {prop.reviewNotes}
                              </p>
                            )}
                          </TableCell>
                          <TableCell className="px-2">
                            <Badge
                              variant={PROPERTY_STATUS_VARIANT[statusKey] || 'pending'}
                              className="text-[11px]"
                            >
                              <span className="fintech-badge-dot" aria-hidden="true" />
                              {statusKey}
                            </Badge>
                          </TableCell>
                          <TableCell className="px-2 pr-4 text-right">
                            <div className="inline-flex items-center justify-end gap-1">
                              {(prop.source_pdf_url || prop.sourcePdfUrl || prop.sourceUrl) && (
                                <Button
                                  variant="ghost"
                                  size="xs"
                                  onClick={() => handleOpenPdfViewer(prop)}
                                  className="text-brand-dusty-hover hover:text-brand-navy"
                                >
                                  <span className="material-icons-outlined size-3.5" aria-hidden="true">description</span>
                                  PDF
                                </Button>
                              )}
                              <Button
                                variant="outline"
                                size="xs"
                                onClick={() => openEditPropertyModal(prop)}
                              >
                                <span className="material-icons-outlined size-3.5" aria-hidden="true">edit</span>
                                Edit
                              </Button>
                              {isSuperAdmin ? (
                                <>
                                  {statusKey === 'PENDING_ADMIN_APPROVAL' && <Button size="xs" onClick={() => setConfirmVerifyTarget(prop)}>
                                    <span className="material-icons-outlined size-3.5" aria-hidden="true">verified_user</span>
                                    Publish
                                  </Button>}
                                  {isStaffQueueStatus(statusKey) && (
                                    <Button size="xs" onClick={() => {
                                      setStaffCheckOk(false);
                                      setStaffNotes(prop.reviewNotes || '');
                                      setConfirmStaffTarget(prop);
                                    }}>
                                      <span className="material-icons-outlined size-3.5" aria-hidden="true">verified_user</span>
                                      Complete Staff Verification
                                    </Button>
                                  )}
                                  <Button
                                    variant="outline"
                                    size="xs"
                                    onClick={() => onVerifyProperty?.(prop.id, { status: 'REJECTED' })}
                                    title="Hold / Reject listing"
                                  >
                                    <span className="material-icons-outlined size-3.5" aria-hidden="true">block</span>
                                    Hold
                                  </Button>
                                  <Button
                                    variant="ghost"
                                    size="icon-xs"
                                    onClick={() => setConfirmDeleteTarget(prop)}
                                    className="text-destructive hover:bg-destructive-soft hover:text-destructive-soft-foreground"
                                    aria-label="Delete listing"
                                  >
                                    <span className="material-icons-outlined size-3.5" aria-hidden="true">delete_outline</span>
                                  </Button>
                                </>
                              ) : (
                                statusKey !== 'PENDING_ADMIN_APPROVAL' && (
                                  <Button
                                    size="xs"
                                    onClick={() => {
                                      setStaffCheckOk(true);
                                      setStaffNotes(prop.reviewNotes || '');
                                      setConfirmStaffTarget(prop);
                                    }}
                                  >
                                    <span className="material-icons-outlined size-3.5" aria-hidden="true">send</span>
                                    Send to Admin
                                  </Button>
                                )
                              )}
                            </div>
                          </TableCell>
                        </TableRow>
                      );
                    })
                  )}
                </TableBody>
              </Table>
            </Card>
          )}

          {/* TAB 2: PUBLISHED PROPERTIES */}
          {activeTab === 'published' && (
            <Card className="py-0 gap-0 overflow-hidden">
              <div className="fintech-toolbar flex flex-wrap items-center justify-between gap-3 px-5 py-3.5">
                <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  Live Marketplace Inventory
                </span>
                <Badge variant="verified" className="tabular-nums">
                  <span className="fintech-badge-dot" aria-hidden="true" />
                  {filteredPublished.length} Published
                </Badge>
              </div>

              <Table>
                <TableHeader>
                  <TableRow className="hover:bg-transparent">
                    <TableHead className="w-10 px-2.5">#</TableHead>
                    <TableHead className="px-2.5">Property</TableHead>
                    <TableHead className="px-2.5">Bank</TableHead>
                    <TableHead className="px-2.5">Reserve</TableHead>
                    <TableHead className="px-2.5">Scraped</TableHead>
                    <TableHead className="px-2.5">Status</TableHead>
                    <TableHead className="px-2.5 text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredPublished.length === 0 ? (
                    <TableRow className="hover:bg-transparent">
                      <TableCell colSpan={7} className="py-12 text-center text-sm text-muted-foreground">
                        No published listings match your search.
                      </TableCell>
                    </TableRow>
                  ) : (
                    filteredPublished.map((prop, idx) => (
                      <TableRow key={prop.id}>
                        <TableCell className="px-2.5 tabular-nums text-xs text-muted-foreground">
                          {idx + 1}
                        </TableCell>
                        <TableCell className="px-2.5 max-w-[200px] xl:max-w-[250px]">
                          <p className="font-medium text-foreground truncate" title={prop.title}>
                            {prop.title}
                          </p>
                          <p className="mt-0.5 text-xs text-muted-foreground truncate" title={formatLocation(prop.locality) || 'Tamil Nadu'}>
                            {formatLocation(prop.locality) || 'Tamil Nadu'}
                          </p>
                        </TableCell>
                        <TableCell className="px-2.5 max-w-[135px] xl:max-w-[165px] text-xs font-medium text-muted-foreground">
                          <span className="block truncate" title={prop.bank}>
                            {prop.bank}
                          </span>
                        </TableCell>
                        <TableCell className="px-2.5 tabular-nums text-xs font-semibold text-foreground whitespace-nowrap">
                          {prop.reserve ? formatPriceShort(prop.reserve) : '—'}
                        </TableCell>
                        <TableCell className="px-2.5 max-w-[155px] text-xs text-muted-foreground whitespace-nowrap tabular-nums">
                          <span className="block truncate" title={formatScrapedAt(prop)}>
                            {formatScrapedAt(prop)}
                          </span>
                        </TableCell>
                        <TableCell className="px-2.5">
                          <Badge variant="verified" className="text-[11px]">
                            <span className="fintech-badge-dot" aria-hidden="true" />
                            PUBLISHED
                          </Badge>
                        </TableCell>
                        <TableCell className="px-2.5 text-right">
                          <div className="inline-flex items-center justify-end gap-1">
                            <Button
                              variant="ghost"
                              size="xs"
                              onClick={() => onViewProperty?.(prop.id)}
                              className="text-brand-dusty-hover hover:text-brand-navy"
                            >
                              <span className="material-icons-outlined size-3.5" aria-hidden="true">visibility</span>
                              View
                            </Button>
                            <Button
                              variant="outline"
                              size="xs"
                              onClick={() => openEditPropertyModal(prop)}
                            >
                              <span className="material-icons-outlined size-3.5" aria-hidden="true">edit</span>
                              Edit
                            </Button>
                            <Button
                              variant="outline"
                              size="xs"
                              onClick={() => onVerifyProperty?.(prop.id, { status: 'ARCHIVED' })}
                              title="Hide / Unpublish listing"
                            >
                              <span className="material-icons-outlined size-3.5" aria-hidden="true">visibility_off</span>
                              Hide
                            </Button>
                            <Button
                              variant="ghost"
                              size="icon-xs"
                              onClick={() => setConfirmDeleteTarget(prop)}
                              className="text-destructive hover:bg-destructive-soft hover:text-destructive-soft-foreground"
                              title="Delete listing"
                              aria-label="Delete listing"
                            >
                              <span className="material-icons-outlined size-3.5" aria-hidden="true">delete_outline</span>
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </Card>
          )}

            {/* TAB 3: BUYER LEADS */}
            {activeTab === 'leads' && (
              <LeadsTab
                leads={leads}
                filteredLeads={filteredLeads}
                leadStatusFilter={leadStatusFilter}
                setLeadStatusFilter={setLeadStatusFilter}
                leadStatuses={LEAD_STATUSES}
                leadStatusStyle={LEAD_STATUS_STYLE}
                onUpdateLeadStatus={onUpdateLeadStatus}
              />
            )}

            {/* TAB 4: CRAWLER */}
            {activeTab === 'scrapers' && (
              <CrawlerTab
                isScrapingRunning={isScrapingRunning}
                handleTriggerScrapeClick={handleTriggerScrapeClick}
                templateCatalog={templateCatalog}
                templateError={templateError}
                manualTemplate={manualTemplate}
                setManualTemplate={setManualTemplate}
                loadScrapeTemplates={loadScrapeTemplates}
                scrapeSchedule={scrapeSchedule}
                setScrapeSchedule={setScrapeSchedule}
                handleSaveSchedule={handleSaveSchedule}
                isSavingSchedule={isSavingSchedule}
                liveBackendLogs={liveBackendLogs}
                scrapeLogs={scrapeLogs}
                scrapeRuns={scrapeRuns}
                logEndRef={logEndRef}
                loadScrapeRuns={loadScrapeRuns}
                loadingRuns={loadingRuns}
                statusBadgeStyles={SCRAPE_RUN_STATUS_BADGE}
              />
            )}

            {/* TAB: STAFF & TEAM MANAGEMENT (SUPER_ADMIN ONLY) */}
            {activeTab === 'team' && isSuperAdmin && (
              <TeamTab
                teamUsers={teamUsers}
                loadingTeam={loadingTeam}
                loadTeamUsers={loadTeamUsers}
                teamError={teamError}
                setTeamError={setTeamError}
                newMember={newMember}
                setNewMember={setNewMember}
                creatingMember={creatingMember}
                setCreatingMember={setCreatingMember}
              />
            )}

            {activeTab === 'profile' && (
              <div className="space-y-6">
                <div className="fintech-section-header flex flex-wrap items-end justify-between gap-4">
                  <div>
                    <p className="text-[11px] font-semibold uppercase tracking-widest text-indigo-foreground mb-1">
                      Operations / Account
                    </p>
                    <h1 className="font-serif text-2xl sm:text-3xl font-medium tracking-tight text-foreground">
                      Officer Profile
                    </h1>
                    <p className="mt-1 text-sm text-muted-foreground">
                      Manage your auction desk identity, verification jurisdiction, and session controls.
                    </p>
                  </div>
                  <Badge variant="verified" className="gap-1.5">
                    <span className="fintech-badge-dot" aria-hidden="true" />
                    Active Session
                  </Badge>
                </div>

                {/* Officer Identity Banner */}
                <Card className="py-0 gap-0 overflow-hidden">
                  <CardContent className="p-5 sm:p-6 flex flex-wrap items-center justify-between gap-4">
                    <div className="flex items-center gap-4 min-w-0">
                      <div className="flex size-14 shrink-0 items-center justify-center rounded-xl bg-brand-navy-solid text-base font-semibold text-brand-navy-solid-foreground shadow-xs">
                        {officerInitials}
                      </div>
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="font-serif text-xl font-medium text-foreground truncate">
                            {officerName}
                          </p>
                          <Badge variant="info" className="text-[10px]">
                            {officerRoleLabel}
                          </Badge>
                        </div>
                        <p className="text-xs text-muted-foreground truncate">
                          @{adminSession?.username || 'admin'} · {adminSession?.email || 'admin@skandx.com'}
                        </p>
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      {onSwitchToCustomer && (
                        <Button variant="outline" size="sm" onClick={onSwitchToCustomer}>
                          <span className="material-icons-outlined size-3.5 text-brand-dusty-hover" aria-hidden="true">open_in_new</span>
                          Customer Site
                        </Button>
                      )}
                      {onAdminLogout && (
                        <Button variant="destructive-outline" size="sm" onClick={onAdminLogout}>
                          <span className="material-icons-outlined size-3.5" aria-hidden="true">logout</span>
                          Log out
                        </Button>
                      )}
                    </div>
                  </CardContent>
                </Card>

                {canReviewCandidates && <StaffGeminiSettings />}

                <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
                  <Card className="lg:col-span-2 py-0 gap-0 overflow-hidden">
                    <div className="fintech-toolbar px-5 py-3.5">
                      <h2 className="font-serif text-lg font-medium text-foreground">
                        Desk Credentials &amp; Jurisdiction
                      </h2>
                    </div>
                    <CardContent className="p-5 grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div className="rounded-lg border border-border bg-card-subtle p-3.5">
                        <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                          Assigned Role
                        </p>
                        <p className="mt-1 text-sm font-medium text-foreground">
                          {adminSession?.role || 'Chief Auction Officer'}
                        </p>
                      </div>
                      <div className="rounded-lg border border-border bg-card-subtle p-3.5">
                        <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                          Desk Identifier
                        </p>
                        <p className="mt-1 text-sm font-medium text-foreground break-all">
                          {adminSession?.email || adminSession?.username || 'admin@skandx.com'}
                        </p>
                      </div>
                      <div className="rounded-lg border border-border bg-card-subtle p-3.5">
                        <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                          Jurisdiction Scope
                        </p>
                        <p className="mt-1 text-sm font-medium text-foreground">
                          Tamil Nadu &amp; South India Bank Auctions
                        </p>
                      </div>
                      <div className="rounded-lg border border-border bg-card-subtle p-3.5">
                        <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                          Verification Authority
                        </p>
                        <p className="mt-1 text-sm font-medium text-foreground">
                          Notice OCR Approval, Publish &amp; Lead Dispatch
                        </p>
                      </div>
                    </CardContent>
                  </Card>

                  <Card className="py-0 gap-0 overflow-hidden">
                    <div className="fintech-toolbar px-5 py-3.5">
                      <h3 className="font-serif text-lg font-medium text-foreground">
                        Workload Snapshot
                      </h3>
                    </div>
                    <CardContent className="p-5 space-y-3 text-sm">
                      <div className="flex items-center justify-between py-1.5 border-b border-border">
                        <span className="inline-flex items-center gap-2 text-muted-foreground">
                          <span className="size-2 rounded-full bg-brand-amber" aria-hidden="true" />
                          Pending Verification
                        </span>
                        <span className="font-semibold tabular-nums text-foreground">{pendingProperties.length}</span>
                      </div>
                      <div className="flex items-center justify-between py-1.5 border-b border-border">
                        <span className="inline-flex items-center gap-2 text-muted-foreground">
                          <span className="size-2 rounded-full bg-verified" aria-hidden="true" />
                          Published Live
                        </span>
                        <span className="font-semibold tabular-nums text-foreground">{publishedProperties.length}</span>
                      </div>
                      <div className="flex items-center justify-between py-1.5 border-b border-border">
                        <span className="inline-flex items-center gap-2 text-muted-foreground">
                          <span className="size-2 rounded-full bg-brand-navy" aria-hidden="true" />
                          Active Buyer Leads
                        </span>
                        <span className="font-semibold tabular-nums text-foreground">{leads.length}</span>
                      </div>
                      <div className="flex items-center justify-between py-1.5">
                        <span className="inline-flex items-center gap-2 text-muted-foreground">
                          <span className="size-2 rounded-full bg-brand-dusty" aria-hidden="true" />
                          Scrape Runs Logged
                        </span>
                        <span className="font-semibold tabular-nums text-foreground">{scrapeRuns.length}</span>
                      </div>
                    </CardContent>
                  </Card>
                </div>
              </div>
            )}
          </div>
        </div>

      {/* Centered Edit Property Popup Dialog with Live Customer View Preview */}
      <Dialog open={Boolean(editingProperty)} onOpenChange={(open) => { if (!open) setEditingProperty(null); }}>
        <DialogContent className="w-[96vw] max-w-6xl sm:max-w-6xl max-h-[92vh] overflow-y-auto p-6">
          <DialogHeader className="border-b border-border pb-3.5">
            <DialogTitle className="font-serif text-2xl font-medium">Edit &amp; Preview Property Notice</DialogTitle>
            <DialogDescription>
              Live customer-angle preview on the left updates as you edit fields, photos, video, PDF, and documents on the right.
            </DialogDescription>
          </DialogHeader>
          {editingProperty && (() => {
            const previewImages = String(editingProperty.imagesText || '')
              .split(/[\n,]+/)
              .map((s) => safeHttpUrl(s))
              .filter(Boolean);
            const previewDocs = String(editingProperty.docsText || '')
              .split(/[\n,]+/)
              .map((s) => safeHttpUrl(s))
              .filter(Boolean);
            const safeImgIdx = previewImages.length > 0 ? Math.min(previewImgIdx, previewImages.length - 1) : 0;
            const safeVideoUrl = safeHttpUrl(editingProperty.videoUrl);
            const ytEmbed = getYoutubeEmbedUrl(safeVideoUrl);
            const pdfUrl = getRawPdfUrl(editingProperty);
            const previewStatus = editingProperty.status || 'PUBLISHED';

            return (
              <div className="mt-3 grid gap-6 lg:grid-cols-[440px_1fr] lg:items-start">
                {/* LEFT: LIVE CUSTOMER PREVIEW */}
                <div className="lg:sticky lg:top-0 space-y-3 rounded-xl border border-border bg-card-subtle p-4">
                  <div className="flex flex-col gap-2">
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                      Customer View Preview
                    </span>
                    <div role="tablist" aria-label="Preview mode" className="inline-flex w-full overflow-x-auto rounded-lg border border-border bg-secondary/80 p-0.5 text-[11px]">
                      {[
                        { id: 'photos', label: `Photos (${previewImages.length})`, icon: 'image' },
                        { id: 'video', label: 'Video', icon: 'videocam' },
                        { id: 'pdf', label: 'PDF', icon: 'description' },
                        { id: 'docs', label: `Docs (${previewDocs.length})`, icon: 'description' },
                      ].map((t) => (
                          <button
                            key={t.id}
                            type="button"
                            role="tab"
                            aria-selected={previewTab === t.id}
                            onClick={() => setPreviewTab(t.id)}
                            className={`inline-flex flex-1 shrink-0 cursor-pointer items-center justify-center gap-1 whitespace-nowrap rounded-md px-2 py-1 font-medium transition-all ${
                              previewTab === t.id
                                ? 'bg-card text-primary font-semibold shadow-xs'
                                : 'text-muted-foreground hover:text-foreground'
                            }`}
                          >
                            <span className="material-icons-outlined size-3 shrink-0" aria-hidden="true">{t.icon}</span>
                            <span>{t.label}</span>
                          </button>
                      ))}
                    </div>
                  </div>

                  {/* Preview Media Stage */}
                  <div className="relative overflow-hidden rounded-xl border border-border bg-card shadow-xs">
                    {previewTab === 'photos' && (
                      <>
                        <div className="relative aspect-[16/10] w-full bg-secondary flex items-center justify-center overflow-hidden">
                          {previewImages.length > 0 ? (
                            <img
                              src={previewImages[safeImgIdx]}
                              alt={editingProperty.title || 'Property preview'}
                              className="h-full w-full object-cover"
                            />
                          ) : (
                            <span className="text-xs text-muted-foreground">No photo URLs added</span>
                          )}
                          {previewImages.length > 1 && (
                            <>
                              {safeImgIdx > 0 && (
                                <button
                                  type="button"
                                  onClick={() => setPreviewImgIdx((i) => Math.max(0, i - 1))}
                                  aria-label="Previous preview photo"
                                  className="liquid-glass absolute left-2 top-1/2 -translate-y-1/2 flex size-8 items-center justify-center rounded-full text-foreground"
                                >
                                  <span className="material-icons-outlined size-4" aria-hidden="true">chevron_left</span>
                                </button>
                              )}
                              {safeImgIdx < previewImages.length - 1 && (
                                <button
                                  type="button"
                                  onClick={() => setPreviewImgIdx((i) => Math.min(previewImages.length - 1, i + 1))}
                                  aria-label="Next preview photo"
                                  className="liquid-glass absolute right-2 top-1/2 -translate-y-1/2 flex size-8 items-center justify-center rounded-full text-foreground"
                                >
                                  <span className="material-icons-outlined size-4" aria-hidden="true">chevron_right</span>
                                </button>
                              )}
                              <span className="tabular-nums absolute bottom-2 right-2 rounded bg-media-surface/75 px-2 py-0.5 text-[11px] font-medium text-media-text">
                                {safeImgIdx + 1} / {previewImages.length}
                              </span>
                            </>
                          )}
                        </div>
                        {previewImages.length > 1 && (
                          <div className="flex gap-1.5 overflow-x-auto p-2 border-t border-border">
                            {previewImages.map((src, idx) => (
                              <button
                                key={`${src}-${idx}`}
                                type="button"
                                onClick={() => setPreviewImgIdx(idx)}
                                aria-label={`View photo ${idx + 1}`}
                                className={`shrink-0 overflow-hidden rounded border-2 cursor-pointer ${
                                  idx === safeImgIdx ? 'border-primary' : 'border-transparent opacity-70 hover:opacity-100'
                                }`}
                              >
                                <img src={src} alt="" className="h-10 w-14 object-cover" />
                              </button>
                            ))}
                          </div>
                        )}
                      </>
                    )}

                    {previewTab === 'video' && (
                      <div className="aspect-[16/10] w-full bg-media-surface flex items-center justify-center">
                        {safeVideoUrl ? (
                          ytEmbed ? (
                            <iframe
                              src={ytEmbed}
                              title="Property Video Preview"
                              className="h-full w-full border-0"
                              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                              allowFullScreen
                            />
                          ) : (
                            <video src={safeVideoUrl} controls className="h-full w-full object-cover" />
                          )
                        ) : (
                          <span className="text-xs text-media-text/70">No Video URL provided</span>
                        )}
                      </div>
                    )}

                    {previewTab === 'pdf' && (
                      <div className="h-64 w-full bg-secondary flex flex-col">
                        {pdfUrl ? (
                          <>
                            {editPdfPreview.isLoading ? (
                              <div className="flex-1 flex items-center justify-center text-xs text-muted-foreground">
                                Streaming authenticated PDF notice...
                              </div>
                            ) : editPdfPreview.error ? (
                              <div className="flex-1 flex items-center justify-center text-xs text-destructive-soft-foreground px-3 text-center">
                                {editPdfPreview.error}
                              </div>
                            ) : editPdfPreview.blobUrl ? (
                              <iframe
                                src={editPdfPreview.blobUrl}
                                title="Notice PDF Preview"
                                className="flex-1 w-full border-0"
                              />
                            ) : null}
                            <div className="flex items-center justify-between border-t border-border bg-card px-3 py-1.5 text-xs">
                              <span className="truncate text-muted-foreground">{pdfUrl}</span>
                              <a
                                href={pdfUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="shrink-0 font-medium text-brand-navy underline ml-2"
                              >
                                Open PDF
                              </a>
                            </div>
                          </>
                        ) : (
                          <div className="flex-1 flex items-center justify-center text-xs text-muted-foreground">
                            No Source PDF URL provided
                          </div>
                        )}
                      </div>
                    )}

                    {previewTab === 'docs' && (
                      <div className="h-64 w-full bg-card flex flex-col overflow-y-auto p-3 space-y-2">
                        {previewDocs.length > 0 ? (
                          previewDocs.map((docUrl, i) => (
                            <div key={`${docUrl}-${i}`} className="rounded-md border border-border overflow-hidden">
                              <div className="flex items-center justify-between bg-card-subtle px-3 py-2 text-xs">
                                <span className="font-medium text-foreground truncate">Document {i + 1}</span>
                                <a
                                  href={docUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="shrink-0 font-medium text-brand-navy underline ml-2"
                                >
                                  Open / Download
                                </a>
                              </div>
                              <iframe
                                src={`https://docs.google.com/gview?url=${encodeURIComponent(docUrl)}&embedded=true`}
                                title={`Document ${i + 1} Preview`}
                                className="h-44 w-full border-0 bg-card"
                              />
                            </div>
                          ))
                        ) : (
                          <div className="flex-1 flex items-center justify-center text-xs text-muted-foreground">
                            No Document URLs (.doc / .docx / .pdf) added
                          </div>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Live Customer Card / Details Preview */}
                  <div className="rounded-xl border border-border bg-card p-4 shadow-[var(--shadow-card)] space-y-3">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Badge
                        variant={PROPERTY_STATUS_VARIANT[previewStatus] || 'verified'}
                        className="text-[10px]"
                      >
                        <span className="fintech-badge-dot" aria-hidden="true" />
                        {previewStatus}
                      </Badge>
                      <Badge variant="beige" className="text-[10px] uppercase">
                        {editingProperty.type || 'residential'}
                      </Badge>
                      <Badge variant="outline" className="text-[10px]">
                        {editingProperty.possessionType || 'Physical'} Possession
                      </Badge>
                    </div>

                    <div className="flex items-baseline justify-between gap-2">
                      <h3 className="font-serif text-lg font-semibold text-foreground leading-snug">
                        {editingProperty.title || 'Untitled Property'}
                      </h3>
                      <span className="shrink-0 tabular-nums text-sm font-semibold text-foreground">
                        {editingProperty.reserve && Number.isFinite(Number(editingProperty.reserve))
                          ? formatPriceShort(Number(editingProperty.reserve))
                          : '—'}
                      </span>
                    </div>

                    <div className="space-y-1 text-xs text-muted-foreground">
                      <p className="flex items-center gap-1.5">
                        <span className="material-icons-outlined size-3.5 shrink-0 text-brand-dusty-hover" aria-hidden="true">room</span>
                        <span className="truncate">
                          {formatLocation(editingProperty.locality) || editingProperty.address || 'Location not set'}
                        </span>
                      </p>
                      <p className="flex items-center gap-1.5">
                        <span className="material-icons-outlined size-3.5 shrink-0 text-brand-dusty-hover" aria-hidden="true">apartment</span>
                        <span className="truncate">
                          {editingProperty.bank || 'Bank not set'}
                          {editingProperty.branch ? ` · ${editingProperty.branch}` : ''}
                        </span>
                      </p>
                    </div>

                    <div className="grid grid-cols-2 gap-2 rounded-lg border border-brand-beige-border/80 bg-brand-beige/45 dark:border-border dark:bg-card-subtle px-3 py-2 text-xs">
                      <div>
                        <span className="text-[10px] uppercase tracking-wider text-muted-foreground block">EMD</span>
                        <span className="tabular-nums font-medium text-foreground">
                          {editingProperty.emd && Number.isFinite(Number(editingProperty.emd))
                            ? formatPriceShort(Number(editingProperty.emd))
                            : '—'}
                        </span>
                      </div>
                      <div>
                        <span className="text-[10px] uppercase tracking-wider text-muted-foreground block">Auction Date</span>
                        <span className="tabular-nums font-medium text-foreground">
                          {editingProperty.auctionDateIso ? String(editingProperty.auctionDateIso).slice(0, 10) : 'TBA'}
                        </span>
                      </div>
                    </div>

                    {editingProperty.desc && (
                      <p className="text-xs leading-relaxed text-muted-foreground line-clamp-3">
                        {editingProperty.desc}
                      </p>
                    )}
                  </div>
                </div>

                {/* RIGHT: ALL EDITABLE FIELDS */}
                <form onSubmit={handleSaveEdit} className="space-y-5">
                  {/* Section 1: Property & Status */}
                  <div className="space-y-3">
                    <h3 className="text-[11px] font-semibold uppercase tracking-wider text-brand-navy border-b border-border pb-1.5">
                      Property &amp; Status
                    </h3>
                    <div className="grid gap-3 sm:grid-cols-6">
                      <div className="space-y-1.5 sm:col-span-4">
                        <Label htmlFor="edit-title">Property Title</Label>
                        <Input
                          id="edit-title"
                          value={editingProperty.title || ''}
                          onChange={(e) => setEditingProperty({ ...editingProperty, title: e.target.value })}
                          required
                        />
                      </div>
                      <div className="space-y-1.5 sm:col-span-2">
                        <Label htmlFor="edit-status">Status</Label>
                        <Select
                          value={
                            !isSuperAdmin && editingProperty.status === 'PUBLISHED'
                              ? 'PENDING_ADMIN_APPROVAL'
                              : editingProperty.status || (isSuperAdmin ? 'PUBLISHED' : 'PENDING_ADMIN_APPROVAL')
                          }
                          onValueChange={(val) => setEditingProperty({ ...editingProperty, status: val })}
                        >
                          <SelectTrigger id="edit-status" className="w-full">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            {isSuperAdmin && <SelectItem value="PUBLISHED">PUBLISHED (Live Site)</SelectItem>}
                            <SelectItem value="PENDING_ADMIN_APPROVAL">PENDING_ADMIN_APPROVAL</SelectItem>
                            <SelectItem value="PENDING_STAFF_REVIEW">PENDING_STAFF_REVIEW</SelectItem>
                            <SelectItem value="PENDING_REVIEW">PENDING_REVIEW</SelectItem>
                            <SelectItem value="NEEDS_MANUAL_REVIEW">NEEDS_MANUAL_REVIEW</SelectItem>
                            <SelectItem value="HIDDEN">HIDDEN</SelectItem>
                            <SelectItem value="ARCHIVED">ARCHIVED</SelectItem>
                            <SelectItem value="REJECTED">REJECTED</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                      <div className="space-y-1.5 sm:col-span-2">
                        <Label htmlFor="edit-type">Property Type</Label>
                        <Select
                          value={editingProperty.type || 'residential'}
                          onValueChange={(val) => setEditingProperty({ ...editingProperty, type: val })}
                        >
                          <SelectTrigger id="edit-type" className="w-full">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="residential">Residential</SelectItem>
                            <SelectItem value="commercial">Commercial</SelectItem>
                            <SelectItem value="land">Land / Plot</SelectItem>
                            <SelectItem value="industrial">Industrial</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                      <div className="space-y-1.5 sm:col-span-2">
                        <Label htmlFor="edit-possession">Possession</Label>
                        <Select
                          value={editingProperty.possessionType || 'Physical'}
                          onValueChange={(val) => setEditingProperty({ ...editingProperty, possessionType: val })}
                        >
                          <SelectTrigger id="edit-possession" className="w-full">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="Physical">Physical</SelectItem>
                            <SelectItem value="Symbolic">Symbolic</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                      <div className="space-y-1.5 sm:col-span-1">
                        <Label htmlFor="edit-beds">Beds</Label>
                        <Input
                          id="edit-beds"
                          type="number"
                          value={editingProperty.beds ?? ''}
                          onChange={(e) => setEditingProperty({ ...editingProperty, beds: e.target.value })}
                        />
                      </div>
                      <div className="space-y-1.5 sm:col-span-1">
                        <Label htmlFor="edit-baths">Baths</Label>
                        <Input
                          id="edit-baths"
                          type="number"
                          value={editingProperty.baths ?? ''}
                          onChange={(e) => setEditingProperty({ ...editingProperty, baths: e.target.value })}
                        />
                      </div>
                    </div>
                  </div>

                  {/* Section 2: Bank & Officer */}
                  <div className="space-y-3">
                    <h3 className="text-[11px] font-semibold uppercase tracking-wider text-brand-navy border-b border-border pb-1.5">
                      Bank &amp; Officer Details
                    </h3>
                    <div className="grid gap-3 sm:grid-cols-6">
                      <div className="space-y-1.5 sm:col-span-2">
                        <Label htmlFor="edit-bank">Bank Name</Label>
                        <Input
                          id="edit-bank"
                          value={editingProperty.bank || ''}
                          onChange={(e) => setEditingProperty({ ...editingProperty, bank: e.target.value })}
                        />
                      </div>
                      <div className="space-y-1.5 sm:col-span-2">
                        <Label htmlFor="edit-branch">Branch</Label>
                        <Input
                          id="edit-branch"
                          value={editingProperty.branch || ''}
                          onChange={(e) => setEditingProperty({ ...editingProperty, branch: e.target.value })}
                        />
                      </div>
                      <div className="space-y-1.5 sm:col-span-2">
                        <Label htmlFor="edit-asset-code">Asset / Patta Code</Label>
                        <Input
                          id="edit-asset-code"
                          value={editingProperty.assetCode || ''}
                          onChange={(e) => setEditingProperty({ ...editingProperty, assetCode: e.target.value })}
                        />
                      </div>
                      <div className="space-y-1.5 sm:col-span-3">
                        <Label htmlFor="edit-officer">Authorized Officer</Label>
                        <Input
                          id="edit-officer"
                          value={editingProperty.officer || ''}
                          onChange={(e) => setEditingProperty({ ...editingProperty, officer: e.target.value })}
                        />
                      </div>
                      <div className="space-y-1.5 sm:col-span-3">
                        <Label htmlFor="edit-contact">Contact Phone</Label>
                        <Input
                          id="edit-contact"
                          value={editingProperty.contact || ''}
                          onChange={(e) => setEditingProperty({ ...editingProperty, contact: e.target.value })}
                        />
                      </div>
                    </div>
                  </div>

                  {/* Section 3: Location */}
                  <div className="space-y-3">
                    <h3 className="text-[11px] font-semibold uppercase tracking-wider text-brand-navy border-b border-border pb-1.5">
                      Location Details
                    </h3>
                    <div className="grid gap-3 sm:grid-cols-6">
                      <div className="space-y-1.5 sm:col-span-2">
                        <Label htmlFor="edit-locality">Locality</Label>
                        <Input
                          id="edit-locality"
                          value={editingProperty.locality || ''}
                          onChange={(e) => setEditingProperty({ ...editingProperty, locality: e.target.value })}
                        />
                      </div>
                      <div className="space-y-1.5 sm:col-span-2">
                        <Label htmlFor="edit-district">District</Label>
                        <Input
                          id="edit-district"
                          value={editingProperty.district || ''}
                          onChange={(e) => setEditingProperty({ ...editingProperty, district: e.target.value })}
                        />
                      </div>
                      <div className="space-y-1.5 sm:col-span-2">
                        <Label htmlFor="edit-pincode">Pincode</Label>
                        <Input
                          id="edit-pincode"
                          value={editingProperty.pincode || ''}
                          onChange={(e) => setEditingProperty({ ...editingProperty, pincode: e.target.value })}
                        />
                      </div>
                      <div className="space-y-1.5 sm:col-span-6">
                        <Label htmlFor="edit-address">Full Address</Label>
                        <Input
                          id="edit-address"
                          value={editingProperty.address || ''}
                          onChange={(e) => setEditingProperty({ ...editingProperty, address: e.target.value })}
                        />
                      </div>
                    </div>
                  </div>

                  {/* Section 4: Pricing, Area & Dates */}
                  <div className="space-y-3">
                    <h3 className="text-[11px] font-semibold uppercase tracking-wider text-brand-navy border-b border-border pb-1.5">
                      Pricing, Area &amp; Dates
                    </h3>
                    <div className="grid gap-3 grid-cols-2 sm:grid-cols-4">
                      <div className="space-y-1.5">
                        <Label htmlFor="edit-reserve">Reserve Price (INR)</Label>
                        <Input
                          id="edit-reserve"
                          type="number"
                          value={editingProperty.reserve ?? ''}
                          onChange={(e) => setEditingProperty({ ...editingProperty, reserve: e.target.value })}
                        />
                      </div>
                      <div className="space-y-1.5">
                        <Label htmlFor="edit-emd">EMD Amount (INR)</Label>
                        <Input
                          id="edit-emd"
                          type="number"
                          value={editingProperty.emd ?? ''}
                          onChange={(e) => setEditingProperty({ ...editingProperty, emd: e.target.value })}
                        />
                      </div>
                      <div className="space-y-1.5">
                        <Label htmlFor="edit-increment">Bid Increment</Label>
                        <Input
                          id="edit-increment"
                          type="number"
                          value={editingProperty.increment ?? ''}
                          onChange={(e) => setEditingProperty({ ...editingProperty, increment: e.target.value })}
                        />
                      </div>
                      <div className="space-y-1.5">
                        <Label htmlFor="edit-area">Area (sq.ft)</Label>
                        <Input
                          id="edit-area"
                          type="number"
                          value={editingProperty.area ?? ''}
                          onChange={(e) => setEditingProperty({ ...editingProperty, area: e.target.value })}
                        />
                      </div>
                      <div className="space-y-1.5">
                        <Label htmlFor="edit-builtup">Built-up Area</Label>
                        <Input
                          id="edit-builtup"
                          value={editingProperty.builtUpArea || ''}
                          onChange={(e) => setEditingProperty({ ...editingProperty, builtUpArea: e.target.value })}
                        />
                      </div>
                      <div className="space-y-1.5">
                        <Label htmlFor="edit-auction-date">Auction Date</Label>
                        <Input
                          id="edit-auction-date"
                          value={editingProperty.auctionDateIso || ''}
                          onChange={(e) =>
                            setEditingProperty({ ...editingProperty, auctionDateIso: e.target.value })
                          }
                          placeholder="2026-12-15T11:00:00+05:30"
                        />
                      </div>
                      <div className="space-y-1.5 sm:col-span-2">
                        <Label htmlFor="edit-emd-date">EMD Last Date</Label>
                        <Input
                          id="edit-emd-date"
                          value={editingProperty.emdLastDate || ''}
                          onChange={(e) => setEditingProperty({ ...editingProperty, emdLastDate: e.target.value })}
                        />
                      </div>
                    </div>
                  </div>

                  {/* Section 5: Media, Video, PDF & Docs */}
                  <div className="space-y-3">
                    <h3 className="text-[11px] font-semibold uppercase tracking-wider text-brand-navy border-b border-border pb-1.5">
                      Media, Video, PDF &amp; Documents
                    </h3>
                    <div className="grid gap-3 sm:grid-cols-3">
                      <div className="space-y-1.5">
                        <Label htmlFor="edit-video">Video URL</Label>
                        <Input
                          id="edit-video"
                          value={editingProperty.videoUrl || ''}
                          onChange={(e) => setEditingProperty({ ...editingProperty, videoUrl: e.target.value })}
                          placeholder="https://youtube.com/watch?v=..."
                        />
                      </div>
                      <div className="space-y-1.5">
                        <Label htmlFor="edit-source-url">Source PDF URL</Label>
                        <Input
                          id="edit-source-url"
                          value={editingProperty.sourceUrl || ''}
                          onChange={(e) => setEditingProperty({ ...editingProperty, sourceUrl: e.target.value })}
                        />
                      </div>
                      <div className="space-y-1.5">
                        <Label htmlFor="edit-bidding-url">Bidding Portal URL</Label>
                        <Input
                          id="edit-bidding-url"
                          value={editingProperty.biddingPortalUrl || ''}
                          onChange={(e) =>
                            setEditingProperty({ ...editingProperty, biddingPortalUrl: e.target.value })
                          }
                        />
                      </div>
                    </div>

                    <div className="grid gap-3 sm:grid-cols-2">
                      <div className="space-y-1.5">
                        <Label htmlFor="edit-images">Image URLs (one per line or comma-separated)</Label>
                        <textarea
                          id="edit-images"
                          rows={2}
                          value={editingProperty.imagesText || ''}
                          onChange={(e) => setEditingProperty({ ...editingProperty, imagesText: e.target.value })}
                          className={`${adminTextareaClass} text-xs`}
                        />
                      </div>
                      <div className="space-y-1.5">
                        <Label htmlFor="edit-docs">Document URLs (.docx / .pdf, one per line)</Label>
                        <textarea
                          id="edit-docs"
                          rows={2}
                          value={editingProperty.docsText || ''}
                          onChange={(e) => setEditingProperty({ ...editingProperty, docsText: e.target.value })}
                          placeholder="https://.../title-deed.docx"
                          className={`${adminTextareaClass} text-xs`}
                        />
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <Label htmlFor="edit-desc">Description</Label>
                      <textarea
                        id="edit-desc"
                        rows={2}
                        value={editingProperty.desc || ''}
                        onChange={(e) => setEditingProperty({ ...editingProperty, desc: e.target.value })}
                        className={adminTextareaClass}
                      />
                    </div>
                  </div>

                  {/* Section 6: Legal & Verification Check */}
                  <div className="rounded-xl border border-border bg-card-subtle p-4 space-y-3">
                    <h3 className="text-[11px] font-semibold uppercase tracking-wider text-brand-navy border-b border-border pb-1.5">
                      Legal &amp; Verification Check
                    </h3>
                    <label className="flex items-center gap-2.5 text-sm font-medium text-foreground cursor-pointer">
                      <input
                        type="checkbox"
                        checked={Boolean(editingProperty.legalCheckOk)}
                        onChange={(e) => setEditingProperty({ ...editingProperty, legalCheckOk: e.target.checked })}
                        className="size-4 rounded border-input accent-primary"
                      />
                      <span>Legal &amp; Document Check OK (Title, SARFAESI Notice, Reserve &amp; Survey Verified)</span>
                    </label>
                    <div className="space-y-1.5">
                      <Label htmlFor="edit-review-notes">Legal / Verification Notes (Internal for Admin)</Label>
                      <textarea
                        id="edit-review-notes"
                        rows={2}
                        value={editingProperty.reviewNotes || ''}
                        onChange={(e) => setEditingProperty({ ...editingProperty, reviewNotes: e.target.value })}
                        placeholder="e.g., EC clear, physical possession confirmed, notice PDF matches reserve price."
                        className={adminTextareaClass}
                      />
                    </div>
                  </div>

                  <DialogFooter className="border-t border-border pt-4">
                    <Button type="button" variant="outline" onClick={() => setEditingProperty(null)}>
                      Cancel
                    </Button>
                    <Button type="submit">
                      {!isSuperAdmin && editingProperty.status === 'PENDING_ADMIN_APPROVAL'
                        ? 'Save & Send to Admin'
                        : 'Save Changes'}
                    </Button>
                  </DialogFooter>
                </form>
              </div>
            );
          })()}
        </DialogContent>
      </Dialog>

      {/* Staff: Send to Admin Confirmation Dialog */}
      <Dialog open={Boolean(confirmStaffTarget)} onOpenChange={(open) => { if (!open) setConfirmStaffTarget(null); }}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="font-serif text-xl font-medium">
              {isSuperAdmin ? 'Complete Staff Verification' : 'Send to Admin for Approval'}
            </DialogTitle>
            <DialogDescription>
              Confirm Legal &amp; Document verification for{' '}
              <strong className="text-foreground">{confirmStaffTarget?.title}</strong> before marking it ready for Admin Approval.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3 py-1">
            <label className="flex items-center gap-2.5 rounded-lg border border-border bg-card-subtle p-3 text-sm font-medium text-foreground cursor-pointer">
              <input
                type="checkbox"
                checked={staffCheckOk}
                onChange={(e) => setStaffCheckOk(e.target.checked)}
                className="size-4 rounded border-input accent-primary"
              />
              <span>Legal &amp; Document Check OK</span>
            </label>
            <div className="space-y-1.5">
              <Label htmlFor="staff-notes">Verification &amp; Legal Notes</Label>
              <textarea
                id="staff-notes"
                rows={3}
                value={staffNotes}
                onChange={(e) => setStaffNotes(e.target.value)}
                placeholder="Note legal clearance, encumbrance check, or any caveats for Admin..."
                className={adminTextareaClass}
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setConfirmStaffTarget(null)}>
              Cancel
            </Button>
            <Button
              disabled={!staffCheckOk}
              onClick={() => {
                onVerifyProperty?.(confirmStaffTarget.id, {
                  status: 'PENDING_ADMIN_APPROVAL',
                  review_notes: staffNotes,
                  verification_dimensions: buildPublishedDimensions(confirmStaffTarget, true),
                });
                setConfirmStaffTarget(null);
              }}
            >
              <span className="material-icons-outlined size-3.5" aria-hidden="true">send</span>
              {isSuperAdmin ? 'Mark Ready for Admin' : 'Send to Admin'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Verify & Publish Confirmation Dialog (SUPER_ADMIN only) */}
      <Dialog open={Boolean(confirmVerifyTarget)} onOpenChange={(open) => { if (!open) setConfirmVerifyTarget(null); }}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="font-serif text-xl font-medium">Approve &amp; Publish Listing</DialogTitle>
            <DialogDescription>
              Confirm business approval to publish{' '}
              <strong className="text-foreground">{confirmVerifyTarget?.title}</strong> to the live customer marketplace.
            </DialogDescription>
          </DialogHeader>
          {confirmVerifyTarget?.reviewNotes && (
            <div className="rounded-lg border border-brand-navy-border bg-brand-navy-soft/65 p-3.5 text-xs">
              <p className="font-semibold text-brand-navy mb-1">Staff Legal / Verification Notes</p>
              <p className="text-foreground leading-relaxed">{confirmVerifyTarget.reviewNotes}</p>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setConfirmVerifyTarget(null)}>
              Cancel
            </Button>
            <Button
              onClick={() => {
                onVerifyProperty?.(confirmVerifyTarget.id, {
                  status: 'PUBLISHED',
                  verification_dimensions: buildPublishedDimensions(confirmVerifyTarget),
                });
                setConfirmVerifyTarget(null);
                setActiveTab('published');
              }}
            >
              <span className="material-icons-outlined size-3.5" aria-hidden="true">verified_user</span>
              Confirm &amp; Publish
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Delete Confirmation Dialog */}
      <Dialog open={Boolean(confirmDeleteTarget)} onOpenChange={(open) => { if (!open) setConfirmDeleteTarget(null); }}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="font-serif text-xl font-medium">Delete Listing</DialogTitle>
            <DialogDescription>
              Permanently delete <strong className="text-foreground">{confirmDeleteTarget?.title}</strong>?
              This action cannot be undone.
            </DialogDescription>
          </DialogHeader>
          <div className="flex items-start gap-2.5 rounded-lg border border-destructive-border bg-destructive-soft px-3.5 py-2.5 text-xs text-destructive-soft-foreground">
            <span className="material-icons-outlined size-4 shrink-0 mt-0.5" aria-hidden="true">warning_amber</span>
            <span>This removes the auction notice and all associated verification metadata from the desk.</span>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setConfirmDeleteTarget(null)}>
              Cancel
            </Button>
            <Button
              variant="destructive"
              onClick={() => {
                onDeleteProperty?.(confirmDeleteTarget.id);
                setConfirmDeleteTarget(null);
              }}
            >
              Delete Listing
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* PDF Stream Modal */}
      <Dialog open={Boolean(pdfModalData)} onOpenChange={(open) => { if (!open) handleClosePdfViewer(); }}>
        <DialogContent className="sm:max-w-3xl h-[80vh] flex flex-col">
          <DialogHeader className="border-b border-border pb-3">
            <DialogTitle className="font-serif text-lg font-medium">
              {pdfModalData?.property?.title} · Notice PDF
            </DialogTitle>
          </DialogHeader>
          {pdfModalData?.isLoading ? (
            <div className="flex-1 flex items-center justify-center rounded-lg border border-border bg-card-subtle text-sm text-muted-foreground">
              Streaming authenticated PDF notice...
            </div>
          ) : pdfModalData?.error ? (
            <div className="flex-1 flex items-center justify-center rounded-lg border border-destructive-border bg-destructive-soft px-4 text-sm text-destructive-soft-foreground">
              {pdfModalData.error}
            </div>
          ) : (
            <iframe
              src={pdfModalData?.blobUrl}
              title="Official Notice PDF"
              className="flex-1 w-full rounded-lg border border-border bg-card"
            />
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
