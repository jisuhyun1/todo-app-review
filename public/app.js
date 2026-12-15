// 화면 코드: DB 에 직접 접근하지 않고 백엔드 API(/api/...)에만 요청합니다.

// ---------- 도우미 ----------
const $ = (sel) => document.querySelector(sel);

// 안전한 요소 생성 (사용자 입력은 항상 textContent 로 넣음)
function h(tag, attrs = {}, ...children) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === undefined || v === null || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k === 'style') el.style.cssText = v;
    else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const c of children.flat()) {
    if (c === undefined || c === null || c === false) continue;
    el.append(c instanceof Node ? c : document.createTextNode(String(c)));
  }
  return el;
}

async function api(path, { method = 'GET', body } = {}) {
  const res = await fetch('/api' + path, {
    method,
    headers: body ? { 'Content-Type': 'application/json' } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });
  if (res.status === 204) return null;
  const data = await res.json().catch(() => ({}));
  if (res.status === 401) {
    showAuth();
    throw new Error('로그인이 필요해요.');
  }
  if (!res.ok) throw new Error(data.error || '요청에 실패했어요.');
  return data;
}

// ---------- 로그인 (백엔드의 인증 라이브러리 API 호출) ----------
let signUpMode = false;
const AUTH_ERRORS = {
  INVALID_EMAIL_OR_PASSWORD: '이메일 또는 비밀번호가 맞지 않아요.',
  USER_ALREADY_EXISTS: '이미 가입된 이메일이에요.',
  USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL: '이미 가입된 이메일이에요.',
  PASSWORD_TOO_SHORT: '비밀번호는 8자 이상이어야 해요.',
  PASSWORD_TOO_LONG: '비밀번호가 너무 길어요.',
  INVALID_EMAIL: '이메일 형식이 올바르지 않아요.',
};

async function authCall(path, body) {
  const res = await fetch('/api/auth' + path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body || {}),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    if (res.status === 429) throw new Error('시도가 너무 많아요. 잠시 후 다시 해 주세요.');
    throw new Error(AUTH_ERRORS[data.code] || data.message || '요청에 실패했어요.');
  }
  return data;
}

function setAuthMode(signup) {
  signUpMode = signup;
  $('#auth-title').textContent = signup ? '회원가입' : '로그인';
  $('#au-submit').textContent = signup ? '가입하기' : '로그인';
  $('#au-q').textContent = signup ? '이미 계정이 있나요?' : '계정이 없나요?';
  $('#au-switch').textContent = signup ? '로그인' : '회원가입';
  $('#au-name').hidden = !signup;
  $('#au-pw').autocomplete = signup ? 'new-password' : 'current-password';
  $('#au-err').textContent = '';
}

function showAuth() {
  $('#shell').hidden = true;
  $('#auth').hidden = false;
  $('#au-email').focus();
}

function showApp(user) {
  $('#auth').hidden = true;
  $('#shell').hidden = false;
  const name = user.name || user.email;
  $('#user-name').textContent = `${name} 님`;
  $('#user-avatar').textContent = name.trim().charAt(0).toUpperCase();
  loaders[currentTab]();
}

$('#au-switch').addEventListener('click', () => setAuthMode(!signUpMode));
$('#auth-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const err = $('#au-err');
  err.textContent = '';
  const name = $('#au-name').value.trim();
  const email = $('#au-email').value.trim();
  const password = $('#au-pw').value;
  if (signUpMode && !name) return (err.textContent = '이름을 입력해 주세요.');
  if (!email || !$('#au-email').checkValidity()) return (err.textContent = '이메일을 올바르게 입력해 주세요.');
  if (password.length < 8) return (err.textContent = '비밀번호는 8자 이상이어야 해요.');
  $('#au-submit').disabled = true;
  try {
    const data = signUpMode
      ? await authCall('/sign-up/email', { name, email, password })
      : await authCall('/sign-in/email', { email, password });
    $('#auth-form').reset();
    showApp(data.user);
  } catch (ex) {
    err.textContent = ex.message;
  } finally {
    $('#au-submit').disabled = false;
  }
});
['#au-name', '#au-email', '#au-pw'].forEach((s) => $(s).addEventListener('input', () => ($('#au-err').textContent = '')));

