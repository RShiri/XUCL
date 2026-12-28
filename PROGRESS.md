# PROGRESS — XUCL

Running log of the Champions League pipeline: every scrape, every platform change, and the
lessons behind both. Newest entries first in each section. Rows under **Scrape log** are
appended automatically by `ucl/progress_log.py` (called from `run_match.py`,
`scrape_whoscored.py`, `backfill.py` and the dashboard's Scraper button) — write the
Platform and Lessons sections by hand, or with:

```
py ucl/progress_log.py platform "what changed"
py ucl/progress_log.py lesson --worked "what to keep doing"
py ucl/progress_log.py lesson --failed "what not to repeat"
```

## Platform updates & changes

<!-- progress:platform -->
- **2026-12-28** — Weekly update (2026-27): schedule rc=0, backfill rc=0, took 27s, committed and pushed
- **2026-12-21** — Weekly update (2026-27): schedule rc=0, backfill rc=0, pushed=True, took 356s
- **2026-12-13** — Weekly update (2026-27): schedule rc=0, backfill rc=0, pushed=True, took 1067s
- **2026-12-10** — Weekly update (2026-27): schedule rc=0, backfill rc=0, pushed=True, took 622s
- **2026-12-09** — Weekly update (2026-27): schedule rc=0, backfill rc=0, pushed=True, took 960s
- **2026-12-09** — Weekly update (2026-27): schedule rc=0, backfill rc=0, pushed=True, took 571s
- **2026-12-08** — Weekly update (2026-27): schedule rc=0, backfill rc=0, pushed=True, took 464s
- **2026-12-08** — Weekly update (2026-27): schedule rc=0, backfill rc=0, pushed=True, took 20s
- **2026-12-08** — Weekly update (2026-27): schedule rc=0, backfill rc=0, pushed=True, took 1065s
- **2026-12-08** — Weekly update (2026-27): schedule rc=0, backfill rc=0, pushed=True, took 1652s
- **2026-11-09** — Weekly update (2026-27): schedule rc=0, backfill rc=0, pushed=False, took 5382s

## Lessons — what worked / what didn't

<!-- progress:lessons -->

## Scrape log

<!-- progress:scrapes -->
| When | Season | Trigger | Target | Result | Took | Notes |
|---|---|---|---|---|---|---|
| 2026-12-28 23:20 | 2026-27 | backfill.py | 0 match(es) | ⚠️ no data | 1s | — |
| 2026-12-21 07:00 | 2026-27 | backfill.py | 0 match(es) | ⚠️ no data | 1s | — |
| 2026-12-13 01:43 | 2026-27 | backfill.py | 9 match(es) | ✅ 9 saved | 9m 59s | — |
| 2026-12-10 01:13 | 2026-27 | backfill.py | 10 match(es) | ✅ 10 saved | 9m 34s | — |
| 2026-12-09 22:56 | 2026-27 | backfill.py | 3 match(es) | ✅ 3 saved | 8m 11s | — |
| 2026-12-09 12:30 | 2026-27 | backfill.py | 34 match(es) | ✅ 34 saved | 12m 31s | --fotmob-only |
| 2026-12-09 01:12 | 2026-27 | backfill.py | 7 match(es) | ✅ 7 saved | 8m 49s | — |
| 2026-12-08 22:55 | 2026-27 | backfill.py | 2 match(es) | ✅ 2 saved | 7m 04s | — |
| 2026-12-08 20:34 | 2026-27 | backfill.py | 0 match(es) | ⚠️ no data | 1s | — |
| 2026-12-08 20:27 | 2026-27 | backfill.py | 3 match(es) | ✅ 3 saved | 17m 23s | — |
| 2026-12-08 20:19 | 2026-27 | backfill.py | 18 match(es) | ✅ 18 saved | 26m 40s | — |
| 2026-11-09 07:00 | 2026-27 | backfill.py | 36 match(es) | ✅ 36 saved | 1h 29m | — |
| 2026-10-15 11:49 | 2024-25 | scrape_whoscored.py | fixtures sweep | ✅ 189 saved | 38m 05s | — |
| 2026-10-15 10:49 | 2025-26 | scrape_whoscored.py | fixtures sweep | ✅ 146 saved, 43 already had data | 37m 31s | — |
| 2026-10-15 07:58 | 2025-26 | scrape_whoscored.py | fixtures sweep | ✅ 43 saved | 11m 12s | 2 id(s) not in the schedule |
| 2026-10-15 07:37 | 2025-26 | scrape_whoscored.py | fixtures sweep | ✅ 2 saved | 7m 09s | 34 id(s) not in the schedule |
| 2026-10-15 03:30 | 2026-27 | scrape_whoscored.py | fixtures sweep | ✅ 4 saved, 32 already had data | 7m 09s | — |
| 2026-10-15 03:04 | 2026-27 | scrape_whoscored.py | fixtures sweep | ✅ 32 saved | 7m 05s | 4 id(s) not in the schedule |
