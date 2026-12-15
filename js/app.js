/* SI-PERAK AI PRO v2.0.0 — dirakit dari src/ oleh alat/bangun.js */
'use strict';
/* =====================================================================
   SI-PERAK AI PRO — Frontend statis (GitHub Pages / PWA) + REST API Google Apps Script
   Bagian 1: utilitas, state + cache lokal, lapisan API (fetch + batch + SWR), kit UI, shell, login, boot
   ===================================================================== */

/* ============================ 1. UTILITAS ============================ */
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => Array.from(el.querySelectorAll(s));
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
/** Ikon SVG inline dari sprite lokal (js/ikon.js) — tanpa CDN, tanpa langkah render tambahan. */
const ic = (n, cls = '') => `<svg class="lucide lucide-${n}${cls ? ' ' + cls : ''}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${(window.IKON || {})[n] || (window.IKON || {}).circle || ''}</svg>`;
function ikon() { }   // kompatibilitas: ikon sudah berupa SVG saat dirender
const debounce = (fn, ms) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; };
const num = (v, d = 0) => { const n = Number(v); return v !== '' && v != null && isFinite(n) ? n : d; };
const BULAN_ID = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
function tglPanjang(d = new Date()) { return d.toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }); }
function tglPendek(iso) { if (!iso) return '-'; const d = new Date(iso); return isNaN(d) ? '-' : d.getDate() + ' ' + BULAN_ID[d.getMonth()].slice(0, 3) + ' ' + d.getFullYear(); }
function jam(iso) { const d = iso ? new Date(iso) : new Date(); return isNaN(d) ? '' : d.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }).replace('.', ':'); }
function relatif(iso) {
  if (!iso) return '-'; const s = (Date.now() - new Date(iso).getTime()) / 1000;
  if (s < 60) return 'baru saja'; if (s < 3600) return Math.floor(s / 60) + ' menit lalu'; if (s < 86400) return Math.floor(s / 3600) + ' jam lalu';
  if (s < 172800) return 'Kemarin'; if (s < 604800) return Math.floor(s / 86400) + ' hari lalu'; return tglPendek(iso);
}
function salam() { const h = new Date().getHours(); return h < 11 ? 'Selamat pagi' : h < 15 ? 'Selamat siang' : h < 18 ? 'Selamat sore' : 'Selamat malam'; }
function inisial(n) { return String(n || '?').replace(/^(hj?\.|dr\.|drs\.|ir\.)\s*/i, '').split(/[\s,]+/).filter(w => w && /^[A-Za-z]/.test(w)).slice(0, 2).map(w => w[0].toUpperCase()).join('') || '?'; }
function warnaAvatar(s) { let h = 0; for (const c of String(s)) h = (h * 31 + c.charCodeAt(0)) >>> 0; return 'c' + (h % 4 + 1); }
function getPath(o, p) { return p.split('.').reduce((a, k) => (a == null ? a : a[k]), o); }
function setPath(o, p, v) { const ks = p.split('.'); let a = o; for (let i = 0; i < ks.length - 1; i++) { const k = ks[i]; if (a[k] == null) a[k] = /^\d+$/.test(ks[i + 1]) ? [] : {}; a = a[k]; } a[ks[ks.length - 1]] = v; }
const css = v => getComputedStyle(document.documentElement).getPropertyValue(v).trim();
const clone = o => JSON.parse(JSON.stringify(o));

/* ===================== 2. STATE + CACHE LOKAL (localStorage) ===================== */
const LS = {
  get(k, d = null) { try { const v = localStorage.getItem('siperak_' + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem('siperak_' + k, JSON.stringify(v)); } catch (e) { } },
  del(k) { try { localStorage.removeItem('siperak_' + k); } catch (e) { } }
};
const S = {
  token: null, me: null, d: null,          // d = data boot (sekolah, mapel, kalender, cp, arsip, pengguna, ai, konstanta)
  page: 'beranda', params: {}, hist: [],
  paket: {},                                 // cache detail paket (isi dokumen) per id
  charts: {}, zoom: null, gen: LS.get('gen', {}), filter: LS.get('filter', {})
};
const JENIS = ['CPTP', 'ATP', 'PROTA', 'PROMES', 'KKTP', 'RPM'];
const LABEL = { CPTP: 'Analisis CP–TP', ATP: 'ATP', PROTA: 'Prota', PROMES: 'Promes', KKTP: 'KKTP', RPM: 'RPM' };
const LABEL_PANJANG = { CPTP: 'Analisis CP–TP', ATP: 'Alur Tujuan Pembelajaran (ATP)', PROTA: 'Program Tahunan (Prota)', PROMES: 'Program Semester (Promes)', KKTP: 'Kriteria Ketercapaian Tujuan Pembelajaran (KKTP)', RPM: 'Rencana Pembelajaran Mendalam (RPM)' };
const SUB_JENIS = { CPTP: 'Capaian & Tujuan Pembelajaran', ATP: 'Alur Tujuan Pembelajaran', PROTA: 'Program Tahunan', PROMES: 'Program Semester', KKTP: 'Kriteria Ketercapaian TP', RPM: 'Rencana Pembelajaran Mendalam' };
const ORIENTASI = { CPTP: 'landscape', ATP: 'landscape', PROTA: 'landscape', PROMES: 'landscape', KKTP: 'portrait', RPM: 'portrait' };
const SELESAI = ['Draf', 'Final', 'Disetujui'];
const DIMENSI = ['Keimanan dan Ketakwaan', 'Kewargaan', 'Penalaran Kritis', 'Kreativitas', 'Kolaborasi', 'Kemandirian', 'Kesehatan', 'Komunikasi'];
const FASE_KELAS = { A: ['1', '2'], B: ['3', '4'], C: ['5', '6'] };
const BULAN_SEM = { 1: ['Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'], 2: ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni'] };
const faseDariKelas = k => Object.keys(FASE_KELAS).find(f => FASE_KELAS[f].includes(String(k))) || '';
const isAdmin = () => S.me && S.me.peran === 'Admin', isKepsek = () => S.me && S.me.peran === 'Kepala Sekolah', isGuru = () => S.me && S.me.peran === 'Guru';
const bisaGenerate = () => isAdmin() || isGuru();
function simpanCache() { if (S.me && S.d) LS.set('cache_' + S.me.email, { d: S.d, t: Date.now() }); }
function mapelInfo(nama) { return (S.d.mapel || []).find(m => m.nama === nama) || { nama, singkatan: nama, kode: String(nama).slice(0, 3).toUpperCase() }; }
const singkat = n => mapelInfo(n).singkatan || n;
function namaUser(email) { const u = (S.d.pengguna || []).find(x => x.email === email); return u ? u.nama : email; }
function nipUser(email) { const u = (S.d.pengguna || []).find(x => x.email === email); return u ? u.nip : ''; }
function mingguEfektif(sem, ta) { ta = ta || S.d.sekolah.tahun_ajaran; return (S.d.kalender || []).filter(k => k.tahun_ajaran === ta && String(k.semester) === String(sem) && k.status === 'Efektif').length; }
function statusTampil(p) { return p.status === 'Draf' && p.catatan ? 'Dikembalikan' : p.status; }
function jumlahSelesai(p) { return JENIS.filter(j => p.dok[j] && SELESAI.includes(p.dok[j].status)).length; }
function chipStatus(s) { const lbl = { Final: 'Final', Proses: 'Proses', Antre: 'Antre', Gagal: 'Gagal', Draf: 'Draf', Disetujui: 'Disetujui', Dikembalikan: 'Dikembalikan', Menunggu: 'Menunggu Persetujuan' }[s] || s; return `<span class="chip s-${esc(s)}">${esc(lbl)}</span>`; }

/* ============================ 3. LAPISAN API (REST) ============================
 * fetch POST text/plain (tanpa preflight CORS) → { action, token, payload } → JSON.
 * - Aksi BACA pada tik yang sama digabung jadi 1 permintaan 'batch' (maks. 10) + dedupe.
 * - BACA & SERVER_BUSY diulang otomatis; TULIS tidak pernah diulang saat jaringan putus.
 * - Setiap TULIS membawa _sesudah:[['boot.data']] → data terbaru ikut dalam 1 perjalanan.
 * - tokenBaru dari server menggantikan token lama secara diam-diam (sesi bergeser). */
const CFG = window.SIPERAK_CONFIG || {};
const AKSI_BACA = new Set(['auth.config', 'auth.boot', 'boot.data', 'paket.detail', 'ai.list', 'ai.katalog']);
const AKSI_LAMA = new Set(['paket.tahap', 'dok.perbaiki', 'cp.generate', 'cp.impor', 'ai.uji', 'ai.model', 'ekspor.dokumen', 'migrasi.pindai', 'migrasi.jalankan']);
const TANPA_SESUDAH = new Set(['dok.simpan', 'dok.perbaiki', 'paket.tahap', 'ekspor.dokumen', 'cp.generate', 'migrasi.pindai', 'ai.uji', 'ai.model']);
const jeda = ms => new Promise(r => setTimeout(r, ms));
let _net = 0;
function net(on) {
  const b = $('#netbar'); if (!b) return; _net = Math.max(0, _net + (on ? 1 : -1));
  if (on && _net === 1) { b.className = 'netbar'; void b.offsetWidth; b.className = 'netbar on'; }
  if (!_net) b.className = 'netbar done';
}
async function kirim(req, op = {}, coba = 0) {
  if (!CFG.GAS_API_URL || /GANTI|XXXX/.test(CFG.GAS_API_URL)) return { success: false, code: 'CONFIG', message: 'URL backend belum diisi. Buka js/config.js lalu isi GAS_API_URL dengan URL /exec Apps Script.' };
  const ctrl = window.AbortController ? new AbortController() : null;
  const batas = setTimeout(() => ctrl && ctrl.abort(), op.batasMs || (AKSI_LAMA.has(req.action) ? 330000 : 45000));
  const bolehUlang = AKSI_BACA.has(req.action) || req.action === 'batch';
  try {
    const res = await fetch(CFG.GAS_API_URL, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(req), redirect: 'follow', signal: ctrl ? ctrl.signal : undefined });
    clearTimeout(batas);
    if (!res.ok) throw new Error('HTTP ' + res.status);
    const teks = await res.text(); let j;
    try { j = JSON.parse(teks); } catch (e) { const g = new Error('Respons server bukan JSON. Periksa URL /exec di js/config.js dan akses deployment "Anyone" (Siapa saja).'); g.bukanJson = true; throw g; }
    if (!j.success && j.error && j.error.code === 'SERVER_BUSY' && coba < 2) { await jeda(700 * (coba + 1)); return kirim(req, op, coba + 1); }
    return j;
  } catch (e) {
    clearTimeout(batas);
    if (bolehUlang && coba < 2 && !e.bukanJson && navigator.onLine !== false) { await jeda(600 * (coba + 1)); return kirim(req, op, coba + 1); }
    return { success: false, code: 'JARINGAN', message: e.bukanJson ? e.message : e.name === 'AbortError' ? 'Server tidak merespons (batas waktu). Coba lagi.' : navigator.onLine === false ? 'Anda sedang offline. Periksa koneksi internet.' : 'Tidak dapat terhubung ke server. Coba lagi sebentar.' };
  }
}
/** Terapkan efek samping respons: token bergeser, sesi berakhir, data boot segar. */
function terima(r, aksi) {
  if (!r) return r;
  if (r.tokenBaru && S.token) { S.token = r.tokenBaru; if (S.me) LS.set('sesi', { token: S.token, me: S.me }); }
  if (!r.success && r.code === 'AUTH' && S.token && !String(aksi).startsWith('auth.')) { UI.toast(r.message, 'warn'); keluarLokal(); }
  return r;
}
function terapkanBoot(d) {
  if (!d) return;
  const lama = S.d; S.d = d; S.dSegar = Date.now(); simpanCache();
  // paket yang berubah di server (oleh pengguna lain) dibuang dari cache, kecuali yang sedang dibuka
  if (lama && lama.arsip) {
    const t = {}; lama.arsip.forEach(p => { t[p.id_paket] = p.updated; });
    (d.arsip || []).forEach(p => { if (t[p.id_paket] && t[p.id_paket] !== p.updated && S.paket[p.id_paket] && S.params.id !== p.id_paket) delete S.paket[p.id_paket]; });
  }
}
const _inflight = new Map(); let _antre = null;
function _antreBaca(aksi, data) {
  return new Promise(res => {
    if (!_antre) { _antre = []; setTimeout(_kirimAntre, 0); }
    _antre.push({ aksi, data, res });
  });
}
async function _kirimAntre() {
  const q = _antre; _antre = null;
  for (let i = 0; i < q.length; i += 10) {
    const p = q.slice(i, i + 10);
    if (p.length === 1) { net(true); kirim({ action: p[0].aksi, token: S.token, payload: p[0].data }).then(r => { net(false); p[0].res(terima(r, p[0].aksi)); }); continue; }
    net(true);
    kirim({ action: 'batch', token: S.token, payload: { calls: p.map(j => ({ action: j.aksi, payload: j.data })) } }).then(r => {
      net(false);
      if (r.tokenBaru) terima({ success: true, tokenBaru: r.tokenBaru });
      p.forEach((j, k) => j.res(terima(r.success ? (r.data[k] || { success: false, message: 'Respons kosong.' }) : r, j.aksi)));
    });
  }
}
/** Satu-satunya pintu ke server. Baca → digabung & dedupe. Tulis → 1 perjalanan + data boot terbaru. */
async function API(aksi, data = {}, op = {}) {
  data = Object.assign({}, data);
  if (AKSI_BACA.has(aksi) && !op.langsung) {
    const k = aksi + '|' + JSON.stringify(data);
    if (_inflight.has(k)) return _inflight.get(k);
    const pr = _antreBaca(aksi, data).finally(() => _inflight.delete(k));
    _inflight.set(k, pr); return pr;
  }
  const minta = S.token && !aksi.startsWith('auth.') && !TANPA_SESUDAH.has(aksi) ? [['boot.data', {}]] : null;
  if (minta) data._sesudah = minta;
  if (!op.diam) net(true);
  const r = terima(await kirim({ action: aksi, token: S.token, payload: data }, op), aksi);
  if (!op.diam) net(false);
  if (r.success && minta && r.sesudah && r.sesudah[0] && r.sesudah[0].success) terapkanBoot(r.sesudah[0].data);
  return r;
}
/** Segarkan data boot. Bila data baru saja tiba bersama penulisan (_sesudah), tidak memanggil server lagi. */
async function segarkan(diam = true) {
  let r = { success: true };
  if (!S.dSegar || Date.now() - S.dSegar > 3000 || !diam) { r = await API('boot.data', diam ? {} : { _fresh: true }); if (r.success) terapkanBoot(r.data); }
  if (r.success && S.me) { renderShell(); if (!diam || ['beranda', 'arsip', 'laporan', 'persetujuan'].includes(S.page)) render(true); }
  return r;
}
/** Bangunkan mesin GAS & isi cache server selagi pengguna membaca/mengetik (maks. 1×/4 menit). */
function hangatkan() {
  try { const t = +sessionStorage.getItem('siperak_hangat') || 0; if (Date.now() - t < 240000 || !CFG.GAS_API_URL) return; sessionStorage.setItem('siperak_hangat', Date.now()); fetch(CFG.GAS_API_URL + '?w=app', { mode: 'no-cors' }).catch(() => { }); } catch (e) { }
}
/** Ambil detail paket lebih dulu saat kursor/jari mendekati tautannya (selisih 100–300 ms sebelum klik). */
const _niat = {};
function prefetchPaket(id) {
  if (!id || S.paket[id] || !S.token || Date.now() - (_niat[id] || 0) < 30000) return;
  _niat[id] = Date.now();
  API('paket.detail', { id_paket: id }).then(r => { if (r.success && !S.paket[id]) { S.paket[id] = r.data; simpanPaketSesi(); } });
}
['mouseover', 'touchstart', 'focusin'].forEach(ev => document.addEventListener(ev, e => {
  const a = e.target.closest && e.target.closest('[data-go="editor"],[data-go="cetak"],[data-go="progres"],[data-prefetch]');
  if (!a) return; let p = {}; try { p = JSON.parse(a.dataset.params || '{}'); } catch (x) { }
  prefetchPaket(p.id || a.dataset.prefetch);
}, { passive: true }));
/** Paket yang sudah dibuka disimpan per tab (sessionStorage) agar F5 tidak memuat ulang dari nol. */
const simpanPaketSesi = debounce(() => {
  if (!S.me) return;
  try { const ids = Object.keys(S.paket).slice(-8), o = {}; ids.forEach(i => { o[i] = S.paket[i]; }); sessionStorage.setItem('siperak_paket_' + S.me.email, JSON.stringify(o)); } catch (e) { }
}, 1200);
function pulihkanPaketSesi() { try { Object.assign(S.paket, JSON.parse(sessionStorage.getItem('siperak_paket_' + S.me.email) || '{}')); } catch (e) { } }

/* ============================== 4. KIT UI ============================== */
const UI = {
  toast(pesan, jenis = 'ok', aksi) {
    const ikonJ = { ok: 'check-circle-2', bad: 'alert-circle', warn: 'alert-triangle', ai: 'sparkles', info: 'info' }[jenis] || 'info';
    const t = document.createElement('div'); t.className = 'toast ' + jenis;
    t.innerHTML = `${ic(ikonJ)}<div style="flex:1">${esc(pesan)}</div>${aksi ? `<button class="btn-link" style="color:inherit;text-decoration:underline">${esc(aksi.label)}</button>` : ''}`;
    if (aksi) t.querySelector('button').onclick = () => { aksi.fn(); t.remove(); };
    $('#toasts').appendChild(t); ikon();
    setTimeout(() => { t.style.opacity = '0'; t.style.transition = 'opacity .3s'; setTimeout(() => t.remove(), 300); }, aksi ? 7000 : jenis === 'bad' ? 6000 : 3600);
  },
  _ov(cls, html, onTutup) {
    const ov = document.createElement('div'); ov.className = 'ov ' + cls; ov.innerHTML = html;
    $('#overlay-root').appendChild(ov); ikon();
    const tutup = () => { if (!ov.isConnected) return; ov.remove(); onTutup && onTutup(); };
    ov.addEventListener('mousedown', e => { if (e.target === ov) tutup(); });
    ov.addEventListener('click', e => { if (e.target.closest('[data-tutup]')) tutup(); });
    ov._tutup = tutup;
    setTimeout(() => { const f = ov.querySelector('[autofocus],input,textarea,select,button.btn-primary'); f && f.focus({ preventScroll: true }); }, 30);
    return { el: ov, tutup };
  },
  modal({ judul, sub = '', isi, kaki = '', lebar = '', onTutup }) {
    return UI._ov('', `<div class="modal ${lebar}" role="dialog" aria-modal="true" aria-label="${esc(judul)}">
      <div class="modal-head"><div style="flex:1"><h3>${esc(judul)}</h3>${sub ? `<div class="muted small" style="margin-top:4px">${sub}</div>` : ''}</div><button class="icon-btn" data-tutup aria-label="Tutup">${ic('x')}</button></div>
      <div class="modal-body">${isi}</div>${kaki ? `<div class="modal-foot">${kaki}</div>` : ''}</div>`, onTutup);
  },
  drawer({ judul, sub = '', isi, kaki = '' }) {
    return UI._ov('drawer-ov', `<div class="drawer" role="dialog" aria-modal="true" aria-label="${esc(judul)}">
      <div class="drawer-head"><div style="flex:1"><h2>${esc(judul)}</h2>${sub ? `<div class="muted" style="margin-top:4px">${esc(sub)}</div>` : ''}</div><button class="icon-btn" data-tutup aria-label="Tutup">${ic('x')}</button></div>
      <div class="drawer-body">${isi}</div>${kaki ? `<div class="drawer-foot">${kaki}</div>` : ''}</div>`);
  },
  konfirmasi(html, op = {}) {
    return new Promise(res => {
      let jawab = false;
      const m = UI.modal({ judul: op.judul || 'Konfirmasi', isi: `<div style="line-height:1.6">${html}</div>`, onTutup: () => res(jawab),
        kaki: `<button class="btn btn-ghost" data-tutup>${esc(op.batal || 'Batal')}</button><button class="btn ${op.bahaya ? 'btn-danger' : 'btn-primary'}" data-ya>${esc(op.ok || 'Ya, lanjutkan')}</button>` });
      m.el.querySelector('[data-ya]').onclick = () => { jawab = true; m.tutup(); };
    });
  },
  menu(anchor, items) {
    UI.tutupMenu();
    const m = document.createElement('div'); m.className = 'menu'; m.setAttribute('role', 'menu');
    m.innerHTML = items.map((it, i) => it.head ? `<div class="mh">${it.head}</div>` : `<button role="menuitem" data-i="${i}" class="${it.bad ? 'bad' : ''}">${ic(it.ic || 'dot')}<span>${esc(it.label)}</span></button>`).join('');
    document.body.appendChild(m); ikon();
    const r = anchor.getBoundingClientRect(), w = m.offsetWidth, h = m.offsetHeight;
    m.style.left = Math.max(8, Math.min(r.right - w, innerWidth - w - 8)) + 'px';
    m.style.top = (r.bottom + h + 8 > innerHeight ? Math.max(8, r.top - h - 6) : r.bottom + 6) + 'px';
    m.onclick = e => { const b = e.target.closest('[data-i]'); if (b) { UI.tutupMenu(); items[+b.dataset.i].fn(); } };
    setTimeout(() => document.addEventListener('click', UI.tutupMenu, { once: true }), 0);
  },
  tutupMenu() { $$('.menu').forEach(m => m.remove()); },
  async sibuk(btn, fn) {
    if (!btn || btn.disabled) return fn();
    const h = btn.innerHTML, w = btn.offsetWidth; btn.disabled = true; btn.style.minWidth = w + 'px'; btn.innerHTML = '<span class="spin"></span>';
    try { return await fn(); } finally { if (btn.isConnected) { btn.disabled = false; btn.innerHTML = h; ikon(); } }
  },
  bukaSidebar() { $('#app').classList.add('side-open'); },
  tutupSidebar() { $('#app').classList.remove('side-open'); },
  kosong(ikonN, judul, teks, tombol = '') { return `<div class="empty"><div class="em-ic">${ic(ikonN)}</div><b>${esc(judul)}</b><div>${teks}</div>${tombol}</div>`; }
};
document.addEventListener('keydown', e => {
  if (e.key === 'Escape') { const ovs = $$('#overlay-root .ov'); if (ovs.length) ovs[ovs.length - 1]._tutup(); else UI.tutupMenu(); }
});

/* ============================ 5. TEMA ============================ */
function setTema(t) { document.documentElement.setAttribute('data-theme', t); LS.set('tema', t); try { localStorage.setItem('siperak_tema', t); } catch (e) { } if (['beranda', 'laporan'].includes(S.page)) render(true); renderShell(); }
function toggleTema() { setTema(document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark'); }

/* ============================ 6. SHELL & ROUTER ============================ */
const NAV = [
  { id: 'beranda', label: 'Beranda', ic: 'home', roles: ['Admin', 'Kepala Sekolah', 'Guru'] },
  { id: 'generate', label: 'Generate Perangkat', ic: 'sparkles', roles: ['Admin', 'Guru'] },
  { id: 'arsip', label: 'Arsip Paket', ic: 'archive', roles: ['Admin', 'Kepala Sekolah', 'Guru'] },
  { id: 'persetujuan', label: 'Persetujuan', ic: 'clipboard-check', roles: ['Kepala Sekolah', 'Admin'] },
  { id: 'laporan', label: 'Laporan', ic: 'bar-chart-3', roles: ['Admin', 'Kepala Sekolah'] },
  { grup: 'Administrasi', roles: ['Admin'] },
  { id: 'sekolah', label: 'Data Sekolah', ic: 'school', roles: ['Admin'] },
  { id: 'cp', label: 'Master CP', ic: 'book-open-text', roles: ['Admin'] },
  { id: 'pengguna', label: 'Pengguna', ic: 'users', roles: ['Admin'] },
  { id: 'ai', label: 'Penyedia AI', ic: 'bot', roles: ['Admin'] },
  { id: 'migrasi', label: 'Migrasi Data', ic: 'database', roles: ['Admin'] }
];
const PAGES = {};   // diisi bagian 2 & 3: { judul, crumb, render(el), sesudah(el) }
function menungguPersetujuan() { return (S.d.arsip || []).filter(p => p.status === 'Final'); }
function notifikasi() {
  const n = [];
  if (isKepsek()) { const m = menungguPersetujuan(); if (m.length) n.push({ ic: 'clipboard-check', teks: m.length + ' paket menunggu persetujuan Anda', fn: () => go('persetujuan') }); }
  if (isGuru() || isAdmin()) {
    (S.d.arsip || []).filter(p => p.pembuat === S.me.email).forEach(p => {
      if (p.status === 'Draf' && p.catatan) n.push({ ic: 'message-square-warning', teks: `${singkat(p.mapel)} Kelas ${p.kelas} dikembalikan: “${p.catatan.slice(0, 60)}”`, fn: () => go('editor', { id: p.id_paket }) });
      if (p.status === 'Disetujui' && Date.now() - new Date(p.updated) < 7 * 864e5) n.push({ ic: 'badge-check', teks: `${singkat(p.mapel)} Kelas ${p.kelas} disetujui Kepala Sekolah`, fn: () => go('editor', { id: p.id_paket }) });
      if (p.status === 'Gagal') n.push({ ic: 'alert-triangle', teks: `${singkat(p.mapel)} Kelas ${p.kelas}: ada tahap gagal`, fn: () => go('progres', { id: p.id_paket }) });
    });
  }
  if (isAdmin() && !S.d.ai) n.push({ ic: 'bot', teks: 'Belum ada penyedia AI aktif dengan kunci API', fn: () => go('ai') });
  return n;
}
function renderShell() {
  if (!S.me || !S.d) return;
  const sk = S.d.sekolah || {}, peran = S.me.peran, nPers = menungguPersetujuan().length;
  const logo = sk.logo_data ? `<img src="${esc(sk.logo_data)}" alt="">` : ic('graduation-cap');
  $('#sidebar').innerHTML = `<div class="side-brand"><div class="brand-mark">${logo}</div><div style="min-width:0"><b>SI-PERAK AI</b><span>${esc(sk.nama_sekolah || '')}</span></div></div>
    <nav class="side-nav">${NAV.filter(n => n.roles.includes(peran)).map(n => n.grup ? `<div class="side-group">${esc(n.grup)}</div>` :
      `<button class="side-link ${navAktif() === n.id ? 'active' : ''}" data-go="${n.id}">${ic(n.ic)}<span>${esc(n.label)}</span>${n.id === 'persetujuan' && nPers ? `<span class="badge">${nPers}</span>` : ''}</button>`).join('')}</nav>
    <div class="side-foot"><div class="side-user"><div class="avatar sm">${esc(inisial(S.me.nama))}</div><div style="min-width:0"><b>${esc(S.me.nama)}</b><span>${esc(peran)}</span></div></div>
      <button class="side-link" data-act="keluar">${ic('log-out')}<span>Keluar</span></button></div>`;
  const pg = PAGES[S.page] || {}, ai = S.d.ai, notif = notifikasi(), run = RUN.st && RUN.st.aktif && S.page !== 'progres';
  $('#topbar').innerHTML = `<button class="icon-btn menu-btn" onclick="UI.bukaSidebar()" aria-label="Buka menu">${ic('menu')}</button>
    <div class="top-title">${pg.crumb ? `<span class="app-name">SI-PERAK AI</span><span class="crumb">/ <b>${esc(typeof pg.crumb === 'function' ? pg.crumb() : pg.crumb)}</b></span>` : `<span class="app-name">SI-PERAK AI</span>`}</div>
    <div class="top-actions">
      ${run ? `<button class="top-chip run" data-go="progres" data-params='${esc(JSON.stringify({ id: RUN.st.id }))}'><span class="spin" style="width:12px;height:12px"></span>AI menyusun ${RUN.st.tahapKe}/6</button>` : ''}
      <button class="top-chip ai ${ai ? '' : 'off'}" ${isAdmin() ? 'data-go="ai"' : ''} title="${ai ? esc(ai.penyedia + ' · ' + ai.model) : 'AI belum aktif'}"><span class="dot"></span><span class="lbl">${ai ? 'AI aktif · ' + esc(ai.penyedia) : 'AI belum aktif'}</span></button>
      <span class="top-chip ta">TA ${esc(sk.tahun_ajaran || '-')}</span>
      ${PWA.bisaPasang() ? `<button class="icon-btn" data-act="pasang" aria-label="Pasang aplikasi" title="Pasang aplikasi di layar utama">${ic('download')}</button>` : ''}
      <button class="icon-btn" data-act="tema" aria-label="Ganti tema">${ic(document.documentElement.getAttribute('data-theme') === 'dark' ? 'sun' : 'moon')}</button>
      <button class="icon-btn" data-act="notif" aria-label="Notifikasi">${ic('bell')}${notif.length ? '<span class="pip"></span>' : ''}</button>
      <button class="avatar" data-act="profilMenu" aria-label="Menu akun">${esc(inisial(S.me.nama))}</button>
    </div>`;
  const bn = [
    { id: 'beranda', label: 'Beranda', ic: 'home' },
    { id: 'arsip', label: 'Arsip', ic: 'archive' },
    bisaGenerate() ? { id: 'generate', label: 'Generate', ic: 'sparkles', fab: true } : { id: 'persetujuan', label: 'Persetujuan', ic: 'clipboard-check' },
    isGuru() ? { id: 'progres', label: 'Progres', ic: 'loader' } : { id: 'laporan', label: 'Laporan', ic: 'bar-chart-3' },
    { id: 'profil', label: isAdmin() ? 'Menu' : 'Profil', ic: isAdmin() ? 'layout-grid' : 'user-round' }
  ];
  $('#bottomnav').innerHTML = bn.map(b => `<button class="bn ${b.fab ? 'fab' : ''} ${navAktif() === b.id ? 'on' : ''}" data-go="${b.id}">${b.fab ? `<span class="fab-in">${ic(b.ic)}</span>` : ic(b.ic)}<span>${b.label}</span></button>`).join('');
  ikon();
}
function navAktif() { return { editor: 'arsip', cetak: 'arsip', progres: 'generate' }[S.page] || S.page; }
/** Satu-satunya cara pindah halaman. Tidak ada window.location / ?page= (aman di iframe Blogger). */
function go(page, params = {}, op = {}) {
  if (!PAGES[page]) page = 'beranda';
  const izin = NAV.find(n => n.id === page);
  if (izin && !izin.roles.includes(S.me.peran)) { UI.toast('Halaman ini tidak tersedia untuk peran Anda.', 'warn'); page = 'beranda'; }
  if (page === 'progres' && !params.id && RUN.st) params = { id: RUN.st.id };
  if (S.page === 'editor' && page !== 'editor') ED.flush();
  if (!op.noHist && S.page && (S.page !== page || JSON.stringify(S.params) !== JSON.stringify(params))) S.hist.push({ page: S.page, params: S.params });
  if (S.hist.length > 30) S.hist.shift();
  S.page = page; S.params = params; LS.set('lastPage', { page, params });
  UI.tutupSidebar(); UI.tutupMenu();
  render(); renderShell();
  $('#view').scrollTop = 0; window.scrollTo({ top: 0 });
}
function kembali(def = 'beranda') { const h = S.hist.pop(); h ? go(h.page, h.params, { noHist: true }) : go(def, {}, { noHist: true }); }
function render(diam) {
  const pg = PAGES[S.page], el = $('#view');
  const y = diam ? window.scrollY : 0;
  el.innerHTML = `<div class="page">${pg.render(el)}<div class="foot-copy">Copyright ${esc((S.d.sekolah || {}).nama_sekolah || 'SD Negeri Pondok Kelor')} kec. Sepatan Timur</div></div>`;
  if (diam) { el.firstElementChild.style.animation = 'none'; window.scrollTo(0, y); }
  pg.sesudah && pg.sesudah(el);
  ikon();
  document.title = (pg.judul ? pg.judul + ' · ' : '') + 'SI-PERAK AI';
}

/* ===================== 7. DELEGASI EVENT (satu pendengar) ===================== */
const ACT = {
  tema: toggleTema,
  keluar: async () => { if (ED.kotor() && !(await UI.konfirmasi('Ada perubahan yang belum tersimpan. Tetap keluar?', { ok: 'Keluar' }))) return; API('auth.keluar', {}, { diam: true }); keluarLokal(); },
  notif: el => { const n = notifikasi(); UI.menu(el, [{ head: `<b>Notifikasi</b>` }].concat(n.length ? n.map(x => ({ label: x.teks, ic: x.ic, fn: x.fn })) : [{ label: 'Tidak ada notifikasi baru', ic: 'check', fn: () => { } }])); },
  profilMenu: el => UI.menu(el, [
    { head: `<b>${esc(S.me.nama)}</b><div class="muted small">${esc(S.me.email)} · ${esc(S.me.peran)}</div>` },
    { label: 'Profil & menu', ic: 'user-round', fn: () => go('profil') },
    { label: document.documentElement.getAttribute('data-theme') === 'dark' ? 'Mode terang' : 'Mode gelap', ic: 'moon', fn: toggleTema },
    { label: 'Muat ulang data', ic: 'refresh-cw', fn: () => { S.paket = {}; segarkan(false).then(r => r.success && UI.toast('Data diperbarui.')); } },
    ...(PWA.bisaPasang() ? [{ label: 'Pasang aplikasi di HP/PC', ic: 'download', fn: PWA.pasang }] : []),
    { label: 'Keluar', ic: 'log-out', bad: true, fn: ACT.keluar }
  ])
};
document.addEventListener('click', e => {
  const g = e.target.closest('[data-go]');
  if (g && !g.disabled) { e.preventDefault(); let p = {}; try { p = JSON.parse(g.dataset.params || '{}'); } catch (x) { } go(g.dataset.go, p); return; }
  const a = e.target.closest('[data-act]');
  if (a && !a.disabled && ACT[a.dataset.act]) { e.preventDefault(); ACT[a.dataset.act](a, e); }
});
document.addEventListener('input', e => { const t = e.target; if (t.dataset && t.dataset.on && ACT[t.dataset.on]) ACT[t.dataset.on](t, e); });
document.addEventListener('change', e => { const t = e.target; if (t.dataset && t.dataset.ch && ACT[t.dataset.ch]) ACT[t.dataset.ch](t, e); });
window.addEventListener('offline', () => UI.toast('Koneksi internet terputus. Perubahan akan dicoba simpan lagi saat online.', 'warn'));
window.addEventListener('online', () => { UI.toast('Kembali online.', 'ok'); ED.flush(); });
window.addEventListener('beforeunload', e => { if (ED.kotor()) { e.preventDefault(); e.returnValue = ''; } });
window.addEventListener('resize', debounce(() => { if (!S.d || $('#app').hidden) return; if (S.page === 'cetak' || S.page === 'persetujuan') pasPaper(); if (['beranda', 'laporan'].includes(S.page) && PAGES[S.page].sesudah) PAGES[S.page].sesudah($('#view')); }, 150));

/* ============================== 8. LOGIN ==============================
 * PIN (utama) · Google (bila Operator mengisi GOOGLE_CLIENT_ID) · Akses darurat (Admin, sandi dari log setup). */
function tampilLogin(info = {}, pesan = '') {
  $('#splash').hidden = true; $('#app').hidden = true; const L = $('#login'); L.hidden = false;
  const logo = info.logo ? `<img src="${esc(info.logo)}" alt="Logo sekolah" style="width:100%;height:100%;object-fit:contain">` : ic('graduation-cap');
  L.innerHTML = `<div class="login-card">
      <div style="display:grid;justify-items:center"><div class="brand-mark lg">${logo}</div></div>
      <div><h1>SI-PERAK AI</h1><div class="muted" style="margin-top:6px">Sistem Perangkat Ajar Kurikulum Mendalam Berbasis AI</div></div>
      <div class="sch">${esc(info.sekolah || 'SD Negeri Pondok Kelor')}</div>
      ${pesan ? `<div class="banner warn" style="text-align:left">${ic('alert-triangle')}<div>${esc(pesan)}</div></div>` : ''}
      <form id="fPin" class="stack" style="text-align:left;gap:12px" novalidate>
        <div class="field"><label for="lEmail">Email terdaftar</label><input class="input" id="lEmail" type="email" autocomplete="username" placeholder="nama@sekolah.sch.id" required value="${esc(LS.get('emailTerakhir', ''))}"></div>
        <div class="field"><label for="lPin">PIN</label><input class="input mono" id="lPin" type="password" inputmode="numeric" autocomplete="current-password" placeholder="6–8 angka" minlength="6" maxlength="8" required></div>
        <button class="btn btn-primary btn-block" type="submit">Masuk</button>
      </form>
      ${info.googleClientId ? `<div class="or">atau</div><div id="gBtn" class="g-wrap" style="display:grid;justify-items:center;min-height:44px"></div>` : ''}
      <div class="banner plain" style="text-align:left">${ic('info')}<div class="small" style="line-height:1.6">Hanya akun yang didaftarkan Operator Sekolah yang dapat masuk. PIN diberikan oleh Operator melalui menu Pengguna.</div></div>
      <div class="row" style="justify-content:center;gap:8px;flex-wrap:wrap">
        <button class="btn btn-ghost btn-sm" data-pwa data-act="pasang" ${PWA.bisaPasang() ? '' : 'hidden'}>${ic('download')}Pasang aplikasi</button>
        <button class="btn-link small" data-act="darurat">Akses darurat Admin</button>
      </div>
    </div>
    <div class="muted small login-copy">Copyright ${esc(info.sekolah || 'SD Negeri Pondok Kelor')} kec. Sepatan Timur</div>`;
  $('#fPin').onsubmit = e => {
    e.preventDefault();
    const em = $('#lEmail').value.trim(), pin = $('#lPin').value.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(em)) return UI.toast('Email tidak valid.', 'warn');
    if (!/^\d{6,8}$/.test(pin)) return UI.toast('PIN harus 6–8 angka.', 'warn');
    UI.sibuk(e.submitter || $('#fPin button'), async () => {
      const r = await API('auth.pin', { email: em, pin });
      if (!r.success) return UI.toast(r.message, 'bad');
      LS.set('emailTerakhir', em); masuk(r.data); UI.toast(r.message);
    });
  };
  if (info.googleClientId) pasangGoogle(info.googleClientId);
  if (!LS.get('emailTerakhir')) setTimeout(() => { const f = $('#lEmail'); f && f.focus({ preventScroll: true }); }, 50);
}
/** Google Identity Services dimuat hanya bila diaktifkan; ID token diverifikasi di server (aud = GOOGLE_CLIENT_ID). */
function pasangGoogle(clientId) {
  const jalan = () => {
    try {
      google.accounts.id.initialize({ client_id: clientId, callback: async resp => {
        const r = await API('auth.google', { credential: resp.credential });
        if (!r.success) return UI.toast(r.message, 'bad');
        masuk(r.data); UI.toast(r.message);
      } });
      const el = $('#gBtn'); if (el) google.accounts.id.renderButton(el, { theme: 'outline', size: 'large', shape: 'pill', text: 'signin_with', locale: 'id', width: Math.min(360, el.offsetWidth || 320) });
    } catch (e) { }
  };
  if (window.google && google.accounts) return jalan();
  const s = document.createElement('script'); s.src = 'https://accounts.google.com/gsi/client'; s.async = true; s.onload = jalan; document.head.appendChild(s);
}
ACT.darurat = () => {
  const m = UI.modal({ judul: 'Akses darurat Admin', sub: 'Untuk Operator bila PIN Admin hilang. Username & sandi tercatat di log saat setupAppEnvironment dijalankan.',
    isi: `<form id="fDar" class="stack" style="gap:12px" novalidate><div class="field"><label for="dUser">Username</label><input class="input" id="dUser" autocomplete="off" value="darurat"></div>
      <div class="field"><label for="dPass">Sandi darurat</label><input class="input mono" id="dPass" type="password" autocomplete="off" autofocus></div>
      <div class="banner warn small">${ic('alert-triangle')}<div>5 kali salah → dikunci 15 menit.</div></div></form>`,
    kaki: `<button class="btn btn-ghost" data-tutup>Batal</button><button class="btn btn-primary" id="dOk">Masuk</button>` });
  const kirimD = () => UI.sibuk($('#dOk'), async () => {
    const r = await API('auth.darurat', { user: $('#dUser').value.trim(), password: $('#dPass').value });
    if (!r.success) return UI.toast(r.message, 'bad');
    m.tutup(); masuk(r.data); UI.toast(r.message, 'warn');
  });
  $('#dOk').onclick = kirimD; $('#fDar').onsubmit = e => { e.preventDefault(); kirimD(); };
};
ACT.pasang = () => PWA.pasang();
function masuk(data) {
  S.token = data.token; S.me = data.me; S.paket = {};
  LS.set('sesi', { token: S.token, me: S.me }); terapkanBoot(data.data);
  mulaiApp();
}
function keluarLokal() {
  if (S.me) { LS.del('cache_' + S.me.email); try { sessionStorage.removeItem('siperak_paket_' + S.me.email); } catch (e) { } }
  LS.del('sesi'); S.token = null; S.me = null; S.d = null; S.dSegar = 0; S.paket = {}; S.hist = []; RUN.st = null;
  $$('#overlay-root .ov').forEach(o => o.remove());
  tampilLogin(LS.get('info', {}));
}
function mulaiApp() {
  $('#splash').hidden = true; $('#login').hidden = true; $('#app').hidden = false;
  const last = LS.get('lastPage'), hash = location.hash.replace(/^#\/?/, '');
  let page = last && PAGES[last.page] && !['editor', 'cetak', 'progres'].includes(last.page) ? last.page : 'beranda';
  if (hash && PAGES[hash] && !['editor', 'cetak', 'progres'].includes(hash)) { page = hash; try { history.replaceState(null, '', location.pathname + location.search); } catch (e) { } }   // pintasan PWA (#generate, #arsip)
  S.page = page; S.params = (last && last.page === page && last.params) || {}; S.hist = [];
  renderShell(); render();
  // ambil lebih dulu saat idle: paket terbaru milik pengguna (1 permintaan batch)
  const idle = window.requestIdleCallback || (f => setTimeout(f, 900));
  idle(() => (S.d && S.d.arsip || []).filter(p => isKepsek() ? p.status === 'Final' : p.pembuat === S.me.email).slice(0, 3).forEach(p => prefetchPaket(p.id_paket)), { timeout: 2500 });
}

/* =============================== 9. BOOT ===============================
 * F5 / buka aplikasi dengan sesi aktif: shell + halaman tampil SEKETIKA dari cache lokal,
 * lalu 'auth.boot' memeriksa sesi & menyegarkan data di latar (0 menunggu). */
const bandingBoot = d => { if (!d) return ''; const c = Object.assign({}, d); delete c.serverTime; return JSON.stringify(c); };
async function boot() {
  const jaga = setTimeout(() => { if (!$('#splash').hidden) window.__galatAwal('Server Apps Script belum membalas setelah 25 detik. Periksa: (1) GAS_API_URL di js/config.js, (2) deployment Apps Script akses "Siapa saja/Anyone", (3) setupAppEnvironment sudah dijalankan.'); }, 25000);
  try { await bootInti(); } catch (e) { window.__galatAwal('Galat saat memulai: ' + (e && e.message || e)); } finally { clearTimeout(jaga); }
}
async function bootInti() {
  hangatkan();
  const sesi = LS.get('sesi');
  if (sesi && sesi.token && sesi.me) {
    S.token = sesi.token; S.me = sesi.me;
    const c = LS.get('cache_' + sesi.me.email);
    if (c && c.d) { S.d = c.d; pulihkanPaketSesi(); mulaiApp(); }
    const r = await API('auth.boot', {});
    if (r.success && r.data.token) {
      const beda = bandingBoot(S.d) !== bandingBoot(r.data.data);
      S.token = r.data.token; S.me = r.data.me; LS.set('sesi', { token: S.token, me: S.me }); terapkanBoot(r.data.data);
      if ($('#app').hidden) mulaiApp(); else if (beda) { renderShell(); if (!['editor', 'cetak'].includes(S.page)) render(true); }
      return;
    }
    if (r.success && r.data.perluLogin) { if (r.data.app) LS.set('info', r.data.app); return keluarLokal(); }
    if (!S.d) return tampilLogin(LS.get('info', {}), r.message);
    UI.toast(r.message + ' Menampilkan data tersimpan.', 'warn');
    return;
  }
  tampilLogin(LS.get('info', {}));
  const r = await API('auth.config', {});
  if (r.success) {
    const lama = JSON.stringify(LS.get('info', {})); LS.set('info', r.data);
    const sedangKetik = document.activeElement && ['lEmail', 'lPin'].includes(document.activeElement.id) && (document.activeElement.value || '');
    if (lama !== JSON.stringify(r.data) && !$('#login').hidden && !sedangKetik) tampilLogin(r.data);
  } else if (r.code === 'CONFIG' || r.code === 'JARINGAN') tampilLogin(LS.get('info', {}), r.message);
}

/* ======================= 10. PWA: PASANG APLIKASI & PEMBARUAN ======================= */
const PWA = {
  evt: null,
  ios: /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1),
  standalone: () => (window.matchMedia && matchMedia('(display-mode: standalone)').matches) || navigator.standalone === true,
  bisaPasang() { return !this.standalone() && (!!this.evt || this.ios); },
  async pasang() {
    if (PWA.evt) {
      const e = PWA.evt; PWA.evt = null; e.prompt();
      try { const c = await e.userChoice; if (c.outcome === 'accepted') UI.toast('SI-PERAK AI dipasang di layar utama.'); } catch (x) { }
      return PWA.segarTombol();
    }
    UI.modal({ judul: 'Pasang SI-PERAK AI', sub: 'Buka seperti aplikasi biasa dari layar utama, tanpa bilah alamat.',
      isi: PWA.ios ? `<ol class="stack" style="gap:10px;padding-left:20px;line-height:1.6"><li>Buka halaman ini di <b>Safari</b>.</li><li>Ketuk tombol <b>Bagikan</b> ${ic('share')} di bilah bawah.</li><li>Pilih <b>Tambah ke Layar Utama</b> ${ic('square-plus')}, lalu <b>Tambah</b>.</li></ol>`
        : `<ol class="stack" style="gap:10px;padding-left:20px;line-height:1.6"><li>Buka halaman ini di <b>Google Chrome</b> (Android/PC) atau Edge.</li><li>Ketuk menu ${ic('more-vertical')} di pojok kanan atas.</li><li>Pilih <b>Instal aplikasi</b> atau <b>Tambahkan ke layar utama</b>.</li></ol>`,
      kaki: '<button class="btn btn-primary" data-tutup>Mengerti</button>' });
  },
  segarTombol() { $$('[data-pwa]').forEach(b => { b.hidden = !PWA.bisaPasang(); }); if (S.me) renderShell(); }
};
window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); PWA.evt = e; PWA.segarTombol(); });
window.addEventListener('appinstalled', () => { PWA.evt = null; PWA.segarTombol(); });
if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
  const adaKontroler = !!navigator.serviceWorker.controller; let dimuatUlang = false;
  window.addEventListener('load', () => navigator.serviceWorker.register('./sw.js').then(reg => {
    const tawarkan = w => UI.toast('Versi baru SI-PERAK AI tersedia.', 'info', { label: 'Perbarui', fn: () => { ED.flush(); w.postMessage('lewati'); } });
    if (reg.waiting && adaKontroler) tawarkan(reg.waiting);
    reg.addEventListener('updatefound', () => { const w = reg.installing; w && w.addEventListener('statechange', () => { if (w.state === 'installed' && navigator.serviceWorker.controller) tawarkan(w); }); });
    setInterval(() => reg.update().catch(() => { }), 3600e3);
  }).catch(() => { }));
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (!adaKontroler || dimuatUlang) return; dimuatUlang = true; location.reload(); });
}

