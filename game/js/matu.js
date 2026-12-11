/* ============================================================
 * 码图加载器 · 三重兜底
 * 1. APK 内置图片（assets/img/matu/）
 * 2. 直连 CDN
 * 3. 国内代理镜像（wsrv / images.weserv.nl）
 * ============================================================ */
'use strict';

const MATU = {
  // 内置可用的 期号->类型 集合（打包时生成）
  bundled: {"tmhb":["323","324","325","326","327"],"wpdj":["323","324","325","326","327"],"amgp":["323","324","325","326"]},
};

/* 生成候选 URL 列表 */
function matuCandidates(type, issue) {
  const urls = [];
  // 1) 本地内置
  if (MATU.bundled[type] && MATU.bundled[type].indexOf(String(issue)) >= 0) {
    urls.push('img/matu/' + type + '_' + issue + '.jpg');
  }
  // 2) 直连
  const remote = type === 'amgp'
    ? 'https://amo.jlidesign.com:4949/col/' + issue + '/amgp.jpg'
    : 'https://d34wnmhfohjlps.cloudfront.net/pictures/445522/SxIMG_' + type + '/445522' + issue + '.jpg';
  urls.push(remote);
  // 3) 代理镜像（weserv 国内一般可达）
  urls.push('https://images.weserv.nl/?url=' + encodeURIComponent(remote.replace(/^https?:\/\//, '')));
  urls.push('https://wsrv.nl/?url=' + encodeURIComponent(remote.replace(/^https?:\/\//, '')));
  return urls;
}

/* 依次尝试加载，成功回调 */
function matuLoad(type, issue, imgEl, onOk, onFail) {
  const urls = matuCandidates(type, issue);
  let i = 0;
  function next() {
    if (i >= urls.length) { if (onFail) onFail(); return; }
    const u = urls[i++];
    const probe = new Image();
    const to = setTimeout(() => { probe.onload = probe.onerror = null; next(); }, 8000);
    probe.onload = () => { clearTimeout(to); imgEl.src = u; if (onOk) onOk(u); };
    probe.onerror = () => { clearTimeout(to); next(); };
    probe.src = u;
  }
  next();
}
