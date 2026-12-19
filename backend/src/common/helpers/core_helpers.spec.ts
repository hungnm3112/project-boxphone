import { generateSlug, generate_unsign_search } from './unsign_search_helper';
import {
  generate_secure_token,
  hash_sha512,
  verify_sha512,
} from './sha512_helper';
import {
  contains_html_tags,
  sanitizeContent,
} from './sanitize-content.helper';
import { strip_forbidden_fields } from '../interceptors/transform_response_interceptor';

describe('Core Helpers & Response Sanitization (Gate 0 Unit Tests)', () => {
  describe('unsign_search_helper', () => {
    it('should build unsign_search with both accented and unaccented lowercase Vietnamese', () => {
      const result = generate_unsign_search([
        'Máy 04 - Đàn Note 10 Lite',
        'RF8NA0XYGWV',
        null,
        undefined,
      ]);

      expect(result).toContain('máy 04 - đàn note 10 lite');
      expect(result).toContain('may 04 - dan note 10 lite');
      expect(result).toContain('rf8na0xygwv');
    });

    it('should generate safe ASCII kebab-case slug without accents or special characters', () => {
      expect(generateSlug('Kịch bản Đăng nhập TikTok #01!')).toBe(
        'kich-ban-dang-nhap-tiktok-01',
      );
    });
  });

  describe('sha512_helper', () => {
    it('should produce a deterministic 128-char SHA-512 hex digest and verify accurately', () => {
      const digest = hash_sha512('BoxPhone@2026');
      expect(digest).toHaveLength(128);
      expect(verify_sha512('BoxPhone@2026', digest)).toBe(true);
      expect(verify_sha512('WrongPassword', digest)).toBe(false);
    });

    it('should generate cryptographically random hex tokens of exact expected length', () => {
      const token_a = generate_secure_token(32);
      const token_b = generate_secure_token(32);
      expect(token_a).toHaveLength(64);
      expect(token_a).not.toBe(token_b);
    });
  });

  describe('sanitize-content.helper', () => {
    it('should detect forbidden HTML tags in plain text fields', () => {
      expect(contains_html_tags('<script>alert(1)</script>')).toBe(true);
      expect(contains_html_tags('Box 01 - Dàn Note 10 Lite')).toBe(false);
    });

    it('should strip script blocks, event handlers, and javascript: URIs on write', () => {
      const dirty =
        '<p onclick="evil()">Xin chào</p><script>steal()</script><a href="javascript:alert(1)">Link</a>';
      const cleaned = sanitizeContent(dirty);

      expect(cleaned).not.toContain('<script');
      expect(cleaned).not.toContain('onclick');
      expect(cleaned).not.toContain('javascript:');
      expect(cleaned).toContain('<p>Xin chào</p>');
    });
  });

  describe('strip_forbidden_fields', () => {
    it('should strip password, unsign_search, and __v recursively from response payloads', () => {
      const raw = {
        _id: '6760a1000000000000000002',
        username: 'admin',
        password: 'secret_sha512_value',
        unsign_search: 'admin quan tri vien',
        __v: 0,
        nested: {
          name: 'Box 01',
          unsign_search: 'box 01',
        },
      };

      const sanitized = strip_forbidden_fields(raw) as Record<string, unknown>;
      expect(sanitized.password).toBeUndefined();
      expect(sanitized.unsign_search).toBeUndefined();
      expect(sanitized.__v).toBeUndefined();
      expect(sanitized.username).toBe('admin');
      expect(
        (sanitized.nested as Record<string, unknown>).unsign_search,
      ).toBeUndefined();
    });
  });
});
