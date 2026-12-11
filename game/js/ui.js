/* ============================================================
 * 智能选号 · 界面 v2 复古版
 * ============================================================ */
'use strict';

const D = loadData();
let YEAR = new Date().getFullYear();
let MODE = 'smart';
let LAST = null;
let CUSTOM = { must: [], teMust: null, zodiac: null, teZodiac: null };

function el(id) { return document.getElementById(id); }
function toast(t) {
  const w = el('toasts');
  const d = document.createElement('div');
  d.className = 'toast';
  d.textContent = t;
  w.appendChild(d);
  setTimeout(() => d.classList.add('show'), 10);
  setTimeout(() => { d.classList.remove('show'); setTimeout(() => d.remove(), 250); }, 2200);
}
function pad(n) { return n < 10 ? '0' + n : '' + n; }
function zColor(z) {
  const c = {
    '鼠':'#b8b8c4','牛':'#c48b5a','虎':'#e8a33d','兔':'#f0c987',
    '龙':'#e05a3a','蛇':'#7fb069','马':'#d4a017','羊':'#d4b878',
    '猴':'#9b7ad4','鸡':'#e0b04a','狗':'#c48b5a','猪':'#6a9fd4',
  };
  return c[z] || '#d4a017';
}

function tab(id) {
  ['home', 'pick', 'ana', 'ref', 'more'].forEach(t => {
    const pg = el('pg-' + t);
    if (pg) pg.classList.toggle('hid', t !== id);
  });
  document.querySelectorAll('.tb').forEach(b => b.classList.toggle('on', b.dataset.t === id));
  if (id === 'home') { renderKjCard(); renderHomeCons(); }
  if (id === 'ana') renderAna();
  if (id === 'pick') renderPick();
  if (id === 'more') { renderHist(); renderMapMore(); renderSet(); }
  if (id === 'ref') { ensureRef(); renderRef(); }
}

/* 站内数据懒加载一次 */
let _refLoading = false;
function ensureRef() {
  if (REF.loaded || _refLoading) return;
  _refLoading = true;
  refFetchAll().then(() => {
    _refLoading = false;
    REF_ISSUE = refNextIssue();
    renderHomeCons();
    if (!el('pg-ref').classList.contains('hid')) renderRef();
  }).catch(() => { _refLoading = false; });
}

function refOpenSite(path) {
  const url = 'https://0149.445522a.app:2026' + path;
  if (window.Android && window.Android.openUrl) window.Android.openUrl(url);
  else window.open(url, '_blank');
}

/* 更多页属相渲染 */
function renderMapMore() {
  const M = buildMap(YEAR);
  el('mapBen').textContent = YEAR + ' 年【' + M.ben + '】年 · 本命 5 个号：' + M.byZ[M.ben].map(pad).join(' ');
  const box = el('mapL');
  box.innerHTML = '';
  ZODIACS.forEach(z => {
    const d = document.createElement('div');
    d.className = 'mz' + (z === M.ben ? ' ben' : '');
    d.innerHTML = `<div class="mz-n" style="color:${zColor(z)}">${z}</div>
      <div class="mz-nums">${M.byZ[z].map(n => `<span>${pad(n)}</span>`).join('')}</div>
      <div class="mz-c">${M.byZ[z].length}个</div>`;
    box.appendChild(d);
  });
}

