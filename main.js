import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { DRACOLoader } from "three/addons/loaders/DRACOLoader.js";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";

// ─────────────────────────────────────────────
// 3D 모델링 파일(GLB/GLTF) 경로 목록
// ─────────────────────────────────────────────
const MODEL_PATHS = ["assets/models/skull.glb"];

const ICON_SIZE = 1.0; // 모델 크기 (월드 단위)
const HOVER_SCALE = 1.35; // 마우스를 올렸을 때 커지는 배율

// 행성 궤도 설정: rx(가로 반지름), rz(깊이 반지름), 기울기, 속도, 모델 개수
const ORBITS = [
  { rx: 4.4, rz: 2.4, tiltX: -0.16, tiltZ: 0.08, speed: 0.28, count: 4, y: 0.1 },
  { rx: 5.4, rz: 3.2, tiltX: 0.14, tiltZ: -0.1, speed: -0.2, count: 5, y: -0.2 },
];

// 영상 뒤(layer 1)와 앞(layer 2)을 따로 그려서
// 모델이 영상 뒤로 돌아 들어가는 입체 궤도를 만든다.
const LAYER_BACK = 1;
const LAYER_FRONT = 2;

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(
  45,
  window.innerWidth / window.innerHeight,
  0.1,
  100
);

function makePass(canvasId) {
  const renderer = new THREE.WebGLRenderer({
    canvas: document.getElementById(canvasId),
    alpha: true,
    antialias: true,
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.setSize(window.innerWidth, window.innerHeight);
  const env = new THREE.PMREMGenerator(renderer).fromScene(
    new RoomEnvironment(),
    0.04
  ).texture;
  return { renderer, env };
}

const backPass = makePass("backCanvas");
const frontPass = makePass("frontCanvas");

const ambient = new THREE.AmbientLight(0xffffff, 0.6);
ambient.layers.enableAll();
scene.add(ambient);
const dirLight = new THREE.DirectionalLight(0xffffff, 1.2);
dirLight.position.set(4, 6, 8);
dirLight.layers.enableAll();
scene.add(dirLight);

// ─────────────────────────────────────────────
// 궤도
// ─────────────────────────────────────────────
const orbiters = [];

// 궤도선: 뒤쪽 절반과 앞쪽 절반을 나눠 각 레이어에 그린다
function makeOrbitHalfLine(orbit, fromA, toA, layer) {
  const points = [];
  for (let i = 0; i <= 64; i++) {
    const a = fromA + ((toA - fromA) * i) / 64;
    points.push(
      new THREE.Vector3(Math.cos(a) * orbit.rx, 0, Math.sin(a) * orbit.rz)
    );
  }
  const line = new THREE.Line(
    new THREE.BufferGeometry().setFromPoints(points),
    new THREE.LineBasicMaterial({
      color: 0xbbbbbb,
      transparent: true,
      opacity: 0.35,
    })
  );
  line.layers.set(layer);
  return line;
}

// GLB를 ICON_SIZE에 맞게 정규화
function normalizeModel(root) {
  const box = new THREE.Box3().setFromObject(root);
  const size = box.getSize(new THREE.Vector3());
  const center = box.getCenter(new THREE.Vector3());
  const maxDim = Math.max(size.x, size.y, size.z) || 1;
  const scale = ICON_SIZE / maxDim;
  root.scale.setScalar(scale);
  root.position.sub(center.multiplyScalar(scale));
  const wrapper = new THREE.Group();
  wrapper.add(root);
  return wrapper;
}

// 모델 로드 실패 시 대체 도형
function fallbackIcon(index) {
  const palette = [0xff8fb1, 0x8fd3ff, 0xffd98f, 0xb59fff, 0x9fffc8];
  return new THREE.Mesh(
    new THREE.IcosahedronGeometry(0.5, 0),
    new THREE.MeshStandardMaterial({
      color: palette[index % palette.length],
      roughness: 0.25,
      metalness: 0.1,
    })
  );
}

function setLayerDeep(object, layer) {
  object.traverse((node) => node.layers.set(layer));
}

async function init() {
  let sources = [];
  if (MODEL_PATHS.length > 0) {
    const dracoLoader = new DRACOLoader();
    dracoLoader.setDecoderPath(
      "https://cdn.jsdelivr.net/npm/three@0.160.0/examples/jsm/libs/draco/"
    );
    const loader = new GLTFLoader();
    loader.setDRACOLoader(dracoLoader);
    const results = await Promise.all(
      MODEL_PATHS.map((path) =>
        loader.loadAsync(path).catch((err) => {
          console.warn(`모델 로드 실패: ${path}`, err);
          return null;
        })
      )
    );
    sources = results.filter(Boolean).map((g) => g.scene);
  }

  let iconIndex = 0;
  for (const orbit of ORBITS) {
    // 궤도 전체를 기울여서 입체감 있게
    const group = new THREE.Group();
    group.rotation.x = orbit.tiltX;
    group.rotation.z = orbit.tiltZ;
    group.position.y = orbit.y;
    group.add(makeOrbitHalfLine(orbit, Math.PI, Math.PI * 2, LAYER_BACK));
    group.add(makeOrbitHalfLine(orbit, 0, Math.PI, LAYER_FRONT));
    scene.add(group);

    for (let i = 0; i < orbit.count; i++) {
      const mesh =
        sources.length > 0
          ? normalizeModel(sources[iconIndex % sources.length].clone(true))
          : fallbackIcon(iconIndex);
      group.add(mesh);
      const orbiter = {
        mesh,
        orbit,
        angle0: (i / orbit.count) * Math.PI * 2,
        spinSpeed: 0.5 + Math.random() * 0.5,
        // 인터랙션 상태
        scaleCur: 1,
        scaleTarget: 1,
        spinAccum: 0,
        spinBoost: 0,
      };
      mesh.userData.orbiter = orbiter;
      orbiters.push(orbiter);
      iconIndex++;
    }
  }
}

// 화면 크기에 맞춰 궤도 전체가 보이도록 카메라 거리 조절
function fitCamera() {
  const fovRad = THREE.MathUtils.degToRad(camera.fov / 2);
  const needHalfWidth = 6.6;
  const needHalfHeight = 4.0;
  const zForWidth = needHalfWidth / (Math.tan(fovRad) * camera.aspect);
  const zForHeight = needHalfHeight / Math.tan(fovRad);
  camera.position.z = Math.max(10, zForWidth, zForHeight);
}
fitCamera();

// ─────────────────────────────────────────────
// 마우스 인터랙션
// ─────────────────────────────────────────────
const pointer = new THREE.Vector2(0, 0);
const raycaster = new THREE.Raycaster();
raycaster.layers.enableAll();
let hoveredOrbiter = null;

// 마우스 아래에 있는 해골 찾기
function pickOrbiter() {
  raycaster.setFromCamera(pointer, camera);
  const roots = orbiters.map((o) => o.mesh);
  const hits = raycaster.intersectObjects(roots, true);
  if (hits.length === 0) return null;
  let node = hits[0].object;
  while (node && !node.userData.orbiter) node = node.parent;
  return node ? node.userData.orbiter : null;
}

window.addEventListener("pointermove", (e) => {
  pointer.x = (e.clientX / window.innerWidth) * 2 - 1;
  pointer.y = -((e.clientY / window.innerHeight) * 2 - 1);

  const hit = pickOrbiter();
  if (hit !== hoveredOrbiter) {
    if (hoveredOrbiter) hoveredOrbiter.scaleTarget = 1;
    hoveredOrbiter = hit;
    if (hoveredOrbiter) hoveredOrbiter.scaleTarget = HOVER_SCALE;
    document.body.style.cursor = hoveredOrbiter ? "pointer" : "";
  }
});

// 캐릭터 영상 인터랙션 상태
const videoEl = document.getElementById("charVideo");
let videoScale = 1;
let videoTiltX = 0;
let videoTiltY = 0;
let videoShake = 0;

window.addEventListener("pointerdown", (e) => {
  pointer.x = (e.clientX / window.innerWidth) * 2 - 1;
  pointer.y = -((e.clientY / window.innerHeight) * 2 - 1);

  // 1) 해골을 클릭했으면: 핑글 돌면서 튀는 반응
  const hit = pickOrbiter();
  if (hit) {
    hit.spinBoost = 12;
    hit.scaleCur = HOVER_SCALE + 0.35;
    return;
  }

  // 2) 캐릭터 영상을 클릭했으면: 꾹 눌렸다가 통통 돌아오는 반응
  const r = videoEl.getBoundingClientRect();
  if (
    e.clientX >= r.left &&
    e.clientX <= r.right &&
    e.clientY >= r.top &&
    e.clientY <= r.bottom
  ) {
    videoScale = 0.92;
    videoShake = 1;
  }
});

window.addEventListener("resize", () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  backPass.renderer.setSize(window.innerWidth, window.innerHeight);
  frontPass.renderer.setSize(window.innerWidth, window.innerHeight);
  fitCamera();
});

const clock = new THREE.Clock();
const worldPos = new THREE.Vector3();

function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(clock.getDelta(), 0.05);
  const t = clock.getElapsedTime();

  for (const o of orbiters) {
    const a = o.angle0 + t * o.orbit.speed;
    o.mesh.position.set(
      Math.cos(a) * o.orbit.rx,
      Math.sin(t * 0.8 + o.angle0) * 0.12,
      Math.sin(a) * o.orbit.rz
    );

    // 클릭 시 핑글 도는 가속 회전 (서서히 감쇠)
    o.spinAccum += o.spinBoost * dt;
    o.spinBoost *= Math.exp(-4 * dt);
    o.mesh.rotation.y = t * o.spinSpeed + o.spinAccum;

    // 호버/클릭 크기 변화 (부드럽게 따라감)
    o.scaleCur += (o.scaleTarget - o.scaleCur) * Math.min(1, dt * 8);
    o.mesh.scale.setScalar(o.scaleCur);

    // 영상보다 뒤에 있으면 뒤 캔버스, 앞에 있으면 앞 캔버스에 그린다
    o.mesh.getWorldPosition(worldPos);
    setLayerDeep(o.mesh, worldPos.z < 0 ? LAYER_BACK : LAYER_FRONT);
  }

  // 캐릭터 영상: 마우스 따라 살짝 기울고, 클릭하면 눌렸다 돌아온다
  videoTiltY += (pointer.x * 7 - videoTiltY) * Math.min(1, dt * 6);
  videoTiltX += (-pointer.y * 7 - videoTiltX) * Math.min(1, dt * 6);
  videoScale += (1 - videoScale) * Math.min(1, dt * 7);
  videoShake *= Math.exp(-5 * dt);
  const wobble = Math.sin(t * 30) * 2.4 * videoShake;
  videoEl.style.transform =
    `perspective(900px) rotateX(${videoTiltX.toFixed(2)}deg)` +
    ` rotateY(${videoTiltY.toFixed(2)}deg) rotate(${wobble.toFixed(2)}deg)` +
    ` scale(${videoScale.toFixed(3)})`;

  camera.position.x += (pointer.x * 0.5 - camera.position.x) * 0.05;
  camera.position.y += (pointer.y * 0.5 - camera.position.y) * 0.05;
  camera.lookAt(0, 0, 0);

  scene.environment = backPass.env;
  camera.layers.set(LAYER_BACK);
  backPass.renderer.render(scene, camera);

  scene.environment = frontPass.env;
  camera.layers.set(LAYER_FRONT);
  frontPass.renderer.render(scene, camera);
}

init();
animate();
