/* Matchday round-up: a few written lines on one matchday, from the season bundle.
   window.MD_ROUNDUP(matches, md) returns HTML (empty when fewer than two games of it are played):
   goals against the season's average, the biggest win, the shock (the winner the pre-match odds
   rated least likely, from match_preview.js when it is loaded), the result that went against the
   chances (xG), the game with the most chances, and the top of the table after the round. */
(function () {
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function bi(en, he) { return '<p data-he="' + esc(he) + '">' + esc(en) + "</p>"; }
  function f2(x) { return (Math.round(x * 100) / 100).toFixed(2); }
  function pc(x) { return Math.round(x * 100) + "%"; }
  function sc(m) { return m.home + " " + m.hs + "-" + m.as + " " + m.away; }
  function when(m) { return String(m.kickoff || m.date || ""); }

  function table(matches) {
    var T = {};
    matches.forEach(function (m) {
      [[m.home, m.hs, m.as], [m.away, m.as, m.hs]].forEach(function (s) {
        var r = T[s[0]] || (T[s[0]] = { t: s[0], p: 0, gd: 0, gf: 0 });
        r.p += s[1] > s[2] ? 3 : s[1] === s[2] ? 1 : 0; r.gd += s[1] - s[2]; r.gf += s[1];
      });
    });
    return Object.keys(T).map(function (k) { return T[k]; }).sort(function (a, b) { return b.p - a.p || b.gd - a.gd || b.gf - a.gf; });
  }

  // opts.key(m): the round a match belongs to (default its matchday; UCL passes "md3" / a knockout stage);
  // opts.table === false drops the "top of the table" line (knockout rounds)
  window.MD_ROUNDUP = function (matches, md, opts) {
    opts = opts || {};
    var keyOf = opts.key || function (m) { return String(m.matchday); };
    var played = (matches || []).filter(function (m) { return m.played && m.hs != null && m.as != null; });
    var round = played.filter(function (m) { return keyOf(m) === String(md); });
    var all = (matches || []).filter(function (m) { return keyOf(m) === String(md); });
    if (round.length < 2) return "";
    var P = [];
    // 1 · goals
    var goals = round.reduce(function (t, m) { return t + m.hs + m.as; }, 0), per = goals / round.length;
    var season = played.reduce(function (t, m) { return t + m.hs + m.as; }, 0) / played.length;
    var hw = round.filter(function (m) { return m.hs > m.as; }).length, dr = round.filter(function (m) { return m.hs === m.as; }).length, aw = round.length - hw - dr;
    var tone = per >= season + 0.5 ? [" — a high-scoring round", " — מחזור עשיר בשערים"] : per <= season - 0.5 ? [" — a low-scoring round", " — מחזור דל בשערים"] : ["", ""];
    P.push(bi((round.length < all.length ? round.length + " of " + all.length + " games played: " : "All " + round.length + " games played: ") +
        goals + " goals, " + f2(per) + " a game against " + f2(season) + " for the season" + tone[0] + ". Home wins " + hw + ", draws " + dr + ", away wins " + aw + ".",
      (round.length < all.length ? "שוחקו " + round.length + " מתוך " + all.length + " משחקים: " : "כל " + round.length + " המשחקים שוחקו: ") +
        goals + " שערים, " + f2(per) + " למשחק מול " + f2(season) + " בממוצע העונה" + tone[1] + ". ניצחונות בית " + hw + ", תיקו " + dr + ", ניצחונות חוץ " + aw + "."));
    // 2 · biggest win
    var big = round.slice().sort(function (a, b) { return Math.abs(b.hs - b.as) - Math.abs(a.hs - a.as) || (b.hs + b.as) - (a.hs + a.as); })[0];
    if (Math.abs(big.hs - big.as) >= 3) P.push(bi("Biggest win: " + sc(big) + ".", "הניצחון הגדול: " + sc(big) + "."));
    // 3 · the shock, from the pre-match odds
    if (window.MATCH_PREVIEW) {
      var seasonObj = { matches: matches }, shock = null;
      round.forEach(function (m) {
        if (m.hs === m.as) return;
        var o = null; try { o = window.MATCH_PREVIEW.odds(m, seasonObj); } catch (e) { o = null; }
        if (!o) return;
        var p = m.hs > m.as ? o.home : o.away;
        if (p < 0.3 && (!shock || p < shock.p)) shock = { m: m, p: p, w: m.hs > m.as ? m.home : m.away };
      });
      if (shock) P.push(bi("The shock: " + sc(shock.m) + ". Before kick-off " + shock.w + " had a " + pc(shock.p) + " chance of winning.",
        "ההפתעה: " + sc(shock.m) + ". לפני שריקת הפתיחה הסיכוי של " + shock.w + " לנצח היה " + pc(shock.p) + "."));
    }
    // 4 · result against the chances, and the game with the most chances
    var withXg = round.filter(function (m) { return m.xg_home != null && m.xg_away != null; });
    var steal = withXg.filter(function (m) { return (m.hs > m.as && m.xg_away - m.xg_home >= 0.8) || (m.as > m.hs && m.xg_home - m.xg_away >= 0.8); })
      .sort(function (a, b) { return Math.abs(b.xg_home - b.xg_away) - Math.abs(a.xg_home - a.xg_away); })[0];
    if (steal) {
      var w = steal.hs > steal.as ? steal.home : steal.away;
      P.push(bi("Against the run of play: " + sc(steal) + ", although the chances (xG) were " + f2(steal.xg_home) + "-" + f2(steal.xg_away) + ". " + w + " won with the lesser chances.",
        "בניגוד למהלך המשחק: " + sc(steal) + ", למרות שהמצבים (xG) היו " + f2(steal.xg_home) + "-" + f2(steal.xg_away) + ". " + w + " ניצחה עם פחות מצבים."));
    }
    var open = withXg.slice().sort(function (a, b) { return (b.xg_home + b.xg_away) - (a.xg_home + a.xg_away); })[0];
    if (open && open.xg_home + open.xg_away >= 3.5) P.push(bi("Most chances: " + sc(open) + ", with " + f2(open.xg_home + open.xg_away) + " xG between them.",
      "הכי הרבה מצבים: " + sc(open) + ", עם " + f2(open.xg_home + open.xg_away) + " xG בסך הכול."));
    // 5 · games moved well away from the round's dates (postponed, or played early)
    var days = function (m) { return Date.parse(when(m).slice(0, 10)) / 864e5; };
    var ds = all.filter(function (m) { return when(m); }).map(days).sort(function (a, b) { return a - b; });
    var mid = ds.length ? ds[Math.floor(ds.length / 2)] : null;
    var moved = mid == null ? [] : round.filter(function (m) { return Math.abs(days(m) - mid) > 6; });
    if (moved.length) {
      var md0 = function (m) { var d = new Date(when(m).slice(0, 10) + "T12:00:00Z"); return d.getUTCDate() + "." + (d.getUTCMonth() + 1); };
      P.push(bi("Played on another date: " + moved.map(function (m) { return sc(m) + " (" + md0(m) + ")"; }).join(", ") + ".",
        "שוחק בתאריך אחר: " + moved.map(function (m) { return sc(m) + " (" + md0(m) + ")"; }).join(", ") + "."));
    }
    // 6 · the table after the round: only once most of it is played, up to its last kick-off
    //     on the round's own dates (a game moved weeks away doesn't pull later results in)
    var inRound = round.filter(function (m) { return moved.indexOf(m) < 0; });
    var last = inRound.map(when).sort().pop();
    var T = table(played.filter(function (m) { return when(m) <= last && (!opts.tableFilter || opts.tableFilter(m)); }));
    if (opts.table !== false && T.length >= 2 && last && round.length * 2 >= all.length) {
      var gap = T[0].p - T[1].p;
      P.push(bi("After the round " + T[0].t + " lead on " + T[0].p + " points, " + (gap ? gap + " clear of " + T[1].t : "level with " + T[1].t + " on points") + ".",
        "אחרי המחזור " + T[0].t + " בראש עם " + T[0].p + " נקודות, " + (gap ? gap + " לפני " + T[1].t : "בשוויון נקודות עם " + T[1].t) + "."));
    }
    return '<div class="md-roundup">' + P.join("") + "</div>";
  };
})();
