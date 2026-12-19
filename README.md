# GateCraft (Lite) — Digital Logic Simulator

A browser-based Digital Logic Simulator built with pure HTML5, CSS3, Vanilla JavaScript (ES6+ modules), SVG, `localStorage`, and JSON APIs—with zero external frameworks or graph/simulation libraries.

---

## A. Project Overview

GateCraft (Lite) is an interactive digital circuit IDE that allows users to place logic components on a 20px fixed-grid workspace, wire output pins to input pins, toggle binary inputs, run a feedback-safe discrete tick simulation engine, and save/load circuits via `localStorage` and JSON export/import.

---

## B. Technologies Used

- **HTML5**: Semantic IDE shell, accessible controls, native `<input type="file">` for JSON import.
- **CSS3**: Dark-mode design system with CSS custom properties, fixed 20px/100px grid background, and responsive layout.
- **Vanilla JavaScript (ES6+ Modules)**: Modular state management, pointer-event dragging, directed-graph validation, double-buffered simulation engine, and atomic JSON serialization.
- **SVG**: Live-updating cubic Bezier wire overlay (`#wire-layer`) and crisp logic gate symbols.
- **Browser `localStorage` & JSON APIs**: Debounced and immediate auto-save under `gatecraft_circuit_v1` with schema validation.

---

## C. Features

- **7 Interactive Components**:
  - `AND` Gate (2 inputs, 1 output)
  - `OR` Gate (2 inputs, 1 output)
  - `NOT` Gate (1 input, 1 output)
  - `XOR` Gate (2 inputs, 1 output)
  - `NOR` Gate (2 inputs, 1 output — used in cross-coupled SR Latches)
  - `TOGGLE` Input (interactive `0` / `1` switch)
  - `LED` Output (visualizes `HIGH (1)` / `LOW (0)` state)
- **Fixed-Grid Workspace**: 20px grid snapping, workspace boundary clamping, zoom controls (`50%`–`150%`), click-to-add and drag-from-sidebar placement, and live wire updates during component dragging.
- **Directed-Graph Wiring**: `OUTPUT -> INPUT` validation, one-driver-per-input enforcement, multi-fanout from outputs, duplicate/self-pin rejection, temporary cursor-following wire, and click-to-select/delete wires.
- **Double-Buffered Tick Engine**: Play, Pause, Single-Step, Reset, adjustable tick speed (`100 ms`–`2000 ms`), tick counter, invalid SR Latch state warning (`S=1, R=1`), and collapsible Simulation Event Log.
- **Presets & Persistence**: Built-in **Half Adder** and **SR Latch (NOR)** presets, JSON export/import with atomic validation and collision-safe ID generation, and automatic `localStorage` persistence across browser refreshes.

---

## D. Architecture

- `js/state.js`: Centralized `circuitState` (`gates`, `pins`, `wires`, `wireStates`, selection, simulation settings) and collision-safe ID generator (`generateUniqueId`, `syncIdCountersFromState`).
- `js/pins.js`: Pin creation (`createPin`), absolute coordinate updates (`updatePinPositionsForGate`), and wire lookup (`findWireForInput`, `findWiresConnectedToPin`).
- `js/components.js`: `COMPONENT_CATALOG`, `createComponent`, `moveComponent`, and `deleteComponent`.
- `js/wiring.js`: `validateWireConnection`, `computeWirePath`, `createWire`, `removeWire`, `renderWireElement`, `updateWiresForGate`, and `updateTempWire`.
- `js/simulation.js`: `evaluateGate`, `stepSimulation`, `propagateFromGate`, `commitSimulationState`, `detectInvalidFeedbackState`, `startSimulation`, `pauseSimulation`, `resetSimulation`, and `updateTickSpeed`.
- `js/serialization.js`: `serializeCircuit`, `validateCircuitData`, `loadCircuitData`, and `exportCircuitToFile`.
- `js/storage.js`: `saveCircuitNow`, `scheduleAutoSave`, and `restoreCircuitFromStorage`.
- `js/presets.js`: `loadHalfAdderPreset` and `loadSRLatchPreset`.
- `js/ui.js` & `js/app.js`: DOM rendering, inspector, toasts, modals, pointer interactions, and keyboard shortcuts.

---

## E. How to Run

No build step or package installation is required. Serve the project directory with any static HTTP server:

```bash
# Python 3
python -m http.server 8123

# Or Node.js
npx serve .
```

Then open `http://localhost:8123` in a modern browser.

### Deploying to Vercel

This project is a zero-build static ES-module application with [vercel.json](vercel.json) included:
- **Vercel Dashboard**: Import the repository (Framework Preset: **Other**, Build Command: *(leave empty)*, Output Directory: `.`) and click **Deploy**.
- **Vercel CLI**: Run `vercel --prod` from the project root.