/* ---------- 分析页 ---------- */
function renderAna() {
  const A = analyze(D.history, YEAR);
  el('anaYear').textContent = YEAR + '年 · 本命【' + A.M.ben + '】';

  drawSpark('teSpark', A.teNew.slice(0, 14).slice().reverse(), A.avgT);

  el('anaBig').textContent = (A.teBigR * 100).toFixed(0) + '%';
  el('anaOdd').textContent = (A.teOddR * 100).toFixed(0) + '%';
  el('anaPri').textContent = (A.tePrimeR * 100).toFixed(0) + '%';
  el('anaAvg').textContent = A.avgT.toFixed(1);
  el('anaStd').textContent = A.stdT.toFixed(1);
  el('anaLastT').textContent = pad(A.lastT) + ' ' + A.M.map[A.lastT];

  // 区间条
  const zp = A.zoneR.map(x => (x * 100).toFixed(0) + '%');
  el('z1').textContent = '小 ' + zp[0];
  el('z2').textContent = '中 ' + zp[1];
  el('z3').textContent = '大 ' + zp[2];
  el('z1').style.flex = Math.max(0.15, A.zoneR[0]);
  el('z2').style.flex = Math.max(0.15, A.zoneR[1]);
  el('z3').style.flex = Math.max(0.15, A.zoneR[2]);

  // 特码推荐
  const rank = teRank(A, 12);
  const box = el('teRank');
  box.innerHTML = '';
  rank.forEach((r, i) => {
    const d = document.createElement('div');
    d.className = 'rk' + (i < 3 ? ' top' : '');
    d.innerHTML = `<div class="rk-n">${i + 1}</div>
      <div class="rk-num" style="border-color:${zColor(r.z)};color:${zColor(r.z)}">${pad(r.n)}</div>
      <div class="rk-z" style="color:${zColor(r.z)}">${r.z}</div>
      <div class="rk-w">${r.why.join(' · ') || '综合分高'}</div>
      <div class="rk-s">${r.s.toFixed(2)}</div>`;
    box.appendChild(d);
  });

  // 生肖
  const zr = teZodiacRank(A);
  const zb = el('zRank');
  zb.innerHTML = '';
  zr.forEach((z, i) => {
    const d = document.createElement('div');
    d.className = 'zi' + (i < 3 ? ' top' : '');
    d.innerHTML = `<div class="zi-n" style="color:${zColor(z.z)}">${z.z}</div>
      <div class="zi-c">${z.n}次 · 权重${z.s.toFixed(1)}</div>
      <div class="zi-nums">${z.nums.map(pad).join(' ')}</div>`;
    zb.appendChild(d);
  });

  const hc = hotCold(A);
  el('hotL').innerHTML = hc.hot.map(n =>
    `<span class="hn" style="border-color:${zColor(A.M.map[n])}">${pad(n)}<i>${A.freq[n]}次</i></span>`).join('');
  el('coldL').innerHTML = hc.cold.map(n =>
    `<span class="cn">${pad(n)}<i>${A.teMiss[n]}期</i></span>`).join('');

  const tails = [];
  for (let t = 0; t < 10; t++) tails.push({ t, n: A.teTailFreq[t] });
  const maxT = Math.max(1, ...tails.map(x => x.n));
  el('tailC').innerHTML = tails.map(x =>
    `<div class="tb2"><div class="tb2-b" style="height:${x.n / maxT * 48 + 4}px"></div>
     <div class="tb2-t">${x.t}</div><div class="tb2-n">${x.n}</div></div>`).join('');

  // 49 号遗漏图
  const grid = el('missGrid');
  grid.innerHTML = '';
  for (let n = 1; n <= 49; n++) {
    const d = document.createElement('div');
    d.className = 'mg2';
    if (A.teFreq[n] >= 2) d.classList.add('hot');
    else if (A.teMiss[n] >= 8) d.classList.add('cold');
    d.style.borderColor = zColor(A.M.map[n]);
    d.innerHTML = `<b>${pad(n)}</b><i>${A.M.map[n]} ${A.teMiss[n]}期</i>`;
    grid.appendChild(d);
  }

  // AI 解读
  el('aiSay').innerHTML = aiSay(A);
}

