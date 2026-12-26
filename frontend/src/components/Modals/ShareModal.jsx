import React from 'react';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { formatPriceShort } from '../../data/propertiesData';

export default function ShareModal({ isOpen, onClose, property, onCopyLink }) {
  if (!property) return null;

  const shareUrl = `${window.location.origin}/properties/${encodeURIComponent(property.slug || property.id)}`;
  const waText = encodeURIComponent(
    `Skandaxis Verified Bank Auction: ${property.title} (${property.bank}) — Reserve: ${
      property.reserve ? formatPriceShort(property.reserve) : 'On request'
    }\n${shareUrl}`
  );

  const handleCopy = () => {
    navigator.clipboard?.writeText(shareUrl).catch(() => {});
    onCopyLink?.();
    onClose();
  };

  return (
    <Dialog open={isOpen} onOpenChange={(open) => { if (!open) onClose(); }}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="font-serif text-xl">Share Auction Listing</DialogTitle>
          <DialogDescription>{property.title}</DialogDescription>
        </DialogHeader>

        <div className="space-y-3 pt-1">
          <div className="flex items-center gap-2">
            <Input readOnly value={shareUrl} className="text-xs font-mono" />
            <Button type="button" variant="outline" onClick={handleCopy}>
              <span className="material-icons-outlined size-4" aria-hidden="true">content_copy</span>
              Copy
            </Button>
          </div>

          <Button asChild variant="outline" className="w-full border-verified-border bg-verified-soft/70 text-verified-foreground hover:bg-verified-soft-hover/70">
            <a
              href={`https://api.whatsapp.com/send?text=${waText}`}
              target="_blank"
              rel="noopener noreferrer"
            >
              <span className="material-icons-outlined size-4" aria-hidden="true">chat_bubble_outline</span>
              Share via WhatsApp
            </a>
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
