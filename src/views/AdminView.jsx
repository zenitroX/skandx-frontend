import React, { useState, useRef, useEffect, useMemo } from 'react';
import {
  CheckCircle2,
  Edit3,
  Eye,
  EyeOff,
  FileText,
  LayoutDashboard,
  LogOut,
  Play,
  RefreshCw,
  Search,
  ShieldCheck,
  SlidersHorizontal,
  Terminal,
  Trash2,
  User,
  Users,
  Clock,
  ExternalLink,
  X,
  ChevronLeft,
  ChevronRight,
  Image as ImageIcon,
  Video,
  MapPin,
  Building2,
  Send,
  Ban,
  UserPlus,
  FileCheck2,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import StaffWorkspace from './StaffWorkspace';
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
  createAdminUserApi,
  updateAdminUserApi,
} from '../data/api';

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
  CLOSED: 'border-border bg-secondary text-muted-foreground',
};

const PROPERTY_STATUS_BADGE = {
  PUBLISHED: 'border-verified-border bg-verified-soft text-verified-foreground',
  PENDING_REVIEW: 'border-pending-border bg-pending-soft text-pending-foreground',
  NEEDS_MANUAL_REVIEW: 'border-pending-border bg-pending-soft text-pending-foreground',
  PENDING_STAFF_REVIEW: 'border-pending-border bg-pending-soft text-pending-foreground',
  needs_review: 'border-pending-border bg-pending-soft text-pending-foreground',
  PENDING_ADMIN_APPROVAL: 'border-indigo-border bg-indigo-soft text-indigo-foreground',
  ARCHIVED: 'border-border bg-secondary text-muted-foreground',
  HIDDEN: 'border-border bg-secondary text-muted-foreground',
  REJECTED: 'border-destructive-border bg-destructive-soft text-destructive',
};