function aiSay(A) {
  const parts = [];
  const zNow = A.M.map[A.lastT];
  parts.push(`上期特码 <b style="color:var(--gold2)">${pad(A.lastT)}（${zNow}）</b>。`);
  if (A.zRun >= 2) parts.push(`${zNow}生肖已连出 ${A.zRun} 期，短期内同生肖要小心压制。`);
  if (A.runBig >= 3) parts.push(`特码已连出 ${A.runBig} 期大号（25+），小号回补概率上升。`);
  else if (A.runBig === 0 && A.teBigR > 0.5) parts.push(`上期开小号，但整体大号占 ${(A.teBigR*100).toFixed(0)}%，可留意大小切换。`);
  if (A.runOdd >= 3) parts.push(`连出 ${A.runOdd} 期奇数，偶数该露头了。`);
  else if (A.runOdd === 0) parts.push(`上期开偶数，奇偶比整体 ${(A.teOddR*100).toFixed(0)}% 偏奇。`);
  // 热
  const hotTe = [];
  for (let n = 1; n <= 49; n++) if (A.teFreq[n] >= 2) hotTe.push(pad(n) + A.M.map[n]);
  if (hotTe.length) parts.push(`近期特码热号：${hotTe.join('、')}。`);
  // 冷
  const cold = [];
  for (let n = 1; n <= 49; n++) if (A.teMiss[n] >= 8) cold.push(pad(n));
  if (cold.length) parts.push(`特码遗漏 8 期以上：${cold.join('、')}，搏冷可以关注。`);
  // 区间
  if (A.zoneR[2] > 0.5) parts.push(`大号（33-49）占了 ${(A.zoneR[2]*100).toFixed(0)}%，中小区该轮到些号码。`);
  if (A.zoneR[0] < 0.25) parts.push(`小号（1-16）偏冷，只有 ${(A.zoneR[0]*100).toFixed(0)}%。`);
  // 边缘
  parts.push(`头尾号（1-5 / 45-49）占 ${(A.edgeR*100).toFixed(0)}%。`);
  // 本命
  parts.push(`${YEAR} 年本命【${A.M.ben}】对应号码：${A.M.byZ[A.M.ben].map(pad).join(' ')}。`);
  return parts.join('<br><br>');
}

function drawSpark(id, arr, avg) {
  const cv = el(id);
  const ctx = cv.getContext('2d');
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const W = cv.clientWidth * dpr;
  const H = 90 * dpr;
  cv.width = W; cv.height = H;
  cv.style.height = '90px';
  ctx.clearRect(0, 0, W, H);
  if (arr.length < 2) return;
  const min = 1, max = 49;
  const px = i => 14 + i / (arr.length - 1) * (W - 28);
  const py = v => H - 14 - (v - min) / (max - min) * (H - 28);
  ctx.strokeStyle = 'rgba(212,160,23,.3)';
  ctx.setLineDash([5, 5]);
  ctx.beginPath(); ctx.moveTo(0, py(avg)); ctx.lineTo(W, py(avg)); ctx.stroke();
  ctx.setLineDash([]);
  // 区域淡色
  ctx.fillStyle = 'rgba(139,30,30,.08)';
  ctx.fillRect(0, py(16), W, py(1) - py(16));
  ctx.fillStyle = 'rgba(127,176,105,.06)';
  ctx.fillRect(0, py(32), W, py(16) - py(32));
  ctx.strokeStyle = '#d4a017';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  arr.forEach((v, i) => i ? ctx.lineTo(px(i), py(v)) : ctx.moveTo(px(i), py(v)));
  ctx.stroke();
  arr.forEach((v, i) => {
    ctx.fillStyle = i === arr.length - 1 ? '#f0c96a' : '#c0392b';
    ctx.beginPath();
    ctx.arc(px(i), py(v), i === arr.length - 1 ? 6 : 4, 0, Math.PI * 2);
    ctx.fill();
    if (i === arr.length - 1) {
      ctx.fillStyle = '#f5e6c8';
      ctx.font = '11px serif';
      ctx.textAlign = 'center';
      ctx.fillText(pad(v), px(i), py(v) - 10);
    }
  });
}

/* ---------- 选号 ---------- */
function renderPick() {
  el('yearIn').value = YEAR;
  el('benTag').textContent = '本命 ' + yearZodiac(YEAR);
  document.querySelectorAll('.md').forEach(b => b.classList.toggle('on', b.dataset.m === MODE));
  el('custBox').classList.toggle('hid', MODE !== 'custom');
  renderZodiacChips();
}

function renderZodiacChips() {
  const mk = (wrap, key) => {
    const box = el(wrap);
    box.innerHTML = '';
    ZODIACS.forEach(z => {
      const d = document.createElement('div');
      d.className = 'zc' + (CUSTOM[key] === z ? ' on' : '');
      d.style.setProperty('--zc', zColor(z));
      d.textContent = z;
      d.onclick = () => { CUSTOM[key] = CUSTOM[key] === z ? null : z; renderZodiacChips(); };
      box.appendChild(d);
    });
  };
  mk('mustZ', 'zodiac');
  mk('teZ', 'teZodiac');
  el('mustN').value = CUSTOM.must.join(',');
  el('teMust').value = CUSTOM.teMust || '';
}

