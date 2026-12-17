/* Season story for a team page: a written summary of the season so far, from the season bundle.
   window.TEAM_STORY(host, D, team, opts) fills host; opts.cup (UCL) drops the league-pace line.
   Used by site/team.js and the UCL team page (XUCL/ucl_dashboard/team.js). */
(function () {
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function f1(x) { return (Math.round(x * 10) / 10).toFixed(1); }
  function f2(x) { return (Math.round(x * 100) / 100).toFixed(2); }
  function bi(en, he, tag) { tag = tag || "span"; return "<" + tag + ' data-he="' + esc(he) + '">' + esc(en) + "</" + tag + ">"; }
  /* ---------- season story: a written summary of the season so far, from the season bundle ---------- */
  // Points against expected points (each game's xG turned into win/draw/loss odds with two
  // independent Poisson counts), the runs, home and away, how the points came (from behind / thrown
  // away, from the goal timeline), first half of the games against the second, best and worst results.
  function pois(l, k) { var f = 1; for (var i = 2; i <= k; i++) f *= i; return Math.pow(l, k) * Math.exp(-l) / f; }
  function xPts(xf, xa) {
    var w = 0, d = 0;
    for (var i = 0; i <= 10; i++) for (var j = 0; j <= 10; j++) { var p = pois(xf, i) * pois(xa, j); if (i > j) w += p; else if (i === j) d += p; }
    return 3 * w + d;
  }
  window.TEAM_STORY = function (host, D, team, opts) {
    opts = opts || {};
    var all = (D.matches || []).filter(function (m) { return m.played && m.hs != null && m.as != null; })
      .sort(function (a, b) { return String(a.kickoff || a.date).localeCompare(String(b.kickoff || b.date)); });
    var g = all.filter(function (m) { return m.home === team || m.away === team; }).map(function (m) {
      var h = m.home === team, f = h ? m.hs : m.as, a = h ? m.as : m.hs;
      return { m: m, h: h, opp: h ? m.away : m.home, f: f, a: a, r: f > a ? "W" : f < a ? "L" : "D", pts: f > a ? 3 : f === a ? 1 : 0,
               xf: h ? m.xg_home : m.xg_away, xa: h ? m.xg_away : m.xg_home };
    });
    if (g.length < 3) { host.innerHTML = ""; return; }
    var P = [], row = (D.standings || []).filter(function (r) { return r.team === team; })[0] || {}, nT = (D.standings || []).length || 20;
    var pts = g.reduce(function (t, x) { return t + x.pts; }, 0), n = g.length;
    // 1 · where they stand
    var ppg = pts / n, rounds = (nT - 1) * 2;
    var wdl = [g.filter(function (x) { return x.r === "W"; }).length, g.filter(function (x) { return x.r === "D"; }).length, g.filter(function (x) { return x.r === "L"; }).length];
    if (opts.cup) P.push(bi(team + " have played " + n + " games: " + wdl[0] + " won, " + wdl[1] + " drawn, " + wdl[2] + " lost (" + f2(ppg) + " points a game)" + (row.rank ? "; " + ordinal(row.rank) + " in the league-phase table" : "") + ".",
      team + " שיחקה " + n + " משחקים: " + wdl[0] + " ניצחונות, " + wdl[1] + " תיקו, " + wdl[2] + " הפסדים (" + f2(ppg) + " נקודות למשחק)" + (row.rank ? "; מקום " + row.rank + " בטבלת שלב הליגה" : "") + ".", "p"));
    else P.push(bi(team + (row.rank ? " are " + ordinal(row.rank) : " have") + " with " + pts + " points from " + n + " games (" + f2(ppg) + " a game, a pace of about " + Math.round(ppg * rounds) + " over " + rounds + " games).",
      team + " במקום ה־" + (row.rank || "–") + " עם " + pts + " נקודות מ־" + n + " משחקים (" + f2(ppg) + " למשחק, קצב של כ־" + Math.round(ppg * rounds) + " נקודות ב־" + rounds + " משחקים).", "p"));
    // 2 · points against expected points, and the xG table
    var gx = g.filter(function (x) { return x.xf != null && x.xa != null; });
    if (gx.length >= 3) {
      var xp = gx.reduce(function (t, x) { return t + xPts(x.xf, x.xa); }, 0), ap = gx.reduce(function (t, x) { return t + x.pts; }, 0), dlt = ap - xp;
      var tab = {};
      all.forEach(function (m) {
        if (m.xg_home == null || m.xg_away == null) return;
        [[m.home, m.xg_home, m.xg_away], [m.away, m.xg_away, m.xg_home]].forEach(function (s) { tab[s[0]] = (tab[s[0]] || 0) + xPts(s[1], s[2]); });
      });
      var order = Object.keys(tab).sort(function (a, b) { return tab[b] - tab[a]; }), xr = order.indexOf(team) + 1;
      var verdict = Math.abs(dlt) < 3 ? ["about what their chances were worth", "בערך מה ששווי המצבים שלה מצדיק"]
        : dlt > 0 ? ["more than their chances were worth: results have run ahead of performances, and that gap tends to close", "יותר ממה ששווי המצבים שלה מצדיק: התוצאות מקדימות את המשחק, ופער כזה נוטה להיסגר"]
        : ["fewer than their chances were worth: performances have been better than results, which usually catch up", "פחות ממה ששווי המצבים שלה מצדיק: המשחק טוב מהתוצאות, ולרוב התוצאות משיגות אותו"];
      P.push(bi("From the chances created and allowed (xG), their games were worth " + f1(xp) + " points; they took " + ap + ", " + verdict[0] + "." + (xr ? " On expected points they would be " + ordinal(xr) + "." : ""),
        "לפי המצבים שיצרה ואפשרה (xG), המשחקים שלה היו שווים " + f1(xp) + " נקודות; היא לקחה " + ap + ", " + verdict[1] + "." + (xr ? " בטבלת הנקודות הצפויות היא הייתה במקום ה־" + xr + "." : ""), "p"));
    }
    // 3 · first half of the games against the second
    if (n >= 8) {
      var k = Math.floor(n / 2), a1 = g.slice(0, k), a2 = g.slice(k);
      var p1 = a1.reduce(function (t, x) { return t + x.pts; }, 0) / a1.length, p2 = a2.reduce(function (t, x) { return t + x.pts; }, 0) / a2.length;
      var xd = function (arr) { var q = arr.filter(function (x) { return x.xf != null; }); return q.length ? q.reduce(function (t, x) { return t + x.xf - x.xa; }, 0) / q.length : null; };
      var x1 = xd(a1), x2 = xd(a2), sg = function (v) { return (v >= 0 ? "+" : "") + f2(v); };
      var trend = Math.abs(p2 - p1) < 0.35 ? ["steady", "יציבה"] : p2 > p1 ? ["improving", "במגמת שיפור"] : ["fading", "בירידה"];
      P.push(bi("The season is " + trend[0] + ": " + f2(p1) + " points a game in their first " + a1.length + " games, " + f2(p2) + " in the last " + a2.length +
          (x1 != null && x2 != null ? " (xG difference per game " + sg(x1) + " then " + sg(x2) + ")" : "") + ".",
        "העונה " + trend[1] + ": " + f2(p1) + " נקודות למשחק ב־" + a1.length + " המשחקים הראשונים, " + f2(p2) + " ב־" + a2.length + " האחרונים" +
          (x1 != null && x2 != null ? " (הפרש xG למשחק " + sg(x1) + " ואחר כך " + sg(x2) + ")" : "") + ".", "p"));
    }
    // 4 · runs
    function longest(test) { var best = 0, cur = 0, end = -1; g.forEach(function (x, i) { cur = test(x) ? cur + 1 : 0; if (cur > best) { best = cur; end = i; } }); return { n: best, end: end }; }
    var unb = longest(function (x) { return x.r !== "L"; }), wl = longest(function (x) { return x.r !== "W"; }), ws = longest(function (x) { return x.r === "W"; });
    var runs = [], runsH = [];
    // the longest run this season; "(still going)" only when it runs up to the latest game
    if (ws.n >= 3) { runs.push("best winning run " + ws.n + (ws.end === n - 1 ? " (still going)" : "")); runsH.push("רצף הניצחונות הארוך " + ws.n + (ws.end === n - 1 ? " (עדיין נמשך)" : "")); }
    if (unb.n >= 4 && unb.n > ws.n) { runs.push("longest unbeaten run " + unb.n + (unb.end === n - 1 ? " (still going)" : "")); runsH.push("הרצף הארוך בלי הפסד " + unb.n + (unb.end === n - 1 ? " (עדיין נמשך)" : "")); }
    if (wl.n >= 4) { runs.push("longest run without a win " + wl.n + (wl.end === n - 1 ? " (still going)" : "")); runsH.push("הרצף הארוך בלי ניצחון " + wl.n + (wl.end === n - 1 ? " (עדיין נמשך)" : "")); }
    if (runs.length) P.push(bi("Runs: " + runs.join("; ") + ".", "רצפים: " + runsH.join("; ") + ".", "p"));
    // 5 · home and away
    var hm = g.filter(function (x) { return x.h; }), aw = g.filter(function (x) { return !x.h; });
    if (hm.length >= 2 && aw.length >= 2) {
      var pp = function (arr) { return arr.reduce(function (t, x) { return t + x.pts; }, 0) / arr.length; }, ph = pp(hm), pa = pp(aw);
      var note = ph - pa >= 0.8 ? [" Much stronger at home.", " חזקה הרבה יותר בבית."] : pa - ph >= 0.3 ? [" Better away than at home, which is unusual.", " טובה יותר בחוץ מאשר בבית, וזה לא שכיח."] : ["", ""];
      P.push(bi("At home " + f2(ph) + " points a game from " + hm.length + ", away " + f2(pa) + " from " + aw.length + "." + note[0],
        "בבית " + f2(ph) + " נקודות למשחק מ־" + hm.length + ", בחוץ " + f2(pa) + " מ־" + aw.length + "." + note[1], "p"));
    }
    // 6 · points won from behind and thrown away from ahead (goal timeline)
    var won = 0, lost = 0, nw = 0, nl = 0;
    g.forEach(function (x) {
      if (!x.m.gt || !x.m.gt.g) return;
      var d = 0, behind = false, ahead = false;
      x.m.gt.g.forEach(function (ev) { d += (ev[1] === 0) === x.h ? 1 : -1; if (d < 0) behind = true; if (d > 0) ahead = true; });
      if (behind && x.pts > 0) { won += x.pts; nw++; }
      if (ahead && x.pts < 3) { lost += 3 - x.pts; nl++; }
    });
    var pl = function (k, w) { return k + " " + w + (k === 1 ? "" : "s"); };
    var plH = function (k, one, many) { return k === 1 ? one : k + " " + many; };
    if (nw || nl) P.push(bi("Character: " + pl(won, "point") + " won after falling behind (" + pl(nw, "game") + "), " + pl(lost, "point") + " dropped from winning positions (" + pl(nl, "game") + ").",
      "אופי: " + plH(won, "נקודה אחת", "נקודות") + " אחרי פיגור (" + plH(nw, "משחק אחד", "משחקים") + "), " + plH(lost, "נקודה אחת", "נקודות") + " שאבדו ממצב של יתרון (" + plH(nl, "משחק אחד", "משחקים") + ").", "p"));
    // 7 · best and worst results
    var by = function (sgn) { return g.slice().sort(function (p, q) { return sgn * ((q.f - q.a) - (p.f - p.a)) || sgn * (q.f - p.f); })[0]; };
    var best = by(1), worst = by(-1), res = function (x, he) { return (x.h ? (he ? "בבית מול " : "at home to ") : (he ? "בחוץ מול " : "away at ")) + x.opp + " " + x.f + "-" + x.a; };
    var bw = [], bh = [];
    if (best && best.f > best.a) { bw.push("best result " + res(best)); bh.push("התוצאה הטובה ביותר: " + res(best, true)); }
    if (worst && worst.f < worst.a) { bw.push("heaviest defeat " + res(worst)); bh.push("ההפסד הכבד ביותר: " + res(worst, true)); }
    if (bw.length) P.push(bi(bw.join("; ").replace(/^./, function (c) { return c.toUpperCase(); }) + ".", bh.join("; ") + ".", "p"));
    host.innerHTML = P.join("") + bi("Written automatically from this season's results, xG and goal times. Expected points turn each game's xG into win, draw and loss odds.",
      "נכתב אוטומטית מתוצאות העונה, ה־xG וזמני השערים. נקודות צפויות הופכות את ה־xG של כל משחק לסיכויי ניצחון, תיקו והפסד.", "p").replace("<p ", '<p class="tp-story-note" ');
  };
  function ordinal(n) { var s = ["th", "st", "nd", "rd"], v = n % 100; return n + (s[(v - 20) % 10] || s[v] || s[0]); }
})();
