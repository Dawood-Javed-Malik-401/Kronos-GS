const REGION_META = {
  all: { label: "Global", lat: 18, lon: 10, zoom: 1.0, desc: "All monitored tectonic and orbital sectors" },
  southeast_asia: { label: "Southeast Asia", lat: 4, lon: 115, zoom: 2.3, desc: "Indonesia, Philippines, Sumatra, Banda Sea" },
  north_america: { label: "North America", lat: 42, lon: -108, zoom: 1.9, desc: "Alaska, California, Hawaii, Mexico, Canada" },
  east_asia_pacific: { label: "East Asia & Pacific", lat: 24, lon: 148, zoom: 1.8, desc: "Japan, Kuril, Kamchatka, Kermadec, Vanuatu" },
  south_america: { label: "South America", lat: -22, lon: -66, zoom: 2.0, desc: "Chile, Peru, Andes, South Sandwich" },
  europe_mediterranean: { label: "Europe & Mediterranean", lat: 48, lon: 14, zoom: 2.2, desc: "Iceland, Greece, Turkey, Italy" },
  global_orbital: { label: "Space & Orbital", lat: 60, lon: 0, zoom: 1.0, desc: "NOAA SWPC Magnetosphere & Auroral Oval" },
};

// Simplified continental bounding masks for 60fps dotted-matrix world map (Reference 2)
const LAND_BOXES = [
  // North America
  [-168, -135, 58, 70], [-135, -95, 50, 68], [-125, -75, 30, 50], [-115, -85, 16, 32], [-90, -78, 9, 20], [-52, -20, 60, 80],
  // South America
  [-81, -50, -5, 11], [-76, -35, -24, -4], [-74, -52, -42, -23], [-73, -64, -55, -42],
  // Europe
  [-10, 32, 43, 60], [5, 30, 60, 70], [-24, -13, 63, 66], [32, 60, 48, 68],
  // Africa
  [-17, 34, 15, 36], [-15, 50, -5, 16], [10, 42, -24, -4], [16, 34, -35, -23], [44, 50, -25, -13],
  // Asia
  [35, 65, 22, 48], [60, 140, 46, 70], [65, 122, 22, 46], [70, 90, 8, 24], [95, 110, 8, 22], [128, 146, 31, 45], [140, 175, 55, 68],
  // Southeast Asia archipelago
  [95, 106, -6, 6], [106, 122, -9, -5], [109, 119, -3, 7], [120, 127, 6, 19],
  // Australia & NZ
  [114, 153, -36, -12], [167, 178, -46, -35],
];

// High-craft continental polylines for 60fps 3D Orbital Earth Globe
const GLOBE_POLYLINES = [
  [[-166,60],[-158,56],[-150,61],[-138,59],[-125,49],[-122,38],[-117,32],[-110,23],[-105,20],[-88,16],[-82,9],[-78,25],[-81,31],[-75,36],[-70,42],[-60,46],[-65,58],[-80,63],[-95,69],[-130,70],[-156,71],[-166,60]],
  [[-45,60],[-22,70],[-20,81],[-52,82],[-66,76],[-52,65],[-45,60]],
  [[-80,9],[-70,12],[-60,8],[-50,0],[-35,-6],[-38,-15],[-42,-23],[-54,-34],[-66,-45],[-70,-54],[-74,-46],[-71,-30],[-71,-18],[-81,-5],[-80,9]],
  [[-9,37],[-9,43],[-2,48],[4,52],[10,55],[18,60],[28,70],[12,68],[5,60],[-5,50],[-9,37]],
  [[-24,64],[-14,65],[-16,66],[-23,66],[-24,64]],
  [[-17,15],[-6,35],[10,37],[32,31],[43,12],[51,11],[40,-10],[35,-24],[20,-35],[14,-22],[9,-2],[1,6],[-14,10],[-17,15]],
  [[28,41],[42,42],[60,55],[85,72],[135,71],[170,66],[160,56],[142,54],[130,42],[122,38],[121,23],[108,21],[104,10],[100,14],[95,18],[88,22],[78,8],[68,24],[56,26],[40,28],[35,36],[28,41]],
  [[130,31],[136,34],[140,36],[141,41],[145,44],[142,45],[139,38],[132,34],[130,31]],
  [[95,5],[101,0],[105,-6],[114,-8],[122,-8]],
  [[109,1],[117,6],[118,1],[114,-3],[109,1]],
  [[120,18],[124,13],[126,7],[122,7],[120,18]],
  [[114,-22],[130,-12],[142,-11],[153,-27],[148,-38],[136,-35],[115,-34],[114,-22]],
  [[173,-35],[178,-38],[174,-42],[167,-46],[171,-43],[173,-35]],
];

const state = {
  view: "dashboard",
  mapMode: "3d",
  events: [],
  allEventsGlobal: [],
  batches: [],
  stats: null,
  obs: null,
  sourceFilter: "all",
  regionFilter: "all",
  activityFilter: "all",
  paused: false,
  wsConnected: false,
  pushCount: 0,
  ws: null,
  reconnectTimer: null,
};

const els = {
  coverPage: document.getElementById("cover-page"),
  appShell: document.getElementById("app-shell"),
  coverStatRecords: document.getElementById("cover-stat-records"),
  coverStatMag: document.getElementById("cover-stat-mag"),
  coverStatKp: document.getElementById("cover-stat-kp"),
  loader: document.getElementById("kronos-loader"),
  loaderBar: document.getElementById("loader-bar"),
  loaderPct: document.getElementById("loader-pct"),
  lstepApi: document.getElementById("lstep-api"),
  lstepWorkers: document.getElementById("lstep-workers"),
  lstepWs: document.getElementById("lstep-ws"),
  wsDot: document.getElementById("ws-dot"),
  wsLabel: document.getElementById("ws-label"),
  wsPushes: document.getElementById("ws-pushes"),
  utcClock: document.getElementById("utc-clock"),
  toastSlot: document.getElementById("toast-slot"),
  btnBurst: document.getElementById("btn-burst"),
  btnBadBatch: document.getElementById("btn-bad-batch"),
  btnRmqInject: document.getElementById("btn-rmq-inject"),
  btnToggleStream: document.getElementById("btn-toggle-stream"),
  streamBtnLabel: document.getElementById("stream-btn-label"),
  regionSelect: document.getElementById("region-select"),
  regionSummary: document.getElementById("region-active-summary"),
  streamScopeDesc: document.getElementById("stream-scope-desc"),
  // KPIs
  kpiTotalEvents: document.getElementById("kpi-total-events"),
  kpiBatchesPill: document.getElementById("kpi-batches-pill"),
  kpiBatchesSummary: document.getElementById("kpi-batches-summary"),
  kpiBarsRecords: document.getElementById("kpi-bars-records"),
  kpiAlerts: document.getElementById("kpi-alerts"),
  kpiAlertsPill: document.getElementById("kpi-alerts-pill"),
  kpiAlertsBreakdown: document.getElementById("kpi-alerts-breakdown"),
  kpiAlertArc: document.getElementById("kpi-alert-arc"),
  kpiAlertPct: document.getElementById("kpi-alert-pct"),
  kpiMaxMag: document.getElementById("kpi-max-mag"),
  kpiMaxMagRegion: document.getElementById("kpi-max-mag-region"),
  kpiMagArc: document.getElementById("kpi-mag-arc"),
  kpiKp: document.getElementById("kpi-kp"),
  kpiKpScale: document.getElementById("kpi-kp-scale"),
  kpiBarsKp: document.getElementById("kpi-bars-kp"),
  // Map & activity
  mapCanvas: document.getElementById("hazard-map-canvas"),
  mapReadout: document.getElementById("map-hover-readout"),
  regionBars: document.getElementById("region-bars"),
  activityList: document.getElementById("activity-list"),
  // Pipeline
  pipeWrap: document.getElementById("pipeline-canvas-wrap"),
  pipeSvg: document.getElementById("pipeline-svg"),
  packetLayer: document.getElementById("packet-layer"),
  pipeStatIngestor: document.getElementById("pipe-stat-ingestor"),
  pipeStatStaging: document.getElementById("pipe-stat-staging"),
  pipeStatQueue: document.getElementById("pipe-stat-queue"),
  pipeStatDb: document.getElementById("pipe-stat-db"),
  pipeStatWs: document.getElementById("pipe-stat-ws"),
  pipeStatDlq: document.getElementById("pipe-stat-dlq"),
  pipeStatusLine: document.getElementById("pipeline-status-line"),
  nodeDlq: document.getElementById("node-dlq"),
  // Tables & charts
  batchesTbody: document.getElementById("batches-tbody"),
  eventsTbody: document.getElementById("events-tbody"),
  chartSvg: document.getElementById("timeline-chart"),
  chartReadout: document.getElementById("chart-hover-readout"),
  // Grafana
  grafThroughputPill: document.getElementById("graf-throughput-pill"),
  grafWorkerBars: document.getElementById("graf-worker-bars"),
  grafWorkersRatio: document.getElementById("graf-workers-ratio"),
  grafAvailPct: document.getElementById("graf-availability-pct"),
  grafAvailFill: document.getElementById("graf-availability-fill"),
  grafDlqBadge: document.getElementById("graf-dlq-badge"),
  grafDlqCount: document.getElementById("graf-dlq-count"),
  grafAlertsMini: document.getElementById("graf-alerts-mini"),
  grafKpiTbody: document.getElementById("graf-kpi-tbody"),
  grafSuccessPct: document.getElementById("graf-success-pct"),
  grafSegmentedMeter: document.getElementById("graf-segmented-meter"),
  grafSuccessCaption: document.getElementById("graf-success-caption"),
  grafDonutLegend: document.getElementById("graf-donut-legend"),
  grafDonutSvg: document.getElementById("graf-donut-svg"),
  grafDonutTotal: document.getElementById("graf-donut-total"),
  // RabbitMQ
  rmqRawDepth: document.getElementById("rmq-raw-depth"),
  rmqDlqDepth: document.getElementById("rmq-dlq-depth"),
  rmqConsumers: document.getElementById("rmq-consumers"),
  rmqAcked: document.getElementById("rmq-acked"),
  rmqDlqList: document.getElementById("rmq-dlq-list"),
};

