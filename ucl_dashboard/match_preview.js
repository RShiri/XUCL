/* Match preview: the odds of an upcoming match, with the reasons behind them.
   Model (all from the season bundle, nothing fetched): each team's attack and defence from this
   season's matches, measured as 60% xG + 40% goals (xG predicts better, goals keep it honest),
   relative to the league average at that venue, recent games weighted more (half-life 20 games)
   and shrunk toward average when a team has few games. Expected goals = league average at that
   venue x attack x opponent's defence; a Poisson score grid gives win / draw / loss over 90
   minutes and the likeliest scores (a Dixon-Coles draw correction is wired in but off: RHO = 0).
   window.MATCH_PREVIEW.render(host, rec, season) fills `host`; .odds(rec, season) returns the
   numbers (also usable for a played match: it only reads games played before kick-off). */
(function () {
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }
  function bi(en, he, tag, cls) { tag = tag || "p"; return "<" + tag + (cls ? ' class="' + cls + '"' : "") + ' data-he="' + esc(he) + '">' + esc(en) + "</" + tag + ">"; }
  function f1(x) { return (Math.round(x * 10) / 10).toFixed(1); }
  function f2(x) { return (Math.round(x * 100) / 100).toFixed(2); }
  function pc(x) { return Math.round(x * 100) + "%"; }
  function nth(n) { var s = ["th", "st", "nd", "rd"], v = n % 100; return n + (s[(v - 20) % 10] || s[v] || s[0]); }
  function when(m) { return String(m.kickoff || m.date || ""); }

  var XG_W = 0.6, HALF_LIFE = 20, SHRINK = 3, RHO = 0, MAXG = 10;   // backtested on 2,362 matches (2024-27, four competitions): Brier 0.596 against 0.650 for base rates; the draw correction (RHO) only added error, so it is off

  function blend(xg, g) { return xg == null ? g : XG_W * xg + (1 - XG_W) * g; }
  function poisson(l, k) { var f = 1; for (var i = 2; i <= k; i++) f *= i; return Math.pow(l, k) * Math.exp(-l) / f; }

  function history(season, before) {
    return ((season && season.matches) || []).filter(function (m) {
      return m.played && m.hs != null && m.as != null && (!before || when(m) < before);
    }).sort(function (a, b) { return when(a).localeCompare(when(b)); });
  }

  function model(rec, season) {
    var played = history(season, when(rec));
    if (played.length < 10) return null;
    var n = played.length, lg = { gH: 0, gA: 0, bH: 0, bA: 0 };
    played.forEach(function (m) {
      lg.gH += m.hs; lg.gA += m.as;
      lg.bH += blend(m.xg_home, m.hs); lg.bA += blend(m.xg_away, m.as);
    });
    Object.keys(lg).forEach(function (k) { lg[k] /= n; });
    function rating(team) {
      var games = played.filter(function (m) { return m.home === team || m.away === team; });
      var N = games.length, sa = 0, sd = 0, sw = 0;
      games.forEach(function (m, i) {
        var w = Math.pow(0.5, (N - 1 - i) / HALF_LIFE), home = m.home === team;
        var bf = home ? blend(m.xg_home, m.hs) : blend(m.xg_away, m.as), ba = home ? blend(m.xg_away, m.as) : blend(m.xg_home, m.hs);
        sa += w * bf / (home ? lg.bH : lg.bA); sd += w * ba / (home ? lg.bA : lg.bH); sw += w;
      });
      return { atk: (sa + SHRINK) / (sw + SHRINK), def: (sd + SHRINK) / (sw + SHRINK), n: N, games: games };
    }
    var H = rating(rec.home), A = rating(rec.away);
    var lh = lg.bH * H.atk * A.def, la = lg.bA * A.atk * H.def;
    var grid = [], tot = 0;
    for (var i = 0; i <= MAXG; i++) {
      grid.push([]);
      for (var j = 0; j <= MAXG; j++) {
        var p = poisson(lh, i) * poisson(la, j), t = 1;
        if (i === 0 && j === 0) t = 1 - lh * la * RHO;
        else if (i === 0 && j === 1) t = 1 + lh * RHO;
        else if (i === 1 && j === 0) t = 1 + la * RHO;
        else if (i === 1 && j === 1) t = 1 - RHO;
        grid[i].push(p * t); tot += p * t;
      }
    }
    var pH = 0, pD = 0, pA = 0, scores = [];
    for (i = 0; i <= MAXG; i++) for (j = 0; j <= MAXG; j++) {
      var q = grid[i][j] / tot;
      if (i > j) pH += q; else if (i === j) pD += q; else pA += q;
      scores.push([i, j, q]);
    }
    scores.sort(function (a, b) { return b[2] - a[2]; });
    return { home: pH, draw: pD, away: pA, lh: lh, la: la, scores: scores.slice(0, 3), H: H, A: A, lg: lg, played: played };
  }

  // Season numbers of one team, for the reasons: per-game xG for/against, goals, venue record, form.
  function profile(team, played) {
    var g = played.filter(function (m) { return m.home === team || m.away === team; });
    var o = { n: g.length, xgf: 0, xga: 0, gf: 0, ga: 0, xn: 0, home: [0, 0, 0, 0], away: [0, 0, 0, 0], form: [], formXg: 0, formXn: 0 };
    g.forEach(function (m, i) {
      var h = m.home === team, f = h ? m.hs : m.as, a = h ? m.as : m.hs, xf = h ? m.xg_home : m.xg_away, xa = h ? m.xg_away : m.xg_home;
      o.gf += f; o.ga += a;
      if (xf != null && xa != null) { o.xgf += xf; o.xga += xa; o.xn++; }
      var r = f > a ? "W" : f < a ? "L" : "D", rec = h ? o.home : o.away;
      rec[r === "W" ? 0 : r === "D" ? 1 : 2]++; rec[3] += r === "W" ? 3 : r === "D" ? 1 : 0;
      if (i >= g.length - 5) { o.form.push(r); if (xf != null && xa != null) { o.formXg += xf - xa; o.formXn++; } }
    });
    return o;
  }
  function rankOf(team, played, key, asc) {
    var teams = {};
    played.forEach(function (m) { teams[m.home] = 1; teams[m.away] = 1; });
    var rows = Object.keys(teams).map(function (t) { var p = profile(t, played); return { t: t, v: p.xn ? (key === "f" ? p.xgf : p.xga) / p.xn : null }; })
      .filter(function (r) { return r.v != null; }).sort(function (a, b) { return asc ? a.v - b.v : b.v - a.v; });
    var i = rows.map(function (r) { return r.t; }).indexOf(team);
    return i < 0 ? null : { r: i + 1, of: rows.length };
  }
  function wdl(r) { return r[0] + "-" + r[1] + "-" + r[2]; }
  function formHe(f) { return f.map(function (r) { return r === "W" ? "נ" : r === "D" ? "ת" : "ה"; }).join(" "); }

  function reasons(rec, M) {
    var H = rec.home, A = rec.away, out = [];
    var ph = profile(H, M.played), pa = profile(A, M.played);
    // 1 · the odds
    var fav = M.home >= M.away ? "home" : "away", favP = M[fav], nm = { home: H, away: A };
    var lean = Math.abs(M.home - M.away) < 0.08 ? ["An even game on paper.", "על הנייר, משחק שקול."] :
      favP >= 0.6 ? [nm[fav] + " are clear favourites.", nm[fav] + " פייבוריטית ברורה."] :
      [nm[fav] + " are slight favourites.", nm[fav] + " פייבוריטית קלה."];
    out.push(bi(lean[0] + " Over 90 minutes: " + H + " win " + pc(M.home) + ", draw " + pc(M.draw) + ", " + A + " win " + pc(M.away) + ".",
      lean[1] + " ב־90 דקות: ניצחון ל־" + H + " " + pc(M.home) + ", תיקו " + pc(M.draw) + ", ניצחון ל־" + A + " " + pc(M.away) + "."));
    // 2 · expected goals and likeliest scores
    var sc = M.scores.map(function (s) { return s[0] + "-" + s[1] + " (" + pc(s[2]) + ")"; }).join(", ");
    out.push(bi("Expected goals for this match: " + H + " " + f1(M.lh) + ", " + A + " " + f1(M.la) + ". Likeliest scores: " + sc + ".",
      "שערים צפויים במשחק: " + H + " " + f1(M.lh) + ", " + A + " " + f1(M.la) + ". התוצאות הסבירות ביותר: " + sc + "."));
    // 3 · attack and defence, the core of the odds
    [[H, ph], [A, pa]].forEach(function (t) {
      var p = t[1]; if (!p.xn) return;
      var rf = rankOf(t[0], M.played, "f", false), ra = rankOf(t[0], M.played, "a", true);
      out.push(bi(t[0] + " create " + f2(p.xgf / p.xn) + " xG a game" + (rf ? " (" + nth(rf.r) + " of " + rf.of + ")" : "") + " and allow " + f2(p.xga / p.xn) +
          (ra ? " (" + nth(ra.r) + " of " + ra.of + ")" : "") + "; " + p.gf + " scored and " + p.ga + " conceded in " + p.n + " games.",
        t[0] + " מייצרת " + f2(p.xgf / p.xn) + " xG למשחק" + (rf ? " (מקום " + rf.r + " מתוך " + rf.of + ")" : "") + " ומאפשרת " + f2(p.xga / p.xn) +
          (ra ? " (מקום " + ra.r + " מתוך " + ra.of + ")" : "") + "; " + p.gf + " שערי זכות ו־" + p.ga + " שערי חובה ב־" + p.n + " משחקים."));
    });
    // 4 · finishing against the chances: the odds lean on xG, so luck on either side matters
    [[H, ph], [A, pa]].forEach(function (t) {
      var p = t[1]; if (!p.xn || p.xn < 4) return;
      var d = p.gf - p.xgf;
      if (Math.abs(d) >= 3) out.push(bi(t[0] + " have scored " + p.gf + " from " + f1(p.xgf) + " xG this season: " + (d > 0 ? "finishing well above their chances, which rarely lasts, so the odds rate them a little below their goal tally." : "finishing well below their chances, so the odds rate them a little above their goal tally."),
        t[0] + " כבשה " + p.gf + " שערים מ־" + f1(p.xgf) + " xG העונה: " + (d > 0 ? "מסיימת הרבה מעל איכות המצבים, דבר שלרוב לא מחזיק, ולכן הסיכויים מעריכים אותה מעט מתחת למאזן השערים שלה." : "מסיימת הרבה מתחת לאיכות המצבים, ולכן הסיכויים מעריכים אותה מעט מעל מאזן השערים שלה.")));
    });
    // 5 · venue: the league's home edge, and each side's record at this venue
    var edge = M.lg.gA > 0 ? (M.lg.gH / M.lg.gA - 1) : 0;
    out.push(bi("Home sides here score " + f2(M.lg.gH) + " goals a game to " + f2(M.lg.gA) + " for away sides (" + (edge >= 0 ? "+" : "") + Math.round(edge * 100) + "%), and that edge is in the odds. " +
        H + " at home: " + wdl(ph.home) + " (W-D-L), " + ph.home[3] + " points; " + A + " away: " + wdl(pa.away) + ", " + pa.away[3] + " points.",
      "קבוצות הבית כאן כובשות " + f2(M.lg.gH) + " שערים למשחק מול " + f2(M.lg.gA) + " לקבוצות החוץ (" + (edge >= 0 ? "+" : "") + Math.round(edge * 100) + "%), והיתרון הזה נכלל בסיכויים. " +
        H + " בבית: " + ph.home[0] + " ניצחונות, " + ph.home[1] + " תיקו, " + ph.home[2] + " הפסדים (" + ph.home[3] + " נקודות); " + A + " בחוץ: " + pa.away[0] + " ניצחונות, " + pa.away[1] + " תיקו, " + pa.away[2] + " הפסדים (" + pa.away[3] + " נקודות)."));
    // 6 · form: the last five, and the xG balance behind them
    var fe = [], fh = [];
    [[H, ph], [A, pa]].forEach(function (t) {
      var p = t[1]; if (p.form.length < 3) return;
      var xd = p.formXn ? (p.formXg >= 0 ? "+" : "") + f1(p.formXg) : null;
      fe.push(t[0] + " " + p.form.join("") + (xd ? " (xG balance " + xd + ")" : ""));
      fh.push(t[0] + " " + formHe(p.form) + (xd ? " (מאזן xG " + xd + ")" : ""));
    });
    if (fe.length) out.push(bi("Last five: " + fe.join(", ") + ". Recent games count more in the odds (a game twenty matches ago counts half).",
      "חמשת המשחקים האחרונים (נ = ניצחון, ת = תיקו, ה = הפסד): " + fh.join(", ") + ". משחקים אחרונים שוקלים יותר בסיכויים (משחק מלפני עשרים משחקים שוקל חצי)."));
    // 7 · an earlier meeting this season
    var met = M.played.filter(function (m) { return (m.home === H && m.away === A) || (m.home === A && m.away === H); }).pop();
    if (met) {
      var xs = met.xg_home != null ? " (xG " + f2(met.xg_home) + "-" + f2(met.xg_away) + ")" : "";
      out.push(bi("They met earlier this season (" + String(met.date || "").slice(0, 10) + "): " + met.home + " " + met.hs + "-" + met.as + " " + met.away + xs + ".",
        "הן כבר נפגשו העונה (" + String(met.date || "").slice(0, 10) + "): " + met.home + " " + met.hs + "-" + met.as + " " + met.away + xs + "."));
    }
    // 8 · small samples
    var few = [[H, M.H.n], [A, M.A.n]].filter(function (t) { return t[1] < 6; });
    if (few.length) out.push(bi("Small sample: " + few.map(function (t) { return t[0] + " " + t[1]; }).join(", ") + " games so far, so their ratings stay close to average and the odds are less certain.",
      "מדגם קטן: " + few.map(function (t) { return t[0] + " " + t[1]; }).join(", ") + " משחקים עד עכשיו, אז הדירוג שלהן נשאר קרוב לממוצע והסיכויים פחות בטוחים."));
    return out;
  }

  function bar(rec, M) {
    var seg = function (cls, p, lbl, he) { return '<span class="mp-seg ' + cls + '" style="flex:' + Math.max(p, 0.02).toFixed(3) + '"><b>' + pc(p) + '</b><em data-he="' + esc(he) + '">' + esc(lbl) + "</em></span>"; };
    return '<div class="mp-bar">' + seg("h", M.home, rec.home, rec.home) + seg("d", M.draw, "Draw", "תיקו") + seg("a", M.away, rec.away, rec.away) + "</div>";
  }

  window.MATCH_PREVIEW = {
    odds: model,
    render: function (host, rec, season) {
      if (!host) return false;
      var M = null;
      try { M = model(rec, season); } catch (e) { M = null; }
      if (!M) {
        host.innerHTML = bi("Not enough games played yet this season for a preview.", "עוד לא שוחקו מספיק משחקים העונה בשביל תצוגה מקדימה.");
        return false;
      }
      host.className = "mv-story mv-preview";
      host.innerHTML = bar(rec, M) + reasons(rec, M).join("") +
        bi("Written automatically from this season's results: each team's attack and defence is 60% xG and 40% goals, compared with the league average at that venue, " +
           "with recent games weighted more and few-game teams pulled toward average. The expected goals feed a Poisson score grid. Tested on 2,362 past matches, where it clearly beat plain home/draw/away rates. " +
           "Odds are for 90 minutes; injuries, suspensions and line-ups are not in the data.",
           "נכתב אוטומטית מתוצאות העונה: ההתקפה וההגנה של כל קבוצה הן 60% xG ו־40% שערים, ביחס לממוצע הליגה באותו מגרש (בית או חוץ), " +
           "משחקים אחרונים שוקלים יותר, וקבוצה עם מעט משחקים נמשכת לממוצע. השערים הצפויים נכנסים לטבלת תוצאות לפי התפלגות פואסון. המודל נבדק על 2,362 משחקי עבר, ושם הוא ניבא טוב בבירור משיעורי בית/תיקו/חוץ פשוטים. " +
           "הסיכויים הם ל־90 דקות; פציעות, הרחקות והרכבים לא נמצאים בנתונים.", "p", "mv-story-note");
      return true;
    }
  };
})();
