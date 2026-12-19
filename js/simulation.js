/**
 * Double-buffered discrete tick simulation engine.
 * Evaluates all gates against a frozen previous-tick snapshot and commits
 * next-tick wire values atomically to support feedback circuits safely.
 */

import { circuitState } from './state.js';
import { findWireForInput } from './pins.js';

let simTimerId = null;
let onSimulationUpdate = null;
let onSimulationLog = null;

/**
 * Registers UI callbacks for simulation updates and event logging.
 * @param {{ onUpdate?: Function, onLog?: Function }} handlers
 */
export function setSimulationCallbacks({ onUpdate, onLog }) {
  onSimulationUpdate = onUpdate ?? null;
  onSimulationLog = onLog ?? null;
}

/**
 * Pure combinational gate evaluation function.
 * Disconnected inputs default to LOW (0).
 * @param {string} type
 * @param {number[]} inputs
 * @returns {number} 0 or 1
 */
export function evaluateGate(type, inputs) {
  const a = inputs[0] ? 1 : 0;
  const b = inputs[1] ? 1 : 0;

  switch (type) {
    case 'AND':
      return (a && b) ? 1 : 0;
    case 'OR':
      return (a || b) ? 1 : 0;
    case 'NOT':
      return a === 0 ? 1 : 0;
    case 'XOR':
      return a !== b ? 1 : 0;
    case 'NOR':
      return (a || b) ? 0 : 1;
    default:
      return 0;
  }
}

/**
 * Returns all outgoing wires connected to a gate's output pins.
 * @param {object} gate
 * @returns {object[]}
 */
export function getOutgoingWires(gate) {
  if (!gate.outputPinIds.length) return [];
  const outSet = new Set(gate.outputPinIds);
  const outgoing = [];
  for (const wire of circuitState.wires.values()) {
    if (outSet.has(wire.fromPinId)) {
      outgoing.push(wire);
    }
  }
  return outgoing;
}

/**
 * Writes a gate's computed output value into the next-tick buffer
 * for all outgoing wires. Does NOT mutate current committed wireStates.
 * @param {object} gate
 * @param {number} outputValue
 * @param {Map<string, number>} nextStates
 */
export function propagateFromGate(gate, outputValue, nextStates) {
  const outgoingWires = getOutgoingWires(gate);
  for (const wire of outgoingWires) {
    nextStates.set(wire.id, outputValue ? 1 : 0);
  }
}

/**
 * Commits the double-buffered nextStates snapshot to circuitState
 * and synchronizes pin and wire objects with the committed tick values.
 * @param {Map<string, number>} nextStates
 * @param {Map<string, number>} nextGateValues
 * @param {Map<string, number>} nextPinValues
 */
export function commitSimulationState(nextStates, nextGateValues, nextPinValues) {
  circuitState.wireStates = nextStates;

  for (const wire of circuitState.wires.values()) {
    wire.value = nextStates.get(wire.id) ?? 0;
  }

  for (const [gateId, val] of nextGateValues.entries()) {
    const gate = circuitState.gates.get(gateId);
    if (gate) {
      gate.value = val;
    }
  }

  for (const [pinId, val] of nextPinValues.entries()) {
    const pin = circuitState.pins.get(pinId);
    if (pin) {
      pin.value = val;
    }
  }
}

/**
 * Detects an invalid SR Latch condition (cross-coupled NOR pair where both
 * gates receive an active HIGH external input, forcing Q=0 and Q-bar=0).
 * @returns {string|null} Warning message or null
 */
export function detectInvalidFeedbackState() {
  const norGates = Array.from(circuitState.gates.values()).filter((g) => g.type === 'NOR');
  if (norGates.length < 2) return null;

  const norById = new Map(norGates.map((g) => [g.id, g]));

  for (const gateA of norGates) {
    const outWiresA = getOutgoingWires(gateA);
    for (const wireA of outWiresA) {
      const targetPinB = circuitState.pins.get(wireA.toPinId);
      const gateB = targetPinB ? norById.get(targetPinB.gateId) : null;
      if (!gateB || gateB.id === gateA.id) continue;

      // Check if gateB also feeds back into gateA
      const outWiresB = getOutgoingWires(gateB);
      const feedsBack = outWiresB.some((wB) => {
        const targetPinA = circuitState.pins.get(wB.toPinId);
        return targetPinA && targetPinA.gateId === gateA.id;
      });

      if (feedsBack && gateA.value === 0 && gateB.value === 0) {
        // Check if both have at least one HIGH input
        const aHasHigh = gateA.inputPinIds.some((pid) => (circuitState.pins.get(pid)?.value ?? 0) === 1);
        const bHasHigh = gateB.inputPinIds.some((pid) => (circuitState.pins.get(pid)?.value ?? 0) === 1);
        if (aHasHigh && bHasHigh) {
          return 'Invalid SR state (S=1, R=1): both outputs forced LOW';
        }
      }
    }
  }

  return null;
}