---

## F. Circuit Simulation Explanation

GateCraft uses a **synchronous discrete tick engine** with **double buffering**:
- Each tick snapshots the committed wire signals (`previousStates`) and writes newly computed gate outputs into an isolated buffer (`nextStates`).
- Because every gate reads exclusively from `previousStates`, feedback loops (such as cross-coupled NOR gates in an SR Latch) never cause infinite recursion or stack overflows, and evaluation order within the `gates` map never affects the result.

---

## G. JSON Format

```json
{
  "schemaVersion": 1,
  "application": "GateCraft Lite",
  "gates": [
    {
      "id": "gate_001",
      "type": "AND",
      "label": "AND Gate",
      "x": 340,
      "y": 240,
      "width": 120,
      "height": 80,
      "value": 0,
      "inputPinIds": ["pin_001", "pin_002"],
      "outputPinIds": ["pin_003"]
    }
  ],
  "pins": [
    {
      "id": "pin_001",
      "gateId": "gate_001",
      "type": "INPUT",
      "index": 0,
      "value": 0,
      "offsetX": 0,
      "offsetY": 20,
      "x": 340,
      "y": 260
    }
  ],
  "wires": [
    {
      "id": "wire_001",
      "fromPinId": "pin_003",
      "toPinId": "pin_004",
      "value": 0
    }
  ],
  "settings": {
    "tickSpeedMs": 400
  },
  "metadata": {
    "name": "Untitled Circuit"
  }
}
```

---

## H. Screenshots & Verification Checklist

### Half Adder Preset (`A = 1`, `B = 0` → `SUM = 1`, `CARRY = 0`)
![GateCraft Half Adder Preset](assets/screenshots/half-adder.png)

### SR Latch Preset (`S = 1`, `R = 0` → `Q = 1`, `Q-bar = 0`)
![GateCraft SR Latch Preset](assets/screenshots/sr-latch.png)

All mandatory checkpoints were verified in a live browser (`http://localhost:8123`) with zero console errors:

- [x] Fixed-grid workspace with DOM components and SVG wire overlay
- [x] Place, drag (20px grid snap), and delete `AND`, `OR`, `NOT`, `XOR`, `NOR`, `TOGGLE`, and `LED` components
- [x] Directed `OUTPUT -> INPUT` wiring, validation rejections, and individual wire deletion
- [x] Visual `HIGH (1)` and `LOW (0)` states on wires, pins, toggles, and LEDs
- [x] Double-buffered tick engine with Play, Pause, Single-Step, Reset, and adjustable speed (`100 ms`–`2000 ms`)
- [x] Cross-coupled NOR SR Latch preset (Set, Hold retention, Reset, and `S=1, R=1` invalid state warning)
- [x] Half Adder preset verified across all 4 truth-table combinations
- [x] Clean deletion of components with attached wires (zero dangling pins/wires/SVG elements)
- [x] JSON export/import and `localStorage` auto-save/restore across page refresh

---

## Technical Questions

### Question 01

> *"Open your `stepSimulation` function and walk me through two ticks of an SR-Latch using your actual variables. What would break in your code if you updated the wire values directly instead of using a second buffer?"*

**Implementation:** `stepSimulation()` in `js/simulation.js`

```js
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
  ...
}
```

**Two-Tick Walkthrough of the SR Latch (`Set = 1`, `Reset = 0`):**

When `loadSRLatchPreset()` initializes the SR Latch, `createWire()` sets each wire's initial value in `circuitState.wireStates` from `fromPin.value`:
- `Set (S)` (`TOGGLE`, `value = 1`) → `Set` input wire (`wire_002`) = `1`
- `Reset (R)` (`TOGGLE`, `value = 0`) → `Reset` input wire (`wire_001`) = `0`
- Feedback wires (`wire_003` from `NOR (Q-bar)`, `wire_004` from `NOR (Q)`) and LED wires (`wire_005`, `wire_006`) = `0`

