import React, { useState, useEffect } from 'react';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { PhoneInput } from '@/components/ui/phone-input';
import { isValidPhoneNumber } from '../../lib/phone';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { formatPriceShort } from '../../data/propertiesData';

const ASSISTANCE_OPTIONS = [
  { value: 'General Auction Guidance', paid: false, label: 'General Auction Guidance (Free)' },
  { value: 'Physical Property Inspection', paid: true, label: 'Physical Property Inspection' },
  { value: 'Document Review', paid: true, label: 'Document Review Coordination' },
  { value: 'Legal Coordination', paid: true, label: 'Legal Consultation Coordination' },
  { value: 'Auction Guidance', paid: true, label: 'Auction Participation Guidance' },
  { value: 'Complete Buyer Assistance', paid: true, label: 'Complete Buyer Assistance' },
];

export default function ContactModal({
  isOpen,
  onClose,
  property,
  onSubmitContact,
  currentUser,
  initialInquiryType = 'General Auction Guidance',
}) {
  const isLoggedIn = Boolean(currentUser?.isLoggedIn);
  const [name, setName] = useState(isLoggedIn ? currentUser?.name || '' : '');
  const [phone, setPhone] = useState(isLoggedIn ? currentUser?.phone || '' : '');
  const [email, setEmail] = useState(isLoggedIn ? currentUser?.email || '' : '');
  const [preferredContact, setPreferredContact] = useState('PHONE');
  const [inquiryType, setInquiryType] = useState(initialInquiryType || 'General Auction Guidance');
  const [message, setMessage] = useState('');
  const [consentChecked, setConsentChecked] = useState(false);
  const [agreementAccepted, setAgreementAccepted] = useState(false);
  const [acceptedName, setAcceptedName] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [submittedData, setSubmittedData] = useState(null);

  useEffect(() => {
    if (isOpen) {
      const loggedIn = Boolean(currentUser?.isLoggedIn);
      setInquiryType(initialInquiryType || 'General Auction Guidance');
      setSubmittedData(null);
      setError('');
      setName(loggedIn ? currentUser?.name || '' : '');
      setPhone(loggedIn ? currentUser?.phone || '' : '');
      setEmail(loggedIn ? currentUser?.email || '' : '');
      setAcceptedName('');
      setMessage('');
      setConsentChecked(false);
      setAgreementAccepted(false);
      setSubmitting(false);
    }
  }, [isOpen, initialInquiryType, currentUser]);

  if (!property) return null;

  const selectedOption = ASSISTANCE_OPTIONS.find((o) => o.value === inquiryType) || ASSISTANCE_OPTIONS[0];
  const requiresAgreement = selectedOption.paid;
  const whatsappMsg = encodeURIComponent(
    `Hello SKANDX Desk, I am inquiring about verified auction listing: ${property.title} (Reserve: ${
      property.reserve ? formatPriceShort(property.reserve) : 'On request'
    }).`
  );

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (submitting) return;
    setError('');

    if (!name.trim()) {
      setError('Please enter your full name.');
      return;
    }
    if (!isValidPhoneNumber(phone)) {
      setError('Please enter a valid contact phone number.');
      return;
    }
    if (email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setError('Please enter a valid email address.');
      return;
    }
    if (!consentChecked) {
      setError('Please confirm consent to be contacted regarding this property.');
      return;
    }
    if (requiresAgreement && (!agreementAccepted || !acceptedName.trim())) {
      setError('Please accept the proposed 5% service agreement and enter your full name.');
      return;
    }

    setSubmitting(true);
    try {
      const submission = {
        propertyId: property.id,
        propertyTitle: property.title,
        locality: property.locality,
        bank: property.bank,
        customerName: name.trim(),
        phone: phone.trim(),
        email: email.trim(),
        preferredContact,
        inquiryType,
        message: message.trim(),
        agreementAccepted: requiresAgreement ? agreementAccepted : false,
        acceptedName: requiresAgreement ? acceptedName.trim() : '',
      };
      const res = await onSubmitContact(submission);
      setSubmittedData({
        ...submission,
        refCode: res?.leadCode || res?.leadId || 'REQUEST_RECEIVED',
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to submit request.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog open={isOpen} onOpenChange={(open) => { if (!open) onClose(); }}>
      <DialogContent className="sm:max-w-lg max-h-[90vh] overflow-y-auto">
        {submittedData ? (
          <div className="py-6 text-center space-y-3">
            <div className="mx-auto flex size-12 items-center justify-center rounded-full bg-verified-soft text-verified">
              <span className="material-icons-outlined size-6" aria-hidden="true">check_circle_outline</span>
            </div>
            <DialogHeader className="text-center sm:text-center">
              <DialogTitle className="font-serif text-xl">Assistance Request Received</DialogTitle>
              <DialogDescription>
                Reference: <strong className="tabular-nums text-foreground">{submittedData.refCode}</strong> · Status:{' '}
                <strong className="text-foreground">Request received</strong>
              </DialogDescription>
            </DialogHeader>
            <Button onClick={onClose} className="mt-2">
              Done
            </Button>
          </div>
        ) : (
          <>
            <DialogHeader>
              <DialogTitle className="font-serif text-xl">Contact Advisory Desk</DialogTitle>
              <DialogDescription className="tabular-nums">
                {property.title} · Reserve:{' '}
                {property.reserve ? formatPriceShort(property.reserve) : 'Not available'}
              </DialogDescription>
            </DialogHeader>

            {/* Section 1 & 2: Hotline + WhatsApp */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
              <Button asChild size="lg" className="w-full justify-center tabular-nums">
                <a href="tel:18002027526">
                  <span className="material-icons-outlined size-4" aria-hidden="true">call</span>
                  1800 - 202 - SKANDX
                </a>
              </Button>
              <Button
                asChild
                variant="outline"
                size="lg"
                className="w-full justify-center border-verified-border bg-verified-soft/70 text-verified-foreground hover:bg-verified-soft-hover/70 hover:text-verified-foreground"
              >
                <a
                  href={`https://api.whatsapp.com/send?phone=919176011223&text=${whatsappMsg}`}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  <span className="material-icons-outlined size-4" aria-hidden="true">chat_bubble_outline</span>
                  WhatsApp Chat
                </a>
              </Button>
            </div>

            <div className="relative flex py-1 items-center">
              <div className="flex-grow border-t border-border" />
              <span className="mx-3 shrink text-[11px] uppercase tracking-wider text-muted-foreground">
                Or request a callback
              </span>
              <div className="flex-grow border-t border-border" />
            </div>

            {error && (
              <div
                role="alert"
                className="rounded-md border border-destructive-border bg-destructive-soft px-3 py-2 text-xs text-destructive"
              >
                {error}
              </div>
            )}

            {/* Section 3: Callback Form */}
            <form onSubmit={handleSubmit} className="space-y-3.5" noValidate>
              <div className="space-y-1.5">
                <Label htmlFor="contact-service">Assistance Category</Label>
                <Select value={inquiryType} onValueChange={setInquiryType}>
                  <SelectTrigger id="contact-service" className="w-full">
                    <SelectValue placeholder="Select assistance service" />
                  </SelectTrigger>
                  <SelectContent>
                    {ASSISTANCE_OPTIONS.map((opt) => (
                      <SelectItem key={opt.value} value={opt.value}>
                        {opt.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label htmlFor="contact-name">Full Name</Label>
                  <Input
                    id="contact-name"
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Your full name"
                    required
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="contact-phone">Phone Number</Label>
                  <PhoneInput
                    id="contact-phone"
                    value={phone}
                    onChange={setPhone}
                    required
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label htmlFor="contact-email">Email (Optional)</Label>
                  <Input
                    id="contact-email"
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="contact-pref">Preferred Channel</Label>
                  <Select value={preferredContact} onValueChange={setPreferredContact}>
                    <SelectTrigger id="contact-pref" className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="PHONE">Phone Call</SelectItem>
                      <SelectItem value="WHATSAPP">WhatsApp</SelectItem>
                      <SelectItem value="EMAIL">Email</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="contact-notes">Questions or Notes (Optional)</Label>
                <textarea
                  id="contact-notes"
                  rows={2}
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  placeholder="Preferred inspection timing or legal questions..."
                  className="w-full rounded-md border-0 bg-secondary/75 px-3 py-2 text-sm placeholder:text-muted-foreground shadow-xs focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 dark:bg-secondary/80"
                />
              </div>

              {requiresAgreement && (
                <div className="rounded-md border border-pending-border bg-pending-soft/70 p-3 space-y-2.5 text-xs text-pending-foreground">
                  <div className="flex items-start gap-2">
                    <span className="material-icons-outlined size-4 text-pending shrink-0 mt-0.5" aria-hidden="true">gpp_maybe</span>
                    <div>
                      <p className="font-semibold">Proposed 5% Service Fee Mandate</p>
                      <p className="text-pending-foreground/90 mt-0.5">
                        Substantive assistance carries a proposed 5% commission on the successful
                        hammer price. No fee applies if you do not win the auction.
                      </p>
                    </div>
                  </div>
                  <label className="flex items-start gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={agreementAccepted}
                      onChange={(e) => setAgreementAccepted(e.target.checked)}
                      className="mt-0.5"
                    />
                    <span>I acknowledge and accept the proposed 5% service agreement.</span>
                  </label>
                  <div className="space-y-1">
                    <Label htmlFor="contact-accepted-name" className="text-xs">
                      Type Full Name to Confirm
                    </Label>
                    <Input
                      id="contact-accepted-name"
                      type="text"
                      value={acceptedName}
                      onChange={(e) => setAcceptedName(e.target.value)}
                      placeholder="Full legal name"
                      className="bg-card h-8 text-xs"
                    />
                  </div>
                </div>
              )}

              <label className="flex items-start gap-2 text-xs text-muted-foreground cursor-pointer">
                <input
                  type="checkbox"
                  checked={consentChecked}
                  onChange={(e) => setConsentChecked(e.target.checked)}
                  className="mt-0.5"
                />
                <span>
                  I consent to SKANDX Advisory Desk contacting me regarding this auction property.
                </span>
              </label>

              <Button type="submit" disabled={submitting} className="w-full">
                {submitting ? 'Submitting Request...' : 'Submit Callback Request'}
              </Button>
            </form>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
