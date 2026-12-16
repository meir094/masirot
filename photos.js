// צילומי בניינים: נשמרים רק בטלפון (לא בענן), מיוצאים ל-PDF או ZIP, ונמחקים אוטומטית לפי הגדרה.
(function () {
  const h = () => window.LazyApp.helpers;
  const esc = s => h().esc(s);
  const TTL_KEY = 'masirot:photoTtlDays';
  const DEL_KEY = 'masirot:photoDelAfterExport';
  const DAY = 86400000;
  let list = null, busy = '';
  const urls = [];

  // ---------- מסד נתונים בטלפון ----------
  const db = () => new Promise((res, rej) => {
    const q = indexedDB.open('masirot-photos', 1);
    q.onupgradeneeded = () => q.result.createObjectStore('p', { keyPath: 'id' });
    q.onsuccess = () => res(q.result);
    q.onerror = () => rej(q.error);
  });
  const tx = async (mode, fn) => {
    const d = await db();
    return new Promise((res, rej) => {
      const t = d.transaction('p', mode), s = t.objectStore('p');
      const r = fn(s);
      t.oncomplete = () => res(r && r.result);
      t.onerror = () => rej(t.error);
    });
  };
  const putP = p => tx('readwrite', s => s.put(p));
  const delP = id => tx('readwrite', s => s.delete(id));
  const allP = () => tx('readonly', s => s.getAll()).then(a => (a || []).sort((x, y) => x.ts - y.ts));
  const ttl = () => Number(localStorage.getItem(TTL_KEY) || 0);

  async function load() {
    let a = await allP();
    const days = ttl();
    if (days > 0) {
      const old = a.filter(p => Date.now() - p.ts > days * DAY);
      for (const p of old) await delP(p.id);
      a = a.filter(p => !old.includes(p));
    }
    urls.splice(0).forEach(u => URL.revokeObjectURL(u));
    list = a;
  }
  // מחיקה אוטומטית גם בלי לפתוח את המסך
  setTimeout(() => { if (ttl() > 0) load().catch(() => {}); }, 3000);

  // ---------- צילום והקטנה ----------
  function shrink(file, max, q) {
    return new Promise((res, rej) => {
      const img = new Image(), u = URL.createObjectURL(file);
      img.onload = () => {
        const k = Math.min(1, max / Math.max(img.width, img.height));
        const c = document.createElement('canvas');
        c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
        URL.revokeObjectURL(u);
        c.toBlob(b => b ? res(b) : rej(new Error('נכשל')), 'image/jpeg', q);
      };
      img.onerror = () => rej(new Error('התמונה לא נפתחה'));
      img.src = u;
    });
  }

  function capture(id) {
    const r = (h().rows.deliveries || []).find(x => x.id === id);
    if (!r) return;
    const inp = document.createElement('input');
    inp.type = 'file'; inp.accept = 'image/*'; inp.setAttribute('capture', 'environment');
    inp.onchange = async () => {
      const f = inp.files && inp.files[0];
      if (!f) return;
      try {
        const blob = await shrink(f, 1000, 0.55);
        await putP({ id, blob, ts: Date.now(), name: r.name || '', address: r.address || '', apt: r.apt || '', city: r.city || '', caseNo: r.caseNo || '', notes: r.notes || '' });
        list = null;
        h().toast('התמונה נשמרה בטלפון בלבד');
        const b = document.querySelector(`[data-m="shot"][data-id="${id}"]`);
        if (b) b.textContent = 'צולם ✓ (לצלם שוב)';
      } catch (e) { h().toast(e.message || 'השמירה נכשלה'); }
    };
    inp.click();
  }

  // ---------- יצירת קבצים ----------
  const u8 = s => new TextEncoder().encode(s);
  const cat = parts => { const n = parts.reduce((a, p) => a + p.length, 0), o = new Uint8Array(n); let i = 0; for (const p of parts) { o.set(p, i); i += p.length; } return o; };
  const bytes = async b => new Uint8Array(await b.arrayBuffer());
  const loadImg = blob => new Promise((res, rej) => { const i = new Image(); const u = URL.createObjectURL(blob); i.onload = () => { res(i); }; i.onerror = rej; i.src = u; });

  function wrap(ctx, text, maxW) {
    const words = String(text).split(/\s+/), lines = []; let cur = '';
    for (const w of words) { const t = cur ? cur + ' ' + w : w; if (ctx.measureText(t).width > maxW && cur) { lines.push(cur); cur = w; } else cur = t; }
    if (cur) lines.push(cur);
    return lines;
  }

  async function pageJpeg(p) {
    const W = 1240, H = 1754, c = document.createElement('canvas');
    c.width = W; c.height = H;
    const x = c.getContext('2d');
    x.fillStyle = '#fff'; x.fillRect(0, 0, W, H);
    x.fillStyle = '#111'; x.direction = 'rtl'; x.textAlign = 'right';
    let y = 100;
    const line = (t, size, bold) => { x.font = `${bold ? 'bold ' : ''}${size}px Arial, sans-serif`; for (const l of wrap(x, t, W - 160)) { x.fillText(l, W - 80, y); y += size * 1.35; } };
    line(`${p.name || 'ללא שם'}`, 64, true);
    line(`${p.address}${p.apt ? ' · דירה ' + p.apt : ''}${p.city ? ' · ' + p.city : ''}`, 46, true);
    if (p.caseNo) line(`מספר תיק: ${p.caseNo}`, 42, false);
    if (p.notes) line(`הערות: ${p.notes}`, 36, false);
    line(`צולם: ${new Date(p.ts).toLocaleString('he-IL')}`, 30, false);
    y += 20;
    const img = await loadImg(p.blob);
    const maxW = W - 160, maxH = H - y - 80, k = Math.min(maxW / img.width, maxH / img.height, 1.6);
    const w = img.width * k, hh = img.height * k;
    x.drawImage(img, (W - w) / 2, y, w, hh);
    return new Promise(r => c.toBlob(b => r(b), 'image/jpeg', 0.6));
  }

  async function buildPdf(items) {
    const objs = []; // כל איבר: מערך חלקים
    const add = parts => { objs.push(parts); return objs.length; };
    const catalog = add([]), pages = add([]);
    const kids = [];
    for (const p of items) {
      const jb = await pageJpeg(p), jpg = await bytes(jb);
      const img = add([u8(`<< /Type /XObject /Subtype /Image /Width 1240 /Height 1754 /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpg.length} >>\nstream\n`), jpg, u8('\nendstream')]);
      const content = '0 0 0 0 re\nq 595 0 0 842 0 0 cm /Im0 Do Q';
      const cs = add([u8(`<< /Length ${content.length} >>\nstream\n${content}\nendstream`)]);
      kids.push(add([u8(`<< /Type /Page /Parent ${pages} 0 R /MediaBox [0 0 595 842] /Resources << /XObject << /Im0 ${img} 0 R >> >> /Contents ${cs} 0 R >>`)]));
    }
    objs[catalog - 1] = [u8(`<< /Type /Catalog /Pages ${pages} 0 R >>`)];
    objs[pages - 1] = [u8(`<< /Type /Pages /Kids [${kids.map(k => k + ' 0 R').join(' ')}] /Count ${kids.length} >>`)];
    const out = [u8('%PDF-1.4\n')]; let off = out[0].length; const offs = [];
    objs.forEach((parts, i) => {
      const head = u8(`${i + 1} 0 obj\n`), tail = u8('\nendobj\n');
      offs.push(off);
      const body = cat([head, ...parts, tail]); out.push(body); off += body.length;
    });
    let xref = `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n` + offs.map(o => String(o).padStart(10, '0') + ' 00000 n \n').join('');
    xref += `trailer\n<< /Size ${objs.length + 1} /Root ${catalog} 0 R >>\nstartxref\n${off}\n%%EOF`;
    out.push(u8(xref));
    return new Blob([cat(out)], { type: 'application/pdf' });
  }

  const crcT = (() => { const t = []; for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
  const crc = d => { let c = 0xFFFFFFFF; for (let i = 0; i < d.length; i++) c = crcT[(c ^ d[i]) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; };
  function buildZip(files) {
    const w32 = n => new Uint8Array([n & 255, (n >>> 8) & 255, (n >>> 16) & 255, (n >>> 24) & 255]);
    const w16 = n => new Uint8Array([n & 255, (n >>> 8) & 255]);
    const local = [], central = []; let off = 0;
    for (const f of files) {
      const nm = u8(f.name), c = crc(f.data);
      const lh = cat([w32(0x04034b50), w16(20), w16(0x0800), w16(0), w16(0), w16(0x21), w32(c), w32(f.data.length), w32(f.data.length), w16(nm.length), w16(0), nm]);
      local.push(lh, f.data);
      central.push(cat([w32(0x02014b50), w16(20), w16(20), w16(0x0800), w16(0), w16(0), w16(0x21), w32(c), w32(f.data.length), w32(f.data.length), w16(nm.length), w16(0), w16(0), w16(0), w16(0), w32(0), w32(off), nm]));
      off += lh.length + f.data.length;
    }
    const cd = cat(central);
    const end = cat([w32(0x06054b50), w16(0), w16(0), w16(files.length), w16(files.length), w32(cd.length), w32(off), w16(0)]);
    return new Blob([cat([...local, cd, end])], { type: 'application/zip' });
  }

  async function deliver(blob, name) {
    const f = new File([blob], name, { type: blob.type });
    try { if (navigator.canShare && navigator.canShare({ files: [f] })) { await navigator.share({ files: [f], title: name }); return; } } catch (e) { if (e && e.name === 'AbortError') return; }
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.append(a); a.click(); a.remove();
  }

  const stamp = () => new Date().toISOString().slice(0, 10);
  const safe = s => String(s || '').replace(/[\\/:*?"<>|]/g, '').trim();

  async function exportAs(kind) {
    if (!list || !list.length) { h().toast('אין תמונות לייצוא'); return; }
    busy = 'מכין קובץ...'; h().render();
    try {
      if (kind === 'pdf') await deliver(await buildPdf(list), `צילומי-בניינים-${stamp()}.pdf`);
      else {
        const files = [];
        for (let i = 0; i < list.length; i++) {
          const p = list[i], base = `${String(i + 1).padStart(2, '0')}-${safe(p.address)}${p.apt ? '-' + safe(p.apt) : ''}`;
          files.push({ name: base + '.jpg', data: await bytes(p.blob) });
        }
        const txt = list.map((p, i) => `${i + 1}. ${p.name || 'ללא שם'} | ${p.address}${p.apt ? ' דירה ' + p.apt : ''} ${p.city} | תיק: ${p.caseNo || '-'} | הערות: ${p.notes || '-'}`).join('\r\n');
        files.push({ name: 'פרטים.txt', data: u8('﻿' + txt) });
        await deliver(buildZip(files), `צילומי-בניינים-${stamp()}.zip`);
      }
      if (localStorage.getItem(DEL_KEY) === '1') { for (const p of list) await delP(p.id); h().toast('הקובץ נוצר והתמונות נמחקו מהטלפון'); }
    } catch (e) { h().toast('הייצוא נכשל: ' + (e.message || '')); }
    busy = ''; list = null; h().render();
  }

  // ---------- מסך ----------
  window.LazyApp.view('photos', () => {
    if (list === null) { load().then(() => h().render()).catch(() => { list = []; h().render(); }); return `${h().top('צילומי בניינים', 'טוען...')}`; }
    const days = ttl(), del = localStorage.getItem(DEL_KEY) === '1';
    const cards = list.map((p, i) => {
      const u = URL.createObjectURL(p.blob); urls.push(u);
      return `<div class="card mstop"><div class="mstop__head"><img src="${u}" alt="" style="width:84px;height:84px;object-fit:cover;border-radius:12px;flex:none">
        <div class="mstop__main"><b>${esc(p.address)}${p.apt ? ' · דירה ' + esc(p.apt) : ''}</b><small>${esc(p.name || '')}${p.caseNo ? ' · תיק ' + esc(p.caseNo) : ''}</small><small>${new Date(p.ts).toLocaleDateString('he-IL')}</small></div>
        <button class="chip-btn" data-ph="del" data-id="${esc(p.id)}">מחיקה</button></div></div>`;
    }).join('');
    return `${h().top('צילומי בניינים', `${list.length} תמונות, שמורות בטלפון בלבד`)}
      <div class="btn-row"><button class="btn btn--primary" data-ph="pdf" ${busy ? 'disabled' : ''}>${busy || 'ייצוא PDF'}</button><button class="btn btn--ghost" data-ph="zip" ${busy ? 'disabled' : ''}>ייצוא ZIP</button></div>
      <section class="card set" style="margin-top:12px;display:grid;gap:12px">
        <div class="f"><label for="ph-ttl">מחיקה אוטומטית של תמונות ישנות</label>
          <select id="ph-ttl" data-ph-set="ttl"><option value="0" ${days === 0 ? 'selected' : ''}>לא למחוק אוטומטית</option><option value="30" ${days === 30 ? 'selected' : ''}>אחרי חודש</option><option value="60" ${days === 60 ? 'selected' : ''}>אחרי חודשיים</option></select></div>
        <label class="mrw"><input type="checkbox" data-ph-set="del" ${del ? 'checked' : ''}><span>למחוק את התמונות מהטלפון מיד אחרי ייצוא</span></label>
        <small class="muted">התמונות לא עולות לענן. הן נשמרות רק בטלפון הזה, בגודל קטן.</small>
        ${list.length ? '<button class="btn btn--ghost" data-ph="delall">מחיקת כל התמונות עכשיו</button>' : ''}</section>
      ${list.length ? cards : '<div class="empty"><b>אין תמונות</b>במסלול, בכרטיס של כל מסירה, יש כפתור "צלם בניין".</div>'}
      <div style="height:90px"></div>`;
  });

  document.addEventListener('click', async e => {
    const s = e.target.closest('[data-m="shot"]');
    if (s) { capture(s.dataset.id); return; }
    const el = e.target.closest('[data-ph]');
    if (!el) return;
    const a = el.dataset.ph;
    try {
      if (a === 'pdf' || a === 'zip') await exportAs(a);
      else if (a === 'del') { await delP(el.dataset.id); list = null; h().render(); }
      else if (a === 'delall') { if (confirm('למחוק את כל התמונות מהטלפון? אי אפשר לבטל.')) { for (const p of list || []) await delP(p.id); list = null; h().render(); } }
    } catch (err) { h().toast(err.message || 'הפעולה נכשלה'); }
  });
  document.addEventListener('change', e => {
    const el = e.target.closest('[data-ph-set]');
    if (!el) return;
    if (el.dataset.phSet === 'ttl') { localStorage.setItem(TTL_KEY, el.value); list = null; h().render(); h().toast('נשמר'); }
    else localStorage.setItem(DEL_KEY, el.checked ? '1' : '0');
  });
})();
