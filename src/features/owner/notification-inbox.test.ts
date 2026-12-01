import { act, cleanup, renderHook, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useNotificationInbox } from '../../../owner-ui/src/services/useNotificationInbox';
import { useUndoQueue } from '../../../owner-ui/src/services/useUndoQueue';
import { adminRequest } from '../../../owner-ui/src/services/adminHttp';

vi.mock('../../../owner-ui/src/services/adminHttp', () => ({ adminRequest: vi.fn() }));
const request = vi.mocked(adminRequest);
const empty = { items: [], unreadCount: 0, beforeId: null };
function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (error: Error) => void;
  const promise = new Promise<T>((yes, no) => { resolve = yes; reject = no; });
  return { promise, resolve, reject };
}
const writes = () => request.mock.calls.filter(([, init]) => init?.method === 'PUT');
beforeEach(() => request.mockReset());
afterEach(() => { cleanup(); vi.useRealTimers(); });

describe('notification mutation lifecycle', () => {
  it('serializes simultaneous archives, reports failure and continues with read operations', async () => {
    const first = deferred<unknown>(); const second = deferred<unknown>();
    request.mockImplementation((path, init) => {
      if (init?.method !== 'PUT') return Promise.resolve(empty);
      if (path.endsWith('1/archive')) return first.promise;
      if (path.endsWith('2/archive')) return second.promise;
      return Promise.resolve(undefined);
    });
    const approval = vi.fn();
    const { result } = renderHook(() => useNotificationInbox(true, approval));
    await waitFor(() => expect(result.current.loading).toBe(false));
    let tasks!: Promise<boolean>[];
    act(() => { tasks = [result.current.mutate('1/archive'), result.current.mutate('2/archive'), result.current.mutate('3/read')]; });
    await waitFor(() => expect(writes()).toHaveLength(1));
    await act(async () => { first.reject(new Error('Falha sintética no primeiro arquivo')); await tasks[0]; });
    await waitFor(() => expect(writes()).toHaveLength(2));
    expect(result.current.writing).toBe(true);
    await act(async () => { second.resolve(undefined); expect(await Promise.all(tasks)).toEqual([false, true, true]); });
    await waitFor(() => expect(result.current.writing).toBe(false));
    expect(writes().map(([path]) => path.split('/').slice(-2).join('/'))).toEqual(['1/archive', '2/archive', '3/read']);
    expect(result.current.error).toContain('Falha sintética');
    expect(approval).not.toHaveBeenCalled();
    act(() => result.current.retry());
    await waitFor(() => expect(result.current.error).toBe(''));
  });

  it('ignores a stale poll response after an archive and refreshes authoritative state', async () => {
    const stale = deferred<unknown>(); let reads = 0;
    request.mockImplementation((_path, init) => init?.method === 'PUT' ? Promise.resolve(undefined)
      : ++reads === 1 ? stale.promise : Promise.resolve(empty));
    const approval = vi.fn();
    const { result } = renderHook(() => useNotificationInbox(true, approval));
    await waitFor(() => expect(request).toHaveBeenCalledTimes(1));
    await act(async () => { expect(await result.current.mutate('1/archive')).toBe(true); });
    await waitFor(() => expect(result.current.loading).toBe(false));
    await act(async () => { stale.resolve({ items: [{ id: 1, approvedAt: '2026-12-01T12:00:00Z', read: false }], unreadCount: 1, beforeId: null }); await stale.promise; });
    expect(result.current.items).toEqual([]); expect(result.current.unread).toBe(0);
    expect(approval).not.toHaveBeenCalled();
  });

  it('aborts active work and never sends queued mutations after unmount', async () => {
    const first = deferred<unknown>();
    request.mockImplementation((_path, init) => init?.method === 'PUT' ? first.promise : Promise.resolve(empty));
    const approval = vi.fn();
    const { result, unmount } = renderHook(() => useNotificationInbox(true, approval));
    await waitFor(() => expect(result.current.loading).toBe(false));
    let tasks!: Promise<boolean>[];
    act(() => { tasks = [result.current.mutate('1/archive'), result.current.mutate('2/archive')]; });
    await waitFor(() => expect(writes()).toHaveLength(1));
    const signal = writes()[0][1]?.signal;
    unmount();
    expect(signal?.aborted).toBe(true);
    first.resolve(undefined);
    expect(await Promise.all(tasks)).toEqual([false, false]);
    expect(writes()).toHaveLength(1);
  });

  it('undo cancels an archive before it enters the API queue', async () => {
    request.mockResolvedValue(empty);
    const approval = vi.fn();
    const { result } = renderHook(() => ({ inbox: useNotificationInbox(true, approval), undo: useUndoQueue() }));
    await waitFor(() => expect(result.current.inbox.loading).toBe(false));
    vi.useFakeTimers();
    act(() => { result.current.undo.schedule('notification:1', 'Arquivar', () => result.current.inbox.mutate('1/archive')); });
    act(() => { result.current.undo.cancel('notification:1'); });
    await act(async () => { await vi.advanceTimersByTimeAsync(5000); });
    expect(writes()).toHaveLength(0);
  });
});
