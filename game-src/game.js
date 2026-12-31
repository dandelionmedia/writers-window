// 작가의 서재 3D 게임 원본입니다. 홈페이지는 이 파일을 묶은 js/game.js 를 사용합니다.
// 수정한 뒤: game-src 폴더에서  npm install  →  npm run build
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import coverVideo from '../images/cover-ai-video.jpg';
import coverDream from '../images/cover-childhood-dream.jpg';
import coverTable from '../images/cover-safe-table.jpg';
import facePhoto from '../images/face-kim.jpg';
import { startLive } from './live.js';

/* ───────── 내용: 문구를 바꾸려면 여기만 고치면 됩니다 ───────── */
const SPOTS = {
  window: {
    label: '창문', piece: '생각 조각', at: [0, -3.45], look: [0, -4.5], mark: [0, 3.0, -4.2],
    pages: ['창밖으로 세상이 보입니다. 작가의 창은 작가의 생각과 이야기를 세상과 연결하는 새로운 창입니다.',
            '생각을 글로, 글을 책으로, 책을 세상으로. 당신은 어떤 이야기를 전하고 싶나요?'],
    links: [['작가의 창 이야기 보기', 'about.html', '출판사 소개']],
  },
  shelf: {
    label: '책장', piece: '영감 조각', at: [2.65, -3.2], look: [3.9, -4.5], mark: [4, 4.05, -4.0],
    pages: ['1기 클래스에서 태어난 책 세 권이 놓여 있습니다. 2026년 11월, 4주 과정에 도전한 세 작가의 책입니다.',
            '어떤 책을 살펴볼까요?'],
    links: [['AI 영상제작의 기초부터 실전까지 (김유성)', 'books/ai-video.html', 'AI 영상제작의 기초부터 실전까지'],
            ['하다 보니, 어릴 적 꿈을 향해 가고 있었다 (김진아)', 'books/childhood-dream.html', '하다 보니, 어릴 적 꿈을 향해 가고 있었다'],
            ['안전한 식탁의 비밀 (김용연)', 'books/safe-table.html', '안전한 식탁의 비밀']],
  },
  board: {
    label: '4주 칠판', piece: '계획 조각', at: [-4.65, 0.2], look: [-6, 0.2], mark: [-5.7, 3.45, 0.2],
    pages: ['칠판에 책이 되는 4주가 적혀 있습니다. 1주는 주제와 목차, 2주는 원고 집필입니다.',
            '3주에는 원고를 완성하고 디자인합니다. 4주에는 전자책 출판에 도전합니다.'],
    links: [['4주 책쓰기 클래스 보기', 'class.html', '책쓰기 클래스']],
  },
  frame: {
    label: '대표의 액자', piece: '원칙 조각', at: [-2.75, -3.5], look: [-3.7, -4.5], mark: [-3.7, 3.55, -4.3],
    pages: ['액자에 작가의 창이 지키는 원칙이 적혀 있습니다.',
            '"AI는 창작을 돕는 도구입니다. 책의 주인공은 언제나 작가입니다."'],
    links: [['김유성 대표 소개 보기', 'about.html#founder', '대표 소개']],
  },
  desk: { label: '작가의 책상', at: [0, 0.65], look: [0, -0.5], mark: [0, 2.35, -0.5] },
  cat: { label: '고양이', at: [2.3, 2.6], look: [3.2, 2.3], mark: [3.2, 1.05, 2.3],
    pages: ['고양이가 원고 위에서 잠들었습니다. 마감은 고양이에게 중요하지 않은 모양입니다.'], links: [] },
};
const PIECES = ['window', 'shelf', 'board', 'frame'];
const CONTACT = ['내 책 상담하기', 'contact.html', '내 책 상담하기'];

/* ───────── 화면 요소 ───────── */
const $ = (s) => document.querySelector(s);
const study = $('.study'), canvas = $('.game-canvas'), ui = $('.game-ui');
const labelsBox = $('.game-labels'), dialog = $('.game-dialog'), dName = $('.dialog-name'), dText = $('.dialog-text');
const dActions = $('.dialog-actions'), dForm = $('.dialog-form'), toast = $('.game-toast'), reward = $('.game-reward');
const stick = $('.game-stick'), knob = $('.game-stick span'), actBtn = $('.game-act'), soundBtn = $('.game-sound');
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const touch = matchMedia('(pointer: coarse)').matches;

/* ───────── 기본 설정 ───────── */
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
let ratio = Math.min(devicePixelRatio || 1, touch ? 1.5 : 1.75);
renderer.setPixelRatio(ratio);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.2;
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x0a1c49);
const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 60);

const C = { navy: 0x0e2660, deep: 0x081b42, blue: 0x1246ff, sky: 0x7fa2ff, pale: 0xdfe8ff, white: 0xffffff, wood: 0xa97648, oak: 0xd3a06a, lamp: 0xffd98a };
const mats = {};
const mat = (color, o = {}) => {
  const k = color + JSON.stringify(o);
  return (mats[k] ||= new THREE.MeshStandardMaterial({ color, roughness: 0.75, ...o }));
};
function add(geo, m, x, y, z, parent = scene, cast = true) {
  const mesh = new THREE.Mesh(geo, m);
  mesh.position.set(x, y, z); mesh.castShadow = cast; mesh.receiveShadow = true;
  parent.add(mesh); return mesh;
}
const box = (w, h, d, color, x, y, z, parent, o) =>
  add(new RoundedBoxGeometry(w, h, d, 2, Math.min(0.045, w / 3, h / 3, d / 3)), mat(color, o), x, y, z, parent);
const cyl = (r1, r2, h, color, x, y, z, parent, o) => add(new THREE.CylinderGeometry(r1, r2, h, 24), mat(color, o), x, y, z, parent);
const ball = (r, color, x, y, z, parent, o) => add(new THREE.SphereGeometry(r, 24, 18), mat(color, o), x, y, z, parent);
const group = (x, y, z, spot) => { const g = new THREE.Group(); g.position.set(x, y, z); if (spot) g.userData.spot = spot; scene.add(g); return g; };
let seed = 7;
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);

function paint(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
const FONT = '"Pretendard Variable", Pretendard, "Malgun Gothic", sans-serif';

/* ───────── 방 ───────── */
function buildRoom() {
  const floorTex = paint(1024, 768, (g, w, h) => {
    const tones = ['#8A6143', '#93694A', '#7F583C', '#9A7050'];
    for (let r = 0; r < 12; r++) {
      let x = -rnd() * 200;
      while (x < w) { const L = 180 + rnd() * 160; g.fillStyle = tones[Math.floor(rnd() * 4)]; g.fillRect(x, r * 64, L, 64); g.fillStyle = '#5A3C29'; g.fillRect(x + L - 3, r * 64, 3, 64); x += L; }
      g.fillStyle = '#5A3C29'; g.fillRect(0, r * 64, w, 3);
    }
  });
  box(12.5, 0.4, 9.4, 0x3b2a20, 0, -0.22, 0.05);
  const floor = add(new THREE.PlaneGeometry(12, 9), new THREE.MeshStandardMaterial({ map: floorTex, roughness: 0.55 }), 0, 0, 0, scene, false);
  floor.rotation.x = -Math.PI / 2; floor.userData.floor = true;

  // 창이 뚫린 뒷벽
  const arch = (r, y0, y1) => { const p = new THREE.Path(); p.moveTo(-r, y0); p.lineTo(-r, y1); p.absarc(0, y1, r, Math.PI, 0, true); p.lineTo(r, y0); p.closePath(); return p; };
  const wall = new THREE.Shape(); wall.moveTo(-6, 0); wall.lineTo(6, 0); wall.lineTo(6, 4.8); wall.lineTo(-6, 4.8); wall.closePath();
  wall.holes.push(arch(1.5, 1.05, 2.55));
  add(new THREE.ShapeGeometry(wall, 32), mat(0x4c68a8), 0, 0, -4.5);
  for (const s of [-1, 1]) { const m = add(new THREE.PlaneGeometry(9, 4.8), mat(0x425c9a), s * 6, 2.4, 0, scene, false); m.rotation.y = -s * Math.PI / 2; }
  box(12, 0.24, 0.1, C.pale, 0, 0.12, -4.45); box(12, 0.14, 0.12, C.pale, 0, 4.76, -4.45);
  for (const s of [-1, 1]) { box(0.1, 0.24, 9, C.pale, s * 5.95, 0.12, 0); box(0.12, 0.14, 9, C.pale, s * 5.95, 4.76, 0); }

  // 창틀
  const win = group(0, 0, -4.5, 'window');
  const ring = new THREE.Shape(arch(1.68, 0.95, 2.55).getPoints(32)); ring.holes.push(arch(1.48, 1.1, 2.55));
  add(new THREE.ExtrudeGeometry(ring, { depth: 0.16, bevelEnabled: false, curveSegments: 32 }), mat(C.pale), 0, 0, -0.03, win);
  box(0.09, 2.95, 0.09, C.pale, 0, 2.55, 0.03, win); box(2.98, 0.09, 0.09, C.pale, 0, 2.5, 0.03, win); box(2.98, 0.07, 0.07, C.pale, 0, 1.8, 0.03, win);
  box(3.7, 0.12, 0.5, C.white, 0, 0.98, 0.2, win);
  const hit = add(new THREE.PlaneGeometry(3, 3), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false }), 0, 2.5, 0.05, win, false); hit.receiveShadow = false;
  cyl(0.13, 0.1, 0.22, C.white, -1.4, 1.15, 0.25, win);
  for (let i = 0; i < 5; i++) { const l = ball(0.12, 0x4fa386, -1.4 + Math.cos(i * 1.3) * 0.1, 1.38 + (i % 2) * 0.09, 0.25 + Math.sin(i * 1.3) * 0.1, win); l.scale.set(0.6, 1.5, 0.6); l.rotation.z = Math.cos(i * 1.3) * -0.6; }

  // 창밖 야경
  const skyTex = paint(1024, 640, (g, w, h) => {
    const s = g.createLinearGradient(0, 0, 0, h); s.addColorStop(0, '#0B2478'); s.addColorStop(0.6, '#2F62F2'); s.addColorStop(1, '#93B2FF'); g.fillStyle = s; g.fillRect(0, 0, w, h);
    g.fillStyle = '#fff'; for (let i = 0; i < 90; i++) { g.globalAlpha = 0.4 + rnd() * 0.6; g.beginPath(); g.arc(rnd() * w, rnd() * h * 0.55, 0.8 + rnd() * 1.7, 0, 7); g.fill(); } g.globalAlpha = 1;
    const m = g.createRadialGradient(600, 190, 20, 600, 190, 140); m.addColorStop(0, 'rgba(255,255,255,.75)'); m.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = m; g.fillRect(440, 40, 320, 320);
    g.fillStyle = '#fff'; g.beginPath(); g.arc(600, 190, 38, 0, 7); g.fill(); g.fillStyle = '#D6E1FF'; g.beginPath(); g.arc(588, 180, 7, 0, 7); g.arc(612, 203, 5, 0, 7); g.fill();
    for (const [col, base, amp] of [['#1D44BC', 350, 110], ['#0D276F', 420, 100]]) for (let x = 0; x < w;) {
      const bw = 34 + rnd() * 46, top = base + rnd() * amp; g.fillStyle = col; g.fillRect(x, top, bw, h - top);
      g.fillStyle = '#FFD98A'; for (let y = top + 14; y < h - 20; y += 22) for (let k = 8; k < bw - 10; k += 15) if (rnd() > 0.68) g.fillRect(x + k, y, 6, 8);
      x += bw + 3;
    }
  });
  add(new THREE.PlaneGeometry(8, 4.6), new THREE.MeshBasicMaterial({ map: skyTex, toneMapped: false }), 0, 2.4, -5.6, scene, false);
}

