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
// Season gallery settings: source = default photo credit, team / teamBy = team photo credits. The gallery photos themselves
// are in the Photos tab in the Sheet (2026-12-20); app.js fills items from it.
const SEASON_PHOTOS = {
  '1961-62': { source: '1962 Spectrum yearbook', team: '1962 Spectrum yearbook', items: [] },
  '1962-63': { source: '1963 Spectrum yearbook', team: '1963 Spectrum yearbook', items: [] },
  '1966-67': { source: '1967 Spectrum yearbook', team: '1967 Spectrum yearbook', items: [] },
  '1967-68': { source: '1968 Spectrum yearbook', team: '1968 Spectrum yearbook', items: [] },
  '1970-71': { source: '1971 Spectrum yearbook', team: '1971 Spectrum yearbook', items: [] },
  '1971-72': { source: '1972 Spectrum yearbook', team: '1972 Spectrum yearbook', items: [] },
  '1973-74': { source: '1974 Spectrum yearbook', team: '1974 Spectrum yearbook', items: [] },
  '1974-75': { source: '1975 Spectrum yearbook', team: '1975 Spectrum yearbook', items: [] },
  '1975-76': { source: '1976 Spectrum yearbook', team: '1976 Spectrum yearbook', items: [] },
  '1976-77': { source: '1977 Spectrum yearbook', team: '1977 Spectrum yearbook', items: [] },
  '1977-78': { source: '1978 Spectrum yearbook', team: '1978 Spectrum yearbook', items: [] },
  '1978-79': { source: '1979 Spectrum yearbook', team: '1979 Spectrum yearbook', items: [] },
  '1979-80': { source: '1980 Spectrum yearbook', team: '1980 Spectrum yearbook', items: [] },
  '1980-81': { source: '1981 Spectrum yearbook', team: '1981 Spectrum yearbook', items: [] },
  '1972-73': { source: '1973 Spectrum yearbook', team: '1973 Spectrum yearbook', items: [] },
  '1969-70': { source: '1970 Spectrum yearbook', team: '1970 Spectrum yearbook', items: [] },
  '1968-69': { source: '1969 Spectrum yearbook', team: '1969 Spectrum yearbook', items: [] },
  '1963-64': { source: '1964 Spectrum yearbook', team: '1964 Spectrum yearbook', items: [] },
  '1964-65': { source: '1965 Spectrum yearbook', team: '1965 Spectrum yearbook', items: [] },
  '1965-66': { source: '1966 Spectrum yearbook', team: '1966 Spectrum yearbook', items: [] },
  '1981-82': { source: '1982 Spectrum yearbook', team: '1982 Spectrum yearbook', items: [] },
  '1982-83': { source: '1983 Spectrum yearbook', team: '1983 Spectrum yearbook', items: [] },
  '1983-84': { source: '1984 Spectrum yearbook', team: '1984 Spectrum yearbook', items: [] },
  '1984-85': { source: '1985 Spectrum yearbook', team: '1985 Spectrum yearbook', items: [] },
  '1986-87': { source: '1987 Spectrum yearbook', team: '1987 Spectrum yearbook', items: [] },
  '1987-88': { source: '1988 Spectrum yearbook', team: '1988 Spectrum yearbook', items: [] },
  '1988-89': { source: '1989 Spectrum yearbook', team: '1989 Spectrum yearbook', items: [] },
  '1989-90': { source: '1990 Spectrum yearbook', team: '1990 Spectrum yearbook', items: [] },
  '1990-91': { source: '1991 Spectrum yearbook', team: '1991 Spectrum yearbook', items: [] },
  '1991-92': { source: '1992 Spectrum yearbook', team: '1992 Spectrum yearbook', items: [] },
  '1992-93': { source: '1993 Spectrum yearbook', team: '1993 Spectrum yearbook', items: [] },
  '1993-94': { source: '1994 Spectrum yearbook', team: '1994 Spectrum yearbook', items: [] },
  '1994-95': { source: '1995 Spectrum yearbook', team: '1995 Spectrum yearbook', items: [] },
  '1995-96': { source: '1996 Spectrum yearbook', team: '1996 Spectrum yearbook', items: [] },
  '1996-97': { source: '1997 Spectrum yearbook', team: '1997 Spectrum yearbook', items: [] },
  '1997-98': { source: '1998 Spectrum yearbook', team: '1998 Spectrum yearbook', items: [] },
  '1998-99': { source: '1999 Spectrum yearbook', team: '1999 Spectrum yearbook', items: [] },
  '1999-00': { source: '2000 Spectrum yearbook', team: '2000 Spectrum yearbook', teamBy: { Freshman: 'Sergio Alzate (color print)' }, items: [] },
  '2000-01': { source: '2001 Spectrum yearbook', team: '2001 Spectrum yearbook', teamBy: { 'Varsity & JV': 'Sergio Alzate (color print)' }, items: [] },
  '2001-02': { source: '2002 Spectrum yearbook', team: '2002 Spectrum yearbook', items: [] },
  '2002-03': { source: '2003 Spectrum yearbook', team: '2003 Spectrum yearbook', teamBy: { Varsity: 'Sergio Alzate (color print from his 2002-03 MVP plaque)' }, items: [] },
  '2003-04': { source: '2004 Spectrum yearbook', team: '2004 Spectrum yearbook', items: [] },
  '2004-05': { source: '2005 Spectrum yearbook', team: '2005 Spectrum yearbook', items: [] },
  '2005-06': { source: '2006 Spectrum yearbook', team: '2006 Spectrum yearbook', items: [] },
  '2006-07': { source: '2007 Spectrum yearbook', team: '2007 Spectrum yearbook', items: [] },
  '2007-08': { source: '2008 Spectrum yearbook', team: '2008 Spectrum yearbook', items: [] },
  '2008-09': { source: '2009 Spectrum yearbook', team: '2009 Spectrum yearbook', items: [] },
  '2009-10': { source: '2010 Spectrum yearbook', team: '2010 Spectrum yearbook', items: [] },
  '1985-86': { source: '1986 Spectrum yearbook', team: '1986 Spectrum yearbook', items: [] },
};

// Team photo captions moved to the Team_Photo_Names tab of the Sheet (2026-12-20); app.js fills this from the tab.
const TEAM_CAPTIONS = {};

// Awards (HONOR_INFO / AWARD_ORDER) moved to the Award_Types tab in the Sheet (2026-12-20); app.js fills these from it
const HONOR_INFO = {};
const AWARD_ORDER = [];
