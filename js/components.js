/**
 * Component catalog, gate creation, positioning, and clean deletion.
 */

import {
  circuitState,
  generateUniqueId,
  GRID_SIZE,
  WORKSPACE_WIDTH,
  WORKSPACE_HEIGHT,
  snapToGrid
} from './state.js';
import { createPin, updatePinPositionsForGate, findWiresConnectedToPin } from './pins.js';
import { removeWire, updateWiresForGate } from './wiring.js';

export const COMPONENT_CATALOG = {
  AND: {
    type: 'AND',
    name: 'AND Gate',
    description: 'Output 1 if both inputs are 1',
    width: 120,
    height: 80,
    inputs: 2,
    outputs: 1,
    svgSymbol: `<svg width="44" height="28" viewBox="0 0 44 28" fill="none" stroke="currentColor" stroke-width="2">
      <line x1="2" y1="8" x2="10" y2="8"/>
      <line x1="2" y1="20" x2="10" y2="20"/>
      <path d="M10 4H22C28.6274 4 34 8.47715 34 14C34 19.5228 28.6274 24 22 24H10V4Z" fill="rgba(59,130,246,0.12)"/>
      <line x1="34" y1="14" x2="42" y2="14"/>
    </svg>`
  },
  OR: {
    type: 'OR',
    name: 'OR Gate',
    description: 'Output 1 if either input is 1',
    width: 120,
    height: 80,
    inputs: 2,
    outputs: 1,
    svgSymbol: `<svg width="44" height="28" viewBox="0 0 44 28" fill="none" stroke="currentColor" stroke-width="2">
      <line x1="2" y1="8" x2="12" y2="8"/>
      <line x1="2" y1="20" x2="12" y2="20"/>
      <path d="M9 4C13 9 13 19 9 24H20C27 24 32 19 35 14C32 9 27 4 20 4H9Z" fill="rgba(59,130,246,0.12)"/>
      <line x1="35" y1="14" x2="42" y2="14"/>
    </svg>`
  },
  NOT: {
    type: 'NOT',
    name: 'NOT Gate',
    description: 'Inverts input signal (0 ↔ 1)',
    width: 100,
    height: 60,
    inputs: 1,
    outputs: 1,
    svgSymbol: `<svg width="44" height="28" viewBox="0 0 44 28" fill="none" stroke="currentColor" stroke-width="2">
      <line x1="2" y1="14" x2="11" y2="14"/>
      <polygon points="11,4 29,14 11,24" fill="rgba(59,130,246,0.12)"/>
      <circle cx="32.5" cy="14" r="3"/>
      <line x1="35.5" y1="14" x2="42" y2="14"/>
    </svg>`
  },
  XOR: {
    type: 'XOR',
    name: 'XOR Gate',
    description: 'Output 1 if inputs differ',
    width: 120,
    height: 80,
    inputs: 2,
    outputs: 1,
    svgSymbol: `<svg width="44" height="28" viewBox="0 0 44 28" fill="none" stroke="currentColor" stroke-width="2">
      <line x1="2" y1="8" x2="9" y2="8"/>
      <line x1="2" y1="20" x2="9" y2="20"/>
      <path d="M6 4C10 9 10 19 6 24"/>
      <path d="M11 4C15 9 15 19 11 24H21C28 24 33 19 36 14C33 9 28 4 21 4H11Z" fill="rgba(59,130,246,0.12)"/>
      <line x1="36" y1="14" x2="42" y2="14"/>
    </svg>`
  },
  NOR: {
    type: 'NOR',
    name: 'NOR Gate',
    description: 'Inverted OR (for SR Latches)',
    width: 120,
    height: 80,
    inputs: 2,
    outputs: 1,
    svgSymbol: `<svg width="44" height="28" viewBox="0 0 44 28" fill="none" stroke="currentColor" stroke-width="2">
      <line x1="2" y1="8" x2="11" y2="8"/>
      <line x1="2" y1="20" x2="11" y2="20"/>
      <path d="M8 4C12 9 12 19 8 24H18C24 24 29 19 31 14C29 9 24 4 18 4H8Z" fill="rgba(59,130,246,0.12)"/>
      <circle cx="34.5" cy="14" r="3"/>
      <line x1="37.5" y1="14" x2="42" y2="14"/>
    </svg>`
  },
  TOGGLE: {
    type: 'TOGGLE',
    name: 'Toggle Input',
    description: 'Interactive 0 / 1 switch',
    width: 100,
    height: 60,
    inputs: 0,
    outputs: 1,
    svgSymbol: `<svg width="44" height="28" viewBox="0 0 44 28" fill="none" stroke="currentColor" stroke-width="2">
      <rect x="6" y="7" width="24" height="14" rx="7" fill="rgba(59,130,246,0.12)"/>
      <circle cx="23" cy="14" r="4" fill="currentColor"/>
      <line x1="30" y1="14" x2="40" y2="14"/>
    </svg>`
  },
  LED: {
    type: 'LED',
    name: 'LED Output',
    description: 'Displays HIGH (1) or LOW (0)',
    width: 100,
    height: 60,
    inputs: 1,
    outputs: 0,
    svgSymbol: `<svg width="44" height="28" viewBox="0 0 44 28" fill="none" stroke="currentColor" stroke-width="2">
      <line x1="4" y1="14" x2="14" y2="14"/>
      <circle cx="24" cy="14" r="9" fill="rgba(34,197,94,0.15)"/>
      <circle cx="24" cy="14" r="3" fill="currentColor"/>
    </svg>`
  }
};