/* ───────── 가구 ───────── */
const covers = [];
function buildFurniture() {
  // 책장
  const sh = group(4, 0, -4.15, 'shelf');
  box(3, 3.8, 0.08, 0x5c3f2b, 0, 1.9, -0.27, sh);
  for (const x of [-1.5, 1.5]) box(0.12, 3.8, 0.62, C.wood, x, 1.9, 0, sh);
  const ys = [0.08, 0.76, 1.42, 2.5, 3.14, 3.76];
  for (const y of ys) box(3.1, 0.09, 0.64, C.oak, 0, y, 0, sh);
  const books = [], tones = [C.blue, C.pale, 0x8fa9e8, C.white, 0x2a51c0, 0xffd98a, 0x5f86ec];
  for (const [i, room] of [[0, 0.58], [1, 0.56], [3, 0.54], [4, 0.52]]) {
    let x = -1.38;
    while (x < 1.3) {
      const w = 0.07 + rnd() * 0.07, h = room * (0.68 + rnd() * 0.3);
      if (rnd() > 0.09) books.push([x + w / 2, ys[i] + 0.045 + h / 2, w * 0.93, h, tones[Math.floor(rnd() * tones.length)]]); else x += 0.12;
      x += w;
    }
  }
  const inst = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ roughness: 0.7 }), books.length);
  const m4 = new THREE.Matrix4(), col = new THREE.Color();
  books.forEach(([x, y, w, h, c], i) => { m4.makeScale(w, h, 0.4).setPosition(x, y, 0); inst.setMatrixAt(i, m4); inst.setColorAt(i, col.set(c)); });
  inst.castShadow = inst.receiveShadow = true; sh.add(inst);
  const loader = new THREE.TextureLoader();
  [coverVideo, coverDream, coverTable].forEach((src, i) => {
    const t = loader.load(src); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
    const side = mat(C.white), front = new THREE.MeshStandardMaterial({ map: t, roughness: 0.5, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: 0.05 });
    const b = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.92, 0.09), [side, side, side, side, front, side]);
    b.position.set(-0.9 + i * 0.9, 1.94, 0.29); b.rotation.x = -0.09; b.castShadow = true; sh.add(b); covers.push(b);
  });
  const glow = new THREE.PointLight(C.lamp, 1.5, 3.2); glow.position.set(4, 2.35, -3.4); scene.add(glow);

  // 책상과 원고
  const d = group(0, 0, -0.5, 'desk');
  box(3, 0.13, 1.35, C.oak, 0, 0.98, 0, d); box(2.8, 0.2, 1.15, C.wood, 0, 0.82, 0, d);
  for (const x of [-1.32, 1.32]) for (const z of [-0.5, 0.5]) box(0.12, 0.8, 0.12, 0x7a5233, x, 0.4, z, d);
  for (const x of [-0.75, 0.75]) { box(1.1, 0.13, 0.03, C.oak, x, 0.82, 0.58, d); box(0.22, 0.035, 0.05, C.white, x, 0.82, 0.61, d); }
  const pageTex = paint(512, 320, (g, w, h) => { g.fillStyle = '#fff'; g.fillRect(0, 0, w, h); g.fillStyle = '#93A8DA'; for (const s of [36, 292]) for (let i = 0; i < 9; i++) g.fillRect(s, 42 + i * 27, i === 8 ? 90 : 184 - (i % 3) * 22, 6); g.fillStyle = '#C5D2F2'; g.fillRect(254, 0, 4, h); });
  box(1.1, 0.035, 0.68, C.blue, 0, 1.06, 0.12, d);
  const pg = add(new RoundedBoxGeometry(1.04, 0.05, 0.62, 2, 0.02), mat(C.white), 0, 1.09, 0.12, d);
  const print = add(new THREE.PlaneGeometry(1.0, 0.6), new THREE.MeshStandardMaterial({ map: pageTex, roughness: 0.9 }), 0, 1.118, 0.12, d, false); print.rotation.x = -Math.PI / 2; pg.receiveShadow = true;
  const pen = cyl(0.022, 0.022, 0.5, C.blue, 0.36, 1.15, 0.16, d); pen.rotation.set(Math.PI / 2, 0, 0.8);
  // 노트북
  const lap = new THREE.Group(); lap.position.set(-1.0, 1.05, -0.05); lap.rotation.y = 0.35; d.add(lap);
  box(0.72, 0.035, 0.48, C.pale, 0, 0.02, 0, lap);
  const lid = box(0.72, 0.48, 0.03, C.pale, 0, 0.27, -0.27, lap); lid.rotation.x = -0.2;
  const scr = add(new THREE.PlaneGeometry(0.66, 0.42), new THREE.MeshBasicMaterial({ color: 0x3d6bff }), 0, 0.27, -0.248, lap, false); scr.rotation.x = -0.2;
  // 머그잔과 조명
  cyl(0.09, 0.08, 0.18, C.white, 0.78, 1.14, 0.36, d); const ear = add(new THREE.TorusGeometry(0.055, 0.016, 8, 16), mat(C.white), 0.88, 1.14, 0.36, d); ear.rotation.y = 0;
  cyl(0.17, 0.19, 0.05, C.white, 1.16, 1.07, -0.3, d);
  const a1 = cyl(0.022, 0.022, 0.72, C.pale, 1.1, 1.41, -0.3, d); a1.rotation.z = 0.16;
  const a2 = cyl(0.022, 0.022, 0.62, C.pale, 0.8, 1.88, -0.22, d); a2.rotation.z = 1.12;
  const shade = add(new THREE.ConeGeometry(0.24, 0.3, 28, 1, true), mat(C.white, { side: THREE.DoubleSide }), 0.5, 1.97, -0.12, d); shade.rotation.z = -0.25;
  ball(0.08, 0xffe9b8, 0.48, 1.88, -0.12, d, { emissive: 0xffd98a, emissiveIntensity: 3 }).castShadow = false;
  const lamp = new THREE.PointLight(C.lamp, 9, 6.5); lamp.position.set(0.4, 1.95, -0.35); scene.add(lamp);

  // 비어 있는 의자
  const ch = group(0, 0, -1.72);
  box(0.72, 0.12, 0.62, C.blue, 0, 0.56, 0, ch); box(0.7, 0.75, 0.12, C.blue, 0, 1.08, -0.3, ch); cyl(0.05, 0.05, 0.45, C.pale, 0, 0.32, 0, ch);
  for (let i = 0; i < 5; i++) { const l = box(0.36, 0.05, 0.07, C.pale, Math.cos(i * 1.257) * 0.18, 0.08, Math.sin(i * 1.257) * 0.18, ch); l.rotation.y = -i * 1.257; }

  // 4주 칠판과 낮은 수납장
  const bd = group(-5.9, 0, 0.2, 'board'); bd.rotation.y = Math.PI / 2;
  box(3.1, 1.9, 0.08, C.pale, 0, 2.3, 0, bd);
  const bt = paint(1024, 620, (g, w, h) => {
    g.fillStyle = '#0C245E'; g.fillRect(0, 0, w, h); g.fillStyle = '#fff'; g.font = `800 66px ${FONT}`; g.fillText('책이 되는 4주', 56, 100);
    [['1주', '주제와 목차'], ['2주', '원고 집필'], ['3주', '완성과 디자인'], ['4주', '출판 도전']].forEach(([a, b], i) => {
      const y = 176 + i * 106; g.fillStyle = i === 3 ? '#FFD98A' : '#7FA2FF'; g.font = `800 52px ${FONT}`; g.fillText(a, 60, y + 52); g.fillStyle = '#fff'; g.font = `600 52px ${FONT}`; g.fillText(b, 200, y + 52); g.fillStyle = 'rgba(255,255,255,.2)'; g.fillRect(56, y + 80, w - 112, 3);
    });
  });
  add(new THREE.PlaneGeometry(2.92, 1.74), new THREE.MeshStandardMaterial({ map: bt, roughness: 0.9, emissive: 0xffffff, emissiveMap: bt, emissiveIntensity: 0.35 }), 0, 2.3, 0.05, bd, false);
  box(2.7, 0.75, 0.55, C.wood, 0, 0.42, 0.3, bd); box(2.8, 0.08, 0.62, C.oak, 0, 0.83, 0.3, bd);
  for (const x of [-0.88, 0, 0.88]) { box(0.8, 0.55, 0.03, C.oak, x, 0.42, 0.58, bd); ball(0.035, C.white, x + 0.28, 0.45, 0.61, bd); }
  [[C.white, 0.6], [C.blue, 0.52], [0xffd98a, 0.46]].forEach(([c, w], i) => { const b = box(w, 0.09, 0.38, c, -0.9, 0.92 + i * 0.09, 0.3, bd); b.rotation.y = i * 0.16; });
  ball(0.21, 0x4d78e0, 0.85, 1.16, 0.3, bd); cyl(0.12, 0.14, 0.05, C.white, 0.85, 0.9, 0.3, bd); const r = add(new THREE.TorusGeometry(0.25, 0.014, 8, 32), mat(C.white), 0.85, 1.16, 0.3, bd); r.rotation.z = 0.4;

  // 액자
  const fr = group(-3.7, 0, -4.44, 'frame');
  box(1.35, 1.6, 0.09, C.white, 0, 2.45, 0, fr);
  const ft = paint(512, 620, (g, w, h) => {
    g.fillStyle = '#1246FF'; g.fillRect(0, 0, w, h); g.fillStyle = '#fff';
    g.beginPath(); g.moveTo(96, 150); g.quadraticCurveTo(190, 110, 256, 170); g.quadraticCurveTo(322, 110, 416, 150); g.lineTo(416, 300); g.quadraticCurveTo(322, 262, 256, 320); g.quadraticCurveTo(190, 262, 96, 300); g.fill();
    g.fillStyle = '#1246FF'; g.fillRect(253, 172, 6, 144); g.fillStyle = '#fff'; g.textAlign = 'center'; g.font = `800 54px ${FONT}`; g.fillText('책의 주인공은', 256, 440); g.fillText('언제나 작가', 256, 512);
  });
  add(new THREE.PlaneGeometry(1.16, 1.4), new THREE.MeshStandardMaterial({ map: ft, roughness: 0.6, emissive: 0xffffff, emissiveMap: ft, emissiveIntensity: 0.25 }), 0, 2.45, 0.05, fr, false);

  // 러그, 안락의자, 스탠드, 화분
  const rug = add(new THREE.CylinderGeometry(1.9, 1.9, 0.03, 48), mat(0x7f9ff0, { roughness: 1 }), 3.6, 0.015, 1.6, scene, false); rug.receiveShadow = true;
  add(new THREE.CylinderGeometry(1.55, 1.55, 0.035, 48), mat(0xe6edff, { roughness: 1 }), 3.6, 0.018, 1.6, scene, false);
  const ac = group(4.85, 0, 0.55); ac.rotation.y = -0.75;
  box(1.15, 0.4, 1.05, C.blue, 0, 0.36, 0, ac); box(1.15, 0.95, 0.28, C.blue, 0, 0.85, -0.42, ac); for (const x of [-0.55, 0.55]) box(0.24, 0.62, 1.05, 0x0b34c9, x, 0.52, 0, ac); const cu = box(0.5, 0.42, 0.16, C.lamp, 0.05, 0.78, -0.2, ac); cu.rotation.x = -0.25;
  cyl(0.2, 0.22, 0.05, C.pale, 5.45, 0.03, -0.75); cyl(0.025, 0.025, 2, C.pale, 5.45, 1, -0.75);
  add(new THREE.CylinderGeometry(0.2, 0.36, 0.42, 28, 1, true), mat(0xffe9b8, { side: THREE.DoubleSide, emissive: 0xffd98a, emissiveIntensity: 0.9 }), 5.45, 2.05, -0.75, scene, false);
  const l2 = new THREE.PointLight(C.lamp, 6, 5.5); l2.position.set(5.2, 1.95, -0.5); scene.add(l2);
  for (const [x, z, s] of [[-5.25, -3.8, 1], [5.35, 3.6, 0.75], [-5.3, 3.6, 0.85]]) {
    const p = group(x, 0, z); p.scale.setScalar(s); cyl(0.32, 0.24, 0.5, C.white, 0, 0.25, 0, p);
    for (let i = 0; i < 9; i++) { const a = i * 2.4, l = ball(0.2, i % 2 ? 0x4fa386 : 0x3f8c74, Math.cos(a) * 0.24, 0.85 + (i % 4) * 0.17, Math.sin(a) * 0.24, p); l.scale.set(0.5, 1.9, 0.28); l.rotation.set(Math.sin(a) * 0.55, -a, Math.cos(a) * -0.55); }
  }
}

