export const COUNTRY_DIAL_CODES = [
  { iso: 'IN', name: 'India', dialCode: '+91', placeholder: '98400 00000' },
  { iso: 'AE', name: 'United Arab Emirates', dialCode: '+971', placeholder: '50 123 4567' },
  { iso: 'US', name: 'United States / Canada', dialCode: '+1', placeholder: '555 010 9988' },
  { iso: 'GB', name: 'United Kingdom', dialCode: '+44', placeholder: '7700 900077' },
  { iso: 'SG', name: 'Singapore', dialCode: '+65', placeholder: '9123 4567' },
  { iso: 'AU', name: 'Australia', dialCode: '+61', placeholder: '412 345 678' },
  { iso: 'MY', name: 'Malaysia', dialCode: '+60', placeholder: '12 345 6789' },
  { iso: 'SA', name: 'Saudi Arabia', dialCode: '+966', placeholder: '50 123 4567' },
  { iso: 'QA', name: 'Qatar', dialCode: '+974', placeholder: '3312 3456' },
  { iso: 'OM', name: 'Oman', dialCode: '+968', placeholder: '9123 4567' },
  { iso: 'KW', name: 'Kuwait', dialCode: '+965', placeholder: '5001 2345' },
  { iso: 'BH', name: 'Bahrain', dialCode: '+973', placeholder: '3600 1234' },
  { iso: 'DE', name: 'Germany', dialCode: '+49', placeholder: '1512 3456789' },
  { iso: 'FR', name: 'France', dialCode: '+33', placeholder: '6 12 34 56 78' },
  { iso: 'JP', name: 'Japan', dialCode: '+81', placeholder: '90 1234 5678' },
  { iso: 'LK', name: 'Sri Lanka', dialCode: '+94', placeholder: '71 234 5678' },
];

const COUNTRIES_BY_DIAL_LENGTH = [...COUNTRY_DIAL_CODES].sort(
  (a, b) => b.dialCode.length - a.dialCode.length
);

export function getCountryByIso(iso) {
  return COUNTRY_DIAL_CODES.find((c) => c.iso === iso) || COUNTRY_DIAL_CODES[0];
}

export function splitPhoneNumber(rawValue, fallbackIso = 'IN') {
  const trimmed = String(rawValue || '').trim();
  if (!trimmed) {
    return { iso: fallbackIso, nationalNumber: '' };
  }
  if (trimmed.startsWith('+')) {
    const compact = `+${trimmed.slice(1).replace(/\s+/g, '')}`;
    const matched = COUNTRIES_BY_DIAL_LENGTH.find((country) => {
      if (!compact.startsWith(country.dialCode)) return false;
      const afterCode = trimmed.slice(country.dialCode.length);
      return afterCode === '' || /^[\s\-()]/.test(afterCode) || country.dialCode.length >= 3 || trimmed.length > 10;
    });
    if (matched) {
      const remainder = trimmed.slice(matched.dialCode.length).replace(/^[\s\-]+/, '');
      return { iso: matched.iso, nationalNumber: remainder };
    }
  }
  return { iso: fallbackIso, nationalNumber: trimmed };
}

export function formatPhoneWithCode(dialCode, nationalNumber) {
  const raw = String(nationalNumber || '');
  if (!raw.trim()) return '';
  const noLeading = raw.replace(/^\s+/, '');
  if (noLeading.startsWith('+')) return noLeading;
  return `${dialCode} ${noLeading}`;
}

export function isValidPhoneNumber(rawValue) {
  const trimmed = String(rawValue || '').trim();
  if (!trimmed) return false;
  const { nationalNumber } = splitPhoneNumber(trimmed);
  const nationalDigits = nationalNumber.replace(/\D/g, '');
  const totalDigits = trimmed.replace(/\D/g, '');
  return nationalDigits.length >= 7 && totalDigits.length >= 7;
}