/**
 * Clamps a gate coordinate within the workspace bounds.
 * @param {number} x
 * @param {number} y
 * @param {number} width
 * @param {number} height
 * @returns {{ x: number, y: number }}
 */
export function clampGatePosition(x, y, width, height) {
  const maxX = WORKSPACE_WIDTH - width;
  const maxY = WORKSPACE_HEIGHT - height;
  return {
    x: Math.max(0, Math.min(maxX, snapToGrid(x))),
    y: Math.max(0, Math.min(maxY, snapToGrid(y)))
  };
}

/**
 * Finds a nearby grid-snapped position that does not directly overlap existing gates.
 * @param {string} type
 * @param {number} preferredX
 * @param {number} preferredY
 * @returns {{ x: number, y: number }}
 */
export function findNonOverlappingPosition(type, preferredX, preferredY) {
  const spec = COMPONENT_CATALOG[type];
  let candidate = clampGatePosition(preferredX, preferredY, spec.width, spec.height);

  for (let attempt = 0; attempt < 25; attempt += 1) {
    const overlaps = Array.from(circuitState.gates.values()).some(
      (g) => Math.abs(g.x - candidate.x) < GRID_SIZE && Math.abs(g.y - candidate.y) < GRID_SIZE
    );
    if (!overlaps) return candidate;
    candidate = clampGatePosition(
      candidate.x + GRID_SIZE * 2,
      candidate.y + GRID_SIZE * 2,
      spec.width,
      spec.height
    );
  }

  return candidate;
}

/**
 * Creates a component, its pins, and registers it in circuitState.gates.
 * @param {object} params
 * @returns {object}
 */
