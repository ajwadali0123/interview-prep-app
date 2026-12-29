import { afterEach, describe, expect, it, vi } from 'vitest';
import { formatDate, formatDuration, getSupportedMimeType } from '../lib/utils';

describe('utils', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  describe('formatDuration', () => {
    it('formats milliseconds into m:ss', () => {
      expect(formatDuration(0)).toBe('0:00');
      expect(formatDuration(5000)).toBe('0:05');
      expect(formatDuration(65000)).toBe('1:05');
      expect(formatDuration(600000)).toBe('10:00');
    });

    it('handles negative or non-finite values safely', () => {
      expect(formatDuration(-100)).toBe('0:00');
      expect(formatDuration(Number.NaN)).toBe('0:00');
      expect(formatDuration(Number.POSITIVE_INFINITY)).toBe('0:00');
    });
  });

  describe('formatDate', () => {
    it('returns a non-empty formatted date string', () => {
      const formatted = formatDate(1735500000000);
      expect(typeof formatted).toBe('string');
      expect(formatted.length).toBeGreaterThan(5);
    });
  });

  describe('getSupportedMimeType', () => {
    it('falls back to webm when MediaRecorder is undefined', () => {
      vi.stubGlobal('MediaRecorder', undefined);
      expect(getSupportedMimeType(true)).toBe('video/webm');
      expect(getSupportedMimeType(false)).toBe('audio/webm');
    });

    it('returns the first supported MIME type from MediaRecorder.isTypeSupported', () => {
      vi.stubGlobal('MediaRecorder', {
        isTypeSupported: vi.fn((mime: string) => mime === 'video/webm;codecs=vp8,opus' || mime === 'audio/mp4'),
      });
      expect(getSupportedMimeType(true)).toBe('video/webm;codecs=vp8,opus');
      expect(getSupportedMimeType(false)).toBe('audio/mp4');
    });
  });
});