function buildCat() {
  const g = group(3.2, 0.03, 2.3, 'cat'); const w = 0xf2f5ff, o = 0xffc978;
  box(0.9, 0.03, 0.62, C.white, 0, 0.01, 0, g).rotation.y = 0.3;
  const body = ball(0.27, w, 0, 0.19, 0, g); body.scale.set(1.35, 0.75, 1);
  const head = ball(0.18, w, -0.32, 0.22, 0.12, g); ball(0.13, o, -0.33, 0.3, 0.08, g);
  for (const s of [-1, 1]) { const e = add(new THREE.ConeGeometry(0.06, 0.12, 4), mat(o), -0.32 + s * 0.09, 0.4, 0.1, g); e.rotation.y = 0.78; box(0.055, 0.012, 0.012, C.deep, -0.33 + s * 0.06, 0.22, 0.298, g); }
  ball(0.02, 0xff9d9d, -0.33, 0.185, 0.3, g);
  const tail = add(new THREE.TorusGeometry(0.27, 0.05, 10, 20, 2.4), mat(o), 0.12, 0.09, 0.05, g); tail.rotation.set(-Math.PI / 2, 0, -0.9);
  return { body, head };
}

/* ───────── 사진으로 만든 얼굴 ─────────
   HEAD_ROWS: 사진 속 머리 윤곽 [높이, 왼쪽, 오른쪽, 앞 깊이, 뒤 깊이]. 이 윤곽대로 3D 머리를 만들고
   앞면에 사진을 정면에서 그대로 비추므로 얼굴 비율이 바뀌지 않습니다. 사진을 바꾸면 윤곽도 다시 따야 합니다. */
const HEAD_ROWS = [[168, 861, 863, 0, 0], [172, 800, 925, 60, 70], [200, 735, 985, 130, 150], [240, 680, 1035, 185, 210], [280, 640, 1070, 215, 245], [320, 606, 1094, 235, 268], [360, 584, 1109, 246, 280], [400, 578, 1112, 252, 286], [450, 581, 1109, 256, 286], [500, 590, 1099, 258, 278], [550, 601, 1088, 258, 262], [590, 618, 1078, 257, 240], [630, 634, 1072, 256, 212], [680, 640, 1068, 254, 175], [740, 646, 1062, 250, 135], [780, 656, 1051, 244, 160], [820, 670, 1034, 234, 150], [860, 697, 1004, 214, 138], [890, 737, 964, 188, 118], [910, 780, 922, 150, 88], [922, 835, 880, 95, 30], [926, 857, 859, 0, 0]];
const EARS = [[[645, 585], [625, 575], [600, 575], [575, 596], [570, 640], [584, 700], [604, 740], [628, 762], [650, 762]], [[1064, 585], [1082, 580], [1100, 582], [1113, 602], [1112, 650], [1095, 700], [1076, 742], [1060, 758]]];
function buildPhotoHead() {
  const g = new THREE.Group(), PX = 0.00104, CX = 862, CY = 560;
  // 사진의 붉은 배경만 지움: 머리에서는 머리카락색으로, 귀에서는 투명하게. 얼굴 안쪽은 건드리지 않음
  const sheet = () => { const c = document.createElement('canvas'); c.width = 610; c.height = 820; const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };
  const headTex = sheet(), earTex = sheet(), img = new Image();
  img.onload = () => {
    for (const t of [headTex, earTex]) {
      const c = t.image.getContext('2d'); c.drawImage(img, 0, 0); const d = c.getImageData(0, 0, 610, 820), a = d.data;
      for (let i = 0; i < a.length; i += 4) {
        const x = 540 + ((i / 4) % 610), y = 130 + Math.floor(i / 4 / 610); if (x > 655 && x < 1056 && y > 330) continue;
        if (a[i] - a[i + 1] > 13 && a[i] < 118 && a[i + 1] < 48) { if (t === earTex) { if (a[i + 1] < 40) { a[i] = 158; a[i + 1] = 102; a[i + 2] = 76; } } else if (y < 600) { a[i] = 24; a[i + 1] = 22; a[i + 2] = 21; } else { a[i] = 176; a[i + 1] = 124; a[i + 2] = 92; } }
      }
      c.putImageData(d, 0, 0); t.needsUpdate = true;
    }
  };
  img.src = facePhoto;
  const photo = new THREE.MeshBasicMaterial({ map: headTex, toneMapped: false, side: THREE.DoubleSide }), earMat = new THREE.MeshBasicMaterial({ map: earTex, toneMapped: false, side: THREE.DoubleSide, alphaTest: 0.5 }), u = (x) => (x - 540) / 610, v = (y) => 1 - (y - 130) / 820;
  const at = (y) => { let i = 0; while (i < HEAD_ROWS.length - 2 && HEAD_ROWS[i + 1][0] < y) i++; const a = HEAD_ROWS[i], b = HEAD_ROWS[i + 1], k = (y - a[0]) / (b[0] - a[0]); return a.map((n, j) => n + (b[j] - n) * k); };
  const ys = []; HEAD_ROWS.slice(0, -1).forEach((row, i) => { for (let k = 0; k < 4; k++) ys.push(row[0] + ((HEAD_ROWS[i + 1][0] - row[0]) * k) / 4); }); ys.push(926);
  const half = (front) => {
    const N = 48, pos = [], uv = [], col = [], idx = [], hairC = new THREE.Color(0x2b2723), skinC = new THREE.Color(0xc4926c), c = new THREE.Color();
    ys.forEach((y) => { const [, l, rr, df, db] = at(y), w = (rr - l) / 2, m = (l + rr) / 2;
      for (let i = 0; i <= N; i++) {
        const f = -Math.PI / 2 + (Math.PI * i) / N, x = m + w * Math.sin(f), k = Math.max(0, Math.cos(f)); let z = front ? df * k ** 0.8 : -db * k;
        if (front) { const n = y < 700 ? Math.max(0, (y - 545) / 155) : Math.max(0, 1 - (y - 700) / 34); z += 46 * n * Math.exp(-(((x - 870) / (26 + n * 16)) ** 2)); }
        pos.push((x - CX) * PX, (CY - y) * PX, z * PX); uv.push(u(x), v(y)); c.copy(hairC).lerp(skinC, Math.min(1, Math.max(0, (y - 690) / 25))); col.push(c.r, c.g, c.b);
      } });
    for (let j = 0; j < ys.length - 1; j++) for (let i = 0; i < N; i++) { const a = j * (N + 1) + i, b = a + N + 1; if (front) idx.push(a, b, a + 1, b, b + 1, a + 1); else idx.push(a, a + 1, b, b, a + 1, b + 1); }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); geo.setIndex(idx); geo.computeVertexNormals(); return geo;
  };
  add(half(true), photo, 0, 0, 0, g); add(half(false), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 }), 0, 0, 0, g);
  EARS.forEach((pts, side) => {
    const geo = new THREE.ShapeGeometry(new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x, -y)))), p = geo.attributes.position, t = geo.attributes.uv;
    for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = -p.getY(i); t.setXY(i, u(x), v(y)); p.setXYZ(i, (x - CX) * PX, (CY - y) * PX, 0.03); }
    add(geo, earMat, 0, 0, 0, g); const e = ball(0.085, 0xd9a27c, (side ? 1 : -1) * 0.222, -0.105, 0.0, g); e.scale.set(0.38, 1, 0.42);
  });
  return g;
}

/* ───────── 주인공: 김유성 소장 (실제 성인 비율, 관절 뼈대) ─────────
   몸은 cm 단위로 만들고 K 로 줄입니다. 옷은 뼈대를 따라 부드럽게 휘는 SkinnedMesh 입니다. */
