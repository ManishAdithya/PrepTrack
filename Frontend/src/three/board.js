// The live 3D circuit board: chip towers wired to a centre chip that carries the PrepTrack bolt.
// One engine for sign-in, the dashboard, study materials and the ranks podium. It only draws while it is on screen,
// lowers its own resolution on slow devices, and draws a single still frame for reduced motion.
import {
  AdditiveBlending, BoxGeometry, CanvasTexture, Color, CylinderGeometry, DirectionalLight, DynamicDrawUsage, ExtrudeGeometry,
  Fog, Group, InstancedMesh, MathUtils, Matrix4, Mesh, MeshBasicMaterial, MeshStandardMaterial, NeutralToneMapping, PCFSoftShadowMap,
  PerspectiveCamera, PlaneGeometry, PMREMGenerator, PointLight, Quaternion, Raycaster, Scene, Shape, SRGBColorSpace, Vector2, Vector3, WebGLRenderer,
} from "three";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";

const BG = "#031713";
const FLOOR = 0.62;
const HOT = new Color("#ffa24a");
const DIM = new Color("#3a2010");
const YELLOW = new Color("#ffd60a");
// where towers stand, back to front, so tall ones never hide short ones
const SLOTS = [[-5.7, -1.4], [-1.5, -6.2], [3.9, -4.9], [-3.6, 5], [5.6, 1.2], [2.4, 5.9], [-7.4, -7.2], [8.6, -9.4], [-9.6, 3.6], [8.4, 6.6]];

const rng = (s) => () => (s = (s * 16807) % 2147483647) / 2147483647;
const clamp01 = (v) => Math.min(1, Math.max(0, v));
const easeOut = (t) => 1 - Math.pow(1 - t, 3);
const back = (t) => 1 + 2.2 * Math.pow(t - 1, 3) + 1.2 * Math.pow(t - 1, 2);

// The board itself, painted once: traces, vias and white part outlines
export function paintBoard(size, centre) {
  const make = () => Object.assign(document.createElement("canvas"), { width: size, height: size });
  const colour = make(), shine = make();
  const c = colour.getContext("2d"), m = shine.getContext("2d");
  const R = rng(41), g = size / 128, snap = (v) => Math.round(v / g) * g;
  c.fillStyle = "#075040"; c.fillRect(0, 0, size, size);
  m.fillStyle = "#00c800"; m.fillRect(0, 0, size, size); // green = roughness, blue = metalness
  for (const x of [c, m]) { x.lineCap = "round"; x.lineJoin = "round"; }
  for (let i = 0; i < 230; i++) {
    let x = snap(R() * size), y = snap(R() * size);
    const lanes = 1 + Math.floor(R() * 4), horiz = R() > 0.5, dir = R() > 0.5 ? 1 : -1, a = snap(size * (0.03 + R() * 0.12)), b = snap(size * (0.01 + R() * 0.04)), e = snap(size * (0.02 + R() * 0.1));
    const copper = R() > 0.8;
    for (let k = 0; k < lanes; k++) {
      const o = k * g, pts = horiz ? [[x, y + o], [x + a * dir, y + o], [x + (a + b) * dir, y + o + b], [x + (a + b + e) * dir, y + o + b]] : [[x + o, y], [x + o, y + a * dir], [x + o + b, y + (a + b) * dir], [x + o + b, y + (a + b + e) * dir]];
      for (const [t, col] of [[c, copper ? "#b9713a" : "#0f7a60"], [m, copper ? "#0050ff" : "#008c00"]]) {
        t.strokeStyle = col; t.lineWidth = g * 0.34; t.beginPath(); pts.forEach((p, n) => (n ? t.lineTo(...p) : t.moveTo(...p))); t.stroke();
        for (const p of [pts[0], pts[3]]) { t.fillStyle = t === c ? "#c98a4e" : "#0050ff"; t.beginPath(); t.arc(...p, g * 0.46, 0, 7); t.fill(); if (t === c) { t.fillStyle = "#03251d"; t.beginPath(); t.arc(...p, g * 0.2, 0, 7); t.fill(); } }
      }
    }
  }
  // silkscreen outlines and part numbers, kept away from the middle where the towers stand
  c.strokeStyle = c.fillStyle = "rgba(226,244,235,.5)"; c.lineWidth = g * 0.14; c.font = `600 ${g * 1.15}px Plex, sans-serif`;
  for (let i = 0; i < 46; i++) {
    const x = snap(R() * size), y = snap(R() * size);
    if (Math.hypot(x - size / 2, y - size / 2) < size * centre) continue;
    const w = g * (2 + Math.floor(R() * 5)), h = g * (2 + Math.floor(R() * 3));
    c.strokeRect(x, y, w, h); c.fillText(`${"RCUL"[i % 4]}${i + 10}`, x, y - g * 0.4);
  }
  const map = new CanvasTexture(colour), rough = new CanvasTexture(shine);
  map.colorSpace = SRGBColorSpace; map.anisotropy = rough.anisotropy = 8;
  return { map, rough };
}

