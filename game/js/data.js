/* ============================================================
 * 智能选号 · 数据与算法
 * 生肖号码图 + 历史分析 + AI 加权摇号
 * ============================================================ */
'use strict';

/* ---------------- 生肖 ---------------- */
/* 地支顺序，子=0 */
const ZODIACS = ['鼠','牛','虎','兔','龙','蛇','马','羊','猴','鸡','狗','猪'];
/* 与子(0)的偏移：马=6 */
const Z_OFFSET = { '鼠':0,'牛':1,'虎':2,'兔':3,'龙':4,'蛇':5,'马':6,'羊':7,'猴':8,'鸡':9,'狗':10,'猪':11 };

/* 天干地支算年份生肖
 * 4 AD = 甲子年，生肖鼠
 */
function yearZodiac(year) {
  const idx = ((year - 4) % 12 + 12) % 12;
  return ZODIACS[idx];
}

/* 生成某年 49 个号 → 生肖映射
 * 规则：本命年生肖 extra（多1个号，49），其他 4 个号
 * 号码 i (1-49) 的生肖：
 *   本命年 offset = Z_OFFSET[本命]
 *   (i - 1 - extra) % 12 的生肖
 * 更通用：号码 i 归属生肖 = ((i - 1 - extra + offset) % 12)
 * 其中 extra = 本命年 ? 1 : 0
 * 验证 2026 马 extra=1, offset=6:
 *   01: (0-1+6)%12=5 蛇 ✗ 应该是蛇？
 *   用户图：01 是蛇，13、25、37、49 是马
 *   所以 01-12 是蛇龙兔虎牛鼠猪狗鸡猴羊马？不对
 *
 * 正确对应（用户图 2026）：
 * 马: 01,13,25,37,49  ← 马占了 01 和 49（extra 前后各蹭）
 * 蛇: 02,14,26,38
 * 龙: 03,15,27,39
 * 兔: 04,16,28,40
 * 虎: 05,17,29,41
 * 牛: 06,18,30,42
 * 鼠: 07,19,31,43
 * 猪: 08,20,32,44
 * 狗: 09,21,33,45
 * 鸡: 10,22,34,46
 * 猴: 11,23,35,47
 * 羊: 12,24,36,48
 *
 * 规律：从 01 开始，马是 01,13,25,37,49
 * 下一个蛇 02,14,26,38（少一个因为 50 不存在）
 * 即：i 的生肖 = ZODIACS[(Z_OFFSET[ben] + (i-1)) % 12]
 * 验证 2026 马 offset=6:
 *   i=1: (6+0)%12=6 马 ✓
 *   i=2: (6+1)%12=7 羊 ✗ 应该是蛇
 *
 * 另一种：从马开始倒序？01=马，02=蛇（马前一位）
 *   i=1 马, 2 蛇, 3 龙, 4 兔, 5 虎, 6 牛, 7 鼠, 8 猪, 9 狗, 10 鸡, 11 猴, 12 羊, 13 马
 *   生肖序：马蛇龙兔虎牛鼠猪狗鸡猴羊 循环
 *   即 Z = ZODIACS[(6 - (i-1)) % 12]
 *   i=1: 6 马 ✓
 *   i=2: 5 蛇 ✓
 *   i=7: 0 鼠 ✓
 *   i=8: 11 猪 ✓
 *   i=13: (6-12)%12=6 马 ✓
 *   i=49: (6-48)%12 = (6-48+60)%12=18%12=6 马 ✓
 *   i=48: (6-47+60)%12=19%12=7 羊 ✓
 * 完美！
 */
function buildMap(year) {
  const ben = yearZodiac(year);
  const off = Z_OFFSET[ben];
  const map = {}; // num -> zodiac
  const byZ = {}; // zodiac -> [nums]
  ZODIACS.forEach(z => byZ[z] = []);
  for (let i = 1; i <= 49; i++) {
    const z = ZODIACS[((off - (i - 1)) % 12 + 12) % 12];
    map[i] = z;
    byZ[z].push(i);
  }
  return { year, ben, map, byZ };
}

/* ---------------- 历史开奖 ---------------- */
/* 默认内置用户提供的 310-319 + 补充一期
 * t: 特码
 */
let DEFAULT_HISTORY = (typeof YEAR_HISTORY !== "undefined" && YEAR_HISTORY.length) ? YEAR_HISTORY.slice() : [];

