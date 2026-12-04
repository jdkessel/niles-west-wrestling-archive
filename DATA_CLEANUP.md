# Niles West Wrestling Archive — Data Cleanup Plan

Audit of the published Google Sheet, Dec 3 2026.
Rows: Events 984 · IndividualMatches 2,583 · Season_Stats 394 · Season_Summaries 65 · Accolades 261 · Roster 331

---

## Priority 1 — Broken on the website right now

### 1a. 13 YouTube links that don't play  *(IndividualMatches, Match_ID 2303–2315)*
They read `...watch?v=Emysok0pZYA=233` — missing `&t`. YouTube treats `Emysok0pZYA=233` as the video ID → "video unavailable".
**Fix:** Find & Replace `Emysok0pZYA=` → `Emysok0pZYA&t=`
Also Match_ID 2284 uses a `youtu.be/...?si=...` share link — works, but replace with the standard `https://www.youtube.com/watch?v=K-P1OdCVxgI&t=1869` form.

### 1b. 17 duplicate Event IDs  *(Events)*
Two different rows share one ID (e.g. `1981-01-01-Glenbrook-North` is both a dual *and* a tournament), so the site can only show one of them — that's why the site shows 967 events instead of 984.
Most use **Jan 1** as a placeholder date for unknown dates (`1984-01-01-Leyden`, `1985-01-01-Loyola`…).
**Fix:** make each ID unique — add a suffix (`-2`, `-Tourney`) or use the real date if known. None of them have matches attached yet, so renaming is safe.
IDs: 1977-01-01-State, 1978-01-01-State, 1981-01-01-Glenbrook-North, 1981-01-01-Notre-Dame, 1982-12-04-Glenbrook-North, 1984-01-01-Glenbrook-North, 1984-01-01-Leyden, 1984-01-01-Grant, 1984-01-01-Maine-East, 1985-01-01-Leyden, 1985-01-01-Lake-Forest, 1985-01-01-Loyola, 1986-01-01-Leyden, 1986-01-01-Grant, 1987-01-01-Glenbrook-North, 1988-01-01-Wheeling, 1988-12-10-Palatine
(Some may be true duplicates entered twice, e.g. both 1981 Notre Dame rows say W — delete one in that case.)

---

## Priority 2 — Name consistency (causes duplicate wrestler pages)

The site now auto-merges most of these, but the Sheet should be fixed so it's right everywhere (incl. Data Studio). Live list: **site → footer → "Data check"**.

### 2a. Accolades uses "First, Last, Year" (29 names, 50 rows)
e.g. `Barry, Albach, 1986` should be `Barry Albach (1986)`.
**Fix:** rewrite those cells to the Roster's Search Name. Then add a **dropdown** (Data → Data validation → "Dropdown from a range" → `Roster!E:E`) on the wrestler column of Accolades, Season_Stats and IndividualMatches so it can't happen again.

### 2b. Accolades season format
Accolades uses `1961-1962`; every other tab uses `1961-62`. Convert to `YYYY-YY`.

### 2c. Roster entries that are guesses or placeholders (25)
`NW Wrestler Chris?`, `NW Abe Rayan? Wishnick?`, `Gould`, `Rayan`, `Tommy`, `Jason?`, `Alex Huen?` …
These appear as real wrestlers on the site. Options: identify them, or add a Roster column **Status = Unidentified** and the site will hide/label them.

### 2d. Probable duplicates on the Roster
- `Dan Kim` / `Danny Kim`
- `Karem Korkmaz?` / `Kerem Korkmaz`
- `G Schneider ()` appears twice; `Steve Brown ()` appears twice
- `R, Lee,` (Accolades) — who is this?

### 2e. Names not on Roster at all
`Eric Hildebrandt (1996)` (Season_Stats ×3), `C Friedman ()` (Season_Stats — probably `Chuck Friedman`), `Robert Mueller ()` → `Robert Mueller (1965)`.

### 2f. 114 Roster entries have no ClassOf
Class year is how wrestlers are told apart, so fill in where known (yearbooks, Season_Stats seasons).

### 2g. 1,186 matches marked "Check Spelling"
Roster Status column in IndividualMatches — worth a pass once the dropdown is in place.

---