const K = 0.01286, WALK = 2.3, D = Math.PI / 180;
function buildHero() {
  const g = group(1.0, 0, 2.2), rig = new THREE.Group(); rig.scale.setScalar(K); g.add(rig);
  const B = {}, list = [], abs = {};
  const bone = (name, parent, x, y, z = 0) => { const b = new THREE.Bone(), p = parent ? abs[parent] : [0, 0, 0]; b.position.set(x - p[0], y - p[1], z - p[2]); abs[name] = [x, y, z]; (parent ? B[parent] : rig).add(b); B[name] = b; b.userData.i = list.length; list.push(b); };
  bone('hips', null, 0, 92); bone('spine', 'hips', 0, 106); bone('chest', 'spine', 0, 124); bone('neck', 'chest', 0, 148, -1); bone('head', 'neck', 0, 156.6, 0);
  for (const [s, k] of [['L', 1], ['R', -1]]) {
    bone('arm' + s, 'chest', k * 17, 141.5); bone('fore' + s, 'arm' + s, k * 18.4, 113); bone('hand' + s, 'fore' + s, k * 18.4, 87);
    bone('thigh' + s, 'hips', k * 9, 90); bone('shin' + s, 'thigh' + s, k * 9, 49); bone('foot' + s, 'shin' + s, k * 9, 8);
  }
  g.updateMatrixWorld(true); const skeleton = new THREE.Skeleton(list);
  const ease = (a, b, n) => { const k = Math.min(1, Math.max(0, (n - a) / (b - a))); return k * k * (3 - 2 * k); };

  // 단면 [높이, 좌우 반지름, 앞뒤 반지름, 앞뒤 위치, 좌우 위치] 을 이어 매끈한 옷과 신발을 만듦
  function loft(rows, material, weigh, power = 2.2, crease = null) {
    const N = 48, SUB = 6, pos = [], uv = [], idx = [], si = [], sw = [], curves = [0, 1, 2, 3, 4].map((c) => rows.map((r) => r[c] || 0)), y0 = rows[0][0], y1 = rows[rows.length - 1][0];
    const cr = (a, i, t) => { const p = (k) => a[Math.min(a.length - 1, Math.max(0, k))], p0 = p(i - 1), p1 = p(i), p2 = p(i + 1), p3 = p(i + 2); return 0.5 * (2 * p1 + (p2 - p0) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t + (3 * p1 - p0 - 3 * p2 + p3) * t * t * t); };
    const total = (rows.length - 1) * SUB + 1;
    for (let j = 0; j < total; j++) {
      const i = Math.min(rows.length - 2, Math.floor(j / SUB)), t = j / SUB - i, y = rows[i][0] + (rows[i + 1][0] - rows[i][0]) * t, [rx, rz, oz, ox] = [1, 2, 3, 4].map((c) => cr(curves[c], i, t));
      for (let n = 0; n <= N; n++) {
        const f = -Math.PI + (2 * Math.PI * n) / N, s = Math.sin(f), c = Math.cos(f), e = 2 / power, w = crease ? crease(f, y) : 0;
        const x = ox + (rx + w) * Math.sign(s) * Math.abs(s) ** e, z = oz + (rz + w) * Math.sign(c) * Math.abs(c) ** e;
        pos.push(x, y - (rows === torso ? 2.3 * ease(145, 149.3, y) * Math.max(0, c) ** 1.5 : 0), z); uv.push(n / N, (y - y0) / (y1 - y0));
        const ws = weigh(y, x).filter((q) => q[1] > 0.001).slice(0, 4); for (let q = 0; q < 4; q++) { si.push(ws[q] ? B[ws[q][0]].userData.i : 0); sw.push(ws[q] ? ws[q][1] : 0); }
      }
    }
    const up = y1 > y0;
    for (let j = 0; j < total - 1; j++) for (let n = 0; n < N; n++) { const a = j * (N + 1) + n, b = a + N + 1; if (up) idx.push(a, a + 1, b, b, a + 1, b + 1); else idx.push(a, b, a + 1, b, b + 1, a + 1); }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4)); geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sw, 4)); geo.setIndex(idx); geo.computeVertexNormals();
    const nm = geo.attributes.normal; for (let j = 0; j < total; j++) { const a = j * (N + 1), b = a + N, x = nm.getX(a) + nm.getX(b), y = nm.getY(a) + nm.getY(b), z = nm.getZ(a) + nm.getZ(b), l = Math.hypot(x, y, z) || 1; nm.setXYZ(a, x / l, y / l, z / l); nm.setXYZ(b, x / l, y / l, z / l); }
    const m = new THREE.SkinnedMesh(geo, material); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; rig.add(m); m.updateMatrixWorld(true); m.bind(skeleton); return m;
  }

  // 옷감: 색 그림과 입체감 그림을 함께 그림
  function cloth(w, h, base, draw, rough = 0.86) {
    const make = (fill) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d'); x.fillStyle = fill; x.fillRect(0, 0, w, h); return x; }, col = make(base), bmp = make('#808080');
    for (let i = 0; i < (w * h) / 26; i++) { const x = Math.random() * w, y = Math.random() * h, l = Math.random() > 0.5; col.fillStyle = l ? 'rgba(190,195,225,.05)' : 'rgba(0,0,0,.09)'; col.fillRect(x, y, 1.4, 3); bmp.fillStyle = l ? 'rgba(255,255,255,.12)' : 'rgba(0,0,0,.12)'; bmp.fillRect(x, y, 1.4, 3); }
    draw?.(col, bmp, w, h); const T = (x, srgb) => { const t = new THREE.CanvasTexture(x.canvas); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };
    return new THREE.MeshStandardMaterial({ map: T(col, true), bumpMap: T(bmp), bumpScale: 2.2, roughness: rough });
  }
  const fold = (x, b, pts, wide, a = 0.3) => { for (const [ctx, dark, light] of [[x, `rgba(0,0,0,${a})`, `rgba(150,156,190,${a * 0.35})`], [b, `rgba(0,0,0,${a})`, `rgba(255,255,255,${a})`]]) for (const [c, off] of [[dark, 0], [light, wide * 0.8]]) { ctx.save(); ctx.filter = `blur(${wide * 0.45}px)`; ctx.strokeStyle = c; ctx.lineWidth = wide; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(pts[0], pts[1] + off); ctx.quadraticCurveTo(pts[2], pts[3] + off, pts[4], pts[5] + off); ctx.stroke(); ctx.restore(); } };

  // 재킷 몸판: 깃, 검은 티, 단추, 주머니
  const torso = [[76, 18.8, 14, 0.4], [84, 18.5, 13.4, 0.2], [92, 17.6, 12.6], [100, 16.4, 11.8], [108, 16, 11.6, 0.2], [116, 16.7, 12.1, 0.4], [124, 17.5, 12.6, 0.5], [132, 17.9, 12.3, 0.3], [138, 17.6, 11.4, -0.2], [142, 16.6, 10.2, -0.7], [145, 13, 8.8, -0.9], [147, 9.6, 7.8, -0.9], [148.4, 7.4, 6.9, -0.8], [149.3, 6.5, 6.4, -0.8]];
  const halfW = (y) => { let i = 0; while (i < torso.length - 2 && torso[i + 1][0] < y) i++; const k = (y - torso[i][0]) / (torso[i + 1][0] - torso[i][0]); return torso[i][1] + (torso[i + 1][1] - torso[i][1]) * k; };
  const jacketMat = cloth(2048, 1024, '#474950', (x, b, w, h) => {
    const at = (cx, cy) => [w * (0.5 + Math.asin(Math.max(-1, Math.min(1, Math.sign(cx) * Math.abs(cx / halfW(cy)) ** 1.2))) / (2 * Math.PI)), h * (1 - (cy - 76) / 73.3)];
    const shape = (ctx, pts, close = true) => { ctx.beginPath(); pts.forEach((p, i) => { const q = pts[(i + 1) % pts.length]; if (!close && i === pts.length - 1) return; for (let k = 0; k <= 8; k++) { const [X, Y] = at(p[0] + ((q[0] - p[0]) * k) / 8, p[1] + ((q[1] - p[1]) * k) / 8); if (!i && !k) ctx.moveTo(X, Y); else ctx.lineTo(X, Y); } }); if (close) ctx.closePath(); };
    for (const s of [-1, 1]) { fold(x, b, [...at(s * 14, 118), ...at(s * 8, 110), ...at(s * 3, 107)], 26, 0.16); fold(x, b, [...at(s * 15, 100), ...at(s * 9, 104), ...at(s * 3, 105)], 24, 0.14); fold(x, b, [...at(s * 15.5, 136), ...at(s * 13, 128), ...at(s * 12.5, 116)], 26, 0.14); }
    const tee = [[-6.2, 149.3], [6.2, 149.3], [6.6, 146.5], [1, 109], [-1, 109], [-6.6, 146.5]];
    shape(x, tee); x.fillStyle = '#17171b'; x.fill(); shape(b, tee); b.fillStyle = '#505050'; b.fill();
    for (const [Y, d] of [[140, 3], [133, 2.4], [126, 2]]) fold(x, b, [...at(-4, Y + d), ...at(0, Y - d), ...at(4, Y + d)], 16, 0.22);
    x.lineWidth = 3; x.strokeStyle = 'rgba(120,122,135,.4)'; shape(x, [[-6.4, 147.7], [0, 147.5], [6.4, 147.7]], false); x.stroke(); shape(b, [[-6.4, 147.7], [0, 147.5], [6.4, 147.7]], false); b.strokeStyle = '#303030'; b.lineWidth = 4; b.stroke();
    for (const s of [-1, 1]) {
      const lap = [[5.4, 148], [7.6, 147.6], [11.4, 141.6], [8.8, 139.6], [12, 137.6], [9.8, 126], [1.2, 107], [0.2, 109], [4, 128], [5.6, 143]].map(([X, Y]) => [X * s, Y]);
      x.save(); x.shadowColor = 'rgba(0,0,0,.75)'; x.shadowBlur = 16; x.shadowOffsetY = 5; shape(x, lap); x.fillStyle = '#505259'; x.fill(); x.restore(); x.strokeStyle = 'rgba(10,10,16,.8)'; x.lineWidth = 2.5; x.stroke();
      shape(b, lap); b.fillStyle = '#c4c4c4'; b.fill(); shape(x, [[5.6 * s, 142.4], [8.8 * s, 139.6]], false); x.stroke();
      shape(x, [[7.5 * s, 95.5], [15 * s, 97], [15 * s, 93.6], [7.5 * s, 92]]); x.fillStyle = '#404248'; x.fill(); x.stroke(); shape(b, [[7.5 * s, 95.5], [15 * s, 97], [15 * s, 93.6], [7.5 * s, 92]]); b.fillStyle = '#b0b0b0'; b.fill();
    }
    shape(x, [[8.4, 129.5], [14.6, 131], [14.6, 128.6], [8.4, 127.2]]); x.fillStyle = '#4e5057'; x.fill(); x.stroke();
    x.strokeStyle = 'rgba(0,0,0,.75)'; x.lineWidth = 4; shape(x, [[0.6, 108], [0.6, 92], [1.1, 85], [2.4, 80], [4.4, 76]], false); x.stroke(); shape(b, [[0.6, 108], [0.6, 92], [1.1, 85], [2.4, 80], [4.4, 76]], false); b.strokeStyle = '#202020'; b.lineWidth = 5; b.stroke();
    for (const y of [105.5, 97.5]) { const [X, Y] = at(2, y); x.fillStyle = '#0b0b0f'; x.beginPath(); x.ellipse(X, Y, 15, 12, 0, 0, 7); x.fill(); x.strokeStyle = 'rgba(150,155,175,.5)'; x.lineWidth = 2; x.stroke(); b.fillStyle = '#f0f0f0'; b.beginPath(); b.ellipse(X, Y, 15, 12, 0, 0, 7); b.fill(); }
    x.strokeStyle = 'rgba(0,0,0,.5)'; x.lineWidth = 3; x.beginPath(); x.moveTo(1.5, 0); x.lineTo(1.5, h); x.moveTo(w - 1.5, 0); x.lineTo(w - 1.5, h); x.stroke();
  });
  jacketMat.side = THREE.DoubleSide;
  loft(torso, jacketMat, (y, x) => {
    const low = ease(100, 78, y) * 0.55, side = ease(-9, 9, x), a = ease(98, 110, y), c = ease(110, 126, y), hip = (1 - a) * (1 - low);
    return [['hips', hip], ['thighL', (1 - a) * low * side], ['thighR', (1 - a) * low * (1 - side)], ['spine', a * (1 - c)], ['chest', a * c]].sort((p, q) => q[1] - p[1]);
  }, 2.35);
  // 목 뒤를 감싸는 재킷 깃
  const cp = [], ci = [], CN = 44;
  for (let n = 0; n <= CN; n++) { const f = ((n / CN) * 2 - 1) * 2.25, e = Math.max(0, 1 - Math.abs(f / 2.25) ** 4); for (const [rad, y] of [[6.5, 147.6], [6.7, 148.2 + 2.2 * e], [7.3, 148.4 + 2.3 * e], [8.2 + e * 0.6, 147.7 - 0.4 * e], [8.8 + e * 1.3, 147 - 1.5 * e]]) cp.push(-Math.sin(f) * rad, y - 124, -Math.cos(f) * rad * 0.95 - 0.8); if (n < CN) for (let q = 0; q < 4; q++) { const a = n * 5 + q; ci.push(a, a + 5, a + 1, a + 1, a + 5, a + 6); } }
  const cg = new THREE.BufferGeometry(); cg.setAttribute('position', new THREE.Float32BufferAttribute(cp, 3)); cg.setIndex(ci); cg.computeVertexNormals();
  const collar = new THREE.Mesh(cg, new THREE.MeshStandardMaterial({ color: 0x4c4e55, roughness: 0.88, side: THREE.DoubleSide })); collar.castShadow = true; B.chest.add(collar);

  const sleeveMat = cloth(512, 1024, '#474950', (x, b, w, h) => { for (const [u, y, l, a] of [[0.12, 0.44, 0.3, 0.16], [0.4, 0.5, 0.26, 0.18], [0.62, 0.45, 0.28, 0.15], [0.3, 0.6, 0.22, 0.13], [0.55, 0.2, 0.2, 0.1], [0.2, 0.86, 0.2, 0.11]]) fold(x, b, [w * u, h * y, w * (u + l * 0.6), h * (y + 0.035), w * (u + l), h * (y + 0.11)], 24, a); for (const y of [0.955, 0.93, 0.905]) { x.fillStyle = '#0b0b0f'; x.beginPath(); x.arc(w * 0.06, h * y, 7, 0, 7); x.fill(); } });
  const pantMat = cloth(512, 1024, '#303138', (x, b, w, h) => { for (const [u, y, l, a] of [[0.15, 0.48, 0.28, 0.14], [0.5, 0.52, 0.3, 0.15], [0.3, 0.88, 0.3, 0.16], [0.6, 0.92, 0.25, 0.14], [0.35, 0.12, 0.3, 0.12]]) fold(x, b, [w * u, h * y, w * (u + l * 0.6), h * (y + 0.02), w * (u + l), h * (y + 0.07)], 24, a); x.strokeStyle = 'rgba(160,165,190,.07)'; x.lineWidth = 3; x.beginPath(); x.moveTo(w / 2, h * 0.08); x.lineTo(w / 2, h); x.stroke(); });
  const skinMat = new THREE.MeshStandardMaterial({ color: 0xd9a27d, roughness: 0.62 }), shoeMat = new THREE.MeshStandardMaterial({ color: 0x17151a, roughness: 0.32 });
  for (const [s, k] of [['L', 1], ['R', -1]]) {
    const c = (rows, x0) => rows.map(([y, rx, rz, oz = 0, ox = 0]) => [y, rx, rz, oz, k * (x0 + ox)]);
    loft(c([[142.5, 0.4, 0.4, -0.8, -5], [141.8, 3, 4.2, -0.8, -4.1], [139.8, 4.6, 6, -0.6, -2.7], [136, 5.4, 6.8, -0.3, -1.4], [131, 5.6, 6.8, 0, -0.5], [123, 5.3, 6.3], [113, 4.9, 5.7], [104, 4.7, 5.4, 0.2], [95, 4.3, 4.9, 0.3], [88.5, 4.2, 4.7, 0.3]], 18.4), sleeveMat, (y) => { const a = ease(119, 107, y); return [['arm' + s, 1 - a], ['fore' + s, a]]; }, 2, (f, y) => 0.3 * Math.sin(y * 0.62 + f * 1 + Math.sin(f * 2) * 1.2) * (Math.exp(-(((y - 112) / 9) ** 2)) + 0.45 * Math.exp(-(((y - 93) / 5) ** 2))));
    loft(c([[90, 3.7, 4, 0.3], [87.5, 3.5, 3.7, 0.3], [86, 3.2, 3.3, 0.3]], 18.4), new THREE.MeshStandardMaterial({ color: 0x0e0e12, roughness: 0.95 }), () => [['fore' + s, 1]], 2);
    loft(c([[97, 7.6, 10, -0.4, -0.6], [89, 8.3, 10.1, -0.5], [80, 8.3, 9.4, -0.2], [70, 7.6, 8.7], [60, 6.9, 7.9, 0.2], [49, 6.2, 7.1, 0.4], [38, 6, 7, -0.5], [25, 5.4, 6.3, -0.5], [13, 5, 5.9, 0], [5.2, 5.1, 6.4, 0.6]], 9), pantMat, (y) => { const a = ease(84, 98, y) * 0.8, b = ease(56, 42, y); return [['hips', a], ['thigh' + s, (1 - a) * (1 - b)], ['shin' + s, b]].sort((p, q) => q[1] - p[1]); }, 2.1, (f, y) => 0.26 * Math.sin(y * 0.6 + f * 1 + Math.sin(f * 2)) * (0.7 * Math.exp(-(((y - 47) / 8) ** 2)) + Math.exp(-(((y - 10) / 6) ** 2))));
    loft(c([[-0.1, 0.4, 3, 4.6], [0, 4.7, 13.6, 4.8, 0.3], [1.3, 5, 14, 4.8, 0.3], [2.6, 4.9, 13.7, 4.7, 0.3], [4.4, 4.7, 12, 3.4, 0.2], [6.4, 4.2, 8.8, 1], [9, 3.9, 5.8, -0.6], [11, 3.8, 5.3, -0.6]], 9), shoeMat, () => [['foot' + s, 1]], 2.25);
    // 손: 손바닥과 살짝 굽은 손가락
    const hand = B['hand' + s], part = (geo, x, y, z, rx = 0, rz = 0) => { const m = new THREE.Mesh(geo, skinMat); m.position.set(x * k, y, z); m.rotation.set(rx, 0, rz * k); m.castShadow = true; hand.add(m); return m; };
    part(new THREE.CapsuleGeometry(2.5, 3, 6, 14), 0, -2, 0.4); part(new RoundedBoxGeometry(3, 8.4, 7.4, 4, 1.4), -0.1, -6, 0.6);
    [[-2.3, 6.4], [-0.5, 7.2], [1.3, 7.6], [3.1, 7]].forEach(([z, len], i) => { part(new THREE.CapsuleGeometry(0.82, len * 0.45, 5, 10), -0.35, -11.2, z + 0.3, 0, -0.12); part(new THREE.CapsuleGeometry(0.72, len * 0.4, 5, 10), -1.3, -13.7 - (i % 3) * 0.3, z + 0.3, 0, -0.75); });
    part(new THREE.CapsuleGeometry(1, 3.6, 5, 10), -0.7, -5.6, 4.6, -0.5, -0.2); part(new THREE.CapsuleGeometry(0.85, 2, 5, 10), -1.2, -8.6, 5.9, -0.15, -0.3);
  }
  const nc = document.createElement('canvas'); nc.width = 256; nc.height = 256; const nx = nc.getContext('2d'); nx.fillStyle = '#bd8965'; nx.fillRect(0, 0, 256, 256);
  let gr = nx.createLinearGradient(0, 0, 256, 0); [[0, 0.5], [0.28, 0.42], [0.44, 0.05], [0.56, 0], [0.74, 0.45], [1, 0.5]].forEach(([o, a]) => gr.addColorStop(o, `rgba(70,36,22,${a})`)); nx.fillStyle = gr; nx.fillRect(0, 0, 256, 256);
  gr = nx.createLinearGradient(0, 0, 0, 256); [[0, 0.6], [0.42, 0.55], [0.6, 0.18], [0.72, 0.05], [1, 0.3]].forEach(([o, a]) => gr.addColorStop(o, `rgba(66,32,20,${a})`)); nx.fillStyle = gr; nx.fillRect(0, 0, 256, 256);
  const nt = new THREE.CanvasTexture(nc); nt.colorSpace = THREE.SRGBColorSpace; const neckMat = new THREE.MeshBasicMaterial({ map: nt, toneMapped: false });
  loft([[143, 7.2, 6.4, -1], [146, 6.7, 6, -0.9], [149, 6.1, 5.7, -0.8], [152, 5.7, 5.7, -0.7], [157, 5.8, 6, -1], [162, 5.7, 5.9, -1.6]], neckMat, (y) => { const a = ease(144, 150, y), b = ease(152, 158, y); return [['chest', 1 - a], ['neck', a * (1 - b)], ['head', a * b]]; }, 2);
  const head = buildPhotoHead(); head.scale.setScalar(0.0372 / 0.00104); head.position.set(0, 9.1, 1.4); B.head.add(head);
  return { g, B };
}