$('#logout').addEventListener('click', () =>
  run(async () => {
    await authCall('/sign-out');
    setAuthMode(false);
    showAuth();
  })
);

let toastTimer;
function toast(msg) {
  const t = $('#toast');
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('show'), 2200);
}
async function run(fn) {
  try {
    return await fn();
  } catch (e) {
    toast(e.message);
  }
}

const pad = (n) => String(n).padStart(2, '0');
const ymd = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const parseYmd = (s) => {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y, m - 1, d);
};
const addDays = (s, n) => {
  const d = parseYmd(s);
  d.setDate(d.getDate() + n);
  return ymd(d);
};
const today = () => ymd(new Date());
const minToHm = (m) => `${pad(Math.floor(m / 60))}:${pad(m % 60)}`;
const hmToMin = (s) => {
  const [hh, mm] = s.split(':').map(Number);
  return hh * 60 + mm;
};
const fmtDur = (m) => (m % 60 ? `${Math.floor(m / 60)}시간 ${m % 60}분` : `${m / 60}시간`);
const DOW = ['일', '월', '화', '수', '목', '금', '토'];

// ---------- 왼쪽 메뉴 ----------
const loaders = {};
let currentTab = 'todos';
let currentView = 'today'; // today | week | all | done
let currentTag = null; // 태그 id (태그 메뉴를 눌렀을 때)

const VIEW_TITLES = { today: '오늘', week: '다음 7일', all: '전체', done: '완료' };

function selectNav(btn) {
  document.querySelectorAll('.nav-item').forEach((b) => b.classList.toggle('active', b === btn));
}
function openTab(tab) {
  currentTab = tab;
  document.querySelectorAll('.panel').forEach((p) => (p.hidden = p.id !== 'tab-' + tab));
  loaders[tab]();
}
document.querySelectorAll('.nav-item[data-tab]').forEach((btn) =>
  btn.addEventListener('click', () => {
    selectNav(btn);
    if (btn.dataset.view) {
      currentView = btn.dataset.view;
      currentTag = null;
      resetForm();
    }
    openTab(btn.dataset.tab);
  })
);

// ---------- 할 일 ----------
let editingId = null;
let searchTimer;
let allTodos = [];
let todayIds = new Set();
let allTags = [];
const collapsed = new Set(['완료']); // 접힌 묶음

function dayDiff(due) {
  return Math.round((parseYmd(due) - parseYmd(today())) / 86400000);
}
function dueLabel(t) {
  if (!t.due_date) return null;
  const d = parseYmd(t.due_date);
  const diff = dayDiff(t.due_date);
  const md = `${d.getMonth() + 1}월 ${d.getDate()}일`;
  if (t.is_done) return h('span', { class: 'due' }, md);
  if (diff < 0) return h('span', { class: 'due over' }, `${md} · ${-diff}일 지남`);
  if (diff === 0) return h('span', { class: 'due today' }, '오늘');
  if (diff === 1) return h('span', { class: 'due' }, '내일');
  if (diff < 7) return h('span', { class: 'due' }, `${DOW[d.getDay()]}요일`);
  return h('span', { class: 'due' }, md);
}

async function loadTags() {
  allTags = await api('/tags');
  const nav = $('#tag-nav');
  if (!allTags.length) {
    nav.replaceChildren(h('div', { class: 'empty-tag' }, '아직 태그가 없어요'));
    return;
  }
  nav.replaceChildren(
    ...allTags.map((g) =>
      h(
        'button',
        {
          class: 'nav-item' + (currentTab === 'todos' && currentTag === g.id ? ' active' : ''),
          type: 'button',
          onclick: (e) => {
            selectNav(e.currentTarget);
            currentTag = g.id;
            currentView = 'all';
            resetForm();
            openTab('todos');
          },
        },
        h('span', { class: 'dot', style: `background:${g.color}` }),
        g.name,
        h('span', { class: 'cnt' }, g.count)
      )
    )
  );
}

