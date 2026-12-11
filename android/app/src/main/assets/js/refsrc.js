/* ============================================================
 * 站内参考源聚合 · 码报分析
 * 数据源：0149 站内 zljs/*.js（图片码报 + 文字分析）
 * ============================================================ */
'use strict';

const REF = {
  base: 'https://0149.445522a.app:2026',
  imgBase: 'https://d34wnmhfohjlps.cloudfront.net/pictures/445522',
  loaded: false,
  lastIssue: null,
  lastFetch: 0,
  // 各分析源原始数据
  data: {
    tmhb: [],   // 特码航班：dx/bo/tou/wei
    wpdj: [],   // 王牌对决：xiao/ma/play
    qct3: [],   // 三期内尾数
    qct2: [],   // 两期平特肖
    qct5: [],   // 五期推荐码
    jsyt: [],   // 绝杀一头
    jsyh: [],   // 绝杀一行(五行)
    jsyb: [],   // 绝杀一波
    ptyw: [],   // 平特一尾
    wsdx: [],   // 尾数大小
    hsdx: [],   // 合数大小
    sxsw: [],   // 杀肖杀尾
    wbzt: [],   // 五波准头(五码)
    gsb: [],    // 高手榜标题
  },
  // 图片码报类型
  imgTypes: [
    { key:'tmhb', n:'特码航班', desc:'大小/波色/头尾' },
    { key:'wpdj', n:'王牌对决', desc:'四肖八码' },
  ],
};

function refScript(url) {
  return new Promise((resolve) => {
    const sc = document.createElement('script');
    sc.src = url + '?v=' + Date.now();
    const to = setTimeout(() => { try { sc.remove(); } catch(e){} resolve(null); }, 12000);
    sc.onload = () => { clearTimeout(to); setTimeout(() => { try { sc.remove(); } catch(e){} resolve(true); }, 50); };
    sc.onerror = () => { clearTimeout(to); try { sc.remove(); } catch(e){} resolve(null); };
    document.head.appendChild(sc);
  });
}

/* 拉全部分析源 */
async function refFetchAll() {
  const B = REF.base;
  // 注册临时解析器（站点 js 会调这些全局函数）
  window.imgTabs = (cfg, rows) => {
    const key = cfg && cfg.cls === 'tmhb' ? 'tmhb' : 'wpdj';
    REF.data[key] = (rows || []).map(r => ({
      q: String(r[0]).replace('期', ''),
      st: r[1] || {},
      res: r[2] || '',
    }));
  };
  // qctTable：3期(尾数)/2期(平特肖)/5期(推荐码) 按结构分流
  window.qctTable = (rows) => {
    (rows || []).forEach(r => {
      const qs = r[0] || [];
      if (!qs.length) return;
      const first = String(qs[0]);
      const body = r[1];
      if (Array.isArray(body) && body.length === 1 && typeof body[0] === 'string' && body[0].indexOf('尾数') >= 0) {
        REF.data.qct3.push({ qs, line: body[0], res: r[2] });
      } else if (Array.isArray(body) && body.length === 2 && Array.isArray(body[0])) {
        REF.data.qct5.push({ qs, line: body, res: r[2] });
      } else if (typeof body === 'string' || (Array.isArray(body) && body.every(x => typeof x === 'string'))) {
        REF.data.qct2.push({ qs, line: body, res: r[2] });
      }
    });
  };
  window.postList = (rows) => {
    const arr = (rows || []).map(r => ({ href: r[0], t: r[1], tag: r[2], meta: r[4] || r[3] || '' }));
    if (arr.length && arr[0].href && arr[0].href.indexOf('sx00') >= 0) REF.data.sxsw = arr;
    else REF.data.gsb = arr;
  };
  window.duoOpen = (rows) => {
    const arr = (rows || []).map(r => ({ title: r[0], val: r[1], res: r[2] }));
    if (!arr.length) return;
    const t = arr[0].title || '';
    if (t.indexOf('一头') >= 0) REF.data.jsyt = arr;
    else if (t.indexOf('一行') >= 0) REF.data.jsyh = arr;
    else if (t.indexOf('一波') >= 0) REF.data.jsyb = arr;
    else if (t.indexOf('平特一尾') >= 0) REF.data.ptyw = arr;
    else if (t.indexOf('尾数大小') >= 0) REF.data.wsdx = arr;
    else if (t.indexOf('合数大小') >= 0) REF.data.hsdx = arr;
    else if (t.indexOf('杀肖杀尾') >= 0) {
      REF.data.sxsw = arr.map(x => ({ href: 'sx', t: x.title, val: x.val, res: x.res }));
    }
  };
  window.wuBu = (rows) => {
    REF.data.wbzt = (rows || []).map(r => [r[0], r[1], r[2]]);
  };

  const jobs = [
    refScript(B + '/zljs/tmhbtp.js'),
    refScript(B + '/zljs/wpdjtp.js'),
    refScript(B + '/zljs/3qct.js'),
    refScript(B + '/zljs/2qct.js'),
    refScript(B + '/zljs/5qct.js'),
    refScript(B + '/zljs/jsyt.js'),
    refScript(B + '/zljs/jsyh.js'),
    refScript(B + '/zljs/jsyb.js'),
    refScript(B + '/zljs/ptyw.js'),
    refScript(B + '/zljs/wsdx.js'),
    refScript(B + '/zljs/hsdx.js'),
    refScript(B + '/zljs/sxsw.js'),
    refScript(B + '/zljs/wbzt.js'),
    refScript(B + '/zljs/gsb1.js'),
  ];
  await Promise.all(jobs.map(j => j.catch(()=>null)));

  // 2qct/5qct/wbzt 数据兜底：从全局变量抓
  try {
    if (typeof window.__qct2 !== 'undefined') REF.data.qct2 = window.__qct2;
  } catch(e){}
  REF.loaded = true;
  REF.lastFetch = Date.now();
  rtEmit('ref', { ok: true });
  return REF.data;
}