export function createComponent({
  type,
  x,
  y,
  label = null,
  value = 0,
  id = null,
  inputPinIds = null,
  outputPinIds = null
}) {
  const spec = COMPONENT_CATALOG[type];
  if (!spec) {
    throw new Error(`Unsupported component type: ${type}`);
  }

  const gateId = id ?? generateUniqueId('gate');
  const pos = clampGatePosition(x, y, spec.width, spec.height);

  const gate = {
    id: gateId,
    type,
    label: label ?? spec.name,
    x: pos.x,
    y: pos.y,
    width: spec.width,
    height: spec.height,
    value: value ? 1 : 0,
    inputPinIds: [],
    outputPinIds: []
  };

  // Create input pins along the left edge
  if (spec.inputs === 1) {
    const pin = createPin({
      id: inputPinIds?.[0],
      gateId,
      type: 'INPUT',
      index: 0,
      offsetX: 0,
      offsetY: Math.round(spec.height / 2),
      gateX: pos.x,
      gateY: pos.y
    });
    gate.inputPinIds.push(pin.id);
  } else if (spec.inputs === 2) {
    const pin0 = createPin({
      id: inputPinIds?.[0],
      gateId,
      type: 'INPUT',
      index: 0,
      offsetX: 0,
      offsetY: 20,
      gateX: pos.x,
      gateY: pos.y
    });
    const pin1 = createPin({
      id: inputPinIds?.[1],
      gateId,
      type: 'INPUT',
      index: 1,
      offsetX: 0,
      offsetY: 60,
      gateX: pos.x,
      gateY: pos.y
    });
    gate.inputPinIds.push(pin0.id, pin1.id);
  }

  // Create output pin along the right edge
  if (spec.outputs === 1) {
    const outPin = createPin({
      id: outputPinIds?.[0],
      gateId,
      type: 'OUTPUT',
      index: 0,
      offsetX: spec.width,
      offsetY: Math.round(spec.height / 2),
      gateX: pos.x,
      gateY: pos.y,
      value: type === 'TOGGLE' ? gate.value : 0
    });
    gate.outputPinIds.push(outPin.id);
  }

  circuitState.gates.set(gateId, gate);
  return gate;
}

/**
 * Moves a component to (x, y) clamped & snapped to grid, updating pin coords and wires.
 * @param {string} gateId
 * @param {number} x
 * @param {number} y
 */
export function moveComponent(gateId, x, y) {
  const gate = circuitState.gates.get(gateId);
  if (!gate) return;

  const clamped = clampGatePosition(x, y, gate.width, gate.height);
  gate.x = clamped.x;
  gate.y = clamped.y;

  updatePinPositionsForGate(gate);
  updateWiresForGate(gateId);

  const node = document.querySelector(`.gate-node[data-gate-id="${gateId}"]`);
  if (node) {
    node.style.left = `${gate.x}px`;
    node.style.top = `${gate.y}px`;
  }
}

/**
 * Cleanly deletes a component, all connected wires (state + SVG), all pins,
 * and clears any stale selection or wiring references.
 * @param {string} gateId
 * @returns {boolean}
 */
export function deleteComponent(gateId) {
  const gate = circuitState.gates.get(gateId);
  if (!gate) return false;

  const allPinIds = [...gate.inputPinIds, ...gate.outputPinIds];

  // 1. Collect all unique wires attached to any of this gate's pins
  const wireIdsToRemove = new Set();
  for (const pinId of allPinIds) {
    const connectedWires = findWiresConnectedToPin(pinId);
    for (const wire of connectedWires) {
      wireIdsToRemove.add(wire.id);
    }
  }

  // 2. Remove every connected wire from state, wireStates, and SVG DOM
  for (const wireId of wireIdsToRemove) {
    removeWire(wireId);
  }

  // 3. Remove all pin references from circuitState.pins
  for (const pinId of allPinIds) {
    if (circuitState.wiringFromPinId === pinId) {
      circuitState.wiringFromPinId = null;
    }
    circuitState.pins.delete(pinId);
  }

  // 4. Remove the gate from circuitState.gates
  circuitState.gates.delete(gateId);

  // 5. Clear selection if this gate was selected
  if (circuitState.selectedGateId === gateId) {
    circuitState.selectedGateId = null;
  }

  // 6. Remove gate DOM element
  const gateNode = document.querySelector(`.gate-node[data-gate-id="${gateId}"]`);
  if (gateNode) {
    gateNode.remove();
  }

  return true;
}
