# Niles West Wrestling Archive — Roadmap & Open Questions

Live site: https://jdkessel.github.io/niles-west-wrestling-archive/
Data: published Google Sheet (Events, IndividualMatches, Season_Stats, Season_Summaries, Accolades, Roster)
Detailed data audit: [DATA_CLEANUP.md](DATA_CLEANUP.md)

_Last updated: 2026-12-03_

---

## ❓ Open questions for John
- **Girls name spellings:** IHSA says Talifa *Khamraeva*, Nicole *Okrzesic*, *Chiniyari* Parrish; Roster (from CSL) has Khamreava, Okzersik, Yari. Rename to IHSA spellings?
Answer any time, in any order — even a one-word reply helps.

9. **Preston Alper:** Roster says Class of 1993 but Season_Stats has a 1988-89 row (0-3) — would be 8th grade. Both were in the original Sheet. Wrong class year, wrong season, or a different Alper? Only such mismatch in the whole Sheet.
10. **Oscar Nelson & Sam Missar** (2019 Porter): class years unknown. (Updated 2026-12-05; Claude re-surfaces this list at the end of each turn until answered.)

2. **Season_Stats conflicts:** Brian DiBasilio 1998-99 Sheet 27-12, but IHSA had him 27-12 *entering* state and he went 0-2 → 27-14? Adil Kolovic 2001-02 Sheet 29-18 vs 29-15 entering + 0-2 = 29-17. Change, or keep the Sheet?
6. **R Lee** (1964-65 All-Conference, 95 lbs) — who is it? (Ancestry yearbooks)
7. **ResultType (rest, ask later):** fill "Dec" on 296 blank rows that have W/L + score; overtime OT/SV/RD (16 rows) → one `OT` code or Dec?

---

