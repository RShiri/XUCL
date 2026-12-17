/* Match analysis: a short written report on one match, the first section of every Match Centre.
   Assembled from rules over the match file (shots, goals, line-ups, saves) and the season bundle
   (team stats, earlier results): nothing is estimated or invented beyond what those numbers say.
   window.MATCH_STORY(host, D, rec, season) fills `host`; D is the unpacked match file, rec its
   row in the season bundle (may be null), season the bundle itself (for form streaks).
   English with Hebrew in data-he (the site's language switch swaps it). */
(function () {
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function bi(en, he, tag, cls) { tag = tag || "p"; return "<" + tag + (cls ? ' class="' + cls + '"' : "") + ' data-he="' + esc(he) + '">' + esc(en) + "</" + tag + ">"; }
  function sum(a, f) { return a.reduce(function (t, x) { return t + (f(x) || 0); }, 0); }
  function f2(x) { return (Math.round(x * 100) / 100).toFixed(2); }
  function f1(x) { return (Math.round(x * 10) / 10).toFixed(1); }
  function pct(x) { return Math.round(x * 100); }
  function nth(n) { var s = ["th", "st", "nd", "rd"], v = n % 100; return n + (s[(v - 20) % 10] || s[v] || s[0]); }
  function times(n) { return n === 2 ? "twice" : n === 3 ? "three times" : n + " times"; }
  function timesHe(n) { return n === 2 ? "פעמיים" : n === 3 ? "שלוש פעמים" : n + " פעמים"; }

  // Goals distribution of one side: each shot is a coin with its xG as the chance of a goal.
  function goalDist(shots) {
    var p = [1];
    shots.forEach(function (s) {
      var q = Math.min(Math.max(+s.xg || 0, 0), 0.99), n = new Array(p.length + 1).fill(0);
      for (var i = 0; i < p.length; i++) { n[i] += p[i] * (1 - q); n[i + 1] += p[i] * q; }
      p = n;
    });
    return p;
  }
  function outcome(hs, as) {
    var h = goalDist(hs), a = goalDist(as), w = 0, d = 0, l = 0;
    for (var i = 0; i < h.length; i++) for (var j = 0; j < a.length; j++) {
      var p = h[i] * a[j];
      if (i > j) w += p; else if (i === j) d += p; else l += p;
    }
    return { home: w, draw: d, away: l };
  }

  function players(D, side) {
    var L = (D.lineups || {})[side] || {};
    return [].concat(Array.isArray(L.starters) ? L.starters : [], Array.isArray(L.subs) ? L.subs : []);
  }

  // Form before and after this match, from the season bundle's earlier results.
  function streakLine(D, rec, season) {
    var all = ((season && season.matches) || []).filter(function (m) { return m.played && m.hs != null && m.as != null; });
    if (!rec || !all.length) return null;
    var when = String(rec.kickoff || rec.date || D.date || "");
    function res(team, m) { var mine = m.home === team ? m.hs : m.as, theirs = m.home === team ? m.as : m.hs; return mine > theirs ? "W" : mine < theirs ? "L" : "D"; }
    function before(team) {
      return all.filter(function (m) { return (m.home === team || m.away === team) && String(m.kickoff || m.date || "") < when && String(m.id) !== String(rec.id); })
        .sort(function (a, b) { return String(a.kickoff || a.date).localeCompare(String(b.kickoff || b.date)); })
        .map(function (m) { return res(team, m); });
    }
    function run(arr, ok) { var n = 0; for (var i = arr.length - 1; i >= 0 && ok(arr[i]); i--) n++; return n; }
    var out = [];
    [["home", rec.home], ["away", rec.away]].forEach(function (t) {
      var team = t[1], prev = before(team), now = res(team, rec);
      if (now === "W") {
        var winless = run(prev, function (r) { return r !== "W"; }), wins = run(prev, function (r) { return r === "W"; });
        if (winless >= 3 && winless < prev.length + 1) out.push([team + "'s first win in " + (winless + 1) + " games.", "הניצחון הראשון של " + team + " אחרי " + winless + " משחקים בלי ניצחון."]);
        else if (wins >= 2) out.push([team + "'s " + nth(wins + 1) + " win in a row.", "הניצחון ה־" + (wins + 1) + " ברציפות של " + team + "."]);
      } else if (now === "L") {
        var unbeaten = run(prev, function (r) { return r !== "L"; }), losses = run(prev, function (r) { return r === "L"; });
        if (unbeaten >= 5) out.push(["It ends " + team + "'s " + unbeaten + "-game unbeaten run.", "זה עוצר רצף של " + unbeaten + " משחקים בלי הפסד של " + team + "."]);
        else if (losses >= 2) out.push([team + " have now lost " + (losses + 1) + " in a row.", team + " הפסידה " + (losses + 1) + " משחקים ברציפות."]);
      } else {
        var unb = run(prev, function (r) { return r !== "L"; });
        if (unb >= 5) out.push([team + " are unbeaten in " + (unb + 1) + " games.", team + " לא הפסידה כבר " + (unb + 1) + " משחקים."]);
      }
    });
    return out.length ? [out.map(function (x) { return x[0]; }).join(" "), out.map(function (x) { return x[1]; }).join(" ")] : null;
  }

  function story(D, rec, season) {
    var H = D.home.name, A = D.away.name, hsc = D.home.score, asc = D.away.score;
    if (hsc == null || asc == null) return null;
    var shots = D.shots || [], goals = (D.goals || []).slice().sort(function (a, b) { return (a.min || 0) - (b.min || 0); });
    var sh = { home: shots.filter(function (s) { return s.team === "home"; }), away: shots.filter(function (s) { return s.team === "away"; }) };
    var xg = { home: sum(sh.home, function (s) { return s.xg; }), away: sum(sh.away, function (s) { return s.xg; }) };
    var name = { home: H, away: A }, score = { home: hsc, away: asc }, other = { home: "away", away: "home" };
    var st = (rec && rec.stats) || {};
    var lines = [];

    // 1 · the result, and whether the chances back it up
    if (shots.length) {
      var p = outcome(sh.home, sh.away);
      if (hsc !== asc) {
        var w = hsc > asc ? "home" : "away", l = other[w], pw = p[w];
        var head = name[w] + " beat " + name[l] + " " + Math.max(hsc, asc) + "-" + Math.min(hsc, asc), hhead = name[w] + " ניצחה את " + name[l] + " " + Math.max(hsc, asc) + "-" + Math.min(hsc, asc);
        var xs = f2(xg[w]) + " xG to " + f2(xg[l]), hxs = f2(xg[w]) + " xG מול " + f2(xg[l]);
        if (pw >= 0.6) lines.push(bi(head + ", and the chances back it up: " + xs + ". Replaying every shot with its xG, they win this game " + pct(pw) + "% of the time.",
          hhead + ", והמצבים מגבים את זה: " + hxs + ". אם משחקים מחדש כל בעיטה לפי ה־xG שלה, היא מנצחת במשחק כזה ב־" + pct(pw) + "% מהפעמים."));
        else if (pw < 0.35) lines.push(bi(head + " against the run of the chances: " + xs + ". Replaying every shot with its xG, they win this game only " + pct(pw) + "% of the time, and " + name[l] + " " + pct(p[l]) + "%.",
          hhead + " למרות המצבים: " + hxs + ". אם משחקים מחדש כל בעיטה לפי ה־xG שלה, היא מנצחת במשחק כזה רק ב־" + pct(pw) + "% מהפעמים, ו־" + name[l] + " ב־" + pct(p[l]) + "%."));
        else lines.push(bi(head + " in a game that was close on chances: " + xs + ". Replaying every shot with its xG, they win it " + pct(pw) + "% of the time.",
          hhead + " במשחק צמוד מבחינת מצבים: " + hxs + ". אם משחקים מחדש כל בעיטה לפי ה־xG שלה, היא מנצחת בו ב־" + pct(pw) + "% מהפעמים."));
      } else {
        var dh = H + " and " + A + " drew " + hsc + "-" + asc, hdh = H + " ו־" + A + " סיימו " + hsc + "-" + asc;
        var fav = p.home >= p.away ? "home" : "away";
        if (p[fav] >= 0.55) lines.push(bi(dh + ", and " + name[fav] + " will feel it was a win thrown away: " + f2(xg[fav]) + " xG to " + f2(xg[other[fav]]) + ", a win " + pct(p[fav]) + "% of the time when every shot is replayed with its xG.",
          hdh + ", ו־" + name[fav] + " תרגיש שהחמיצה ניצחון: " + f2(xg[fav]) + " xG מול " + f2(xg[other[fav]]) + ", ניצחון ב־" + pct(p[fav]) + "% מהפעמים כשמשחקים מחדש כל בעיטה לפי ה־xG שלה."));
        else lines.push(bi(dh + ", a fair result on chances: " + f2(xg.home) + " xG to " + f2(xg.away) + " (a draw " + pct(p.draw) + "% of the time when every shot is replayed with its xG).",
          hdh + ", תוצאה הוגנת לפי המצבים: " + f2(xg.home) + " xG מול " + f2(xg.away) + " (תיקו ב־" + pct(p.draw) + "% מהפעמים כשמשחקים מחדש כל בעיטה לפי ה־xG שלה)."));
      }
      if (D.home.pens != null && D.away.pens != null) {
        var pwn = D.home.pens > D.away.pens ? H : A;
        lines.push(bi(pwn + " went through on penalties, " + Math.max(D.home.pens, D.away.pens) + "-" + Math.min(D.home.pens, D.away.pens) + ".",
          pwn + " עלתה בפנדלים, " + Math.max(D.home.pens, D.away.pens) + "-" + Math.min(D.home.pens, D.away.pens) + "."));
      }
    } else {
      lines.push(bi(H + " " + hsc + "-" + asc + " " + A + ". There are no shot events for this match, so the analysis stops here.",
        H + " " + hsc + "-" + asc + " " + A + ". אין למשחק הזה נתוני בעיטות, אז הניתוח נעצר כאן."));
      return lines;
    }

    // 2 · finishing: who made more (or less) of their chances, and the biggest miss
    var fin = [], hfin = [];
    ["home", "away"].forEach(function (t) {
      var g = goals.filter(function (x) { return x.team === t && !x.own; }).length, d = g - xg[t];
      var nsh = sh[t].length, sot = sh[t].filter(function (s) { return s.onTarget; }).length;
      if (d >= 1) { fin.push(name[t] + " were clinical: " + g + (g === 1 ? " goal" : " goals") + " from " + f2(xg[t]) + " xG (" + nsh + " shots, " + sot + " on target)."); hfin.push(name[t] + " הייתה יעילה מאוד: " + (g === 1 ? "שער אחד" : g + " שערים") + " מ־" + f2(xg[t]) + " xG (" + nsh + " בעיטות, " + sot + " למסגרת)."); }
      else if (d <= -1) { fin.push(name[t] + " wasted their chances: " + g + (g === 1 ? " goal" : " goals") + " from " + f2(xg[t]) + " xG (" + nsh + " shots, " + sot + " on target)."); hfin.push(name[t] + " בזבזה את המצבים: " + (g === 1 ? "שער אחד" : g + " שערים") + " מ־" + f2(xg[t]) + " xG (" + nsh + " בעיטות, " + sot + " למסגרת)."); }
    });
    var miss = shots.filter(function (s) { return !s.goal; }).sort(function (a, b) { return b.xg - a.xg; })[0];
    if (miss && miss.xg >= 0.3) {
      var pen = miss.sit === "Penalty";
      fin.push((pen ? miss.player + " (" + name[miss.team] + ") missed a penalty in the " + nth(miss.min) + " minute." :
        "The biggest miss: " + miss.player + " (" + name[miss.team] + ") in the " + nth(miss.min) + " minute, a " + f2(miss.xg) + " xG chance" + (miss.post ? " that hit the woodwork." : ".")));
      hfin.push(pen ? miss.player + " (" + name[miss.team] + ") החמיץ פנדל בדקה ה־" + miss.min + "." :
        "ההחמצה הגדולה: " + miss.player + " (" + name[miss.team] + ") בדקה ה־" + miss.min + ", מצב של " + f2(miss.xg) + " xG" + (miss.post ? " שנעצר בקורה." : "."));
    }
    if (fin.length) lines.push(bi(fin.join(" "), hfin.join(" ")));

    // 3 · how it unfolded: first goal, comebacks, late deciders, the halves, red cards
    var flow = [], hflow = [];
    if (goals.length) {
      var s = { home: 0, away: 0 }, worst = { home: 0, away: 0 }, prevRes = "D", decider = null;
      goals.forEach(function (g) {
        s[g.team]++;
        worst.home = Math.min(worst.home, s.home - s.away); worst.away = Math.min(worst.away, s.away - s.home);
        var r = s.home > s.away ? "H" : s.home < s.away ? "A" : "D";
        if (r !== prevRes) decider = g;
        prevRes = r;
      });
      var g0 = goals[0], scorer0 = g0.own ? "an own goal" : g0.scorer, hscorer0 = g0.own ? "שער עצמי" : g0.scorer;
      var fr = hsc > asc ? "home" : hsc < asc ? "away" : null;
      if (!fr && worst.home <= -1 && worst.away <= -1) {
        flow.push("A back-and-forth game: both sides came from behind.");
        hflow.push("משחק הלוך־חזור: שתי הקבוצות חזרו מפיגור.");
      } else ["home", "away"].forEach(function (t) {
        if (worst[t] <= -1 && (fr === t || !fr)) {
          var down = -worst[t];
          flow.push(name[t] + " came back from " + down + (down === 1 ? " goal" : " goals") + " down to " + (fr === t ? "win" : "draw") + ".");
          hflow.push(name[t] + " חזרה מפיגור של " + (down === 1 ? "שער" : down + " שערים") + (fr === t ? " וניצחה." : " לתיקו."));
        }
      });
      if (!flow.length) {
        flow.push(name[g0.team] + " scored first, through " + scorer0 + " in the " + nth(g0.min) + " minute.");
        hflow.push(name[g0.team] + " פתחה את הניקוד, " + hscorer0 + " בדקה ה־" + g0.min + ".");
      }
      if (decider && decider.min >= 80) {
        var who = decider.own ? "an own goal" : decider.scorer, hwho = decider.own ? "שער עצמי" : decider.scorer;
        flow.push("Settled late: " + who + " in the " + nth(decider.min) + " minute.");
        hflow.push("ההכרעה הגיעה מאוחר: " + hwho + " בדקה ה־" + decider.min + ".");
      }
      var byScorer = {};
      goals.forEach(function (g) { if (!g.own && g.scorer) byScorer[g.scorer] = (byScorer[g.scorer] || 0) + 1; });
      Object.keys(byScorer).forEach(function (n) {
        if (byScorer[n] >= 2) { flow.push(n + " scored " + times(byScorer[n]) + "."); hflow.push(n + " כבש " + timesHe(byScorer[n]) + "."); }
      });
    }
    var half = function (t, h) { return sum(sh[t].filter(function (s) { return h === 1 ? s.min <= 45 : s.min > 45; }), function (s) { return s.xg; }); };
    var h1 = half("home", 1) - half("away", 1), h2 = half("home", 2) - half("away", 2);
    if (Math.abs(h1) >= 0.5 && Math.abs(h2) >= 0.5 && (h1 > 0) !== (h2 > 0)) {
      var t1 = h1 > 0 ? "home" : "away", t2 = other[t1];
      flow.push(name[t1] + " had the better of the first half (" + f2(half(t1, 1)) + " xG to " + f2(half(t2, 1)) + "), " + name[t2] + " the second (" + f2(half(t2, 2)) + " to " + f2(half(t1, 2)) + ").");
      hflow.push(name[t1] + " הייתה טובה יותר במחצית הראשונה (" + f2(half(t1, 1)) + " xG מול " + f2(half(t2, 1)) + "), ו־" + name[t2] + " בשנייה (" + f2(half(t2, 2)) + " מול " + f2(half(t1, 2)) + ").");
    } else if (Math.abs(h1) >= 0.4 && Math.abs(h2) >= 0.4 && (h1 > 0) === (h2 > 0)) {
      var td = h1 > 0 ? "home" : "away";
      flow.push(name[td] + " created more in both halves (" + f2(half(td, 1)) + " and " + f2(half(td, 2)) + " xG, against " + f2(half(other[td], 1)) + " and " + f2(half(other[td], 2)) + ").");
      hflow.push(name[td] + " ייצרה יותר בשתי המחציות (" + f2(half(td, 1)) + " ו־" + f2(half(td, 2)) + " xG, מול " + f2(half(other[td], 1)) + " ו־" + f2(half(other[td], 2)) + ").");
    }
    ["home", "away"].forEach(function (t) {
      players(D, t).filter(function (q) { return q.rc; }).forEach(function (q) {
        flow.push(q.name + " (" + name[t] + ") was sent off" + (q.off != null ? " in the " + nth(q.off) + " minute." : "."));
        hflow.push(q.name + " (" + name[t] + ") הורחק" + (q.off != null ? " בדקה ה־" + q.off + "." : "."));
      });
    });
    if (flow.length) lines.push(bi(flow.join(" "), hflow.join(" ")));

    // 4 · control: the ball, the final third and the press
    var ctl = [], hctl = [];
    if (st.possession && st.possession[0] != null) {
      var pt = st.possession[0] >= st.possession[1] ? "home" : "away", pi = pt === "home" ? 0 : 1, po = 1 - pi;
      if (Math.abs(st.possession[0] - st.possession[1]) >= 10) {
        var lost = score[pt] < score[other[pt]], drew = score[pt] === score[other[pt]];
        var ex = D.extras || {}, tb = ex.touches_box, ft = ex.final_third;
        var extraEn = tb ? ", with " + tb[pi] + " touches in the opposition box to " + tb[po] : ft ? ", with " + ft[pi] + " final-third passes to " + ft[po] : "";
        var extraHe = tb ? ", עם " + tb[pi] + " נגיעות ברחבת היריבה מול " + tb[po] : ft ? ", עם " + ft[pi] + " מסירות בשליש האחרון מול " + ft[po] : "";
        ctl.push(name[pt] + " had " + st.possession[pi] + "% of the ball" + (st.passes ? " and " + st.passes[pi] + " passes to " + st.passes[po] : "") + extraEn +
          (lost ? ", and still lost." : drew ? ", but could not turn it into a win." : "."));
        hctl.push("ל־" + name[pt] + " היה הכדור " + st.possession[pi] + "% מהזמן" + (st.passes ? " ו־" + st.passes[pi] + " מסירות מול " + st.passes[po] : "") + extraHe +
          (lost ? ", ובכל זאת הפסידה." : drew ? ", אבל זה לא הספיק לניצחון." : "."));
      }
    }
    if (rec && rec.ppda_home != null && rec.ppda_away != null) {
      var ph = rec.ppda_home, pa = rec.ppda_away, pr = ph <= pa ? "home" : "away", lo = Math.min(ph, pa), hi = Math.max(ph, pa);
      if (lo <= 10 && hi - lo >= 5) {
        ctl.push(name[pr] + " pressed much higher: they let the opponent make " + f1(lo) + " passes per defensive action (PPDA), against " + f1(hi) + ".");
        hctl.push(name[pr] + " לחצה הרבה יותר גבוה: היא נתנה ליריבה " + f1(lo) + " מסירות לכל פעולה הגנתית (PPDA), מול " + f1(hi) + ".");
      }
    }
    if (ctl.length) lines.push(bi(ctl.join(" "), hctl.join(" ")));

    // 5 · players: player of the match, the keepers
    var pl = [], hpl = [];
    var all = [].concat(players(D, "home").map(function (q) { return [q, "home"]; }), players(D, "away").map(function (q) { return [q, "away"]; }));
    var motm = all.filter(function (o) { return o[0].motm; })[0] ||
      all.filter(function (o) { return o[0].rating != null && (o[0].mins || 0) >= 30; }).sort(function (a, b) { return b[0].rating - a[0].rating; })[0];
    if (motm) {
      var q = motm[0], bits = [], hbits = [];
      if (q.rating != null) { bits.push("rating " + (+q.rating).toFixed(1)); hbits.push("ציון " + (+q.rating).toFixed(1)); }
      if (q.g) { bits.push(q.g + (q.g === 1 ? " goal" : " goals")); hbits.push(q.g === 1 ? "שער" : q.g + " שערים"); }
      if (q.a) { bits.push(q.a + (q.a === 1 ? " assist" : " assists")); hbits.push(q.a === 1 ? "בישול" : q.a + " בישולים"); }
      if (q.xg >= 0.3 && !q.g) { bits.push(f2(q.xg) + " xG"); hbits.push(f2(q.xg) + " xG"); }
      if (q.xa >= 0.3) { bits.push(f2(q.xa) + " xA"); hbits.push(f2(q.xa) + " xA"); }
      pl.push("Player of the match: " + q.name + " (" + name[motm[1]] + ")" + (bits.length ? ", " + bits.join(", ") : "") + ".");
      hpl.push("שחקן המשחק: " + q.name + " (" + name[motm[1]] + ")" + (hbits.length ? ", " + hbits.join(", ") : "") + ".");
    }
    ["home", "away"].forEach(function (t) {
      // shots this side's keeper faced: the other side's on-target efforts, with post-shot xG
      var faced = sh[other[t]].filter(function (s) { return s.onTarget; }), xgot = faced.map(function (s) { return s.xgot_fotmob != null ? s.xgot_fotmob : s.xgot_model; });
      if (!faced.length || xgot.some(function (v) { return v == null; })) return;
      var conceded = faced.filter(function (s) { return s.goal; }).length, prevd = sum(xgot, function (v) { return v; }) - conceded;
      var L = players(D, t), gk = L.filter(function (q) { return /^GK/.test(q.pos || ""); })[0] || L[0];
      if (!gk || Math.abs(prevd) < 0.8) return;
      var saves = faced.length - conceded;
      if (prevd > 0) {
        pl.push(gk.name + " kept " + name[t] + " in it: " + saves + (saves === 1 ? " save" : " saves") + ", about " + f1(prevd) + " goals prevented by post-shot xG.");
        hpl.push(gk.name + " החזיק את " + name[t] + " במשחק: " + saves + " הצלות, בערך " + f1(prevd) + " שערים שנמנעו לפי xG אחרי הבעיטה.");
      } else {
        pl.push("A rough day for " + gk.name + " (" + name[t] + "): " + conceded + " conceded from shots worth " + f1(prevd + conceded) + " post-shot xG.");
        hpl.push("יום קשה ל־" + gk.name + " (" + name[t] + "): ספג " + conceded + " מבעיטות ששוות " + f1(prevd + conceded) + " xG אחרי הבעיטה.");
      }
    });
    if (pl.length) lines.push(bi(pl.join(" "), hpl.join(" ")));

    // 6 · form: streaks this result starts, extends or ends
    var sl = streakLine(D, rec, season);
    if (sl) lines.push(bi(sl[0], sl[1]));
    return lines;
  }

  window.MATCH_STORY = function (host, D, rec, season) {
    if (!host) return;
    var lines = null;
    try { lines = story(D, rec, season); } catch (e) { lines = null; }
    if (!lines || !lines.length) { host.closest(".mv-block") && (host.closest(".mv-block").style.display = "none"); return; }
    host.className = "mv-story";
    host.innerHTML = lines.join("") +
      bi("Written automatically from this match's data: every number comes from the shots, goals, line-ups and team stats on this page. " +
         "Win chances replay each shot as a coin flip with its xG as the chance of a goal (penalties included, own goals left out).",
         "נכתב אוטומטית מנתוני המשחק: כל מספר מגיע מהבעיטות, השערים, ההרכבים ונתוני הקבוצות בעמוד. " +
         "סיכויי הניצחון משחקים מחדש כל בעיטה כהטלת מטבע שבה ה־xG הוא הסיכוי לשער (כולל פנדלים, בלי שערים עצמיים).", "p", "mv-story-note");
  };
})();
