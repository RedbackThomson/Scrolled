import { StrictMode, type ReactNode } from 'react';
import { cleanup, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useObjectUrl, useObjectUrls } from './useObjectUrl';

const revoked = new Set<string>();
let n = 0;

// jsdom has no object URLs, so both functions are stubbed for the duration of each test.
const original = { create: URL.createObjectURL, revoke: URL.revokeObjectURL };
beforeEach(() => {
  revoked.clear();
  URL.createObjectURL = vi.fn(() => `blob:test/${++n}`);
  URL.revokeObjectURL = vi.fn((u: string) => void revoked.add(u));
});
afterEach(() => {
  cleanup();
  URL.createObjectURL = original.create;
  URL.revokeObjectURL = original.revoke;
});

const strict = ({ children }: { children: ReactNode }) => <StrictMode>{children}</StrictMode>;

describe('useObjectUrl', () => {
  it('hands out a live URL under StrictMode', () => {
    const bytes = new Uint8Array([1, 2, 3]);
    const { result } = renderHook(() => useObjectUrl(bytes, 'image/png'), { wrapper: strict });
    expect(result.current).not.toBeNull();
    expect(revoked.has(result.current!)).toBe(false);
  });

  it('revokes the URL when the bytes change and on unmount', () => {
    const { result, rerender, unmount } = renderHook(
      ({ bytes }) => useObjectUrl(bytes, 'image/png'),
      { initialProps: { bytes: new Uint8Array([1]) as Uint8Array | null } },
    );
    const first = result.current!;
    rerender({ bytes: new Uint8Array([2]) });
    expect(revoked.has(first)).toBe(true);
    const second = result.current!;
    expect(revoked.has(second)).toBe(false);
    unmount();
    expect(revoked.has(second)).toBe(true);
  });

  it('gives no URL without bytes', () => {
    const { result } = renderHook(() => useObjectUrl(null, 'image/png'));
    expect(result.current).toBeNull();
  });
});

describe('useObjectUrls', () => {
  it('hands out live URLs under StrictMode, skipping missing bytes', () => {
    const entries = [
      { key: 'a', bytes: new Uint8Array([1]) },
      { key: 'b', bytes: null },
    ];
    const { result } = renderHook(() => useObjectUrls(entries, 'image/png'), { wrapper: strict });
    expect([...result.current.keys()]).toEqual(['a']);
    expect(revoked.has(result.current.get('a')!)).toBe(false);
  });
});
