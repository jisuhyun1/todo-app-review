// 백엔드: Express API + 정적 화면 제공. DB 에 접근하는 코드는 서버 쪽(server/)에만 있습니다.
import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { toNodeHandler, fromNodeHeaders } from 'better-auth/node';
import { openDb, applySchema, tx } from './db.js';
import { createAuth } from './auth.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

// .env 읽기 (이미 설정된 환경 변수는 덮어쓰지 않음)
try {
  process.loadEnvFile(path.join(ROOT, '.env'));
} catch {
  /* .env 가 없으면 아래에서 안내 */
}

const PORT = Number(process.env.PORT) || 3000;
const SECRET = process.env.BETTER_AUTH_SECRET;
const BASE_URL = process.env.BETTER_AUTH_URL || `http://localhost:${PORT}`;
if (!SECRET || SECRET.length < 32) {
  console.error('.env 에 BETTER_AUTH_SECRET(32자 이상 무작위 문자열)을 넣어 주세요. 예시는 .env.example 에 있어요.');
  process.exit(1);
}

const { db, file: DB_FILE } = openDb(process.env.DB_PATH);
const auth = await createAuth(db, { secret: SECRET, baseURL: BASE_URL });
applySchema(db);

const TAG_COLORS = ['#7F77DD', '#1D9E75', '#D85A30', '#D4537E', '#378ADD', '#BA7517', '#639922', '#E24B4A'];

// ---------- 공통 도우미 ----------
class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}
const fail = (msg, status = 400) => {
  throw new HttpError(status, msg);
};

function isDate(s) {
  if (typeof s !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const [y, m, d] = s.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}
function addDays(s, n) {
  const [y, m, d] = s.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + n));
  return dt.toISOString().slice(0, 10);
}
function toId(v, name = 'id') {
  const n = Number(v);
  if (!Number.isInteger(n) || n <= 0) fail(`${name} 값이 올바르지 않아요.`);
  return n;
}
function toMin(v, name) {
  const n = Number(v);
  if (!Number.isInteger(n) || n < 0 || n > 1440) fail(`${name}은(는) 0~1440 사이의 분이어야 해요.`);
  return n;
}
function text(v, max = 500) {
  if (v === undefined || v === null) return '';
  if (typeof v !== 'string') fail('문자열이 필요해요.');
  return v.trim().slice(0, max);
}
// 자정을 넘는 구간(예: 23:00~07:00)은 두 날짜로 나눕니다.
function splitRange(date, start, end) {
  if (start === end) fail('시작과 끝 시간이 같아요.');
  if (start === 1440) fail('시작 시간이 올바르지 않아요.');
  if (end > start) return [[date, start, end]];
  const parts = [[date, start, 1440]];
  if (end > 0) parts.push([addDays(date, 1), 0, end]);
  return parts;
}

// ---------- SQL (모든 조회·수정은 로그인한 사용자 것만) ----------
const stmt = {
  getTodo: db.prepare('SELECT * FROM todos WHERE id = ? AND user_id = ?'),
  insertTodo: db.prepare('INSERT INTO todos (user_id, title, memo, due_date) VALUES (?, ?, ?, ?)'),
  deleteTodo: db.prepare('DELETE FROM todos WHERE id = ? AND user_id = ?'),
  clearTodoTags: db.prepare('DELETE FROM todo_tags WHERE todo_id = ?'),
  findTag: db.prepare('SELECT id FROM tags WHERE user_id = ? AND name = ?'),
  countTags: db.prepare('SELECT COUNT(*) AS n FROM tags WHERE user_id = ?'),
  insertTag: db.prepare('INSERT INTO tags (user_id, name, color) VALUES (?, ?, ?)'),
  linkTag: db.prepare('INSERT OR IGNORE INTO todo_tags (todo_id, tag_id) VALUES (?, ?)'),
  pruneTags: db.prepare('DELETE FROM tags WHERE user_id = ? AND id NOT IN (SELECT tag_id FROM todo_tags)'),
  getPlan: db.prepare(
    'SELECT p.* FROM plan_blocks p JOIN todos t ON t.id = p.todo_id WHERE p.id = ? AND t.user_id = ?'
  ),
};

