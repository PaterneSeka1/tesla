import { beforeEach, describe, expect, it } from 'vitest';
import { readerSection, saveReaderSection } from './reader-state';

class MemoryStorage {
  private values = new Map<string, string>();
  getItem(key: string) {
    return this.values.get(key) ?? null;
  }
  setItem(key: string, value: string) {
    this.values.set(key, value);
  }
  removeItem(key: string) {
    this.values.delete(key);
  }
}

describe('position de lecture (D223)', () => {
  beforeEach(() => {
    (globalThis as { window?: unknown }).window = { localStorage: new MemoryStorage() };
  });

  it('isolée par compte : un autre compte ne reprend jamais la séquence du précédent', () => {
    saveReaderSection('compte-a', 'cle-lecon', 3);
    expect(readerSection('compte-a', 'cle-lecon')).toBe(3);
    expect(readerSection('compte-b', 'cle-lecon')).toBe(0);
    expect(readerSection(null, 'cle-lecon')).toBe(0);
  });

  it('rattachée à la clé pédagogique : une nouvelle version reprend à la même séquence', () => {
    saveReaderSection('compte-a', 'cle-lecon', 2);
    expect(readerSection('compte-a', 'cle-lecon')).toBe(2);
  });

  it('ancien stockage global purgé, valeur invalide ignorée', () => {
    const storage = (globalThis as unknown as { window: { localStorage: MemoryStorage } }).window
      .localStorage;
    storage.setItem('tesla.reader.sections', JSON.stringify({ 'id-physique': 4 }));
    storage.setItem('tesla.reader.sections.v2', JSON.stringify({ 'compte-a:x': -1 }));
    expect(readerSection('compte-a', 'x')).toBe(0);
    expect(storage.getItem('tesla.reader.sections')).toBeNull();
  });
});