// 검색어로 거르기 (제목·메모·태그 이름)
function matchesSearch(t, q) {
  if (!q) return true;
  const s = q.toLowerCase();
  return (
    t.title.toLowerCase().includes(s) ||
    t.memo.toLowerCase().includes(s) ||
    t.tags.some((g) => g.name.toLowerCase().includes(s))
  );
}
function inView(t, view) {
  const diff = t.due_date ? dayDiff(t.due_date) : null;
  if (view === 'done') return !!t.is_done;
  if (view === 'today') return todayIds.has(t.id) || (!t.is_done && diff !== null && diff < 0);
  if (view === 'week') return diff !== null && (diff <= 6) && (diff >= 0 || !t.is_done);
  return true;
}

// 날짜별 묶음
function groupOf(t) {
  if (t.is_done) return '완료';
  if (!t.due_date) return currentView === 'today' && todayIds.has(t.id) ? '오늘' : '마감일 없음';
  const diff = dayDiff(t.due_date);
  if (diff < 0) return '지난 마감';
  if (diff === 0) return '오늘';
  if (currentView === 'today' && todayIds.has(t.id)) return '오늘';
  if (diff === 1) return '내일';
  if (diff <= 6) return '이번 주';
  return '나중에';
}
const GROUP_ORDER = ['지난 마감', '오늘', '내일', '이번 주', '나중에', '마감일 없음', '완료'];

function updateCounts() {
  const n = (view) => allTodos.filter((t) => !t.is_done && inView(t, view)).length;
  const set = (id, v) => ($(id).textContent = v || '');
  set('#cnt-today', n('today'));
  set('#cnt-week', n('week'));
  set('#cnt-all', allTodos.filter((t) => !t.is_done).length);
  set('#cnt-done', allTodos.filter((t) => t.is_done).length);
}

function clearFilters() {
  $('#q').value = '';
  if (currentTag) {
    currentTag = null;
    selectNav(document.querySelector(`.nav-item[data-view="${currentView}"]`));
  }
  return run(loadTodos);
}

async function loadTodos() {
  const [todos, todays] = await Promise.all([api('/todos?status=all'), api(`/todos?status=all&today=${today()}`)]);
  allTodos = todos;
  todayIds = new Set(todays.map((t) => t.id));
  updateCounts();
  renderTodos();
}