## 📝 Decisions / answers
- Site (2026-12-05): wrestler pages show "In the record book" ranks (top 50); career matches tile uses season W-L ("74 career matches · 5 with details"); Record Book has Top 10/25/50/All, wraps tabs on phones, shows class year ('05) on career boards; home "matches on video" counts bouts only (2,527).
- Brad Alper is Class of 1997; Preston Alper is his brother (1988-89 stat needs research); Carson Alper (Vernon Hills, 2026) is Brad's nephew (John, 2026-12-05).
- Terri Gawron: girl who wrestled one JV bout on the boys team (1995-12-01 vs Niles North, won by fall) — stays Boys.
- Site (2026-12-05): Boys | Girls switch (default Boys); search shows a tournament series only on a name match or when ~all years were at that host; unknown opponents show "vs. ?" with a quiet "name them?" email link.
- Girls who wrestled in **boys** tournaments count in the boys archive (John, 2026-12-05). Girls in the separate girls brackets at combined meets wait for the future girls section.
- Site: Back now returns to the search results and scroll position (2026-12-05).
- Girls wrestling (John, 2026-12-05): no girls data yet; plan for it someday, shown **separately** from boys (own records, leaderboards, seasons). Keep the existing BoysOrGirls column on Roster/Events (all "Boys" today) — girls rows go in the same tabs tagged "Girls". See Ideas backlog.
- Non-state-qualifier records (John, 2026-12-05): look at TrackWrestling for season data.
- Spellings (John, 2026-12-05): Carlos Trujillo (IHSA had "Carolos" — fixed in Roster/Placements/matches), Tom Williams (not Thomas), Bud Hayes (not Hays).
- 1980-81 District title stays (Sheet: 1st, 143 pts, 3 champs). IHSA's page omits it because IHSA's missing-titles list (ihsa.org/data/titles/missing.htm) has no boys wrestling district titles from 1977, 1978, 1981.
- Larry Fogel and Howard Fogel are brothers (John, Dec 2026).
- No "Tribute" text on In memoriam entries — let the page tell the story.
- In memoriam: only add people John confirms. Coach Bob Porter is ALIVE (in his 90s as of Dec 2026) — the Robert E Porter Award does not mean he has died; never list him. Batch 15 applied: In_Memoriam tab with Aponte (2000), Danny Kim (1995), Art Zygmun (1982), Robert Gershbein (1985), Kraig Foyteck (1998), coaches Charles Anderson, Bill Richardson, Fred Richardi.
- Public contact = the archive Gmail (NOT John's personal email) + the Facebook group (facebook.com/groups/nileswesthighschoolwrestling). Address is assembled in JS so it never appears whole in the source.
- Newspaper schedules work for fixing Jan-1 dates: John found a Pioneer Press 1985-86 schedule (Nov 14, 1985). Coach Bob Porter (the father of wrestlers Bob '77 and Bill '78) coached 1964-78, then returned for 1985-86 after the previous coach (Fred Richardi, 1980-85) left.
- Don't label the Porters "Sr." / "Jr." (coach Bob Porter vs. wrestler Bob Porter '77) — John hasn't seen them labeled that way. On hold; leave names as-is.
- State history from IHSA brackets: 1961-62 → 1989-90 = 33 qualifier entries; 1980-81 → 1989-90 had qualifiers 10 straight years (23 entries). Drought 1990-91 → 1995-96. New streak 1996-97 → 2009-10 (14 straight years); best year 2002-03 with 5.
- "Glenbrook South Tournament" = Rus Erb Tournament (same event, name varies).
- Fill blank Season_Stats W/L/T from IHSA final records ("closer than nothing"); don't overwrite existing numbers without asking.
- Archive now extends past 2003 for state results (through 2007-08). John stopped tracking ~2003; build more now.
- Steve Brown () is the right Steve Brown; bracket "Ed Nutting" = Eric Nutting (1986).
- Kerem Korkmaz = Class of 1996.
- Erik Hildebrandt (1996) is spelled with a **k**.
- 1980-81: two real duals vs Notre Dame. 1982-83: two real duals vs Glenbrook North (GBN hosted a dual-team tournament). Other same-school pairs unknown → library research.
- The Jan 1 Event dates are placeholders for unknown dates; that's why IDs clash.
- Sync_ID column isn't used anywhere — ignore it (safe to delete someday).
- Accolades will track **State Champion / State Placer / State Qualifier** (place + weight in Notes, e.g. "4th, 145 lbs"). Site already ranks these first with gold chips.
- All 271 YouTube videos referenced in the Sheet were checked 2026-12-03 and play (270 Niles West Wrestling channel, 1 IHSA Archives).
- Karem / Kerem Korkmaz are probably the same person (John watched the videos) → merge into `Kerem Korkmaz`.
- Robert Herkert 1961-62: 29-0 is correct — and he was a **state champion** (not yet in Accolades).
- John is connecting the Google Sheets connector. **Rule: Claude lists every Sheet change and waits for approval before editing.**
- Data convention: **blank = not recorded, 0 = actually zero.** Type 0 only when it really was zero (e.g. a truly undefeated season).
- No official logo — stay generic (school isn't involved). Brighter red applied.
- Unidentified wrestlers will always exist → plan: Roster `ID Status` (Confirmed/Probable/Unknown) + `Best Guess`; site shows "?" badge and a "Help identify" page.
- New site is preferred over the Google Site. Plan: add a "we've moved" banner/link on the Google Site now, keep old pages a few months, then trim it to a single link page.
- "Coach Fogel and others" is on Roster only because a clip needed a name. Fine to leave; once Sheets is connected, consider a Roster `Type` column (Wrestler / Coach / Clip) so the site files these correctly.
- Dan Kim and Danny Kim are different people (different class years) — keep both.

## 🔜 Next up
- [ ] 2025-26 IHSA results (new IHSA results page) not yet mined; 2014-15 state not checked (no NW qualifiers expected). 2025-26 is on IHSA's new results page. IHSA team dual state-series results not yet mined. 2009-10 regional/sectional missing on IHSA.
- [ ] 📚 **Skokie Library, summer 2027**: District team titles, Feb 1980 and Feb 1981. IHSA credits 1979-80 (D) but its missing-titles list says 1981 district titles are missing; Sheet has 1980-81 1st (143 pts, 3 champs) and nothing for 1979-80. Suspect IHSA's 1980 title is really 1981. Removed the 1979-80 1st place on 2026-12-04 pending proof. Find local newspaper results for both years, then maybe contact IHSA with them. Check Skokie Review / Skokie Life / Niles Bugle, Daily Herald, Sun-Times; search wrestler names (Sylvan, Rowe, McManamon). Already checked, nothing: Chicago Tribune, Pantagraph, yearbooks.
- [x] Custom domain: done (see Done log).
- [ ] Research: LaManna mismatches vs IHSA: 1981-82 Sheet 23-7 vs IHSA 21-7; 1982-83 Sheet 10-1 vs IHSA 9-2-1.
- [ ] Research: missing duals — 1979-80 (IHSA 7-12, none in Events), 1992-93 (2 losses), 1993-94 (1 W, 2 L); exact 2003 & 2011 Regional dates.
- [ ] Research: 1999-00 CSL South duals (Evanston, Waukegan, GBS, New Trier, Maine South) are in Events with no results and not flagged Conference. Conference membership for 1962-63 → 1991-92 and 2002+ unknown. Optional: Schools tab (103 schools + city) from Access Schools.xlsx.
- [ ] Research: assistant coaches before 1980-81 and after 1999-00 (Access DB has none); "M. Valenzia" (1988-89 Soph) first name.
- [ ] Research: NWHOF bio says Charles Anderson was a Niles West **assistant for 2 years** before 3 years as head coach (likely 1959-60, 1960-61). Season_Summaries has no assistant listed for those years — confirm and add. John (Dec 2026): Niles West may have had only underclassmen in 1959-60 / 1960-61 (split with Niles East?), so those may not have been full varsity seasons — research before adding anything.
- [ ] In_Memoriam: John to fill in Died / Tribute / obituary Link when he has them (optional).
- [ ] 🔎 **Research list (John):**
  - Early-80s Season_Stats vs IHSA-derived final records (1985-86 on all match): Sylvan 80-81 33-6 vs 35-6; Kahan 80-81 24-11 vs 27-12; McManamon 80-81 31-7 vs 31-6; Zygmun 80-81 34-7 vs 35-7, 81-82 35 wins vs 36-5-1; LaManna 81-82 23-7 vs 21-7, 82-83 10-1 vs 9-2-1; McCarthy 82-83 39-4 vs 38-4-1; Bravos 84-85 31-14 vs 31-13.
  - DiBasilio 1998-99 Season_Stats 27-12 = his entering record; IHSA final 27-14. Kolovic 2001-02 29-18 vs IHSA 29-17.
  - Season_Stats wins vs IHSA final record (maybe a team dual after state?): Rick Van Roeyen 1981-82 (40 vs IHSA 39-5), Bill LaManna 1983-84 (41 vs 40-3), Matt Unterberger 1984-85 (37-6 vs 35-6-2).
  - 1985-86 best guesses (from John's old web page order): Lake Zurich, Grant 28-33, Dundee-Crown = 12-7-85 Glenbrook North Tournament; East Moline = 1-18-86 Fenton triple dual; Grant 20-38 = 1-25-86 at Grant with Holy Cross. Confirm in Chicago Tribune archive.
  - Real dates for Jan 1 placeholder events; second "varsity" duals (see below) — Skokie library, summer 2027.
- [ ] Optional: mine IHSA District/Sectional results? (IHSA archive has state only.)
- [ ] Optional after Batch 6: add state bouts for every qualifier (like the Porters) and fill blank losses from IHSA final records.
- [ ] 🔎 **Research (summer 2027, Skokie library — local newspapers, library computers only):** were these second "varsity" duals real or JV/Frosh-Soph? 1983-84 Grant, 1983-84 Maine East (W 28-27 / L 25-26), 1984-85 Lake Forest, 1984-85 Loyola, 1985-86 Grant, 1987-88 Wheeling, 1988-12-10 Palatine (same date & host). Also look for printed schedules → real dates for the Jan 1 placeholders. Yearbook & Chicago Tribune already checked — no answer.
- [ ] John: add "New archive →" link/banner to the Google Site home page
- [ ] Data cleanup Priority 1: fix 13 broken YouTube links; make 17 Event IDs unique
- [ ] Data cleanup Priority 2: name consistency + Roster dropdowns (see DATA_CLEANUP.md)
- [ ] Site: "?" badge for unconfirmed wrestlers + "Help identify" page (after Roster ID Status column exists)
- [ ] Site: tournament medals on wrestler pages (after Placements tab)

## 💡 Ideas backlog
- **Girls wrestling (someday):** IHSA girls state series since 2021-22 (own regionals/sectionals/state on TrackWrestling/FloWrestling) — screen-scrape Niles West girls results the same way as Batch 31. Data: same tabs, BoysOrGirls = "Girls" (Roster, Events; matches/placements inherit from their event). Site: a Boys | Girls switch so records, leaderboards, season pages and team history stay separate; wrestler pages work for both.
- **Family links + Geni profiles** (John likes the idea, later): small "Family" tab (Person A, Person B, Relationship) → "Brother of Howard Fogel" etc. on pages (Fogels, Porters, Goulds, Rayans, Ravennas, Robertsons, Kozlowskis…). Geni links maybe as a hidden view only John sees (e.g. a switch). Caution: anything in the *published* Sheet is publicly readable even if the site hides it — keep Geni links for living people out of published tabs (unpublished tab, or deceased only).
- IHSA archive has state brackets as PDFs (ihsa.org/archive/wr/PDF-Brackets/State%20Wrestling%20YYYY-AA.pdf): mine them for every NW state qualifier's bouts (search "Niles" / "Skokie").
- Embedded YouTube player on match rows (watch without leaving the site)
- Team photos + season recaps on season pages (needs Season_Summaries filled in)
- "On this day" in Niles West wrestling history on the home page
- Share buttons / nicer link previews when texting a wrestler's page
- Simple "submit a correction" form for alumni
- Extras: optional `Clip Note` / people-in-clip column so fun clips are searchable by who appears in them

## ✅ Done
- 2026-12-05 — **Batch 36 applied** (John OK'd): Niles West girls in the IHSA girls state series — 8 Girls events (2022 & 2023 Evanston sectionals, 2022 & 2023 state, 2024 Round Lake regional + Evanston sectional, 2025 Round Lake regional, 2026 Grayslake Central regional), 81 bouts (Match_ID 3974–4054), 6 placements, 2 State Placer accolades for Al Ghala Al Radi (3rd 135 in 2022, 5th 140 in 2023), 6 new girls. Note: the Events append landed mid-tab (rows 481–488, rows inserted, nothing overwritten).
- 2026-12-05 — **Batch 35 applied** (John OK'd): girls at the CSL Conference Tournament — 3 Girls events (2024, 2025 girls brackets; 2026 Girls CSL), 19 girls (Roster BoysOrGirls = Girls), 59 bouts (Match_ID 3915–3973), 17 placements, 35 team-score rows. "Sarh Al Radi" treated as Sarah Al Radi. Also: Terri Gawron Match 893 → W, Fall; Brad Alper Class of 1997 (Roster + Matches 1007/1027/1036).
- 2026-12-05 — **Batch 34 applied** (John OK'd): CSL Conference Tournament 2016–2026 + Robert E. Porter Invitational 2017–2025 from FloWrestling: 18 Events, 277 Team_Scores, 55 Placements, 28 Roster (Oscar Nelson & Sam Missar with blank class year), 688 bouts (Match_ID 3227–3914). Julie Hanson (girl, boys Porter 2019) included as Boys per John.
- 2026-12-05 — ResultType standardized (John OK'd these only): F→Fall, Forfeit/FF→For (+Match 2053 "Default" whose description says Forfeit → For), Default/Injury Default→Inj. Added IHSA Dual Team Sectional 2011-02-22 at York: Lane 55, Niles West 6 (dual playoffs come after the individual state meet). Checked IHSA dual-team pages 2007-08 → 2023-24: only other NW mention is 2014-15 when Niles West hosted a dual sectional.
- 2026-12-05 — **Batch 33**: Aaron Bendel 2003 state bouts (Match 3223-3226; IHSA bracket lists him as Chicago (Mt. Carmel) in error) + Accolades 2002-03 State Qualifier 140. Season_Stats +5 final W-L records (Bendel 2002-03, Johnson, Rosen, Monreal-Berner, Reinemann); 16 others already existed — accidental duplicates (checked a stale snapshot) deleted the same day.
- 2026-12-05 — Deleted duplicate Placements row (Matt Uyeno 2002 regional, Batch 29 copy of Access row).
- 2026-12-05 — **Batch 32**: class years for all 65 Batch-31 wrestlers from FloWrestling bout pop-ups (grade → class), re-keyed in Roster/Placements/IndividualMatches; Match 3049 opponent school = Chicago (Von Steuben). New tab **Team_Scores** (gid 777000006: Event ID, Place, School, Points) with full regional standings for 24 regionals 1999-00 → 2024-25 (IHSA pages, FloWrestling, 2000 Tribune). Site v=41: tournament pages show team standings (NW highlighted) and the badge shows NW points; Awards/Misc clips moved out of the Bouts list into a "Video clips" section (event and wrestler pages) and no longer counted as bouts/matches.
- 2026-12-05 — **Batch 31** (TrackWrestling → FloWrestling, IHSA 3A regionals & sectionals 2015-16 → 2024-25): Events +17 (team place/score/teams for regionals), Placements +43, IndividualMatches 2897-3222 (every NW bout at those events), Roster +65 (class years blank). No NW sectional top-4 → no state bouts. Merged spellings: Ghiasuddin, Sadat, Gonzalez, Daniel Ramirez, Jacob Shimanski, Nabil Saiyed. Review: batch31_review.md.
- 2026-12-05 — **Batch 30** (Chicago Tribune Feb 6, 2000, Notre Dame regional — from John): Match 2025-2030 filled (DiBasilio L 4-8 Martinez final; Horvath W 4-2 Noriega final; Ravenna, Rusinak, Masarsky W 3rd-place; Boldetskiy L 3rd-place to Maloney); Placements +6 for 2000-02-05 regional.
- 2026-12-05 — **Batch 29** (IHSA archived regional & sectional results 1999-00 → 2014-15; ~760 pages crawled, 22 with Niles West): Events +20 (regionals/sectionals 2003-04 → 2014-15 with host, NW place/score/teams) and filled 2002, 2003, 2011 regionals; Roster +40; Placements +119; IndividualMatches 2759-2896 (placement bouts: finals / 3rd / 5th). Fixes: Roster Aaron Bendel Search Name `#REF!` cleared (his page key was broken); Vlad Bezuyevskiy ClassOf 2004 (+5 match rows re-keyed). Review list: batch29_review.md.
- 2026-12-04 — **Batch 28** (IHSA 3A brackets 2009-2014, read from page images): Roster + Jamal Johnson (2009), Ben Rosen (2010), Isaac Reinemann (2014); Vaughn Monreal-Berner → (2013) in Roster/Accolades/Placements; Events + 2009-02-20, 2010-02-19, 2014-02-20 State; Accolades + 3 State Qualifiers; IndividualMatches 2748-2758 (Johnson 1, Rosen 2, Monreal-Berner 6, Reinemann 2). 2011 & 2012 brackets: no Niles West. PDF file year = tournament year (2013-3A = 2012-13 season).
- 2026-12-04 — **Batch 27** (from IHSA medalists page ybysch7.htm): Roster + Vaughn Monreal-Berner (class year unknown); Events + 2013-02-14-State (2012-13, date approx.); Accolades + 2012-13 State Placer 6th 182; Placements + Marty Gould 2004 5th 130, 2005 3rd 135, Stephen Robertson 2008 2nd 112, Monreal-Berner 2013 6th 182 (Access-built Placements stopped at 2000). All 15 IHSA NW medalists now in Accolades + Placements. Snapshots refreshed.
- 2026-12-04 — Season page: **🏆 title badges** under the coach line, built from Events (Varsity IHSA District/Regional/Sectional/State with NW_Place 1; links to the event) plus conference champion when the conference finish is 1st. Shows on 9 seasons (District 1980-82, Regional 1982-85, 1986-88, 2002-03, 2010-11). v=40.
- 2026-12-04 — **Batch 26 (IHSA season records)**: Season_Summaries Dual Record filled from ihsa.org/schools/records/1922 for 1975-76→1998-99 and 2003-04→2021-22 (IHSA blank for 1999-02, 2002-03 record, 2020-21). Events: 1979-80 District NW_Place=1 (IHSA District title; later cleared, see research item); added IHSA Regional 1st-place rows for 2002-03 (2003-02-08) and 2010-11 (2011-02-05) — dates approximate. Head coaches all match IHSA.
- 2026-12-04 — **Old Google Site published with redirects**: every public page (home + 11) shows "This archive has moved! Visit the new site: NilesWestWrestlingArchive.com" linking to the matching new page (#/seasons, #/wrestlers, #/opp, #/t or home); menu link "NilesWestWrestlingArchive.com" on every page. Site contact email now info@nileswestwrestlingarchive.com (Porkbun forward → archive Gmail). Hidden page "1991-92" left as is. 3 notices sit at the bottom of their page (Welcome desktop, Welcome mobile, Tournament Index) — John can drag them up if he wants.
- 2026-12-04 — **Live at https://nileswestwrestlingarchive.com** (Porkbun, archive Gmail account, auto-renew). DNS A records → GitHub Pages; CNAME file + Pages custom domain set; HTTPS certificate approved and enforced. Old github.io address 301-redirects to the new domain. README has handoff/fallback notes. Still to do: www CNAME (John), info@ email forward (John), switch site mail links + old Google Site notices to new domain, then publish old site on OK.
- 2026-12-04 — Home: "Random match" tile replaced with **In memoriam** tile. Fixed: "Latest video additions" and the 🎥 icon now only count events that really have video (bracket-only State events were showing). v=37.
- 2026-12-04 — **Batch 25**: read every IHSA state bracket page with a Prev Dec near a NW wrestler; added 6 Prev Dec rows (Match 2742-2747): Bob Porter over Ayala 1976, Van Roeyen over Pierre 1982, Unterberger over Dan O'Brien 1985, Rudin over Beccastro 1988, Willis over Marty Gould 2004, Marty Gould over Cusick 2005 (all Consolation Semi-finals, Outcome blank). Site: PD rows say who got the decision; same-day bracket bouts sort in round order on wrestler pages. v=35.
- 2026-12-04 — **Batch 24**: Season_Stats Bill LaManna 1983-84 Lost = 3 (IHSA final 40-3; Sheet keeps 41 W). New IndividualMatches Match 2741: LaManna vs Mike O'Brien (Marist), 1984 State consolation semis, ResultType **Prev Dec**, Outcome blank. Site: Prev Dec rows show a grey **PD** badge "previous decision · not wrestled, not counted" and are excluded from match counts/head-to-head; bracket bouts sort in round order; every State event page links its **IHSA state bracket PDF** (1973- no suffix, 1974-2008 -AA, 2009+ -3A). v=33.
- 2026-12-04 — **Sheet Batch 23 + site: tournament placings.** Access exports Tournament Place Winners + Tournaments (sheet "Tournaments1" with real IDs) + Wrestlers → new tab **Placements** (gid 777000005: Event ID, Wrestler, Weight, Place, Access ID; 362 rows). All 114 Access tournaments matched an Events row; all wrestlers matched the Roster (David Brodsky→Dave Brodsky (1999), Anthony Rusinak→Tony Rusinak (2000); weight 098→98; 13 placings with blank place = "Placed"). Site: "Tournament placings" section on wrestler pages (with title count), "Niles West placers" on event pages, Record Book **Placings** tab (titles / top-3 / all). Wrestlers.xlsx contact info deliberately NOT imported. v=32.
- 2026-12-04 — **Sheet Batch 22 + site: conference standings.** Access exports Conferences / Conference Won-Lost Records / Schools → new tab **Conference_Standings** (gid 777000004: Season, Conference, School, City, Won, Lost, Tied; 62 rows: 1961-62 Interim League, 1992-93 CSL North, 1993-94 → 2001-02 CSL South; blank = member, record unknown). NW conference records in Access match the Events Conference flags in all 7 seasons with records. Site: season "conference finish" tile (e.g. 1961-62 6th of 12 · Interim League · 7-4; 1993-94 6th of 6) and a Conference section with standings or member list; NW record falls back to Events flags (1994-95 0-5, 2000-01 1-4). v=31.
- 2026-12-04 — **Sheet Batch 21 + site: assistant coaches.** Checked Access export Coaches.xlsx: all 41 head coaches match Season_Summaries. New tab **Assistant_Coaches** (gid 777000003: Season, Coach, Level, Wrestler) with 51 JV/Sophomore/Freshman assistants 1980-81 → 1999-00 (Trippichio→Tripicchio, R./Ron Silverstein→Ron Silverstein, Bob Porter = the coach). Wrestler column links Bill Porter (1978) and Tony Tripicchio (1984). Site: season pages list full staff; every assistant has a coach page with level per season; wrestler↔coach cross-links; head-coach tiles hidden for assistant-only coaches. Also verified exports All-Conference.xlsx and Captains.xlsx already fully in Accolades. v=29.
- 2026-12-04 — **Sheet Batch 20**: In_Memoriam Fred Richardi Died = January 24, 1941 – August 1, 1998.
- 2026-12-04 — **Sheet Batch 19**: In_Memoriam Danny Kim (1995) Died = March 1, 1998 (age 20, Univ. of Colorado student; avalanche near Berthoud Pass, CO). No cause shown on site. Could add an obituary link if one turns up.
- 2026-12-04 — **Sheet Batch 18**: In_Memoriam Robert Gershbein (1985) Died = August 12, 1967 – May 31, 1992 (missing and presumed drowned after a May 31, 1992 canoeing accident, Kachemak Bay near Homer, Alaska; May 31 = accident date). No cause shown on site.
- 2026-12-04 — **Sheet Batch 17**: In_Memoriam Art Zygmun (1982) Died = November 27, 1993 (early Saturday of Thanksgiving weekend, per Chicago Tribune Dec 1, 1993). No cause shown on site.
- 2026-12-04 — **Sheet Batch 16 applied**: In_Memoriam dates + obituary links for Charles Anderson (April 8, 1934 – February 18, 2026) and Bill Richardson (March 25, 1945 – April 10, 2020); no Tribute lines (John: "let the page tell the story"). New **Links** tab (gid 777000002: Name, Label, URL, Notes), first row = Anderson NWHOF Lifetime Service 2003. Site shows Links as buttons on wrestler/coach pages; " · " before Obituary; "1 event" plural fix. v=27.
- 2026-12-04 — Small grey "In memoriam" tag next to the name in search results and wrestler/coach lists. v=26.
- 2026-12-04 — **Sheet Batch 15 + site: In memoriam.** New tab `In_Memoriam` (gid 777000001; columns Name, Role, Died, Tribute, Link, Source) with 5 wrestlers + 3 coaches. Site: quiet "In memoriam" note on their wrestler/coach pages (shows Died / Tribute / Obituary link when filled in), new #/memoriam page linked from Record Book + footer. Snapshot data/In_Memoriam.csv added. v=25.
- 2026-12-04 — **Phone search**: keyboard shows a blue **Search** key (enterkeyhint); tapping it closes the keyboard and scrolls to results; tapping the box slides it up under the top bar; the home stats tiles hide while searching so results start right under the box. Also turned off autocorrect/autocapitalize on the search box. v=24.
- 2026-12-04 — **Contact links**: footer on every page (Email the archive · Facebook group); Help identify page points to the Facebook group and each clip has an "✉️ I know who this is" email link pre-filled with match #, meet, date and video link; wrestler pages have "Send a correction, record or photo". v=23.
- 2026-12-04 — IndividualMatches: Roster Status = **Unidentified** on all 150 `NW Wrestler ()` rows (filter on it in the Sheet). Values: Verified / Check Spelling / Unidentified.
- 2026-12-04 — Roster: deleted 19 unused placeholder rows (Rayan, Tommy, NW Chris?, Rich Hoffman?, Jason?, etc.). Kept `NW Wrestler`. Roster now has no "?" names.
- 2026-12-04 — **Unidentified wrestlers, done properly.** New IndividualMatches column Z **ID Guess**; the 27 guess-named bouts → `NW Wrestler ()` with the guess moved to ID Guess (Rayan ×9, Chris? ×3, Rich Hoffman? ×2, Peter Kopec? ×2, Frank?, Angelo?, Gary Farr?, Joe Patyk?, Alex Huen?, Angelo Apostolou?, James Lee?, Jason?, Andre?, Tommy, Ben?). Site: "NW Wrestler" is no longer a person (wrestler count 333 → 313); those bouts show as *Unidentified wrestler · possibly X*, still appear on meet / head-to-head / search, and searching a guess name finds them. New **Help identify** page (#/id, home tile) lists all 150 by season. v=22.
- 2026-12-04 — Match 2227 (2003-01-04 Loyola, clip 19:18) → `Tommy Maddex (2005)`, Verified (John watched it). Unused Roster row `NW Wrestler Thomas Maddex?` deleted.
- 2026-12-04 — Events: 28 State hosts "University Of Illinois" → "University of Illinois".
- 2026-12-04 — Bout lists across meets (search "Bouts vs. these schools", Opposing wrestlers, Head-to-head school pages, Moments) now show a linked line saying which meet: "🏆 IHSA State Tournament @ University Of Illinois" or "Dual meet". v=21.
- 2026-12-04 — **Sheet Batch 14 applied**: Match 2113 (2001-01-13 Mahomet-Seymour, clip 0:00 "Gould?") → `Jack Gould (2004)` (only Gould on the 2000-01 team; Roster Status still Check Spelling until John watches); empty `Gould` Roster row deleted.
- 2026-12-04 — Season_Stats 1965-66 `C Friedman ()` → `Chuck Friedman ()` (John confirmed: same season, 138 lbs, matches Accolades + Match 2318). **Data check now clean (0 items).** **Batch 13:** Chuck = Class of 1966 (yearbook: Charles) — Roster ClassOf + Career Note set; Season_Stats, Accolades, Match 2318 → `Chuck Friedman (1966)`.
- 2026-12-04 — **Sheet Batch 12 applied**: 16 Season_Stats rows for 2002-03 → 2007-08 state qualifiers (Season_Stats rows 396-411; W-L-T only). Stephen Robertson 45-1 (2007-08) is the new single-season wins high; Marty Gould career 127-17. Non-qualifier teammates 2002+ still have no stats.
- 2026-12-04 — **Sheet Batch 11 applied**: 32 state bouts 2004-2008 (Match 2709-2740) + 5 State events (2004-02-20 … 2008-02-15). **Every NW state bout 1963-2008 is now in the Sheet.**
- 2026-12-04 — **Sheet Batch 10 applied**: 1997-2003 state bouts — results filled on 16 existing video rows (Holmes 98, DiBasilio 99/00, Horvath 00, Ravenna 01) + 25 new bouts (Match 2684-2708); new Events row 2003-02-21-State.
- 2026-12-04 — **Sheet Batch 9 applied**: 26 events in 1985-86 got real dates + host from the Pioneer Press schedule (Nov 14, 1985) and John's old season order. Event IDs then renamed to real dates (e.g. 1986-01-31-Maine-West; second Grant dual → 1986-01-25-Grant). 1986 Regional/Sectional/State keep their IDs (State has bouts attached).
- 2026-12-04 — **Sheet Batch 8 applied**: 61 state bouts 1981-1990 (Match 2623-2683); new Events 1981-02-27-State, 1983-02-25-State, 1989-02-17-State; real dates for 1982/84/85/86/87/88/90 State; Rotblatt 83-84 37-7-0, Nutting 85-86 28-12-1.
- 2026-12-04 — **Sheet Batch 7 applied**: 22 state bouts 1963-1976 (Match 2601-2622: Brown, Beutler, Gilbert, Frazee, Bob & Bill Porter); new Events row 1967-02-25-State; 1970 State host → Illinois State University, date 1970-02-27; 1974 State → 1974-03-01; 1976 State → 1976-02-27; Beutler 1966-67 → 20-3-1.
- 2026-12-04 — **Sheet Batch 6 applied**: 43 state Accolades 1962-63 → 2002-03 + 11 for 2003-04 → 2007-08 (58 state rows total); Roster + Lewis Hutchison (2005), Tommy Maddex (2005), David Robertson (2008), David Gould (2008), Stephen Robertson (2011); blank records filled from IHSA finals: Gilbert 1969-70 25-4-1, Frazee 1973-74 18-2-0, Bob Porter 1975-76 32-4-0, Bill Porter 1975-76 31-2-2, Tadelman 1989-90 40-3-0.
- 2026-12-04 — Tournaments: Glenbrook South Tournament merged into Rus Erb (14 seasons).
- 2026-12-04 — **Tournaments page** (#/t, home tile, Record Book tab, search): every tournament grouped by name with NW finish each year; event pages link to "every year of" that tournament. Merged names: Bulldog Invitational + Mahomet Seymour Tournament; Bob Moore + Bob Moore-Prettyman.
- 2026-12-04 — Mined all 55 IHSA state brackets 1960-2014 for Niles West (Niles (West) / Skokie (Niles West)).
- 2026-12-03 — Site: wrestler pages list **all** recorded matches (not just ones with video) with a "N on video" count; JV / Frosh / Soph tag on match rows; head-to-head and search include bouts without video.
- 2026-12-03 — **Sheet Batch 5 applied**: 12 Porter state bouts from IHSA brackets added to IndividualMatches (Match 2589-2600); 1977/1978 State event dates set to 1977-02-25 / 1978-02-24.
- 2026-12-03 — **Sheet Batch 4 applied** (from IHSA brackets): Accolades + Bob Porter 1976-77 State Qualifier 105; Bill Porter 1976-77 State Placer 2nd 112; Bill Porter 1977-78 State Placer 3rd 119. Final records: Bill 34-2-0 (76-77), 36-1-0 (77-78); Bob 25-3-0 (76-77).
- 2026-12-03 — Search: finds events by where they were held (e.g. "mahomet" → Bulldog Invitational at Mahomet-Seymour), shows bouts vs. matching schools, ignores hyphens/periods and Saint/St.
- 2026-12-03 — Season_Stats: 3 rows `Eric Hildebrandt (1996)` → `Erik Hildebrandt (1996)` (rows 60, 159, 355). Data check down to 1 (C Friedman).
- 2026-12-03 — **Head-to-head** (#/opp, top nav + home tile + Record Book tab): all-time varsity dual record vs. 94 schools (W/L/T, win %, streak, first/last met), matching the old Google Site report. Each school page lists every dual and every bout on video vs. that school. Event pages link to the all-time record; search finds schools.
- 2026-12-03 — **Moments & extras page** (#/clips, linked from home): all MatchType Misc / Awards clips by season. Data check no longer flags clips → down to 2 (C Friedman, Eric/Erik Hildebrandt).
- 2026-12-03 — **Sheet Batch 3 applied**: 15 clashing Event IDs made unique (6 tournaments → `-Tournament`, 9 second duals → `-2`). All 982 Event IDs now unique.
- 2026-12-03 — Deleted duplicate 1977 & 1978 IHSA State Tournament rows from Events (one row per year now).
- 2026-12-03 — **Sheet Batch 2 applied**: Kerem Korkmaz Class of 1996 + both matches linked, `Karem Korkmaz?` Roster row deleted; Herkert 1961-62 State Champion (165 lbs) added; duplicate Bendel 2001-02 All-Conference row deleted; Mark Nabong / Slava Medvin stray spellings fixed. Data check: 7 → 5 (3 video clips + Eric Hildebrandt + C Friedman).
- 2026-12-03 — State honors shown first with gold chips / 🏆 on wrestler, season and Record Book pages
- 2026-12-03 — **Sheet Batch 1 applied** (via Sheets connector): 13 broken YouTube links fixed (Match 2303–2315 → Emysok0pZYA&t=…), Herkert 1962 State link standardized (Match 2284), 50 Accolades names → Roster spelling, 261 Accolades seasons → YYYY-YY (stored as text), Robert Mueller () → (1965) ×3, trailing spaces trimmed (3 Opp_Wrestler cells, Damien Kulikowski on Roster + Season_Stats). Data check: 37 → 7 issues.
- 2026-12-03 — Blank stats show "—" / "31-?" instead of 0; Win % board skips seasons with unrecorded losses
- 2026-12-03 — Coach pages count All-Conference only (not MVP)
- 2026-12-03 — School year (Fr/So/Jr/Sr) on wrestler + season pages, calculated from ClassOf
- 2026-12-03 — Season schedule level buttons ordered Varsity → JV → Sophomore → Freshman, Varsity first
- 2026-12-03 — Brighter red theme (#c8102e)
- 2026-12-03 — Coach pages + "Coaches" in search (career dual record, stints, assistant years, coach videos)
- 2026-12-03 — Built mobile-first site reading the Google Sheet live; wrestler, season, event, search, record-book pages
- 2026-12-03 — Published on GitHub Pages; red & white school colors
- 2026-12-03 — Tagline: "Preserving Niles West wrestling history — results, stats and video since 1961."
- 2026-12-03 — Duplicate wrestler fix (e.g. "Barry, Albach, 1986") + Data check page (footer link)
- 2026-12-03 — Full data audit → DATA_CLEANUP.md
