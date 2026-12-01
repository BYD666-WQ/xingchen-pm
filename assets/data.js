/* 开奖资料站公共数据层（只读主站公开开奖数据，三源兜底）
 * 来源：789012.com -> raw.githubusercontent.com/BYD666-WQ/xingchen-caixun/gh-pages -> cdn.jsdelivr.net
 * 不写入任何主站数据；所有生肖/波色/尾数/五行均在前端由当期号码实时推导。
 * 生肖 = 号码对应干支的地支；五行 = 对应干支的纳音五行（2026 丙午年起算，春节换年）。
 */
(function () {
  "use strict";

  /* 双源兜底：主站 -> GitHub raw。
   * 原三源里的 jsDelivr（https://cdn.jsdelivr.net/gh/BYD666-WQ/xingchen-caixun@gh-pages/data/）
   * 在本机网络实测连接被重置（curl: (35) Recv failure: Connection was reset），
   * 连不通时每次都会白等一轮，所以从兜底清单移除；URL 语法本身是对的，见 README 说明。 */
  var BASES = [
    "https://789012.com/data/",
    "https://raw.githubusercontent.com/BYD666-WQ/xingchen-caixun/gh-pages/data/"
  ];
  var CACHE_PREFIX = "pm-s03:"; /* 每个站独立缓存前缀，避免互相污染 */
  var FETCH_TIMEOUT = 5000;
  var STALE_MS = 30000;

  var ZHI = ["子","丑","寅","卯","辰","巳","午","未","申","酉","戌","亥"];
  var SX = ["鼠","牛","虎","兔","龙","蛇","马","羊","猴","鸡","狗","猪"];
  /* 三十纳音五行（甲子乙丑海中金……壬戌癸亥大海水） */
  var NAYIN = ["金","火","木","土","金","火","水","土","金","木","水","土","火","木","水","金","火","木","土","金","火","水","土","金","木","水","土","火","木","水"];
  var RED = [1,2,7,8,12,13,18,19,23,24,29,30,34,35,40,45,46];
  var BLUE = [3,4,9,10,14,15,20,25,26,31,36,37,41,42,47,48];
  var WUXING_ORDER = ["金","木","水","火","土"];
  var ZODIAC_ORDER = ["鼠","牛","虎","兔","龙","蛇","马","羊","猴","鸡","狗","猪"];
  var WEEK = ["日","一","二","三","四","五","六"];
  /* 近几年春节日期（月, 日）；用于判断干支年，春节前仍算上一年 */
  var CNY = {2024:[2,10],2025:[1,29],2026:[2,17],2027:[2,6],2028:[1,26],2029:[2,13],2030:[2,3],2031:[1,23],2032:[2,11]};

  var GAMES = [
    {id:"newhk", name:"新港", en:"NEW HK", type:"manual", days:[0,1,2,3,4,5,6], time:"21:34"},
    {id:"newmo", name:"新澳", en:"NEW MACAU", type:"draw", rule:"Macau", match:"新澳", days:[0,1,2,3,4,5,6], time:"21:30"},
    {id:"hk", name:"香港", en:"HONG KONG", type:"draw", rule:"HongKong", match:"香港", days:[2,4,6], time:"21:30"}
  ];

  function pad(n) { n = parseInt(n, 10); return (n < 10 ? "0" : "") + n; }
  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c];
    });
  }
  function dateOf(x) { if (!x) return 0; var t = Date.parse(x); return isNaN(t) ? 0 : t; }
  function shortIssue(v) { var s = String(v == null ? "" : v); return s.length > 3 ? s.slice(-3) : s; }

  /* 当前干支年索引：1984 甲子 = 0，2026 丙午 = 42（春节前算上一年） */
  function yearGanzhi(ms) {
    var d = new Date(ms || Date.now());
    var y = d.getFullYear(), m = d.getMonth() + 1, day = d.getDate();
    var cny = CNY[y];
    var eff = y;
    if (cny && (m < cny[0] || (m === cny[0] && day < cny[1]))) eff = y - 1;
    return ((eff - 1984) % 60 + 60) % 60;
  }
  function ganzhiIndex(num, ms) {
    var n = parseInt(num, 10);
    if (!(n >= 1 && n <= 49)) return -1;
    return ((yearGanzhi(ms) - (n - 1)) % 60 + 60) % 60;
  }
  function zodiacOf(num, ms) { var i = ganzhiIndex(num, ms); return i < 0 ? "" : SX[i % 12]; }
  function wuxingOf(num, ms) { var i = ganzhiIndex(num, ms); return i < 0 ? "" : NAYIN[Math.floor(i / 2)]; }
  function colorOf(num) {
    var n = parseInt(num, 10);
    if (!n) return "";
    if (RED.indexOf(n) >= 0) return "红";
    if (BLUE.indexOf(n) >= 0) return "蓝";
    return "绿";
  }
  function colorClass(c) { return c === "红" ? "r" : (c === "蓝" ? "b" : "g"); }

  /* 号码 -> 展示属性（生肖/波色/尾数/五行全部现算，不读主站 nums 里的派生字段） */
  function attrs(x, ms) {
    var c = pad(x && x.c);
    var n = parseInt(c, 10);
    if (!(n >= 1 && n <= 49)) return null;
    return {c: c, n: n, z: zodiacOf(n, ms), color: colorOf(n), wuxing: wuxingOf(n, ms), tail: n % 10};
  }
  function norm(nums, ms) {
    var out = [];
    (nums || []).forEach(function (x) { var a = attrs(x, ms); if (a) out.push(a); });
    return out;
  }
  function allNums(ms) {
    var out = [];
    for (var n = 1; n <= 49; n++) out.push(attrs({c: pad(n)}, ms));
    return out;
  }
  function numsByZodiac(z, ms) {
    return allNums(ms).filter(function (x) { return x.z === z; });
  }
  /* 当期 + 历史，按时间倒序，只保留有效 7 码记录 */
  function rows(g, n) {
    var out = [];
    [g].concat((g && g.history) || []).forEach(function (r) {
      if (r && r.nums && r.nums.length >= 7) out.push(r);
    });
    return out.slice(0, n || 12);
  }
  function specialOf(nums) {
    var ns = nums || [];
    return ns.length ? ns[ns.length - 1] : null;
  }
  function sumOf(nums) {
    var s = 0;
    (nums || []).forEach(function (x) { var n = parseInt(x && x.c, 10); if (n) s += n; });
    return s;
  }
  function isBig(n) { return parseInt(n, 10) >= 25; }
  function isOdd(n) { return parseInt(n, 10) % 2 === 1; }

  function nextDraw(time, days) {
    var now = Date.now();
    var a = String(time || "21:34").split(":");
    var t = new Date();
    t.setHours(parseInt(a[0], 10) || 21, parseInt(a[1], 10) || 34, 0, 0);
    if (days && days.length) {
      for (var i = 0; i < 21; i++) {
        if (days.indexOf(t.getDay()) >= 0 && t.getTime() > now) return t;
        t = new Date(t.getTime() + 864e5);
      }
      return t;
    }
    if (t.getTime() <= now) t = new Date(t.getTime() + 864e5);
    return t;
  }

  /* 最近一次已经发生的开奖时刻（用于数据里没有开奖日期的彩种，例如香港：只有 issue/nums，
     没有 date；按每周日 21:30 的场次往回找，不能拿文件 updatedAt 当开奖日）。 */
  function lastDraw(ref, time, days) {
    var at = new Date(ref || Date.now());
    var a = String(time || "21:34").split(":");
    var t = new Date(at.getFullYear(), at.getMonth(), at.getDate(), parseInt(a[0], 10) || 21, parseInt(a[1], 10) || 34, 0, 0);
    if (days && days.length) {
      for (var i = 0; i < 14; i++) {
        if (days.indexOf(t.getDay()) >= 0 && t.getTime() <= at.getTime()) return t;
        t = new Date(t.getTime() - 864e5);
      }
      return t;
    }
    if (t.getTime() > at.getTime()) t = new Date(t.getTime() - 864e5);
    return t;
  }
  function fmtLeft(ms) {
    var s = Math.max(0, Math.floor(ms / 1000));
    return pad(Math.floor(s / 3600)) + ":" + pad(Math.floor(s % 3600 / 60)) + ":" + pad(s % 60);
  }
  function fmtClock(ms) {
    if (!ms) return "—";
    var d = new Date(ms);
    return pad(d.getMonth() + 1) + "." + pad(d.getDate()) + " 周" + WEEK[d.getDay()] + " " + pad(d.getHours()) + ":" + pad(d.getMinutes());
  }
  function fmtDate(ms) {
    if (!ms) return "";
    var d = new Date(ms);
    return (d.getMonth() + 1) + "." + d.getDate() + " 周" + WEEK[d.getDay()];
  }

  function resolveFetch(name) {
    return new Promise(function (resolve, reject) {
      var left = BASES.length, done = false;
      BASES.forEach(function (base) {
        var ctrl = (typeof AbortController !== "undefined") ? new AbortController() : null;
        var to = ctrl ? setTimeout(function () { try { ctrl.abort(); } catch (e) {} }, FETCH_TIMEOUT) : null;
        fetch(base + name + "?t=" + Date.now(), {cache: "no-store", signal: ctrl ? ctrl.signal : undefined})
          .then(function (r) { if (!r.ok) throw new Error("http " + r.status); return r.json(); })
          .then(function (j) { if (to) clearTimeout(to); if (!done) { done = true; resolve(j); } })
          .catch(function (e) {
            if (to) clearTimeout(to);
            left--;
            if (left === 0 && !done) reject(e || new Error("all sources failed"));
          });
      });
    });
  }
  /* 带 localStorage 缓存：三源全失败时用上次成功的数据，不白屏 */
  function fetchFile(name) {
    var key = CACHE_PREFIX + name, cached = null;
    try { var raw = localStorage.getItem(key); if (raw) cached = JSON.parse(raw); } catch (e) {}
    var live = resolveFetch(name).then(function (j) {
      try { localStorage.setItem(key, JSON.stringify(j)); } catch (e) {}
      return j;
    });
    if (cached) return live.catch(function () { return cached; });
    return live;
  }

  function manualGame(md, game, now) {
    md = md || {};
    var cur = md.current || {};
    var hist = (md.history || []).slice().sort(function (a, b) { return Number(b.issue) - Number(a.issue); });
    var visible = cur.nums && cur.nums.length >= 7 && (!cur.visibleFrom || dateOf(cur.visibleFrom) <= now);
    var entry = visible ? cur : (hist[0] || {});
    var ms = dateOf(entry.publishedAt) || dateOf(entry.visibleFrom);
    var nums = norm(entry.nums, ms || now);
    var issue = entry.issue;
    var nextIssue = (cur.issue && Number(cur.issue) > Number(issue)) ? cur.issue : Number(issue) + 1;
    var time = md.dailyTime || game.time || "21:34";
    return {
      id: game.id, name: game.name, en: game.en, issue: issue, nums: nums,
      special: specialOf(nums), nextIssue: nextIssue, time: time, days: game.days, date: ms || now,
      history: hist.filter(function (x) { return String(x.issue) !== String(issue); }).map(function (x) {
        var hms = dateOf(x.publishedAt) || dateOf(x.visibleFrom);
        return {issue: x.issue, nums: norm(x.nums, hms || now), date: hms || 0};
      }),
      ready: nums.length >= 7
    };
  }
  function drawGame(dd, game, now) {
    var list = (dd && dd.games) || [];
    var g = list.filter(function (x) { return x.rule === game.rule; })[0] ||
            list.filter(function (x) { return String(x.name).indexOf(game.match) >= 0; })[0] || {};
    var hist = (g.history || []).slice().sort(function (a, b) { return Number(b.issue) - Number(a.issue); });
    var nums = norm(g.nums || (hist[0] && hist[0].nums) || [], now);
    var issue = g.issue || (hist[0] && hist[0].issue);
    /* 当前期的开奖日期：game.date 优先；其次 history 里同期记录的 date；最后才用文件 updatedAt。
       香港每周日开奖，updatedAt 只是数据更新时间，直接拿来当开奖日会写成"11.30 周一"这种错日期。 */
    var curHist = hist.filter(function (x) { return String(x.issue) === String(issue); })[0];
    var ref = updatedAt(dd) || now;
    var ms = (g.date ? dateOf(g.date) : 0) || (curHist ? dateOf(curHist.date) : 0) ||
             lastDraw(ref, game.time, game.days).getTime() || ref;
    return {
      id: game.id, name: game.name, en: game.en, issue: issue, nums: nums,
      special: specialOf(nums), nextIssue: Number(issue || 0) + 1, time: game.time, days: game.days,
      date: ms || now,
      history: hist.filter(function (x) { return String(x.issue) !== String(issue); }).map(function (x) {
        var hms = dateOf(x.date);
        return {issue: x.issue, nums: norm(x.nums, hms || now), date: hms || 0};
      }),
      ready: nums.length >= 7
    };
  }
  function updatedAt(dd) { return dateOf(dd && dd.updatedAt); }

  function gameFrom(state, game, now) {
    if (!game) return null;
    if (game.type === "manual") return state.manual ? manualGame(state.manual, game, now) : null;
    return state.draw ? drawGame(state.draw, game, now) : null;
  }

  window.PM = {
    GAMES: GAMES, BASES: BASES, CACHE_PREFIX: CACHE_PREFIX, STALE_MS: STALE_MS,
    pad: pad, esc: esc, dateOf: dateOf, shortIssue: shortIssue,
    zodiacOf: zodiacOf, wuxingOf: wuxingOf, colorOf: colorOf, colorClass: colorClass,
    attrs: attrs, norm: norm, allNums: allNums, numsByZodiac: numsByZodiac, rows: rows, specialOf: specialOf, sumOf: sumOf, isBig: isBig, isOdd: isOdd,
    nextDraw: nextDraw, lastDraw: lastDraw, fmtLeft: fmtLeft, fmtClock: fmtClock, fmtDate: fmtDate,
    fetchFile: fetchFile, manualGame: manualGame, drawGame: drawGame, gameFrom: gameFrom,
    WUXING_ORDER: WUXING_ORDER, ZODIAC_ORDER: ZODIAC_ORDER, RED: RED, BLUE: BLUE, NAYIN: NAYIN
  };
})();