/* ---------------- 存储 ---------------- */
const KEY = 'lucky_pick_v1';
function loadData() {
  try {
    const r = localStorage.getItem(KEY);
    if (r) return JSON.parse(r);
  } catch (e) {}
  return { history: DEFAULT_HISTORY.slice(), picks: [] };
}
function saveData(d) {
  try { localStorage.setItem(KEY, JSON.stringify(d)); } catch (e) {}
}

/* ============================================================
 * 分析引擎
 * ============================================================ */
function analyze(history, year) {
  const M = buildMap(year);
  const all = []; // 所有出现的号（含特码，特码权重高）
  const te = [];  // 特码序列（旧→新）
  const ping = []; // 正码
  for (const h of history) {
    te.push(h.t);
    all.push(h.t);
    // partial 记录只有特码（正码未知），不计入正码统计
    if (!h.partial) {
      for (const n of h.nums) { all.push(n); ping.push(n); }
    }
  }
  // 特码序列 新→旧（history[0] 是最新）
  const teNew = te;

  /* 1. 频率 */
  const freq = Array(50).fill(0);
  const teFreq = Array(50).fill(0);
  for (const n of all) freq[n]++;
  for (const n of te) teFreq[n]++;

  /* 2. 遗漏（从最新往回找） */
  const miss = Array(50).fill(history.length); // 默认全部遗漏
  const teMiss = Array(50).fill(history.length);
  // history[0] 是最新
  for (let i = 0; i < history.length; i++) {
    if (!history[i].partial) {
      for (const n of history[i].nums) {
        if (miss[n] === history.length) miss[n] = i;
      }
    }
    if (teMiss[history[i].t] === history.length) teMiss[history[i].t] = i;
  }
  // 出现过的 miss 是“隔了几期再出现”，0 = 上期刚出
  // 再转成遗漏期数：如果 miss=0 表示上期出了（遗漏0），miss=5 表示5期没出
  // 上面逻辑：i=0 最新，第一次遇到就是遗漏 i
  // 没出现的保持 history.length

  /* 3. 尾数 */
  const tailFreq = Array(10).fill(0);
  const teTailFreq = Array(10).fill(0);
  for (const n of all) tailFreq[n % 10]++;
  for (const n of te) teTailFreq[n % 10]++;

  /* 4. 生肖 */
  const zFreq = {};
  const teZFreq = {};
  ZODIACS.forEach(z => { zFreq[z] = 0; teZFreq[z] = 0; });
  for (const n of all) zFreq[M.map[n]]++;
  for (const n of te) teZFreq[M.map[n]]++;

  /* 5. 大小 / 奇偶 / 质合 */
  // 大 25-49 小 1-24
  // 特码序列分析
  let teBig = 0, teOdd = 0, tePrime = 0;
  const isP = n => [2,3,5,7,11,13,17,19,23,29,31,37,41,43,47].includes(n);
  for (const n of te) {
    if (n >= 25) teBig++;
    if (n % 2) teOdd++;
    if (isP(n)) tePrime++;
  }
  const teBigR = te.length ? teBig / te.length : 0.5;
  const teOddR = te.length ? teOdd / te.length : 0.5;
  const tePrimeR = te.length ? tePrime / te.length : 0.3;

  /* 6. 连号 / 邻号 */
  // 最近一期特码 ±1、±12
  const lastT = history[0] ? history[0].t : 25;
  const lastNums = history[0] ? history[0].nums.concat([history[0].t]) : [];

  /* 7. 特码周期：某号隔 k 期重复 */
  const repeatGap = {};
  for (let i = 1; i < teNew.length; i++) {
    for (let j = 0; j < i; j++) {
      if (teNew[j] === teNew[i]) {
        repeatGap[teNew[i]] = i - j;
        break;
      }
    }
  }

  /* 8. 尾数连续 */
  const lastTails = teNew.slice(0, 5).map(n => n % 10);

  /* 9. 生肖连出 */
  const lastZ = teNew.slice(0, 4).map(n => M.map[n]);

  /* 10. 波动 / 均值 */
  let sum = 0;
  for (const n of te) sum += n;
  const avgT = te.length ? sum / te.length : 25;
  let varS = 0;
  for (const n of te) varS += (n - avgT) * (n - avgT);
  const stdT = te.length ? Math.sqrt(varS / te.length) : 12;

  /* 11. 区间 1-16 / 17-32 / 33-49 */
  const zone = [0, 0, 0];
  for (const n of te) zone[n <= 16 ? 0 : n <= 32 ? 1 : 2]++;
  const zoneR = zone.map(x => te.length ? x / te.length : 0.33);

  /* 12. 连奇连偶 / 连大连小 */
  let runOdd = 0, runBig = 0;
  for (const n of teNew) {
    if (n % 2 === 1) runOdd++; else break;
  }
  for (const n of teNew) {
    if (n >= 25) runBig++; else break;
  }

  /* 13. 特码生肖连出 */
  let zRun = 1;
  for (let i = 1; i < teNew.length; i++) {
    if (M.map[teNew[i]] === M.map[teNew[0]]) zRun++;
    else break;
  }

  /* 14. 头尾号（1-5, 45-49） */
  let edgeN = 0;
  for (const n of te) if (n <= 5 || n >= 45) edgeN++;
  const edgeR = te.length ? edgeN / te.length : 0.2;

  return {
    M, freq, teFreq, miss, teMiss, tailFreq, teTailFreq,
    zFreq, teZFreq, teBigR, teOddR, tePrimeR,
    lastT, lastNums, repeatGap, lastTails, lastZ,
    avgT, stdT, teNew, count: history.length,
    isP, zone, zoneR, runOdd, runBig, zRun, edgeR,
  };
}

