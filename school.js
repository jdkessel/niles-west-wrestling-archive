/* School settings + content for this archive site. app.js reads everything school-specific from here,
   so a second school (e.g. /east/) gets its own copy of this file and shares app.js. */
const SCHOOL = {
  name: 'Niles West',                          // as written in the Sheet's school columns (Team_Scores, standings, HostSite)
  title: 'Niles West Wrestling Archive',
  url: 'https://nileswestwrestlingarchive.com/',  // this site's home page (used in "name them?" emails)
  sheet: 'https://docs.google.com/spreadsheets/d/e/2PACX-1vRTqlhxpjjeElhIYzpsOYkWxeMhPKSQrFtePVH8u8Hrnc33_oaPri88wmf8CF5IyK6QqVTHfIR77hGE/pub',
  gids: { events: 0, matches: 189243341, stats: 554488905, summaries: 904814565, accolades: 2031887200, roster: 1848966924,
    memoriam: 777000001, links: 777000002, staff: 777000003, standings: 777000004, placements: 777000005, teamscores: 777000006,
    quickpins: 1695993402, scoring: 777000007, notes: 777000009, photos: 777000010, captions: 777000011, awards: 777000012, tournNames: 777000013 },
  fbGroup: 'https://www.facebook.com/groups/nileswesthighschoolwrestling',   // '' = no Facebook link
  mail: ['info', 'nileswestwrestlingarchive', 'com'],   // forwards to the archive Gmail (Porkbun email forwarding)
  youtube: 'https://www.youtube.com/results?search_query=Niles+West+Wrestling',   // '' = no YouTube link
  partner: { prefix: 'E', name: 'Niles East', url: 'east/', color: '#1f3b73', edge: '#f2b705',
    seasonsNote: 'Before 1961-62, Niles Township High School was one school with one team, the Trojans: one building until about 1958, then for three seasons (1958-59 to 1960-61) one school across two campuses, West and East. Those seasons, and Niles East through 1980, are in the' },   // the other school's archive on this site: its IDs in career notes become links
  girls: true,                                  // false hides the Boys/Girls switch
  pinSources: "from three sources: wins by fall with a pin time in the bout records on file; the old Niles West wrestling website's quickest-pins lists for 1995-96 and 1996-97; and a 1983 paper pin record sheet (1980-81 to 1982-83, saved on that website's all-time page).",
};

const WEEKLY = /(?!)/;   // weekly honors: now the Award_Types tab's Weekly column (2026-12-20)

const TOURN_ALIAS = {};   // moved to the Tournament_Names tab in the Sheet (2026-12-20); app.js fills this from it

const PROFILE_PHOTOS = {};   // moved to the Photos tab in the Sheet (2026-12-20); app.js fills this from it

const COACH_PHOTOS = {};   // moved to the Photos tab in the Sheet (2026-12-20); app.js fills this from it

/* Yearbook / action photos shown on a season page (team photos stay in Season_Summaries "Team Photo URL").
   Files live in photos/; tap a photo to open it full size. */
const RECAP_SOURCES = {};   // moved to the Season_Summaries "Recap Source" column (2026-12-20)
const SEASON_PHOTOS = {};   // credits moved to Season_Summaries "Photo Credit" / "Team Photo Credits" (2026-12-20); gallery photos are in the Photos tab

// Team photo captions moved to the Team_Photo_Names tab of the Sheet (2026-12-20); app.js fills this from the tab.
const TEAM_CAPTIONS = {};

// Awards (HONOR_INFO / AWARD_ORDER) moved to the Award_Types tab in the Sheet (2026-12-20); app.js fills these from it
const HONOR_INFO = {};
const AWARD_ORDER = [];
