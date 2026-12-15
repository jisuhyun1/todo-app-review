# PRD: 로컬 ToDo(할 일) 앱

## 1. 개요
- **무엇**: 내 컴퓨터에서 실행되는 개인용 ToDo(할 일) 앱
- **목표**: 할 일을 계획(할 일 시간표)하고, 실제로 한 일(실제 시간표)을 기록해 계획 대비 이행률을 주간/월간으로 확인한다.
- **사용자**: 본인 (로컬 사용). 로그인으로 사용자마다 데이터를 분리하므로, 같은 컴퓨터를 쓰는 가족도 각자 계정으로 쓸 수 있다.

## 2. 기본 기능 (CRUD)
| 기능 | 설명 |
|---|---|
| 할 일 추가 | 제목, (선택) 설명, 마감일, 카테고리(태그), 계획 시간을 입력해 추가 |
| 목록 보기 | 전체 할 일 목록 조회 (미완료/완료 구분) |
| 완료 표시 | 체크하면 완료 처리, 완료 시각 기록. 다시 체크 해제 가능 |
| 삭제 | 할 일 삭제 (삭제 전 확인) |
| 할 일 시간표 | 날짜·시간대별로 **계획한** 할 일을 배치해 보는 시간표 |
| 실제 시간표 | 본인이 **실제로 한 일**을 시작/종료 시각으로 기록하는 시간표. 계획 시간표와 나란히 비교 가능 |

## 3. 추가 기능
| 기능 | 설명 |
|---|---|
| 마감일 표시 | 각 할 일에 마감일 표시. 마감 임박/지남은 색으로 구분 |
| 카테고리(태그) | 할 일에 태그 지정(복수 가능), 태그별 필터 |
| 오늘 할 일만 보기 | 오늘 마감이거나 오늘 시간표에 잡힌 할 일만 보기 |
| 검색 | 제목·설명·태그로 검색 |
| 주간 할 일 이행률 | 이번 주(월~일) 기준: 완료한 할 일 수 ÷ 해당 주 계획된 할 일 수 × 100% |
| 월간 할 일 이행률 | 이번 달 기준: 완료한 할 일 수 ÷ 해당 월 계획된 할 일 수 × 100% |
| 로그인 | 이메일·비밀번호로 회원가입 / 로그인 / 로그아웃. 로그인해야 앱을 쓸 수 있고, 자기 데이터만 보인다 |

