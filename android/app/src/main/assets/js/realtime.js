/* ============================================================
 * 实时开奖模块
 * 对接参考站 WebSocket：wss://wss.dcnobni.com:2026/ws/v2
 * 数据格式: "期,号1,号2,号3,号4,号5,号6,特,下期,时间..." 
 *           + 生肖行 "期,肖1,...,特肖,..."
 * ============================================================ */
'use strict';

const RT = {
  ws: null,
  connected: false,
  retry: 0,
  maxRetry: 20,
  hbTimer: null,
  hbMiss: 0,
  latest: null,   // {issue, balls:[6], special, zodiacs:[6], specialZodiac, nextIssue, nextTime, ts}
  listeners: [],
  status: 'init', // init | connecting | open | closed | error
};

const RT_WS_URL = 'wss://wss.dcnobni.com:2026/ws/v2';
const BALL_COLOR = {
  red:   [1,2,7,8,12,13,18,19,23,24,29,30,34,35,40,45,46],
  blue:  [3,4,9,10,14,15,20,25,26,31,36,37,41,42,47,48],
  green: [5,6,11,16,17,21,22,27,28,32,33,38,39,43,44,49],
};
function ballColor(n) {
  if (BALL_COLOR.red.includes(n)) return '#c0392b';
  if (BALL_COLOR.blue.includes(n)) return '#2166ac';
  return '#1e7a3c';
}

function rtParse(raw) {
  if (typeof raw !== 'string') return null;
  const lines = raw.split(/[\n|]/).map(s => s.trim()).filter(Boolean);
  if (!lines.length) return null;
  const numParts = lines[0].split(',');
  const zodParts = lines.length > 1 ? lines[1].split(',') : [];
  if (numParts.length < 8) return null;
  const balls = [];
  for (let i = 1; i <= 6; i++) balls.push(parseInt(numParts[i]) || 0);
  const special = parseInt(numParts[7]) || 0;
  if (balls.some(b => b < 1 || b > 49) || special < 1 || special > 49) return null;
  return {
    issue: String(numParts[0] || '').trim(),
    balls,
    special,
    zodiacs: [1,2,3,4,5,6].map(i => (zodParts[i] || '').trim()),
    specialZodiac: (zodParts[7] || '').trim(),
    nextIssue: String(numParts[8] || '').trim(),
    nextTime: String(numParts[9] || '').trim(),
    ts: Date.now(),
  };
}

function rtEmit(type, detail) {
  RT.listeners.forEach(fn => { try { fn(type, detail); } catch (e) {} });
}

function rtConnect() {
  rtStartSync();
  if (RT.ws && (RT.ws.readyState === 0 || RT.ws.readyState === 1)) return;
  RT.status = 'connecting';
  rtEmit('status', { state: 'connecting' });
  try {
    RT.ws = new WebSocket(RT_WS_URL);
  } catch (e) {
    RT.status = 'error';
    rtEmit('status', { state: 'error', code: 'OPEN_FAIL' });
    rtRetry();
    return;
  }
  const ws = RT.ws;

  ws.onopen = () => {
    RT.connected = true;
    RT.retry = 0;
    try { ws.send(JSON.stringify({ action: 'subscribe', groups: ['am'] })); } catch (e) {}
    rtHeartbeatStart();
    rtEmit('status', { state: 'open' });
  };

  ws.onmessage = ev => {
    if (ev.data === 'ping') { try { ws.send('pong'); } catch (e) {} return; }
    let msg = null;
    try { msg = JSON.parse(ev.data); } catch (e) { return; }
    if (!msg) return;
    if (msg.type === 'heartbeat') return;
    if (msg.type === 'connected') { rtEmit('sub', { groups: msg.groups }); return; }
    if (msg.type === 'data') {
      // 解 base64 或原文
      let raw = msg.data;
      if (typeof raw === 'object' && raw && raw.encoding === 'base64') {
        try {
          raw = decodeURIComponent(escape(atob(raw.data)));
        } catch (e) { return; }
      }
      const d = rtParse(raw);
      if (!d) return;
      if (String(msg.group || 'am') !== 'am') return;
      rtOnData(d);
    }
  };

  ws.onclose = () => {
    RT.connected = false;
    RT.status = 'closed';
    rtHeartbeatStop();
    rtEmit('status', { state: 'closed' });
    rtRetry();
  };
  ws.onerror = () => {
    RT.status = 'error';
    rtEmit('status', { state: 'error' });
  };
}

function rtRetry() {
  RT.retry++;
  const delay = Math.min(30000, 2000 * RT.retry);  // 无限重连，退避封顶30s
  setTimeout(rtConnect, delay);
}

function rtHeartbeatStart() {
  rtHeartbeatStop();
  RT.hbTimer = setInterval(() => {
    if (!RT.ws || RT.ws.readyState !== 1) return;
    try { RT.ws.send(JSON.stringify({ action: 'heartbeat' })); } catch (e) {}
  }, 30000);
}
function rtHeartbeatStop() {
  if (RT.hbTimer) { clearInterval(RT.hbTimer); RT.hbTimer = null; }
}

/* 收到最新开奖 */
function rtOnData(d) {
  const changed = !RT.latest || RT.latest.issue !== d.issue;
  RT.latest = d;
  rtEmit('data', { data: d, changed });
  if (changed) mergeRealtime(d);
}

