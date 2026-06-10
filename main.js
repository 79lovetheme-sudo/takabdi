import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { DRACOLoader } from "three/addons/loaders/DRACOLoader.js";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";

// ─────────────────────────────────────────────
// 3D 모델링 파일(GLB/GLTF) 경로 목록
// ─────────────────────────────────────────────
const MODEL_PATHS = ["assets/models/skull.glb"];

const ICON_SIZE = 1.0; // 모델 크기 (월드 단위)
const VIDEO_HEIGHT = 4.8; // 가운데 영상 높이 (월드 단위)

// 행성 궤도 설정: rx(가로 반지름), rz(깊이 반지름), 기울기, 속도, 모델 개수
const ORBITS = [
  { rx: 4.4, rz: 2.4, tiltX: -0.16, tiltZ: 0.08, speed: 0.28, count: 4, y: 0.1 },
  { rx: 5.4, rz: 3.2, tiltX: 0.14, tiltZ: -0.1, speed: -0.2, count: 5, y: -0.2 },
];

const canvas = document.getElementById("bg3d");
const renderer = new THREE.WebGLRenderer({
  canvas,
  alpha: true,
  antialias: true,
});
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);

const scene = new THREE.Scene();
scene.environment = new THREE.PMREMGenerator(renderer).fromScene(
  new RoomEnvironment(),
  0.04
).texture;

const camera = new THREE.PerspectiveCamera(
  45,
  window.innerWidth / window.innerHeight,
  0.1,
  100
);

scene.add(new THREE.AmbientLight(0xffffff, 0.6));
const dirLight = new THREE.DirectionalLight(0xffffff, 1.2);
dirLight.position.set(4, 6, 8);
scene.add(dirLight);

// ─────────────────────────────────────────────
// 가운데 영상: 비디오 텍스처 평면 (가장자리를 페이드 처리해 배경과 경계 없음)
// ─────────────────────────────────────────────
const video = document.getElementById("charVideo");
video.play().catch(() => {
  // 자동재생이 막히면 첫 터치/클릭에서 재생
  const resume = () => {
    video.play();
    window.removeEventListener("pointerdown", resume);
  };
  window.addEventListener("pointerdown", resume);
});

// 가장자리가 부드럽게 사라지는 알파맵 생성
function makeFeatherAlphaMap() {
  const size = 512;
  const inset = 48;
  const c = document.createElement("canvas");
  c.width = c.height = size;
  const ctx = c.getContext("2d");
  ctx.fillStyle = "#000";
  ctx.fillRect(0, 0, size, size);
  ctx.filter = "blur(28px)";
  ctx.fillStyle = "#fff";
  ctx.beginPath();
  if (ctx.roundRect) {
    ctx.roundRect(inset, inset, size - inset * 2, size - inset * 2, 48);
  } else {
    ctx.rect(inset, inset, size - inset * 2, size - inset * 2);
  }
  ctx.fill();
  const tex = new THREE.CanvasTexture(c);
  return tex;
}

const videoTexture = new THREE.VideoTexture(video);
videoTexture.colorSpace = THREE.SRGBColorSpace;

const videoPlane = new THREE.Mesh(
  new THREE.PlaneGeometry(1, 1),
  new THREE.MeshBasicMaterial({
    map: videoTexture,
    alphaMap: makeFeatherAlphaMap(),
    transparent: true,
    depthWrite: true,
    toneMapped: false,
  })
);
videoPlane.scale.set(VIDEO_HEIGHT, VIDEO_HEIGHT, 1);
scene.add(videoPlane);

function fitVideoPlane() {
  if (video.videoWidth && video.videoHeight) {
    const aspect = video.videoWidth / video.videoHeight;
    videoPlane.scale.set(VIDEO_HEIGHT * aspect, VIDEO_HEIGHT, 1);
  }
}
video.addEventListener("loadedmetadata", fitVideoPlane);
fitVideoPlane();

// ─────────────────────────────────────────────
// 궤도를 도는 3D 모델
// ─────────────────────────────────────────────
const orbiters = []; // { mesh, orbit, angle0, spinSpeed }
const orbitGroups = [];

// 궤도선 (희미한 타원 라인)
function makeOrbitLine(orbit) {
  const points = [];
  for (let i = 0; i <= 128; i++) {
    const a = (i / 128) * Math.PI * 2;
    points.push(
      new THREE.Vector3(Math.cos(a) * orbit.rx, 0, Math.sin(a) * orbit.rz)
    );
  }
  return new THREE.Line(
    new THREE.BufferGeometry().setFromPoints(points),
    new THREE.LineBasicMaterial({
      color: 0xbbbbbb,
      transparent: true,
      opacity: 0.35,
    })
  );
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
    group.add(makeOrbitLine(orbit));
    scene.add(group);
    orbitGroups.push(group);

    for (let i = 0; i < orbit.count; i++) {
      const mesh =
        sources.length > 0
          ? normalizeModel(sources[iconIndex % sources.length].clone(true))
          : fallbackIcon(iconIndex);
      group.add(mesh);
      orbiters.push({
        mesh,
        orbit,
        angle0: (i / orbit.count) * Math.PI * 2,
        spinSpeed: 0.5 + Math.random() * 0.5,
      });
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

// 마우스 패럴랙스
const pointer = new THREE.Vector2(0, 0);
window.addEventListener("pointermove", (e) => {
  pointer.x = (e.clientX / window.innerWidth) * 2 - 1;
  pointer.y = -((e.clientY / window.innerHeight) * 2 - 1);
});

window.addEventListener("resize", () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
  fitCamera();
});

const clock = new THREE.Clock();
function animate() {
  requestAnimationFrame(animate);
  const t = clock.getElapsedTime();

  for (const o of orbiters) {
    const a = o.angle0 + t * o.orbit.speed;
    o.mesh.position.set(
      Math.cos(a) * o.orbit.rx,
      Math.sin(t * 0.8 + o.angle0) * 0.12,
      Math.sin(a) * o.orbit.rz
    );
    o.mesh.rotation.y = t * o.spinSpeed;
  }

  camera.position.x += (pointer.x * 0.5 - camera.position.x) * 0.05;
  camera.position.y += (pointer.y * 0.5 - camera.position.y) * 0.05;
  camera.lookAt(0, 0, 0);

  renderer.render(scene, camera);
}

init();
animate();