/* =====================================================================
   Bagian 2: Beranda, Generate, Progres rantai AI (RUN), Arsip, Laporan,
             Persetujuan, Data Sekolah, Master CP, Pengguna, Penyedia AI, Migrasi, Profil
   ===================================================================== */

/* ------------------------------ helper data ------------------------------ */
function tglPaket(p) { const m = String(p.id_paket || '').match(/PKT-(\d{2})(\d{2})(\d{2})/); return m ? new Date(2000 + +m[1], +m[2] - 1, +m[3]) : new Date(p.updated || 0); }
function statistik(arr) {
  const s = { total: arr.length, draf: 0, final: 0, ok: 0, baru: 0 };
  arr.forEach(p => { if (p.status === 'Disetujui') s.ok++; else if (p.status === 'Final') s.final++; else s.draf++; if (Date.now() - tglPaket(p) < 7 * 864e5) s.baru++; });
  return s;
}
function perKelas(arr) {
  const k = ['1', '2', '3', '4', '5', '6'], o = { draf: [], final: [], ok: [] };
  k.forEach(x => { const a = arr.filter(p => p.kelas === x); o.draf.push(a.filter(p => !['Final', 'Disetujui'].includes(p.status)).length); o.final.push(a.filter(p => p.status === 'Final').length); o.ok.push(a.filter(p => p.status === 'Disetujui').length); });
  return o;
}
/** Grafik batang bertumpuk SVG buatan sendiri (tanpa pustaka): ringan, tajam, ikut tema terang/gelap. */
function chartKelas(id, arr, singkatLabel) {
  const box = document.getElementById(id); if (!box) return;
  const d = perKelas(arr), kls = ['1', '2', '3', '4', '5', '6'], seri = [['ok', 'Disetujui', '--chart-ok'], ['final', 'Final', '--chart-final'], ['draf', 'Draf', '--chart-draf']];
  const tot = kls.map((_, i) => d.ok[i] + d.final[i] + d.draf[i]), maks = Math.max(1, ...tot);
  const langkah = maks <= 5 ? 1 : maks <= 10 ? 2 : maks <= 25 ? 5 : Math.ceil(maks / 5 / 5) * 5, atas = Math.ceil(maks / langkah) * langkah;
  const W = Math.max(280, box.clientWidth || 600), H = Math.max(200, box.clientHeight || 280), kiri = 34, kanan = 8, puncak = 36, bawah = 28;
  const lebarArea = W - kiri - kanan, tinggiArea = H - puncak - bawah, kol = lebarArea / kls.length, bw = Math.min(56, kol * 0.56);
  const y = v => puncak + tinggiArea - (v / atas) * tinggiArea;
  let g = '';
  for (let v = 0; v <= atas; v += langkah) g += `<line x1="${kiri}" x2="${W - kanan}" y1="${y(v)}" y2="${y(v)}" class="sc-grid"/><text x="${kiri - 8}" y="${y(v) + 4}" text-anchor="end" class="sc-ax">${v}</text>`;
  kls.forEach((k, i) => {
    const x = kiri + kol * i + (kol - bw) / 2; let dasar = 0, batang = '';
    seri.forEach(([kunci, , warna], si) => {
      const v = d[kunci][i]; if (!v) return;
      const y1 = y(dasar + v), h = y(dasar) - y1, atasnya = seri.slice(si + 1).every(([k2]) => !d[k2][i]), r = atasnya ? Math.min(4, h / 2, bw / 2) : 0;
      batang += r ? `<path d="M${x},${y1 + h}V${y1 + r}q0,-${r} ${r},-${r}H${x + bw - r}q${r},0 ${r},${r}V${y1 + h}Z" style="fill:var(${warna})"/>` : `<rect x="${x}" y="${y1}" width="${bw}" height="${h}" style="fill:var(${warna})"/>`;
      dasar += v;
    });
    const lbl = (singkatLabel ? 'Kls ' : 'Kelas ') + k;
    g += `<g class="sc-kol" tabindex="0" data-i="${i}" aria-label="${lbl}: ${d.ok[i]} disetujui, ${d.final[i]} final, ${d.draf[i]} draf"><rect x="${kiri + kol * i}" y="${puncak}" width="${kol}" height="${tinggiArea}" class="sc-hit"/>${batang}</g>
      <text x="${kiri + kol * i + kol / 2}" y="${H - 8}" text-anchor="middle" class="sc-ax">${lbl}</text>`;
  });
  let lx = W - kanan, leg = '';
  seri.slice().reverse().forEach(([, nama, warna]) => { const w = nama.length * 6.6 + 22; lx -= w; leg += `<rect x="${lx}" y="8" width="10" height="10" rx="3" style="fill:var(${warna})"/><text x="${lx + 15}" y="17" class="sc-leg">${nama}</text>`; });
  box.innerHTML = `<svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" class="svgchart" role="img" aria-label="Grafik paket per kelas berdasarkan status">${leg}${g}</svg><div class="sc-tip" hidden></div>`;
  const tip = box.querySelector('.sc-tip');
  const tunjuk = el => { const i = +el.dataset.i; tip.hidden = false; tip.innerHTML = `<b>Kelas ${kls[i]}</b>${seri.map(([k, n, w]) => `<div><i style="background:var(${w})"></i>${n}<span>${d[k][i]}</span></div>`).join('')}<div class="sc-tot">Total: ${tot[i]} paket</div>`;
    const bx = kiri + kol * i + kol / 2, kanannya = bx > W * 0.6; tip.style.left = (kanannya ? bx - tip.offsetWidth - 12 : bx + 12) + 'px'; tip.style.top = Math.max(0, y(tot[i]) - 10) + 'px'; };
  box.querySelectorAll('.sc-kol').forEach(el => { el.addEventListener('pointerenter', () => tunjuk(el)); el.addEventListener('focus', () => tunjuk(el)); el.addEventListener('pointerleave', () => { tip.hidden = true; }); el.addEventListener('blur', () => { tip.hidden = true; }); });
}
function wawasan(arr) {
  const out = [], pk = perKelas(arr), tot = pk.ok.map((v, i) => v + pk.final[i] + pk.draf[i]);
  const maxI = tot.indexOf(Math.max(...tot));
  if (arr.length && tot[maxI] > 0) out.push(`<b>Kelas ${maxI + 1}</b> paling aktif dengan ${tot[maxI]} paket perangkat ajar.`);
  const tunggu = arr.filter(p => p.status === 'Final');
  if (tunggu.length) { const lama = Math.max(...tunggu.map(p => (Date.now() - new Date(p.updated)) / 864e5)); out.push(`${tunggu.length} paket menunggu persetujuan${lama >= 2 ? `, yang terlama sudah <b>${Math.floor(lama)} hari</b>` : ''}.`); }
  const macet = arr.filter(p => p.status === 'Proses' || p.status === 'Gagal');
  if (macet.length) out.push(`${macet.length} paket belum selesai digenerate — tekan <b>Lanjutkan</b> untuk meneruskan dari tahap terakhir.`);
  const ta = S.d.sekolah.tahun_ajaran, sem = new Date().getMonth() >= 6 ? '1' : '2';
  let target = [];
  if (isGuru()) S.me.kelas.forEach(k => S.me.mapel.forEach(m => target.push([k, m])));
  else (S.d.mapel || []).forEach(m => ['1', '2', '3', '4', '5', '6'].forEach(k => { if (num(m['jp_k' + k]) > 0) target.push([k, m.nama]); }));
  const belum = target.filter(([k, m]) => !arr.some(p => p.kelas === k && p.mapel === m && p.ta === ta && p.semester === sem));
  if (target.length) {
    const persen = Math.round((1 - belum.length / target.length) * 100);
    out.push(`Kelengkapan Semester ${sem}: <b>${persen}%</b> kombinasi kelas–mapel sudah memiliki paket.` + (belum.length ? ` Belum ada: ${belum.slice(0, 3).map(([k, m]) => esc(singkat(m)) + ' Kelas ' + k).join(', ')}${belum.length > 3 ? ' dan ' + (belum.length - 3) + ' lainnya' : ''}.` : ''));
  }
  if (!out.length) out.push('Belum ada data paket. Mulai dari <b>Generate Perangkat</b> untuk membuat paket pertama.');
  return out;
}