/* 把最新开奖并入本地历史（去重） */
function mergeRealtime(d) {
  if (!d || !d.issue) return;
  const exist = D.history.find(h => String(h.q) === String(d.issue));
  if (exist) {
    exist.nums = d.balls.slice();
    exist.t = d.special;
    if (!exist.d) exist.d = todayStr();
  } else {
    D.history.unshift({
      q: d.issue,
      d: todayStr(),
      nums: d.balls.slice(),
      t: d.special,
    });
    toast('已收录第 ' + d.issue + ' 期开奖');
  }
  saveData(D);
}
function todayStr() {
  const t = new Date();
  return t.getFullYear() + '-' + ('0' + (t.getMonth() + 1)).slice(-2) + '-' + ('0' + t.getDate()).slice(-2);
}

/* ---------------- JSON 全量同步（主通道） ----------------
 * 数据源：新澳门彩开奖 JSON API（CORS 全开，2026全年数据一次拉全）
 * 启动 + 每60秒 + 回前台时拉取，复用 __nativeSync 合并去重逻辑
 */
const JSON_API = 'https://top.2030kkj.com:2035/lotteryrecord/h5/lottery/search?lotteryType=2&pageNo=1&pageSize=500';

function rtJsonParse(json) {
  try {
    const d = JSON.parse(json);
    const rl = d && d.data && d.data.recordList;
    if (!Array.isArray(rl) || !rl.length) return null;
    const out = [];
    for (const r of rl) {
      const nl = r.numberList || [];
      if (nl.length < 7) continue;
      const nums = nl.slice(0, 6).map(x => parseInt(x.number));
      const t = parseInt(nl[6].number);
      if (nums.some(n => !(n >= 1 && n <= 49)) || !(t >= 1 && t <= 49)) continue;
      const q = String(parseInt(String(r.id).substring(4, 7))).padStart(3, '0');
      out.push({ q, d: r.lotteryTime || '', nums, t });
    }
    return out.length ? out : null;
  } catch (e) { return null; }
}

async function rtJsonSync() {
  if (document.hidden) return;
  try {
    const r = await fetch(JSON_API, { cache: 'no-store' });
    if (!r.ok) return;
    const list = rtJsonParse(await r.text());
    if (list && list.length && window.__nativeSync) window.__nativeSync(list);
  } catch (e) {}
}

/* ---------------- HTTP 轮询兜底 ----------------
 * WS 连不上时，每 60s 拉 qishu.js 的最新期号，
 * 发现新期号提示用户（并尝试从缓存抓取）。
 */
RT.pollTimer = null;
RT.lastPollIssue = null;

function rtStartSync() {
  rtJsonSync();
  if (!RT.jsonTimer) RT.jsonTimer = setInterval(rtJsonSync, 60000);
  rtStartPoll();
}

function rtStopPoll() {
  if (RT.pollTimer) { clearInterval(RT.pollTimer); RT.pollTimer = null; }
  if (RT.jsonTimer) { clearInterval(RT.jsonTimer); RT.jsonTimer = null; }
}

function rtPollOnce() {
  if (RT.status === 'open') return;
  // script 注入绕过 CORS：qishu.js 定义 var qs='NNN期'
  const sc = document.createElement('script');
  sc.src = 'https://lbuk7hdg.01497hh.app:3485/zuyejs/qishu.js?v=' + Date.now();
  sc.onload = () => {
    try {
      const issue = (typeof qs === 'string' ? qs : '').replace('期', '');
      if (!issue) return;
      const changed = RT.lastPollIssue && issue !== RT.lastPollIssue;
      if (changed) {
        // 期号变了：qs 是"下一期"，说明 qs-1 期刚开完 → 拉站内分析 JS 解析结果
        const doneIssue = String(parseInt(issue) - 1);
        rtFetchDrawnResult(doneIssue);
        toast('发现新一期：第' + issue + '期已开奖，正在更新…');
      }
      RT.lastPollIssue = issue;
      if (RT.status !== 'open') {
        RT.status = 'poll';
        rtEmit('status', { state: 'poll', issue });
      }
    } catch (e) {}
    setTimeout(() => { try { sc.remove(); } catch (e) {} }, 100);
  };
  sc.onerror = () => { try { sc.remove(); } catch (e) {} };
  document.head.appendChild(sc);
}

/* 从站内 tmhbtp.js 结果行解析刚开出的一期：res 形如 "本期开：特码猴23。…" */
function rtFetchDrawnResult(issue) {
  const sc = document.createElement('script');
  sc.src = 'https://lbuk7hdg.01497hh.app:3485/zuyejs/tmhbtp.js?v=' + Date.now();
  // 复用 imgTabs 解析器：如果 refsrc 已定义 window.imgTabs 就能解析；否则本地兜底
  if (!window.imgTabs) {
    window.imgTabs = (cfg, rows) => {
      (rows || []).forEach(r => {
        const q = String(r[0]).replace('期', '');
        const res = r[2] || '';
        const m = res.match(/特码[^0-9]*(\d{1,2})/);
        if (q === issue && m) {
          const num = parseInt(m[1]);
          if (num >= 1 && num <= 49) {
            const exist = D.history.find(h => String(h.q) === q);
            if (exist) { exist.t = num; }
            else {
              D.history.unshift({ q, d: todayStr(), nums: [0,0,0,0,0,0], t: num, partial: true });
              D.history.sort((a,b) => parseInt(b.q) - parseInt(a.q));
            }
            saveData(D);
            RT.latest = { issue: q, balls: (D.history.find(h=>h.q===q)||{}).nums || [], special: num, zodiacs: [], specialZodiac: '', nextIssue: issue, nextTime: '', ts: Date.now() };
            rtEmit('data', { data: RT.latest, changed: true });
            toast('已收录第' + q + '期：特码' + num + '（正码待同步）');
          }
        }
      });
    };
  }
  sc.onload = () => { setTimeout(() => { try { sc.remove(); } catch(e){} }, 200); };
  sc.onerror = () => { try { sc.remove(); } catch(e){} };
  document.head.appendChild(sc);
}
