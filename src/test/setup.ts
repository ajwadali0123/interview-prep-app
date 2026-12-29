import '@testing-library/jest-dom/vitest';
import 'fake-indexeddb/auto';
import { vi } from 'vitest';

// media-chrome's custom element store relies on browser media APIs absent in jsdom
vi.mock('media-chrome', () => ({}));

// Vitest's built-in URL.createObjectURL throws on jsdom Blobs in this jsdom version
URL.createObjectURL = vi.fn(() => 'blob:mock-url');
URL.revokeObjectURL = vi.fn();

// jsdom does not implement ResizeObserver used by some Radix primitives
if (typeof ResizeObserver === 'undefined') {
  globalThis.ResizeObserver = class ResizeObserver {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
}

// jsdom does not implement AudioWorkletNode used by @sapphi-red/web-noise-suppressor
if (typeof AudioWorkletNode === 'undefined') {
  globalThis.AudioWorkletNode = class AudioWorkletNode {} as unknown as typeof window.AudioWorkletNode;
}