- **Tick 1**:
  1. `previousStates` snapshots `circuitState.wireStates` (`Reset` wire = `0`, `Set` wire = `1`, feedback wires = `0`). `nextStates` is initialized as an independent copy of `previousStates`.
  2. `Reset (R)` (`TOGGLE`, `value = 0`) and `Set (S)` (`TOGGLE`, `value = 1`) write `0` and `1` to their respective outgoing wires in `nextStates` via `propagateFromGate`.
  3. `NOR (Q)` (`gate_003`) reads its inputs from `previousStates` via `findWireForInput`: `Reset` wire = `0` and `Q-bar` feedback wire (`wire_003`) = `0`. `evaluateGate('NOR', [0, 0])` returns `1`. `propagateFromGate` writes `1` into `nextStates` for `NOR (Q)`'s outgoing wires (`wire_004` feedback to `NOR (Q-bar)` and `wire_005` to the `Q` LED).
  4. `NOR (Q-bar)` (`gate_004`) reads its inputs from `previousStates`: `Q` feedback wire (`wire_004`) = `0` (still `0` in `previousStates`!) and `Set` wire (`wire_002`) = `1`. `evaluateGate('NOR', [0, 1])` returns `0`. `propagateFromGate` writes `0` into `nextStates` for `NOR (Q-bar)`'s outgoing wires (`wire_003` feedback to `NOR (Q)` and `wire_006` to the `Q-bar` LED).
  5. `commitSimulationState(nextStates, nextGateValues, nextPinValues)` commits `nextStates` to `circuitState.wireStates` and increments `circuitState.tickCount` to `1`. Now `Q` feedback wire = `1` and `Q-bar` feedback wire = `0`.
- **Tick 2**:
  1. `previousStates` snapshots `circuitState.wireStates` (`Reset` wire = `0`, `Set` wire = `1`, `Q` feedback wire = `1`, `Q-bar` feedback wire = `0`).
  2. `NOR (Q)` reads `Reset` wire = `0` and `Q-bar` feedback wire = `0` from `previousStates` → `evaluateGate('NOR', [0, 0])` returns `1` into `nextStates`.
  3. `NOR (Q-bar)` reads `Q` feedback wire = `1` and `Set` wire = `1` from `previousStates` → `evaluateGate('NOR', [1, 1])` returns `0` into `nextStates`.
  4. `commitSimulationState` commits `nextStates` (`Q = 1`, `Q-bar = 0`) and increments `circuitState.tickCount` to `2`, with the `Q` LED reading `1` and `Q-bar` LED reading `0`.

**What would break without `nextStates` (direct in-place mutation of `circuitState.wireStates`):**
- If `propagateFromGate` wrote directly to `circuitState.wireStates`, then whichever gate appears earlier in `circuitState.gates.values()` (`NOR (Q)` vs `NOR (Q-bar)`) would overwrite the shared feedback wire before the second gate reads it.
- Evaluation results would become **iteration-order-dependent** (a gate's output would depend on insertion order into the `Map` rather than synchronous clock/tick semantics), causing asymmetric race conditions or oscillation artifacts in feedback circuits.
- Double buffering also eliminates any need for recursive `getOutput()` calls, preventing infinite recursion and stack overflows on cyclic graphs.

---

### Question 02

> *"When I delete a gate that has 3 wires attached, show me everything you clean up in your state and on the screen. Also, after I import a saved JSON file and place a new gate, how do you stop its ID from clashing with the imported ones?"*

**1. Complete Gate & Wire Cleanup (`deleteComponent` in `js/components.js` and `removeWire` in `js/wiring.js`):**

```js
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
```

When a gate with 3 attached wires is deleted:
1. `allPinIds` gathers all `inputPinIds` and `outputPinIds` on the gate.
2. `findWiresConnectedToPin` finds all 3 wires referencing any of those pins, deduplicated in `wireIdsToRemove`.
3. `removeWire(wireId)` runs for each of the 3 wires:
   - Resets the target `INPUT` pin's `value` to `0` (`LOW`).
   - Deletes the wire from `circuitState.wires` and `circuitState.wireStates`.
   - Clears `circuitState.selectedWireId` if that wire was selected.
   - Removes the SVG `<g data-wire-id="...">` element from `#wire-layer`.
4. Each pin ID in `allPinIds` is cleared from `circuitState.wiringFromPinId` (if active) and deleted from `circuitState.pins`.
5. The gate is deleted from `circuitState.gates`, `circuitState.selectedGateId` is cleared, and `.gate-node[data-gate-id="${gateId}"]` is removed from `#component-layer`.
6. The caller updates the empty state, clears any temporary wire, refreshes the inspector (`renderInspector`), and persists the updated circuit via `saveCircuitNow()`.

**2. Preventing ID Collisions After JSON Import (`syncIdCountersFromState` and `generateUniqueId` in `js/state.js`):**

```js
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
```

When `loadCircuitData(data)` in `js/serialization.js` imports a JSON file, it calls `syncIdCountersFromState()` immediately after populating `circuitState.gates`, `circuitState.pins`, and `circuitState.wires`. This scans all imported IDs and advances `idCounters.gate`, `idCounters.pin`, and `idCounters.wire` past the highest imported numeric suffix. Furthermore, `generateUniqueId()` always checks `hasExistingId(candidate)` against all three `Map` collections in a `while` loop, guaranteeing zero ID collisions even if an imported file contains non-sequential or custom-formatted IDs.
