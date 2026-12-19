/**
 * UI rendering, DOM synchronization, inspector, toasts, modals, and event log.
 */

import { circuitState } from './state.js';
import { COMPONENT_CATALOG, deleteComponent } from './components.js';
import { renderWireElement, removeWire, updateTempWire } from './wiring.js';
import { saveCircuitNow } from './storage.js';

/**
 * Displays a non-blocking toast notification.
 * @param {string} message
 * @param {'info'|'success'|'warning'|'error'} [type='info']
 * @param {number} [durationMs=3200]
 */
export function showToast(message, type = 'info', durationMs = 3200) {
  const container = document.getElementById('toast-container');
  if (!container) return;

  const toast = document.createElement('div');
  toast.className = `toast toast--${type}`;
  toast.textContent = message;
  container.appendChild(toast);

  window.setTimeout(() => {
    toast.remove();
  }, durationMs);
}

/**
 * Opens a modal dialog with custom HTML body and action buttons.
 * @param {{ title: string, bodyHtml: string, actions: Array<{ label: string, className: string, onClick: Function }> }} config
 */
export function showModal({ title, bodyHtml, actions }) {
  const overlay = document.getElementById('modal-overlay');
  const titleEl = document.getElementById('modal-title');
  const bodyEl = document.getElementById('modal-body');
  const footerEl = document.getElementById('modal-footer');
  if (!overlay || !titleEl || !bodyEl || !footerEl) return;

  titleEl.textContent = title;
  bodyEl.innerHTML = bodyHtml;
  footerEl.innerHTML = '';

  for (const act of actions) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = act.className;
    btn.textContent = act.label;
    btn.addEventListener('click', () => {
      closeModal();
      act.onClick();
    });
    footerEl.appendChild(btn);
  }

  overlay.classList.remove('hidden');
}

export function closeModal() {
  const overlay = document.getElementById('modal-overlay');
  if (overlay) {
    overlay.classList.add('hidden');
  }
}

/**
 * Appends an entry to the collapsible simulation event log.
 * @param {string} message
 * @param {'info'|'warn'} [level='info']
 */
export function appendSimLog(message, level = 'info') {
  const container = document.getElementById('sim-log-entries');
  if (!container) return;

  const entry = document.createElement('div');
  entry.className = level === 'warn' ? 'sim-log-entry sim-log-entry--warn' : 'sim-log-entry';
  const time = new Date().toLocaleTimeString([], { hour12: false });
  entry.textContent = `[${time}] ${message}`;
  container.appendChild(entry);

  while (container.children.length > 100) {
    container.firstElementChild.remove();
  }
  container.scrollTop = container.scrollHeight;
}

/**
 * Renders the left sidebar component palette cards.
 * @param {Function} onAddComponent
 */
export function renderComponentPalette(onAddComponent) {
  const palette = document.getElementById('component-palette');
  if (!palette) return;
  palette.innerHTML = '';

  for (const spec of Object.values(COMPONENT_CATALOG)) {
    const card = document.createElement('button');
    card.type = 'button';
    card.className = 'palette-card';
    card.draggable = true;
    card.dataset.componentType = spec.type;
    card.title = `Click or drag to add ${spec.name}`;

    card.innerHTML = `
      <div class="palette-icon" aria-hidden="true">${spec.svgSymbol}</div>
      <div class="palette-info">
        <span class="palette-name">${spec.name}</span>
        <span class="palette-desc">${spec.description}</span>
      </div>
    `;

    card.addEventListener('click', () => onAddComponent(spec.type));
    card.addEventListener('dragstart', (e) => {
      e.dataTransfer.setData('text/plain', spec.type);
      e.dataTransfer.effectAllowed = 'copy';
    });

    palette.appendChild(card);
  }
}

/**
 * Creates or updates the DOM node for a single component on the workspace.
 * @param {object} gate
 */
