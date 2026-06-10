# takabdi

흰 배경 가운데에 캐릭터 영상이 재생되고, 주변에 3D 아이콘들이 떠다니는 원페이지 사이트.

## 구조

- `index.html` — 페이지 마크업 (가운데 영상 + 3D 캔버스)
- `style.css` — 흰 배경, 영상 프레임, 타이틀 스타일
- `main.js` — three.js로 3D 아이콘 로드/배치/애니메이션
- `assets/video/character.mp4` — 가운데에 재생되는 캐릭터 영상
- `assets/models/` — 3D 아이콘용 GLB/GLTF 파일을 넣는 곳

## 3D 모델 교체

1. GLB 파일을 `assets/models/`에 넣는다.
2. `main.js` 상단의 `MODEL_PATHS`에 경로를 추가한다.

모델이 없으면 기본 도형 아이콘이 표시됩니다.

## 로컬 실행

ES 모듈을 사용하므로 정적 서버로 실행해야 합니다:

```bash
npx serve .
# 또는
python3 -m http.server 8000
```

## 배포

정적 사이트이므로 Cloudflare Pages / GitHub Pages에 그대로 배포할 수 있습니다.
