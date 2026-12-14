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
  partner: { prefix: 'W', name: 'Niles West', url: '../', color: '#c8102e',
    seasonsNote: 'In 1961-62 Niles Township split into two schools, Niles East and Niles West. The Niles West Indians (later Wolves) have their own' },     // the other school's archive on this site: its IDs in career notes become links
  girls: false,                                // no girls program: hides the Boys/Girls switch
  pinSources: 'from the bout records on file.',
};

// Content blocks (same names as in ../school.js); fill in as yearbook pages are processed.
const WEEKLY = /(?!)/;            // weekly honors shown once per season with a count (none yet)
const TOURN_ALIAS = {};
const PROFILE_PHOTOS = {
  "Bruce Earl ()": ["photos/pf/bruce-earl-1979.jpg", "photos/1978-79-varsity.jpg", "Photo courtesy of the 1979 yearbook (varsity team photo)"],
  "Steve Gershbein (1980)": ["photos/pf/steve-gershbein-1979.jpg", "photos/1978-79-varsity.jpg", "Photo courtesy of the 1979 yearbook (varsity team photo)"],
  "Dru Ulbert (1981)": ["photos/pf/dru-ulbert-1981-1979.jpg", "photos/1978-79-varsity.jpg", "Photo courtesy of the 1979 yearbook (varsity team photo)"],
  "David Goldsmith (1980)": ["photos/pf/david-goldsmith-1979.jpg", "photos/1978-79-varsity.jpg", "Photo courtesy of the 1979 yearbook (varsity team photo)"],
  "Steve McManamon (1981)": ["photos/pf/steve-mcmanamon-1981-1979.jpg", "photos/1978-79-varsity.jpg", "Photo courtesy of the 1979 yearbook (varsity team photo)"],
  "Dan Sarasin (1980)": ["photos/pf/dan-sarasin-1980-1979.jpg", "photos/1978-79-varsity.jpg", "Photo courtesy of the 1979 yearbook (varsity team photo)"],
  "Paul Kahan (1981)": ["photos/pf/paul-kahan-1981-1979.jpg", "photos/1978-79-varsity.jpg", "Photo courtesy of the 1979 yearbook (varsity team photo)"],
  "Howard Walovitch (1980)": ["photos/pf/howard-walovitch-1979.jpg", "photos/1978-79-varsity.jpg", "Photo courtesy of the 1979 yearbook (varsity team photo)"],
  "Kelly Walls (1980)": ["photos/pf/kelly-walls-1980-1979.jpg", "photos/1978-79-varsity.jpg", "Photo courtesy of the 1979 yearbook (varsity team photo)"],
  "Hal Nagel (1980)": ["photos/pf/hal-nagel-1979.jpg", "photos/1978-79-varsity.jpg", "Photo courtesy of the 1979 yearbook (varsity team photo)"],
  "Steve Cooley (1980)": ["photos/pf/steve-cooley-1979.jpg", "photos/1978-79-varsity.jpg", "Photo courtesy of the 1979 yearbook (varsity team photo)"],
  "George Kafkis (1979)": ["photos/pf/george-kafkis-1979-1979.jpg", "photos/1978-79-varsity.jpg", "Photo courtesy of the 1979 yearbook (varsity team photo)"],
  "Mark Pollack (1979)": ["photos/pf/mark-pollack-1979-1979.jpg", "photos/1978-79-varsity.jpg", "Photo courtesy of the 1979 yearbook (varsity team photo)"],
  "Pete Rollick (1981)": ["photos/pf/pete-rollick-1981-1979.jpg", "photos/1978-79-varsity.jpg", "Photo courtesy of the 1979 yearbook (varsity team photo)"],
  "Hugh Sporer (1979)": ["photos/pf/hugh-sporer-1979-1979.jpg", "photos/1978-79-varsity.jpg", "Photo courtesy of the 1979 yearbook (varsity team photo)"],
  "Pete Govis (1981)": ["photos/pf/pete-govis-1981-1979.jpg", "photos/1978-79-varsity.jpg", "Photo courtesy of the 1979 yearbook (varsity team photo)"],
  "Victor Suarez (1979)": ["photos/pf/victor-suarez-1979-1979.jpg", "photos/1978-79-varsity.jpg", "Photo courtesy of the 1979 yearbook (varsity team photo)"],
  "John LaManna (1979)": ["photos/pf/john-lamanna-1979-1979.jpg", "photos/1978-79-varsity.jpg", "Photo courtesy of the 1979 yearbook (varsity team photo)"],
  "Mark DeMar (1980)": ["photos/pf/mark-demar-1980-1979.jpg", "photos/1978-79-varsity.jpg", "Photo courtesy of the 1979 yearbook (varsity team photo)"],
  "Bill Stein (1980)": ["photos/pf/bill-stein-1979.jpg", "photos/1978-79-varsity.jpg", "Photo courtesy of the 1979 yearbook (varsity team photo)"],
  "Dan Weissberg ()": ["photos/pf/dan-weissberg-1979.jpg", "photos/1978-79-varsity.jpg", "Photo courtesy of the 1979 yearbook (varsity team photo)"],
  "Joe Suhajda (1981)": ["photos/pf/joe-suhajda-1981-1979.jpg", "photos/1978-79-sophomore.jpg", "Photo courtesy of the 1979 yearbook (sophomore team photo)"],
  "Tim Cristpas (1981)": ["photos/pf/tim-cristpas-1981-1979.jpg", "photos/1978-79-sophomore.jpg", "Photo courtesy of the 1979 yearbook (sophomore team photo)"],
  "Larry Redlin (1981)": ["photos/pf/larry-redlin-1981-1979.jpg", "photos/1978-79-sophomore.jpg", "Photo courtesy of the 1979 yearbook (sophomore team photo)"],
  "Danny Weinberg (1981)": ["photos/pf/danny-weinberg-1981-1979.jpg", "photos/1978-79-sophomore.jpg", "Photo courtesy of the 1979 yearbook (sophomore team photo)"],
  "Tom Hester (1981)": ["photos/pf/tom-hester-1981-1979.jpg", "photos/1978-79-sophomore.jpg", "Photo courtesy of the 1979 yearbook (sophomore team photo)"],
  "Jim Ozawa (1981)": ["photos/pf/jim-ozawa-1981-1979.jpg", "photos/1978-79-sophomore.jpg", "Photo courtesy of the 1979 yearbook (sophomore team photo)"],
  "Dave Carlson (1982)": ["photos/pf/dave-carlson-1982-1979.jpg", "photos/1978-79-freshman.jpg", "Photo courtesy of the 1979 yearbook (freshman team photo)"],
  "Tim Christopoulos (1982)": ["photos/pf/tim-christopoulos-1982-1979.jpg", "photos/1978-79-freshman.jpg", "Photo courtesy of the 1979 yearbook (freshman team photo)"],
  "Art Zygmun (1982)": ["photos/pf/art-zygmun-1982-1979.jpg", "photos/1978-79-freshman.jpg", "Photo courtesy of the 1979 yearbook (freshman team photo)"],
  "Mike Isaacs (1982)": ["photos/pf/mike-isaacs-1982-1979.jpg", "photos/1978-79-freshman.jpg", "Photo courtesy of the 1979 yearbook (freshman team photo)"],
  "Brian Seinfeld (1982)": ["photos/pf/brian-seinfeld-1982-1979.jpg", "photos/1978-79-freshman.jpg", "Photo courtesy of the 1979 yearbook (freshman team photo)"],
  "Evan Oliff (1981)": ["photos/pf/evan-oliff-1979.jpg", "photos/1978-79-freshman.jpg", "Photo courtesy of the 1979 yearbook (freshman team photo)"],
  "George Lee (1982)": ["photos/pf/george-lee-1982-1979.jpg", "photos/1978-79-freshman.jpg", "Photo courtesy of the 1979 yearbook (freshman team photo)"],
  "Sinsuk Kang (1982)": ["photos/pf/sinsuk-kang-1982-1979.jpg", "photos/1978-79-freshman.jpg", "Photo courtesy of the 1979 yearbook (freshman team photo)"],
  "Aaron Tire (1982)": ["photos/pf/aaron-tire-1982-1979.jpg", "photos/1978-79-freshman.jpg", "Photo courtesy of the 1979 yearbook (freshman team photo)"],
  "Mike Wong (1982)": ["photos/pf/mike-wong-1982-1979.jpg", "photos/1978-79-freshman.jpg", "Photo courtesy of the 1979 yearbook (freshman team photo)"],
  "Brian Swerdlow (1982)": ["photos/pf/brian-swerdlow-1982-1979.jpg", "photos/1978-79-freshman.jpg", "Photo courtesy of the 1979 yearbook (freshman team photo)"],
  "Rick Kane (1982)": ["photos/pf/rick-kane-1982-1979.jpg", "photos/1978-79-freshman.jpg", "Photo courtesy of the 1979 yearbook (freshman team photo)"],
  "Steve Potts (1982)": ["photos/pf/steve-potts-1982-1979.jpg", "photos/1978-79-freshman.jpg", "Photo courtesy of the 1979 yearbook (freshman team photo)"],
  "Rick Van Roeyen (1982)": ["photos/pf/rick-van-roeyen-1982-1979.jpg", "photos/1978-79-freshman.jpg", "Photo courtesy of the 1979 yearbook (freshman team photo)"],
  "Troy Heinkoff (1982)": ["photos/pf/troy-heinkoff-1982-1979.jpg", "photos/1978-79-freshman.jpg", "Photo courtesy of the 1979 yearbook (freshman team photo)"],
  "Mac Patel (1982)": ["photos/pf/mac-patel-1982-1979.jpg", "photos/1978-79-freshman.jpg", "Photo courtesy of the 1979 yearbook (freshman team photo)"],
  "Cris Mamaric (1982)": ["photos/pf/cris-mamaric-1982-1979.jpg", "photos/1978-79-freshman.jpg", "Photo courtesy of the 1979 yearbook (freshman team photo)"],
  "Mike Schwartz (1982)": ["photos/pf/mike-schwartz-1982-1979.jpg", "photos/1978-79-freshman.jpg", "Photo courtesy of the 1979 yearbook (freshman team photo)"],
};
const COACH_PHOTOS = {
  "Al Poznansky": ["photos/pf/al-poznansky-1979-1979.jpg", "photos/1978-79-varsity.jpg", "Photo courtesy of the 1979 yearbook (varsity team photo)"],
  "Fred Richardi": ["photos/pf/fred-richardi-1979.jpg", "photos/1978-79-varsity.jpg", "Photo courtesy of the 1979 yearbook (varsity team photo)"],
  "Steve Poznansky": ["photos/pf/steve-poznansky-1979.jpg", "photos/1978-79-freshman.jpg", "Photo courtesy of the 1979 yearbook (freshman team photo)"],
};
const RECAP_SOURCES = { '1977-78': '1978 Reflections yearbook (pp. 86-89)', '1978-79': '1979 Reflections yearbook (pp. 126-129)' };
const SEASON_PHOTOS = {
  '1978-79': { source: '1979 yearbook', team: '1979 yearbook', items: [
    ['photos/1978-79-lamanna.jpg', "John LaManna claims victory"],
    ['photos/1978-79-schmidt.jpg', "Don Schmidt controls opponent"],
    ['photos/1978-79-demar.jpg', "Mark DeMar uses a take down move"],
    ['photos/1978-79-suarez-wins.jpg', "Victor Suarez wins match"],
    ['photos/1978-79-suarez-holds.jpg', "Victor Suarez holding opponent down"],
    ['photos/1978-79-sarasin-rides.jpg', "Dan Sarasin rides opponent to the mat"],
    ['photos/1978-79-victory.jpg', "A victorious Niles East wrestler"],
    ['photos/1978-79-sarasin-throw.jpg', "Dan Sarasin attempts a throw"],
    ['photos/1978-79-sylvan.jpg', "Steve Sylvan defeats his opponent"],
    ['photos/1978-79-heinkoff.jpg', "Troy Heinkoff attempts a pin"],
    ['photos/1978-79-rollick.jpg', "Pete Rollick pins his opponent"],
  ] },
};
const TEAM_CAPTIONS = {
  '1978-79': {"Varsity": [["Back row", ["Bruce Earl=Bruce Earl ()", "Steve Gershbein=Steve Gershbein (1980)", "Dru Ulbert=Dru Ulbert (1981)", "David Goldsmith=David Goldsmith (1980)", "Steve McManamon=Steve McManamon (1981)", "Dan Sarasin=Dan Sarasin (1980)", "Paul Kahan=Paul Kahan (1981)", "Howard Walovitch=Howard Walovitch (1980)", "Kelly Walls=Kelly Walls (1980)", "Hal Nagel=Hal Nagel (1980)", "Steve Cooley=Steve Cooley (1980)", "George Kafkis=George Kafkis (1979)", "Mark Pollack=Mark Pollack (1979)", "Al Poznansky=@Al Poznansky"]], ["Middle row", ["Fred Richardi=@Fred Richardi", "Pete Rollick=Pete Rollick (1981)", "Hugh Sporer=Hugh Sporer (1979)", "Pete Govis=Pete Govis (1981)", "Victor Suarez=Victor Suarez (1979)", "John LaManna=John LaManna (1979)", "Mark DeMar=Mark DeMar (1980)", "Bill Stein=Bill Stein (1980)", "Dan Weissberg=Dan Weissberg ()"]], ["Front row", ["Howard Fogel=Howard Fogel (1980)", "Frank Mooradian=Frank Mooradian (1981)", "Rentao Nepomuceno=Renato Nepomuceno (1981)", "Mike Pechter=Mike Pechter (1981)", "Keith Hohs=Keith Hohs (1981)", "Steve Sylvan=Steve Sylvan (1981)", "Tom Hester=Tom Hester (1981)"]]], "Seniors & coaches": [["Left to right (as printed)", ["George Kafkis=George Kafkis (1979)", "Hugh Sporer=Hugh Sporer (1979)", "John LaManna=John LaManna (1979)", "Victor Suarez=Victor Suarez (1979)", "Mark Pollack=Mark Pollack (1979)", "Steve Poznansky=@Steve Poznansky", "Al Poznansky=@Al Poznansky", "Fred Richardi=@Fred Richardi"]]], "Sophomore": [["Back row", ["Rich Portman=Rich Portman (1981)", "Dru Ulbert=Dru Ulbert (1981)", "Scott Isaacs=Scott Isaacs (1981)", "Evan Oliff=Evan Oliff (1981)", "Steve McManamon=Steve McManamon (1981)", "Paul Kahn=Paul Kahan (1981)", "Danny Regidor=Danny Regidor (1981)", "Coach Richardi=@Fred Richardi"]], ["Middle row", ["Joe Suhajda=Joe Suhajda (1981)", "Pete Rollick=Pete Rollick (1981)", "Pete Govis=Pete Govis (1981)", "Tim Cristpas=Tim Cristpas (1981)", "Larry Redlin=Larry Redlin (1981)", "Danny Weinberg=Danny Weinberg (1981)", "Tom Hester=Tom Hester (1981)", "Jim Ozawa=Jim Ozawa (1981)", "Al Pos=@Al Poznansky"]], ["Front row", ["Frank Mooradian=Frank Mooradian (1981)", "Mark Williams=Mark Williams (1981)", "Renato Nepomuceno=Renato Nepomuceno (1981)", "Keith Hass=Keith Hohs (1981)", "Mike Pecter=Mike Pechter (1981)", "Steve Sylvan=Steve Sylvan (1981)"]]], "Freshman": [["Front row", ["Arthur Ritis=Arthur Ritis (1982)", "Steve Potts=Steve Potts (1982)", "Rick Van Roeyen=Rick Van Roeyen (1982)", "Troy Heinkoff=Troy Heinkoff (1982)", "Mac Patel=Mac Patel (1982)", "Cris Mamaric=Cris Mamaric (1982)", "Mike Schwartz=Mike Schwartz (1982)"]], ["Middle row", ["Evan Oliff=Evan Oliff (1981)", "George Lee=George Lee (1982)", "Sinsuk Kang=Sinsuk Kang (1982)", "Aaron Tire=Aaron Tire (1982)", "Mike Wong=Mike Wong (1982)", "Brian Swerdlow=Brian Swerdlow (1982)", "Rick Kane=Rick Kane (1982)"]], ["Back row", ["Dave Carlson=Dave Carlson (1982)", "Tim Christopoulos=Tim Christopoulos (1982)", "Art Zygman=Art Zygmun (1982)", "Mike Isaacs=Mike Isaacs (1982)", "Brian Seinfeld=Brian Seinfeld (1982)", "Coach S. Poznansky=@Steve Poznansky"]]]},
};
const HONOR_INFO = {};
const AWARD_ORDER = [];
