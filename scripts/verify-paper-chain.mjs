#!/usr/bin/env node
/**
 * 数学「抽卷 → 交卷 → 判分 → 错题回填」链路验收脚本。
 *
 * 它做的是 App 在这一条链路上做的**同一串请求**（同一批 URL、同一份载荷形状），
 * 用来在改后端或改 api/client.ts 之后快速确认链路没断——比手动在模拟器里点一遍快，
 * 也比只跑 `npx tsc --noEmit` 强（类型对不代表契约对）。
 *
 * 用法：
 *   node scripts/verify-paper-chain.mjs                 # 读 .env.local + 同级 study-pad-server/.env
 *   STUDY_API_URL=... STUDY_API_KEY=... \
 *   STUDY_USERNAME=... STUDY_PASSWORD=... \
 *     node scripts/verify-paper-chain.mjs               # 显式给凭据（连云上时）
 *   node scripts/verify-paper-chain.mjs --redraw        # 顺带验一次「作废并重抽」
 *
 * 变量刻意加 STUDY_ 前缀：Windows 自带 %USERNAME%，直接读 USERNAME
 * 会拿到系统登录名（实测 401 用户名或密码错误，排查成本极高）。
 *
 * 只读业务库之外不做任何清理：会真的写进当前登录账号的学习数据
 * （一张卷 + 一份成绩 + 若干练习错题），跑完可在 App 错题本里看到。
 */
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');
const ANSWER_FIELDS = ['answer', 'answerRaw', 'explanation', 'audioScript'];

// App 侧 api/client.ts 的 PAPER_MIX 保持一致：本期不做多选。
const PAPER_MIX = { single: 0.45, judge: 0.25, fill: 0.2, essay: 0.1, multi: 0 };

