/**
 * JSON serialization, atomic schema validation, file export/import,
 * and collision-safe ID counter synchronization.
 */

import {
  circuitState,
  VALID_GATE_TYPES,
  clearCircuitState,
  syncIdCountersFromState,
  snapToGrid
} from './state.js';
import { COMPONENT_CATALOG, clampGatePosition } from './components.js';
import { pauseSimulation } from './simulation.js';

/**
 * Serializes the current circuit state into the GateCraft schema v1 format.
 * @returns {object}
 */
export function serializeCircuit() {
  const gates = Array.from(circuitState.gates.values()).map((g) => ({
    id: g.id,
    type: g.type,
    label: g.label,
    x: g.x,
    y: g.y,
    width: g.width,
    height: g.height,
    value: g.value ? 1 : 0,
    inputPinIds: [...g.inputPinIds],
    outputPinIds: [...g.outputPinIds]
  }));

  const pins = Array.from(circuitState.pins.values()).map((p) => ({
    id: p.id,
    gateId: p.gateId,
    type: p.type,
    index: p.index,
    value: p.value ? 1 : 0,
    offsetX: p.offsetX,
    offsetY: p.offsetY,
    x: p.x,
    y: p.y
  }));

  const wires = Array.from(circuitState.wires.values()).map((w) => ({
    id: w.id,
    fromPinId: w.fromPinId,
    toPinId: w.toPinId,
    value: circuitState.wireStates.get(w.id) ?? w.value ?? 0
  }));

  return {
    schemaVersion: 1,
    application: 'GateCraft Lite',
    gates,
    pins,
    wires,
    settings: {
      tickSpeedMs: circuitState.tickSpeedMs
    },
    metadata: {
      name: circuitState.circuitName || 'Untitled Circuit'
    }
  };
}

/**
 * Validates parsed JSON circuit data before mutating application state.
 * @param {unknown} data
 * @returns {{ valid: boolean, error?: string }}
 */
export function validateCircuitData(data) {
  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    return { valid: false, error: 'Circuit data must be a JSON object.' };
  }

  if (data.schemaVersion !== 1) {
    return { valid: false, error: `Unsupported schemaVersion: ${String(data.schemaVersion)}.` };
  }

  if (!Array.isArray(data.gates) || !Array.isArray(data.pins) || !Array.isArray(data.wires)) {
    return { valid: false, error: 'Circuit JSON must contain gates, pins, and wires arrays.' };
  }

  const allIds = new Set();
  const gateMap = new Map();
  const pinMap = new Map();

  for (const gate of data.gates) {
    if (!gate || typeof gate.id !== 'string' || !gate.id.trim()) {
      return { valid: false, error: 'Every gate must have a valid string ID.' };
    }
    if (allIds.has(gate.id)) {
      return { valid: false, error: `Duplicate ID detected: ${gate.id}` };
    }
    if (!VALID_GATE_TYPES.has(gate.type)) {
      return { valid: false, error: `Invalid component type: ${String(gate.type)}` };
    }
    if (typeof gate.x !== 'number' || !Number.isFinite(gate.x) || typeof gate.y !== 'number' || !Number.isFinite(gate.y)) {
      return { valid: false, error: `Invalid position on gate ${gate.id}` };
    }
    if (!Array.isArray(gate.inputPinIds) || !Array.isArray(gate.outputPinIds)) {
      return { valid: false, error: `Gate ${gate.id} is missing pin ID arrays.` };
    }

    allIds.add(gate.id);
    gateMap.set(gate.id, gate);
  }

  for (const pin of data.pins) {
    if (!pin || typeof pin.id !== 'string' || !pin.id.trim()) {
      return { valid: false, error: 'Every pin must have a valid string ID.' };
    }
    if (allIds.has(pin.id)) {
      return { valid: false, error: `Duplicate ID detected: ${pin.id}` };
    }
    if (!gateMap.has(pin.gateId)) {
      return { valid: false, error: `Pin ${pin.id} references missing gate ${String(pin.gateId)}` };
    }
    if (pin.type !== 'INPUT' && pin.type !== 'OUTPUT') {
      return { valid: false, error: `Pin ${pin.id} has invalid type ${String(pin.type)}` };
    }

    allIds.add(pin.id);
    pinMap.set(pin.id, pin);
  }

  for (const gate of data.gates) {
    for (const pid of [...gate.inputPinIds, ...gate.outputPinIds]) {
      const pin = pinMap.get(pid);
      if (!pin || pin.gateId !== gate.id) {
        return { valid: false, error: `Gate ${gate.id} references missing or mismatched pin ${String(pid)}` };
      }
    }
  }

  const usedInputs = new Set();
  const wirePairs = new Set();

  for (const wire of data.wires) {
    if (!wire || typeof wire.id !== 'string' || !wire.id.trim()) {
      return { valid: false, error: 'Every wire must have a valid string ID.' };
    }
    if (allIds.has(wire.id)) {
      return { valid: false, error: `Duplicate ID detected: ${wire.id}` };
    }

    const fromPin = pinMap.get(wire.fromPinId);
    const toPin = pinMap.get(wire.toPinId);
    if (!fromPin || !toPin) {
      return { valid: false, error: `Wire ${wire.id} references non-existent pins.` };
    }
    if (fromPin.type !== 'OUTPUT' || toPin.type !== 'INPUT') {
      return { valid: false, error: `Wire ${wire.id} must connect OUTPUT -> INPUT.` };
    }
    if (wire.fromPinId === wire.toPinId) {
      return { valid: false, error: `Wire ${wire.id} cannot connect a pin to itself.` };
    }
    if (usedInputs.has(wire.toPinId)) {
      return { valid: false, error: `Input pin ${wire.toPinId} has multiple drivers.` };
    }

    const pairKey = `${wire.fromPinId}->${wire.toPinId}`;
    if (wirePairs.has(pairKey)) {
      return { valid: false, error: `Duplicate wire connection ${pairKey}.` };
    }

    allIds.add(wire.id);
    usedInputs.add(wire.toPinId);
    wirePairs.add(pairKey);
  }

  return { valid: true };
}

