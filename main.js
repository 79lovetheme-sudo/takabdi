import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { DRACOLoader } from "three/addons/loaders/DRACOLoader.js";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";

// ─────────────────────────────────────────────
// 여기에 3D 모델링 파일(GLB/GLTF) 경로를 추가하세요.
// 예: "assets/models/star.glb", "assets/models/heart.glb"
// 비어 있으면 기본 도형 아이콘이 대신 표시됩니다.
// ─────────────────────────────────────────────
const MODEL_PATHS = ["assets/models/skull.glb"];

const ICON_SIZE = 1.1; // 아이콘 기본 크기 (월드 단위)

// 화면 가운데(영상 영역)를 피해서 배치할 슬롯 (half-extent 기준 비율 좌표)
const SLOTS = [
  { x: -0.75, y: 0.55 },
  { x: -0.82, y: 0.0 },
  { x: -0.72, y: -0.55 },
  { x: 0.75, y: 0.55 },
  { x: 0.82, y: 0.0 },
  { x: 0.72, y: -0.55 },
  { x: -0.35, y: 0.8 },
  { x: 0.35, y: 0.8 },
  { x: -0.35, y: -0.8 },
  { x: 0.35, y: -0.8 },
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
camera.position.z = 10;

scene.add(new THREE.AmbientLight(0xffffff, 0.6));
const dirLight = new THREE.DirectionalLight(0xffffff, 1.2);
dirLight.position.set(4, 6, 8);
scene.add(dirLight);

// z=0 평면에서 화면에 보이는 영역의 절반 크기
function visibleHalfExtents() {
  const halfH = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * camera.position.z;
  return { x: halfH * camera.aspect, y: halfH };
}

const icons = [];

function placeIcon(object, slot, index) {
  const group = new THREE.Group();
  group.add(object);
  scene.add(group);
  icons.push({
    group,
    slot,
    bobSpeed: 0.6 + Math.random() * 0.6,
    bobPhase: Math.random() * Math.PI * 2,
    spinSpeed: 0.25 + Math.random() * 0.4,
    spinAxis: index % 2 === 0 ? "y" : "x",
  });
  layoutIcons();
}

function layoutIcons() {
  const half = visibleHalfExtents();
  for (const icon of icons) {
    icon.group.position.x = icon.slot.x * half.x;
    icon.group.position.y = icon.slot.y * half.y;
  }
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

// 모델이 없을 때 보여줄 기본 도형 아이콘
function fallbackIcon(index) {
  const palette = [0xff8fb1, 0x8fd3ff, 0xffd98f, 0xb59fff, 0x9fffc8, 0xff9f7a];
  const geometries = [
    new THREE.TorusGeometry(0.45, 0.18, 24, 64),
    new THREE.IcosahedronGeometry(0.55, 0),
    new THREE.TorusKnotGeometry(0.35, 0.12, 100, 16),
    new THREE.OctahedronGeometry(0.55, 0),
    new THREE.CapsuleGeometry(0.3, 0.5, 8, 24),
    new THREE.ConeGeometry(0.45, 0.8, 32),
  ];
  const material = new THREE.MeshStandardMaterial({
    color: palette[index % palette.length],
    roughness: 0.25,
    metalness: 0.1,
  });
  return new THREE.Mesh(geometries[index % geometries.length], material);
}

async function init() {
  if (MODEL_PATHS.length > 0) {
    const dracoLoader = new DRACOLoader();
    dracoLoader.setDecoderPath(
      "https://cdn.jsdelivr.net/npm/three@0.160.0/examples/jsm/libs/draco/"
    );
    const loader = new GLTFLoader();
    loader.setDRACOLoader(dracoLoader);

    const models = await Promise.all(
      MODEL_PATHS.map((path) =>
        loader.loadAsync(path).catch((err) => {
          console.warn(`모델 로드 실패: ${path}`, err);
          return null;
        })
      )
    );
    const loaded = models.filter(Boolean);

    SLOTS.forEach((slot, i) => {
      if (loaded.length > 0) {
        const source = loaded[i % loaded.length].scene;
        placeIcon(normalizeModel(source.clone(true)), slot, i);
      } else {
        placeIcon(fallbackIcon(i), slot, i);
      }
    });
  } else {
    SLOTS.forEach((slot, i) => placeIcon(fallbackIcon(i), slot, i));
  }
}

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
  layoutIcons();
});

const clock = new THREE.Clock();
function animate() {
  requestAnimationFrame(animate);
  const t = clock.getElapsedTime();
  const half = visibleHalfExtents();

  for (const icon of icons) {
    icon.group.position.y =
      icon.slot.y * half.y + Math.sin(t * icon.bobSpeed + icon.bobPhase) * 0.18;
    icon.group.rotation[icon.spinAxis] = t * icon.spinSpeed;
    icon.group.rotation.z = Math.sin(t * 0.4 + icon.bobPhase) * 0.08;
  }

  camera.position.x += (pointer.x * 0.5 - camera.position.x) * 0.05;
  camera.position.y += (pointer.y * 0.5 - camera.position.y) * 0.05;
  camera.lookAt(0, 0, 0);

  renderer.render(scene, camera);
}

init();
animate();
