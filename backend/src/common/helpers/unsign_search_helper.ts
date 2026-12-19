/**
 * Strip Vietnamese diacritical marks and convert đ/Đ to d/D.
 */
export function remove_vietnamese_tones(input: string): string {
  return input
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D');
}

/**
 * Build `unsign_search` field containing both lowercase accented and unaccented Vietnamese text.
 * Giúp truy vấn tìm kiếm khớp cả khi người dùng gõ có dấu hoặc không dấu.
 */
export function generate_unsign_search(
  fields: Array<string | number | null | undefined>,
): string {
  const valid_parts = fields
    .filter(
      (item): item is string | number =>
        item !== null && item !== undefined && String(item).trim().length > 0,
    )
    .map((item) => String(item).trim().toLowerCase());

  if (valid_parts.length === 0) {
    return '';
  }

  const accented_joined = valid_parts.join(' ');
  const unaccented_joined = remove_vietnamese_tones(accented_joined)
    .replace(/\s+/g, ' ')
    .trim();

  if (accented_joined === unaccented_joined) {
    return accented_joined;
  }
  return `${accented_joined} ${unaccented_joined}`.replace(/\s+/g, ' ').trim();
}

/**
 * Convert arbitrary Vietnamese text or filename into a URL/filesystem-safe slug.
 */
export function generateSlug(input: string): string {
  const unaccented = remove_vietnamese_tones(input).toLowerCase().trim();
  return unaccented
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}
