(function () {
  const STORAGE_KEY = 'kanji.lab.db.v1';
  const { BANK_VERSION, LEVELS, buildQuestionBank } = window.KanjiBank;

  const nowIso = () => new Date().toISOString();

  function makeId(prefix) {
    const bytes = new Uint8Array(6);
    (window.crypto || window.msCrypto).getRandomValues(bytes);
    const hex = [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('');
    return `${prefix}_${hex}`;
  }

  const seedItems = [
    { level: '小4', unit: '小4 熟語サンプル', reading: 'どくしょ', answer: '読書', prompt: '休日に本を読むこと。', example: '読書の時間を決める。', expectedStrokes: 24 },
    { level: '小4', unit: '小4 熟語サンプル', reading: 'としょかん', answer: '図書館', prompt: '本を借りたり読んだりする場所。', example: '図書館で調べる。', expectedStrokes: 31 },
    { level: '小4', unit: '小4 熟語サンプル', reading: 'きぼう', answer: '希望', prompt: 'こうなってほしいと願うこと。', example: '将来への希望を持つ。', expectedStrokes: 18 },
    { level: '小4', unit: '小4 熟語サンプル', reading: 'どりょく', answer: '努力', prompt: '目標に向かって力を尽くすこと。', example: '毎日の努力が実る。', expectedStrokes: 14 },
    { level: '小4', unit: '小4 熟語サンプル', reading: 'けっか', answer: '結果', prompt: 'ものごとの終わりに出る答え。', example: 'テストの結果を見る。', expectedStrokes: 23 },
    { level: '小4', unit: '小4 熟語サンプル', reading: 'げんいん', answer: '原因', prompt: 'そうなったもと。', example: '失敗の原因を考える。', expectedStrokes: 17 },
    { level: '小5', unit: '小5 熟語サンプル', reading: 'かんさつ', answer: '観察', prompt: 'よく見て調べること。', example: '植物を観察する。', expectedStrokes: 31 },
    { level: '小5', unit: '小5 熟語サンプル', reading: 'せつめい', answer: '説明', prompt: 'わかるように話すこと。', example: '理由を説明する。', expectedStrokes: 23 },
    { level: '小5', unit: '小5 熟語サンプル', reading: 'けんこう', answer: '健康', prompt: '体や心の調子がよいこと。', example: '健康に気をつける。', expectedStrokes: 22 },
    { level: '小5', unit: '小5 熟語サンプル', reading: 'れきし', answer: '歴史', prompt: '昔から今までの出来事の流れ。', example: '日本の歴史を学ぶ。', expectedStrokes: 19 },
    { level: '小6', unit: '小6 熟語サンプル', reading: 'せいこう', answer: '成功', prompt: '目的を達成すること。', example: '実験に成功する。', expectedStrokes: 11 },
    { level: '小6', unit: '小6 熟語サンプル', reading: 'せきにん', answer: '責任', prompt: '自分が引き受けて果たすべきこと。', example: '責任を持って行動する。', expectedStrokes: 17 }
  ];

  function levelFromUnit(unit) {
    const text = String(unit || '').trim();
    const match = text.match(/小[1-6]|小学[1-6]年|中学|中[1-3]/);
    if (!match) return '未設定';
    if (match[0].startsWith('小学')) return `小${match[0].match(/[1-6]/)[0]}`;
    if (match[0].startsWith('中')) return '中学';
    return match[0];
  }

  function makeSeedItems() {
    const standard = buildQuestionBank();
    const samples = seedItems.map((item, index) => ({
      id: `sample_${String(index + 1).padStart(3, '0')}`,
      order: standard.length + index + 1,
      tags: ['熟語'],
      createdAt: nowIso(),
      updatedAt: nowIso(),
      ...item
    }));
    return standard.map((item, index) => ({
      ...item,
      order: index + 1,
      createdAt: nowIso(),
      updatedAt: nowIso()
    })).concat(samples);
  }

  const defaultDb = () => ({
    version: 1,
    createdAt: nowIso(),
    settings: {
      appName: 'Kanji Handwriting Lab',
      bankVersion: BANK_VERSION,
      strictness: 'balanced',
      passScore: 58,
      repeatWrongImmediately: true,
      requireTwoPasses: true
    },
    learners: [
      {
        id: 'learner_demo',
        name: 'デモ生徒',
        note: 'まずはこの生徒で動作確認できます',
        createdAt: nowIso()
      }
    ],
    items: makeSeedItems(),
    attempts: [],
    progress: {}
  });

  function migrateDb(db) {
    let changed = false;
    db.settings = db.settings || {};
    db.items = Array.isArray(db.items) ? db.items : [];
    db.learners = Array.isArray(db.learners) ? db.learners : defaultDb().learners;
    db.attempts = Array.isArray(db.attempts) ? db.attempts : [];
    db.progress = db.progress || {};

    delete db.settings.aiGrading;
    delete db.settings.aiModel;

    db.items = db.items.map((item, index) => {
      if (!item.level) changed = true;
      return {
        ...item,
        level: item.level || levelFromUnit(item.unit),
        order: Number.isFinite(item.order) ? item.order : index + 1,
        tags: Array.isArray(item.tags) ? item.tags : [],
        createdAt: item.createdAt || nowIso(),
        updatedAt: item.updatedAt || nowIso()
      };
    });

    if (db.settings.bankVersion !== BANK_VERSION) {
      const existing = new Set(db.items.map((item) => item.id));
      const existingLevelAnswer = new Set(db.items.map((item) => `${item.level}:${item.answer}:${item.reading}`));
      const startOrder = db.items.length + 1;
      const toAdd = makeSeedItems()
        .filter((item) => !existing.has(item.id) && !existingLevelAnswer.has(`${item.level}:${item.answer}:${item.reading}`))
        .map((item, index) => ({ ...item, order: startOrder + index }));
      db.items.push(...toAdd);
      db.settings.bankVersion = BANK_VERSION;
      changed = true;
    }

    return { db, changed };
  }

  function readDb() {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      const fresh = defaultDb();
      writeDb(fresh);
      return fresh;
    }
    let parsed;
    try {
      parsed = JSON.parse(raw);
    } catch (e) {
      console.warn('[db] 破損したストレージを初期化します', e);
      const fresh = defaultDb();
      writeDb(fresh);
      return fresh;
    }
    const { db, changed } = migrateDb(parsed);
    if (changed) writeDb(db);
    return db;
  }

  function writeDb(db) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(db));
    } catch (e) {
      console.warn('[db] ストレージへの書き込みに失敗', e);
    }
    return db;
  }

  function normalizeText(value) {
    return String(value || '').trim();
  }

  function sanitizeItem(input, index = 0) {
    return {
      id: input.id || makeId('item'),
      order: Number.isFinite(input.order) ? input.order : index,
      level: normalizeText(input.level) || levelFromUnit(input.unit),
      unit: normalizeText(input.unit) || '未分類',
      reading: normalizeText(input.reading),
      answer: normalizeText(input.answer),
      prompt: normalizeText(input.prompt),
      example: normalizeText(input.example),
      expectedStrokes: Number(input.expectedStrokes) || null,
      tags: Array.isArray(input.tags) ? input.tags.map(normalizeText).filter(Boolean) : [],
      createdAt: input.createdAt || nowIso(),
      updatedAt: nowIso()
    };
  }

  function parseImportText(text, defaultUnit = '塾テキスト') {
    const rows = String(text || '')
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter((line) => line && !line.startsWith('#'));

    return rows.map((line, index) => {
      const parts = line.includes('\t') ? line.split('\t') : line.split(',');
      const trimmed = parts.map((part) => part.trim());

      if (trimmed.length >= 5) {
        return sanitizeItem({
          unit: trimmed[0] || defaultUnit,
          level: levelFromUnit(trimmed[0] || defaultUnit),
          reading: trimmed[1],
          answer: trimmed[2],
          prompt: trimmed[3],
          example: trimmed[4],
          expectedStrokes: trimmed[5]
        }, index + 1);
      }

      if (trimmed.length === 4) {
        return sanitizeItem({
          unit: defaultUnit,
          level: levelFromUnit(defaultUnit),
          reading: trimmed[0],
          answer: trimmed[1],
          prompt: trimmed[2],
          example: trimmed[3]
        }, index + 1);
      }

      return sanitizeItem({
        unit: defaultUnit,
        level: levelFromUnit(defaultUnit),
        reading: trimmed[0],
        answer: trimmed[1],
        prompt: trimmed[2] || '',
        example: ''
      }, index + 1);
    }).filter((item) => item.reading && item.answer);
  }

  function progressKey(learnerId, itemId) {
    return `${learnerId}:${itemId}`;
  }

  function getProgress(db, learnerId, itemId) {
    const key = progressKey(learnerId, itemId);
    if (!db.progress[key]) {
      db.progress[key] = {
        learnerId,
        itemId,
        attempts: 0,
        correct: 0,
        wrong: 0,
        streak: 0,
        box: 0,
        status: 'new',
        dueAt: nowIso(),
        lastScore: null,
        lastAttemptAt: null
      };
    }
    return db.progress[key];
  }

  function nextDueDate(box) {
    const minutes = [0, 0, 45, 24 * 60, 3 * 24 * 60, 7 * 24 * 60, 14 * 24 * 60];
    const delay = minutes[Math.max(0, Math.min(box, minutes.length - 1))];
    return new Date(Date.now() + delay * 60 * 1000).toISOString();
  }

  function recordAttempt(input) {
    const db = readDb();
    const attempt = {
      id: makeId('attempt'),
      learnerId: input.learnerId,
      itemId: input.itemId,
      mode: input.mode || 'test',
      score: Math.max(0, Math.min(100, Math.round(Number(input.score) || 0))),
      passed: Boolean(input.passed),
      recognition: normalizeText(input.recognition),
      feedback: normalizeText(input.feedback),
      durationMs: Number(input.durationMs) || 0,
      strokeCount: Number(input.strokeCount) || 0,
      gradingMethod: input.gradingMethod || 'shape',
      createdAt: nowIso()
    };

    db.attempts.unshift(attempt);
    db.attempts = db.attempts.slice(0, 2500);

    const progress = getProgress(db, attempt.learnerId, attempt.itemId);
    progress.attempts += 1;
    progress.lastScore = attempt.score;
    progress.lastAttemptAt = attempt.createdAt;

    if (attempt.passed) {
      progress.correct += 1;
      progress.streak += 1;
      progress.box = Math.min(6, progress.box + 1);
      progress.status = progress.streak >= 2 ? 'mastering' : 'learning';
      progress.dueAt = nextDueDate(progress.box);
    } else {
      progress.wrong += 1;
      progress.streak = 0;
      progress.box = 0;
      progress.status = 'review';
      progress.dueAt = nowIso();
    }

    writeDb(db);
    return { attempt, progress };
  }

  function filterItemsByLevel(items, level = 'all') {
    if (!level || level === 'all') return items;
    return items.filter((item) => item.level === level);
  }

  function summarizeLearner(db, learnerId, level = 'all') {
    const itemIds = new Set(filterItemsByLevel(db.items, level).map((item) => item.id));
    const progress = Object.values(db.progress).filter((row) => row.learnerId === learnerId && itemIds.has(row.itemId));
    const attemptedRows = progress.filter((row) => row.attempts > 0);
    const now = new Date();
    const mastered = attemptedRows.filter((row) => row.status === 'mastering').length;
    const review = attemptedRows.filter((row) => row.status === 'review' || new Date(row.dueAt) <= now).length;
    const attempted = new Set(attemptedRows.map((row) => row.itemId)).size;
    const recentAttempts = db.attempts.filter((a) => a.learnerId === learnerId && itemIds.has(a.itemId)).slice(0, 20);
    const accuracy = recentAttempts.length
      ? Math.round(recentAttempts.filter((a) => a.passed).length / recentAttempts.length * 100)
      : null;

    return {
      totalItems: itemIds.size,
      attempted,
      untried: Math.max(0, itemIds.size - attempted),
      mastered,
      review,
      accuracy,
      recentAttempts
    };
  }

  function reviewItems(db, learnerId, onlyWrong = false, level = 'all') {
    const now = new Date();
    return filterItemsByLevel(db.items, level)
      .map((item) => ({ item, progress: getProgress(db, learnerId, item.id) }))
      .filter(({ progress }) => {
        if (onlyWrong) return progress.status === 'review' || progress.wrong > 0;
        return progress.status === 'new' || progress.status === 'review' || new Date(progress.dueAt) <= now;
      })
      .sort((a, b) => {
        const priority = (row) => (row.progress.status === 'review' ? 0 : row.progress.status === 'new' ? 1 : 2);
        return priority(a) - priority(b) || new Date(a.progress.dueAt) - new Date(b.progress.dueAt) || a.item.order - b.item.order;
      })
      .map(({ item, progress }) => ({ ...item, progress }));
  }

  function getBootstrap({ learnerId, level = 'all' } = {}) {
    const db = readDb();
    const useLearnerId = learnerId || db.learners[0]?.id;
    const scopedItems = filterItemsByLevel(db.items, level);
    return {
      settings: db.settings,
      levels: LEVELS,
      learners: db.learners,
      items: scopedItems,
      totalItems: db.items.length,
      units: [...new Set(scopedItems.map((item) => item.unit))],
      summary: useLearnerId ? summarizeLearner(db, useLearnerId, level) : null,
      reviewQueue: useLearnerId ? reviewItems(db, useLearnerId, false, level).slice(0, 30) : []
    };
  }

  function getReview(learnerId, { onlyWrong = false, level = 'all' } = {}) {
    const db = readDb();
    if (!db.learners.some((l) => l.id === learnerId)) {
      throw new Error('生徒が見つかりません');
    }
    return {
      items: reviewItems(db, learnerId, onlyWrong, level),
      summary: summarizeLearner(db, learnerId, level)
    };
  }

  function getReports(learnerId, { level = 'all' } = {}) {
    const db = readDb();
    const summary = summarizeLearner(db, learnerId, level);
    const items = filterItemsByLevel(db.items, level);
    const progressRows = items.map((item) => ({
      item,
      progress: getProgress(db, learnerId, item.id)
    }));
    const weak = progressRows
      .filter((row) => row.progress.wrong > 0 || row.progress.status === 'review')
      .sort((a, b) => b.progress.wrong - a.progress.wrong || a.item.order - b.item.order)
      .slice(0, 20);
    const byUnit = {};
    progressRows.forEach(({ item, progress }) => {
      if (!byUnit[item.unit]) byUnit[item.unit] = { total: 0, tried: 0, mastered: 0, wrong: 0 };
      byUnit[item.unit].total += 1;
      if (progress.attempts) byUnit[item.unit].tried += 1;
      if (progress.status === 'mastering') byUnit[item.unit].mastered += 1;
      byUnit[item.unit].wrong += progress.wrong;
    });
    return { summary, weak, byUnit, attempts: db.attempts.filter((a) => a.learnerId === learnerId).slice(0, 100) };
  }

  function addItem(input) {
    const db = readDb();
    const item = sanitizeItem({ ...input, id: makeId('item'), order: db.items.length + 1 }, db.items.length + 1);
    if (!item.reading || !item.answer) throw new Error('読みと正解漢字は必須です');
    db.items.push(item);
    writeDb(db);
    return item;
  }

  function updateItem(id, patch) {
    const db = readDb();
    const index = db.items.findIndex((item) => item.id === id);
    if (index < 0) throw new Error('問題が見つかりません');
    const updated = sanitizeItem({ ...db.items[index], ...patch, id: db.items[index].id }, db.items[index].order);
    db.items[index] = updated;
    writeDb(db);
    return updated;
  }

  function deleteItem(id) {
    const db = readDb();
    const before = db.items.length;
    db.items = db.items.filter((item) => item.id !== id);
    Object.keys(db.progress).forEach((key) => {
      if (key.endsWith(`:${id}`)) delete db.progress[key];
    });
    db.attempts = db.attempts.filter((attempt) => attempt.itemId !== id);
    writeDb(db);
    return { deleted: before - db.items.length };
  }

  function importItems({ text, unit = '塾テキスト', level } = {}) {
    const db = readDb();
    const items = parseImportText(text, unit);
    const startOrder = db.items.length + 1;
    const imported = items.map((item, index) => ({
      ...item,
      level: level || item.level,
      id: makeId('item'),
      order: startOrder + index,
      createdAt: nowIso(),
      updatedAt: nowIso()
    }));
    db.items.push(...imported);
    writeDb(db);
    return { count: imported.length, items: imported };
  }

  function addLearner({ name, note }) {
    const db = readDb();
    const trimmed = String(name || '').trim();
    if (!trimmed) throw new Error('名前は必須です');
    const learner = {
      id: makeId('learner'),
      name: trimmed,
      note: String(note || '').trim(),
      createdAt: nowIso()
    };
    db.learners.push(learner);
    writeDb(db);
    return learner;
  }

  function updateSettings(patch) {
    const db = readDb();
    const passScore = Number(patch.passScore);
    db.settings = {
      ...db.settings,
      ...patch,
      passScore: Number.isFinite(passScore) ? Math.max(35, Math.min(90, passScore)) : db.settings.passScore
    };
    delete db.settings.aiGrading;
    delete db.settings.aiModel;
    writeDb(db);
    return db.settings;
  }

  function exportItemsCsv({ level = 'all' } = {}) {
    const db = readDb();
    const items = filterItemsByLevel(db.items, level);
    const header = ['level', 'unit', 'reading', 'answer', 'prompt', 'example', 'expectedStrokes'];
    const escape = (value) => `"${String(value ?? '').replace(/"/g, '""')}"`;
    const rows = [header.join(',')].concat(items.map((item) => header.map((key) => escape(item[key])).join(',')));
    return `﻿${rows.join('\n')}`;
  }

  window.KanjiDB = {
    BANK_VERSION,
    LEVELS,
    getBootstrap,
    getReview,
    getReports,
    addItem,
    updateItem,
    deleteItem,
    importItems,
    addLearner,
    updateSettings,
    recordAttempt,
    exportItemsCsv
  };
})();
