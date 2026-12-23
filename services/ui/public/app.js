const REGION_META = {
  all: { label: "Global", lat: 28, lon: -125, desc: "All sectors" },
  southeast_asia: { label: "Southeast Asia", lat: 2, lon: 115, desc: "Indonesia, Philippines, Sumatra, Banda Sea" },
  north_america: { label: "North America", lat: 40, lon: -105, desc: "Alaska, California, Hawaii, Mexico, Canada" },
  east_asia_pacific: { label: "East Asia & Pacific", lat: 18, lon: 150, desc: "Japan, Kuril, Kamchatka, Kermadec, Vanuatu" },
  south_america: { label: "South America", lat: -22, lon: -66, desc: "Chile, Peru, Andes, South Sandwich" },
  europe_mediterranean: { label: "Europe & Mediterranean", lat: 46, lon: 14, desc: "Iceland, Greece, Turkey, Italy" },
  global_orbital: { label: "Space & Orbital", lat: 65, lon: 0, desc: "NOAA SWPC Magnetosphere & Auroral Oval" },
};

// Detailed continental outlines [lon, lat] for crisp 60fps orthographic projection
const LAND_POLYLINES = [
  // North America (including Alaska, Baja, Florida, Hudson Bay)
  [[-168,65],[-162,60],[-152,60],[-146,61],[-137,59],[-130,54],[-125,49],[-124,42],[-122,38],[-120,34],[-117,32],[-114,28],[-110,23],[-112,25],[-114,31],[-110,26],[-105,20],[-97,16],[-90,14],[-84,10],[-79,9],[-83,10],[-84,15],[-88,16],[-87,21],[-90,21],[-97,22],[-97,26],[-94,29],[-89,29],[-84,30],[-82,25],[-80,26],[-81,31],[-76,35],[-74,40],[-70,42],[-67,45],[-60,46],[-64,49],[-56,52],[-62,58],[-68,61],[-78,62],[-80,55],[-88,57],[-94,60],[-90,64],[-83,69],[-95,69],[-110,69],[-125,70],[-140,70],[-156,71],[-166,68],[-168,65]],
  // Greenland
  [[-44,60],[-52,65],[-55,73],[-68,77],[-50,82],[-22,82],[-18,75],[-24,70],[-35,66],[-44,60]],
  // Cuba & Hispaniola
  [[-85,22],[-80,23],[-74,20],[-78,20],[-85,22]],
  [[-74,19],[-69,19],[-71,18],[-74,19]],
  // South America
  [[-80,9],[-76,10],[-71,12],[-65,10],[-60,8],[-52,4],[-50,0],[-44,-2],[-35,-6],[-36,-10],[-39,-15],[-41,-22],[-48,-26],[-53,-34],[-58,-38],[-65,-42],[-67,-49],[-69,-55],[-74,-52],[-75,-46],[-73,-39],[-72,-33],[-71,-24],[-71,-18],[-77,-12],[-81,-5],[-80,2],[-80,9]],
  // Continental Europe
  [[-9,37],[-9,43],[-2,43],[-4,48],[1,51],[5,53],[9,55],[10,58],[5,60],[7,63],[14,68],[22,70],[30,70],[28,66],[21,64],[20,60],[16,56],[12,55],[14,54],[19,55],[24,57],[28,60],[30,55],[28,46],[29,41],[24,38],[22,37],[19,40],[14,45],[16,41],[15,38],[12,42],[9,44],[4,43],[0,39],[-5,36],[-9,37]],
  // UK & Ireland
  [[-5,50],[-3,53],[-5,56],[-3,58],[0,53],[1,51],[-5,50]],
  [[-10,52],[-9,55],[-6,54],[-7,52],[-10,52]],
  // Iceland
  [[-24,64],[-19,63],[-14,65],[-16,66],[-23,66],[-24,64]],
  // Africa
  [[-17,15],[-16,21],[-10,30],[-6,35],[3,37],[10,37],[12,33],[20,32],[26,31],[32,31],[35,25],[39,18],[43,12],[51,11],[48,4],[41,-2],[40,-10],[35,-20],[33,-26],[27,-33],[20,-35],[18,-33],[15,-26],[12,-16],[12,-6],[9,0],[9,4],[3,6],[-4,5],[-11,6],[-16,12],[-17,15]],
  // Madagascar
  [[44,-25],[47,-25],[50,-15],[49,-12],[45,-16],[44,-25]],
  // Asia (including Arabia, India, Indochina, Korea, Kamchatka)
  [[28,41],[35,42],[42,42],[50,46],[60,55],[70,66],[85,72],[105,74],[130,72],[150,70],[170,66],[175,62],[162,60],[160,52],[156,51],[155,58],[142,58],[138,52],[135,44],[130,42],[129,35],[126,35],[124,40],[120,38],[122,31],[120,25],[114,22],[108,21],[109,13],[105,9],[101,13],[100,8],[103,2],[100,5],[98,14],[94,16],[89,22],[85,20],[80,12],[77,8],[73,16],[70,22],[66,25],[58,25],[56,22],[52,16],[44,13],[39,21],[35,28],[35,36],[28,41]],
  // Sri Lanka & Taiwan
  [[80,9],[82,7],[80,6],[80,9]],
  [[121,25],[122,23],[120,22],[121,25]],
  // Japan (Kyushu, Honshu, Hokkaido)
  [[130,31],[132,33],[136,34],[140,35],[141,38],[141,41],[145,43],[144,45],[141,45],[140,42],[138,37],[134,35],[130,33],[130,31]],
  // Southeast Asia archipelago (Sumatra, Java, Lesser Sunda, Borneo, Sulawesi, Philippines)
  [[95,5],[99,2],[103,-1],[106,-6],[111,-7],[115,-8],[120,-9],[124,-8]],
  [[109,1],[114,4],[118,6],[119,1],[116,-3],[111,-3],[109,1]],
  [[119,-5],[121,-2],[125,1],[122,-1],[122,-5],[119,-5]],
  [[120,18],[122,16],[124,13],[126,7],[122,7],[121,14],[120,18]],
  // New Guinea
  [[132,-2],[141,-3],[148,-7],[150,-10],[143,-9],[136,-5],[132,-2]],
  // Australia & Tasmania & New Zealand
  [[114,-22],[122,-17],[130,-12],[136,-12],[142,-11],[146,-18],[153,-27],[151,-34],[148,-38],[141,-38],[136,-35],[129,-32],[122,-34],[115,-34],[113,-26],[114,-22]],
  [[145,-41],[148,-41],[147,-43],[145,-41]],
  [[173,-35],[178,-38],[175,-41],[172,-41],[167,-46],[171,-44],[174,-39],[173,-35]],
];

const state = {
  events: [],
  batches: [],
  stats: null,
  sourceFilter: "all",
  regionFilter: "all",
  paused: false,
  wsConnected: false,
  pushCount: 0,
  recentKeys: new Set(),
  ws: null,
  reconnectTimer: null,
  obsOpen: false,
  obsTab: "grafana",
  obsData: null,
  obsTimer: null,
};