function doPick() {
  YEAR = parseInt(el('yearIn').value) || new Date().getFullYear();
  if (MODE === 'custom') {
    CUSTOM.must = el('mustN').value.split(/[,，\s]+/).map(Number).filter(n => n >= 1 && n <= 49);
    const tm = parseInt(el('teMust').value);
    CUSTOM.teMust = (tm >= 1 && tm <= 49) ? tm : null;
  }
  const A = analyze(D.history, YEAR);
  const count = parseInt(el('cntIn').value) || 1;
  const rs = pickMulti(A, MODE, Math.min(10, Math.max(1, count)), CUSTOM);
  LAST = rs;
  D.picks.push({ time: Date.now(), mode: MODE, year: YEAR, results: rs.map(r => ({ n: r.nums, t: r.te })) });
  if (D.picks.length > 100) D.picks = D.picks.slice(-100);
  saveData(D);

  const box = el('pickR');
  box.innerHTML = '';
  rs.forEach((r, i) => {
    const d = document.createElement('div');
    d.className = 'pr';
    const balls = r.nums.map(n =>
      `<div class="ball" style="border-color:${zColor(A.M.map[n])};color:${zColor(A.M.map[n])}">
         <b>${pad(n)}</b><i>${A.M.map[n]}</i></div>`).join('');
    const teZ = A.M.map[r.te];
    d.innerHTML = `
      <div class="pr-h"><span>第 ${i + 1} 注 · ${modeName(r.mode)}</span>
        <button class="cp" data-i="${i}">复制</button></div>
      <div class="pr-b">${balls}</div>
      <div class="pr-t">
        <div class="te-ball" style="border-color:${zColor(teZ)}">
          <b>${pad(r.te)}</b><i>${teZ}</i>
        </div>
        <div class="te-lab">特码<small>重点关注的最后一个号</small></div>
      </div>`;
    box.appendChild(d);
  });
  box.querySelectorAll('.cp').forEach(b => {
    b.onclick = () => {
      const r = LAST[+b.dataset.i];
      const txt = `正码: ${r.nums.map(pad).join(' ')}  特码: ${pad(r.te)}`;
      if (window.Android && window.Android.copy) window.Android.copy(txt);
      else if (navigator.clipboard) navigator.clipboard.writeText(txt).then(() => toast('已复制'));
      else toast(txt);
    };
  });
  toast('已生成 ' + rs.length + ' 注 · 可复制');
}

function modeName(m) {
  return { smart: '智能', hot: '追热', cold: '搏冷', zodiac: '生肖', te: '特码专精', custom: '自定义' }[m] || m;
}

/* ---------- 历史 ---------- */
function renderHist() {
  const A = analyze(D.history, YEAR);
  const box = el('histL');
  box.innerHTML = '';
  D.history.forEach((h, i) => {
    const d = document.createElement('div');
    d.className = 'hi';
    const balls = h.nums.map(n =>
      `<div class="hb" style="border-color:${zColor(A.M.map[n])};color:${zColor(A.M.map[n])}">${pad(n)}</div>`).join('');
    d.innerHTML = `
      <div class="hi-h">
        <b>${h.q || '?'}</b><span>${h.d || ''} · 特码${A.M.map[h.t]}</span>
        <button class="del" data-i="${i}">删</button>
      </div>
      <div class="hi-b">${balls}
        <div class="hb te" style="border-color:${zColor(A.M.map[h.t])}">${pad(h.t)}</div>
      </div>
      <div class="hi-t">特码 <b>${pad(h.t)} ${A.M.map[h.t]}</b>${i === 0 ? ' · 最新一期' : ''}</div>`;
    box.appendChild(d);
  });
  box.querySelectorAll('.del').forEach(b => {
    b.onclick = () => {
      D.history.splice(+b.dataset.i, 1);
      saveData(D);
      renderHist();
      toast('已删除');
    };
  });
}

