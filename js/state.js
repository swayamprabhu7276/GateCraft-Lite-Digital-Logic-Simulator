/**
 * Centralized application state and collision-safe unique ID generator
 * for GateCraft (Lite).
 */

export const GRID_SIZE = 20;
export const WORKSPACE_WIDTH = 2400;
export const WORKSPACE_HEIGHT = 1600;
export const STORAGE_KEY = 'gatecraft_circuit_v1';

export const VALID_GATE_TYPES = new Set([
  'AND',
  'OR',
  'NOT',
  'XOR',
  'NOR',
  'TOGGLE',
  'LED'
]);

export const circuitState = {
  gates: new Map(),
  pins: new Map(),
  wires: new Map(),
  wireStates: new Map(),
  selectedGateId: null,
  selectedWireId: null,
  wiringFromPinId: null,
  tickCount: 0,
  simulationRunning: false,
  tickSpeedMs: 400,
  zoom: 1,
  circuitName: 'Untitled Circuit'
};

const idCounters = {
  gate: 1,
  pin: 1,
  wire: 1
};

/**
 * Checks whether an ID already exists in any state collection.
 * @param {string} id
 * @returns {boolean}
 */
export function hasExistingId(id) {
  return (
    circuitState.gates.has(id) ||
    circuitState.pins.has(id) ||
    circuitState.wires.has(id)
  );
}

/**
 * Generates a guaranteed-unique ID for gates, pins, or wires.
 * Always checks existing collections to prevent collisions after JSON import.
 * @param {'gate'|'pin'|'wire'} kind
 * @returns {string}
 */
export function generateUniqueId(kind) {
  const prefix = kind === 'gate' || kind === 'pin' || kind === 'wire' ? kind : 'item';
  let counter = idCounters[prefix] ?? 1;
  let candidate = `${prefix}_${String(counter).padStart(3, '0')}`;

  while (hasExistingId(candidate)) {
    counter += 1;
    candidate = `${prefix}_${String(counter).padStart(3, '0')}`;
  }

  idCounters[prefix] = counter + 1;
  return candidate;
}

/**
 * Scans all currently loaded gates, pins, and wires and advances
 * internal ID counters past any imported numeric suffixes.
 */
export function syncIdCountersFromState() {
  const maxByPrefix = { gate: 0, pin: 0, wire: 0 };

  const inspectIds = (collection, prefix) => {
    const pattern = new RegExp(`^${prefix}_(\\d+)$`);
    for (const id of collection.keys()) {
      const match = pattern.exec(id);
      if (match) {
        const num = Number.parseInt(match[1], 10);
        if (num > maxByPrefix[prefix]) {
          maxByPrefix[prefix] = num;
        }
      }
    }
  };

  inspectIds(circuitState.gates, 'gate');
  inspectIds(circuitState.pins, 'pin');
  inspectIds(circuitState.wires, 'wire');

  idCounters.gate = Math.max(1, maxByPrefix.gate + 1);
  idCounters.pin = Math.max(1, maxByPrefix.pin + 1);
  idCounters.wire = Math.max(1, maxByPrefix.wire + 1);
}

/**
 * Resets all circuit collections and selection state.
 */
export function clearCircuitState() {
  circuitState.gates.clear();
  circuitState.pins.clear();
  circuitState.wires.clear();
  circuitState.wireStates.clear();
  circuitState.selectedGateId = null;
  circuitState.selectedWireId = null;
  circuitState.wiringFromPinId = null;
  circuitState.tickCount = 0;
  idCounters.gate = 1;
  idCounters.pin = 1;
  idCounters.wire = 1;
}

/**
 * Snaps a coordinate to the fixed workspace grid.
 * @param {number} value
 * @returns {number}
 */
export function snapToGrid(value) {
  return Math.round(value / GRID_SIZE) * GRID_SIZE;
}
