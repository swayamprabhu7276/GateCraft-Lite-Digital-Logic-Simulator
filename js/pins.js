/**
 * Pin management: creation, positioning, and wire-lookup helpers.
 */

import { circuitState, generateUniqueId } from './state.js';

/**
 * Creates a pin object and registers it in circuitState.pins.
 * @param {object} params
 * @param {string} params.gateId
 * @param {'INPUT'|'OUTPUT'} params.type
 * @param {number} params.index
 * @param {number} params.offsetX
 * @param {number} params.offsetY
 * @param {number} params.gateX
 * @param {number} params.gateY
 * @param {string} [params.id]
 * @param {number} [params.value]
 * @returns {object}
 */
export function createPin({
  gateId,
  type,
  index,
  offsetX,
  offsetY,
  gateX,
  gateY,
  id,
  value = 0
}) {
  const pinId = id ?? generateUniqueId('pin');
  const pin = {
    id: pinId,
    gateId,
    type,
    index,
    value: value ? 1 : 0,
    offsetX,
    offsetY,
    x: gateX + offsetX,
    y: gateY + offsetY
  };

  circuitState.pins.set(pinId, pin);
  return pin;
}

/**
 * Updates absolute workspace coordinates of all pins belonging to a gate.
 * @param {object} gate
 */
export function updatePinPositionsForGate(gate) {
  for (const pinId of gate.inputPinIds) {
    const pin = circuitState.pins.get(pinId);
    if (pin) {
      pin.x = gate.x + pin.offsetX;
      pin.y = gate.y + pin.offsetY;
    }
  }
  for (const pinId of gate.outputPinIds) {
    const pin = circuitState.pins.get(pinId);
    if (pin) {
      pin.x = gate.x + pin.offsetX;
      pin.y = gate.y + pin.offsetY;
    }
  }
}

/**
 * Returns the single wire driving an INPUT pin, or null if disconnected.
 * @param {string} inputPinId
 * @returns {object|null}
 */
export function findWireForInput(inputPinId) {
  for (const wire of circuitState.wires.values()) {
    if (wire.toPinId === inputPinId) {
      return wire;
    }
  }
  return null;
}

/**
 * Returns all wires connected to a specific pin (incoming or outgoing).
 * @param {string} pinId
 * @returns {object[]}
 */
export function findWiresConnectedToPin(pinId) {
  const connected = [];
  for (const wire of circuitState.wires.values()) {
    if (wire.fromPinId === pinId || wire.toPinId === pinId) {
      connected.push(wire);
    }
  }
  return connected;
}