/* ================================ BERANDA ================================ */
PAGES.beranda = {
  judul: 'Beranda',
  render() {
    const A = S.d.arsip || [], st = statistik(A), lanjut = A.filter(p => (p.status === 'Proses' || p.status === 'Gagal') && (p.pembuat === S.me.email || isAdmin())).slice(0, 4);
    const nTunggu = menungguPersetujuan().length;
    const hero = isKepsek()
      ? `<div class="hero"><h2>${nTunggu ? nTunggu + ' paket menunggu persetujuan' : 'Semua paket sudah ditinjau'}</h2><p>Tinjau perangkat ajar yang diajukan guru, setujui atau kembalikan dengan catatan perbaikan.</p>
          <button class="btn btn-lg btn-white" data-go="persetujuan">${ic('clipboard-check')}Tinjau Persetujuan</button>${heroArt()}</div>`
      : `<div class="hero"><h2>Buat perangkat ajar dalam beberapa menit</h2><p>Pilih Fase, AI menyusun 6 dokumen yang saling terhubung — dari Analisis CP–TP hingga RPM.</p>
          <button class="btn btn-lg btn-white" data-go="generate">${ic('sparkles')}Generate Perangkat Otomatis</button>${heroArt()}</div>`;
    const kpi = (lbl, v, sub, ikn, t) => `<div class="card kpi"><div class="kpi-top"><span>${lbl}</span><span class="kpi-ic ${t}">${ic(ikn)}</span></div><div class="kpi-val">${v}</div><div class="kpi-sub">${sub}</div></div>`;
    const akt = A.slice(0, 6);
    return `<div class="page-head"><div><div class="row"><h1>${salam()}, ${esc(S.me.nama.split(',')[0])}</h1><span class="chip role">${esc(S.me.peran)}</span></div><p>${tglPanjang()}</p></div></div>
    <div class="grid g-main">
      <div class="stack" style="gap:24px">
        ${hero}
        <div class="grid g-4">
          ${kpi('Total Paket', st.total, `+${st.baru} minggu ini`, 'archive', '')}
          ${kpi('Draf', st.draf, 'Sedang disusun', 'file-pen-line', 't-warn')}
          ${kpi('Final', st.final, isKepsek() ? 'Menunggu tinjauan' : 'Siap diajukan', 'circle-check', 't-ok')}
          ${kpi('Disetujui', st.ok, 'Tervalidasi Kepsek', 'badge-check', 't-navy')}
        </div>
        <div class="card"><div class="card-head"><div><h3>Paket Perangkat per Kelas</h3><p>Distribusi status perangkat ajar Kelas 1 hingga Kelas 6</p></div></div>
          <div id="chKelas" class="sc-box" style="height:280px"></div></div>
        <div class="card flush"><div class="card-head" style="padding:20px 24px 0"><h3>Aktivitas Terbaru</h3><button class="btn-link" data-go="arsip">Lihat semua</button></div>
          ${akt.length ? `<div class="table-wrap"><table class="table respon"><thead><tr><th>Paket</th><th>Fase</th><th>Status</th><th class="num">Waktu</th></tr></thead><tbody>
          ${akt.map(p => `<tr class="click" data-go="editor" data-params='${esc(JSON.stringify({ id: p.id_paket }))}'><td class="full"><div class="cell-title">${esc(singkat(p.mapel))} · Semester ${esc(p.semester)}</div><div class="cell-sub">${esc(p.id_paket)} · Kelas ${esc(p.kelas)}${isGuru() ? '' : ' · ' + esc(p.namaPembuat || '')}</div></td>
            <td data-l="Fase">Fase ${esc(p.fase)}</td><td data-l="Status">${chipStatus(statusTampil(p))}</td><td data-l="Waktu" class="num muted nowrap">${relatif(p.updated)}</td></tr>`).join('')}</tbody></table></div>`
          : UI.kosong('archive', 'Belum ada aktivitas', 'Paket yang dibuat akan muncul di sini.')}</div>
      </div>
      <div class="stack" style="gap:24px;align-content:start">
        ${bisaGenerate() ? `<div class="card"><div class="card-head"><h3>Lanjutkan Generate</h3><span class="muted small">${lanjut.length} aktif</span></div>
          ${lanjut.length ? `<div class="stack" style="gap:12px">${lanjut.map(p => { const n = jumlahSelesai(p); return `<div class="card" style="padding:16px;background:var(--surface-2);box-shadow:none">
            <div class="row between" style="flex-wrap:nowrap;align-items:flex-start"><div><b>${esc(singkat(p.mapel))} · Kelas ${esc(p.kelas)}</b><div class="muted small" style="margin-top:2px">Tahap ${Math.min(6, n + 1)} dari 6${p.status === 'Gagal' ? ' · <span style="color:var(--bad)">gagal</span>' : ''}</div></div>
            <button class="btn btn-ghost btn-sm" data-act="lanjutkanRun" data-id="${esc(p.id_paket)}">Lanjutkan${ic('arrow-right', 'sm')}</button></div>
            <div class="progress sm" style="margin-top:12px"><span style="width:${Math.round(n / 6 * 100)}%"></span></div></div>`; }).join('')}</div>`
          : `<div class="muted">Tidak ada generate yang tertunda.</div>`}</div>` : ''}
        <div class="card"><div class="card-head"><h3>Ringkasan Cerdas</h3><span class="chip ai">${ic('sparkles')}Insight</span></div>
          <div class="insight">${wawasan(A).map(t => `<div>${ic('sparkle')}<span>${t}</span></div>`).join('')}</div></div>
        <div class="card"><h3>6 Dokumen Terhubung</h3><p class="muted" style="margin:6px 0 14px">Setiap paket perangkat ajar mencakup komponen standar Kurikulum Merdeka:</p>
          <div class="doc-list">${JENIS.map(j => `<div class="di"><span class="ic">${ic('file-text', 'sm')}</span><b>${LABEL[j]}</b><span class="muted small">${SUB_JENIS[j]}</span></div>`).join('')}</div></div>
      </div>
    </div>`;
  },
  sesudah() { chartKelas('chKelas', S.d.arsip || [], innerWidth < 600); }
};
function heroArt() { return `<div class="hero-art" aria-hidden="true"><div style="left:40px;top:10px;width:120px;height:150px"></div><div style="left:20px;top:28px;width:120px;height:150px"></div><div style="left:0;top:46px;width:120px;height:150px"></div></div>`; }
ACT.lanjutkanRun = el => { go('progres', { id: el.dataset.id }); RUN.mulai(el.dataset.id); };

/* ================================ GENERATE ================================ */
function genState() {
  const g = S.gen;
  const faseBoleh = f => isAdmin() || FASE_KELAS[f].some(k => S.me.kelas.includes(k));
  if (!g.fase || !faseBoleh(g.fase)) g.fase = ['B', 'A', 'C'].find(faseBoleh) || 'B';
  const kelasOpsi = FASE_KELAS[g.fase].filter(k => isAdmin() || S.me.kelas.includes(k));
  if (!kelasOpsi.includes(g.kelas)) g.kelas = kelasOpsi[0];
  const mapelOpsi = (S.d.mapel || []).filter(m => (isAdmin() ? num(m['jp_k' + g.kelas]) > 0 : S.me.mapel.includes(m.nama))).map(m => m.nama);
  if (isGuru()) S.me.mapel.forEach(m => { if (!mapelOpsi.includes(m)) mapelOpsi.push(m); });
  if (!mapelOpsi.includes(g.mapel)) { g.mapel = mapelOpsi[0] || ''; g.jp = null; }
  if (!['1', '2'].includes(g.semester)) g.semester = new Date().getMonth() >= 6 ? '1' : '2';
  if (!g.jp) g.jp = num(mapelInfo(g.mapel)['jp_k' + g.kelas], 4) || 4;
  LS.set('gen', g);
  return { g, faseBoleh, kelasOpsi, mapelOpsi };
}
function cpUntuk(fase, kelas, mapel) { return (S.d.cp || []).filter(c => c.fase === fase && c.mapel === mapel && (!c.kelas || c.kelas.split(/[,;]/).map(s => s.trim()).includes(String(kelas)))); }
PAGES.generate = {
  judul: 'Generate Perangkat', crumb: 'Generate Perangkat',
  render() {
    const { g, faseBoleh, kelasOpsi, mapelOpsi } = genState(), cps = cpUntuk(g.fase, g.kelas, g.mapel), me = mingguEfektif(g.semester);
    const desk = { A: 'Fondasi literasi, numerasi dasar, dan pengenalan lingkungan sekitar.', B: 'Penguatan konsep, pemecahan masalah, dan bernalar kritis.', C: 'Pendalaman abstraksi, analisis data, dan persiapan jenjang lanjut.' };
    const cpEl = {}; cps.forEach(c => (cpEl[c.elemen] = cpEl[c.elemen] || []).push(c));
    const siap = g.mapel && cps.length && me > 0;
    return `<div class="page-head"><div><div class="eyebrow">Perencanaan pembelajaran otomatis</div><h1>Generate Perangkat Otomatis</h1><p>Pilih Fase terlebih dahulu. Pilihan kelas, mapel, dan CP akan menyesuaikan.</p></div></div>
    <div class="stack" style="gap:28px">
      <section><div class="row" style="margin-bottom:14px"><span class="chip s-Disetujui" style="width:28px;height:28px;padding:0;justify-content:center">1</span><h3>Pilih Fase</h3></div>
        <div class="grid g-3">${['A', 'B', 'C'].map(f => `<button class="fase-card ${g.fase === f ? 'on' : ''}" data-act="genFase" data-f="${f}" ${faseBoleh(f) ? '' : 'disabled title="Bukan kelas yang Anda ampu"'} aria-pressed="${g.fase === f}">
          ${g.fase === f ? `<span class="cek">${ic('circle-check')}</span>` : ''}<div class="huruf">${f}</div><div><h3>Fase ${f}</h3><div class="muted">Kelas ${FASE_KELAS[f].join('–')}</div>
          <div class="muted small" style="margin-top:6px">${desk[f]}</div></div></button>`).join('')}</div></section>
      <section><div class="row" style="margin-bottom:14px"><span class="chip s-Disetujui" style="width:28px;height:28px;padding:0;justify-content:center">2</span><h3>Konteks Pembelajaran</h3></div>
        <div class="card"><div class="grid g-2" style="gap:20px 24px">
          <div class="field"><label>Kelas</label><div class="seg" role="radiogroup">${FASE_KELAS[g.fase].map(k => `<button class="${g.kelas === k ? 'on' : ''}" data-act="genKelas" data-k="${k}" ${kelasOpsi.includes(k) ? '' : 'disabled'} role="radio" aria-checked="${g.kelas === k}">Kelas ${k}</button>`).join('')}</div></div>
          <div class="field"><label for="gMapel">Mata Pelajaran</label><div class="input-ic">${ic('library')}<select class="select" id="gMapel" data-ch="genMapel">${mapelOpsi.length ? mapelOpsi.map(m => `<option ${m === g.mapel ? 'selected' : ''}>${esc(m)}</option>`).join('') : '<option value="">— Tidak ada mapel diampu —</option>'}</select></div></div>
          <div class="field"><label>Semester</label><div class="grid g-2" style="gap:12px">${['1', '2'].map(s => `<button class="radio-card ${g.semester === s ? 'on' : ''}" data-act="genSem" data-s="${s}" role="radio" aria-checked="${g.semester === s}"><span class="rc-dot"></span><div><b>Semester ${s}</b><span>${s === '1' ? 'Ganjil' : 'Genap'}</span></div></button>`).join('')}</div></div>
          <div class="field"><label for="gJp">JP per Minggu</label><div class="row"><div class="stepper"><button data-act="genJp" data-d="-1" aria-label="Kurangi">${ic('minus')}</button><input id="gJp" type="number" min="1" max="12" value="${g.jp}" data-ch="genJpIn" aria-label="JP per minggu"><button data-act="genJp" data-d="1" aria-label="Tambah">${ic('plus')}</button></div><span class="hint muted small">Terisi otomatis dari data mapel, dapat diubah</span></div></div>
        </div>
        <div class="row" style="margin-top:18px"><span class="chip ${me ? 'outline' : 's-Gagal'}">${ic('calendar-days')}${me} minggu efektif di Semester ${g.semester}</span><span class="chip outline">${ic('clock-3')}${g.jp * me} JP tersedia</span><span class="chip outline">TA ${esc(S.d.sekolah.tahun_ajaran)}</span></div></div></section>
      <div class="card"><div class="card-head"><div class="row">${ic('book-open-text')}<h3>Capaian Pembelajaran Resmi</h3></div><span class="chip s-info">Master CP · Fase ${g.fase} · ${esc(singkat(g.mapel))}</span></div>
        ${cps.length ? `<div class="accordion">${Object.keys(cpEl).map((el, i) => `<div class="acc-item"><button class="acc-head" data-act="acc" aria-expanded="${i === 0}">${esc(el)}<span class="spacer"></span><span class="chip code">${cpEl[el].map(c => esc(c.id_cp)).join(', ')}</span>${ic(i === 0 ? 'chevron-up' : 'chevron-down')}</button>
          <div class="acc-body" ${i === 0 ? '' : 'hidden'}>${cpEl[el].map(c => esc(c.teks_cp)).join('<br><br>')}</div></div>`).join('')}</div>
          <div class="muted small" style="margin-top:10px">${ic('shield-check', 'sm')} AI hanya menerima teks CP ini dan wajib merujuk id_cp-nya.</div>`
        : UI.kosong('book-x', 'CP belum tersedia', `Master CP untuk ${esc(g.mapel || 'mapel ini')} Fase ${g.fase} belum diisi.${isAdmin() ? '' : ' Hubungi Operator Sekolah.'}`, isAdmin() ? `<button class="btn btn-ghost" data-go="cp">${ic('plus')}Tambah CP</button>` : '')}</div>
      <div class="card"><div class="card-head"><h3>Dokumen yang akan dibuat</h3><span class="muted small">6 dokumen · paket lengkap</span></div>
        <div class="doc-list">${JENIS.map(j => `<div class="di"><span class="ic">${ic(j === 'PROMES' ? 'calendar-range' : 'file-text', 'sm')}</span><b>${LABEL_PANJANG[j]}</b><span class="mono muted">A4 ${ORIENTASI[j] === 'landscape' ? 'Landscape' : 'Portrait'}</span></div>`).join('')}</div></div>
    </div>
    <div class="stickybar"><span class="muted">${ic('clock-3', 'sm')} Estimasi 2–4 menit · tiap tahap tersimpan otomatis</span><span class="spacer"></span>
      <button class="btn btn-ghost" data-act="kembali">Batal</button>
      <button class="btn btn-primary btn-lg" data-act="genMulai" ${siap ? '' : 'disabled'}>${ic('sparkles')}Generate Otomatis</button></div>`;
  }
};
Object.assign(ACT, {
  kembali: () => kembali(),
  acc: el => { const b = el.nextElementSibling, buka = b.hidden; b.hidden = !buka; el.setAttribute('aria-expanded', buka); const ik = el.querySelector('svg.lucide:last-child'); if (ik) ik.outerHTML = ic(buka ? 'chevron-up' : 'chevron-down'); },
  genFase: el => { S.gen.fase = el.dataset.f; S.gen.kelas = null; S.gen.jp = null; render(true); },
  genKelas: el => { S.gen.kelas = el.dataset.k; S.gen.jp = null; render(true); },
  genMapel: el => { S.gen.mapel = el.value; S.gen.jp = null; render(true); },
  genSem: el => { S.gen.semester = el.dataset.s; render(true); },
  genJp: el => { S.gen.jp = Math.max(1, Math.min(12, num(S.gen.jp, 4) + num(el.dataset.d))); render(true); },
  genJpIn: el => { S.gen.jp = Math.max(1, Math.min(12, Math.round(num(el.value, 4)))); render(true); },
  genMulai: el => UI.sibuk(el, async () => {
    if (RUN.st && RUN.st.aktif) return UI.toast('Masih ada rantai AI yang berjalan. Tunggu selesai atau jeda dulu.', 'warn');
    const g = S.gen; let r = await API('paket.mulai', { fase: g.fase, kelas: g.kelas, mapel: g.mapel, semester: g.semester, jp: g.jp });
    if (!r.success) return UI.toast(r.message, 'bad');
    if (r.data.sudahAda) {
      const p = r.data.paket, pilih = await UI.konfirmasi(`Paket <b>${esc(p.mapel)} Kelas ${esc(p.kelas)} Semester ${esc(p.semester)}</b> sudah ada (${jumlahSelesai(p)}/6 dokumen, status ${esc(p.status)}).<br>Lanjutkan paket tersebut atau buat paket baru?`, { judul: 'Paket sudah ada', ok: 'Buat paket baru', batal: 'Buka paket lama' });
      if (!pilih) { go(p.status === 'Proses' || p.status === 'Gagal' ? 'progres' : 'editor', { id: p.id_paket }); if (p.status === 'Proses' || p.status === 'Gagal') RUN.mulai(p.id_paket); return; }
      r = await API('paket.mulai', { fase: g.fase, kelas: g.kelas, mapel: g.mapel, semester: g.semester, jp: g.jp, baru: true });
      if (!r.success) return UI.toast(r.message, 'bad');
    }
    const p = r.data.paket; p.namaPembuat = S.me.nama; p.updated = new Date().toISOString(); p.penyedia = [];
    S.d.arsip = [p].concat((S.d.arsip || []).filter(x => x.id_paket !== p.id_paket));   // optimistic
    S.paket[p.id_paket] = { paket: p, meta: r.data.meta, dok: Object.fromEntries(JENIS.map(j => [j, { status: 'Antre', isi: {} }])), validasi: [], bolehUbah: true };
    go('progres', { id: p.id_paket }); RUN.mulai(p.id_paket);
  })
});

/* ======================== RANTAI AI (RUN) + PROGRES ========================
 * Frontend menjalankan 6 tahap berurutan; tiap tahap = 1 panggilan server (aman dari batas 6 menit).
 * Tetap berjalan walau pengguna pindah halaman; chip "AI menyusun x/6" tampil di bilah atas. */
const RUN = {
  st: null,
  async muatDetail(id, paksa) {
    if (S.paket[id] && !paksa) return S.paket[id];
    const r = await API('paket.detail', { id_paket: id });
    if (!r.success) { UI.toast(r.message, 'bad'); return null; }
    S.paket[id] = r.data; simpanPaketSesi(); return r.data;
  },
  async mulai(id, op = {}) {
    if (this.st && this.st.aktif) { if (this.st.id !== id) UI.toast('Rantai AI lain sedang berjalan.', 'warn'); return; }
    const det = await this.muatDetail(id, !S.paket[id] || op.segar); if (!det) return;
    const lama = this.st && this.st.id === id ? this.st : null;
    this.st = { id, aktif: true, jeda: false, mulai: Date.now(), ms: lama ? lama.ms : {}, prov: lama ? lama.prov : {}, cek: lama ? lama.cek : {}, peringatan: lama ? lama.peringatan : [], failover: '', galat: null, tahapKe: 1, sedang: null, bagian: null };
    if (op.ulangGagal) JENIS.forEach(j => { if (det.dok[j].status === 'Gagal') det.dok[j].status = 'Antre'; });
    this.loop();
  },
  jeda() { if (this.st) { this.st.jeda = true; UI.toast('Rantai akan dijeda setelah tahap ini selesai.', 'info'); this.segar(); } },
  segar() { if (S.page === 'progres') render(true); renderShell(); },
  async loop() {
    const st = this.st, det = S.paket[st.id];
    while (!st.jeda) {
      const j = JENIS.find(x => !SELESAI.includes(det.dok[x].status));
      if (!j) break;
      if (det.dok[j].status === 'Gagal' && !st.coba) { st.galat = { message: det.dok[j].catatan || 'Tahap gagal.', jenis: j }; break; }
      st.coba = false;
      const bagian = j === 'RPM' && det.dok.RPM.status === 'Proses' ? num(((det.dok.RPM.isi || {})._progres || {}).bagianSelesai, 0) : 0;
      st.sedang = j; st.tahapKe = JENIS.indexOf(j) + 1; det.dok[j].status = 'Proses'; this.segar();
      const t0 = Date.now(), r = await API('paket.tahap', { id_paket: st.id, jenis: j, bagian });
      st.ms[j] = (st.ms[j] || 0) + (Date.now() - t0);
      const gagalSblm = (r.data ? r.data.percobaan : r.percobaan || []).filter(x => !x.ok);
      if (gagalSblm.length) { const f = gagalSblm[0], ok = (r.data && r.data.penyedia) || ''; st.failover = `${f.penyedia} ${/429|kuota|quota|limit/i.test(f.pesan || '') ? 'kuota habis' : 'gagal'}${ok ? ', beralih ke ' + ok : ''}`; }
      if (!r.success) {
        det.dok[j].status = 'Gagal'; det.dok[j].catatan = r.message; st.galat = { message: r.message, jenis: j, percobaan: r.percobaan || [], validasi: r.validasi || [] };
        UI.toast(LABEL[j] + ': ' + r.message, 'bad'); break;
      }
      const d = r.data; det.dok[j] = Object.assign(det.dok[j], { status: d.status, isi: d.isi, penyedia: d.penyedia, model: d.model, updated: new Date().toISOString() });
      if (j === 'PROTA' && det.dok.ATP && d.peringatan.some(w => /ATP ikut/.test(w))) this.muatDetail(st.id, true);
      st.prov[j] = d.penyedia + (d.model && d.penyedia !== 'Sistem' ? ' · ' + d.model : '');
      st.cek[j] = d.cek || []; st.peringatan = st.peringatan.concat(d.peringatan || []).slice(-8);
      if (j === 'RPM') st.bagian = { n: d.bagian, total: d.totalBagian };
      if (d.validasi) det.validasi = d.validasi;
      (d.ditandai || []).forEach(x => { if (det.dok[x]) det.dok[x].isi._perluPerbarui = true; });
    }
    st.aktif = false; st.sedang = null;
    const semua = JENIS.every(x => SELESAI.includes(det.dok[x].status));
    if (semua) { UI.toast('6 dokumen selesai disusun. Periksa di Editor sebelum diajukan.', 'ai'); this.muatDetail(st.id, true).then(() => this.segar()); }
    segarkan(true); this.segar();
  }
};
ACT.runJeda = () => RUN.jeda();
ACT.runLanjut = el => { RUN.st && (RUN.st.coba = true); RUN.mulai(el.dataset.id || S.params.id, { ulangGagal: true }); };
function ringkasPratinjau(j, isi) {
  isi = isi || {};
  const t = (h, rows) => `<div class="table-wrap" style="border:1px solid var(--line);border-radius:8px"><table class="table"><thead><tr>${h.map(x => `<th>${x}</th>`).join('')}</tr></thead><tbody>${rows.join('') || `<tr><td colspan="${h.length}" class="muted">Kosong</td></tr>`}</tbody></table></div>`;
  const dim = a => (a || []).map(d => `<span class="chip s-info" style="margin:2px">${esc(d)}</span>`).join('');
  if (j === 'CPTP') return t(['No', 'CP', 'Tujuan Pembelajaran', 'Materi'], (isi.baris || []).map((b, i) => `<tr><td>${i + 1}</td><td><span class="chip code">${esc(b.id_cp)}</span></td><td>${esc(b.tujuan_pembelajaran)}</td><td class="muted">${esc(b.lingkup_materi)}</td></tr>`));
  if (j === 'ATP') return t(['No', 'Kode TP', 'Tujuan Pembelajaran', 'JP', 'Dimensi'], (isi.tp || []).map((b, i) => `<tr><td>${i + 1}</td><td><span class="chip code">${esc(b.kode)}</span></td><td>${esc(b.rumusan)}</td><td class="num"><b>${b.jp} JP</b></td><td>${dim(b.dimensi)}</td></tr>`));
  if (j === 'PROTA') return t(['Kode', 'Tujuan Pembelajaran', 'Semester', 'JP'], (isi.baris || []).map(b => `<tr><td><span class="chip code">${esc(b.kode)}</span></td><td>${esc(b.tp)}</td><td>${esc(b.semester)}</td><td class="num">${b.jp}</td></tr>`));
  if (j === 'PROMES') return t(['Kode', 'JP', 'Sebaran minggu'], (isi.baris || []).map(b => `<tr><td><span class="chip code">${esc(b.kode)}</span></td><td class="num">${b.jp}</td><td class="muted small">${Object.keys(b.sebaran || {}).map(k => k.replace('|', ' m') + ': ' + b.sebaran[k]).join(' · ')}</td></tr>`));
  if (j === 'KKTP') return t(['Kode', 'Pendekatan', 'Instrumen'], (isi.kktp || []).map(b => `<tr><td><span class="chip code">${esc(b.kode)}</span></td><td>${esc(b.pendekatan)}</td><td class="muted">${esc(b.instrumen)}</td></tr>`));
  return t(['Pertemuan', 'TP', 'Judul', 'Menit'], (isi.rpm || []).map(b => `<tr><td>${b.pertemuan}</td><td><span class="chip code">${esc(b.kode_tp)}</span></td><td>${esc(b.judul)}</td><td class="num">${b.alokasi_menit}</td></tr>`));
}
PAGES.progres = {
  judul: 'Progres Rantai AI', crumb: 'Generate — Progres Rantai AI',
  render(el) {
    const id = S.params.id || (RUN.st && RUN.st.id);
    if (!id) return UI.kosong('loader', 'Tidak ada rantai AI yang berjalan', 'Mulai dari halaman Generate Perangkat.', `<button class="btn btn-primary" data-go="generate">${ic('sparkles')}Generate Perangkat</button>`);
    const det = S.paket[id];
    if (!det) { RUN.muatDetail(id).then(d => d && S.page === 'progres' && render(true)); return `<div class="card"><div class="skel" style="height:24px;width:40%"></div><div class="skel" style="height:200px;margin-top:16px"></div></div>`; }
    const p = det.paket, st = RUN.st && RUN.st.id === id ? RUN.st : null, aktif = st && st.aktif;
    const selesai = JENIS.filter(j => SELESAI.includes(det.dok[j].status)).length;
    const persen = Math.round((selesai + (aktif && st.sedang === 'RPM' && st.bagian ? st.bagian.n / st.bagian.total : aktif ? .4 : 0)) / 6 * 100);
    const sisa = Math.max(0, 6 - selesai), est = sisa ? '± ' + Math.max(1, Math.round(sisa * 25 / 60)) + ' menit lagi' : 'Selesai';
    const terakhir = [...JENIS].reverse().find(j => SELESAI.includes(det.dok[j].status));
    const galat = (st && st.galat) || (JENIS.find(j => det.dok[j].status === 'Gagal') ? { jenis: JENIS.find(j => det.dok[j].status === 'Gagal'), message: det.dok[JENIS.find(j => det.dok[j].status === 'Gagal')].catatan } : null);
    const cek = st ? [].concat(...Object.values(st.cek)) : [], validasi = det.validasi || [];
    const item = j => {
      const s = det.dok[j].status, done = SELESAI.includes(s), run = s === 'Proses' && aktif && st.sedang === j, fail = s === 'Gagal';
      const sub = done ? (det.dok[j].penyedia || (st && st.prov[j]) || 'Selesai') + (st && st.ms[j] ? ' · ' + Math.round(st.ms[j] / 1000) + ' dtk' : '')
        : run ? (j === 'RPM' && st.bagian ? `Menyusun pertemuan · bagian ${st.bagian.n + 1}/${st.bagian.total}` : (j === 'PROMES' ? 'Menyebar JP ke kalender…' : 'Menyusun dengan ' + ((S.d.ai || {}).penyedia || 'AI') + '…'))
        : fail ? 'Gagal — lihat detail di bawah' : j === 'RPM' && s === 'Proses' ? 'Terjeda di tengah — tekan Lanjutkan' : 'Menunggu ' + LABEL[JENIS[JENIS.indexOf(j) - 1]] ;
      return `<div class="chain-item ${done ? 'done' : run ? 'run' : fail ? 'fail' : ''}"><div class="chain-dot">${done ? ic('check', 'sm') : run ? '<span class="spin" style="color:var(--ai)"></span>' : fail ? ic('x', 'sm') : JENIS.indexOf(j) + 1}</div>
        <div><b>${LABEL[j]}</b><div class="sub">${esc(sub)}</div></div><div>${chipStatus(done ? 'Final' === s ? 'Final' : 'Selesai' : run ? 'Proses' : s)}</div></div>`.replace('s-Selesai', 's-info');
    };
    return `<div class="card" style="margin-bottom:24px"><h1>Progres Rantai AI Perangkat Ajar</h1>
      <p class="muted" style="margin:6px 0 12px">Penyusunan otomatis berurutan dari Analisis CP–TP hingga Rencana Pembelajaran Mendalam (RPM).</p>
      <div class="row" style="margin-bottom:16px"><span class="chip s-info">Fase ${esc(p.fase)}</span><span class="chip outline">Kelas ${esc(p.kelas)}</span><span class="chip outline">${esc(singkat(p.mapel))}</span><span class="chip outline">Semester ${esc(p.semester)}</span><span class="chip outline">${esc((det.meta || {}).jp || '-')} JP/minggu</span><span class="chip code">${esc(p.id_paket)}</span></div>
      <div class="row between small"><b>Tahap ${Math.min(6, selesai + (aktif ? 1 : 0)) || 1} dari 6 · ${persen}%</b><span class="muted">${aktif ? 'Estimasi selesai ' + est : selesai === 6 ? 'Semua dokumen selesai' : 'Terjeda'}</span></div>
      <div class="progress" style="margin-top:8px"><span style="width:${persen}%"></span></div></div>
    <div class="grid" style="grid-template-columns:minmax(0,380px) minmax(0,1fr);align-items:start" id="progGrid">
      <div class="card"><div class="card-head"><h3>Tahapan Generasi</h3><span class="muted small">6 langkah</span></div>
        ${st && st.failover ? `<div class="banner ai" style="margin-bottom:12px">${ic('zap')}<div>${esc(st.failover)}</div></div>` : ''}
        <div class="chain">${JENIS.map(item).join('')}</div></div>
      <div class="stack" style="gap:24px">
        ${galat ? `<div class="card" style="border-color:var(--bad-strong)"><div class="banner bad">${ic('alert-octagon')}<div><b>${LABEL[galat.jenis]} gagal.</b> ${esc(galat.message || '')}
          ${(galat.percobaan || []).length ? `<div class="small" style="margin-top:8px">${galat.percobaan.map(x => `• ${esc(x.penyedia)} (${esc(x.model)}): ${x.ok ? 'berhasil' : esc(x.pesan || 'gagal')}`).join('<br>')}</div>` : ''}</div></div>
          <div class="row" style="margin-top:14px"><button class="btn btn-ai" data-act="runLanjut" data-id="${esc(id)}">${ic('rotate-cw')}Coba lagi tahap ini</button><button class="btn btn-ghost" data-go="editor" data-params='${esc(JSON.stringify({ id, tab: galat.jenis }))}'>${ic('pencil')}Isi manual di Editor</button></div></div>` : ''}
        <div class="card"><div class="card-head"><div><h3>Pratinjau: ${terakhir ? LABEL[terakhir] : '—'}</h3><div class="muted small">${terakhir ? 'Selesai ' + jam(det.dok[terakhir].updated) : 'Belum ada dokumen selesai'}</div></div>${terakhir === 'ATP' ? `<span class="chip outline">${(det.dok.ATP.isi.tp || []).length} Tujuan Pembelajaran</span>` : ''}</div>
          ${terakhir ? ringkasPratinjau(terakhir, det.dok[terakhir].isi) : ''}
          ${aktif ? `<div class="shimmer" style="margin-top:16px"><div class="row" style="color:var(--ai-ink)">${ic('sparkles')}<b>AI sedang menyusun ${LABEL[st.sedang] || ''}…</b></div><i style="width:62%"></i><i></i><i style="width:78%"></i></div>` : ''}</div>
        <div class="card"><h3 style="margin-bottom:14px">Validasi Otomatis</h3><div class="cek-list">${(cek.length ? cek : validasi).map(c => `<div class="${c.ok === true ? 'ok' : c.ok === 'warn' ? 'warn' : 'bad'}">${ic(c.ok === true ? 'circle-check' : c.ok === 'warn' ? 'alert-triangle' : 'circle-x')}<span>${esc(c.teks)}</span></div>`).join('') || '<div class="muted">Hasil validasi muncul setelah tiap tahap selesai.</div>'}
          ${st && st.peringatan.length ? `<details style="margin-top:6px"><summary class="muted small" style="cursor:pointer">${st.peringatan.length} catatan penyesuaian</summary><div class="small muted" style="margin-top:6px;line-height:1.6">${st.peringatan.map(esc).join('<br>')}</div></details>` : ''}</div></div>
        <div class="banner plain">${ic('save')}<div>Setiap tahap tersimpan otomatis. Jika koneksi terputus, buka paket ini lagi lalu tekan <b>Lanjutkan</b>.</div></div>
      </div></div>
    <div class="stickybar"><span class="spacer"></span>
      ${aktif ? `<button class="btn btn-ghost" data-act="runJeda" ${st.jeda ? 'disabled' : ''}>${ic('pause')}${st.jeda ? 'Menjeda…' : 'Jeda'}</button>` : selesai < 6 && !galat ? `<button class="btn btn-ai" data-act="runLanjut" data-id="${esc(id)}">${ic('play')}Lanjutkan</button>` : ''}
      <button class="btn ${selesai === 6 ? 'btn-primary' : 'btn-ghost'}" data-go="editor" data-params='${esc(JSON.stringify({ id }))}' ${aktif && selesai === 0 ? 'disabled' : ''}>${ic('file-pen-line')}Buka Editor</button></div>`;
  },
  sesudah() { const g = $('#progGrid'); if (g && innerWidth < 1024) g.style.gridTemplateColumns = 'minmax(0,1fr)'; }
};