/* 실제 걸음: 발뒤꿈치 닿기 → 딛기 → 발끝 밀기 → 무릎 굽혀 내딛기 */
const bell = (c, at, w) => { let d = (((c - at) % 1) + 1) % 1; if (d > 0.5) d -= 1; return Math.exp(-((d / w) ** 2)); };
function poseHero(dt, t) {
  const { B } = hero, v = speed, still = 1 - v, drop = [], breath = calm ? 0 : Math.sin(t * 1.55), sway = calm ? 0 : Math.sin(t * 0.55) * still;
  const s0 = Math.sin(phase + (dt * v * 2 * Math.PI * WALK) / 1.98);
  phase += dt * v * ((2 * Math.PI * WALK) / 1.98);
  for (const [s, k, off] of [['L', 1, 0], ['R', -1, 0.5]]) {
    const c = (phase / (2 * Math.PI) + off) % 1, w = Math.cos(c * 2 * Math.PI);
    const hip = (3 + 26 * w) * v * D, ease0 = s === 'L' ? 14 : 3, knee = (ease0 * still + (6 + 12 * bell(c, 0.14, 0.09) + 57 * bell(c, 0.72, 0.115)) * v) * D, toe = (-17 * bell(c, 0, 0.07) + 36 * bell(c, 0.6, 0.095)) * v * D;
    const flat = hip + ease0 * 0.6 * still * D, tilt = (-1.9 * still + s0 * 2.4 * v + sway * 1.1) * D;
    B['thigh' + s].rotation.set(-flat, k * 4 * still * D, k * ((s === 'L' ? 1.6 : -0.4) * still + 0.3) * D - tilt); B['shin' + s].rotation.x = knee; B['foot' + s].rotation.set(toe + flat - knee, k * 7 * D, 0);
    drop.push(41 * Math.cos(flat) + 41 * Math.cos(flat - knee) + 8 * Math.cos(toe) + Math.max(toe > 0 ? 17 * Math.sin(toe) : 0, toe < 0 ? 7 * Math.sin(-toe) : 0));
    const arm = B['arm' + s], fore = B['fore' + s], swing = (4 - 21 * w) * v * D;
    arm.rotation.set(-swing + (3 + breath * 0.5) * still * D, -k * 16 * still * D, k * (6.5 + breath * 0.5) * D); fore.rotation.set(-((s === 'L' ? 23 : 17) * still + (24 - 11 * w) * v) * D, 0, -k * 3.5 * D); B['hand' + s].rotation.set(-6 * D * v, 0, k * -3 * D);
  }
  const s = Math.sin(phase), c = Math.cos(phase);
  B.hips.position.y = 2 + Math.max(...drop); B.hips.position.x = s * 1.3 * v + sway * 1.1 - 1.4 * still; B.hips.rotation.set(2 * v * D, (-5 * c * v - 2 * still) * D, (-1.9 * still + s * 2.4 * v + sway * 1.1) * D);
  B.spine.rotation.set((1.5 * v + breath * 0.35) * D, 3 * c * v * D, (1.7 * still - s * 1.6 * v - sway * 0.8) * D); B.chest.rotation.set((1.5 * v - breath * 0.6) * D, 7 * c * v * D, (1.1 * still - s * 0.8 * v - sway * 0.6) * D);
  const look = calm ? 0 : (Math.sin(t * 0.37) + Math.sin(t * 0.83) * 0.5) * still; B.neck.rotation.set(-2 * v * D, (-3 * c * v + look * 3) * D, 0);
  B.head.rotation.set((-3 - (playing ? 3 : 0) + breath * 0.3) * D, (-2 * c * v + look * 4) * D, look * 0.8 * D);
  // 첫 화면: 가끔 자연스럽게 손 인사
  if (!playing && !calm) {
    const q = (t + 1) % 10, up = Math.min(1, Math.max(0, Math.min(q / 0.9, (4.2 - q) / 0.9))), e = up * up * (3 - 2 * up);
    B.armL.rotation.z += e * 34 * D; B.armL.rotation.x -= e * 18 * D; B.foreL.rotation.x *= 1 - e; B.armL.rotation.y *= 1 - e; B.foreL.rotation.z = B.foreL.rotation.z * (1 - e) + e * (112 + Math.sin(q * 6.5) * 13) * D; B.handL.rotation.z += e * Math.sin(q * 6.5 - 0.6) * 9 * D; B.handL.rotation.y = e * 80 * D; B.head.rotation.z += e * 2.5 * D;
  } else B.handL.rotation.y = 0;
  if (talking && !calm) { const n = Math.sin(t * 1.3); B.armR.rotation.x -= (12 + n * 3) * D; B.foreR.rotation.x -= (48 + n * 10) * D; }
  if (Math.floor(phase / Math.PI) !== stepAt && v > 0.5) { stepAt = Math.floor(phase / Math.PI); sfx.step(); }
}