/**
 * Executes a single discrete simulation tick using double buffering.
 * Every gate reads exclusively from `previousStates` and writes to `nextStates`.
 */
export function stepSimulation() {
  // 1. Snapshot the current committed wire signal state.
  const previousStates = new Map(circuitState.wireStates);

  // 2. Create an independent write buffer for the upcoming tick.
  const nextStates = new Map(previousStates);
  const nextGateValues = new Map();
  const nextPinValues = new Map();

  // 3. Evaluate every gate using ONLY previousStates.
  for (const gate of circuitState.gates.values()) {
    const inputs = gate.inputPinIds.map((pinId) => {
      const sourceWire = findWireForInput(pinId);
      const val = sourceWire ? (previousStates.get(sourceWire.id) ?? 0) : 0;
      nextPinValues.set(pinId, val);
      return val;
    });

    let outputValue = 0;

    if (gate.type === 'TOGGLE') {
      outputValue = gate.value ? 1 : 0;
    } else if (gate.type === 'LED') {
      outputValue = inputs[0] ?? 0;
    } else {
      outputValue = evaluateGate(gate.type, inputs);
    }

    nextGateValues.set(gate.id, outputValue);

    for (const outPinId of gate.outputPinIds) {
      nextPinValues.set(outPinId, outputValue);
    }

    if (gate.outputPinIds.length > 0) {
      propagateFromGate(gate, outputValue, nextStates);
    }
  }

  // 4. Commit all calculated signals atomically after every gate is evaluated.
  commitSimulationState(nextStates, nextGateValues, nextPinValues);

  // 5. Increment tick counter.
  circuitState.tickCount += 1;

  // 6. Check for invalid feedback states (e.g., SR Latch S=1, R=1) and notify UI.
  const warning = detectInvalidFeedbackState();
  if (warning && onSimulationLog) {
    onSimulationLog(`Tick ${circuitState.tickCount}: ${warning}`, 'warn');
  }

  if (onSimulationUpdate) {
    onSimulationUpdate(warning);
  }
}

/**
 * Starts continuous tick simulation. Prevents duplicate intervals.
 */
export function startSimulation() {
  if (circuitState.simulationRunning || simTimerId !== null) {
    return;
  }

  circuitState.simulationRunning = true;
  simTimerId = window.setInterval(() => {
    stepSimulation();
  }, circuitState.tickSpeedMs);

  if (onSimulationLog) {
    onSimulationLog(`Simulation started (${circuitState.tickSpeedMs} ms/tick)`, 'info');
  }
  if (onSimulationUpdate) {
    onSimulationUpdate(detectInvalidFeedbackState());
  }
}

/**
 * Pauses continuous simulation and cleans up the active interval timer.
 */
export function pauseSimulation() {
  if (simTimerId !== null) {
    window.clearInterval(simTimerId);
    simTimerId = null;
  }
  circuitState.simulationRunning = false;

  if (onSimulationLog) {
    onSimulationLog(`Simulation paused at tick ${circuitState.tickCount}`, 'info');
  }
  if (onSimulationUpdate) {
    onSimulationUpdate(detectInvalidFeedbackState());
  }
}

/**
 * Resets simulation ticks and clears all wire/gate/LED signal states to LOW (0).
 * Preserves circuit topology and Toggle Input switch settings.
 */
export function resetSimulation() {
  pauseSimulation();
  circuitState.tickCount = 0;

  for (const wire of circuitState.wires.values()) {
    wire.value = 0;
    circuitState.wireStates.set(wire.id, 0);
  }

  for (const gate of circuitState.gates.values()) {
    if (gate.type !== 'TOGGLE') {
      gate.value = 0;
    }
  }

  for (const pin of circuitState.pins.values()) {
    const parent = circuitState.gates.get(pin.gateId);
    if (parent && parent.type === 'TOGGLE' && pin.type === 'OUTPUT') {
      pin.value = parent.value ? 1 : 0;
    } else {
      pin.value = 0;
    }
  }

  if (onSimulationLog) {
    onSimulationLog('Simulation reset to tick 0', 'info');
  }
  if (onSimulationUpdate) {
    onSimulationUpdate(null);
  }
}

/**
 * Updates tick interval (100ms to 2000ms) and restarts active timer if running.
 * @param {number} speedMs
 */
export function updateTickSpeed(speedMs) {
  const clamped = Math.max(100, Math.min(2000, Number(speedMs) || 400));
  circuitState.tickSpeedMs = clamped;

  if (circuitState.simulationRunning) {
    if (simTimerId !== null) {
      window.clearInterval(simTimerId);
      simTimerId = null;
    }
    simTimerId = window.setInterval(() => {
      stepSimulation();
    }, circuitState.tickSpeedMs);
  }
}