function renderTodos() {
  const q = $('#q').value.trim();
  const tag = allTags.find((g) => g.id === currentTag);
  const inThisView = allTodos.filter((t) => inView(t, currentView) && (!currentTag || t.tags.some((g) => g.id === currentTag)));
  const shown = inThisView.filter((t) => matchesSearch(t, q));

  // 제목과 부제
  const d = new Date();
  $('#view-title').textContent = tag ? `# ${tag.name}` : VIEW_TITLES[currentView];
  const open = shown.filter((t) => !t.is_done).length;
  $('#view-sub').textContent =
    currentView === 'today' && !tag
      ? `${d.getMonth() + 1}월 ${d.getDate()}일 ${DOW[d.getDay()]}요일 · 남은 할 일 ${open}개`
      : currentView === 'done'
        ? `완료한 할 일 ${shown.length}개`
        : `남은 할 일 ${open}개`;

  // 오늘 화면에서는 새 할 일의 마감일을 오늘로 미리 채움
  if (!editingId && !$('#f-due').value && currentView === 'today' && !tag) $('#f-due').value = today();

  // 검색 때문에 숨겨진 할 일 안내
  const bar = $('#filter-note');
  const hidden = inThisView.length - shown.length;
  if (q && hidden > 0) {
    bar.replaceChildren(
      h('span', {}, `검색어 "${q}"에 맞지 않는 할 일 ${hidden}개가 숨겨져 있어요.`),
      h('button', { type: 'button', class: 'link', onclick: clearFilters }, '검색 지우기')
    );
    bar.hidden = false;
  } else {
    bar.hidden = true;
  }

  const box = $('#todo-groups');
  if (!shown.length) {
    const msg = {
      today: ['오늘 할 일이 없어요', '위 입력칸에 할 일을 적고 Enter를 눌러 보세요.'],
      week: ['앞으로 7일 동안 마감인 할 일이 없어요', '마감일을 정하면 여기에 모여요.'],
      all: ['할 일이 없어요', '위 입력칸에서 첫 할 일을 추가해 보세요.'],
      done: ['아직 완료한 할 일이 없어요', '할 일 앞의 동그라미를 누르면 완료돼요.'],
    }[currentView];
    box.replaceChildren(
      h('div', { class: 'empty-state' }, h('strong', {}, q ? '검색 결과가 없어요' : msg[0]), q ? '다른 검색어로 찾아보세요.' : msg[1])
    );
    return;
  }

  let groups;
  if (currentView === 'done') {
    groups = [['완료', [...shown].sort((a, b) => (b.done_at || '').localeCompare(a.done_at || ''))]];
  } else {
    const map = new Map();
    for (const t of shown) {
      const g = groupOf(t);
      if (!map.has(g)) map.set(g, []);
      map.get(g).push(t);
    }
    groups = GROUP_ORDER.filter((g) => map.has(g)).map((g) => [g, map.get(g)]);
  }

  box.replaceChildren(
    ...groups.map(([name, items]) => {
      const isCollapsed = currentView !== 'done' && collapsed.has(name);
      return h(
        'section',
        {},
        h(
          'button',
          {
            type: 'button',
            class: 'group-head' + (name === '지난 마감' ? ' over' : '') + (isCollapsed ? ' collapsed' : ''),
            'aria-expanded': String(!isCollapsed),
            onclick: () => {
              collapsed.has(name) ? collapsed.delete(name) : collapsed.add(name);
              renderTodos();
            },
          },
          h('span', { class: 'chev', 'aria-hidden': 'true' }, '▼'),
          name,
          h('span', { class: 'n' }, items.length)
        ),
        isCollapsed ? null : h('ul', { class: 'todo-list' }, ...items.map(todoRow))
      );
    })
  );
}

function todoRow(t) {
  return h(
    'li',
    { class: 'todo' + (t.is_done ? ' done' : ''), 'data-id': t.id },
    h('input', {
      type: 'checkbox',
      class: 'check',
      checked: !!t.is_done,
      'aria-label': `${t.title} 완료 표시`,
      onchange: (e) =>
        run(async () => {
          await api(`/todos/${t.id}`, { method: 'PATCH', body: { is_done: e.target.checked } });
          if (e.target.checked) toast('완료! 잘했어요.');
          await loadTodos();
        }),
    }),
    h(
      'div',
      {},
      h('div', { class: 'title' }, t.title),
      t.memo ? h('div', { class: 'memo' }, t.memo) : null,
      t.due_date || t.tags.length
        ? h(
            'div',
            { class: 'meta' },
            dueLabel(t),
            ...t.tags.map((g) => h('span', { class: 'tag' }, h('i', { style: `background:${g.color}` }), g.name))
          )
        : null
    ),
    h(
      'div',
      { class: 'actions' },
      h('button', { type: 'button', onclick: () => startEdit(t), 'aria-label': `${t.title} 수정` }, '수정'),
      h(
        'button',
        {
          type: 'button',
          class: 'del',
          'aria-label': `${t.title} 삭제`,
          onclick: () =>
            run(async () => {
              if (!confirm(`"${t.title}"을(를) 삭제할까요?\n계획 시간표에 잡힌 칸도 함께 지워져요.`)) return;
              await api(`/todos/${t.id}`, { method: 'DELETE' });
              if (editingId === t.id) resetForm();
              toast('삭제했어요.');
              await Promise.all([loadTodos(), loadTags()]);
            }),
        },
        '삭제'
      )
    )
  );
}

