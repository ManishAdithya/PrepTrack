// PrepTrack Intelligence in 3D: question papers drop through a lens, come out as light, and sink into the processor.
// Same rules as board.js: draws only while on screen, lowers its resolution on slow devices, one still frame for reduced motion.
import {
  AdditiveBlending, BoxGeometry, CanvasTexture, Color, CylinderGeometry, DirectionalLight, DoubleSide, Fog, Group, InstancedMesh, MathUtils, Matrix4, Mesh,
  MeshBasicMaterial, MeshStandardMaterial, NeutralToneMapping, PCFSoftShadowMap, PerspectiveCamera, Plane, PlaneGeometry, PMREMGenerator, PointLight,
  Quaternion, Scene, SRGBColorSpace, TorusGeometry, Vector2, Vector3, WebGLRenderer,
} from "three";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { glowTexture, paintBoard } from "./board.js";

const YELLOW = new Color("#ffd60a");
const DIM = new Color("#332a04");
const LID = 1.62; // top of the processor
const RING = 4.7; // height of the lens
const GAP = 3.5; // distance between two papers
const PAPERS = 4;
const clamp01 = (v) => Math.min(1, Math.max(0, v));
const easeOut = (t) => 1 - Math.pow(1 - t, 3);

// A question paper, drawn twice with the same layout: as print, and as what the lens reads off it
function paper(light) {
  const c = Object.assign(document.createElement("canvas"), { width: 384, height: 512 }), x = c.getContext("2d");
  if (!light) { x.fillStyle = "#f4f1e6"; x.fillRect(0, 0, 384, 512); }
  const ink = light ? "#ffd60a" : "#4a4f4c", strong = light ? "#fff3b0" : "#16201c";
  if (light) { x.strokeStyle = "rgba(255,214,10,.75)"; x.lineWidth = 5; x.strokeRect(3, 3, 378, 506); x.fillStyle = "rgba(255,214,10,.1)"; x.fillRect(0, 0, 384, 512); }
  x.fillStyle = strong; x.textAlign = "center"; x.font = "800 42px Shoulders, sans-serif"; x.fillText("QUESTION PAPER", 192, 66);
  x.fillRect(36, 88, 312, 4);
  [[0.92, 0.6], [0.8, 0.95, 0.4], [0.9, 0.52], [0.7, 0.86, 0.6]].reduce((y, lines, q) => {
    // the lens picks out some questions
    if (light && q % 2 === 1) { x.fillStyle = "rgba(255,214,10,.34)"; x.fillRect(28, y - 16, 328, lines.length * 26 + 14); }
    x.fillStyle = strong; x.font = "800 26px Shoulders, sans-serif"; x.textAlign = "left"; x.fillText(`${q + 1}.`, 38, y + 12);
    x.fillStyle = ink; lines.forEach((w, i) => x.fillRect(74, y + i * 26, 268 * w, 9));
    return y + lines.length * 26 + 26;
  }, 128);
  const t = new CanvasTexture(c); t.colorSpace = SRGBColorSpace; t.anisotropy = 8;
  return t;
}

// soft light falling from the lens to the lid
function beamTexture() {
  const c = Object.assign(document.createElement("canvas"), { width: 4, height: 128 }), x = c.getContext("2d"), g = x.createLinearGradient(0, 0, 0, 128);
  g.addColorStop(0, "rgba(255,255,255,.8)"); g.addColorStop(1, "rgba(255,255,255,.1)");
  x.fillStyle = g; x.fillRect(0, 0, 4, 128);
  return new CanvasTexture(c);
}

