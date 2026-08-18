# 이슈 대응·성과 보고서 초안 생성기

OpenAI Web Search와 Gemini Google Search Grounding을 이용해 이슈 대응·성과 보고서 초안을 만드는 Next.js 앱입니다.

## 실행

```bash
pnpm install
pnpm dev
```

브라우저에서 `http://127.0.0.1:5173`을 엽니다.

## 주요 기능

- OpenAI Responses API `web_search`와 Gemini `google_search` 병렬 호출
- 정부·공공기관, 연구·학술, 뉴스, 기업, 국제기구 소스 선택
- 최근 7일·30일·1년·전체 기간 검색 지침 반영
- HWP, HWPX, DOCX, PDF, XLSX, XLS 양식 분석
- 분석된 양식의 제목·항목·문단 순서를 보고서 생성 프롬프트에 반영
- OpenAI·Gemini 결과 및 참고 출처 분리 표시

## API 키 보안

API 키는 웹 UI에서 입력하며 현재 브라우저 탭의 `sessionStorage`에만 저장됩니다. 서버 요청 본문으로만 전달되고 로그나 보고서 결과에 출력하지 않습니다. 실제 키는 커밋하지 말고, `.env.example`은 변수 이름 예시로만 사용하세요.

## 검증

```bash
pnpm build
```

Next.js Route Handler는 Node.js 런타임에서 실행됩니다.
