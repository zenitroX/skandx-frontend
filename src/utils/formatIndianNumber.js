/**
 * Format a numeric value in Indian numbering notation.
 * - Counts / general numbers: Indian grouping (e.g., 125000 -> "1,25,000")
 * - Currency mode (currency = true):
 *   - >= 1 Crore (1e7): "₹ 73,115.8 Cr" (or whole Cr if .0)
 *   - >= 1 Lakh (1e5):  "₹ 12.5 L"
 *   - < 1 Lakh:         "₹ 85,000"
 */
export function formatIndianNumber(value, { currency = false, decimals = 1 } = {}) {
  if (value === null || value === undefined || Number.isNaN(Number(value))) {
    return '—';
  }
  const num = Number(value);

  if (!currency) {
    return Math.round(num).toLocaleString('en-IN');
  }

  const abs = Math.abs(num);
  const sign = num < 0 ? '-' : '';
  const factor = Math.pow(10, decimals);
  if (abs >= 1e7) {
    const val = Math.round((abs / 1e7 + Number.EPSILON) * factor) / factor;
    const cr = val.toFixed(decimals).replace(/\.0+$/, '');
    const [intPart, decPart] = cr.split('.');
    const formattedInt = Number(intPart).toLocaleString('en-IN');
    return `${sign}₹ ${decPart !== undefined ? `${formattedInt}.${decPart}` : formattedInt} Cr`;
  }
  if (abs >= 1e5) {
    const val = Math.round((abs / 1e5 + Number.EPSILON) * factor) / factor;
    const lakh = val.toFixed(decimals).replace(/\.0+$/, '');
    const [intPart, decPart] = lakh.split('.');
    const formattedInt = Number(intPart).toLocaleString('en-IN');
    return `${sign}₹ ${decPart !== undefined ? `${formattedInt}.${decPart}` : formattedInt} L`;
  }
  return `${sign}₹ ${Math.round(abs).toLocaleString('en-IN')}`;
}
