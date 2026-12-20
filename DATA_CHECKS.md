# Data checks

Written by the nightly Sheet backup (`.github/workflows/backup.yml`). Row numbers are Google Sheet rows. The CSV copies in `data/` and `east/data/` are the backup; git history keeps every night's version.

Last run: 2026-12-20 21:51 UTC

## Niles West

Tabs backed up (18), rows: Accolades 581, Assistant_Coaches 152, Conference_Standings 68, Events 2,487, In_Memoriam 12, IndividualMatches 10,025, Links 21, MatchStats 1, Match_Scoring 21,173, Offseason 18, People_Notes 4, Placements 1,267, Quick_Pins 116, Roster 1,863, Season_Stats 2,419, Season_Summaries 100, Team_Helpers 27, Team_Scores 2,415.

| Check | Count |
|---|---:|
| Roster: Wrestler_ID not on row (ID number + 1) | 9 |
| Roster: Wrestler_ID used more than once | 18 |

<details><summary>Roster: Wrestler_ID not on row (ID number + 1) (9)</summary>

- row 557: W0502 William Rosenquist
- row 608: W0634 John Kramer
- row 623: W0523 Bob Greenspan
- row 629: W0524 Larry Soldinger
- row 657: W0677 John Reifenberg
- row 689: W0701 Herbert Bartlett
- row 829: W0860 Bill Martin
- row 830: W0810 Bill Weibel
- row 1025: W1530 F. Meridian

</details>

<details><summary>Roster: Wrestler_ID used more than once (18)</summary>

- row 503: W0502 William Rosenquist
- row 524: W0523 Bob Greenspan
- row 525: W0524 Larry Soldinger
- row 557: W0502 William Rosenquist
- row 608: W0634 John Kramer
- row 623: W0523 Bob Greenspan
- row 629: W0524 Larry Soldinger
- row 635: W0634 John Kramer
- row 657: W0677 John Reifenberg
- row 678: W0677 John Reifenberg
- row 689: W0701 Herbert Bartlett
- row 702: W0701 Herbert Bartlett
- ... and 6 more

</details>

## Niles East

Tabs backed up (18), rows: Accolades 60, Assistant_Coaches 30, Conference_Standings 0, Events 71, In_Memoriam 6, IndividualMatches 221, Links 13, MatchStats 0, Match_Scoring 0, Offseason 0, People_Notes 5, Placements 53, Quick_Pins 0, Roster 679, Season_Stats 26, Season_Summaries 54, Team_Helpers 46, Team_Scores 87.

No data problems found.
