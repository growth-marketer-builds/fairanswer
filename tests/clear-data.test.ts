import { describe, expect, it } from 'vitest';
import { clearAllData } from '../site/src/ui.js';

function fakeStorage(initial: Record<string, string>): Storage {
  const data = new Map(Object.entries(initial));
  return {
    get length() {
      return data.size;
    },
    key: (i: number) => [...data.keys()][i] ?? null,
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => void data.set(k, v),
    removeItem: (k: string) => void data.delete(k),
    clear: () => data.clear(),
  };
}

describe('Clear all data', () => {
  it("removes this tool's keys, old and new, and nothing else", () => {
    const s = fakeStorage({
      'fairanswer:brands': '[]',
      'fairanswer:form': '{}',
      'answerproof:brands': '[]',
      'other-site:token': 'keep',
      theme: 'keep',
    });
    expect(clearAllData(s)).toBe(3);
    expect(s.length).toBe(2);
    expect(s.getItem('other-site:token')).toBe('keep');
    expect(s.getItem('theme')).toBe('keep');
    expect(s.getItem('fairanswer:brands')).toBeNull();
  });
  it('does nothing when there is nothing saved', () => {
    expect(clearAllData(fakeStorage({}))).toBe(0);
  });
});
