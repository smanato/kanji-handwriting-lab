const state = {
  settings: null,
  levels: [],
  learners: [],
  items: [],
  totalItems: 0,
  units: [],
  summary: null,
  reviewQueue: [],
  currentLearnerId: localStorage.getItem('kanji.currentLearner') || '',
  selectedLevel: localStorage.getItem('kanji.selectedLevel') || 'all',
  testLimit: localStorage.getItem('kanji.testLimit') || '10',
  view: 'dashboard',
  session: null,
  report: null,
  itemSearch: ''
};

const testLimitOptions = [
  { id: '10', label: '10問' },
  { id: '20', label: '20問' },
  { id: '50', label: '50問' },
  { id: 'all', label: '全部' }
];

const titles = {
  dashboard: 'ホーム',
  study: '学習編',
  test: 'テスト編',
  admin: '教材管理',
  report: '成績'
};

const $ = (selector) => document.querySelector(selector);
const $$ = (selector) => [...document.querySelectorAll(selector)];

function toast(message) {
  const box = $('#toast');
  box.textContent = message;
  box.hidden = false;
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => {
    box.hidden = true;
  }, 2600);
}

function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, (char) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#039;'
  }[char]));
}

function currentLearner() {
  return state.learners.find((learner) => learner.id === state.currentLearnerId) || state.learners[0] || null;
}

function loadBootstrap() {
  const data = window.KanjiDB.getBootstrap({
    learnerId: state.currentLearnerId,
    level: state.selectedLevel
  });
  state.settings = data.settings;
  state.levels = data.levels || [];
  state.learners = data.learners;
  state.items = data.items;
  state.totalItems = data.totalItems || data.items.length;
  state.units = data.units;
  if (!state.currentLearnerId && data.learners[0]) state.currentLearnerId = data.learners[0].id;
  if (!state.learners.some((learner) => learner.id === state.currentLearnerId) && state.learners[0]) {
    state.currentLearnerId = state.learners[0].id;
  }
  state.summary = data.summary;
  state.reviewQueue = data.reviewQueue;
  localStorage.setItem('kanji.currentLearner', state.currentLearnerId || '');
  localStorage.setItem('kanji.selectedLevel', state.selectedLevel || 'all');
  render();
}

function switchView(view) {
  state.view = view;
  $('#viewTitle').textContent = titles[view];
  $$('.nav-item').forEach((button) => button.classList.toggle('is-active', button.dataset.view === view));
  $$('.view').forEach((section) => section.classList.toggle('is-active', section.id === `view-${view}`));
  if (view === 'report') loadReport();
  if (view === 'study' && !state.session) prepareStudy();
  if (view === 'test' && !state.session) prepareTest(false);
}

function render() {
  renderLearnerSelect();
  renderLevelTabs();
  renderTestLimitTabs();
  renderDashboard();
  renderAdmin();
  if (state.view === 'report') renderReport();
  if (state.session?.mode === 'study') renderStudy();
  if (state.session?.mode === 'test') renderTest();
}

function currentLevelLabel() {
  const found = state.levels.find((level) => level.id === state.selectedLevel);
  return found?.label || 'すべて';
}

function renderLevelTabs() {
  const root = $('#levelTabs');
  if (!root) return;
  root.innerHTML = (state.levels.length ? state.levels : [{ id: 'all', label: 'すべて', short: '全' }]).map((level) => `
    <button class="level-tab ${level.id === state.selectedLevel ? 'is-active' : ''}" data-level="${level.id}" type="button">
      <span>${escapeHtml(level.short || level.label)}</span>
      ${escapeHtml(level.label)}
    </button>
  `).join('');
}

function renderTestLimitTabs() {
  const root = $('#testLimitTabs');
  if (!root) return;
  root.innerHTML = testLimitOptions.map((option) => `
    <button class="limit-tab ${option.id === state.testLimit ? 'is-active' : ''}" data-test-limit="${option.id}" type="button">
      ${escapeHtml(option.label)}
    </button>
  `).join('');
}

function sessionLimit(count) {
  if (state.testLimit === 'all') return count;
  const limit = Number(state.testLimit);
  return Number.isFinite(limit) ? Math.min(count, limit) : Math.min(count, 10);
}

function renderLearnerSelect() {
  const select = $('#learnerSelect');
  select.innerHTML = state.learners.map((learner) => `
    <option value="${learner.id}" ${learner.id === state.currentLearnerId ? 'selected' : ''}>
      ${escapeHtml(learner.name)}
    </option>
  `).join('');
}