/* ============================================================
 * 打分：每个号 1-49 的综合分
 * 不是纯随机，是“AI 感觉”
 * ============================================================ */
function scoreAll(A) {
  const scores = Array(50).fill(0);
  const why = Array(50).fill('').map(() => []);
  const N = Math.max(1, A.count);

  for (let n = 1; n <= 49; n++) {
    let s = 1.0; // 基础
    const z = A.M.map[n];
    const ben = A.M.ben;

    // --- 特码频率 ---
    const tf = A.teFreq[n];
    if (tf >= 2) { s += 0.55 + tf * 0.12; why[n].push(`特码热(${tf}次)`); }
    else if (tf === 1) { s += 0.18; why[n].push('特码出过1次'); }

    // --- 正码频率 ---
    const f = A.freq[n];
    if (f >= 3) { s += 0.25 + f * 0.04; why[n].push(`高频(${f}次)`); }
    else if (f === 0) { s -= 0.12; why[n].push('冷号'); }

    // --- 特码遗漏 ---
    const tm = A.teMiss[n];
    if (tm >= 5) { s += 0.35; why[n].push(`特码遗漏${tm}期`); }
    else if (tm >= 3) { s += 0.18; why[n].push(`遗漏${tm}期`); }
    else if (tm === 0) { s += 0.08; why[n].push('上期特码'); } // 连特概率低但有人追
    // 冷到极了的稍微回补
    if (tm >= N * 0.8 && N >= 6) { s += 0.2; why[n].push('深度回补'); }

    // --- 遗漏 正码 ---
    const m = A.miss[n];
    if (m >= 6) { s += 0.15; why[n].push('久未出'); }

    // --- 尾数热 ---
    const tail = n % 10;
    const teT = A.teTailFreq[tail];
    if (teT >= 2) { s += 0.2; why[n].push(`特码尾${tail}热`); }
    // 最近特码尾
    if (A.lastTails.includes(tail) && !A.lastTails.slice(0,2).includes(tail)) {
      s += 0.12; why[n].push('尾数回访');
    }

    // --- 生肖 ---
    const zf = A.teZFreq[z];
    if (zf >= 2) { s += 0.18; why[n].push(`${z}生肖热`); }
    if (z === ben) { s += 0.15; why[n].push('本命年生肖'); }
    // 生肖连出压制
    const zRun = A.lastZ.filter(x => x === z).length;
    if (zRun >= 2) { s -= 0.18; why[n].push(`${z}连出${zRun}期`); }
    else if (zRun === 1 && Math.random() < 0.5) { s += 0.05; }

    // --- 邻号 / 跨度 ---
    // 上期特码 ±1
    if (Math.abs(n - A.lastT) === 1) { s += 0.28; why[n].push('邻特码'); }
    if (Math.abs(n - A.lastT) === 12) { s += 0.22; why[n].push('跨12邻'); }
    if (Math.abs(n - A.lastT) === 2) { s += 0.12; why[n].push('近特码'); }
    // 与上期正码相邻
    for (const ln of A.lastNums) {
      if (Math.abs(n - ln) === 1) { s += 0.08; break; }
    }

    // --- 大小奇偶回归 ---
    const big = n >= 25;
    const odd = n % 2 === 1;
    // 如果最近特码偏大，稍微推小
    if (A.teBigR > 0.65 && !big) { s += 0.12; why[n].push('大转小'); }
    if (A.teBigR < 0.35 && big) { s += 0.12; why[n].push('小转大'); }
    if (A.teOddR > 0.7 && !odd) { s += 0.08; }
    if (A.teOddR < 0.3 && odd) { s += 0.08; }

    // --- 均值回归 ---
    if (Math.abs(n - A.avgT) < A.stdT * 0.6) { s += 0.1; why[n].push('均值区'); }
    else if (Math.abs(n - A.avgT) > A.stdT * 1.8) { s -= 0.08; }

    // --- 特头十段（站内参考：必开特头） ---
    const head = Math.floor((n - 1) / 10); // 0-4
    if (!A._headFreq) {
      A._headFreq = [0,0,0,0,0];
      for (const tn of A.teNew) A._headFreq[Math.floor((tn - 1) / 10)]++;
    }
    const hf = A._headFreq[head];
    const avgH = A.teNew.length / 5;
    if (hf > avgH * 1.3) { s += 0.15; why[n].push(`特${head*10+1}-${head*10+10}段热`); }
    else if (hf === 0) { s += 0.2; why[n].push('该段特码空缺'); }

    // --- 周期重复 ---
    if (A.repeatGap[n] && A.teMiss[n] >= A.repeatGap[n] - 1) {
      s += 0.25; why[n].push(`周期${A.repeatGap[n]}期`);
    }

    // --- 尾数与上期特同尾 ---
    if (n % 10 === A.lastT % 10 && n !== A.lastT) { s += 0.1; why[n].push('同尾'); }

    scores[n] = Math.max(0.15, s);
  }
  return { scores, why };
}