function addHist() {
  const numsS = el('inNums').value.trim();
  const teS = el('inTe').value.trim();
  const q = el('inQ').value.trim();
  const nums = numsS.split(/[,，\s]+/).map(Number).filter(n => n >= 1 && n <= 49);
  const te = parseInt(teS);
  if (nums.length !== 6 || !(te >= 1 && te <= 49)) {
    toast('请输入 6 个正码 + 1 个特码（1-49）');
    return;
  }
  if (nums.includes(te)) { toast('特码不应与正码重复'); return; }
  const today = new Date();
  const dstr = today.getFullYear() + '-' + pad(today.getMonth() + 1) + '-' + pad(today.getDate());
  D.history.unshift({ q: q || ('自' + (D.history.length + 1)), d: dstr, nums, t: te });
  saveData(D);
  el('inNums').value = ''; el('inTe').value = ''; el('inQ').value = '';
  renderHist();
  toast('已录入 ' + (q || '新一期') + '，分析已更新');
}

/* ---------- 号码图 ---------- */
function renderMap() {
  const M = buildMap(YEAR);
  el('mapYear').textContent = YEAR + ' 生肖属相图';
  el('mapBen').textContent = '本命年：' + M.ben + '（5 个号）';
  el('yearZ').textContent = YEAR + ' 年是【' + yearZodiac(YEAR) + '】年，号码分布如下';
  const box = el('mapL');
  box.innerHTML = '';
  ZODIACS.forEach(z => {
    const d = document.createElement('div');
    d.className = 'mz' + (z === M.ben ? ' ben' : '');
    d.innerHTML = `<div class="mz-n" style="color:${zColor(z)}">${z}${z === M.ben ? ' ★' : ''}</div>
      <div class="mz-nums">${M.byZ[z].map(n => `<span>${pad(n)}</span>`).join('')}</div>
      <div class="mz-c">${M.byZ[z].length} 个</div>`;
    box.appendChild(d);
  });
  const g = el('mapGrid');
  g.innerHTML = '';
  for (let i = 1; i <= 49; i++) {
    const d = document.createElement('div');
    d.className = 'mg';
    d.style.borderColor = zColor(M.map[i]);
    d.innerHTML = `<b style="color:${zColor(M.map[i])}">${pad(i)}</b><i>${M.map[i]}</i>`;
    g.appendChild(d);
  }
}

/* ---------- 设置 ---------- */
function renderSet() {
  el('setN').textContent = D.history.length;
  el('setP').textContent = (D.picks || []).length;
}

function wipeHist() {
  if (!confirm('清空历史，恢复内置默认 11 期？')) return;
  D.history = DEFAULT_HISTORY.slice();
  saveData(D);
  renderSet();
  toast('已恢复默认历史');
}
function wipeAll() {
  if (!confirm('清空全部数据（历史+选号记录）？')) return;
  localStorage.removeItem(KEY);
  location.reload();
}

/* ---------- 绑定 ---------- */


/* ---------- 站内码报 ---------- */
let MTU_TYPE = 'tmhb';
let REF_ISSUE = null;

function renderRef() {
  const stEl = el('refStatus');
  if (stEl) stEl.textContent = REF.loaded ? ('已同步 ' + timeStr(REF.lastFetch) + ' · 14路数据源') : '正在同步站内数据…';
  if (!REF.loaded) { ensureRef(); return; }
  const issue = REF_ISSUE || refNextIssue();
  const A = analyze(D.history, YEAR);
  const { merged, cons } = refBest(A, issue, 12);
  el('consIssue').textContent = '第' + issue + '期';
  // 共识榜
  const rb = el('refRank');
  rb.innerHTML = merged.map((r, i) =>
    `<div class="rk${i < 3 ? ' top' : ''}${r.ok ? '' : ' killrow'}">
      <div class="rk-n">${i + 1}</div>
      <div class="rk-num" style="border-color:${r.ok ? zColor(r.z) : '#555'};color:${r.ok ? zColor(r.z) : '#777'}">${pad(r.n)}</div>
      <div class="rk-z" style="color:${zColor(r.z)}">${r.z}</div>
      <div class="rk-w">${r.why.join(' · ') || '—'}<br><span class="dim">共识${r.score.toFixed(1)} + AI${r.ai.toFixed(1)}</span></div>
      <div class="rk-s" style="color:${r.ok ? 'var(--gold2)' : '#666'}">${r.ok ? r.total.toFixed(1) : '杀' + r.kill}</div>
    </div>`).join('');
  // 杀号：从全量 consensus 里取
  let kills = [];
  try {
    const cons = refConsensus(issue);
    kills = cons.list.filter(r => !r.ok);
  } catch (e) {}
  el('refKills').innerHTML = kills.length
    ? kills.slice(0, 24).map(r => `<span class="kill-tag">${pad(r.n)}${r.z}</span>`).join('') +
      `<div class="dim" style="margin-top:6px">来源：${(kills[0].why||[]).filter(w=>w.startsWith('✂')).map(w=>w.slice(1)).join(' / ')||'多路投票'}</div>`
    : '<span class="dim">本期无杀号</span>';
  // 高手榜
  const g = el('refGsb');
  const gs = (REF.data.gsb || []).slice(0, 12);
  g.innerHTML = gs.length ? gs.map(x =>
    `<div class="gsb-row">${(x.t || '').replace(/\[([^\]]*)\]/g, '<b>$1</b>')}</div>`).join('')
    : '<span class="dim">暂无</span>';
  renderMatu();
}