export function renderGateElement(gate) {
  const layer = document.getElementById('component-layer');
  if (!layer) return;

  const spec = COMPONENT_CATALOG[gate.type];
  let node = layer.querySelector(`.gate-node[data-gate-id="${gate.id}"]`);

  if (!node) {
    node = document.createElement('div');
    node.className = 'gate-node';
    node.dataset.gateId = gate.id;
    node.style.width = `${gate.width}px`;
    node.style.height = `${gate.height}px`;

    const header = document.createElement('div');
    header.className = 'gate-header';
    node.appendChild(header);

    const body = document.createElement('div');
    body.className = 'gate-symbol';
    if (gate.type === 'TOGGLE') {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'toggle-btn';
      btn.dataset.action = 'toggle-input';
      body.appendChild(btn);
    } else if (gate.type === 'LED') {
      const bulb = document.createElement('div');
      bulb.className = 'led-bulb';
      body.appendChild(bulb);
    } else {
      body.innerHTML = spec.svgSymbol;
    }
    node.appendChild(body);

    // Render pins
    const createPinEl = (pinId) => {
      const pin = circuitState.pins.get(pinId);
      if (!pin) return;
      const pinEl = document.createElement('div');
      pinEl.className = `pin ${pin.type === 'INPUT' ? 'pin-input' : 'pin-output'}`;
      pinEl.dataset.pinId = pin.id;
      pinEl.dataset.pinType = pin.type;
      pinEl.style.left = `${pin.offsetX}px`;
      pinEl.style.top = `${pin.offsetY}px`;
      pinEl.title = `${pin.type} Pin (${pin.id})`;
      node.appendChild(pinEl);
    };

    gate.inputPinIds.forEach(createPinEl);
    gate.outputPinIds.forEach(createPinEl);

    layer.appendChild(node);
  }

  node.style.left = `${gate.x}px`;
  node.style.top = `${gate.y}px`;
  node.classList.toggle('selected', circuitState.selectedGateId === gate.id);

  const headerEl = node.querySelector('.gate-header');
  if (headerEl) {
    headerEl.textContent = gate.label || spec.name;
  }

  updateGateSignalVisuals(gate, node);
}

/**
 * Updates signal-dependent visuals (pins, toggle switch, LED bulb) for a gate.
 * @param {object} gate
 * @param {HTMLElement} [node]
 */
function updateGateSignalVisuals(gate, node) {
  const el = node || document.querySelector(`.gate-node[data-gate-id="${gate.id}"]`);
  if (!el) return;

  if (gate.type === 'TOGGLE') {
    const btn = el.querySelector('.toggle-btn');
    if (btn) {
      const high = gate.value === 1;
      btn.classList.toggle('is-high', high);
      btn.textContent = high ? '1 HIGH' : '0 LOW';
    }
  } else if (gate.type === 'LED') {
    const bulb = el.querySelector('.led-bulb');
    if (bulb) {
      const high = gate.value === 1;
      bulb.classList.toggle('is-high', high);
      bulb.textContent = high ? '1' : '0';
    }
  }

  for (const pinId of [...gate.inputPinIds, ...gate.outputPinIds]) {
    const pin = circuitState.pins.get(pinId);
    const pinEl = el.querySelector(`.pin[data-pin-id="${pinId}"]`);
    if (pin && pinEl) {
      pinEl.classList.toggle('pin-high', pin.value === 1);
      pinEl.classList.toggle('pin-active-source', circuitState.wiringFromPinId === pinId);
    }
  }
}

/**
 * Re-renders the entire workspace from circuitState (used on load/import/preset/clear).
 */
export function renderFullWorkspace() {
  const wireLayer = document.getElementById('wire-layer');
  const componentLayer = document.getElementById('component-layer');
  if (wireLayer) wireLayer.innerHTML = '';
  if (componentLayer) componentLayer.innerHTML = '';

  for (const gate of circuitState.gates.values()) {
    renderGateElement(gate);
  }
  for (const wire of circuitState.wires.values()) {
    renderWireElement(wire);
  }

  const nameInput = document.getElementById('circuit-name-input');
  if (nameInput) {
    nameInput.value = circuitState.circuitName;
  }

  updateEmptyState();
  updateAllSignalDisplays(null);
}

/**
 * Updates all wire, pin, gate, tick counter, status badge, and inspector visuals
 * without rebuilding DOM nodes.
 * @param {string|null} [warningMsg=null]
 */
