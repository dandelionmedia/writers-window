// 작가의 서재 3D 게임 원본입니다. 홈페이지는 이 파일을 묶은 js/game.js 를 사용합니다.
// 수정한 뒤: game-src 폴더에서  npm install  →  npm run build
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import coverVideo from '../images/cover-ai-video.jpg';
import coverDream from '../images/cover-childhood-dream.jpg';
import coverTable from '../images/cover-safe-table.jpg';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import avatarGlb from './avatar/avatar.glb';
import texBody from './avatar/av-body.jpg';
import texBodyN from './avatar/av-body-n.jpg';
import texHead from './avatar/av-head.jpg';
import texHeadN from './avatar/av-head-n.jpg';
import texHair from './avatar/av-hair.webp';
import { startLive } from './live.js';

/* ───────── 내용: 문구를 바꾸려면 여기만 고치면 됩니다 ───────── */
const SPOTS = {
  window: {
    label: '창문', piece: '생각 조각', at: [0, -3.45], look: [0, -4.5], mark: [0, 3.0, -4.2],
    pages: ['창밖으로 세상이 보입니다. 작가의 창은 작가의 생각과 이야기를 세상과 연결하는 새로운 창입니다.',
            '생각을 글로, 글을 책으로, 책을 세상으로. 당신은 어떤 이야기를 전하고 싶나요?'],
    links: [['작가의 창 이야기 보기', 'index.html#about', '출판사 소개']],
  },
  shelf: {
    label: '책장', piece: '영감 조각', at: [2.65, -3.2], look: [3.9, -4.5], mark: [4, 4.05, -4.0],
    pages: ['1기 클래스에서 태어난 책 세 권이 놓여 있습니다. 2026년 11월, 4주 과정에 도전한 세 작가의 책입니다.',
            '어떤 책을 살펴볼까요?'],
    links: [['AI 영상제작의 기초부터 실전까지 (김유성)', 'index.html#book-ai', 'AI 영상제작의 기초부터 실전까지'],
            ['하다 보니, 어릴 적 꿈을 향해 가고 있었다 (김진아)', 'index.html#book-dream', '하다 보니, 어릴 적 꿈을 향해 가고 있었다'],
            ['안전한 식탁의 비밀 (김용연)', 'index.html#book-table', '안전한 식탁의 비밀']],
  },
  board: {
    label: '4주 칠판', piece: '계획 조각', at: [-4.65, 0.2], look: [-6, 0.2], mark: [-5.7, 3.45, 0.2],
    pages: ['칠판에 책이 되는 4주가 적혀 있습니다. 1주는 주제와 목차, 2주는 원고 집필입니다.',
            '3주에는 원고를 완성하고 디자인합니다. 4주에는 전자책 출판에 도전합니다.'],
    links: [['4주 책쓰기 클래스 보기', 'index.html#class', '책쓰기 클래스']],
  },
  frame: {
    label: '대표의 액자', piece: '원칙 조각', at: [-2.75, -3.5], look: [-3.7, -4.5], mark: [-3.7, 3.55, -4.3],
    pages: ['액자에 작가의 창이 지키는 원칙이 적혀 있습니다.',
            '"AI는 창작을 돕는 도구입니다. 책의 주인공은 언제나 작가입니다."'],
    links: [['김유성 대표 소개 보기', 'index.html#founder', '대표 소개']],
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
let ratio = touch ? Math.min(devicePixelRatio || 1, 1.5) : Math.min(Math.max(devicePixelRatio || 1, 1.5), 1.75);   // 얇은 안경테가 끊기지 않게 PC는 최소 1.5배로 그림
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

/* ───────── 주인공: 김유성 소장 ─────────
   게임용 인체 모델과 모션캡처 동작(Microsoft Rocketbox, MIT)에 사진으로 만든 얼굴을 입혔습니다. */
const WALK = 2.2, STRIDE = 1.8;   // STRIDE: 걷기 동작이 원래 나아가는 속도
function buildHero() { return { g: group(1.0, 0, 2.2), act: null }; }
async function loadHero() {
  const [gltf, ...tex] = await Promise.all([new GLTFLoader().parseAsync(avatarGlb.buffer.slice(avatarGlb.byteOffset, avatarGlb.byteOffset + avatarGlb.byteLength), ''),
    ...[texBody, texBodyN, texHead, texHeadN, texHair].map((u) => new THREE.TextureLoader().loadAsync(u))]);
  tex.forEach((t, i) => { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; if (i % 2 === 0) t.colorSpace = THREE.SRGBColorSpace; });
  const lit = (map, normalMap, rough, glow, more) => new THREE.MeshStandardMaterial({ map, normalMap, roughness: rough, emissive: 0xffffff, emissiveMap: map, emissiveIntensity: glow, ...more });
  const photo = { color: 0x353535, toneMapped: false };   // 얼굴은 사진 색을 그대로 유지하고 방 조명은 약하게만 받음
  // 얼굴과 머리는 번들거림 없는 재질(사진에 이미 빛이 담겨 있음)
  const skin = (map, normalMap, glow, more) => new THREE.MeshLambertMaterial({ map, normalMap, emissive: 0xffffff, emissiveMap: map, emissiveIntensity: glow, ...photo, ...more });
  const mats = { body: lit(tex[0], tex[1], 0.85, 0.12), head: skin(tex[2], tex[3], 0.84), hair: skin(tex[4], null, 0.8, { transparent: true, alphaTest: 0.05, side: THREE.DoubleSide, depthWrite: false }) };
  const model = gltf.scene; model.scale.setScalar(1.286); hero.g.add(model);
  model.traverse((o) => { if (!o.isMesh) return; o.frustumCulled = false; const n = o.material.name; o.castShadow = n !== 'hair'; o.receiveShadow = n === 'body'; if (mats[n]) o.material = mats[n]; });
  model.traverse((o) => { if (o.isBone && o.name === 'Bip01_Head') hero.head = o; });
  hero.mixer = new THREE.AnimationMixer(model); hero.act = {};
  for (const c of gltf.animations) { const a = hero.mixer.clipAction(c); a.play(); a.setEffectiveWeight(c.name === 'idle' ? 1 : 0); hero.act[c.name] = a; }
  hero.w = { walk: 0, wave: 0, talk: 0 }; hero.mixer.update(0);
}

/* 서기, 걷기, 말하기, 손 인사를 부드럽게 섞음 */
let waveAt = 1.5, titleTime = 0;
function poseHero(dt) {
  const { act, w, mixer } = hero; if (!act) return;
  const ease = (k, to, rate) => { w[k] += (to - w[k]) * Math.min(1, dt * rate); };
  titleTime = playing || turn.busy || zoom.now > 0.3 ? 0 : titleTime + dt;
  if (!calm && !playing && titleTime > waveAt) { titleTime = 0; waveAt = 11; act.wave.time = 0; hero.waving = act.wave.getClip().duration - 0.35; }
  hero.waving = playing || turn.busy || zoom.now > 0.3 ? 0 : Math.max(0, (hero.waving || 0) - dt);
  ease('walk', speed, 9); ease('talk', talking ? 1 : 0, 4); ease('wave', hero.waving ? 1 : 0, 6);
  const walk = w.walk, wave = w.wave * (1 - walk), talk = w.talk * (1 - walk) * (1 - wave);
  act.walk.setEffectiveWeight(walk); act.wave.setEffectiveWeight(wave); act.talk.setEffectiveWeight(talk); act.idle.setEffectiveWeight(Math.max(0, 1 - walk - wave - talk));
  act.walk.setEffectiveTimeScale(WALK / STRIDE); const rest = calm ? 0 : 1; act.idle.setEffectiveTimeScale(rest); act.talk.setEffectiveTimeScale(rest);
  mixer.update(dt);
  const step = Math.floor((act.walk.time / act.walk.getClip().duration) * 2); if (step !== stepAt) { stepAt = step; if (speed > 0.5) sfx.step(); }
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
    v.set(p.x, 2.42, p.z).project(camera); const show = playing && zoom.now < 0.5 && !talking && reward.hidden && v.z < 1 && Math.abs(v.x) < 0.95 && Math.abs(v.y) < 0.95; f.el.style.display = show ? '' : 'none';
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
function link([text, href]) { const a = document.createElement('a'); a.className = 'btn btn-soft'; a.textContent = text; a.href = href; dActions.append(a); }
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
canvas.addEventListener('pointerdown', (e) => { if (!playing) { if (e.button === 0) { Object.assign(turn, { id: e.pointerId, x: e.clientX, from: turn.a, drag: false }); canvas.setPointerCapture(e.pointerId); } return; } down = { x: e.clientX, y: e.clientY, yaw, drag: false, id: e.pointerId }; canvas.setPointerCapture(e.pointerId); });
canvas.addEventListener('pointermove', (e) => { if (!playing && turn.id === e.pointerId) { const d = e.clientX - turn.x; if (Math.abs(d) > 6) turn.drag = true; if (turn.drag) { turn.a = turn.from + d * 0.011; turn.busy = 4; } return; } if (!down || down.id !== e.pointerId) return; const dx = e.clientX - down.x; if (Math.hypot(dx, e.clientY - down.y) > 9) down.drag = true; if (down.drag) yaw = Math.max(-0.75, Math.min(0.75, down.yaw - dx * 0.005)); });
canvas.addEventListener('pointerup', (e) => { const d = down; down = null; if (!playing) { const spun = turn.drag; turn.id = null; turn.drag = false; if (!spun && !pinched && zoom.to < 0.2 && study.classList.contains('game-ready')) start(); return; } if (!d || d.drag || pinched || talking || !reward.hidden) return; const hit = pick(e); if (hit.spot) goSpot(hit.spot); else if (hit.point) { goal = null; path = route(hero.g.position.x, hero.g.position.z, hit.point.x, hit.point.z); ringMark.position.set(hit.point.x, 0.045, hit.point.z); ringMark.visible = true; } });
canvas.addEventListener('pointercancel', () => { down = null; });

/* 확대: 마우스 휠, 두 손가락, 버튼. zoom.to 0은 원래 화면, 1은 얼굴이 가득한 화면 */
const zoomBox = $('.game-zoom'), [zoomIn, zoomOut] = zoomBox.querySelectorAll('button');
function setZoom(to) { zoom.to = Math.max(0, Math.min(1, to)); if (zoom.to < 0.02) zoom.to = 0; zoomIn.setAttribute('aria-disabled', zoom.to === 1); zoomOut.setAttribute('aria-disabled', zoom.to === 0); }
zoomIn.addEventListener('click', () => setZoom(zoom.to + 0.5)); zoomOut.addEventListener('click', () => setZoom(zoom.to - 0.5));
study.addEventListener('wheel', (e) => {
  if (!study.classList.contains('game-ready') || !canvas.clientWidth || talking || !reward.hidden || !e.deltaY || e.target.closest('.quest, .game-dialog')) return;
  const closer = e.deltaY < 0, now = performance.now();
  // 첫 화면: 맨 위에서 휠을 위로 굴리면 확대, 아래로 굴리면 축소한 뒤에 페이지가 내려감
  if (!playing && !e.ctrlKey && (closer ? scrollY > 2 : zoom.to === 0 && now > zoom.hold)) return;
  e.preventDefault(); const d = Math.max(-120, Math.min(120, e.deltaY * (e.deltaMode ? 33 : 1) * (e.ctrlKey && Math.abs(e.deltaY) < 30 ? 6 : 1)));
  if (zoom.to > 0) zoom.hold = now + 300; setZoom(zoom.to - d * 0.0018);
}, { passive: false });
const fingers = new Map(); let pinched = false, pinchGap = 0;
const gap = () => { const [a, b] = [...fingers.values()]; return Math.hypot(a.x - b.x, a.y - b.y); };
canvas.addEventListener('pointerdown', (e) => { if (e.pointerType !== 'touch') { pinched = false; return; } if (!fingers.size) pinched = false; fingers.set(e.pointerId, { x: e.clientX, y: e.clientY }); if (fingers.size === 2) { pinched = true; pinchGap = gap(); down = null; Object.assign(turn, { id: null, drag: false }); } });
canvas.addEventListener('pointermove', (e) => { if (!fingers.has(e.pointerId)) return; fingers.set(e.pointerId, { x: e.clientX, y: e.clientY }); if (fingers.size === 2) { const g = gap(); setZoom(zoom.to + (g - pinchGap) / 220); pinchGap = g; } });
for (const n of ['pointerup', 'pointercancel']) canvas.addEventListener(n, (e) => fingers.delete(e.pointerId));

let stickId = null;
function moveStick(e) { const b = stick.getBoundingClientRect(), r = b.width / 2; let x = (e.clientX - b.left - r) / r, y = (e.clientY - b.top - r) / r; const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; } joy.x = x; joy.y = y; knob.style.transform = `translate(${x * 34}px, ${y * 34}px)`; path = []; goal = null; ringMark.visible = false; }
stick.addEventListener('pointerdown', (e) => { stickId = e.pointerId; stick.setPointerCapture(stickId); moveStick(e); });
stick.addEventListener('pointermove', (e) => { if (e.pointerId === stickId) moveStick(e); });
for (const n of ['pointerup', 'pointercancel']) stick.addEventListener(n, () => { stickId = null; joy.x = joy.y = 0; knob.style.transform = ''; });
soundBtn.addEventListener('click', () => { soundOn = !soundOn; soundBtn.textContent = soundOn ? '소리 끄기' : '소리 켜기'; });
$('.game-exit').addEventListener('click', stop);

function start() {
  if (playing) return; playing = true; setZoom(0); Object.assign(turn, { a: 0, id: null, drag: false, busy: 0 }); study.classList.add('playing'); document.body.classList.add('is-playing'); ui.hidden = false; scrollTo(0, 0);
  try { audio ||= new (window.AudioContext || window.webkitAudioContext)(); audio.resume(); } catch { /* 소리 없이 진행 */ }
  resize(); if (camPos.lengthSq() === 0) snap = true; showQuest(); canvas.focus({ preventScroll: true }); say(touch ? '조이스틱으로 김유성 소장을 움직여 보세요' : '방향키나 WASD로 김유성 소장을 움직이고, 물건 앞에서 E를 누르세요');
}
function stop() {
  closeTalk(); playing = false; setZoom(0); reward.hidden = true; ui.classList.remove('talking'); ui.hidden = true; path = []; goal = null; keys.clear(); yaw = 0; ringMark.visible = false;
  study.classList.remove('playing'); document.body.classList.remove('is-playing'); resize(); document.querySelector('[data-start]').focus({ preventScroll: true });
}

/* ───────── 매 순간 그리기 ───────── */
let W = 1, H = 1, snap = true;
function resize() { const w = canvas.clientWidth, h = canvas.clientHeight; if (!w || !h) return; W = w; H = h; renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); }
new ResizeObserver(resize).observe(canvas);
const v = new THREE.Vector3(), m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e3 = new THREE.Euler(), one = new THREE.Vector3(1, 1, 1);
const zoom = { to: 0, now: 0, hold: 0 };
let stepAt = 0, speed = 0; const turn = { a: 0, from: 0, x: 0, id: null, drag: false, busy: 0 };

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
  } else if (faceTo) spin = Math.atan2(faceTo[0] - p.x, faceTo[1] - p.z); else if (!playing) spin = -0.12 + turn.a; else if (zoom.now > 0.3 && !talking) spin = yaw;   // 확대하면 얼굴을 화면 쪽으로
  let diff = (spin - hero.g.rotation.y) % (Math.PI * 2); if (diff > Math.PI) diff -= Math.PI * 2; if (diff < -Math.PI) diff += Math.PI * 2; hero.g.rotation.y += diff * Math.min(1, dt * (turn.drag ? 25 : 8)); if (turn.busy && !turn.drag) { turn.busy = Math.max(0, turn.busy - dt); if (!turn.busy) turn.a = 0; }
  speed += (mag - speed) * Math.min(1, dt * 7);
}
function moveCamera(dt, t) {
  const p = hero.g.position;
  if (playing) {
    const far = camera.aspect < 0.8 ? 1.22 : 1, close = talking ? 0.8 : 1, x = Math.max(-4, Math.min(4, p.x));
    const lz = p.z - 1.1, dist = 7.9 * far * close; wantLook.set(x, 1.8, lz); wantPos.set(x + Math.sin(yaw) * dist, 1.8 + dist * 0.38, lz + Math.cos(yaw) * dist);
    if (talking) wantLook.y = camera.aspect < 0.8 ? 0.7 : 1.05;
  } else { const s = calm ? 0 : Math.sin(t * 0.22); wantLook.set(0.3, 1.62, 0.4); wantPos.set(0.3 + s * 0.2, 2.02, 5.75); }
  zoomCamera(dt);
  const k = snap ? 1 : 1 - Math.exp(-dt * Math.max(playing ? 4.5 : 2.5, zoom.now > 0.01 ? 7 : 0)); snap = false; camPos.lerp(wantPos, k); camLook.lerp(wantLook, k); camera.position.copy(camPos); camera.lookAt(camLook);
}
const face = new THREE.Vector3(), dirA = new THREE.Vector3(), dirB = new THREE.Vector3();
function zoomCamera(dt) {
  const to = talking || !reward.hidden || confetti ? 0 : speed > 0.3 ? Math.min(zoom.to, 0.6) : zoom.to;
  zoom.now += (to - zoom.now) * Math.min(1, dt * 6); if (zoom.now < 0.002 || !hero.head) return;
  const z = zoom.now, near1 = 1.05; hero.head.getWorldPosition(face); face.y += 0.12;
  if (!playing && camera.aspect > 1) face.x -= near1 * Math.tan((camera.fov * Math.PI) / 360) * camera.aspect * 0.3;   // 왼쪽 글을 가리지 않게
  dirA.copy(wantPos).sub(wantLook); const d0 = dirA.length(), d = d0 * (near1 / d0) ** z; dirA.normalize();
  dirB.set(playing ? Math.sin(yaw) : 0, 0.03, playing ? Math.cos(yaw) : 1).normalize(); dirA.lerp(dirB, z).normalize();
  wantLook.lerp(face, (1 - d / d0) / (1 - near1 / d0)); wantPos.copy(wantLook).addScaledVector(dirA, d);
}
function updateMarks(t) {
  near = null; let bd = 1.25; const p = hero.g.position;
  if (playing) for (const [id, s] of Object.entries(SPOTS)) { const d = Math.hypot(s.at[0] - p.x, s.at[1] - p.z); if (d < bd) { bd = d; near = id; } }
  const all = got.size === PIECES.length;
  for (const [id, s] of Object.entries(SPOTS)) {
    const { gem, el } = marks[id]; gem.visible = playing && (PIECES.includes(id) ? !got.has(id) : id === 'desk' && all && !myBook); gem.rotation.y = t * 2; gem.position.y = s.mark[1] + (calm ? 0 : Math.sin(t * 2.6) * 0.07);
    v.set(...s.mark); v.y += gem.visible ? 0.32 : 0; v.project(camera); const x = (v.x * 0.5 + 0.5) * W, y = Math.max(W < 768 ? 236 : 62, (-v.y * 0.5 + 0.5) * H), show = playing && zoom.now < 0.5 && !talking && reward.hidden && !confetti && v.z < 1 && x > 40 && x < W - 40 && y < H - 30 && (id !== 'cat' || near === 'cat');
    el.style.display = show ? '' : 'none'; if (!show) continue; el.style.transform = `translate(-50%, -100%) translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`; const n = near === id; if (el.classList.contains('near') !== n) { el.classList.toggle('near', n); el.textContent = n && !touch ? `E  ${s.label} 살펴보기` : s.label; }
  }
  const named = playing && zoom.now < 0.5 && !talking && reward.hidden && !confetti; nameTag.style.display = named ? '' : 'none';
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
  buildFurniture(); await loadHero(); resize(); requestAnimationFrame(frame);
  guests = startLive(() => ({ x: hero.g.position.x, z: hero.g.position.z, r: hero.g.rotation.y, playing }), showCount);
  window.studyGame = { start, guests: () => figures.size, stop, hero: hero.g.position, angle: () => hero.g.rotation.y, zoom: () => zoom.now, info: () => ({ calls: renderer.info.render.calls, triangles: renderer.info.render.triangles, ratio }) };
  study.classList.add('game-ready'); dispatchEvent(new Event('study-ready'));
}
boot();