/* ================================== ARSIP ================================== */
PAGES.arsip = {
  judul: 'Arsip Paket', crumb: 'Arsip Paket',
  render() {
    const F = S.filter, A = (S.d.arsip || []).filter(p => (!F.fase || p.fase === F.fase) && (!F.kelas || p.kelas === F.kelas) && (!F.mapel || p.mapel === F.mapel) && (!F.semester || p.semester === F.semester) && (!F.status || statusTampil(p) === F.status)
      && (!F.q || (p.mapel + ' ' + p.id_paket + ' ' + (p.namaPembuat || '')).toLowerCase().includes(F.q.toLowerCase())));
    const sel = (k, opts, lbl) => `<select class="select" data-ch="filter" data-k="${k}" aria-label="${lbl}"><option value="">${lbl}</option>${opts.map(o => `<option value="${esc(o[0])}" ${F[k] === o[0] ? 'selected' : ''}>${esc(o[1])}</option>`).join('')}</select>`;
    const mapelAda = [...new Set((S.d.arsip || []).map(p => p.mapel))];
    return `<div class="page-head"><div><h1>Arsip Paket</h1><p>${isGuru() ? 'Paket milik Anda dan paket guru lain yang sudah disetujui.' : 'Semua paket perangkat ajar sekolah.'}</p></div>${bisaGenerate() ? `<button class="btn btn-primary" data-go="generate">${ic('sparkles')}Generate Baru</button>` : ''}</div>
    <div class="card" style="padding:16px;margin-bottom:16px"><div class="grid" style="grid-template-columns:2fr repeat(5,minmax(0,1fr));gap:10px" id="fGrid">
      <div class="input-ic">${ic('search')}<input class="input" placeholder="Cari mapel, ID, atau guru…" value="${esc(F.q || '')}" data-on="filterQ" aria-label="Cari"></div>
      ${sel('fase', ['A', 'B', 'C'].map(f => [f, 'Fase ' + f]), 'Semua Fase')}${sel('kelas', ['1', '2', '3', '4', '5', '6'].map(k => [k, 'Kelas ' + k]), 'Semua Kelas')}
      ${sel('mapel', mapelAda.map(m => [m, singkat(m)]), 'Semua Mapel')}${sel('semester', [['1', 'Semester 1'], ['2', 'Semester 2']], 'Semua Semester')}
      ${sel('status', ['Proses', 'Gagal', 'Draf', 'Dikembalikan', 'Final', 'Disetujui'].map(s => [s, s]), 'Semua Status')}</div></div>
    <div class="card flush">${A.length ? `<div class="table-wrap"><table class="table respon"><thead><tr><th>Paket</th><th>Fase</th>${isGuru() ? '' : '<th>Guru</th>'}<th>Dokumen</th><th>Status</th><th>Diperbarui</th><th class="tight"></th></tr></thead><tbody>
      ${A.map(p => `<tr class="click" data-go="${p.status === 'Proses' || p.status === 'Gagal' ? 'progres' : 'editor'}" data-params='${esc(JSON.stringify({ id: p.id_paket }))}'>
        <td class="full"><div class="cell-title">${esc(singkat(p.mapel))} · Kelas ${esc(p.kelas)} · Semester ${esc(p.semester)}</div><div class="cell-sub">${esc(p.id_paket)} · TA ${esc(p.ta)}</div></td>
        <td data-l="Fase">Fase ${esc(p.fase)}</td>${isGuru() ? '' : `<td data-l="Guru">${esc(p.namaPembuat || '')}</td>`}
        <td data-l="Dokumen"><span class="dots" title="${jumlahSelesai(p)}/6 selesai">${JENIS.map(j => `<i class="${esc((p.dok[j] || {}).status || '')}" title="${LABEL[j]}: ${esc((p.dok[j] || {}).status || 'Antre')}"></i>`).join('')}</span> <span class="muted small">${jumlahSelesai(p)}/6</span></td>
        <td data-l="Status">${chipStatus(statusTampil(p))}</td><td data-l="Diperbarui" class="muted nowrap">${relatif(p.updated)}</td>
        <td class="tight"><button class="icon-btn" data-act="arsipMenu" data-id="${esc(p.id_paket)}" aria-label="Aksi paket">${ic('more-vertical')}</button></td></tr>`).join('')}</tbody></table></div>`
      : UI.kosong('archive', 'Tidak ada paket', Object.values(F).some(Boolean) ? 'Coba ubah filter pencarian.' : 'Belum ada paket perangkat ajar.', bisaGenerate() ? `<button class="btn btn-primary" data-go="generate">${ic('sparkles')}Generate Perangkat</button>` : '')}</div>`;
  },
  sesudah() { if (innerWidth < 1024) $('#fGrid').style.gridTemplateColumns = innerWidth < 640 ? '1fr 1fr' : 'repeat(3,1fr)'; if (innerWidth < 640) $('#fGrid').firstElementChild.style.gridColumn = '1/-1'; }
};
Object.assign(ACT, {
  filter: el => { S.filter[el.dataset.k] = el.value; LS.set('filter', S.filter); render(true); },
  filterQ: debounce(el => { S.filter.q = el.value; LS.set('filter', S.filter); render(true); const i = $('[data-on="filterQ"]'); if (i) { i.focus(); i.setSelectionRange(i.value.length, i.value.length); } }, 250),
  arsipMenu: (el, e) => {
    e.stopPropagation();
    const p = S.d.arsip.find(x => x.id_paket === el.dataset.id), milik = isAdmin() || p.pembuat === S.me.email;
    const items = [{ label: 'Buka di Editor', ic: 'file-pen-line', fn: () => go('editor', { id: p.id_paket }) }, { label: 'Pratinjau & Cetak', ic: 'printer', fn: () => go('cetak', { id: p.id_paket }) }];
    if (milik && bisaGenerate() && jumlahSelesai(p) < 6) items.push({ label: 'Lanjutkan generate', ic: 'play', fn: () => { go('progres', { id: p.id_paket }); RUN.mulai(p.id_paket, { ulangGagal: true }); } });
    if (milik && bisaGenerate() && (isAdmin() || p.status !== 'Disetujui')) items.push({ label: 'Hapus paket', ic: 'trash-2', bad: true, fn: () => hapusPaket(p) });
    UI.menu(el, items);
  }
});
async function hapusPaket(p) {
  if (!(await UI.konfirmasi(`Hapus paket <b>${esc(p.mapel)} Kelas ${esc(p.kelas)} Semester ${esc(p.semester)}</b> beserta 6 dokumennya? Tindakan ini tidak dapat dibatalkan.`, { bahaya: true, ok: 'Hapus paket' }))) return;
  const cadangan = S.d.arsip.slice(); S.d.arsip = S.d.arsip.filter(x => x.id_paket !== p.id_paket); delete S.paket[p.id_paket];
  if (S.page === 'editor') go('arsip'); else render(true);
  const r = await API('paket.hapus', { id_paket: p.id_paket });
  if (!r.success) { S.d.arsip = cadangan; render(true); return UI.toast(r.message, 'bad'); }
  simpanCache(); UI.toast('Paket dihapus.');
}

