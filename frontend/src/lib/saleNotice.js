/** The bank's sale notice link, only when it is a web address. Anything else (javascript:, data:, empty) gives null. */
export function saleNoticeHref(url) {
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:' ? parsed.href : null;
  } catch {
    return null;
  }
}
