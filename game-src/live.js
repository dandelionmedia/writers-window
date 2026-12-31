// 실시간 방문자: 위치만 주고받습니다. 이름은 정해진 목록에서 자동으로 붙고, 글이나 개인정보는 보내지 않습니다.
import { RealtimeClient } from '@supabase/realtime-js';

const FIRST = ['푸른', '고요한', '반짝이는', '느긋한', '용감한', '다정한', '새벽', '달빛'];
const SECOND = ['연필', '책갈피', '원고지', '만년필', '타자기', '잉크', '서재', '문장'];
const COLORS = 6, KEEP = 12000, MAX = 20;

function connect(onMessage) {
  const { url, key } = window.LIVE_CONFIG || {};
  if (url && key) {
    const client = new RealtimeClient(`${url.replace(/^http/, 'ws').replace(/\/$/, '')}/realtime/v1`, { params: { apikey: key } });
    let ready = false; const room = client.channel('writers-window-study', { config: { broadcast: { self: false } } });
    room.on('broadcast', { event: 'm' }, ({ payload }) => onMessage(payload)).subscribe((s) => { ready = s === 'SUBSCRIBED'; });
    return (m) => { if (ready) room.send({ type: 'broadcast', event: 'm', payload: m }); };
  }
  // 설정 전에는 내 컴퓨터(localhost)에서 창 여러 개로 시험할 때만 작동
  if (['localhost', '127.0.0.1'].includes(location.hostname) && window.BroadcastChannel) {
    const room = new BroadcastChannel('writers-window-study'); room.onmessage = (e) => onMessage(e.data);
    return (m) => room.postMessage(m);
  }
  return null;
}

export function startLive(getMe, onChange) {
  const guests = new Map(), id = Array.from(crypto.getRandomValues(new Uint8Array(8)), (b) => b.toString(16).padStart(2, '0')).join('');
  const look = [Math.floor(Math.random() * FIRST.length), Math.floor(Math.random() * SECOND.length), Math.floor(Math.random() * COLORS)];
  const num = (v, lo, hi) => (Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : 0);
  const send = connect((m) => {
    // 받은 값은 믿지 않고 범위 안의 숫자만 사용
    if (!m || typeof m.id !== 'string' || !/^[0-9a-f]{16}$/.test(m.id) || m.id === id) return;
    if (m.bye) { if (guests.delete(m.id)) onChange(guests.size); return; }
    const fresh = !guests.has(m.id); if (fresh && guests.size >= MAX) return;
    const l = Array.isArray(m.l) ? m.l : [], pick = (v, n) => Math.floor(num(v, 0, n - 1));
    guests.set(m.id, { name: `${FIRST[pick(l[0], FIRST.length)]} ${SECOND[pick(l[1], SECOND.length)]}`, color: pick(l[2], COLORS), x: num(m.x, -5.7, 5.7), z: num(m.z, -4.2, 4.2), r: num(m.r, -100, 100), in: m.in === 1, at: performance.now() });
    if (fresh) { onChange(guests.size); last = ''; }
  });
  if (!send) return null;
  let last = '', beat = 0;
  const tick = () => {
    const now = performance.now(), me = getMe(), m = { id, l: look, x: +me.x.toFixed(2), z: +me.z.toFixed(2), r: +me.r.toFixed(2), in: me.playing ? 1 : 0 }, text = JSON.stringify(m);
    if (text !== last || now - beat > 4000) { send(m); last = text; beat = now; }
    for (const [k, g] of guests) if (now - g.at > KEEP) { guests.delete(k); onChange(guests.size); }
  };
  setInterval(tick, 250); tick(); addEventListener('pagehide', () => send({ id, bye: 1 }));
  return guests;
}