const els = {
  loader: document.getElementById("kronos-loader"),
  loaderPct: document.getElementById("loader-pct"),
  loaderBarFill: document.getElementById("loader-bar-fill"),
  wsDot: document.getElementById("ws-dot"),
  wsLabel: document.getElementById("ws-label"),
  wsPushes: document.getElementById("ws-pushes"),
  toastSlot: document.getElementById("toast-slot"),
  heroUtc: document.getElementById("hero-utc-clock"),
  heroEpicenters: document.getElementById("hero-epicenters"),
  heroDlq: document.getElementById("hero-dlq"),
  regionSummary: document.getElementById("region-active-summary"),
  streamScopeDesc: document.getElementById("stream-scope-desc"),
  globeCanvas: document.getElementById("orbital-globe"),
  globeCoords: document.getElementById("globe-coords"),
  kpiMaxMag: document.getElementById("kpi-max-mag"),
  kpiMaxMagRegion: document.getElementById("kpi-max-mag-region"),
  kpiKp: document.getElementById("kpi-kp"),
  kpiKpScale: document.getElementById("kpi-kp-scale"),
  kpiAlerts: document.getElementById("kpi-alerts"),
  kpiAlertsBreakdown: document.getElementById("kpi-alerts-breakdown"),
  kpiTotalEvents: document.getElementById("kpi-total-events"),
  kpiBatchesSummary: document.getElementById("kpi-batches-summary"),
  chartSvg: document.getElementById("timeline-chart"),
  chartReadout: document.getElementById("chart-hover-readout"),
  eventsTbody: document.getElementById("events-tbody"),
  alertsList: document.getElementById("alerts-list"),
  alertsCountMeta: document.getElementById("alerts-count-meta"),
  batchesList: document.getElementById("batches-list"),
  batchesCountMeta: document.getElementById("batches-count-meta"),
  btnBurst: document.getElementById("btn-burst"),
  btnBadBatch: document.getElementById("btn-bad-batch"),
  btnToggleStream: document.getElementById("btn-toggle-stream"),
  streamBtnLabel: document.getElementById("stream-btn-label"),
  btnOpenGrafana: document.getElementById("btn-open-grafana"),
  btnOpenRabbitmq: document.getElementById("btn-open-rabbitmq"),
  utcClock: document.getElementById("utc-clock"),
  // Pipeline nodes & conduits
  pipelineWrap: document.getElementById("pipeline-canvas-wrap"),
  pipelineSvg: document.getElementById("pipeline-svg"),
  packetLayer: document.getElementById("packet-layer"),
  pipeStatIngestor: document.getElementById("pipe-stat-ingestor"),
  pipeStatStaging: document.getElementById("pipe-stat-staging"),
  pipeStatQueue: document.getElementById("pipe-stat-queue"),
  pipeStatDb: document.getElementById("pipe-stat-db"),
  pipeStatWs: document.getElementById("pipe-stat-ws"),
  pipeStatDlq: document.getElementById("pipe-stat-dlq"),
  pipeStatusLine: document.getElementById("pipeline-status-line"),
  nodeDlq: document.getElementById("node-dlq"),
  // Observability drawer
  obsBackdrop: document.getElementById("obs-drawer-backdrop"),
  obsDrawer: document.getElementById("obs-drawer"),
  obsTitle: document.getElementById("obs-drawer-title"),
  obsTs: document.getElementById("obs-drawer-ts"),
  obsExtLink: document.getElementById("obs-ext-link"),
  obsExtLabel: document.getElementById("obs-ext-label"),
  obsRefreshBtn: document.getElementById("obs-refresh-btn"),
  obsCloseBtn: document.getElementById("obs-close-btn"),
  obsBody: document.getElementById("obs-drawer-body"),
};

const REDUCED_MOTION = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

