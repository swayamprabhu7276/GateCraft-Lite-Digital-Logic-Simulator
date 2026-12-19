/**
 * Built-in circuit presets: Half Adder and SR Latch (cross-coupled NOR).
 * Uses the exact same component, pin, and wiring APIs as manual editing.
 */

import { circuitState, clearCircuitState } from './state.js';
import { createComponent } from './components.js';
import { createWire } from './wiring.js';
import { pauseSimulation } from './simulation.js';

/**
 * Loads the Half Adder preset onto a clean workspace.
 */
export function loadHalfAdderPreset() {
  pauseSimulation();
  clearCircuitState();
  circuitState.circuitName = 'Half Adder';

  const inputA = createComponent({ type: 'TOGGLE', x: 120, y: 120, label: 'Input A', value: 0 });
  const inputB = createComponent({ type: 'TOGGLE', x: 120, y: 240, label: 'Input B', value: 0 });

  const xorGate = createComponent({ type: 'XOR', x: 340, y: 120, label: 'XOR (Sum)' });
  const andGate = createComponent({ type: 'AND', x: 340, y: 240, label: 'AND (Carry)' });

  const sumLed = createComponent({ type: 'LED', x: 560, y: 120, label: 'SUM' });
  const carryLed = createComponent({ type: 'LED', x: 560, y: 240, label: 'CARRY' });

  createWire(inputA.outputPinIds[0], xorGate.inputPinIds[0]);
  createWire(inputB.outputPinIds[0], xorGate.inputPinIds[1]);
  createWire(inputA.outputPinIds[0], andGate.inputPinIds[0]);
  createWire(inputB.outputPinIds[0], andGate.inputPinIds[1]);
  createWire(xorGate.outputPinIds[0], sumLed.inputPinIds[0]);
  createWire(andGate.outputPinIds[0], carryLed.inputPinIds[0]);
}

/**
 * Loads the SR Latch (cross-coupled NOR gates) preset onto a clean workspace.
 */
export function loadSRLatchPreset() {
  pauseSimulation();
  clearCircuitState();
  circuitState.circuitName = 'SR Latch (NOR)';

  const resetIn = createComponent({ type: 'TOGGLE', x: 100, y: 120, label: 'Reset (R)', value: 0 });
  const setIn = createComponent({ type: 'TOGGLE', x: 100, y: 280, label: 'Set (S)', value: 1 });

  const norQ = createComponent({ type: 'NOR', x: 320, y: 120, label: 'NOR (Q)' });
  const norQBar = createComponent({ type: 'NOR', x: 320, y: 260, label: 'NOR (Q-bar)' });

  const qLed = createComponent({ type: 'LED', x: 580, y: 120, label: 'Q' });
  const qBarLed = createComponent({ type: 'LED', x: 580, y: 260, label: 'Q-bar' });

  // External inputs
  createWire(resetIn.outputPinIds[0], norQ.inputPinIds[0]);
  createWire(setIn.outputPinIds[0], norQBar.inputPinIds[1]);

  // Cross-coupled feedback connections
  createWire(norQBar.outputPinIds[0], norQ.inputPinIds[1]);
  createWire(norQ.outputPinIds[0], norQBar.inputPinIds[0]);

  // Output LEDs
  createWire(norQ.outputPinIds[0], qLed.inputPinIds[0]);
  createWire(norQBar.outputPinIds[0], qBarLed.inputPinIds[0]);
}
