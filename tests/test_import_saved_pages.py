"""import_saved_pages: a page saved by hand (plain HTML or quoted-printable .mhtml) is read and
matched to the right fixture by both clubs and the date."""
import json
import quopri

from ucl.import_saved_pages import read_page
from ucl.scrape_whoscored import extract_mcd, find_fixture, load_schedule

MCD = {"home": {"name": "Napoli", "scores": {"fulltime": "4"}},
       "away": {"name": "Bodoe/Glimt", "scores": {"fulltime": "3"}},
       "startTime": "2026-10-20T20:00:00", "events": [{"id": 1}], "score": "4 : 3"}
HTML = ("<script>var args = { matchId: 1, matchCentreData: " + json.dumps(MCD) +
        ", matchCentreEventTypeJson: {} };</script>")


def test_html_and_mhtml(tmp_path):
    a = tmp_path / "a.html"
    a.write_text(HTML, encoding="utf-8")
    b = tmp_path / "b.mhtml"
    b.write_bytes(b"Content-Transfer-Encoding: quoted-printable\n\n" + quopri.encodestring(HTML.encode()))
    for p in (a, b):
        mcd = extract_mcd(read_page(p))
        assert mcd and mcd["events"]
        f = find_fixture(mcd, load_schedule("2026-27"))
        assert f and f["home"] == "Napoli" and f.get("matchday") == 3