function consPick() {
  const issue = REF_ISSUE || refNextIssue();
  const A = analyze(D.history, YEAR);
  if (!REF.loaded) { toast('站内数据还没同步好'); return; }
  const r = refPickBest(A, issue);
  LAST = [{ nums: r.nums, te: r.te, mode: 'consensus' }];
  D.picks.push({ time: Date.now(), mode: 'consensus', year: YEAR, results: [{ n: r.nums, t: r.te }] });
  saveData(D);
  const box = el('pickR');
  const A2 = analyze(D.history, YEAR);
  const d = document.createElement('div');
  d.className = 'pr';
  const balls = r.nums.map(n =>
    `<div class="ball" style="border-color:${zColor(A2.M.map[n])};color:${zColor(A2.M.map[n])}"><b>${pad(n)}</b><i>${A2.M.map[n]}</i></div>`).join('');
  d.innerHTML = `
    <div class="pr-h"><span>第${r.issue}期 · 站内共识+AI融合</span>
      <button class="cp" data-i="0">复制</button></div>
    <div class="pr-b">${balls}</div>
    <div class="pr-t">
      <div class="te-ball" style="border-color:var(--gold)"><b>${pad(r.te)}</b><i>${A2.M.map[r.te]}</i></div>
      <div class="te-lab">特码<small>${(r.teWhy||[]).join(' · ')||'共识最高分'}</small></div>
    </div>`;
  box.insertBefore(d, box.firstChild);
  d.querySelector('.cp').onclick = () => {
    const txt = `正码: ${r.nums.map(pad).join(' ')}  特码: ${pad(r.te)}`;
    if (window.Android && window.Android.copy) window.Android.copy(txt);
    else toast(txt);
  };
  toast('共识摇号完成，推荐看分析页理由');
  tab('pick');
}