function startEdit(t) {
  editingId = t.id;
  $('#f-title').value = t.title;
  $('#f-due').value = t.due_date || '';
  $('#f-tags').value = t.tags.map((g) => g.name).join(', ');
  $('#f-memo').value = t.memo;
  $('#f-submit').textContent = '저장';
  $('#f-cancel').hidden = false;
  $('#todo-form').classList.add('open');
  $('#f-title').focus();
  window.scrollTo({ top: 0, behavior: 'smooth' });
}
function resetForm() {
  editingId = null;
  $('#todo-form').reset();
  $('#todo-form').classList.remove('open');
  $('#f-submit').textContent = '추가';
  $('#f-cancel').hidden = true;
}

$('#todo-form').addEventListener('submit', (e) => {
  e.preventDefault();
  run(async () => {
    if (!$('#f-title').value.trim()) {
      $('#f-title').focus();
      return toast('할 일 제목을 입력해 주세요.');
    }
    const tags = $('#f-tags').value.split(',').map((s) => s.trim()).filter(Boolean);
    // 태그 화면에서 추가하면 그 태그를 자동으로 붙임
    const cur = allTags.find((g) => g.id === currentTag);
    if (!editingId && cur && !tags.some((n) => n.toLowerCase() === cur.name.toLowerCase())) tags.push(cur.name);
    const body = { title: $('#f-title').value, due_date: $('#f-due').value || null, tags, memo: $('#f-memo').value };
    const saved = editingId
      ? await api(`/todos/${editingId}`, { method: 'PATCH', body })
      : await api('/todos', { method: 'POST', body });
    const verb = editingId ? '수정했어요' : '추가했어요';
    resetForm();
    await Promise.all([loadTodos(), loadTags()]);
    // 방금 저장한 할 일을 보여 줌. 지금 화면에 안 맞으면 어디서 볼 수 있는지 알려 줌
    const li = document.querySelector(`#todo-groups li[data-id="${saved.id}"]`);
    if (li) {
      li.scrollIntoView({ behavior: 'smooth', block: 'center' });
      li.classList.add('flash');
      setTimeout(() => li.classList.remove('flash'), 1600);
      toast(`${verb}.`);
    } else {
      toast(`${verb}. 이 화면 조건에 맞지 않아 "전체"에서 볼 수 있어요.`);
    }
  });
});
$('#f-cancel').addEventListener('click', resetForm);
$('#q').addEventListener('input', () => {
  clearTimeout(searchTimer);
  searchTimer = setTimeout(renderTodos, 150);
});

loaders.todos = () => run(async () => {
  await loadTags();
  await loadTodos();
});

// ---------- 시간표 (원형 계획표) ----------
let schedDate = today();
let planCache = [];

const SVGNS = 'http://www.w3.org/2000/svg';
function s(tag, attrs, text) {
  const el = document.createElementNS(SVGNS, tag);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
  if (text !== undefined) el.textContent = text;
  return el;
}
const C = 160;
const ang = (m) => (m / 1440) * 2 * Math.PI - Math.PI / 2;
const pt = (r, m) => [C + r * Math.cos(ang(m)), C + r * Math.sin(ang(m))];
function arcPath(start, end, r1, r2) {
  const e = Math.min(end, start + 1439.9);
  const large = e - start > 720 ? 1 : 0;
  const [x1, y1] = pt(r2, start), [x2, y2] = pt(r2, e), [x3, y3] = pt(r1, e), [x4, y4] = pt(r1, start);
  return `M${x1} ${y1}A${r2} ${r2} 0 ${large} 1 ${x2} ${y2}L${x3} ${y3}A${r1} ${r1} 0 ${large} 0 ${x4} ${y4}Z`;
}