function escapeHtml(str) {
  return String(str ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

function formatUtcShort(iso) {
  if (!iso) return "--";
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? iso : d.toISOString().replace("T", " ").slice(5, 19);
}

function isSpaceSource(src) { return src === "noaa" || src === "csv_space"; }

function formatReading(ev) {
  const v = Number(ev.magnitude_or_index);
  return Number.isNaN(v) ? "--" : isSpaceSource(ev.source) ? `Kp ${v.toFixed(1)}` : `M ${v.toFixed(1)}`;
}

function severityClass(lvl) {
  switch ((lvl || "").toUpperCase()) {
    case "CRITICAL": return "sev-critical";
    case "HIGH": return "sev-high";
    case "MODERATE": return "sev-moderate";
    default: return "sev-low";
  }
}

function showToast(msg, isError = false) {
  els.toastSlot.innerHTML = `<div class="toast ${isError ? "is-error" : ""}"><span>${escapeHtml(msg)}</span><span class="mono muted">${new Date().toISOString().slice(11, 19)} UTC</span></div>`;
  clearTimeout(showToast._t);
  showToast._t = setTimeout(() => { els.toastSlot.innerHTML = ""; }, 4500);
}

/* ================= LOADER ================= */
let loaderDone = false;
function setLoaderProgress(pct, stepEl = null) {
  if (loaderDone) return;
  if (els.loaderBar) els.loaderBar.style.transform = `scaleX(${Math.max(0.08, pct / 100)})`;
  if (els.loaderPct) els.loaderPct.textContent = `${Math.round(pct)}%`;
  if (stepEl) {
    stepEl.classList.add("is-done");
    const st = stepEl.querySelector(".lstep-state");
    if (st) st.textContent = "Ready";
  }
}

function dismissLoader() {
  if (loaderDone) return;
  loaderDone = true;
  setLoaderProgress(100);
  if (!els.loader) return;
  els.loader.classList.add("is-exiting");
  setTimeout(() => els.loader.classList.add("is-gone"), 260);
}

/* ================= TACTILE BUTTONS ================= */
function addRipple(btn, evt) {
  const rect = btn.getBoundingClientRect();
  const size = Math.max(rect.width, rect.height);
  const wave = document.createElement("span");
  wave.className = "ripple-wave";
  wave.style.width = `${size}px`;
  wave.style.height = `${size}px`;
  wave.style.left = `${(evt.clientX || rect.left + rect.width / 2) - rect.left - size / 2}px`;
  wave.style.top = `${(evt.clientY || rect.top + rect.height / 2) - rect.top - size / 2}px`;
  btn.appendChild(wave);
  setTimeout(() => wave.remove(), 440);
}

async function runActionButton(btn, busyLabel, doneLabel, fn) {
  if (btn.disabled) return;
  const orig = btn.innerHTML;
  btn.disabled = true;
  if (busyLabel) btn.innerHTML = `<span class="btn-spinner"></span><span>${escapeHtml(busyLabel)}</span>`;
  try {
    await fn();
    btn.classList.add("is-confirmed");
    if (doneLabel) btn.innerHTML = `<span>✓ ${escapeHtml(doneLabel)}</span>`;
    setTimeout(() => {
      btn.classList.remove("is-confirmed");
      btn.innerHTML = orig;
      btn.disabled = false;
    }, 1100);
  } catch (err) {
    showToast(err.message, true);
    btn.innerHTML = orig;
    btn.disabled = false;
  }
}

/* ================= HYBRID 60fps 3D ORBITAL EARTH & 2D DOTTED MAP ================= */
const mapState = {
  zoom: 1.0,
  targetZoom: 1.0,
  panX: 0,
  panY: 0,
  targetPanX: 0,
  targetPanY: 0,
  // 3D Globe camera
  gLat: 26,
  gLon: -120,
  gTargetLat: 26,
  gTargetLon: -120,
  gAutoSpin: true,
  dragging: false,
  lastX: 0,
  lastY: 0,
  dots: [],
  projectedNodes: [],
};

function wrapLon(lon) {
  return ((((lon + 180) % 360) + 360) % 360) - 180;
}

function pointInPoly(lon, lat, poly) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i][0], yi = poly[i][1];
    const xj = poly[j][0], yj = poly[j][1];
    const intersect = ((yi > lat) !== (yj > lat)) && (lon < ((xj - xi) * (lat - yi)) / (yj - yi + 1e-9) + xi);
    if (intersect) inside = !inside;
  }
  return inside;
}

function precomputeWorldDots() {
  const dots = [];
  const closedPolys = GLOBE_POLYLINES.filter((p) => p.length >= 4);
  for (let lon = -176; lon <= 176; lon += 2.8) {
    for (let lat = -56; lat <= 78; lat += 2.8) {
      let inside = false;
      for (const poly of closedPolys) {
        if (pointInPoly(lon, lat, poly)) {
          inside = true;
          break;
        }
      }
      if (inside) dots.push([lon, lat]);
    }
  }
  mapState.dots = dots;
}

function focusMapOnRegion(regionKey) {
  const m = REGION_META[regionKey] || REGION_META.all;
  mapState.targetZoom = m.zoom;
  if (regionKey === "all" || regionKey === "global_orbital") {
    mapState.targetPanX = 0;
    mapState.targetPanY = 0;
    mapState.gTargetLat = 26;
    mapState.gTargetLon = -120;
    mapState.gAutoSpin = true;
  } else {
    mapState.targetPanX = -(m.lon / 180) * 0.42;
    mapState.targetPanY = (m.lat / 85) * 0.42;
    mapState.gTargetLat = m.lat;
    mapState.gTargetLon = m.lon;
    mapState.gAutoSpin = false;
  }
}