function readEnv(file, only) {
  try {
    const out = {};
    for (const line of readFileSync(file, 'utf8').split(/\r?\n/)) {
      const match = /^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$/.exec(line);
      if (!match) continue;
      const [, key, raw] = match;
      if (only && !only.includes(key)) continue;
      out[key] = raw.trim().replace(/^["']|["']$/g, '');
    }
    return out;
  } catch {
    return {};
  }
}

const appEnv = readEnv(join(root, '.env.local'), [
  'EXPO_PUBLIC_API_URL',
  'EXPO_PUBLIC_API_KEY',
]);
const serverEnv = readEnv(join(root, '..', 'study-pad-server', '.env'), [
  'ADMIN_USERNAME',
  'ADMIN_PASSWORD',
]);

const baseUrl = (
  process.env.STUDY_API_URL ||
  appEnv.EXPO_PUBLIC_API_URL ||
  ''
).replace(/\/$/, '');
const apiKey = process.env.STUDY_API_KEY || appEnv.EXPO_PUBLIC_API_KEY || '';
const username = process.env.STUDY_USERNAME || serverEnv.ADMIN_USERNAME || '';
const password = process.env.STUDY_PASSWORD || serverEnv.ADMIN_PASSWORD || '';

if (!baseUrl || !apiKey || !username || !password) {
  console.error(
    '缺少配置：需要 STUDY_API_URL / STUDY_API_KEY / STUDY_USERNAME / STUDY_PASSWORD\n' +
      '（本机默认读 .env.local 与 ../study-pad-server/.env）',
  );
  process.exit(1);
}

let token = '';
let seq = 0;
const trace = [];

async function call(method, path, body, options = {}) {
  const headers = { 'X-API-Key': apiKey };
  if (token && options.auth !== false) headers.Authorization = `Bearer ${token}`;
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  const response = await fetch(baseUrl + path, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await response.text();
  let parsed = null;
  try {
    parsed = text ? JSON.parse(text) : null;
  } catch {
    parsed = text;
  }
  trace.push(`${method} ${path} → ${response.status}`);
  if (!response.ok && !options.allowFail) {
    const message =
      (parsed && typeof parsed === 'object' && parsed.message) || `HTTP ${response.status}`;
    throw new Error(`${method} ${path} 失败 ${response.status}：${JSON.stringify(message)}`);
  }
  return { status: response.status, body: parsed };
}

function check(label, fn) {
  seq += 1;
  try {
    fn();
    console.log(`  ${String(seq).padStart(2, '0')} ✓ ${label}`);
  } catch (error) {
    console.log(`  ${String(seq).padStart(2, '0')} ✗ ${label}\n     ${error.message}`);
    process.exitCode = 1;
    throw error;
  }
}

/** 交卷答案的构造规则与 App 的 papers/logic.buildSubmitAnswers 一致。 */
function toGiven(question, correctAnswer) {
  if (question.type === 'single' || question.type === 'multi')
    return correctAnswer ? { letters: correctAnswer.letters } : { letters: [question.options?.[0]?.key ?? 'A'] };
  if (question.type === 'judge')
    return correctAnswer ? { correct: correctAnswer.correct } : { correct: true };
  if (question.type === 'fill')
    return correctAnswer
      ? { text: correctAnswer.blanks.join('、') }
      : { text: '未定' };
  return null;
}

console.log(`\n数学链路验收 → ${baseUrl}`);

// 先探一次连通性：地址写错（例如局域网 IP 变了）时报一句人话，
// 而不是抛一个 [TypeError: fetch failed]。
try {
  await call('GET', '/health', undefined, { auth: false });
} catch (error) {
  console.error(
    `连不上 ${baseUrl}/health：${error.message}\n` +
      '确认后端已启动（pnpm start:prod），且这里的地址就是它监听的地址。',
  );
  process.exit(1);
}

// 1) 登录：App 的家长页做的第一件事
const login = await call('POST', '/auth/login', { username, password }, { auth: false });
token = login.body.token;
check('登录拿到 64 位十六进制 token', () =>
  assert.match(String(token), /^[a-f0-9]{64}$/),
);

// 2) 能力探测：src/config.ts 的 refreshCapabilities
const [subjects, me] = await Promise.all([
  call('GET', '/subjects').then((r) => r.body),
  call('GET', '/auth/me').then((r) => r.body),
]);
check('subjects 里有启用的 math', () =>
  assert.ok(subjects.items.some((item) => item.code === 'math' && item.enabled)),
);
check('账号带年级册次', () => {
  assert.ok(Number.isInteger(me.grade) && me.grade >= 1 && me.grade <= 6);
  assert.ok([1, 2].includes(me.volume));
});

// 3) 抽卷：进数学 tab 时那一次调用
const scope = { course: 'math', grade: me.grade, volume: me.volume };
const drawn = await call('POST', '/papers/draw', { ...scope, mix: PAPER_MIX });
const paperCode = drawn.body.paper.code;
const questions = drawn.body.items;
check('抽到卷且题目非空', () => {
  assert.ok(paperCode, '没有卷号');
  assert.ok(questions.length > 0, '卷里没有题');
});
check('抽卷响应不下发答案与解析', () => {
  for (const item of questions)
    for (const field of ANSWER_FIELDS)
      assert.equal(
        item[field],
        undefined,
        `${item.code} 泄漏了 ${field}`,
      );
});

const again = await call('POST', '/papers/draw', { ...scope, mix: PAPER_MIX });
check('同日重复抽卷返回同一张卷（reused）', () => {
  assert.equal(again.body.reused, true);
  assert.equal(again.body.paper.code, paperCode);
});

// 4) 交卷：整卷一次提交。故意全按「正确答案」交，除了第一道客观题故意交错，
//    这样能同时验证判分的两条分支。
const manage = await call('GET', `/papers/${paperCode}?view=manage`);
const answersByKey = new Map(manage.body.items.map((item) => [item.code, item]));
let sabotaged = false;
const answers = questions.map((question) => {
  const stored = answersByKey.get(question.code);
  const correctAnswer = stored?.answer ?? null;
  const gradable =
    question.type !== 'essay' &&
    correctAnswer &&
    (correctAnswer.letters?.length ||
      typeof correctAnswer.correct === 'boolean' ||
      correctAnswer.blanks?.length);
  const shouldMiss = gradable && !sabotaged;
  if (shouldMiss) sabotaged = true;
  const given = toGiven(question, shouldMiss ? null : correctAnswer);
  const payload = { code: question.code, answer: given };
  if (question.type === 'essay') {
    payload.answer = null;
    payload.self = { passed: true };
  } else if (!given) {
    payload.answer = null;
    payload.self = { passed: true };
  }
  return payload;
});

const submissionId = `verify-${paperCode}-${Date.now().toString(36)}`;
const graded = await call('POST', `/papers/${paperCode}/submit`, {
  submissionId,
  answers,
});
check('交卷成功并带回逐题结果', () => {
  assert.equal(graded.body.results.length, questions.length);
  assert.equal(graded.body.reused, false);
});
check('判分口径：只有那道故意交错的题判错', () => {
  const wrong = graded.body.results.filter(
    (item) => item.gradable && !item.correct,
  );
  assert.equal(wrong.length, 1, JSON.stringify(wrong.map((i) => i.code)));
  assert.equal(graded.body.correct, graded.body.total - 1);
});
check('交卷结果里带正确答案与解析（此时才允许下发）', () => {
  const item = graded.body.results.find((entry) => entry.gradable);
  assert.ok(item.answer, '缺少答案字段');
  assert.ok(
    item.explanation === null || typeof item.explanation === 'string',
  );
});
check('essay / 无答案题不参与自动判分', () => {
  const skipped = graded.body.results.filter((item) => !item.gradable);
  for (const item of skipped) assert.equal(item.correct, false);
  assert.equal(graded.body.skipped, skipped.length);
});

const replay = await call('POST', `/papers/${paperCode}/submit`, {
  submissionId,
  answers: [{ code: questions[0].code, answer: null }],
});
check('重放同一 submissionId 返回同一份成绩（不重判）', () => {
  assert.equal(replay.body.reused, true);
  assert.equal(replay.body.correct, graded.body.correct);
  assert.deepEqual(
    replay.body.results.map((item) => item.correct),
    graded.body.results.map((item) => item.correct),
  );
});
const secondAttempt = await call('POST', `/papers/${paperCode}/submit`, {
  submissionId: `${submissionId}-b`,
  answers,
});
check('换提交号也不能覆盖已有成绩', () => {
  assert.equal(secondAttempt.body.reused, true);
  assert.equal(secondAttempt.body.submissionId, submissionId);
});

// 5) App 侧后续的两次上行：练习记录 + 错题回填
const stamp = Date.now();
const session = await call('POST', '/sessions/batch', {
  sessions: [
    {
      id: `${paperCode}-${stamp}`,
      date: new Date().toISOString().slice(0, 10),
      contentId: paperCode,
      title: `数学 · ${me.grade}年级${me.volume === 2 ? '下' : '上'}册`,
      subject: 'math',
      skill: 'quiz',
      correct: graded.body.correct,
      total: graded.body.total,
      shortTotal: graded.body.skipped,
      shortPassed: graded.body.skipped,
      createdAt: stamp,
    },
  ],
});
check('数学练习记录可上行（subject=math, skill=quiz）', () =>
  assert.equal(session.body.inserted, 1),
);

const wrongOne = graded.body.results.find((item) => item.gradable && !item.correct);
const wrongQuestion = questions.find((item) => item.code === wrongOne?.code);
const errorPayload = {
  id: `q:${wrongOne.code}`,
  kind: 'question',
  subject: 'math',
  questionCode: wrongOne.code,
  unit: (wrongQuestion?.unit || '').slice(0, 32),
  cause: '待分析',
  sourceLabel: `数学 · ${me.grade}年级${me.volume === 2 ? '下' : '上'}册`,
  createdAt: new Date().toISOString(),
  skill: 'practice',
  prompt: wrongQuestion?.stem.slice(0, 4000),
  explanation: wrongOne.explanation ?? '',
};
if (wrongQuestion?.type === 'fill') {
  errorPayload.questionKind = 'fill';
  errorPayload.acceptable = wrongOne.answer?.blanks ?? [];
} else {
  errorPayload.questionKind = 'choice';
  errorPayload.options =
    wrongQuestion?.type === 'judge'
      ? ['√ 对', '× 错']
      : (wrongQuestion?.options ?? []).map((option) => option.text);
  const key =
    wrongQuestion?.type === 'judge'
      ? wrongOne.answer?.correct
        ? 'T'
        : 'F'
      : wrongOne.answer?.letters?.[0];
  const keys =
    wrongQuestion?.type === 'judge'
      ? ['T', 'F']
      : (wrongQuestion?.options ?? []).map((option) => option.key);
  errorPayload.answerIndex = keys.indexOf(key);
}
const error = await call('POST', '/errors', errorPayload);
check('practice 错题可上行并挂住题源编号', () => {
  assert.equal(error.status, 200);
});
const listed = await call('GET', '/errors?subject=math');
const back = listed.body.find((item) => item.id === errorPayload.id);
check('错题读回来时 skill=practice 且带 questionCode', () => {
  assert.ok(back, '错题没出现在列表里');
  assert.equal(back.skill, 'practice');
  assert.equal(back.questionCode, wrongOne.code);
  assert.ok(
    typeof back.answerIndex === 'number' || Array.isArray(back.acceptable),
    '错题必须带可比对的答案，否则重做永远判错',
  );
});

// 6) 快照与统计口径
const snapshot = await call('GET', '/snapshot');
check('快照带回这张卷的练习记录', () =>
  assert.ok(
    snapshot.body.sessions.some((item) => item.contentId === paperCode),
  ),
);
const stats = await call('GET', '/stats?days=366');
check('服务端 stats 把数学算进小测口径', () => {
  assert.equal(typeof stats.body.quizAccuracy, 'number');
  assert.ok(stats.body.errorsTotal >= 1);
});

if (process.argv.includes('--redraw')) {
  const forced = await call('POST', '/papers/draw', {
    ...scope,
    mix: PAPER_MIX,
    redraw: true,
  });
  check('--redraw：抽出一张新卷并作废旧卷', () => {
    assert.equal(forced.body.reused, false);
    assert.notEqual(forced.body.paper.code, paperCode);
  });
  const oldAgain = await call('GET', `/papers/${paperCode}`);
  check('作废的旧卷成绩仍可读', () =>
    assert.equal(oldAgain.body.paper.status, 'void'),
  );
}

console.log(`\n卷 ${paperCode}：判分 ${graded.body.correct}/${graded.body.total}，自评 ${graded.body.skipped} 题`);
console.log(`请求 ${trace.length} 次，全部断言通过${process.exitCode ? '（有失败项）' : ''}\n`);