function renderDashboard() {
  const summary = state.summary || {};
  const accuracy = summary.accuracy == null ? '-' : `${summary.accuracy}%`;
  $('#statGrid').innerHTML = [
    { label: `${currentLevelLabel()}の問題`, value: summary.totalItems ?? state.items.length, unit: '問', icon: '冊', tone: 'ink' },
    { label: '未着手', value: summary.untried ?? 0, unit: '問', icon: '新', tone: 'blue' },
    { label: '復習待ち', value: summary.review ?? 0, unit: '問', icon: '要', tone: 'red' },
    { label: '直近正答率', value: accuracy, unit: '', icon: '率', tone: 'green' }
  ].map((stat) => `
    <div class="stat-card tone-${stat.tone}">
      <div class="stat-icon" aria-hidden="true">${stat.icon}</div>
      <span>${stat.label}</span>
      <strong>${stat.value}${stat.unit}</strong>
    </div>
  `).join('');

  $('#queueList').innerHTML = state.reviewQueue.length ? state.reviewQueue.slice(0, 8).map((item) => `
    <article class="queue-row">
      <div class="queue-kanji" aria-hidden="true">${escapeHtml(item.answer)}</div>
      <div>
        <strong>${escapeHtml(item.reading)}</strong>
        <div class="queue-prompt">${escapeHtml(item.prompt || item.example || '')}</div>
        <div class="meta">
          <span class="tag">${escapeHtml(item.unit)}</span>
          <span class="tag">${escapeHtml(item.level || '未設定')}</span>
          ${item.progress?.status === 'review' ? '<span class="tag red">間違い復習</span>' : '<span class="tag blue">出題予定</span>'}
        </div>
      </div>
      <button class="button small icon-button" data-single-test="${item.id}" type="button" title="出題" aria-label="出題">
        <span aria-hidden="true">→</span>
      </button>
    </article>
  `).join('') : '<div class="empty">今すぐ復習すべき問題はありません。新しい問題を登録するか、通常テストを始めてください。</div>';

  $('#settingsBox').innerHTML = `
    <div class="settings-list">
      <label class="range-row setting-card">
        <span>
          <strong>合格ライン</strong><br>
          <small>${state.settings?.passScore ?? 58} 点以上</small>
        </span>
        <input id="passScoreRange" type="range" min="40" max="82" value="${state.settings?.passScore ?? 58}">
      </label>
      <label class="switch-row setting-card">
        <span>
          <strong>即時リトライ</strong><br>
          <small>間違いを後ろに追加</small>
        </span>
        <input class="toggle-input" id="repeatWrongToggle" type="checkbox" ${state.settings?.repeatWrongImmediately ? 'checked' : ''}>
      </label>
    </div>
  `;
}

function filteredItems() {
  const q = state.itemSearch.trim();
  if (!q) return state.items;
  return state.items.filter((item) => [item.level, item.unit, item.reading, item.answer, item.prompt, item.example].join(' ').includes(q));
}

function renderAdmin() {
  $('#learnerList').innerHTML = state.learners.map((learner) => `
    <article class="learner-row">
      <div>
        <strong>${escapeHtml(learner.name)}</strong>
        <div class="hint">${escapeHtml(learner.note || 'メモなし')}</div>
      </div>
      <button class="button small" data-select-learner="${learner.id}" type="button">選択</button>
    </article>
  `).join('');

  const items = filteredItems();
  $('#itemsTable').innerHTML = items.length ? items.map((item) => `
    <article class="item-row">
      <div class="item-kanji" aria-hidden="true">${escapeHtml(item.answer)}</div>
      <div class="item-main">
        <div class="item-unit">${escapeHtml(item.unit)}</div>
        <strong>${escapeHtml(item.reading)}</strong>
        <div class="item-prompt">${escapeHtml(item.prompt || item.example || '')}</div>
      </div>
      <button class="button small icon-button danger-soft" data-delete-item="${item.id}" type="button" title="削除" aria-label="削除">
        <span aria-hidden="true">×</span>
      </button>
    </article>
  `).join('') : '<div class="empty">問題がありません。塾テキストから読み・正解・例文を貼り付けてください。</div>';
}

function persistSettings(patch) {
  state.settings = window.KanjiDB.updateSettings({ ...state.settings, ...patch });
  loadBootstrap();
  toast('採点設定を保存しました');
}

function prepareStudy() {
  const sorted = state.items.slice().sort((a, b) => a.order - b.order);
  const queue = sorted.slice(0, sessionLimit(sorted.length));
  if (!queue.length) return toast('学習できる問題がありません');
  state.session = {
    mode: 'study',
    queue,
    index: 0,
    startedAt: Date.now(),
    currentGrade: null,
    grading: false,
    savedStrokes: [],
    wrongSeen: 0,
    passSeen: 0,
    finished: false
  };
  switchView('study');
  renderStudy();
}

