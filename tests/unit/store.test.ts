import { describe, expect, it, vi } from 'vitest';
import { DocumentStore, EventBus, createBlankDocument, createNoteNode } from '../../src/core';

describe('DocumentStore Undo/Redo & EventBus', () => {
  it('supports undo/redo across cell edits, metadata coalescing, and section title changes (Bug #7)', () => {
    vi.useFakeTimers();
    try {
      const events = new EventBus();
      const historyEvents: Array<{ canUndo: boolean; canRedo: boolean }> = [];
      events.on('history:changed', (e) => historyEvents.push(e));

      const store = new DocumentStore(createBlankDocument(), { events, defaultDebounceMs: 500 });
      expect(store.canUndo()).toBe(false);
      expect(store.canRedo()).toBe(false);

      // Coalesced typing in metadata title pushes ONE history entry.
      store.dispatch((d) => ({ ...d, meta: { ...d.meta, title: 'Y' } }), {
        groupKey: 'meta:title',
      });
      vi.advanceTimersByTime(100);
      store.dispatch((d) => ({ ...d, meta: { ...d.meta, title: 'Yaman' } }), {
        groupKey: 'meta:title',
      });
      expect(store.getHistoryInfo().length).toBe(2);

      // Editing section title creates a distinct history entry.
      store.dispatch(
        (d) => ({
          ...d,
          sections: d.sections.map((s, i) => (i === 0 ? { ...s, title: 'अंतरा' } : s)),
        }),
        { groupKey: 'section:0:title' },
      );
      expect(store.getHistoryInfo().length).toBe(3);

      // Editing a cell creates a fourth entry.
      store.dispatch((d) => {
        d.sections[0]!.avartans[0]!.beats[0]!.swaras = [createNoteNode('सा')];
        return d;
      });
      expect(store.getHistoryInfo().length).toBe(4);

      // Undoing the cell edit MUST preserve the earlier section title and meta title!
      expect(store.undo()).toBe(true);
      expect(store.getState().sections[0]!.avartans[0]!.beats[0]!.swaras).toHaveLength(0);
      expect(store.getState().sections[0]!.title).toBe('अंतरा');
      expect(store.getState().meta.title).toBe('Yaman');

      // Undoing again reverts section title while keeping meta title.
      expect(store.undo()).toBe(true);
      expect(store.getState().sections[0]!.title).toBe('स्थायी (Sthayi)');
      expect(store.getState().meta.title).toBe('Yaman');

      // Undoing again reverts coalesced meta title back to ''.
      expect(store.undo()).toBe(true);
      expect(store.getState().meta.title).toBe('');
      expect(store.canUndo()).toBe(false);

      // Redo restores step by step.
      expect(store.redo()).toBe(true);
      expect(store.getState().meta.title).toBe('Yaman');
      expect(store.canRedo()).toBe(true);

      // Branching a new edit discards redo tail.
      store.dispatch((d) => ({ ...d, meta: { ...d.meta, raga: 'Bhairavi' } }));
      expect(store.canRedo()).toBe(false);
      expect(historyEvents.length).toBeGreaterThan(0);
    } finally {
      vi.useRealTimers();
    }
  });

  it('breaks coalescing after flushHistoryGroup or debounce expiry, deduplicates identical snapshots, and enforces history cap', () => {
    vi.useFakeTimers();
    try {
      const store = new DocumentStore(createBlankDocument(), {
        maxHistory: 5,
        defaultDebounceMs: 300,
      });

      store.dispatch((d) => ({ ...d, meta: { ...d.meta, title: 'A' } }), {
        groupKey: 'meta:title',
      });
      store.flushHistoryGroup();
      store.dispatch((d) => ({ ...d, meta: { ...d.meta, title: 'AB' } }), {
        groupKey: 'meta:title',
      });
      expect(store.getHistoryInfo().length).toBe(3);

      // Debounce window expiry starts a new history slot.
      vi.advanceTimersByTime(400);
      store.dispatch((d) => ({ ...d, meta: { ...d.meta, title: 'ABC' } }), {
        groupKey: 'meta:title',
      });
      expect(store.getHistoryInfo().length).toBe(4);

      // Identical snapshot is ignored (no duplicate entry).
      const calls: number[] = [];
      const unsub = store.subscribe(() => calls.push(1));
      store.dispatch((d) => d);
      expect(calls).toHaveLength(0);
      expect(store.getHistoryInfo().length).toBe(4);

      // Enforce maxHistory cap of 5.
      store.dispatch((d) => ({ ...d, meta: { ...d.meta, title: 'D' } }));
      store.dispatch((d) => ({ ...d, meta: { ...d.meta, title: 'E' } }));
      store.dispatch((d) => ({ ...d, meta: { ...d.meta, title: 'F' } }));
      expect(store.getHistoryInfo().length).toBe(5);
      expect(calls).toHaveLength(3);

      unsub();
      store.dispatch((d) => ({ ...d, meta: { ...d.meta, title: 'G' } }));
      expect(calls).toHaveLength(3); // unsubscribed

      // history: 'replace' updates current entry without advancing length.
      store.dispatch((d) => ({ ...d, meta: { ...d.meta, title: 'G2' } }), { history: 'replace' });
      expect(store.getHistoryInfo().length).toBe(5);
      expect(store.getState().meta.title).toBe('G2');

      // reset clears history cleanly.
      store.reset(createBlankDocument({ meta: { title: 'Fresh' } }));
      expect(store.canUndo()).toBe(false);
      expect(store.canRedo()).toBe(false);
      expect(store.getState().meta.title).toBe('Fresh');
    } finally {
      vi.useRealTimers();
    }
  });

  it('EventBus supports on, once, off, clear, and safe unsubscribe during emit', () => {
    const bus = new EventBus<{ ping: number }>();
    const received: number[] = [];

    const offA = bus.on('ping', (n) => {
      received.push(n);
      if (n === 1) offA();
    });
    bus.once('ping', (n) => received.push(n * 10));
    const onC = (n: number) => received.push(n * 100);
    bus.on('ping', onC);

    bus.emit('ping', 1);
    expect(received).toEqual([1, 10, 100]);

    bus.off('ping', onC);
    bus.emit('ping', 2);
    expect(received).toEqual([1, 10, 100]);

    bus.on('ping', onC);
    bus.clear('ping');
    bus.emit('ping', 3);
    expect(received).toEqual([1, 10, 100]);
  });

  it('reverting a history:none edit back to original state then pushing preserves redo tail', () => {
    const initial = createBlankDocument({ meta: { title: 'Base' } });
    const store = new DocumentStore(initial);

    store.dispatch(
      (doc) => {
        doc.meta.title = 'Second';
        return doc;
      },
      { history: 'push', reason: 'test:second' },
    );

    expect(store.undo()).toBe(true);
    expect(store.getState().meta.title).toBe('Base');
    expect(store.canRedo()).toBe(true);

    // Simulate typing in a dirty cell (history: 'none') and then backspacing back to 'Base'.
    store.dispatch(
      (doc) => {
        doc.meta.title = 'Temp';
        return doc;
      },
      { history: 'none', reason: 'cell:input' },
    );
    store.dispatch(
      (doc) => {
        doc.meta.title = 'Base';
        return doc;
      },
      { history: 'none', reason: 'cell:input' },
    );

    // Committing the reverted cell must be a no-op: no duplicate undo step, redo tail preserved.
    store.dispatch(
      (doc) => {
        doc.meta.title = 'Base';
        return doc;
      },
      { history: 'push', reason: 'cell:commit' },
    );

    expect(store.canUndo()).toBe(false);
    expect(store.canRedo()).toBe(true);
    expect(store.redo()).toBe(true);
    expect(store.getState().meta.title).toBe('Second');
  });
});
