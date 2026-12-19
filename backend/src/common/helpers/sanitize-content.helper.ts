const HTML_TAG_DETECTION_REGEX = /<\/?[a-z][\s\S]*?>/i;

const FORBIDDEN_TAG_BLOCK_REGEX =
  /<(script|iframe|object|embed|form|style|link|meta|svg|math)[^>]*>[\s\S]*?<\/\1>/gi;
const FORBIDDEN_SINGLE_TAG_REGEX =
  /<\/?(script|iframe|object|embed|form|style|link|meta|svg|math|base)[^>]*\/?>/gi;
const INLINE_EVENT_HANDLER_REGEX = /\s+on[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi;
const DANGEROUS_PROTOCOL_REGEX =
  /\b(href|src|xlink:href|action)\s*=\s*(?:"\s*(?:javascript|vbscript|data):[^"]*"|'\s*(?:javascript|vbscript|data):[^']*')/gi;

/**
 * Detect whether a plain text field (username, name, package_name, IP...) illegally contains HTML tags.
 */
export function contains_html_tags(value: string): boolean {
  return HTML_TAG_DETECTION_REGEX.test(value);
}

/**
 * Centralized XSS sanitizer executed ONLY on WRITE (Create/Update) for rich text fields.
 * Loại bỏ triệt để thẻ script/iframe, thuộc tính on* và giao thức javascript:/data:.
 */
export function sanitizeContent(raw_content: string): string {
  if (!raw_content) {
    return '';
  }

  return raw_content
    .replace(FORBIDDEN_TAG_BLOCK_REGEX, '')
    .replace(FORBIDDEN_SINGLE_TAG_REGEX, '')
    .replace(INLINE_EVENT_HANDLER_REGEX, '')
    .replace(DANGEROUS_PROTOCOL_REGEX, '$1="#"')
    .trim();
}