/* 拿"下一期"期号：tmhb 第一行 */
function refNextIssue() {
  const t = REF.data.tmhb || [];
  return t.length ? t[0].q : null;
}

/* 码图 URL */
function refImgUrl(type, issue) {
  return REF.imgBase + '/SxIMG_' + type + '/445522' + issue + '.jpg';
}

/* ============================================================
 * 聚合投票 → 最优结果
 * 对"下期"的所有推荐做交叉统计：
 *   杀一头/杀一波/杀一行/杀肖杀尾 → 剔除号
 *   三期内尾/两期肖/五期码/王牌八码/五波准头 → 加分
 * ============================================================ */
function refConsensus(issue) {
  const M = buildMap(new Date().getFullYear());
  const add = {};    // 号码加分
  const kill = {};   // 号码剔除标记
  const killZ = {};  // 杀肖
  const killTail = {}; // 杀尾
  const why = {};
  function addN(n, w, reason) {
    if (n < 1 || n > 49) return;
    add[n] = (add[n] || 0) + w;
    (why[n] = why[n] || []).push(reason);
  }
  function killN(n, reason) {
    if (n < 1 || n > 49) return;
    kill[n] = (kill[n] || 0) + 1;
    (why[n] = why[n] || []).push('✂' + reason);
  }

  // 1) 绝杀一头 → 杀 10 个号
  const lastKillHead = (REF.data.jsyt || []).find(r => (r.title||'').indexOf(issue) === 0);
  if (lastKillHead && lastKillHead.val) {
    const h = (lastKillHead.val.match(/«?([0-9])»?/) || [])[1];
    if (h !== undefined) {
      for (let n = 1; n <= 49; n++) if (Math.floor((n-1)/10) === +h) killN(n, '杀' + h + '头');
    }
  }
  // 2) 绝杀一波
  const kb = (REF.data.jsyb || []).find(r => (r.title||'').indexOf(issue) === 0);
  if (kb && kb.val) {
    const bo = kb.val.replace(/[«»]/g,'');
    // 波色映射
    const BO = {
      red:   [1,2,7,8,12,13,18,19,23,24,29,30,34,35,40,45,46],
      blue:  [3,4,9,10,14,15,20,25,26,31,36,37,41,42,47,48],
      green: [5,6,11,16,17,21,22,27,28,32,33,38,39,43,44,49],
    };
    const key = { '红':'red','蓝':'blue','绿':'green' }[bo];
    if (key) BO[key].forEach(n => killN(n, '杀' + bo + '波'));
  }
  // 3) 绝杀一行（五行）→ 每行约10个号，用号码头尾近似五行太难；跳过精确，做展示用
  // 4) 杀肖杀尾
  const sx = (REF.data.sxsw || []).find(r => (r.t||r.title||'').indexOf(issue) === 0);
  const sxVal = sx && (sx.val || sx.title);
  if (sx && sxVal) {
    const mm = String(sxVal).match(/«(.)»\+«?([0-9])»?/);
    if (mm) {
      killZ[mm[1]] = 1;
      killTail[mm[2]] = 1;
      for (let n = 1; n <= 49; n++) {
        if (M.map[n] === mm[1]) killN(n, '杀肖' + mm[1]);
        if (String(n % 10) === mm[2]) killN(n, '杀尾' + mm[2]);
      }
    }
  }
  // 5) 三期内尾数（新3期组）
  const q3 = (REF.data.qct3 || []).find(r => (r.qs||[]).some(q => String(q).indexOf(issue) === 0));
  if (q3 && q3.line) {
    const tails = (q3.line.match(/[0-9]/g) || []);
    tails.forEach(t => {
      for (let n = 1; n <= 49; n++) if (n % 10 === +t) addN(n, 1.2, '尾' + t + '推荐');
    });
  }
  // 6) 两期平特肖
  const q2 = (REF.data.qct2 || []).find(r => (r.qs||[]).some(q => String(q).indexOf(issue) === 0));
  if (q2 && q2.line) {
    const zs = String(Array.isArray(q2.line) ? q2.line.join('') : q2.line).replace(/[«»]/g,'').match(/[\u4e00-\u9fa5]/g) || [];
    zs.forEach(z => {
      (M.byZ[z] || []).forEach(n => addN(n, 1.5, z + '肖推荐'));
    });
  }
  // 7) 五期推荐码（4+4个号）
  const q5 = (REF.data.qct5 || []).find(r => (r.qs||[]).some(q => String(q).indexOf(issue) === 0));
  if (q5 && q5.line) {
    String(Array.isArray(q5.line) ? q5.line.join(',') : q5.line).match(/\d{2}/g).forEach(x => addN(+x, 1.8, '高手推荐码'));
  }
  // 8) 王牌对决：四肖 + 八码
  const wp = (REF.data.wpdj || []).find(r => r.q === issue);
  if (wp && wp.st) {
    if (wp.st.xiao) {
      const zs = wp.st.xiao.match(/[\u4e00-\u9fa5]/g) || [];
      zs.forEach(z => (M.byZ[z]||[]).forEach(n => addN(n, 1.6, '王牌' + z + '肖')));
    }
    if (wp.st.ma) {
      wp.st.ma.split(',').forEach(x => addN(+x, 2.0, '王牌八码'));
    }
  }
  // 9) 五波准头（五码）
  const wb = (REF.data.wbzt || []).find(r => String(r[0]).indexOf(issue) === 0);
  if (wb && wb[1]) {
    String(wb[1]).match(/\d{2}/g).forEach(x => addN(+x, 1.6, '波准五码'));
  }
  // 10) 特码航班：dx/tou/wei
  const tm = (REF.data.tmhb || []).find(r => r.q === issue);
  if (tm && tm.st) {
    if (tm.st.tou) {
      String(tm.st.tou).match(/\d/g).forEach(h => {
        for (let n = 1; n <= 49; n++) if (Math.floor((n-1)/10) === +h) addN(n, 1.2, h + '头推荐');
      });
    }
    if (tm.st.wei) {
      String(tm.st.wei).match(/\d/g).forEach(w => {
        for (let n = 1; n <= 49; n++) if (n % 10 === +w) addN(n, 1.2, w + '尾推荐');
      });
    }
  }

  // 汇总：被杀票数 >=2 直接出局；其余按 add 分排序
  const list = [];
  for (let n = 1; n <= 49; n++) {
    const k = kill[n] || 0;
    const a = add[n] || 0;
    list.push({ n, add: a, kill: k, z: M.map[n],
      ok: k === 0, score: a - k * 2.5, why: (why[n]||[]).slice(0,4) });
  }
  list.sort((x,y) => (y.ok - x.ok) || (y.score - x.score));
  return { list, killZ, killTail, issue };
}