/* 加权随机采样 n 个不重复 */
function weightedSample(scores, n, exclude) {
  exclude = exclude || new Set();
  const pool = [];
  for (let i = 1; i <= 49; i++) {
    if (exclude.has(i)) continue;
    pool.push({ n: i, w: Math.pow(scores[i], 2.2) }); // 平方让高分更突出
  }
  const out = [];
  let total;
  function draw() {
    total = pool.reduce((s, p) => s + p.w, 0);
    let r = Math.random() * total;
    for (let i = 0; i < pool.length; i++) {
      r -= pool[i].w;
      if (r <= 0) return pool.splice(i, 1)[0].n;
    }
    return pool.pop().n;
  }
  while (out.length < n && pool.length) out.push(draw());
  return out;
}

/* 摇一注：6正码 + 1特码
 * mode: smart | hot | cold | zodiac | mix
 */
function pickOne(A, mode, custom) {
  custom = custom || {};
  const { scores, why } = scoreAll(A);
  let teN, nums = [];

  if (mode === 'hot') {
    // 全热
    const idx = [];
    for (let i = 1; i <= 49; i++) idx.push(i);
    idx.sort((a,b) => scores[b] - scores[a]);
    nums = idx.slice(0, 6);
    teN = idx[6];
  } else if (mode === 'cold') {
    // 冷号回补
    const idx = [];
    for (let i = 1; i <= 49; i++) idx.push(i);
    idx.sort((a,b) => (A.teMiss[b] + A.miss[b]*0.3) - (A.teMiss[a] + A.miss[a]*0.3));
    nums = idx.slice(0, 6);
    teN = idx[6];
  } else if (mode === 'zodiac') {
    // 本命年 + 热生肖
    const M = A.M;
    const zRank = ZODIACS.slice().sort((a,b) => A.teZFreq[b] - A.teZFreq[a]);
    const pickZ = [M.ben, zRank[0], zRank[1], zRank[2], zRank[3], zRank[4], zRank[5]];
    nums = [];
    for (const z of pickZ) {
      const cand = M.byZ[z].filter(n => !nums.includes(n));
      if (cand.length) {
        cand.sort((a,b) => scores[b] - scores[a]);
        nums.push(cand[0]);
      }
    }
    while (nums.length < 6) {
      const rest = [];
      for (let i=1;i<=49;i++) if (!nums.includes(i)) rest.push(i);
      rest.sort((a,b)=>scores[b]-scores[a]);
      nums.push(rest[0]);
    }
    nums = nums.slice(0, 6);
    // 特码从本命年或热生肖
    const tePool = M.byZ[M.ben].concat(M.byZ[zRank[0]]).filter(n=>!nums.includes(n));
    tePool.sort((a,b)=>scores[b]-scores[a]);
    teN = tePool[0] || 25;
  } else if (mode === 'te') {
    // 特码专精：前6个用次高分，特码用最高
    const idx = [];
    for (let i = 1; i <= 49; i++) idx.push(i);
    idx.sort((a,b) => scores[b] - scores[a]);
    teN = idx[0];
    nums = idx.slice(1, 7);
  } else if (mode === 'custom') {
    // 自定义：必含 + 生肖偏好
    const must = (custom.must || []).filter(n => n >= 1 && n <= 49);
    nums = must.slice(0, 6);
    const used = new Set(nums);
    if (custom.zodiac && A.M.byZ[custom.zodiac]) {
      for (const n of A.M.byZ[custom.zodiac]) {
        if (nums.length >= 6) break;
        if (!used.has(n)) { nums.push(n); used.add(n); }
      }
    }
    const samp = weightedSample(scores, 8 - nums.length, used);
    nums = nums.concat(samp).slice(0, 6);
    // 特码
    let tePool = [];
    if (custom.teZodiac) tePool = A.M.byZ[custom.teZodiac].filter(n => !nums.includes(n));
    if (!tePool.length) tePool = [];
    if (custom.teMust) teN = custom.teMust;
    else {
      if (!tePool.length) {
        for (let i=1;i<=49;i++) if (!nums.includes(i)) tePool.push(i);
      }
      tePool.sort((a,b) => scores[b] - scores[a]);
      // 前3再随机挑一个，不至于每次都一样
      teN = tePool[Math.min(tePool.length-1, Math.floor(Math.random()*3))] || tePool[0];
    }
  } else {
    // smart 默认
    nums = weightedSample(scores, 6);
    const used = new Set(nums);
    // 特码：从高分里挑，带点随机
    const teCand = [];
    for (let i = 1; i <= 49; i++) {
      if (!used.has(i)) teCand.push(i);
    }
    teCand.sort((a,b) => scores[b] - scores[a]);
    teN = teCand[Math.floor(Math.random() * 4)] || teCand[0];
  }

  nums.sort((a,b) => a - b);
  return { nums, te: teN, mode: mode || 'smart' };
}