function initHazardMap() {
  precomputeWorldDots();
  const canvas = els.mapCanvas;
  if (!canvas) return;
  const ctx = canvas.getContext("2d");

  const resize = () => {
    const r = canvas.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.max(1, Math.floor(r.width * dpr));
    canvas.height = Math.max(1, Math.floor(r.height * dpr));
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  };
  resize();
  window.addEventListener("resize", resize);

  canvas.addEventListener("pointerdown", (e) => {
    mapState.dragging = true;
    mapState.gAutoSpin = false;
    mapState.lastX = e.clientX;
    mapState.lastY = e.clientY;
    canvas.setPointerCapture(e.pointerId);
  });

  canvas.addEventListener("pointermove", (e) => {
    const rect = canvas.getBoundingClientRect();
    const mx = e.clientX - rect.left;
    const my = e.clientY - rect.top;

    if (mapState.dragging) {
      const dxPx = e.clientX - mapState.lastX;
      const dyPx = e.clientY - mapState.lastY;
      mapState.lastX = e.clientX;
      mapState.lastY = e.clientY;

      if (state.mapMode === "3d") {
        mapState.gLon = wrapLon(mapState.gLon - dxPx * 0.42);
        mapState.gLat = Math.max(-72, Math.min(72, mapState.gLat + dyPx * 0.42));
        mapState.gTargetLat = mapState.gLat;
        mapState.gTargetLon = mapState.gLon;
      } else {
        mapState.panX = Math.max(-0.5, Math.min(0.5, mapState.panX + dxPx / rect.width));
        mapState.panY = Math.max(-0.4, Math.min(0.4, mapState.panY + dyPx / rect.height));
        mapState.targetPanX = mapState.panX;
        mapState.targetPanY = mapState.panY;
      }
      return;
    }

    let hit = null;
    for (const node of mapState.projectedNodes) {
      if (Math.hypot(mx - node.x, my - node.y) <= node.r + 6) { hit = node; break; }
    }
    if (hit) {
      els.mapReadout.textContent = `${hit.ev.region} · ${formatReading(hit.ev)} · ${hit.ev.hazard_level}`;
    } else if (state.mapMode === "3d") {
      const latS = `${Math.abs(mapState.gLat).toFixed(1)}°${mapState.gLat >= 0 ? "N" : "S"}`;
      const lonS = `${Math.abs(mapState.gLon).toFixed(1)}°${mapState.gLon >= 0 ? "E" : "W"}`;
      els.mapReadout.textContent = `3D Earth · ${latS} ${lonS} · drag to spin`;
    } else {
      els.mapReadout.textContent = `${mapState.projectedNodes.length} live epicenters plotted · drag to pan`;
    }
  });

  const endDrag = () => { mapState.dragging = false; };
  canvas.addEventListener("pointerup", endDrag);
  canvas.addEventListener("pointercancel", endDrag);

  document.getElementById("map-zoom-in").addEventListener("click", () => {
    mapState.targetZoom = Math.min(3.2, mapState.targetZoom + 0.4);
  });
  document.getElementById("map-zoom-out").addEventListener("click", () => {
    mapState.targetZoom = Math.max(1.0, mapState.targetZoom - 0.4);
  });
  document.getElementById("map-recenter").addEventListener("click", () => {
    focusMapOnRegion(state.regionFilter);
  });

  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const DEG = Math.PI / 180;

  function to2DScreen(lon, lat, w, h) {
    const baseX = ((lon + 180) / 360 - 0.5) * w * 0.92;
    const baseY = ((78 - lat) / 140 - 0.5) * h * 0.88;
    return [w / 2 + (baseX + mapState.panX * w) * mapState.zoom, h / 2 + (baseY + mapState.panY * h) * mapState.zoom];
  }

  function project3D(latDeg, lonDeg, cx, cy, R, cosL0, sinL0, lon0R) {
    const latR = latDeg * DEG;
    const dLon = lonDeg * DEG - lon0R;
    const cosL = Math.cos(latR), sinL = Math.sin(latR), cosD = Math.cos(dLon);
    const z = sinL0 * sinL + cosL0 * cosL * cosD;
    if (z < 0) return null;
    return { x: cx + R * cosL * Math.sin(dLon), y: cy - R * (cosL0 * sinL - sinL0 * cosL * cosD), z };
  }

  let prevNow = performance.now();

  function frame(now) {
    const dt = Math.min(0.05, (now - prevNow) / 1000);
    prevNow = now;

    if (!mapState.dragging) {
      mapState.zoom += (mapState.targetZoom - mapState.zoom) * 0.12;
      mapState.panX += (mapState.targetPanX - mapState.panX) * 0.12;
      mapState.panY += (mapState.targetPanY - mapState.panY) * 0.12;
      if (mapState.gAutoSpin && !reduced) {
        mapState.gTargetLon = wrapLon(mapState.gTargetLon + dt * 8.0);
      }
      const dLon = wrapLon(mapState.gTargetLon - mapState.gLon);
      mapState.gLon = wrapLon(mapState.gLon + dLon * Math.min(1, dt * 6));
      mapState.gLat += (mapState.gTargetLat - mapState.gLat) * Math.min(1, dt * 6);
    }

    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    if (w > 0 && h > 0) {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const targetW = Math.floor(w * dpr);
      const targetH = Math.floor(h * dpr);
      if (canvas.width !== targetW || canvas.height !== targetH) {
        canvas.width = targetW;
        canvas.height = targetH;
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      }
      ctx.clearRect(0, 0, w, h);
      const pulse = reduced ? 0.3 : (now % 2200) / 2200;
      const geoEvents = state.events.filter((e) => e.lat !== null && e.lat !== undefined && e.lon !== null && e.lon !== undefined).slice(0, 50);

      if (state.mapMode === "3d") {
        // ---- 60fps 3D ORBITAL EARTH GLOBE ----
        const cx = w / 2, cy = h / 2 - 4;
        const R = Math.min(w, h) * 0.42 * Math.min(1.45, 0.85 + mapState.zoom * 0.15);
        const lat0R = mapState.gLat * DEG, lon0R = mapState.gLon * DEG;
        const cosL0 = Math.cos(lat0R), sinL0 = Math.sin(lat0R);

        // Subtle solar flare rim arc (upper-right limb)
        ctx.beginPath();
        ctx.arc(cx, cy, R + 2, -Math.PI * 0.42, -Math.PI * 0.04);
        ctx.strokeStyle = "rgba(249, 87, 42, 0.55)";
        ctx.lineWidth = 3;
        ctx.stroke();

        // Sphere base
        ctx.beginPath();
        ctx.arc(cx, cy, R, 0, Math.PI * 2);
        ctx.fillStyle = "#0C0E13";
        ctx.fill();
        ctx.lineWidth = 1;
        ctx.strokeStyle = "rgba(255, 255, 255, 0.12)";
        ctx.stroke();

        // Tilted orbital ring
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(-0.26);
        ctx.beginPath();
        ctx.ellipse(0, 0, R * 1.24, R * 0.32, 0, 0, Math.PI * 2);
        ctx.strokeStyle = "rgba(249, 87, 42, 0.25)";
        ctx.setLineDash([4, 6]);
        ctx.stroke();
        ctx.restore();

        // Graticule
        ctx.lineWidth = 0.7;
        ctx.strokeStyle = "rgba(255, 255, 255, 0.06)";
        for (let lat = -60; lat <= 60; lat += 30) {
          ctx.beginPath(); let s = false;
          for (let lon = -180; lon <= 180; lon += 6) {
            const p = project3D(lat, lon, cx, cy, R, cosL0, sinL0, lon0R);
            if (p) { if (!s) { ctx.moveTo(p.x, p.y); s = true; } else ctx.lineTo(p.x, p.y); } else s = false;
          }
          ctx.stroke();
        }
        for (let lon = -180; lon < 180; lon += 30) {
          ctx.beginPath(); let s = false;
          for (let lat = -84; lat <= 84; lat += 6) {
            const p = project3D(lat, lon, cx, cy, R, cosL0, sinL0, lon0R);
            if (p) { if (!s) { ctx.moveTo(p.x, p.y); s = true; } else ctx.lineTo(p.x, p.y); } else s = false;
          }
          ctx.stroke();
        }

        // Continents
        ctx.lineWidth = 1.2;
        ctx.strokeStyle = "rgba(180, 188, 204, 0.38)";
        for (const poly of GLOBE_POLYLINES) {
          ctx.beginPath(); let s = false;
          for (const [lon, lat] of poly) {
            const p = project3D(lat, lon, cx, cy, R, cosL0, sinL0, lon0R);
            if (p) { if (!s) { ctx.moveTo(p.x, p.y); s = true; } else ctx.lineTo(p.x, p.y); } else s = false;
          }
          ctx.stroke();
        }

        // Plot live 3D epicenters
        const pts = [];
        for (const ev of geoEvents) {
          const p = project3D(Number(ev.lat), Number(ev.lon), cx, cy, R, cosL0, sinL0, lon0R);
          if (!p) continue;
          const isCrit = ev.hazard_level === "CRITICAL", isHigh = ev.hazard_level === "HIGH";
          const col = isCrit ? "239, 68, 68" : "249, 87, 42";
          const rad = isCrit ? 5.2 : isHigh ? 4.0 : 2.8;
          pts.push({ x: p.x, y: p.y, ev, r: rad });
          if ((isCrit || isHigh) && !reduced) {
            ctx.beginPath();
            ctx.arc(p.x, p.y, rad + pulse * 13, 0, Math.PI * 2);
            ctx.strokeStyle = `rgba(${col}, ${(1 - pulse) * 0.72})`;
            ctx.lineWidth = 1.25;
            ctx.stroke();
          }
          ctx.beginPath();
          ctx.arc(p.x, p.y, rad, 0, Math.PI * 2);
          ctx.fillStyle = `rgb(${col})`;
          ctx.fill();
        }
        mapState.projectedNodes = pts;
      } else {
        // ---- 60fps 2D HIGH-CRAFT TACTICAL WORLD MAP (Ref 1 + Ref 2) ----
        // Subtle graticule & Equator/Prime Meridian
        ctx.strokeStyle = "rgba(255, 255, 255, 0.04)";
        ctx.lineWidth = 1;
        for (let lat = -30; lat <= 60; lat += 30) {
          const [, y] = to2DScreen(0, lat, w, h);
          ctx.beginPath();
          if (lat === 0) ctx.setLineDash([4, 4]); else ctx.setLineDash([]);
          ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke();
        }
        ctx.setLineDash([]);
        for (let lon = -120; lon <= 120; lon += 60) {
          const [x] = to2DScreen(lon, 0, w, h);
          ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke();
        }

        // Crisp continental silhouettes + subtle coastline stroke (Ref 1)
        ctx.fillStyle = "#171C26";
        ctx.strokeStyle = "rgba(169, 177, 192, 0.24)";
        ctx.lineWidth = 1;
        for (const poly of GLOBE_POLYLINES) {
          ctx.beginPath();
          poly.forEach(([lon, lat], idx) => {
            const [x, y] = to2DScreen(lon, lat, w, h);
            if (idx === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
          });
          if (poly.length >= 4 && poly[0][0] === poly[poly.length - 1][0] && poly[0][1] === poly[poly.length - 1][1]) {
            ctx.closePath();
            ctx.fill();
          }
          ctx.stroke();
        }

        // Fine halftone dot-matrix texture inside real continents (Ref 2)
        ctx.fillStyle = "rgba(203, 213, 225, 0.22)";
        const dotR = Math.max(0.85, Math.min(1.5, 0.95 * Math.sqrt(mapState.zoom)));
        ctx.beginPath();
        for (const [lon, lat] of mapState.dots) {
          const [x, y] = to2DScreen(lon, lat, w, h);
          if (x < -4 || x > w + 4 || y < -4 || y > h + 4) continue;
          ctx.moveTo(x + dotR, y);
          ctx.arc(x, y, dotR, 0, Math.PI * 2);
        }
        ctx.fill();

        const pts = geoEvents.map((ev) => {
          const [x, y] = to2DScreen(Number(ev.lon), Number(ev.lat), w, h);
          return { x, y, ev, r: ev.hazard_level === "CRITICAL" ? 9.5 : ev.hazard_level === "HIGH" ? 7 : 3.8 };
        });
        mapState.projectedNodes = pts;

        // Curved telemetry arcs between top high-severity epicenters (Ref 2)
        const majorPts = pts.filter((p) => p.ev.alert_triggered).slice(0, 8);
        if (majorPts.length > 1) {
          ctx.strokeStyle = "rgba(249, 87, 42, 0.22)";
          ctx.lineWidth = 1;
          ctx.setLineDash([3, 4]);
          for (let i = 0; i < majorPts.length - 1; i++) {
            const a = majorPts[i], b = majorPts[i + 1];
            const mx = (a.x + b.x) / 2;
            const my = Math.min(a.y, b.y) - Math.min(48, Math.hypot(b.x - a.x, b.y - a.y) * 0.18);
            ctx.beginPath();
            ctx.moveTo(a.x, a.y);
            ctx.quadraticCurveTo(mx, my, b.x, b.y);
            ctx.stroke();
          }
          ctx.setLineDash([]);
        }

        // Crisp concentric epicenter ripples & magnitude cores
        for (const node of pts) {
          if (node.x < -20 || node.x > w + 20 || node.y < -20 || node.y > h + 20) continue;
          const isCrit = node.ev.hazard_level === "CRITICAL", isHigh = node.ev.hazard_level === "HIGH";
          const col = isCrit ? "239, 68, 68" : "249, 87, 42";

          if (isCrit || isHigh) {
            const waveR = node.r * (1.8 + pulse * 1.4);
            ctx.beginPath();
            ctx.arc(node.x, node.y, waveR, 0, Math.PI * 2);
            ctx.strokeStyle = `rgba(${col}, ${(1 - pulse) * 0.6})`;
            ctx.lineWidth = 1.2;
            ctx.stroke();

            ctx.beginPath();
            ctx.arc(node.x, node.y, node.r * 1.55, 0, Math.PI * 2);
            ctx.fillStyle = `rgba(${col}, 0.16)`;
            ctx.fill();
          }

          ctx.beginPath();
          ctx.arc(node.x, node.y, node.r, 0, Math.PI * 2);
          ctx.fillStyle = `rgb(${col})`;
          ctx.fill();
          ctx.lineWidth = 1.1;
          ctx.strokeStyle = "rgba(10, 11, 13, 0.85)";
          ctx.stroke();

          if (node.r >= 7) {
            ctx.fillStyle = "#FFFFFF";
            ctx.font = "500 8px 'IBM Plex Mono', monospace";
            ctx.textAlign = "center"; ctx.textBaseline = "middle";
            ctx.fillText(Number(node.ev.magnitude_or_index).toFixed(1), node.x, node.y + 0.5);
          }
        }
      }
    }
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}

/* ================= DYNAMIC SVG PIPELINE CONDUITS ================= */
const activePackets = [];

function layoutPipelineConduits() {
  const wrap = els.pipeWrap;
  const svg = els.pipeSvg;
  if (!wrap || !svg || wrap.offsetWidth === 0) return;
  const wr = wrap.getBoundingClientRect();
  svg.setAttribute("viewBox", `0 0 ${wr.width} ${wr.height}`);

  const ids = ["node-ingestor", "node-staging", "node-rabbitmq", "node-workers", "node-storage", "node-ws"];
  const boxes = ids.map((id) => document.getElementById(id)?.getBoundingClientRect());

  for (let i = 0; i < 5; i++) {
    const a = boxes[i], b = boxes[i + 1];
    const p = document.getElementById(`pipe-${i}-${i + 1}`);
    if (!a || !b || !p) continue;
    const x1 = a.right - wr.left + 2;
    const x2 = b.left - wr.left - 3;
    const y = (a.top + a.bottom) / 2 - wr.top;
    p.setAttribute("d", `M ${x1.toFixed(1)} ${y.toFixed(1)} L ${x2.toFixed(1)} ${y.toFixed(1)}`);
  }

  const wBox = boxes[3];
  const dlqBox = els.nodeDlq?.getBoundingClientRect();
  const dlqPath = document.getElementById("pipe-dlq");
  if (wBox && dlqBox && dlqPath) {
    const x = (wBox.left + wBox.right) / 2 - wr.left;
    const y1 = wBox.bottom - wr.top + 2;
    const y2 = dlqBox.top - wr.top - 3;
    dlqPath.setAttribute("d", `M ${x.toFixed(1)} ${y1.toFixed(1)} L ${x.toFixed(1)} ${y2.toFixed(1)}`);
  }
}

function spawnPacket(pathIds, color, dur = 190, onDone = null) {
  if (!els.packetLayer || window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    if (onDone) onDone();
    return;
  }
  const c = document.createElementNS("http://www.w3.org/2000/svg", "circle");
  c.setAttribute("r", "3.6");
  c.setAttribute("fill", color);
  els.packetLayer.appendChild(c);
  activePackets.push({
    el: c,
    paths: pathIds.map((id) => document.getElementById(id)).filter(Boolean),
    idx: 0,
    t0: performance.now(),
    dur,
    onDone,
  });
}

function startPacketLoop() {
  function tick(now) {
    for (let i = activePackets.length - 1; i >= 0; i--) {
      const p = activePackets[i];
      const path = p.paths[p.idx];
      if (!path || !path.getTotalLength()) {
        p.el.remove();
        if (p.onDone) p.onDone();
        activePackets.splice(i, 1);
        continue;
      }
      const prog = Math.min(1, (now - p.t0) / p.dur);
      const pt = path.getPointAtLength(path.getTotalLength() * prog);
      p.el.setAttribute("cx", pt.x.toFixed(1));
      p.el.setAttribute("cy", pt.y.toFixed(1));
      if (prog >= 1) {
        p.idx += 1;
        p.t0 = now;
        if (p.idx >= p.paths.length) {
          p.el.remove();
          if (p.onDone) p.onDone();
          activePackets.splice(i, 1);
        }
      }
    }
    requestAnimationFrame(tick);
  }
  requestAnimationFrame(tick);
  setInterval(() => {
    if (!state.paused && state.view === "dashboard") {
      spawnPacket(["pipe-0-1", "pipe-1-2", "pipe-2-3", "pipe-3-4", "pipe-4-5"], "rgba(249, 87, 42, 0.55)", 220);
    }
  }, 3000);
}

function flashNode(id, cls = "is-active", ms = 600) {
  const el = document.getElementById(id);
  if (!el) return;
  el.classList.add(cls);
  setTimeout(() => el.classList.remove(cls), ms);
}

function animateBatchProcessed(msg) {
  flashNode("node-ingestor");
  flashNode("node-rabbitmq");
  const idx = (msg.worker_id || "").match(/(\d+)/);
  const chip = idx ? document.querySelector(`.w-chip[data-worker="worker-${((Number(idx[1]) - 1) % 4) + 1}"]`) : null;
  if (chip) { chip.classList.add("is-busy"); setTimeout(() => chip.classList.remove("is-busy"), 900); }
  spawnPacket(["pipe-0-1", "pipe-1-2", "pipe-2-3"], "#F9572A", 160, () => {
    flashNode("node-workers");
    spawnPacket(["pipe-3-4", "pipe-4-5"], "#22C55E", 160, () => {
      flashNode("node-storage");
      flashNode("node-ws");
    });
  });
  els.pipeStatusLine.textContent = `Committed ${msg.batch_id} (${msg.rows_written} rows via ${msg.worker_id || "worker"})`;
}

function animateBatchFailed(msg) {
  flashNode("node-workers", "is-error", 950);
  spawnPacket(["pipe-dlq"], "#EF4444", 360, () => els.nodeDlq.classList.add("has-errors"));
  els.pipeStatusLine.textContent = `Batch ${msg.batch_id} routed to batches.dlq after 3 retries`;
}

/* ================= RENDERERS ================= */
function renderMiniBars(svgEl, values, color) {
  if (!svgEl) return;
  const max = Math.max(1, ...values);
  const barW = 4;
  const gap = 3;
  svgEl.innerHTML = values.slice(0, 9).map((v, i) => {
    const h = Math.max(4, Math.round((v / max) * 28));
    return `<rect x="${i * (barW + gap)}" y="${32 - h}" width="${barW}" height="${h}" rx="1.5" fill="${color}" fill-opacity="${0.45 + (v / max) * 0.55}" />`;
  }).join("");
}

function renderStats() {
  const s = state.stats;
  if (!s) return;

  const total = Number(s.total_events || 0);
  els.kpiTotalEvents.textContent = total.toLocaleString();
  els.kpiBatchesPill.textContent = `${s.batches_done || 0} done`;
  els.kpiBatchesSummary.textContent = `${s.batches_failed || 0} failed · ${s.batches_total || 0} total`;
  renderMiniBars(els.kpiBarsRecords, [12, 19, 15, 24, 18, 28, 22, 31, Math.max(10, total % 35)], "#22C55E");

  const alerts = Number(s.active_alerts || 0);
  els.kpiAlerts.textContent = alerts.toLocaleString();
  els.kpiAlertsPill.textContent = `${s.critical_alerts || 0} crit`;
  els.kpiAlertsBreakdown.textContent = `${s.critical_alerts || 0} critical · ${s.high_alerts || 0} high`;
  const pct = total > 0 ? Math.min(100, Math.round((alerts / total) * 100)) : 0;
  els.kpiAlertArc.setAttribute("stroke-dashoffset", (94.2 * (1 - pct / 100)).toFixed(1));
  els.kpiAlertPct.textContent = `${pct}%`;

  if (s.max_seismic) {
    const mag = Number(s.max_seismic.magnitude_or_index);
    els.kpiMaxMag.textContent = `${mag.toFixed(1)} Mw`;
    els.kpiMaxMag.className = `kpi-value mono ${mag >= 6 ? "is-critical" : mag >= 4.5 ? "is-ember" : ""}`;
    els.kpiMaxMagRegion.textContent = s.max_seismic.region || "Global network";
    els.kpiMagArc.setAttribute("stroke-dashoffset", (69.1 * (1 - Math.min(1, mag / 9))).toFixed(1));
    els.kpiMagArc.setAttribute("stroke", mag >= 6 ? "#EF4444" : mag >= 4.5 ? "#F9572A" : "#22C55E");
  } else {
    els.kpiMaxMag.textContent = "--";
    els.kpiMaxMagRegion.textContent = "No seismic records in scope";
  }

  const kp = s.latest_kp?.value;
  if (kp !== null && kp !== undefined) {
    els.kpiKp.textContent = `Kp ${Number(kp).toFixed(1)}`;
    els.kpiKpScale.textContent = s.latest_kp.scale || "Planetary K-index";
    renderMiniBars(els.kpiBarsKp, [2, 3, 2.5, 4, 3.3, 4.7, 3.8, Number(kp) + 1, Number(kp) + 0.5], "#F59E0B");
  } else {
    els.kpiKp.textContent = "--";
  }

  // Sync Cover Page live metrics
  if (els.coverStatRecords) els.coverStatRecords.textContent = total.toLocaleString();
  if (els.coverStatMag) els.coverStatMag.textContent = s.max_seismic ? `${Number(s.max_seismic.magnitude_or_index).toFixed(1)} Mw` : "--";
  if (els.coverStatKp) els.coverStatKp.textContent = kp !== null && kp !== undefined ? `Kp ${Number(kp).toFixed(1)}` : "--";

  // Pipeline counters
  const failed = Number(s.batches_failed || 0);
  els.pipeStatIngestor.textContent = `${s.batches_total || 0} batches`;
  els.pipeStatStaging.textContent = `${s.batches_total || 0} raw files`;
  els.pipeStatQueue.textContent = `${s.batches_active || 0} in flight`;
  els.pipeStatDb.textContent = `${total.toLocaleString()} rows`;
  els.pipeStatDlq.textContent = `${failed} in DLQ`;
  els.nodeDlq.classList.toggle("has-errors", failed > 0);
}

function renderRegionBars() {
  const buckets = [
    { id: "north_america", label: "North America", count: 0 },
    { id: "east_asia_pacific", label: "East Asia & Pacific", count: 0 },
    { id: "southeast_asia", label: "Southeast Asia", count: 0 },
    { id: "south_america", label: "South America", count: 0 },
    { id: "europe_mediterranean", label: "Europe & Mediterranean", count: 0 },
  ];

  const srcList = state.allEventsGlobal.length ? state.allEventsGlobal : state.events;
  for (const ev of srcList) {
    if (isSpaceSource(ev.source)) continue;
    const lat = Number(ev.lat), lon = Number(ev.lon);
    const r = (ev.region || "").toLowerCase();
    if ((lat >= 14 && lat <= 72 && lon >= -168 && lon <= -52) || /alaska|california|, ca|hawaii|nevada|mexico/.test(r)) buckets[0].count++;
    else if ((lat >= -11 && lat <= 28 && lon >= 92 && lon <= 142) || /indonesia|philippines|sumatra|banda|taiwan/.test(r)) buckets[2].count++;
    else if ((lat >= -48 && lat <= 60 && (lon >= 120 || lon <= -160)) || /japan|kuril|kamchatka|kermadec|vanuatu/.test(r)) buckets[1].count++;
    else if ((lat >= -58 && lat <= 13 && lon >= -82 && lon <= -34) || /chile|peru|sandwich|coquimbo/.test(r)) buckets[3].count++;
    else if ((lat >= 34 && lat <= 71 && lon >= -25 && lon <= 45) || /iceland|greece|crete|turkey|italy/.test(r)) buckets[4].count++;
  }

  buckets.sort((a, b) => b.count - a.count);
  const max = Math.max(1, ...buckets.map((b) => b.count));

  els.regionBars.innerHTML = buckets.slice(0, 4).map((b) => `
    <div class="reg-bar-row ${state.regionFilter === b.id ? "is-selected" : ""}" data-region="${b.id}">
      <div class="reg-bar-meta">
        <span class="reg-bar-count mono">${b.count}</span>
        <span class="reg-bar-name">${escapeHtml(b.label)}</span>
      </div>
      <div class="reg-bar-track">
        <div class="reg-bar-fill" style="width:${Math.max(4, Math.round((b.count / max) * 100))}%"></div>
      </div>
    </div>
  `).join("");

  els.regionBars.querySelectorAll(".reg-bar-row").forEach((row) => {
    row.addEventListener("click", () => {
      const next = state.regionFilter === row.dataset.region ? "all" : row.dataset.region;
      selectRegion(next);
    });
  });
}

function renderActivityFeed() {
  const items = [];
  if (state.activityFilter !== "batches") {
    for (const ev of state.events.slice(0, 12)) {
      if (state.activityFilter === "alerts" && !ev.alert_triggered) continue;
      items.push({
        kind: ev.hazard_level === "CRITICAL" ? "is-critical" : ev.alert_triggered ? "is-alert" : "",
        title: `${formatReading(ev)} · ${ev.region}`,
        sub: `${ev.source} · ${ev.hazard_level} · ${formatUtcShort(ev.observed_at)} UTC`,
        ts: ev.observed_at,
      });
    }
  }
  if (state.activityFilter !== "alerts") {
    for (const b of state.batches.slice(0, 8)) {
      items.push({
        kind: b.status === "failed" ? "is-critical" : "is-done",
        title: b.status === "failed" ? `DLQ routed: ${b.batch_id}` : `Batch committed: ${b.batch_id}`,
        sub: `${b.source} · ${b.rows_written} rows · ${b.worker_id || "worker"} · ${formatUtcShort(b.updated_at)} UTC`,
        ts: b.updated_at,
      });
    }
  }
  items.sort((a, b) => new Date(b.ts) - new Date(a.ts));

  if (!items.length) {
    els.activityList.innerHTML = `<div class="empty-state">No recent activity in current filter</div>`;
    return;
  }

  els.activityList.innerHTML = items.slice(0, 12).map((it) => `
    <div class="act-row">
      <div class="act-icon ${it.kind}">
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M3 12h4l3-7 4 14 3-7h4"/></svg>
      </div>
      <div class="act-body">
        <div class="act-title" title="${escapeHtml(it.title)}">${escapeHtml(it.title)}</div>
        <div class="act-sub mono">${escapeHtml(it.sub)}</div>
      </div>
      <svg class="act-arrow" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M7 17 17 7"/><path d="M7 7h10v10"/></svg>
    </div>
  `).join("");
}

function renderTablesAndChart() {
  // Batches table
  els.batchesTbody.innerHTML = state.batches.length
    ? state.batches.map((b) => `
      <tr>
        <td class="mono">${escapeHtml(b.batch_id)}</td>
        <td class="mono muted">${escapeHtml(b.source)}</td>
        <td class="mono muted">${escapeHtml(b.worker_id || "unassigned")}</td>
        <td><span class="severity-badge ${b.status === "failed" ? "sev-critical" : b.status === "done" ? "sev-moderate" : "sev-high"}">${escapeHtml(b.status)}</span></td>
        <td class="num mono">${Number(b.rows_written || 0)}</td>
        <td class="num mono muted">${Number(b.retry_count || 0)}</td>
        <td class="mono muted">${escapeHtml(formatUtcShort(b.updated_at))}</td>
        <td class="muted">${escapeHtml(b.last_error || "—")}</td>
      </tr>
    `).join("")
    : `<tr class="empty-row"><td colspan="8">No batches recorded yet</td></tr>`;

  // Events table
  const filtered = state.events.filter((ev) => {
    if (state.sourceFilter === "seismic") return !isSpaceSource(ev.source);
    if (state.sourceFilter === "space") return isSpaceSource(ev.source);
    return true;
  });

  els.eventsTbody.innerHTML = filtered.length
    ? filtered.slice(0, 60).map((ev) => `
      <tr>
        <td class="mono muted">${escapeHtml(formatUtcShort(ev.observed_at))}</td>
        <td class="mono muted">${escapeHtml(ev.source)}</td>
        <td>${escapeHtml(ev.region)}</td>
        <td class="num mono">${escapeHtml(formatReading(ev))}</td>
        <td class="num mono muted">${isSpaceSource(ev.source) ? "Orbital" : `${Number(ev.depth_km || 0).toFixed(1)} km`}</td>
        <td><span class="severity-badge ${severityClass(ev.hazard_level)}">${escapeHtml(ev.hazard_level)}</span></td>
        <td class="num mono muted">${escapeHtml((ev.batch_id || "--").slice(-8))}</td>
      </tr>
    `).join("")
    : `<tr class="empty-row"><td colspan="7">No records match the active filter</td></tr>`;

  // Chronological timeline SVG
  const recent = [...filtered].slice(0, 40).sort((a, b) => new Date(a.observed_at) - new Date(b.observed_at));
  const W = 960, H = 280, pad = { top: 20, right: 20, bottom: 32, left: 44 };
  const plotW = W - pad.left - pad.right, plotH = H - pad.top - pad.bottom;

  if (!recent.length) {
    els.chartSvg.innerHTML = `<text x="${W / 2}" y="${H / 2}" text-anchor="middle" fill="#7C8292" font-size="13">No samples in active scope</text>`;
    return;
  }

  const yScale = (v) => pad.top + plotH - (Math.min(9, Math.max(0, v)) / 9) * plotH;
  const xScale = (i) => recent.length === 1 ? pad.left + plotW / 2 : pad.left + (i / (recent.length - 1)) * plotW;
  const parts = [];

  [0, 3, 6, 9].forEach((t) => {
    const y = yScale(t);
    parts.push(`<line x1="${pad.left}" y1="${y}" x2="${W - pad.right}" y2="${y}" stroke="rgba(255,255,255,0.06)" />`);
    parts.push(`<text x="${pad.left - 10}" y="${y + 4}" text-anchor="end" fill="#8A90A0" font-family="JetBrains Mono, monospace" font-size="11">${t}</text>`);
  });

  const yAlert = yScale(4.5);
  parts.push(`<line x1="${pad.left}" y1="${yAlert}" x2="${W - pad.right}" y2="${yAlert}" stroke="rgba(239,68,68,0.45)" stroke-dasharray="4 4" />`);

  const spacePts = [];
  recent.forEach((ev, i) => {
    const x = xScale(i), y = yScale(Number(ev.magnitude_or_index));
    if (isSpaceSource(ev.source)) spacePts.push(`${x.toFixed(1)},${y.toFixed(1)}`);
    else parts.push(`<line x1="${x.toFixed(1)}" y1="${yScale(0).toFixed(1)}" x2="${x.toFixed(1)}" y2="${y.toFixed(1)}" stroke="rgba(249,87,42,0.4)" stroke-width="2" />`);
    const col = ev.hazard_level === "CRITICAL" ? "#EF4444" : isSpaceSource(ev.source) ? "#F59E0B" : "#F9572A";
    parts.push(`<circle class="chart-node" data-idx="${i}" cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${ev.alert_triggered ? 4.5 : 3.2}" fill="${col}" />`);
  });
  if (spacePts.length > 1) parts.unshift(`<polyline fill="none" stroke="#F59E0B" stroke-width="1.75" points="${spacePts.join(" ")}" />`);

  const tickN = Math.min(5, recent.length);
  for (let t = 0; t < tickN; t++) {
    const idx = tickN === 1 ? 0 : Math.round((t * (recent.length - 1)) / (tickN - 1));
    const x = xScale(idx) + (t === 0 ? 6 : 0);
    const label = formatUtcShort(recent[idx].observed_at).slice(0, 11);
    const anchor = t === 0 ? "start" : t === tickN - 1 ? "end" : "middle";
    parts.push(`<text x="${x.toFixed(1)}" y="${H - 8}" text-anchor="${anchor}" fill="#8A90A0" font-family="JetBrains Mono, monospace" font-size="11">${label}</text>`);
  }

  els.chartSvg.innerHTML = parts.join("");
  els.chartSvg.querySelectorAll(".chart-node").forEach((n) => {
    n.addEventListener("mouseenter", () => {
      const ev = recent[Number(n.dataset.idx)];
      if (ev) els.chartReadout.textContent = `${formatUtcShort(ev.observed_at)} UTC · ${formatReading(ev)} · ${ev.region}`;
    });
  });
}

/* ================= GRAFANA (Ref 3) & RABBITMQ VIEWS ================= */
function renderObservability() {
  const d = state.obs;
  if (!d) return;

  // Top 1: Per-worker vertical lime bar chart (Ref 3 Sales Increase style)
  els.grafThroughputPill.textContent = `${d.batches_done} committed`;
  const workers = d.per_worker?.length ? d.per_worker : [{ worker_id: "worker-1", done: 0 }, { worker_id: "worker-2", done: 0 }, { worker_id: "worker-3", done: 0 }, { worker_id: "worker-4", done: 0 }];
  const maxDone = Math.max(1, ...workers.map((w) => w.done));
  const barStep = 360 / Math.max(4, workers.length);
  els.grafWorkerBars.innerHTML = workers.map((w, i) => {
    const h = Math.max(8, Math.round((w.done / maxDone) * 62));
    const isPeak = w.done === maxDone && w.done > 0;
    const x = i * barStep + barStep * 0.25;
    const bw = barStep * 0.5;
    return `
      <rect x="${x.toFixed(1)}" y="${86 - h}" width="${bw.toFixed(1)}" height="${h}" rx="3" fill="${isPeak ? "#A3E635" : "rgba(163, 230, 53, 0.35)"}" />
      <text x="${(x + bw / 2).toFixed(1)}" y="102" text-anchor="middle" fill="#8A90A0" font-family="JetBrains Mono, monospace" font-size="10">${escapeHtml(w.worker_id.slice(0, 8))}</text>
      <text x="${(x + bw / 2).toFixed(1)}" y="${80 - h}" text-anchor="middle" fill="#EDEDEE" font-family="JetBrains Mono, monospace" font-size="10">${w.done}</text>
    `;
  }).join("");

  // Top 2: Worker availability
  const availPct = Math.min(100, Math.round((d.workers_online / 4) * 100));
  els.grafWorkersRatio.textContent = `${d.workers_online} / 4`;
  els.grafAvailPct.textContent = `${availPct}%`;
  els.grafAvailFill.style.width = `${availPct}%`;

  // Top 3: DLQ & Alerts
  els.grafDlqCount.textContent = String(d.queue_depth_dlq);
  els.grafDlqBadge.textContent = d.queue_depth_dlq > 0 ? "FIRING" : "NOMINAL";
  els.grafDlqBadge.className = `mono ${d.queue_depth_dlq > 0 ? "alert-state-firing" : "alert-state-ok"}`;
  els.grafAlertsMini.innerHTML = (d.alerts || []).map((a) => `
    <div class="graf-alert-row">
      <span>${escapeHtml(a.name)}</span>
      <span class="mono ${a.state === "FIRING" ? "alert-state-firing" : "alert-state-ok"}">${escapeHtml(a.state)}</span>
    </div>
  `).join("");

  // Bottom Col 1: Overview KPI Table (Ref 3)
  const kpiRows = [
    ["Workers Online", `${d.workers_online}`, d.workers_online >= 4 ? "Healthy" : "Degraded"],
    ["Queue Depth (batches.raw)", `${d.queue_depth_raw}`, d.queue_depth_raw > 20 ? "Backlog" : "Healthy"],
    ["Verified Records", Number(d.total_rows).toLocaleString(), "Healthy"],
    ["Batches Committed", `${d.batches_done}`, "Healthy"],
    ["Dead-Letter Queue", `${d.queue_depth_dlq}`, d.queue_depth_dlq > 0 ? "Alert" : "Clean"],
  ];
  els.grafKpiTbody.innerHTML = kpiRows.map(([m, v, st]) => `
    <tr>
      <td>${m}</td>
      <td class="num mono">${v}</td>
      <td class="mono ${st === "Alert" || st === "Degraded" ? "alert-state-firing" : "alert-state-ok"}">${st}</td>
    </tr>
  `).join("");

  // Bottom Col 2: Segmented Vertical-Bar Success Meter (Ref 3)
  const totalB = d.batches_done + d.batches_failed;
  const successPct = totalB > 0 ? Math.round((d.batches_done / totalB) * 100) : 100;
  els.grafSuccessPct.textContent = `${successPct}%`;
  const litTicks = Math.round((successPct / 100) * 24);
  els.grafSegmentedMeter.innerHTML = Array.from({ length: 24 }, (_, i) =>
    `<span class="seg-tick ${i < litTicks ? "is-lit" : ""}"></span>`
  ).join("");
  els.grafSuccessCaption.textContent = `${d.batches_done} of ${totalB} batches committed cleanly (${d.batches_failed} routed to DLQ)`;

  // Bottom Col 3: Source Distribution Donut Ring (Ref 3)
  const sources = d.per_source || [];
  const totalRows = Math.max(1, sources.reduce((acc, s) => acc + s.rows, 0));
  const palette = ["#A3E635", "#F9572A", "#F59E0B", "#38BDF8"];
  els.grafDonutTotal.textContent = Number(d.total_rows).toLocaleString();
  els.grafDonutLegend.innerHTML = sources.map((s, i) => `
    <li>
      <span class="donut-dot" style="background:${palette[i % palette.length]}"></span>
      <span>${escapeHtml(s.source)} — <strong class="mono">${Math.round((s.rows / totalRows) * 100)}%</strong></span>
    </li>
  `).join("");

  const R = 46, C = 2 * Math.PI * R;
  let offset = 0;
  els.grafDonutSvg.innerHTML = `<circle cx="60" cy="60" r="${R}" fill="none" stroke="rgba(255,255,255,0.07)" stroke-width="10" />` +
    sources.map((s, i) => {
      const seg = (s.rows / totalRows) * C;
      const html = `<circle cx="60" cy="60" r="${R}" fill="none" stroke="${palette[i % palette.length]}" stroke-width="10" stroke-dasharray="${seg.toFixed(1)} ${(C - seg).toFixed(1)}" stroke-dashoffset="${(-offset).toFixed(1)}" transform="rotate(-90 60 60)" />`;
      offset += seg;
      return html;
    }).join("");

  // RabbitMQ View
  els.rmqRawDepth.textContent = String(d.queue_depth_raw);
  els.rmqDlqDepth.textContent = String(d.queue_depth_dlq);
  els.rmqConsumers.textContent = String(d.workers_online);
  els.rmqAcked.textContent = String(d.batches_done);

  const dlqBindBadge = document.getElementById("rmq-dlq-bind-badge");
  if (dlqBindBadge) dlqBindBadge.textContent = `${d.queue_depth_dlq} MSG`;
  const dlqCountLabel = document.getElementById("rmq-dlq-count-label");
  if (dlqCountLabel) dlqCountLabel.textContent = `${d.queue_depth_dlq} messages`;

  const rmqWorkersTbody = document.getElementById("rmq-workers-tbody");
  if (rmqWorkersTbody) {
    rmqWorkersTbody.innerHTML = workers.map((w) => `
      <tr>
        <td class="mono">${escapeHtml(w.worker_id)}</td>
        <td class="num mono">${Number(w.done || 0)}</td>
        <td class="num mono" style="color:${w.failed > 0 ? "#EF4444" : "inherit"}">${Number(w.failed || 0)}</td>
        <td class="num mono muted">${Number(w.rows || 0)}</td>
      </tr>
    `).join("");
  }

  // Dedicated Pipeline Architecture Diagram live counters
  const afIng = document.getElementById("af-stat-ingestor");
  const afRaw = document.getElementById("af-stat-raw");
  const afDb = document.getElementById("af-stat-db");
  const afWs = document.getElementById("af-stat-ws");
  const afDlq = document.getElementById("af-stat-dlq");
  if (afIng) afIng.textContent = `${d.batches_done + d.batches_failed} batches`;
  if (afRaw) afRaw.textContent = `${d.queue_depth_raw} queued`;
  if (afDb) afDb.textContent = `${Number(d.total_rows).toLocaleString()} rows`;
  if (afWs) afWs.textContent = `${state.pushCount} pushes`;
  if (afDlq) afDlq.textContent = `${d.queue_depth_dlq} failed batches`;

  const dlqs = d.dlq_messages || [];
  els.rmqDlqList.innerHTML = dlqs.length
    ? dlqs.map((m) => `
      <div class="dlq-item">
        <div class="kpi-head"><strong class="mono">${escapeHtml(m.batch_id)}</strong><span class="mono muted">${escapeHtml(formatUtcShort(m.failed_at))} UTC</span></div>
        <div class="mono" style="font-size:12px;color:#EF4444">${escapeHtml(m.error)}</div>
      </div>
    `).join("")
    : `<div class="empty-state">No dead-letter messages in batches.dlq</div>`;
}

/* ================= STANDALONE LIVE TELEMETRY FALLBACK (VERCEL STATIC MODE) ================= */
const standalone = {
  active: false,
  initialized: false,
  events: [],
  batches: [],
  dlq: [],
  workerCounts: { "worker-1": 4, "worker-2": 3, "worker-3": 3, "worker-4": 2 },
  workerRows: { "worker-1": 0, "worker-2": 0, "worker-3": 0, "worker-4": 0 },
  workerFailed: { "worker-1": 0, "worker-2": 0, "worker-3": 0, "worker-4": 0 },
};

function classifyLocal(source, val) {
  if (source === "noaa" || source === "csv_space") {
    if (val >= 7) return ["CRITICAL", true];
    if (val >= 5) return ["HIGH", true];
    if (val >= 3) return ["MODERATE", false];
    return ["LOW", false];
  }
  if (val >= 6) return ["CRITICAL", true];
  if (val >= 4.5) return ["HIGH", true];
  if (val >= 2.5) return ["MODERATE", false];
  return ["LOW", false];
}

function matchesRegionClient(ev, key) {
  if (!key || key === "all") return true;
  if (key === "global_orbital") return isSpaceSource(ev.source);
  const lat = ev.lat !== null && ev.lat !== undefined ? Number(ev.lat) : null;
  const lon = ev.lon !== null && ev.lon !== undefined ? Number(ev.lon) : null;
  const r = String(ev.region || "").toLowerCase();
  if (key === "southeast_asia") return (lat !== null && lat >= -11 && lat <= 28 && lon >= 92 && lon <= 142) || /indonesia|philippines|sumatra|java|banda|taiwan|myanmar|timor|sulawesi/.test(r);
  if (key === "north_america") return (lat !== null && lat >= 14 && lat <= 72 && lon >= -168 && lon <= -52) || /california|, ca|alaska|hawaii|nevada|texas|oklahoma|mexico|canada|puerto rico|aleutian/.test(r);
  if (key === "east_asia_pacific") return (lat !== null && lat >= -48 && lat <= 60 && (lon >= 120 || lon <= -160)) || /japan|sendai|kuril|kamchatka|kermadec|vanuatu|tonga|fiji|new zealand|papua/.test(r);
  if (key === "south_america") return (lat !== null && lat >= -58 && lat <= 13 && lon >= -82 && lon <= -34) || /chile|peru|argentina|colombia|ecuador|bolivia|sandwich/.test(r);
  if (key === "europe_mediterranean") return (lat !== null && lat >= 34 && lat <= 71 && lon >= -25 && lon <= 45) || /iceland|greece|crete|turkey|italy|spain|portugal|mediterranean/.test(r);
  return true;
}

function syncStandaloneState() {
  const all = standalone.events;
  const scoped = all.filter((e) => matchesRegionClient(e, state.regionFilter));
  state.allEventsGlobal = all;
  state.events = scoped.slice(0, 80);
  state.batches = standalone.batches.slice(0, 25);

  const seismicScoped = scoped.filter((e) => !isSpaceSource(e.source));
  const maxSeis = seismicScoped.length
    ? seismicScoped.reduce((a, b) => (b.magnitude_or_index > a.magnitude_or_index ? b : a))
    : null;
  const spaceAll = all.filter((e) => isSpaceSource(e.source));
  const latestKp = spaceAll[0] || null;
  const kpVal = latestKp ? Number(latestKp.magnitude_or_index) : null;
  const kpScale = kpVal === null ? "No reading" : kpVal >= 7 ? "G3+ severe storm" : kpVal >= 5 ? "G1-G2 geomagnetic storm" : kpVal >= 4 ? "Active magnetosphere" : "Quiet field";

  const doneCount = standalone.batches.filter((b) => b.status === "done").length;
  const failCount = standalone.batches.filter((b) => b.status === "failed").length;

  state.stats = {
    total_events: scoped.length,
    active_alerts: scoped.filter((e) => e.alert_triggered).length,
    critical_alerts: scoped.filter((e) => e.hazard_level === "CRITICAL").length,
    high_alerts: scoped.filter((e) => e.hazard_level === "HIGH").length,
    batches_done: doneCount,
    batches_failed: failCount,
    batches_active: 0,
    batches_total: standalone.batches.length,
    max_seismic: maxSeis,
    latest_kp: { value: kpVal, scale: kpScale, observed_at: latestKp?.observed_at || null },
    ws_clients: 1,
  };

  const sourceCounts = {};
  for (const e of all) sourceCounts[e.source] = (sourceCounts[e.source] || 0) + 1;

  state.obs = {
    workers_online: 4,
    queue_depth_raw: 0,
    queue_depth_dlq: standalone.dlq.length,
    batches_done: doneCount,
    batches_failed: failCount,
    total_rows: all.length,
    per_worker: ["worker-1", "worker-2", "worker-3", "worker-4"].map((id) => ({
      worker_id: id,
      done: standalone.workerCounts[id],
      failed: standalone.workerFailed[id],
      rows: standalone.workerRows[id],
    })),
    per_source: Object.entries(sourceCounts)
      .map(([source, rows]) => ({ source, rows }))
      .sort((a, b) => b.rows - a.rows),
    alerts: [
      { name: "WorkerDown", rule: "workers_online < 4", state: "OK" },
      { name: "QueueBacklog", rule: "batches.raw > 20", state: "OK" },
      { name: "DeadLetterGrowing", rule: "batches.dlq > 0", state: standalone.dlq.length > 0 ? "FIRING" : "OK" },
    ],
    dlq_messages: standalone.dlq.slice(0, 20),
  };
}

async function initStandaloneTelemetry() {
  standalone.active = true;
  if (standalone.initialized) {
    syncStandaloneState();
    return;
  }
  standalone.initialized = true;
  const nowIso = new Date().toISOString().slice(0, 19) + "Z";
  const dateTag = nowIso.slice(0, 10).replace(/-/g, "");
  const usgsBatch = `b-${dateTag}-usgs0001`;
  const noaaBatch = `b-${dateTag}-noaa0002`;

  const [usgsRes, noaaRes] = await Promise.allSettled([
    fetch("https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/all_day.geojson").then((r) => r.json()),
    fetch("https://services.swpc.noaa.gov/products/noaa-planetary-k-index.json").then((r) => r.json()),
  ]);

  let usgsRows = 0;
  if (usgsRes.status === "fulfilled" && Array.isArray(usgsRes.value?.features)) {
    for (const f of usgsRes.value.features.slice(0, 120)) {
      const mag = f.properties?.mag;
      const t = f.properties?.time;
      const coords = f.geometry?.coordinates || [];
      if (mag === null || mag === undefined || !t) continue;
      const magVal = Math.max(0, Number(mag));
      const [lvl, alert] = classifyLocal("usgs", magVal);
      standalone.events.push({
        event_key: String(f.id),
        source: "usgs",
        observed_at: new Date(t).toISOString().slice(0, 19) + "Z",
        region: f.properties?.place || "Global Seismic Network",
        lat: coords[1] ?? null,
        lon: coords[0] ?? null,
        magnitude_or_index: Number(magVal.toFixed(2)),
        depth_km: Number(Math.max(0, coords[2] || 0).toFixed(1)),
        hazard_level: lvl,
        alert_triggered: alert,
        batch_id: usgsBatch,
      });
      usgsRows++;
    }
    standalone.batches.unshift({ batch_id: usgsBatch, source: "usgs", status: "done", worker_id: "worker-1", retry_count: 0, rows_written: usgsRows, last_error: null, updated_at: nowIso });
    standalone.workerRows["worker-1"] += usgsRows;
  }

  let noaaRows = 0;
  if (noaaRes.status === "fulfilled" && Array.isArray(noaaRes.value) && noaaRes.value.length > 1) {
    const rows = noaaRes.value.slice(1).slice(-48);
    for (const row of rows) {
      const ts = String(row[0] || "").replace(" ", "T") + "Z";
      const kp = Number(row[1]);
      if (Number.isNaN(kp)) continue;
      const [lvl, alert] = classifyLocal("noaa", kp);
      standalone.events.push({
        event_key: `noaa-kp-${ts}`,
        source: "noaa",
        observed_at: ts.slice(0, 19) + "Z",
        region: "Global Magnetosphere (NOAA SWPC)",
        lat: null,
        lon: null,
        magnitude_or_index: Number(kp.toFixed(2)),
        depth_km: 0,
        hazard_level: lvl,
        alert_triggered: alert,
        batch_id: noaaBatch,
      });
      noaaRows++;
    }
    standalone.batches.unshift({ batch_id: noaaBatch, source: "noaa", status: "done", worker_id: "worker-2", retry_count: 0, rows_written: noaaRows, last_error: null, updated_at: nowIso });
    standalone.workerRows["worker-2"] += noaaRows;
  }

  standalone.events.sort((a, b) => new Date(b.observed_at) - new Date(a.observed_at));
  state.wsConnected = true;
  state.pushCount += 2;
  updateWsBadge();
  setLoaderProgress(100, els.lstepWs);
  setTimeout(dismissLoader, 160);
  syncStandaloneState();
}

function runStandaloneBurst() {
  const regions = [
    ["42 km E of Sendai, Japan", 38.27, 141.35],
    ["Southern Sumatra, Indonesia", -4.81, 102.64],
    ["Mindanao, Philippines", 7.42, 126.51],
    ["85 km SW of Coquimbo, Chile", -30.48, -71.92],
    ["14 km WSW of Anchorage, Alaska", 61.17, -150.14],
    ["Reykjanes Ridge, Iceland", 63.84, -22.41],
    ["Kermadec Islands region", -29.41, -177.22],
    ["29 km NNE of Hualien City, Taiwan", 24.22, 121.74],
  ];
  const now = Date.now();
  const dateTag = new Date(now).toISOString().slice(0, 10).replace(/-/g, "");
  for (let i = 0; i < 12; i++) {
    const wId = `worker-${(i % 4) + 1}`;
    const bId = `b-${dateTag}-${Math.random().toString(16).slice(2, 10)}`;
    const ts = new Date(now - i * 4000).toISOString().slice(0, 19) + "Z";
    for (let r = 0; r < 3; r++) {
      const [reg, lat, lon] = regions[(i + r) % regions.length];
      const mag = Number((2.4 + Math.random() * 4.3).toFixed(1));
      const [lvl, alert] = classifyLocal("csv_seismic", mag);
      standalone.events.unshift({
        event_key: `burst-${bId}-${r}`,
        source: "csv_seismic",
        observed_at: ts,
        region: reg,
        lat: lat + (Math.random() - 0.5) * 0.6,
        lon: lon + (Math.random() - 0.5) * 0.6,
        magnitude_or_index: mag,
        depth_km: Number((8 + Math.random() * 90).toFixed(1)),
        hazard_level: lvl,
        alert_triggered: alert,
        batch_id: bId,
      });
    }
    standalone.batches.unshift({ batch_id: bId, source: "csv", status: "done", worker_id: wId, retry_count: 0, rows_written: 3, last_error: null, updated_at: ts });
    standalone.workerCounts[wId] += 1;
    standalone.workerRows[wId] += 3;
    if (i < 4) setTimeout(() => animateBatchProcessed({ batch_id: bId, rows_written: 3, worker_id: wId }), i * 180);
  }
  state.pushCount += 12;
  updateWsBadge();
  syncStandaloneState();
  renderStats(); renderRegionBars(); renderActivityFeed(); renderTablesAndChart(); renderObservability();
}

function runStandaloneBadBatch() {
  const nowIso = new Date().toISOString().slice(0, 19) + "Z";
  const bId = `b-${nowIso.slice(0, 10).replace(/-/g, "")}-${Math.random().toString(16).slice(2, 10)}`;
  const err = "Unparseable ISO-8601 timestamp: 'NOT-A-TIMESTAMP'";
  standalone.batches.unshift({ batch_id: bId, source: "csv", status: "failed", worker_id: "worker-2", retry_count: 3, rows_written: 0, last_error: err, updated_at: nowIso });
  standalone.dlq.unshift({ batch_id: bId, source: "csv", error: err, failed_at: nowIso });
  standalone.workerFailed["worker-2"] += 1;
  state.pushCount += 1;
  updateWsBadge();
  animateBatchFailed({ batch_id: bId });
  syncStandaloneState();
  renderStats(); renderActivityFeed(); renderTablesAndChart(); renderObservability();
  return bId;
}

/* ================= DATA FETCH & WEBSOCKET ================= */
async function fetchAllData() {
  const reg = encodeURIComponent(state.regionFilter);
  const meta = REGION_META[state.regionFilter] || REGION_META.all;
  els.regionSummary.textContent = `${meta.label} · ${meta.desc}`;
  els.streamScopeDesc.textContent = state.regionFilter === "all"
    ? "Deduplicated records committed to PostgreSQL and streamed over Redis"
    : `Filtered strictly to ${meta.label}`;

  if (standalone.active) {
    await initStandaloneTelemetry();
  } else {
    try {
      const statsRes = await fetch(`/api/stats?region=${reg}`);
      if (!statsRes.ok) throw new Error(`HTTP ${statsRes.status}`);
      const [eventsRes, allEventsRes, batchesRes, obsRes] = await Promise.all([
        fetch(`/api/events?limit=80&source=all&region=${reg}`),
        fetch("/api/events?limit=200&source=all&region=all"),
        fetch("/api/batches?limit=25"),
        fetch("/api/observability"),
      ]);
      state.stats = await statsRes.json();
      if (eventsRes.ok) state.events = (await eventsRes.json()).events || [];
      if (allEventsRes.ok) state.allEventsGlobal = (await allEventsRes.json()).events || [];
      if (batchesRes.ok) state.batches = (await batchesRes.json()).batches || [];
      if (obsRes.ok) state.obs = await obsRes.json();
    } catch {
      await initStandaloneTelemetry();
    }
  }

  setLoaderProgress(70, els.lstepApi);
  setLoaderProgress(88, els.lstepWorkers);

  renderStats();
  renderRegionBars();
  renderActivityFeed();
  renderTablesAndChart();
  renderObservability();
  layoutPipelineConduits();
}

function updateWsBadge() {
  els.wsDot.className = "status-dot";
  if (state.paused) { els.wsDot.classList.add("is-paused"); els.wsLabel.textContent = "Paused"; }
  else if (state.wsConnected) { els.wsDot.classList.add("is-live"); els.wsLabel.textContent = standalone.active ? "Live feed" : "WS live"; }
  else { els.wsDot.classList.add("is-offline"); els.wsLabel.textContent = "Offline"; }
  els.wsPushes.textContent = String(state.pushCount);
  els.pipeStatWs.textContent = `${state.pushCount} pushes`;
}

function connectWebSocket() {
  if (standalone.active) return;
  const proto = window.location.protocol === "https:" ? "wss:" : "ws:";
  const ws = new WebSocket(`${proto}//${window.location.host}/ws/live`);
  state.ws = ws;
  ws.addEventListener("open", () => {
    state.wsConnected = true;
    updateWsBadge();
    setLoaderProgress(100, els.lstepWs);
    setTimeout(dismissLoader, 180);
  });
  ws.addEventListener("message", async (evt) => {
    let msg;
    try { msg = JSON.parse(evt.data); } catch { return; }
    if (["HEARTBEAT", "PONG", "CONNECTED"].includes(msg.type) || state.paused) return;
    state.pushCount += 1;
    updateWsBadge();
    if (msg.type === "BATCH_PROCESSED") animateBatchProcessed(msg);
    if (msg.type === "BATCH_FAILED") {
      animateBatchFailed(msg);
      showToast(`Batch ${msg.batch_id} routed to batches.dlq after 3 retries`, true);
    }
    await fetchAllData();
  });
  ws.addEventListener("close", () => {
    if (standalone.active) return;
    state.wsConnected = false;
    updateWsBadge();
    clearTimeout(state.reconnectTimer);
    state.reconnectTimer = setTimeout(connectWebSocket, 3000);
  });
}

function selectRegion(regionKey) {
  state.regionFilter = regionKey;
  if (els.regionSelect) els.regionSelect.value = regionKey;
  focusMapOnRegion(regionKey);
  fetchAllData();
}

/* ================= 4K/60fps PROCEDURAL LANDING CANVASES (Relay Video 00:06) ================= */
function initLandingCanvases() {
  const cWave = document.getElementById("lp-canvas-wave");
  const cLayers = document.getElementById("lp-canvas-layers");
  const cVortex = document.getElementById("lp-canvas-vortex");
  if (!cWave || !cLayers || !cVortex) return;
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  const prep = (c) => {
    const r = c.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    c.width = Math.max(1, Math.floor(r.width * dpr));
    c.height = Math.max(1, Math.floor(r.height * dpr));
    const ctx = c.getContext("2d");
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    return { ctx, w: r.width, h: r.height };
  };

  function tick(now) {
    if (!els.coverPage?.classList.contains("is-hidden")) {
      const t = reduced ? 0 : now * 0.0014;

      // 1. Seismic Wave Particle Field
      const w1 = prep(cWave);
      w1.ctx.clearRect(0, 0, w1.w, w1.h);
      for (let row = 0; row < 10; row++) {
        for (let col = 0; col < 38; col++) {
          const x = (col / 37) * (w1.w - 32) + 16;
          const phase = col * 0.24 - t * 1.8 + row * 0.4;
          const amp = 14 + Math.sin(col * 0.12 + t) * 14;
          const y = w1.h / 2 + Math.sin(phase) * amp + (row - 4.5) * 4.5;
          const alpha = 0.22 + (row / 10) * 0.55;
          w1.ctx.fillStyle = row === 5 ? `rgba(212, 255, 0, ${alpha})` : `rgba(255, 255, 255, ${alpha * 0.7})`;
          w1.ctx.fillRect(x, y, 1.8, 1.8);
        }
      }

      // 2. Layered Isometric Pipeline Planes
      const w2 = prep(cLayers);
      w2.ctx.clearRect(0, 0, w2.w, w2.h);
      const cx2 = w2.w / 2, cy2 = w2.h / 2;
      for (let layer = -1; layer <= 1; layer++) {
        const yOff = layer * 36 + Math.sin(t + layer) * 4;
        w2.ctx.strokeStyle = layer === 0 ? "rgba(212, 255, 0, 0.55)" : "rgba(255, 255, 255, 0.22)";
        w2.ctx.lineWidth = 1;
        w2.ctx.beginPath();
        w2.ctx.moveTo(cx2, cy2 - 28 + yOff);
        w2.ctx.lineTo(cx2 + 78, cy2 + yOff);
        w2.ctx.lineTo(cx2, cy2 + 28 + yOff);
        w2.ctx.lineTo(cx2 - 78, cy2 + yOff);
        w2.ctx.closePath();
        w2.ctx.stroke();
        // Grid dots on plane
        w2.ctx.fillStyle = "rgba(255,255,255,0.45)";
        for (let gx = -2; gx <= 2; gx++) {
          for (let gy = -2; gy <= 2; gy++) {
            const px = cx2 + (gx - gy) * 14;
            const py = cy2 + yOff + (gx + gy) * 5;
            w2.ctx.fillRect(px, py, 1.5, 1.5);
          }
        }
      }

      // 3. Magnetospheric Orbital Vortex
      const w3 = prep(cVortex);
      w3.ctx.clearRect(0, 0, w3.w, w3.h);
      const cx3 = w3.w / 2, cy3 = w3.h / 2;
      for (let ring = 0; ring < 5; ring++) {
        const R = 36 + ring * 11;
        const pts = 34 + ring * 6;
        for (let i = 0; i < pts; i++) {
          const a = (i / pts) * Math.PI * 2 + t * (0.4 + ring * 0.12) * (ring % 2 ? 1 : -1);
          const x = cx3 + Math.cos(a) * R;
          const y = cy3 + Math.sin(a) * R * 0.72;
          w3.ctx.fillStyle = ring === 2 ? "rgba(249, 87, 42, 0.85)" : `rgba(255, 255, 255, ${0.22 + ring * 0.12})`;
          w3.ctx.fillRect(x, y, 1.8, 1.8);
        }
      }
    }
    requestAnimationFrame(tick);
  }
  requestAnimationFrame(tick);
}

function updateSidebarGlider() {
  const glider = document.getElementById("nav-glider");
  const active = document.querySelector(".nav-item.is-active");
  if (!glider || !active) return;
  glider.style.transform = `translateY(${active.offsetTop}px)`;
}

function switchView(viewId) {
  state.view = viewId;
  document.querySelectorAll(".nav-item[data-view]").forEach((b) => {
    const active = b.dataset.view === viewId;
    b.classList.toggle("is-active", active);
    b.setAttribute("aria-selected", String(active));
  });
  document.querySelectorAll(".view-pane").forEach((p) => {
    p.classList.toggle("is-active", p.id === `view-${viewId}`);
  });
  updateSidebarGlider();
  if (viewId === "dashboard") setTimeout(layoutPipelineConduits, 40);
}

function enterObservatory(targetView = "dashboard") {
  els.coverPage?.classList.add("is-hidden");
  els.appShell?.classList.remove("is-hidden");
  switchView(targetView);
  window.dispatchEvent(new Event("resize"));
  setTimeout(layoutPipelineConduits, 60);
}

function showCoverPage() {
  els.appShell?.classList.add("is-hidden");
  els.coverPage?.classList.remove("is-hidden");
}

function bindEvents() {
  document.getElementById("btn-cover-launch")?.addEventListener("click", (e) => { addRipple(e.currentTarget, e); enterObservatory("dashboard"); });
  document.getElementById("btn-cover-enter-top")?.addEventListener("click", (e) => { addRipple(e.currentTarget, e); enterObservatory("dashboard"); });
  document.getElementById("btn-cover-grafana-nav")?.addEventListener("click", () => enterObservatory("grafana"));
  document.getElementById("btn-open-cover")?.addEventListener("click", (e) => { addRipple(e.currentTarget, e); showCoverPage(); });

  document.querySelectorAll("[data-launch]").forEach((el) => {
    el.addEventListener("click", () => enterObservatory(el.dataset.launch));
  });

  document.querySelectorAll(".lp-acc-trigger").forEach((btn) => {
    btn.addEventListener("click", () => {
      const item = btn.closest(".lp-acc-item");
      const wasOpen = item.classList.contains("is-open");
      document.querySelectorAll(".lp-acc-item").forEach((i) => {
        i.classList.remove("is-open");
        const ic = i.querySelector(".lp-acc-icon");
        if (ic) ic.textContent = "+";
      });
      if (!wasOpen) {
        item.classList.add("is-open");
        const ic = item.querySelector(".lp-acc-icon");
        if (ic) ic.textContent = "−";
      }
    });
  });

  document.getElementById("btn-collapse-sidebar")?.addEventListener("click", () => {
    els.appShell?.classList.toggle("is-collapsed");
    setTimeout(() => {
      window.dispatchEvent(new Event("resize"));
      layoutPipelineConduits();
    }, 290);
  });

  document.querySelectorAll("[data-mapmode]").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.querySelectorAll("[data-mapmode]").forEach((b) => {
        b.classList.remove("is-active");
        b.setAttribute("aria-selected", "false");
      });
      btn.classList.add("is-active");
      btn.setAttribute("aria-selected", "true");
      state.mapMode = btn.dataset.mapmode;
    });
  });

  document.querySelectorAll(".nav-item[data-view]").forEach((btn) => {
    btn.addEventListener("click", (e) => {
      addRipple(btn, e);
      switchView(btn.dataset.view);
    });
  });

  els.regionSelect.addEventListener("change", () => selectRegion(els.regionSelect.value));

  document.querySelectorAll(".seg-mini").forEach((b) => {
    b.addEventListener("click", () => {
      document.querySelectorAll(".seg-mini").forEach((x) => x.classList.remove("is-active"));
      b.classList.add("is-active");
      state.activityFilter = b.dataset.activity;
      renderActivityFeed();
    });
  });

  document.querySelectorAll(".seg-btn").forEach((b) => {
    b.addEventListener("click", () => {
      document.querySelectorAll(".seg-btn").forEach((x) => x.classList.remove("is-active"));
      b.classList.add("is-active");
      state.sourceFilter = b.dataset.source;
      renderTablesAndChart();
    });
  });

  const doBurst = (btn, e) => {
    addRipple(btn, e);
    runActionButton(btn, "Queuing 12...", "12 queued", async () => {
      if (standalone.active) {
        runStandaloneBurst();
        showToast("Queued 12 telemetry batches to batches.raw");
        return;
      }
      const r = await fetch("/api/demo/burst?count=12", { method: "POST" });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      showToast("Queued 12 telemetry batches to batches.raw");
    });
  };
  els.btnBurst.addEventListener("click", (e) => doBurst(els.btnBurst, e));
  document.getElementById("btn-pipe-burst")?.addEventListener("click", (e) => doBurst(e.currentTarget, e));
  document.getElementById("btn-rmq-burst")?.addEventListener("click", (e) => doBurst(e.currentTarget, e));

  const doBadBatch = (btn, e) => {
    addRipple(btn, e);
    runActionButton(btn, "", "", async () => {
      if (standalone.active) {
        const bId = runStandaloneBadBatch();
        showToast(`Batch ${bId} routed to batches.dlq after 3 retries`, true);
        return;
      }
      const r = await fetch("/api/demo/bad-batch", { method: "POST" });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      const d = await r.json();
      showToast(`Injected corrupt batch ${d.batch_id} for 3-retry DLQ test`);
    });
  };
  els.btnBadBatch.addEventListener("click", (e) => doBadBatch(els.btnBadBatch, e));
  document.getElementById("btn-pipe-bad")?.addEventListener("click", (e) => doBadBatch(e.currentTarget, e));
  els.btnRmqInject.addEventListener("click", (e) => doBadBatch(els.btnRmqInject, e));

  els.btnToggleStream.addEventListener("click", (e) => {
    addRipple(els.btnToggleStream, e);
    state.paused = !state.paused;
    els.btnToggleStream.setAttribute("aria-pressed", String(state.paused));
    els.streamBtnLabel.textContent = state.paused ? "Resume stream" : "Pause stream";
    updateWsBadge();
    if (!state.paused) fetchAllData();
  });

  window.addEventListener("resize", layoutPipelineConduits);
  if (typeof ResizeObserver !== "undefined" && els.pipeWrap) {
    new ResizeObserver(layoutPipelineConduits).observe(els.pipeWrap);
  }
}

function startClock() {
  const tick = () => {
    els.utcClock.textContent = `${new Date().toISOString().replace("T", " ").slice(11, 19)} UTC`;
  };
  tick();
  setInterval(tick, 1000);
}

bindEvents();
startClock();
updateWsBadge();
initLandingCanvases();
initHazardMap();
startPacketLoop();
setTimeout(updateSidebarGlider, 100);
setTimeout(dismissLoader, 1100);
fetchAllData().catch(() => dismissLoader());
connectWebSocket();