/* 最优特码推荐 TOP N（共识 + 本地 AI 融合） */
function refBest(A, issue, topN) {
  const cons = refConsensus(issue);
  const local = scoreAll(A);
  const merged = cons.list.map(r => ({
    ...r,
    ai: local.scores[r.n] || 0,
    total: r.score * 1.2 + (local.scores[r.n] || 0),
  }));
  merged.sort((a,b) => (b.ok - a.ok) || (b.total - a.total));
  return { merged: merged.slice(0, topN || 10), cons };
}

/* 生成"最优一注"：共识过滤 + 融合分 + 杀肖/尾 */
function refPickBest(A, issue) {
  const { merged, cons } = refBest(A, issue, 20);
  const pool = merged.filter(r => r.ok && r.score > -1);
  const nums = [];
  // 特码取融合分最高
  const te = pool.length ? pool[0] : merged[0];
  // 正码从 2~8 名里挑 6 个
  for (const r of pool.slice(1)) {
    if (nums.length >= 6) break;
    nums.push(r.n);
  }
  while (nums.length < 6 && merged.length) {
    const r = merged.find(x => !nums.includes(x.n) && x.n !== te.n);
    if (!r) break;
    nums.push(r.n);
  }
  return { nums, te: te.n, teWhy: te.why, issue };
}
