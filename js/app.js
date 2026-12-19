/**
 * GateCraft (Lite) — Main application entry point and interaction controller.
 */

import {
  circuitState,
  clearCircuitState,
  snapToGrid
} from './state.js';
import {
  COMPONENT_CATALOG,
  createComponent,
  findNonOverlappingPosition,
  moveComponent,
  deleteComponent
} from './components.js';
import { createWire, removeWire, updateTempWire } from './wiring.js';
import {
  setSimulationCallbacks,
  stepSimulation,
  startSimulation,
  pauseSimulation,
  resetSimulation,
  updateTickSpeed
} from './simulation.js';
import {
  loadCircuitData,
  exportCircuitToFile
} from './serialization.js';
import {
  setSaveStatusCallback,
  saveCircuitNow,
  scheduleAutoSave,
  restoreCircuitFromStorage
} from './storage.js';
import { loadHalfAdderPreset, loadSRLatchPreset } from './presets.js';
import {
  showToast,
  showModal,
  closeModal,
  appendSimLog,
  renderComponentPalette,
  renderGateElement,
  renderFullWorkspace,
  updateAllSignalDisplays,
  updateSelectionVisuals,
  updateEmptyState,
  updateSaveStatusUI
} from './ui.js';

let dragState = null;

/**
 * Converts browser client coordinates into workspace canvas coordinates,
 * accounting for viewport scroll offset and current zoom level.
 * @param {number} clientX
 * @param {number} clientY
 * @returns {{ x: number, y: number }}
 */
function screenToWorkspace(clientX, clientY) {
  const canvas = document.getElementById('workspace-canvas');
  const rect = canvas.getBoundingClientRect();
  const zoom = circuitState.zoom || 1;
  return {
    x: (clientX - rect.left) / zoom,
    y: (clientY - rect.top) / zoom
  };
}

/**
 * Applies zoom scale to #workspace-canvas and updates HUD readout.
 * @param {number} nextZoom
 */
function setWorkspaceZoom(nextZoom) {
  const clamped = Math.max(0.5, Math.min(1.5, Math.round(nextZoom * 10) / 10));
  circuitState.zoom = clamped;
  const canvas = document.getElementById('workspace-canvas');
  const readout = document.getElementById('zoom-level');
  if (canvas) {
    canvas.style.transform = `scale(${clamped})`;
  }
  if (readout) {
    readout.textContent = `${Math.round(clamped * 100)}%`;
  }
}

/**
 * Cancels active wire-creation mode if any.
 */
function cancelWiringMode() {
  if (!circuitState.wiringFromPinId) return;
  circuitState.wiringFromPinId = null;
  updateTempWire(null, null);
  updateAllSignalDisplays(null);
}

/**
 * Adds a component to the workspace at a visible or specified position.
 * @param {string} type
 * @param {number|null} [targetX=null]
 * @param {number|null} [targetY=null]
 */
function handleAddComponent(type, targetX = null, targetY = null) {
  const viewport = document.getElementById('workspace-viewport');
  const spec = COMPONENT_CATALOG[type];
  if (!spec) return;

  let baseX = targetX;
  let baseY = targetY;

  if (baseX === null || baseY === null) {
    const scrollX = viewport ? viewport.scrollLeft : 0;
    const scrollY = viewport ? viewport.scrollTop : 0;
    const viewW = viewport ? viewport.clientWidth : 800;
    const viewH = viewport ? viewport.clientHeight : 600;
    baseX = (scrollX + viewW * 0.35) / circuitState.zoom;
    baseY = (scrollY + viewH * 0.3) / circuitState.zoom;
  }

  const pos = findNonOverlappingPosition(type, snapToGrid(baseX), snapToGrid(baseY));
  const gate = createComponent({ type, x: pos.x, y: pos.y });

  circuitState.selectedGateId = gate.id;
  circuitState.selectedWireId = null;

  renderGateElement(gate);
  updateEmptyState();
  updateSelectionVisuals();
  saveCircuitNow();
}

/**
 * Confirms before replacing a non-empty workspace.
 * @param {string} title
 * @param {string} message
 * @param {Function} onConfirm
 */
function confirmReplaceWorkspace(title, message, onConfirm) {
  if (circuitState.gates.size === 0 && circuitState.wires.size === 0) {
    onConfirm();
    return;
  }

  showModal({
    title,
    bodyHtml: `<p>${message}</p>`,
    actions: [
      { label: 'Cancel', className: 'btn btn-secondary btn-sm', onClick: () => {} },
      { label: 'Replace Circuit', className: 'btn btn-primary btn-sm', onClick: onConfirm }
    ]
  });
}

/**
 * Deletes whichever gate or wire is currently selected.
 */