/* ───────── 다른 방문자: 달빛으로 된 사람 ───────── */
const GUEST_COLORS = [0x9fc0ff, 0xffd98a, 0xa8ecd0, 0xffb8b0, 0xd5bfff, 0xffffff];
function makeGuest(info) {
  const g = new THREE.Group(), color = GUEST_COLORS[info.color], m = new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.45, transparent: true, opacity: 0.9, roughness: 0.5 });
  const put = (geo, x, y, z, parent = g) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); parent.add(o); return o; };
  put(new THREE.SphereGeometry(0.15, 24, 18), 0, 2.0, 0).scale.y = 1.2; const body = put(new THREE.CapsuleGeometry(0.2, 0.52, 8, 20), 0, 1.4, 0); body.scale.set(1.12, 1, 0.72);
  const limb = (x, y, rad, len) => { const p = new THREE.Group(); p.position.set(x, y, 0); g.add(p); put(new THREE.CapsuleGeometry(rad, len, 6, 12), 0, -len / 2 - rad * 0.4, 0, p); return p; };
  const parts = [limb(-0.11, 1.08, 0.085, 0.86), limb(0.11, 1.08, 0.085, 0.86), limb(-0.29, 1.72, 0.06, 0.62), limb(0.29, 1.72, 0.06, 0.62)];
  const el = document.createElement('span'); el.className = 'game-name guest-name'; el.textContent = info.name; labelsBox.append(el);
  g.position.set(info.x, 0, info.z); g.rotation.y = info.r; scene.add(g); return { g, m, parts, el, walk: 0, v: 0 };
}
function dropGuest(k) { const f = figures.get(k); scene.remove(f.g); f.g.traverse((o) => o.geometry?.dispose()); f.m.dispose(); f.el.remove(); figures.delete(k); }
let guests = null; const figures = new Map();
function updateGuests(dt) {
  if (!guests) return;
  for (const k of figures.keys()) if (!guests.get(k)?.in) dropGuest(k);
  for (const [k, info] of guests) {
    if (!info.in) continue; if (!figures.has(k)) figures.set(k, makeGuest(info)); const f = figures.get(k), p = f.g.position, dx = info.x - p.x, dz = info.z - p.z, e = 1 - Math.exp(-dt * 6);
    p.x += dx * e; p.z += dz * e; let d = (info.r - f.g.rotation.y) % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2; f.g.rotation.y += d * e;
    f.v += (Math.min(1, Math.hypot(dx, dz) * 3) - f.v) * e; f.walk += dt * 7.3 * f.v; const s = Math.sin(f.walk) * 0.5 * f.v; f.parts.forEach((q, i) => { q.rotation.x = [s, -s, -s, s][i]; });
    v.set(p.x, 2.42, p.z).project(camera); const show = playing && !talking && reward.hidden && v.z < 1 && Math.abs(v.x) < 0.95 && Math.abs(v.y) < 0.95; f.el.style.display = show ? '' : 'none';
    if (show) f.el.style.transform = `translate(-50%, -100%) translate(${((v.x * 0.5 + 0.5) * W).toFixed(1)}px, ${((-v.y * 0.5 + 0.5) * H).toFixed(1)}px)`;
  }
}
function showCount(n) { document.querySelectorAll('.live-count').forEach((el) => { el.hidden = n < 1; el.textContent = `지금 ${n + 1}명이 함께 있습니다`; }); }

function buildLights() {
  scene.add(new THREE.HemisphereLight(0xc4d2ff, 0x4a4660, 1.5));
  const moon = new THREE.DirectionalLight(0xa8c2ff, 2.6); moon.position.set(1.2, 7.2, -10); moon.target.position.set(0, 0, 0.5);
  moon.castShadow = true; moon.shadow.mapSize.set(touch ? 1024 : 2048, touch ? 1024 : 2048);
  Object.assign(moon.shadow.camera, { left: -8, right: 8, top: 7, bottom: -7, near: 1, far: 24 }); moon.shadow.bias = -0.0006; moon.shadow.normalBias = 0.03;
  scene.add(moon, moon.target);
  const front = new THREE.DirectionalLight(0xfff1dc, 1.05); front.position.set(-3, 6, 9); scene.add(front);
}

/* ───────── 길 찾기 ───────── */
const SOLID = [[0, -0.5, 3.1, 1.4], [0, -1.8, 0.8, 0.8], [4, -4.1, 3.2, 0.8], [-5.62, 0.2, 0.75, 2.9], [4.85, 0.55, 1.4, 1.35], [5.45, -0.75, 0.45, 0.45], [3.2, 2.3, 1, 0.75], [-5.25, -3.8, 0.8, 0.8], [5.35, 3.6, 0.65, 0.65], [-5.3, 3.6, 0.7, 0.7]];
const R = 0.27, CELL = 0.25, GW = 48, GH = 36;
const free = (x, z) => Math.abs(x) < 6 - R && z > -4.5 + R && z < 4.5 - R && SOLID.every(([cx, cz, w, d]) => {
  const dx = Math.max(Math.abs(x - cx) - w / 2, 0), dz = Math.max(Math.abs(z - cz) - d / 2, 0); return dx * dx + dz * dz > R * R;
});
const cx = (i) => -6 + (i + 0.5) * CELL, cz = (j) => -4.5 + (j + 0.5) * CELL;
const grid = Array.from({ length: GW * GH }, (_, n) => free(cx(n % GW), cz(Math.floor(n / GW))));
function nearest(x, z) {
  let best = -1, bd = 1e9;
  for (let n = 0; n < grid.length; n++) if (grid[n]) { const d = (cx(n % GW) - x) ** 2 + (cz(Math.floor(n / GW)) - z) ** 2; if (d < bd) { bd = d; best = n; } }
  return best;
}
function clear(a, b) { const n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.08); for (let i = 1; i <= n; i++) if (!free(a[0] + ((b[0] - a[0]) * i) / n, a[1] + ((b[1] - a[1]) * i) / n)) return false; return true; }
function route(x0, z0, x1, z1) {
  const s = nearest(x0, z0), t = nearest(x1, z1), cost = new Float32Array(GW * GH).fill(1e9), from = new Int32Array(GW * GH).fill(-1), open = new Set([s]); cost[s] = 0;
  const h = (n) => Math.hypot((n % GW) - (t % GW), Math.floor(n / GW) - Math.floor(t / GW));
  while (open.size) {
    let c = -1, bf = 1e9; for (const n of open) { const f = cost[n] + h(n); if (f < bf) { bf = f; c = n; } }
    if (c === t) break; open.delete(c); const i = c % GW, j = Math.floor(c / GW);
    for (let di = -1; di <= 1; di++) for (let dj = -1; dj <= 1; dj++) {
      const a = i + di, b = j + dj, n = b * GW + a; if ((!di && !dj) || a < 0 || b < 0 || a >= GW || b >= GH || !grid[n]) continue;
      if (di && dj && (!grid[j * GW + a] || !grid[b * GW + i])) continue;
      const g = cost[c] + Math.hypot(di, dj); if (g < cost[n]) { cost[n] = g; from[n] = c; open.add(n); }
    }
  }
  const pts = []; for (let n = t; n !== -1; n = from[n]) pts.unshift([cx(n % GW), cz(Math.floor(n / GW))]);
  if (free(x1, z1)) pts.push([x1, z1]);
  const out = []; let at = [x0, z0], i = 0;
  while (i < pts.length) { let k = pts.length - 1; while (k > i && !clear(at, pts[k])) k--; out.push(pts[k]); at = pts[k]; i = k + 1; }
  return out;
}

/* ───────── 소리: 짧은 효과음만 ───────── */
let audio = null, soundOn = true;
function tone(freq, at = 0, len = 0.12, vol = 0.05, type = 'sine') {
  if (!soundOn || !audio) return; const o = audio.createOscillator(), g = audio.createGain(), t = audio.currentTime + at;
  o.type = type; o.frequency.value = freq; g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + len); o.connect(g).connect(audio.destination); o.start(t); o.stop(t + len);
}
const sfx = { step: () => tone(125 + Math.random() * 25, 0, 0.05, 0.035, 'triangle'), talk: () => tone(520, 0, 0.06, 0.03, 'triangle'), piece: () => [659, 784, 1047].forEach((f, i) => tone(f, i * 0.09, 0.25)), win: () => [523, 659, 784, 1047, 1319].forEach((f, i) => tone(f, i * 0.12, 0.45, 0.06)) };

/* ───────── 게임 상태 ───────── */
let playing = false, talking = null, path = [], goal = null, near = null, yaw = 0, spin = -0.12, faceTo = null;
const keys = new Set(), joy = { x: 0, y: 0 }, got = new Set();
try { JSON.parse(sessionStorage.getItem('ww-pieces') || '[]').forEach((k) => PIECES.includes(k) && got.add(k)); } catch { /* 저장이 막힌 브라우저 */ }

buildRoom(); buildLights();
const hero = buildHero(), cat = buildCat();
const camPos = new THREE.Vector3(), camLook = new THREE.Vector3(), wantPos = new THREE.Vector3(), wantLook = new THREE.Vector3();

// 떠 있는 표시와 이름표
const marks = {};
for (const [id, s] of Object.entries(SPOTS)) {
  const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.13), new THREE.MeshStandardMaterial({ color: C.lamp, emissive: C.lamp, emissiveIntensity: 0.9, roughness: 0.3 }));
  gem.position.set(...s.mark); gem.scale.y = 1.4; gem.visible = false; scene.add(gem);
  const el = document.createElement('button'); el.type = 'button'; el.className = 'game-label'; el.tabIndex = -1; el.textContent = s.label;
  el.addEventListener('click', () => goSpot(id)); labelsBox.append(el); marks[id] = { gem, el };
}
const ringMark = new THREE.Mesh(new THREE.RingGeometry(0.17, 0.24, 32), new THREE.MeshBasicMaterial({ color: C.lamp, transparent: true, opacity: 0.9 })); ringMark.rotation.x = -Math.PI / 2; ringMark.position.y = 0.045; ringMark.visible = false; scene.add(ringMark);
const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.75, 4, 32, 1, true), new THREE.MeshBasicMaterial({ color: C.lamp, transparent: true, opacity: 0.16, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending })); beam.position.set(0, 3, -0.4); beam.visible = false; scene.add(beam);