function prepareTest(onlyWrong) {
  const learner = currentLearner();
  if (!learner) return toast('先に生徒を追加してください');
  const data = window.KanjiDB.getReview(learner.id, {
    onlyWrong: Boolean(onlyWrong),
    level: state.selectedLevel || 'all'
  });
  const sourceItems = data.items.length ? data.items : (onlyWrong ? [] : state.items);
  if (!sourceItems.length) {
    toast(onlyWrong ? '間違い復習の問題はありません' : '出題できる問題がありません');
    return;
  }
  const queue = sourceItems.slice(0, sessionLimit(sourceItems.length)).map((item) => ({ ...item, retry: 0 }));
  state.summary = data.summary;
  state.session = {
    mode: 'test',
    queue,
    availableCount: sourceItems.length,
    limit: state.testLimit,
    index: 0,
    startedAt: Date.now(),
    currentGrade: null,
    grading: false,
    finished: false,
    wrongSeen: 0,
    passSeen: 0
  };
  switchView('test');
  renderTest();
}

function singleItemSession(itemId) {
  const item = state.items.find((row) => row.id === itemId);
  if (!item) return;
  state.session = {
    mode: 'test',
    queue: [{ ...item, retry: 0 }],
    index: 0,
    startedAt: Date.now(),
    currentGrade: null,
    grading: false,
    finished: false,
    wrongSeen: 0,
    passSeen: 0
  };
  switchView('test');
  renderTest();
}

function sessionProgressHtml(session) {
  const total = session.queue.length || 1;
  const current = Math.min(session.index + 1, total);
  const completedCurrent = session.mode === 'test' && session.currentGrade ? 1 : 0;
  const percent = Math.round(((session.index + completedCurrent) / total) * 100);
  return `
    <div class="progress-box">
      <p class="eyebrow">Progress</p>
      <h3><span>${current}</span> / ${total}</h3>
      <div class="meter" aria-hidden="true"><span style="width:${percent}%"></span></div>
      <div class="meta">
        <span class="tag blue">正解 ${session.passSeen || 0}</span>
        <span class="tag red">再出題 ${session.wrongSeen || 0}</span>
      </div>
    </div>
  `;
}

function renderStudy() {
  const root = $('#studyWorkbench');
  const session = state.session?.mode === 'study' ? state.session : null;
  if (!session || session.finished) {
    root.innerHTML = finishedHtml('学習編が終わりました', '覚えた漢字はテスト編で確認できます。');
    return;
  }

  const item = session.queue[session.index];
  if (!item) {
    session.finished = true;
    renderStudy();
    return;
  }

  const grade = session.currentGrade;
  const gradeButtonClass = grade ? 'button secondary full' : 'button primary full hero-action';
  const nextButtonClass = grade ? 'button primary full hero-action' : 'button secondary full';
  root.innerHTML = `
    <div class="session-shell study-shell">
      <div class="question-panel">
        <div class="prompt-card">
          <p class="eyebrow">${escapeHtml(item.unit)}</p>
          <div class="reading">${escapeHtml(item.reading)}</div>
          <p class="prompt-text">${escapeHtml(item.prompt || item.example || '読みを見て漢字を書きます。')}</p>
        </div>
        <div class="study-focus-card">
          <div>
            <p class="eyebrow">正解</p>
            <strong>${escapeHtml(item.answer)}</strong>
          </div>
          <div class="study-readout">
            <span>読み</span>
            <b>${escapeHtml(item.reading)}</b>
          </div>
        </div>
        ${studyPadHtml(session)}
      </div>
      <aside class="side-panel study-side">
        ${sessionProgressHtml(session)}
        ${grade ? gradeHtml(grade, item) : `
          <div class="feedback-box calm">
            <p class="eyebrow">Study Check</p>
            <h3>書いたら採点できます。</h3>
          </div>
        `}
        <div class="study-action-card">
          <button class="${gradeButtonClass}" data-study-grade type="button" ${session.grading || session.submitting ? 'disabled' : ''}>
            <span aria-hidden="true">○</span>${session.grading ? '採点中' : grade ? 'もう一度採点' : '採点する'}
          </button>
          <button class="${nextButtonClass}" data-study-pass type="button" ${session.submitting ? 'disabled' : ''}>
            <span aria-hidden="true">→</span>次の漢字へ
          </button>
          <button class="button secondary full" data-study-repeat type="button" ${session.submitting ? 'disabled' : ''}>
            <span aria-hidden="true">↻</span>もう一回出す
          </button>
          <button class="button ghost full" id="endSession" type="button">終了</button>
        </div>
      </aside>
    </div>
  `;
  mountPad('studyPad', session.savedStrokes);
}