## Priority 3 — Fill in gaps (makes the site richer)

| What | Where | Missing |
|---|---|---|
| Match outcome W/L | IndividualMatches.Outcome | 2,387 of 2,583 |
| How it ended (Fall/Dec/MD/TF) | IndividualMatches.ResultType | 2,482 |
| Opponent's name | IndividualMatches.Opp_Wrestler | 2,348 |
| Weight class | IndividualMatches.Weight | 2,307 |
| Dual result | Events (Type=Dual) | 74 duals; 22 have W/L but no score |
| Tournament place | Events.NW_Place | 99 of 202 tournaments |
| Dual record, conf. finish | Season_Summaries | 49 / 65 seasons |
| Team photos, season recaps | Season_Summaries | all 65 |

**ResultType values are inconsistent:** `Fall` / `F`, `For` / `Forfeit` / `FF`. Pick one set — suggest: `Dec, MD, TF, Fall, For, Inj, DQ` — and add a dropdown.

One score contradicts its result: **1981-01-01-Addison-Trail** (Result vs NW_Score/Opp_Score).

---

## Priority 4 — Tidy-ups
- Unused columns: Season_Stats `Level` and `Grade` are empty in all 394 rows; IndividualMatches Takedowns/Escapes/etc. are empty; `MatchStats` tab has one test row. Delete or start using.
- `BoysOrGirls` is blank on every Roster row and 124 Events.
- 16 cells with leading/trailing/double spaces (Data → Data cleanup → Trim whitespace).
- 8 matches have no YouTube link (Match_ID 2281–2283, 2316–2320).

---

## Proposed structure changes (Dec 3 2026)

### A. Replace `MatchType` with a clear `ClipType` (IndividualMatches)
Today `MatchType` is blank (1,677) or `Match` (858) for the *same* thing — real bouts — just entered in different eras; `Misc` (26) mixes true non-match clips with real wrestle-offs; `Awards` (22) stuffs podium results into the `Opp_Wrestler` column.

New dropdown `ClipType`:
| Value | Meaning | Today |
|---|---|---|
| `Bout` | a real match vs. another school | blank + `Match` |
| `Wrestle-off` | NW vs NW (practice, challenge matches, wrestle-offs) | some `Misc` (e.g. 1999 Freshman Challenge, Match_ID 1557–1572) |
| `Awards` | podium / medal ceremony | `Awards` |
| `Team` | introductions, captains & ref, bench, warm-ups, crowd | rest of `Misc` |

- Wrestle-offs are currently entered **twice** (once from each wrestler's side). Keep one row per bout and put the other NW wrestler in `Opp_Wrestler`.
- `BracketRound` → dropdown: `Quarterfinal, Semifinal, Consolation, 1st Place, 3rd Place, 5th Place, 7th Place`. (Only 10 rows use it now, with mixed capitalization.)

### B. New tab: `Placements` (pull the podium data out of Awards text)
Columns: `Event_ID, Wrestler, Weight, Place, Notes`.
The Awards rows already contain this ("3rd – Sol Ashbach, 112 lbs") but as text the site can't count. With a Placements tab the site can show **tournament medals** on wrestler pages and a "Most tournament placements" record board. NW wrestler placements could also go in Events-level results.

### C. Uncertain identities → Roster columns, not "?" in the name
Add to Roster:
| Column | Values |
|---|---|
| `ID Status` | `Confirmed` / `Probable` / `Unknown` |
| `Best Guess` | free text, e.g. "maybe Chris Kimura" |

Naming rule for people you can't identify: `Unknown NW Wrestler – <event or season>` (or a first name if known: `Chris (unknown last name) – 2002`). Each distinct unknown person gets one Roster row so all their clips stay together.
Site behavior: unconfirmed wrestlers get a "?" badge, are left out of record books and wrestler counts, and are listed on a **"Help identify"** page with their videos so alumni can tell you who they are.

### D. `Raw Description Line` has info that never reached the columns
~12 rows have a weight (e.g. "171lbs") with `Weight` blank; ~180 have "vs …" with `Opp_Wrestler`/`Opp_School` blank; 128 contain "?" (uncertainty noted only in the text). These can be back-filled automatically once the Sheet is connected.
