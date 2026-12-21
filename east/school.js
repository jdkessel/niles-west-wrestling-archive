/* Niles East settings + content. Same shape as ../school.js (Niles West); app.js is shared (../app.js).
   Niles East closed in 1980. */
const SCHOOL = {
  name: 'Niles East',                          // as written in the Sheet's school columns (Team_Scores, standings, HostSite)
  title: 'Niles East Wrestling Archive',
  url: 'https://nileswestwrestlingarchive.com/east/',
  sheet: 'https://docs.google.com/spreadsheets/d/e/2PACX-1vQ2xi3mDWfjuu4BnBG_dT48gkW-n_3_qiJo2Cg7Gzkfh619HdgvCZXgDIoabopX6uSqfkRenU3FB5AQ/pub',
  // edit link: Google Sheet 1DcYrS_FSGhJ8ZDLTqQzvBsUTMWBU9J_hkHl-6tHlFEk ("Niles East Wrestling Archive"); same tab gids as Niles West
  mascot: 'Trojans',
  closed: 1980,                                // last season 1979-80: the home page says "from 1951 to 1980" instead of "since 1951"
  gids: { events: 0, matches: 189243341, stats: 554488905, summaries: 904814565, accolades: 2031887200, roster: 1848966924,
    memoriam: 777000001, links: 777000002, staff: 777000003, standings: 777000004, placements: 777000005, teamscores: 777000006,
    quickpins: 1695993402, scoring: 777000007, notes: 777000009, photos: 777000010, captions: 777000011, awards: 777000012, tournNames: 777000013 },
  fbGroup: '',                                 // '' = no Facebook link
  mail: ['info', 'nileswestwrestlingarchive', 'com'],   // same archive inbox as Niles West
  mailTag: 'Niles East',                       // email subjects start "[Niles East] …"
  youtube: '',                                 // '' = no YouTube link
  partner: { prefix: 'W', name: 'Niles West', url: '../', color: '#c8102e',
    seasonsNote: 'In 1961-62 Niles Township split into two schools, Niles East and Niles West. The Niles West Indians (later Wolves) have their own' },     // the other school's archive on this site: its IDs in career notes become links
  girls: false,                                // no girls program: hides the Boys/Girls switch
  pinSources: 'from the bout records on file.',
};

// Content blocks (same names as in ../school.js); fill in as yearbook pages are processed.
const WEEKLY = /(?!)/;   // weekly honors: now the Award_Types tab's Weekly column (2026-12-20)
const TOURN_ALIAS = {};   // moved to the Tournament_Names tab in the Sheet (2026-12-20); app.js fills this from it
const PROFILE_PHOTOS = {};   // moved to the Photos tab in the Sheet (2026-12-20); app.js fills this from it
const COACH_PHOTOS = {};   // moved to the Photos tab in the Sheet (2026-12-20); app.js fills this from it
const RECAP_SOURCES = {};   // moved to the Season_Summaries "Recap Source" column (2026-12-20)
const SEASON_PHOTOS = {};   // credits moved to Season_Summaries "Photo Credit" / "Team Photo Credits" (2026-12-20); gallery photos are in the Photos tab
// Team photo captions moved to the Team_Photo_Names tab of the Sheet (2026-12-20); app.js fills this from the tab.
const TEAM_CAPTIONS = {};
// Awards (HONOR_INFO / AWARD_ORDER) moved to the Award_Types tab in the Sheet (2026-12-20); app.js fills these from it
const HONOR_INFO = {};
const AWARD_ORDER = [];