export function glowTexture() {
  const c = Object.assign(document.createElement("canvas"), { width: 128, height: 128 }), x = c.getContext("2d"), g = x.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, "rgba(255,255,255,1)"); g.addColorStop(0.35, "rgba(255,255,255,.35)"); g.addColorStop(1, "rgba(255,255,255,0)");
  x.fillStyle = g; x.fillRect(0, 0, 128, 128);
  return new CanvasTexture(c);
}

// Laser-etched marking on the lid of a chip
function etch(code) {
  const c = Object.assign(document.createElement("canvas"), { width: 256, height: 256 }), x = c.getContext("2d");
  x.fillStyle = "rgba(214,236,226,.62)"; x.textAlign = "center"; x.textBaseline = "middle";
  x.font = `800 ${code.length > 3 ? 74 : 104}px Shoulders, sans-serif`; x.fillText(code, 128, 128);
  x.beginPath(); x.arc(38, 38, 11, 0, 7); x.fill();
  const t = new CanvasTexture(c); t.colorSpace = SRGBColorSpace; t.anisotropy = 8;
  return t;
}

function boltGeometry() {
  const s = new Shape();
  [[0.35, 2], [-1.15, -0.3], [-0.12, -0.3], [-0.38, -2], [1.15, 0.42], [0.1, 0.42]].forEach(([x, y], i) => (i ? s.lineTo(x, y) : s.moveTo(x, y)));
  s.closePath();
  const g = new ExtrudeGeometry(s, { depth: 0.42, bevelEnabled: true, bevelThickness: 0.1, bevelSize: 0.1, bevelSegments: 4 });
  g.center();
  return g;
}