### 3-1. 로그인 상세
- **직접 만들지 않고 검증된 라이브러리를 쓴다:** [Better Auth](https://www.better-auth.com/) (무료, 오픈소스)
- **라이브러리가 맡는 일:** 비밀번호 해시 저장, 세션 쿠키 발급·확인, 로그인 시도 횟수 제한, 요청 출처 확인
- **규칙:** 비밀번호는 8자 이상이고, 로그인 상태는 30일 동안 유지된다.
- **데이터 분리:** 모든 API는 로그인한 사용자의 데이터만 조회하고 수정한다. 다른 사람의 데이터에 접근하면 "찾을 수 없음"으로 응답한다.
- **기존 데이터:** 로그인 기능 이전에 만든 데이터는 처음 가입한 사용자에게 넘어간다.

## 4. 저장
- 데이터는 **내 컴퓨터의 무료 로컬 DB**에 저장 (SQLite 파일 `todo.db`)
- 앱을 껐다 켜도 데이터가 유지되어야 함
- 별도 서버·클라우드 가입 없이 동작 (로그인 정보도 같은 `todo.db`에 저장)

## 5. DB 구조 (SQLite, 구현 기준: `server/db.js`, `server/auth.js`)

### 5-1. 구조도 (ERD)
```mermaid
erDiagram
  USER ||--o{ SESSION : "로그인 세션"
  USER ||--o{ ACCOUNT : "로그인 수단 (비밀번호 해시)"
  USER ||--o{ TODOS : "소유 (삭제 시 함께 삭제)"
  USER ||--o{ TAGS : "소유 (삭제 시 함께 삭제)"
  USER ||--o{ ACTUAL_BLOCKS : "소유 (삭제 시 함께 삭제)"
  TODOS ||--o{ TODO_TAGS : "태그 연결 (삭제 시 함께 삭제)"
  TAGS ||--o{ TODO_TAGS : "분류 (삭제 시 함께 삭제)"
  TODOS ||--o{ PLAN_BLOCKS : "계획 배치 (삭제 시 함께 삭제)"
  TODOS |o--o{ ACTUAL_BLOCKS : "실제 수행 (삭제 시 비움)"
  PLAN_BLOCKS |o--o{ ACTUAL_BLOCKS : "계획 대비 (삭제 시 비움)"
  USER {
    text id PK
    text name "이름"
    text email UK "이메일"
    int emailVerified "이메일 인증 여부"
    text image "프로필 이미지 (미사용)"
    date createdAt
    date updatedAt
  }
  SESSION {
    text id PK
    text userId FK
    text token UK "세션 토큰"
    date expiresAt "만료 시각"
    text ipAddress
    text userAgent
  }
  ACCOUNT {
    text id PK
    text userId FK
    text accountId "수단별 계정 ID"
    text providerId "credential"
    text password "해시된 비밀번호"
  }
  VERIFICATION {
    text id PK
    text identifier
    text value
    date expiresAt
  }
  TODOS {
    int id PK
    text user_id FK "소유자"
    text title "제목 (필수)"
    text memo "메모"
    text due_date "마감일 YYYY-MM-DD"
    int is_done "완료 0 또는 1"
    text done_at "완료 시각"
    text created_at
    text updated_at
  }
  TAGS {
    int id PK
    text user_id FK "소유자"
    text name "이름 (사용자별 중복 불가)"
    text color "표시 색"
  }
  TODO_TAGS {
    int todo_id PK,FK
    int tag_id PK,FK
  }
  PLAN_BLOCKS {
    int id PK
    int todo_id FK "할 일 (필수)"
    text plan_date "날짜"
    int start_min "시작 분 0~1439"
    int end_min "끝 분 1~1440"
  }
  ACTUAL_BLOCKS {
    int id PK
    text user_id FK "소유자"
    int todo_id FK "할 일 (선택)"
    int plan_block_id FK "연결 계획 (선택)"
    text title "실제로 한 일"
    text act_date "날짜"
    int start_min "시작 분"
    int end_min "끝 분"
    text memo "메모"
  }
```
> `USER`, `SESSION`, `ACCOUNT`, `VERIFICATION`은 인증 라이브러리(Better Auth)가 만들고 관리한다. `VERIFICATION`은 이메일 인증·비밀번호 재설정용이며 지금은 쓰지 않는다.
>
> 이행률 계산용 뷰 `v_planned_todo_days`(user_id, todo_id, day)와 `v_completion_daily`(user_id, day, planned, done)는 `TODOS`·`PLAN_BLOCKS`에서 계산되며, 데이터를 저장하지 않는다.

### 5-2. 표 설명
| 표 / 뷰 | 역할 | 관련 기능 |
|---|---|---|
| `user` | 사용자 (이름·이메일) | 로그인 |
| `session` | 로그인 상태 (쿠키 토큰, 만료 시각) | 로그인 유지·로그아웃 |
| `account` | 로그인 수단과 해시된 비밀번호 | 로그인 |
| `verification` | 인증 코드 보관 (현재 미사용) | — |
| `todos` | 할 일 본체 (`user_id`로 소유자 구분) | 추가·목록·완료·삭제, 마감일, 검색 |
| `tags` | 사용자별 태그 목록 | 카테고리(태그) |
| `todo_tags` | 할 일 ↔ 태그 연결 (여러 개 가능) | 태그 필터 |
| `plan_blocks` | 계획 시간표 칸 (할 일을 통해 소유자 구분) | 할 일 시간표, 원형 계획표 바깥 고리 |
| `actual_blocks` | 실제로 한 일 기록 (계획 밖의 일도 가능) | 실제 시간표, 원형 계획표 안쪽 고리 |
| `v_planned_todo_days` | 사용자별로 할 일이 계획된 날 | 오늘 할 일, 이행률 |
| `v_completion_daily` | 사용자·날짜별 계획 수와 완료 수 | 주간·월간 이행률 |

### 5-3. 설계 규칙
- **시간 저장 방식:** 하루를 0~1440분으로 저장하고, 원형 계획표에서는 `분 ÷ 1440 × 360°`로 그린다.
- **자정을 넘는 일정:** 23:00~01:00 같은 일정은 두 날짜로 나눠 저장한다.
- **이행률은 저장하지 않는다:** 뷰로 그때그때 계산하고, 한 기간 안에서 같은 할 일은 한 번만 센다.
- **삭제 규칙:** 할 일을 지우면 태그 연결과 계획 칸은 함께 지워지고, 실제 기록은 연결만 비운 채 남는다. 사용하지 않는 태그는 자동으로 정리된다. 사용자를 지우면 그 사람의 데이터가 모두 지워진다.
- **구조 버전:** `PRAGMA user_version`으로 관리한다(현재 2). 로그인 이전 구조(1)는 서버를 시작할 때 자동으로 바뀐다.
- **인덱스:** `todos(user_id)`, `todos(due_date)`, `tags(user_id)`, `todo_tags(tag_id)`, `plan_blocks(plan_date)`, `plan_blocks(todo_id)`, `actual_blocks(user_id, act_date)`

### 5-4. 기술 구성
| 구분 | 사용 도구 (모두 무료) |
|---|---|
| 백엔드 | Node.js + Express (`server/`). DB 접근은 백엔드에서만 한다 |
| 로그인 | Better Auth (`server/auth.js`). `/api/auth/*` 경로를 라이브러리가 처리한다 |
| DB | Node 내장 SQLite (`node:sqlite`), 파일 `todo.db` |
| 화면 | HTML/CSS/JavaScript (`public/`). 백엔드 API(`/api/...`)만 호출한다 |
| 설정 | `.env` (`PORT`, `DB_PATH`, `BETTER_AUTH_SECRET`, `BETTER_AUTH_URL`). 예시는 `.env.example`에 있다 |
| 실행 | `npm start` → http://localhost:3000 (127.0.0.1에서만 접속 가능) |

## 6. 규칙 / 제약
- **무료 도구만** 사용 (오픈소스 언어·프레임워크·DB)
- **비밀값은 `.env`로** 관리하고, `.env`는 저장소에 올리지 않음(`.gitignore` 등록). 예시는 `.env.example`로 제공
- **로그인 같은 보안 기능은 직접 만들지 않고 검증된 라이브러리를 쓴다.** (현재: Better Auth)
- 로컬에서만 실행 (localhost)

## 7. 완료 기준
- [ ] 할 일 추가/목록/완료/삭제가 동작한다
- [ ] 할 일 시간표와 실제 시간표를 각각 입력·조회할 수 있다
- [ ] 앱 재시작 후에도 데이터가 남아 있다
- [ ] 마감일, 태그, 오늘 할 일 보기, 검색이 동작한다
- [ ] 주간/월간 이행률이 표시된다
- [ ] 회원가입·로그인·로그아웃이 동작하고, 로그인하지 않으면 데이터에 접근할 수 없다
- [ ] 다른 사용자의 데이터는 보이지도, 바뀌지도 않는다
- [ ] 유료 도구를 쓰지 않으며, 비밀값이 코드에 하드코딩되어 있지 않다