const nameTag = document.createElement('span'); nameTag.className = 'game-name'; nameTag.textContent = '김유성 소장'; labelsBox.append(nameTag);

// 달빛 속 먼지
const dust = new THREE.Points(new THREE.BufferGeometry(), new THREE.PointsMaterial({ color: 0xdfe8ff, size: 0.024, transparent: true, opacity: 0.6, depthWrite: false }));
{ const p = new Float32Array(270); for (let i = 0; i < 90; i++) { p[i * 3] = (rnd() - 0.5) * 7; p[i * 3 + 1] = rnd() * 3.8; p[i * 3 + 2] = (rnd() - 0.5) * 7; } dust.geometry.setAttribute('position', new THREE.BufferAttribute(p, 3)); scene.add(dust); }

/* ───────── 퀘스트 ───────── */
function showQuest() {
  $('.quest-count').textContent = `${got.size} / ${PIECES.length}`;
  document.querySelectorAll('[data-spot]').forEach((b) => { const done = got.has(b.dataset.spot); b.classList.toggle('done', done); if (b.dataset.spot !== 'desk') b.querySelector('i').textContent = done ? '찾음' : '이동'; });
  $('[data-spot="desk"]').classList.toggle('ready', got.size === PIECES.length);
}
let toastTimer; function say(t) { toast.textContent = t; toast.hidden = false; clearTimeout(toastTimer); toastTimer = setTimeout(() => { toast.hidden = true; }, 3200); }
function collect(id) {
  if (!PIECES.includes(id) || got.has(id)) return; got.add(id); sfx.piece();
  try { sessionStorage.setItem('ww-pieces', JSON.stringify([...got])); } catch { /* 저장 없이 계속 */ }
  showQuest(); say(got.size === PIECES.length ? '원고 조각을 모두 모았습니다. 작가의 책상으로 가세요!' : `${SPOTS[id].piece}을 찾았습니다`);
}

/* ───────── 대화창 ───────── */
let typing = 0, page = 0;
function type(text) {
  clearInterval(typing); dText.setAttribute('aria-label', text);
  if (calm) { dText.textContent = text; return; }
  let i = 0; dText.textContent = ''; typing = setInterval(() => { i += 1; dText.textContent = text.slice(0, i); if (i % 4 === 0) sfx.talk(); if (i >= text.length) { clearInterval(typing); typing = 0; } }, 26);
}
function button(text, fn, main) { const b = document.createElement('button'); b.type = 'button'; b.textContent = text; b.className = main ? 'btn btn-blue' : 'btn btn-soft'; b.addEventListener('click', fn); dActions.append(b); return b; }
function link([text, href, pageName]) { const a = document.createElement('a'); a.className = 'btn btn-soft'; a.textContent = text; a.href = href; a.dataset.page = pageName; dActions.append(a); }
function openTalk(id) {
  talking = id; page = 0; path = []; goal = null; keys.clear(); ringMark.visible = false; dialog.hidden = false; ui.classList.add('talking'); dName.textContent = SPOTS[id].label; faceTo = SPOTS[id].look; showPage();
}
function showPage() {
  dActions.replaceChildren(); dForm.hidden = true;
  if (talking === 'desk') {
    if (got.size < PIECES.length) { type(`아직 원고 조각이 ${PIECES.length - got.size}개 남았습니다. 서재를 더 둘러볼까요? 바로 상담을 신청하셔도 됩니다.`); link(CONTACT); button('더 둘러보기', closeTalk, true).focus(); return; }
    type('원고가 모두 모였습니다. 이제 이 자리는 당신의 자리입니다. 당신의 책에는 어떤 제목이 어울릴까요?'); dForm.hidden = false; button('나중에 하기', closeTalk); dForm.elements.title.focus(); return;
  }
  const s = SPOTS[talking]; type(s.pages[page]);
  if (page < s.pages.length - 1) { button('다음', nextPage, true).focus(); return; }
  s.links.forEach(link); button('계속 탐험하기', closeTalk, true).focus(); collect(talking);
}
function nextPage() {
  if (typing) { clearInterval(typing); typing = 0; dText.textContent = dText.getAttribute('aria-label'); return; }
  if (talking !== 'desk' && page < SPOTS[talking].pages.length - 1) { page += 1; showPage(); } else if (talking !== 'desk') closeTalk();
}
function closeTalk() { clearInterval(typing); typing = 0; talking = null; faceTo = null; dialog.hidden = true; ui.classList.remove('talking'); canvas.focus({ preventScroll: true }); }

/* ───────── 내 책 완성 ───────── */
let myBook = null, confetti = null, bookTitle = '';
function drawCover(c, title) {
  const g = c.getContext('2d'), w = c.width, h = c.height; g.textAlign = 'left';
  g.fillStyle = '#081B42'; g.fillRect(0, 0, w, h); g.fillStyle = '#1246FF'; g.beginPath(); g.moveTo(150, 795); g.lineTo(150, 555); g.arc(300, 555, 150, Math.PI, 0); g.lineTo(450, 795); g.closePath(); g.fill();
  g.strokeStyle = '#fff'; g.lineWidth = 12; g.stroke(); g.lineWidth = 7; g.beginPath(); g.moveTo(300, 407); g.lineTo(300, 795); g.moveTo(152, 585); g.lineTo(448, 585); g.stroke(); g.fillStyle = '#FFD98A'; g.beginPath(); g.arc(376, 510, 25, 0, 7); g.fill();
  let size = title.length > 18 ? 54 : 66, lines; g.fillStyle = '#fff';
  const wrap = () => { g.font = `800 ${size}px ${FONT}`; lines = ['']; for (const word of title.split(/\s+/)) { const cur = lines[lines.length - 1], next = cur ? `${cur} ${word}` : word; if (g.measureText(next).width <= w - 110) { lines[lines.length - 1] = next; continue; } if (cur) lines.push(''); for (const chr of word) { if (g.measureText(lines[lines.length - 1] + chr).width > w - 110) lines.push(''); lines[lines.length - 1] += chr; } } };
  wrap(); while (lines.length > 4 && size > 34) { size -= 6; wrap(); }
  lines.forEach((l, i) => g.fillText(l, 55, 125 + i * size * 1.25));
  g.font = `600 26px ${FONT}`; g.fillStyle = '#C9D5EE'; g.fillText("작가의 창  WRITER'S WINDOW", 55, h - 38);
}
async function finish(title) {
  bookTitle = title; try { await Promise.race([document.fonts.load(`800 60px ${FONT}`, title), new Promise((r) => setTimeout(r, 1500))]); } catch { /* 기본 글꼴 사용 */ }
  const c = $('.reward-cover'); drawCover(c, title); closeTalk();
  if (myBook) { scene.remove(myBook); myBook.material[4].map.dispose(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; const side = mat(C.white), back = mat(C.deep);
  myBook = new THREE.Mesh(new THREE.BoxGeometry(0.8, 1.2, 0.14), [side, back, side, side, new THREE.MeshStandardMaterial({ map: t, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: 0.4 }), back]);
  myBook.position.set(0, 2.1, -0.3); myBook.castShadow = true; scene.add(myBook); sfx.win();
  if (!calm) {
    if (confetti) scene.remove(confetti.mesh);
    const mesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.09, 0.14), new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }), 140), col = new THREE.Color(), tones = [C.blue, C.lamp, C.white, C.sky];
    confetti = { mesh, t: 0, p: Array.from({ length: 140 }, (_, i) => { mesh.setColorAt(i, col.set(tones[i % 4])); return { x: 0, y: 2, z: 0, vx: (Math.random() - 0.5) * 6, vy: 3 + Math.random() * 4, vz: (Math.random() - 0.3) * 5, r: Math.random() * 6 }; }) }; mesh.frustumCulled = false; scene.add(mesh);
  }
  const go = $('.reward-contact'); go.href = `contact.html?title=${encodeURIComponent(title)}`;
  setTimeout(() => { if (!playing) return; reward.hidden = false; ui.classList.add('talking'); go.focus({ preventScroll: true }); }, calm ? 200 : 1700);
}
dForm.addEventListener('submit', (e) => { e.preventDefault(); const f = dForm.elements.title, v = f.value.trim(); if (!v) { f.value = ''; f.focus(); f.placeholder = '제목을 한 글자 이상 적어주세요'; return; } finish(v); });
$('.reward-save').addEventListener('click', () => { const a = document.createElement('a'); a.download = '나의-첫-책-표지.png'; a.href = $('.reward-cover').toDataURL('image/png'); a.click(); });
$('.reward-close').addEventListener('click', () => { reward.hidden = true; ui.classList.remove('talking'); canvas.focus({ preventScroll: true }); });

/* ───────── 조작 ───────── */
function goSpot(id) { if (!playing || talking || !reward.hidden) return; goal = id; path = route(hero.g.position.x, hero.g.position.z, ...SPOTS[id].at); ringMark.position.set(SPOTS[id].at[0], 0.045, SPOTS[id].at[1]); ringMark.visible = true; canvas.focus({ preventScroll: true }); }
document.querySelectorAll('[data-spot]').forEach((b) => b.addEventListener('click', () => goSpot(b.dataset.spot)));
const act = () => { if (talking) nextPage(); else if (near && !confetti) openTalk(near); };
actBtn.addEventListener('click', act);
const MOVE = { KeyW: 1, KeyA: 1, KeyS: 1, KeyD: 1, ArrowUp: 1, ArrowLeft: 1, ArrowDown: 1, ArrowRight: 1 };
addEventListener('keydown', (e) => {
  if (!playing || e.ctrlKey || e.metaKey || e.altKey) return; const field = e.target.matches?.('input'), pressable = e.target.closest?.('a,button');
  if (e.code === 'Escape') { if (!reward.hidden) $('.reward-close').click(); else if (talking) closeTalk(); else stop(); return; }
  if (field || !reward.hidden) return;
  if (e.code === 'KeyE' && !e.repeat) { e.preventDefault(); act(); return; }
  if ((e.code === 'Space' || e.code === 'Enter') && !pressable) { e.preventDefault(); if (!e.repeat) act(); return; }
  if (MOVE[e.code] && !talking) { e.preventDefault(); keys.add(e.code); path = []; goal = null; ringMark.visible = false; }
});
addEventListener('keyup', (e) => keys.delete(e.code)); addEventListener('blur', () => keys.clear());

const ray = new THREE.Raycaster(), ptr = new THREE.Vector2(); let down = null;
function pick(e) { const b = canvas.getBoundingClientRect(); ptr.set(((e.clientX - b.left) / b.width) * 2 - 1, -((e.clientY - b.top) / b.height) * 2 + 1); ray.setFromCamera(ptr, camera); for (const h of ray.intersectObjects(scene.children, true)) { if (h.object.userData.floor) return { point: h.point }; for (let o = h.object; o; o = o.parent) if (o.userData.spot) return { spot: o.userData.spot }; } return {}; }
canvas.addEventListener('pointerdown', (e) => { if (!playing) return; down = { x: e.clientX, y: e.clientY, yaw, drag: false, id: e.pointerId }; canvas.setPointerCapture(e.pointerId); });
canvas.addEventListener('pointermove', (e) => { if (!down || down.id !== e.pointerId) return; const dx = e.clientX - down.x; if (Math.hypot(dx, e.clientY - down.y) > 9) down.drag = true; if (down.drag) yaw = Math.max(-0.75, Math.min(0.75, down.yaw - dx * 0.005)); });
canvas.addEventListener('pointerup', (e) => { const d = down; down = null; if (!playing) { if (study.classList.contains('game-ready')) start(); return; } if (!d || d.drag || talking || !reward.hidden) return; const hit = pick(e); if (hit.spot) goSpot(hit.spot); else if (hit.point) { goal = null; path = route(hero.g.position.x, hero.g.position.z, hit.point.x, hit.point.z); ringMark.position.set(hit.point.x, 0.045, hit.point.z); ringMark.visible = true; } });
canvas.addEventListener('pointercancel', () => { down = null; });

