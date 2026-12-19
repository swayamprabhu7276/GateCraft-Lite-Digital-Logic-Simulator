/**
 * Directed-graph wiring system: validation, SVG rendering, path routing,
 * and clean wire removal.
 */

import { circuitState, generateUniqueId } from './state.js';
import { findWireForInput } from './pins.js';

const SVG_NS = 'http://www.w3.org/2000/svg';

/**
 * Computes an SVG cubic Bezier path between an output pin and an input pin.
 * Handles both forward and feedback (right-to-left) connections cleanly.
 * @param {number} x1
 * @param {number} y1
 * @param {number} x2
 * @param {number} y2
 * @returns {string}
 */
export function computeWirePath(x1, y1, x2, y2) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const absDx = Math.abs(dx);

  if (dx >= 20) {
    const offset = Math.max(44, absDx * 0.48);
    return `M ${x1} ${y1} C ${x1 + offset} ${y1}, ${x2 - offset} ${y2}, ${x2} ${y2}`;
  }

  // Feedback or tight loop: arc outward horizontally and slightly vertically
  const loopOffset = Math.max(60, absDx * 0.45 + 40);
  const arcY = Math.abs(dy) < 24 ? (y1 < 800 ? -42 : 42) : 0;
  return `M ${x1} ${y1} C ${x1 + loopOffset} ${y1 + arcY}, ${x2 - loopOffset} ${y2 + arcY}, ${x2} ${y2}`;
}

/**
 * Validates whether a wire can be created from fromPinId to toPinId.
 * Enforces OUTPUT -> INPUT direction, one driver per input, and existing refs.
 * @param {string} fromPinId
 * @param {string} toPinId
 * @returns {{ valid: boolean, reason?: string }}
 */
export function validateWireConnection(fromPinId, toPinId) {
  if (!fromPinId || !toPinId) {
    return { valid: false, reason: 'Missing source or target pin.' };
  }

  if (fromPinId === toPinId) {
    return { valid: false, reason: 'Cannot connect a pin to itself.' };
  }

  const fromPin = circuitState.pins.get(fromPinId);
  const toPin = circuitState.pins.get(toPinId);

  if (!fromPin || !toPin) {
    return { valid: false, reason: 'One or both pins no longer exist.' };
  }

  if (!circuitState.gates.has(fromPin.gateId) || !circuitState.gates.has(toPin.gateId)) {
    return { valid: false, reason: 'Cannot wire to a non-existent component.' };
  }

  if (fromPin.type !== 'OUTPUT' || toPin.type !== 'INPUT') {
    return { valid: false, reason: 'Wires must connect an OUTPUT pin to an INPUT pin.' };
  }

  for (const existing of circuitState.wires.values()) {
    if (existing.fromPinId === fromPinId && existing.toPinId === toPinId) {
      return { valid: false, reason: 'This connection already exists.' };
    }
  }

  if (findWireForInput(toPinId)) {
    return { valid: false, reason: 'Input pin already has a driver wire.' };
  }

  return { valid: true };
}

/**
 * Renders (or updates) a single wire's SVG group inside #wire-layer.
 * @param {object} wire
 */
export function renderWireElement(wire) {
  const wireLayer = document.getElementById('wire-layer');
  if (!wireLayer) return;

  const fromPin = circuitState.pins.get(wire.fromPinId);
  const toPin = circuitState.pins.get(wire.toPinId);
  if (!fromPin || !toPin) return;

  let group = wireLayer.querySelector(`g[data-wire-id="${wire.id}"]`);
  if (!group) {
    group = document.createElementNS(SVG_NS, 'g');
    group.setAttribute('class', 'wire-group');
    group.setAttribute('data-wire-id', wire.id);

    const hitArea = document.createElementNS(SVG_NS, 'path');
    hitArea.setAttribute('class', 'wire-hit-area');

    const visiblePath = document.createElementNS(SVG_NS, 'path');
    visiblePath.setAttribute('class', 'wire-path');

    group.appendChild(hitArea);
    group.appendChild(visiblePath);
    wireLayer.appendChild(group);
  }

  const d = computeWirePath(fromPin.x, fromPin.y, toPin.x, toPin.y);
  const hitArea = group.querySelector('.wire-hit-area');
  const visiblePath = group.querySelector('.wire-path');
  hitArea.setAttribute('d', d);
  visiblePath.setAttribute('d', d);

  const signalValue = circuitState.wireStates.get(wire.id) ?? wire.value ?? 0;
  group.classList.toggle('wire-high', signalValue === 1);
  group.classList.toggle('wire-selected', circuitState.selectedWireId === wire.id);
}