/**
 * Atomically validates and loads a circuit object into circuitState.
 * Preserves existing circuit if validation fails.
 * @param {object} data
 * @returns {{ ok: boolean, error?: string }}
 */
export function loadCircuitData(data) {
  const validation = validateCircuitData(data);
  if (!validation.valid) {
    return { ok: false, error: validation.error };
  }

  pauseSimulation();
  clearCircuitState();

  circuitState.circuitName =
    typeof data.metadata?.name === 'string' && data.metadata.name.trim()
      ? data.metadata.name.trim().slice(0, 48)
      : 'Untitled Circuit';

  if (typeof data.settings?.tickSpeedMs === 'number') {
    circuitState.tickSpeedMs = Math.max(100, Math.min(2000, data.settings.tickSpeedMs));
  }

  for (const rawGate of data.gates) {
    const spec = COMPONENT_CATALOG[rawGate.type];
    const width = typeof rawGate.width === 'number' ? rawGate.width : spec.width;
    const height = typeof rawGate.height === 'number' ? rawGate.height : spec.height;
    const pos = clampGatePosition(snapToGrid(rawGate.x), snapToGrid(rawGate.y), width, height);

    circuitState.gates.set(rawGate.id, {
      id: rawGate.id,
      type: rawGate.type,
      label: typeof rawGate.label === 'string' && rawGate.label.trim() ? rawGate.label : spec.name,
      x: pos.x,
      y: pos.y,
      width,
      height,
      value: rawGate.value ? 1 : 0,
      inputPinIds: [...rawGate.inputPinIds],
      outputPinIds: [...rawGate.outputPinIds]
    });
  }

  for (const rawPin of data.pins) {
    const parentGate = circuitState.gates.get(rawPin.gateId);
    const offsetX = typeof rawPin.offsetX === 'number' ? rawPin.offsetX : (rawPin.type === 'OUTPUT' ? parentGate.width : 0);
    const offsetY = typeof rawPin.offsetY === 'number' ? rawPin.offsetY : Math.round(parentGate.height / 2);

    circuitState.pins.set(rawPin.id, {
      id: rawPin.id,
      gateId: rawPin.gateId,
      type: rawPin.type,
      index: Number.isInteger(rawPin.index) ? rawPin.index : 0,
      value: rawPin.value ? 1 : 0,
      offsetX,
      offsetY,
      x: parentGate.x + offsetX,
      y: parentGate.y + offsetY
    });
  }

  for (const rawWire of data.wires) {
    const val = rawWire.value ? 1 : 0;
    circuitState.wires.set(rawWire.id, {
      id: rawWire.id,
      fromPinId: rawWire.fromPinId,
      toPinId: rawWire.toPinId,
      value: val
    });
    circuitState.wireStates.set(rawWire.id, val);
  }

  // Advance ID counters past all imported IDs so new items never collide
  syncIdCountersFromState();

  return { ok: true };
}

/**
 * Downloads the serialized circuit as a formatted .json file.
 */
export function exportCircuitToFile() {
  const payload = serializeCircuit();
  const json = JSON.stringify(payload, null, 2);
  const blob = new Blob([json], { type: 'application/json' });
  const url = URL.createObjectURL(blob);

  const safeName = (circuitState.circuitName || 'circuit')
    .toLowerCase()
    .replace(/[^a-z0-9-_]+/g, '-')
    .replace(/^-|-$/g, '') || 'circuit';

  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = `gatecraft-${safeName}.json`;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}
