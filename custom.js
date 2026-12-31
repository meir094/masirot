// מסכים מיוחדים של "מסירות": מסלול על מפה, קליטת כתובות וזיכרון בניינים.
(function () {
  const L_CSS = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.css';
  const L_JS = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.js';
  const KEY = 'masirot:route';
  const h = () => window.LazyApp.helpers;
  const esc = s => h().esc(s);

  const st = document.createElement('style');
  st.textContent = `
        .mpin{display:grid;place-items:center;min-width:34px;height:34px;padding:0 6px;border-radius:999px;background:var(--accent,#FFB800);color:#111;font-weight:900;font-size:15px;border:3px solid #111;box-shadow:0 2px 6px rgb(0 0 0/.4);white-space:nowrap}
        .mpin--lg{flex:none}.mpin--later{background:#9aa0a6}.mpin--ok{background:#22c55e}.mpin--end{background:#fff;font-size:12px}.mpin--fix{background:#ef4444;color:#fff;border-color:#fff}
        #mmap{height:300px;} #mmap.mmap--big{height:60vh;min-height:380px;} #mmap{border-radius:var(--radius-lg);overflow:hidden;margin:12px 0;direction:ltr;border:1px solid var(--line)}
        .mstop{padding:14px;margin-top:12px;display:grid;gap:10px}.mstop--later{opacity:.85}.mstop--done{opacity:.75}
        .mstop__head{display:flex;align-items:center;gap:12px}.mstop__main{flex:1;min-width:0;display:grid}.mstop__main b{font-size:18px}.mstop__main small{color:var(--muted);font-size:14px}
        .mstop{grid-template-columns:minmax(0,1fr)}.mplan{display:flex;gap:6px;flex-wrap:nowrap}.mplan .btn{flex:1 1 0;min-width:0;min-height:44px;height:44px;padding:0 6px;font-size:13px;gap:4px;white-space:nowrap}.mplan .btn svg{display:none}html,body{overflow-x:hidden;max-width:100%}.app{max-width:100vw;overflow-x:hidden}.mstop *,.mimp *{min-width:0;overflow-wrap:anywhere}.mstop .mpin,.mstop .chip-btn,.mstop .btn{overflow-wrap:normal}.mstop__main{overflow-wrap:anywhere}.btn-row{flex-wrap:wrap}.mact .action{min-width:0}.mstop__move{display:flex;gap:6px;flex-wrap:wrap;justify-content:flex-end;max-width:150px}.mnote{padding:10px 12px;border-radius:12px;background:color-mix(in srgb,var(--accent) 22%,transparent);display:grid;gap:4px;font-size:15px}
        .mnote--soft{background:var(--surface-2)}.mnote--warn{background:color-mix(in srgb,var(--c-red) 22%,transparent)}
        .mact{display:grid;grid-auto-flow:column;grid-auto-columns:1fr;gap:8px}.mact .action{min-height:64px}.mact .action small{font-size:12px;font-weight:600;color:var(--muted)}
        .mrow{margin-top:0}.mtools{display:flex;flex-wrap:wrap;gap:8px}.mbld{display:grid;gap:10px}
        .mplace{display:flex;gap:8px;align-items:center}.mplace input{flex:1;min-width:0}
        .mbar{display:flex;gap:8px;overflow-x:auto;padding:4px 0}.mfix{position:sticky;top:0;z-index:20;padding:12px;margin:8px 0;display:grid;gap:8px;border:2px solid var(--c-red)}
        .mimp{padding:12px;margin-top:10px;display:grid;gap:8px}.mimp.bad{border-color:var(--c-red)}.mrw{display:flex;gap:8px;align-items:center}.mrw input:not([type=checkbox]){flex:1;min-width:0;width:100%;min-height:48px;padding:10px 14px;border:1.5px solid var(--line);border-radius:var(--radius);background:var(--surface-2);font-size:17px}.mrw input[type=checkbox]{width:26px;height:26px;flex:none;accent-color:var(--accent)}.mplace input,.mbld input,.mbld textarea{min-height:48px;padding:10px 14px;border:1.5px solid var(--line);border-radius:var(--radius);background:var(--surface-2);font-size:17px;width:100%}
  `;
  document.head.append(st);

  // ---------- עזרים ----------
  const digits = s => String(s || '').replace(/\D/g, '');
  const intl = s => { let d = digits(s); if (d.startsWith('972')) return d; if (d.startsWith('0')) d = d.slice(1); return '972' + d; };
  const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
  const norm = s => String(s || '').replace(/["'׳״.,]/g, '').replace(/\s+/g, ' ').trim();
  // סדר המילים לא משנה: "עוזי חיטמן 5" ו"חיטמן עוזי 5" הם אותו בניין
  // "שדרות בן צבי" ו"בן צבי" הם אותו רחוב, לכן מילות סוג הרחוב לא נספרות
  const STREET_WORDS = ['שדרות', 'שדרת', 'שד', 'רחוב', 'רח'];
  const bKey = (address, city) => norm(address).split(' ').filter(w => !STREET_WORDS.includes(w)).sort().join(' ') + '|' + norm(city);
  const phoneOk = p => h().parsePhones(p).every(x => /^0(5\d|7\d|[2-4689])\d{7}$/.test(digits(x.n)));
  const fmtPhone = p => { const d = digits(p); return d.length === 10 ? `${d.slice(0, 3)}-${d.slice(3)}` : d.length === 9 ? `${d.slice(0, 2)}-${d.slice(2)}` : p; };
  const isDone = r => r.status === 'בוצע';
  const sleep = ms => new Promise(r => setTimeout(r, ms));

  let state = (() => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; } })();
  state = { start: null, end: null, order: [], tab: 'todo', ...state };
  const saveState = () => { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch { /* ריק */ } };
  let busy = '';        // הודעת התקדמות בזמן חישוב
  let fixing = null;    // מזהה מסירה שמיקומה מתוקן עכשיו
  let map = null, layer = null, fixMarker = null;
  let importDraft = null;
  let manual = false, manualSel = [], manualView = null, manualLast = null; // סידור ידני במפה

  const buildings = () => h().rows.buildings || [];
  const deliveries = () => h().rows.deliveries || [];
  const buildingOf = r => buildings().find(b => bKey(b.address, b.city) === bKey(r.address, r.city));
  const coordsOf = r => {
    const b = buildingOf(r);
    if (b && b.lat !== '' && b.lat != null && b.lng !== '' && b.lng != null) return { lat: +b.lat, lng: +b.lng, fixed: true };
    if (r.lat != null && r.lat !== '' && r.lng != null && r.lng !== '') return { lat: +r.lat, lng: +r.lng };
    return null;
  };

  // ---------- מיקום לפי כתובת (Nominatim, חינם, בקשה בשנייה) ----------
  let lastGeo = 0;
  async function geocode(q) {
    const wait = lastGeo + 1100 - Date.now();
    if (wait > 0) await sleep(wait);
    lastGeo = Date.now();
    try {
      const res = await fetch('https://nominatim.openstreetmap.org/search?format=jsonv2&limit=1&countrycodes=il&accept-language=he&q=' + encodeURIComponent(q));
      const j = await res.json();
      return j[0] ? { lat: +j[0].lat, lng: +j[0].lon } : null;
    } catch { return null; }
  }

  // מנסה כמה צורות כתיבה: עם ובלי "שדרות", עם ובלי אות אחרי המספר, ובלי מספר בית
  async function geocodeAddr(address, city) {
    const a = String(address || '').trim(), c = String(city || '').trim();
    const noType = a.replace(/^(שדרות|שדרת|שד|רחוב|רח)\s+/, '');
    const noLetter = s => s.replace(/(\d+)\s*[א-ת]$/, '$1');
    const noNum = s => s.replace(/\s*\d+\s*[א-ת]?$/, '');
    const tries = [...new Set([a, noType, noLetter(a), noLetter(noType), noNum(a), noNum(noType)].filter(Boolean))];
    for (const t of tries) {
      const g = await geocode(`${t}, ${c}`);
      if (g) return g;
    }
    return null;
  }

  // ---------- סידור מסלול: הכי קרוב ואז שיפור ----------
  const dist = (a, b) => {
    const R = 6371, rad = x => x * Math.PI / 180;
    const dLat = rad(b.lat - a.lat), dLng = rad(b.lng - a.lng);
    const s = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
    return 2 * R * Math.asin(Math.sqrt(s));
  };
  function planOrder(start, stops, end) {
    // stops: [{id, lat, lng}]
    const pts = [start, ...stops];
    const n = pts.length;
    const used = new Set([0]);
    let path = [0];
    while (path.length < n) {
      const last = pts[path[path.length - 1]];
      let best = -1, bd = Infinity;
      for (let i = 1; i < n; i++) if (!used.has(i)) { const d = dist(last, pts[i]); if (d < bd) { bd = d; best = i; } }
      used.add(best); path.push(best);
    }
    if (end) pts.push(end), path.push(n);
    const d = (i, j) => dist(pts[path[i]], pts[path[j]]);
    let improved = true, guard = 0;
    while (improved && guard++ < 60) {
      improved = false;
      for (let i = 1; i < path.length - 2; i++) {
        for (let j = i + 1; j < path.length - 1; j++) {
          if (d(i - 1, j) + d(i, j + 1) < d(i - 1, i) + d(j, j + 1) - 1e-9) {
            path = [...path.slice(0, i), ...path.slice(i, j + 1).reverse(), ...path.slice(j + 1)];
            improved = true;
          }
        }
      }
    }
    return path.filter(i => i >= 1 && i <= stops.length).map(i => stops[i - 1].id);
  }

  // ---------- כבישים אמיתיים (OSRM של OpenStreetMap, חינם): מכבד כבישים חד סטריים ----------
  // נשלחות לשירות רק נקודות במפה, בלי שמות ובלי טלפונים
  const OSRM = 'https://routing.openstreetmap.de/routed-car';
  const ll = p => `${(+p.lng).toFixed(6)},${(+p.lat).toFixed(6)}`;
  let lastRoad = 0;
  const roadCache = new Map();
  async function osrm(path) {
    const wait = lastRoad + 1100 - Date.now();
    lastRoad = Math.max(Date.now(), lastRoad + 1100);
    if (wait > 0) await sleep(wait);
    const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), 20000);
    try {
      const j = await (await fetch(OSRM + path, { signal: ctl.signal })).json();
      if (j.code !== 'Ok') throw new Error(j.code);
      return j;
    } finally { clearTimeout(t); }
  }

  // הקו על הכביש דרך כל הנקודות לפי הסדר
  function roadRoute(points) {
    const key = points.map(ll).join(';');
    if (!roadCache.has(key)) {
      const p = osrm(`/route/v1/driving/${key}?overview=full&geometries=geojson`).then(j => ({
        line: j.routes[0].geometry.coordinates.map(([x, y]) => [y, x]),
        km: j.routes[0].distance / 1000, min: j.routes[0].duration / 60,
      }));
      p.catch(() => roadCache.delete(key));
      roadCache.set(key, p);
    }
    return roadCache.get(key);
  }

  // זמן נסיעה מכל נקודה לכל נקודה. השירות מקבל עד 100 נקודות בבקשה, לכן מחלקים לחבילות
  async function roadTimes(points) {
    const n = points.length, m = points.map(() => new Array(n).fill(Infinity));
    const chunks = [];
    for (let i = 0; i < n; i += 50) chunks.push([...Array(Math.min(50, n - i)).keys()].map(k => i + k));
    const pairs = [];
    chunks.forEach((a, i) => chunks.slice(i + 1).forEach(b => pairs.push([...a, ...b])));
    if (!pairs.length) pairs.push(chunks[0]);
    for (const ids of pairs) {
      const j = await osrm(`/table/v1/driving/${ids.map(i => ll(points[i])).join(';')}`);
      j.durations.forEach((row, x) => row.forEach((v, y) => { m[ids[x]][ids[y]] = v == null ? 1e7 : v; }));
    }
    return m;
  }

  // סדר לפי זמן נסיעה. הזמן הלוך שונה מהזמן חזור (חד סטרי), לכן כל שינוי נבדק לפי כיוון הנסיעה
  function orderByTimes(m, stops, hasEnd) {
    const n = stops.length, end = hasEnd ? n + 1 : -1;
    const cost = p => { let s = 0, prev = 0; for (const i of p) { s += m[prev][i]; prev = i; } return hasEnd ? s + m[prev][end] : s; };
    const left = new Set([...Array(n).keys()].map(i => i + 1));
    let path = [], last = 0;
    while (left.size) {
      let best = -1;
      for (const i of left) if (best < 0 || m[last][i] < m[last][best]) best = i;
      left.delete(best); path.push(best); last = best;
    }
    let total = cost(path), improved = true;
    const until = Date.now() + 4000;
    const attempt = p => { const c = cost(p); if (c < total - 0.5) { path = p; total = c; improved = true; } };
    while (improved && Date.now() < until) {
      improved = false;
      for (let len = 1; len <= 3; len++) for (let i = 0; i + len <= n; i++) {
        const seg = path.slice(i, i + len), rest = [...path.slice(0, i), ...path.slice(i + len)];
        const at = k => k < 0 ? 0 : k < rest.length ? rest[k] : end;
        const gap = (a, b) => b < 0 ? 0 : m[a][b];
        for (let k = 0; k <= rest.length; k++) {
          if (k === i) continue;
          const oldA = i ? path[i - 1] : 0, oldB = i + len < n ? path[i + len] : end;
          const delta = gap(oldA, oldB) - m[oldA][seg[0]] - gap(seg[len - 1], oldB)
            + m[at(k - 1)][seg[0]] + gap(seg[len - 1], at(k)) - gap(at(k - 1), at(k));
          if (delta < -0.5) { attempt([...rest.slice(0, k), ...seg, ...rest.slice(k)]); break; }
        }
        if (Date.now() > until) break;
      }
      for (let i = 0; i < n - 1 && Date.now() < until; i++) {
        const before = i ? path[i - 1] : 0;
        let fwd = 0, back = 0;
        for (let j = i + 1; j < n; j++) {
          fwd += m[path[j - 1]][path[j]]; back += m[path[j]][path[j - 1]];
          const after = j + 1 < n ? path[j + 1] : end;
          const delta = m[before][path[j]] + back - m[before][path[i]] - fwd + (after < 0 ? 0 : m[path[i]][after] - m[path[j]][after]);
          if (delta < -0.5) { attempt([...path.slice(0, i), ...path.slice(i, j + 1).reverse(), ...path.slice(j + 1)]); break; }
        }
      }
    }
    return path.map(i => stops[i - 1].id);
  }

  // חצים לאורך הקו שמראים את כיוון הנסיעה
  function drawArrows(line, group) {
    group.clearLayers();
    if (!map) return;
    const view = map.getBounds().pad(0.1);
    let run = 40;
    for (let i = 1; i < line.length && group.getLayers().length < 250; i++) {
      const a = map.latLngToLayerPoint(line[i - 1]), b = map.latLngToLayerPoint(line[i]);
      const len = a.distanceTo(b);
      if (!len) continue;
      const deg = Math.atan2(b.y - a.y, b.x - a.x) * 180 / Math.PI;
      while (run + len >= 80) {
        const t = (80 - run) / len;
        const at = map.layerPointToLatLng(window.L.point(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t));
        if (view.contains(at)) window.L.marker(at, { interactive: false, zIndexOffset: -500, icon: window.L.divIcon({ className: '', iconSize: [16, 16], iconAnchor: [8, 8], html: `<svg width="16" height="16" viewBox="0 0 16 16" style="transform:rotate(${deg}deg);display:block"><circle cx="8" cy="8" r="7.5" fill="#1d4ed8"/><path d="M6 4l5 4-5 4" fill="none" stroke="#fff" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>` }) }).addTo(group);
        run -= 80;
        if (run + len < 80) break;
      }
      run += len;
    }
  }

  async function drawRoad(points) {
    const at = layer, forMap = map;
    const info = text => { const el = document.getElementById('mroad'); if (el) el.textContent = text; };
    const straight = () => window.L.polyline(points.map(p => [p.lat, p.lng]), { color: '#6b7280', weight: 3, dashArray: '6 8' }).addTo(at);
    info('מחשב קו לפי הכבישים...');
    try {
      const r = await roadRoute(points);
      if (layer !== at || map !== forMap) return;
      window.L.polyline(r.line, { color: '#1d4ed8', weight: 5, opacity: .8 }).addTo(at);
      const arrows = window.L.layerGroup().addTo(at);
      drawArrows(r.line, arrows);
      forMap.on('moveend', () => { if (map === forMap) drawArrows(r.line, arrows); });
      info(`${r.km.toFixed(1)} ק״מ · בערך ${Math.round(r.min)} דקות נסיעה (בלי פקקים ועצירות)`);
    } catch {
      if (layer !== at || map !== forMap) return;
      straight();
      info('אין כרגע קו לפי הכבישים. הקו המקווקו ישר, ולא לפי הסדרי התנועה.');
    }
  }

  // ---------- סדר התצוגה ----------
  function pending() {
    const list = deliveries().filter(r => !isDone(r) && r.status !== 'לא נמסר');
    const idx = id => { const i = state.order.indexOf(id); return i < 0 ? 1e6 : i; };
    return list.map((r, i) => ({ r, i })).sort((a, b) => (idx(a.r.id) - idx(b.r.id)) || (a.i - b.i)).map(x => x.r);
  }

  // ---------- מפה ----------
  function loadLeaflet() {
    if (window.L) return Promise.resolve();
    return new Promise((resolve, reject) => {
      if (!document.querySelector('link[data-leaflet]')) {
        const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = L_CSS; l.dataset.leaflet = '1'; document.head.append(l);
      }
      const s = document.createElement('script'); s.src = L_JS; s.onload = resolve; s.onerror = reject; document.head.append(s);
    });
  }
  const pin = (n, cls) => window.L.divIcon({ className: '', iconSize: [34, 34], iconAnchor: [17, 17], html: `<div class="mpin ${cls || ''}">${n}</div>` });

  async function drawMap() {
    const el = document.getElementById('mmap');
    if (!el) return;
    try { await loadLeaflet(); } catch { el.innerHTML = '<div class="empty"><b>המפה לא נטענה</b>בדקו חיבור לאינטרנט.</div>'; return; }
    const el2 = document.getElementById('mmap');
    if (!el2) return;
    if (map) { map.remove(); map = null; }
    map = window.L.map(el2, { zoomControl: true }).setView([32.33, 34.86], 13, { animate: false });
    map.on('moveend', () => { if (manual && map) manualView = { c: map.getCenter(), z: map.getZoom() }; });
    window.L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '© OpenStreetMap' }).addTo(map);
    layer = window.L.layerGroup().addTo(map);
    const pts = [];
    if (state.start && state.start.lat) { pts.push([state.start.lat, state.start.lng]); window.L.marker(pts[0], { icon: pin('התחלה', 'mpin--end') }).addTo(layer); }
    const list = pending();
    const line = state.start && state.start.lat ? [[state.start.lat, state.start.lng]] : [];
    list.forEach((r, i) => {
      const c = coordsOf(r);
      if (!c) return;
      pts.push([c.lat, c.lng]); line.push([c.lat, c.lng]);
      if (fixing === r.id) return;
      if (manual) {
        const k = manualSel.indexOf(r.id);
        window.L.marker([c.lat, c.lng], { icon: pin(k >= 0 ? k + 1 : '•', k >= 0 ? 'mpin--ok' : 'mpin--later') })
          .on('click', () => { const j = manualSel.indexOf(r.id); if (j >= 0) manualSel.splice(j, 1); else manualSel.push(r.id); manualLast = r.id; h().render(); })
          .addTo(layer);
        return;
      }
      window.L.marker([c.lat, c.lng], { icon: pin(i + 1, r.status === 'לחזור אחר כך' ? 'mpin--later' : '') })
        .on('click', () => { const card = document.querySelector(`[data-stop="${r.id}"]`); if (card) card.scrollIntoView({ block: 'center', behavior: 'smooth' }); })
        .addTo(layer);
    });
    if (state.end && state.end.lat) { pts.push([state.end.lat, state.end.lng]); line.push([state.end.lat, state.end.lng]); window.L.marker([state.end.lat, state.end.lng], { icon: pin('סוף', 'mpin--end') }).addTo(layer); }
    if (manual) {
      line.length = 0;
      if (state.start && state.start.lat) line.push([state.start.lat, state.start.lng]);
      manualSel.forEach(id => { const r = deliveries().find(x => x.id === id), c = r && coordsOf(r); if (c) line.push([c.lat, c.lng]); });
    }
    const road = line.map(([lat, lng]) => ({ lat, lng }));
    if (fixing) {
      const r = deliveries().find(x => x.id === fixing);
      const c = r && coordsOf(r);
      const at = c ? [c.lat, c.lng] : (pts[0] || [32.33, 34.86]);
      fixMarker = window.L.marker(at, { draggable: true, icon: pin('◎', 'mpin--fix') }).addTo(map);
      map.setView(at, 18, { animate: false });
    } else if (manual && manualView) map.setView(manualView.c, manualView.z, { animate: false });
    else if (pts.length) map.fitBounds(pts, { padding: [30, 30], maxZoom: 16, animate: false });
    if (road.length > 1) drawRoad(road); // אחרי שהמפה ממוקמת, כדי שהחצים יחושבו נכון
  }

  // ---------- מסך המסלול ----------
  const BTN = 'btn btn--sm';
  function stopCard(r, i) {
    const b = buildingOf(r);
    const c = coordsOf(r);
    const waze = c ? `https://waze.com/ul?ll=${c.lat},${c.lng}&navigate=yes` : `https://waze.com/ul?q=${encodeURIComponent(r.address + ' ' + r.city)}&navigate=yes`;
    const later = r.status === 'לחזור אחר כך';
    const first = h().parsePhones(r.phone)[0]?.n;
    return `<div class="card mstop ${later ? 'mstop--later' : ''}" data-stop="${esc(r.id)}">
      <div class="mstop__head"><span class="mpin mpin--lg ${later ? 'mpin--later' : ''}">${i + 1}</span>
        <div class="mstop__main"><b>${esc(r.address)}${r.apt ? ' · דירה ' + esc(r.apt) : ''}</b><small>${esc(r.city)}${r.name ? ' · ' + esc(r.name) : ''}${later ? ' · לחזור אחר כך' : ''}</small></div>
        <div class="mstop__move"><button class="chip-btn" data-m="up" data-id="${esc(r.id)}" aria-label="למעלה">▲</button><button class="chip-btn" data-m="down" data-id="${esc(r.id)}" aria-label="למטה">▼</button><button class="chip-btn" data-m="moveto" data-id="${esc(r.id)}" aria-label="העבר למקום מספר">⇅ מקום</button></div></div>
      ${b && (b.code || b.notes || b.neighbors) ? `<div class="mnote">${b.code ? `<b>קוד כניסה: <span class="ltr">${esc(b.code)}</span></b>` : ''}${b.neighbors ? `<span>שכנים: ${esc(b.neighbors)}</span>` : ''}${b.notes ? `<span>${esc(b.notes)}</span>` : ''}</div>` : ''}
      ${r.notes ? `<div class="mnote mnote--soft">${esc(r.notes)}</div>` : ''}
      ${!c ? `<div class="mnote mnote--warn">המיקום עוד לא נמצא. לחצו "סדר מסלול" או "תקן מיקום".</div>` : ''}
      <div class="mact">
        ${first ? `<a class="action" href="tel:+${intl(first)}">${h().icon('phone')}חיוג<small class="ltr">${esc(fmtPhone(first))}</small></a>
        <a class="action action--wa" href="https://wa.me/${intl(first)}" target="_blank" rel="noopener">${h().icon('chat')}וואטסאפ</a>` : ''}
        <a class="action" href="${waze}" target="_blank" rel="noopener">${h().icon('map')}Waze</a>
      </div>
      ${h().needsPhoneList(r.phone) ? h().phoneListHtml(r.phone) : ''}
      <div class="btn-row mrow">
        <button class="btn btn--primary" data-m="done" data-id="${esc(r.id)}">${h().icon('check')}בוצע</button>
        <button class="btn btn--ghost" data-m="${later ? 'todo' : 'later'}" data-id="${esc(r.id)}">${later ? 'להחזיר ללביצוע' : 'לחזור אחר כך'}</button>
      </div>
      <div class="mtools"><button class="chip-btn" data-m="shot" data-id="${esc(r.id)}">צלם בניין</button><button class="chip-btn" data-m="fix" data-id="${esc(r.id)}">${h().icon('map')}תקן מיקום</button>
        <button class="chip-btn" data-m="bld" data-id="${esc(r.id)}">${h().icon('home')}קוד והערה לבניין</button>
        <a class="chip-btn" href="#/t/deliveries/${esc(r.id)}/edit">${h().icon('edit')}עריכה</a></div>
      <div class="mbld" data-bld="${esc(r.id)}" hidden>
        <div class="f"><label>קוד כניסה לבניין</label><input data-m-input="code" data-id="${esc(r.id)}" dir="ltr" value="${esc(b ? b.code : '')}" placeholder="למשל 1234#"></div>
        <div class="f"><label>הערה לבניין (תופיע תמיד)</label><textarea data-m-input="notes" data-id="${esc(r.id)}" rows="2" placeholder="למשל: אין אינטרקום, לדפוק בדלת">${esc(b ? b.notes : '')}</textarea></div>
        <div class="f"><label>שמות משפחה של שכנים בבניין</label><input data-m-input="neighbors" data-id="${esc(r.id)}" value="${esc(b ? b.neighbors || '' : '')}" placeholder="למשל: כהן, לוי, אברהם"></div>
      </div>
    </div>`;
  }

  function doneCard(r) {
    return `<div class="card mstop mstop--done"><div class="mstop__head"><span class="mpin mpin--lg mpin--ok">✓</span>
      <div class="mstop__main"><b>${esc(r.address)}${r.apt ? ' · דירה ' + esc(r.apt) : ''}</b><small>${esc(r.city)}${r.name ? ' · ' + esc(r.name) : ''}${r.day ? ' · ' + esc(String(r.day).slice(0, 10)) : ''}</small></div>
      <button class="chip-btn" data-m="todo" data-id="${esc(r.id)}">להחזיר</button></div></div>`;
  }

  function placeCard(kind, label) {
    const p = state[kind];
    return `<div class="f"><label>${label}</label>
      <div class="mplace"><input data-m-input="${kind}" value="${esc(p ? p.text : '')}" placeholder="כתובת, למשל הרצל 1 נתניה"><button class="chip-btn" data-m="gps-${kind}">${h().icon('map')}המיקום שלי</button></div>
      ${p && p.lat ? '<small class="muted">נקבע ✓</small>' : '<small class="muted">לא נקבע</small>'}</div>`;
  }

  window.LazyApp.view('route', () => {
    const all = deliveries();
    const todo = pending();
    const done = all.filter(isDone).sort((a, b) => String(b.updated_at || '').localeCompare(String(a.updated_at || '')));
    const doneToday = done.filter(r => String(r.day).slice(0, 10) === today()).length;
    setTimeout(() => { if (state.tab === 'todo') drawMap(); else if (map) { map.remove(); map = null; } }, 0);
    return `${h().top('המסלול של היום', `נותרו ${todo.length} · בוצעו היום ${doneToday}`)}
      <div class="mbar"><button class="chip-btn ${state.tab === 'todo' ? 'on' : ''}" data-m="tab" data-v="todo">לביצוע <em>${todo.length}</em></button>
        <button class="chip-btn ${state.tab === 'done' ? 'on' : ''}" data-m="tab" data-v="done">בוצעו <em>${done.length}</em></button></div>
      ${state.tab === 'done' ? (done.length ? done.map(doneCard).join('') : '<div class="empty"><b>עוד לא בוצע כלום</b>מה שתסמן "בוצע" יעבור לכאן.</div>') : `
      ${fixing ? `<div class="card mfix"><b>גוררים את הסיכה האדומה למקום הנכון</b><small>המיקום יישמר לבניין הזה לתמיד.</small>
        <div class="btn-row" style="margin:0"><button class="btn btn--primary" data-m="fix-save">שמירת מיקום</button><button class="btn btn--ghost" data-m="fix-cancel">ביטול</button></div></div>` : ''}
      ${manual ? `<div class="card mfix"><b>סידור ידני: לוחצים על הנקודות במפה לפי הסדר</b>${manualLast && deliveries().find(x => x.id === manualLast) ? (() => { const L = deliveries().find(x => x.id === manualLast), k = manualSel.indexOf(manualLast); return `<div class="mnote"><b>${k >= 0 ? k + 1 + '. ' : 'בוטל: '}${esc(L.address)}${L.apt ? ' · דירה ' + esc(L.apt) : ''}</b><span>${esc(L.city || '')}${L.name ? ' · ' + esc(L.name) : ''}</span></div>`; })() : ''}<small>נבחרו ${manualSel.length} מתוך ${todo.length}. לחיצה על נקודה שכבר נבחרה מבטלת אותה. מה שלא נבחר יישאר בסוף לפי הסדר הקיים.</small>
        <div class="btn-row" style="margin:0"><button class="btn btn--primary" data-m="man-done">סיום ושמירת הסדר</button><button class="btn btn--ghost" data-m="man-reset">איפוס</button><button class="btn btn--ghost" data-m="man-cancel">ביטול</button></div></div>` : ''}
      <div id="mmap" class="${manual ? 'mmap--big' : ''}"></div>
      <small class="muted" id="mroad"></small>
      <details class="card set"><summary><b>נקודת התחלה וסיום</b></summary>
        ${placeCard('start', 'התחלה')}${placeCard('end', 'סיום (אפשר להשאיר ריק)')}
      </details>
      ${manual ? '' : `<div class="btn-row mplan"><button class="btn btn--primary" data-m="plan" ${busy ? 'disabled' : ''}>${h().icon('map')}${busy || 'סדר אוטומטי'}</button><button class="btn btn--ghost" data-m="man-start">${h().icon('map')}סדר ידני במפה</button><a class="btn btn--ghost" href="#/x/photos">צילומי בניינים</a></div>`}
      ${!manual && todo.length ? '<div class="btn-row"><button class="btn btn--ghost" data-m="copy-route">העתק מסלול</button></div>' : ''}
      ${todo.length ? todo.map(stopCard).join('') + `<div class="btn-row"><button class="btn btn--ghost" data-m="endday">סיים יום (${todo.length} שנשארו יסומנו "לא נמסר")</button></div>` : `<div class="empty"><b>אין כתובות לביצוע</b>שלח לי צילום של הדפים, או הוסף ידנית בלשונית "קליטה".<div class="btn-row"><a class="btn btn--primary" href="#/x/import">קליטת כתובות</a></div></div>`}`}
      <div style="height:90px"></div>`;
  });

  // ---------- מסך הקליטה ----------
  function parseLines(text, defCity) {
    return text.split(/\r?\n/).map(l => l.trim()).filter(Boolean).map(line => {
      const p = line.split(/[|;\t]/).map(x => x.trim());
      const row = { address: p[0] || '', city: p[1] || defCity, name: p[2] || '', phone: p[3] || '', apt: (p[4] || '').replace(/^דירה\s*/, ''), notes: p[5] || '' };
      return row;
    });
  }
  const dupOf = r => deliveries().some(x => !isDone(x) && bKey(x.address, x.city) === bKey(r.address, r.city) && String(x.apt || '') === String(r.apt || '') && norm(x.name) === norm(r.name));

  window.LazyApp.view('import', () => {
    const d = importDraft;
    return `${h().top('קליטת כתובות', 'מדביקים את הרשימה, בודקים, ומאשרים')}
      ${!d ? `<section class="card set">
        <p class="muted">כל שורה היא מסירה אחת, והשדות מופרדים ב־ | לפי הסדר:<br><b>כתובת | עיר | שם | טלפון | דירה | הערה</b><br>רק הכתובת חובה. את הרשימה אני מכין לך מהצילומים.</p>
        <div class="f"><label for="m-city">עיר ברירת מחדל</label><input id="m-city" value="נתניה"></div>
        <div class="f"><label for="m-text">הרשימה</label><textarea id="m-text" rows="8" placeholder="הרצל 12 | נתניה | דנה לוי | 050-1234567 | 4"></textarea></div>
        <button class="btn btn--primary" data-m="parse">${h().icon('check')}בדיקת הרשימה</button></section>`
      : `<p class="muted" style="margin:12px 0">בדקו במיוחד את הטלפונים. מה שמסומן באדום נראה לא תקין.</p>
        ${d.map((r, i) => {
          const bad = r.phone && !phoneOk(r.phone);
          const dup = dupOf(r);
          return `<div class="card mimp ${bad ? 'bad' : ''}" data-imp="${i}">
            <label class="mrw"><input type="checkbox" data-imp-on ${dup ? '' : 'checked'}><b>${esc(r.address)}</b></label>
            <div class="mrw"><input data-imp-f="address" value="${esc(r.address)}" placeholder="כתובת"><input data-imp-f="apt" value="${esc(r.apt)}" placeholder="דירה" style="max-width:90px"></div>
            <div class="mrw"><input data-imp-f="city" value="${esc(r.city)}" placeholder="עיר"><input data-imp-f="name" value="${esc(r.name)}" placeholder="שם"></div>
            <div class="mrw"><input data-imp-f="phone" dir="ltr" inputmode="tel" value="${esc(r.phone)}" placeholder="טלפון"></div>
            ${bad ? '<small style="color:var(--c-red);font-weight:700">הטלפון לא נראה תקין, בדקו מול הדף.</small>' : ''}
            ${dup ? '<small style="color:var(--c-yellow);font-weight:700">כבר קיימת מסירה כזו, לכן היא לא מסומנת.</small>' : ''}
          </div>`;
        }).join('')}
        <div class="btn-row"><button class="btn btn--primary" data-m="import-ok">הוספה לרשימת היום</button><button class="btn btn--ghost" data-m="import-back">חזרה</button></div>`}
      <section class="card set" style="margin-top:14px">
        <div class="f"><label for="m-pay">סכום למסירה (₪)</label><input id="m-pay" data-m-input="pay" inputmode="decimal" dir="ltr" value="${state.pay || ''}" placeholder="למשל 25"></div>
        <p class="muted">כל מסירה שתסומן "בוצע" תקבל את הסכום הזה, והוא יופיע בהכנסה היומית והחודשית בדף הבית. אפשר לתקן סכום לכל מסירה בנפרד.</p>
        <button class="btn btn--ghost" data-m="pay-fill">${h().icon('check')}החלה על בוצעו שאין להן סכום</button></section>
      <div style="height:90px"></div>`;
  });

  // ---------- פעולות ----------
  async function setPlace(kind, text) {
    if (!text.trim()) { state[kind] = null; saveState(); return; }
    busy = 'מחפש כתובת...'; h().render();
    const g = await geocode(text + ', ישראל');
    busy = '';
    state[kind] = { text, ...(g || {}) };
    saveState(); h().render();
    h().toast(g ? 'נקבע' : 'לא מצאתי את הכתובת. נסו לכתוב אותה אחרת.');
  }

  async function plan() {
    if (!state.start || !state.start.lat) { h().toast('קודם קובעים נקודת התחלה (בחלון "נקודת התחלה וסיום")'); document.querySelector('details.set')?.setAttribute('open', ''); return; }
    const list = pending();
    let n = 0;
    for (const r of list) {
      if (coordsOf(r)) continue;
      n++;
      busy = `מחפש מיקום ${n}...`; h().render();
      const g = await geocodeAddr(r.address, r.city);
      if (g) await h().save('deliveries', { ...r, lat: g.lat, lng: g.lng });
    }
    const pts = pending().map(r => ({ r, c: coordsOf(r) })).filter(x => x.c).map(x => ({ id: x.r.id, ...x.c }));
    const end = state.end && state.end.lat ? state.end : null;
    let order, byRoad = false;
    if (pts.length) {
      busy = 'מחשב זמני נסיעה...'; h().render();
      try {
        const times = await roadTimes([state.start, ...pts, ...(end ? [end] : [])]);
        order = orderByTimes(times, pts, !!end); byRoad = true;
      } catch { /* אין חיבור לשירות: סדר לפי מרחק אווירי */ }
    }
    if (!order) order = planOrder(state.start, pts, end);
    busy = '';
    state.order = order;
    saveState(); h().render();
    const missing = pending().length - pts.length;
    const how = byRoad || !pts.length ? 'המסלול סודר לפי זמן נסיעה' : 'סודר לפי מרחק ישר בלבד, שירות הכבישים לא ענה';
    h().toast(missing ? `${how}. ${missing} כתובות בלי מיקום.` : how);
  }

  // רשימת הכתובות לפי הסדר, בלי שמות ובלי טלפונים
  async function copyRoute() {
    const text = pending().map((r, i) => `${i + 1}. ${r.address}${r.apt ? ' דירה ' + r.apt : ''}, ${r.city || ''}`).join('\n');
    let ok = false;
    try { await navigator.clipboard.writeText(text); ok = true; } catch {
      const t = document.createElement('textarea');
      t.value = text; document.body.append(t); t.select();
      ok = document.execCommand('copy'); t.remove();
    }
    h().toast(ok ? 'המסלול הועתק. אפשר להדביק.' : 'לא הצלחתי להעתיק');
  }

  async function setStatus(id, status) {
    const r = deliveries().find(x => x.id === id);
    if (!r) return;
    const prev = r.status, prevDay = r.day;
    const price = status === 'בוצע' && (r.price === '' || r.price == null) && state.pay ? state.pay : r.price;
    await h().save('deliveries', { ...r, status, price, day: status === 'בוצע' ? today() : r.day });
    h().render();
    h().toast(status === 'בוצע' ? 'סומן כבוצע' : status === 'לביצוע' ? 'הוחזר ללביצוע' : 'יחזור אחר כך', async () => { await h().save('deliveries', { ...r, status: prev, day: prevDay }); h().render(); });
  }

  async function endDay() {
    const left = pending();
    if (!left.length) return;
    if (!confirm(`לסיים את היום? ${left.length} כתובות שלא נמסרו יסומנו "לא נמסר" ויורדו מהרשימה. אפשר לבטל מיד אחרי.`)) return;
    const prev = left.map(r => ({ ...r }));
    for (const r of left) await h().save('deliveries', { ...r, status: 'לא נמסר' });
    state.order = []; saveState(); h().render();
    h().toast(`היום הסתיים. ${left.length} סומנו "לא נמסר"`, async () => { for (const r of prev) await h().save('deliveries', r); h().render(); });
  }

  async function ensureBuilding(r) {
    let b = buildingOf(r);
    if (!b) b = await h().save('buildings', { address: r.address, city: r.city });
    return b;
  }

  async function saveFix() {
    const r = deliveries().find(x => x.id === fixing);
    if (!r || !fixMarker) return;
    const { lat, lng } = fixMarker.getLatLng();
    const b = await ensureBuilding(r);
    await h().save('buildings', { ...b, lat, lng });
    for (const x of deliveries().filter(x => bKey(x.address, x.city) === bKey(r.address, r.city))) await h().save('deliveries', { ...x, lat, lng });
    fixing = null; fixMarker = null; h().render(); h().toast('המיקום נשמר לבניין הזה');
  }

  function move(id, dir) {
    const ids = pending().map(r => r.id);
    const i = ids.indexOf(id), j = i + dir;
    if (i < 0 || j < 0 || j >= ids.length) return;
    [ids[i], ids[j]] = [ids[j], ids[i]];
    state.order = ids; saveState(); h().render();
  }

  function moveTo(id) {
    const ids = pending().map(r => r.id);
    const i = ids.indexOf(id);
    if (i < 0) return;
    const v = prompt('להעביר למקום מספר? (1 עד ' + ids.length + ')', String(i + 1));
    if (v === null) return;
    const n = parseInt(String(v).replace(/[^0-9]/g, ''), 10);
    if (!n || n < 1 || n > ids.length) { h().toast('מספר לא תקין'); return; }
    ids.splice(i, 1); ids.splice(n - 1, 0, id);
    state.order = ids; saveState(); h().render();
    setTimeout(() => document.querySelector(`[data-stop="${id}"]`)?.scrollIntoView({ block: 'center' }), 50);
  }

  async function importOk() {
    const rows = [...document.querySelectorAll('[data-imp]')].filter(c => c.querySelector('[data-imp-on]').checked).map(c => {
      const g = k => (c.querySelector(`[data-imp-f="${k}"]`)?.value || '').trim();
      return { address: g('address'), city: g('city'), name: g('name'), phone: g('phone'), apt: g('apt') };
    }).filter(r => r.address);
    const orig = importDraft;
    let n = 0;
    for (let i = 0; i < rows.length; i++) {
      const r = rows[i];
      const o = orig.find(x => norm(x.address) === norm(r.address)) || {};
      await h().save('deliveries', { ...r, notes: o.notes || '', status: 'לביצוע', day: today() });
      n++;
    }
    importDraft = null;
    location.hash = '#/x/route';
    h().render();
    setTimeout(() => h().toast(`נוספו ${n} מסירות`), 50);
  }

  document.addEventListener('click', async e => {
    const el = e.target.closest('[data-m]');
    if (!el) return;
    const a = el.dataset.m, id = el.dataset.id;
    try {
      if (a === 'tab') { state.tab = el.dataset.v; saveState(); h().render(); }
      else if (a === 'copy-route') await copyRoute();
      else if (a === 'plan') await plan();
      else if (a === 'man-start') { manual = true; manualSel = []; manualView = null; manualLast = null; h().render(); document.getElementById('mmap')?.scrollIntoView({ block: 'start' }); }
      else if (a === 'man-reset') { manualSel = []; h().render(); }
      else if (a === 'man-cancel') { manual = false; manualSel = []; manualView = null; h().render(); }
      else if (a === 'man-done') {
        if (manualSel.length) { const sel = manualSel.filter(i => pending().some(r => r.id === i)); state.order = [...sel, ...pending().map(r => r.id).filter(i => !sel.includes(i))]; saveState(); }
        manual = false; manualSel = []; manualView = null; h().render(); h().toast('הסדר נשמר');
      }
      else if (a === 'endday') await endDay();
      else if (a === 'done') await setStatus(id, 'בוצע');
      else if (a === 'later') await setStatus(id, 'לחזור אחר כך');
      else if (a === 'todo') await setStatus(id, 'לביצוע');
      else if (a === 'up') move(id, -1);
      else if (a === 'down') move(id, 1);
      else if (a === 'moveto') moveTo(id);
      else if (a === 'fix') { fixing = id; h().render(); document.getElementById('mmap')?.scrollIntoView({ block: 'center' }); }
      else if (a === 'fix-cancel') { fixing = null; fixMarker = null; h().render(); }
      else if (a === 'fix-save') await saveFix();
      else if (a === 'bld') { const box = document.querySelector(`[data-bld="${id}"]`); if (box) box.hidden = !box.hidden; }
      else if (a === 'gps-start' || a === 'gps-end') {
        const kind = a.slice(4);
        navigator.geolocation.getCurrentPosition(pos => { state[kind] = { text: 'המיקום שלי', lat: pos.coords.latitude, lng: pos.coords.longitude }; saveState(); h().render(); h().toast('נקבע לפי המיקום שלך'); }, () => h().toast('לא הצלחתי לקבל מיקום. בדקו שהמיקום מופעל.'));
      }
      else if (a === 'parse') {
        const text = document.getElementById('m-text').value;
        const city = document.getElementById('m-city').value.trim() || 'נתניה';
        const rows = parseLines(text, city);
        if (!rows.length) { h().toast('הרשימה ריקה'); return; }
        importDraft = rows; h().render();
      }
      else if (a === 'import-back') { importDraft = null; h().render(); }
      else if (a === 'import-ok') await importOk();
      else if (a === 'pay-fill') {
        if (!state.pay) { h().toast('קודם כותבים סכום למסירה'); return; }
        const rows = deliveries().filter(r => isDone(r) && (r.price === '' || r.price == null));
        if (!rows.length) { h().toast('אין מסירות שבוצעו בלי סכום'); return; }
        const prev = rows.map(r => ({ ...r }));
        for (const r of rows) await h().save('deliveries', { ...r, price: state.pay });
        h().render();
        h().toast(`הסכום נוסף ל-${rows.length} מסירות`, async () => { for (const r of prev) await h().save('deliveries', r); h().render(); });
      }
    } catch (err) { h().toast(err.message || 'משהו השתבש'); }
  });

  document.addEventListener('change', async e => {
    const el = e.target.closest('[data-m-input]');
    if (!el) return;
    const k = el.dataset.mInput;
    try {
      if (k === 'start' || k === 'end') await setPlace(k, el.value);
      else if (k === 'pay') {
        const n = Number(String(el.value).replace(/[^\d.]/g, ''));
        state.pay = n > 0 ? n : 0; saveState(); el.value = state.pay || '';
        h().toast(state.pay ? `הסכום למסירה: ${state.pay} ₪` : 'הסכום נמחק');
      }
      else if (k === 'code' || k === 'notes' || k === 'neighbors') {
        const r = deliveries().find(x => x.id === el.dataset.id);
        if (!r) return;
        const b = await ensureBuilding(r);
        await h().save('buildings', { ...b, [k]: el.value.trim() });
        h().toast('נשמר לבניין');
      }
    } catch (err) { h().toast(err.message || 'השמירה נכשלה'); }
  });
})();