// mode: "teaser" (reading papers) | "launching" (charging, light racing round) | "live" (fully lit)
export function createProcessor(canvas, { still = false, mode = "teaser", view = {} } = {}) {
  const small = Math.min(window.innerWidth, window.innerHeight) < 640;
  const renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: "high-performance" });
  let dpr = Math.min(window.devicePixelRatio || 1, small ? 1.75 : 2);
  renderer.toneMapping = NeutralToneMapping; renderer.localClippingEnabled = true;
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = PCFSoftShadowMap; renderer.shadowMap.autoUpdate = false;

  const scene = new Scene(), pm = new PMREMGenerator(renderer), room = new RoomEnvironment(), env = pm.fromScene(room, 0.03);
  scene.environment = env.texture; scene.environmentIntensity = 0.34; pm.dispose(); room.dispose?.();
  scene.fog = new Fog("#031713", 30, 60);
  const camera = new PerspectiveCamera(22, 1, 1, 160);
  const key = new DirectionalLight("#fff0d4", 1.9);
  key.position.set(-8, 16, 7); key.castShadow = true; key.shadow.mapSize.setScalar(1024); key.shadow.radius = 5; key.shadow.normalBias = 0.04;
  Object.assign(key.shadow.camera, { left: -10, right: 10, top: 10, bottom: -10, near: 1, far: 50 });
  const rim = new DirectionalLight("#4fffc4", 1.3); rim.position.set(9, 6, -12);
  const lamp = new PointLight("#ffd23d", 0, 14, 1.5); lamp.position.set(0, 3.4, 0);
  scene.add(key, rim, lamp);

  const trash = [], keep = (x) => (trash.push(x), x);
  const basic = (o) => keep(new MeshBasicMaterial({ transparent: true, depthWrite: false, toneMapped: false, ...o }));
  const add = (geo, mat, parent = scene) => { const m = new Mesh(geo, mat); parent.add(m); return m; };

  const paint = paintBoard(small ? 1024 : 2048, 0.12); keep(paint.map); keep(paint.rough);
  const board = add(keep(new PlaneGeometry(76, 76)), keep(new MeshStandardMaterial({ map: paint.map, roughnessMap: paint.rough, metalnessMap: paint.rough, roughness: 1, metalness: 1, color: "#9fb8ae" })));
  board.rotation.x = -Math.PI / 2; board.receiveShadow = true;

  // ----- processor: two slabs with a line of light between them, and pins all round -----
  const chipMat = keep(new MeshStandardMaterial({ color: "#0b1210", roughness: 0.34, metalness: 0.3 })), box = keep(new BoxGeometry(1, 1, 1));
  const slab = (w, h, y) => { const m = add(keep(new RoundedBoxGeometry(w, h, w, 4, 0.07)), chipMat); m.position.y = y; m.castShadow = m.receiveShadow = true; return m; };
  slab(6, 0.7, 0.47); slab(5.7, 0.62, 1.31).material = keep(new MeshStandardMaterial({ color: "#0b1210", roughness: 0.62, metalness: 0.2 }));
  const SEG = 14, seam = new InstancedMesh(box, keep(new MeshBasicMaterial({ toneMapped: false })), SEG * 4);
  const pins = new InstancedMesh(box, keep(new MeshStandardMaterial({ color: "#dfe6e2", roughness: 0.28, metalness: 1 })), 52);
  const m4 = new Matrix4(), q = new Quaternion(), v = new Vector3(), s = new Vector3(), col = new Color();
  const put = (mesh, i, x, y, z, a, b, c) => mesh.setMatrixAt(i, m4.compose(v.set(x, y, z), q, s.set(a, b, c)));
  const side = (e, k, r) => [[k, r], [r, -k], [-k, -r], [-r, k]][e]; // walks round the chip in order
  for (let e = 0, n = 0; e < 4; e++) {
    const flat = e % 2 === 0;
    for (let i = 0; i < SEG; i++) { const [x, z] = side(e, ((i + 0.5) / SEG - 0.5) * 5.6, 2.79); put(seam, n++, x, 0.91, z, flat ? 0.34 : 0.08, 0.13, flat ? 0.08 : 0.34); }
  }
  for (let e = 0, n = 0; e < 4; e++) for (let i = -6; i <= 6; i++) { const [x, z] = side(e, i * 0.43, 3.15); put(pins, n++, x, 0.07, z, e % 2 ? 0.42 : 0.17, 0.11, e % 2 ? 0.17 : 0.42); }
  scene.add(seam, pins);

  const glow = keep(glowTexture()), flat = keep(new PlaneGeometry(1, 1)); flat.rotateX(-Math.PI / 2);
  const disc = (y, w, opacity) => { const m = add(flat, basic({ map: glow, color: "#ffc91f", opacity, blending: AdditiveBlending })); m.position.y = y; m.scale.setScalar(w); return m; };
  const pool = disc(0.03, 15, 0), splash = disc(LID + 0.02, 5.4, 0), core = disc(RING, 3.6, 0);

  // ----- six wires out of the processor -----
  const wireMat = keep(new MeshBasicMaterial({ toneMapped: false }));
  const wires = [[1, 0, -1.4], [1, 0, 1.4], [-1, 0, -1.4], [-1, 0, 1.4], [0, 1, 0], [0, -1, 0]].map(([dx, dz, off], n) => {
    const bend = off * 1.5, at = (d, o) => (dx ? new Vector3(dx * d, 0.05, o) : new Vector3(o, 0.05, dz * d));
    const path = [at(3.3, off), at(4.6, off), at(4.6 + Math.abs(bend), off + bend), at(15, off + bend)], lengths = [];
    for (let i = 1; i < 4; i++) {
      const a = path[i - 1], b = path[i], L = a.distanceTo(b); lengths.push(L);
      if (L < 0.01) continue;
      const m = add(box, wireMat); m.scale.set(L + 0.1, 0.05, 0.13); m.position.copy(a).add(b).multiplyScalar(0.5); m.rotation.y = -Math.atan2(b.z - a.z, b.x - a.x);
    }
    const spark = add(flat, basic({ map: glow, color: "#fff0a8", blending: AdditiveBlending })); spark.scale.setScalar(1.5);
    return { path, lengths, total: lengths.reduce((a, b) => a + b, 0), spark, offset: n * 0.17 };
  });

  // ----- the lens -----
  const lens = new Group(); lens.position.y = RING; scene.add(lens);
  const gold = keep(new MeshStandardMaterial({ color: YELLOW, metalness: 0.85, roughness: 0.22, emissive: "#ffb000", emissiveIntensity: 0.35, envMapIntensity: 3 }));
  const ring = add(keep(new TorusGeometry(1.75, 0.13, 20, 90)), gold, lens); ring.rotation.x = Math.PI / 2; ring.castShadow = true;
  const ticks = new Group(); lens.add(ticks);
  for (let i = 0; i < 36; i++) { const t = add(box, i % 9 ? chipMat : gold, ticks), a = (i / 36) * Math.PI * 2, w = i % 9 ? 0.16 : 0.42; t.scale.set(w, 0.07, 0.07); t.position.set(Math.cos(a) * 2.18, 0, Math.sin(a) * 2.18); t.rotation.y = -a; }
  const beam = add(keep(new CylinderGeometry(1.7, 2.2, RING - LID, 48, 1, true)), basic({ map: keep(beamTexture()), color: "#ffc91f", opacity: 0, side: DoubleSide, blending: AdditiveBlending }));
  beam.position.y = (RING + LID) / 2;

  // ----- papers: print above the lens, light below it, gone at the lid -----
  const above = new Plane(new Vector3(0, 1, 0), -RING), below = new Plane(new Vector3(0, -1, 0), RING), lid = new Plane(new Vector3(0, 1, 0), -LID);
  const sheet = keep(new PlaneGeometry(1.95, 2.6));
  const print = keep(new MeshStandardMaterial({ map: keep(paper(false)), roughness: 0.85, side: DoubleSide, clippingPlanes: [above], emissive: "#ffffff", emissiveMap: trash.at(-1), emissiveIntensity: 0.5 }));
  const read = basic({ map: keep(paper(true)), side: DoubleSide, clippingPlanes: [below, lid] });
  const sheets = Array.from({ length: PAPERS }, () => { const g = new Group(); add(sheet, print, g); add(sheet, read, g); scene.add(g); return g; });

  function pose(age) {
    const on = still ? 1 : clamp01((age - 0.3) / 1.1), live = mode === "live", racing = mode === "launching";
    // papers fall at a steady pace; each swings in from the side before it lines up with the lens
    const t = still ? 0.42 * GAP : age * 0.95;
    let hit = 0;
    sheets.forEach((g, i) => {
      const y = LID - 1.3 + ((((i * GAP - t) % (GAP * PAPERS)) + GAP * PAPERS) % (GAP * PAPERS)), high = clamp01((y - RING - 1.1) / 7), out = high * high;
      g.position.set(out * 5.5, y, -out * 5.5 + out * 1.5);
      g.rotation.set(-out * 1.1, Math.PI / 4 + out * 1.6 + (still ? 0 : Math.sin(age * 0.8 + i) * 0.1), out * 0.7);
      g.visible = on > 0.4;
      hit = Math.max(hit, y < LID + 1.3 ? Math.sin(clamp01((LID + 1.3 - y) / 2.6) * Math.PI) : 0);
    });
    for (let i = 0; i < SEG * 4; i++) {
      const lap = (i / (SEG * 4) - age * (racing ? 0.55 : 0.16) + 100) % 1; // light running round the chip
      const lit = still || live ? 1 : 0.3 + 0.7 * Math.pow(lap, racing ? 5 : 2) + hit * 0.5;
      seam.setColorAt(i, col.copy(DIM).lerp(YELLOW, on * Math.min(1, lit)).multiplyScalar(1 + hit * 0.35));
    }
    seam.instanceColor.needsUpdate = true;
    pool.material.opacity = on * (0.2 + hit * 0.14 + (live ? 0.14 : 0));
    splash.material.opacity = on * (0.3 + hit * 0.5); core.material.opacity = on * 0.34;
    beam.material.opacity = on * (0.17 + (live ? 0.07 : 0)); lamp.intensity = on * (9 + hit * 16);
    wireMat.color.copy(DIM).lerp(YELLOW, on * 0.8);
    for (const w of wires) {
      const d = (age * 0.34 + w.offset) % 1; let left = d * w.total, i = 0;
      while (i < 2 && left > w.lengths[i]) left -= w.lengths[i++];
      w.spark.position.lerpVectors(w.path[i], w.path[i + 1], w.lengths[i] ? clamp01(left / w.lengths[i]) : 0); w.spark.position.y = 0.14;
      w.spark.material.opacity = still ? 0 : on * Math.sin(d * Math.PI);
    }
    lens.position.y = RING + (still ? 0 : (1 - easeOut(clamp01(age / 1.2))) * 5);
    ticks.rotation.y = still ? 0.2 : age * (racing ? 1.4 : 0.35);
  }

  // ----- camera, loop, clean-up -----
  const look = new Vector3(), dir = new Vector3(), pointer = new Vector2(), drift = new Vector2();
  let W = 1, H = 1, V = view, raf = 0, last = 0, now = 0, visible = true, slow = 0, frames = 0, dead = false;
  function render() {
    const { radius = 5.4, shift = [0, 0] } = V, half = Math.tan(MathUtils.degToRad(camera.fov / 2));
    const dist = Math.max(radius / half, (radius * 0.82) / (half * camera.aspect)), intro = still ? 0 : 1 - easeOut(clamp01(now / 1.8));
    const a = MathUtils.degToRad(45 + drift.x * 9 + intro * 30), e = MathUtils.degToRad(24 - drift.y * 4 + intro * 14);
    look.set(0, 3.5, 0); dir.set(Math.cos(e) * Math.sin(a), Math.sin(e), Math.cos(e) * Math.cos(a));
    camera.position.copy(look).addScaledVector(dir, dist); camera.lookAt(look);
    scene.fog.near = dist + 5; scene.fog.far = dist + 26;
    camera.setViewOffset(W, H, -shift[0] * W, -shift[1] * H, W, H);
    renderer.render(scene, camera);
  }
  function draw() { pose(still ? 99 : now); if (still || now < 1.6) renderer.shadowMap.needsUpdate = true; render(); }
  function frame(ms) {
    raf = 0;
    if (last && ms - last < 250) { slow += ms - last; frames++; }
    now += last ? Math.min(0.05, (ms - last) / 1000) : 0.016; last = ms;
    if (frames === 45 || slow > 1500) {
      const avg = slow / frames;
      slow = frames = 0;
      if (avg > 26 && dpr > 1) { dpr = Math.max(1, dpr * 0.7); size(); }
      else if (avg > 55 && now > 2.6) { still = true; size(); return; } // no real graphics chip: keep one still picture
    }
    drift.lerp(pointer, 0.05); draw(); wake();
  }
  function wake() { if (!dead && !still && !raf && visible && !document.hidden) raf = requestAnimationFrame(frame); }
  function rest() { cancelAnimationFrame(raf); raf = 0; last = 0; }
  function size() {
    W = canvas.clientWidth || 1; H = canvas.clientHeight || 1;
    renderer.setPixelRatio(dpr); renderer.setSize(W, H, false); camera.aspect = W / H; camera.updateProjectionMatrix(); draw();
  }
  const ro = new ResizeObserver(size); ro.observe(canvas);
  const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting; if (visible) wake(); else rest(); }); io.observe(canvas);
  const onVis = () => (document.hidden ? rest() : wake());
  const onMove = (e) => e.pointerType === "mouse" && pointer.set((e.clientX / window.innerWidth) * 2 - 1, (e.clientY / window.innerHeight) * 2 - 1);
  document.addEventListener("visibilitychange", onVis); window.addEventListener("pointermove", onMove, { passive: true });
  size(); wake();
  return {
    setView(next) { V = next; if (still) draw(); },
    dispose() {
      dead = true; rest(); ro.disconnect(); io.disconnect();
      document.removeEventListener("visibilitychange", onVis); window.removeEventListener("pointermove", onMove);
      seam.dispose(); pins.dispose(); trash.forEach((x) => x.dispose()); env.dispose(); key.dispose(); lamp.dispose();
      renderer.dispose(); renderer.forceContextLoss();
    },
  };
}