/* 生成多注 */
function pickMulti(A, mode, count, custom) {
  const out = [];
  const usedTe = new Set();
  for (let i = 0; i < count; i++) {
    let r;
    if (mode === 'custom' && custom && custom.teMust) {
      r = pickOne(A, mode, custom);
    } else {
      r = pickOne(A, mode, custom);
      // 尽量特码不重复
      let tries = 0;
      while (usedTe.has(r.te) && tries < 8) {
        r = pickOne(A, mode, custom);
        tries++;
      }
    }
    usedTe.add(r.te);
    out.push(r);
  }
  return out;
}

/* 生肖推荐（特码向） */
function teZodiacRank(A) {
  const M = A.M;
  const list = ZODIACS.map(z => {
    let s = A.teZFreq[z] * 1.0;
    // 本命年
    if (z === M.ben) s += 0.8;
    // 上期特码生肖降权
    if (A.lastZ[0] === z) s -= 0.4;
    // 遗漏
    const nums = M.byZ[z];
    const avgMiss = nums.reduce((acc,n)=>acc+A.teMiss[n],0) / nums.length;
    if (avgMiss >= 4) s += 0.5;
    return { z, s, nums: nums.slice(), n: A.teZFreq[z] };
  });
  list.sort((a,b) => b.s - a.s);
  return list;
}

/* 号码推荐榜（特码向） */
function teRank(A, topN) {
  const { scores, why } = scoreAll(A);
  const idx = [];
  for (let i = 1; i <= 49; i++) idx.push(i);
  idx.sort((a,b) => scores[b] - scores[a]);
  return idx.slice(0, topN || 10).map(n => ({
    n, s: scores[n], why: why[n].slice(0, 3),
    z: A.M.map[n], miss: A.teMiss[n], tf: A.teFreq[n],
  }));
}

/* 冷热榜 */
function hotCold(A) {
  const idx = [];
  for (let i = 1; i <= 49; i++) idx.push(i);
  const hot = idx.slice().sort((a,b) => A.freq[b]-A.freq[a] || A.teFreq[b]-A.teFreq[a]).slice(0, 10);
  const cold = idx.slice().sort((a,b) => A.teMiss[b]-A.teMiss[a] || A.miss[b]-A.miss[a]).slice(0, 10);
  return { hot, cold };
}
