# Vercel로 내 도메인에 배포하기 (처음 하는 사람용)

**배포할 것: 압축을 푼 폴더 전체 (`package.json`이 있는 그 폴더)** 를 GitHub에 올리면 돼요.
그 안의 `demo`, `test` 폴더는 배포에 영향이 없으니 그냥 두거나 지워도 돼요. `node_modules`와 `.next`는 없어도 돼요(Vercel이 알아서 만들어요).

## 0. 준비물 (모두 무료로 시작 가능)
GitHub 계정 · Vercel 계정 · Supabase 계정 · (원하는 도메인)

## 1. Supabase — 응답을 저장할 곳
1. supabase.com → New project 만들기 (비밀번호는 아무거나, 지역은 Seoul 추천)
2. 왼쪽 **SQL Editor** → New query → 폴더의 `supabase/schema.sql` 내용을 붙여넣고 **Run**
3. 왼쪽 **Project Settings → API** 에서 두 가지를 메모
   - `Project URL`  → 나중에 `SUPABASE_URL`
   - `service_role` 키 → 나중에 `SUPABASE_SERVICE_ROLE_KEY` (**절대 남에게 보여주지 마세요**)

## 2. GitHub — 코드를 올릴 곳
1. github.com → New repository (이름 자유, Private 추천)
2. **uploading an existing file** 을 눌러, 압축 푼 폴더 안의 파일·폴더들을 전부 끌어다 놓기 → Commit
   (`package.json`이 저장소 맨 앞에 보여야 해요. 폴더 하나로 감싸서 올리면 안 돼요)

## 3. Vercel — 사이트로 띄우기
1. vercel.com → **Add New → Project** → 방금 만든 저장소 Import
2. **Environment Variables** 에 아래를 입력
   | 이름 | 값 |
   |---|---|
   | `ADMIN_PASSWORD` | 내가 정할 관리자 비밀번호 (길게!) |
   | `SUPABASE_URL` | 1번에서 메모한 Project URL |
   | `SUPABASE_SERVICE_ROLE_KEY` | 1번에서 메모한 service_role 키 |
   | `GEMINI_API_KEY` | (선택) 말로 만들기를 쓰고 싶을 때. aistudio.google.com 에서 API 키 발급 |
3. **Deploy** → 끝나면 `https://○○○.vercel.app` 주소가 생겨요. `/admin` 으로 들어가 비밀번호로 로그인.

## 4. 내 도메인 연결
1. Vercel 프로젝트 → **Settings → Domains** → 가진 도메인 입력 → Add
2. Vercel이 알려주는 DNS 값(A 레코드 또는 CNAME)을 도메인 구입처(가비아·카페24 등)의 DNS 설정에 그대로 입력
3. 몇 분~몇 시간 뒤 연결돼요. (도메인이 없으면 가비아 등에서 먼저 구입)

## 5. 쓰는 법
- 관리자: `내도메인/admin`
- 응답자에게 줄 주소: `내도메인/f/폼주소` (편집 화면의 "배포·내보내기"에서 확인·복사)
- 환경변수를 바꾸면 Vercel에서 **Redeploy** 를 한 번 눌러야 적용돼요.
- 폼을 따로 HTML 파일로만 배포하고 싶으면: 편집 화면 → 배포·내보내기 → "HTML 내려받기". 이때도 응답은 위 관리자 사이트로 모여요.
