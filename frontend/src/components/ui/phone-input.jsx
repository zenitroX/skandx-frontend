import React, { useEffect, useState } from 'react';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { cn } from '@/lib/utils';
import {
  COUNTRY_DIAL_CODES,
  formatPhoneWithCode,
  getCountryByIso,
  splitPhoneNumber,
} from '../../lib/phone';

export function PhoneInput({
  id,
  value = '',
  onChange,
  required = false,
  disabled = false,
  className = '',
  defaultCountry = 'IN',
  placeholder,
}) {
  const [selectedIso, setSelectedIso] = useState(() => splitPhoneNumber(value, defaultCountry).iso);
  const [localNumber, setLocalNumber] = useState(() => splitPhoneNumber(value, defaultCountry).nationalNumber);

  useEffect(() => {
    const activeDial = getCountryByIso(selectedIso).dialCode;
    const currentFormatted = formatPhoneWithCode(activeDial, localNumber).trim();
    const nextTrimmed = String(value || '').trim();
    if (!nextTrimmed) {
      if (localNumber.trim() !== '') setLocalNumber('');
      return;
    }
    if (currentFormatted !== nextTrimmed) {
      const parsed = splitPhoneNumber(value, selectedIso);
      setSelectedIso(parsed.iso);
      setLocalNumber(parsed.nationalNumber);
    }
  }, [value]);

  const activeCountry = getCountryByIso(selectedIso);

  const handleCountryChange = (nextIso) => {
    setSelectedIso(nextIso);
    const nextCountry = getCountryByIso(nextIso);
    onChange?.(formatPhoneWithCode(nextCountry.dialCode, localNumber));
  };

  const handleLocalChange = (e) => {
    const nextRaw = e.target.value;
    if (nextRaw.trim().startsWith('+')) {
      const parsed = splitPhoneNumber(nextRaw, selectedIso);
      setSelectedIso(parsed.iso);
      setLocalNumber(parsed.nationalNumber);
      const nextCountry = getCountryByIso(parsed.iso);
      onChange?.(formatPhoneWithCode(nextCountry.dialCode, parsed.nationalNumber));
      return;
    }
    setLocalNumber(nextRaw);
    onChange?.(formatPhoneWithCode(activeCountry.dialCode, nextRaw));
  };

  return (
    <div className={cn('flex items-center gap-1.5', className)}>
      <Select value={selectedIso} onValueChange={handleCountryChange} disabled={disabled}>
        <SelectTrigger
          aria-label="Country dialing code"
          className="w-[96px] shrink-0 px-2.5 text-xs sm:text-sm tabular-nums"
        >
          <SelectValue>
            <span className="inline-flex items-center gap-1 tabular-nums">
              <span className="text-[11px] font-semibold text-muted-foreground">{activeCountry.iso}</span>
              <span className="font-medium text-foreground">{activeCountry.dialCode}</span>
            </span>
          </SelectValue>
        </SelectTrigger>
        <SelectContent position="popper" align="start" className="max-h-64 w-64">
          {COUNTRY_DIAL_CODES.map((country) => (
            <SelectItem key={country.iso} value={country.iso}>
              <span className="flex w-full items-center justify-between gap-3">
                <span className="truncate">{country.name}</span>
                <span className="tabular-nums text-xs font-medium text-muted-foreground">
                  {country.dialCode}
                </span>
              </span>
            </SelectItem>
          ))}
        </SelectContent>
      </Select>

      <Input
        id={id}
        type="tel"
        inputMode="tel"
        autoComplete="tel-national"
        value={localNumber}
        onChange={handleLocalChange}
        placeholder={placeholder || activeCountry.placeholder}
        disabled={disabled}
        required={required}
        className="min-w-0 flex-1 tabular-nums"
      />
    </div>
  );
}
