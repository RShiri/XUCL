#!/usr/bin/env python3
"""
One weekly maintenance run: refresh fixtures/results, scrape whatever's newly
finished, rebuild the dashboard, and push — meant to be fired by a recurring
Windows Scheduled Task (see register_weekly_task.ps1) rather than the
per-match tasks in register_tasks.ps1.

Steps (season auto-detected as the newest SCHEDULE_*.json on disk, i.e.
whichever season is currently in progress):
    1. ucl/build_schedule.py --season <season>   (FotMob sweep, no browser)
       + ucl/fetch_team_stats.py --season <season> (FotMob team distance per match)
    2. ucl/backfill.py --season <season>         (WhoScored scrape of any
       newly-finished match + a full dashboard rebuild — see backfill.py)
    3. git add -A && git commit && git push          (only if something changed;
       plain git, NOT git_ops/XWORLDCUPTWIT_REPO — see CLAUDE.md gotchas on why)

Every run appends one line to PROGRESS.md (via log_platform) so a scheduled
run that silently failed doesn't go unnoticed forever.

Usage:
    py ucl/weekly_update.py                  # auto-detect season
    py ucl/weekly_update.py --season 2026-27  # force a season
    py ucl/weekly_update.py --no-push         # rebuild locally, skip git push
"""
from __future__ import annotations

import sys
import time
import argparse
import subprocess
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parents[1]
SCHED_DIR = REPO_ROOT / "ucl" / "schedules"

sys.path.insert(0, str(REPO_ROOT))
if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")

from ucl.progress_log import log_platform  # noqa: E402

PY = sys.executable or "py"


def _newest_season() -> str:
    names = sorted(p.stem.replace("SCHEDULE_", "") for p in SCHED_DIR.glob("SCHEDULE_*.json"))
    if not names:
        raise SystemExit("No SCHEDULE_*.json found under ucl/schedules — nothing to update.")
    return names[-1]


def _run(argv: list[str]) -> int:
    print(f"\n$ {' '.join(argv)}")
    proc = subprocess.run(argv, cwd=REPO_ROOT)
    return proc.returncode


def _git(*args: str) -> tuple[int, str]:
    proc = subprocess.run(["git", *args], cwd=REPO_ROOT, capture_output=True, text=True)
    return proc.returncode, (proc.stdout + proc.stderr).strip()


# Files this run regenerates. If GitHub changed them too (code pushed from another
# machine or a cloud session rebuilds them), our freshly built copy wins on a merge
# conflict; build_split.py then rewrites the cache hashes in index.html/match.html.
_GENERATED = ("ucl_dashboard/data", "ucl_dashboard/players.js", "ucl_dashboard/shots.js",
              "ucl_dashboard/matches_detail/", "ucl_dashboard/player_lab/",
              "ucl_dashboard/database/", "ucl_dashboard/index.html",
              "ucl_dashboard/match.html", "ucl_png/", "ucl/schedules/", "ucl/team_stats/",
              "PROGRESS.md")


# What _stage() commits: this run's outputs only.
_STAGE = ("ucl_dashboard/data", "ucl_dashboard/data.js", "ucl_dashboard/players.js", "ucl_dashboard/shots.js",
          "ucl_dashboard/matches_detail", "ucl_dashboard/player_lab", "ucl_dashboard/player_pages",
          "ucl_dashboard/team_pages", "ucl_dashboard/database", "ucl_dashboard/index.html",
          "ucl_dashboard/match.html", "ucl_dashboard/team.html", "ucl_dashboard/compare.html",
          "ucl_dashboard/player_compare.html", "ucl_png", "ucl/schedules", "ucl/team_stats",
          "ucl/understat_cache", "team_logos", "PROGRESS.md")


def _stage_paths() -> list[str]:
    paths = [p for p in _STAGE if (REPO_ROOT / p).exists()]
    paths += [str(p.relative_to(REPO_ROOT)).replace("\\", "/") for p in (REPO_ROOT / "ucl").glob("ws_range_*.json")]
    return paths


def _changed() -> bool:
    """True when this run changed any of its outputs."""
    rc, out = _git("status", "--porcelain", "--", *_stage_paths())
    return rc == 0 and bool(out.strip())


def _stage() -> None:
    _git("add", "-A", "--", *_stage_paths())


# Git Credential Manager can wait forever for a sign-in window nobody sees during an unattended run,
# so pushes and pulls use the GitHub CLI's stored login instead.
_GH_AUTH = ("-c", "credential.helper=", "-c", "credential.helper=!gh auth git-credential")


