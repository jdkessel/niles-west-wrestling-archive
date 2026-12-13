/* Niles East settings + content. Same shape as ../school.js (Niles West); app.js is shared (../app.js).
   Niles East closed in 1980. */
const SCHOOL = {
  name: 'Niles East',                          // as written in the Sheet's school columns (Team_Scores, standings, HostSite)
  title: 'Niles East Wrestling Archive',
  url: 'https://nileswestwrestlingarchive.com/east/',
  sheet: 'https://docs.google.com/spreadsheets/d/e/2PACX-1vQ2xi3mDWfjuu4BnBG_dT48gkW-n_3_qiJo2Cg7Gzkfh619HdgvCZXgDIoabopX6uSqfkRenU3FB5AQ/pub',
  // edit link: Google Sheet 1DcYrS_FSGhJ8ZDLTqQzvBsUTMWBU9J_hkHl-6tHlFEk ("Niles East Wrestling Archive"); same tab gids as Niles West
  mascot: 'Trojans',
  gids: { events: 0, matches: 189243341, stats: 554488905, summaries: 904814565, accolades: 2031887200, roster: 1848966924,
    memoriam: 777000001, links: 777000002, staff: 777000003, standings: 777000004, placements: 777000005, teamscores: 777000006,
    quickpins: 1695993402, scoring: 777000007 },
  fbGroup: '',                                 // '' = no Facebook link
  mail: ['info', 'nileswestwrestlingarchive', 'com'],   // same archive inbox as Niles West
  mailTag: 'Niles East',                       // email subjects start "[Niles East] …"
  youtube: '',                                 // '' = no YouTube link
  girls: false,                                // no girls program: hides the Boys/Girls switch
  pinSources: 'from the bout records on file.',
};

// Content blocks (same names as in ../school.js); fill in as yearbook pages are processed.
const WEEKLY = /(?!)/;            // weekly honors shown once per season with a count (none yet)
const TOURN_ALIAS = {};
const PROFILE_PHOTOS = {};
const COACH_PHOTOS = {};
const RECAP_SOURCES = { '1978-79': '1979 yearbook (pp. 126-129)' };
const SEASON_PHOTOS = {};
const TEAM_CAPTIONS = {};
const HONOR_INFO = {};
const AWARD_ORDER = [];