function drawClock(plans, actuals) {
  const svg = $('#clock');
  svg.replaceChildren();
  svg.append(s('circle', { cx: C, cy: C, r: 120, fill: 'none', stroke: 'var(--sky-50)', 'stroke-width': 24 }));
  svg.append(s('circle', { cx: C, cy: C, r: 93, fill: 'none', stroke: 'var(--sky-50)', 'stroke-width': 22 }));
  for (let hr = 0; hr < 24; hr++) {
    const [x1, y1] = pt(134, hr * 60), [x2, y2] = pt(hr % 3 ? 138 : 142, hr * 60);
    svg.append(s('line', { x1, y1, x2, y2, stroke: 'var(--muted)', 'stroke-width': hr % 3 ? 0.5 : 1 }));
    if (hr % 3 === 0) {
      const [tx, ty] = pt(152, hr * 60);
      svg.append(s('text', { x: tx, y: ty, 'text-anchor': 'middle', 'dominant-baseline': 'central', class: 'clock-text' }, `${hr}시`));
    }
  }
  for (const p of plans) {
    const g = s('path', { d: arcPath(p.start_min, p.end_min, 108, 132), fill: 'var(--plan)', stroke: 'var(--surface)', 'stroke-width': 1.5, opacity: p.is_done ? 0.55 : 1 });
    g.append(s('title', {}, `[계획] ${minToHm(p.start_min)}~${minToHm(p.end_min)} ${p.title}`));
    svg.append(g);
  }
  for (const a of actuals) {
    const g = s('path', { d: arcPath(a.start_min, a.end_min, 82, 104), fill: 'var(--actual)', stroke: 'var(--surface)', 'stroke-width': 1.5 });
    g.append(s('title', {}, `[실제] ${minToHm(a.start_min)}~${minToHm(a.end_min)} ${a.title}`));
    svg.append(g);
  }
  if (schedDate === today()) {
    const now = new Date();
    // 현재 시각 표시 (가운데 글자를 가리지 않도록 안쪽 고리 밖에만 그림)
    const nowMin = now.getHours() * 60 + now.getMinutes();
    const [x1, y1] = pt(74, nowMin), [x2, y2] = pt(140, nowMin);
    svg.append(s('line', { x1, y1, x2, y2, stroke: 'var(--danger)', 'stroke-width': 1.5, 'stroke-linecap': 'round' }));
    svg.append(s('circle', { cx: x1, cy: y1, r: 3, fill: 'var(--danger)' }));
  }
  const pm = plans.reduce((a, p) => a + p.end_min - p.start_min, 0);
  const am = actuals.reduce((a, p) => a + p.end_min - p.start_min, 0);
  const d = parseYmd(schedDate);
  svg.append(s('text', { x: C, y: C - 30, 'text-anchor': 'middle', class: 'clock-sub' }, `${d.getMonth() + 1}월 ${d.getDate()}일 (${DOW[d.getDay()]})`));
  svg.append(s('text', { x: C, y: C - 6, 'text-anchor': 'middle', class: 'clock-center' }, `계획 ${fmtDur(pm)}`));
  svg.append(s('text', { x: C, y: C + 16, 'text-anchor': 'middle', class: 'clock-sub' }, `실제 ${fmtDur(am)}`));
}

function blockItem(color, start, end, name, onDelete) {
  return h(
    'li',
    {},
    h('span', { class: 'bar', style: `background:${color}` }),
    h('span', { class: 'time' }, `${minToHm(start)} ~ ${minToHm(end)}`),
    h('span', { class: 'name' }, name),
    h('button', { class: 'link danger', type: 'button', onclick: onDelete }, '삭제')
  );
}

