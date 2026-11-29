import React, { useState, useRef, useEffect } from 'react';
import {
  CheckCircle2,
  Edit3,
  Eye,
  FileText,
  LogOut,
  Play,
  ShieldCheck,
  Terminal,
  Trash2,
  Users,
  Clock,
  ExternalLink,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet';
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
import { formatPriceShort, formatLocation } from '../data/propertiesData';
import { API_BASE, getAdminAuthHeader } from '../data/api';

const LEAD_STATUSES = ['NEW', 'IN_REVIEW', 'CONTACTED', 'SITE_VISIT_BOOKED', 'CLOSED'];

const LEAD_STATUS_STYLE = {
  NEW: 'border-sky-800 bg-sky-950/60 text-sky-300',
  IN_REVIEW: 'border-amber-800 bg-amber-950/60 text-amber-300',
  CONTACTED: 'border-indigo-800 bg-indigo-950/60 text-indigo-300',
  SITE_VISIT_BOOKED: 'border-emerald-800 bg-emerald-950/60 text-emerald-300',
  CLOSED: 'border-slate-700 bg-slate-800 text-slate-300',
};

export default function AdminView({
  properties = [],
  leads = [],
  onVerifyProperty,
  onRejectProperty,
  onTriggerScrape,
  onViewProperty,
  onUpdateLeadStatus,
  adminSession,
  onAdminLogout,
  onSwitchToCustomer,
  activeTab: controlledTab,
  setActiveTab: controlledSetTab,
}) {
  const [internalTab, setInternalTab] = useState('verification');
  const activeTab = controlledTab !== undefined ? controlledTab : internalTab;
  const setActiveTab = controlledSetTab || setInternalTab;

  const [editingProperty, setEditingProperty] = useState(null);
  const [confirmVerifyTarget, setConfirmVerifyTarget] = useState(null);
  const [confirmRejectTarget, setConfirmRejectTarget] = useState(null);
  const [leadStatusFilter, setLeadStatusFilter] = useState('ALL');
  const [pdfModalData, setPdfModalData] = useState(null);
  const [isScrapingRunning, setIsScrapingRunning] = useState(false);
  const [scrapeLogs, setScrapeLogs] = useState([
    'System ready. OpenSourceAuctionExtractor + Playwright pipeline standing by.',
  ]);
  const logEndRef = useRef(null);

  useEffect(() => {
    logEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [scrapeLogs]);

  const pendingProperties = properties.filter((p) => p.status === 'PENDING_REVIEW' || !p.verified);
  const publishedProperties = properties.filter((p) => p.status === 'PUBLISHED' && p.verified);
  const filteredLeads =
    leadStatusFilter === 'ALL'
      ? leads
      : leads.filter((l) => (l.status || 'NEW') === leadStatusFilter);

  const handleOpenPdfViewer = async (prop) => {
    const rawUrl = prop?.source_pdf_url || prop?.sourcePdfUrl || prop?.source_url || prop?.sourceUrl || '';
    if (!rawUrl) return;
    const proxyUrl = `${API_BASE}/api/admin/pdf-proxy?url=${encodeURIComponent(rawUrl)}`;
    setPdfModalData({ property: prop, blobUrl: null, isLoading: true, error: null });

    try {
      const res = await fetch(proxyUrl, { headers: { ...getAdminAuthHeader() } });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const blob = await res.blob();
      const blobUrl = URL.createObjectURL(blob);
      setPdfModalData((prev) => (prev ? { ...prev, blobUrl, isLoading: false } : null));
    } catch (err) {
      setPdfModalData((prev) =>
        prev
          ? {
              ...prev,
              blobUrl: null,
              isLoading: false,
              error: err instanceof Error ? err.message : 'Unable to stream PDF notice.',
            }
          : null
      );
    }
  };

  const handleClosePdfViewer = () => {
    if (pdfModalData?.blobUrl?.startsWith('blob:')) {
      URL.revokeObjectURL(pdfModalData.blobUrl);
    }
    setPdfModalData(null);
  };

  const handleSaveEdit = (e) => {
    e.preventDefault();
    if (!editingProperty) return;
    onVerifyProperty?.(editingProperty.id, editingProperty);
    setEditingProperty(null);
  };

  const handleTriggerScrapeClick = async () => {
    setIsScrapingRunning(true);
    setScrapeLogs((prev) => [
      ...prev,
      `[${new Date().toLocaleTimeString()}] Triggering Playwright crawler across partner portals...`,
    ]);
    try {
      await onTriggerScrape?.();
      setScrapeLogs((prev) => [
        ...prev,
        `[${new Date().toLocaleTimeString()}] Background job accepted (202). Refresh queue shortly for extracted notices.`,
      ]);
    } catch (err) {
      setScrapeLogs((prev) => [
        ...prev,
        `[${new Date().toLocaleTimeString()}] ERROR: ${err instanceof Error ? err.message : 'Failed to trigger crawler'}`,
      ]);
    } finally {
      setIsScrapingRunning(false);
    }
  };

  const navItems = [
    { id: 'verification', label: 'Verification Queue', icon: Clock, count: pendingProperties.length },
    { id: 'published', label: 'Published Properties', icon: CheckCircle2, count: publishedProperties.length },
    { id: 'leads', label: 'Buyer Leads', icon: Users, count: leads.length },
    { id: 'scrapers', label: 'Crawler', icon: Terminal },
  ];

  return (
    <div className="min-h-[calc(100vh-3.5rem)] bg-slate-950 text-slate-100">
      <div className="mx-auto grid max-w-[1440px] lg:grid-cols-[240px_1fr]">
        {/* Left Sidebar Nav */}
        <aside className="border-b border-slate-800 bg-slate-900/60 p-4 lg:border-b-0 lg:border-r lg:min-h-[calc(100vh-3.5rem)] flex flex-col justify-between gap-6">
          <div className="space-y-4">
            <div className="px-2">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                Operations
              </p>
              <p className="mt-1 text-xs text-slate-300 truncate">
                Signed in as {adminSession?.name || 'Admin'}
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
                    className={`flex items-center justify-between gap-2 rounded-md px-2.5 py-2 text-xs font-medium transition-colors ${
                      active
                        ? 'bg-slate-800 text-white'
                        : 'text-slate-400 hover:bg-slate-900 hover:text-slate-200'
                    }`}
                  >
                    <span className="inline-flex items-center gap-2">
                      <Icon className="size-3.5" />
                      <span>{item.label}</span>
                    </span>
                    {item.count !== undefined && (
                      <span className="tabular-nums rounded bg-slate-800 px-1.5 py-0.5 text-[10px] text-slate-300">
                        {item.count}
                      </span>
                    )}
                  </button>
                );
              })}
            </nav>
          </div>

          <div className="hidden lg:flex flex-col gap-2 border-t border-slate-800 pt-4">
            {onSwitchToCustomer && (
              <Button
                variant="outline"
                size="sm"
                onClick={onSwitchToCustomer}
                className="justify-start border-slate-700 bg-slate-900 text-slate-200 hover:bg-slate-800 hover:text-white"
              >
                <ExternalLink className="size-3.5" />
                Customer Site
              </Button>
            )}
            {onAdminLogout && (
              <Button
                variant="ghost"
                size="sm"
                onClick={onAdminLogout}
                className="justify-start text-slate-400 hover:bg-slate-800 hover:text-white"
              >
                <LogOut className="size-3.5" />
                Logout
              </Button>
            )}
          </div>
        </aside>

        {/* Main Panel */}
        <div className="p-4 sm:p-6 space-y-6 min-w-0">
          {/* TAB 1: VERIFICATION QUEUE */}
          {activeTab === 'verification' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h1 className="font-serif text-2xl font-medium text-white">
                    Verification Queue
                  </h1>
                  <p className="text-xs text-slate-400 mt-0.5">
                    Inspect OCR-extracted bank notices, correct fields inline, and approve for publication.
                  </p>
                </div>
                <Badge variant="outline" className="border-amber-700/70 bg-amber-950/60 text-amber-300 tabular-nums">
                  {pendingProperties.length} Pending Review
                </Badge>
              </div>

              <div className="rounded-lg border border-slate-800 bg-slate-900/50 overflow-hidden">
                <Table>
                  <TableHeader>
                    <TableRow className="border-slate-800 hover:bg-transparent">
                      <TableHead className="text-slate-400">Property</TableHead>
                      <TableHead className="text-slate-400">Bank</TableHead>
                      <TableHead className="text-slate-400">Reserve</TableHead>
                      <TableHead className="text-slate-400">Status</TableHead>
                      <TableHead className="text-right text-slate-400">Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {pendingProperties.length === 0 ? (
                      <TableRow className="border-slate-800">
                        <TableCell colSpan={5} className="py-10 text-center text-xs text-slate-400">
                          Verification queue is clear. Trigger the crawler to ingest new notices.
                        </TableCell>
                      </TableRow>
                    ) : (
                      pendingProperties.map((prop) => (
                        <TableRow key={prop.id} className="border-slate-800 hover:bg-slate-900/70">
                          <TableCell className="max-w-xs">
                            <p className="font-medium text-slate-100 truncate">{prop.title}</p>
                            <p className="text-xs text-slate-400 truncate">
                              {formatLocation(prop.locality) || 'Tamil Nadu'}
                            </p>
                          </TableCell>
                          <TableCell className="text-xs text-slate-300">{prop.bank}</TableCell>
                          <TableCell className="tabular-nums text-xs font-medium text-slate-100">
                            {prop.reserve ? formatPriceShort(prop.reserve) : '—'}
                          </TableCell>
                          <TableCell>
                            <Badge variant="outline" className="border-amber-700/70 bg-amber-950/60 text-amber-300 text-[11px]">
                              PENDING_REVIEW
                            </Badge>
                          </TableCell>
                          <TableCell className="text-right">
                            <div className="inline-flex items-center gap-1.5">
                              {(prop.source_pdf_url || prop.sourcePdfUrl || prop.sourceUrl) && (
                                <Button
                                  variant="ghost"
                                  size="xs"
                                  onClick={() => handleOpenPdfViewer(prop)}
                                  className="text-slate-300 hover:bg-slate-800 hover:text-white"
                                >
                                  <FileText className="size-3.5" />
                                  PDF
                                </Button>
                              )}
                              <Button
                                variant="outline"
                                size="xs"
                                onClick={() => setEditingProperty({ ...prop })}
                                className="border-slate-700 bg-slate-900 text-slate-200 hover:bg-slate-800"
                              >
                                <Edit3 className="size-3.5" />
                                Edit
                              </Button>
                              <Button
                                size="xs"
                                onClick={() => setConfirmVerifyTarget(prop)}
                                className="bg-emerald-700 text-white hover:bg-emerald-600"
                              >
                                <ShieldCheck className="size-3.5" />
                                Verify &amp; Publish
                              </Button>
                              <Button
                                variant="ghost"
                                size="xs"
                                onClick={() => setConfirmRejectTarget(prop)}
                                className="text-red-400 hover:bg-red-950/60 hover:text-red-300"
                                aria-label="Reject listing"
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
              </div>
            </div>
          )}

          {/* TAB 2: PUBLISHED PROPERTIES */}
          {activeTab === 'published' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h1 className="font-serif text-2xl font-medium text-white">
                    Published Properties
                  </h1>
                  <p className="text-xs text-slate-400 mt-0.5">
                    Live listings visible on the customer marketplace.
                  </p>
                </div>
                <Badge variant="outline" className="border-emerald-700/70 bg-emerald-950/60 text-emerald-300 tabular-nums">
                  {publishedProperties.length} Published
                </Badge>
              </div>

              <div className="rounded-lg border border-slate-800 bg-slate-900/50 overflow-hidden">
                <Table>
                  <TableHeader>
                    <TableRow className="border-slate-800 hover:bg-transparent">
                      <TableHead className="text-slate-400">Property</TableHead>
                      <TableHead className="text-slate-400">Bank</TableHead>
                      <TableHead className="text-slate-400">Reserve</TableHead>
                      <TableHead className="text-slate-400">Status</TableHead>
                      <TableHead className="text-right text-slate-400">Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {publishedProperties.map((prop) => (
                      <TableRow key={prop.id} className="border-slate-800 hover:bg-slate-900/70">
                        <TableCell className="max-w-xs">
                          <p className="font-medium text-slate-100 truncate">{prop.title}</p>
                          <p className="text-xs text-slate-400 truncate">
                            {formatLocation(prop.locality) || 'Tamil Nadu'}
                          </p>
                        </TableCell>
                        <TableCell className="text-xs text-slate-300">{prop.bank}</TableCell>
                        <TableCell className="tabular-nums text-xs font-medium text-slate-100">
                          {prop.reserve ? formatPriceShort(prop.reserve) : '—'}
                        </TableCell>
                        <TableCell>
                          <Badge variant="outline" className="border-emerald-700/70 bg-emerald-950/60 text-emerald-300 text-[11px]">
                            PUBLISHED
                          </Badge>
                        </TableCell>
                        <TableCell className="text-right">
                          <div className="inline-flex items-center gap-1.5">
                            <Button
                              variant="ghost"
                              size="xs"
                              onClick={() => onViewProperty?.(prop.id)}
                              className="text-slate-300 hover:bg-slate-800"
                            >
                              <Eye className="size-3.5" />
                              View
                            </Button>
                            <Button
                              variant="outline"
                              size="xs"
                              onClick={() => setEditingProperty({ ...prop })}
                              className="border-slate-700 bg-slate-900 text-slate-200 hover:bg-slate-800"
                            >
                              <Edit3 className="size-3.5" />
                              Edit
                            </Button>
                            <Button
                              variant="ghost"
                              size="xs"
                              onClick={() => setConfirmRejectTarget(prop)}
                              className="text-red-400 hover:bg-red-950/60 hover:text-red-300"
                            >
                              <Trash2 className="size-3.5" />
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            </div>
          )}

          {/* TAB 3: BUYER LEADS */}
          {activeTab === 'leads' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h1 className="font-serif text-2xl font-medium text-white">Buyer Leads</h1>
                  <p className="text-xs text-slate-400 mt-0.5">
                    Track buyer inquiries and update advisory follow-up status.
                  </p>
                </div>

                <Select value={leadStatusFilter} onValueChange={setLeadStatusFilter}>
                  <SelectTrigger className="w-48 border-slate-700 bg-slate-900 text-slate-100">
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

              <div className="rounded-lg border border-slate-800 bg-slate-900/50 overflow-hidden">
                <Table>
                  <TableHeader>
                    <TableRow className="border-slate-800 hover:bg-transparent">
                      <TableHead className="text-slate-400">Buyer</TableHead>
                      <TableHead className="text-slate-400">Property</TableHead>
                      <TableHead className="text-slate-400">Service</TableHead>
                      <TableHead className="text-slate-400">Status</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filteredLeads.length === 0 ? (
                      <TableRow className="border-slate-800">
                        <TableCell colSpan={4} className="py-10 text-center text-xs text-slate-400">
                          No buyer leads match the selected status filter.
                        </TableCell>
                      </TableRow>
                    ) : (
                      filteredLeads.map((lead) => {
                        const status = lead.status || 'NEW';
                        return (
                          <TableRow key={lead.id} className="border-slate-800 hover:bg-slate-900/70">
                            <TableCell>
                              <p className="font-medium text-slate-100">{lead.customerName}</p>
                              <p className="tabular-nums text-xs text-slate-400">
                                {lead.phone} {lead.email ? `· ${lead.email}` : ''}
                              </p>
                            </TableCell>
                            <TableCell className="text-xs text-slate-300 max-w-xs truncate">
                              {lead.propertyTitle}
                            </TableCell>
                            <TableCell className="text-xs text-slate-300">
                              {lead.inquiryType}
                            </TableCell>
                            <TableCell>
                              <Select
                                value={status}
                                onValueChange={(val) => onUpdateLeadStatus?.(lead.id, val)}
                              >
                                <SelectTrigger
                                  className={`h-8 w-44 text-xs font-medium ${
                                    LEAD_STATUS_STYLE[status] || LEAD_STATUS_STYLE.NEW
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
              </div>
            </div>
          )}

          {/* TAB 4: CRAWLER */}
          {activeTab === 'scrapers' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h1 className="font-serif text-2xl font-medium text-white">
                    Crawler &amp; OCR Pipeline
                  </h1>
                  <p className="text-xs text-slate-400 mt-0.5">
                    Trigger on-demand ingestion from Baanknet, IBAPI, and SBI auction portals.
                  </p>
                </div>
                <Button
                  onClick={handleTriggerScrapeClick}
                  disabled={isScrapingRunning}
                  className="bg-white text-slate-950 hover:bg-slate-200"
                >
                  <Play className="size-3.5" />
                  {isScrapingRunning ? 'Triggering...' : 'Trigger Scrape'}
                </Button>
              </div>

              <div className="rounded-lg border border-slate-800 bg-black p-4 font-mono text-xs text-emerald-400 h-80 overflow-y-auto space-y-1.5">
                {scrapeLogs.map((line, i) => (
                  <div key={i} className="leading-relaxed">
                    {line}
                  </div>
                ))}
                <div ref={logEndRef} />
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Inline Edit Sheet */}
      <Sheet open={Boolean(editingProperty)} onOpenChange={(open) => { if (!open) setEditingProperty(null); }}>
        <SheetContent className="w-full sm:max-w-lg overflow-y-auto">
          <SheetHeader>
            <SheetTitle className="font-serif text-xl">Edit Extracted Notice</SheetTitle>
            <SheetDescription>
              Correct OCR-extracted fields before verifying and publishing.
            </SheetDescription>
          </SheetHeader>
          {editingProperty && (
            <form onSubmit={handleSaveEdit} className="mt-5 space-y-3.5">
              <div className="space-y-1.5">
                <Label htmlFor="edit-title">Property Title</Label>
                <Input
                  id="edit-title"
                  value={editingProperty.title || ''}
                  onChange={(e) => setEditingProperty({ ...editingProperty, title: e.target.value })}
                  required
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label htmlFor="edit-bank">Bank</Label>
                  <Input
                    id="edit-bank"
                    value={editingProperty.bank || ''}
                    onChange={(e) => setEditingProperty({ ...editingProperty, bank: e.target.value })}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="edit-reserve">Reserve Price (INR)</Label>
                  <Input
                    id="edit-reserve"
                    type="number"
                    value={editingProperty.reserve || ''}
                    onChange={(e) =>
                      setEditingProperty({ ...editingProperty, reserve: Number(e.target.value) || 0 })
                    }
                  />
                </div>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="edit-locality">Locality / District</Label>
                <Input
                  id="edit-locality"
                  value={editingProperty.locality || ''}
                  onChange={(e) => setEditingProperty({ ...editingProperty, locality: e.target.value })}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="edit-video">Video URL (Optional)</Label>
                <Input
                  id="edit-video"
                  value={editingProperty.videoUrl || ''}
                  onChange={(e) => setEditingProperty({ ...editingProperty, videoUrl: e.target.value })}
                  placeholder="https://youtube.com/watch?v=..."
                />
              </div>
              <div className="flex justify-end gap-2 pt-3">
                <Button type="button" variant="outline" onClick={() => setEditingProperty(null)}>
                  Cancel
                </Button>
                <Button type="submit">Save &amp; Publish</Button>
              </div>
            </form>
          )}
        </SheetContent>
      </Sheet>

      {/* Verify & Publish Confirmation Dialog */}
      <Dialog open={Boolean(confirmVerifyTarget)} onOpenChange={(open) => { if (!open) setConfirmVerifyTarget(null); }}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="font-serif text-xl">Verify &amp; Publish Listing</DialogTitle>
            <DialogDescription>
              Confirm that reserve price, survey details, and bank notice match for{' '}
              <strong className="text-foreground">{confirmVerifyTarget?.title}</strong>. This will
              publish it to the public marketplace.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setConfirmVerifyTarget(null)}>
              Cancel
            </Button>
            <Button
              className="bg-emerald-700 text-white hover:bg-emerald-600"
              onClick={() => {
                onVerifyProperty?.(confirmVerifyTarget.id, { status: 'PUBLISHED' });
                setConfirmVerifyTarget(null);
              }}
            >
              Confirm &amp; Publish
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Reject Confirmation Dialog */}
      <Dialog open={Boolean(confirmRejectTarget)} onOpenChange={(open) => { if (!open) setConfirmRejectTarget(null); }}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="font-serif text-xl">Reject Listing</DialogTitle>
            <DialogDescription>
              Remove <strong className="text-foreground">{confirmRejectTarget?.title}</strong> from
              public view and mark it as rejected?
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setConfirmRejectTarget(null)}>
              Cancel
            </Button>
            <Button
              variant="destructive"
              onClick={() => {
                onRejectProperty?.(confirmRejectTarget.id);
                setConfirmRejectTarget(null);
              }}
            >
              Reject Listing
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