function tagsFor(ids) {
  const map = new Map(ids.map((id) => [id, []]));
  if (!ids.length) return map;
  const rows = db
    .prepare(
      `SELECT tt.todo_id, t.id, t.name, t.color FROM todo_tags tt JOIN tags t ON t.id = tt.tag_id
       WHERE tt.todo_id IN (${ids.map(() => '?').join(',')}) ORDER BY t.name`
    )
    .all(...ids);
  for (const r of rows) map.get(r.todo_id).push({ id: r.id, name: r.name, color: r.color });
  return map;
}
function withTags(rows) {
  const map = tagsFor(rows.map((r) => r.id));
  return rows.map(({ user_id, ...r }) => ({ ...r, tags: map.get(r.id) }));
}
function loadTodo(id, uid) {
  const row = stmt.getTodo.get(id, uid);
  if (!row) fail('할 일을 찾을 수 없어요.', 404);
  return withTags([row])[0];
}
function parseTagNames(v) {
  if (v === undefined) return undefined;
  if (!Array.isArray(v)) fail('tags 는 배열이어야 해요.');
  const seen = new Set();
  const out = [];
  for (const raw of v) {
    const name = text(raw, 30);
    if (name && !seen.has(name.toLowerCase())) {
      seen.add(name.toLowerCase());
      out.push(name);
    }
  }
  return out;
}
function setTags(uid, todoId, names) {
  stmt.clearTodoTags.run(todoId);
  for (const name of names) {
    let tag = stmt.findTag.get(uid, name);
    if (!tag) {
      const color = TAG_COLORS[stmt.countTags.get(uid).n % TAG_COLORS.length];
      tag = { id: Number(stmt.insertTag.run(uid, name, color).lastInsertRowid) };
    }
    stmt.linkTag.run(todoId, tag.id);
  }
  stmt.pruneTags.run(uid);
}
function parseDue(v) {
  if (v === undefined) return undefined;
  if (v === null || v === '') return null;
  if (!isDate(v)) fail('마감일은 YYYY-MM-DD 형식이어야 해요.');
  return v;
}

const app = express();

// 로그인·회원가입·로그아웃은 인증 라이브러리가 처리합니다. (express.json 보다 먼저 연결)
app.all('/api/auth/*splat', toNodeHandler(auth));

app.use(express.json({ limit: '100kb' }));

app.get('/api/health', (req, res) => res.json({ ok: true }));

// 여기부터의 /api 는 로그인해야 쓸 수 있습니다.
app.use('/api', async (req, res, next) => {
  const session = await auth.api.getSession({ headers: fromNodeHeaders(req.headers) });
  if (!session) return res.status(401).json({ error: '로그인이 필요해요.' });
  req.uid = session.user.id;
  next();
});

// ---------- 할 일 ----------
// 목록: ?q=검색어&tag=태그id&today=YYYY-MM-DD&status=all|active|done
app.get('/api/todos', (req, res) => {
  const where = ['t.user_id = ?'];
  const args = [req.uid];
  const q = text(req.query.q, 100);
  if (q) {
    const like = `%${q.replace(/[\\%_]/g, (c) => '\\' + c)}%`;
    where.push(`(t.title LIKE ? ESCAPE '\\' OR t.memo LIKE ? ESCAPE '\\' OR EXISTS (
      SELECT 1 FROM todo_tags x JOIN tags g ON g.id = x.tag_id WHERE x.todo_id = t.id AND g.name LIKE ? ESCAPE '\\'))`);
    args.push(like, like, like);
  }
  if (req.query.tag) {
    where.push('EXISTS (SELECT 1 FROM todo_tags x WHERE x.todo_id = t.id AND x.tag_id = ?)');
    args.push(toId(req.query.tag, 'tag'));
  }
  if (req.query.today) {
    if (!isDate(req.query.today)) fail('today 는 YYYY-MM-DD 형식이어야 해요.');
    where.push('(t.due_date = ? OR EXISTS (SELECT 1 FROM plan_blocks p WHERE p.todo_id = t.id AND p.plan_date = ?))');
    args.push(req.query.today, req.query.today);
  }
  if (req.query.status === 'active') where.push('t.is_done = 0');
  if (req.query.status === 'done') where.push('t.is_done = 1');

  const rows = db
    .prepare(
      `SELECT t.* FROM todos t WHERE ${where.join(' AND ')}
       ORDER BY t.is_done ASC, t.due_date IS NULL, t.due_date ASC, t.id DESC`
    )
    .all(...args);
  res.json(withTags(rows));
});