let stickId = null;
function moveStick(e) { const b = stick.getBoundingClientRect(), r = b.width / 2; let x = (e.clientX - b.left - r) / r, y = (e.clientY - b.top - r) / r; const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; } joy.x = x; joy.y = y; knob.style.transform = `translate(${x * 34}px, ${y * 34}px)`; path = []; goal = null; ringMark.visible = false; }
stick.addEventListener('pointerdown', (e) => { stickId = e.pointerId; stick.setPointerCapture(stickId); moveStick(e); });
stick.addEventListener('pointermove', (e) => { if (e.pointerId === stickId) moveStick(e); });
for (const n of ['pointerup', 'pointercancel']) stick.addEventListener(n, () => { stickId = null; joy.x = joy.y = 0; knob.style.transform = ''; });
soundBtn.addEventListener('click', () => { soundOn = !soundOn; soundBtn.textContent = soundOn ? '소리 끄기' : '소리 켜기'; });
$('.game-exit').addEventListener('click', stop);

function start() {
  if (playing) return; playing = true; study.classList.add('playing'); document.body.classList.add('is-playing'); ui.hidden = false; scrollTo(0, 0);
  try { audio ||= new (window.AudioContext || window.webkitAudioContext)(); audio.resume(); } catch { /* 소리 없이 진행 */ }
  resize(); if (camPos.lengthSq() === 0) snap = true; showQuest(); canvas.focus({ preventScroll: true }); say(touch ? '조이스틱으로 김유성 소장을 움직여 보세요' : '방향키나 WASD로 김유성 소장을 움직이고, 물건 앞에서 E를 누르세요');
}
function stop() {
  closeTalk(); playing = false; reward.hidden = true; ui.classList.remove('talking'); ui.hidden = true; path = []; goal = null; keys.clear(); yaw = 0; ringMark.visible = false;
  study.classList.remove('playing'); document.body.classList.remove('is-playing'); resize(); document.querySelector('[data-start]').focus({ preventScroll: true });
}

/* ───────── 매 순간 그리기 ───────── */
let W = 1, H = 1, snap = true;
function resize() { const w = canvas.clientWidth, h = canvas.clientHeight; if (!w || !h) return; W = w; H = h; renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); }
new ResizeObserver(resize).observe(canvas);
const v = new THREE.Vector3(), m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e3 = new THREE.Euler(), one = new THREE.Vector3(1, 1, 1);
let phase = 0, stepAt = 0, speed = 0;

function moveHero(dt) {
  let dx = 0, dz = 0; const p = hero.g.position;
  if (playing && !talking && reward.hidden) {
    const kx = (keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0) - (keys.has('KeyA') || keys.has('ArrowLeft') ? 1 : 0) + joy.x, ky = (keys.has('KeyS') || keys.has('ArrowDown') ? 1 : 0) - (keys.has('KeyW') || keys.has('ArrowUp') ? 1 : 0) + joy.y;
    if (Math.hypot(kx, ky) > 0.15) { const l = Math.max(1, Math.hypot(kx, ky)); dx = (kx * Math.cos(yaw) + ky * Math.sin(yaw)) / l; dz = (ky * Math.cos(yaw) - kx * Math.sin(yaw)) / l; }
    else if (path.length) {
      const [tx, tz] = path[0], d = Math.hypot(tx - p.x, tz - p.z), step = WALK * dt;
      if (d <= step) { p.x = tx; p.z = tz; path.shift(); if (!path.length) { ringMark.visible = false; if (goal) { openTalk(goal); } } else speed = 1; } else { dx = (tx - p.x) / d; dz = (tz - p.z) / d; }
    }
  }
  const mag = Math.hypot(dx, dz);
  if (mag > 0) {
    const s = WALK * dt, nx = p.x + dx * s, nz = p.z + dz * s;
    if (path.length) { p.x = nx; p.z = nz; } else { if (free(nx, p.z)) p.x = nx; if (free(p.x, nz)) p.z = nz; }
    spin = Math.atan2(dx, dz);
  } else if (faceTo) spin = Math.atan2(faceTo[0] - p.x, faceTo[1] - p.z); else if (!playing) spin = -0.12;
  let diff = (spin - hero.g.rotation.y) % (Math.PI * 2); if (diff > Math.PI) diff -= Math.PI * 2; if (diff < -Math.PI) diff += Math.PI * 2; hero.g.rotation.y += diff * Math.min(1, dt * 8);
  speed += (mag - speed) * Math.min(1, dt * 7);
}
function moveCamera(dt, t) {
  const p = hero.g.position;
  if (playing) {
    const far = camera.aspect < 0.8 ? 1.22 : 1, close = talking ? 0.8 : 1, x = Math.max(-4, Math.min(4, p.x));
    const lz = p.z - 1.1, dist = 7.9 * far * close; wantLook.set(x, 1.8, lz); wantPos.set(x + Math.sin(yaw) * dist, 1.8 + dist * 0.38, lz + Math.cos(yaw) * dist);
    if (talking) wantLook.y = camera.aspect < 0.8 ? 0.7 : 1.05;
  } else { const s = calm ? 0 : Math.sin(t * 0.22); wantLook.set(0.05, 1.36, 0); wantPos.set(0.05 + s * 0.3, 1.95, 6.5); }
  const k = snap ? 1 : 1 - Math.exp(-dt * (playing ? 4.5 : 2.5)); snap = false; camPos.lerp(wantPos, k); camLook.lerp(wantLook, k); camera.position.copy(camPos); camera.lookAt(camLook);
}
function updateMarks(t) {
  near = null; let bd = 1.25; const p = hero.g.position;
  if (playing) for (const [id, s] of Object.entries(SPOTS)) { const d = Math.hypot(s.at[0] - p.x, s.at[1] - p.z); if (d < bd) { bd = d; near = id; } }
  const all = got.size === PIECES.length;
  for (const [id, s] of Object.entries(SPOTS)) {
    const { gem, el } = marks[id]; gem.visible = playing && (PIECES.includes(id) ? !got.has(id) : id === 'desk' && all && !myBook); gem.rotation.y = t * 2; gem.position.y = s.mark[1] + (calm ? 0 : Math.sin(t * 2.6) * 0.07);
    v.set(...s.mark); v.y += gem.visible ? 0.32 : 0; v.project(camera); const x = (v.x * 0.5 + 0.5) * W, y = Math.max(W < 768 ? 236 : 62, (-v.y * 0.5 + 0.5) * H), show = playing && !talking && reward.hidden && !confetti && v.z < 1 && x > 40 && x < W - 40 && y < H - 30 && (id !== 'cat' || near === 'cat');
    el.style.display = show ? '' : 'none'; if (!show) continue; el.style.transform = `translate(-50%, -100%) translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`; const n = near === id; if (el.classList.contains('near') !== n) { el.classList.toggle('near', n); el.textContent = n && !touch ? `E  ${s.label} 살펴보기` : s.label; }
  }
  const named = playing && !talking && reward.hidden && !confetti; nameTag.style.display = named ? '' : 'none';
  if (named) { v.set(p.x, 2.42, p.z).project(camera); nameTag.style.transform = `translate(-50%, -100%) translate(${((v.x * 0.5 + 0.5) * W).toFixed(1)}px, ${((-v.y * 0.5 + 0.5) * H).toFixed(1)}px)`; }
  actBtn.hidden = !near || !!talking || !reward.hidden || !!confetti; beam.visible = playing && all && !myBook; beam.material.opacity = 0.13 + Math.sin(t * 2.5) * 0.04;
  covers.forEach((b, i) => { b.position.y += ((near === 'shelf' ? 1.97 + (calm ? 0 : Math.sin(t * 3 + i) * 0.025) : 1.94) - b.position.y) * 0.12; });
}
function party(dt, t) {
  if (myBook) { myBook.rotation.y = calm ? 0 : Math.sin(t * 1.1) * 0.55; myBook.position.y = 2.1 + (calm ? 0 : Math.sin(t * 1.8) * 0.06); }
  if (!confetti) return; confetti.t += dt; confetti.p.forEach((c, i) => { c.vy -= 5.5 * dt; c.vx *= 0.985; c.vz *= 0.985; if (c.vy < -1.4) c.vy = -1.4; c.x += c.vx * dt; c.y = Math.max(0.04, c.y + c.vy * dt); c.z += c.vz * dt; m4.compose(v.set(c.x, c.y, c.z), q.setFromEuler(e3.set(c.r + confetti.t * 4, c.r, confetti.t * 3)), one); confetti.mesh.setMatrixAt(i, m4); }); confetti.mesh.instanceMatrix.needsUpdate = true;
  if (confetti.t > 6) { scene.remove(confetti.mesh); confetti.mesh.dispose(); confetti = null; }
}

let last = 0, visible = true, slow = 0, frames = 0;
new IntersectionObserver(([e]) => { visible = e.isIntersecting; }).observe(study);
function frame(now) {
  requestAnimationFrame(frame); const raw = (now - last) / 1000; last = now; if (!visible || document.hidden || !canvas.clientWidth) return;
  const dt = Math.min(raw, 0.1), t = now / 1000; moveHero(dt); poseHero(dt, t); moveCamera(dt, t); updateMarks(t); updateGuests(dt); party(dt, t);
  if (!calm) { dust.rotation.y = t * 0.02; dust.position.y = Math.sin(t * 0.3) * 0.15; cat.body.scale.y = 0.75 + Math.sin(t * 1.9) * 0.03; }
  renderer.render(scene, camera);
  // 느린 기기에서는 화질을 낮춰 움직임을 지킴
  frames += 1; if (raw > 0.03) slow += 1; if (frames === 60) { if (slow > 35 && ratio > 0.8) { ratio = Math.max(0.75, ratio * 0.75); renderer.setPixelRatio(ratio); resize(); } frames = slow = 0; }
}

async function boot() {
  const text = "책이 되는 4주 1234 주제와 목차 원고 집필 완성과 디자인 출판 도전 책의 주인공은 언제나 작가 작가의 창 WRITER'S WINDOW";
  try { await Promise.race([Promise.all([600, 800].map((w) => document.fonts.load(`${w} 40px ${FONT}`, text))), new Promise((r) => setTimeout(r, 2500))]); } catch { /* 기본 글꼴 사용 */ }
  buildFurniture(); resize(); requestAnimationFrame(frame);
  guests = startLive(() => ({ x: hero.g.position.x, z: hero.g.position.z, r: hero.g.rotation.y, playing }), showCount);
  window.studyGame = { start, guests: () => figures.size, stop, hero: hero.g.position, info: () => ({ calls: renderer.info.render.calls, triangles: renderer.info.render.triangles, ratio }) };
  study.classList.add('game-ready'); dispatchEvent(new Event('study-ready'));
}
boot();
