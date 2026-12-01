// NVR Surveillance Card for Home Assistant - v2.1.0
// Classic NVR layout: thumbnail column + one large focused live view.
// Focused panel uses HA's native <ha-camera-stream> for real live video.
// Thumbnails use polled entity_picture snapshots (cheap, no extra stream load).
// v2.0: visual (UI) editor - camera dropdowns, reorder/remove/add, slider, toggles.
// v2.1: height option - "auto", "fill" (fill the screen below the header) or any CSS height.

const NVR_VERSION = "2.1.0";

const NVR_DEFAULTS = {
  thumb_width: 220,
  thumbnail_interval_ms: 1000,
  height: "auto",
  show_name: true,
  show_time: true,
  show_thumb_labels: true,
};

const nvrEscape = (s) =>
  String(s ?? "").replace(/[&<>"']/g, (c) =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c])
  );

const nvrCamName = (cam) => cam.name || cam.entity.replace("camera.", "");

// Turns the height option into a CSS height, or null for "auto".
const nvrHeightCss = (value) => {
  const v = String(value ?? "auto").trim().toLowerCase();
  if (!v || v === "auto") return null;
  if (v === "fill") return "calc(100dvh - var(--header-height, 56px))";
  if (/^\d+(\.\d+)?$/.test(v)) return `${v}px`;
  // Allow normal CSS lengths/calc(), but strip anything that could break out of the rule
  return String(value).replace(/[;{}<>"']/g, "").trim() || null;
};

/* ------------------------------------------------------------------ */
/* Card                                                                */
/* ------------------------------------------------------------------ */

class NvrSurveillanceCard extends HTMLElement {
  static getConfigElement() {
    return document.createElement("nvr-surveillance-card-editor");
  }

  static getStubConfig(hass) {
    const cameras = Object.keys(hass.states)
      .filter((e) => e.startsWith("camera."))
      .sort()
      .slice(0, 6)
      .map((entity) => ({ entity }));
    return { ...NVR_DEFAULTS, cameras };
  }

  setConfig(config) {
    if (config.cameras !== undefined && !Array.isArray(config.cameras)) {
      throw new Error("nvr-surveillance-card: 'cameras' must be a list");
    }
    this._config = { ...NVR_DEFAULTS, ...config };
    this._cameras = (config.cameras || []).filter((c) => c && c.entity);
    if (!this._cameras.some((c) => c.entity === this._selected)) {
      this._selected = this._cameras.length ? this._cameras[0].entity : null;
    }
    if (this._hass) this._render();
    this._restartTimers();
  }

  set hass(hass) {
    this._hass = hass;
    if (!this._rendered && this._config) this._render();
  }

  getCardSize() {
    return 8;
  }

  connectedCallback() {
    this._connected = true;
    this._restartTimers();
  }

  disconnectedCallback() {
    this._connected = false;
    this._stopTimers();
  }

  _stopTimers() {
    clearInterval(this._pollTimer);
    clearInterval(this._clockTimer);
    this._pollTimer = null;
    this._clockTimer = null;
  }

  _restartTimers() {
    this._stopTimers();
    if (!this._connected || !this._config) return;
    const ms = Math.max(250, Number(this._config.thumbnail_interval_ms) || 1000);
    this._pollTimer = setInterval(() => this._updateThumbnails(), ms);
    this._clockTimer = setInterval(() => this._tickClock(), 1000);
  }

  _render() {
    if (!this.shadowRoot) this.attachShadow({ mode: "open" });
    const root = this.shadowRoot;
    const cfg = this._config;
    const thumbWidth = Number(cfg.thumb_width) || NVR_DEFAULTS.thumb_width;
    const fixedHeight = nvrHeightCss(cfg.height);
    const containerSize = fixedHeight
      ? `height: ${fixedHeight}; min-height: 240px;`
      : `height: 100%; min-height: 480px;`;

    const style = `
      <style>
        :host {
          display: block;
          background: #000;
          border-radius: 6px;
          overflow: hidden;
          font-family: "Roboto Mono", "Consolas", monospace;
        }
        .nvr-container {
          display: flex;
          ${containerSize}
          background: #000;
        }
        .thumb-column {
          display: flex;
          flex-direction: column;
          width: ${thumbWidth}px;
          flex-shrink: 0;
          overflow-y: auto;
          background: #050505;
          border-right: 1px solid #1a1a1a;
        }
        .thumb-column::-webkit-scrollbar { width: 6px; }
        .thumb-column::-webkit-scrollbar-thumb { background: #222; }
        .thumb {
          position: relative;
          cursor: pointer;
          border: 2px solid transparent;
          margin: 3px;
          border-radius: 3px;
          overflow: hidden;
          background: #111;
          aspect-ratio: 16 / 9;
          flex-shrink: 0;
        }
        .thumb.selected {
          border-color: #00e5c7;
          box-shadow: 0 0 8px rgba(0, 229, 199, 0.4);
        }
        .thumb img {
          width: 100%;
          height: 100%;
          object-fit: cover;
          display: block;
        }
        .thumb-label {
          position: absolute;
          left: 0;
          right: 0;
          bottom: 0;
          padding: 2px 6px;
          font-size: 11px;
          letter-spacing: 1px;
          text-transform: uppercase;
          color: #00e5c7;
          background: linear-gradient(transparent, rgba(0, 0, 0, 0.85));
        }
        .main-panel {
          position: relative;
          flex: 1;
          min-width: 0;
          display: flex;
          align-items: center;
          justify-content: center;
          background: #000;
          overflow: hidden;
        }
        .main-panel ha-camera-stream {
          width: 100%;
          height: 100%;
          display: block;
        }
        .overlay {
          position: absolute;
          top: 8px;
          z-index: 2;
          padding: 3px 8px;
          font-size: 13px;
          letter-spacing: 1px;
          text-transform: uppercase;
          color: #00e5c7;
          background: rgba(0, 0, 0, 0.6);
          border: 1px solid rgba(0, 229, 199, 0.3);
          border-radius: 3px;
          pointer-events: none;
        }
        .main-label { left: 8px; }
        .main-time { right: 8px; }
        .empty {
          padding: 24px;
          color: #00e5c7;
          text-align: center;
        }
      </style>`;

    if (!this._cameras.length) {
      root.innerHTML = `${style}<div class="empty">No cameras configured - add one in the card editor.</div>`;
      this._mainPanel = null;
      this._rendered = true;
      return;
    }

    root.innerHTML = `
      ${style}
      <div class="nvr-container">
        <div class="thumb-column">
          ${this._cameras
            .map(
              (cam) => `
            <div class="thumb" data-entity="${nvrEscape(cam.entity)}">
              <img alt="">
              ${cfg.show_thumb_labels ? `<div class="thumb-label">${nvrEscape(nvrCamName(cam))}</div>` : ""}
            </div>`
            )
            .join("")}
        </div>
        <div class="main-panel">
          ${cfg.show_name ? `<div class="overlay main-label"></div>` : ""}
          ${cfg.show_time ? `<div class="overlay main-time"></div>` : ""}
        </div>
      </div>`;

    root.querySelectorAll(".thumb").forEach((el) =>
      el.addEventListener("click", () => this._select(el.dataset.entity))
    );

    this._mainPanel = root.querySelector(".main-panel");
    this._mainLabel = root.querySelector(".main-label");
    this._mainTime = root.querySelector(".main-time");
    this._rendered = true;

    this._select(this._selected);
    this._updateThumbnails();
    this._tickClock();
  }

  _select(entity) {
    this._selected = entity;
    this.shadowRoot
      .querySelectorAll(".thumb")
      .forEach((el) => el.classList.toggle("selected", el.dataset.entity === entity));
    this._updateMainStream();
    this._updateMainLabel();
  }

  _updateMainStream() {
    if (!this._hass || !this._mainPanel) return;
    const existing = this._mainPanel.querySelector("ha-camera-stream");
    if (existing) existing.remove();

    const stateObj = this._hass.states[this._selected];
    if (!stateObj) return;

    const streamEl = document.createElement("ha-camera-stream");
    streamEl.hass = this._hass;
    streamEl.stateObj = stateObj;
    streamEl.controls = false;
    streamEl.muted = true;
    this._mainPanel.appendChild(streamEl);
  }

  _updateMainLabel() {
    if (!this._mainLabel) return;
    const cam = this._cameras.find((c) => c.entity === this._selected);
    this._mainLabel.textContent = cam ? nvrCamName(cam) : "";
  }

  _tickClock() {
    if (!this._mainTime) return;
    this._mainTime.textContent = new Date().toLocaleString([], {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    });
  }

  _updateThumbnails() {
    if (!this._hass || !this._rendered || !this.shadowRoot) return;
    const now = Date.now();
    this.shadowRoot.querySelectorAll(".thumb").forEach((el) => {
      const stateObj = this._hass.states[el.dataset.entity];
      const pic = stateObj && stateObj.attributes.entity_picture;
      if (!pic) return;
      // entity_picture already carries a valid auth token; bust cache each poll
      const base = pic.split("&t=")[0];
      el.querySelector("img").src = `${base}&t=${now}`;
    });
  }
}

/* ------------------------------------------------------------------ */
/* Visual editor                                                       */
/* ------------------------------------------------------------------ */

const NVR_LABELS = {
  thumb_width: "Thumbnail column width",
  thumbnail_interval_ms: "Thumbnail refresh",
  height: "Card height",
  show_name: "Camera name overlay",
  show_time: "Clock overlay",
  show_thumb_labels: "Thumbnail labels",
  entity: "Camera",
  name: "Display name (optional)",
};

const NVR_HELPERS = {
  height:
    "Fill screen suits a Panel view. You can also type a size such as 720px or 80vh.",
};

const NVR_GENERAL_SCHEMA = [
  {
    name: "thumb_width",
    selector: {
      number: { min: 120, max: 480, step: 10, mode: "slider", unit_of_measurement: "px" },
    },
  },
  {
    name: "thumbnail_interval_ms",
    selector: {
      select: {
        mode: "dropdown",
        options: [
          { value: "500", label: "Every 0.5 seconds" },
          { value: "1000", label: "Every 1 second" },
          { value: "2000", label: "Every 2 seconds" },
          { value: "5000", label: "Every 5 seconds" },
          { value: "10000", label: "Every 10 seconds" },
        ],
      },
    },
  },
  {
    name: "height",
    selector: {
      select: {
        mode: "dropdown",
        custom_value: true,
        options: [
          { value: "auto", label: "Auto (fit the thumbnails)" },
          { value: "fill", label: "Fill screen" },
        ],
      },
    },
  },
  {
    type: "grid",
    name: "",
    schema: [
      { name: "show_name", selector: { boolean: {} } },
      { name: "show_time", selector: { boolean: {} } },
      { name: "show_thumb_labels", selector: { boolean: {} } },
    ],
  },
];

const NVR_CAMERA_SCHEMA = [
  {
    type: "grid",
    name: "",
    schema: [
      { name: "entity", selector: { entity: { filter: { domain: "camera" } } } },
      { name: "name", selector: { text: {} } },
    ],
  },
];

class NvrSurveillanceCardEditor extends HTMLElement {
  setConfig(config) {
    this._config = {
      ...config,
      cameras: (config.cameras || []).map((c) => ({ ...c })),
    };
    if (this.shadowRoot && this._renderedCount === this._config.cameras.length) {
      this._refresh();
    } else {
      this._render();
    }
  }

  set hass(hass) {
    this._hass = hass;
    if (this.shadowRoot) {
      this.shadowRoot.querySelectorAll("ha-form").forEach((f) => (f.hass = hass));
    }
  }

  _label = (schema) => NVR_LABELS[schema.name] ?? schema.name;

  _helper = (schema) => NVR_HELPERS[schema.name];

  _generalData() {
    const d = { ...NVR_DEFAULTS, ...this._config };
    return {
      thumb_width: d.thumb_width,
      thumbnail_interval_ms: String(d.thumbnail_interval_ms),
      height: String(d.height || "auto"),
      show_name: d.show_name,
      show_time: d.show_time,
      show_thumb_labels: d.show_thumb_labels,
    };
  }

  _render() {
    if (!this._config) return;
    if (!this.shadowRoot) this.attachShadow({ mode: "open" });
    const root = this.shadowRoot;
    const cams = this._config.cameras;

    root.innerHTML = `
      <style>
        .section { font-weight: 500; margin: 16px 0 8px; }
        .section:first-child { margin-top: 0; }
        .cam-row {
          display: flex;
          align-items: center;
          gap: 4px;
          margin-bottom: 8px;
          padding: 8px;
          border: 1px solid var(--divider-color);
          border-radius: 8px;
        }
        .cam-row ha-form { flex: 1; min-width: 0; }
        .num { width: 20px; text-align: center; color: var(--secondary-text-color); }
        button.icon {
          background: none;
          border: none;
          cursor: pointer;
          color: var(--primary-text-color);
          padding: 6px;
          border-radius: 50%;
          display: flex;
        }
        button.icon:disabled { opacity: 0.3; cursor: default; }
        button.icon:hover:not(:disabled) { background: var(--secondary-background-color); }
        button.add {
          margin-top: 4px;
          padding: 8px 16px;
          border-radius: 18px;
          border: 1px solid var(--primary-color);
          background: none;
          color: var(--primary-color);
          cursor: pointer;
          font-weight: 500;
        }
        .hint { color: var(--secondary-text-color); font-size: 13px; margin-bottom: 8px; }
      </style>
      <div class="section">Display</div>
      <ha-form id="general"></ha-form>
      <div class="section">Cameras</div>
      ${cams.length ? "" : `<div class="hint">No cameras yet - add one below.</div>`}
      <div id="cams">
        ${cams
          .map(
            (_, i) => `
          <div class="cam-row" data-index="${i}">
            <div class="num">${i + 1}</div>
            <ha-form></ha-form>
            <button class="icon up" title="Move up"><ha-icon icon="mdi:arrow-up"></ha-icon></button>
            <button class="icon down" title="Move down"><ha-icon icon="mdi:arrow-down"></ha-icon></button>
            <button class="icon remove" title="Remove"><ha-icon icon="mdi:delete"></ha-icon></button>
          </div>`
          )
          .join("")}
      </div>
      <button class="add">+ Add camera</button>`;

    const general = root.getElementById("general");
    general.schema = NVR_GENERAL_SCHEMA;
    general.computeLabel = this._label;
    general.computeHelper = this._helper;
    general.hass = this._hass;
    general.addEventListener("value-changed", (ev) => {
      ev.stopPropagation();
      const v = { ...ev.detail.value };
      v.thumbnail_interval_ms =
        Number(v.thumbnail_interval_ms) || NVR_DEFAULTS.thumbnail_interval_ms;
      const next = { ...this._config, ...v };
      // Keep YAML tidy: "auto" is the default, so don't write it out
      const h = String(next.height ?? "").trim();
      if (!h || h.toLowerCase() === "auto") delete next.height;
      else next.height = h;
      this._update(next);
    });

    root.querySelectorAll(".cam-row").forEach((row) => {
      const i = Number(row.dataset.index);
      const form = row.querySelector("ha-form");
      form.schema = NVR_CAMERA_SCHEMA;
      form.computeLabel = this._label;
      form.hass = this._hass;
      form.addEventListener("value-changed", (ev) => {
        ev.stopPropagation();
        const cam = { ...ev.detail.value };
        if (!cam.name) delete cam.name;
        const cameras = [...this._config.cameras];
        cameras[i] = cam;
        this._update({ ...this._config, cameras });
      });
      row.querySelector(".up").addEventListener("click", () => this._move(i, -1));
      row.querySelector(".down").addEventListener("click", () => this._move(i, 1));
      row.querySelector(".remove").addEventListener("click", () => this._remove(i));
    });

    root.querySelector(".add").addEventListener("click", () => this._add());

    this._renderedCount = cams.length;
    this._refresh();
  }

  _refresh() {
    const root = this.shadowRoot;
    if (!root) return;
    const cams = this._config.cameras;
    const general = root.getElementById("general");
    if (general) general.data = this._generalData();
    root.querySelectorAll(".cam-row").forEach((row, i) => {
      row.querySelector("ha-form").data = cams[i] || {};
      row.querySelector(".up").disabled = i === 0;
      row.querySelector(".down").disabled = i === cams.length - 1;
    });
  }

  _move(i, delta) {
    const cameras = [...this._config.cameras];
    const j = i + delta;
    if (j < 0 || j >= cameras.length) return;
    [cameras[i], cameras[j]] = [cameras[j], cameras[i]];
    this._update({ ...this._config, cameras });
    this._refresh();
  }

  _remove(i) {
    const cameras = this._config.cameras.filter((_, idx) => idx !== i);
    this._update({ ...this._config, cameras });
    this._render();
  }

  _add() {
    const used = new Set(this._config.cameras.map((c) => c.entity));
    const next =
      Object.keys(this._hass ? this._hass.states : {})
        .filter((e) => e.startsWith("camera.") && !used.has(e))
        .sort()[0] || "";
    const cameras = [...this._config.cameras, { entity: next }];
    this._update({ ...this._config, cameras });
    this._render();
  }

  _update(config) {
    this._config = config;
    this.dispatchEvent(
      new CustomEvent("config-changed", {
        detail: { config },
        bubbles: true,
        composed: true,
      })
    );
  }
}

/* ------------------------------------------------------------------ */
/* Registration                                                        */
/* ------------------------------------------------------------------ */

if (!customElements.get("nvr-surveillance-card-editor")) {
  customElements.define("nvr-surveillance-card-editor", NvrSurveillanceCardEditor);
}
if (!customElements.get("nvr-surveillance-card")) {
  customElements.define("nvr-surveillance-card", NvrSurveillanceCard);
}

window.customCards = window.customCards || [];
if (!window.customCards.some((c) => c.type === "nvr-surveillance-card")) {
  window.customCards.push({
    type: "nvr-surveillance-card",
    name: "NVR Surveillance Card",
    description: "Classic NVR-style layout: thumbnail column + large focused live view",
    preview: true,
  });
}

console.info(
  `%c NVR-SURVEILLANCE-CARD %c v${NVR_VERSION} `,
  "color:#000;background:#00e5c7;font-weight:bold",
  "color:#00e5c7;background:#000"
);