app.post('/api/todos', (req, res) => {
  const body = req.body || {};
  const title = text(body.title, 200);
  if (!title) fail('제목을 입력해 주세요.');
  const memo = text(body.memo, 2000);
  const due = parseDue(body.due_date) ?? null;
  const tags = parseTagNames(body.tags) ?? [];
  const id = tx(db, () => {
    const newId = Number(stmt.insertTodo.run(req.uid, title, memo, due).lastInsertRowid);
    setTags(req.uid, newId, tags);
    return newId;
  });
  res.status(201).json(loadTodo(id, req.uid));
});

app.patch('/api/todos/:id', (req, res) => {
  const id = toId(req.params.id);
  loadTodo(id, req.uid);
  const body = req.body || {};
  const sets = [];
  const args = [];
  if (body.title !== undefined) {
    const title = text(body.title, 200);
    if (!title) fail('제목을 입력해 주세요.');
    sets.push('title = ?');
    args.push(title);
  }
  if (body.memo !== undefined) {
    sets.push('memo = ?');
    args.push(text(body.memo, 2000));
  }
  const due = parseDue(body.due_date);
  if (due !== undefined) {
    sets.push('due_date = ?');
    args.push(due);
  }
  if (body.is_done !== undefined) {
    const done = body.is_done === true || body.is_done === 1 ? 1 : 0;
    sets.push('is_done = ?', `done_at = ${done ? "datetime('now','localtime')" : 'NULL'}`);
    args.push(done);
  }
  const tags = parseTagNames(body.tags);
  tx(db, () => {
    if (sets.length) {
      sets.push("updated_at = datetime('now','localtime')");
      db.prepare(`UPDATE todos SET ${sets.join(', ')} WHERE id = ? AND user_id = ?`).run(...args, id, req.uid);
    }
    if (tags !== undefined) setTags(req.uid, id, tags);
  });
  res.json(loadTodo(id, req.uid));
});

app.delete('/api/todos/:id', (req, res) => {
  const id = toId(req.params.id);
  tx(db, () => {
    if (!stmt.deleteTodo.run(id, req.uid).changes) fail('할 일을 찾을 수 없어요.', 404);
    stmt.pruneTags.run(req.uid);
  });
  res.status(204).end();
});

app.get('/api/tags', (req, res) => {
  res.json(
    db
      .prepare(
        `SELECT t.id, t.name, t.color, COUNT(tt.todo_id) AS count
         FROM tags t LEFT JOIN todo_tags tt ON tt.tag_id = t.id
         WHERE t.user_id = ? GROUP BY t.id ORDER BY t.name`
      )
      .all(req.uid)
  );
});

// ---------- 계획 시간표 ----------
app.get('/api/plan-blocks', (req, res) => {
  if (!isDate(req.query.date)) fail('date 는 YYYY-MM-DD 형식이어야 해요.');
  res.json(
    db
      .prepare(
        `SELECT p.*, t.title, t.is_done FROM plan_blocks p JOIN todos t ON t.id = p.todo_id
         WHERE p.plan_date = ? AND t.user_id = ? ORDER BY p.start_min`
      )
      .all(req.query.date, req.uid)
  );
});

app.post('/api/plan-blocks', (req, res) => {
  const b = req.body || {};
  const todoId = toId(b.todo_id, 'todo_id');
  loadTodo(todoId, req.uid);
  if (!isDate(b.date)) fail('날짜를 선택해 주세요.');
  const parts = splitRange(b.date, toMin(b.start_min, '시작'), toMin(b.end_min, '끝'));
  const ins = db.prepare('INSERT INTO plan_blocks (todo_id, plan_date, start_min, end_min) VALUES (?, ?, ?, ?)');
  const ids = tx(db, () => parts.map(([d, s, e]) => Number(ins.run(todoId, d, s, e).lastInsertRowid)));
  res.status(201).json({ ids });
});

app.delete('/api/plan-blocks/:id', (req, res) => {
  const r = db
    .prepare('DELETE FROM plan_blocks WHERE id = ? AND todo_id IN (SELECT id FROM todos WHERE user_id = ?)')
    .run(toId(req.params.id), req.uid);
  if (!r.changes) fail('찾을 수 없어요.', 404);
  res.status(204).end();
});

// ---------- 실제 시간표 ----------
app.get('/api/actual-blocks', (req, res) => {
  if (!isDate(req.query.date)) fail('date 는 YYYY-MM-DD 형식이어야 해요.');
  res.json(
    db
      .prepare(
        `SELECT id, todo_id, plan_block_id, title, act_date, start_min, end_min, memo
         FROM actual_blocks WHERE act_date = ? AND user_id = ? ORDER BY start_min`
      )
      .all(req.query.date, req.uid)
  );
});

