# 위험해(海) 프론트엔드

해변 안전 관리 서비스의 관제 웹과 안전요원 웹입니다. React, TypeScript, Vite를 사용합니다.

## 실행

```bash
npm ci
npm run dev
```

관제 화면은 `/`, 안전요원 화면은 `/field/`에서 엽니다. 개발 서버는 같은 주소의 `/demo/api/*` 요청을 기본적으로 `http://127.0.0.1:8001`의 FastAPI로 전달합니다. 다른 연동 서버를 사용할 때는 `RIPEYE_API_ORIGIN`을 Vite 실행 환경에 설정하세요.

- **관제**는 백엔드에서 발급한 관리자 토큰을 입력합니다.
- **안전요원**은 담당자 ID와 PIN으로 로그인합니다. PIN 로그인을 제공하기 전의 서버에서는 인증 방식을 **기존 담당자 토큰**으로 선택한 뒤 ID와 토큰을 입력합니다.

브라우저는 현재 페이지의 메모리에 인증 정보를 보관합니다. 새로고침하거나 로그아웃하면 다시 로그인합니다. 배포할 때는 프런트엔드와 같은 출처의 `/demo/api/*` 경로를 FastAPI로 전달하고 `/field/`를 비롯한 화면 경로에 SPA 진입 파일을 서빙하도록 구성합니다. 백엔드 실행 및 번들·보정 파일의 환경 변수는 [백엔드 저장소](https://github.com/leekanginjulmi/Wiheomhae-BE-AI)를 참고하세요.

백엔드에는 `/demo/api` 프록시가 없으므로 원격 배포에서는 프런트엔드 호스트(리버스 프록시·CDN 리라이트 등)가 같은 출처의 `/demo/api/*`를 FastAPI로 넘겨야 합니다. `RIPEYE_API_ORIGIN`은 Vite 개발 서버와 `npm run preview`에서만 적용됩니다.

스테이징 전용 장면 선택·재생 제어(`/admin/scene`, `/admin/playback`)는 공유 상태와 자동 요청 규칙을 바꾸므로 기본으로 숨겨져 있습니다. 스테이징 빌드에서만 `VITE_STAGING_CONTROLS=true`를 설정하세요.

저장소 루트에서 `npm run typecheck`, `npm run lint`, `npm run build`를 실행합니다. 빌드 결과는 루트의 `dist/`에 생기며 `npm run preview`로 확인할 수 있습니다.

## 구조

- `apps/web/index.html` → `apps/web/src/main.tsx` → `apps/web/src/App.tsx` 순서로 실서비스 화면이 시작됩니다.
- `apps/web/src/features/`에 기능별 화면과 로직을, `apps/web/src/components/`에 공통 UI를 둡니다.
- `apps/web/src/assets/`에 로고와 이미지 등 화면에서 가져다 쓰는 리소스를 둡니다.
- `apps/web/src/api/`는 운영 API 호출, 응답 타입, 상태 조회를 담당합니다.

## 협업

이슈를 만든 뒤 `1-chore-frontend-setup`처럼 이슈 번호로 시작하는 브랜치에서 작업하고, `develop`에 PR을 보냅니다. PR 본문에 별도 줄로 `Closes #이슈번호`를 적습니다.