/* ================================= LAPORAN ================================= */
PAGES.laporan = {
  judul: 'Laporan', crumb: 'Laporan Sebaran',
  render() {
    const F = S.lap || (S.lap = { ta: S.d.sekolah.tahun_ajaran, sem: '', fase: '' });
    const A = (S.d.arsip || []).filter(p => (!F.ta || p.ta === F.ta) && (!F.sem || p.semester === F.sem) && (!F.fase || p.fase === F.fase));
    const tas = [...new Set([S.d.sekolah.tahun_ajaran].concat((S.d.arsip || []).map(p => p.ta)))].filter(Boolean);
    const target = 80, mapelStat = (S.d.mapel || []).map(m => {
      const kel = ['1', '2', '3', '4', '5', '6'].filter(k => num(m['jp_k' + k]) > 0 && (!F.fase || FASE_KELAS[F.fase].includes(k)));
      const sems = F.sem ? [F.sem] : ['1', '2'], total = kel.length * sems.length;
      const ada = kel.reduce((a, k) => a + sems.filter(s => A.some(p => p.mapel === m.nama && p.kelas === k && p.semester === s && jumlahSelesai(p) === 6)).length, 0);
      return { nama: m.nama, total, ada, persen: total ? Math.round(ada / total * 100) : 0 };
    }).filter(m => m.total);
    const rows = A.slice().sort((a, b) => a.kelas - b.kelas || a.mapel.localeCompare(b.mapel));
    S.lapRows = rows;
    return `<div class="page-head"><div><h1>Laporan Sebaran Perangkat Ajar</h1><p>Pantau kelengkapan dan status persetujuan perangkat ajar per kelas dan mata pelajaran di ${esc(S.d.sekolah.nama_sekolah)}.</p></div></div>
    <div class="card" style="padding:16px;margin-bottom:24px"><div class="row">
      <select class="select" style="width:auto" data-ch="lapF" data-k="ta" aria-label="Tahun ajaran">${tas.map(t => `<option ${F.ta === t ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select>
      <select class="select" style="width:auto" data-ch="lapF" data-k="sem" aria-label="Semester"><option value="">Semua Semester</option><option value="1" ${F.sem === '1' ? 'selected' : ''}>Semester 1</option><option value="2" ${F.sem === '2' ? 'selected' : ''}>Semester 2</option></select>
      <select class="select" style="width:auto" data-ch="lapF" data-k="fase" aria-label="Fase"><option value="">Semua Fase</option>${['A', 'B', 'C'].map(f => `<option value="${f}" ${F.fase === f ? 'selected' : ''}>Fase ${f}</option>`).join('')}</select>
      <span class="spacer"></span><button class="btn btn-ghost" data-act="lapExcel">${ic('sheet')}Unduh Excel</button><button class="btn btn-ghost" data-act="lapPdf">${ic('file-down')}Unduh PDF</button></div></div>
    <div class="grid g-2" style="margin-bottom:24px">
      <div class="card"><div class="card-head"><h3>Paket per Kelas berdasarkan Status</h3></div><div id="chLap" class="sc-box" style="height:280px"></div></div>
      <div class="card"><div class="card-head"><div><h3>Kelengkapan per Mata Pelajaran</h3><p class="small">Kombinasi kelas–semester dengan paket 6 dokumen lengkap</p></div><span class="muted small nowrap">Target: ${target}%</span></div>
        <div class="stack" style="gap:16px">${mapelStat.map(m => `<div class="bar-row"><div class="row"><span>${esc(singkat(m.nama))}</span><span class="${m.persen < target ? '' : 'muted'}" style="${m.persen < 50 ? 'color:var(--ai-ink);font-weight:600' : ''}">${m.persen}% <span class="muted small">(${m.ada}/${m.total})</span></span></div>
          <div class="progress ${m.persen < 50 ? 'ai' : ''}"><span style="width:${m.persen}%"></span></div></div>`).join('') || '<div class="muted">Belum ada data mapel.</div>'}</div></div></div>
    <div class="card flush"><div class="card-head" style="padding:20px 24px 0"><h3>Kelengkapan per Kelas &amp; Mapel</h3><span class="muted small">${rows.length} paket</span></div>
      ${rows.length ? `<div class="table-wrap"><table class="table respon"><thead><tr><th>Kelas</th><th>Guru</th><th>Mapel</th><th>Sem</th>${JENIS.map(j => `<th style="text-align:center">${LABEL[j].replace('Analisis ', '')}</th>`).join('')}<th>% Lengkap</th><th>Status</th></tr></thead><tbody>
      ${rows.map(p => { const n = jumlahSelesai(p), pr = Math.round(n / 6 * 100); return `<tr class="click" data-go="editor" data-params='${esc(JSON.stringify({ id: p.id_paket }))}'><td data-l="Kelas"><b>Kelas ${esc(p.kelas)}</b></td>
        <td data-l="Guru"><div class="row" style="flex-wrap:nowrap"><span class="avatar sm ${warnaAvatar(p.pembuat)}">${esc(inisial(p.namaPembuat))}</span>${esc(p.namaPembuat || '')}</div></td><td data-l="Mapel">${esc(singkat(p.mapel))}</td><td data-l="Semester">${esc(p.semester)}</td>
        ${JENIS.map(j => `<td data-l="${LABEL[j]}" style="text-align:center">${SELESAI.includes((p.dok[j] || {}).status) ? `<span style="color:var(--ok)">${ic('circle-check', 'sm')}</span>` : '<span class="muted">—</span>'}</td>`).join('')}
        <td data-l="% Lengkap"><div class="row" style="flex-wrap:nowrap"><div class="progress sm ${pr < 50 ? 'ai' : ''}" style="width:90px"><span style="width:${pr}%"></span></div><span class="mono">${pr}%</span></div></td><td data-l="Status">${chipStatus(statusTampil(p))}</td></tr>`; }).join('')}</tbody></table></div>`
      : UI.kosong('bar-chart-3', 'Tidak ada data', 'Belum ada paket untuk filter ini.')}</div>`;
  },
  sesudah() { const F = S.lap; chartKelas('chLap', (S.d.arsip || []).filter(p => (!F.ta || p.ta === F.ta) && (!F.sem || p.semester === F.sem) && (!F.fase || p.fase === F.fase)), innerWidth < 600); }
};
Object.assign(ACT, {
  lapF: el => { S.lap[el.dataset.k] = el.value; render(true); },
  lapExcel: el => UI.sibuk(el, async () => {
    const X = await muatXlsx(); if (!X) return;
    const data = (S.lapRows || []).map(p => Object.assign({ Kelas: p.kelas, Guru: p.namaPembuat, Mapel: p.mapel, Semester: p.semester, 'Tahun Ajaran': p.ta }, Object.fromEntries(JENIS.map(j => [LABEL[j], (p.dok[j] || {}).status || 'Antre'])), { 'Lengkap (%)': Math.round(jumlahSelesai(p) / 6 * 100), Status: statusTampil(p) }));
    const wb = X.utils.book_new(); X.utils.book_append_sheet(wb, X.utils.json_to_sheet(data), 'Kelengkapan');
    X.writeFile(wb, 'Laporan_Sebaran_Perangkat_' + String(S.lap.ta).replace('/', '-') + '.xlsx'); UI.toast('Excel diunduh.');
  }),
  lapPdf: () => {
    const sk = S.d.sekolah, rows = S.lapRows || [];
    const html = `<div class="paper landscape"><div class="doc">${kopHtml()}<h1 class="dt">LAPORAN SEBARAN PERANGKAT AJAR</h1><div class="dsub">Tahun Ajaran ${esc(S.lap.ta)}${S.lap.sem ? ' · Semester ' + S.lap.sem : ''}${S.lap.fase ? ' · Fase ' + S.lap.fase : ''}</div>
      <table><thead><tr><th>No</th><th>Kelas</th><th>Guru</th><th>Mapel</th><th>Sem</th>${JENIS.map(j => `<th>${LABEL[j]}</th>`).join('')}<th>%</th><th>Status</th></tr></thead><tbody>
      ${rows.map((p, i) => `<tr><td class="n">${i + 1}</td><td class="n">${esc(p.kelas)}</td><td>${esc(p.namaPembuat)}</td><td>${esc(p.mapel)}</td><td class="n">${esc(p.semester)}</td>${JENIS.map(j => `<td class="c">${SELESAI.includes((p.dok[j] || {}).status) ? '✓' : '–'}</td>`).join('')}<td class="n">${Math.round(jumlahSelesai(p) / 6 * 100)}%</td><td>${esc(statusTampil(p))}</td></tr>`).join('')}</tbody></table>
      ${ttdHtml({ guru: false })}</div></div>`;
    cetakHtml(html, 'landscape');
  }
});

/* =============================== PERSETUJUAN =============================== */
PAGES.persetujuan = {
  judul: 'Persetujuan', crumb: 'Persetujuan Perangkat Ajar',
  render() {
    const Q = menungguPersetujuan().slice().sort((a, b) => a.updated < b.updated ? -1 : 1);
    if (!Q.length) return `<div class="page-head"><div><h1>Persetujuan Perangkat Ajar</h1></div></div><div class="card">${UI.kosong('clipboard-check', 'Tidak ada paket menunggu', 'Semua paket yang diajukan guru sudah ditinjau.', `<button class="btn btn-ghost" data-go="arsip">${ic('archive')}Lihat Arsip</button>`)}</div>`;
    let i = Math.max(0, Math.min(Q.length - 1, num(S.params.i, 0))); const p = Q[i], det = S.paket[p.id_paket], tab = S.params.tab || 'ATP';
    if (!det) RUN.muatDetail(p.id_paket).then(() => S.page === 'persetujuan' && render(true));
    const val = det ? det.validasi || [] : [];
    return `<div class="page-head"><div><h1>Persetujuan Perangkat Ajar</h1></div></div>
    <div class="card" style="padding:16px 20px;margin-bottom:20px"><div class="row" style="flex-wrap:nowrap"><span class="kpi-ic" style="background:var(--info-soft);color:var(--info)">${ic('hourglass')}</span><b style="flex:1">Paket ${i + 1} dari ${Q.length} menunggu</b>
      <button class="btn btn-ghost btn-icon btn-sm" data-act="persNav" data-d="-1" ${i ? '' : 'disabled'} aria-label="Sebelumnya">${ic('chevron-left')}</button><button class="btn btn-ghost btn-icon btn-sm" data-act="persNav" data-d="1" ${i < Q.length - 1 ? '' : 'disabled'} aria-label="Berikutnya">${ic('chevron-right')}</button></div>
      <div class="progress sm" style="margin-top:12px"><span style="width:${Math.round((i + 1) / Q.length * 100)}%"></span></div></div>
    <div class="grid g-main" style="grid-template-columns:minmax(0,1fr) 360px;align-items:start" id="persGrid">
      <div><div class="tabs" style="margin-bottom:16px">${JENIS.map(j => `<button class="tab ${tab === j ? 'on' : ''}" data-act="persTab" data-j="${j}">${LABEL[j]}</button>`).join('')}</div>
        <div class="paper-wrap" id="paperWrap">${det ? `<div class="paper-scale">${paperHtml(det, tab, { semuaRpm: true })}</div>` : '<div class="skel" style="height:520px"></div>'}</div></div>
      <div class="card" style="position:sticky;top:calc(var(--top-h) + 16px)"><div class="card-head"><h3>Detail Paket</h3>${chipStatus('Menunggu')}</div>
        <div class="kv"><div><small>Fase</small><b>Fase ${esc(p.fase)}</b></div><div><small>Kelas</small><b>Kelas ${esc(p.kelas)}</b></div><div><small>Mapel</small><b>${esc(singkat(p.mapel))}</b></div><div><small>Semester</small><b>Semester ${esc(p.semester)}</b></div>
          <div><small>Guru</small><div class="row" style="flex-wrap:nowrap"><span class="avatar sm ${warnaAvatar(p.pembuat)}">${esc(inisial(p.namaPembuat))}</span><b>${esc(p.namaPembuat)}</b></div></div><div><small>Diajukan</small><b>${tglPendek(p.updated)}, ${jam(p.updated)}</b></div>
          <div style="grid-column:1/-1"><small>Penyedia AI</small><div class="row" style="margin-top:4px">${(p.penyedia || []).map(x => `<span class="chip s-info">${esc(x)}</span>`).join('') || '<span class="muted">Manual</span>'}</div></div></div>
        <div class="banner ok" style="margin:18px 0;display:block"><div class="cek-list">${val.map(c => `<div class="${c.ok === true ? 'ok' : c.ok === 'warn' ? 'warn' : 'bad'}">${ic(c.ok === true ? 'circle-check' : 'alert-triangle')}<span>${esc(c.teks)}</span></div>`).join('') || '<span class="muted">Memuat validasi…</span>'}</div></div>
        <div class="field"><label for="catKs">Catatan untuk Guru <span class="muted">(wajib bila dikembalikan)</span></label><textarea class="textarea" id="catKs" placeholder="Tulis masukan atau catatan perbaikan…"></textarea></div>
        <div class="stack" style="gap:10px;margin-top:16px"><button class="btn btn-primary btn-lg btn-block" data-act="persSetujui" data-id="${esc(p.id_paket)}">${ic('check')}Setujui Paket</button>
          <button class="btn btn-danger-ghost btn-block" data-act="persKembali" data-id="${esc(p.id_paket)}">${ic('undo-2')}Kembalikan ke Guru</button>
          <button class="btn btn-link" data-go="cetak" data-params='${esc(JSON.stringify({ id: p.id_paket, jenis: tab }))}'>${ic('printer', 'sm')}Buka pratinjau penuh</button></div></div></div>`;
  },
  sesudah() { if (innerWidth < 1180 && $('#persGrid')) $('#persGrid').style.gridTemplateColumns = 'minmax(0,1fr)'; pasPaper(); }
};
Object.assign(ACT, {
  persNav: el => { S.params.i = num(S.params.i) + num(el.dataset.d); render(true); },
  persTab: el => { S.params.tab = el.dataset.j; render(true); },
  persSetujui: el => UI.sibuk(el, async () => {
    const id = el.dataset.id, cat = $('#catKs').value.trim();
    const r = await API('paket.setujui', { id_paket: id, catatan: cat });
    if (!r.success) return UI.toast(r.message, 'bad');
    const p = S.d.arsip.find(x => x.id_paket === id); if (p) { p.status = 'Disetujui'; JENIS.forEach(j => p.dok[j] && (p.dok[j].status = 'Disetujui')); p.updated = new Date().toISOString(); }
    delete S.paket[id]; UI.toast(r.message); simpanCache(); renderShell(); render(true); segarkan(true);
  }),
  persKembali: el => UI.sibuk(el, async () => {
    const id = el.dataset.id, cat = $('#catKs').value.trim();
    if (cat.length < 5) { $('#catKs').focus(); return UI.toast('Tulis catatan perbaikan untuk guru terlebih dahulu.', 'warn'); }
    const r = await API('paket.kembalikan', { id_paket: id, catatan: cat });
    if (!r.success) return UI.toast(r.message, 'bad');
    const p = S.d.arsip.find(x => x.id_paket === id); if (p) { p.status = 'Draf'; p.catatan = cat; JENIS.forEach(j => p.dok[j] && p.dok[j].status === 'Final' && (p.dok[j].status = 'Draf')); }
    delete S.paket[id]; UI.toast(r.message); simpanCache(); renderShell(); render(true); segarkan(true);
  })
});

/* ============================ DATA SEKOLAH & KALENDER ============================ */
PAGES.sekolah = {
  judul: 'Data Sekolah', crumb: 'Administrasi / Data Sekolah & Kalender',
  render() {
    const E = S.edSk || (S.edSk = { sk: clone(S.d.sekolah), kal: {}, mapel: clone(S.d.mapel), sem: '1', kotor: {} });
    const sk = E.sk, ta = sk.tahun_ajaran;
    if (!E.kal[ta + '|' + E.sem]) {
      const ada = (S.d.kalender || []).filter(k => k.tahun_ajaran === ta && String(k.semester) === E.sem);
      E.kal[ta + '|' + E.sem] = BULAN_SEM[E.sem].map(b => [1, 2, 3, 4, 5].map(m => { const x = ada.find(k => k.bulan === b && +k.minggu_ke === m); return { bulan: b, minggu_ke: m, status: x ? x.status : 'Libur', keterangan: x ? x.keterangan : '' }; }));
    }
    const kal = E.kal[ta + '|' + E.sem], efektif = [].concat(...kal).filter(x => x.status === 'Efektif').length;
    const f = (k, lbl, op = {}) => `<div class="field" ${op.full ? 'style="grid-column:1/-1"' : ''}><label for="sk_${k}">${lbl}</label>${op.area ? `<textarea class="textarea" id="sk_${k}" data-on="skIn" data-k="${k}" rows="2">${esc(sk[k])}</textarea>` : `<input class="input ${op.mono ? 'mono' : ''}" id="sk_${k}" data-on="skIn" data-k="${k}" value="${esc(sk[k])}" ${op.ph ? `placeholder="${op.ph}"` : ''}>`}${op.hint ? `<span class="hint">${op.hint}</span>` : ''}</div>`;
    return `<div class="page-head"><div><h1>Data Sekolah &amp; Kalender</h1><p>Kelola identitas resmi sekolah untuk kop perangkat ajar, kalender minggu efektif, dan JP per minggu tiap mata pelajaran.</p></div></div>
    <div class="stack" style="gap:24px">
    <div class="card"><div class="card-head"><div><h3>Identitas Sekolah</h3><p>Informasi pokok satuan pendidikan dan kop surat resmi.</p></div><span class="chip code">NPSN ${esc(sk.npsn)}</span></div>
      <div class="grid g-2" style="gap:18px 24px">${f('npsn', 'NPSN', { mono: true, hint: '8 digit angka' })}${f('nama_sekolah', 'Nama Sekolah')}${f('alamat', 'Alamat', { full: true, area: true })}
        ${f('kepala_sekolah', 'Kepala Sekolah')}${f('nip_kepsek', 'NIP Kepala Sekolah', { mono: true })}${f('kop_instansi', 'Baris atas kop (instansi)', { ph: 'PEMERINTAH KABUPATEN … · DINAS PENDIDIKAN' })}${f('tempat_ttd', 'Tempat penandatanganan', { ph: 'mis. Pondok Kelor' })}
        <div class="field"><label for="sk_tahun_ajaran">Tahun Ajaran Aktif</label><select class="select" id="sk_tahun_ajaran" data-ch="skIn" data-k="tahun_ajaran">${taOpsi(ta).map(t => `<option ${t === ta ? 'selected' : ''}>${t}</option>`).join('')}</select></div>
        <div class="field"><label>Logo Sekolah</label><label class="upload" for="logoIn">${ic('upload-cloud')}<span>Seret logo atau klik untuk unggah · PNG/JPG maks 1 MB</span><input type="file" id="logoIn" accept="image/png,image/jpeg,image/webp" hidden data-ch="skLogo"></label></div>
      </div>
      <div class="eyebrow" style="margin-top:20px">Pratinjau kop surat</div>
      <div class="kop-prev" id="kopPrev">${kopPreview(sk)}</div></div>
    <div class="card"><div class="card-head"><div><h3>Kalender Pendidikan · TA ${esc(ta)}</h3><p>Tetapkan status tiap minggu untuk perhitungan otomatis minggu efektif (Prota & Promes).</p></div>
      <div class="seg" style="width:260px">${['1', '2'].map(s => `<button class="${E.sem === s ? 'on' : ''}" data-act="skSem" data-s="${s}">Semester ${s}</button>`).join('')}</div></div>
      <div class="table-wrap" style="border:1px solid var(--line);border-radius:8px"><table class="table cal"><thead><tr><th>Bulan</th>${[1, 2, 3, 4, 5].map(m => `<th style="text-align:center">Minggu ${m}</th>`).join('')}</tr></thead><tbody>
      ${kal.map((row, bi) => `<tr><td><b>${row[0].bulan}</b></td>${row.map((c, mi) => `<td><select class="select st-${c.status}" data-ch="skKal" data-b="${bi}" data-m="${mi}" aria-label="${c.bulan} minggu ${c.minggu_ke}">${['Efektif', 'Libur', 'PTS', 'PAS'].map(s => `<option ${s === c.status ? 'selected' : ''}>${s}</option>`).join('')}</select></td>`).join('')}</tr>`).join('')}</tbody></table></div>
      <div class="row" style="margin-top:16px"><span class="chip s-Final">● Efektif</span><span class="chip s-Antre">● Libur</span><span class="chip s-info">● PTS</span><span class="chip" style="background:#F3E8FF;color:#7E22CE">● PAS</span><span class="spacer"></span><span class="chip s-Final" style="height:32px;font-weight:600">${ic('calendar-check')}Minggu efektif: ${efektif}</span></div></div>
    <div class="card"><div class="card-head"><div><h3>Mata Pelajaran &amp; JP per Minggu</h3><p>JP otomatis terisi di halaman Generate dan masih dapat diubah guru.</p></div><button class="btn btn-ghost btn-sm" data-act="mpTambah">${ic('plus', 'sm')}Tambah mapel</button></div>
      <div class="table-wrap"><table class="table edit"><thead><tr><th>Kode</th><th>Nama Mapel</th><th>Singkatan</th>${[1, 2, 3, 4, 5, 6].map(k => `<th style="text-align:center">K${k}</th>`).join('')}<th></th></tr></thead><tbody>
      ${E.mapel.map((m, i) => `<tr><td><input class="input mono" style="width:90px" value="${esc(m.kode)}" data-on="mpIn" data-i="${i}" data-k="kode"></td><td><input class="input" value="${esc(m.nama)}" data-on="mpIn" data-i="${i}" data-k="nama"></td><td><input class="input" style="width:130px" value="${esc(m.singkatan)}" data-on="mpIn" data-i="${i}" data-k="singkatan"></td>
        ${[1, 2, 3, 4, 5, 6].map(k => `<td><input class="input" type="number" min="0" max="12" style="width:58px;text-align:center" value="${esc(m['jp_k' + k])}" data-on="mpIn" data-i="${i}" data-k="jp_k${k}" aria-label="JP kelas ${k}"></td>`).join('')}
        <td><button class="icon-btn" data-act="mpHapus" data-i="${i}" aria-label="Hapus mapel">${ic('trash-2', 'sm')}</button></td></tr>`).join('')}</tbody></table></div></div>
    </div>
    <div class="stickybar"><span class="muted">${Object.keys(E.kotor).length ? ic('circle-dot', 'sm') + ' Ada perubahan belum disimpan' : 'Semua perubahan tersimpan'}</span><span class="spacer"></span>
      <button class="btn btn-ghost" data-act="skBatal">Batal</button><button class="btn btn-primary" data-act="skSimpan">${ic('save')}Simpan Perubahan</button></div>`;
  }
};
function taOpsi(ta) { const y = +String(ta || '').slice(0, 4) || new Date().getFullYear(); return [y - 1, y, y + 1].map(a => a + '/' + (a + 1)); }
function kopPreview(sk) {
  return `${sk.logo_data ? `<img src="${esc(sk.logo_data)}" alt="Logo">` : `<span class="ph">${ic('image')}</span>`}<div style="flex:1"><div class="k1">${esc(sk.kop_instansi || '')}</div><div class="k2">${esc(sk.nama_sekolah || '')}</div><div class="k3">${esc(sk.alamat || '')} · NPSN: ${esc(sk.npsn || '')}</div></div>`;
}
Object.assign(ACT, {
  skIn: el => { const E = S.edSk; E.sk[el.dataset.k] = el.value; E.kotor.sk = 1; $('#kopPrev').innerHTML = kopPreview(E.sk); ikon(); if (el.dataset.k === 'tahun_ajaran') render(true); },
  skSem: el => { S.edSk.sem = el.dataset.s; render(true); },
  skKal: el => { const E = S.edSk, row = E.kal[E.sk.tahun_ajaran + '|' + E.sem]; row[+el.dataset.b][+el.dataset.m].status = el.value; E.kotor['kal' + E.sem] = 1; render(true); },
  mpIn: el => { const E = S.edSk; E.mapel[+el.dataset.i][el.dataset.k] = el.value; E.kotor.mapel = 1; },
  mpTambah: () => { S.edSk.mapel.push({ kode: '', nama: '', singkatan: '', jp_k1: 0, jp_k2: 0, jp_k3: 0, jp_k4: 0, jp_k5: 0, jp_k6: 0 }); S.edSk.kotor.mapel = 1; render(true); },
  mpHapus: el => { S.edSk.mapel.splice(+el.dataset.i, 1); S.edSk.kotor.mapel = 1; render(true); },
  skBatal: () => { S.edSk = null; render(true); },
  skLogo: el => {
    const f = el.files[0]; if (!f) return;
    if (f.size > 1024 * 1024) return UI.toast('Logo maksimal 1 MB.', 'warn');
    const rd = new FileReader(); rd.onload = () => {
      const img = new Image(); img.onload = () => {
        const s = 160, k = Math.min(s / img.width, s / img.height, 1), c = document.createElement('canvas'); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
        let data = c.toDataURL('image/png'); if (data.length > 44000) data = c.toDataURL('image/jpeg', .85);
        Object.assign(S.edSk.sk, { logo_data: data }); S.edSk.logoAsli = rd.result; S.edSk.logoMime = f.type; S.edSk.kotor.sk = 1;
        $('#kopPrev').innerHTML = kopPreview(S.edSk.sk); ikon(); UI.toast('Logo siap. Tekan Simpan Perubahan.', 'info');
      }; img.src = rd.result;
    }; rd.readAsDataURL(f);
  },
  skSimpan: el => UI.sibuk(el, async () => {
    const E = S.edSk; if (!Object.keys(E.kotor).length) return UI.toast('Tidak ada perubahan.', 'info');
    if (E.kotor.sk) {
      const d = Object.assign({}, E.sk); if (E.logoAsli) { d.logo_asli = E.logoAsli; d.logo_mime = E.logoMime; }
      const r = await API('sekolah.simpan', d); if (!r.success) return UI.toast(r.message, 'bad'); delete E.kotor.sk;
    }
    for (const s of ['1', '2']) if (E.kotor['kal' + s]) {
      const rows = [].concat(...E.kal[E.sk.tahun_ajaran + '|' + s]);
      const r = await API('kalender.simpan', { tahun_ajaran: E.sk.tahun_ajaran, semester: s, rows }); if (!r.success) return UI.toast(r.message, 'bad'); delete E.kotor['kal' + s];
    }
    if (E.kotor.mapel) { const r = await API('mapel.simpan', { rows: E.mapel }); if (!r.success) return UI.toast(r.message, 'bad'); delete E.kotor.mapel; }
    UI.toast('Perubahan disimpan.'); S.edSk = null; await segarkan(true); render(true);
  })
});

/* ================================ MASTER CP ================================ */
PAGES.cp = {
  judul: 'Master CP', crumb: 'Administrasi / Master CP',
  render() {
    const F = S.cpF || (S.cpF = { fase: '', mapel: '', q: '' }), mapel = [...new Set((S.d.mapel || []).map(m => m.nama).concat((S.d.cp || []).map(c => c.mapel)))];
    const L = (S.d.cp || []).filter(c => (!F.fase || c.fase === F.fase) && (!F.mapel || c.mapel === F.mapel) && (!F.q || (c.id_cp + ' ' + c.elemen + ' ' + c.teks_cp).toLowerCase().includes(F.q.toLowerCase())))
      .sort((a, b) => a.fase.localeCompare(b.fase) || a.mapel.localeCompare(b.mapel) || a.id_cp.localeCompare(b.id_cp));
    return `<div class="page-head"><div><h1>Master Capaian Pembelajaran</h1><p>Kelola referensi CP resmi sebagai dasar penyusunan perangkat ajar oleh AI.</p></div><div class="row"><button class="btn btn-ai" data-act="cpGenAI">${ic('sparkles')}Generate dengan AI</button><button class="btn btn-ghost" data-act="cpImpor">${ic('clipboard-paste')}Impor massal</button><button class="btn btn-primary" data-act="cpForm">${ic('plus')}Tambah CP</button></div></div>
    <div class="banner info" style="margin-bottom:16px">${ic('info')}<div><b>AI hanya memakai CP dari tabel ini.</b> Pastikan teks sesuai Keputusan Kepala BSKAP terbaru. CP bawaan setup hanyalah contoh ringkas — ganti dengan teks resmi.</div></div>
    <div class="card" style="padding:16px;margin-bottom:16px"><div class="grid" style="grid-template-columns:2fr 1fr 1fr;gap:10px" id="cpF">
      <div class="input-ic">${ic('search')}<input class="input" placeholder="Cari ID, elemen, atau isi CP…" value="${esc(F.q)}" data-on="cpQ" aria-label="Cari CP"></div>
      <select class="select" data-ch="cpFil" data-k="fase"><option value="">Semua Fase</option>${['A', 'B', 'C'].map(f => `<option value="${f}" ${F.fase === f ? 'selected' : ''}>Fase ${f}</option>`).join('')}</select>
      <select class="select" data-ch="cpFil" data-k="mapel"><option value="">Semua Mata Pelajaran</option>${mapel.map(m => `<option ${F.mapel === m ? 'selected' : ''}>${esc(m)}</option>`).join('')}</select></div></div>
    <div class="card flush">${L.length ? `<div class="table-wrap"><table class="table respon"><thead><tr><th>ID</th><th>Fase</th><th>Kelas</th><th>Mapel</th><th>Elemen</th><th>Teks CP</th><th class="tight"></th></tr></thead><tbody>
      ${L.map(c => `<tr class="click" data-act="cpForm" data-id="${esc(c.id_cp)}"><td data-l="ID" class="mono nowrap">${esc(c.id_cp)}</td><td data-l="Fase"><span class="chip ${c.fase === 'B' ? 's-info' : c.fase === 'C' ? 'ai' : 's-Draf'}">Fase ${esc(c.fase)}</span></td><td data-l="Kelas">${esc(c.kelas || FASE_KELAS[c.fase].join(' & '))}</td><td data-l="Mapel">${esc(c.mapel)}</td><td data-l="Elemen">${esc(c.elemen)}</td>
        <td class="full muted" style="max-width:420px">${esc(c.teks_cp.length > 150 ? c.teks_cp.slice(0, 150) + '…' : c.teks_cp)}</td><td class="tight">${ic('chevron-right', 'sm')}</td></tr>`).join('')}</tbody></table></div>`
      : UI.kosong('book-open-text', 'Tidak ada CP', 'Tambahkan CP resmi atau ubah filter.')}</div>`;
  },
  sesudah() { if (innerWidth < 768) $('#cpF').style.gridTemplateColumns = '1fr 1fr', $('#cpF').firstElementChild.style.gridColumn = '1/-1'; }
};
Object.assign(ACT, {
  cpQ: debounce(el => { S.cpF.q = el.value; render(true); const i = $('[data-on="cpQ"]'); i && (i.focus(), i.setSelectionRange(i.value.length, i.value.length)); }, 250),
  cpFil: el => { S.cpF[el.dataset.k] = el.value; render(true); },
  cpForm: el => {
    const c = el.dataset.id ? S.d.cp.find(x => x.id_cp === el.dataset.id) : { id_cp: '', fase: S.cpF.fase || 'B', kelas: '', mapel: S.cpF.mapel || (S.d.mapel[0] || {}).nama || '', elemen: '', teks_cp: '' };
    const mp = [...new Set((S.d.mapel || []).map(m => m.nama).concat(c.mapel ? [c.mapel] : []))];
    const d = UI.drawer({ judul: el.dataset.id ? 'Ubah CP' : 'Tambah CP', sub: el.dataset.id ? c.id_cp : 'CP resmi untuk satu elemen mata pelajaran', isi: `<form class="stack" id="fCp" style="gap:18px">
      <div class="grid g-2" style="gap:16px"><div class="field"><label>Fase</label><select class="select" name="fase">${['A', 'B', 'C'].map(f => `<option value="${f}" ${c.fase === f ? 'selected' : ''}>Fase ${f}</option>`).join('')}</select></div>
        <div class="field"><label>Kelas <span class="muted">(opsional)</span></label><input class="input" name="kelas" value="${esc(c.kelas)}" placeholder="Kosong = berlaku 2 kelas"></div></div>
      <div class="field"><label>Mata Pelajaran</label><select class="select" name="mapel">${mp.map(m => `<option ${m === c.mapel ? 'selected' : ''}>${esc(m)}</option>`).join('')}</select></div>
      <div class="field"><label>Elemen</label><input class="input" name="elemen" value="${esc(c.elemen)}" placeholder="mis. Bilangan" required></div>
      <div class="field"><label>ID CP <span class="muted">(kosongkan untuk otomatis)</span></label><input class="input mono" name="id_cp" value="${esc(c.id_cp)}" placeholder="CP-MAT-B-01"></div>
      <div class="field"><label>Teks CP</label><textarea class="textarea" name="teks_cp" rows="9" maxlength="4000" required data-on="cpHitung">${esc(c.teks_cp)}</textarea><span class="hint" id="cpHit" style="text-align:right">${c.teks_cp.length} / 4000 karakter</span></div></form>`,
      kaki: `${el.dataset.id ? `<button class="btn btn-danger-ghost" data-ya="hapus">${ic('trash-2')}Hapus</button><span class="spacer"></span>` : ''}<button class="btn btn-ghost" data-tutup>Batal</button><button class="btn btn-primary" data-ya="simpan">Simpan</button>` });
    d.el.querySelector('[data-ya="simpan"]').onclick = e => UI.sibuk(e.currentTarget, async () => {
      const fd = Object.fromEntries(new FormData($('#fCp'))); fd.id_lama = el.dataset.id || '';
      if (!fd.elemen.trim() || fd.teks_cp.trim().length < 20) return UI.toast('Elemen dan teks CP (min. 20 karakter) wajib diisi.', 'warn');
      const r = await API('cp.simpan', fd); if (!r.success) return UI.toast(r.message, 'bad');
      S.d.cp = S.d.cp.filter(x => x.id_cp !== (el.dataset.id || r.data.id_cp)).concat([r.data]); simpanCache(); d.tutup(); render(true); UI.toast(r.message);
    });
    const h = d.el.querySelector('[data-ya="hapus"]');
    if (h) h.onclick = async () => { if (!(await UI.konfirmasi(`Hapus CP <b>${esc(c.id_cp)}</b>? Paket yang sudah dibuat tidak terpengaruh.`, { bahaya: true, ok: 'Hapus' }))) return; const r = await API('cp.hapus', { id_cp: c.id_cp }); if (!r.success) return UI.toast(r.message, 'bad'); S.d.cp = S.d.cp.filter(x => x.id_cp !== c.id_cp); simpanCache(); d.tutup(); render(true); UI.toast(r.message); };
  },
  cpHitung: el => { $('#cpHit').textContent = el.value.length + ' / 4000 karakter'; },
  cpImpor: () => {
    const m = UI.modal({ judul: 'Impor Master CP massal', lebar: 'lg', sub: 'Salin dari Excel/Sheets dengan kolom berurutan: <span class="mono">id_cp · fase · kelas · mapel · elemen · teks_cp</span> (baris judul boleh ikut).',
      isi: `<textarea class="textarea mono" id="cpTsv" rows="12" placeholder="CP-MAT-B-01&#9;B&#9;&#9;Matematika&#9;Bilangan&#9;Peserta didik …"></textarea><div id="cpHasil" class="small muted" style="margin-top:10px"></div>`,
      kaki: `<button class="btn btn-ghost" data-tutup>Batal</button><button class="btn btn-ghost" data-x="pindai">${ic('scan-search')}Pindai</button><button class="btn btn-primary" data-x="impor">Impor</button>` });
    const baca = () => $('#cpTsv').value.split(/\r?\n/).map(l => l.split('\t')).filter(c => c.length >= 6 && !/^id_?cp$/i.test(c[0].trim())).map(c => ({ id_cp: c[0], fase: c[1], kelas: c[2], mapel: c[3], elemen: c[4], teks_cp: c.slice(5).join(' ') }));
    const jalan = dry => async e => UI.sibuk(e.currentTarget, async () => {
      const rows = baca(); if (!rows.length) return UI.toast('Tidak ada baris valid (6 kolom dipisah tab).', 'warn');
      const r = await API('cp.impor', { rows, dryRun: dry }); $('#cpHasil').innerHTML = esc(r.message) + (r.data && r.data.galat.length ? '<br>' + r.data.galat.map(esc).join('<br>') : '');
      if (r.success && !dry) { await segarkan(true); m.tutup(); render(true); UI.toast(r.message); }
    });
    m.el.querySelector('[data-x="pindai"]').onclick = e => jalan(true)(e); m.el.querySelector('[data-x="impor"]').onclick = e => jalan(false)(e);
  }
});

/* ------------------ Generate Master CP dengan AI (draf → diperiksa → disimpan) ------------------ */
const RUJUKAN_CP = 'Keputusan Kepala BSKAP Nomor 046/H/KR/2025 (Agama dan Budi Pekerti: perubahan Keputusan Kepala BKPDM Nomor 020 Tahun 2026)';
function mapelFase(f) { return (S.d.mapel || []).filter(m => FASE_KELAS[f].some(k => num(m['jp_k' + k]) > 0)).map(m => m.nama); }
ACT.cpGenAI = () => {
  if (!S.d.ai) return UI.toast('Belum ada penyedia AI aktif. Isi kunci API di menu Penyedia AI.', 'warn');
  const G = { fase: [S.cpF.fase || 'A'], mapel: null, hasil: [], log: [], jalan: false };
  const m = UI.modal({ judul: 'Generate Master CP dengan AI', lebar: 'lg', sub: 'Rujukan: ' + esc(RUJUKAN_CP), isi: '<div id="cgBody"></div>', kaki: '<div id="cgKaki" class="row" style="width:100%"></div>' });
  const semuaMapel = () => [...new Set([].concat(...G.fase.map(mapelFase)))];
  const gambar = () => {
    if (!G.mapel) G.mapel = semuaMapel();
    const ada = (f, mp) => (S.d.cp || []).some(c => c.fase === f && c.mapel === mp);
    const dipilih = G.hasil.filter(r => r.pilih).length;
    $('#cgBody').innerHTML = `
      <div class="banner warn" style="margin-bottom:16px">${ic('shield-alert')}<div><b>Hasil AI adalah draf.</b> AI dapat keliru mengutip rumusan resmi. Cocokkan setiap elemen dengan dokumen ${esc(RUJUKAN_CP)} sebelum disimpan — CP inilah satu-satunya sumber yang dipakai AI saat menyusun perangkat ajar.</div></div>
      ${G.hasil.length ? '' : `<div class="field"><label>Fase</label><div class="row">${['A', 'B', 'C'].map(f => `<button class="chip-toggle ${G.fase.includes(f) ? 'on' : ''}" data-cg-fase="${f}" ${G.jalan ? 'disabled' : ''}>Fase ${f} · Kelas ${FASE_KELAS[f].join('–')}</button>`).join('')}</div></div>
      <div class="field" style="margin-top:16px"><div class="row between"><label>Mata pelajaran</label><button class="btn-link" data-cg-semua>${G.mapel.length === semuaMapel().length ? 'Kosongkan' : 'Pilih semua'}</button></div>
        <div class="row">${semuaMapel().map(mp => `<button class="chip-toggle ${G.mapel.includes(mp) ? 'on' : ''}" data-cg-mapel="${esc(mp)}" ${G.jalan ? 'disabled' : ''}>${esc(singkat(mp))}${G.fase.some(f => ada(f, mp)) ? ' ·  ada' : ''}</button>`).join('') || '<span class="muted">Tidak ada mapel dengan JP > 0 pada fase ini.</span>'}</div>
        <span class="hint">Tanda “ada” = CP untuk mapel ini sudah tersimpan; elemen yang sama akan ditawarkan sebagai pembaruan (tidak dicentang otomatis).</span></div>`}
      ${G.log.length ? `<div class="stack" style="gap:6px;margin-top:16px">${G.log.map(l => `<div class="row small" style="flex-wrap:nowrap">${l.st === 'run' ? '<span class="spin" style="width:14px;height:14px;color:var(--ai)"></span>' : ic(l.st === 'ok' ? 'circle-check' : l.st === 'warn' ? 'alert-triangle' : 'circle-x', 'sm')}<span>${esc(l.teks)}</span></div>`).join('')}</div>` : ''}
      ${G.hasil.length ? `<div class="table-wrap" style="border:1px solid var(--line);border-radius:8px;margin-top:16px"><table class="table edit"><thead><tr><th class="tight"><input type="checkbox" data-cg-all ${dipilih === G.hasil.length ? 'checked' : ''} aria-label="Pilih semua"></th><th>ID</th><th>Fase / Mapel</th><th>Elemen</th><th>Teks CP (dapat disunting)</th></tr></thead><tbody>
        ${G.hasil.map((r, i) => `<tr><td><input type="checkbox" data-cg-pilih="${i}" ${r.pilih ? 'checked' : ''} aria-label="Simpan ${esc(r.elemen)}"></td>
          <td class="mono nowrap">${esc(r.id_cp)}<div style="margin-top:4px">${r.ada ? '<span class="chip s-Draf">Perbarui</span>' : '<span class="chip s-Final">Baru</span>'}${r.yakin ? '' : ' <span class="chip ai" title="AI tidak yakin rumusan persisnya">Periksa</span>'}</div></td>
          <td class="nowrap">Fase ${esc(r.fase)}<div class="muted small">${esc(singkat(r.mapel))}</div></td>
          <td style="min-width:150px"><input class="input" value="${esc(r.elemen)}" data-cg-el="${i}"></td>
          <td style="min-width:380px"><textarea class="textarea" rows="4" data-cg-teks="${i}">${esc(r.teks_cp)}</textarea>${r.ada ? `<details class="small muted" style="margin-top:4px"><summary style="cursor:pointer">Teks tersimpan saat ini</summary>${esc(r.teks_lama)}</details>` : ''}</td></tr>`).join('')}</tbody></table></div>` : ''}`;
    $('#cgKaki').innerHTML = G.hasil.length
      ? `<span class="muted small">${dipilih} dari ${G.hasil.length} elemen dipilih</span><span class="spacer"></span><button class="btn btn-ghost" data-cg-ulang ${G.jalan ? 'disabled' : ''}>Ulangi</button><button class="btn btn-primary" data-cg-simpan ${dipilih && !G.jalan ? '' : 'disabled'}>${ic('save')}Simpan ke Master CP</button>`
      : `<span class="muted small">${G.fase.length * 0 + G.mapel.length * G.fase.length ? 'Maks. ' + (G.mapel.length * G.fase.length) + ' panggilan AI, satu per mapel per fase' : ''}</span><span class="spacer"></span><button class="btn btn-ghost" data-tutup>Batal</button><button class="btn btn-ai" data-cg-mulai ${G.mapel.length && !G.jalan ? '' : 'disabled'}>${G.jalan ? '<span class="spin"></span>' : ic('sparkles')}Generate CP</button>`;
    ikon();
  };
  const el = m.el;
  el.addEventListener('click', async e => {
    const t = e.target.closest('[data-cg-fase],[data-cg-mapel],[data-cg-semua],[data-cg-mulai],[data-cg-simpan],[data-cg-ulang]'); if (!t || t.disabled) return;
    if (t.dataset.cgFase) { const f = t.dataset.cgFase; G.fase = G.fase.includes(f) ? G.fase.filter(x => x !== f) : G.fase.concat(f).sort(); if (!G.fase.length) G.fase = [f]; G.mapel = semuaMapel(); return gambar(); }
    if (t.dataset.cgMapel) { const mp = t.dataset.cgMapel; G.mapel = G.mapel.includes(mp) ? G.mapel.filter(x => x !== mp) : G.mapel.concat(mp); return gambar(); }
    if ('cgSemua' in t.dataset) { G.mapel = G.mapel.length === semuaMapel().length ? [] : semuaMapel(); return gambar(); }
    if ('cgUlang' in t.dataset) { G.hasil = []; G.log = []; return gambar(); }
    if ('cgMulai' in t.dataset) {
      G.jalan = true; G.log = [];
      const tugas = []; G.fase.forEach(f => G.mapel.filter(mp => mapelFase(f).includes(mp)).forEach(mp => tugas.push([f, mp])));
      for (const [f, mp] of tugas) {
        if (!el.isConnected) return;
        const L = { st: 'run', teks: `${singkat(mp)} Fase ${f}: AI menyusun…` }; G.log.push(L); gambar();
        const r = await API('cp.generate', { fase: f, mapel: mp });
        if (!r.success) { L.st = 'bad'; L.teks = `${singkat(mp)} Fase ${f}: ${r.message}`; continue; }
        const baru = r.data.rows.filter(x => !G.hasil.some(h => h.id_cp === x.id_cp));
        baru.forEach(x => { x.pilih = !x.ada; G.hasil.push(x); });
        L.st = r.data.rows.length ? 'ok' : 'warn';
        L.teks = `${singkat(mp)} Fase ${f}: ${r.data.rows.length} elemen · ${r.data.penyedia}` + (r.data.catatan ? ' — ' + r.data.catatan : '') + (r.data.rows.some(x => !x.yakin) ? ' (ada elemen bertanda Periksa)' : '');
      }
      G.jalan = false; return gambar();
    }
    if ('cgSimpan' in t.dataset) {
      const rows = G.hasil.filter(r => r.pilih).map(r => ({ id_cp: r.id_cp, fase: r.fase, kelas: r.kelas, mapel: r.mapel, elemen: r.elemen, teks_cp: r.teks_cp }));
      await UI.sibuk(t, async () => {
        const r = await API('cp.impor', { rows });
        if (!r.success) return UI.toast(r.message, 'bad');
        if (r.data.galat.length) UI.toast(r.data.galat.slice(0, 2).join(' · '), 'warn');
        await segarkan(true); m.tutup(); render(true); UI.toast(r.message);
      });
    }
  });
  el.addEventListener('change', e => {
    const t = e.target;
    if (t.dataset.cgPilih) { G.hasil[+t.dataset.cgPilih].pilih = t.checked; gambar(); }
    if ('cgAll' in t.dataset) { G.hasil.forEach(r => (r.pilih = t.checked)); gambar(); }
  });
  el.addEventListener('input', e => {
    const t = e.target;
    if (t.dataset.cgTeks) G.hasil[+t.dataset.cgTeks].teks_cp = t.value;
    if (t.dataset.cgEl) G.hasil[+t.dataset.cgEl].elemen = t.value;
  });
  gambar();
};

/* ================================= PENGGUNA ================================= */
PAGES.pengguna = {
  judul: 'Pengguna', crumb: 'Administrasi / Pengguna',
  render() {
    const q = (S.uQ || '').toLowerCase(), L = (S.d.pengguna || []).filter(u => !q || (u.nama + ' ' + u.email + ' ' + u.peran).toLowerCase().includes(q));
    const desk = u => u.peran === 'Guru' ? 'Kelas ' + (u.kelas_diampu || '-') : u.peran === 'Admin' ? 'Operator Sekolah' : 'Kepala Sekolah';
    return `<div class="page-head"><div><h1>Pengguna</h1><p>Kelola akun Admin, Kepala Sekolah, dan Guru beserta penugasan kelas dan mata pelajaran.</p></div><button class="btn btn-primary" data-act="uForm">${ic('user-plus')}Tambah Pengguna</button></div>
    <div class="card" style="padding:16px;margin-bottom:16px"><div class="input-ic" style="max-width:520px">${ic('search')}<input class="input" placeholder="Cari nama atau email pengguna…" value="${esc(S.uQ || '')}" data-on="uQ" aria-label="Cari pengguna"></div></div>
    <div class="card flush"><div class="table-wrap"><table class="table respon"><thead><tr><th>Nama</th><th>Email</th><th>Peran</th><th>Mapel diampu</th><th>PIN</th><th>Status</th></tr></thead><tbody>
    ${L.map(u => `<tr class="click" data-act="uForm" data-email="${esc(u.email)}"><td class="full"><div class="row" style="flex-wrap:nowrap"><span class="avatar ${u.peran === 'Admin' ? '' : warnaAvatar(u.email)}">${esc(inisial(u.nama))}</span><div><div class="cell-title">${esc(u.nama)}</div><div class="muted small">${esc(desk(u))}${u.nip ? ' · NIP ' + esc(u.nip) : ''}</div></div></div></td>
      <td data-l="Email" class="muted">${esc(u.email)}</td><td data-l="Peran"><span class="chip ${u.peran === 'Admin' ? 's-info' : u.peran === 'Guru' ? 'outline' : 'ai'}">${esc(u.peran)}</span></td><td data-l="Mapel" class="muted small">${esc(u.mapel_diampu || '—')}</td>
      <td data-l="PIN">${u.punyaPin ? `<span class="chip s-Final">${ic('key-round')}Diatur</span>` : '<span class="muted small">—</span>'}</td><td data-l="Status">${u.status === 'Aktif' ? '<span class="chip s-Final">Aktif</span>' : '<span class="chip s-Antre">Nonaktif</span>'}</td></tr>`).join('')}</tbody></table></div></div>`;
  }
};
Object.assign(ACT, {
  uQ: debounce(el => { S.uQ = el.value; render(true); const i = $('[data-on="uQ"]'); i && (i.focus(), i.setSelectionRange(i.value.length, i.value.length)); }, 250),
  uForm: el => {
    const lama = el.dataset.email ? S.d.pengguna.find(u => u.email === el.dataset.email) : null;
    const u = lama ? clone(lama) : { email: '', nama: '', peran: 'Guru', kelas_diampu: '', mapel_diampu: '', status: 'Aktif', nip: '' };
    u.kelas = (u.kelas_diampu || '').split(/[,;]/).map(s => s.trim()).filter(Boolean); u.mapel = (u.mapel_diampu || '').split(/[,;]/).map(s => s.trim()).filter(Boolean);
    const PER = { Admin: 'Kelola pengguna, data sekolah, Master CP, dan pengaturan penyedia AI.', 'Kepala Sekolah': 'Meninjau, menyetujui perangkat ajar guru, dan memantau laporan sekolah.', Guru: 'Menyusun perangkat ajar dengan AI sesuai kelas dan mata pelajaran diampu.' };
    const isi = () => `<form class="stack" id="fU" style="gap:18px" autocomplete="off">
      <div class="field"><label for="uNama">Nama Lengkap</label><input class="input" id="uNama" value="${esc(u.nama)}" placeholder="mis. Ratna Sari, S.Pd." required></div>
      <div class="field"><label for="uEmail">Email Google</label><input class="input" id="uEmail" type="email" value="${esc(u.email)}" placeholder="nama@guru.sd.belajar.id" required><span class="hint">Dipakai untuk masuk dengan akun Google atau PIN.</span></div>
      <div class="field"><label for="uNip">NIP <span class="muted">(opsional)</span></label><input class="input mono" id="uNip" value="${esc(u.nip || '')}"></div>
      <div class="field"><label>Peran</label><div class="stack" style="gap:10px">${Object.keys(PER).map(p => `<button type="button" class="radio-card ${u.peran === p ? 'on' : ''}" data-peran="${p}"><span class="rc-dot"></span><div><b>${p}</b><span>${PER[p]}</span></div></button>`).join('')}</div></div>
      ${u.peran === 'Guru' ? `<div class="field"><div class="row between"><label>Kelas Diampu</label><span class="hint">Pilih satu atau lebih</span></div><div class="row">${['1', '2', '3', '4', '5', '6'].map(k => `<button type="button" class="chip-toggle ${u.kelas.includes(k) ? 'on' : ''}" data-kelas="${k}">Kelas ${k}</button>`).join('')}</div></div>
      <div class="field"><div class="row between"><label>Mapel Diampu</label><span class="hint">Pilih mata pelajaran</span></div><div class="row">${(S.d.mapel || []).map(m => `<button type="button" class="chip-toggle ${u.mapel.includes(m.nama) ? 'on' : ''}" data-mapel="${esc(m.nama)}">${esc(m.singkatan || m.nama)}</button>`).join('')}</div></div>` : ''}
      <div class="field"><label for="uPin">PIN masuk <span class="muted">(${lama && lama.punyaPin ? 'kosongkan bila tidak diubah' : 'opsional, 6–8 angka'})</span></label><div class="row" style="flex-wrap:nowrap"><input class="input mono" id="uPin" inputmode="numeric" maxlength="8" placeholder="••••••"><button type="button" class="btn btn-ghost" data-pinacak>${ic('dices', 'sm')}Acak</button></div><span class="hint">Untuk akun Google di luar domain sekolah. Sampaikan PIN secara pribadi kepada pengguna.</span></div>
      <label class="row" style="justify-content:space-between"><span class="label">Status akun aktif</span><span class="switch"><input type="checkbox" id="uAktif" ${u.status !== 'Nonaktif' ? 'checked' : ''}><span></span></span></label></form>`;
    const d = UI.drawer({ judul: lama ? 'Ubah Pengguna' : 'Tambah Pengguna', sub: lama ? lama.email : 'Daftarkan akun baru ke ekosistem SI-PERAK AI.', isi: isi(),
      kaki: `${lama ? `<button class="btn btn-danger-ghost" data-x="hapus">${ic('trash-2')}Hapus</button><span class="spacer"></span>` : ''}<button class="btn btn-ghost" data-tutup>Batal</button><button class="btn btn-primary" data-x="simpan">Simpan</button>` });
    const body = d.el.querySelector('.drawer-body');
    const ambil = () => { u.nama = $('#uNama').value; u.email = $('#uEmail').value; u.nip = $('#uNip').value; u.pin = $('#uPin').value; u.status = $('#uAktif').checked ? 'Aktif' : 'Nonaktif'; };
    body.onclick = e => {
      const p = e.target.closest('[data-peran]'), k = e.target.closest('[data-kelas]'), m = e.target.closest('[data-mapel]');
      if (e.target.closest('[data-pinacak]')) { $('#uPin').value = String(Math.floor(100000 + Math.random() * 900000)); $('#uPin').type = 'text'; return; }
      if (!p && !k && !m) return; ambil();
      if (p) u.peran = p.dataset.peran;
      if (k) u.kelas = u.kelas.includes(k.dataset.kelas) ? u.kelas.filter(x => x !== k.dataset.kelas) : u.kelas.concat(k.dataset.kelas).sort();
      if (m) u.mapel = u.mapel.includes(m.dataset.mapel) ? u.mapel.filter(x => x !== m.dataset.mapel) : u.mapel.concat(m.dataset.mapel);
      const pin = u.pin; body.innerHTML = isi(); $('#uPin').value = pin || ''; ikon();
    };
    d.el.querySelector('[data-x="simpan"]').onclick = e => UI.sibuk(e.currentTarget, async () => {
      ambil();
      if (!u.nama.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(u.email.trim())) return UI.toast('Nama dan email valid wajib diisi.', 'warn');
      if (u.pin && !/^\d{6,8}$/.test(u.pin)) return UI.toast('PIN harus 6–8 angka.', 'warn');
      if (u.peran === 'Guru' && (!u.kelas.length || !u.mapel.length)) return UI.toast('Pilih kelas dan mapel yang diampu guru.', 'warn');
      const r = await API('pengguna.simpan', { email_lama: lama ? lama.email : '', email: u.email, nama: u.nama, nip: u.nip, peran: u.peran, kelas_diampu: u.kelas.join(', '), mapel_diampu: u.mapel.join(', '), status: u.status, pin: u.pin });
      if (!r.success) return UI.toast(r.message, 'bad');
      d.tutup(); UI.toast(r.message + (u.pin ? ' PIN: ' + u.pin : ''), 'ok'); await segarkan(true); render(true);
    });
    const h = d.el.querySelector('[data-x="hapus"]');
    if (h) h.onclick = async () => { if (!(await UI.konfirmasi(`Hapus akun <b>${esc(lama.nama)}</b> (${esc(lama.email)})? Paket buatannya tetap tersimpan di arsip.`, { bahaya: true, ok: 'Hapus' }))) return; const r = await API('pengguna.hapus', { email: lama.email }); if (!r.success) return UI.toast(r.message, 'bad'); d.tutup(); UI.toast(r.message); await segarkan(true); render(true); };
  }
});

/* =============================== PENYEDIA AI =============================== */
PAGES.ai = {
  judul: 'Penyedia AI', crumb: 'Administrasi / Penyedia AI',
  render() {
    return `<div class="page-head"><div><h1>Pengaturan Penyedia AI</h1><p>Atur urutan prioritas, kunci API, dan model aktif untuk pembuatan perangkat ajar otomatis. Kebutuhan aplikasi ini: <b>teks</b> (semua model chat dapat dipilih).</p></div></div>
      <div id="panelAi"></div>
      <div class="banner warn" style="margin-top:20px">${ic('shield-alert')}<div>Paket gratis penyedia AI dapat memakai data untuk melatih model. SI-PERAK AI hanya mengirim CP, mapel, dan kelas — <b>tanpa nama atau data pribadi murid</b>.</div></div>`;
  },
  sesudah() {
    const el = $('#panelAi');
    const ikonAi = { naik: ic('arrow-up', 'sm'), turun: ic('arrow-down', 'sm'), uji: ic('activity', 'sm'), ubah: ic('pencil', 'sm'), hapus: ic('trash-2', 'sm'), tambah: ic('plus', 'sm'), muat: ic('refresh-cw', 'sm'), tautan: ic('external-link', 'sm'), info: ic('info') };
    AiSetup.pasang(el, {
      api: (aksi, data) => API(aksi, data),
      toast: (m, j) => UI.toast(m, j === 'bad' ? 'bad' : j === 'warn' ? 'warn' : 'ok'),
      konfirmasi: (html, op) => UI.konfirmasi(html, { ok: (op && op.ok) || 'Ya', bahaya: op && op.bahaya }),
      panel: ({ judul, isi, kaki }) => UI.modal({ judul, isi, kaki }),
      ikon: n => ikonAi[n] || '',
      saatBerubah: debounce(() => segarkan(true), 800)
    });
  }
};

/* ============================== MIGRASI DATA ============================== */
PAGES.migrasi = {
  judul: 'Migrasi Data', crumb: 'Administrasi / Migrasi Data',
  render() {
    const M = S.mig || (S.mig = { sumber: '', tabel: ['Master_CP', 'Pengguna', 'Kalender_Pendidikan', 'Mapel', 'Arsip_Perangkat'], hasil: null, dry: true });
    const T = ['Master_CP', 'Pengguna', 'Kalender_Pendidikan', 'Mapel', 'Identitas_Sekolah', 'Arsip_Perangkat'];
    return `<div class="page-head"><div><h1>Migrasi Data dari Versi Lama</h1><p>Impor data dari spreadsheet SI-PERAK lama tanpa mengubah spreadsheet sumber. Aman diulang (idempoten) untuk sinkronisasi terakhir sebelum peralihan.</p></div></div>
    <div class="grid g-2" style="align-items:start">
      <div class="card stack" style="gap:18px"><div class="field"><label for="migSrc">ID atau URL spreadsheet lama</label><input class="input mono" id="migSrc" value="${esc(M.sumber)}" placeholder="https://docs.google.com/spreadsheets/d/…" data-on="migSrc"><span class="hint">Harus berada di akun Google yang sama dengan pemilik skrip agar ID file Drive tetap valid.</span></div>
        <div class="field"><label>Tabel yang diimpor</label><div class="stack" style="gap:4px">${T.map(t => `<label class="check"><input type="checkbox" ${M.tabel.includes(t) ? 'checked' : ''} data-ch="migTab" value="${t}"><span class="mono">${t}</span></label>`).join('')}</div></div>
        <div class="row"><button class="btn btn-ghost" data-act="migJalan" data-dry="1">${ic('scan-search')}Pindai (uji coba)</button><button class="btn btn-primary" data-act="migJalan" data-dry="0" ${M.hasil && M.dry ? '' : 'disabled title="Pindai dulu"'}>${ic('database')}Jalankan Migrasi</button></div></div>
      <div class="card"><h3 style="margin-bottom:12px">Hasil ${M.hasil ? (M.dry ? 'Pindai' : 'Migrasi') : ''}</h3>
        ${M.hasil ? `<div class="muted small" style="margin-bottom:10px">Sumber: <b>${esc(M.hasil.nama)}</b></div><div class="table-wrap"><table class="table"><thead><tr><th>Tabel</th><th class="num">Sumber</th><th class="num">Tambah</th><th class="num">Ubah</th><th class="num">Lewati</th></tr></thead><tbody>
          ${M.hasil.laporan.map(x => `<tr><td class="mono">${esc(x.tabel)}</td>${x.ada ? `<td class="num">${x.sumber}</td><td class="num"><b>${x.tambah}</b></td><td class="num">${x.ubah}</td><td class="num muted">${x.lewati}</td>` : '<td colspan="4" class="muted">Sheet tidak ada di sumber</td>'}</tr>`).join('')}</tbody></table></div>`
        : `<div class="stack small muted" style="line-height:1.7"><div>${ic('check', 'sm')} Spreadsheet lama hanya dibaca, tidak pernah ditulis.</div><div>${ic('check', 'sm')} Kolom dicocokkan berdasarkan nama header, bukan posisi.</div><div>${ic('check', 'sm')} Peran & status pengguna di aplikasi baru tidak ditimpa.</div><div>${ic('check', 'sm')} Arsip perangkat hanya ditambah (berdasarkan ID), tidak diubah.</div></div>`}</div></div>`;
  }
};
Object.assign(ACT, {
  migSrc: el => { S.mig.sumber = el.value.trim(); S.mig.hasil = null; },
  migTab: el => { S.mig.tabel = el.checked ? S.mig.tabel.concat(el.value) : S.mig.tabel.filter(t => t !== el.value); S.mig.hasil = null; render(true); },
  migJalan: el => UI.sibuk(el, async () => {
    const M = S.mig, dry = el.dataset.dry === '1';
    if (!M.sumber) return UI.toast('Masukkan ID/URL spreadsheet lama.', 'warn');
    if (!dry && !(await UI.konfirmasi('Jalankan migrasi ke database aplikasi sekarang? Spreadsheet lama tidak akan diubah.', { ok: 'Jalankan' }))) return;
    const r = await API(dry ? 'migrasi.pindai' : 'migrasi.jalankan', { sumber: M.sumber, tabel: M.tabel });
    if (!r.success) return UI.toast(r.message, 'bad');
    M.hasil = r.data; M.dry = dry; UI.toast(r.message); if (!dry) await segarkan(true); render(true);
  })
});

/* ================================== PROFIL ================================== */
PAGES.profil = {
  judul: 'Profil', crumb: 'Profil',
  render() {
    const menu = NAV.filter(n => n.id && n.roles.includes(S.me.peran));
    return `<div class="card" style="margin-bottom:20px"><div class="row" style="flex-wrap:nowrap;gap:16px"><span class="avatar" style="width:56px;height:56px;font-size:18px">${esc(inisial(S.me.nama))}</span><div><h2>${esc(S.me.nama)}</h2><div class="muted">${esc(S.me.email)}</div><div class="row" style="margin-top:8px"><span class="chip role">${esc(S.me.peran)}</span>${S.me.kelas.length ? `<span class="chip outline">Kelas ${esc(S.me.kelas.join(', '))}</span>` : ''}</div></div></div>
      ${S.me.mapel.length ? `<div class="muted small" style="margin-top:14px">Mapel diampu: ${esc(S.me.mapel.join(', '))}</div>` : ''}</div>
    <div class="card flush" style="margin-bottom:20px">${menu.map(n => `<button class="side-link" style="color:var(--ink);border-radius:0;border-bottom:1px solid var(--line);margin:0;padding:14px 20px" data-go="${n.id}">${ic(n.ic)}<span style="flex:1">${esc(n.label)}</span>${ic('chevron-right', 'sm')}</button>`).join('')}</div>
    <div class="card stack" style="gap:12px"><label class="row" style="justify-content:space-between"><span class="label">${ic('moon', 'sm')} Mode gelap</span><span class="switch"><input type="checkbox" data-ch="temaSw" ${document.documentElement.getAttribute('data-theme') === 'dark' ? 'checked' : ''}><span></span></span></label>
      <button class="btn btn-danger-ghost btn-block" data-act="keluar">${ic('log-out')}Keluar</button></div>`;
  }
};
ACT.temaSw = el => setTema(el.checked ? 'dark' : 'light');

/* =====================================================================
   Bagian 3: Editor paket (6 tab, autosave + optimistic), dokumen A4
             (kop, isi, tanda tangan), Pratinjau & Cetak, ekspor PDF/Docs/Excel, boot
   ===================================================================== */

/* ============================== EDITOR STATE ============================== */
const ED = {
  timer: {}, pending: {}, gagal: {}, simpanTerakhir: null,
  det() { return S.paket[S.params.id]; },
  kotor() { return Object.keys(this.pending).length > 0; },
  tandai(jenis) {
    const det = this.det(); if (!det) return;
    this.pending[jenis] = det.paket.id_paket; LS.set('draft_' + det.paket.id_paket + '_' + jenis, det.dok[jenis].isi);
    this.status('Menyimpan…'); clearTimeout(this.timer[jenis]); this.timer[jenis] = setTimeout(() => this.simpan(jenis), 1400);
  },
  async simpan(jenis, op = {}) {
    const id = this.pending[jenis]; if (!id) return true;
    const det = S.paket[id]; delete this.pending[jenis]; clearTimeout(this.timer[jenis]);
    const r = await API('dok.simpan', { id_paket: id, jenis, isi: det.dok[jenis].isi, hapusTanda: !!op.hapusTanda });
    if (!r.success) { this.pending[jenis] = id; this.status('Gagal menyimpan — dicoba lagi', true); this.timer[jenis] = setTimeout(() => this.simpan(jenis), 8000); if (!this.gagal[jenis]) UI.toast(r.message, 'bad'); this.gagal[jenis] = 1; return false; }
    delete this.gagal[jenis]; LS.del('draft_' + id + '_' + jenis);
    const lama = det.dok[jenis].status; det.dok[jenis].status = r.data.status; det.dok[jenis].updated = r.data.updated; this.simpanTerakhir = r.data.updated;
    const ring = (S.d.arsip || []).find(p => p.id_paket === id); if (ring) { ring.dok[jenis] && (ring.dok[jenis].status = r.data.status); ring.updated = r.data.updated; ring.status = statusRing(ring); }
    if (lama !== r.data.status) { UI.toast(r.message, 'info'); if (S.page === 'editor') render(true); }
    if (!this.kotor()) this.status('Tersimpan otomatis ' + jam(r.data.updated));
    return true;
  },
  async flush() { await Promise.all(Object.keys(this.pending).map(j => this.simpan(j))); },
  status(t, bad) { const e = $('#edStatus'); if (e) { e.innerHTML = `${ic(bad ? 'alert-circle' : t.startsWith('Menyimpan') ? 'loader' : 'circle-check', 'sm')} ${esc(t)}`; e.style.color = bad ? 'var(--bad)' : ''; ikon(); } }
};
function statusRing(p) {
  const st = JENIS.map(j => (p.dok[j] || {}).status || 'Antre');
  if (st.every(s => s === 'Disetujui')) return 'Disetujui'; if (st.every(s => s === 'Final' || s === 'Disetujui')) return 'Final';
  if (st.includes('Gagal')) return 'Gagal'; if (st.some(s => s === 'Antre' || s === 'Proses')) return 'Proses'; return 'Draf';
}
const ro = () => !(ED.det() && ED.det().bolehUbah);
const RO = () => ro() ? 'readonly' : '';
const DIS = () => ro() ? 'disabled' : '';
const inp = (p, v, op = {}) => `<input class="input ${op.mono ? 'mono' : ''}" ${op.num ? 'type="number" min="0" data-t="n"' : ''} value="${esc(v)}" data-on="edIn" data-p="${p}" ${RO()} ${op.style ? `style="${op.style}"` : ''} aria-label="${esc(op.lbl || p)}">`;
const area = (p, v, op = {}) => `<textarea class="textarea ${op.lg ? 'lg' : ''}" rows="${op.rows || 2}" data-on="edIn" data-p="${p}" ${RO()} aria-label="${esc(op.lbl || p)}">${esc(v)}</textarea>`;

/* =============================== EDITOR PAGE =============================== */
PAGES.editor = {
  judul: 'Editor Paket', crumb: 'Editor Paket',
  render() {
    const id = S.params.id, det = S.paket[id];
    if (!id) { go('arsip'); return ''; }
    if (!det) { RUN.muatDetail(id).then(d => d ? S.page === 'editor' && render(true) : go('arsip')); return `<div class="card"><div class="skel" style="height:32px;width:45%"></div><div class="skel" style="height:18px;width:30%;margin-top:12px"></div><div class="skel" style="height:420px;margin-top:24px"></div></div>`; }
    if (!(S.pulih || (S.pulih = {}))[id]) { S.pulih[id] = 1; JENIS.forEach(j => { const d = LS.get('draft_' + id + '_' + j); if (d && det.bolehUbah) { det.dok[j].isi = d; ED.tandai(j); UI.toast('Perubahan ' + LABEL[j] + ' yang belum terkirim dipulihkan.', 'info'); } }); }   // pulihkan draf lokal yang belum terkirim
    const p = det.paket, ring = (S.d.arsip || []).find(x => x.id_paket === id) || p, tab = S.params.tab && det.dok[S.params.tab] ? S.params.tab : (JENIS.find(j => det.dok[j].isi && det.dok[j].isi._perluPerbarui) || 'CPTP');
    S.params.tab = tab;
    const prov = [...new Set(JENIS.map(j => det.dok[j].penyedia).filter(x => x && x !== 'Sistem' && x !== 'Manual'))];
    const dok = det.dok[tab], stale = dok.isi && dok.isi._perluPerbarui, kosong = !SELESAI.includes(dok.status) && dok.status !== 'Proses';
    const regen = S.edRegen && S.edRegen.id === id && S.edRegen.jenis === tab;
    const st = statusTampil(Object.assign({}, ring, { status: statusRing(ring) }));
    return `<div class="page-head" style="align-items:flex-start"><div><div class="row"><h1>${esc(singkat(p.mapel))} · Kelas ${esc(p.kelas)} · Semester ${esc(p.semester)}</h1>${chipStatus(st)}</div>
        <div class="muted" style="margin-top:6px">${prov.length ? `<span style="color:var(--ai)">${ic('sparkles', 'sm')}</span> Dibuat AI: ${esc(prov.join(', '))} · ` : ''}${esc(p.namaPembuat || namaUser(p.pembuat))} · diperbarui ${jam(ring.updated || p.updated)}</div></div>
      <div class="row"><button class="btn btn-ghost" data-go="cetak" data-params='${esc(JSON.stringify({ id, jenis: tab }))}'>${ic('printer')}Pratinjau Cetak</button><button class="btn btn-ghost btn-icon" data-act="edMenu" aria-label="Aksi lain">${ic('more-vertical')}</button></div></div>
    ${ring.catatan && ring.status !== 'Disetujui' ? `<div class="banner warn" style="margin-bottom:16px">${ic('message-square-warning')}<div><b>Catatan Kepala Sekolah:</b> ${esc(ring.catatan)}</div></div>` : ''}
    ${ro() ? `<div class="banner plain" style="margin-bottom:16px">${ic('eye')}<div>Mode baca. ${isKepsek() && ring.status === 'Final' ? `Paket ini menunggu persetujuan Anda — <a href="javascript:void(0)" data-go="persetujuan">buka Persetujuan</a>.` : 'Hanya pembuat paket atau Admin yang dapat mengubah.'}</div></div>` : ''}
    <div class="tabs" role="tablist">${JENIS.map(j => `<button class="tab ${tab === j ? 'on' : ''}" role="tab" aria-selected="${tab === j}" data-act="edTab" data-j="${j}">${LABEL[j]}${det.dok[j].isi && det.dok[j].isi._perluPerbarui ? '<span class="pill-dot" title="Perlu diperbarui"></span>' : ''}${det.dok[j].status === 'Gagal' ? `<span style="color:var(--bad)">${ic('alert-circle', 'sm')}</span>` : ''}</button>`).join('')}</div>
    <div style="padding-top:20px">
      <div class="row between" style="margin-bottom:16px"><div class="eyebrow" style="margin:0">${esc(LABEL_PANJANG[tab])}${tab === 'RPM' ? ` (${((dok.isi || {}).rpm || []).length} pertemuan)` : ''} · <span class="muted" style="text-transform:none;letter-spacing:0">${esc(dok.penyedia ? dok.penyedia + (dok.model && dok.penyedia !== 'Sistem' ? ' · ' + dok.model : '') : '')}</span></div>
        ${!ro() && !kosong ? `<button class="btn btn-ai" data-act="edRegen" data-j="${tab}" ${regen ? 'disabled' : ''}>${ic(tab === 'PROMES' ? 'calendar-cog' : 'refresh-cw')}${tab === 'PROMES' ? 'Susun Ulang dari Kalender' : 'Generate Ulang Tab Ini'}</button>` : ''}</div>
      ${stale && !regen ? `<div class="banner ai" style="margin-bottom:16px">${ic('alert-triangle')}<div style="flex:1"><b>Perlu diperbarui.</b> Tahap sebelumnya berubah sehingga isi tab ini mungkin tidak lagi konsisten.</div>${ro() ? '' : `<button class="btn btn-sm btn-ai" data-act="edRegen" data-j="${tab}">${ic('sparkles', 'sm')}Perbarui</button><button class="btn btn-sm btn-ghost" data-act="edPeriksa" data-j="${tab}">Tandai sudah diperiksa</button>`}</div>` : ''}
      ${regen ? `<div class="shimmer">${`<div class="row" style="color:var(--ai-ink)">${ic('sparkles')}<b>${esc(S.edRegen.pesan)}</b></div>`}<i style="width:62%"></i><i></i><i style="width:78%"></i><i style="width:55%"></i></div>`
        : kosong ? `<div class="card">${UI.kosong(dok.status === 'Gagal' ? 'alert-triangle' : 'file-clock', dok.status === 'Gagal' ? 'Tahap ini gagal digenerate' : 'Belum digenerate', esc(dok.status === 'Gagal' ? (dok.catatan || 'Semua penyedia AI gagal.') + ' Anda dapat mencoba lagi atau mengisi manual.' : 'Selesaikan tahap sebelumnya atau isi manual.'),
            ro() ? '' : `<div class="row"><button class="btn btn-ai" data-act="edRegen" data-j="${tab}">${ic('sparkles')}Jalankan tahap ini</button><button class="btn btn-ghost" data-act="edManual" data-j="${tab}">${ic('pencil')}Isi manual</button></div>`)}</div>`
        : `<div id="edBody">${ED_TAB[tab](dok.isi || {}, det)}</div>`}
    </div>
    ${det.bolehUbah ? `<div class="stickybar"><span class="muted" id="edStatus">${ic('circle-check', 'sm')} ${ED.kotor() ? 'Menyimpan…' : 'Tersimpan otomatis ' + jam(ED.simpanTerakhir || dok.updated)}</span><span class="spacer"></span>
      <button class="btn btn-ghost" data-act="edSimpan">Simpan Draf</button><button class="btn btn-primary" data-act="edFinal" ${['Final', 'Disetujui'].includes(ring.status) ? 'disabled' : ''}>${ic('send')}${ring.status === 'Final' ? 'Sudah Diajukan' : ring.status === 'Disetujui' ? 'Disetujui' : 'Tandai Final & Ajukan'}</button></div>` : ''}`;
  },
  sesudah() { $$('#edBody textarea').forEach(autoTinggi); }
};
function autoTinggi(t) { t.style.height = 'auto'; t.style.height = Math.min(420, t.scrollHeight + 2) + 'px'; }
document.addEventListener('input', e => { if (e.target.matches('#edBody textarea')) autoTinggi(e.target); });

const isiAktif = () => { const det = ED.det(); return det.dok[S.params.tab].isi || (det.dok[S.params.tab].isi = {}); };
const ubahStruktur = fn => { if (ro()) return; fn(isiAktif()); ED.tandai(S.params.tab); render(true); };
Object.assign(ACT, {
  edTab: el => { S.params.tab = el.dataset.j; S.params.p = 0; render(true); },
  edIn: el => {
    if (ro()) return; const isi = isiAktif(); let v = el.value;
    if (el.dataset.t === 'n') v = v === '' ? '' : Math.max(0, Math.round(num(v)));
    if (S.params.tab === 'PROMES' && el.dataset.p.includes('.sebaran.')) { const [, i, , key] = el.dataset.p.split('.'); const seb = isi.baris[+i].sebaran; if (!v) delete seb[key]; else seb[key] = v; promesTotal(); }
    else setPath(isi, el.dataset.p, v);
    ED.tandai(S.params.tab);
  },
  edAdd: el => ubahStruktur(isi => { const arr = getPath(isi, el.dataset.p) || setPath(isi, el.dataset.p, []) || getPath(isi, el.dataset.p); arr.push(JSON.parse(el.dataset.tpl || '""')); }),
  edDel: el => ubahStruktur(isi => getPath(isi, el.dataset.p).splice(+el.dataset.i, 1)),
  edGeser: el => ubahStruktur(isi => { const a = getPath(isi, el.dataset.p), i = +el.dataset.i, j = i + +el.dataset.d; if (j < 0 || j >= a.length) return; [a[i], a[j]] = [a[j], a[i]]; }),
  edToggle: el => ubahStruktur(isi => { const a = getPath(isi, el.dataset.p) || []; const v = el.dataset.v; setPath(isi, el.dataset.p, a.includes(v) ? a.filter(x => x !== v) : a.concat(v)); }),
  edPert: el => { S.params.p = +el.dataset.i; render(true); },
  edMenu: el => {
    const det = ED.det(), items = [{ label: 'Pratinjau & Cetak', ic: 'printer', fn: () => go('cetak', { id: det.paket.id_paket, jenis: S.params.tab }) }, { label: 'Unduh Excel (6 dokumen)', ic: 'sheet', fn: () => unduhExcel(det) }];
    if (det.bolehUbah && jumlahSelesai(det.paket.dok ? det.paket : { dok: det.dok }) < 6) items.push({ label: 'Lanjutkan generate', ic: 'play', fn: () => { go('progres', { id: det.paket.id_paket }); RUN.mulai(det.paket.id_paket, { ulangGagal: true }); } });
    if (det.bolehUbah) items.push({ label: 'Hapus paket', ic: 'trash-2', bad: true, fn: () => hapusPaket(Object.assign({}, det.paket, { status: statusRing(det.paket.dok ? det.paket : { dok: det.dok }) })) });
    UI.menu(el, items);
  },
  edSimpan: el => UI.sibuk(el, async () => { await ED.flush(); if (!ED.kotor()) UI.toast('Draf tersimpan.'); }),
  edManual: el => { const det = ED.det(), j = el.dataset.j; det.dok[j].isi = Object.assign(templateKosong(j, det), det.dok[j].isi || {}); det.dok[j].status = 'Draf'; ED.tandai(j); render(true); },
  edPeriksa: async el => { const det = ED.det(), j = el.dataset.j; delete det.dok[j].isi._perluPerbarui; ED.pending[j] = det.paket.id_paket; await ED.simpan(j, { hapusTanda: true }); render(true); },
  edRegen: async el => {
    const j = el.dataset.j, det = ED.det(), id = det.paket.id_paket;
    if (RUN.st && RUN.st.aktif) return UI.toast('Rantai AI sedang berjalan. Tunggu sampai selesai.', 'warn');
    const sudah = SELESAI.includes(det.dok[j].status), lanjut = JENIS.slice(JENIS.indexOf(j) + 1).filter(x => SELESAI.includes(det.dok[x].status));
    if (sudah && !(await UI.konfirmasi(`Isi <b>${LABEL[j]}</b> akan diganti hasil ${j === 'PROMES' ? 'penyusunan ulang dari kalender' : 'AI baru'}.${lanjut.length ? `<br>Tab sesudahnya (${lanjut.map(x => LABEL[x]).join(', ')}) akan ditandai <b>perlu diperbarui</b>.` : ''}`, { ok: 'Generate ulang' }))) return;
    await ED.flush();
    S.edRegen = { id, jenis: j, pesan: j === 'PROMES' ? 'Menyusun ulang Promes dari kalender…' : 'AI sedang menyusun ulang ' + LABEL[j] + '…' }; render(true);
    let bagian = 0, r;
    do {
      r = await API('paket.tahap', { id_paket: id, jenis: j, bagian, ulang: true });
      if (!r.success) break;
      bagian = r.data.bagian || 0;
      if (j === 'RPM' && !r.data.selesai) { S.edRegen.pesan = `AI menyusun RPM · bagian ${bagian + 1} dari ${r.data.totalBagian}…`; if (S.page === 'editor') render(true); }
    } while (j === 'RPM' && r.data && !r.data.selesai);
    S.edRegen = null;
    if (!r.success) { UI.toast(r.message, 'bad'); await RUN.muatDetail(id, true); }
    else { await RUN.muatDetail(id, true); UI.toast(LABEL[j] + ' diperbarui oleh ' + r.data.penyedia + '.' + (r.data.ditandai.length ? ' ' + r.data.ditandai.length + ' tab ditandai perlu diperbarui.' : ''), 'ai'); (r.data.peringatan || []).slice(0, 2).forEach(w => UI.toast(w, 'warn')); }
    segarkan(true); if (S.page === 'editor') render(true);
  },
  edFinal: el => UI.sibuk(el, async () => {
    await ED.flush(); if (ED.kotor()) return UI.toast('Masih ada perubahan yang gagal disimpan.', 'bad');
    const det = ED.det(), id = det.paket.id_paket;
    if (!(await UI.konfirmasi('Tandai keenam dokumen sebagai <b>Final</b> dan ajukan ke Kepala Sekolah? Anda masih dapat mengedit, tetapi status akan kembali ke Draf.', { ok: 'Ajukan' }))) return;
    let r = await API('paket.final', { id_paket: id });
    if (!r.success && r.code === 'STALE') { if (!(await UI.konfirmasi(esc(r.message) + '<br><br>Tetap ajukan?', { ok: 'Tetap ajukan' }))) return; r = await API('paket.final', { id_paket: id, abaikanTanda: true }); }
    if (!r.success) return UI.toast(r.message, 'bad');
    UI.toast(r.message); await RUN.muatDetail(id, true); await segarkan(true); render(true);
  }),
  edPerbaiki: async el => {
    const det = ED.det(), i = +el.dataset.i, bag = el.dataset.b, rpm = det.dok.RPM.isi.rpm[i];
    const saran = ['Lebih kontekstual dengan lingkungan sekitar sekolah', 'Bahasa lebih sederhana untuk murid', 'Tambahkan diferensiasi untuk murid yang butuh pendampingan', 'Lebih menggembirakan dan berbasis permainan'];
    const m = UI.modal({ judul: 'Perbaiki dengan AI', sub: `Bagian ${({ identifikasi: 'Identifikasi', desain: 'Desain Pembelajaran', pengalaman: 'Pengalaman Belajar', asesmen: 'Asesmen' })[bag]} · Pertemuan ${rpm.pertemuan}`,
      isi: `<div class="field"><label for="instr">Instruksi untuk AI <span class="muted">(opsional)</span></label><textarea class="textarea" id="instr" rows="3" placeholder="mis. Tambahkan kegiatan pengamatan di kebun sekolah"></textarea></div>
        <div class="row" style="margin-top:12px">${saran.map(s => `<button class="chip-toggle" data-s="${esc(s)}">${esc(s)}</button>`).join('')}</div>`,
      kaki: `<button class="btn btn-ghost" data-tutup>Batal</button><button class="btn btn-ai" data-x>${ic('sparkles')}Perbaiki</button>` });
    m.el.querySelector('.modal-body').onclick = e => { const b = e.target.closest('[data-s]'); if (b) $('#instr').value = b.dataset.s; };
    m.el.querySelector('[data-x]').onclick = e => UI.sibuk(e.currentTarget, async () => {
      const r = await API('dok.perbaiki', { id_paket: det.paket.id_paket, bagian: bag, isi: rpm[bag], tp: rpm.kode_tp + ' — ' + ((rpm.desain || {}).tujuan || ''), instruksi: $('#instr').value });
      if (!r.success) return UI.toast(r.message, 'bad');
      const lama = clone(rpm[bag]); rpm[bag] = Object.assign({}, rpm[bag], r.data.isi); m.tutup(); ED.tandai('RPM'); render(true);
      UI.toast(r.message, 'ai', { label: 'Urungkan', fn: () => { rpm[bag] = lama; ED.tandai('RPM'); render(true); } });
    });
  }
});
function templateKosong(j, det) {
  const k = det.paket.kelas;
  return { CPTP: { baris: [{ id_cp: ((det.meta.cp || [])[0] || {}).id_cp || '', elemen: '', kompetensi: '', lingkup_materi: '', tujuan_pembelajaran: '' }] }, ATP: { tp: [{ kode: 'TP ' + k + '.1', rumusan: '', elemen: '', id_cp: '', lingkup_materi: '', jp: 4, dimensi: [] }] },
    PROTA: { baris: [] }, PROMES: { minggu: [], baris: [], jpMinggu: det.meta.jp }, KKTP: { kktp: [] }, RPM: { rpm: [] } }[j];
}

/* -------------------------------- TAB CPTP -------------------------------- */
const ED_TAB = {
  CPTP(isi, det) {
    const ids = (det.meta.cp || []).map(c => c.id_cp), b = isi.baris || [];
    return `<div class="card" style="margin-bottom:20px"><div class="card-head"><h3>Capaian Pembelajaran Rujukan</h3><span class="chip s-info">${ids.length} elemen dari Master CP</span></div>
      <div class="accordion">${(det.meta.cp || []).map((c, i) => `<div class="acc-item"><button class="acc-head" data-act="acc">${esc(c.elemen)}<span class="spacer"></span><span class="chip code">${esc(c.id_cp)}</span>${ic('chevron-down')}</button><div class="acc-body" hidden>${esc(c.teks_cp)}</div></div>`).join('')}</div></div>
    <div class="card flush"><div class="table-wrap"><table class="table edit"><thead><tr><th>No</th><th>ID CP</th><th>Elemen</th><th>Kompetensi</th><th>Lingkup Materi</th><th>Tujuan Pembelajaran</th><th></th></tr></thead><tbody>
      ${b.map((r, i) => `<tr><td class="muted">${i + 1}</td><td><select class="select mono" style="min-width:140px" data-ch="edIn" data-p="baris.${i}.id_cp" ${DIS()}>${ids.map(x => `<option ${x === r.id_cp ? 'selected' : ''}>${esc(x)}</option>`).join('')}</select></td>
        <td style="min-width:140px">${area(`baris.${i}.elemen`, r.elemen)}</td><td style="min-width:180px">${area(`baris.${i}.kompetensi`, r.kompetensi)}</td><td style="min-width:180px">${area(`baris.${i}.lingkup_materi`, r.lingkup_materi)}</td>
        <td style="min-width:280px">${area(`baris.${i}.tujuan_pembelajaran`, r.tujuan_pembelajaran, { rows: 3 })}</td><td>${ro() ? '' : `<button class="icon-btn" data-act="edDel" data-p="baris" data-i="${i}" aria-label="Hapus baris">${ic('trash-2', 'sm')}</button>`}</td></tr>`).join('')}</tbody></table></div>
      ${ro() ? '' : `<div style="padding:12px 16px;border-top:1px solid var(--line)"><button class="btn btn-ghost btn-sm" data-act="edAdd" data-p="baris" data-tpl='${esc(JSON.stringify({ id_cp: ids[0] || '', elemen: '', kompetensi: '', lingkup_materi: '', tujuan_pembelajaran: '' }))}'>${ic('plus', 'sm')}Tambah baris</button></div>`}</div>`;
  },
  /* ------------------------------- TAB ATP ------------------------------- */
  ATP(isi, det) {
    const tp = isi.tp || [], m = det.meta, cap = m.jp * ((m.mingguEfektif || {})[1] + (m.mingguEfektif || {})[2]), tot = tp.reduce((a, t) => a + num(t.jp), 0);
    return `<div class="row" style="margin-bottom:12px"><span class="chip ${tot > cap ? 's-Gagal' : 's-Final'}">${ic('sigma')}Total ${tot} JP / kapasitas ${cap} JP</span><span class="chip outline">${tp.length} TP · urutan konkret → abstrak</span></div>
    <div class="card flush"><div class="table-wrap"><table class="table edit"><thead><tr><th>No</th><th>Kode TP</th><th>Tujuan Pembelajaran</th><th>Lingkup Materi</th><th class="num">JP</th><th>Dimensi Profil Lulusan</th><th></th></tr></thead><tbody>
    ${tp.map((t, i) => `<tr><td class="muted">${i + 1}</td><td>${inp(`tp.${i}.kode`, t.kode, { mono: true, style: 'width:96px' })}</td><td style="min-width:280px">${area(`tp.${i}.rumusan`, t.rumusan, { rows: 3 })}<div class="muted small mono" style="margin-top:4px">${esc(t.id_cp || '')}${t.elemen ? ' · ' + esc(t.elemen) : ''}</div></td>
      <td style="min-width:180px">${area(`tp.${i}.lingkup_materi`, t.lingkup_materi)}</td><td>${inp(`tp.${i}.jp`, t.jp, { num: true, style: 'width:72px;text-align:right' })}</td>
      <td style="min-width:250px"><div class="row" style="gap:4px">${DIMENSI.map(d => `<button class="chip-toggle ${(t.dimensi || []).includes(d) ? 'on' : ''}" style="min-height:28px;padding:0 10px;font-size:12px" data-act="edToggle" data-p="tp.${i}.dimensi" data-v="${esc(d)}" ${DIS()}>${esc(d)}</button>`).join('')}</div></td>
      <td>${ro() ? '' : `<div class="stack" style="gap:2px"><button class="icon-btn" data-act="edGeser" data-p="tp" data-i="${i}" data-d="-1" aria-label="Naikkan">${ic('arrow-up', 'sm')}</button><button class="icon-btn" data-act="edGeser" data-p="tp" data-i="${i}" data-d="1" aria-label="Turunkan">${ic('arrow-down', 'sm')}</button><button class="icon-btn" data-act="edDel" data-p="tp" data-i="${i}" aria-label="Hapus">${ic('trash-2', 'sm')}</button></div>`}</td></tr>`).join('')}</tbody></table></div>
    ${ro() ? '' : `<div style="padding:12px 16px;border-top:1px solid var(--line)"><button class="btn btn-ghost btn-sm" data-act="edAdd" data-p="tp" data-tpl='${esc(JSON.stringify({ kode: 'TP ' + det.paket.kelas + '.' + (tp.length + 1), rumusan: '', elemen: '', id_cp: ((m.cp || [])[0] || {}).id_cp || '', lingkup_materi: '', jp: 4, dimensi: [] }))}'>${ic('plus', 'sm')}Tambah TP</button></div>`}</div>`;
  },
  /* ------------------------------- TAB PROTA ------------------------------- */
  PROTA(isi, det) {
    const b = isi.baris || [], m = det.meta;
    const tot = s => b.filter(x => String(x.semester) === s).reduce((a, x) => a + num(x.jp), 0), cap = s => m.jp * (m.mingguEfektif || {})[s];
    return `<div class="row" style="margin-bottom:12px">${['1', '2'].map(s => `<span class="chip ${tot(s) > cap(s) ? 's-Gagal' : 's-Final'}">Semester ${s}: ${tot(s)} / ${cap(s)} JP (${(m.mingguEfektif || {})[s]} minggu efektif)</span>`).join('')}</div>
    <div class="card flush"><div class="table-wrap"><table class="table edit"><thead><tr><th>Kode</th><th>Tujuan Pembelajaran</th><th>Materi Pokok</th><th>Semester</th><th class="num">JP</th><th class="num">Minggu</th></tr></thead><tbody>
    ${b.map((r, i) => `<tr><td class="mono nowrap">${esc(r.kode)}</td><td style="min-width:280px">${area(`baris.${i}.tp`, r.tp)}</td><td style="min-width:200px">${area(`baris.${i}.materi_pokok`, r.materi_pokok)}</td>
      <td><select class="select" style="width:90px" data-ch="edIn" data-p="baris.${i}.semester" ${DIS()}><option ${String(r.semester) === '1' ? 'selected' : ''}>1</option><option ${String(r.semester) === '2' ? 'selected' : ''}>2</option></select></td>
      <td>${inp(`baris.${i}.jp`, r.jp, { num: true, style: 'width:72px;text-align:right' })}</td><td>${inp(`baris.${i}.alokasi_minggu`, r.alokasi_minggu, { num: true, style: 'width:72px;text-align:right' })}</td></tr>`).join('')}</tbody></table></div></div>
    <div class="muted small" style="margin-top:10px">${ic('info', 'sm')} JP Prota mengikuti ATP. Jika JP diubah di sini, Promes ditandai perlu diperbarui saat ATP/Prota digenerate ulang.</div>`;
  },
  /* ------------------------------- TAB PROMES ------------------------------- */
  PROMES(isi, det) {
    const mg = isi.minggu || [], b = isi.baris || [], bulan = [...new Set(mg.map(x => x.bulan))], label = { Libur: 'L', PTS: 'PTS', PAS: 'PAS' };
    return `<div class="row" style="margin-bottom:12px"><span class="chip outline">${ic('calendar-days')}${mg.filter(x => x.status === 'Efektif').length} minggu efektif · ${isi.jpMinggu || det.meta.jp} JP/minggu</span><span class="chip ${num(isi.total) > num(isi.kapasitas) ? 's-Gagal' : 's-Final'}">Total ${isi.total || 0} / kapasitas ${isi.kapasitas || 0} JP</span><span class="muted small">Minggu Libur/PTS/PAS dikosongkan otomatis.</span></div>
    <div class="card flush"><div class="table-wrap"><table class="table edit promes"><thead><tr><th rowspan="2">Kode</th><th rowspan="2" style="min-width:220px">Tujuan Pembelajaran</th><th rowspan="2" class="num">JP</th>${bulan.map(bl => `<th class="bln" colspan="${mg.filter(x => x.bulan === bl).length}">${esc(bl)}</th>`).join('')}<th rowspan="2" class="num">Σ</th></tr>
      <tr>${mg.map(w => `<th class="mg">${w.minggu}</th>`).join('')}</tr></thead><tbody>
    ${b.map((r, i) => `<tr><td class="mono nowrap">${esc(r.kode)}</td><td class="small">${esc(r.tp)}</td><td class="num"><b>${r.jp}</b></td>
      ${mg.map(w => { const k = w.bulan + '|' + w.minggu, v = (r.sebaran || {})[k]; return w.status !== 'Efektif' ? `<td class="off" title="${esc(w.status)}">${label[w.status] || ''}</td>` : `<td class="c ${v ? 'isi' : ''}"><input inputmode="numeric" data-t="n" value="${v || ''}" data-on="edIn" data-p="baris.${i}.sebaran.${k}" ${RO()} aria-label="${esc(r.kode + ' ' + w.bulan + ' minggu ' + w.minggu)}"></td>`; }).join('')}
      <td class="num" id="pt-${i}"><b>${Object.values(r.sebaran || {}).reduce((a, x) => a + num(x), 0)}</b></td></tr>`).join('')}
      <tr><td colspan="3"><b>JP per minggu</b></td>${mg.map(w => `<td class="num small ${w.status !== 'Efektif' ? 'off' : ''}" id="pc-${esc(w.bulan + '|' + w.minggu)}">${w.status === 'Efektif' ? b.reduce((a, r) => a + num((r.sebaran || {})[w.bulan + '|' + w.minggu]), 0) || '' : ''}</td>`).join('')}<td></td></tr></tbody></table></div></div>`;
  },
  /* ------------------------------- TAB KKTP ------------------------------- */
  KKTP(isi) {
    const L = isi.kktp || [], LV = [['baru_berkembang', 'Baru Berkembang'], ['layak', 'Layak'], ['cakap', 'Cakap'], ['mahir', 'Mahir']];
    return `<div class="stack" style="gap:20px">${L.map((k, i) => `<div class="card"><div class="row between" style="align-items:flex-start;margin-bottom:14px"><div class="tp-link" style="flex:1"><span class="mono">${esc(k.kode)}</span><span>${esc(k.tp || '')}</span></div>
        <select class="select" style="width:auto" data-ch="edIn" data-p="kktp.${i}.pendekatan" ${DIS()} aria-label="Pendekatan">${['Rubrik', 'Deskripsi Kriteria', 'Interval Nilai'].map(p => `<option ${p === k.pendekatan ? 'selected' : ''}>${p}</option>`).join('')}</select></div>
      ${k.pendekatan === 'Rubrik' ? `<div class="table-wrap" style="border:1px solid var(--line);border-radius:8px"><table class="table edit"><thead><tr><th>Aspek</th>${LV.map(l => `<th>${l[1]}</th>`).join('')}<th></th></tr></thead><tbody>
        ${(k.rubrik || []).map((r, j) => `<tr><td style="min-width:140px">${area(`kktp.${i}.rubrik.${j}.aspek`, r.aspek)}</td>${LV.map(l => `<td style="min-width:150px">${area(`kktp.${i}.rubrik.${j}.${l[0]}`, r[l[0]], { rows: 3 })}</td>`).join('')}<td>${ro() ? '' : `<button class="icon-btn" data-act="edDel" data-p="kktp.${i}.rubrik" data-i="${j}" aria-label="Hapus aspek">${ic('trash-2', 'sm')}</button>`}</td></tr>`).join('')}</tbody></table></div>
        ${ro() ? '' : `<button class="btn btn-ghost btn-sm" style="margin-top:10px" data-act="edAdd" data-p="kktp.${i}.rubrik" data-tpl='{"aspek":"","baru_berkembang":"","layak":"","cakap":"","mahir":""}'>${ic('plus', 'sm')}Tambah aspek</button>`}`
      : `<div class="field"><label>Kriteria ketercapaian</label><div class="stack" style="gap:8px">${(k.kriteria || []).map((c, j) => `<div class="row" style="flex-wrap:nowrap"><span class="muted mono">${j + 1}.</span>${area(`kktp.${i}.kriteria.${j}`, c)}${ro() ? '' : `<button class="icon-btn" data-act="edDel" data-p="kktp.${i}.kriteria" data-i="${j}" aria-label="Hapus">${ic('x', 'sm')}</button>`}</div>`).join('')}</div>
        ${ro() ? '' : `<button class="btn btn-ghost btn-sm" style="margin-top:8px;justify-self:start" data-act="edAdd" data-p="kktp.${i}.kriteria" data-tpl='""'>${ic('plus', 'sm')}Tambah kriteria</button>`}</div>
        ${k.pendekatan === 'Interval Nilai' ? `<div class="table-wrap" style="border:1px solid var(--line);border-radius:8px;margin-top:14px"><table class="table edit"><thead><tr><th>Rentang</th><th>Tindak lanjut</th></tr></thead><tbody>${(k.interval || []).map((r, j) => `<tr><td style="width:140px">${inp(`kktp.${i}.interval.${j}.rentang`, r.rentang)}</td><td>${inp(`kktp.${i}.interval.${j}.keterangan`, r.keterangan)}</td></tr>`).join('')}</tbody></table></div>` : ''}`}
      <div class="grid g-2" style="gap:14px;margin-top:16px"><div class="field"><label>Teknik asesmen</label>${inp(`kktp.${i}.teknik`, k.teknik)}</div><div class="field"><label>Instrumen</label>${inp(`kktp.${i}.instrumen`, k.instrumen)}</div></div></div>`).join('') || UI.kosong('list-checks', 'Belum ada KKTP', '')}</div>`;
  },
  /* ------------------------------- TAB RPM ------------------------------- */
  RPM(isi, det) {
    const L = isi.rpm || []; if (!L.length) return `<div class="card">${UI.kosong('notebook-pen', 'Belum ada RPM', 'Jalankan tahap RPM untuk menyusun rencana per pertemuan.')}</div>`;
    const i = Math.min(num(S.params.p, 0), L.length - 1), r = L[i], P = `rpm.${i}`, pg = r.pengalaman || {};
    const secHead = (ikn, judul, bag) => `<div class="sec-head">${ic(ikn)}<h3>${judul}</h3>${ro() ? '' : `<button class="btn btn-link" style="color:var(--ai-ink)" data-act="edPerbaiki" data-i="${i}" data-b="${bag}"><span style="color:var(--ai)">${ic('sparkles', 'sm')}</span>Perbaiki<span class="hide-sm">&nbsp;dengan AI</span></button>`}</div>`;
    const tahap = (k, nama) => { const t = pg[k] || {}; return `<div class="stage"><div class="stage-head"><b>${nama}</b>${['Berkesadaran', 'Bermakna', 'Menggembirakan'].map(p => `<button class="chip prinsip p-${p} ${(t.prinsip || []).includes(p) ? '' : 'off'}" data-act="edToggle" data-p="${P}.pengalaman.${k}.prinsip" data-v="${p}" ${DIS()}>${p}</button>`).join('')}
      <span class="spacer"></span><label class="menit">${ic('clock-3', 'sm')}<input class="input" type="number" min="5" data-t="n" value="${esc(t.menit)}" data-on="edIn" data-p="${P}.pengalaman.${k}.menit" ${RO()} aria-label="Menit ${nama}"> menit</label></div>${area(`${P}.pengalaman.${k}.kegiatan`, t.kegiatan, { rows: 3, lg: true, lbl: 'Kegiatan ' + nama })}</div>`; };
    const totMenit = ['memahami', 'mengaplikasi', 'merefleksi'].reduce((a, k) => a + num((pg[k] || {}).menit), 0);
    return `<div class="rpm-grid"><div class="pert-list">${L.map((x, j) => `<button class="pert ${j === i ? 'on' : ''}" data-act="edPert" data-i="${j}"><div class="row"><b>Pertemuan ${x.pertemuan}</b><span class="mono muted">${esc(x.kode_tp)}</span></div><span class="j">${esc(x.judul)}</span></button>`).join('')}</div>
    <div class="card flush">
      <div class="sec">${secHead('id-card', '1. Identifikasi', 'identifikasi')}
        <div class="field" style="margin-bottom:14px"><label>Judul / topik pertemuan</label>${inp(`${P}.judul`, r.judul)}</div>
        <div class="grid g-2" style="gap:16px"><div class="field"><label>Murid</label>${area(`${P}.identifikasi.murid`, (r.identifikasi || {}).murid, { rows: 3, lg: true })}</div><div class="field"><label>Materi</label>${area(`${P}.identifikasi.materi`, (r.identifikasi || {}).materi, { rows: 3, lg: true })}</div></div>
        <div class="field" style="margin-top:16px"><label>Dimensi Profil Lulusan</label><div class="row">${DIMENSI.map(d => { const on = ((r.identifikasi || {}).dimensi || []).includes(d); return `<button class="chip-toggle ${on ? 'on' : ''}" data-act="edToggle" data-p="${P}.identifikasi.dimensi" data-v="${esc(d)}" ${DIS()}>${on ? ic('check', 'sm') : ''}${esc(d)}</button>`; }).join('')}</div></div></div>
      <div class="sec">${secHead('compass', '2. Desain Pembelajaran', 'desain')}
        <div class="field" style="margin-bottom:14px"><label>Tujuan Pembelajaran (TP)</label><div class="tp-link">${ic('link', 'sm')}<span class="mono">${esc(r.kode_tp)}</span><div style="flex:1">${area(`${P}.desain.tujuan`, (r.desain || {}).tujuan, { rows: 2 })}</div></div></div>
        <div class="grid g-2" style="gap:16px">${[['praktik_pedagogis', 'Praktik Pedagogis'], ['kemitraan', 'Kemitraan'], ['lingkungan', 'Lingkungan Belajar'], ['digital', 'Pemanfaatan Digital']].map(([k, l]) => `<div class="field"><label>${l}</label>${area(`${P}.desain.${k}`, (r.desain || {})[k], { rows: 2 })}</div>`).join('')}</div></div>
      <div class="sec">${secHead('layers', '3. Pengalaman Belajar', 'pengalaman')}
        <div class="stack" style="gap:14px">${tahap('memahami', 'Memahami')}${tahap('mengaplikasi', 'Mengaplikasi')}${tahap('merefleksi', 'Merefleksi')}</div>
        <div class="muted small" style="margin-top:10px">Total ${totMenit} menit · alokasi ${r.alokasi_menit || '-'} menit (${r.jp || '-'} JP × 35 menit)${totMenit !== num(r.alokasi_menit) ? ' · <span style="color:var(--warn)">belum sama</span>' : ''}</div></div>
      <div class="sec">${secHead('clipboard-check', '4. Asesmen', 'asesmen')}
        <div class="grid g-3" style="gap:16px">${[['awal', 'Awal'], ['proses', 'Proses'], ['akhir', 'Akhir']].map(([k, l]) => `<div class="field"><label>${l}</label>${area(`${P}.asesmen.${k}`, (r.asesmen || {})[k], { rows: 4 })}</div>`).join('')}</div></div>
    </div></div>`;
  }
};
function promesTotal() {
  const isi = isiAktif();
  (isi.baris || []).forEach((r, i) => { const e = $('#pt-' + i); if (e) e.innerHTML = '<b>' + Object.values(r.sebaran || {}).reduce((a, x) => a + num(x), 0) + '</b>'; });
  (isi.minggu || []).forEach(w => { const k = w.bulan + '|' + w.minggu, e = document.getElementById('pc-' + k); if (e && w.status === 'Efektif') e.textContent = (isi.baris || []).reduce((a, r) => a + num((r.sebaran || {})[k]), 0) || ''; });
}

/* ========================= DOKUMEN A4 (pratinjau, cetak, ekspor) ========================= */
function kopHtml() {
  const sk = S.d.sekolah || {}, baris = String(sk.kop_instansi || '').split('·').map(s => s.trim()).filter(Boolean);
  return `<div class="kop">${sk.logo_data ? `<img src="${esc(sk.logo_data)}" alt="">` : '<span></span>'}<div>${baris.map(b => `<div class="k1">${esc(b.toUpperCase())}</div>`).join('')}<div class="k2">${esc(String(sk.nama_sekolah || '').toUpperCase())}</div><div class="k3">${esc(sk.alamat || '')}${sk.npsn ? ' · NPSN: ' + esc(sk.npsn) : ''}</div></div><span></span></div>`;
}
function ttdHtml({ guru = true, det } = {}) {
  const sk = S.d.sekolah || {}, p = det ? det.paket : {}, tgl = new Date();
  const kanan = guru ? `${esc(sk.tempat_ttd || '')}, ${tgl.getDate()} ${BULAN_ID[tgl.getMonth()]} ${tgl.getFullYear()}<br>Guru ${isNaN(+p.kelas) ? '' : 'Kelas ' + esc(p.kelas)}<div class="nm">${esc(p.namaPembuat || namaUser(p.pembuat))}</div>${nipUser(p.pembuat) ? 'NIP. ' + esc(nipUser(p.pembuat)) : ''}`
    : `${esc(sk.tempat_ttd || '')}, ${tgl.getDate()} ${BULAN_ID[tgl.getMonth()]} ${tgl.getFullYear()}<br>Operator Sekolah<div class="nm">${esc(S.me.nama)}</div>`;
  return `<div class="ttd"><div>Mengetahui,<br>Kepala Sekolah<div class="nm">${esc(sk.kepala_sekolah || '')}</div>${sk.nip_kepsek ? 'NIP. ' + esc(sk.nip_kepsek) : ''}</div><div>${kanan}</div></div>`;
}
const T_ATTR = 'border="1" cellspacing="0" cellpadding="4"';
function subJudul(det) { const p = det.paket; return `Mata Pelajaran: ${esc(p.mapel)} · Fase ${esc(p.fase)} · Kelas ${esc(p.kelas)} · Semester ${esc(p.semester)} · TA ${esc(p.ta || (det.meta || {}).ta || '')}`; }
function dokBody(det, j, op = {}) {
  const isi = det.dok[j].isi || {}, m = det.meta || {};
  const li = a => (a || []).filter(Boolean).length ? `<ul>${a.filter(Boolean).map(x => `<li>${esc(x)}</li>`).join('')}</ul>` : '-';
  if (j === 'CPTP') {
    const b = isi.baris || [];
    return `<h2 class="ds">A. Capaian Pembelajaran</h2><table ${T_ATTR}><thead><tr><th style="width:18%">Elemen</th><th>Capaian Pembelajaran</th></tr></thead><tbody>${(m.cp || []).map(c => `<tr><td><b>${esc(c.elemen)}</b><br><small>${esc(c.id_cp)}</small></td><td>${esc(c.teks_cp)}</td></tr>`).join('')}</tbody></table>
      <h2 class="ds">B. Analisis Kompetensi, Lingkup Materi, dan Tujuan Pembelajaran</h2><table ${T_ATTR}><thead><tr><th>No</th><th>Elemen</th><th>Kompetensi</th><th>Lingkup Materi</th><th>Tujuan Pembelajaran</th></tr></thead><tbody>
      ${b.map((r, i) => `<tr><td class="n">${i + 1}</td><td>${esc(r.elemen)}</td><td>${esc(r.kompetensi)}</td><td>${esc(r.lingkup_materi)}</td><td>${esc(r.tujuan_pembelajaran)}</td></tr>`).join('')}</tbody></table>`;
  }
  if (j === 'ATP') {
    const tp = isi.tp || [];
    return `<table ${T_ATTR}><thead><tr><th>No</th><th>Kode TP</th><th>Tujuan Pembelajaran</th><th>Elemen</th><th>Lingkup Materi</th><th>Alokasi</th><th>Dimensi Profil Lulusan</th></tr></thead><tbody>
      ${tp.map((t, i) => `<tr><td class="n">${i + 1}</td><td class="n">${esc(t.kode)}</td><td>${esc(t.rumusan)}</td><td>${esc(t.elemen)}</td><td>${esc(t.lingkup_materi)}</td><td class="n">${esc(t.jp)} JP</td><td>${esc((t.dimensi || []).join(', '))}</td></tr>`).join('')}
      <tr><td colspan="5" style="text-align:right"><b>Jumlah</b></td><td class="n"><b>${tp.reduce((a, t) => a + num(t.jp), 0)} JP</b></td><td></td></tr></tbody></table>`;
  }
  if (j === 'PROTA') {
    const b = isi.baris || [];
    return `<table ${T_ATTR}><thead><tr><th>Semester</th><th>No</th><th>Kode TP</th><th>Tujuan Pembelajaran</th><th>Materi Pokok</th><th>Alokasi Waktu</th><th>Minggu</th></tr></thead><tbody>
      ${['1', '2'].map(s => { const d = b.filter(r => String(r.semester) === s); return d.map((r, i) => `<tr>${i === 0 ? `<td class="n" rowspan="${d.length + 1}"><b>${s}</b><br><small>${(m.mingguEfektif || {})[s] || '-'} mg efektif</small></td>` : ''}<td class="n">${i + 1}</td><td class="n">${esc(r.kode)}</td><td>${esc(r.tp)}</td><td>${esc(r.materi_pokok)}</td><td class="n">${esc(r.jp)} JP</td><td class="n">${esc(r.alokasi_minggu)}</td></tr>`).join('') + (d.length ? `<tr><td colspan="4" style="text-align:right"><b>Jumlah Semester ${s}</b></td><td class="n"><b>${d.reduce((a, r) => a + num(r.jp), 0)} JP</b></td><td></td></tr>` : ''); }).join('')}
      <tr><td colspan="5" style="text-align:right"><b>Jumlah 1 Tahun</b></td><td class="n"><b>${b.reduce((a, r) => a + num(r.jp), 0)} JP</b></td><td></td></tr></tbody></table>`;
  }
  if (j === 'PROMES') {
    const mg = isi.minggu || [], b = isi.baris || [], bulan = [...new Set(mg.map(x => x.bulan))], lab = { Libur: 'L', PTS: 'PTS', PAS: 'PAS' };
    return `<table ${T_ATTR} style="font-size:8.5pt"><thead><tr><th rowspan="2">No</th><th rowspan="2">Kode</th><th rowspan="2" style="width:24%">Tujuan Pembelajaran</th><th rowspan="2">JP</th>${bulan.map(bl => `<th colspan="${mg.filter(x => x.bulan === bl).length}">${esc(bl)}</th>`).join('')}</tr>
      <tr>${mg.map(w => `<th>${w.minggu}</th>`).join('')}</tr></thead><tbody>
      ${b.map((r, i) => `<tr><td class="n">${i + 1}</td><td class="n">${esc(r.kode)}</td><td style="font-size:8.5pt">${esc(r.tp)}</td><td class="n">${esc(r.jp)}</td>${mg.map(w => { const v = (r.sebaran || {})[w.bulan + '|' + w.minggu]; return w.status !== 'Efektif' ? `<td class="off">${lab[w.status] || ''}</td>` : v ? `<td class="isi">${v}</td>` : '<td></td>'; }).join('')}</tr>`).join('')}
      <tr><td colspan="3" style="text-align:right"><b>Jumlah</b></td><td class="n"><b>${b.reduce((a, r) => a + num(r.jp), 0)}</b></td><td colspan="${mg.length}">Keterangan: L = Libur, PTS = Penilaian Tengah Semester, PAS = Penilaian Akhir Semester. ${mg.filter(w => w.status === 'Efektif').length} minggu efektif × ${isi.jpMinggu || m.jp} JP.</td></tr></tbody></table>`;
  }
  if (j === 'KKTP') {
    return (isi.kktp || []).map((k, i) => `<h2 class="ds">${i + 1}. ${esc(k.kode)} — ${esc(k.tp || '')}</h2><p><b>Pendekatan:</b> ${esc(k.pendekatan)} · <b>Teknik:</b> ${esc(k.teknik)} · <b>Instrumen:</b> ${esc(k.instrumen)}</p>
      ${k.pendekatan === 'Rubrik' ? `<table ${T_ATTR}><thead><tr><th>Aspek</th><th>Baru Berkembang</th><th>Layak</th><th>Cakap</th><th>Mahir</th></tr></thead><tbody>${(k.rubrik || []).map(r => `<tr><td><b>${esc(r.aspek)}</b></td><td>${esc(r.baru_berkembang)}</td><td>${esc(r.layak)}</td><td>${esc(r.cakap)}</td><td>${esc(r.mahir)}</td></tr>`).join('')}</tbody></table>`
        : `<p><b>Kriteria ketercapaian:</b></p>${li(k.kriteria)}${k.pendekatan === 'Interval Nilai' ? `<table ${T_ATTR}><thead><tr><th style="width:22%">Interval</th><th>Tindak Lanjut</th></tr></thead><tbody>${(k.interval || []).map(r => `<tr><td class="n">${esc(r.rentang)}</td><td>${esc(r.keterangan)}</td></tr>`).join('')}</tbody></table>` : ''}`}`).join('');
  }
  // RPM
  const L = (isi.rpm || []).filter((x, i) => op.p == null || op.p < 0 || i === op.p);
  return L.map((r, n) => { const pg = r.pengalaman || {}, ds = r.desain || {}, id = r.identifikasi || {}, as = r.asesmen || {};
    return `${n ? '<div class="pb"></div>' + kopHtml() + `<h1 class="dt">RENCANA PEMBELAJARAN MENDALAM (RPM)</h1>` : ''}
    <table ${T_ATTR} class="ident"><tbody><tr><td class="l">Mata Pelajaran</td><td>${esc(det.paket.mapel)}</td><td class="l">Kelas / Fase</td><td>${esc(det.paket.kelas)} / Fase ${esc(det.paket.fase)}</td></tr>
      <tr><td class="l">Semester</td><td>${esc(det.paket.semester)} / ${det.paket.semester === '1' ? 'Ganjil' : 'Genap'}</td><td class="l">Alokasi Waktu</td><td>${esc(r.jp || '')} × 35 menit (${esc(r.alokasi_menit)} menit)</td></tr>
      <tr><td class="l">Pertemuan ke-</td><td>${esc(r.pertemuan)}</td><td class="l">Topik</td><td>${esc(r.judul)}</td></tr></tbody></table>
    <h2 class="ds">I. Identifikasi</h2><ul><li><b>Murid:</b> ${esc(id.murid)}</li><li><b>Materi Pelajaran:</b> ${esc(id.materi)}</li><li><b>Dimensi Profil Lulusan:</b> ${esc((id.dimensi || []).join(', '))}</li></ul>
    <h2 class="ds">II. Desain Pembelajaran</h2><ul><li><b>Tujuan Pembelajaran (${esc(r.kode_tp)}):</b> ${esc(ds.tujuan)}</li><li><b>Praktik Pedagogis:</b> ${esc(ds.praktik_pedagogis)}</li><li><b>Kemitraan Pembelajaran:</b> ${esc(ds.kemitraan)}</li><li><b>Lingkungan Belajar:</b> ${esc(ds.lingkungan)}</li><li><b>Pemanfaatan Digital:</b> ${esc(ds.digital)}</li></ul>
    <h2 class="ds">III. Pengalaman Belajar</h2>${[['memahami', 'Memahami'], ['mengaplikasi', 'Mengaplikasi'], ['merefleksi', 'Merefleksi']].map(([k, l], x) => `<p><b>${x + 1}. ${l} (${esc((pg[k] || {}).menit)} menit)</b> <i>— ${esc(((pg[k] || {}).prinsip || []).join(', '))}</i><br>${esc((pg[k] || {}).kegiatan).replace(/\n/g, '<br>')}</p>`).join('')}
    <h2 class="ds">IV. Asesmen</h2><ul><li><b>Asesmen Awal:</b> ${esc(as.awal)}</li><li><b>Asesmen Proses:</b> ${esc(as.proses)}</li><li><b>Asesmen Akhir:</b> ${esc(as.akhir)}</li></ul>
    ${ttdHtml({ det })}`; }).join('');
}
function dokHtml(det, j, op = {}) {
  const body = dokBody(det, j, op);
  return `<div class="doc">${kopHtml()}<h1 class="dt">${esc(LABEL_PANJANG[j].toUpperCase())}</h1><div class="dsub">${subJudul(det)}</div>${body}${j === 'RPM' ? '' : ttdHtml({ det })}</div>`;
}
function paperHtml(det, j, op = {}) {
  if (!SELESAI.includes(det.dok[j].status) && !(det.dok[j].isi && Object.keys(det.dok[j].isi).length)) return `<div class="paper ${ORIENTASI[j]}"><div class="doc">${kopHtml()}<p style="text-align:center;margin-top:60px;color:#666">${esc(LABEL[j])} belum tersedia.</p></div></div>`;
  if (j === 'RPM' && (op.semuaRpm || op.p == null || op.p < 0)) {
    const L = (det.dok.RPM.isi || {}).rpm || [];
    return L.map((r, i) => `<div class="paper portrait"><div class="doc">${kopHtml()}<h1 class="dt">RENCANA PEMBELAJARAN MENDALAM (RPM)</h1>${dokBody(det, 'RPM', { p: i })}</div></div>`).join('');
  }
  if (j === 'RPM') return `<div class="paper portrait"><div class="doc">${kopHtml()}<h1 class="dt">RENCANA PEMBELAJARAN MENDALAM (RPM)</h1>${dokBody(det, 'RPM', op)}</div></div>`;
  return `<div class="paper ${ORIENTASI[j]}">${dokHtml(det, j, op)}</div>`;
}
function pasPaper() {
  $$('.paper-wrap').forEach(w => {
    const s = w.querySelector('.paper-scale'), p = w.querySelector('.paper'); if (!s || !p) return;
    s.style.zoom = 1; const avail = w.clientWidth - 32, pw = p.offsetWidth;
    s.style.zoom = S.page === 'cetak' && S.zoom ? S.zoom : Math.min(1, avail / pw);
    const z = $('#zoomVal'); if (z) z.textContent = Math.round(num(s.style.zoom, 1) * 100) + '%';
  });
}
function cetakHtml(html, orient) {
  $('#printRoot').innerHTML = html;
  let st = $('#pageStyle'); if (!st) { st = document.createElement('style'); st.id = 'pageStyle'; document.head.appendChild(st); }
  st.textContent = `@page{size:A4 ${orient};margin:12mm 12mm 14mm 14mm}`;
  setTimeout(() => { window.print(); setTimeout(() => { $('#printRoot').innerHTML = ''; }, 500); }, 60);
}
const CSS_EKSPOR = `body{font-family:'Times New Roman',serif;font-size:11pt;color:#111}table{border-collapse:collapse;width:100%}th,td{border:1px solid #333;padding:4px;vertical-align:top;font-size:10pt}th{background:#E8EEF5}
.kop{text-align:center;border-bottom:3px double #111;padding-bottom:6px;margin-bottom:12px}.kop img{width:60px;height:60px}.k1{font-weight:bold}.k2{font-size:15pt;font-weight:bold}.k3{font-size:9.5pt}
h1{font-size:13pt;text-align:center;margin:6px 0 2px}.dsub{text-align:center;margin-bottom:10px}h2{font-size:11pt;margin:10px 0 4px}.n,.c{text-align:center}.off{background:#EEEEEE;color:#666;text-align:center}.isi{background:#E8EEF5;text-align:center;font-weight:bold}
.ttd{margin-top:20px}.ttd>div{display:inline-block;width:48%;text-align:center;vertical-align:top}.nm{margin-top:50px;font-weight:bold;text-decoration:underline}.l{font-weight:bold;background:#F5F7FA}`;
function htmlEkspor(det, j, op) {
  let inner = j === 'RPM' ? ((det.dok.RPM.isi || {}).rpm || []).map((r, i) => (op.p != null && op.p >= 0 && op.p !== i) ? '' : `${kopHtml()}<h1 class="dt">RENCANA PEMBELAJARAN MENDALAM (RPM)</h1>${dokBody(det, 'RPM', { p: i })}<br style="page-break-before:always">`).join('') : dokHtml(det, j, op);
  inner = inner.replace(/<div class="kop">([\s\S]*?)<\/div><span><\/span><\/div>/g, (a) => a.replace('<span></span>', ''));
  return `<!DOCTYPE html><html><head><meta charset="utf-8"><style>${CSS_EKSPOR}</style></head><body>${inner}</body></html>`;
}

/* ============================== PRATINJAU & CETAK ============================== */
PAGES.cetak = {
  judul: 'Pratinjau & Cetak', crumb: 'Pratinjau & Cetak A4',
  render() {
    const id = S.params.id, det = S.paket[id];
    if (!det) { RUN.muatDetail(id).then(d => d ? S.page === 'cetak' && render(true) : go('arsip')); return '<div class="skel" style="height:600px"></div>'; }
    const j = S.params.jenis && det.dok[S.params.jenis] ? S.params.jenis : 'ATP', p = S.params.p == null ? -1 : num(S.params.p, -1), L = (det.dok.RPM.isi || {}).rpm || [];
    const opsi = JENIS.map(x => x === 'RPM' ? `<option value="RPM|-1" ${j === 'RPM' && p < 0 ? 'selected' : ''}>RPM — Semua pertemuan (${L.length})</option>` + L.map((r, i) => `<option value="RPM|${i}" ${j === 'RPM' && p === i ? 'selected' : ''}>RPM — Pertemuan ${r.pertemuan}: ${esc(r.judul).slice(0, 40)}</option>`).join('') : `<option value="${x}|-1" ${j === x ? 'selected' : ''}>${LABEL_PANJANG[x]}</option>`).join('');
    const bolehUnduh = !isGuru() || det.paket.pembuat === S.me.email;
    return `<div class="card" style="padding:12px 16px;margin-bottom:16px"><div class="row">
      <button class="btn btn-ghost btn-icon" data-act="kembali" aria-label="Kembali">${ic('arrow-left')}</button>
      <select class="select" style="width:auto;max-width:360px" data-ch="ctkDok" aria-label="Dokumen">${opsi}</select>
      <span class="chip outline">${ic('file', 'sm')}A4 ${ORIENTASI[j] === 'landscape' ? 'Landscape' : 'Portrait'}</span>
      <div class="row" style="gap:2px;border:1px solid var(--line);border-radius:8px;padding:2px"><button class="icon-btn" style="width:34px;height:34px" data-act="ctkZoom" data-d="-0.1" aria-label="Perkecil">${ic('minus', 'sm')}</button><span class="mono" id="zoomVal" style="min-width:48px;text-align:center">100%</span><button class="icon-btn" style="width:34px;height:34px" data-act="ctkZoom" data-d="0.1" aria-label="Perbesar">${ic('plus', 'sm')}</button></div>
      <span class="spacer"></span>
      ${bolehUnduh ? `<button class="btn btn-ghost" data-act="ctkEkspor" data-f="docs">${ic('file-text')}Google Docs</button><button class="btn btn-ghost" data-act="ctkEkspor" data-f="pdf">${ic('file-down')}Unduh PDF</button><button class="btn btn-ghost" data-act="ctkExcel">${ic('sheet')}Excel</button>` : ''}
      <button class="btn btn-primary" data-act="ctkPrint">${ic('printer')}Cetak</button></div></div>
    <div class="paper-wrap" id="paperWrap"><div class="paper-scale">${paperHtml(det, j, { p })}</div></div>`;
  },
  sesudah() { pasPaper(); }
};
Object.assign(ACT, {
  ctkDok: el => { const [j, p] = el.value.split('|'); S.params.jenis = j; S.params.p = +p; render(true); },
  ctkZoom: el => { const s = $('.paper-scale'); S.zoom = Math.max(.3, Math.min(1.6, num(s.style.zoom, 1) + num(el.dataset.d))); pasPaper(); },
  ctkPrint: () => { const det = S.paket[S.params.id], j = S.params.jenis || 'ATP'; cetakHtml(paperHtml(det, j, { p: S.params.p == null ? -1 : S.params.p }), ORIENTASI[j]); },
  ctkEkspor: el => UI.sibuk(el, async () => {
    const det = S.paket[S.params.id], j = S.params.jenis || 'ATP', f = el.dataset.f;
    const r = await API('ekspor.dokumen', { id_paket: det.paket.id_paket, jenis: j, html: htmlEkspor(det, j, { p: S.params.p == null ? -1 : S.params.p }), orientasi: ORIENTASI[j], format: f });
    if (!r.success) return UI.toast(r.message, 'bad');
    const d = r.data;
    if (f === 'docs') return UI.modal({ judul: 'Google Docs siap', isi: `<div class="banner ok">${ic('circle-check')}<div><b>${esc(d.nama)}</b><br>Tersimpan di folder Arsip_PDF_Perangkat_Ajar › TA › Kelas › Mapel.</div></div>`, kaki: `<button class="btn btn-ghost" data-tutup>Tutup</button><a class="btn btn-primary" href="${esc(d.url)}" target="_blank" rel="noopener">${ic('external-link')}Buka Google Docs</a>` });
    let blobUrl = ''; try { const bin = atob(d.b64), u8 = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i); blobUrl = URL.createObjectURL(new Blob([u8], { type: 'application/pdf' })); } catch (e) { }
    UI.modal({ judul: 'Pratinjau PDF', sub: esc(d.nama) + (d.cara === 'html' ? ' · mode sederhana (aktifkan Drive API untuk orientasi landscape)' : ''), lebar: 'lg',
      isi: `<iframe src="${esc(d.preview)}" style="width:100%;height:65vh;border:1px solid var(--line);border-radius:8px;background:#fff" title="Pratinjau PDF" allow="autoplay"></iframe>`,
      kaki: `<button class="btn btn-ghost" data-tutup>Tutup</button><a class="btn btn-ghost" href="${esc(d.url)}" target="_blank" rel="noopener">${ic('external-link')}Buka di Drive</a>${blobUrl ? `<a class="btn btn-primary" href="${blobUrl}" download="${esc(d.nama)}">${ic('download')}Unduh PDF</a>` : ''}` });
    const ring = (S.d.arsip || []).find(p => p.id_paket === det.paket.id_paket); if (ring && ring.dok[j]) ring.dok[j].pdf = d.fileId;
  }),
  ctkExcel: el => UI.sibuk(el, () => unduhExcel(S.paket[S.params.id], S.params.jenis || 'ATP'))
});

/* ================================== EXCEL ================================== */
function muatXlsx() {
  if (window.XLSX) return Promise.resolve(window.XLSX);
  return new Promise(res => { const s = document.createElement('script'); s.src = './js/vendor/xlsx.full.min.js'; s.onload = () => res(window.XLSX); s.onerror = () => { UI.toast('Gagal memuat pustaka Excel. Periksa koneksi.', 'bad'); res(null); }; document.head.appendChild(s); });
}
function barisExcel(det, j) {
  const isi = det.dok[j].isi || {};
  if (j === 'CPTP') return (isi.baris || []).map((r, i) => ({ No: i + 1, 'ID CP': r.id_cp, Elemen: r.elemen, Kompetensi: r.kompetensi, 'Lingkup Materi': r.lingkup_materi, 'Tujuan Pembelajaran': r.tujuan_pembelajaran }));
  if (j === 'ATP') return (isi.tp || []).map((t, i) => ({ No: i + 1, 'Kode TP': t.kode, 'Tujuan Pembelajaran': t.rumusan, Elemen: t.elemen, 'ID CP': t.id_cp, 'Lingkup Materi': t.lingkup_materi, JP: num(t.jp), 'Dimensi Profil Lulusan': (t.dimensi || []).join(', ') }));
  if (j === 'PROTA') return (isi.baris || []).map(r => ({ Semester: r.semester, 'Kode TP': r.kode, 'Tujuan Pembelajaran': r.tp, 'Materi Pokok': r.materi_pokok, JP: num(r.jp), Minggu: num(r.alokasi_minggu) }));
  if (j === 'PROMES') return (isi.baris || []).map(r => Object.assign({ 'Kode TP': r.kode, 'Tujuan Pembelajaran': r.tp, JP: num(r.jp) }, Object.fromEntries((isi.minggu || []).map(w => [w.bulan.slice(0, 3) + ' M' + w.minggu, w.status !== 'Efektif' ? (w.status === 'Libur' ? 'L' : w.status) : num((r.sebaran || {})[w.bulan + '|' + w.minggu]) || '']))));
  if (j === 'KKTP') return [].concat(...(isi.kktp || []).map(k => k.pendekatan === 'Rubrik' ? (k.rubrik || []).map(r => ({ 'Kode TP': k.kode, Pendekatan: k.pendekatan, Aspek: r.aspek, 'Baru Berkembang': r.baru_berkembang, Layak: r.layak, Cakap: r.cakap, Mahir: r.mahir, Teknik: k.teknik, Instrumen: k.instrumen }))
    : (k.kriteria || []).map(c => ({ 'Kode TP': k.kode, Pendekatan: k.pendekatan, Kriteria: c, Teknik: k.teknik, Instrumen: k.instrumen }))));
  return (isi.rpm || []).map(r => ({ Pertemuan: r.pertemuan, 'Kode TP': r.kode_tp, Judul: r.judul, Menit: r.alokasi_menit, Murid: (r.identifikasi || {}).murid, Materi: (r.identifikasi || {}).materi, Dimensi: ((r.identifikasi || {}).dimensi || []).join(', '),
    'Praktik Pedagogis': (r.desain || {}).praktik_pedagogis, Kemitraan: (r.desain || {}).kemitraan, Lingkungan: (r.desain || {}).lingkungan, Digital: (r.desain || {}).digital,
    Memahami: ((r.pengalaman || {}).memahami || {}).kegiatan, Mengaplikasi: ((r.pengalaman || {}).mengaplikasi || {}).kegiatan, Merefleksi: ((r.pengalaman || {}).merefleksi || {}).kegiatan,
    'Asesmen Awal': (r.asesmen || {}).awal, 'Asesmen Proses': (r.asesmen || {}).proses, 'Asesmen Akhir': (r.asesmen || {}).akhir }));
}
async function unduhExcel(det, hanya) {
  const X = await muatXlsx(); if (!X || !det) return;
  const wb = X.utils.book_new();
  (hanya ? [hanya] : JENIS).forEach(j => { const rows = barisExcel(det, j); X.utils.book_append_sheet(wb, X.utils.json_to_sheet(rows.length ? rows : [{ Keterangan: 'Belum ada isi' }]), LABEL[j].replace(/[–\s]/g, '_').slice(0, 30)); });
  const p = det.paket; X.writeFile(wb, `${hanya ? LABEL[hanya].replace(/[–\s]/g, '_') : 'Paket'}_${(singkat(p.mapel)).replace(/\W+/g, '_')}_Kelas${p.kelas}_Sem${p.semester}.xlsx`);
  UI.toast('File Excel diunduh.');
}

/* ================================== MULAI ================================== */
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