// nodes: [{ id, code, floors, hot, x?, z?, w? }]
export function createBoard(canvas, { still = false, view = {}, centre = true, onFrame, onHover, onSelect } = {}) {
  const small = Math.min(window.innerWidth, window.innerHeight) < 640;
  const renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: "high-performance" });
  let dpr = Math.min(window.devicePixelRatio || 1, small ? 1.75 : 2);
  renderer.toneMapping = NeutralToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFSoftShadowMap;
  renderer.shadowMap.autoUpdate = false;

  const scene = new Scene();
  const pm = new PMREMGenerator(renderer), room = new RoomEnvironment();
  const env = pm.fromScene(room, 0.03);
  scene.environment = env.texture; scene.environmentIntensity = 0.32;
  pm.dispose(); room.dispose?.();
  scene.fog = new Fog(BG, 30, 60);
  const camera = new PerspectiveCamera(22, 1, 1, 160);

  const key = new DirectionalLight("#ffe9cf", 2.1);
  key.position.set(-10, 17, 5); key.castShadow = true;
  key.shadow.mapSize.setScalar(small ? 1024 : 2048);
  Object.assign(key.shadow.camera, { left: -16, right: 16, top: 16, bottom: -16, near: 1, far: 60 });
  key.shadow.radius = 5; key.shadow.normalBias = 0.04;
  const rim = new DirectionalLight("#4fffc4", 1.1); rim.position.set(9, 6, -12);
  scene.add(key, rim);

  const world = new Group(); scene.add(world);
  const trash = [];
  const keep = (x) => (trash.push(x), x);

  const paint = paintBoard(small ? 1024 : 2048, 0.17);
  keep(paint.map); keep(paint.rough);
  const board = new Mesh(keep(new PlaneGeometry(76, 76)), keep(new MeshStandardMaterial({ map: paint.map, roughnessMap: paint.rough, metalnessMap: paint.rough, roughness: 1, metalness: 1 })));
  board.rotation.x = -Math.PI / 2; board.receiveShadow = true; world.add(board);

  const chipMat = keep(new MeshStandardMaterial({ color: "#0b1210", roughness: 0.36, metalness: 0.25 }));
  const pinMat = keep(new MeshStandardMaterial({ color: "#dfe6e2", roughness: 0.28, metalness: 1 }));
  const ledMat = keep(new MeshBasicMaterial({ toneMapped: false }));
  const floorGeo = keep(new RoundedBoxGeometry(1, 0.5, 1, 3, 0.035));
  const ledGeo = keep(new BoxGeometry(1, 0.12, 1));
  const pinGeo = keep(new BoxGeometry(1, 0.1, 1));
  const flat = keep(new PlaneGeometry(1, 1)); flat.rotateX(-Math.PI / 2);
  const glow = keep(glowTexture());
  const pad = keep(new CylinderGeometry(0.2, 0.2, 0.05, 20));

  let bolt, boltLight, halo;
  if (centre) {
    bolt = new Mesh(keep(boltGeometry()), keep(new MeshStandardMaterial({ color: YELLOW, metalness: 0.75, roughness: 0.2, emissive: "#ffa800", emissiveIntensity: 0.42, envMapIntensity: 3 })));
    boltLight = new PointLight("#ffc23d", 0, 9, 1.6);
    halo = new Mesh(flat, keep(new MeshBasicMaterial({ map: glow, color: "#ffc23d", transparent: true, opacity: 0, blending: AdditiveBlending, depthWrite: false, fog: false })));
    halo.scale.setScalar(5.2);
    world.add(bolt, boltLight, halo);
  }

  // ----- everything that depends on the nodes -----
  let built = null; // { group, towers, disposables, ... }
  let hovered = null, chosen = null, born = 0, focusT = 0, focusFrom = null;
  const m4 = new Matrix4(), q = new Quaternion(), v = new Vector3(), sc = new Vector3(), col = new Color();
  const put = (mesh, i, x, y, z, a, b, c) => mesh.setMatrixAt(i, m4.compose(v.set(x, y, z), q, sc.set(a, b, c)));

  function clear() {
    if (!built) return;
    world.remove(built.group);
    built.group.traverse((o) => o.isInstancedMesh && o.dispose());
    built.disposables.forEach((d) => d.dispose());
    built = null;
  }

  function build(nodes) {
    clear();
    hovered = chosen = null; focusT = 0;
    const group = new Group(), disposables = [], own = (x) => (disposables.push(x), x);
    const auto = [...nodes].filter((n) => n.x === undefined).sort((a, b) => b.floors - a.floors).map((n) => n.id);
    const towers = nodes.map((n) => {
      const [x, z] = n.x === undefined ? SLOTS[auto.indexOf(n.id) % SLOTS.length] : [n.x, n.z];
      return { ...n, x, z, w: n.w || 1.95, floors: Math.max(1, n.floors), lift: 0, power: 0, order: 0 };
    });
    [...towers].sort((a, b) => Math.hypot(a.x, a.z) - Math.hypot(b.x, b.z)).forEach((t, i) => (t.order = i + 1));
    if (centre) towers.push({ id: "__centre", x: 0, z: 0, w: 3.4, floors: 2, lift: 0, power: 0, order: 0, core: true });

    const floors = towers.reduce((s, t) => s + t.floors, 0);
    const chips = new InstancedMesh(floorGeo, chipMat, floors), leds = new InstancedMesh(ledGeo, ledMat, floors), pins = new InstancedMesh(pinGeo, pinMat, towers.length * 28);
    chips.castShadow = chips.receiveShadow = true;
    for (const x of [chips, leds]) x.instanceMatrix.setUsage(DynamicDrawUsage);
    let p = 0, f = 0;
    for (const t of towers) {
      t.first = f; f += t.floors;
      t.top = 0.08 + t.floors * FLOOR;
      for (let k = -3; k <= 3; k++) for (const [sx, sz] of [[1, 0], [-1, 0], [0, 1], [0, -1]])
        put(pins, p++, t.x + (sx ? sx * (t.w / 2 + 0.12) : (k * t.w) / 7.6), 0.06, t.z + (sz ? sz * (t.w / 2 + 0.12) : (k * t.w) / 7.6), sx ? 0.34 : 0.13, 1, sz ? 0.34 : 0.13);
      // pool of light on the board, and the marking on the lid
      t.pool = new Mesh(flat, own(new MeshBasicMaterial({ map: glow, color: t.hot ? "#ff7a2e" : "#ff9a3c", transparent: true, opacity: 0, blending: AdditiveBlending, depthWrite: false })));
      t.pool.position.set(t.x, 0.03, t.z); t.pool.scale.setScalar(t.w * 3.1); group.add(t.pool);
      if (t.code) {
        t.lid = new Mesh(flat, own(new MeshBasicMaterial({ map: own(etch(t.code)), transparent: true, opacity: 0, depthWrite: false })));
        t.lid.scale.setScalar(t.w * 0.8); t.lid.rotation.y = Math.PI / 4; group.add(t.lid);
      }
      if (!t.core) {
        t.hit = new Mesh(keep.box || (keep.box = keep(new BoxGeometry(1, 1, 1))), keep.ghost || (keep.ghost = keep(new MeshBasicMaterial({ visible: false }))));
        t.hit.scale.set(t.w + 0.5, t.top + 0.4, t.w + 0.5); t.hit.position.set(t.x, t.top / 2, t.z); t.hit.userData.id = t.id; group.add(t.hit);
      }
      // the wire from the centre chip, with 45 degree corners like a real board
      if (centre && !t.core) {
        const wide = Math.abs(t.x) > Math.abs(t.z), s = Math.sign(wide ? t.x : t.z), e = t.w / 2 + 0.25;
        const [u, w] = wide ? [t.x, t.z] : [t.z, t.x], start = MathUtils.clamp(w * 0.3, -1.2, 1.2), bend = Math.abs(w - start);
        const mid = s * Math.max(2.1, Math.min(Math.abs(u) - e - bend, 1.9 + (Math.abs(u) - 1.9 - bend) / 2));
        const raw = [[s * 1.85, start], [mid, start], [mid + s * bend, w], [u - s * e, w]];
        t.path = raw.map(([a, b]) => (wide ? new Vector3(a, 0.05, b) : new Vector3(b, 0.05, a)));
        t.wire = own(new MeshBasicMaterial({ color: DIM, toneMapped: false }));
        t.lengths = [];
        for (let i = 1; i < 4; i++) {
          const a = t.path[i - 1], b = t.path[i], L = a.distanceTo(b), seg = new Mesh(keep.box || (keep.box = keep(new BoxGeometry(1, 1, 1))), t.wire);
          t.lengths.push(L); seg.scale.set(L + 0.1, 0.05, 0.12); seg.position.copy(a).add(b).multiplyScalar(0.5); seg.rotation.y = -Math.atan2(b.z - a.z, b.x - a.x); group.add(seg);
        }
        const end = new Mesh(pad, t.wire); end.position.copy(t.path[3]); group.add(end);
        t.total = t.lengths.reduce((a, b) => a + b, 0);
        t.sparks = [0, 1].map((k) => {
          const sp = new Mesh(flat, own(new MeshBasicMaterial({ map: glow, color: "#ffe2bd", transparent: true, opacity: 0, blending: AdditiveBlending, depthWrite: false, toneMapped: false })));
          sp.scale.setScalar(1.05); sp.userData.offset = k * 0.5 + t.order * 0.17; group.add(sp);
          return sp;
        });
      }
    }
    group.add(chips, leds, pins); world.add(group);
    built = { group, towers, disposables, chips, leds, settled: false };
    born = now;
    renderer.shadowMap.needsUpdate = true;
    pose(still ? 99 : 0);
    wake();
  }

  const along = (t, d, out) => {
    let left = d * t.total, i = 0;
    while (i < 2 && left > t.lengths[i]) left -= t.lengths[i++];
    return out.lerpVectors(t.path[i], t.path[i + 1], clamp01(left / t.lengths[i]));
  };

  // place every part for `age` seconds after the build
  function pose(age) {
    const { towers, chips, leds } = built;
    let moving = age < 2.6;
    for (const t of towers) {
      const start = 0.12 + t.order * 0.11, on = hovered === t.id || chosen === t.id;
      const lift = on ? 0.34 : 0;
      if (Math.abs(t.lift - lift) > 0.002) { t.lift += (lift - t.lift) * (still ? 1 : 0.18); moving = true; }
      t.power = clamp01((age - start - 0.25 - t.floors * 0.07) / 0.5);
      for (let i = 0; i < t.floors; i++) {
        const k = clamp01((age - start - i * 0.07) / 0.5), y = k <= 0 ? -3 : 0.33 + i * (FLOOR + t.lift * 0.35) + (1 - back(k)) * 5, w = t.w - i * 0.035;
        put(chips, t.first + i, t.x, y, t.z, w, k ? 1 : 0.001, w);
        const top = i === t.floors - 1;
        put(leds, t.first + i, t.x, y + 0.31, t.z, top ? 0.001 : w - 0.1, 1 + t.lift * 1.6, top ? 0.001 : w - 0.1);
        const flick = clamp01((age - start - 0.3 - i * 0.09) / 0.12), wave = still ? 0 : 0.12 * Math.sin(age * 2.2 - i * 0.8 + t.order);
        leds.setColorAt(t.first + i, col.copy(DIM).lerp(t.core ? YELLOW : HOT, flick).multiplyScalar(on ? 1.55 : 1.02 + wave));
      }
      const top = t.top + (t.floors - 1) * t.lift * 0.35;
      t.tip = top + 0.25;
      t.pool.material.opacity = t.power * (on ? 0.6 : 0.26);
      if (t.lid) { t.lid.position.set(t.x, top - 0.115 + 0.012, t.z); t.lid.material.opacity = t.power; }
      if (t.wire) {
        t.wire.color.copy(DIM).lerp(HOT, t.power).multiplyScalar(on ? 1.5 : 1);
        for (const s of t.sparks) {
          const d = (age * (on ? 0.62 : 0.3) + s.userData.offset) % 1;
          along(t, d, s.position); s.position.y = 0.13;
          s.material.opacity = still ? 0 : t.power * Math.sin(d * Math.PI);
        }
      }
    }
    chips.instanceMatrix.needsUpdate = leds.instanceMatrix.needsUpdate = leds.instanceColor.needsUpdate = true;
    if (moving || !built.settled) { renderer.shadowMap.needsUpdate = true; chips.computeBoundingSphere(); }
    built.settled = !moving;
    if (bolt) {
      const k = clamp01((age - 0.15) / 0.8);
      bolt.position.set(0, 3.55 + (still ? 0 : Math.sin(age * 1.3) * 0.16) + (1 - easeOut(k)) * 7, 0);
      bolt.rotation.y = Math.PI / 4 + (still ? 0 : Math.sin(age * 0.6) * 0.55 + (1 - easeOut(k)) * 9);
      bolt.scale.setScalar(0.86);
      boltLight.position.set(1.6, 4.2, 1.6); boltLight.intensity = 26 * k;
      halo.position.set(0, 1.33, 0); halo.material.opacity = 0.2 * k;
    }
  }

  // ----- camera -----
  const look = new Vector3(), dir = new Vector3(), pointer = new Vector2(), drift = new Vector2();
  let W = 1, H = 1, V = view;
  function aim() {
    const { radius = 9.5, shift = [0, 0], elevation = 34, turn = 45, target = [0, 0.8, 0] } = V;
    const half = MathUtils.degToRad(camera.fov / 2), fitH = radius / Math.tan(half), fitW = radius / (Math.tan(half) * camera.aspect);
    let dist = Math.max(fitH * 0.72, fitW);
    look.set(...target);
    if (chosen && focusFrom) {
      const k = easeOut(focusT);
      look.lerp(v.set(focusFrom.x, focusFrom.top * 0.5, focusFrom.z), k); dist = MathUtils.lerp(dist, 11, k);
    }
    const intro = still ? 0 : 1 - easeOut(clamp01((now - first) / 1.8));
    const a = MathUtils.degToRad(turn + drift.x * 7 + intro * 26), e = MathUtils.degToRad(elevation - drift.y * 4 + intro * 14);
    dir.set(Math.cos(e) * Math.sin(a), Math.sin(e), Math.cos(e) * Math.cos(a));
    camera.position.copy(look).addScaledVector(dir, dist);
    camera.lookAt(look);
    scene.fog.near = dist + 5; scene.fog.far = dist + 30;
    const s = 1 - (chosen ? easeOut(focusT) : 0);
    camera.setViewOffset(W, H, -shift[0] * W * s, -shift[1] * H * s, W, H);
  }

  const out = new Vector3();
  function render() {
    aim(); camera.updateMatrixWorld();
    renderer.render(scene, camera);
    if (onFrame && built) onFrame(built.towers.filter((t) => !t.core).map((t) => {
      out.set(t.x, t.tip, t.z).project(camera);
      return { id: t.id, x: (out.x * 0.5 + 0.5) * W, y: (-out.y * 0.5 + 0.5) * H, show: chosen ? 0 : t.power };
    }));
  }

  // ----- loop: runs only while visible -----
  let raf = 0, last = 0, now = 0, first = 0, visible = true, slow = 0, frames = 0, dead = false;
  function frame(ms) {
    raf = 0;
    const dt = last ? Math.min(0.05, (ms - last) / 1000) : 0.016;
    if (last && ms - last < 250) { slow += ms - last; frames++; }
    last = ms; now += dt;
    // too slow for this device: draw fewer pixels
    if (frames === 45 || slow > 1500) {
      const avg = slow / frames;
      slow = frames = 0;
      if (avg > 26 && dpr > 1) { dpr = Math.max(1, dpr * 0.7); size(); }
      // no real graphics chip: keep the finished picture and stop animating, so the page stays smooth
      else if (avg > 55 && !chosen && now - born > 2.6) { still = true; drift.set(0, 0); size(); return; }
    }
    drift.lerp(pointer, 0.05);
    if (chosen && focusT < 1) focusT = Math.min(1, focusT + dt / 0.75);
    if (built) pose(now - born);
    render();
    wake();
  }
  function wake() {
    if (dead) return;
    if (still) { if (built) { pose(99); render(); } return; }
    if (!raf && visible && !document.hidden) raf = requestAnimationFrame(frame);
  }
  function rest() { cancelAnimationFrame(raf); raf = 0; last = 0; }

  function size() {
    W = canvas.clientWidth || 1; H = canvas.clientHeight || 1;
    renderer.setPixelRatio(dpr); renderer.setSize(W, H, false);
    camera.aspect = W / H; camera.updateProjectionMatrix();
    if (still) wake(); else if (built) render();
  }
  const ro = new ResizeObserver(size); ro.observe(canvas);
  const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting; if (visible) wake(); else rest(); }); io.observe(canvas);
  const onVis = () => (document.hidden ? rest() : wake());
  document.addEventListener("visibilitychange", onVis);

  // ----- pointer -----
  const ray = new Raycaster(), mouse = new Vector2();
  const pick = (e) => {
    if (!built) return null;
    const r = canvas.getBoundingClientRect();
    mouse.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(mouse, camera);
    return ray.intersectObjects(built.towers.filter((t) => t.hit).map((t) => t.hit))[0]?.object.userData.id ?? null;
  };
  const onWinMove = (e) => e.pointerType === "mouse" && pointer.set((e.clientX / window.innerWidth) * 2 - 1, (e.clientY / window.innerHeight) * 2 - 1);
  const onMove = (e) => { if (onSelect && e.pointerType === "mouse") hover(pick(e)); };
  const onLeave = () => hover(null);
  const onClick = (e) => { const id = onSelect && pick(e); if (id) select(id); };
  window.addEventListener("pointermove", onWinMove, { passive: true });
  canvas.addEventListener("pointermove", onMove); canvas.addEventListener("pointerleave", onLeave); canvas.addEventListener("click", onClick);

  function hover(id) {
    if (id === hovered || chosen) return;
    hovered = id; canvas.style.cursor = id ? "pointer" : ""; onHover?.(id);
    if (still) wake();
  }
  let timer;
  // fly to a tower, then tell the page
  function select(id) {
    const t = built?.towers.find((x) => x.id === id);
    if (!t || chosen) return;
    if (still) return onSelect?.(id);
    hovered = null; chosen = id; focusFrom = t; focusT = 0;
    timer = setTimeout(() => onSelect?.(id), 620);
    wake();
  }

  size();
  return {
    build,
    hover,
    select,
    setView(next) { V = next; if (still) wake(); },
    dispose() {
      dead = true; rest(); clearTimeout(timer); ro.disconnect(); io.disconnect();
      document.removeEventListener("visibilitychange", onVis);
      window.removeEventListener("pointermove", onWinMove);
      canvas.removeEventListener("pointermove", onMove); canvas.removeEventListener("pointerleave", onLeave); canvas.removeEventListener("click", onClick);
      clear(); trash.forEach((x) => x.dispose()); env.dispose(); key.dispose(); boltLight?.dispose();
      renderer.dispose(); renderer.forceContextLoss();
    },
  };
}
