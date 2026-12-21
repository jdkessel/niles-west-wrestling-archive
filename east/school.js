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
    quickpins: 1695993402, scoring: 777000007, notes: 777000009, photos: 777000010, captions: 777000011, awards: 777000012 },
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
const WEEKLY = /(?!)/;            // weekly honors shown once per season with a count (none yet)
const TOURN_ALIAS = {};
const PROFILE_PHOTOS = {};   // moved to the Photos tab in the Sheet (2026-12-20); app.js fills this from it
const COACH_PHOTOS = {};   // moved to the Photos tab in the Sheet (2026-12-20); app.js fills this from it
const RECAP_SOURCES = { '1977-78': '1978 Reflections yearbook (pp. 86-89)', '1978-79': '1979 Reflections yearbook (pp. 126-129)' };
// Season gallery settings: source = default photo credit, team / teamBy = team photo credits. The gallery photos themselves
// are in the Photos tab in the Sheet (2026-12-20); app.js fills items from it.
const SEASON_PHOTOS = {
  '1951-52': { source: '1952 yearbook', team: '1952 yearbook', items: [] },
  '1952-53': { source: '1953 yearbook', team: '1953 yearbook', items: [] },
  '1953-54': { source: '1954 yearbook', team: '1954 yearbook', items: [] },
  '1954-55': { source: '1955 yearbook', team: '1955 yearbook', items: [] },
  '1955-56': { source: '1956 yearbook', team: '1956 yearbook', items: [] },
  '1956-57': { source: '1957 yearbook', team: '1957 yearbook', items: [] },
  '1957-58': { source: '1958 yearbook', team: '1958 yearbook', items: [] },
  '1958-59': { source: '1959 yearbook', team: '1959 yearbook', items: [] },
  '1978-79': { source: '1979 yearbook', team: '1979 yearbook', items: [] },
  '1959-60': { source: '1960 yearbook', team: '1960 yearbook', items: [] },
  '1960-61': { source: '1961 yearbook', team: '1961 yearbook', items: [] },
  '1961-62': { source: '1962 yearbook', team: '1962 yearbook', items: [] },
  '1962-63': { source: '1963 yearbook', team: '1963 yearbook', items: [] },
  '1963-64': { source: '1964 yearbook', team: '1964 yearbook', items: [] },
  '1964-65': { source: '1965 yearbook', team: '1965 yearbook', items: [] },
  '1967-68': {source: '1968 yearbook', team: '1968 yearbook', items: [] },
  '1968-69': { source: '1969 yearbook', team: '1969 yearbook', items: [] },
  '1969-70': { source: '1970 yearbook', team: '1970 yearbook', items: [] },
  '1970-71': { source: '1971 yearbook', team: '1971 yearbook', items: [] },
  '1971-72': { source: '1972 yearbook', team: '1972 yearbook', items: [] },
  '1972-73': { source: '1973 yearbook', team: '1973 yearbook', items: [] },
  '1974-75': { source: '1975 yearbook', team: '1975 yearbook', items: [] },
  '1976-77': { source: '1977 yearbook', team: '1977 yearbook', items: [] },
  '1977-78': { source: '1978 yearbook', team: '1978 yearbook', items: [] },
};
// Team photo captions moved to the Team_Photo_Names tab of the Sheet (2026-12-20); app.js fills this from the tab.
const TEAM_CAPTIONS = {};
// Awards: what each honor means (general texts copied from Niles West, John 2026-12-20). Moving to the Award_Types tab of the Sheet.
const HONOR_INFO = {
  'captain': { name: 'Team Captain', short: 'Chosen team captain for the season.', text: ['Wrestlers chosen to captain the varsity team for the season.'] },
  'state champion': { name: 'State Champion', short: 'Won an IHSA individual state title.', text: ['Won his or her weight class at the IHSA individual state tournament.'] },
  'state placer': { name: 'State Placer (All-State)', short: 'Earned a medal at the IHSA state tournament.', text: ['Placed (medaled) at the IHSA individual state tournament, earning All-State honors.'] },
  'state qualifier': { name: 'State Qualifier', short: 'Qualified for the IHSA individual state tournament.', text: ['Advanced through District/Regional and Sectional to wrestle at the IHSA individual state tournament.'] },
};
const AWARD_ORDER = [];