/* ---------- 今日开奖卡片 ---------- */
function renderKjCard() {
  const c = el('kjCard');
  if (!c) return;
  const h = D.history[0];
  // 本地最新（含已同步）
  if (h) {
    el('kjIssue').textContent = h.q;
    const balls = h.nums.slice();
    const box = el('kjBalls');
    box.innerHTML = balls.map(n =>
      `<div class="kball" style="border-color:${ballColor(n)}"><b>${pad(n)}</b><i>${(buildMap(YEAR).map[n])||''}</i></div>`
    ).join('') +
    `<div class="kball te" style="border-color:var(--gold)"><b>${pad(h.t)}</b><i>${(buildMap(YEAR).map[h.t])||''}</i></div>`;
    el('kjNext').textContent = '最新一期 · 数据已同步 ' + (RT.latest ? timeStr(RT.latest.ts) : timeStr(Date.now()));
  }
  // 若实时有更新
  if (RT.latest) {
    const d = RT.latest;
    el('kjIssue').textContent = d.issue;
    const box = el('kjBalls');
    const partial = !d.balls || d.balls.some(n => !n || n < 1);
    if (partial) {
      box.innerHTML = Array(6).fill('<div class="kball" style="opacity:.55"><b>—</b><i>待同步</i></div>').join('') +
        `<div class="kball te" style="border-color:var(--gold)"><b>${pad(d.special)}</b><i>${d.specialZodiac||''}</i></div>`;
      el('kjNext').textContent = '特码已更新 · 正码开完后自动补全';
    } else {
      box.innerHTML = d.balls.map(n =>
        `<div class="kball" style="border-color:${ballColor(n)}"><b>${pad(n)}</b><i>${(d.zodiacs||[])[d.balls.indexOf(n)]||''}</i></div>`
      ).join('') +
      `<div class="kball te" style="border-color:var(--gold)"><b>${pad(d.special)}</b><i>${d.specialZodiac||''}</i></div>`;
      el('kjNext').textContent = d.nextIssue ? ('下期 ' + d.nextIssue + ' · ' + (d.nextTime||'').replace(/2026\//,'')) : '最新数据已同步 ' + timeStr(d.ts);
    }
  } else if (D.history[0]) {
    // 无实时但有本地历史：显示本地最新
    const h = D.history[0];
    const M = buildMap(YEAR);
    el('kjIssue').textContent = h.q;
    const box = el('kjBalls');
    const partial = h.partial || !h.nums || h.nums.some(n=>!n);
    if (partial) {
      box.innerHTML = Array(6).fill('<div class="kball" style="opacity:.55"><b>—</b><i>待同步</i></div>').join('') +
        `<div class="kball te" style="border-color:var(--gold)"><b>${pad(h.t)}</b><i>${M.map[h.t]}</i></div>`;
    } else {
      box.innerHTML = h.nums.map(n =>
        `<div class="kball" style="border-color:${ballColor(n)}"><b>${pad(n)}</b><i>${M.map[n]}</i></div>`).join('') +
        `<div class="kball te" style="border-color:var(--gold)"><b>${pad(h.t)}</b><i>${M.map[h.t]}</i></div>`;
    }
    el('kjNext').textContent = '本地最新 · 开奖后自动更新';
  }
  const st = el('kjStatus');
  if (st) {
    const map = { open: '● 实时', connecting: '◌ 连接中', poll: '◍ 轮询中', closed: '◍ 轮询中', error: '◍ 重试中', init: '◌ 连接中' };
    st.textContent = map[RT.status] || '○ 离线';
    st.className = 'kj-st ' + (RT.status === 'open' ? 'live' : '');
  }
}
function timeStr(ts) {
  const t = new Date(ts || Date.now());
  return ('0'+t.getHours()).slice(-2) + ':' + ('0'+t.getMinutes()).slice(-2);
}

document.addEventListener('DOMContentLoaded', () => {
  // 刷新按钮：重连 + 重渲染
  const btn = el('btnKjRefresh');
  if (btn) btn.onclick = () => {
    btn.textContent = '⟳ …';
    if (RT.ws) { try { RT.ws.close(); } catch(e){} }
    RT.retry = 0;
    rtConnect();
    setTimeout(() => {
      renderKjCard();
      renderHist();
      btn.textContent = '⟳ 刷新';
      toast(RT.latest ? ('已更新到第 ' + RT.latest.issue + ' 期') : '已重连，等待数据');
    }, 2500);
  };
  RT.listeners.push((type) => {
    if (type === 'data' || type === 'status') {
      renderKjCard();
      if (type === 'data') { renderAna(); renderHist(); renderHomeCons(); }
    }
    if (type === 'ref') renderHomeCons();
  });
  window.__onAppResume = () => {
    if (RT.status !== 'open') { RT.retry = 0; rtConnect(); }
    rtPollOnce();
    renderKjCard();
  };
  /* 原生层全量历史同步（每天自动 + 每次打开） */
  window.__nativeSync = function(list) {
    try {
      if (!list || !list.length) return;
      let added = 0, updated = 0;
      const byQ = {};
      D.history.forEach(h => byQ[String(h.q)] = h);
      list.forEach(r => {
        const q = String(r.q);
        const nums = r.nums || [];
        const t = r.t;
        if (!byQ[q]) {
          D.history.push({ q, d: r.d, nums, t });
          byQ[q] = { q };
          added++;
        } else {
          const h = byQ[q];
          // 补全 partial 或修正
          if (h.partial || (h.nums || []).some(n => !n)) {
            if (nums.length === 6 && nums.every(n => n >= 1)) {
              h.nums = nums.slice();
              delete h.partial;
              updated++;
            }
            if (t && t !== h.t) { h.t = t; }
          } else if (t && t !== h.t) {
            h.t = t;
            updated++;
          }
          if (r.d) h.d = r.d;
        }
      });
      // 按期号倒排
      D.history.sort((a, b) => parseInt(b.q) - parseInt(a.q));
      if (added || updated) {
        saveData(D);
        // 先更新 RT.latest 再渲染
        const top = D.history[0];
        if (top) {
          RT.latest = { issue: String(top.q), balls: (top.nums||[]).slice(), special: top.t,
            zodiacs: [], specialZodiac: '', nextIssue: String(parseInt(top.q)+1), nextTime: '', ts: Date.now() };
        }
        toast('数据已同步：新增' + added + '期 · 更新' + updated + '期');
        renderKjCard();
        renderHist();
        if (!el('pg-ana').classList.contains('hid')) renderAna();
        if (!el('pg-ref').classList.contains('hid')) renderRef();
        renderHomeCons();
      }
    } catch (e) {}
  };
  // 每 30 秒自动重渲染首页卡片（状态/时间）
  setInterval(() => {
    if (!el('pg-home').classList.contains('hid')) renderKjCard();
  }, 30000);
  // 回到前台立即重连+刷新
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) {
      if (RT.status !== 'open') { RT.retry = 0; rtConnect(); }
      renderKjCard();
    }
  });
  refFetchAll().then(() => { REF_ISSUE = refNextIssue(); renderHomeCons(); }).catch(()=>{});
  // 初次连接
  rtConnect();
  renderKjCard();
});

