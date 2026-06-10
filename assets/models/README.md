# 3D 모델 폴더

여기에 3D 아이콘으로 쓸 GLB/GLTF 파일을 넣어주세요.

파일을 넣은 뒤 `main.js` 상단의 `MODEL_PATHS` 배열에 경로를 추가하면 됩니다:

```js
const MODEL_PATHS = [
  "assets/models/star.glb",
  "assets/models/heart.glb",
];
```

모델이 없으면 기본 도형 아이콘이 대신 표시됩니다.