function escapeHtml(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function wrapLon(lon) {
  return ((((lon + 180) % 360) + 360) % 360) - 180;
}

function formatUtcShort(iso) {
  if (!iso) return "--";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toISOString().replace("T", " ").slice(5, 19);
}

function formatUtcAxisTick(iso, multiDay) {
  if (!iso) return "--:--";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "--:--";
  const s = d.toISOString();
  return multiDay ? `${s.slice(5, 10)} ${s.slice(11, 16)}` : s.slice(11, 16);
}

function isSpaceSource(source) {
  return source === "noaa" || source === "csv_space";
}

function formatReading(ev) {
  const val = Number(ev.magnitude_or_index);
  if (Number.isNaN(val)) return "--";
  return isSpaceSource(ev.source) ? `Kp ${val.toFixed(1)}` : `M ${val.toFixed(1)}`;
}

function severityClass(level) {
  switch ((level || "").toUpperCase()) {
    case "CRITICAL": return "sev-critical";
    case "HIGH": return "sev-high";
    case "MODERATE": return "sev-moderate";
    default: return "sev-low";
  }
}

function showToast(message, isError = false) {
  els.toastSlot.innerHTML = `
    <div class="toast ${isError ? "is-error" : ""}">
      <span>${escapeHtml(message)}</span>
      <span class="mono muted">${new Date().toISOString().slice(11, 19)} UTC</span>
    </div>
  `;
  clearTimeout(showToast._timer);
  showToast._timer = setTimeout(() => {
    els.toastSlot.innerHTML = "";
  }, 5000);
}

function updateWsBadge() {
  els.wsDot.className = "status-dot";
  if (state.paused) {
    els.wsDot.classList.add("is-paused");
    els.wsLabel.textContent = "Stream paused";
  } else if (state.wsConnected) {
    els.wsDot.classList.add("is-live");
    els.wsLabel.textContent = "WS connected";
  } else {
    els.wsDot.classList.add("is-offline");
    els.wsLabel.textContent = "Reconnecting";
  }
  const pushText = `${state.pushCount} ${state.pushCount === 1 ? "push" : "pushes"}`;
  els.wsPushes.textContent = pushText;
  els.pipeStatWs.textContent = pushText;
}

/* ============================================================================
 * Orchestrated Full-Viewport Loading Screen (Completes ~650-850ms, Never Stucks)
 * ========================================================================== */
const loaderCtrl = {
  done: false,
  pct: 8,
  setProgress(pct) {
    this.pct = Math.max(this.pct, Math.min(100, pct));
    if (els.loaderPct) els.loaderPct.textContent = `${Math.round(this.pct)}%`;
    if (els.loaderBarFill) els.loaderBarFill.style.transform = `scaleX(${(this.pct / 100).toFixed(3)})`;
  },
  setStep(stepKey, status, labelText) {
    const li = document.querySelector(`.loader-step[data-step="${stepKey}"]`);
    if (!li) return;
    li.classList.remove("is-active", "is-complete");
    if (status === "active") li.classList.add("is-active");
    if (status === "complete") li.classList.add("is-complete");
    const st = li.querySelector(".loader-step-state");
    if (st && labelText) st.textContent = labelText;
  },
  dismiss() {
    if (this.done) return;
    this.done = true;
    this.setStep("api", "complete", "Ready");
    this.setStep("broker", "complete", "4x online");
    this.setStep("ws", "complete", state.wsConnected ? "Live" : "Standby");
    this.setProgress(100);
    if (!els.loader) return;
    const delay = REDUCED_MOTION ? 40 : 180;
    setTimeout(() => {
      els.loader.classList.add("is-done");
      setTimeout(() => {
        els.loader.hidden = true;
        layoutPipelineConduits();
      }, REDUCED_MOTION ? 80 : 300);
    }, delay);
  },
};

/* ============================================================================
 * Tactile Ripple & Loading/Confirmed Button Micro-Interactions
 * ========================================================================== */
function spawnRipple(target, evt) {
  if (REDUCED_MOTION) return;
  const rect = target.getBoundingClientRect();
  const size = Math.max(rect.width, rect.height) * 0.9;
  const x = (evt.clientX ? evt.clientX - rect.left : rect.width / 2) - size / 2;
  const y = (evt.clientY ? evt.clientY - rect.top : rect.height / 2) - size / 2;

  const wave = document.createElement("span");
  wave.className = "ripple-wave";
  wave.style.width = `${size}px`;
  wave.style.height = `${size}px`;
  wave.style.left = `${x}px`;
  wave.style.top = `${y}px`;
  target.appendChild(wave);
  wave.addEventListener("animationend", () => wave.remove(), { once: true });
}

document.addEventListener("click", (evt) => {
  const btn = evt.target.closest(".btn, .region-pill, .seg-btn");
  if (btn && !btn.disabled) {
    spawnRipple(btn, evt);
  }
});

const CHECK_SVG = `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>`;

async function runTactileAction(btn, busyLabel, doneLabel, asyncFn) {
  const iconSlot = btn.querySelector(".btn-icon");
  const labelSlot = btn.querySelector(".btn-label");
  const origIcon = iconSlot ? iconSlot.innerHTML : "";
  const origLabel = labelSlot ? labelSlot.textContent : "";

  btn.disabled = true;
  btn.classList.remove("is-confirmed");
  if (iconSlot) iconSlot.innerHTML = `<span class="btn-spinner"></span>`;
  if (labelSlot && busyLabel) labelSlot.textContent = busyLabel;

  try {
    await asyncFn();
    btn.disabled = false;
    btn.classList.add("is-confirmed");
    if (iconSlot) iconSlot.innerHTML = CHECK_SVG;
    if (labelSlot && doneLabel) labelSlot.textContent = doneLabel;

    setTimeout(() => {
      btn.classList.remove("is-confirmed");
      if (iconSlot) iconSlot.innerHTML = origIcon;
      if (labelSlot) labelSlot.textContent = origLabel;
    }, 1150);
  } catch (err) {
    btn.disabled = false;
    if (iconSlot) iconSlot.innerHTML = origIcon;
    if (labelSlot) labelSlot.textContent = origLabel;
    throw err;
  }
}

/* ============================================================================
 * 60fps Hardware-Accelerated 3D Orthographic Globe (Zero External Libraries)
 * ========================================================================== */
const globe = {
  lat: 28,
  lon: -125,
  targetLat: 28,
  targetLon: -125,
  autoSpin: true,
  dragging: false,
  lastX: 0,
  lastY: 0,
};

function focusGlobeOnRegion(regionKey) {
  const meta = REGION_META[regionKey] || REGION_META.all;
  globe.targetLat = meta.lat;
  globe.targetLon = wrapLon(meta.lon);
  globe.autoSpin = regionKey === "all";
}

function initGlobe() {
  const canvas = els.globeCanvas;
  if (!canvas) return;
  const ctx = canvas.getContext("2d");

  const resize = () => {
    const rect = canvas.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.max(1, Math.floor(rect.width * dpr));
    canvas.height = Math.max(1, Math.floor(rect.height * dpr));
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  };
  resize();
  window.addEventListener("resize", resize);

  canvas.addEventListener("pointerdown", (e) => {
    globe.dragging = true;
    globe.autoSpin = false;
    globe.lastX = e.clientX;
    globe.lastY = e.clientY;
    canvas.setPointerCapture(e.pointerId);
  });

  canvas.addEventListener("pointermove", (e) => {
    if (!globe.dragging) return;
    const dx = e.clientX - globe.lastX;
    const dy = e.clientY - globe.lastY;
    globe.lastX = e.clientX;
    globe.lastY = e.clientY;
    globe.lon = wrapLon(globe.lon - dx * 0.4);
    globe.lat = Math.max(-75, Math.min(75, globe.lat + dy * 0.4));
    globe.targetLat = globe.lat;
    globe.targetLon = globe.lon;
  });

  const endDrag = () => { globe.dragging = false; };
  canvas.addEventListener("pointerup", endDrag);
  canvas.addEventListener("pointercancel", endDrag);

  const DEG = Math.PI / 180;

  function project(latDeg, lonDeg, cx, cy, R, cosLat0, sinLat0, lon0Rad) {
    const latR = latDeg * DEG;
    const dLon = lonDeg * DEG - lon0Rad;
    const cosLat = Math.cos(latR);
    const sinLat = Math.sin(latR);
    const cosDLon = Math.cos(dLon);
    const z = sinLat0 * sinLat + cosLat0 * cosLat * cosDLon;
    if (z < 0) return null;
    const x = cx + R * cosLat * Math.sin(dLon);
    const y = cy - R * (cosLat0 * sinLat - sinLat0 * cosLat * cosDLon);
    return { x, y, z };
  }

  let frameStart = performance.now();

  function renderFrame(now) {
    const dt = Math.min(0.05, (now - frameStart) / 1000);
    frameStart = now;

    if (!globe.dragging) {
      if (globe.autoSpin && !REDUCED_MOTION) {
        globe.targetLon = wrapLon(globe.targetLon + dt * 6.5);
      }
      const dLon = wrapLon(globe.targetLon - globe.lon);
      globe.lon = wrapLon(globe.lon + dLon * Math.min(1, dt * 6));
      globe.lat += (globe.targetLat - globe.lat) * Math.min(1, dt * 6);
    }

    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    if (w > 0 && h > 0) {
      ctx.clearRect(0, 0, w, h);

      const cx = w / 2;
      const cy = h / 2 - 6;
      const R = Math.min(w, h) * 0.41;

      const lat0Rad = globe.lat * DEG;
      const lon0Rad = globe.lon * DEG;
      const cosLat0 = Math.cos(lat0Rad);
      const sinLat0 = Math.sin(lat0Rad);

      // Sphere base fill (quiet obsidian step)
      ctx.beginPath();
      ctx.arc(cx, cy, R, 0, Math.PI * 2);
      ctx.fillStyle = "#0D1322";
      ctx.fill();
      ctx.lineWidth = 1;
      ctx.strokeStyle = "#1E293B";
      ctx.stroke();

      // Subtle orbital ring
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(-0.28);
      ctx.beginPath();
      ctx.ellipse(0, 0, R * 1.18, R * 0.34, 0, 0, Math.PI * 2);
      ctx.strokeStyle = "rgba(56, 189, 248, 0.22)";
      ctx.setLineDash([4, 6]);
      ctx.stroke();
      ctx.restore();

      // Graticule (latitudes & longitudes)
      ctx.lineWidth = 0.75;
      ctx.strokeStyle = "rgba(30, 41, 59, 0.78)";
      for (let lat = -60; lat <= 60; lat += 30) {
        ctx.beginPath();
        let started = false;
        for (let lon = -180; lon <= 180; lon += 6) {
          const p = project(lat, lon, cx, cy, R, cosLat0, sinLat0, lon0Rad);
          if (p) {
            if (!started) { ctx.moveTo(p.x, p.y); started = true; }
            else ctx.lineTo(p.x, p.y);
          } else {
            started = false;
          }
        }
        ctx.stroke();
      }
      for (let lon = -180; lon < 180; lon += 30) {
        ctx.beginPath();
        let started = false;
        for (let lat = -84; lat <= 84; lat += 6) {
          const p = project(lat, lon, cx, cy, R, cosLat0, sinLat0, lon0Rad);
          if (p) {
            if (!started) { ctx.moveTo(p.x, p.y); started = true; }
            else ctx.lineTo(p.x, p.y);
          } else {
            started = false;
          }
        }
        ctx.stroke();
      }

      // Detailed continental outlines (#3D5170 contrast)
      ctx.lineWidth = 1.25;
      ctx.strokeStyle = "#3D5170";
      for (const poly of LAND_POLYLINES) {
        ctx.beginPath();
        let started = false;
        for (const [lon, lat] of poly) {
          const p = project(lat, lon, cx, cy, R, cosLat0, sinLat0, lon0Rad);
          if (p) {
            if (!started) { ctx.moveTo(p.x, p.y); started = true; }
            else ctx.lineTo(p.x, p.y);
          } else {
            started = false;
          }
        }
        ctx.stroke();
      }

      // Focus reticle when a specific region is selected
      if (state.regionFilter !== "all") {
        const target = REGION_META[state.regionFilter];
        const rp = project(target.lat, target.lon, cx, cy, R, cosLat0, sinLat0, lon0Rad);
        if (rp) {
          ctx.strokeStyle = "rgba(56, 189, 248, 0.55)";
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.arc(rp.x, rp.y, 16, 0, Math.PI * 2);
          ctx.stroke();
        }
      }

      // Plot live seismic & space epicenters
      const pulsePhase = (now % 1800) / 1800;
      for (const ev of state.events) {
        if (ev.lat === null || ev.lat === undefined || ev.lon === null || ev.lon === undefined) continue;
        const p = project(Number(ev.lat), Number(ev.lon), cx, cy, R, cosLat0, sinLat0, lon0Rad);
        if (!p) continue;

        const isCrit = ev.hazard_level === "CRITICAL";
        const isHigh = ev.hazard_level === "HIGH";
        const color = isCrit ? "#EF4444" : isHigh ? "#F59E0B" : "#38BDF8";
        const radius = isCrit ? 4.4 : isHigh ? 3.5 : 2.6;

        if ((isCrit || isHigh) && !REDUCED_MOTION) {
          ctx.beginPath();
          ctx.arc(p.x, p.y, radius + pulsePhase * 12, 0, Math.PI * 2);
          ctx.strokeStyle = isCrit
            ? `rgba(239, 68, 68, ${(1 - pulsePhase) * 0.7})`
            : `rgba(245, 158, 11, ${(1 - pulsePhase) * 0.6})`;
          ctx.lineWidth = 1.25;
          ctx.stroke();
        }

        ctx.beginPath();
        ctx.arc(p.x, p.y, radius, 0, Math.PI * 2);
        ctx.fillStyle = color;
        ctx.fill();
      }

      const normLon = wrapLon(globe.lon);
      const latStr = `${Math.abs(globe.lat).toFixed(1)}°${globe.lat >= 0 ? "N" : "S"}`;
      const lonStr = `${Math.abs(normLon).toFixed(1)}°${normLon >= 0 ? "E" : "W"}`;
      els.globeCoords.textContent = `Center ${latStr} · ${lonStr}`;
    }

    requestAnimationFrame(renderFrame);
  }

  requestAnimationFrame(renderFrame);
}

/* ============================================================================
 * Dynamic SVG Pipeline Conduits & 60fps Packet Animator
 * ========================================================================== */
const PIPE_NODE_IDS = [
  "node-ingestor",
  "node-staging",
  "node-rabbitmq",
  "node-workers",
  "node-storage",
  "node-ws",
];

function layoutPipelineConduits() {
  const wrap = els.pipelineWrap;
  const svg = els.pipelineSvg;
  if (!wrap || !svg) return;

  const wrapRect = wrap.getBoundingClientRect();
  if (wrapRect.width === 0 || wrapRect.height === 0) return;

  const svgStyle = window.getComputedStyle(svg);
  if (svgStyle.display === "none") return;

  svg.setAttribute("viewBox", `0 0 ${wrapRect.width.toFixed(1)} ${wrapRect.height.toFixed(1)}`);

  const rects = PIPE_NODE_IDS.map((id) => {
    const el = document.getElementById(id);
    return el ? el.getBoundingClientRect() : null;
  });

  for (let i = 0; i < PIPE_NODE_IDS.length - 1; i++) {
    const pathEl = document.getElementById(`pipe-${i}-${i + 1}`);
    const a = rects[i];
    const b = rects[i + 1];
    if (!pathEl || !a || !b) continue;

    const aMidY = a.top + a.height / 2 - wrapRect.top;
    const bMidY = b.top + b.height / 2 - wrapRect.top;

    if (Math.abs(aMidY - bMidY) < 20) {
      const x1 = a.right - wrapRect.left + 2;
      const x2 = b.left - wrapRect.left - 4;
      const y = (aMidY + bMidY) / 2;
      pathEl.setAttribute("d", `M ${x1.toFixed(1)} ${y.toFixed(1)} L ${x2.toFixed(1)} ${y.toFixed(1)}`);
      pathEl.style.display = "";
    } else {
      pathEl.style.display = "none";
    }
  }

  // Orthogonal DLQ drop: bottom center of #node-workers straight into top of #node-dlq
  const dlqPath = document.getElementById("pipe-dlq");
  const wRect = rects[3];
  const dlqEl = els.nodeDlq;
  if (dlqPath && wRect && dlqEl) {
    const dRect = dlqEl.getBoundingClientRect();
    const wx = wRect.left + wRect.width / 2 - wrapRect.left;
    const wy = wRect.bottom - wrapRect.top + 2;
    const dy = dRect.top - wrapRect.top - 4;
    if (dy > wy) {
      dlqPath.setAttribute("d", `M ${wx.toFixed(1)} ${wy.toFixed(1)} L ${wx.toFixed(1)} ${dy.toFixed(1)}`);
      dlqPath.style.display = "";
    } else {
      dlqPath.style.display = "none";
    }
  }
}

const activePackets = [];

function spawnPacket(pathIds, color, durationPerSeg = 260, onComplete = null, radius = 3.6) {
  if (!els.packetLayer || REDUCED_MOTION) {
    if (onComplete) onComplete();
    return;
  }
  const paths = pathIds
    .map((id) => document.getElementById(id))
    .filter((p) => p && p.style.display !== "none" && p.getAttribute("d"));

  if (paths.length === 0) {
    if (onComplete) onComplete();
    return;
  }

  const circle = document.createElementNS("http://www.w3.org/2000/svg", "circle");
  circle.setAttribute("r", String(radius));
  circle.setAttribute("fill", color);
  els.packetLayer.appendChild(circle);

  activePackets.push({
    el: circle,
    paths,
    segIdx: 0,
    segStart: performance.now(),
    duration: durationPerSeg,
    onComplete,
  });
}

function startPacketLoop() {
  function tick(now) {
    for (let i = activePackets.length - 1; i >= 0; i--) {
      const pkt = activePackets[i];
      const path = pkt.paths[pkt.segIdx];
      if (!path) {
        pkt.el.remove();
        if (pkt.onComplete) pkt.onComplete();
        activePackets.splice(i, 1);
        continue;
      }
      const progress = Math.min(1, (now - pkt.segStart) / pkt.duration);
      const len = path.getTotalLength();
      const pt = path.getPointAtLength(len * progress);
      pkt.el.setAttribute("cx", pt.x.toFixed(1));
      pkt.el.setAttribute("cy", pt.y.toFixed(1));
      if (progress >= 1) {
        pkt.segIdx += 1;
        pkt.segStart = now;
        if (pkt.segIdx >= pkt.paths.length) {
          pkt.el.remove();
          if (pkt.onComplete) pkt.onComplete();
          activePackets.splice(i, 1);
        }
      }
    }
    requestAnimationFrame(tick);
  }
  requestAnimationFrame(tick);

  // Subtle ambient data packet when idle so live conduits remain legible
  if (!REDUCED_MOTION) {
    setInterval(() => {
      if (document.hidden || state.paused || activePackets.length > 0) return;
      spawnPacket(
        ["pipe-0-1", "pipe-1-2", "pipe-2-3", "pipe-3-4", "pipe-4-5"],
        "rgba(56, 189, 248, 0.55)",
        240,
        null,
        2.6
      );
    }, 2800);
  }
}

function flashNode(id, cls = "is-active", ms = 650) {
  const el = document.getElementById(id);
  if (!el) return;
  el.classList.add(cls);
  setTimeout(() => el.classList.remove(cls), ms);
}

function flashWorkerChip(workerId) {
  const idx = (workerId || "").match(/(\d+)/);
  const chip = idx
    ? document.querySelector(`.w-chip[data-worker="worker-${((Number(idx[1]) - 1) % 4) + 1}"]`)
    : document.querySelector(".w-chip");
  if (!chip) return;
  chip.classList.add("is-busy");
  setTimeout(() => chip.classList.remove("is-busy"), 900);
}

function animateBatchProcessed(msg) {
  flashNode("node-ingestor");
  flashNode("node-staging");
  flashNode("node-rabbitmq");
  flashWorkerChip(msg.worker_id);
  spawnPacket(["pipe-0-1", "pipe-1-2", "pipe-2-3"], "#38BDF8", 180, () => {
    flashNode("node-workers");
    spawnPacket(["pipe-3-4", "pipe-4-5"], "#10B981", 180, () => {
      flashNode("node-storage");
      flashNode("node-ws");
    });
  });
  els.pipeStatusLine.textContent = `Committed ${msg.batch_id} (${msg.rows_written} rows via ${msg.worker_id || "worker"})`;
}

function animateBatchFailed(msg) {
  flashNode("node-workers", "is-error", 1000);
  spawnPacket(["pipe-dlq"], "#EF4444", 360, () => {
    els.nodeDlq.classList.add("has-errors");
  });
  els.pipeStatusLine.textContent = `Batch ${msg.batch_id} exhausted 3 retries and routed to batches.dlq`;
}

/* ============================================================================
 * UI Rendering
 * ========================================================================== */
function renderStats() {
  const s = state.stats;
  if (!s) return;

  if (s.max_seismic) {
    const mag = Number(s.max_seismic.magnitude_or_index);
    els.kpiMaxMag.textContent = `${mag.toFixed(1)} Mw`;
    els.kpiMaxMag.className = `kpi-figure mono ${mag >= 6.0 ? "is-critical" : mag >= 4.5 ? "is-warning" : "is-accent"}`;
    els.kpiMaxMagRegion.textContent = s.max_seismic.region || "Global seismic network";
  } else {
    els.kpiMaxMag.textContent = "--";
    els.kpiMaxMag.className = "kpi-figure mono";
    els.kpiMaxMagRegion.textContent = `No seismic records in ${(REGION_META[state.regionFilter] || REGION_META.all).label}`;
  }

  if (s.latest_kp && s.latest_kp.value !== null && s.latest_kp.value !== undefined) {
    const kp = Number(s.latest_kp.value);
    els.kpiKp.textContent = `Kp ${kp.toFixed(1)}`;
    els.kpiKp.className = `kpi-figure mono ${kp >= 7.0 ? "is-critical" : kp >= 5.0 ? "is-warning" : "is-accent"}`;
    els.kpiKpScale.textContent = s.latest_kp.scale || "Planetary K-index";
  } else {
    els.kpiKp.textContent = "--";
    els.kpiKp.className = "kpi-figure mono";
    els.kpiKpScale.textContent = "Awaiting NOAA SWPC feed";
  }

  const alerts = Number(s.active_alerts || 0);
  els.kpiAlerts.textContent = alerts.toLocaleString();
  els.kpiAlerts.className = `kpi-figure mono ${s.critical_alerts > 0 ? "is-critical" : alerts > 0 ? "is-warning" : ""}`;
  els.kpiAlertsBreakdown.textContent = `${s.critical_alerts || 0} critical, ${s.high_alerts || 0} high`;

  els.kpiTotalEvents.textContent = Number(s.total_events || 0).toLocaleString();
  const failed = Number(s.batches_failed || 0);
  const failedNote = failed > 0 ? `, ${failed} in DLQ` : "";
  els.kpiBatchesSummary.textContent = `${s.batches_done || 0} batches committed${failedNote}`;

  // Sync pipeline stage counters & hero strip
  els.pipeStatIngestor.textContent = `${s.batches_total || 0} batches`;
  els.pipeStatStaging.textContent = `${s.batches_total || 0} raw files`;
  els.pipeStatQueue.textContent = `${s.batches_active || 0} in flight`;
  els.pipeStatDb.textContent = `${Number(s.total_events || 0).toLocaleString()} rows`;
  els.pipeStatDlq.textContent = `${failed} in DLQ`;
  els.heroDlq.textContent = `${failed} failed`;
  els.nodeDlq.classList.toggle("has-errors", failed > 0);
}

function renderChart() {
  const svg = els.chartSvg;
  const W = 880;
  const H = 280;
  const pad = { top: 20, right: 24, bottom: 32, left: 44 };
  const plotW = W - pad.left - pad.right;
  const plotH = H - pad.top - pad.bottom;

  // Strictly chronological order across mixed seismic and NOAA feeds
  const recent = [...state.events]
    .slice(0, 40)
    .sort((a, b) => new Date(a.observed_at).getTime() - new Date(b.observed_at).getTime());

  if (recent.length === 0) {
    svg.innerHTML = `
      <text x="${W / 2}" y="${H / 2}" text-anchor="middle" fill="#8A96AE" font-family="Inter, sans-serif" font-size="13">
        No telemetry samples in ${(REGION_META[state.regionFilter] || REGION_META.all).label}
      </text>
    `;
    return;
  }

  const firstDay = new Date(recent[0].observed_at).toISOString().slice(0, 10);
  const lastDay = new Date(recent[recent.length - 1].observed_at).toISOString().slice(0, 10);
  const multiDay = firstDay !== lastDay;

  const maxY = 9.0;
  const yScale = (v) => pad.top + plotH - (Math.min(maxY, Math.max(0, v)) / maxY) * plotH;
  const xScale = (i) =>
    recent.length === 1
      ? pad.left + plotW / 2
      : pad.left + (i / (recent.length - 1)) * plotW;

  const parts = [];

  [0, 3, 6, 9].forEach((tick) => {
    const y = yScale(tick);
    parts.push(`<line x1="${pad.left}" y1="${y}" x2="${W - pad.right}" y2="${y}" stroke="#1E293B" stroke-width="1" />`);
    parts.push(`<text x="${pad.left - 10}" y="${y + 4}" text-anchor="end" fill="#94A3B8" font-family="JetBrains Mono, monospace" font-size="11">${tick.toFixed(0)}</text>`);
  });

  const yAlert = yScale(4.5);
  parts.push(`<line x1="${pad.left}" y1="${yAlert}" x2="${W - pad.right}" y2="${yAlert}" stroke="rgba(239, 68, 68, 0.45)" stroke-width="1" stroke-dasharray="4 4" />`);
  parts.push(`<text x="${W - pad.right}" y="${yAlert - 6}" text-anchor="end" fill="#EF4444" font-family="JetBrains Mono, monospace" font-size="10">Alert threshold 4.5</text>`);

  const spacePts = [];
  recent.forEach((ev, idx) => {
    if (isSpaceSource(ev.source)) {
      spacePts.push(`${xScale(idx).toFixed(1)},${yScale(Number(ev.magnitude_or_index)).toFixed(1)}`);
    }
  });
  if (spacePts.length > 1) {
    parts.push(`<polyline fill="none" stroke="#F59E0B" stroke-width="1.75" stroke-linejoin="round" points="${spacePts.join(" ")}" />`);
  }

  recent.forEach((ev, idx) => {
    const x = xScale(idx);
    const val = Number(ev.magnitude_or_index);
    const y = yScale(val);
    const space = isSpaceSource(ev.source);
    const color = ev.hazard_level === "CRITICAL" ? "#EF4444" : space ? "#F59E0B" : "#38BDF8";

    if (!space) {
      parts.push(`<line x1="${x.toFixed(1)}" y1="${yScale(0).toFixed(1)}" x2="${x.toFixed(1)}" y2="${y.toFixed(1)}" stroke="${color}" stroke-opacity="0.35" stroke-width="2" />`);
    }
    parts.push(`<circle class="chart-node" data-idx="${idx}" cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${ev.alert_triggered ? 4.5 : 3.2}" fill="${color}" stroke="#090D16" stroke-width="1.2" style="cursor:pointer" />`);
  });

  const tickCount = Math.min(5, recent.length);
  for (let t = 0; t < tickCount; t++) {
    const idx = tickCount === 1 ? 0 : Math.round((t * (recent.length - 1)) / (tickCount - 1));
    const isFirst = tickCount > 1 && t === 0;
    const isLast = tickCount > 1 && t === tickCount - 1;
    const x = xScale(idx) + (isFirst ? 6 : 0);
    const anchor = isFirst ? "start" : isLast ? "end" : "middle";
    const label = formatUtcAxisTick(recent[idx].observed_at, multiDay);
    parts.push(`<text x="${x.toFixed(1)}" y="${H - 8}" text-anchor="${anchor}" fill="#8A96AE" font-family="JetBrains Mono, monospace" font-size="11">${label}</text>`);
  }

  svg.innerHTML = parts.join("");

  svg.querySelectorAll(".chart-node").forEach((node) => {
    node.addEventListener("mouseenter", () => {
      const ev = recent[Number(node.dataset.idx)];
      if (!ev) return;
      els.chartReadout.textContent = `${formatUtcShort(ev.observed_at)} UTC · ${formatReading(ev)} · ${ev.region} (${ev.hazard_level})`;
    });
    node.addEventListener("mouseleave", () => {
      els.chartReadout.textContent = "Recent seismic readings and planetary geomagnetic index in UTC";
    });
  });
}

function renderEventsTable() {
  const filtered = state.events.filter((ev) => {
    if (state.sourceFilter === "all") return true;
    if (state.sourceFilter === "seismic") return !isSpaceSource(ev.source);
    if (state.sourceFilter === "space") return isSpaceSource(ev.source);
    return true;
  });

  const plotted = state.events.filter((ev) => ev.lat !== null && ev.lat !== undefined).length;
  els.heroEpicenters.textContent = plotted.toLocaleString();

  if (filtered.length === 0) {
    els.eventsTbody.innerHTML = `
      <tr class="empty-row">
        <td colspan="7">No telemetry records match ${(REGION_META[state.regionFilter] || REGION_META.all).label} (${escapeHtml(state.sourceFilter)})</td>
      </tr>
    `;
    return;
  }

  els.eventsTbody.innerHTML = filtered
    .slice(0, 60)
    .map((ev) => {
      const key = `${ev.source}:${ev.event_key}:${ev.observed_at}`;
      const isNew = state.recentKeys.has(key);
      const space = isSpaceSource(ev.source);
      const depth = space ? "Orbital" : `${Number(ev.depth_km || 0).toFixed(1)} km`;
      const shortBatch = ev.batch_id ? ev.batch_id.slice(-8) : "--";
      return `
        <tr class="${isNew ? "is-new" : ""}">
          <td class="mono muted">${escapeHtml(formatUtcShort(ev.observed_at))}</td>
          <td>
            <span class="source-tag">
              <span class="source-dot ${space ? "space" : "seismic"}"></span>
              ${escapeHtml(ev.source)}
            </span>
          </td>
          <td class="cell-region" title="${escapeHtml(ev.region)}">${escapeHtml(ev.region)}</td>
          <td class="num mono">${escapeHtml(formatReading(ev))}</td>
          <td class="num mono muted">${escapeHtml(depth)}</td>
          <td><span class="severity-badge ${severityClass(ev.hazard_level)}">${escapeHtml(ev.hazard_level)}</span></td>
          <td class="num mono muted">${escapeHtml(shortBatch)}</td>
        </tr>
      `;
    })
    .join("");
}

function renderAlertsFeed() {
  const alerts = state.events.filter((ev) => ev.alert_triggered).slice(0, 10);
  els.alertsCountMeta.textContent = `${alerts.length} shown`;

  if (alerts.length === 0) {
    els.alertsList.innerHTML = `<div class="empty-state">No high or critical alerts in current scope</div>`;
    return;
  }

  els.alertsList.innerHTML = alerts
    .map(
      (ev) => `
      <div class="feed-item">
        <div class="feed-row">
          <span class="feed-title" title="${escapeHtml(ev.region)}">${escapeHtml(ev.region)}</span>
          <span class="severity-badge ${severityClass(ev.hazard_level)}">${escapeHtml(ev.hazard_level)}</span>
        </div>
        <div class="feed-row feed-meta mono">
          <span>${escapeHtml(formatReading(ev))} · ${escapeHtml(ev.source)}</span>
          <span>${escapeHtml(formatUtcShort(ev.observed_at))}</span>
        </div>
      </div>
    `
    )
    .join("");
}

function renderBatchesFeed() {
  const list = state.batches.slice(0, 12);
  els.batchesCountMeta.textContent = `${list.length} recent`;

  if (list.length === 0) {
    els.batchesList.innerHTML = `<div class="empty-state">No batches recorded yet</div>`;
    return;
  }

  els.batchesList.innerHTML = list
    .map((b) => {
      const workerShort = b.worker_id ? b.worker_id.slice(0, 12) : "unassigned";
      const errHtml = b.last_error
        ? `<div class="batch-error mono" title="${escapeHtml(b.last_error)}">DLQ: ${escapeHtml(b.last_error)}</div>`
        : "";
      return `
        <div class="feed-item">
          <div class="feed-row">
            <span class="mono feed-title">${escapeHtml(b.batch_id)}</span>
            <span class="batch-status ${escapeHtml(b.status)}">${escapeHtml(b.status)}</span>
          </div>
          <div class="feed-row feed-meta mono">
            <span>${escapeHtml(b.source)} · ${Number(b.rows_written || 0)} rows · ${escapeHtml(workerShort)}</span>
            <span>retries ${Number(b.retry_count || 0)}</span>
          </div>
          ${errHtml}
        </div>
      `;
    })
    .join("");
}

/* ============================================================================
 * In-App Observability Drawer (Grafana & RabbitMQ via GET /api/observability)
 * ========================================================================== */
function renderObservabilityDrawer() {
  const d = state.obsData;
  if (!d) {
    els.obsBody.innerHTML = `<div class="empty-state">Loading live observability metrics</div>`;
    return;
  }

  els.obsTs.textContent = `Updated ${formatUtcShort(d.timestamp)} UTC`;

  if (state.obsTab === "grafana") {
    els.obsTitle.textContent = "Grafana observability";
    els.obsExtLink.href = "http://localhost:3000";
    els.obsExtLabel.textContent = "Open external (:3000)";

    const maxWorkerRows = Math.max(1, ...(d.per_worker || []).map((w) => Number(w.rows || 0)));
    const workerBarsHtml = (d.per_worker || []).length
      ? d.per_worker
          .map((w) => {
            const pct = Math.max(4, Math.round((Number(w.rows || 0) / maxWorkerRows) * 100));
            return `
              <div class="worker-bar-row">
                <div class="worker-bar-meta mono">
                  <span>${escapeHtml(w.worker_id)}</span>
                  <span class="muted">${Number(w.done || 0)} batches · ${Number(w.rows || 0).toLocaleString()} rows</span>
                </div>
                <div class="worker-bar-track">
                  <div class="worker-bar-fill" style="width: ${pct}%"></div>
                </div>
              </div>
            `;
          })
          .join("")
      : `<div class="empty-state">No worker commits recorded yet</div>`;

    const alertsHtml = (d.alerts || [])
      .map((a) => {
        const firing = a.state === "FIRING";
        return `
          <div class="alert-rule-row">
            <div class="alert-rule-info">
              <span class="alert-rule-name">${escapeHtml(a.name)}</span>
              <span class="alert-rule-expr mono">${escapeHtml(a.rule)}</span>
            </div>
            <span class="state-pill ${firing ? "is-firing" : "is-ok"}">${escapeHtml(a.state)}</span>
          </div>
        `;
      })
      .join("");

    const sourcesHtml = (d.per_source || []).length
      ? d.per_source
          .map(
            (s) => `
            <div class="alert-rule-row">
              <span class="mono" style="font-size:12px">${escapeHtml(s.source)}</span>
              <span class="mono muted" style="font-size:12px">${Number(s.rows || 0).toLocaleString()} rows</span>
            </div>
          `
          )
          .join("")
      : `<div class="empty-state">No source telemetry stored</div>`;

    els.obsBody.innerHTML = `
      <div class="obs-kpi-grid">
        <div class="obs-kpi">
          <span class="obs-kpi-label">Workers online</span>
          <span class="obs-kpi-value mono is-nominal">${Number(d.workers_online || 0)}</span>
        </div>
        <div class="obs-kpi">
          <span class="obs-kpi-label">Queue depth (batches.raw)</span>
          <span class="obs-kpi-value mono ${Number(d.queue_depth_raw || 0) > 20 ? "is-warning" : "is-accent"}">${Number(d.queue_depth_raw || 0)}</span>
        </div>
        <div class="obs-kpi">
          <span class="obs-kpi-label">Throughput (rows stored)</span>
          <span class="obs-kpi-value mono">${Number(d.total_rows || 0).toLocaleString()}</span>
        </div>
        <div class="obs-kpi">
          <span class="obs-kpi-label">Dead-letter queue</span>
          <span class="obs-kpi-value mono ${Number(d.queue_depth_dlq || 0) > 0 ? "is-critical" : "is-nominal"}">${Number(d.queue_depth_dlq || 0)}</span>
        </div>
      </div>

      <section class="obs-section">
        <div class="obs-section-head">
          <span>Per-worker throughput breakdown</span>
          <span class="mono muted">${Number(d.batches_done || 0)} committed</span>
        </div>
        <div class="obs-card">${workerBarsHtml}</div>
      </section>

      <section class="obs-section">
        <div class="obs-section-head">
          <span>Provisioned alert rules</span>
          <span class="mono muted">Prometheus + Grafana</span>
        </div>
        <div class="obs-card">${alertsHtml}</div>
      </section>

      <section class="obs-section">
        <div class="obs-section-head">
          <span>Records by telemetry source</span>
          <span class="mono muted">PostgreSQL</span>
        </div>
        <div class="obs-card">${sourcesHtml}</div>
      </section>
    `;
  } else {
    els.obsTitle.textContent = "RabbitMQ broker console";
    els.obsExtLink.href = "http://localhost:15672";
    els.obsExtLabel.textContent = "Open external (:15672)";

    const dlqMsgs = d.dlq_messages || [];
    const dlqHtml = dlqMsgs.length
      ? dlqMsgs
          .map(
            (m) => `
            <div class="dlq-msg-item">
              <div class="feed-row">
                <span class="mono feed-title">${escapeHtml(m.batch_id)}</span>
                <span class="state-pill is-firing">DLQ</span>
              </div>
              <div class="feed-row feed-meta mono">
                <span>${escapeHtml(m.source || "unknown")}</span>
                <span>${escapeHtml(formatUtcShort(m.failed_at))} UTC</span>
              </div>
              <div class="batch-error mono" title="${escapeHtml(m.error || "")}">${escapeHtml(m.error || "Exhausted 3 retries")}</div>
            </div>
          `
          )
          .join("")
      : `<div class="empty-state">Zero messages in batches.dlq</div>`;

    els.obsBody.innerHTML = `
      <div class="obs-kpi-grid">
        <div class="obs-kpi">
          <span class="obs-kpi-label">batches.raw depth</span>
          <span class="obs-kpi-value mono is-accent">${Number(d.queue_depth_raw || 0)}</span>
        </div>
        <div class="obs-kpi">
          <span class="obs-kpi-label">batches.dlq depth</span>
          <span class="obs-kpi-value mono ${Number(d.queue_depth_dlq || 0) > 0 ? "is-critical" : "is-nominal"}">${Number(d.queue_depth_dlq || 0)}</span>
        </div>
        <div class="obs-kpi">
          <span class="obs-kpi-label">Competing consumers</span>
          <span class="obs-kpi-value mono is-nominal">${Number(d.workers_online || 4)}x prefetch=1</span>
        </div>
        <div class="obs-kpi">
          <span class="obs-kpi-label">Batches acknowledged</span>
          <span class="obs-kpi-value mono">${Number(d.batches_done || 0)}</span>
        </div>
      </div>

      <section class="obs-section">
        <div class="obs-section-head">
          <span>Queue bindings</span>
          <span class="mono muted">x-dead-letter-exchange</span>
        </div>
        <div class="obs-card">
          <div class="alert-rule-row">
            <div class="alert-rule-info">
              <span class="alert-rule-name mono">batches.raw</span>
              <span class="alert-rule-expr">Durable work queue · manual ack · 3-retry policy</span>
            </div>
            <span class="state-pill is-ok">ACTIVE</span>
          </div>
          <div class="alert-rule-row">
            <div class="alert-rule-info">
              <span class="alert-rule-name mono">batches.dlx → batches.dlq</span>
              <span class="alert-rule-expr">Dead-letter exchange for poison or schema-invalid batches</span>
            </div>
            <span class="state-pill ${Number(d.queue_depth_dlq || 0) > 0 ? "is-firing" : "is-ok"}">${Number(d.queue_depth_dlq || 0)} MSG</span>
          </div>
        </div>
      </section>

      <section class="obs-section">
        <div class="obs-section-head">
          <span>Live batches.dlq messages</span>
          <span class="mono muted">${dlqMsgs.length} shown</span>
        </div>
        <div class="obs-card">${dlqHtml}</div>
      </section>
    `;
  }
}

async function fetchObservability() {
  try {
    const res = await fetch("/api/observability");
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    state.obsData = await res.json();
    renderObservabilityDrawer();
  } catch (err) {
    els.obsTs.textContent = "Snapshot unavailable";
    els.obsBody.innerHTML = `<div class="empty-state">Unable to fetch /api/observability: ${escapeHtml(err.message)}</div>`;
  }
}

function setObsTab(tab) {
  state.obsTab = tab;
  document.querySelectorAll("[data-obs-tab]").forEach((btn) => {
    const active = btn.dataset.obsTab === tab;
    btn.classList.toggle("is-active", active);
    btn.setAttribute("aria-selected", String(active));
  });
  renderObservabilityDrawer();
}

function openObservabilityDrawer(tab) {
  state.obsOpen = true;
  setObsTab(tab);
  els.obsBackdrop.hidden = false;
  requestAnimationFrame(() => els.obsBackdrop.classList.add("is-open"));
  fetchObservability();
  clearInterval(state.obsTimer);
  state.obsTimer = setInterval(() => {
    if (state.obsOpen && !document.hidden) fetchObservability();
  }, 5000);
}

function closeObservabilityDrawer() {
  if (!state.obsOpen) return;
  state.obsOpen = false;
  clearInterval(state.obsTimer);
  els.obsBackdrop.classList.remove("is-open");
  setTimeout(() => {
    if (!state.obsOpen) els.obsBackdrop.hidden = true;
  }, 200);
}

/* ============================================================================
 * Data Fetching & WebSocket Live Stream
 * ========================================================================== */
async function fetchScopedData() {
  const region = encodeURIComponent(state.regionFilter);
  const meta = REGION_META[state.regionFilter] || REGION_META.all;
  els.regionSummary.textContent = `${meta.label} · ${meta.desc}`;
  els.streamScopeDesc.textContent =
    state.regionFilter === "all"
      ? "Deduplicated records committed to PostgreSQL and broadcast over Redis"
      : `Filtered to ${meta.label} seismic and orbital activity`;

  try {
    const [statsRes, eventsRes, batchesRes] = await Promise.all([
      fetch(`/api/stats?region=${region}`),
      fetch(`/api/events?limit=80&source=all&region=${region}`),
      fetch("/api/batches?limit=20"),
    ]);

    if (statsRes.ok) state.stats = await statsRes.json();
    if (eventsRes.ok) {
      const data = await eventsRes.json();
      state.events = data.events || [];
    }
    if (batchesRes.ok) {
      const data = await batchesRes.json();
      state.batches = data.batches || [];
    }

    renderStats();
    renderChart();
    renderEventsTable();
    renderAlertsFeed();
    renderBatchesFeed();
    layoutPipelineConduits();
  } catch (err) {
    showToast(`Failed to load telemetry snapshot: ${err.message}`, true);
  }
}

function connectWebSocket() {
  const proto = window.location.protocol === "https:" ? "wss:" : "ws:";
  const ws = new WebSocket(`${proto}//${window.location.host}/ws/live`);
  state.ws = ws;

  ws.addEventListener("open", () => {
    state.wsConnected = true;
    updateWsBadge();
  });

  ws.addEventListener("message", async (evt) => {
    let msg;
    try { msg = JSON.parse(evt.data); } catch { return; }
    if (msg.type === "HEARTBEAT" || msg.type === "PONG" || msg.type === "CONNECTED") return;
    if (state.paused) return;

    state.pushCount += 1;
    updateWsBadge();

    if (msg.type === "BATCH_PROCESSED") {
      animateBatchProcessed(msg);
      state.recentKeys.clear();
      for (const ev of msg.latest_events || []) {
        state.recentKeys.add(`${ev.source}:${ev.event_key}:${ev.observed_at}`);
      }
      await fetchScopedData();
      if (state.obsOpen) fetchObservability();
    } else if (msg.type === "BATCH_FAILED") {
      animateBatchFailed(msg);
      showToast(`Batch ${msg.batch_id} routed to batches.dlq after 3 retries`, true);
      await fetchScopedData();
      if (state.obsOpen) fetchObservability();
    }
  });

  ws.addEventListener("close", () => {
    state.wsConnected = false;
    updateWsBadge();
    clearTimeout(state.reconnectTimer);
    state.reconnectTimer = setTimeout(connectWebSocket, 3000);
  });

  ws.addEventListener("error", () => ws.close());
}

function bindControls() {
  document.querySelectorAll(".region-pill").forEach((pill) => {
    pill.addEventListener("click", () => {
      document.querySelectorAll(".region-pill").forEach((p) => {
        p.classList.remove("is-active");
        p.setAttribute("aria-selected", "false");
      });
      pill.classList.add("is-active");
      pill.setAttribute("aria-selected", "true");
      state.regionFilter = pill.dataset.region;
      focusGlobeOnRegion(state.regionFilter);
      fetchScopedData();
    });
  });

  document.querySelectorAll(".seg-btn[data-source]").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.querySelectorAll(".seg-btn[data-source]").forEach((b) => {
        b.classList.remove("is-active");
        b.setAttribute("aria-selected", "false");
      });
      btn.classList.add("is-active");
      btn.setAttribute("aria-selected", "true");
      state.sourceFilter = btn.dataset.source;
      renderEventsTable();
    });
  });

  els.btnBurst.addEventListener("click", async () => {
    try {
      await runTactileAction(els.btnBurst, "Queuing 12...", "12 queued", async () => {
        const res = await fetch("/api/demo/burst?count=12", { method: "POST" });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = await res.json();
        showToast(`Queued ${data.batches_created} telemetry batches to batches.raw`);
      });
    } catch (err) {
      showToast(`Burst trigger failed: ${err.message}`, true);
    }
  });

  els.btnBadBatch.addEventListener("click", async () => {
    try {
      await runTactileAction(els.btnBadBatch, "Injecting...", "DLQ injected", async () => {
        const res = await fetch("/api/demo/bad-batch", { method: "POST" });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = await res.json();
        showToast(`Injected corrupt batch ${data.batch_id} for 3-retry DLQ verification`);
      });
    } catch (err) {
      showToast(`Bad batch injection failed: ${err.message}`, true);
    }
  });

  els.btnToggleStream.addEventListener("click", () => {
    state.paused = !state.paused;
    els.btnToggleStream.setAttribute("aria-pressed", String(state.paused));
    els.streamBtnLabel.textContent = state.paused ? "Resume stream" : "Pause stream";
    updateWsBadge();
    if (!state.paused) fetchScopedData();
  });

  // Observability drawer bindings
  els.btnOpenGrafana.addEventListener("click", () => openObservabilityDrawer("grafana"));
  els.btnOpenRabbitmq.addEventListener("click", () => openObservabilityDrawer("rabbitmq"));
  els.obsCloseBtn.addEventListener("click", closeObservabilityDrawer);
  els.obsRefreshBtn.addEventListener("click", fetchObservability);
  els.obsBackdrop.addEventListener("click", (e) => {
    if (e.target === els.obsBackdrop) closeObservabilityDrawer();
  });
  document.querySelectorAll("[data-obs-tab]").forEach((btn) => {
    btn.addEventListener("click", () => setObsTab(btn.dataset.obsTab));
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && state.obsOpen) closeObservabilityDrawer();
  });

  // Keep SVG pipeline conduits aligned on any resize
  window.addEventListener("resize", layoutPipelineConduits);
  if (typeof ResizeObserver !== "undefined" && els.pipelineWrap) {
    const ro = new ResizeObserver(() => layoutPipelineConduits());
    ro.observe(els.pipelineWrap);
  }
  if (document.fonts && document.fonts.ready) {
    document.fonts.ready.then(layoutPipelineConduits);
  }
}