window.addEventListener('DOMContentLoaded', () => {
  document.querySelectorAll('.tb').forEach(b => b.onclick = () => tab(b.dataset.t));
  document.querySelectorAll('.md').forEach(b => b.onclick = () => {
    MODE = b.dataset.m; renderPick();
    const tips = {
      smart: '智能：频率/遗漏/邻号/周期/尾数/大小奇偶 加权摇出，不是纯随机。',
      hot: '追热：优先近 11 期高频 + 特码热号。',
      cold: '搏冷：优先特码遗漏久的号，赌回补。',
      zodiac: '生肖：本命年 + 热门生肖各取一号，特码偏本命年。',
      te: '特码专精：最高分留给特码，正码用次高分。',
      custom: '自定义：锁定必含号 / 生肖，特码可指定。',
    };
    el('modeTip').textContent = tips[MODE] || '';
  });
  el('btnPick').onclick = doPick;
  el('yearIn').onchange = () => { YEAR = parseInt(el('yearIn').value) || YEAR; renderPick(); };
  el('btnAdd').onclick = addHist;
  el('btnWipeH').onclick = wipeHist;
  el('btnWipeA').onclick = wipeAll;
  el('btnPrevY').onclick = () => { YEAR--; renderPick(); };
  el('btnConsPick').onclick = consPick;
  el('btnSitePick').onclick = () => {
    if (!REF.loaded) {
      toast('正在同步站内分析，稍等…');
      ensureRef();
      setTimeout(() => { if (REF.loaded) { consPick(); tab('pick'); } else toast('同步失败，点重试'); }, 2500);
    } else {
      consPick();
    }
  };
  el('btnRefRefresh').onclick = async () => {
    el('btnRefRefresh').textContent = '⟳ 同步中…';
    REF.loaded = false;
    await refFetchAll();
    REF_ISSUE = refNextIssue();
    renderRef();
    el('btnRefRefresh').textContent = '⟳ 同步';
    toast('站内分析已同步');
  };
  function renderHomeCons() {
    const c = el('consBest');
    if (!c || !REF.loaded) return;
    const issue = REF_ISSUE || refNextIssue();
    if (!issue) return;
    try {
      const { merged } = refBest(analyze(D.history, YEAR), issue, 8);
      const ok = merged.filter(x => x.ok).slice(0, 5);
      const killed = merged.filter(x => !x.ok).length;
      c.innerHTML = '第' + issue + '期 共识TOP5：' +
        ok.map(x => `<span class="hn" style="border-color:${zColor(x.z)}">${pad(x.n)}<i>${x.z}</i></span>`).join(' ') +
        `<div class="dim" style="margin-top:4px">已剔除 ${killed} 个杀号（杀头/杀波/杀肖尾投票）</div>`;
    } catch (e) {}
  }
  window.renderHomeCons = renderHomeCons;
  el('btnNextY').onclick = () => { YEAR++; renderPick(); };
  tab('home');
});
