import React from 'react';
import { Calendar } from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';

export default function SiteVisitModal({ isOpen, onClose, property, onSubmitVisit }) {
  if (!property) return null;

  return (
    <Dialog open={isOpen} onOpenChange={(open) => { if (!open) onClose(); }}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="font-serif text-xl">Schedule Site Inspection</DialogTitle>
          <DialogDescription>
            Coordinate an accompanied physical inspection for {property.title} with our ground officer.
          </DialogDescription>
        </DialogHeader>

        <div className="flex justify-end gap-2 pt-2">
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button
            onClick={() => {
              onClose();
              onSubmitVisit?.(property);
            }}
          >
            <Calendar className="size-4" />
            Proceed to Request
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