export function updateAllSignalDisplays(warningMsg = null) {
  for (const gate of circuitState.gates.values()) {
    updateGateSignalVisuals(gate);
  }

  for (const wire of circuitState.wires.values()) {
    renderWireElement(wire);
  }

  const tickCounter = document.getElementById('tick-counter');
  if (tickCounter) {
    tickCounter.textContent = String(circuitState.tickCount);
  }

  const playBtn = document.getElementById('btn-sim-play');
  const pauseBtn = document.getElementById('btn-sim-pause');
  const statusBadge = document.getElementById('sim-status-badge');

  if (playBtn) playBtn.disabled = circuitState.simulationRunning;
  if (pauseBtn) pauseBtn.disabled = !circuitState.simulationRunning;

  if (statusBadge) {
    statusBadge.textContent = circuitState.simulationRunning ? 'Running' : 'Paused';
    statusBadge.className = `sim-badge ${circuitState.simulationRunning ? 'sim-badge--running' : 'sim-badge--paused'}`;
  }

  const warningBadge = document.getElementById('sim-warning-badge');
  if (warningBadge) {
    if (warningMsg) {
      warningBadge.textContent = warningMsg;
      warningBadge.classList.remove('hidden');
    } else {
      warningBadge.textContent = '';
      warningBadge.classList.add('hidden');
    }
  }

  const wiringBanner = document.getElementById('wiring-banner');
  if (wiringBanner) {
    wiringBanner.classList.toggle('hidden', !circuitState.wiringFromPinId);
  }

  renderInspector();
}

/**
 * Updates selection highlight classes across gates and wires.
 */
export function updateSelectionVisuals() {
  document.querySelectorAll('.gate-node').forEach((el) => {
    el.classList.toggle('selected', el.dataset.gateId === circuitState.selectedGateId);
  });
  document.querySelectorAll('.wire-group').forEach((el) => {
    el.classList.toggle('wire-selected', el.getAttribute('data-wire-id') === circuitState.selectedWireId);
  });
  renderInspector();
}

/**
 * Shows or hides the empty-workspace guidance overlay.
 */
export function updateEmptyState() {
  const emptyEl = document.getElementById('empty-state');
  if (emptyEl) {
    emptyEl.classList.toggle('hidden', circuitState.gates.size > 0);
  }
}

/**
 * Updates the save status badge in the top bar.
 * @param {'saving'|'saved'|'error'} status
 * @param {string} [detail='']
 */
export function updateSaveStatusUI(status, detail = '') {
  const el = document.getElementById('save-status');
  if (!el) return;
  const textEl = el.querySelector('.save-text');

  el.classList.remove('save-status--saving', 'save-status--saved', 'save-status--error');
  if (status === 'saving') {
    el.classList.add('save-status--saving');
    if (textEl) textEl.textContent = 'Saving...';
  } else if (status === 'error') {
    el.classList.add('save-status--error');
    if (textEl) textEl.textContent = 'Save failed';
    el.title = detail || 'Unable to save to localStorage';
  } else {
    el.classList.add('save-status--saved');
    if (textEl) textEl.textContent = 'Saved';
    el.title = 'Saved to localStorage';
  }
}

/**
 * Renders the right-hand Properties / Inspector panel for the selected gate or wire.
 */