def _sync_and_push() -> tuple[int, str]:
    """Push; if GitHub has commits we don't (rejected "fetch first"), merge them and retry.

    Without this, one commit pushed from anywhere else blocks every scheduled push forever
    (the Team Lab commits pushed to main on 2026-09-23 did exactly that: XLALIGA's runs
    scraped fine but never reached the site until it got this same fix)."""
    rc, out = _git(*_GH_AUTH, "push")
    if rc == 0:
        return rc, out
    print(f"! push rejected, merging GitHub's commits first:\n{out[:300]}")
    rc, out = _git(*_GH_AUTH, "pull", "--no-rebase", "--no-edit", "--autostash")
    if rc != 0:
        _, conflicted = _git("diff", "--name-only", "--diff-filter=U")
        files = [f for f in conflicted.splitlines() if f.strip()]
        manual = [f for f in files if not f.startswith(_GENERATED)]
        if not files or manual:
            _git("merge", "--abort")
            return 1, f"merge with origin needs a manual fix ({', '.join(manual) or out[:150]})"
        # Data files: keep the copy this run just built. The two HTML pages are hand-edited
        # too (a design change can land on GitHub mid-run); for those take GitHub's version,
        # since the only thing this run changes in them is the ?v= cache hash, which
        # build_split.py rewrites below. "--ours" there would silently drop the other edits.
        pages = [f for f in files if f in ("ucl_dashboard/index.html", "ucl_dashboard/match.html")]
        data = [f for f in files if f not in pages]
        if data:
            _git("checkout", "--ours", "--", *data)
        if pages:
            _git("checkout", "--theirs", "--", *pages)
        _git("add", "--", *files)
        _run([PY, "ucl_dashboard/build_split.py"])  # re-hash index.html/match.html
        _stage()
        rc, out = _git("commit", "--no-edit")
        if rc != 0:
            return rc, f"merge commit failed: {out}"
    return _git(*_GH_AUTH, "push")


def main() -> None:
    ap = argparse.ArgumentParser(description="Weekly Champions League fixtures/results/scrape/push run.")
    ap.add_argument("--season", help="e.g. 2026-27; default = newest schedule on disk")
    ap.add_argument("--no-push", action="store_true", help="Rebuild only, skip git push.")
    args = ap.parse_args()

    season = args.season or _newest_season()
    started = time.time()
    print(f"── Weekly update — season {season} ──")

    rc1 = _run([PY, "ucl/build_schedule.py", "--season", season])
    # FotMob's "Total distance per match" team stat (tracking data the event scrape can't give).
    # Best-effort: a miss keeps the previous file and never fails the weekly run.
    _run([PY, "ucl/fetch_team_stats.py", "--season", season])
    _run([PY, "ucl/fetch_match_extras.py", "--season", season])  # Match Centre "More match stats"
    # Idempotent: converts FotMob-only shots saved by the pre-2026-12-09 scraper (flipped
    # away side, metres not 0-100) before backfill's rebuild reads them.
    _run([PY, "ucl/repair_fotmob_shots.py", "--season", season, "--rebuild"])
    # --redo-partial: every run also retries matches still saved from FotMob alone, so a
    # one-off WhoScored miss gets its pass/dribble maps, lineups and big-chance tags back.
    rc2 = _run([PY, "ucl/backfill.py", "--season", season, "--redo-partial"])
    # FotMob player ids → headshots, for matches saved without them (scrape_whoscored runs).
    _run([PY, "ucl/backfill_fotmob_player_ids.py", "--season", season, "--workers", "3", "--rebuild"])

    took = time.time() - started
    ok = rc1 == 0 and rc2 == 0
    summary = f"Weekly update ({season}): schedule rc={rc1}, backfill rc={rc2}, took {int(took)}s"
    print(f"\n{summary}")
    push_note = ""
    if args.no_push:
        print("--no-push given — skipping deploy.")
        log_platform(summary + ", not pushed (--no-push)")
    elif not (_changed() or not ok):
        print("Nothing changed — skipping commit/push.")
    else:
        # The PROGRESS.md line is written BEFORE the commit and goes into it, so the file is never
        # left modified for the next run to sweep into its commit. Only this run's generated files
        # are staged (never `git add -A`): a hand edit in progress stays out of the automatic commit.
        log_platform(summary + ", committed and pushed")
        _stage()
        rc, msg = _git("commit", "-m", f"[UCL] weekly update ({season})")
        if rc == 0:
            rc, out = _sync_and_push()
            if rc == 0:
                print("Pushed to GitHub.")
            else:
                push_note = f"git push failed: {out[:200]}"
        else:
            push_note = f"git commit failed: {msg[:200]}"
        if push_note:
            print(f"! {push_note}")
            # Left uncommitted on purpose: the next run commits this line with its own files.
            log_platform(f"Weekly update ({season}): {push_note}")
    ok = ok and not push_note

    if not ok:
        sys.exit(1)


if __name__ == "__main__":
    main()
