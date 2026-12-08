#!/usr/bin/env python3
"""
Run weekly_update.py as soon as a Champions League fixture has finished. Fired every 15 min by
the one scheduled task from register_auto_update.ps1. Ported from XLALIGA's laliga/auto_update.py
(XEPL runs the same check), so the three sites update the same way.

A tick that finds nothing due only reads the schedule and exits, without touching the network.

Checking with XLALIGA and XEPL: their auto-updates fire on the same 15-minute clock, and every
site's WhoScored scrape launches undetected-chromedriver, which renames its driver into ONE shared
path (%APPDATA%\\undetected_chromedriver). Each site's own scrape lock only serialises that site's
scrapers (laliga_scrape.lock / epl_scrape.lock / ucl_scrape.lock in %TEMP%), so a UCL run starting
during a La Liga or EPL run could still crash both. Before running, this tick probes the other two
sites' locks and, if either is held, skips (the next tick, 15 min later, tries again). While the
UCL update runs it holds ucl_scrape.lock, so a site that probes the same way waits for it.

Usage:
    py ucl/auto_update.py          # run the update if something is due
    py ucl/auto_update.py --check  # just print what is due (and whether another site is busy)
"""
from __future__ import annotations

import os
import sys
import json
import argparse
import subprocess
from pathlib import Path
from datetime import datetime, timedelta, timezone

REPO_ROOT = Path(__file__).resolve().parents[1]
SCHED_DIR = REPO_ROOT / "ucl" / "schedules"
MATCH_DIR = Path(os.environ.get("UCL_MATCH_DIR") or (REPO_ROOT / "ucl" / "matches"))

# Outside the repo: weekly_update.py commits with `git add -A`.
STATE_DIR = Path(os.environ.get("LOCALAPPDATA") or Path.home()) / "XUCL"
STATE_FILE = STATE_DIR / "auto_update_state.json"
LOG_FILE = STATE_DIR / "auto_update.log"

# The other sites' scrape locks (their _runlock.py), all in %TEMP%.
LOCK_DIR = Path(os.environ.get("TEMP") or os.environ.get("TMP") or Path.home())
OWN_LOCK = LOCK_DIR / "ucl_scrape.lock"
OTHER_LOCKS = {"XLALIGA": LOCK_DIR / "laliga_scrape.lock", "XEPL": LOCK_DIR / "epl_scrape.lock"}

# Kickoff + this before a match is worth looking for (extra time + penalties fit inside it).
FINISH_MARGIN = timedelta(hours=3)
# A match still not "finished" this long after kickoff is postponed, or a placeholder date.
STALE_AFTER = timedelta(days=7)
# Same due list as the previous run means it achieved nothing (WhoScored down, unscrapable
# match). Back off, since every run also commits and pushes its refreshed schedule.
BACKOFF_FIRST = timedelta(minutes=30)
BACKOFF_MAX = timedelta(hours=24)


def _newest_season() -> str | None:
    names = sorted(p.stem.replace("SCHEDULE_", "") for p in SCHED_DIR.glob("SCHEDULE_*.json"))
    return names[-1] if names else None


def due_matches(season: str, now: datetime) -> list[dict]:
    """Matches over (or that should be) with no saved scrape, oldest first.

    Only checks that the raw file exists: reading every ~2 MB JSON on each tick is too slow.
    Matches saved from FotMob alone ("partial") are deliberately not due, because backfill.py
    skips them without --redo-partial and they would stay due forever.
    """
    path = SCHED_DIR / f"SCHEDULE_{season}.json"
    matches = json.loads(path.read_text(encoding="utf-8")).get("matches", [])
    due = []
    for m in matches:
        fid = m.get("fotmob_id")
        if fid is None or str(fid).startswith("of-"):
            continue   # openfootball seed rows (synthetic ids) can't be scraped
        if (MATCH_DIR / season / f"{fid}.json").exists():
            continue
        if m.get("finished"):
            due.append(m)
            continue
        try:
            age = now - datetime.fromisoformat(m["kickoff_utc"])
        except (KeyError, TypeError, ValueError):
            continue
        if FINISH_MARGIN <= age <= STALE_AFTER:  # the local schedule just hasn't heard yet
            due.append(m)
    return due


