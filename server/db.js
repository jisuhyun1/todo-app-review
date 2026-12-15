// DB 접근은 server/ 폴더(백엔드)에서만 합니다. (화면 코드는 API 만 호출)
import { DatabaseSync } from 'node:sqlite';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SCHEMA_VERSION = 2;

// 로그인 관련 표(user, session, account, verification)는 인증 라이브러리(Better Auth)가
// 직접 만들고 관리합니다. 여기서는 앱 데이터 표만 만듭니다.
const TABLES = `
CREATE TABLE IF NOT EXISTS todos (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id     TEXT    REFERENCES "user"(id) ON DELETE CASCADE,
  title       TEXT    NOT NULL CHECK (length(trim(title)) > 0),
  memo        TEXT    NOT NULL DEFAULT '',
  due_date    TEXT    CHECK (due_date IS NULL OR due_date GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),
  is_done     INTEGER NOT NULL DEFAULT 0 CHECK (is_done IN (0, 1)),
  done_at     TEXT,
  created_at  TEXT    NOT NULL DEFAULT (datetime('now', 'localtime')),
  updated_at  TEXT    NOT NULL DEFAULT (datetime('now', 'localtime'))
);

CREATE TABLE IF NOT EXISTS tags (
  id       INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id  TEXT REFERENCES "user"(id) ON DELETE CASCADE,
  name     TEXT NOT NULL COLLATE NOCASE CHECK (length(trim(name)) > 0),
  color    TEXT NOT NULL DEFAULT '#7F77DD',
  UNIQUE (user_id, name)
);

CREATE TABLE IF NOT EXISTS todo_tags (
  todo_id  INTEGER NOT NULL REFERENCES todos(id) ON DELETE CASCADE,
  tag_id   INTEGER NOT NULL REFERENCES tags(id)  ON DELETE CASCADE,
  PRIMARY KEY (todo_id, tag_id)
);

CREATE TABLE IF NOT EXISTS plan_blocks (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  todo_id    INTEGER NOT NULL REFERENCES todos(id) ON DELETE CASCADE,
  plan_date  TEXT    NOT NULL,
  start_min  INTEGER NOT NULL CHECK (start_min BETWEEN 0 AND 1439),
  end_min    INTEGER NOT NULL CHECK (end_min BETWEEN 1 AND 1440),
  CHECK (end_min > start_min)
);

CREATE TABLE IF NOT EXISTS actual_blocks (
  id             INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id        TEXT    REFERENCES "user"(id)      ON DELETE CASCADE,
  todo_id        INTEGER REFERENCES todos(id)       ON DELETE SET NULL,
  plan_block_id  INTEGER REFERENCES plan_blocks(id) ON DELETE SET NULL,
  title          TEXT    NOT NULL CHECK (length(trim(title)) > 0),
  act_date       TEXT    NOT NULL,
  start_min      INTEGER NOT NULL CHECK (start_min BETWEEN 0 AND 1439),
  end_min        INTEGER NOT NULL CHECK (end_min BETWEEN 1 AND 1440),
  memo           TEXT    NOT NULL DEFAULT '',
  CHECK (end_min > start_min)
);
`;