function studyPadHtml(session) {
  const disabled = session?.submitting || session?.grading ? 'disabled' : '';
  const hasGrade = Boolean(session?.currentGrade);
  return `
    <div class="pad-shell study-pad-shell">
      <div class="pad-toolbar">
        <strong>練習キャンバス</strong>
        <div class="pad-actions">
          <button class="button small" data-pad-undo="studyPad" type="button"><span aria-hidden="true">↶</span>一画戻す</button>
          <button class="button small" data-pad-clear="studyPad" type="button"><span aria-hidden="true">⌫</span>消す</button>
          <button class="button small primary" data-study-grade type="button" ${disabled}><span aria-hidden="true">○</span>${hasGrade ? '再採点' : '採点'}</button>
        </div>
      </div>
      <canvas class="writing-pad" id="studyPad" width="960" height="520"></canvas>
      <div class="study-bottom-actions">
        <button class="button primary full" data-study-grade type="button" ${disabled}><span aria-hidden="true">○</span>${session?.grading ? '採点中' : hasGrade ? 'もう一度採点' : '採点する'}</button>
        <button class="${hasGrade ? 'button primary full' : 'button secondary full'}" data-study-pass type="button" ${disabled}><span aria-hidden="true">→</span>次の漢字へ</button>
        <button class="button secondary full" data-study-repeat type="button" ${disabled}><span aria-hidden="true">↻</span>もう一回出す</button>
      </div>
    </div>
  `;
}

function padHtml(id, label) {
  return `
    <div class="pad-shell">
      <div class="pad-toolbar">
        <strong>${label}</strong>
        <div class="pad-actions">
          <button class="button small" data-pad-undo="${id}" type="button"><span aria-hidden="true">↶</span>一画戻す</button>
          <button class="button small" data-pad-clear="${id}" type="button"><span aria-hidden="true">⌫</span>消す</button>
        </div>
      </div>
      <canvas class="writing-pad" id="${id}" width="960" height="520"></canvas>
    </div>
  `;
}

function renderTest() {
  const root = $('#testWorkbench');
  const session = state.session?.mode === 'test' ? state.session : null;
  if (!session || session.finished) {
    root.innerHTML = finishedHtml('テスト完了', '間違えた問題は復習待ちに残ります。ホームから「間違いだけ」を押すと再開できます。');
    return;
  }

  const item = session.queue[session.index];
  if (!item) {
    session.finished = true;
    loadBootstrap();
    renderTest();
    return;
  }

  const grade = session.currentGrade;
  root.innerHTML = `
    <div class="session-shell">
      <div class="question-panel">
        <div class="prompt-card">
          <p class="eyebrow">${escapeHtml(item.unit)}</p>
          <div class="reading">${escapeHtml(item.reading)}</div>
          <p class="prompt-text">${escapeHtml(item.prompt || item.example || '読みを見て、下に漢字を書いてください。')}</p>
        </div>
        ${padHtml('testPad', '解答キャンバス')}
      </div>
      <aside class="side-panel">
        ${sessionProgressHtml(session)}
        ${grade ? gradeHtml(grade, item) : `
          <div class="feedback-box calm">
            <p class="eyebrow">Test</p>
            <h3>書けたら採点します。</h3>
          </div>
        `}
        ${grade ? '<button class="button primary full" id="nextTestItem" type="button"><span aria-hidden="true">→</span>次へ</button>' : `<button class="button primary full hero-action" id="gradeButton" type="button" ${session.grading ? 'disabled' : ''}><span aria-hidden="true">○</span>${session.grading ? '採点中' : '採点する'}</button>`}
        <button class="button ghost full" id="endSession" type="button">終了</button>
      </aside>
    </div>
  `;
  mountPad('testPad');
}

function gradeHtml(grade, item) {
  const passed = grade.passed;
  return `
    <div class="feedback-box ${passed ? 'pass' : 'fail'}">
      <p class="eyebrow">形状チェック</p>
      <div class="score-mark">
        <strong>${passed ? '○' : '×'}</strong>
        <span>${grade.score}<small>点</small></span>
      </div>
      <p>${escapeHtml(grade.feedback || '')}</p>
      <div class="answer-reveal">
        <strong>${escapeHtml(item.answer)}</strong>
      </div>
    </div>
  `;
}

function finishedHtml(title, text) {
  return `
    <div class="panel">
      <p class="eyebrow">Finished</p>
      <h2>${title}</h2>
      <p class="hint">${text}</p>
      <div class="quick-actions">
        <button class="button primary" data-view-jump="dashboard" type="button"><span aria-hidden="true">⌂</span>ホームへ</button>
        <button class="button danger" id="startWrongTestAgain" type="button"><span aria-hidden="true">!</span>間違いだけ続ける</button>
      </div>
    </div>
  `;
}

