/**
 * Browser localStorage auto-save and startup restoration.
 */

import { STORAGE_KEY } from './state.js';
import { serializeCircuit, loadCircuitData } from './serialization.js';

let saveDebounceTimer = null;
let statusCallback = null;

/**
 * Registers a callback for save status UI updates ('saving' | 'saved' | 'error').
 * @param {Function} cb
 */
export function setSaveStatusCallback(cb) {
  statusCallback = cb;
}

function notifyStatus(status, detail = '') {
  if (statusCallback) {
    statusCallback(status, detail);
  }
}

/**
 * Immediately serializes and writes the circuit to localStorage.
 * @returns {boolean} True if save succeeded
 */
export function saveCircuitNow() {
  if (saveDebounceTimer !== null) {
    window.clearTimeout(saveDebounceTimer);
    saveDebounceTimer = null;
  }

  notifyStatus('saving');
  try {
    const data = serializeCircuit();
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    notifyStatus('saved');
    return true;
  } catch (err) {
    notifyStatus('error', err?.message || 'Storage error');
    return false;
  }
}

/**
 * Schedules a debounced save (useful during rapid drag or slider updates).
 * @param {number} [delayMs=250]
 */
export function scheduleAutoSave(delayMs = 250) {
  notifyStatus('saving');
  if (saveDebounceTimer !== null) {
    window.clearTimeout(saveDebounceTimer);
  }
  saveDebounceTimer = window.setTimeout(() => {
    saveDebounceTimer = null;
    saveCircuitNow();
  }, delayMs);
}

/**
 * Attempts to restore the saved circuit from localStorage on startup.
 * @returns {{ found: boolean, ok: boolean, error?: string }}
 */
export function restoreCircuitFromStorage() {
  let raw = null;
  try {
    raw = window.localStorage.getItem(STORAGE_KEY);
  } catch (err) {
    return { found: false, ok: false, error: 'Unable to access localStorage.' };
  }

  if (!raw) {
    return { found: false, ok: true };
  }

  try {
    const parsed = JSON.parse(raw);
    const result = loadCircuitData(parsed);
    if (!result.ok) {
      return { found: true, ok: false, error: result.error };
    }
    notifyStatus('saved');
    return { found: true, ok: true };
  } catch (err) {
    return { found: true, ok: false, error: 'Saved workspace data is corrupted.' };
  }
}
