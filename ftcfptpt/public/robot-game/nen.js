/* Phần nối mạng của trang, thay cho máy chủ riêng:
   - Bảng thông số: đọc Google Sheet của đội (mã nằm trong cauhinh.js), hỏi lại mỗi 15 giây.
   - Phòng đấu: máy của chủ phòng nối thẳng tới máy đồng đội bằng WebRTC, PeerJS chỉ giúp hai máy tìm thấy nhau. */
'use strict';
(() => {
  const CFG = window.CAUHINH || {}, PRE = 'ftc23321-';
  /* --- bảng thông số --- */
  let n = 0; const readSheet = () => new Promise((ok, no) => {
    const cb = 'gs_' + (++n), s = document.createElement('script'), end = () => { clearTimeout(t); delete window[cb]; s.remove(); }, t = setTimeout(() => { window[cb] = () => { }; s.remove(); no(Error('timeout')); }, 9000);
    window[cb] = r => { end(); if (!r || r.status === 'error' || !r.table) return no(Error('sheet')); const d = {}; for (const row of r.table.rows) { const c = row.c || [], k = c[5] && String(c[5].v || ''), v = c[2] && c[2].v, m = /^([a-z-]+)\.([a-z0-9]+)$/.exec(k); if (m && Number.isFinite(v)) (d[m[1]] = d[m[1]] || {})[m[2]] = v; } ok(d); };
    s.onerror = () => { end(); no(Error('net')); }; s.src = `https://docs.google.com/spreadsheets/d/${encodeURIComponent(CFG.sheet)}/gviz/tq?headers=1&tqx=responseHandler:${cb}&_=${Date.now()}`; document.head.append(s); });
  const db = { collection: () => ({ onSnapshot(next, err) { let on = true, good = 0; const go = async () => { if (!on) return; if (!document.hidden || !good) try { const d = await (window.__sheet || readSheet)(); good = 1; next({ docs: Object.keys(d).map(id => ({ id, exists: true, data: () => d[id] })), metadata: { fromCache: false, hasPendingWrites: false } }); } catch (e) { if (!good) window.dispatchEvent(new Event('sheetloi')); } setTimeout(go, 15000); }; go(); addEventListener('visibilitychange', () => { }); return () => { on = false; }; } }) };
  /* --- phòng đấu --- */
  const now = () => performance.now();
  function join(name, host) {
    return new Promise((ok, no) => {
      const P = new Map(), seen = new Map(), hs = new Set(), conns = new Map(); let mine = null, snap = [], dirty = false, tm = 0, seq = 0, open = false, dead = false, hb = 0; const id = PRE + name, peer = host ? new Peer(id, window.PEER_OPT) : new Peer(undefined, window.PEER_OPT);
      const fail = c => { if (!open) { clearTimeout(to); try { peer.destroy(); } catch (e) { } no({ code: c }); } }, to = setTimeout(() => fail('timeout'), 15000);
      const fire = () => { if (dirty || dead) return; dirty = true; setTimeout(() => { dirty = false; snap = [...P.values()]; for (const h of hs) h({ peers: snap, joined: [], left: [], updated: [] }); }, 4); };
      const tell = (c, m) => { if (c.open && !(c.dataChannel && c.dataChannel.bufferedAmount > 65536)) c.send(m); };
      const push = () => { if (tm || !mine) return; tm = setTimeout(() => { tm = 0; if (dead) return; const m = { p: mine.peer, n: ++seq, d: mine.presence }; for (const c of conns.values()) tell(c, m); }, 30); };
      const pub = d => { const q = { ...d }; for (const k of ['i', 'h', 'l', 's', 'st']) delete q[k]; return q; };   // người vào phòng không thể tự nhận là chủ phòng
      const drop = p => { conns.delete(p); if (P.delete(p)) { if (host) for (const c of conns.values()) tell(c, { bye: p }); fire(); } };
      const got = (from, m) => { if (!m || typeof m !== 'object') return; seen.set(from, now()); if (!host && m.bye) { if (P.delete(m.bye)) fire(); return; } const p = host ? from : String(m.p || ''); if (!p || p === mine.peer || !m.d || typeof m.d !== 'object') return; const o = P.get(p); if (o && o.n && m.n <= o.n) return; if (host && P.size > 12 && !o) return; let d = m.d; if (host) { d = { ...d }; for (const k of ['h', 'l', 's', 'st']) delete d[k]; }
        P.set(p, { peer: p, by: null, isMe: false, sameTab: false, kind: 'viewer', guest: true, presence: d, updatedAt: Date.now(), n: m.n }); if (host) { const a = JSON.stringify(pub(d)), b = o ? JSON.stringify(pub(o.presence)) : ''; if (a !== b) for (const [k, c] of conns) if (k !== p) tell(c, { p, n: m.n, d: pub(d) }); } fire(); };
      const wire = c => { c.on('open', () => { conns.set(c.peer, c); seen.set(c.peer, now()); if (host) for (const q of P.values()) tell(c, { p: q.peer, n: q.n || ++seq, d: q.sameTab ? q.presence : pub(q.presence) }); else { open = true; clearTimeout(to); ok(R); } push(); }); c.on('data', m => got(c.peer, m)); c.on('close', () => drop(c.peer)); c.on('error', () => { }); };
      const start = pid => { mine = { peer: pid, by: null, isMe: true, sameTab: true, kind: 'viewer', guest: false, presence: {}, updatedAt: Date.now() }; P.set(pid, mine); snap = [mine]; };
      peer.on('open', pid => { if (mine) return; start(pid); hb = setInterval(() => { push(); for (const [p, t] of seen) if (now() - t > 9000 && !document.hidden) { seen.delete(p); const c = conns.get(p); if (c) try { c.close(); } catch (e) { } drop(p); } }, 1000); if (host) { open = true; clearTimeout(to); ok(R); } else wire(peer.connect(id, { serialization: 'json', reliable: false })); });
      peer.on('connection', c => { if (host) wire(c); else c.close(); }); peer.on('disconnected', () => { if (!dead) setTimeout(() => { try { if (!dead && !peer.destroyed) peer.reconnect(); } catch (e) { } }, 2000); }); peer.on('error', e => fail(e && e.type || 'loi'));
      const R = { name, presence: async p => { const q = { ...mine.presence }; for (const k in p) if (p[k] === null) delete q[k]; else q[k] = p[k]; mine = { ...mine, presence: q }; P.set(mine.peer, mine); push(); fire(); }, peers: () => snap, onPeers(h) { hs.add(h); fire(); return () => hs.delete(h); }, connected: () => conns.size > 0,
        leave: async () => { dead = true; hs.clear(); clearInterval(hb); for (const c of conns.values()) try { c.close(); } catch (e) { } setTimeout(() => peer.destroy(), 200); } };
      addEventListener('pagehide', () => { for (const c of conns.values()) try { c.close(); } catch (e) { } peer.destroy(); });
    });
  }
  const lobby = { join, presence: async () => { }, peers: () => [], onPeers: () => () => { } };
  window.claude = { use: async k => k === 'db' ? (CFG.sheet ? db : null) : k === 'user' ? { canEdit: async () => false } : k === 'room' ? (window.Peer && window.RTCPeerConnection ? lobby : null) : null };
})();