async function loadSchedule() {
  $('#d-date').value = schedDate;
  const [todos, plans, actuals] = await Promise.all([
    api('/todos?status=active'),
    api(`/plan-blocks?date=${schedDate}`),
    api(`/actual-blocks?date=${schedDate}`),
  ]);
  planCache = plans;

  const pSel = $('#p-todo');
  const curTodo = pSel.value;
  pSel.replaceChildren(
    h('option', { value: '' }, todos.length ? '할 일 선택' : '먼저 할 일을 추가하세요'),
    ...todos.map((t) => h('option', { value: t.id }, t.title))
  );
  if (todos.some((t) => String(t.id) === curTodo)) pSel.value = curTodo;

  $('#a-plan').replaceChildren(
    h('option', { value: '' }, '계획과 연결 안 함'),
    ...plans.map((p) => h('option', { value: p.id }, `${minToHm(p.start_min)}~${minToHm(p.end_min)} ${p.title}`))
  );

  const del = (kind, id) => () =>
    run(async () => {
      await api(`/${kind}/${id}`, { method: 'DELETE' });
      await loadSchedule();
    });
  $('#plan-list').replaceChildren(
    ...(plans.length
      ? plans.map((p) => blockItem('var(--plan)', p.start_min, p.end_min, p.title + (p.is_done ? ' (완료)' : ''), del('plan-blocks', p.id)))
      : [h('li', { class: 'muted' }, '계획이 없어요.')])
  );
  $('#actual-list').replaceChildren(
    ...(actuals.length
      ? actuals.map((a) => blockItem('var(--actual)', a.start_min, a.end_min, a.title, del('actual-blocks', a.id)))
      : [h('li', { class: 'muted' }, '기록이 없어요.')])
  );
  drawClock(plans, actuals);
}

$('#a-plan').addEventListener('change', () => {
  const p = planCache.find((x) => String(x.id) === $('#a-plan').value);
  if (!p) return;
  $('#a-start').value = minToHm(p.start_min);
  $('#a-end').value = minToHm(p.end_min % 1440);
  $('#a-title').placeholder = p.title;
});

$('#plan-form').addEventListener('submit', (e) => {
  e.preventDefault();
  run(async () => {
    await api('/plan-blocks', {
      method: 'POST',
      body: { todo_id: Number($('#p-todo').value), date: schedDate, start_min: hmToMin($('#p-start').value), end_min: hmToMin($('#p-end').value) },
    });
    toast('계획을 추가했어요.');
    $('#p-start').value = $('#p-end').value;
    $('#p-end').value = '';
    await loadSchedule();
  });
});

$('#actual-form').addEventListener('submit', (e) => {
  e.preventDefault();
  run(async () => {
    await api('/actual-blocks', {
      method: 'POST',
      body: {
        plan_block_id: $('#a-plan').value ? Number($('#a-plan').value) : null,
        title: $('#a-title').value,
        date: schedDate,
        start_min: hmToMin($('#a-start').value),
        end_min: hmToMin($('#a-end').value),
      },
    });
    toast('기록했어요.');
    $('#actual-form').reset();
    $('#a-title').placeholder = '실제로 한 일';
    await loadSchedule();
  });
});

const setDate = (d) => {
  schedDate = d;
  run(loadSchedule);
};
$('#d-prev').addEventListener('click', () => setDate(addDays(schedDate, -1)));
$('#d-next').addEventListener('click', () => setDate(addDays(schedDate, 1)));
$('#d-today').addEventListener('click', () => setDate(today()));
$('#d-date').addEventListener('change', (e) => e.target.value && setDate(e.target.value));

loaders.schedule = () => run(loadSchedule);

// ---------- 이행률 ----------
const mondayOf = (s0) => {
  const d = parseYmd(s0);
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return ymd(d);
};
let weekStart = mondayOf(today());
let monthStart = today().slice(0, 8) + '01';

function metrics(stat) {
  const m = (label, value) => h('div', { class: 'metric' }, h('div', { class: 'label' }, label), h('div', { class: 'value' }, value));
  return [
    m('이행률', stat.rate === null ? '–' : `${stat.rate}%`),
    m('완료 / 계획', `${stat.done} / ${stat.planned}`),
    m('계획 시간', fmtDur(stat.plan_minutes)),
    m('실제 기록 시간', fmtDur(stat.actual_minutes)),
  ];
}
const rateOf = (row) => (row && row.planned ? Math.round((row.done / row.planned) * 100) : null);

