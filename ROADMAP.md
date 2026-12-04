# Niles West Wrestling Archive — Roadmap & Open Questions

Live site: https://jdkessel.github.io/niles-west-wrestling-archive/
Data: published Google Sheet (Events, IndividualMatches, Season_Stats, Season_Summaries, Accolades, Roster)
Detailed data audit: [DATA_CLEANUP.md](DATA_CLEANUP.md)

_Last updated: 2026-12-03_

---

## ❓ Open questions for John
Answer any time, in any order — even a one-word reply helps.

1. **Sheet cleanup method:** connect the Google Sheets connector so Claude can fix the Sheet directly, or get step-by-step instructions to do it yourself?
2. **Placeholder wrestlers** (`NW Wrestler Chris?`, `Gould`, `Tommy`, `Jason?`…, 25 total): try to identify them, or add a Roster `Status = Unidentified` column so the site hides/labels them?
3. **Possible same person:** Karem / Kerem Korkmaz? Who is `R, Lee,` (Accolades)? Is `C Friedman` = Chuck Friedman?
4. **Duplicate Event IDs on Jan 1 placeholder dates:** do you know real dates for any of them, or just add `-2` suffixes? Are the two 1981 Notre Dame rows the same meet entered twice?
5. **ResultType codes:** OK to standardize to `Dec, MD, TF, Fall, For, Inj, DQ`?
7. **Custom domain** (e.g. nileswestwrestling.com, ~$12/yr)? Want one?
8. **Girls wrestling:** BoysOrGirls is blank everywhere — is there girls data coming, or drop the column?
10. **Logo:** is there an official Niles West logo/image you want in the header instead of the "NW" badge?

---

## 📝 Decisions / answers
- New site is preferred over the Google Site. Plan: add a "we've moved" banner/link on the Google Site now, keep old pages a few months, then trim it to a single link page.
- "Coach Fogel and others" is on Roster only because a clip needed a name. Fine to leave; once Sheets is connected, consider a Roster `Type` column (Wrestler / Coach / Clip) so the site files these correctly.
- Dan Kim and Danny Kim are different people (different class years) — keep both.

## 🔜 Next up
- [ ] John: add "New archive →" link/banner to the Google Site home page
- [ ] Data cleanup Priority 1: fix 13 broken YouTube links; make 17 Event IDs unique
- [ ] Data cleanup Priority 2: name consistency + Roster dropdowns (see DATA_CLEANUP.md)
- [ ] Site: hide/label unidentified wrestlers (after Q2)

## 💡 Ideas backlog
- Embedded YouTube player on match rows (watch without leaving the site)
- Head-to-head / opponent school pages ("all-time vs. Glenbrook North")
- Team photos + season recaps on season pages (needs Season_Summaries filled in)
- "On this day" in Niles West wrestling history on the home page
- Share buttons / nicer link previews when texting a wrestler's page
- Simple "submit a correction" form for alumni

## ✅ Done
- 2026-12-03 — Coach pages + "Coaches" in search (career dual record, stints, assistant years, coach videos)
- 2026-12-03 — Built mobile-first site reading the Google Sheet live; wrestler, season, event, search, record-book pages
- 2026-12-03 — Published on GitHub Pages; red & white school colors
- 2026-12-03 — Tagline: "Preserving Niles West wrestling history — results, stats and video since 1961."
- 2026-12-03 — Duplicate wrestler fix (e.g. "Barry, Albach, 1986") + Data check page (footer link)
- 2026-12-03 — Full data audit → DATA_CLEANUP.md