const SCRAPE_RUN_STATUS_BADGE = {
  completed: 'border-verified-border bg-verified-soft text-verified-foreground',
  running: 'border-info-border bg-info-soft text-info-foreground',
  queued: 'border-info-border bg-info-soft text-info-foreground',
  blocked: 'border-pending-border bg-pending-soft text-pending-foreground',
  login_required: 'border-pending-border bg-pending-soft text-pending-foreground',
  failed: 'border-destructive-border bg-destructive-soft text-destructive',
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

  const [internalTab, setInternalTab] = useState(isSuperAdmin ? 'dashboard' : 'verification');
  const activeTab = controlledTab !== undefined ? controlledTab : internalTab;
  const setActiveTab = controlledSetTab || setInternalTab;

  useEffect(() => {
    if (!isSuperAdmin && !['verification', 'leads', 'profile'].includes(activeTab)) {
      setActiveTab('verification');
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
  const scraperTemplates = templateCatalog?.templates || [];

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

  const navItems = isSuperAdmin
    ? [
        { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
        { id: 'verification', label: 'Admin Approval', icon: ShieldCheck },
        { id: 'published', label: 'Published Properties', icon: CheckCircle2 },
        { id: 'leads', label: 'Buyer Leads', icon: Users },
        { id: 'team', label: 'Staff & Team', icon: UserPlus },
        { id: 'scrapers', label: 'Crawler', icon: Terminal },
        { id: 'staff-workspace', label: 'Staff Workspace', icon: FileCheck2 },
      ]
    : [
        { id: 'verification', label: 'Staff Verification', icon: FileCheck2 },
        { id: 'leads', label: 'Buyer Leads', icon: Users },
        { id: 'profile', label: 'My Profile', icon: User },
      ];

  const kpiCards = [
    { label: 'Admin Approval Queue', value: adminApprovalProperties.length, targetTab: 'verification' },
    { label: 'Staff Verification Pending', value: staffPendingProperties.length, targetTab: 'verification' },
    { label: 'Published Live', value: publishedProperties.length, targetTab: 'published' },
    { label: 'Buyer Leads', value: leads.length, targetTab: 'leads' },
  ];

  return (
    <div className="bg-background text-foreground grid lg:grid-cols-[220px_1fr] lg:h-[calc(100dvh-3rem)] lg:overflow-hidden">
      {/* Left Vertical Navigation Sidebar (Non-scrollable / Locked) */}
      <aside className="border-b lg:border-b-0 lg:border-r border-border bg-card flex flex-col justify-between lg:h-full lg:overflow-hidden">
        <div className="p-3 space-y-3">
          <div className="px-2">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
              Operations
            </p>
          </div>
          <nav className="flex flex-wrap gap-1 lg:flex-col" aria-label="Admin sections">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  aria-current={active ? 'page' : undefined}
                  className={`flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-[13px] transition-colors ${
                    active
                      ? 'bg-secondary text-foreground font-semibold'
                      : 'font-medium text-muted-foreground hover:bg-secondary/60 hover:text-foreground'
                  }`}
                >
                  <Icon className="size-4 shrink-0" />
                  <span className="whitespace-nowrap truncate">{item.label}</span>
                </button>
              );
            })}
          </nav>
        </div>

        <div className="hidden lg:block border-t border-border p-3 space-y-1.5">
          {onSwitchToCustomer && (
            <button
              type="button"
              onClick={onSwitchToCustomer}
              className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-[13px] font-medium text-muted-foreground hover:bg-secondary/60 hover:text-foreground transition-colors"
            >
              <ExternalLink className="size-4 shrink-0" />
              <span>Customer Site</span>
            </button>
          )}
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button
                type="button"
                className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 bg-secondary/40 hover:bg-secondary/70 transition-colors text-left"
              >
                <div className="flex size-7 shrink-0 items-center justify-center rounded-full border border-border bg-card text-xs font-semibold text-foreground">
                  {(adminSession?.name || 'CA').slice(0, 2).toUpperCase()}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-semibold text-foreground truncate">
                    {adminSession?.name || (isSuperAdmin ? 'Chief Auction Officer' : 'Verification Staff')}
                  </p>
                  <p className="text-[11px] text-muted-foreground truncate">
                    {isSuperAdmin ? 'Business Admin' : userRole}
                  </p>
                </div>
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent side="top" align="start" className="w-60 rounded-xl p-1.5">
              <div className="flex items-center gap-3 px-2.5 py-2">
                <div className="flex size-9 shrink-0 items-center justify-center rounded-full bg-secondary text-xs font-semibold text-foreground">
                  {(adminSession?.name || 'CA').slice(0, 2).toUpperCase()}
                </div>
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-foreground truncate">
                    {adminSession?.name || 'Chief Auction Officer'}
                  </p>
                  <p className="text-xs text-muted-foreground truncate">
                    @{adminSession?.username || 'admin'}
                  </p>
                </div>
              </div>
              <DropdownMenuSeparator />
              <DropdownMenuItem
                onClick={() => setActiveTab('profile')}
                className="gap-2.5 rounded-lg py-2"
              >
                <User className="size-4 text-muted-foreground" />
                <span>Profile</span>
              </DropdownMenuItem>
              {onAdminLogout && (
                <DropdownMenuItem
                  onClick={onAdminLogout}
                  className="gap-2.5 rounded-lg py-2"
                >
                  <LogOut className="size-4 text-muted-foreground" />
                  <span>Log out</span>
                </DropdownMenuItem>
              )}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </aside>

      {/* Right Main Content (Scrollable) */}
      <div className="p-4 sm:p-5 lg:p-6 space-y-5 min-w-0 lg:h-full lg:overflow-y-auto overscroll-y-contain">
        {activeTab === 'dashboard' && (
          <div className="border-b border-border pb-4">
            <h1 className="font-serif text-3xl font-medium text-foreground">
              Admin Operations Desk
            </h1>
            <p className="mt-1 text-sm text-muted-foreground">
              Review OCR-extracted auction notices, manage live listings, and monitor scraper runs.
            </p>
          </div>
        )}

        <div className="space-y-5 min-w-0">
            {/* TAB 0: DASHBOARD OVERVIEW */}
            {activeTab === 'dashboard' && (
              <div className="space-y-6">
                <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
                  {kpiCards.map((item) => (
                    <button
                      key={item.label}
                      type="button"
                      onClick={() => setActiveTab(item.targetTab)}
                      className="rounded-md border border-border bg-card px-4 py-3.5 text-left transition-colors hover:border-foreground/30 hover:bg-secondary/30"
                    >
                      <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                        {item.label}
                      </p>
                      <p className="tabular-nums font-serif text-2xl font-medium text-foreground mt-1">
                        {item.value}
                      </p>
                    </button>
                  ))}
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                  <Card className="rounded-lg py-0 gap-0 overflow-hidden">
                    <div className="flex items-center justify-between border-b border-border px-5 py-3.5">
                      <h2 className="font-serif text-lg font-medium text-foreground">
                        Verification Queue Snapshot
                      </h2>
                      <Button variant="ghost" size="xs" onClick={() => setActiveTab('verification')}>
                        View all
                      </Button>
                    </div>
                    <CardContent className="p-4">
                      {pendingProperties.length === 0 ? (
                        <p className="py-6 text-center text-xs text-muted-foreground">
                          Verification queue is clear.
                        </p>
                      ) : (
                        <div className="divide-y divide-border">
                          {pendingProperties.slice(0, 5).map((p) => (
                            <div key={p.id} className="flex items-center justify-between gap-3 py-2.5 text-xs">
                              <div className="min-w-0">
                                <p className="font-medium text-foreground truncate">{p.title}</p>
                                <p className="text-muted-foreground truncate">{formatLocation(p.locality)}</p>
                              </div>
                              <span className="shrink-0 font-semibold tabular-nums text-foreground">
                                {formatPriceShort(p.reserve)}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                    </CardContent>
                  </Card>

                  <Card className="rounded-lg py-0 gap-0 overflow-hidden">
                    <div className="flex items-center justify-between border-b border-border px-5 py-3.5">
                      <h2 className="font-serif text-lg font-medium text-foreground">
                        Recent Published Listings
                      </h2>
                      <Button variant="ghost" size="xs" onClick={() => setActiveTab('published')}>
                        View all
                      </Button>
                    </div>
                    <CardContent className="p-4">
                      {publishedProperties.length === 0 ? (
                        <p className="py-6 text-center text-xs text-muted-foreground">
                          No published listings yet.
                        </p>
                      ) : (
                        <div className="divide-y divide-border">
                          {publishedProperties.slice(0, 5).map((p) => (
                            <div key={p.id} className="flex items-center justify-between gap-3 py-2.5 text-xs">
                              <div className="min-w-0">
                                <p className="font-medium text-foreground truncate">{p.title}</p>
                                <p className="text-muted-foreground truncate">{p.bank}</p>
                              </div>
                              <span className="shrink-0 font-semibold tabular-nums text-foreground">
                                {formatPriceShort(p.reserve)}
                              </span>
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
              <div className="relative flex items-center gap-2">
                <div className="relative flex-1">
                  <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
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
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                    >
                      <X className="size-4" />
                    </button>
                  )}
                </div>

                <div className="relative">
                  <Button
                    type="button"
                    variant={activeFilterCount > 0 ? 'default' : 'outline'}
                    size="default"
                    onClick={() => setFilterOpen((prev) => !prev)}
                    className="gap-2 bg-card text-foreground border-border hover:bg-secondary/60"
                  >
                    <SlidersHorizontal className="size-4" />
                    <span>Filter</span>
                    {activeFilterCount > 0 && (
                      <span className="rounded-full bg-primary text-primary-foreground px-1.5 py-0.5 text-[10px] font-semibold leading-none tabular-nums">
                        {activeFilterCount}
                      </span>
                    )}
                  </Button>

                  {filterOpen && (
                    <div className="absolute right-0 top-full mt-2 z-30 w-80 rounded-xl border border-border bg-card p-4 space-y-3.5">
                      <div className="flex items-center justify-between border-b border-border pb-2.5">
                        <p className="text-sm font-semibold text-foreground">Filter Listings</p>
                        <div className="flex items-center gap-2">
                          {activeFilterCount > 0 && (
                            <button
                              type="button"
                              onClick={() =>
                                setAdminFilters({
                                  bank: 'ALL',
                                  type: 'ALL',
                                  district: 'ALL',
                                  budget: 'ALL',
                                  sort: 'default',
                                })
                              }
                              className="text-xs font-medium text-muted-foreground hover:text-foreground"
                            >
                              Reset
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => setFilterOpen(false)}
                            aria-label="Close filter popup"
                            className="text-muted-foreground hover:text-foreground"
                          >
                            <X className="size-4" />
                          </button>
                        </div>
                      </div>

                      <div className="space-y-1">
                        <Label htmlFor="admin-filter-bank" className="text-xs">Bank</Label>
                        <select
                          id="admin-filter-bank"
                          value={adminFilters.bank}
                          onChange={(e) => setAdminFilters((f) => ({ ...f, bank: e.target.value }))}
                          className="flex h-8 w-full rounded-md border border-input bg-transparent px-2.5 text-xs focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                        >
                          <option value="ALL">All Banks</option>
                          {bankOptions.map((b) => (
                            <option key={b} value={b}>{b}</option>
                          ))}
                        </select>
                      </div>

                      <div className="grid grid-cols-2 gap-2.5">
                        <div className="space-y-1">
                          <Label htmlFor="admin-filter-type" className="text-xs">Asset Type</Label>
                          <select
                            id="admin-filter-type"
                            value={adminFilters.type}
                            onChange={(e) => setAdminFilters((f) => ({ ...f, type: e.target.value }))}
                            className="flex h-8 w-full rounded-md border border-input bg-transparent px-2.5 text-xs focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                          >
                            <option value="ALL">All Types</option>
                            <option value="residential">Residential</option>
                            <option value="commercial">Commercial</option>
                            <option value="land">Land / Plot</option>
                            <option value="industrial">Industrial</option>
                          </select>
                        </div>
                        <div className="space-y-1">
                          <Label htmlFor="admin-filter-district" className="text-xs">District</Label>
                          <select
                            id="admin-filter-district"
                            value={adminFilters.district}
                            onChange={(e) => setAdminFilters((f) => ({ ...f, district: e.target.value }))}
                            className="flex h-8 w-full rounded-md border border-input bg-transparent px-2.5 text-xs focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                          >
                            <option value="ALL">All Districts</option>
                            {districtOptions.map((d) => (
                              <option key={d} value={d}>{d}</option>
                            ))}
                          </select>
                        </div>
                      </div>

                      <div className="grid grid-cols-2 gap-2.5">
                        <div className="space-y-1">
                          <Label htmlFor="admin-filter-budget" className="text-xs">Reserve Price</Label>
                          <select
                            id="admin-filter-budget"
                            value={adminFilters.budget}
                            onChange={(e) => setAdminFilters((f) => ({ ...f, budget: e.target.value }))}
                            className="flex h-8 w-full rounded-md border border-input bg-transparent px-2.5 text-xs focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                          >
                            <option value="ALL">Any Budget</option>
                            <option value="under25">Under ₹25L</option>
                            <option value="25to75">₹25L – ₹75L</option>
                            <option value="75to2cr">₹75L – ₹2 Cr</option>
                            <option value="above2cr">Above ₹2 Cr</option>
                          </select>
                        </div>
                        <div className="space-y-1">
                          <Label htmlFor="admin-filter-sort" className="text-xs">Sort By</Label>
                          <select
                            id="admin-filter-sort"
                            value={adminFilters.sort}
                            onChange={(e) => setAdminFilters((f) => ({ ...f, sort: e.target.value }))}
                            className="flex h-8 w-full rounded-md border border-input bg-transparent px-2.5 text-xs focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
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
            )}

            {activeTab === 'staff-workspace' && isSuperAdmin && <StaffWorkspace onConfirmed={onCandidateConfirmed} />}

            {/* TAB 1: VERIFICATION QUEUE (Staff) / ADMIN APPROVAL QUEUE (Admin) */}
            {activeTab === 'verification' && (
              <Card className="rounded-lg py-0 gap-0 overflow-hidden">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-5 py-4">
                  <div>
                    <h2 className="font-serif text-xl font-medium text-foreground">
                      {isSuperAdmin ? 'Admin Approval Queue' : 'Staff Verification Queue'}
                    </h2>
                    <p className="text-xs text-muted-foreground mt-0.5">
                      {isSuperAdmin
                        ? 'Review properties verified by Staff (legal & detail check), then Publish to live site or Hold/Reject.'
                        : 'Verify scraped notices, fix property details, complete Legal & Document Check, and send to Admin.'}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {(isSuperAdmin
                      ? [
                          { id: 'admin_approval', label: `Ready for Admin (${adminApprovalProperties.length})` },
                          { id: 'staff_pending', label: `With Staff (${staffPendingProperties.length})` },
                          { id: 'held', label: `Held / Rejected (${heldRejectedProperties.length})` },
                          { id: 'all', label: `All (${pendingProperties.length})` },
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
                        variant={queueFilter === qTab.id ? 'default' : 'outline'}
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
                      <TableHead className="w-12">#</TableHead>
                      <TableHead>Property</TableHead>
                      <TableHead>Bank</TableHead>
                      <TableHead>Reserve</TableHead>
                      <TableHead>Legal / Notes</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead className="text-right">Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filteredPending.length === 0 ? (
                      <TableRow>
                        <TableCell colSpan={7} className="py-10 text-center text-sm text-muted-foreground">
                          {isSuperAdmin && queueFilter === 'admin_approval'
                            ? 'No properties awaiting final Admin approval.'
                            : 'Verification queue is clear.'}
                        </TableCell>
                      </TableRow>
                    ) : (
                      filteredPending.map((prop, idx) => {
                        const statusKey = prop.status || 'PENDING_REVIEW';
                        const legalOk = prop.verificationDimensions?.legal_title_checked?.status === 'COMPLETED';
                        return (
                          <TableRow key={prop.id}>
                            <TableCell className="tabular-nums text-xs text-muted-foreground">
                              {idx + 1}
                            </TableCell>
                            <TableCell className="max-w-xs">
                              <p className="font-medium text-foreground truncate">{prop.title}</p>
                              <p className="text-xs text-muted-foreground truncate">
                                {formatLocation(prop.locality) || 'Tamil Nadu'} · {formatScrapedAt(prop)}
                              </p>
                            </TableCell>
                            <TableCell className="text-xs text-muted-foreground">{prop.bank}</TableCell>
                            <TableCell className="tabular-nums text-xs font-medium text-foreground">
                              {prop.reserve ? formatPriceShort(prop.reserve) : '—'}
                            </TableCell>
                            <TableCell className="max-w-[200px] text-xs">
                              {legalOk ? (
                                <span className="inline-flex items-center gap-1 text-verified font-medium">
                                  <FileCheck2 className="size-3.5 shrink-0" />
                                  Legal OK
                                </span>
                              ) : (
                                <span className="text-muted-foreground">Pending Legal Check</span>
                              )}
                              {prop.reviewNotes && (
                                <p className="text-[11px] text-muted-foreground truncate mt-0.5" title={prop.reviewNotes}>
                                  {prop.reviewNotes}
                                </p>
                              )}
                            </TableCell>
                            <TableCell>
                              <Badge
                                variant="outline"
                                className={`text-[11px] ${PROPERTY_STATUS_BADGE[statusKey] || PROPERTY_STATUS_BADGE.PENDING_REVIEW}`}
                              >
                                {statusKey}
                              </Badge>
                            </TableCell>
                            <TableCell className="text-right">
                              <div className="inline-flex items-center gap-1.5">
                                {(prop.source_pdf_url || prop.sourcePdfUrl || prop.sourceUrl) && (
                                  <Button variant="ghost" size="xs" onClick={() => handleOpenPdfViewer(prop)}>
                                    <FileText className="size-3.5" />
                                    PDF
                                  </Button>
                                )}
                                <Button
                                  variant="outline"
                                  size="xs"
                                  onClick={() => {
                                    setPreviewTab('photos');
                                    setPreviewImgIdx(0);
                                    setEditingProperty({
                                      ...prop,
                                      legalCheckOk: legalOk,
                                      reviewNotes: prop.reviewNotes || '',
                                      imagesText: Array.isArray(prop.images) ? prop.images.join('\n') : '',
                                      docsText: Array.isArray(prop.docs) ? prop.docs.join('\n') : '',
                                    });
                                  }}
                                >
                                  <Edit3 className="size-3.5" />
                                  Edit
                                </Button>
                                {isSuperAdmin ? (
                                  <>
                                    <Button size="xs" onClick={() => setConfirmVerifyTarget(prop)}>
                                      <ShieldCheck className="size-3.5" />
                                      Publish
                                    </Button>
                                    <Button
                                      variant="outline"
                                      size="xs"
                                      onClick={() => onVerifyProperty?.(prop.id, { status: 'REJECTED' })}
                                      title="Hold / Reject listing"
                                    >
                                      <Ban className="size-3.5" />
                                      Hold
                                    </Button>
                                    <Button
                                      variant="ghost"
                                      size="xs"
                                      onClick={() => setConfirmDeleteTarget(prop)}
                                      className="text-destructive hover:bg-destructive-soft hover:text-destructive"
                                      aria-label="Delete listing"
                                    >
                                      <Trash2 className="size-3.5" />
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
                                      <Send className="size-3.5" />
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
              <Card className="rounded-lg py-0 gap-0 overflow-hidden">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-5 py-4">
                  <div>
                    <h2 className="font-serif text-xl font-medium text-foreground">
                      Published Properties
                    </h2>
                    <p className="text-xs text-muted-foreground mt-0.5">
                      Live listings visible on the customer marketplace.
                    </p>
                  </div>
                  <Badge variant="outline" className="border-verified-border bg-verified-soft text-verified-foreground tabular-nums">
                    {filteredPublished.length} Published
                  </Badge>
                </div>

                <Table>
                  <TableHeader>
                    <TableRow className="hover:bg-transparent">
                      <TableHead className="w-12">#</TableHead>
                      <TableHead>Property</TableHead>
                      <TableHead>Bank</TableHead>
                      <TableHead>Reserve</TableHead>
                      <TableHead>Scraped</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead className="text-right">Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filteredPublished.length === 0 ? (
                      <TableRow>
                        <TableCell colSpan={7} className="py-10 text-center text-sm text-muted-foreground">
                          No published listings match your search.
                        </TableCell>
                      </TableRow>
                    ) : (
                      filteredPublished.map((prop, idx) => (
                        <TableRow key={prop.id}>
                          <TableCell className="tabular-nums text-xs text-muted-foreground">
                            {idx + 1}
                          </TableCell>
                          <TableCell className="max-w-xs">
                            <p className="font-medium text-foreground truncate">{prop.title}</p>
                            <p className="text-xs text-muted-foreground truncate">
                              {formatLocation(prop.locality) || 'Tamil Nadu'}
                            </p>
                          </TableCell>
                          <TableCell className="text-xs text-muted-foreground">{prop.bank}</TableCell>
                          <TableCell className="tabular-nums text-xs font-medium text-foreground">
                            {prop.reserve ? formatPriceShort(prop.reserve) : '—'}
                          </TableCell>
                          <TableCell className="text-xs text-muted-foreground whitespace-nowrap tabular-nums">
                            {formatScrapedAt(prop)}
                          </TableCell>
                          <TableCell>
                            <Badge variant="outline" className={PROPERTY_STATUS_BADGE.PUBLISHED}>
                              PUBLISHED
                            </Badge>
                          </TableCell>
                          <TableCell className="text-right">
                            <div className="inline-flex items-center gap-1.5">
                              <Button variant="ghost" size="xs" onClick={() => onViewProperty?.(prop.id)}>
                                <Eye className="size-3.5" />
                                View
                              </Button>
                              <Button
                                variant="outline"
                                size="xs"
                                onClick={() => {
                                  setPreviewTab('photos');
                                  setPreviewImgIdx(0);
                                  setEditingProperty({
                                    ...prop,
                                    legalCheckOk: prop.verificationDimensions?.legal_title_checked?.status === 'COMPLETED',
                                    reviewNotes: prop.reviewNotes || '',
                                    imagesText: Array.isArray(prop.images) ? prop.images.join('\n') : '',
                                    docsText: Array.isArray(prop.docs) ? prop.docs.join('\n') : '',
                                  });
                                }}
                              >
                                <Edit3 className="size-3.5" />
                                Edit
                              </Button>
                              <Button
                                variant="outline"
                                size="xs"
                                onClick={() => onVerifyProperty?.(prop.id, { status: 'ARCHIVED' })}
                                title="Hide / Unpublish listing"
                              >
                                <EyeOff className="size-3.5" />
                                Hide
                              </Button>
                              <Button
                                variant="ghost"
                                size="xs"
                                onClick={() => setConfirmDeleteTarget(prop)}
                                className="text-destructive hover:bg-destructive-soft hover:text-destructive"
                                title="Delete listing"
                              >
                                <Trash2 className="size-3.5" />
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
              <Card className="rounded-lg py-0 gap-0 overflow-hidden">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-5 py-4">
                  <div>
                    <h2 className="font-serif text-xl font-medium text-foreground">Buyer Leads</h2>
                    <p className="text-xs text-muted-foreground mt-0.5">
                      Track buyer inquiries and update advisory follow-up status.
                    </p>
                  </div>

                  <Select value={leadStatusFilter} onValueChange={setLeadStatusFilter}>
                    <SelectTrigger className="w-48 bg-card">
                      <SelectValue placeholder="Filter by status" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="ALL">All Statuses ({leads.length})</SelectItem>
                      {LEAD_STATUSES.map((st) => (
                        <SelectItem key={st} value={st}>
                          {st}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <Table>
                  <TableHeader>
                    <TableRow className="hover:bg-transparent">
                      <TableHead className="w-12">#</TableHead>
                      <TableHead>Buyer</TableHead>
                      <TableHead>Property</TableHead>
                      <TableHead>Service</TableHead>
                      <TableHead>Status</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filteredLeads.length === 0 ? (
                      <TableRow>
                        <TableCell colSpan={5} className="py-10 text-center text-sm text-muted-foreground">
                          No buyer leads match the selected status filter.
                        </TableCell>
                      </TableRow>
                    ) : (
                      filteredLeads.map((lead, idx) => {
                        const status = lead.status || 'REQUEST_RECEIVED';
                        return (
                          <TableRow key={lead.id}>
                            <TableCell className="tabular-nums text-xs text-muted-foreground">
                              {idx + 1}
                            </TableCell>
                            <TableCell>
                              <p className="font-medium text-foreground">{lead.customerName}</p>
                              <p className="tabular-nums text-xs text-muted-foreground">
                                {lead.phone} {lead.email ? `· ${lead.email}` : ''}
                              </p>
                            </TableCell>
                            <TableCell className="text-xs text-muted-foreground max-w-xs truncate">
                              {lead.propertyTitle}
                            </TableCell>
                            <TableCell className="text-xs text-muted-foreground">
                              {lead.inquiryType || 'Site Inspection'}
                            </TableCell>
                            <TableCell>
                              <Select
                                value={status}
                                onValueChange={(val) => onUpdateLeadStatus?.(lead.id, val)}
                              >
                                <SelectTrigger
                                  className={`h-8 w-40 text-xs font-medium ${
                                    LEAD_STATUS_STYLE[status] || LEAD_STATUS_STYLE.REQUEST_RECEIVED
                                  }`}
                                >
                                  <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                  {LEAD_STATUSES.map((st) => (
                                    <SelectItem key={st} value={st}>
                                      {st}
                                    </SelectItem>
                                  ))}
                                </SelectContent>
                              </Select>
                            </TableCell>
                          </TableRow>
                        );
                      })
                    )}
                  </TableBody>
                </Table>
              </Card>
            )}

            {/* TAB 4: CRAWLER */}
            {activeTab === 'scrapers' && (
              <div className="space-y-5">
                <Card className="rounded-lg py-0 gap-0 overflow-hidden">
                  <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-5 py-4">
                    <div>
                      <h2 className="font-serif text-xl font-medium text-foreground">
                        Crawler &amp; OCR Pipeline
                      </h2>
                      <p className="text-xs text-muted-foreground mt-0.5">
                        Run a template and check the results below.
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      {directScraper && (
                        <Select value={manualTemplate} onValueChange={setManualTemplate}>
                          <SelectTrigger aria-label="Template to run" className="w-56">
                            <SelectValue placeholder="Choose a template" />
                          </SelectTrigger>
                          <SelectContent>
                            {scraperTemplates.map((item) => (
                              <SelectItem key={item.id} value={String(item.id)}>{item.name}</SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      )}
                      <Button type="button" variant="outline" onClick={loadScrapeTemplates}>Refresh templates</Button>
                      <Button onClick={handleTriggerScrapeClick}
                        disabled={!templateCatalog || isScrapingRunning || (directScraper && !manualTemplate)}>
                        <Play className="size-3.5" />
                        {isScrapingRunning ? 'Queueing?' : 'Run Scraper'}
                      </Button>
                    </div>
                  </div>
                  {templateError && <p role="alert" className="px-5 py-2 text-sm">{templateError}</p>}
                  {directScraper && !scraperTemplates.length && <p className="px-5 py-2 text-sm">No templates are available. Create one in Zenscrape with its own schedule disabled.</p>}
                  <div className="border-b border-border bg-secondary/20 px-5 py-3.5 flex flex-wrap items-end gap-4">
                    <div className="space-y-1">
                      <Label className="text-xs text-muted-foreground">Auto-Scrape</Label>
                      <div>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => setScrapeSchedule((s) => ({ ...s, enabled: !s.enabled }))}
                          className={scrapeSchedule.enabled ? 'border-verified-border bg-verified-soft text-verified-foreground' : ''}
                        >
                          {scrapeSchedule.enabled ? 'Enabled' : 'Paused'}
                        </Button>
                      </div>
                    </div>
                    <div className="space-y-1 min-w-44">
                      <Label className="text-xs text-muted-foreground">Frequency</Label>
                      <Select
                        value={String(scrapeSchedule.interval_hours)}
                        onValueChange={(val) => setScrapeSchedule((s) => ({ ...s, interval_hours: Number(val) }))}
                      >
                        <SelectTrigger className="h-9 bg-background">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="1">Every 1 hour</SelectItem>
                          <SelectItem value="4">Every 4 hours</SelectItem>
                          <SelectItem value="6">Every 6 hours</SelectItem>
                          <SelectItem value="8">Every 8 hours (3x/day)</SelectItem>
                          <SelectItem value="12">Every 12 hours (2x/day)</SelectItem>
                          <SelectItem value="24">Every 24 hours (Daily)</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                    {directScraper ? (
                      <div className="space-y-1 min-w-40">
                        <Label className="text-xs text-muted-foreground">Scheduled template</Label>
                        <Select value={scrapeSchedule.template_id ? String(scrapeSchedule.template_id) : ''}
                          onValueChange={(value) => setScrapeSchedule((schedule) => ({ ...schedule, template_id: Number(value) }))}>
                          <SelectTrigger aria-label="Scheduled template" className="h-9 bg-background">
                            <SelectValue placeholder="Choose a template" />
                          </SelectTrigger>
                          <SelectContent>
                            {scraperTemplates.map((item) => (
                              <SelectItem key={item.id} value={String(item.id)}>{item.name}</SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                    ) : <div className="space-y-1 min-w-40">
                      <Label className="text-xs text-muted-foreground">Portal Scope</Label>
                      <Select
                        value={scrapeSchedule.portal}
                        onValueChange={(val) => setScrapeSchedule((s) => ({ ...s, portal: val }))}
                      >
                        <SelectTrigger className="h-9 bg-background">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="all">All Portals</SelectItem>
                          <SelectItem value="baanknet">Baanknet / IBAPI</SelectItem>
                          <SelectItem value="banks">All Bank Tables</SelectItem>
                          <SelectItem value="canara">Canara Bank</SelectItem>
                          <SelectItem value="iob">Indian Overseas Bank (IOB)</SelectItem>
                          <SelectItem value="sbi">State Bank of India (SBI)</SelectItem>
                          <SelectItem value="c1">C1 India (BankeAuctions)</SelectItem>
                          <SelectItem value="eauctionsindia">eAuctionsIndia</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>}
                    <Button type="button" size="sm" onClick={handleSaveSchedule}
                      disabled={!templateCatalog || isSavingSchedule || (directScraper && scrapeSchedule.enabled
                        && !scraperTemplates.some((item) => item.id === scrapeSchedule.template_id))}>
                      {isSavingSchedule ? 'Saving...' : 'Save Schedule'}
                    </Button>
                  </div>
                  <CardContent className="p-4">
                    <div className="rounded-md border border-border bg-secondary/40 p-4 font-mono text-xs text-foreground h-64 overflow-y-auto space-y-1.5">
                      {(liveBackendLogs.length > 0 ? liveBackendLogs : scrapeLogs).map((line, i) => (
                        <div key={i} className="leading-relaxed whitespace-pre-wrap">
                          {line}
                        </div>
                      ))}
                      {liveBackendLogs.length === 0 && scrapeRuns[0] && (scrapeRuns[0].status === 'running' || scrapeRuns[0].status === 'queued') && (
                        <div className="text-verified">
                          [Live Run {String(scrapeRuns[0].id).slice(0, 8)}] status={scrapeRuns[0].status} | scraped={scrapeRuns[0].listings_scraped ?? 0} | skipped={scrapeRuns[0].listings_skipped ?? 0}
                        </div>
                      )}
                      <div ref={logEndRef} />
                    </div>
                  </CardContent>
                </Card>

                <Card className="rounded-lg py-0 gap-0 overflow-hidden">
                  <div className="flex items-center justify-between border-b border-border px-5 py-3.5">
                    <h3 className="text-sm font-semibold text-foreground">Recent Scrape Runs (`scrape_runs`)</h3>
                    <Button variant="outline" size="xs" onClick={loadScrapeRuns} disabled={loadingRuns}>
                      <RefreshCw className={`size-3 ${loadingRuns ? 'animate-spin' : ''}`} />
                      Refresh
                    </Button>
                  </div>
                  <Table>
                    <TableHeader>
                      <TableRow className="hover:bg-transparent">
                        <TableHead>Run ID</TableHead>
                        <TableHead>Portal / Source</TableHead>
                        <TableHead>Status</TableHead>
                        <TableHead>Records</TableHead>
                        <TableHead>Started</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {scrapeRuns.length === 0 ? (
                        <TableRow>
                          <TableCell colSpan={5} className="py-8 text-center text-xs text-muted-foreground">
                            {loadingRuns ? 'Loading scrape_runs...' : 'No recent scrape_runs recorded yet.'}
                          </TableCell>
                        </TableRow>
                      ) : (
                        scrapeRuns.map((run) => (
                          <TableRow key={run.id}>
                            <TableCell className="font-mono text-xs text-muted-foreground">
                              {String(run.id).slice(0, 8)}
                            </TableCell>
                            <TableCell className="text-xs font-medium text-foreground">
                              {run.portal || run.source_portal || run.source || 'All Portals'}
                              {run.trigger_source ? (
                                <span className="ml-1.5 text-[11px] font-normal text-muted-foreground">
                                  ({run.trigger_source})
                                </span>
                              ) : null}
                            </TableCell>
                            <TableCell>
                              <div className="space-y-1">
                                <Badge
                                  variant="outline"
                                  className={`text-[11px] ${SCRAPE_RUN_STATUS_BADGE[String(run.status || '').toLowerCase()] || ''}`}
                                >
                                  {run.status || 'UNKNOWN'}
                                </Badge>
                                {run.error_summary ? (
                                  <p
                                    className="max-w-xs truncate text-[11px] text-muted-foreground"
                                    title={run.error_summary}
                                  >
                                    {run.error_summary}
                                  </p>
                                ) : null}
                              </div>
                            </TableCell>
                            <TableCell className="tabular-nums text-xs text-muted-foreground">
                              <span className="font-medium text-foreground">{run.listings_scraped ?? 0}</span>
                              {typeof run.listings_skipped === 'number' && run.listings_skipped > 0 && (
                                <span className="ml-1 text-[11px] text-muted-foreground">
                                  ({run.listings_skipped} skipped)
                                </span>
                              )}
                            </TableCell>
                            <TableCell className="text-xs text-muted-foreground">
                              {(run.started_at || run.created_at)
                                ? new Date(run.started_at || run.created_at).toLocaleString('en-IN')
                                : '—'}
                            </TableCell>
                          </TableRow>
                        ))
                      )}
                    </TableBody>
                  </Table>
                </Card>
              </div>
            )}

            {/* TAB: STAFF & TEAM MANAGEMENT (SUPER_ADMIN ONLY) */}
            {activeTab === 'team' && isSuperAdmin && (
              <div className="space-y-5">
                <Card className="rounded-lg py-0 gap-0 overflow-hidden">
                  <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-5 py-4">
                    <div>
                      <h2 className="font-serif text-xl font-medium text-foreground">
                        Staff &amp; Team Management
                      </h2>
                      <p className="text-xs text-muted-foreground mt-0.5">
                        Manage verification officers, legal reviewers, and admin accounts in admin_users.
                      </p>
                    </div>
                    <Button variant="outline" size="xs" onClick={loadTeamUsers} disabled={loadingTeam}>
                      <RefreshCw className={`size-3.5 ${loadingTeam ? 'animate-spin' : ''}`} />
                      Refresh
                    </Button>
                  </div>

                  {teamError && (
                    <div className="mx-5 mt-4 rounded-md border border-destructive-border bg-destructive-soft px-3 py-2 text-xs text-destructive">
                      {teamError}
                    </div>
                  )}

                  <form
                    onSubmit={async (e) => {
                      e.preventDefault();
                      setCreatingMember(true);
                      setTeamError('');
                      try {
                        await createAdminUserApi(newMember);
                        setNewMember({ full_name: '', email: '', role: 'VERIFICATION_OFFICER', phone: '' });
                        await loadTeamUsers();
                      } catch (err) {
                        setTeamError(err instanceof Error ? err.message : 'Failed to add staff member');
                      } finally {
                        setCreatingMember(false);
                      }
                    }}
                    className="grid gap-3 border-b border-border bg-secondary/20 px-5 py-4 sm:grid-cols-5 items-end"
                  >
                    <div className="space-y-1">
                      <Label htmlFor="team-name" className="text-xs">Full Name</Label>
                      <Input
                        id="team-name"
                        value={newMember.full_name}
                        onChange={(e) => setNewMember({ ...newMember, full_name: e.target.value })}
                        placeholder="Priya Nair"
                        required
                      />
                    </div>
                    <div className="space-y-1">
                      <Label htmlFor="team-email" className="text-xs">Email</Label>
                      <Input
                        id="team-email"
                        type="email"
                        value={newMember.email}
                        onChange={(e) => setNewMember({ ...newMember, email: e.target.value })}
                        placeholder="staff@skandx.com"
                        required
                      />
                    </div>
                    <div className="space-y-1">
                      <Label htmlFor="team-role" className="text-xs">Role</Label>
                      <Select
                        value={newMember.role}
                        onValueChange={(val) => setNewMember({ ...newMember, role: val })}
                      >
                        <SelectTrigger id="team-role">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="VERIFICATION_OFFICER">VERIFICATION_OFFICER</SelectItem>
                          <SelectItem value="LEGAL_REVIEWER">LEGAL_REVIEWER</SelectItem>
                          <SelectItem value="FIELD_EXECUTIVE">FIELD_EXECUTIVE</SelectItem>
                          <SelectItem value="RELATIONSHIP_TEAM">RELATIONSHIP_TEAM</SelectItem>
                          <SelectItem value="ACQUISITION_TEAM">ACQUISITION_TEAM</SelectItem>
                          <SelectItem value="SUPER_ADMIN">SUPER_ADMIN</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="space-y-1">
                      <Label htmlFor="team-phone" className="text-xs">Phone</Label>
                      <Input
                        id="team-phone"
                        value={newMember.phone}
                        onChange={(e) => setNewMember({ ...newMember, phone: e.target.value })}
                        placeholder="+91 98400 ..."
                      />
                    </div>
                    <Button type="submit" disabled={creatingMember} size="sm">
                      <UserPlus className="size-3.5" />
                      {creatingMember ? 'Adding...' : 'Add Staff'}
                    </Button>
                  </form>

                  <Table>
                    <TableHeader>
                      <TableRow className="hover:bg-transparent">
                        <TableHead>Name</TableHead>
                        <TableHead>Email</TableHead>
                        <TableHead>Role</TableHead>
                        <TableHead>Status</TableHead>
                        <TableHead className="text-right">Action</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {teamUsers.length === 0 ? (
                        <TableRow>
                          <TableCell colSpan={5} className="py-8 text-center text-xs text-muted-foreground">
                            {loadingTeam ? 'Loading team accounts...' : 'No team accounts found.'}
                          </TableCell>
                        </TableRow>
                      ) : (
                        teamUsers.map((u) => (
                          <TableRow key={u.id || u.email}>
                            <TableCell className="font-medium text-foreground text-xs">{u.full_name}</TableCell>
                            <TableCell className="text-xs text-muted-foreground">{u.email}</TableCell>
                            <TableCell>
                              <Badge variant="outline" className="text-[11px]">
                                {u.role}
                              </Badge>
                            </TableCell>
                            <TableCell>
                              <Badge
                                variant="outline"
                                className={`text-[11px] ${
                                  u.is_active !== false
                                    ? 'border-verified-border bg-verified-soft text-verified-foreground'
                                    : 'border-border bg-secondary text-muted-foreground'
                                }`}
                              >
                                {u.is_active !== false ? 'Active' : 'Inactive'}
                              </Badge>
                            </TableCell>
                            <TableCell className="text-right">
                              <Button
                                variant="outline"
                                size="xs"
                                onClick={async () => {
                                  try {
                                    await updateAdminUserApi({ id: u.id, is_active: u.is_active === false });
                                    await loadTeamUsers();
                                  } catch (err) {
                                    setTeamError(err instanceof Error ? err.message : 'Failed to update status');
                                  }
                                }}
                              >
                                {u.is_active !== false ? 'Deactivate' : 'Activate'}
                              </Button>
                            </TableCell>
                          </TableRow>
                        ))
                      )}
                    </TableBody>
                  </Table>
                </Card>
              </div>
            )}

            {activeTab === 'profile' && (
              <div className="space-y-6">
                <div className="border-b border-border pb-4 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h1 className="font-serif text-3xl font-medium text-foreground">
                      Officer Profile
                    </h1>
                    <p className="mt-1 text-sm text-muted-foreground">
                      Manage your auction desk identity, verification jurisdiction, and session controls.
                    </p>
                  </div>
                  <Badge variant="outline" className="gap-1.5 text-verified border-verified-border bg-verified-soft">
                    <ShieldCheck className="size-3.5" />
                    Active Session
                  </Badge>
                </div>

                {/* Officer Identity Banner */}
                <Card className="rounded-lg py-0 gap-0 overflow-hidden">
                  <CardContent className="p-5 flex flex-wrap items-center justify-between gap-4">
                    <div className="flex items-center gap-4 min-w-0">
                      <div className="flex size-14 shrink-0 items-center justify-center rounded-full border border-border bg-secondary text-base font-semibold text-foreground">
                        {(adminSession?.name || 'CA').slice(0, 2).toUpperCase()}
                      </div>
                      <div className="min-w-0">
                        <p className="font-serif text-xl font-medium text-foreground truncate">
                          {adminSession?.name || 'Chief Auction Officer'}
                        </p>
                        <p className="text-xs text-muted-foreground truncate">
                          @{adminSession?.username || 'admin'} · {adminSession?.email || 'admin@skandx.com'}
                        </p>
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      {onSwitchToCustomer && (
                        <Button variant="outline" size="sm" onClick={onSwitchToCustomer}>
                          <ExternalLink className="size-3.5" />
                          Customer Site
                        </Button>
                      )}
                      {onAdminLogout && (
                        <Button variant="outline" size="sm" onClick={onAdminLogout} className="text-destructive hover:text-destructive">
                          <LogOut className="size-3.5" />
                          Log out
                        </Button>
                      )}
                    </div>
                  </CardContent>
                </Card>

                <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
                  <Card className="lg:col-span-2 rounded-lg py-0 gap-0 overflow-hidden">
                    <div className="border-b border-border px-5 py-3.5">
                      <h2 className="font-serif text-lg font-medium text-foreground">
                        Desk Credentials &amp; Jurisdiction
                      </h2>
                    </div>
                    <CardContent className="p-5 grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div className="rounded-md border border-border bg-secondary/20 p-3.5">
                        <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                          Assigned Role
                        </p>
                        <p className="mt-1 text-sm font-medium text-foreground">
                          {adminSession?.role || 'Chief Auction Officer'}
                        </p>
                      </div>
                      <div className="rounded-md border border-border bg-secondary/20 p-3.5">
                        <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                          Desk Identifier
                        </p>
                        <p className="mt-1 text-sm font-medium text-foreground">
                          {adminSession?.email || adminSession?.username || 'admin@skandx.com'}
                        </p>
                      </div>
                      <div className="rounded-md border border-border bg-secondary/20 p-3.5">
                        <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                          Jurisdiction Scope
                        </p>
                        <p className="mt-1 text-sm font-medium text-foreground">
                          Tamil Nadu &amp; South India Bank Auctions
                        </p>
                      </div>
                      <div className="rounded-md border border-border bg-secondary/20 p-3.5">
                        <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                          Verification Authority
                        </p>
                        <p className="mt-1 text-sm font-medium text-foreground">
                          Notice OCR Approval, Publish &amp; Lead Dispatch
                        </p>
                      </div>
                    </CardContent>
                  </Card>

                  <Card className="rounded-lg py-0 gap-0 overflow-hidden">
                    <div className="border-b border-border px-5 py-3.5">
                      <h3 className="font-serif text-lg font-medium text-foreground">
                        Workload Snapshot
                      </h3>
                    </div>
                    <CardContent className="p-5 space-y-3 text-sm">
                      <div className="flex items-center justify-between py-1 border-b border-border">
                        <span className="text-muted-foreground">Pending Verification</span>
                        <span className="font-semibold tabular-nums text-foreground">{pendingProperties.length}</span>
                      </div>
                      <div className="flex items-center justify-between py-1 border-b border-border">
                        <span className="text-muted-foreground">Published Live</span>
                        <span className="font-semibold tabular-nums text-foreground">{publishedProperties.length}</span>
                      </div>
                      <div className="flex items-center justify-between py-1 border-b border-border">
                        <span className="text-muted-foreground">Active Buyer Leads</span>
                        <span className="font-semibold tabular-nums text-foreground">{leads.length}</span>
                      </div>
                      <div className="flex items-center justify-between py-1">
                        <span className="text-muted-foreground">Scrape Runs Logged</span>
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
          <DialogHeader className="border-b border-border pb-3">
            <DialogTitle className="font-serif text-2xl">Edit &amp; Preview Property Notice</DialogTitle>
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

            return (
              <div className="mt-3 grid gap-6 lg:grid-cols-[440px_1fr] lg:items-start">
                {/* LEFT: LIVE CUSTOMER PREVIEW */}
                <div className="lg:sticky lg:top-0 space-y-3 rounded-lg border border-border bg-background p-4">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                      Customer View Preview
                    </span>
                    <div role="tablist" aria-label="Preview mode" className="inline-flex rounded-md border border-border bg-card p-0.5 text-[11px]">
                      {[
                        { id: 'photos', label: `Photos (${previewImages.length})`, icon: ImageIcon },
                        { id: 'video', label: 'Video', icon: Video },
                        { id: 'pdf', label: 'PDF', icon: FileText },
                        { id: 'docs', label: `Docs (${previewDocs.length})`, icon: FileText },
                      ].map((t) => {
                        const TIcon = t.icon;
                        return (
                          <button
                            key={t.id}
                            type="button"
                            role="tab"
                            aria-selected={previewTab === t.id}
                            onClick={() => setPreviewTab(t.id)}
                            className={`inline-flex items-center gap-1 rounded px-2 py-1 font-medium transition-colors ${
                              previewTab === t.id
                                ? 'bg-secondary text-foreground'
                                : 'text-muted-foreground hover:text-foreground'
                            }`}
                          >
                            <TIcon className="size-3" />
                            <span>{t.label}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Preview Media Stage */}
                  <div className="relative overflow-hidden rounded-lg border border-border bg-card">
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
                                  <ChevronLeft className="size-4" />
                                </button>
                              )}
                              {safeImgIdx < previewImages.length - 1 && (
                                <button
                                  type="button"
                                  onClick={() => setPreviewImgIdx((i) => Math.min(previewImages.length - 1, i + 1))}
                                  aria-label="Next preview photo"
                                  className="liquid-glass absolute right-2 top-1/2 -translate-y-1/2 flex size-8 items-center justify-center rounded-full text-foreground"
                                >
                                  <ChevronRight className="size-4" />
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
                                className={`shrink-0 overflow-hidden rounded border-2 ${
                                  idx === safeImgIdx ? 'border-foreground' : 'border-transparent opacity-70 hover:opacity-100'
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
                              <div className="flex-1 flex items-center justify-center text-xs text-destructive px-3 text-center">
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
                                className="shrink-0 font-medium text-foreground underline ml-2"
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
                              <div className="flex items-center justify-between bg-secondary/50 px-3 py-2 text-xs">
                                <span className="font-medium text-foreground truncate">Document {i + 1}</span>
                                <a
                                  href={docUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="shrink-0 font-medium text-foreground underline ml-2"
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
                  <div className="rounded-lg border border-border bg-card p-4 space-y-3">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Badge
                        variant="outline"
                        className={`text-[10px] ${
                          PROPERTY_STATUS_BADGE[editingProperty.status || 'PUBLISHED'] || PROPERTY_STATUS_BADGE.PUBLISHED
                        }`}
                      >
                        {editingProperty.status || 'PUBLISHED'}
                      </Badge>
                      <Badge variant="secondary" className="text-[10px] uppercase">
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
                        <MapPin className="size-3.5 shrink-0" />
                        <span className="truncate">
                          {formatLocation(editingProperty.locality) || editingProperty.address || 'Location not set'}
                        </span>
                      </p>
                      <p className="flex items-center gap-1.5">
                        <Building2 className="size-3.5 shrink-0" />
                        <span className="truncate">
                          {editingProperty.bank || 'Bank not set'}
                          {editingProperty.branch ? ` · ${editingProperty.branch}` : ''}
                        </span>
                      </p>
                    </div>

                    <div className="grid grid-cols-2 gap-2 rounded-md border border-border bg-secondary/40 px-3 py-2 text-xs">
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
                    <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground border-b border-border pb-1.5">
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
                          <SelectTrigger id="edit-status">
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
                          <SelectTrigger id="edit-type">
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
                          <SelectTrigger id="edit-possession">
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
                    <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground border-b border-border pb-1.5">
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
                    <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground border-b border-border pb-1.5">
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
                    <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground border-b border-border pb-1.5">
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
                    <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground border-b border-border pb-1.5">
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
                          className="flex w-full rounded-md border border-input bg-transparent px-3 py-2 text-xs placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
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
                          className="flex w-full rounded-md border border-input bg-transparent px-3 py-2 text-xs placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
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
                        className="flex w-full rounded-md border border-input bg-transparent px-3 py-2 text-sm placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                      />
                    </div>
                  </div>

                  {/* Section 6: Legal & Verification Check */}
                  <div className="space-y-3">
                    <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground border-b border-border pb-1.5">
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
                        className="flex w-full rounded-md border border-input bg-transparent px-3 py-2 text-sm placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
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
            <DialogTitle className="font-serif text-xl">Send to Admin for Approval</DialogTitle>
            <DialogDescription>
              Confirm Legal &amp; Document verification for{' '}
              <strong className="text-foreground">{confirmStaffTarget?.title}</strong> before forwarding to Business Admin.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3 py-2">
            <label className="flex items-center gap-2.5 text-sm font-medium text-foreground cursor-pointer">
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
                className="flex w-full rounded-md border border-input bg-transparent px-3 py-2 text-sm placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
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
              <Send className="size-3.5" />
              Send to Admin
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Verify & Publish Confirmation Dialog (SUPER_ADMIN only) */}
      <Dialog open={Boolean(confirmVerifyTarget)} onOpenChange={(open) => { if (!open) setConfirmVerifyTarget(null); }}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="font-serif text-xl">Approve &amp; Publish Listing</DialogTitle>
            <DialogDescription>
              Confirm business approval to publish{' '}
              <strong className="text-foreground">{confirmVerifyTarget?.title}</strong> to the live customer marketplace.
            </DialogDescription>
          </DialogHeader>
          {confirmVerifyTarget?.reviewNotes && (
            <div className="rounded-md border border-border bg-secondary/40 p-3 text-xs">
              <p className="font-semibold text-foreground mb-1">Staff Legal / Verification Notes</p>
              <p className="text-muted-foreground">{confirmVerifyTarget.reviewNotes}</p>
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
              Confirm &amp; Publish
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Delete Confirmation Dialog */}
      <Dialog open={Boolean(confirmDeleteTarget)} onOpenChange={(open) => { if (!open) setConfirmDeleteTarget(null); }}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="font-serif text-xl">Delete Listing</DialogTitle>
            <DialogDescription>
              Permanently delete <strong className="text-foreground">{confirmDeleteTarget?.title}</strong>?
              This action cannot be undone.
            </DialogDescription>
          </DialogHeader>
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
          <DialogHeader>
            <DialogTitle className="font-serif text-lg">
              {pdfModalData?.property?.title} · Notice PDF
            </DialogTitle>
          </DialogHeader>
          {pdfModalData?.isLoading ? (
            <div className="flex-1 flex items-center justify-center text-sm text-muted-foreground">
              Streaming authenticated PDF notice...
            </div>
          ) : pdfModalData?.error ? (
            <div className="flex-1 flex items-center justify-center text-sm text-destructive">
              {pdfModalData.error}
            </div>
          ) : (
            <iframe
              src={pdfModalData?.blobUrl}
              title="Official Notice PDF"
              className="flex-1 w-full rounded-md border border-border"
            />
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
