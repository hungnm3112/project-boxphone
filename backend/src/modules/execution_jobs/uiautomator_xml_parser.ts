import { UiSelectorType } from '../../types/automation_types';

export interface ParsedUiBoundsCenter {
  cx: number;
  cy: number;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  bounds_raw: string;
}

const BOUNDS_REGEX = /^\[(\d+),(\d+)\]\[(\d+),(\d+)\]$/;
const NODE_TAG_REGEX = /<node\b([^>]+?)\/?>/gi;
const ATTR_REGEX = /([a-zA-Z0-9_-]+)="([^"]*)"/g;

export function decode_xml_entities(raw: string): string {
  return raw
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex: string) =>
      String.fromCodePoint(parseInt(hex, 16)),
    )
    .replace(/&#(\d+);/g, (_, dec: string) =>
      String.fromCodePoint(parseInt(dec, 10)),
    )
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&');
}

/**
 * Parses an Android UIAutomator `bounds="[x1,y1][x2,y2]"` attribute into its exact center pixel `(cx, cy)`.
 */
export function parse_uiautomator_bounds(
  bounds_attr: string,
): ParsedUiBoundsCenter | null {
  const m = BOUNDS_REGEX.exec(bounds_attr.trim());
  if (!m) return null;

  const x1 = Number(m[1]);
  const y1 = Number(m[2]);
  const x2 = Number(m[3]);
  const y2 = Number(m[4]);
  if (x2 < x1 || y2 < y1 || (x2 === 0 && y2 === 0)) {
    return null;
  }

  return {
    cx: Math.round((x1 + x2) / 2),
    cy: Math.round((y1 + y2) / 2),
    x1,
    y1,
    x2,
    y2,
    bounds_raw: bounds_attr.trim(),
  };
}

/**
 * Locates a matching `<node ... />` inside `/system/bin/uiautomator dump` XML output
 * by `text`, `resource_id`, or `content_desc` and computes its tap center `(cx, cy)`.
 */
export function find_uiautomator_node_center(
  xml_content: string,
  selector_type: UiSelectorType,
  selector_value: string,
): ParsedUiBoundsCenter | null {
  const needle = selector_value.trim();
  if (!xml_content || !needle) return null;

  const attr_key =
    selector_type === 'resource_id'
      ? 'resource-id'
      : selector_type === 'content_desc'
        ? 'content-desc'
        : 'text';

  const needle_lower = needle.toLowerCase();
  let partial_fallback: ParsedUiBoundsCenter | null = null;

  NODE_TAG_REGEX.lastIndex = 0;
  let tag_match: RegExpExecArray | null;

  while ((tag_match = NODE_TAG_REGEX.exec(xml_content)) !== null) {
    const attrs_chunk = tag_match[1];
    const attrs = new Map<string, string>();
    ATTR_REGEX.lastIndex = 0;
    let attr_match: RegExpExecArray | null;

    while ((attr_match = ATTR_REGEX.exec(attrs_chunk)) !== null) {
      attrs.set(attr_match[1], decode_xml_entities(attr_match[2]));
    }

    const candidate_val = attrs.get(attr_key) ?? '';
    const bounds_str = attrs.get('bounds') ?? '';
    if (!candidate_val || !bounds_str) continue;

    const parsed_bounds = parse_uiautomator_bounds(bounds_str);
    if (!parsed_bounds) continue;

    const cand_lower = candidate_val.trim().toLowerCase();
    if (cand_lower === needle_lower) {
      return parsed_bounds;
    }

    if (!partial_fallback) {
      if (
        selector_type === 'resource_id' &&
        !needle_lower.includes(':id/') &&
        cand_lower.endsWith(`:id/${needle_lower}`)
      ) {
        partial_fallback = parsed_bounds;
      } else if (
        selector_type !== 'resource_id' &&
        cand_lower.includes(needle_lower)
      ) {
        partial_fallback = parsed_bounds;
      }
    }
  }

  return partial_fallback;
}
