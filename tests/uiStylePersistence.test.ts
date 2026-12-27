import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  PAYROLL_SHOW_SIGNATURE_STORAGE_KEY,
  PAYROLL_SHOW_STATUS_STORAGE_KEY,
  persistPayrollShowSignature,
  persistPayrollShowStatus,
  readSavedPayrollShowSignature,
  readSavedPayrollShowStatus,
  useUiStore,
} from '../src/shared/state/uiStore';

function createMemoryStorage(initial: Record<string, string> = {}) {
  const map = new Map<string, string>(Object.entries(initial));
  return {
    getItem: (key: string) => map.get(key) ?? null,
    setItem: (key: string, value: string) => {
      map.set(key, value);
    },
    dump: () => Object.fromEntries(map.entries()),
  };
}

describe('Admin UI Preferences Persistence', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('persists payroll signature column visibility preference across reloads', () => {
    const localStorage = createMemoryStorage();
    vi.stubGlobal('window', { localStorage });

    expect(readSavedPayrollShowSignature(null)).toBe(true);
    expect(readSavedPayrollShowSignature(localStorage)).toBe(true);

    useUiStore.getState().setPayrollShowSignature(false);
    expect(useUiStore.getState().payrollShowSignature).toBe(false);
    expect(localStorage.getItem(PAYROLL_SHOW_SIGNATURE_STORAGE_KEY)).toBe('0');
    expect(readSavedPayrollShowSignature(localStorage)).toBe(false);

    persistPayrollShowSignature(true, localStorage);
    expect(readSavedPayrollShowSignature(localStorage)).toBe(true);
    useUiStore.getState().setPayrollShowSignature(true);
  });

  it('persists payroll report status visibility preference across reloads', () => {
    const localStorage = createMemoryStorage();
    vi.stubGlobal('window', { localStorage });

    expect(readSavedPayrollShowStatus(null)).toBe(true);
    expect(readSavedPayrollShowStatus(localStorage)).toBe(true);

    useUiStore.getState().setPayrollShowStatus(false);
    expect(useUiStore.getState().payrollShowStatus).toBe(false);
    expect(localStorage.getItem(PAYROLL_SHOW_STATUS_STORAGE_KEY)).toBe('0');
    expect(readSavedPayrollShowStatus(localStorage)).toBe(false);

    persistPayrollShowStatus(true, localStorage);
    expect(readSavedPayrollShowStatus(localStorage)).toBe(true);
    useUiStore.getState().setPayrollShowStatus(true);
  });
});