def _try_lock(fh) -> bool:
    """Non-blocking exclusive lock on the first byte (same scheme as _runlock.py)."""
    try:
        fh.seek(0)
        if os.name == "nt":
            import msvcrt
            msvcrt.locking(fh.fileno(), msvcrt.LK_NBLCK, 1)
        else:
            import fcntl
            fcntl.flock(fh.fileno(), fcntl.LOCK_EX | fcntl.LOCK_NB)
        return True
    except OSError:
        return False


def _unlock(fh) -> None:
    try:
        fh.seek(0)
        if os.name == "nt":
            import msvcrt
            msvcrt.locking(fh.fileno(), msvcrt.LK_UNLCK, 1)
        else:
            import fcntl
            fcntl.flock(fh.fileno(), fcntl.LOCK_UN)
    except OSError:
        pass


def busy_sites() -> list[str]:
    """Names of the other sites whose scrape lock is held right now."""
    busy = []
    for name, path in OTHER_LOCKS.items():
        if not path.exists():
            continue
        try:
            with open(path, "a+") as fh:
                if _try_lock(fh):
                    _unlock(fh)
                else:
                    busy.append(name)
        except OSError:
            continue
    return busy


def _load_state() -> dict:
    try:
        return json.loads(STATE_FILE.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return {}


def wait_remaining(state: dict, ids: list, now: datetime) -> timedelta:
    """How much longer to hold off; zero or less means run now."""
    if state.get("ids") != ids or not state.get("last_run"):
        return timedelta(0)
    wait = min(BACKOFF_FIRST * 2 ** max(state.get("attempts", 1) - 1, 0), BACKOFF_MAX)
    return datetime.fromisoformat(state["last_run"]) + wait - now


def main() -> None:
    ap = argparse.ArgumentParser(description="Update the UCL dashboard when a fixture has finished.")
    ap.add_argument("--check", action="store_true", help="Print what is due and exit.")
    args = ap.parse_args()

    season = _newest_season()
    if not season:
        return
    now = datetime.now(timezone.utc)
    due = due_matches(season, now)
    ids = [m["fotmob_id"] for m in due]
    state = _load_state()
    wait = wait_remaining(state, ids, now)
    busy = busy_sites()

    if args.check:
        if hasattr(sys.stdout, "reconfigure"):
            sys.stdout.reconfigure(encoding="utf-8", errors="replace")
        print(f"{season}: {len(due)} due" + (f", backing off {wait}" if due and wait > timedelta(0) else "")
              + (f", waiting for {', '.join(busy)}" if busy else ""))
        for m in due:
            print(f"  {m['fotmob_id']}  {m.get('date')}  {m['home']} vs {m['away']}")
        return

    if not due or wait > timedelta(0):
        return
    if busy:
        STATE_DIR.mkdir(parents=True, exist_ok=True)
        with open(LOG_FILE, "a", encoding="utf-8") as log:
            log.write(f"{now.isoformat()} · {len(due)} due · {', '.join(busy)} updating, next tick\n")
        return

    with open(OWN_LOCK, "a+") as lock:
        if not _try_lock(lock):
            return   # a manual UCL scrape is running; the next tick picks the matches up
        try:
            # Saved before the run, so one killed by Task Scheduler still counts as an attempt.
            attempts = state.get("attempts", 0) + 1 if state.get("ids") == ids else 1
            STATE_DIR.mkdir(parents=True, exist_ok=True)
            STATE_FILE.write_text(json.dumps({"ids": ids, "attempts": attempts, "last_run": now.isoformat()}),
                                  encoding="utf-8")
            # The task runs under pythonw so no console pops up every 15 min; the scrape itself
            # needs the normal interpreter, with its output kept in a log.
            python = Path(sys.executable).with_name("python.exe")
            with open(LOG_FILE, "a", encoding="utf-8") as log:
                log.write(f"\n===== {now.isoformat()} · {len(due)} due · attempt {attempts} =====\n")
                log.flush()
                # run_match.py takes ucl_scrape.lock per match; UCL_LOCK_HELD tells it this
                # process already holds it (see _runlock.py), so it doesn't wait on itself
                subprocess.run([str(python), "ucl/weekly_update.py", "--season", season], cwd=REPO_ROOT,
                               stdout=log, stderr=subprocess.STDOUT,
                               env={**os.environ, "UCL_LOCK_HELD": "1"},
                               creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0))
        finally:
            _unlock(lock)


if __name__ == "__main__":
    main()