function deleteSelectedItem() {
  if (circuitState.selectedGateId) {
    const id = circuitState.selectedGateId;
    const gate = circuitState.gates.get(id);
    if (deleteComponent(id)) {
      updateEmptyState();
      updateTempWire(null, null);
      updateAllSignalDisplays(null);
      saveCircuitNow();
      showToast(`Deleted ${gate?.type || 'component'} (${id})`, 'info');
    }
    return;
  }

  if (circuitState.selectedWireId) {
    const id = circuitState.selectedWireId;
    if (removeWire(id)) {
      updateAllSignalDisplays(null);
      saveCircuitNow();
      showToast(`Deleted wire (${id})`, 'info');
    }
  }
}

/**
 * Sets up pointer events on the workspace for dragging, wiring, and selection.
 */
function initWorkspaceInteractions() {
  const viewport = document.getElementById('workspace-viewport');
  const canvas = document.getElementById('workspace-canvas');
  if (!viewport || !canvas) return;

  // Sidebar drag-and-drop onto workspace
  canvas.addEventListener('dragover', (e) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'copy';
  });

  canvas.addEventListener('drop', (e) => {
    e.preventDefault();
    const type = e.dataTransfer.getData('text/plain');
    if (COMPONENT_CATALOG[type]) {
      const coords = screenToWorkspace(e.clientX, e.clientY);
      const spec = COMPONENT_CATALOG[type];
      handleAddComponent(type, coords.x - spec.width / 2, coords.y - spec.height / 2);
    }
  });

  canvas.addEventListener('pointerdown', (e) => {
    const pinEl = e.target.closest('.pin');
    if (pinEl) {
      e.stopPropagation();
      const pinId = pinEl.dataset.pinId;
      const pin = circuitState.pins.get(pinId);
      if (!pin) return;

      if (!circuitState.wiringFromPinId) {
        if (pin.type === 'OUTPUT') {
          circuitState.wiringFromPinId = pinId;
          updateAllSignalDisplays(null);
        } else {
          showToast('Start wiring from an OUTPUT pin (right side of a gate).', 'warning');
        }
      } else {
        if (circuitState.wiringFromPinId === pinId) {
          cancelWiringMode();
          return;
        }
        const result = createWire(circuitState.wiringFromPinId, pinId);
        if (result.ok) {
          circuitState.wiringFromPinId = null;
          updateTempWire(null, null);
          updateAllSignalDisplays(null);
          saveCircuitNow();
        } else {
          showToast(result.error, 'error');
        }
      }
      return;
    }

    // Toggle Input switch button click
    const toggleBtn = e.target.closest('[data-action="toggle-input"]');
    if (toggleBtn) {
      e.stopPropagation();
      const gateNode = toggleBtn.closest('.gate-node');
      const gate = gateNode ? circuitState.gates.get(gateNode.dataset.gateId) : null;
      if (gate && gate.type === 'TOGGLE') {
        gate.value = gate.value ? 0 : 1;
        const outPin = circuitState.pins.get(gate.outputPinIds[0]);
        if (outPin) outPin.value = gate.value;
        circuitState.selectedGateId = gate.id;
        circuitState.selectedWireId = null;
        updateAllSignalDisplays(null);
        updateSelectionVisuals();
        saveCircuitNow();
        appendSimLog(`${gate.label} toggled to ${gate.value}`, 'info');
      }
      return;
    }

    // Wire click -> select wire
    const wireGroup = e.target.closest('.wire-group');
    if (wireGroup) {
      e.stopPropagation();
      cancelWiringMode();
      circuitState.selectedWireId = wireGroup.getAttribute('data-wire-id');
      circuitState.selectedGateId = null;
      updateSelectionVisuals();
      return;
    }

    // Gate node -> select and start drag
    const gateNode = e.target.closest('.gate-node');
    if (gateNode) {
      e.stopPropagation();
      cancelWiringMode();
      const gateId = gateNode.dataset.gateId;
      const gate = circuitState.gates.get(gateId);
      if (!gate) return;

      circuitState.selectedGateId = gateId;
      circuitState.selectedWireId = null;
      updateSelectionVisuals();

      const startCoords = screenToWorkspace(e.clientX, e.clientY);
      dragState = {
        gateId,
        offsetX: startCoords.x - gate.x,
        offsetY: startCoords.y - gate.y,
        moved: false
      };
      gateNode.classList.add('dragging');
      gateNode.setPointerCapture?.(e.pointerId);
      return;
    }

    // Empty workspace click -> clear selection & wiring mode
    cancelWiringMode();
    circuitState.selectedGateId = null;
    circuitState.selectedWireId = null;
    updateSelectionVisuals();
  });

  window.addEventListener('pointermove', (e) => {
    if (dragState) {
      const coords = screenToWorkspace(e.clientX, e.clientY);
      const nextX = coords.x - dragState.offsetX;
      const nextY = coords.y - dragState.offsetY;
      dragState.moved = true;
      moveComponent(dragState.gateId, nextX, nextY);
      return;
    }

    if (circuitState.wiringFromPinId) {
      const coords = screenToWorkspace(e.clientX, e.clientY);
      updateTempWire(coords.x, coords.y);
    }
  });

  const endDrag = () => {
    if (!dragState) return;
    const node = document.querySelector(`.gate-node[data-gate-id="${dragState.gateId}"]`);
    if (node) node.classList.remove('dragging');

    if (dragState.moved) {
      renderInspectorPosition(dragState.gateId);
      scheduleAutoSave(200);
    }
    dragState = null;
  };

  window.addEventListener('pointerup', endDrag);
  window.addEventListener('pointercancel', endDrag);
}