app.post('/api/actual-blocks', (req, res) => {
  const b = req.body || {};
  let todoId = b.todo_id ? toId(b.todo_id, 'todo_id') : null;
  const planId = b.plan_block_id ? toId(b.plan_block_id, 'plan_block_id') : null;
  if (planId) {
    const plan = stmt.getPlan.get(planId, req.uid);
    if (!plan) fail('연결할 계획을 찾을 수 없어요.');
    todoId = todoId || plan.todo_id;
  }
  let title = text(b.title, 200);
  if (todoId) {
    const todo = loadTodo(todoId, req.uid);
    title = title || todo.title;
  }
  if (!title) fail('한 일을 입력하거나 할 일을 골라 주세요.');
  if (!isDate(b.date)) fail('날짜를 선택해 주세요.');
  const memo = text(b.memo, 1000);
  const parts = splitRange(b.date, toMin(b.start_min, '시작'), toMin(b.end_min, '끝'));
  const ins = db.prepare(
    `INSERT INTO actual_blocks (user_id, todo_id, plan_block_id, title, act_date, start_min, end_min, memo)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
  );
  const ids = tx(db, () =>
    parts.map(([d, s, e]) => Number(ins.run(req.uid, todoId, planId, title, d, s, e, memo).lastInsertRowid))
  );
  res.status(201).json({ ids });
});

app.delete('/api/actual-blocks/:id', (req, res) => {
  const r = db.prepare('DELETE FROM actual_blocks WHERE id = ? AND user_id = ?').run(toId(req.params.id), req.uid);
  if (!r.changes) fail('찾을 수 없어요.', 404);
  res.status(204).end();
});

// ---------- 이행률 ----------
// ?from=YYYY-MM-DD&to=YYYY-MM-DD  (주간·월간 모두 이 API 사용)
app.get('/api/stats', (req, res) => {
  const { from, to } = req.query;
  if (!isDate(from) || !isDate(to) || from > to) fail('from/to 날짜가 올바르지 않아요.');
  const uid = req.uid;
  const sum = db
    .prepare(
      `SELECT COUNT(DISTINCT p.todo_id) AS planned,
              COUNT(DISTINCT CASE WHEN t.is_done = 1 THEN p.todo_id END) AS done
       FROM v_planned_todo_days p JOIN todos t ON t.id = p.todo_id
       WHERE p.user_id = ? AND p.day BETWEEN ? AND ?`
    )
    .get(uid, from, to);
  const daily = db
    .prepare(
      'SELECT day, planned, done FROM v_completion_daily WHERE user_id = ? AND day BETWEEN ? AND ? ORDER BY day'
    )
    .all(uid, from, to);
  const planMin = db
    .prepare(
      `SELECT COALESCE(SUM(p.end_min - p.start_min), 0) AS m FROM plan_blocks p JOIN todos t ON t.id = p.todo_id
       WHERE t.user_id = ? AND p.plan_date BETWEEN ? AND ?`
    )
    .get(uid, from, to).m;
  const actualMin = db
    .prepare(
      `SELECT COALESCE(SUM(end_min - start_min), 0) AS m FROM actual_blocks
       WHERE user_id = ? AND act_date BETWEEN ? AND ?`
    )
    .get(uid, from, to).m;
  res.json({
    from,
    to,
    planned: sum.planned,
    done: sum.done,
    rate: sum.planned ? Math.round((sum.done / sum.planned) * 100) : null,
    plan_minutes: planMin,
    actual_minutes: actualMin,
    daily,
  });
});

app.use('/api', (req, res) => res.status(404).json({ error: '없는 API 예요.' }));

// ---------- 화면 ----------
app.use(express.static(path.join(ROOT, 'public')));

// ---------- 오류 처리 ----------
app.use((err, req, res, next) => {
  if (err instanceof HttpError) return res.status(err.status).json({ error: err.message });
  if (err.type === 'entity.parse.failed') return res.status(400).json({ error: 'JSON 형식이 올바르지 않아요.' });
  if (/constraint/i.test(err.message || '')) return res.status(400).json({ error: '저장할 수 없는 값이에요.' });
  console.error(err);
  res.status(500).json({ error: '서버 오류가 났어요.' });
});

// 내 컴퓨터에서만 접속 가능하도록 127.0.0.1 에만 엽니다.
app.listen(PORT, '127.0.0.1', () => {
  console.log(`ToDo 앱: ${BASE_URL}`);
  console.log(`DB 파일: ${DB_FILE}`);
});