const INDEXES_AND_VIEWS = `
CREATE INDEX IF NOT EXISTS idx_todos_user       ON todos(user_id);
CREATE INDEX IF NOT EXISTS idx_todos_due        ON todos(due_date);
CREATE INDEX IF NOT EXISTS idx_tags_user        ON tags(user_id);
CREATE INDEX IF NOT EXISTS idx_todo_tags_tag    ON todo_tags(tag_id);
CREATE INDEX IF NOT EXISTS idx_plan_date        ON plan_blocks(plan_date);
CREATE INDEX IF NOT EXISTS idx_plan_todo        ON plan_blocks(todo_id);
CREATE INDEX IF NOT EXISTS idx_actual_user_date ON actual_blocks(user_id, act_date);

-- 뷰는 매번 새로 만들어 항상 최신 정의를 씁니다.
DROP VIEW IF EXISTS v_completion_daily;
DROP VIEW IF EXISTS v_planned_todo_days;

-- 어떤 할 일이 어느 날에 "계획"되었는가: 마감일이 그날이거나, 그날 계획 시간표에 있음
CREATE VIEW v_planned_todo_days AS
  SELECT id AS todo_id, user_id, due_date AS day FROM todos WHERE due_date IS NOT NULL
  UNION
  SELECT p.todo_id, t.user_id, p.plan_date AS day
  FROM plan_blocks p JOIN todos t ON t.id = p.todo_id;

-- 사용자·날짜별 계획 수 / 완료 수 (이행률 계산용)
CREATE VIEW v_completion_daily AS
  SELECT p.user_id   AS user_id,
         p.day       AS day,
         COUNT(*)       AS planned,
         SUM(t.is_done) AS done
  FROM v_planned_todo_days p
  JOIN todos t ON t.id = p.todo_id
  GROUP BY p.user_id, p.day;
`;

const hasColumn = (db, table, col) => db.prepare(`PRAGMA table_info(${table})`).all().some((c) => c.name === col);
const hasTable = (db, table) =>
  !!db.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = ?").get(table);

// 로그인 기능 이전(버전 1)에 만든 DB 를 버전 2 구조로 바꿉니다. 기존 데이터는 그대로 두고,
// 주인이 없는 데이터는 처음 가입한 사용자에게 넘어갑니다(server/auth.js).
function migrateFromV1(db) {
  db.exec('PRAGMA foreign_keys = OFF');
  db.exec('BEGIN');
  try {
    if (!hasColumn(db, 'todos', 'user_id'))
      db.exec('ALTER TABLE todos ADD COLUMN user_id TEXT REFERENCES "user"(id) ON DELETE CASCADE');
    if (!hasColumn(db, 'actual_blocks', 'user_id'))
      db.exec('ALTER TABLE actual_blocks ADD COLUMN user_id TEXT REFERENCES "user"(id) ON DELETE CASCADE');
    if (!hasColumn(db, 'tags', 'user_id')) {
      // 태그 이름 중복 기준이 "전체"에서 "사용자별"로 바뀌어 표를 다시 만듭니다.
      db.exec(`
        CREATE TABLE tags_v2 (
          id       INTEGER PRIMARY KEY AUTOINCREMENT,
          user_id  TEXT REFERENCES "user"(id) ON DELETE CASCADE,
          name     TEXT NOT NULL COLLATE NOCASE CHECK (length(trim(name)) > 0),
          color    TEXT NOT NULL DEFAULT '#7F77DD',
          UNIQUE (user_id, name)
        );
        INSERT INTO tags_v2 (id, user_id, name, color) SELECT id, NULL, name, color FROM tags;
        DROP TABLE tags;
        ALTER TABLE tags_v2 RENAME TO tags;
      `);
    }
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  } finally {
    db.exec('PRAGMA foreign_keys = ON');
  }
}

export function openDb(dbPath) {
  const file = path.resolve(ROOT, dbPath || './todo.db');
  const db = new DatabaseSync(file);
  db.exec('PRAGMA foreign_keys = ON;');
  return { db, file };
}

// 인증 라이브러리가 user 표를 만든 다음에 호출합니다.
export function applySchema(db) {
  const version = db.prepare('PRAGMA user_version').get().user_version;
  if (version < SCHEMA_VERSION && hasTable(db, 'todos')) migrateFromV1(db);
  db.exec(TABLES);
  db.exec(INDEXES_AND_VIEWS);
  db.exec(`PRAGMA user_version = ${SCHEMA_VERSION}`);
}

// 여러 문장을 하나의 트랜잭션으로 묶기
export function tx(db, fn) {
  db.exec('BEGIN');
  try {
    const result = fn();
    db.exec('COMMIT');
    return result;
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}