export function renderInspector() {
  const container = document.getElementById('inspector-content');
  if (!container) return;

  if (circuitState.selectedGateId) {
    const gate = circuitState.gates.get(circuitState.selectedGateId);
    if (!gate) {
      circuitState.selectedGateId = null;
    } else {
      const inputsHtml = gate.inputPinIds.length
        ? gate.inputPinIds
            .map((pid, idx) => {
              const p = circuitState.pins.get(pid);
              const val = p?.value ?? 0;
              return `<div class="inspector-kv">
                <span>Input ${idx + 1}</span>
                <span class="signal-pill ${val ? 'signal-pill--high' : 'signal-pill--low'}">${val ? 'HIGH (1)' : 'LOW (0)'}</span>
              </div>`;
            })
            .join('')
        : '<div class="inspector-kv"><span>Inputs</span><span>None</span></div>';

      const outputHtml = gate.outputPinIds.length
        ? gate.outputPinIds
            .map((pid) => {
              const p = circuitState.pins.get(pid);
              const val = p?.value ?? gate.value ?? 0;
              return `<div class="inspector-kv">
                <span>Output</span>
                <span class="signal-pill ${val ? 'signal-pill--high' : 'signal-pill--low'}">${val ? 'HIGH (1)' : 'LOW (0)'}</span>
              </div>`;
            })
            .join('')
        : '';

      const toggleControlHtml =
        gate.type === 'TOGGLE'
          ? `<div class="inspector-section">
              <button id="inspector-toggle-btn" type="button" class="btn ${gate.value ? 'btn-success' : 'btn-secondary'}">
                Switch State: ${gate.value ? 'HIGH (1)' : 'LOW (0)'}
              </button>
            </div>`
          : '';

      container.innerHTML = `
        <div class="inspector-section">
          <div class="inspector-field">
            <label class="inspector-label" for="inspector-gate-label">Component Name</label>
            <input id="inspector-gate-label" class="inspector-input" type="text" value="${escapeHtml(gate.label)}" maxlength="32">
          </div>
          <div class="inspector-kv"><span>Type</span><code>${gate.type}</code></div>
          <div class="inspector-kv"><span>ID</span><code>${gate.id}</code></div>
          <div class="inspector-kv"><span>Position</span><code>(${gate.x}, ${gate.y})</code></div>
        </div>
        <div class="inspector-section">
          <span class="inspector-label">Signals</span>
          ${inputsHtml}
          ${outputHtml}
        </div>
        ${toggleControlHtml}
        <div class="inspector-section">
          <button id="inspector-delete-gate" type="button" class="btn btn-danger">Delete Component</button>
        </div>
      `;

      const labelInput = container.querySelector('#inspector-gate-label');
      labelInput?.addEventListener('input', (e) => {
        gate.label = e.target.value;
        const header = document.querySelector(`.gate-node[data-gate-id="${gate.id}"] .gate-header`);
        if (header) header.textContent = gate.label || COMPONENT_CATALOG[gate.type].name;
        saveCircuitNow();
      });

      const toggleBtn = container.querySelector('#inspector-toggle-btn');
      toggleBtn?.addEventListener('click', () => {
        gate.value = gate.value ? 0 : 1;
        const outPin = circuitState.pins.get(gate.outputPinIds[0]);
        if (outPin) outPin.value = gate.value;
        updateAllSignalDisplays(null);
        saveCircuitNow();
      });

      const delBtn = container.querySelector('#inspector-delete-gate');
      delBtn?.addEventListener('click', () => {
        if (deleteComponent(gate.id)) {
          updateEmptyState();
          updateTempWire(null, null);
          updateAllSignalDisplays(null);
          saveCircuitNow();
          showToast(`Deleted ${gate.type} (${gate.id})`, 'info');
        }
      });
      return;
    }
  }

  if (circuitState.selectedWireId) {
    const wire = circuitState.wires.get(circuitState.selectedWireId);
    if (!wire) {
      circuitState.selectedWireId = null;
    } else {
      const val = circuitState.wireStates.get(wire.id) ?? wire.value ?? 0;
      container.innerHTML = `
        <div class="inspector-section">
          <div class="inspector-kv"><span>Wire ID</span><code>${wire.id}</code></div>
          <div class="inspector-kv"><span>From Pin</span><code>${wire.fromPinId}</code></div>
          <div class="inspector-kv"><span>To Pin</span><code>${wire.toPinId}</code></div>
          <div class="inspector-kv">
            <span>Signal</span>
            <span class="signal-pill ${val ? 'signal-pill--high' : 'signal-pill--low'}">${val ? 'HIGH (1)' : 'LOW (0)'}</span>
          </div>
        </div>
        <div class="inspector-section">
          <button id="inspector-delete-wire" type="button" class="btn btn-danger">Delete Wire</button>
        </div>
      `;

      container.querySelector('#inspector-delete-wire')?.addEventListener('click', () => {
        if (removeWire(wire.id)) {
          updateAllSignalDisplays(null);
          saveCircuitNow();
          showToast(`Deleted wire ${wire.id}`, 'info');
        }
      });
      return;
    }
  }

  container.innerHTML = `
    <div class="inspector-empty">
      <p>Select a component or wire on the workspace to inspect its properties, signal values, and actions.</p>
    </div>
  `;
}

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}
