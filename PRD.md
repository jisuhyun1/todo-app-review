# PRD: ToDo(할 일) 앱 (Supabase 저장)

## 1. 개요
- **무엇**: 내 컴퓨터에서 실행하고, 데이터는 Supabase(무료 클라우드 Postgres)에 저장하는 개인용 ToDo(할 일) 앱
- **목표**: 할 일을 우선순위별로 정리하고, 타이틀이 붙은 하루 계획(계획 시간표)을 만들어 두고, 날마다 그 계획을 골라 실제로 했는지 체크(실제 시간표)해서 이행률을 주간/월간으로 확인한다.
- **사용자**: 본인. Supabase Auth 로그인으로 사용자마다 데이터를 분리하므로, 가족도 각자 계정으로 쓸 수 있다.

### 1-1. 화면

> 예시 데이터로 찍은 캡처입니다. 저장소별 작동 화면(재시작 후 유지·완료·삭제)은 [README.md](README.md#작동-화면)에 있습니다.

| 할 일 (우선순위별 칸) | 실제 시간표 |
|---|---|
| ![할 일 화면](docs/screenshots/02-todos.png) | ![실제 시간표 화면](docs/screenshots/04-actual.png) |

| 계획 시간표 | 이행률 |
|---|---|
| ![계획 시간표 화면](docs/screenshots/03-plan.png) | ![이행률 화면](docs/screenshots/05-stats.png) |

## 2. 기본 기능 (CRUD)
| 기능 | 설명 |
|---|---|
| 할 일 추가 | 입력 순서: **할 일 제목 → 우선순위 → 마감일 → 태그 → 메모**. 제목만 필수이고 우선순위는 기본 "보통" |
| 목록 보기 | 할 일을 **우선순위별 칸**(매우 급함 / 급함 / 보통 / 여유)으로 나눠 보여 준다. 칸 안에서는 마감이 빠른 순서. 완료한 할 일은 맨 아래 "완료" 칸에 접어 둔다 |
| 완료 표시 | 체크하면 완료 처리, 완료 시각 기록. 다시 체크 해제 가능 |
| 삭제 | 할 일 삭제 (삭제 전 확인) |
| 계획 시간표 | 하루 계획을 **반복해서 쓰는 틀(템플릿)**로 만들어 둔다. 계획표마다 **타이틀이 꼭 있어야 한다** (예: "평일 루틴", "시험 기간"). 틀마다 반복 요일과 시간 블록을 정한다 |
| 실제 시간표 | **타이틀을 골라** 그 계획표의 블록을 그날의 체크리스트로 가져오고, 블록마다 실제로 했는지 체크한다. 계획에 없던 일도 따로 기록할 수 있다 |

### 2-0. 우선순위
| 값 | 이름 | 색 |
|---|---|---|
| 1 | 매우 급함 | 빨강 |
| 2 | 급함 | 주황 |
| 3 | 보통 (기본값) | 하늘색 |
| 4 | 여유 | 회색 |

### 2-1. 계획 시간표 ↔ 실제 시간표
왼쪽 메뉴의 **시간표** 하나를 누르면, 화면 위쪽의 **스위치**(계획 시간표 | 실제 시간표)로 두 화면을 바꿔 본다. 두 화면은 하는 일이 다르다.

| | 계획 시간표 | 실제 시간표 |
|---|---|---|
| 역할 | 계획을 **만드는** 곳 (틀) | 계획을 **가져와 확인하는** 곳 (날짜별 체크리스트) |
| 날짜 | 날짜 없음. 반복 요일만 정함 | 날짜마다 따로 |
| 하는 일 | 계획표 만들기, 타이틀·반복 요일 정하기, 시간 블록 추가·삭제 | 타이틀 고르기, 했음/안 했음 체크, 계획 밖의 일 기록 |

- **자동 가져오기:** 반복 요일에 해당하는 날을 열면 그 계획표의 블록이 "체크 안 함" 상태로 자동 복사된다. 계획표를 만든 날 이전 날짜에는 복사하지 않는다.
- **타이틀로 고르기:** 실제 시간표 위쪽에 계획표 타이틀이 버튼으로 나온다. 타이틀을 고르면 그 계획표의 체크리스트만 보이고, 그날 아직 가져오지 않았다면 그때 복사한다. 반복 요일이 아닌 날에도 고를 수 있다.
- **빠진 칸 다시 가져오기:** 계획표를 고친 뒤 "빠진 칸 다시 가져오기"를 누르면 그날 없는 칸(새로 추가했거나 지운 칸)만 채운다.
- **타이틀은 비울 수 없다:** 계획표를 만들 때 타이틀이 필수이고, 나중에 고칠 때도 빈 값으로 바꿀 수 없다.
- **예전 계획:** 계획표를 지운 뒤에도 남아 있는 칸은 "예전 계획" 타이틀로 묶여 보인다.
- **한 날짜에 한 번만 자동 복사:** 실제 시간표에서 지운 칸이 자동으로 다시 생기지 않는다.
- **계획표를 고치거나 지워도** 이미 가져온 날의 기록과 체크는 그대로 남는다.
- **계획 밖의 일:** 직접 기록한 칸은 "추가 기록"으로 표시되고, 기록하는 순간 "했음"으로 저장된다. 이행률 분모에는 들어가지 않는다.

## 3. 추가 기능
| 기능 | 설명 |
|---|---|
| 마감일 표시 | 각 할 일에 마감일 표시. 마감 임박/지남은 색으로 구분 |
| 카테고리(태그) | 할 일에 태그 지정(복수 가능), 태그별 필터 |
| 오늘 할 일만 보기 | 오늘 마감이거나 마감이 지난 미완료 할 일만 보기 |
| 검색 | 제목·설명·태그로 검색 |
| 주간 이행률 | 이번 주(월~일) 기준: (완료한 할 일 + 체크한 계획 칸) ÷ (마감일이 그 주인 할 일 + 그 주에 가져온 계획 칸) × 100%. 할 일과 시간표 이행률도 따로 보여 준다 |
| 월간 이행률 | 이번 달 기준으로 위와 같이 계산하고, 달력에 날짜별 이행률을 색으로 보여 준다 |
| 로그인 | 이메일·비밀번호로 회원가입 / 로그인 / 로그아웃. 로그인해야 앱을 쓸 수 있고, 자기 데이터만 보인다 |

> 이행률을 볼 때, 오늘까지의 반복 요일에 해당하는 계획은 아직 열어 보지 않은 날이라도 자동으로 가져와서 센다. (체크하지 않았다면 "안 함"으로 셈)

### 3-1. 로그인 상세
- **직접 만들지 않고 검증된 서비스를 쓴다:** Supabase Auth (이메일·비밀번호)
- **흐름:** 화면 → 백엔드 `/api/auth/*` → Supabase Auth. 화면 코드는 Supabase를 직접 부르지 않는다.
- **토큰 보관:** 로그인하면 받은 access/refresh 토큰을 **httpOnly 쿠키**에 넣는다. 화면 JavaScript는 토큰을 읽을 수 없다. access 토큰이 곧 만료되면 백엔드가 refresh 토큰으로 갱신한다.
- **규칙:** 비밀번호는 8자 이상. Supabase의 "Confirm email"이 켜져 있으면 가입 후 메일의 링크를 눌러야 로그인된다.
- **다른 사이트 요청 막기:** 데이터를 바꾸는 요청은 이 앱 주소(`APP_URL`)에서 온 JSON 요청만 받는다.

## 4. 저장
- 데이터는 **Supabase 무료 플랜의 클라우드 Postgres**에 저장한다. 앱을 껐다 켜도, 다른 컴퓨터에서 같은 계정으로 로그인해도 데이터가 남아 있다.
- **인터넷이 필요하다.** 인터넷이 끊기면 앱을 쓸 수 없다.
- **무료 플랜은 일주일 동안 쓰지 않으면 프로젝트가 일시 정지된다.** 대시보드에서 다시 켤 수 있다.
- 예전 로컬 파일 `todo.db`(SQLite)는 더 이상 쓰지 않는다. 자동으로 옮기지 않으며, 파일은 지우지 않고 남겨 둔다.

## 5. DB 구조 (Supabase Postgres, 구현 기준: `supabase/schema.sql`)

### 5-1. 구조도 (ERD)
```mermaid
erDiagram
  AUTH_USERS ||--o{ TODOS : "소유 (삭제 시 함께 삭제)"
  AUTH_USERS ||--o{ TAGS : "소유"
  AUTH_USERS ||--o{ TODO_TAGS : "소유"
  AUTH_USERS ||--o{ PLAN_TEMPLATES : "소유"
  AUTH_USERS ||--o{ TEMPLATE_BLOCKS : "소유"
  AUTH_USERS ||--o{ TEMPLATE_APPLIES : "소유"
  AUTH_USERS ||--o{ ACTUAL_BLOCKS : "소유"
  TODOS ||--o{ TODO_TAGS : "태그 연결 (삭제 시 함께 삭제)"
  TAGS ||--o{ TODO_TAGS : "분류 (삭제 시 함께 삭제)"
  PLAN_TEMPLATES ||--o{ TEMPLATE_BLOCKS : "시간 블록 (삭제 시 함께 삭제)"
  PLAN_TEMPLATES ||--o{ TEMPLATE_APPLIES : "가져온 날짜 (삭제 시 함께 삭제)"
  PLAN_TEMPLATES |o--o{ ACTUAL_BLOCKS : "어느 계획표에서 (삭제 시 비움)"
  TEMPLATE_BLOCKS |o--o{ ACTUAL_BLOCKS : "복사해 온 블록 (삭제 시 비움)"
  AUTH_USERS {
    uuid id PK
    text email "이메일"
    jsonb raw_user_meta_data "이름 등"
  }
  TODOS {
    bigint id PK
    uuid user_id FK "소유자 (기본값 auth.uid())"
    text title "제목 (필수)"
    smallint priority "우선순위 1~4"
    text memo "메모"
    date due_date "마감일"
    boolean is_done "완료 여부"
    timestamptz done_at "완료 시각"
    timestamptz created_at
    timestamptz updated_at
  }
  TAGS {
    bigint id PK
    uuid user_id FK "소유자"
    text name "이름 (사용자별 중복 불가)"
    text color "표시 색"
  }
  TODO_TAGS {
    bigint todo_id PK,FK
    bigint tag_id PK,FK
    uuid user_id FK "소유자"
  }
  PLAN_TEMPLATES {
    bigint id PK
    uuid user_id FK "소유자"
    text name "타이틀 (필수, 예: 평일)"
    text repeat_days "반복 요일 일~토 7자리 0/1"
    date start_date "이 날부터 자동 복사"
    timestamptz created_at
  }
  TEMPLATE_BLOCKS {
    bigint id PK
    bigint template_id FK "계획표"
    uuid user_id FK "소유자"
    text title "무엇을"
    smallint start_min "시작 분 0~1439"
    smallint end_min "끝 분 1~1440"
  }
  TEMPLATE_APPLIES {
    bigint template_id PK,FK
    date apply_date PK "가져온 날짜"
    uuid user_id FK "소유자"
    timestamptz applied_at
  }
  ACTUAL_BLOCKS {
    bigint id PK
    uuid user_id FK "소유자"
    bigint template_id FK "계획표 (선택)"
    bigint template_block_id FK "복사해 온 블록 (선택)"
    text title "할 일 / 한 일"
    date act_date "날짜"
    smallint start_min "시작 분"
    smallint end_min "끝 분"
    boolean from_plan "계획에서 옴 / 직접 기록"
    boolean is_done "했음 체크"
    timestamptz checked_at "체크 시각"
    text memo "메모"
  }
```
> `auth.users`는 Supabase Auth가 만들고 관리한다. 앱의 모든 표는 `user_id`로 이 표를 가리킨다.
>
> 이행률 계산용 뷰 2개는 데이터를 저장하지 않고 그때그때 계산한다. 둘 다 `security_invoker`라서 뷰를 통해서도 RLS가 적용된다.
> - `v_completion_daily`(user_id, day, planned, done): `TODOS`에서 계산
> - `v_timetable_daily`(user_id, day, planned, done, planned_min, done_min): `ACTUAL_BLOCKS`에서 계산

### 5-2. 표·뷰·함수 설명
| 이름 | 역할 | 관련 기능 |
|---|---|---|
| `auth.users` | 사용자 (Supabase Auth) | 로그인 |
| `todos` | 할 일 본체, 우선순위 1~4 | 추가·목록·완료·삭제, 우선순위 칸, 마감일, 검색 |
| `tags` | 사용자별 태그 목록 | 카테고리(태그) |
| `todo_tags` | 할 일 ↔ 태그 연결 (여러 개 가능) | 태그 필터 |
| `plan_templates` | 계획 시간표 틀 (타이틀, 반복 요일) | 계획 시간표, 실제 시간표의 타이틀 고르기 |
| `template_blocks` | 계획 시간표 안의 시간 블록 | 계획 시간표, 원형 미리보기 |
| `template_applies` | 어떤 계획표를 어느 날짜에 가져왔는지 | 자동 가져오기를 한 날짜에 한 번만 |
| `actual_blocks` | 날짜별 체크리스트. 계획에서 복사한 칸과 직접 기록한 칸 | 실제 시간표, 원형 시간표 |
| `v_completion_daily` | 날짜별 할 일 수와 완료 수 | 주간·월간 이행률 |
| `v_timetable_daily` | 날짜별 가져온 계획 칸 수, 체크한 칸 수, 시간(분) | 주간·월간 이행률 |
| `set_todo_tags()` | 할 일의 태그를 이름 목록으로 바꾸고 안 쓰는 태그 정리 | 태그 |
| `prune_tags()` | 어떤 할 일에도 붙어 있지 않은 태그 지우기 | 태그 |
| `apply_template()` | 계획표를 그 날짜로 복사 (없는 칸만) | 타이틀 고르기, 빠진 칸 다시 가져오기 |
| `auto_apply()` | 기간 안의 반복 요일마다 계획표를 한 번씩 자동 복사 | 자동 가져오기, 이행률 |

### 5-3. 보안 규칙 (RLS)
- **모든 앱 표에 RLS를 켠다.** 정책은 로그인한 사용자(`authenticated`)에게만 있고, 조건은 `user_id = auth.uid()`다. 다른 사람의 행은 보이지도, 바뀌지도 않는다.
- **소유자는 자동으로 기록된다.** `user_id`의 기본값이 `auth.uid()`이므로, 백엔드는 `user_id`를 보내지 않는다. 남의 `user_id`로 넣거나 바꾸려 하면 정책이 거부한다.
- **연결도 자기 것끼리만 된다.**
  - 할 일 ↔ 태그 연결은 둘 다 내 것이어야 한다.
  - 계획표의 블록이나 가져온 날짜 기록은 내 계획표에만 넣을 수 있다.
  - 실제 시간표 칸은 내 계획표·블록에만 연결할 수 있다.
- **로그인하지 않은 접근(`anon`)에는 표·뷰·함수 권한을 주지 않는다.**
- **뷰는 `security_invoker`, 함수는 `security invoker`다.** 뷰나 함수를 거쳐도 호출한 사용자 권한으로 실행되어 RLS가 적용된다.
- **백엔드는 사용자의 access 토큰을 붙여 Supabase를 부른다.** 그래서 RLS가 실제로 적용된다. RLS를 우회하는 secret(`service_role`) 키는 쓰지 않고, 그런 키를 `.env`에 넣으면 서버가 시작하지 않는다.

### 5-4. 설계 규칙
- **시간 저장 방식:** 하루를 0~1440분으로 저장하고, 원형 시간표에서는 `분 ÷ 1440 × 360°`로 그린다.
- **자정을 넘는 일정:**
  - 계획 블록(예: 수면 23:00~06:30)은 같은 계획표 안에서 23:00~24:00과 00:00~06:30 두 칸으로 나눈다.
  - 실제 기록은 두 날짜로 나눠 저장한다.
- **계획은 복사한다:** 실제 시간표로 가져올 때 블록 내용을 복사하므로, 나중에 계획표를 고쳐도 지난 기록은 바뀌지 않는다.
- **이행률은 저장하지 않는다:** 뷰로 그때그때 계산한다.
- **삭제 규칙:**
  - 할 일을 지우면 태그 연결도 지워진다. 사용하지 않는 태그는 자동으로 정리된다.
  - 계획표를 지우면 그 블록과 가져온 날짜 기록도 지워진다. 실제 시간표 칸은 연결만 비운 채 남는다.
  - 사용자를 지우면 그 사람의 데이터가 모두 지워진다.
- **구조 만들기:** `supabase/schema.sql`을 SQL Editor에서 실행한다. 여러 번 실행해도 된다.
- **인덱스:** `todos(user_id, priority)`, `todos(user_id, due_date)`, `tags(user_id, lower(name))` 중복 금지, `todo_tags(tag_id)`, `plan_templates(user_id)`, `template_blocks(template_id)`, `actual_blocks(user_id, act_date)`, `actual_blocks(template_block_id)`, `actual_blocks(template_id)`

### 5-5. 기술 구성
| 구분 | 사용 도구 (모두 무료) |
|---|---|
| 백엔드 | Node.js + Express (`server/index.js`). Supabase 접근은 백엔드에서만 한다 |
| Supabase 연결 | `@supabase/supabase-js` (`server/supabase.js`). publishable 키 + 로그인한 사용자 토큰 |
| 로그인 | Supabase Auth (이메일·비밀번호). 토큰은 httpOnly 쿠키에 보관 |
| DB | Supabase 무료 플랜 Postgres, RLS 적용 |
| 화면 | HTML/CSS/JavaScript (`public/`). 백엔드 API(`/api/...`)만 호출한다 |
| 설정 | `.env` (`PORT`, `APP_URL`, `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`). 예시는 `.env.example`에 있다 |
| 실행 | `npm start` → http://localhost:3000 (127.0.0.1에서만 접속 가능) |

## 6. 규칙 / 제약
- **무료 도구만** 사용 (오픈소스 언어·프레임워크, Supabase 무료 플랜)
- **비밀값과 접속 키는 `.env`로** 관리하고, `.env`는 저장소에 올리지 않음(`.gitignore` 등록). 예시는 `.env.example`로 제공
- **화면 코드는 Supabase를 직접 부르지 않는다.** 접속 키는 백엔드만 쓴다.
- **RLS를 켜고, 로그인한 사용자는 자기 데이터만 조회·추가·수정·삭제할 수 있다.**
- **RLS를 우회하는 secret(`service_role`) 키로 데이터를 읽고 쓰지 않는다.**
- **로그인 같은 보안 기능은 직접 만들지 않고 검증된 서비스를 쓴다.** (현재: Supabase Auth)
- 앱 서버는 내 컴퓨터에서만 실행 (localhost)

## 7. 완료 기준
- [ ] 할 일 추가/목록/완료/삭제가 동작한다
- [ ] 할 일을 제목·우선순위·마감일·태그·메모 순서로 입력하고, 목록이 우선순위별 칸으로 나뉜다
- [ ] 시간표 메뉴의 스위치로 계획/실제 시간표를 바꿔 볼 수 있다
- [ ] 타이틀이 있는 계획표를 만들고, 실제 시간표에서 타이틀을 골라 이행 여부를 체크할 수 있다
- [ ] 앱 재시작 후에도 데이터가 남아 있다 (Supabase에 저장)
- [ ] 마감일, 태그, 오늘 할 일 보기, 검색이 동작한다
- [ ] 주간/월간 이행률이 표시된다
- [ ] Supabase Auth로 회원가입·로그인·로그아웃이 동작하고, 로그인하지 않으면 데이터에 접근할 수 없다
- [ ] RLS가 켜져 있어 다른 사용자의 데이터는 보이지도, 바뀌지도 않는다
- [ ] 화면 코드에 Supabase 호출·키가 없고, secret(`service_role`) 키를 쓰지 않는다
- [ ] 유료 도구를 쓰지 않으며, 비밀값이 코드에 하드코딩되어 있지 않다