function startUtcClock() {
  const tick = () => {
    const now = `${new Date().toISOString().replace("T", " ").slice(0, 19)} UTC`;
    els.utcClock.textContent = now;
    if (els.heroUtc) els.heroUtc.textContent = now;
  };
  tick();
  setInterval(tick, 1000);
}

async function bootstrap() {
  bindControls();
  startUtcClock();
  updateWsBadge();
  initGlobe();
  startPacketLoop();
  layoutPipelineConduits();

  const t0 = performance.now();
  // Hard safety ceiling so loader never gets stuck even if API/WS is slow
  const hardTimeout = setTimeout(() => loaderCtrl.dismiss(), 1100);

  loaderCtrl.setProgress(24);
  connectWebSocket();

  await fetchScopedData();

  loaderCtrl.setStep("api", "complete", "Ready");
  loaderCtrl.setStep("broker", "active", "Syncing");
  loaderCtrl.setProgress(62);

  const stepDelay = REDUCED_MOTION ? 40 : 180;
  setTimeout(() => {
    loaderCtrl.setStep("broker", "complete", "4x online");
    loaderCtrl.setStep("ws", "active", state.wsConnected ? "Live" : "Binding");
    loaderCtrl.setProgress(88);

    const elapsed = performance.now() - t0;
    const minTotal = REDUCED_MOTION ? 120 : 680;
    const remaining = Math.max(REDUCED_MOTION ? 20 : 140, minTotal - elapsed);

    setTimeout(() => {
      clearTimeout(hardTimeout);
      loaderCtrl.dismiss();
    }, remaining);
  }, stepDelay);
}

bootstrap();