async function loadWeek() {
  const end = addDays(weekStart, 6);
  const a = parseYmd(weekStart), b = parseYmd(end);
  $('#w-label').textContent = `${a.getMonth() + 1}/${a.getDate()} ~ ${b.getMonth() + 1}/${b.getDate()}`;
  const stat = await api(`/stats?from=${weekStart}&to=${end}`);
  $('#w-metrics').replaceChildren(...metrics(stat));
  const byDay = new Map(stat.daily.map((r) => [r.day, r]));
  const cols = [];
  for (let i = 0; i < 7; i++) {
    const day = addDays(weekStart, i);
    const row = byDay.get(day);
    const r = rateOf(row);
    cols.push(
      h(
        'div',
        { class: 'bar-col', title: row ? `${row.done}/${row.planned} 완료` : '계획 없음' },
        h('span', { class: 'pct' }, r === null ? '–' : `${r}%`),
        h('div', { class: 'fill' + (r === null ? ' none' : ''), style: `height:${r === null ? 2 : Math.max(2, r * 1.2)}px` }),
        h('span', { class: 'day' + (day === today() ? ' today' : '') }, DOW[parseYmd(day).getDay()])
      )
    );
  }
  $('#w-bars').replaceChildren(...cols);
}

async function loadMonth() {
  const first = parseYmd(monthStart);
  const last = new Date(first.getFullYear(), first.getMonth() + 1, 0);
  $('#m-label').textContent = `${first.getFullYear()}년 ${first.getMonth() + 1}월`;
  const stat = await api(`/stats?from=${monthStart}&to=${ymd(last)}`);
  $('#m-metrics').replaceChildren(...metrics(stat));
  const byDay = new Map(stat.daily.map((r) => [r.day, r]));
  const cells = ['월', '화', '수', '목', '금', '토', '일'].map((d) => h('div', { class: 'dow' }, d));
  const lead = (first.getDay() + 6) % 7;
  for (let i = 0; i < lead; i++) cells.push(h('div'));
  for (let d = 1; d <= last.getDate(); d++) {
    const day = ymd(new Date(first.getFullYear(), first.getMonth(), d));
    const row = byDay.get(day);
    const r = rateOf(row);
    const lv = r === null ? '' : r < 25 ? 'lv1' : r < 50 ? 'lv2' : r < 75 ? 'lv3' : 'lv4';
    cells.push(
      h(
        'div',
        { class: `cell ${lv}${day === today() ? ' today' : ''}`, title: row ? `${row.done}/${row.planned} 완료` : '계획 없음' },
        h('span', { class: 'n' }, d),
        h('span', { class: 'r' }, r === null ? '' : `${r}%`)
      )
    );
  }
  $('#m-cal').replaceChildren(...cells);
}

$('#w-prev').addEventListener('click', () => { weekStart = addDays(weekStart, -7); run(loadWeek); });
$('#w-next').addEventListener('click', () => { weekStart = addDays(weekStart, 7); run(loadWeek); });
const shiftMonth = (n) => {
  const d = parseYmd(monthStart);
  monthStart = ymd(new Date(d.getFullYear(), d.getMonth() + n, 1));
  run(loadMonth);
};
$('#m-prev').addEventListener('click', () => shiftMonth(-1));
$('#m-next').addEventListener('click', () => shiftMonth(1));

loaders.stats = () => run(() => Promise.all([loadWeek(), loadMonth()]));

// ---------- 시작: 로그인 상태 확인 ----------
(async () => {
  const session = await fetch('/api/auth/get-session')
    .then((r) => (r.ok ? r.json() : null))
    .catch(() => null);
  if (session && session.user) showApp(session.user);
  else showAuth();
})();