class WritingPad {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.strokes = [];
    this.current = null;
    this.resize();
    this.bind();
    this.redraw();
  }

  resize() {
    const rect = this.canvas.getBoundingClientRect();
    const dpr = Math.max(1, window.devicePixelRatio || 1);
    this.canvas.width = Math.round(rect.width * dpr);
    this.canvas.height = Math.round(rect.height * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.width = rect.width;
    this.height = rect.height;
  }

  bind() {
    this.canvas.addEventListener('pointerdown', (event) => {
      this.canvas.setPointerCapture(event.pointerId);
      this.current = [this.point(event)];
      this.redraw();
    });
    this.canvas.addEventListener('pointermove', (event) => {
      if (!this.current) return;
      this.current.push(this.point(event));
      this.redraw();
    });
    const finish = () => {
      if (this.current?.length) this.strokes.push(this.current);
      this.current = null;
      this.redraw();
    };
    this.canvas.addEventListener('pointerup', finish);
    this.canvas.addEventListener('pointercancel', finish);
  }

  point(event) {
    const rect = this.canvas.getBoundingClientRect();
    return { x: event.clientX - rect.left, y: event.clientY - rect.top };
  }

  clear() {
    this.strokes = [];
    this.current = null;
    this.redraw();
  }

  undo() {
    this.strokes.pop();
    this.redraw();
  }

  redraw() {
    const ctx = this.ctx;
    ctx.clearRect(0, 0, this.width, this.height);
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = '#202124';
    ctx.lineWidth = Math.max(9, Math.min(16, this.width / 48));
    [...this.strokes, this.current].filter(Boolean).forEach((stroke) => {
      ctx.beginPath();
      stroke.forEach((point, index) => {
        if (index === 0) ctx.moveTo(point.x, point.y);
        else ctx.lineTo(point.x, point.y);
      });
      ctx.stroke();
    });
    ctx.restore();
  }
}

function cloneStrokes(strokes) {
  return (strokes || []).map((stroke) => stroke.map((point) => ({ ...point })));
}

function mountPad(id, strokes = []) {
  const canvas = document.getElementById(id);
  if (!canvas) return;
  state.pad = new WritingPad(canvas);
  if (strokes.length) {
    state.pad.strokes = cloneStrokes(strokes);
    state.pad.redraw();
  }
}

function allPoints(strokes) {
  return strokes.flat();
}

function strokeBounds(strokes) {
  const points = allPoints(strokes);
  if (!points.length) return null;
  const xs = points.map((p) => p.x);
  const ys = points.map((p) => p.y);
  return {
    minX: Math.min(...xs),
    minY: Math.min(...ys),
    maxX: Math.max(...xs),
    maxY: Math.max(...ys)
  };
}

function offscreen(width, height) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  return canvas;
}

