# 위험해(海) 프론트엔드

해변 안전 관리 서비스의 모바일 웹입니다. React, TypeScript, Vite를 사용합니다.

## 실행

```bash
npm ci
npm run dev
```

검증: `npm run typecheck`, `npm run lint`, `npm run build`

## 구조

- `src/features/`: 기능별 화면과 로직
- `src/components/`: 공통 UI
- `src/assets/`: 이미지 등 정적 리소스
- `src/App.tsx`: 앱 진입 화면

## 협업

이슈를 만든 뒤 `1-chore-frontend-setup`처럼 이슈 번호로 시작하는 브랜치에서 작업하고, `develop`에 PR을 보냅니다. PR 본문에 별도 줄로 `Closes #이슈번호`를 적습니다.