/**
 * Updates position readout in inspector after drag without full re-render.
 * @param {string} gateId
 */
function renderInspectorPosition(gateId) {
  if (circuitState.selectedGateId === gateId) {
    updateSelectionVisuals();
  }
}

/**
 * Initializes top bar, simulation bar, modal, and keyboard shortcuts.
 */
function initControls() {
  // Sidebar toggle
  const toggleSidebarBtn = document.getElementById('btn-toggle-sidebar');
  const sidebar = document.getElementById('component-sidebar');
  toggleSidebarBtn?.addEventListener('click', () => {
    const collapsed = sidebar.classList.toggle('collapsed');
    toggleSidebarBtn.setAttribute('aria-expanded', String(!collapsed));
  });

  // Circuit Name
  const nameInput = document.getElementById('circuit-name-input');
  nameInput?.addEventListener('input', (e) => {
    circuitState.circuitName = e.target.value.trim() || 'Untitled Circuit';
    scheduleAutoSave(300);
  });

  // Presets
  const triggerHalfAdder = () => {
    confirmReplaceWorkspace(
      'Load Half Adder Preset?',
      'Loading the Half Adder preset will replace your current workspace.',
      () => {
        loadHalfAdderPreset();
        renderFullWorkspace();
        saveCircuitNow();
        showToast('Loaded Half Adder preset', 'success');
      }
    );
  };

  const triggerSRLatch = () => {
    confirmReplaceWorkspace(
      'Load SR Latch Preset?',
      'Loading the SR Latch preset will replace your current workspace.',
      () => {
        loadSRLatchPreset();
        renderFullWorkspace();
        saveCircuitNow();
        showToast('Loaded SR Latch preset — press Step or Play to latch!', 'success');
      }
    );
  };

  document.getElementById('btn-preset-half-adder')?.addEventListener('click', triggerHalfAdder);
  document.getElementById('btn-empty-half-adder')?.addEventListener('click', triggerHalfAdder);
  document.getElementById('btn-preset-sr-latch')?.addEventListener('click', triggerSRLatch);
  document.getElementById('btn-empty-sr-latch')?.addEventListener('click', triggerSRLatch);

  // New Circuit
  document.getElementById('btn-new-circuit')?.addEventListener('click', () => {
    confirmReplaceWorkspace(
      'Create New Circuit?',
      'This will clear all components and wires from the current workspace.',
      () => {
        pauseSimulation();
        clearCircuitState();
        circuitState.circuitName = 'Untitled Circuit';
        renderFullWorkspace();
        saveCircuitNow();
        showToast('Started a new circuit', 'info');
      }
    );
  });

  // Export JSON
  document.getElementById('btn-export-json')?.addEventListener('click', () => {
    exportCircuitToFile();
    showToast('Exported circuit to JSON', 'success');
  });

  // Import JSON
  const fileInput = document.getElementById('file-import-input');
  document.getElementById('btn-import-json')?.addEventListener('click', () => {
    fileInput.value = '';
    fileInput.click();
  });

  fileInput?.addEventListener('change', (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result));
        const result = loadCircuitData(parsed);
        if (!result.ok) {
          showToast(`Import rejected: ${result.error}`, 'error', 4500);
          return;
        }
        renderFullWorkspace();
        saveCircuitNow();
        showToast(`Imported "${circuitState.circuitName}"`, 'success');
      } catch (err) {
        showToast('Import failed: Invalid JSON syntax.', 'error', 4500);
      }
    };
    reader.onerror = () => {
      showToast('Failed to read selected file.', 'error');
    };
    reader.readAsText(file);
  });

  // Help Modal
  document.getElementById('btn-help')?.addEventListener('click', () => {
    showModal({
      title: 'GateCraft (Lite) — Help & Shortcuts',
      bodyHtml: `
        <p><strong>Building Circuits</strong></p>
        <ul>
          <li>Click or drag any component from the left sidebar onto the grid.</li>
          <li>Drag components to reposition them; they snap to the 20px grid.</li>
          <li>Click an <strong>output pin</strong> (right), then click an <strong>input pin</strong> (left) to create a wire.</li>
          <li>Click any wire or component to inspect or delete it.</li>
        </ul>
        <p><strong>Keyboard Shortcuts</strong></p>
        <ul>
          <li><code>Space</code> — Play / Pause simulation</li>
          <li><code>S</code> — Single-step one simulation tick</li>
          <li><code>R</code> — Reset simulation ticks &amp; signals</li>
          <li><code>Delete</code> / <code>Backspace</code> — Delete selected gate or wire</li>
          <li><code>Esc</code> — Cancel wiring mode or close dialog</li>
        </ul>
      `,
      actions: [{ label: 'Got it', className: 'btn btn-primary btn-sm', onClick: () => {} }]
    });
  });

  document.getElementById('modal-close')?.addEventListener('click', closeModal);
  document.getElementById('modal-overlay')?.addEventListener('click', (e) => {
    if (e.target.id === 'modal-overlay') closeModal();
  });

  // Cancel wiring button
  document.getElementById('btn-cancel-wiring')?.addEventListener('click', cancelWiringMode);

  // Zoom controls
  document.getElementById('btn-zoom-in')?.addEventListener('click', () => setWorkspaceZoom(circuitState.zoom + 0.1));
  document.getElementById('btn-zoom-out')?.addEventListener('click', () => setWorkspaceZoom(circuitState.zoom - 0.1));
  document.getElementById('btn-zoom-reset')?.addEventListener('click', () => setWorkspaceZoom(1));

  // Simulation controls
  document.getElementById('btn-sim-play')?.addEventListener('click', startSimulation);
  document.getElementById('btn-sim-pause')?.addEventListener('click', pauseSimulation);
  document.getElementById('btn-sim-step')?.addEventListener('click', stepSimulation);
  document.getElementById('btn-sim-reset')?.addEventListener('click', resetSimulation);

  const speedSlider = document.getElementById('tick-speed-slider');
  const speedValue = document.getElementById('tick-speed-value');
  speedSlider?.addEventListener('input', (e) => {
    const ms = Number(e.target.value);
    if (speedValue) speedValue.textContent = `${ms} ms`;
    updateTickSpeed(ms);
    scheduleAutoSave(300);
  });

  // Event log drawer
  const logToggleBtn = document.getElementById('btn-toggle-log');
  const logDrawer = document.getElementById('sim-log-drawer');
  logToggleBtn?.addEventListener('click', () => {
    const hidden = logDrawer.classList.toggle('hidden');
    logToggleBtn.setAttribute('aria-expanded', String(!hidden));
  });
  document.getElementById('btn-clear-log')?.addEventListener('click', () => {
    const entries = document.getElementById('sim-log-entries');
    if (entries) entries.innerHTML = '';
  });

  // Keyboard shortcuts
  window.addEventListener('keydown', (e) => {
    const tag = document.activeElement?.tagName;
    const isTyping = tag === 'INPUT' || tag === 'TEXTAREA';

    if (e.key === 'Escape') {
      cancelWiringMode();
      closeModal();
      return;
    }

    if (isTyping) return;

    if (e.key === 'Delete' || e.key === 'Backspace') {
      e.preventDefault();
      deleteSelectedItem();
    } else if (e.key === ' ') {
      e.preventDefault();
      if (circuitState.simulationRunning) {
        pauseSimulation();
      } else {
        startSimulation();
      }
    } else if (e.key === 's' || e.key === 'S') {
      e.preventDefault();
      stepSimulation();
    } else if (e.key === 'r' || e.key === 'R') {
      e.preventDefault();
      resetSimulation();
    }
  });
}

/**
 * Application bootstrap.
 */
function bootstrap() {
  setSaveStatusCallback(updateSaveStatusUI);
  setSimulationCallbacks({
    onUpdate: updateAllSignalDisplays,
    onLog: appendSimLog
  });

  renderComponentPalette((type) => handleAddComponent(type));
  initWorkspaceInteractions();
  initControls();

  const restored = restoreCircuitFromStorage();
  if (restored.found && !restored.ok) {
    showToast(`Could not restore saved circuit: ${restored.error}`, 'warning', 5000);
  }

  // Sync speed slider with restored state
  const speedSlider = document.getElementById('tick-speed-slider');
  const speedValue = document.getElementById('tick-speed-value');
  if (speedSlider) speedSlider.value = String(circuitState.tickSpeedMs);
  if (speedValue) speedValue.textContent = `${circuitState.tickSpeedMs} ms`;

  renderFullWorkspace();
}

document.addEventListener('DOMContentLoaded', bootstrap);