function drawNormalizedStrokes(strokes, width, height) {
  const canvas = offscreen(width, height);
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, width, height);
  const bounds = strokeBounds(strokes);
  if (!bounds) return canvas;
  const pad = 18;
  const sourceW = Math.max(1, bounds.maxX - bounds.minX);
  const sourceH = Math.max(1, bounds.maxY - bounds.minY);
  const scale = Math.min((width - pad * 2) / sourceW, (height - pad * 2) / sourceH);
  const offsetX = (width - sourceW * scale) / 2 - bounds.minX * scale;
  const offsetY = (height - sourceH * scale) / 2 - bounds.minY * scale;
  ctx.strokeStyle = '#000';
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.lineWidth = 12;
  strokes.forEach((stroke) => {
    ctx.beginPath();
    stroke.forEach((point, index) => {
      const x = point.x * scale + offsetX;
      const y = point.y * scale + offsetY;
      if (index === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.stroke();
  });
  return canvas;
}

function drawTarget(answer, width, height) {
  const canvas = offscreen(width, height);
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, width, height);
  ctx.fillStyle = '#000';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const count = Math.max(1, [...answer].length);
  const fontSize = count <= 1 ? 210 : Math.min(150, Math.floor(width / (count * 0.8)));
  ctx.font = `700 ${fontSize}px "BIZ UDPMincho", "Yu Mincho", serif`;
  ctx.fillText(answer, width / 2, height / 2 + fontSize * 0.04);
  return canvas;
}

function toMask(canvas, cols = 64, rows = 40) {
  const small = offscreen(cols, rows);
  const ctx = small.getContext('2d');
  ctx.drawImage(canvas, 0, 0, cols, rows);
  const data = ctx.getImageData(0, 0, cols, rows).data;
  const mask = new Uint8Array(cols * rows);
  for (let i = 0; i < cols * rows; i += 1) {
    const r = data[i * 4];
    const g = data[i * 4 + 1];
    const b = data[i * 4 + 2];
    mask[i] = (r + g + b) / 3 < 205 ? 1 : 0;
  }
  return { mask, cols, rows };
}

function dilate(maskObj, radius = 1) {
  const { mask, cols, rows } = maskObj;
  const out = new Uint8Array(mask.length);
  for (let y = 0; y < rows; y += 1) {
    for (let x = 0; x < cols; x += 1) {
      const idx = y * cols + x;
      if (!mask[idx]) continue;
      for (let dy = -radius; dy <= radius; dy += 1) {
        for (let dx = -radius; dx <= radius; dx += 1) {
          const nx = x + dx;
          const ny = y + dy;
          if (nx >= 0 && nx < cols && ny >= 0 && ny < rows) out[ny * cols + nx] = 1;
        }
      }
    }
  }
  return { mask: out, cols, rows };
}

function count(mask) {
  return mask.reduce((sum, bit) => sum + bit, 0);
}

function intersection(a, b) {
  let total = 0;
  for (let i = 0; i < a.length; i += 1) if (a[i] && b[i]) total += 1;
  return total;
}

function maskBounds(maskObj) {
  const { mask, cols, rows } = maskObj;
  let minX = cols;
  let minY = rows;
  let maxX = -1;
  let maxY = -1;
  for (let y = 0; y < rows; y += 1) {
    for (let x = 0; x < cols; x += 1) {
      if (!mask[y * cols + x]) continue;
      minX = Math.min(minX, x);
      minY = Math.min(minY, y);
      maxX = Math.max(maxX, x);
      maxY = Math.max(maxY, y);
    }
  }
  if (maxX < 0) return null;
  return { minX, minY, maxX, maxY, width: maxX - minX + 1, height: maxY - minY + 1 };
}

function calculateClientGrade(item, pad) {
  const strokes = pad?.strokes || [];
  const pointCount = allPoints(strokes).length;
  if (pointCount < 8) {
    return {
      score: 0,
      passed: false,
      recognition: '',
      feedback: 'まだほとんど書かれていません。大きく書いてから採点してください。',
      signals: { pointCount, strokeCount: strokes.length }
    };
  }

  const width = 320;
  const height = 220;
  const userCanvas = drawNormalizedStrokes(strokes, width, height);
  const targetCanvas = drawTarget(item.answer, width, height);
  const user = toMask(userCanvas);
  const target = toMask(targetCanvas);
  const userDilated = dilate(user, 2);
  const targetDilated = dilate(target, 2);
  const userCount = count(user.mask);
  const targetCount = count(target.mask);
  const coverage = targetCount ? intersection(target.mask, userDilated.mask) / targetCount : 0;
  const precision = userCount ? intersection(user.mask, targetDilated.mask) / userCount : 0;
  const ub = maskBounds(user);
  const tb = maskBounds(target);
  const sizeScore = ub && tb
    ? Math.max(0, 1 - (Math.abs(ub.width - tb.width) / Math.max(tb.width, 1) + Math.abs(ub.height - tb.height) / Math.max(tb.height, 1)) / 2)
    : 0;
  const expected = Number(item.expectedStrokes) || null;
  const strokeScore = expected
    ? Math.max(0.45, 1 - Math.abs(strokes.length - expected) / Math.max(expected, 8))
    : 0.86;
  const score = Math.round(100 * (coverage * 0.52 + precision * 0.3 + sizeScore * 0.12 + strokeScore * 0.06));
  const passScore = state.settings?.passScore ?? 58;
  const passed = score >= passScore;
  let feedback = '全体の形は近いです。';
  if (!passed && coverage < 0.48) feedback = '部品や線が足りない可能性があります。正解を見て、空いている部分を確認しましょう。';
  else if (!passed && precision < 0.42) feedback = '余分な線や位置ずれがありそうです。字を少し大きく、中心に書いてみましょう。';
  else if (!passed) feedback = 'あと少しです。字の横幅と高さを正解に近づけてみましょう。';

  return {
    score,
    passed,
    recognition: item.answer,
    feedback,
    signals: {
      coverage: Number(coverage.toFixed(3)),
      precision: Number(precision.toFixed(3)),
      sizeScore: Number(sizeScore.toFixed(3)),
      strokeScore: Number(strokeScore.toFixed(3)),
      strokeCount: strokes.length,
      pointCount
    }
  };
}

function gradeCurrent() {
  const session = state.session;
  const item = session?.queue[session.index];
  if (!session || !item || session.grading) return;
  session.grading = true;
  const clientGrade = calculateClientGrade(item, state.pad);
  try {
    const finalGrade = {
      provider: 'shape',
      score: clientGrade.score,
      passed: clientGrade.passed,
      recognition: clientGrade.recognition,
      feedback: clientGrade.feedback
    };
    session.currentGrade = finalGrade;
    window.KanjiDB.recordAttempt({
      learnerId: state.currentLearnerId,
      itemId: item.id,
      mode: 'test',
      score: finalGrade.score,
      passed: finalGrade.passed,
      recognition: finalGrade.recognition,
      feedback: finalGrade.feedback,
      strokeCount: clientGrade.signals?.strokeCount || 0,
      gradingMethod: 'shape',
      durationMs: Date.now() - session.startedAt
    });
    if (finalGrade.passed) session.passSeen += 1;
    else {
      session.wrongSeen += 1;
      if (state.settings?.repeatWrongImmediately) {
        session.queue.push({ ...item, retry: (item.retry || 0) + 1 });
      }
    }
  } catch (error) {
    toast(error.message);
  } finally {
    session.grading = false;
    renderTest();
  }
}

function gradeStudyCurrent() {
  const session = state.session;
  const item = session?.queue[session.index];
  if (!session || !item || session.grading || session.submitting) return;
  const strokes = cloneStrokes(state.pad?.strokes || []);
  const clientGrade = calculateClientGrade(item, { strokes });
  session.savedStrokes = strokes;
  session.grading = true;
  renderStudy();
  try {
    session.currentGrade = {
      provider: 'shape',
      score: clientGrade.score,
      passed: clientGrade.passed,
      recognition: clientGrade.recognition,
      feedback: clientGrade.feedback
    };
  } catch (error) {
    toast(error.message);
  } finally {
    session.grading = false;
    renderStudy();
  }
}

function nextTestItem() {
  const session = state.session;
  if (!session) return;
  session.index += 1;
  session.currentGrade = null;
  session.startedAt = Date.now();
  if (session.index >= session.queue.length) session.finished = true;
  renderTest();
}

function rememberStudy(passed) {
  const session = state.session;
  const item = session?.queue[session.index];
  if (!session || !item || session.submitting) return;
  const grade = session.currentGrade;
  const strokes = cloneStrokes(session.savedStrokes?.length ? session.savedStrokes : state.pad?.strokes || []);
  const finalPassed = passed && grade ? grade.passed : passed;
  const score = grade && passed ? grade.score : (passed ? 80 : 30);
  const feedback = grade?.feedback || (passed ? '学習編で次へ進みました' : '学習編でもう一回にしました');
  session.submitting = true;
  renderStudy();
  try {
    window.KanjiDB.recordAttempt({
      learnerId: state.currentLearnerId,
      itemId: item.id,
      mode: 'study',
      score,
      passed: finalPassed,
      recognition: grade?.recognition || item.answer,
      feedback,
      strokeCount: strokes.length,
      gradingMethod: grade?.provider || 'self',
      durationMs: Date.now() - session.startedAt
    });
    if (finalPassed) session.passSeen += 1;
    else {
      session.wrongSeen += 1;
      session.queue.push(item);
    }
    session.index += 1;
    session.startedAt = Date.now();
    session.currentGrade = null;
    session.savedStrokes = [];
    session.submitting = false;
    if (session.index >= session.queue.length) session.finished = true;
    renderStudy();
  } catch (error) {
    session.submitting = false;
    toast(error.message);
    renderStudy();
  }
}

function loadReport() {
  const learner = currentLearner();
  if (!learner) return;
  state.report = window.KanjiDB.getReports(learner.id, { level: state.selectedLevel || 'all' });
  renderReport();
}

function renderReport() {
  const root = $('#reportGrid');
  const report = state.report;
  if (!report) {
    root.innerHTML = '<div class="empty">成績を読み込み中です。</div>';
    return;
  }
  const byUnit = Object.entries(report.byUnit || {});
  root.innerHTML = `
    <div class="panel">
      <p class="eyebrow">Summary</p>
      <h2>${escapeHtml(currentLearner()?.name || '')} / ${escapeHtml(currentLevelLabel())}</h2>
      <div class="stat-grid" style="margin-top:14px">
        <div class="stat-card"><span>挑戦済み</span><strong>${report.summary.attempted}問</strong></div>
        <div class="stat-card"><span>復習待ち</span><strong>${report.summary.review}問</strong></div>
        <div class="stat-card"><span>定着中</span><strong>${report.summary.mastered}問</strong></div>
        <div class="stat-card"><span>直近正答率</span><strong>${report.summary.accuracy ?? '-'}%</strong></div>
      </div>
    </div>
    <div class="panel">
      <p class="eyebrow">Weak Points</p>
      <h2>間違いが多い漢字</h2>
      <div class="queue-list" style="margin-top:14px">
        ${report.weak.length ? report.weak.map(({ item, progress }) => `
          <article class="weak-row">
            <div>
              <strong>${escapeHtml(item.answer)}</strong>
              <div>${escapeHtml(item.reading)} / ${escapeHtml(item.unit)}</div>
            </div>
            <span class="tag red">${progress.wrong}回</span>
          </article>
        `).join('') : '<div class="empty">まだ苦手問題はありません。</div>'}
      </div>
    </div>
    <div class="panel" style="grid-column:1 / -1">
      <p class="eyebrow">Units</p>
      <h2>単元別の進み具合</h2>
      <div class="bar-list" style="margin-top:14px">
        ${byUnit.map(([unit, row]) => {
          const percent = row.total ? Math.round(row.mastered / row.total * 100) : 0;
          return `
            <div class="bar-row">
              <header><strong>${escapeHtml(unit)}</strong><span>${row.mastered}/${row.total} 定着 / 間違い ${row.wrong}</span></header>
              <div class="bar"><span style="width:${percent}%"></span></div>
            </div>
          `;
        }).join('')}
      </div>
    </div>
  `;
}

function downloadCsv() {
  const csv = window.KanjiDB.exportItemsCsv({ level: state.selectedLevel || 'all' });
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = 'kanji_items.csv';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function bindEvents() {
  document.addEventListener('click', (event) => {
    const nav = event.target.closest('[data-view]');
    if (nav) switchView(nav.dataset.view);

    const levelButton = event.target.closest('[data-level]');
    if (levelButton) {
      state.selectedLevel = levelButton.dataset.level;
      state.session = null;
      state.report = null;
      loadBootstrap();
      if (state.view === 'report') loadReport();
    }

    const limitButton = event.target.closest('[data-test-limit]');
    if (limitButton) {
      state.testLimit = limitButton.dataset.testLimit;
      localStorage.setItem('kanji.testLimit', state.testLimit);
      renderTestLimitTabs();
    }

    const jump = event.target.closest('[data-view-jump]');
    if (jump) switchView(jump.dataset.viewJump);

    if (event.target.closest('#refreshButton') || event.target.closest('#reloadQueue')) loadBootstrap();
    if (event.target.closest('#startStudy')) prepareStudy();
    if (event.target.closest('#startDueTest')) prepareTest(false);
    if (event.target.closest('#startWrongTest') || event.target.closest('#startWrongTestAgain')) prepareTest(true);
    if (event.target.closest('#gradeButton')) gradeCurrent();
    if (event.target.closest('[data-study-grade]')) gradeStudyCurrent();
    if (event.target.closest('#nextTestItem')) nextTestItem();
    if (event.target.closest('#endSession')) {
      if (state.session) {
        state.session.finished = true;
        if (state.session.mode === 'study') renderStudy();
        else renderTest();
      }
      loadBootstrap();
    }
    if (event.target.closest('[data-study-pass]')) rememberStudy(true);
    if (event.target.closest('[data-study-repeat]')) rememberStudy(false);

    const single = event.target.closest('[data-single-test]');
    if (single) singleItemSession(single.dataset.singleTest);

    const selectLearner = event.target.closest('[data-select-learner]');
    if (selectLearner) {
      state.currentLearnerId = selectLearner.dataset.selectLearner;
      loadBootstrap();
      toast('生徒を切り替えました');
    }

    const deleteItem = event.target.closest('[data-delete-item]');
    if (deleteItem && confirm('この問題を削除しますか？')) {
      try {
        window.KanjiDB.deleteItem(deleteItem.dataset.deleteItem);
        loadBootstrap();
        toast('問題を削除しました');
      } catch (error) {
        toast(error.message);
      }
    }

    const exportButton = event.target.closest('#exportItemsButton');
    if (exportButton) {
      event.preventDefault();
      downloadCsv();
    }

    const undo = event.target.closest('[data-pad-undo]');
    if (undo) state.pad?.undo();
    const clear = event.target.closest('[data-pad-clear]');
    if (clear) {
      state.pad?.clear();
      if (state.session?.mode === 'study') {
        state.session.currentGrade = null;
        state.session.savedStrokes = [];
        renderStudy();
      }
    }
  });

  $('#learnerSelect').addEventListener('change', (event) => {
    state.currentLearnerId = event.target.value;
    state.session = null;
    loadBootstrap();
    if (state.view === 'report') loadReport();
  });

  $('#importForm').addEventListener('submit', (event) => {
    event.preventDefault();
    const unit = $('#importUnit').value;
    const text = $('#importText').value;
    try {
      const result = window.KanjiDB.importItems({ unit, text });
      loadBootstrap();
      toast(`${result.count}問を追加しました`);
    } catch (error) {
      toast(error.message);
    }
  });

  $('#learnerForm').addEventListener('submit', (event) => {
    event.preventDefault();
    const name = $('#learnerName').value;
    const note = $('#learnerNote').value;
    try {
      const learner = window.KanjiDB.addLearner({ name, note });
      state.currentLearnerId = learner.id;
      $('#learnerName').value = '';
      $('#learnerNote').value = '';
      loadBootstrap();
      toast('生徒を追加しました');
    } catch (error) {
      toast(error.message);
    }
  });

  $('#itemSearch').addEventListener('input', (event) => {
    state.itemSearch = event.target.value;
    renderAdmin();
  });

  document.addEventListener('input', (event) => {
    if (event.target.id === 'passScoreRange') {
      const value = Number(event.target.value);
      state.settings.passScore = value;
      renderDashboard();
      clearTimeout(bindEvents.scoreTimer);
      bindEvents.scoreTimer = setTimeout(() => persistSettings({ passScore: value }), 450);
    }
  });

  document.addEventListener('change', (event) => {
    if (event.target.id === 'repeatWrongToggle') persistSettings({ repeatWrongImmediately: event.target.checked });
  });

  window.addEventListener('resize', () => {
    if (state.pad) {
      const strokes = state.pad.strokes;
      state.pad.resize();
      state.pad.strokes = strokes;
      state.pad.redraw();
    }
  });
}

bindEvents();
try {
  loadBootstrap();
} catch (error) {
  toast(error.message);
}