/**
 * Creates a permanent wire in state and renders its SVG path.
 * @param {string} fromPinId
 * @param {string} toPinId
 * @param {string|null} [explicitId]
 * @param {number|null} [initialValue]
 * @returns {{ ok: boolean, wire?: object, error?: string }}
 */
export function createWire(fromPinId, toPinId, explicitId = null, initialValue = null) {
  const check = validateWireConnection(fromPinId, toPinId);
  if (!check.valid) {
    return { ok: false, error: check.reason };
  }

  const fromPin = circuitState.pins.get(fromPinId);
  const wireId = explicitId ?? generateUniqueId('wire');
  const value = initialValue !== null ? (initialValue ? 1 : 0) : (fromPin.value ? 1 : 0);

  const wire = {
    id: wireId,
    fromPinId,
    toPinId,
    value
  };

  circuitState.wires.set(wireId, wire);
  circuitState.wireStates.set(wireId, value);
  renderWireElement(wire);

  return { ok: true, wire };
}

/**
 * Removes a wire from state, wireStates, and the SVG DOM.
 * Resets the target input pin to LOW (0).
 * @param {string} wireId
 * @returns {boolean}
 */
export function removeWire(wireId) {
  const wire = circuitState.wires.get(wireId);
  if (!wire) return false;

  const targetPin = circuitState.pins.get(wire.toPinId);
  if (targetPin) {
    targetPin.value = 0;
  }

  circuitState.wires.delete(wireId);
  circuitState.wireStates.delete(wireId);

  if (circuitState.selectedWireId === wireId) {
    circuitState.selectedWireId = null;
  }

  const wireLayer = document.getElementById('wire-layer');
  const group = wireLayer?.querySelector(`g[data-wire-id="${wireId}"]`);
  if (group) {
    group.remove();
  }

  return true;
}

/**
 * Updates SVG paths for all wires connected to a given gate (during drag).
 * @param {string} gateId
 */
export function updateWiresForGate(gateId) {
  const gate = circuitState.gates.get(gateId);
  if (!gate) return;

  const gatePinIds = new Set([...gate.inputPinIds, ...gate.outputPinIds]);
  for (const wire of circuitState.wires.values()) {
    if (gatePinIds.has(wire.fromPinId) || gatePinIds.has(wire.toPinId)) {
      renderWireElement(wire);
    }
  }
}

/**
 * Updates or removes the temporary cursor-following wire during wire creation.
 * @param {number|null} x2
 * @param {number|null} y2
 */
export function updateTempWire(x2, y2) {
  const wireLayer = document.getElementById('wire-layer');
  if (!wireLayer) return;

  let tempPath = wireLayer.querySelector('#temp-wire-path');
  if (!circuitState.wiringFromPinId || x2 === null || y2 === null) {
    if (tempPath) tempPath.remove();
    return;
  }

  const fromPin = circuitState.pins.get(circuitState.wiringFromPinId);
  if (!fromPin) {
    if (tempPath) tempPath.remove();
    return;
  }

  if (!tempPath) {
    tempPath = document.createElementNS(SVG_NS, 'path');
    tempPath.setAttribute('id', 'temp-wire-path');
    tempPath.setAttribute('class', 'wire-temp');
    wireLayer.appendChild(tempPath);
  }

  tempPath.setAttribute('d', computeWirePath(fromPin.x, fromPin.y, x2, y2));
}
