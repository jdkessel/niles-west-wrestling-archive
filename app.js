/* Wrestling Archive (school name, Sheet link, photos and award text live in school.js)
 * Reads the published Google Sheet tabs (CSV) and builds the whole site in the browser.
 * Edit the Sheet → the site updates on next load. If Google can't be reached,
 * it falls back to the snapshot CSVs in ./data/.
 */
const SHEET = SCHOOL.sheet;
// the school's own name in standings / opponent columns ("Niles West", "Niles  West", "Niles West JV"...)
const US_PAT = SCHOOL.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/ +/g, '\\s*');
const US_RE = new RegExp(US_PAT, 'i'), US_START = new RegExp('^' + US_PAT + '\\b', 'i');
const TABS = {
  events:    { gid: SCHOOL.gids.events,          file: 'Events.csv' },
  matches:   { gid: SCHOOL.gids.matches,  file: 'IndividualMatches.csv' },
  stats:     { gid: SCHOOL.gids.stats,  file: 'Season_Stats.csv' },
  summaries: { gid: SCHOOL.gids.summaries,  file: 'Season_Summaries.csv' },
  accolades: { gid: SCHOOL.gids.accolades, file: 'Accolades.csv' },
  roster:    { gid: SCHOOL.gids.roster, file: 'Roster.csv' },
  memoriam:  { gid: SCHOOL.gids.memoriam,  file: 'In_Memoriam.csv' },
  links:     { gid: SCHOOL.gids.links,  file: 'Links.csv' },
  staff:     { gid: SCHOOL.gids.staff,  file: 'Assistant_Coaches.csv' },
  standings: { gid: SCHOOL.gids.standings,  file: 'Conference_Standings.csv' },
  placements:{ gid: SCHOOL.gids.placements,  file: 'Placements.csv' },
  teamscores:{ gid: SCHOOL.gids.teamscores,  file: 'Team_Scores.csv' },
  quickpins: { gid: SCHOOL.gids.quickpins, file: 'Quick_Pins.csv' },
  notes:     { gid: SCHOOL.gids.notes, file: 'People_Notes.csv', optional: true },   // People_Notes: sourced facts about a wrestler or coach ("About" on their page)
  photos:    { gid: SCHOOL.gids.photos, file: 'Photos.csv', optional: true },   // Photos: profile, coach and season-gallery photos (replaces the tables in school.js)
  captions:  { gid: SCHOOL.gids.captions, file: 'Team_Photo_Names.csv', optional: true },   // Team_Photo_Names: names under each team photo (was TEAM_CAPTIONS in school.js)
  awards:    { gid: SCHOOL.gids.awards, file: 'Award_Types.csv', optional: true },   // Award_Types: what each award means, its order, weekly honors (was HONOR_INFO / AWARD_ORDER / WEEKLY in school.js)
  tournNames: { gid: SCHOOL.gids.tournNames, file: 'Tournament_Names.csv', optional: true },   // Tournament_Names: other names a tournament went by, grouped under one (was TOURN_ALIAS in school.js)
};

/* ---------------- helpers ---------------- */
const $app = document.getElementById('app');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const num = x => { const v = parseFloat(String(x).replace(/,/g, '')); return isNaN(v) ? 0 : v; };
const nz = x => String(x ?? '').trim() === '' ? null : num(x);   // blank cell = unknown (null), not 0
const sumN = (arr, k) => { const v = arr.map(o => o[k]).filter(x => x != null); return v.length ? v.reduce((a, b) => a + b, 0) : null; };
const enc = s => encodeURIComponent(s);
const initials = n => n.split(/\s+/).filter(Boolean).map(p => p[0]).slice(0, 2).join('').toUpperCase();
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const PLAY = '<svg viewBox="0 0 24 24"><path d="M7 4v16l13-8z"/></svg>';
const CHEV = '<span class="chev">›</span>';
const SEARCH_ICON = '<svg viewBox="0 0 24 24" width="20" height="20"><circle cx="10.5" cy="10.5" r="6.5" fill="none" stroke="currentColor" stroke-width="2.2"/><path d="M15.5 15.5 21 21" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg>';

// Our own photo files keep their names when re-cropped, so add the build number (app.js?v=N) to their URLs:
// browsers then fetch the new crop after each release instead of showing a cached old one (John 2026-12-14)
const ASSET_V = ((document.currentScript && document.currentScript.src) || '').match(/[?&]v=(\d+)/)?.[1] || '';
const bustUrl = u => ASSET_V && u && /^(\.\.\/)?photos\//.test(u) && !/[?#]/.test(u) ? `${u}?v=${ASSET_V}` : u;
function bustPhotoTables() {
  for (const T of [typeof PROFILE_PHOTOS !== 'undefined' && PROFILE_PHOTOS, typeof COACH_PHOTOS !== 'undefined' && COACH_PHOTOS]) if (T)
    for (const v of Object.values(T)) if (Array.isArray(v)) { v[0] = bustUrl(v[0]); v[1] = bustUrl(v[1]); }
}
bustPhotoTables();
// Record Book honors list: just place and weight ("4th, HWT (Class AA); record 39-7 (IHSA bracket)" -> "4th, HWT"); the wrestler's page has the rest (John 2026-12-14)
const placeWt = s => (s || '').split(';')[0].replace(/\s*\(Class [^)]*\)/i, '').trim();
// School-neutral column names (John 2026-12-14). Older sheets and data snapshots used Niles West names; read them as the new ones.
const HEAD_ALIAS = { 'NW Wrestler': 'Wrestler', 'NW_Score': 'Our_Score', 'NW_Place': 'Our_Place' };
function parseCSV(t) {
  const rows = []; let row = [], f = '', q = false;
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if (q) { if (c === '"') { if (t[i + 1] === '"') { f += '"'; i++; } else q = false; } else f += c; }
    else if (c === '"') q = true;
    else if (c === ',') { row.push(f); f = ''; }
    else if (c === '\n') { row.push(f); rows.push(row); row = []; f = ''; }
    else if (c !== '\r') f += c;
  }
  if (f || row.length) { row.push(f); rows.push(row); }
  const head = (rows.shift() || []).map(s => s.trim()).map(s => HEAD_ALIAS[s] || s);
  return rows.filter(r => r.some(x => x.trim()))
    .map(r => Object.fromEntries(head.map((k, i) => [k, (r[i] || '').trim()])));
}

async function fetchText(url, ms = 9000) {
  const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), ms);
  try { const r = await fetch(url, { signal: ctl.signal }); if (!r.ok) throw new Error(r.status); return await r.text(); }
  finally { clearTimeout(t); }
}
async function loadTab({ gid, file, optional }) {
  // no Sheet yet (a new school's site): read the CSVs in data/
  try { if (!SHEET || gid == null) throw 0; return { text: await fetchText(`${SHEET}?gid=${gid}&single=true&output=csv`), live: true }; }
  catch {
    try { return { text: await fetchText(`data/${file}`), live: !!optional }; }
    catch (e) { if (optional) return { text: '', live: true }; throw e; }   // a newer tab a school doesn't have yet is simply empty
  }
}

function normSeason(s) {               // "1961-1962" / "1961 - 62" → "1961-62"
  const m = String(s || '').match(/^(\d{4})\s*[-–]\s*(\d{2,4})$/);
  return m ? `${m[1]}-${m[2].slice(-2)}` : String(s || '').trim();
}
function parseName(key) {              // "Ryan Gonzalez (1992)" → {name, cls}
  const m = key.match(/^(.*?)\s*\((\d{4})?\)\s*$/);
  return m ? { name: m[1].trim(), cls: m[2] || '' } : { name: key.trim(), cls: '' };
}
function parseDate(s) {
  if (!s) return null;
  let m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/); if (m) return new Date(+m[1], m[2] - 1, +m[3]);
  m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/); if (m) return new Date(+m[3], m[1] - 1, +m[2]);
  return null;
}
const fmtDate = d => d ? `${MONTHS[d.getMonth()]} ${d.getDate()}, ${d.getFullYear()}` : '';
const fmtTime = t => { t = Math.floor(t); const h = Math.floor(t / 3600), m = Math.floor(t % 3600 / 60), s = t % 60; return (h ? h + ':' + String(m).padStart(2, '0') : m) + ':' + String(s).padStart(2, '0'); };
function yt(url) {
  if (!url) return null;
  const id = (url.match(/[?&]v=([\w-]{11})/) || url.match(/youtu\.be\/([\w-]{11})/) || [])[1];
  const t = num((url.match(/[?&]t=(\d+)/) || [])[1]);
  return id ? { id, t, url } : { id: null, t: 0, url };
}
const watchBtn = (url, label = 'Watch') => url ? `<a class="watch" href="${esc(url)}" target="_blank" rel="noopener">${PLAY}${label}</a>` : '';
const badge = o => o ? `<span class="badge ${'WLT'.includes(o) ? o : 'n'}">${esc(o)}</span>` : '';

/* ---------------- contact ---------------- */
// The address is stitched together at click time so it never appears whole in the page source (cuts down on spam bots).
const FB_GROUP = SCHOOL.fbGroup;
const MAIL_PARTS = SCHOOL.mail;   // forwards to the archive Gmail (Porkbun email forwarding)
const mailAddr = () => `${MAIL_PARTS[0]}@${MAIL_PARTS[1]}.${MAIL_PARTS[2]}`;
// for the archive's "name them?" emails: the event page link, and the video link with its start time spelled out (1:22:17)
const hms = s => { s = Math.max(0, Math.floor(s || 0)); const h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60, x = s % 60; return h + ':' + String(m).padStart(2, '0') + ':' + String(x).padStart(2, '0'); };
const mailCtx = m => [m.event ? `Event page: ${SCHOOL.url}#/e/${encodeURIComponent(m.event.id)}` : '', m.video?.url ? `Video: ${m.video.url}${m.video.t ? ` (starts at ${hms(m.video.t)})` : ''}` : ''].filter(Boolean).join('\n') + '\n';
const mailLink = (text, subject = '', body = '') =>
  `<a href="#" class="mail" data-subject="${esc(subject)}" data-body="${esc(body)}">${text}</a>`;
document.addEventListener('click', ev => {
  const a = ev.target.closest('a.mail'); if (!a) return;
  ev.preventDefault();
  // a second school's site shares the archive inbox: its subjects start with a tag, e.g. "[Niles East] Match 12: opponent"
  const subj = a.dataset.subject && (SCHOOL.mailTag ? `[${SCHOOL.mailTag}] ` : '') + a.dataset.subject;
  const q = [subj && 'subject=' + encodeURIComponent(subj), a.dataset.body && 'body=' + encodeURIComponent(a.dataset.body)].filter(Boolean).join('&');
  location.href = `mailto:${mailAddr()}${q ? '?' + q : ''}`;
});
const fbLink = (text = 'Facebook group') => `<a href="${FB_GROUP}" target="_blank" rel="noopener">${text}</a>`;
const contactFoot = () => `<div class="footer contact">Questions, corrections, photos or old results? ${mailLink('Email the archive', SCHOOL.title)}${FB_GROUP ? ` · Join the ${fbLink(`${SCHOOL.name} wrestling Facebook group`)}` : ''}${DB.memoriam?.length ? ' · <a href="#/memoriam">In memoriam</a>' : ''}${SCHOOL.partner ? ` · <a href="${esc(SCHOOL.partner.url)}">${esc(SCHOOL.partner.name)} archive →</a>` : ''}</div>`;

// outside pages open in a new tab (↗); links inside the archive (e.g. "east/#/wid/E0052", the Niles East page of a Niles West coach) stay in this tab (→)
// a button to the partner school's archive wears that school's colors (Niles East blue/gold on West pages, Niles West red on East pages)
const partnerStyle = () => SCHOOL.partner?.color ? ` style="background:${SCHOOL.partner.color};color:#fff;border-color:${SCHOOL.partner.edge || SCHOOL.partner.color}"` : '';
const isPartnerUrl = url => SCHOOL.partner && String(url).startsWith(SCHOOL.partner.url + '#/');
const linkBtns = links => links?.length ? `<div class="plinks">${links.map(l => /^https?:/i.test(l.url) ? `<a class="chip" href="${esc(l.url)}" target="_blank" rel="noopener">${esc(l.label)} ↗</a>` : `<a class="chip" href="${esc(l.url)}"${isPartnerUrl(l.url) ? partnerStyle() : ''}>${esc(l.label)} →</a>`).join('')}</div>` : '';
const confShort = n => (n || '').replace(/^Central Suburban League\s*-\s*(\w+) Division$/i, 'CSL $1');
const medal = p => p === 1 ? '🥇' : p === 2 ? '🥈' : p === 3 ? '🥉' : '';
const placeTxt = (p, txt) => p ? `${medal(p)} ${ordinal(p)}`.trim() : txt && isNaN(parseFloat(txt)) ? txt : 'Placed';
// IHSA's archive of state brackets: one PDF per year (single class through 1973, then AA, then 3A from 2009)
const ihsaPdf = e => {
  if (!e?.season || !/state/i.test(`${e.id} ${e.name}`) || /sectional|regional/i.test(`${e.id} ${e.name}`)) return '';
  const y = num(e.season.id) + 1;
  return `https://www.ihsa.org/archive/wr/PDF-Brackets/${encodeURIComponent(`State Wrestling ${y}${y <= 1973 ? '' : y <= 2008 ? '-AA' : '-3A'}`)}.pdf`;
};
// links to where an event's results can be checked (FloWrestling, TrackWrestling, IWCOA, IHSA), from the Events
// Source Note URLs and the Flo event ids in its bouts' source text (John 2026-12-18: link each event to Flo)
const srcLinks = e => {
  const out = new Map();
  for (const u of (e.src || '').match(/https?:\/\/[^\s;,)"]+/g) || []) {
    const f = u.match(/flowrestling\.org\/(?:nextgen\/)?events\/(\w+)/);
    if (f) out.set('flo:' + f[1], ['FloWrestling', `https://www.flowrestling.org/events/${f[1]}`]);
    else if (/trackwrestling\.com/i.test(u)) out.set(u, ['TrackWrestling', u]);
    else if (/iwcoa\./i.test(u)) out.set(u, ['IWCOA', u]);
    else if (/ihsa\.org/i.test(u)) out.set(u, ['IHSA', u]);
  }
  for (const f of e.floIds || []) if (!out.has('flo:' + f)) out.set('flo:' + f, ['FloWrestling', `https://www.flowrestling.org/events/${f}`]);
  const n = {}; [...out.values()].forEach(([l]) => n[l] = (n[l] || 0) + 1);
  const k = {};
  return [...out.values()].map(([l, u]) => `<a class="chip" href="${esc(u)}" target="_blank" rel="noopener" title="${esc(u)}">View on ${esc(l)}${n[l] > 1 ? ' ' + (k[l] = (k[l] || 0) + 1) : ''} ↗</a>`).join('');
};
const memTag = mem => mem ? ' <span class="mem-tag">In memoriam</span>' : '';
// 🏅 tag for anyone whose Links tab entries include a Hall of Fame (e.g. National Wrestling Hall of Fame)
const aboutBlock = notes => notes?.length ? `<div class="note about"><div class="small muted" style="font-weight:600;margin-bottom:4px">About</div>${notes.map(n => `<p style="margin:0 0 6px">${esc(n)}</p>`).join('')}</div>` : '';   // People_Notes rows
const hofTag = who => who?.links?.some(l => /hall of fame/i.test(l.label)) ? ' <span class="mem-tag hof-tag">🏅 Hall of Fame</span>' : '';
const memLine = mem => !mem ? '' : `<div class="memoriam"><b>In memoriam</b>${mem.died ? ` · ${esc(mem.died)}` : ''}${mem.tribute ? `<div>${esc(mem.tribute)}</div>` : ''}${mem.link ? ` · <a href="${esc(mem.link)}" target="_blank" rel="noopener">Obituary</a>` : ''}</div>`;

/* ---------------- data model ---------------- */
const DB = { wrestlers: new Map(), events: new Map(), seasons: new Map(), matches: [], live: false };

function W(key) {
  key = (key || '').trim(); if (!key) return null;
  let w = DB.wrestlers.get(key);
  if (!w) { const p = parseName(key); w = { key, name: p.name, cls: p.cls, note: '', matches: [], stats: [], accolades: [] }; DB.wrestlers.set(key, w); }
  return w;
}
function S(id) {
  id = normSeason(id); if (!id) return null;
  let s = DB.seasons.get(id);
  if (!s) { s = { id, start: num(id), events: [], stats: [], accolades: [] }; DB.seasons.set(id, s); }
  return s;
}

/* Name matching: the Roster tab's "Search Name" is the master list.
 * Other tabs sometimes spell names differently ("Barry, Albach, 1986", "Robert Mueller ()").
 * canon() maps those onto the Roster entry when it safely can, and logs every mismatch
 * so it shows up on the #/check page for fixing in the Sheet. */
const ROSTER = new Set(), BY_NAME = new Map();
DB.issues = [];
function canon(raw, tab, quiet) {
  raw = (raw || '').trim(); if (!raw) return '';
  if (ROSTER.has(raw)) return raw;
  let name, cls;
  const m = raw.match(/^([^,()]+),\s*([^,()]+),\s*(\d{4})?\s*$/);       // "First, Last, Year"
  if (m) { name = `${m[1].trim()} ${m[2].trim()}`; cls = m[3] || ''; }
  else ({ name, cls } = parseName(raw));
  let key = `${name} (${cls})`;
  if (!ROSTER.has(key)) {
    const same = BY_NAME.get(name.toLowerCase()) || [];                    // same name, year missing on one side
    if (same.length === 1 && (!cls || !parseName(same[0]).cls)) key = same[0];
  }
  if (!quiet) DB.issues.push({ tab, raw, key, fixed: ROSTER.has(key) });
  return key;
}

/* ---------------- permanent wrestler IDs ----------------
 * Roster → Wrestler_ID is the link between tabs. applyIds() runs once, right after the tabs load: every row that has an ID gets
 * the wrestler's current Roster name and class year written into its name field, so a name fixed on the Roster alone is fixed everywhere.
 * Rows with no ID still match by name. Nothing is written back to the Sheet.
 * data/former_names.csv lists the names each ID has had, so photos, captions and old links still find a renamed wrestler.
 * It only ever grows: when code here uses a new "Name (Year)", add that name to the file. */
const ID_KEY = new Map(), FORMER = new Map();          // ID → current "Name (Year)"; earlier "Name (Year)" → ID
// Placeholder for an unidentified wrestler of ours (IndividualMatches): "Unknown Wrestler ()"; older rows say "NW Wrestler ()" or "NE Wrestler ()"
const UNKNOWN_RE = /^(Unknown|NW|NE) Wrestler\s*(\(\))?$/i;
const ID_FIELDS = { matches: 'Wrestler', stats: 'Wrestler', accolades: 'Wrestler', placements: 'Wrestler', quickpins: 'Wrestler', staff: 'Wrestler', memoriam: 'Name', links: 'Name', notes: 'Name' };
const formerKey = k => ID_KEY.get(FORMER.get(k)) || k;  // the current key of whoever had this name
function applyIds(t, former) {
  for (const r of former || []) if (r['Name'] && !FORMER.has(r['Name'])) FORMER.set(r['Name'], r['Wrestler_ID']);
  const live = new Map(), rosterKey = r => `${r['Wrestler Name']} (${r['ClassOf'] || ''})`;   // live: current key → ID
  // two Roster rows with the same ID are one person: use the row the ID was first given to, and keep the other name as an earlier name
  const main = new Map();
  for (const r of t.roster) { const id = r['Wrestler_ID'], was = FORMER.get(rosterKey(r)), own = !was || was === id; if (id && (!main.has(id) || (own && !main.get(id).own))) main.set(id, { r, own }); }
  t.roster = t.roster.filter(r => {
    if (!(r['Wrestler Name'] || '').trim()) return false;   // a cleared row (retired ID, e.g. a coach who was never a wrestler) is no one
    const id = r['Wrestler_ID']; if (!id) return true;
    const key = rosterKey(r);
    if (main.get(id).r !== r) { FORMER.set(key, id); return false; }
    if (live.has(key)) DB.issues.push({ tab: 'Roster', raw: `${key}: ${live.get(key)} and ${id} have the same name and class year`, key, fixed: false });
    else live.set(key, id);
    ID_KEY.set(id, key); r['Search Name'] = key; return true;
  });
  if (!ID_KEY.size) return t;                           // offline copy without IDs: everything goes by name
  for (const [tab, f] of Object.entries(ID_FIELDS)) for (const r of t[tab] || []) {
    const id = r['Wrestler_ID'], raw = r[f]; if (!raw) continue;
    if (id && ID_KEY.has(id)) {
      const key = ID_KEY.get(id);
      // the name typed beside the ID should be this wrestler's name, now or earlier; anything else may be the wrong ID
      if (raw !== key && FORMER.get(raw) !== id) DB.issues.push({ tab: TABS[tab].file.replace('.csv', ''), raw: `${raw} has ID ${id}`, key, fixed: true });
      r[f] = key;
    } else {
      if (id) DB.issues.push({ tab: TABS[tab].file.replace('.csv', ''), raw: `${raw}: ID ${id} is not on the Roster`, key: raw, fixed: false });
      if (!live.has(raw) && FORMER.has(raw)) r[f] = formerKey(raw);
    }
  }
  // profile photos are listed in this file by name: follow anyone whose name has changed since
  const moved = [...FORMER].filter(([k, id]) => ID_KEY.has(id) && ID_KEY.get(id) !== k && PROFILE_PHOTOS[k]).map(([k, id]) => [k, ID_KEY.get(id), PROFILE_PHOTOS[k]]);
  for (const [k] of moved) delete PROFILE_PHOTOS[k];
  for (const [, key, p] of moved) PROFILE_PHOTOS[key] ||= p;
  return t;
}
/* Photos tab (2026-12-20): one row per photo, profile photos by Wrestler_ID. When the tab has rows it replaces the
 * photo tables in school.js, which stay only as a fallback for a school whose Sheet has no Photos tab yet.
 * Profile: Order 1 (or blank) is the photo shown; Order 2+ are extra photos kept for the record.
 * Gallery: a season's photos in Order; the season's other settings (source, team photo credit) still come from school.js. */
function applyPhotos(rows) {
  rows = (rows || []).filter(r => r['Type'] && r['Photo']);
  if (!rows.length) return;
  const profile = {}, coach = {}, gallery = {}, shown = r => !r['Order'] || +r['Order'] === 1;
  for (const r of rows) {
    const p = [bustUrl(r['Photo']), bustUrl(r['From Photo'] || ''), r['Credit'] || ''];
    if (r['Type'] === 'Profile' && shown(r)) {
      const key = ID_KEY.get(r['Wrestler_ID']) || (r['Wrestler_ID'] ? '' : r['Name']);
      if (key) profile[key] ||= p;
      else DB.issues.push({ tab: 'Photos', raw: `${r['Name']}: ID ${r['Wrestler_ID']} is not on the Roster`, key: r['Name'], fixed: false });
    } else if (r['Type'] === 'Coach' && r['Name']) { if (shown(r)) coach[r['Name']] ||= p; }
    else if (r['Type'] === 'Gallery' && r['Season']) (gallery[normSeason(r['Season'])] ||= []).push(r);
  }
  for (const T of [PROFILE_PHOTOS, COACH_PHOTOS]) for (const k of Object.keys(T)) delete T[k];
  Object.assign(PROFILE_PHOTOS, profile); Object.assign(COACH_PHOTOS, coach);
  for (const g of Object.values(SEASON_PHOTOS)) g.items = [];
  for (const [id, list] of Object.entries(gallery)) {
    const g = SEASON_PHOTOS[id] ||= { source: '', team: '', items: [] };
    g.items = list.sort((a, b) => num(a['Order']) - num(b['Order'])).map(r => r['Credit'] ? [r['Photo'], r['Caption'] || '', r['Credit']] : [r['Photo'], r['Caption'] || '']);
  }
}
/* Team_Photo_Names tab (2026-12-20): one row per name under a team photo (Season, Team, Row, Seq, Printed Name, Wrestler_ID, Coach).
 * Fills TEAM_CAPTIONS (empty in school.js since 2026-12-20). Each name becomes the same "Printed=Key" / "Printed=@Coach" /
 * "Printed" form capLink() already reads; a name with no ID and no coach is matched by initial + surname as before. */
function applyCaptions(rows) {
  rows = (rows || []).filter(r => r['Season'] && r['Team'] && r['Printed Name']);
  if (!rows.length) return;
  const caps = {};
  for (const r of rows.map((r, i) => ({ r, i })).sort((a, b) => num(a.r['Seq']) - num(b.r['Seq']) || a.i - b.i).map(x => x.r)) {
    const team = ((caps[normSeason(r['Season'])] ||= {})[r['Team']] ||= []);
    let name = r['Printed Name'];
    if (r['Coach']) name += '=@' + r['Coach'];
    else if (r['Wrestler_ID']) {
      if (ID_KEY.has(r['Wrestler_ID'])) name += '=' + ID_KEY.get(r['Wrestler_ID']);
      else DB.issues.push({ tab: 'Team_Photo_Names', raw: `${r['Printed Name']} (${r['Season']} ${r['Team']}): ID ${r['Wrestler_ID']} is not on the Roster`, key: r['Printed Name'], fixed: false });
    }
    const last = team[team.length - 1];
    if (last && last[0] === r['Row']) last[1].push(name); else team.push([r['Row'], [name]]);
  }
  for (const k of Object.keys(TEAM_CAPTIONS)) delete TEAM_CAPTIONS[k];
  Object.assign(TEAM_CAPTIONS, caps);
}
/* Award_Types tab (2026-12-20): one row per award (Award as in Accolades, Name, Order, Short, Text, Coach, Source, Weekly).
 * When the tab has rows it replaces HONOR_INFO, AWARD_ORDER and WEEKLY from school.js. Text paragraphs are separated by a blank line. */
/* Tournament_Names tab (2026-12-20): Name (as in Events EventName) -> Group As (the name its years are listed under). Fills TOURN_ALIAS. */
function applyTournNames(rows) {
  rows = (rows || []).filter(r => r['Name'] && r['Group As']);
  if (!rows.length) return;
  for (const k of Object.keys(TOURN_ALIAS)) delete TOURN_ALIAS[k];
  for (const r of rows) TOURN_ALIAS[r['Name'].trim()] = r['Group As'].trim();
}
let WEEKLY_SET = null;
const isWeekly = t => WEEKLY_SET ? WEEKLY_SET.has(awardKey(t)) : WEEKLY.test(t);
function applyAwards(rows) {
  rows = (rows || []).filter(r => r['Award']);
  if (!rows.length) return;
  const info = {};
  for (const r of rows) {
    const text = String(r['Text'] || '').split(/\r?\n\s*\r?\n/).map(p => p.trim()).filter(Boolean);
    if (!r['Name'] && !r['Short'] && !text.length && !r['Source'] && !r['Coach']) continue;
    const i = {}; if (r['Name']) i.name = r['Name']; if (r['Short']) i.short = r['Short']; if (text.length) i.text = text;
    if (r['Source']) i.source = r['Source']; if (r['Coach']) i.coach = r['Coach'];
    info[awardKey(r['Award'])] = i;
  }
  for (const k of Object.keys(HONOR_INFO)) delete HONOR_INFO[k];
  Object.assign(HONOR_INFO, info);
  AWARD_ORDER.length = 0;
  AWARD_ORDER.push(...rows.filter(r => r['Order'] !== '' && r['Order'] != null && !isNaN(+r['Order'])).sort((a, b) => +a['Order'] - +b['Order']).map(r => awardKey(r['Award'])));
  WEEKLY_SET = new Set(rows.filter(r => /^y/i.test(r['Weekly'] || '')).map(r => awardKey(r['Award'])));
}
// a wrestler from a page address or caption: current name, an earlier name, or the ID itself
const findWrestler = k => DB.wrestlers.get(k) || DB.wrestlers.get(ID_KEY.get(k) || formerKey(k)) || null;

function build(t) {
  for (const r of t.roster) {
    const key = r['Search Name'] || `${r['Wrestler Name']} (${r['ClassOf'] || ''})`;
    ROSTER.add(key);
    const n = parseName(key).name.toLowerCase(); BY_NAME.set(n, [...(BY_NAME.get(n) || []), key]);
    const w = W(key); if (w) { w.note = r['Career Note']; w.gender = r['BoysOrGirls']; if (r['ClassOf']) w.cls = r['ClassOf']; }
  }
  for (const r of t.summaries) {
    const s = S(r['Season']); if (!s) continue;
    // Level column (2026-12-14): blank or "Varsity" = the season's main row; JV / Sophomore / Freshman rows only add that
    // level's season record (shown on the season page), never the head coach, varsity record or recap
    const lvl = (r['Level'] || '').trim();
    if (lvl && !/^varsity$/i.test(lvl)) { if (r['Dual Record']) (s.lowRecs ||= []).push({ level: lvl, rec: r['Dual Record'] }); continue; }
    Object.assign(s, { coach: r['Head Coach'], assistants: r['Assistant Coaches'], dual: r['Dual Record'], conf: r['Conference Finish'],
      photo: r['Team Photo URL'], recap: r['Season Recap'], recapSrc: r['Recap Source'] || '', team: r['Team Name'] });
    // Photo Credit (2026-12-20): the season's credit for its gallery and team photos; Team Photo Credits: exceptions per team photo,
    // "Freshman: Sergio Alzate (color print); Varsity & JV: ..." (was SEASON_PHOTOS source / team / teamBy in school.js)
    const g = SEASON_PHOTOS[s.id] ||= { source: '', team: '', items: [] };
    if (r['Photo Credit']) g.source = g.team = r['Photo Credit'].trim();
    if (r['Team Photo Credits']) g.teamBy = Object.fromEntries(r['Team Photo Credits'].split(/\s*;\s*/).map(x => x.match(/^([^:]+):\s*(.+)$/)).filter(Boolean).map(m => [m[1].trim(), m[2].trim()]));
  }
  for (const r of t.events) {
    const s = S(r['Season']);
    const e = { id: r['Event ID'], date: parseDate(r['Date']), season: s, gender: r['BoysOrGirls'], level: r['Level'] || 'Varsity', type: r['Type'],
      name: r['EventName'], opp: r['Opponent'], host: r['HostSite'], result: r['Result'], nw: r['Our_Score'], os: r['Opp_Score'],
      place: r['Our_Place'], teams: r['Total Teams'], video: r['Full Video URL'], conf: r['Conference'] === 'TRUE', startW: (r['Start_Weight'] || '').trim(), matches: [], src: r['Source Note'] || '', note: (r['Event Note'] || '').trim(), ded: parseDed(r['Team_Deduction']), floIds: new Set() };
    DB.events.set(e.id, e); if (s) s.events.push(e);
  }
  for (const r of t.matches) {
    const e = DB.events.get(r['Event_ID']);
    // Clips (MatchType Misc / Awards) like "Introduction" stay on the event page and the Extras page,
    // but don't get a wrestler page and aren't flagged on the Data check
    const isClip = r['MatchType'] && !/^(match|exhibition)$/i.test(r['MatchType']);
    // "Unknown Wrestler ()" = one of our wrestlers nobody has identified yet (school-neutral, John 2026-12-14; the older
    // "NW Wrestler ()" / "NE Wrestler ()" placeholders still work); any guess lives in the ID Guess column
    const unknown = UNKNOWN_RE.test((r['Wrestler'] || '').trim());
    const key = canon(r['Wrestler'], 'IndividualMatches', isClip || unknown);
    const w = unknown ? null : ROSTER.has(key) || !isClip ? W(key) : null;
    const m = { id: num(r['Match_ID']), event: e, w, label: r['Wrestler'], weight: r['Weight'], opp: r['Opp_Wrestler'], oppSchool: r['Opp_School'] || e?.opp || '',
      outcome: r['Outcome'], rtype: r['ResultType'], time: r['Time'], score: r['Score'], oscore: r['OpponentScore'],
      video: yt(r['YouTubeLink']), mtype: r['MatchType'], round: r['BracketRound'], unknown, guess: (r['ID Guess'] || '').trim() };
    if (unknown) m.label = 'Unidentified wrestler';
    // a forfeit loss on the placeholder: nobody wrestled for Niles West, so there's no one to identify
    m.openFF = unknown && /^for/i.test(m.rtype || '') && m.outcome === 'L';
    if (m.openFF) m.label = `${SCHOOL.name} forfeit`;
    // "Prev Dec" (previous decision): a bracket spot settled by an earlier result; no bout was wrestled and it isn't counted in records
    // Flo event id named in the bout's source text ("FloWrestling 27xT3GIg9fzhIUm0 ..."): linked from the event page
    const fid = ((r['Raw Description Line'] || '').match(/FloWrestling\s+(\d{7,9}|[0-9A-Za-z]{16})\b/) || [])[1];
    if (fid && e) e.floIds.add(fid);
    m.prevDec = /prev/i.test(m.rtype || '');
    if (m.prevDec) m.pdTo = ((r['Raw Description Line'] || '').match(/:\s*(.+?) over /) || [])[1] || '';
    // MatchType "Exhibition": a real bout shown with the meet, but not counted in records, team scores or stats (John, 2026-12-13)
    m.exh = /^exhib/i.test(m.mtype || '');
    m.noCount = m.prevDec || m.exh;
    DB.matches.push(m); if (e) e.matches.push(m); if (w) { if (isClip) (w.clips ||= []).push(m); else w.matches.push(m); }
  }
  for (const r of t.stats) {
    const w = W(canon(r['Wrestler'], 'Season_Stats')); const s = S(r['Season']); if (!w) continue;
    const st = { w, season: s, weight: r['Weight'], level: r['Level'], grade: r['Grade'], won: nz(r['Won']), lost: nz(r['Lost']), tied: nz(r['Tied']),
      tp: nz(r['Team Points']), falls: nz(r['Falls']), ftd: nz(r['First Takedown']), td: nz(r['Takedowns']), esc: nz(r['Escapes']), rev: nz(r['Reverses']),
      nf2: nz(r['2-point Near Falls']), nf3: nz(r['3-point Near Falls']), pts: nz(r['Total Points']) };
    // a JV / freshman record typed in the Sheet (Level filled, W/L filled) is kept apart, so it never counts as varsity
    if (subLvl(st.level) && !blankStat(st)) { (w.lowStats ||= []).push(st.typed = { ...st });
      for (const k of ['won', 'lost', 'tied', 'tp', 'falls', 'ftd', 'td', 'esc', 'rev', 'nf2', 'nf3', 'pts']) st[k] = null; }
    w.stats.push(st); if (s) s.stats.push(st);
  }
  // two rows for one season (a photo-caption row plus a record row): drop the rows with no weight and no numbers
  const bare = st => !st.typed && !(st.weight || '').trim() && ['won', 'lost', 'tied', 'tp', 'falls', 'ftd', 'td', 'esc', 'rev', 'nf2', 'nf3', 'pts'].every(k => st[k] == null);
  for (const w of DB.wrestlers.values()) for (const s of new Set(w.stats.map(x => x.season))) {
    const rows = w.stats.filter(x => x.season === s), empty = rows.filter(bare); if (!s || rows.length < 2 || !empty.length) continue;
    const drop = new Set(empty.length === rows.length ? empty.filter(x => x !== (empty.find(y => y.level) || empty[0])) : empty);
    w.stats = w.stats.filter(x => !drop.has(x)); s.stats = s.stats.filter(x => !drop.has(x));
  }
  for (const r of t.accolades) {
    const w = W(canon(r['Wrestler'], 'Accolades')); const s = S(r['Season']); if (!w) continue;
    const a = { w, season: s, type: r['Accolade Type'], notes: r['Notes'] };
    w.accolades.push(a); if (s) s.accolades.push(a);
  }
  const byDate = (a, b) => (a.date || 0) - (b.date || 0);
  for (const s of DB.seasons.values()) s.events.sort(byDate);
  // a bout with no round listed is treated as an early round, so it lands before semis/finals of the same tournament
  const rr = roundRank;   // shared with the event page's video order
  // bracket bouts: keep each wrestler's run together, in bracket order (so a Prev Dec added later still lands in the right spot)
  // duals: video order when every bout is timed in one video, otherwise weight order (HWT last), then Match_ID.
  // If only some bouts are in the video (e.g. a forfeit added from a newspaper), the video sets the order and each
  // untimed bout slots in by weight, following the rotation the video starts with (a dual starting at 171 stays 171-first).
  const wnum = m => { const n = parseFloat(m.weight); return isNaN(n) ? (/h/i.test(m.weight || '') ? 999 : 1e4) : n; };
  for (const e of DB.events.values()) {
    if (e.type === 'Dual') {
      // Events Start_Weight (the first weight wrestled) wins over everything: bouts go in rotation from it
      const sw = wnum({ weight: e.startW });
      if (e.startW && sw < 1e4) {
        const rot = m => { const n = wnum(m); return n >= 1e4 ? 1e5 : (n - sw + 2000) % 2000; };
        const vt = m => m.video?.t ?? 1e9;
        e.matches.sort((a, b) => rot(a) - rot(b) || vt(a) - vt(b) || a.id - b.id);
        continue;
      }
      const v = e.matches[0]?.video?.id, timed = v && e.matches.every(m => m.video?.id === v);
      const inV = e.matches.filter(m => m.video?.id && m.video.t != null);
      const vid = !timed && inV.length >= 2 && inV.every(m => m.video.id === inV[0].video.id) && !inV.some(m => wnum(m) >= 1e4);
      if (vid) {
        const tl = [...inV].sort((a, b) => a.video.t - b.video.t || a.id - b.id), s = wnum(tl[0]);
        const rot = m => (wnum(m) - s + 2000) % 2000;
        const ok = tl.every((m, i) => !i || rot(m) > rot(tl[i - 1])); // video follows one weight rotation
        // only when every untimed bout falls between two filmed ones; before the first or after the last filmed bout
        // the starting weight is unknown, so those duals keep plain weight order
        const k = new Map(tl.map((m, i) => [m, i]));
        let inside = ok;
        for (const m of e.matches) if (inside && !k.has(m)) {
          let j = -1; tl.forEach((t, i) => { if (rot(t) < rot(m)) j = i; });
          if (wnum(m) >= 1e4 || j < 0 || j === tl.length - 1) inside = false;
          else k.set(m, j + 0.5 + rot(m) / 1e4);
        }
        if (inside) {
          e.matches.sort((a, b) => k.get(a) - k.get(b) || a.id - b.id);
          continue;
        }
      }
      e.matches.sort((a, b) => (timed ? a.video.t - b.video.t : wnum(a) - wnum(b)) || a.id - b.id);
      continue;
    }
    const key = m => m.unknown ? 'u' + m.id : m.label; // each unidentified bout stands alone
    const first = new Map(); for (const m of [...e.matches].sort((a, b) => a.id - b.id)) { const k = key(m); if (!first.has(k)) first.set(k, m.id); }
    e.matches.sort((a, b) => (a.round || b.round) && a.label === b.label ? rr(a) - rr(b) || a.id - b.id : (first.get(key(a)) - first.get(key(b))) || a.id - b.id);
  }
  for (const w of DB.wrestlers.values()) {
    w.matches.sort((a, b) => (a.event?.date || 0) - (b.event?.date || 0) || (a.event === b.event && (a.round || b.round) ? rr(a) - rr(b) : 0) || a.id - b.id);
    w.stats.sort((a, b) => (a.season?.start || 0) - (b.season?.start || 0));
    w.accolades.sort((a, b) => (a.season?.start || 0) - (b.season?.start || 0));
    w.won = sumN(w.stats, 'won'); w.lost = sumN(w.stats, 'lost'); w.tied = sumN(w.stats, 'tied');
    w.recIncomplete = w.stats.some(s => s.won == null || s.lost == null);
    w.videos = w.matches.filter(m => m.video?.url).length;
    w.bouts = w.matches.filter(m => (!m.mtype || m.mtype === 'Match') && !m.prevDec).length;
  }
  DB.seasonList = [...DB.seasons.values()].sort((a, b) => a.start - b.start);

  // Opponents: all-time head-to-head, built from Events (Type = Dual). Record counts Varsity duals with a result.
  DB.opps = new Map();
  for (const e of DB.events.values()) {
    if (e.type !== 'Dual' || !e.opp || e.opp === 'Unknown') continue;
    if (!DB.opps.has(e.opp)) DB.opps.set(e.opp, { name: e.opp, events: [], bouts: [] });
    DB.opps.get(e.opp).events.push(e);
  }
  for (const m of DB.matches) { const o = DB.opps.get(m.oppSchool); if (o && (m.w || m.unknown) && (!m.mtype || m.mtype === 'Match') && !m.prevDec) o.bouts.push(m); }
  for (const o of DB.opps.values()) {
    o.events.sort(byDate);
    const v = o.events.filter(e => e.level === 'Varsity' && /^[WLT]$/.test(e.result));
    o.won = v.filter(e => e.result === 'W').length; o.lost = v.filter(e => e.result === 'L').length; o.tied = v.filter(e => e.result === 'T').length;
    o.meets = v.length; o.pct = v.length ? o.won / v.length : null;
    o.first = o.events[0]?.season?.id || ''; o.last = o.events.at(-1)?.season?.id || '';
    let st = 0; const lastR = v.at(-1)?.result; for (let i = v.length - 1; i >= 0 && v[i].result === lastR; i--) st++;
    o.streak = lastR ? `${lastR}${st}` : '';
    o.bouts.sort((a, b) => (b.event?.date || 0) - (a.event?.date || 0));
  }
  DB.oppList = [...DB.opps.values()].sort((a, b) => a.name.localeCompare(b.name));

  // Tournaments: group Type = Tournament events by (cleaned-up) EventName, then by season
  DB.tourns = new Map();
  for (const e of DB.events.values()) {
    if (e.type !== 'Tournament' || !e.name) continue;
    const key = tournKey(e.name);
    if (!DB.tourns.has(key)) DB.tourns.set(key, { name: key, events: [], years: new Map() });
    const t = DB.tourns.get(key); t.events.push(e); e.tourn = key;
    const sid = e.season?.id || '?'; if (!t.years.has(sid)) t.years.set(sid, []); t.years.get(sid).push(e);
  }
  for (const t of DB.tourns.values()) {
    t.events.sort(byDate);
    t.places = t.events.map(e => parseInt(e.place)).filter(n => n > 0);
    t.best = t.places.length ? Math.min(...t.places) : null;
    t.wins = t.places.filter(n => n === 1).length;
    const ss = [...t.years.keys()].filter(k => k !== '?').sort(); t.first = ss[0] || ''; t.last = ss.at(-1) || '';
    t.ihsa = /^IHSA/i.test(t.name);
  }
  DB.tournList = [...DB.tourns.values()];

  // Coaches: built from Season_Summaries (Head Coach + comma-separated Assistant Coaches)
  DB.coaches = new Map();
  const C = name => { name = name.trim(); if (!name) return null; if (!DB.coaches.has(name)) DB.coaches.set(name, { name, head: [], asst: [] }); return DB.coaches.get(name); };
  for (const s of DB.seasonList) {
    if (s.coach) C(s.coach).head.push(s);
    for (const a of (s.assistants || '').split(/[,;/&]| and /)) { const c = C(a); if (c) c.asst.push(s); }
  }
  // Assistant_Coaches tab: one row per assistant per season, with level (JV / Sophomore / Freshman)
  const LV = ['JV', 'Sophomore', 'Freshman'];
  for (const r of t.staff || []) {
    const s = S(r['Season']), c = C(r['Coach'] || ''); if (!s || !c) continue;
    const level = (r['Level'] || '').trim();
    (s.staff ||= []).push({ coach: c, level });
    if (!c.asst.includes(s)) c.asst.push(s);
    (c.levels ||= {})[s.id] = level;
    if (r['Wrestler']) { const w = DB.wrestlers.get(canon(r['Wrestler'], 'Assistant_Coaches')); if (w) { c.wrestler = w; w.coach = c; } }
  }
  for (const s of DB.seasonList) s.staff?.sort((a, b) => LV.indexOf(a.level) - LV.indexOf(b.level));
  for (const c of DB.coaches.values()) c.asst.sort((a, b) => a.start - b.start);
  for (const c of DB.coaches.values()) {
    const r = c.head.map(seasonDual).reduce((t, d) => ({ w: t.w + d.w, l: t.l + d.l, t: t.t + d.t, n: t.n + (d.w + d.l + d.t ? 1 : 0) }), { w: 0, l: 0, t: 0, n: 0 });
    c.rec = r;
  }
  // Conference_Standings tab: who was in the conference each season and (when known) their conference W-L-T.
  // Niles West's own conference record falls back to the Events "Conference" flags when the standings are blank.
  for (const r of t.standings || []) {
    const s = S(r['Season']), school = (r['School'] || '').trim(); if (!s || !school) continue;
    s.confName = (r['Conference'] || '').trim() || s.confName;
    (s.standings ||= []).push({ school, city: (r['City'] || '').trim(), w: nz(r['Won']), l: nz(r['Lost']), t: nz(r['Tied']) });
  }
  for (const s of DB.seasonList) {
    const nw = s.standings?.find(x => x.school === SCHOOL.name);
    const flagged = s.events.filter(e => e.conf && e.type === 'Dual' && e.level === 'Varsity' && /^[WLT]$/.test(e.result));
    const cnt = o => flagged.filter(e => e.result === o).length;
    s.confRec = nw && nw.w != null && nw.l != null ? { w: nw.w, l: nw.l, t: nw.t || 0 } : flagged.length ? { w: cnt('W'), l: cnt('L'), t: cnt('T') } : null;
    if (s.standings) {
      const pct = x => (x.w + (x.t || 0) / 2) / ((x.w + x.l + (x.t || 0)) || 1);
      const full = s.standings.every(x => x.w != null && x.l != null);
      s.standings.sort((a, b) => (b.w ?? -1) - (a.w ?? -1) || (a.l ?? 99) - (b.l ?? 99) || a.school.localeCompare(b.school));
      if (full && nw && s.standings.length > 1) s.confPlace = 1 + s.standings.filter(x => pct(x) > pct(nw)).length;
      // every record known: number the places like tournament team standings (ties share a place)
      if (full) for (const x of s.standings) x.place = 1 + s.standings.filter(y => pct(y) > pct(x)).length;
    }
  }
  // Placements tab: individual tournament placings (from the old Access DB), linked to Events + Roster
  DB.placings = [];
  for (const r of t.placements || []) {
    const e = DB.events.get((r['Event ID'] || '').trim()), w = DB.wrestlers.get(canon(r['Wrestler'], 'Placements')); if (!e || !w) continue;
    const p = { e, w, weight: (r['Weight'] || '').trim(), place: num(r['Place']) || null, ptxt: (r['Place'] || '').trim() };   // ptxt: a written place like "White Cons. Champion"
    DB.placings.push(p); (w.placings ||= []).push(p); (e.placings ||= []).push(p);
  }
  for (const w of DB.wrestlers.values()) w.placings?.sort((a, b) => (a.e.date || 0) - (b.e.date || 0));
  // Team_Scores tab: full team standings for a tournament (place, school, points)
  for (const r of t.teamscores || []) {
    const e = DB.events.get((r['Event ID'] || '').trim()); if (!e) continue;
    (e.teamScores ||= []).push({ place: num(r['Place']) || null, school: (r['School'] || '').trim(), pts: (r['Points'] || '').trim() });
  }
  // Quick_Pins tab: the old team website's "quickest pins" lists (1995-97): time, level, weight, opponent school, date
  DB.quickPins = (t.quickpins || []).map(r => { const key = canon(r['Wrestler'], 'Quick_Pins', true);
    const e = DB.events.get((r['Event_ID'] || '').trim()) || null;
    return { w: DB.wrestlers.get(key) || null, label: parseName(r['Wrestler'] || '').name, weight: (r['Weight'] || '').trim(), time: (r['Time'] || '').trim(),
      level: (r['Level'] || '').trim(), school: (r['Opponent School'] || '').trim(), e, date: parseDate(r['Date']) || e?.date || null,
      season: DB.seasons.get(normSeason(r['Season'])) || e?.season || null, seasonTxt: normSeason(r['Season']), old: true }; });
  for (const e of DB.events.values()) e.teamScores?.sort((a, b) => (a.place || 99) - (b.place || 99));
  for (const e of DB.events.values()) e.placings?.sort((a, b) => (a.place || 99) - (b.place || 99) || num(a.weight) - num(b.weight));
  // In memoriam: only people John has confirmed. Wrestlers by Search Name, coaches by their Season_Summaries name.
  DB.memoriam = [];
  for (const r of t.memoriam || []) {
    const name = (r['Name'] || '').trim(); if (!name) continue;
    const mem = { died: (r['Died'] || '').trim(), tribute: (r['Tribute'] || '').trim(), link: (r['Link'] || '').trim() };
    if (/coach/i.test(r['Role'] || '')) { const c = DB.coaches.get(name); if (c) { c.memorial = mem; DB.memoriam.push({ coach: c, mem }); } }
    else { const w = DB.wrestlers.get(canon(name, 'In_Memoriam')); if (w) { w.memorial = mem; DB.memoriam.push({ w, mem }); } }
  }
  // Links tab: outside pages about a wrestler or coach (Hall of Fame bios, articles…), shown as buttons on their page
  for (const r of t.links || []) {
    const name = (r['Name'] || '').trim(), url = (r['URL'] || '').trim(); if (!name || !/^(https?:\/\/|#\/|\.\.\/#\/|[a-z]+\/#\/)/i.test(url)) continue;   // web pages, or pages inside the archive (#/…, ../#/…, east/#/…)
    const who = DB.coaches.get(name) || DB.wrestlers.get(canon(name, 'Links'));
    if (who) (who.links ||= []).push({ label: (r['Label'] || '').trim() || url, url });
  }
  // People_Notes tab: one sourced fact per row about a wrestler or coach (Name = "Name (Year)" or the coach's name; Source Note isn't shown)
  for (const r of t.notes || []) {
    const name = (r['Name'] || '').trim(), note = (r['Note'] || '').trim(); if (!name || !note) continue;
    const who = DB.coaches.get(name) || DB.wrestlers.get(canon(name, 'People_Notes'));
    if (who) (who.about ||= []).push(note);
  }
  DB.coachList = [...DB.coaches.values()].sort((a, b) => (a.head[0] || a.asst[0]).start - (b.head[0] || b.asst[0]).start);
  for (const [k, w] of DB.wrestlers) if (UNKNOWN_RE.test(w.name) || ((/\?/.test(w.name) || /^NW /.test(w.name)) && !w.matches.length && !w.stats.length && !w.accolades.length)) DB.wrestlers.delete(k);
  // Roster entries that only label a video clip ("Captains and Ref"): no ID, no class year, nothing but Misc clips. They aren't
  // wrestlers, so no profile and no place in the wrestlers list; the clip stays on its meet page, in Moments & extras and in search
  const hasId = new Set(ID_KEY.values());
  for (const [k, w] of DB.wrestlers) if (!hasId.has(k) && !w.cls && w.clips?.length && w.clips.every(m => m.mtype === 'Misc') && !w.matches.length && !w.stats.length && !w.accolades.length && !w.placings?.length) {
    for (const m of w.clips) { m.w = null; m.label = w.name; }
    DB.wrestlers.delete(k);
  }
  DB.wrestlerList = [...DB.wrestlers.values()].sort((a, b) => a.name.localeCompare(b.name));
}

/* Dual record for a season: Season_Summaries text ("Won 8, Lost 9, Tied 1") wins; else count varsity duals in Events */
function seasonDual(s) {
  const txt = s.dual || '', g = re => num((txt.match(re) || [])[1]);
  if (/won|lost/i.test(txt)) return { w: g(/won\s*(\d+)/i), l: g(/lost\s*(\d+)/i), t: g(/tied\s*(\d+)/i) };
  const d = s.events.filter(e => e.type === 'Dual' && e.level === 'Varsity'), c = o => d.filter(e => e.result === o).length;
  return { w: c('W'), l: c('L'), t: c('T') };
}
/* "1964-65 – 1977-78, 1985-86 – 1987-88": consecutive seasons collapsed into stints */
function spans(seasons) {
  const out = []; let a = null, b = null;
  for (const s of seasons) { if (b && s.start === b.start + 1) b = s; else { if (a) out.push([a, b]); a = b = s; } }
  if (a) out.push([a, b]);
  return out.map(([x, y]) => x === y ? x.id : `${x.id} – ${y.id}`).join(', ');
}
const cLink = name => name && DB.coaches.has(name.trim()) ? `<a href="#/c/${enc(name.trim())}">${esc(name.trim())}</a>` : esc(name);
function coachRow(c) {
  const role = c.head.length ? `Head coach · ${spans(c.head)} · ${c.head.length} season${c.head.length > 1 ? 's' : ''}` : `Assistant coach · ${spans(c.asst)}`;
  return `<a class="row" href="#/c/${enc(c.name)}">${listAvatar(COACH_PHOTOS[c.name], c.name, ' style="background:var(--brand);color:#fff"')}
    <div class="main"><div class="title">${esc(c.name)}${memTag(c.memorial)}${hofTag(c)}</div><div class="sub">${esc(role)}</div></div>${CHEV}</a>`;
}

/* School year from class year + season: Class of 1998 in 1997-98 = Sr, 1996-97 = Jr … */
const YEARS = ['Fr', 'So', 'Jr', 'Sr'];
function schoolYr(w, season) {
  const c = num(w?.cls); if (!c || !season?.start) return '';
  return YEARS[3 - (c - (season.start + 1))] || '';
}
const yrTag = (w, s) => { const y = schoolYr(w, s); return y ? ` <span class="badge n">${y}</span>` : ''; };

/* Honors: state results rank first everywhere. Accolade Types: "State Champion", "State Placer", "State Qualifier".
   Put the place / weight in Notes, e.g. "4th, 145 lbs". */
const HONOR_ORDER = ['State Champion', 'State Placer', 'State Qualifier'];
const honorRank = t => { const i = HONOR_ORDER.findIndex(h => h.toLowerCase() === String(t).toLowerCase()); return i < 0 ? 99 : i; };
const isState = t => /^state /i.test(t || '');
const honorIcon = t => /champion/i.test(t) ? '🏆' : isState(t) ? '🥇' : '🏅';
function honorList(accs) {
  const out = [], seen = new Map();
  for (const a of accs) {
    if (!isWeekly(a.type)) { out.push(a); continue; }
    const k = `${a.type}|${a.season?.id}|${a.w?.key}`;
    if (seen.has(k)) { const g = seen.get(k); g.n++; g.weeks.push(a.notes); continue; }
    const g = { ...a, n: 1, weeks: [a.notes] }; seen.set(k, g); out.push(g);
  }
  for (const g of out) if (g.weeks) g.notes = g.n > 1 ? `×${g.n}` : g.weeks[0] || '';
  return out;
}

/* ---------------- shared bits ---------------- */
const wLink = w => w ? `<a href="#/w/${enc(w.key)}">${esc(w.name)}</a>` : '';
const sLink = s => s ? `<a href="#/s/${enc(s.id)}">${esc(s.id)}</a>` : '';
const tournKey = n => TOURN_ALIAS[n.trim()] || n.trim();
const oppName = n => (n || '').replace(/\s+High School$/i, '');
const oLink = n => DB.opps?.has(n) ? `<a href="#/o/${enc(n)}">${esc(oppName(n))}</a>` : esc(oppName(n));
const pct3 = v => v == null ? '—' : v.toFixed(3).replace(/^0/, '');
const LVL_SHORT = { JV: 'JV', Freshman: 'Frosh', Sophomore: 'Soph' };
// level badge: JV blue, Soph purple, Frosh green; withV adds a red V on varsity rows (John 2026-12-30)
const lvlCls = l => /fresh|frosh/i.test(l || '') && !/soph/i.test(l || '') ? 'lvl-fr' : /soph/i.test(l || '') ? 'lvl-so' : /jv|junior varsity/i.test(l || '') ? 'lvl-jv' : 'lvl-v';
const lvlTag = (e, withV) => !e ? '' : e.level && e.level !== 'Varsity' ? ` <span class="lvl ${lvlCls(e.level)}" title="${esc(e.level)}">${esc(LVL_SHORT[e.level] || (/soph/i.test(e.level) ? 'Soph' : e.level))}</span>` : withV ? ' <span class="lvl lvl-v" title="Varsity">V</span>' : '';
// team levels below varsity, as grouped on wrestler pages ('' = varsity or not stated)
const SUB_LVLS = ['JV', 'Sophomore', 'Frosh-Soph', 'Freshman'];   // JV and Sophomore kept apart (John 2026-12-18)
const subLvl = l => { l = l || ''; return /fr(osh|esh\w*)\W*soph/i.test(l) ? 'Frosh-Soph' : /fresh|frosh/i.test(l) ? 'Freshman' : /jv|junior varsity/i.test(l) ? 'JV' : /soph/i.test(l) ? 'Sophomore' : ''; };
const atLvl = (e, lvl) => lvl ? subLvl(e.level) === lvl : e.level === 'Varsity';
const isBout = m => !m.mtype || m.mtype === 'Match' || m.exh;
const eBouts = e => e.matches.filter(isBout);
// a "Dual Team Tournament" event with one opponent is really a dual: show it as "vs. Holy Cross" with the tournament name underneath
const isDualLike = e => !!e && (e.type === 'Dual' || (!!e.opp && /dual/i.test(e.name || '')));
const eTitle = e => !e ? '' : isDualLike(e) ? `vs. ${e.opp || 'Unknown'}` : (e.name || e.opp || 'Tournament');
// on match lists, a dual that belongs to a named event (IHSA Sectional (Dual Team), a dual-team tournament) shows that name after 'vs. X'
const dualTag = e => isDualLike(e) && e.name ? ` <span class="evtag">${esc(e.name)}</span>` : '';
function eResult(e) {
  if (isDualLike(e) && e.result) return `${badge(e.result)} ${e.nw || e.os ? `<b>${esc(e.nw)}–${esc(e.os)}</b>` : ''}`;
  // place · points; on phones the points drop to a second line inside the pill (CSS .pl)
  if (e.place) return `<span class="badge n pl">${esc(ordinal(e.place))}${e.teams ? ' of ' + esc(e.teams) : ''}${e.nw ? `<span class="pts"><span class="sep"> · </span>${esc(e.nw)} pts</span>` : ''}</span>`;
  return '';
}
const ordinal = p => { const n = parseInt(p); if (!n) return p; const s = ['th', 'st', 'nd', 'rd'], v = n % 100; return n + (s[(v - 20) % 10] || s[v] || s[0]); };
const record = (w, l, t) => `${w ?? '?'}-${l ?? '?'}${t ? '-' + t : ''}`;   // '?' = not recorded
const decadeOf = y => y ? Math.floor(y / 10) * 10 : 0;
function crumbs(...parts) { return `<div class="crumbs">${parts.join(' › ')}</div>`; }

// "98" -> "98 lbs"; non-numeric weights (HWT, Unl) stay as they are
const wtTxt = w => /^\d+(\.\d+)?$/.test(String(w).trim()) ? `${String(w).trim()} lbs` : w;
function matchRow(m, opts = {}) {
  const e = m.event, d = e?.date;
  // Niles West wrestler not named yet: "?" plus a "name them?" email link, same as an unknown opponent
  const idNW = m.unknown && !m.openFF ? ` <span class="idq">${mailLink('name them?', `Match ${m.id}: ${SCHOOL.name} wrestler`, `Match ${m.id}\n${eTitle(e)} ${d ? fmtDate(d) : ''}\n${m.weight ? 'Weight: ' + m.weight + '\n' : ''}Opponent: ${[m.opp, m.oppSchool].filter(Boolean).join(', ') || '?'}\n${mailCtx(m)}\nThe ${SCHOOL.name} wrestler was: `)}</span>` : '';
  const who = opts.showWrestler ? `<div class="title">${m.openFF ? esc(m.label) : m.unknown ? `<span class="unk" title="Unidentified ${esc(SCHOOL.name)} wrestler">?</span>${idNW}${m.guess ? ` <span class="muted small">· possibly ${esc(m.guess.replace(/\?+$/, ''))}</span>` : ''}` : esc(m.w ? m.w.name : m.label)}${m.weight ? ` <span class="muted small">${esc(wtTxt(m.weight))}</span>` : ''}${opts.noLevel ? '' : lvlTag(e, opts.v)}</div>`
    : `<div class="title">${esc(eTitle(e))}${m.weight ? ` <span class="muted small">${esc(wtTxt(m.weight))}</span>` : ''}${lvlTag(e, opts.v)}${dualTag(e)}</div>`;   // weight on wrestler pages too (John 2026-12-18)
  const oppBits = [m.opp, m.oppSchool].filter(Boolean).join(', ');
  const kind = m.exh ? ['Exhibition', m.round].filter(Boolean).join(' · ') : m.mtype && m.mtype !== 'Match' ? m.mtype : m.round;
  if (m.prevDec) m = { ...m, rtype: `previous decision${m.pdTo ? ' to ' + m.pdTo : ''} · not wrestled, not counted`, outcome: '' };
  const vs = isBout(m) ? 'vs. ' : '';
  // opponent not named yet: show "vs. ?" plus a small "name them?" email link (opponents' families see the site too)
  const unkOpp = isBout(m) && !m.opp && e && !m.prevDec && !/^for/i.test(m.rtype || '');   // a forfeit has no opponent to name
  const oppTxt = unkOpp ? 'vs. ?' + (m.oppSchool && (opts.showWrestler || e.type !== 'Dual') ? ' (' + oppName(m.oppSchool) + ')' : '')
    : opts.showWrestler ? (oppBits ? vs + oppBits : '') : (m.opp ? vs + m.opp + (e?.type !== 'Dual' && m.oppSchool ? ' (' + oppName(m.oppSchool) + ')' : '') : '');
  const sub = [oppTxt, kind, /^(m ?for|mff)$/i.test(m.rtype || '') ? 'Medical forfeit' : m.rtype, m.score && m.oscore ? `${m.score}–${m.oscore}` : '', m.time]
    .filter(Boolean).join(' · ');
  const idOpp = unkOpp ? ` <span class="idq">${mailLink('name them?', `Match ${m.id}: opponent`, `Match ${m.id}\n${eTitle(e)} ${d ? fmtDate(d) : ''}\n${SCHOOL.name}: ${m.w ? m.w.name : m.label || ''}${m.weight ? ' (' + m.weight + ')' : ''}\n${m.oppSchool ? 'Opponent school: ' + m.oppSchool + '\n' : ''}${mailCtx(m)}\nThe opponent was: `)}</span>` : '';
  const href = opts.showWrestler && m.w ? `#/w/${enc(m.w.key)}` : opts.showWrestler && m.unknown ? '' : e ? `#/e/${enc(e.id)}` : '';
  // on cross-event lists (search, head-to-head, clips) say which meet the bout was at
  const evLine = opts.showWrestler && opts.year && e ? `<div class="sub ev"><a href="#/e/${enc(e.id)}">${e.type === 'Dual' ? 'Dual meet' : '🏆 ' + esc(eTitle(e))}${e.type !== 'Dual' && e.host && e.host !== SCHOOL.name && !(eTitle(e) || '').includes(e.host) ? ' @ ' + esc(e.host) : ''}</a></div>` : '';
  return `<div class="row match">
    ${d ? `<div class="when">${MONTHS[d.getMonth()]}<b>${d.getDate()}</b>${opts.year ? d.getFullYear() : ''}</div>` : ''}
    <div class="main">${href ? `<a href="${href}" style="color:inherit">${who}</a>` : who}<div class="sub">${esc(sub) || '&nbsp;'}${idOpp}</div>${evLine}${opts.extra ? opts.extra(m) : ''}${isBout(m) ? scSlot(m.id) : ''}</div>
    ${m.prevDec ? '<span class="badge n" title="Previous decision: settled by an earlier bout, not wrestled and not counted in records">PD</span>' : m.exh ? `<span class="badge n" title="Exhibition: wrestled, but not counted in records or the team score${m.outcome ? ' (' + (m.outcome === 'W' ? 'won' : m.outcome === 'L' ? 'lost' : 'tied') + ')' : ''}">EX</span>` : badge(m.outcome)} ${watchBtn(m.video?.url)}</div>`;
}

/* ---------------- match scoring (Match_Scoring tab) ----------------
 * One row per move: Match_ID, Seq, Period, Clock (time left, may be blank), By (Us/Opp), Move, Detail, Points, Source.
 * Points are what the move was worth that day, so rule changes (2- vs 3-point takedowns) need no special handling.
 * It loads after the page is up; rows that have scoring then get a "Scoring" button. */
const SCORING_TAB = { gid: SCHOOL.gids.scoring, file: 'Match_Scoring.csv' };
let SCORING = null;   // Match_ID → moves, in order
const scBtn = id => `<button type="button" class="sc-btn" data-scid="${id}" aria-expanded="false">Scoring</button>`;
const scSlot = id => !SCORING ? `<span class="sc-slot" data-scid="${id}"></span>` : SCORING.has(id) ? scBtn(id) : '';
async function loadScoring() {
  const read = txt => parseCSV(txt).filter(r => /^\d+$/.test(r['Match_ID'] || '') && r['Move']);
  let rows = [];
  try { if (!SHEET) throw 0; rows = read(await fetchText(`${SHEET}?gid=${SCORING_TAB.gid}&single=true&output=csv`, 15000)); } catch { /* use the snapshot */ }
  if (!rows.length) try { rows = read(await fetchText(`data/${SCORING_TAB.file}`, 15000)); } catch { return; }
  const map = new Map();
  for (const r of rows) { const id = num(r['Match_ID']); if (!map.has(id)) map.set(id, []);
    map.get(id).push({ seq: num(r['Seq']), per: r['Period'], clock: r['Clock'], us: !/^opp/i.test(r['By']), move: r['Move'], detail: r['Detail'], pts: num(r['Points']), src: r['Source'] }); }
  for (const l of map.values()) l.sort((a, b) => a.seq - b.seq);
  SCORING = map;
  document.querySelectorAll('.sc-slot').forEach(s => { const id = +s.dataset.scid; s.outerHTML = map.has(id) ? scBtn(id) : ''; });
}
/* Season totals from the moves. A number typed in Season_Stats always wins; only blanks are counted from Match_Scoring,
 * and those are marked * (r.mv) because only some bouts have move-by-move scoring. Nothing is written back to the Sheet. */
const STAR = '<span class="est" title="counted from the bouts on file only — likely incomplete">*</span>';
const nfPts = s => s.nfp ?? (s.nf2 == null && s.nf3 == null ? null : (s.nf2 || 0) * 2 + (s.nf3 || 0) * 3);   // near-fall points, whatever each one was worth
function moveTally(w, s, lvl) {
  const r = { n: 0, td: 0, esc: 0, rev: 0, nfp: 0, pts: 0 }; if (!SCORING) return r;
  for (const m of w.matches) {
    if (m.event?.season !== s || !isBout(m) || m.noCount || !atLvl(m.event, lvl) || !SCORING.has(m.id)) continue;
    r.n++;
    for (const x of SCORING.get(m.id)) if (x.us) { r.pts += x.pts;
      if (x.move === 'Takedown') r.td++; else if (x.move === 'Escape') r.esc++; else if (x.move === 'Reversal') r.rev++; else if (x.move === 'Near fall') r.nfp += x.pts; }
  }
  return r;
}
/* Team points a win was worth, dual or tournament alike. The 1994-95 to 2001-02 stat sheets were kept this way:
 * 101 of 103 wrestler-seasons fit "every win counts at its dual-meet value" (checked 2026-12-09).
 * A win with no result type and no score counts as 3, the least a win can be. */
const TP_FROM = 1980;   // earlier meets scored a fall differently, so older seasons stay blank
function winPoints(m) {
  if (m.outcome === 'T') return 2; if (m.outcome !== 'W') return 0;
  if (/^(fall|for|m ?for|mff|inj|dq|def)/i.test(m.rtype || '')) return 6; if (/^tf/i.test(m.rtype || '')) return 5; if (/^md/i.test(m.rtype || '')) return 4;
  if (/^(dec|ot|sv|tb|ut)/i.test(m.rtype || '')) return 3;
  const d = m.score && m.oscore ? num(m.score) - num(m.oscore) : 0;
  return d >= 15 ? 5 : d >= 8 ? 4 : 3;
}
function teamPts(w, s, lvl) {
  const r = { n: 0, wins: 0, tp: 0 };
  for (const m of w.matches) { if (m.event?.season !== s || !isBout(m) || m.noCount || !atLvl(m.event, lvl) || !/^[WLT]$/.test(m.outcome || '')) continue;
    r.n++; if (m.outcome === 'W') r.wins++; r.tp += winPoints(m); }
  return r;
}
// minimum team points from a typed record (John, 2026-12-11): 6 per typed fall, plus the non-fall wins on file at their
// real value (MD 4, TF 5, forfeit 6...), plus 3 for each win still unaccounted for, plus 2 per typed tie
function tpFloor(r) {
  const falls = Math.min(r.falls, r.won); let n = 0, p = 0;
  for (const m of r.w.matches) { if (m.event?.season !== r.season || !isBout(m) || m.noCount || !atLvl(m.event, r.lvl) || m.outcome !== 'W' || /^fall/i.test(m.rtype || '')) continue;
    if (n < r.won - falls) { n++; p += winPoints(m); } }
  return 6 * falls + p + 3 * (r.won - falls - n) + 2 * (r.tied || 0);
}
function withMoves(r) {
  if (!r.w && !r.season) return r;
  // falls left blank beside a typed record: show the pins we do have (none on file stays blank: it doesn't mean zero)
  if (r.falls == null && r.season) { const f = boutTally(r.w, r.season, r.lvl).falls; if (f) r = { ...r, falls: f, mv: { ...r.mv, falls: true } }; }
  if (r.tp == null && r.season && r.season.start >= TP_FROM) { const p = teamPts(r.w, r.season, r.lvl);
    // floor from a typed season record (John, 2026-12-11): 6 per typed fall + 3 per other typed win, shown as "≥" when it beats the bouts on file
    // falls left blank in the record: count the falls on file instead (none on file = 0), so 28 wins still give at least 84 (John, 2026-12-28)
    const fl = !r.est && r.won != null ? tpFloor(r.falls != null ? r : { ...r, falls: 0 }) : 0;
    if (fl > p.tp) r = { ...r, tp: fl, tpMin: true };
    else if (p.tp || (r.est && p.n)) r = { ...r, tp: p.tp, mv: { ...r.mv, tp: true } }; }
  // before 1980 a fall was worth a different number of team points, but every win was worth at least 3 (a decision)
  // and a tie 2, so a typed season record still gives a minimum: 27-0 → ≥81 (John, 2026-12-13)
  else if (r.tp == null && r.season && r.season.start < TP_FROM && !r.est && r.won) r = { ...r, tp: 3 * r.won + 2 * (r.tied || 0), tpMin: true, tpOld: true };
  const t = r.season ? moveTally(r.w, r.season, r.lvl) : { n: 0 }; if (!t.n) return r;
  const o = { ...r, mv: { ...r.mv }, mvN: t.n };
  for (const k of ['td', 'esc', 'rev', 'pts']) if (o[k] == null) { o[k] = t[k]; o.mv[k] = true; }
  if (nfPts(o) == null) { o.nfp = t.nfp; o.mv.nf = true; }
  return o;
}
const TP_MIN_NOTE = '≥ = at least: 6 team points for each fall in the season record (or on file, when the record gives no falls), the other wins on file at their value (major 4, tech fall 5, forfeit 6), and 3 for each remaining win.';
const TP_OLD_NOTE = '≥ = at least: 3 team points for each win and 2 for each tie in the season record (before 1980 a fall was worth a different number of points, so only the minimum is shown).';
const tpNote = rows => (rows.some(r => r.tpMin && !r.tpOld) ? ' ' + TP_MIN_NOTE : '') + (rows.some(r => r.tpOld) ? ' ' + TP_OLD_NOTE : '');
const mvCell = k => r => { const v = k === 'nf' ? nfPts(r) : r[k]; return v == null ? '<span class="muted">—</span>' : k === 'tp' && r.tpMin ? `<span title="${r.tpOld ? TP_OLD_NOTE : TP_MIN_NOTE}">≥${v}</span>` : v + (r.mv?.[k] ? STAR : ''); };
function scoringPanel(m) {
  const moves = SCORING.get(m.id), us = m.w ? m.w.name : SCHOOL.name, opp = m.opp || m.oppSchool || 'Opponent';
  const perName = p => /^OT/i.test(p) ? 'Overtime' + (p.slice(2) > 1 ? ' ' + p.slice(2) : '') : p ? 'Period ' + p : '';
  const part = moves.some(x => /^video starts/i.test(x.move));   // only part of the bout is on video: no running score
  let a = 0, b = 0, cur = null, h = ''; const tot = {};
  for (const x of moves) {
    if (x.per !== cur) { h += `<div class="sc-per">${esc(perName(x.per))}</div>`; cur = x.per; }
    if (x.us) a += x.pts; else b += x.pts;
    if (x.pts > 0) { (tot[x.move] ||= [0, 0])[x.us ? 0 : 1]++; }
    const label = x.move === 'Choice' ? `Chose ${x.detail.toLowerCase()}` : /not named/i.test(x.move) ? 'Points' : x.move;
    const chip = `<div class="sc-mv${x.pts ? '' : ' z'}"><span>${esc(label)}${x.detail && x.move !== 'Choice' ? `<small>${esc(x.detail)}</small>` : ''}</span>${x.pts ? `<b>${x.pts > 0 ? '+' : '−'}${Math.abs(x.pts)}</b>` : ''}</div>`;
    h += `<div class="sc-ln"><div class="us">${x.us ? chip : ''}</div><div class="c">${x.clock ? `<i>${esc(x.clock)}</i>` : ''}${x.pts && !part ? `<b>${a}–${b}</b>` : ''}</div><div class="op">${x.us ? '' : chip}</div></div>`;
  }
  const how = { Fall: 'pin', TF: 'technical fall', MD: 'major decision', Inj: 'injury default', For: 'forfeit', 'M FOR': 'medical forfeit', DQ: 'disqualification' }[m.rtype] || (m.score && m.oscore ? 'decision' : '');
  const end = m.outcome === 'W' || m.outcome === 'L' ? `${m.outcome === 'W' ? us : opp} won${how ? ' by ' + how : ''}${m.score && m.oscore ? `, ${m.outcome === 'W' ? `${m.score}–${m.oscore}` : `${m.oscore}–${m.score}`}` : ''}${m.time ? ` (${m.time})` : ''}` : '';
  const off = m.score && m.oscore && (num(m.score) !== a || num(m.oscore) !== b);
  const kinds = [['Takedown', 'Takedowns'], ['Escape', 'Escapes'], ['Reversal', 'Reversals'], ['Near fall', 'Near falls'], ['Penalty point', 'Penalty points']].filter(([k]) => tot[k]);
  return `<div class="sc-panel"><div class="sc-ln sc-hd"><div class="us"><b>${esc(us)}</b></div><div class="c"></div><div class="op"><b>${esc(opp)}</b></div></div>${h}
    ${end ? `<div class="sc-end">${esc(end)}</div>` : ''}
    ${kinds.length ? `<table class="sc-tot">${kinds.map(([k, l]) => `<tr><td>${tot[k][0] || '–'}</td><th>${l}</th><td>${tot[k][1] || '–'}</td></tr>`).join('')}</table>` : ''}
    <p class="muted small">${moves.some(x => x.clock) ? 'Times are what was left on the clock. ' : ''}${part ? 'Only part of this match is on video, so these are the moves seen and there is no running score. ' : off ? 'The moves recorded don’t add up to the official score. ' : ''}${moves.some(x => /^video/i.test(x.src || '')) ? 'Scored by watching the match video. ' : ''}${((r) => r.length ? `This match can also be referenced on ${esc(r.join(', '))}.` : '')([...new Set(moves.map(x => x.src).filter(x => x && !/^video/i.test(x)))])}</p></div>`;
}
document.addEventListener('click', ev => {
  const btn = ev.target.closest('.sc-btn'); if (!btn) return;
  const row = btn.closest('.row'), open = btn.getAttribute('aria-expanded') === 'true';
  btn.setAttribute('aria-expanded', String(!open));
  if (open) { row.nextElementSibling?.classList.contains('sc-panel') && row.nextElementSibling.remove(); return; }
  const m = DB.matches.find(x => x.id === +btn.dataset.scid); if (m) row.insertAdjacentHTML('afterend', scoringPanel(m));
});

/* sortable responsive tables */
function table(id, cols, rows, sortKey, dir = 'desc') {
  return `<div class="tbl-wrap"><table class="rt" id="${id}" data-sort="${sortKey}" data-dir="${dir}">
    <thead><tr>${cols.map(c => `<th class="${c.num ? 'num' : ''}" data-k="${c.k}">${c.h}</th>`).join('')}</tr></thead>
    <tbody></tbody><tfoot></tfoot></table></div>`;
}
// foot (optional): a totals row; each column gives its cell with c.foot (html), blank when missing
function fillTable(id, cols, rows, foot) {
  const tb = document.getElementById(id); if (!tb) return;
  tb.querySelector('thead tr').innerHTML = cols.map(c => `<th class="${c.num ? 'num' : ''} ${c.cls === 'hide-m' ? 'hide-m' : ''}" data-k="${c.k}">${c.h}</th>`).join('');
  const draw = () => {
    const k = tb.dataset.sort, dir = tb.dataset.dir === 'asc' ? 1 : -1, col = cols.find(c => c.k === k);
    const sorted = [...rows].sort((a, b) => { const x = col.v(a), y = col.v(b); if (x == null || y == null) return (x == null) - (y == null); return (typeof x === 'number' ? x - y : String(x).localeCompare(String(y))) * dir; });
    tb.querySelectorAll('th').forEach(th => th.dataset.k === k ? th.dataset.dir = tb.dataset.dir : delete th.dataset.dir);
    tb.querySelector('tbody').innerHTML = sorted.map(r => `<tr>${cols.map(c => `<td class="${c.num ? 'num' : ''} ${c.cls || ''}" data-label="${c.h}">${c.html ? c.html(r) : c.v(r) == null ? '<span class="muted">—</span>' : esc(c.v(r))}</td>`).join('')}</tr>`).join('');
  };
  const tf = tb.querySelector('tfoot');
  if (tf) tf.innerHTML = foot ? `<tr class="tot">${cols.map(c => `<td class="${c.num ? 'num' : ''} ${c.cls || ''}" data-label="${c.h}">${c.foot ?? ''}</td>`).join('')}</tr>` : '';
  tb.querySelectorAll('th').forEach(th => th.onclick = () => {
    if (tb.dataset.sort === th.dataset.k) tb.dataset.dir = tb.dataset.dir === 'asc' ? 'desc' : 'asc';
    else { tb.dataset.sort = th.dataset.k; tb.dataset.dir = cols.find(c => c.k === th.dataset.k).num ? 'desc' : 'asc'; }
    draw();
  });
  draw();
}

/* ---------------- search ---------------- */
function search(q) {
  const norm = x => (x || '').toLowerCase().replace(/[-–.,']/g, ' ').replace(/\bsaint\b/g, 'st').replace(/\s+/g, ' ');
  q = norm(q).trim(); if (q.length < 2) return null;
  const terms = q.split(' ');
  const hit = s => { s = norm(s); return terms.every(t => s.includes(t)); };
  const wrestlers = DB.wrestlerList.filter(w => hit(`${w.name} ${w.cls}`)).slice(0, 30);
  // events: opponent, event name, season, and where it was held (except home meets, so "niles" doesn't match everything)
  // ...and tournaments where the searched school competed: in the team standings or as a bout opponent (John 2026-12-30)
  const evVia = new Map();
  // a school search lists a dual only when that school was the opponent, not the host or another team at a quad day (John 2026-12-30)
  const schoolQ = DB.oppList.some(o => hit(o.name));
  const eventsAll = [...DB.events.values()].filter(e => { const own = `${e.opp} ${e.name} ${e.season?.id || ''} ${e.host === SCHOOL.name ? '' : e.host}`;
    if (isDualLike(e) && e.opp) return hit(`${e.opp} ${e.season?.id || ''}`) || (!schoolQ && hit(own));
    if (hit(own)) return true; if (e.type !== 'Tournament') return false;
    const schools = [...new Set([...(e.teamScores || []).map(x => x.school), ...e.matches.map(m => m.oppSchool)])].filter(x => x && x !== SCHOOL.name);
    const by = schools.find(x => terms.some(t => norm(x).includes(t)) && hit(`${own} ${x}`));
    if (by) evVia.set(e, by); return !!by; })
    .sort((a, b) => (b.date || 0) - (a.date || 0));
  const events = eventsAll.slice(0, 80);
  const seasons = DB.seasonList.filter(s => hit(`${s.id} ${s.team || ''}`)).slice(0, 10);
  // bouts vs. an opposing wrestler, oldest first so a rivalry reads in order
  const opps = DB.matches.filter(m => m.opp && !isExtra(m) && hit(m.opp))
    .sort((a, b) => (a.event?.date || 0) - (b.event?.date || 0) || a.id - b.id).slice(0, 25);
  // bouts against a school (Opp_School), newest first — e.g. "mahomet" finds every bout vs. Mahomet-Seymour
  const guesses = DB.matches.filter(m => m.unknown && m.guess && hit(m.guess)).slice(0, 25);
  // moments & extras: by who is in the clip or what it is ("awards"); the meet and season can narrow it, but don't find clips on their own
  const kindWord = (t, m) => t.length > 3 && ['clips', 'moments', 'extras', m.mtype.toLowerCase()].some(k => k.startsWith(t));
  const clipsAll = DB.matches.filter(m => { if (!isExtra(m)) return false;
    const own = norm(`${m.w ? `${m.w.name} ${m.w.cls}` : m.label} ${m.opp}`), at = norm(`${m.event?.name || ''} ${m.event?.opp || ''} ${m.event?.host || ''} ${m.event?.season?.id || ''}`);
    const mine = t => own.includes(t) || kindWord(t, m);
    return terms.some(mine) && terms.every(t => mine(t) || at.includes(t)); }).sort((a, b) => (b.event?.date || 0) - (a.event?.date || 0) || b.id - a.id);
  const vsAll = DB.matches.filter(m => (m.w || m.unknown) && (!m.mtype || m.mtype === 'Match') && m.oppSchool && hit(m.oppSchool) && !opps.includes(m))
    .sort((a, b) => (b.event?.date || 0) - (a.event?.date || 0));
  const coaches = DB.coachList.filter(c => hit(c.name));
  const schools = DB.oppList.filter(o => hit(o.name)).slice(0, 10);
  // tournament series: by name, or by host only when (nearly) every year was held there — so "glenbard north" doesn't
  // pull in the IHSA Sectional just because it rotated there once, but a school's own invitational still shows
  const tourns = DB.tournList.filter(t => hit(t.name) || (t.events.length && t.events.filter(e => e.host && hit(e.host)).length >= 0.75 * t.events.length)).slice(0, 8);
  return { clips: clipsAll.slice(0, 12), clipsTotal: clipsAll.length, guesses, coaches, wrestlers, events, eventsTotal: eventsAll.length, evVia, seasons, opps, schools, tourns, vs: vsAll.slice(0, 600), vsTotal: vsAll.length, vsLv: lvlCounts(vsAll.map(m => m.event?.level)) };
}
// level filter chips for a search list (All first); rows carry data-l, at most `max` shown (John 2026-12-30)
const lvlCounts = ls => ['Varsity', 'JV', 'Sophomore', 'Freshman'].map(l => [l, ls.filter(x => lvlName(x) === l).length]).filter(x => x[1]);
const lvlChips = (list, lvs, all, max) => lvs.length > 1 ? `<div class="chips lvchips" data-for="${list}" data-max="${max || 9999}" role="group" aria-label="Show one level"><button class="chip on" data-l="" aria-pressed="true">All <span class="muted small">${all}</span></button>${lvs.map(([l, n]) => `<button class="chip" data-l="${l}" aria-pressed="false">${l} <span class="muted small">${n}</span></button>`).join('')}</div>` : '';
function renderResults(r) {
  if (!r) return '';
  const n = r.clips.length + r.guesses.length + r.tourns.length + r.vs.length + r.schools.length + r.coaches.length + r.wrestlers.length + r.events.length + r.seasons.length + r.opps.length;
  if (!n) return '<div class="empty">No matches found.</div>';
  let h = '';
  if (r.coaches.length) h += `<h3>Coaches</h3><div class="list">${r.coaches.map(coachRow).join('')}</div>`;
  if (r.schools.length) h += `<h3>Head-to-head</h3><div class="list">${r.schools.map(oppRow).join('')}</div>`;
  if (r.tourns.length) h += `<h3>Tournaments</h3><div class="list">${r.tourns.map(tournRow).join('')}</div>`;
  if (r.wrestlers.length) h += `<h3>Wrestlers</h3><div class="list">${r.wrestlers.map(wrestlerRow).join('')}</div>`;
  if (r.guesses.length) h += `<h3>Unidentified clips that might be them</h3><div class="list">${r.guesses.map(m => matchRow(m, { showWrestler: true, year: true })).join('')}</div>`;
  if (r.clips.length) h += `<h3>Moments &amp; extras <span class="muted small">· ${r.clipsTotal}${r.clipsTotal > r.clips.length ? `, newest ${r.clips.length} shown` : ''}</span></h3><div class="list">${r.clips.map(clipRow).join('')}</div>${r.clipsTotal > r.clips.length ? '<p><a class="chip" href="#/clips">See all moments &amp; extras →</a></p>' : ''}`;
  if (r.seasons.length) h += `<h3>Seasons</h3><div class="list">${r.seasons.map(s => `<a class="row" href="#/s/${enc(s.id)}"><div class="main"><div class="title">${esc(s.id)} season</div><div class="sub">${esc(s.coach || '')}</div></div>${CHEV}</a>`).join('')}</div>`;
  if (r.events.length) { // level filter, starts on All (John 2026-12-30)
    h += `<h3>Meets &amp; tournaments${r.eventsTotal > r.events.length ? ` <span class="muted small">· ${r.eventsTotal}, newest ${r.events.length} shown</span>` : ''}</h3>${lvlChips('evls', lvlCounts(r.events.map(e => e.level)), r.events.length)}<div class="list" id="evls">${r.events.map(e => eventRow(e, r.evVia?.get(e))).join('')}</div>`; }
  if (r.vs.length) {
    const one = r.schools.length === 1 ? r.schools[0] : null;
    h += `<h3>Bouts vs. these schools <span class="muted small">· ${r.vsTotal}${r.vsTotal > r.vs.length ? `, newest ${r.vs.length} shown` : ''}</span></h3>
      ${lvlChips('vsls', r.vsLv, r.vsTotal, 50)}<div class="list" id="vsls">${r.vs.map((m, i) => matchRow(m, { showWrestler: true, year: true, v: true }).replace('<div class="row match"', `<div class="row match" data-l="${esc(lvlName(m.event?.level))}"${i >= 50 ? ' style="display:none"' : ''}`)).join('')}</div>
      ${one && r.vsTotal > r.vs.length ? `<p><a class="chip" href="#/o/${enc(one.name)}">See all bouts vs. ${esc(oppName(one.name))} →</a></p>` : ''}`;
  }
  if (r.opps.length) h += `<h3>Opposing wrestlers</h3><div class="list">${r.opps.map(m => matchRow(m, { showWrestler: true, year: true })).join('')}</div>`;
  return h;
}
function wrestlerRow(w) {
  const bits = [w.cls ? `Class of ${w.cls}` : '', w.stats.length ? `${record(w.won, w.lost, w.tied)} career` : '', w.bouts ? `${w.bouts} match${w.bouts > 1 ? 'es' : ''}` : '', w.accolades.length ? `🏅 ${honorList(w.accolades).length}` : ''].filter(Boolean).join(' · ');
  return `<a class="row" href="#/w/${enc(w.key)}">${listAvatar(PROFILE_PHOTOS[w.key], w.name)}<div class="main"><div class="title">${esc(w.name)}${memTag(w.memorial)}${hofTag(w)}</div><div class="sub">${bits}</div></div>${CHEV}</a>`;
}
const lvlName = l => !l || l === 'Varsity' ? 'Varsity' : /fresh|frosh/i.test(l) && !/soph/i.test(l) ? 'Freshman' : /soph/i.test(l) ? 'Sophomore' : /jv|junior varsity/i.test(l) ? 'JV' : l;
function eventRow(e, via) {
  const d = e.date;
  const sub = [isDualLike(e) ? e.name : '', via ? `${oppName(via)} competed` : '', e.host ? '@ ' + e.host : '', eBouts(e).length ? `${eBouts(e).length} bout${eBouts(e).length > 1 ? 's' : ''}` : ''].filter(Boolean).join(' · ');
  return `<a class="row" data-l="${esc(lvlName(e.level))}" href="#/e/${enc(e.id)}">${d ? `<div class="when" style="flex:none;width:46px;text-align:center;font-size:.72rem;color:var(--muted);line-height:1.1">${MONTHS[d.getMonth()]}<b style="display:block;font-size:1.05rem;color:var(--ink)">${d.getDate()}</b>${d.getFullYear()}</div>` : ''}
    <div class="main"><div class="title">${esc(eTitle(e))}${lvlTag(e, true)}</div><div class="sub">${esc(sub) || '&nbsp;'}</div></div>${eResult(e)}${e.video || e.matches.some(m => m.video?.url) ? ' <span title="Video available">🎥</span>' : ''}</a>`;
}
function bindSearch(input, out, syncUrl) {
  // syncUrl = the page's base hash ('#/search' or '#/'): the typed search is kept in the address so Back returns to it
  const go = () => { out.innerHTML = renderResults(search(input.value)); if (syncUrl) history.replaceState(null, '', syncUrl + (input.value.trim() ? '?q=' + enc(input.value) : '')); };
  let t; input.addEventListener('input', () => { clearTimeout(t); t = setTimeout(go, 120); });
  out.addEventListener('click', ev => { const b = ev.target.closest('.lvchips .chip'); if (!b) return; const box = b.parentNode, max = +box.dataset.max; let n = 0;
    box.querySelectorAll('.chip').forEach(x => { x.classList.toggle('on', x === b); x.setAttribute('aria-pressed', x === b); });
    out.querySelectorAll(`#${box.dataset.for} > .row`).forEach(x => { const ok = (!b.dataset.l || x.dataset.l === b.dataset.l) && n < max; if (ok) n++; x.style.display = ok ? '' : 'none'; }); });
  // Phones: the keyboard covers half the screen. The keyboard's "Search" key closes it and jumps to the results,
  // and focusing the box slides it up under the top bar so results show right below it.
  const form = input.closest('form');
  if (form) form.addEventListener('submit', ev => {
    ev.preventDefault(); clearTimeout(t); go(); input.blur();
    const y = out.getBoundingClientRect().top + window.scrollY - topOffset();
    window.scrollTo({ top: Math.max(0, y), behavior: 'smooth' });
  });
  if (matchMedia('(pointer:coarse)').matches) input.addEventListener('focus', () => setTimeout(() => {
    const y = input.getBoundingClientRect().top + window.scrollY - topOffset();
    if (y > 0) window.scrollTo({ top: y, behavior: 'smooth' });
  }, 250));
  if (input.value) go();
}
const topOffset = () => (document.querySelector('.topbar')?.offsetHeight || 0) + 8;
const searchBox = (val = '', ph = 'Search wrestlers, opponents, schools, seasons…') =>
  `<form class="searchform" role="search" action="#"><label class="searchbox">${SEARCH_ICON}<input id="q" type="search" enterkeyhint="search" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false" placeholder="${ph}" value="${esc(val)}"><button type="button" class="clr" aria-label="Clear search">&times;</button></label></form>`;

/* ---------------- pages ---------------- */
function pageHome(params) {
  if (SIDE === 'Girls' && !DB.events.size) {
    $app.innerHTML = `<section class="hero"><h1>${esc(SCHOOL.name)} Girls Wrestling</h1><p>Girls wrestling results are being added to the archive. Check back soon, or switch to <b>Boys</b> at the top.</p></section>`;
    return;
  }
  // a new school's archive with nothing in it yet
  if (!DB.events.size && !DB.wrestlers.size) {
    $app.innerHTML = `<section class="hero"><h1>${esc(SCHOOL.name)}${SCHOOL.mascot ? ' ' + esc(SCHOOL.mascot) : ''} Wrestling</h1><p>Results, rosters and photos are being added to the archive. Check back soon.</p></section>`;
    return;
  }
  const vids = DB.matches.filter(m => m.video?.url && isBout(m)).length;  // bouts only, not award/intro clips
  const first = DB.seasonList[0]?.id.slice(0, 4);
  const decades = [...new Set(DB.seasonList.map(s => decadeOf(s.start + 1)))];
  $app.innerHTML = `
  <section class="hero">
    <h1>${esc(SCHOOL.name)} ${SIDE === 'Girls' ? 'Girls ' : ''}Wrestling</h1>
    <p>Preserving ${esc(SCHOOL.name)} wrestling history — results${vids ? ', stats and video' : ' and stats'} ${SCHOOL.closed ? `from ${esc(first)} to ${SCHOOL.closed}` : `since ${esc(first)}`}.</p>
    ${searchBox(params?.get('q') || '')}
    <div class="stats-row">
      <div class="stat"><b>${DB.seasonList.length}</b><span>seasons</span></div>
      <div class="stat"><b>${DB.wrestlers.size}</b><span>wrestlers</span></div>
      <div class="stat"><b>${DB.events.size}</b><span>meets &amp; tournaments</span></div>
      ${vids ? `<div class="stat"><b>${vids.toLocaleString()}</b><span>matches on video</span></div>` : ''}
    </div>
  </section>
  <div id="results" class="results"></div>
  <div id="home-body">
    <div class="tiles">
      <a class="tile" href="#/wrestlers"><b>👤</b>Find a wrestler<br><span>Career, stats &amp; videos</span></a>
      <a class="tile" href="#/seasons"><b>📅</b>Browse seasons<br><span>Results year by year</span></a>
      <a class="tile" href="#/records"><b>🏆</b>Record book<br><span>All-time leaders &amp; honors</span></a>
      <a class="tile" href="#/opp"><b>🤼</b>Head-to-head<br><span>All-time dual record vs. every school</span></a>
      <a class="tile" href="#/t"><b>🏛️</b>Tournaments<br><span>Every tournament, every year</span></a>
      <a class="tile" href="#/c"><b>📋</b>Coaches<br><span>Every head &amp; assistant coach</span></a>
      <a class="tile" href="#/clips"><b>🎬</b>Moments &amp; extras<br><span>Warm-ups, intros, awards</span></a>
      <a class="tile" href="#/id"><b>🔎</b>Help identify<br><span>Know an unnamed wrestler?</span></a>
      <a class="tile" href="#/memoriam"${SIDE === 'Girls' ? ' data-side="Boys"' : ''}><b>🕯️</b>In memoriam<br><span>Remembering wrestlers &amp; coaches</span></a>
    </div>
    ${SIDE === 'Girls' && PIONEERS.length ? `<h2>Girls on the boys team</h2>
    <p class="muted small" style="margin-top:-4px">Before ${esc(SCHOOL.name)} had girls wrestling, these girls wrestled for the boys team. Their matches count on the Boys side.</p>
    <div class="list">${PIONEERS.map((p, i) => `<a class="row" href="#/w/${enc(p.key)}" data-side="Boys">${listAvatar(PROFILE_PHOTOS[p.key], p.name)}<div class="main"><div class="title">${esc(p.name)}${p.cls ? ` <span class="muted small">Class of ${esc(p.cls)}</span>` : ''}${i === 0 ? ' <span class="badge first">first known</span>' : ''}${memTag(p.mem)}</div><div class="sub">${esc([p.season, p.note].filter(Boolean).join(' · '))}</div></div>${CHEV}</a>`).join('')}</div>` : ''}
    <h2>Jump to a decade</h2>
    <div class="chips">${decades.map(d => `<a class="chip" href="#/seasons?d=${d}">${d}s</a>`).join('')}</div>
    <h2>Latest video additions</h2>
    <div class="list">${latestVideoEvents(6).map(e => eventRow(e)).join('')}</div>
  </div>
  <div class="footer">${DB.live ? 'Live from the archive spreadsheet' : 'Showing saved snapshot of the archive'}${SCHOOL.youtube ? ` · <a href="${SCHOOL.youtube}" target="_blank" rel="noopener">YouTube</a>` : ''} · <a href="#/check">Data check</a></div>`;
  const input = document.getElementById('q'), res = document.getElementById('results'), body = document.getElementById('home-body');
  const stats = document.querySelector('.hero .stats-row');
  const toggle = () => { const on = input.value.trim().length >= 2; body.style.display = on ? 'none' : ''; stats.style.display = on ? 'none' : ''; };
  input.addEventListener('input', toggle); toggle();
  bindSearch(input, res, '#/');
}
function latestVideoEvents(n) {
  return [...DB.events.values()].filter(e => e.video || e.matches.some(m => m.video?.url)).sort((a, b) => (b.date || 0) - (a.date || 0)).slice(0, n);
}

function pageSearch(params) {
  $app.innerHTML = `<div class="page-search"><h1>Search</h1>${searchBox(params.get('q') || '')}<div id="results" class="results"></div></div>`;
  const input = document.getElementById('q'); bindSearch(input, document.getElementById('results'), '#/search');
  if (!matchMedia('(pointer:coarse)').matches || !params.get('q')) input.focus();
}

// wrestled varsity = a varsity Season_Stats row (blank Level) or a bout at a varsity event (not the same as earning a letter)
const wrestledVarsity = w => w.stats.some(r => !r.level || /^varsity$/i.test(r.level)) || w.matches.some(m => m.event?.level === 'Varsity');
function pageWrestlers(params) {
  const decades = [...new Set(DB.wrestlerList.map(w => decadeOf(num(w.cls))).filter(Boolean))].sort();
  let dec = params.get('d') || '', filt = params.get('f') || 'all', q = '';
  $app.innerHTML = `<h1>Wrestlers</h1>
    <label class="searchbox" style="border:1px solid var(--line);margin-bottom:10px">${SEARCH_ICON}<input id="wq" type="search" placeholder="Filter by name or class year…" autocomplete="off"><button type="button" class="clr" aria-label="Clear search">&times;</button></label>
    <div class="chips" id="dec"><button class="chip" data-d="">All years</button>${decades.map(d => `<button class="chip" data-d="${d}">Class of ${d}s</button>`).join('')}</div>
    <div class="chips" id="flt"><button class="chip" data-f="all">Everyone</button><button class="chip" data-f="varsity" title="Has a varsity season or a varsity bout on file">Wrestled varsity</button><button class="chip" data-f="video">Has video</button><button class="chip" data-f="stats">Has stats</button><button class="chip" data-f="honors">Honored</button></div>
    <p class="muted small" id="count"></p><div class="list" id="wl"></div>`;
  const draw = () => {
    const terms = q.toLowerCase().split(/\s+/).filter(Boolean);
    const list = DB.wrestlerList.filter(w =>
      (!dec || decadeOf(num(w.cls)) === +dec) &&
      (filt === 'all' || (filt === 'varsity' && wrestledVarsity(w)) || (filt === 'video' && w.videos) || (filt === 'stats' && w.stats.length) || (filt === 'honors' && w.accolades.length)) &&
      terms.every(t => `${w.name} ${w.cls}`.toLowerCase().includes(t)));
    document.getElementById('count').textContent = `${list.length} wrestler${list.length === 1 ? '' : 's'}`;
    document.getElementById('wl').innerHTML = list.slice(0, 400).map(wrestlerRow).join('') || '<div class="empty">Nobody matches those filters.</div>';
    document.querySelectorAll('#dec .chip').forEach(c => c.classList.toggle('on', c.dataset.d === dec));
    document.querySelectorAll('#flt .chip').forEach(c => c.classList.toggle('on', c.dataset.f === filt));
    history.replaceState(null, '', `#/wrestlers?d=${dec}&f=${filt}`);
  };
  document.getElementById('dec').onclick = e => { if (e.target.dataset.d !== undefined) { dec = e.target.dataset.d; draw(); } };
  document.getElementById('flt').onclick = e => { if (e.target.dataset.f) { filt = e.target.dataset.f; draw(); } };
  document.getElementById('wq').oninput = e => { q = e.target.value; draw(); };
  draw();
}

// a listed pin and a bout with no result are the same match when the day and the opponent agree
const samePin = (q, m) => !!q.date && +q.date === +(m.event?.date || 0) && [m.oppSchool, m.event?.opp].some(o => o && o.toLowerCase() === (q.school || '').toLowerCase());
/* One wrestler's seasons below varsity: a record typed in Season_Stats (Level = JV, Sophomore, Freshman…) wins; otherwise it is
 * counted from the bouts on file plus the Quick_Pins list (each listed pin is a win by fall, unless that bout is already on file). */
function subRows(w) {
  const out = [];
  for (const lvl of SUB_LVLS) {
    const bouts = w.matches.filter(m => isBout(m) && m.event?.season && subLvl(m.event.level) === lvl);
    const pins = (DB.quickPins || []).filter(q => q.w === w && q.season && subLvl(q.level) === lvl && !w.matches.some(m => m.event?.season === q.season && m.outcome === 'W' && m.rtype === 'Fall'
      && (m.time ? m.time === q.time : (q.date && +m.event.date === +q.date) || (m.oppSchool && m.oppSchool === q.school))));
    const listed = w.stats.filter(r => r.season && subLvl(r.level) === lvl), typed = (w.lowStats || []).filter(r => r.season && subLvl(r.level) === lvl);
    for (const s of new Set([...typed, ...listed, ...pins].map(x => x.season).concat(bouts.map(m => m.event.season)))) {
      const ty = typed.find(r => r.season === s), qp = pins.filter(q => q.season === s), c = new Map();
      for (const x of [...bouts.filter(m => m.event.season === s), ...qp]) if (x.weight) c.set(x.weight, (c.get(x.weight) || 0) + 1);
      const weight = ty?.weight || listed.find(r => r.season === s && r.weight)?.weight || [...c].sort((a, b) => b[1] - a[1])[0]?.[0] || '';
      if (ty) { out.push(withMoves({ ...ty, w, lvl, weight })); continue; }
      const t = boutTally(w, s, lvl), n = t.n + qp.length, unk = bouts.filter(m => m.event.season === s && !m.noCount && !/^[WLT]$/.test(m.outcome || '') && !qp.some(q => samePin(q, m))).length;   // unk: on video, result never recorded
      if (!n) { out.push({ w, season: s, lvl, weight, unk, won: null, lost: null, tied: null }); continue; }
      out.push(withMoves({ w, season: s, lvl, weight, won: t.won + qp.length, lost: t.lost, tied: t.tied || null, falls: t.falls + qp.length, est: true, qp: qp.length, qpins: qp, unk,
        ...(s.start >= TP_FROM ? { tp: teamPts(w, s, lvl).tp + 6 * qp.length, mv: { tp: true } } : {}) }));
    }
  }
  return out;
}

function pageWrestler(key, params) {
  const w = findWrestler(key);
  if (!w) return notFound();
  const falls = sumN(w.stats, 'falls');
  const recTile = w.won != null && w.lost == null ? [w.won, 'career wins (losses not recorded)'] : [record(w.won, w.lost, w.tied), 'career record' + (w.recIncomplete ? ' (some seasons incomplete)' : '')];
  const known = w.matches.filter(m => 'WLT'.includes(m.outcome) && m.outcome && !m.noCount);
  const hl = +params.get('m');
  const bySeason = new Map();
  for (const m of w.matches) { const k = m.event?.season?.id || 'Unknown season'; if (!bySeason.has(k)) bySeason.set(k, []); bySeason.get(k).push(m); }
  // season by season: Season_Stats rows; a blank row, or a varsity season with bouts but no row, gets a partial record from bouts on file (*)
  const hasOfficial = w.stats.some(s => !blankStat(s));
  const wsRows = w.stats.map(r => { if (!blankStat(r) || !r.season || subLvl(r.level)) return r;   // a JV / freshman row is shown under its own level, never filled from varsity bouts
    const t = boutTally(w, r.season); return t.n ? { ...r, won: t.won, lost: t.lost, tied: t.tied || null, falls: t.falls, est: true } : r; });
  for (const s of new Set(w.matches.map(m => m.event?.season).filter(s => s && !w.stats.some(r => r.season === s)))) {
    const t = boutTally(w, s); if (!t.n) continue;
    const c = new Map(); for (const m of w.matches) if (m.event?.season === s && m.event.level === 'Varsity' && m.weight) c.set(m.weight, (c.get(m.weight) || 0) + 1);
    wsRows.push({ season: s, weight: [...c].sort((a, b) => b[1] - a[1])[0]?.[0] || '', won: t.won, lost: t.lost, tied: t.tied || null, falls: t.falls, est: true });
  }
  // one line per season (John 2026-12-18): rows for two weights in the same season merge into one, weights "189/275".
  // Typed records add up; a line counted from the bouts on file covers the whole season, so it is only used when nothing was typed
  for (const key of new Set(wsRows.map(r => r.season && (r.season.id + '|' + (subLvl(r.level) || ''))).filter(Boolean))) {
    const grp = wsRows.filter(r => r.season && r.season.id + '|' + (subLvl(r.level) || '') === key); if (grp.length < 2) continue;
    const typed = grp.filter(r => !r.est && !blankStat(r)), base = typed.length ? typed : [grp.find(r => r.est) || grp[0]];
    const m = { ...base[0], weight: [...new Set(grp.map(r => (r.weight || '').trim()).filter(Boolean))].join('/') };
    if (base.length > 1) for (const k of ['won', 'lost', 'tied', 'tp', 'falls', 'ftd', 'td', 'esc', 'rev', 'nf2', 'nf3', 'pts']) m[k] = sumN(base, k);
    wsRows.splice(wsRows.indexOf(grp[0]), 1, m); for (const r of grp.slice(1)) wsRows.splice(wsRows.indexOf(r), 1);
  }
  for (let i = 0; i < wsRows.length; i++) wsRows[i] = withMoves({ ...wsRows[i], w });
  // chips above the table: Varsity, then any lower levels we have. A freshman-team listing with no varsity record belongs under Freshman
  const plv = [...new Set((w.placings || []).map(p => p.e.level || 'Varsity'))].sort((a, b) => (x => x(a) - x(b))(l => ['Varsity', 'JV', 'Sophomore', 'Freshman'].indexOf(l) + 1 || 9));
  const EST = STAR, vRows = wsRows.filter(r => !(subLvl(r.level) && blankStat(r))).map(r => ({ ...r, lvl: '' })), lowRows = subRows(w);
  const wsViews = [['Varsity', vRows], ...SUB_LVLS.map(l => [l, lowRows.filter(r => r.lvl === l)])].filter(([, rs]) => rs.length);
  if (wsViews.length > 1) wsViews.push(['All', wsViews.flatMap(([, rs]) => rs)]);
  const wsNote = rows => { const mvR = rows.filter(r => r.mvN); return !rows.some(r => r.est || r.mv || r.tpMin) ? '' : `<p class="muted small" style="margin-top:6px">${rows.some(r => r.est || r.mv) ? `* Counted from the bouts on file only${rows.some(r => r.qp) ? ' (and the team’s old quickest-pins lists)' : ''}, so likely incomplete. Not an official season record.` : ''}${rows.some(r => r.mv?.tp) ? ' Team points: 6 for a fall or forfeit, 5 technical fall, 4 major decision, 3 decision, tournaments included.' : ''}${mvR.length ? ` Takedowns and other scoring come only from matches with a Scoring button (${mvR.sort((a, b) => a.season.start - b.season.start).map(r => `${r.season.id}${r.lvl ? ' ' + r.lvl : ''}: ${r.mvN} match${r.mvN > 1 ? 'es' : ''}`).join(', ')}).` : ''}${tpNote(rows)}</p>`; };

  $app.innerHTML = `${crumbs('<a href="#/wrestlers">Wrestlers</a>', esc(w.name))}
  <div class="phead">${photoAvatar(PROFILE_PHOTOS[w.key], w.name, `<div class="avatar">${esc(initials(w.name))}</div>`)}<div><h1>${esc(w.name)}</h1>${hofTag(w) ? `<div>${hofTag(w).trim()}</div>` : ''}
    <div class="sub">${w.cls ? `Class of ${esc(w.cls)}` : 'Class year unknown'}${(() => { const wts = [...new Set(w.stats.map(s => s.weight).filter(Boolean))]; return wts.length ? ` · ${esc(wts.join(', '))} lbs` : ''; })()}</div></div></div>
  ${memLine(w.memorial)}${linkBtns(w.links)}
  ${w.coach ? `<p class="small" style="margin:6px 0 0">Also coached at ${esc(SCHOOL.name)}: <a href="#/c/${enc(w.coach.name)}">${esc([...new Set(Object.values(w.coach.levels || {}))].join(' / ') || 'Assistant')} coach ${esc(spans(w.coach.asst))} →</a></p>` : ''}
  ${noteBlock(w.note)}${aboutBlock(w.about)}
  ${BOTH_SIDES.has(w.key) ? (o => `<p class="small" style="margin:6px 0 0">Also wrestled in ${o.toLowerCase()} events: <a href="#/w/${enc(w.key)}" data-side="${o}">See ${esc(w.name)} on the ${o.toLowerCase()} side →</a></p>`)(SIDE === 'Girls' ? 'Boys' : 'Girls') : ''}
  <p class="small muted" style="margin:6px 0 0">Know something about ${esc(w.name)}? ${mailLink('Send a correction, record or photo', `About ${w.name}${w.cls ? ' (' + w.cls + ')' : ''}`)}</p>
  <div class="tiles">
    <div class="tile"><b>${hasOfficial ? recTile[0] : known.length ? record(...['W', 'L', 'T'].map(o => known.filter(m => m.outcome === o).length)) : '—'}</b><span>${hasOfficial ? recTile[1] : 'record (bouts on file)'}</span></div>
    <div class="tile"><b>${falls ?? (known.length ? known.filter(m => m.outcome === 'W' && m.rtype === 'Fall').length : '—')}</b><span>${falls == null && known.length ? 'falls (bouts on file)' : 'falls'}</span></div>
    ${(() => { // career total from season W-L-T when we have it; the bouts on file are a subset ("5 with details")
      const tot = w.stats.length && w.won != null && w.lost != null ? w.won + w.lost + (w.tied || 0) : 0;
      return tot >= w.bouts && tot ? `<div class="tile"><b>${tot}</b><span>career matches${w.bouts ? ` · ${w.bouts} with details` : ''}${w.videos ? ` · ${w.videos} on video` : ''}</span></div>`
        : `<div class="tile"><b>${w.bouts}</b><span>match${w.bouts === 1 ? '' : 'es'}${w.videos ? ` · ${w.videos} on video` : ''}</span></div>`; })()}
    <div class="tile"><b>${honorList(w.accolades).length}</b><span>honors</span></div>
  </div>
  ${(rr => rr.length ? `<h2>In the record book</h2><div class="rbranks">${rr.map(x => `<a class="award${x.rank <= 3 ? ' state' : ''}" href="#/records?t=${x.t}${x.lv && x.lv !== 'Varsity' ? '&lv=' + x.lv : ''}${x.rank > 10 ? '&n=' + (x.rank > 25 ? 50 : 25) : ''}&h=${enc(x.h)}&r=${x.rank}"><b>#${x.rank}</b> ${x.t === 'pins' ? `Fastest ${esc(x.lname === 'Varsity' ? 'varsity' : x.lname === 'Freshman' ? 'freshman' : 'JV / soph')} pin` : `${x.t === 'career' ? 'Career' : 'Single-season'} ${esc(x.h.toLowerCase())}`} · ${esc(String(x.v))}${x.est ? '<span class="est" title="from bouts on file only — likely incomplete">*</span>' : ''}${x.season ? ` <span class="muted">${esc(x.season.id)}</span>` : ''}</a>`).join('')}</div>${rr.some(x => x.est) ? '<p class="muted small">* from bouts on file only — likely incomplete</p>' : ''}` : '')(recordRanks(w))}
  ${w.accolades.length ? `<h2>Honors</h2><div>${honorList(w.accolades).sort((a, b) => honorRank(a.type) - honorRank(b.type)).map(a => `<a class="award${isState(a.type) ? ' state' : ''}" href="${awardHref(a.type)}" title="${esc([awardInfo(a.type)?.short, a.weeks ? a.weeks.join('; ') : ''].filter(Boolean).join(' — '))}">${honorIcon(a.type)} ${esc(a.type)}${a.notes ? ` · ${esc(a.notes)}` : ''} <span class="muted">${esc(a.season?.id || '')}</span></a>`).join('')}</div><p class="muted small" style="margin-top:6px"><a href="#/awards">What these honors mean →</a></p>` : ''}
  ${w.placings?.length ? `<h2>Tournament placings <span class="muted small">· ${w.placings.length}${(n => n ? ` · ${n} title${n > 1 ? 's' : ''}` : '')(w.placings.filter(p => p.place === 1).length)}</span></h2>
    ${plv.length > 1 ? `<div class="chips" id="plv" role="group" aria-label="Show placings at one level"><button class="chip on" data-l="" aria-pressed="true">All<span class="chip-rec">${w.placings.length}</span></button>${plv.map(l => `<button class="chip" data-l="${esc(l)}" aria-pressed="false">${esc(l)}<span class="chip-rec">${w.placings.filter(p => (p.e.level || 'Varsity') === l).length}</span></button>`).join('')}</div>` : ''}
    <div class="list" id="pls">${w.placings.map(p => `<a class="row" data-l="${esc(p.e.level || 'Varsity')}" href="#/e/${enc(p.e.id)}"><div class="main"><div class="title">${placeTxt(p.place, p.ptxt)}${p.weight ? ` <span class="muted small">${esc(wtTxt(p.weight))}</span>` : ''}${lvlTag(p.e, true)}</div><div class="sub">${esc(eTitle(p.e).replace(/\s*\((JV|Freshman|Sophomore)\)$/, ''))} · ${esc(p.e.season?.id || '')}</div></div>${CHEV}</a>`).join('')}</div>` : ''}
  ${wsViews.length ? `<h2>Season by season${wsViews.length === 1 && wsViews[0][0] !== 'Varsity' ? ` <span class="muted small">· ${esc(wsViews[0][0])}</span>` : ''}</h2>${wsViews.length > 1 ? `<div class="chips" id="wslv" role="group" aria-label="Show one level">${wsViews.map(([l], i) => `<button class="chip${i ? '' : ' on'}" data-i="${i}" aria-pressed="${!i}">${esc(l)}</button>`).join('')}</div>` : ''}${table('ws', [], [], 'season', 'asc')}<div id="wsnote"></div>` : ''}
  <h2>Matches${w.matches.length ? ` <span class="muted small">· ${w.matches.length}${(t => t > w.matches.length ? ` of ${t} on file` : '')(w.stats.length && w.won != null && w.lost != null ? w.won + w.lost + (w.tied || 0) : 0)}${w.videos && w.videos < w.matches.length ? ` · ${w.videos} on video` : ''}</span>` : ''}</h2>
  ${bySeason.size > 1 ? `<div class="chips" id="wsel" role="group" aria-label="Show one season"><button class="chip on" data-s="">All</button>${[...bySeason].map(([sid, ms]) => { const s = DB.seasons.get(sid), y = s ? schoolYr(w, s) : ''; return `<button class="chip" data-s="${esc(sid)}">${esc(sid)}${y ? ` · ${y}` : ''} <span class="muted small">${ms.length}</span></button>`; }).join('')}</div>` : ''}
  ${w.matches.length ? [...bySeason].map(([sid, ms]) => `<div class="sgrp" data-s="${esc(sid)}"><h3 style="margin-top:14px">${DB.seasons.has(sid) ? sLink(DB.seasons.get(sid)) + yrTag(w, DB.seasons.get(sid)) : esc(sid)} <span class="muted small">· ${ms.length}</span></h3>
    <div class="list">${ms.map(m => matchRow(m, { v: true }).replace('<div class="row match"', `<div class="row match" ${m.id === hl ? 'id="hl" style="background:var(--gold-soft)"' : ''}`)).join('')}</div></div>`).join('')
    : '<div class="card empty">No individual matches recorded for this wrestler yet.</div>'}
  ${w.clips?.length ? `<h2>Video clips <span class="muted small">· ${w.clips.length} · awards &amp; more</span></h2><div class="list">${w.clips.map(m => matchRow(m)).join('')}</div>` : ''}`;

  // season picker for long match lists: one season at a time, or All.
  // Opens on the most recent season, or on the season of a linked match (?m=), or the one in the URL (?y=, so Back returns to it)
  const wsel = document.getElementById('wsel');
  if (wsel) {
    const pick = (b, save) => {
      wsel.querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b));
      document.querySelectorAll('.sgrp').forEach(g => { g.hidden = !!b.dataset.s && g.dataset.s !== b.dataset.s; });
      if (save) history.replaceState(history.state, '', `#/w/${enc(w.key)}?y=${enc(b.dataset.s || 'all')}`);
    };
    wsel.onclick = e => { const b = e.target.closest('button'); if (b) pick(b, true); };
    const hlSeason = hl && w.matches.find(m => m.id === hl)?.event?.season?.id, y = params.get('y'), btns = [...wsel.querySelectorAll('button')];
    pick((hlSeason && btns.find(b => b.dataset.s === hlSeason)) || (y && btns.find(b => b.dataset.s === (y === 'all' ? '' : y))) || btns.at(-1), false);
  }
  const drawWs = i => {
    const [name, rows] = wsViews[i], varsity = name === 'Varsity', has = k => rows.some(r => r[k] != null);
    const tb = document.getElementById('ws'); tb.dataset.sort = 'season'; tb.dataset.dir = 'asc';
    // Total row (John 2026-12-18): sums of the seasons shown; * when any season in it is counted from bouts on file, ≥ when a team-points season is a minimum
    // a season listed twice (two weights) where one line is counted from the bouts on file repeats the same bouts: count each season once
    const sk = r => (r.season?.id || '') + '|' + (r.lvl || ''), tRows = rows.filter((r, i) => !r.est || !rows.some((o, j) => j !== i && sk(o) === sk(r) && (!o.est && !blankStat(o) || o.est && j < i)));
    const tsum = (f, star) => { const v = tRows.map(f).filter(x => x != null); return v.length ? v.reduce((a, b) => a + b, 0) + (tRows.some(r => f(r) != null && star(r)) ? EST : '') : '<span class="muted">—</span>'; };
    const rr = tRows.filter(r => !blankStat(r)), tRec = rr.length ? record(sumN(rr, 'won') || 0, sumN(rr, 'lost') || 0, sumN(rr, 'tied') || null) + (rr.some(r => r.est) ? EST : '') : '<span class="muted">—</span>';
    const tMv = k => tsum(k === 'nf' ? nfPts : r => r[k], r => r.mv?.[k] || r.est && k === 'falls');
    const tTp = (v => tRows.some(r => r.tp != null && r.tpMin) ? `<span title="${TP_MIN_NOTE}">≥${v}</span>` : v)(tsum(r => r.tp, r => r.mv?.tp));
    const cols = [
      { k: 'season', h: 'Season', v: r => r.season?.start || 0, html: r => sLink(r.season), cls: 'lead' },
      ...(name === 'All' ? [{ k: 'lvl', h: 'Level', v: r => r.lvl ? SUB_LVLS.indexOf(r.lvl) + 1 : 0, html: r => esc(r.lvl || 'Varsity') }] : []),
      { k: 'yr', h: 'Yr', v: r => YEARS.indexOf(schoolYr(w, r.season)), html: r => schoolYr(w, r.season) || '—' },
      { k: 'wt', h: 'Wt', v: r => num(r.weight), html: r => esc(r.weight), num: 1 },
      { k: 'rec', h: 'Record', v: r => r.won, html: r => (r.lvl && blankStat(r) ? (r.unk ? '' : '<span class="muted">—</span>') : record(r.won, r.lost, r.tied) + (r.est ? EST : '')) + (r.unk ? `<span class="ws-unk">${blankStat(r) ? '' : '+ '}${r.unk} no result</span>` : ''), num: 1 },
      { k: 'falls', h: 'Falls', v: r => r.falls, html: r => r.falls == null ? '<span class="muted">—</span>' : r.falls + (r.est || r.mv?.falls ? EST : ''), num: 1 },
      ...(varsity || has('td') ? [{ k: 'td', h: 'TD', v: r => r.td, html: mvCell('td'), num: 1 }] : []),
      ...[['esc', 'Esc'], ['rev', 'Rev']].filter(([k]) => has(k)).map(([k, h]) => ({ k, h, v: r => r[k], html: mvCell(k), num: 1 })),
      ...(rows.some(r => nfPts(r) != null) ? [{ k: 'nf', h: 'NF Pts', v: nfPts, html: mvCell('nf'), num: 1 }] : []),
      ...(varsity || has('tp') ? [{ k: 'tp', h: 'Team Pts', v: r => r.tp, html: mvCell('tp'), num: 1 }] : []),
      ...(varsity || has('pts') ? [{ k: 'pts', h: 'Total Pts', v: r => r.pts, html: mvCell('pts'), num: 1, cls: rows.some(r => r.mvN) ? '' : 'hide-m' }] : []),
    ];
    const foot = { season: 'Total', rec: tRec, falls: tsum(r => r.falls, r => r.est || r.mv?.falls), td: tMv('td'), esc: tMv('esc'), rev: tMv('rev'), nf: tMv('nf'), tp: tTp, pts: tMv('pts') };
    cols.forEach(c => c.foot = foot[c.k]);
    fillTable('ws', cols, rows, rows.length > 1);
    document.getElementById('wsnote').innerHTML = wsNote(rows) + (ps => ps.length ? `<p class="muted small" style="margin-top:6px"><b>Pins counted from the old quickest-pins lists:</b> ${ps.map(q => `${esc(q.seasonTxt)} ${esc(q.level)}, ${esc(q.time)}${q.school ? ' vs. ' + esc(q.school) : ''}${q.date ? ' on ' + esc(fmtDate(q.date)) : ''}${w.matches.some(m => q.date && +(m.event?.date || 0) === +q.date && subLvl(m.event.level) === subLvl(q.level) && !m.outcome && !m.oppSchool && !m.event.opp) ? ' (may be one of that day’s “no result” videos)' : ''}`).join(' · ')}.</p>` : '')(rows.flatMap(r => r.qpins || [])) + (rows.some(r => r.unk) ? `<p class="muted small" style="margin-top:6px">“No result” means the match is on file (usually a video) but nobody has written down who won. Know one? ${mailLink('Tell us', `Match results: ${w.name}`)}</p>` : '');
  };
  if (wsViews.length) drawWs(0);
  const plvEl = document.getElementById('plv');
  if (plvEl) plvEl.onclick = e => { const b = e.target.closest('button'); if (!b) return;
    plvEl.querySelectorAll('button').forEach(x => { x.classList.toggle('on', x === b); x.setAttribute('aria-pressed', x === b); });
    document.querySelectorAll('#pls .row').forEach(x => { x.style.display = !b.dataset.l || x.dataset.l === b.dataset.l ? '' : 'none'; }); };
  const wslv = document.getElementById('wslv');
  if (wslv) wslv.onclick = e => { const b = e.target.closest('button'); if (!b) return;
    wslv.querySelectorAll('button').forEach(x => { x.classList.toggle('on', x === b); x.setAttribute('aria-pressed', x === b); }); drawWs(+b.dataset.i); };
  if (hl) document.getElementById('hl')?.scrollIntoView({ block: 'center' });
}

// Seasons and Tournaments are two views of the same schedule, so they share one switch
const seasonSeg = on => `<div class="seg"><a href="#/seasons"${on === 's' ? ' class="on"' : ''}>By season</a><a href="#/t"${on === 't' ? ' class="on"' : ''}>By tournament</a></div>`;
/* Seasons: one line per season under decade headings by the season's END year, like class years and IHSA state meets (John 2026-12-18), newest or oldest first,
 * "Find a year" (1997 or 97 = the 1996-97 season) and "My class" (highlights that class's four seasons). */
const pl = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
function seasonRec(s) {
  const m = (s.dual || '').match(/Won (\d+), Lost (\d+)(?:, Tied (\d+))?/i);
  if (m) return { w: +m[1], l: +m[2], t: +(m[3] || 0) };
  const d = s.events.filter(e => e.type === 'Dual' && e.level === 'Varsity'), c = k => d.filter(e => e.result === k).length;
  return c('W') + c('L') + c('T') ? { w: c('W'), l: c('L'), t: c('T'), est: true } : null;
}
function pageSeasons(params) {
  const store = (k, v) => { try { localStorage.setItem(k, v); } catch (e) {} };
  const get = k => { try { return localStorage.getItem(k) || ''; } catch (e) { return ''; } };
  let order = get('seasonOrder') === 'old' ? 'old' : 'new', cls = get('myClass');
  const yrs = DB.seasonList.map(s => s.start).filter(Boolean), lo = Math.min(...yrs) + 1, hi = Math.max(...yrs) + 4;
  const classOpts = Array.from({ length: hi - lo + 1 }, (_, i) => hi - i).map(y => `<option${String(y) === cls ? ' selected' : ''}>${y}</option>`).join('');
  $app.innerHTML = `<h1>Seasons</h1>${seasonSeg('s')}
    <div class="sl-tools"><div class="searchbox"><input id="sfind" type="search" inputmode="numeric" placeholder="Find a year: 1997" autocomplete="off"></div>
      <div class="seg sl-order" id="sord"><button type="button" data-o="new">Newest first</button><button type="button" data-o="old">Oldest first</button></div>
      <label class="sl-cls">My class <select id="scls"><option value="">—</option>${classOpts}</select></label></div>
    <div class="chips" id="dec"></div><div id="sl"></div>
    <p class="muted small" id="slnote" style="margin-top:10px"></p>
    ${SCHOOL.partner?.seasonsNote && SIDE !== 'Girls' ? `<p class="muted small" style="margin-top:14px">${esc(SCHOOL.partner.seasonsNote)} <a href="${esc(SCHOOL.partner.url)}#/seasons">${esc(SCHOOL.partner.name)} archive →</a></p>` : ''}`;
  const yrOf = s => { if (!cls || !s.start) return ''; return ['Senior', 'Junior', 'Sophomore', 'Freshman'][+cls - s.start - 1] || ''; };
  const line = s => {
    const r = seasonRec(s), y = yrOf(s), nDuals = r?.est ? r.w + r.l + r.t : 0;
    const bouts = s.events.reduce((n, e) => n + eBouts(e).length, 0), vids = s.events.reduce((n, e) => n + e.matches.filter(m => isBout(m) && m.video?.url).length, 0);
    const rest = [bouts ? pl(bouts, 'bout') : '', vids ? `<span title="Bouts with video">🎥 ${vids}</span>` : '', s.accolades.length ? `<span title="Honors">🏅 ${honorList(s.accolades).length}</span>` : ''].filter(Boolean).join(' · ');
    const extra = (s.events.length ? `<span${rest ? ' class="xe"' : ''}>${pl(s.events.length, 'event')}${rest ? ' · ' : ''}</span>` : '') + rest;
    return `<a class="srow${y ? ' mine' : ''}" id="sy${s.start}" href="#/s/${enc(s.id)}"><span class="sy">${esc(s.id)}${y ? `<small>${y}</small>` : ''}</span>
      <span class="sc">${s.coach ? `<span class="cw">Coach </span>${esc(s.coach)}` : ''}</span>
      <span class="sr${r ? '' : ' none'}"${r ? ` aria-label="Won ${r.w}, Lost ${r.l}${r.t ? ', Tied ' + r.t : ''}"` : ''}${r?.est ? ` title="Counted from the ${pl(nDuals, 'dual')} on file"` : ''}>${r ? `<span class="w">${r.w}</span>-<span class="l">${r.l}</span>${r.t ? '-' + r.t : ''}${r.est ? '*' : ''}` : ''}</span>
      <span class="sx">${extra}</span>${CHEV}</a>`;
  };
  const draw = () => {
    const list = order === 'old' ? [...DB.seasonList] : [...DB.seasonList].reverse(), decs = [...new Set(list.map(s => decadeOf(s.start + 1)))];
    document.getElementById('dec').innerHTML = decs.map(d => `<button class="chip" type="button" data-d="${d}">${d}s</button>`).join('');
    document.getElementById('sl').innerHTML = decs.map(d => { const ss = list.filter(s => decadeOf(s.start + 1) === d), rs = ss.map(seasonRec).filter(Boolean), sum = k => rs.reduce((n, r) => n + r[k], 0);
      return `<div class="sdec" id="sd${d}"><h2>${d}s</h2><span class="muted small">${pl(ss.length, 'season')}${rs.length ? ` · duals ${record(sum('w'), sum('l'), sum('t'))}` : ''}</span></div><div class="list slist">${ss.map(line).join('')}</div>`; }).join('');
    document.getElementById('slnote').textContent = list.some(s => seasonRec(s)?.est) ? '* No season record entered yet; counted from the varsity duals on file, so it may be incomplete.' : '';
    document.querySelectorAll('#sord button').forEach(b => b.classList.toggle('on', b.dataset.o === order));
  };
  const flash = el => { if (!el) return; el.scrollIntoView({ block: 'center', behavior: 'smooth' }); el.classList.remove('flash'); void el.offsetWidth; el.classList.add('flash'); };
  document.getElementById('sord').onclick = e => { const o = e.target.closest('button')?.dataset.o; if (!o || o === order) return; order = o; store('seasonOrder', o); draw(); };
  document.getElementById('scls').onchange = e => { cls = e.target.value; store('myClass', cls); draw(); flash(document.querySelector('.srow.mine')); };
  document.getElementById('dec').onclick = e => { const d = e.target.closest('button')?.dataset.d; if (d) document.getElementById('sd' + d)?.scrollIntoView({ behavior: 'smooth' }); };
  document.getElementById('sfind').oninput = e => { let v = e.target.value.replace(/\D/g, ''); if (v.length === 2) v = (+v > 50 ? '19' : '20') + v; if (v.length !== 4) return;
    const s = DB.seasonList.find(x => x.start + 1 === +v) || DB.seasonList.find(x => x.start === +v); if (s) flash(document.getElementById('sy' + s.start)); };
  draw();
  const d = params.get('d'); if (d) requestAnimationFrame(() => document.getElementById('sd' + d)?.scrollIntoView());
}

/* Profile photos on wrestler pages, keyed "Name (ClassOf)": [square crop, full-size photo, credit]. Tap to enlarge. */
const listAvatar = (p, name, style = '') => p ? `<div class="avatar lphoto"><img src="${esc(p[0])}" alt="" loading="lazy"></div>` : `<div class="avatar"${style}>${esc(initials(name))}</div>`;
const photoAvatar = (p, name, fallback) => p ? `<a class="avatar pphoto" href="${esc(p[1])}" data-lb data-cap="${esc(name + ' · ' + p[2])}"><img src="${esc(p[0])}" alt="${esc(name)}"></a>` : fallback;

const capLink = (s, raw) => {
  const [txt, key] = raw.split('=');
  if (key?.[0] === '@') return DB.coaches.has(key.slice(1)) ? `<a href="#/c/${enc(key.slice(1))}">${esc(txt)}</a>` : esc(txt);
  let w = key ? DB.wrestlers.get(formerKey(key)) || DB.wrestlers.get(key) : null;
  if (!w && !/^(mr\.|coach)|manager/i.test(txt)) {
    const m = txt.match(/^([A-Z])\.\s+(.+)$/);
    if (m) {
      const pool = [...new Set(s.stats.map(r => r.w).concat(s.events.flatMap(e => e.matches.map(x => x.w))))].filter(Boolean);
      const hits = pool.filter(x => { const n = x.name.split(/\s+/); return n[n.length - 1].toLowerCase() === m[2].toLowerCase() && n[0][0] === m[1]; });
      if (hits.length === 1) w = hits[0];
      // the caption uses a name we have since corrected ("J. Stengl"): whoever had that name, if they were on this team
      else if (!hits.length) { const was = new Set([...FORMER.keys()].filter(k => k.replace(/ \(.*$/, '').replace(/^(\w)\S*/, '$1.') === txt).map(k => DB.wrestlers.get(formerKey(k)))), h = pool.filter(x => was.has(x)); if (h.length === 1) w = h[0]; }
    }
  }
  return w ? wLink(w).replace(/>[^<]*<\/a>$/, `>${esc(txt)}</a>`) : esc(txt);
};
const capHtml = (s, label) => { const rows = TEAM_CAPTIONS[s.id]?.[label]; return rows ? rows.map(([r, ns]) => `<div><b>${esc(r)}:</b> ${ns.map(n => capLink(s, n)).join(', ')}</div>`).join('') : ''; };
// team photos whose caption names this coach ("…=@Coach Name"), newest first
const seasonPhotoList = s => (s?.photo || '').split(/\s*[;\n]\s*/).filter(Boolean).map((x, j) => { const m = x.match(/^([^:]{1,30}):\s*(?!\/\/)(.+)$/); return m && !/^https?$/i.test(m[1]) ? { label: m[1].trim(), url: m[2].trim() } : { label: j ? 'Photo ' + (j + 1) : 'Varsity', url: x.trim() }; });
// team photo credit for one chip: SEASON_PHOTOS[id].teamBy[label] overrides the season's .team
const teamCredit = (id, label) => SEASON_PHOTOS[id]?.teamBy?.[label] || SEASON_PHOTOS[id]?.team || '';
const teamCreditHtml = (id, label) => { const c = teamCredit(id, label); return `Team photo courtesy of ${esc(/^\d{4}/.test(c) ? 'the ' + c : c)} · tap to enlarge`; };
const coachTeamPhotos = name => Object.entries(TEAM_CAPTIONS).flatMap(([id, labels]) => Object.entries(labels)
  .filter(([, rows]) => rows.some(([, ns]) => ns.some(n => n.endsWith('=@' + name))))
  .map(([label]) => { const s = DB.seasons.get(id), p = seasonPhotoList(s).find(x => x.label === label); return p ? { id, label, url: p.url, src: teamCredit(id, label) } : null; })).filter(Boolean).sort((a, b) => b.id.localeCompare(a.id));
// each photo: [file, caption, credit (optional, defaults to the season's source)]
const seasonGallery = id => {
  const g = SEASON_PHOTOS[id]; if (!g?.items.length) return '';
  const cr = it => it[2] || g.source, credits = [...new Set(g.items.map(cr))];
  return `<h2>Photos</h2><div class="ygal">${g.items.map(it => `<a href="${esc(it[0])}" data-lb data-cap="${esc(it[1] + ' · ' + cr(it))}"><img src="${esc(it[0])}" alt="${esc(it[1])}" loading="lazy"><span>${esc(it[1])}</span></a>`).join('')}</div>
    <p class="muted small">Photos courtesy of ${credits.map(c => esc(/^\d{4}/.test(c) ? 'the ' + c : c)).join('; ')}. Tap a photo to see it full size.</p>`;
};

/* Photo viewer: tap a [data-lb] photo to open it full screen on the page. Back (or ✕, or tapping outside) closes it;
   ‹ › / arrow keys / swiping move between the page's photos. Opening adds one history entry so Back just closes it. */
const lb = { el: null, list: [], i: 0 };
function lbShow() {
  const p = lb.list[lb.i]; if (!p) return;
  lb.el.querySelector('img').src = p.src; lb.el.querySelector('img').alt = p.cap;
  lb.el.querySelector('.lb-cap').textContent = p.cap + (lb.list.length > 1 ? `  (${lb.i + 1} of ${lb.list.length})` : '');
  lb.el.querySelectorAll('.lb-nav').forEach(b => b.hidden = lb.list.length < 2);
}
function lbOpen(a) {
  const all = [...document.querySelectorAll('[data-lb]')];
  lb.list = all.map(x => ({ src: x.getAttribute('href') || x.getAttribute('src'), cap: x.dataset.cap || x.alt || '' })); lb.i = all.indexOf(a);
  if (!lb.el) {
    lb.el = document.createElement('div'); lb.el.className = 'lb'; lb.el.setAttribute('role', 'dialog'); lb.el.setAttribute('aria-label', 'Photo viewer');
    lb.el.innerHTML = '<button class="lb-x" aria-label="Close">✕</button><button class="lb-nav lb-prev" aria-label="Previous photo">‹</button><figure><img alt=""><figcaption class="lb-cap"></figcaption></figure><button class="lb-nav lb-next" aria-label="Next photo">›</button>';
    document.body.appendChild(lb.el);
    const step = d => { lb.i = (lb.i + d + lb.list.length) % lb.list.length; lbShow(); };
    lb.el.addEventListener('click', e => { if (e.target.closest('.lb-prev')) step(-1); else if (e.target.closest('.lb-next')) step(1); else if (!e.target.closest('img')) history.back(); });
    let x0 = null; lb.el.addEventListener('touchstart', e => { x0 = e.touches[0].clientX; }, { passive: true });
    lb.el.addEventListener('touchend', e => { if (x0 == null) return; const dx = e.changedTouches[0].clientX - x0; x0 = null; if (Math.abs(dx) > 50 && lb.list.length > 1) step(dx < 0 ? 1 : -1); });
    document.addEventListener('keydown', e => { if (!document.body.classList.contains('lb-open')) return; if (e.key === 'Escape') history.back(); else if (e.key === 'ArrowLeft') step(-1); else if (e.key === 'ArrowRight') step(1); });
  }
  lbShow(); document.body.classList.add('lb-open'); history.pushState({ lb: 1 }, '', location.href);
}
document.addEventListener('click', ev => { const a = ev.target.closest('[data-lb]'); if (!a) return; ev.preventDefault(); lbOpen(a); });
window.addEventListener('popstate', () => document.body.classList.remove('lb-open'));

function pageSeason(id) {
  const s = DB.seasons.get(id); if (!s) return notFound();
  const i = DB.seasonList.indexOf(s), prev = DB.seasonList[i - 1], next = DB.seasonList[i + 1];
  const LEVEL_ORDER = ['Varsity', 'JV', 'Sophomore', 'Freshman'];
  const rank = l => { const i = LEVEL_ORDER.indexOf(l); return i < 0 ? 99 : i; };
  const levels = [...new Set(s.events.map(e => e.level))].sort((a, b) => rank(a) - rank(b));
  const honors = new Map(); for (const a of honorList(s.accolades).sort((a, b) => honorRank(a.type) - honorRank(b.type))) { if (!honors.has(a.type)) honors.set(a.type, []); honors.get(a.type).push(a.n > 1 ? { ...a.w, xN: a.n } : a.w); }
  const TORD = ['State', 'Sectional', 'Regional', 'District'];
  const titles = s.events.filter(e => e.level === 'Varsity' && e.type === 'Tournament' && +e.place === 1)
    .map(e => { const m = (e.name || '').match(/IHSA (State|Sectional|Regional|District)/i); return m ? { lvl: m[1][0].toUpperCase() + m[1].slice(1).toLowerCase(), e } : null; })
    .filter(Boolean).sort((a, b) => TORD.indexOf(a.lvl) - TORD.indexOf(b.lvl))
    .map(x => `<a class="title-chip" href="#/e/${enc(x.e.id)}">🏆 IHSA ${x.lvl} Champions</a>`);
  if (s.confPlace === 1 || /^(1st|champ)/i.test(s.conf || '')) titles.push(`<span class="title-chip">🏆 ${esc(confShort(s.confName || '') || 'Conference')} Champions</span>`);
  // Team Photo URL: one photo, or several as "Varsity: photos/a.jpg; JV: photos/b.jpg" (first is shown; chips switch)
  // individual stats: Season_Stats rows; a blank row (no record) or a varsity wrestler with bouts but no row gets a partial record from bouts on file (*)
  const boutWt = w => { const c = new Map(); for (const m of w.matches) if (m.event?.season === s && m.event.level === 'Varsity' && m.weight) c.set(m.weight, (c.get(m.weight) || 0) + 1); return [...c].sort((a, b) => b[1] - a[1])[0]?.[0] || ''; };
  // Season_Stats Level → its own table, never mixed (John 2026-12-12): blank/Varsity, JV / Soph, Frosh-Soph, Freshman (same groups as wrestler pages)
  const statRows = s.stats.map(r => { const lvl = subLvl(r.level) || undefined; if (r.typed) r = { ...r.typed }; if (lvl) r = { ...r, lvl };
    if (!blankStat(r)) return r; const t = boutTally(r.w, s, lvl); return t.n ? { ...r, weight: r.weight || boutWt(r.w), won: t.won, lost: t.lost, tied: t.tied || null, falls: t.falls, est: true } : r; });
  const listed = new Set(s.stats.filter(r => !subLvl(r.level)).map(r => r.w));
  for (const w of new Set(s.events.filter(e => e.level === 'Varsity').flatMap(e => e.matches.map(m => m.w)).filter(w => w && !listed.has(w)))) {
    const t = boutTally(w, s); if (t.n) statRows.push({ w, season: s, weight: boutWt(w), won: t.won, lost: t.lost, tied: t.tied || null, falls: t.falls, est: true });
  }
  for (let i = 0; i < statRows.length; i++) statRows[i] = withMoves(statRows[i]);
  const ssGroups = [['v', 'Varsity', ''], ['j', 'JV', 'JV'], ['so', 'Sophomore', 'Sophomore'], ['fs', 'Frosh-Soph', 'Frosh-Soph'], ['f', 'Freshman', 'Freshman']]
    .map(([id, l, k]) => [id, l, statRows.filter(r => (r.lvl || '') === k)]).filter(g => g[2].length);
  const starNote = rows => rows.some(r => r.est || r.mv || r.tpMin) ? `<p class="muted small" style="margin-top:6px">${rows.some(r => r.est || r.mv) ? '* Counted from the bouts on file only (newspaper and other sources), so likely incomplete. Not an official season record.' : ''}${tpNote(rows)}</p>` : '';
  // lower-level dual records from the results on file (varsity's official record is the big tile)
  const lvRec = l => { if (l === 'Varsity') return ''; const d = s.events.filter(e => e.level === l && e.type === 'Dual'), c = o => d.filter(e => e.result === o).length; return c('W') + c('L') + c('T') ? `${c('W')}-${c('L')}${c('T') ? '-' + c('T') : ''}` : ''; };
  const photos = (s.photo || '').split(/\s*[;\n]\s*/).filter(Boolean).map((x, j) => { const m = x.match(/^([^:]{1,30}):\s*(?!\/\/)(.+)$/); return m && !/^https?$/i.test(m[1]) ? { label: m[1].trim(), url: bustUrl(m[2].trim()) } : { label: j ? 'Photo ' + (j + 1) : 'Varsity', url: bustUrl(x.trim()) }; });
  $app.innerHTML = `${crumbs('<a href="#/seasons">Seasons</a>', esc(s.id))}
  <h1>${esc(s.id)} Season</h1>
  <div class="muted">${[s.team ? esc(s.team) : '', s.coach ? 'Head coach ' + cLink(s.coach) : '',
    s.staff?.length ? s.staff.map(x => `${esc(x.level || 'Assistant')} ${cLink(x.coach.name)}`).join(' · ')
      : s.assistants ? 'Assistants: ' + s.assistants.split(/,/).map(cLink).join(', ') : ''].filter(Boolean).join(' · ')}</div>
  ${titles.length ? `<div class="titles">${titles.join('')}</div>` : ''}
  ${photos.length ? `<div class="tphotos">${photos.length > 1 ? `<div class="chips" id="ph">${photos.map((p, j) => `<button class="chip ${j ? '' : 'on'}" data-p="${j}">${esc(p.label)}</button>`).join('')}</div>` : ''}<img id="phimg" data-lb src="${esc(photos[0].url)}" alt="${esc(s.id)} ${esc(photos[0].label)} team photo"><div id="phcap" class="phcap small">${capHtml(s, photos[0].label)}</div>${teamCredit(s.id, photos[0].label) ? `<div id="phcr" class="muted small" style="margin-top:4px">${teamCreditHtml(s.id, photos[0].label)}</div>` : ''}</div>` : ''}
  <div class="tiles" style="margin-top:14px">
    <div class="tile"><b>${esc(s.dual || (() => { const d = s.events.filter(e => e.type === 'Dual' && e.level === 'Varsity'); const c = o => d.filter(e => e.result === o).length; return c('W') + c('L') + c('T') ? record(c('W'), c('L'), c('T')) : '—'; })())}</b><span>dual record</span></div>
    <div class="tile"><b>${esc(s.conf || (s.confPlace ? `${ordinal(s.confPlace)} of ${s.standings.length}` : s.confRec ? record(s.confRec.w, s.confRec.l, s.confRec.t) : '—'))}</b><span>${s.confPlace || s.conf ? 'conference finish' : s.confRec ? 'conference record' : 'conference finish'}${s.confName ? ' · ' + esc(confShort(s.confName)) : ''}${s.confPlace && s.confRec ? ' · ' + record(s.confRec.w, s.confRec.l, s.confRec.t) : ''}</span></div>
    <div class="tile"><b>${s.events.length}</b><span>events</span></div>
    <div class="tile"><b>${s.events.reduce((n, e) => n + eBouts(e).length, 0)}</b><span>bouts recorded</span></div>
  </div>
  ${s.lowRecs?.length ? `<p class="small" style="margin:10px 0 0"><span class="muted">Other levels:</span> ${s.lowRecs.slice().sort((a, b) => ['jv', 'sophomore', 'freshman / sophomore', 'freshman'].indexOf(a.level.toLowerCase()) - ['jv', 'sophomore', 'freshman / sophomore', 'freshman'].indexOf(b.level.toLowerCase())).map(x => `${esc(x.level)} <b>${esc(x.rec.replace(/^Won (\d+), Lost (\d+)(?:, Tied (\d+))?$/, (m, w, l, t) => record(+w, +l, +(t || 0))))}</b>`).join(' · ')}</p>` : ''}
  ${s.recap ? `<div class="card" style="margin-top:12px">${esc(s.recap)}${(s.recapSrc || RECAP_SOURCES[s.id]) ? `<div class="muted small" style="margin-top:6px">Summary based on the ${esc(s.recapSrc || RECAP_SOURCES[s.id])}; quoted words are the yearbook's.</div>` : ''}</div>` : ''}
  ${honors.size ? `<h2>Honors</h2><div class="grid cols-2">${[...honors].map(([t, ws]) => `<div class="card"><h3><a href="${awardHref(t)}" style="color:inherit" title="${esc(awardInfo(t)?.short || '')}">${honorIcon(t)} ${esc(t)}</a></h3>${ws.map(x => wLink(x) + (x.xN ? ` <span class="muted small">×${x.xN}</span>` : '') + (schoolYr(x, s) ? ` <span class="muted small">${schoolYr(x, s)}</span>` : '')).join(', ')}</div>`).join('')}</div>` : ''}
  ${seasonGallery(s.id)}
  ${s.standings?.length > 1 ? `<h2>Conference · ${esc(s.confName || '')}</h2>${s.standings.some(x => x.w != null) ? `<div class="list">${s.standings.map(x => {
      const nwRow = x.school === SCHOOL.name, rec = nwRow && s.confRec ? s.confRec : x;
      const name = DB.opps.has(x.school) ? `<a href="#/o/${enc(x.school)}">${esc(x.school)}</a>` : esc(x.school);
      // same look as tournament team standings: tinted row + left bar + colored place/record for our school
      return `<div class="row${nwRow ? ' nw-row' : ''}"><div class="main"><div class="title">${x.place ? `<span class="muted nw-hl">${esc(ordinal(x.place))}</span> ` : ''}${nwRow ? '<b>' + esc(SCHOOL.name) + '</b>' : name}</div><div class="sub">${esc(x.city || '')}</div></div><b class="nw-hl">${rec.w != null ? record(rec.w, rec.l, rec.t || 0) : '<span class="muted">—</span>'}</b></div>`; }).join('')}</div>`
    : `<p class="muted">Members: ${s.standings.map(x => x.school === SCHOOL.name ? '<b>' + esc(SCHOOL.name) + '</b>' : DB.opps.has(x.school) ? `<a href="#/o/${enc(x.school)}">${esc(x.school)}</a>` : esc(x.school)).join(', ')}${s.confRec ? ` · ${esc(SCHOOL.name)} ${record(s.confRec.w, s.confRec.l, s.confRec.t)} in conference duals` : ''}</p>`}` : ''}
  <h2>Schedule &amp; results</h2>
  ${levels.length > 1 ? `<div class="chips" id="lv">${levels.map((l, j) => `<button class="chip ${j ? '' : 'on'}" data-l="${esc(l)}">${esc(l)}${lvRec(l) ? `<span class="chip-rec">${lvRec(l)}</span>` : ''}</button>`).join('')}</div>` : ''}
  <div class="list" id="ev"></div>
  ${ssGroups.length ? `<h2>Individual stats</h2>${ssGroups.length > 1 ? `<div class="chips" id="sslv">${ssGroups.map(([id, l, rows], j) => `<button class="chip${j ? '' : ' on'}" data-s="${id}">${l}<span class="chip-rec">${rows.length}</span></button>`).join('')}</div>` : ''}` : ''}
  ${ssGroups.map(([id, , rows], j) => `<div id="ss${id}"${j ? ' hidden' : ''}>${table('sst' + id, [], [], 'won')}${starNote(rows)}</div>`).join('')}
  <div class="pager">${prev ? `<a class="btn ghost" href="#/s/${enc(prev.id)}">‹ ${esc(prev.id)}</a>` : '<span></span>'}${next ? `<a class="btn ghost" href="#/s/${enc(next.id)}">${esc(next.id)} ›</a>` : ''}</div>`;
  const drawEv = lvl => { const ev = s.events.filter(e => !lvl || e.level === lvl); document.getElementById('ev').innerHTML = ev.map(e => eventRow(e)).join('') || '<div class="empty">No events recorded.</div>'; };
  drawEv(levels.length > 1 ? levels[0] : null);
  const ph = document.getElementById('ph');
  if (ph) ph.onclick = e => { const j = e.target.dataset.p; if (j == null) return; ph.querySelectorAll('.chip').forEach(c => c.classList.toggle('on', c === e.target)); const img = document.getElementById('phimg'); img.src = photos[j].url; img.alt = `${s.id} ${photos[j].label} team photo`; document.getElementById('phcap').innerHTML = capHtml(s, photos[j].label); const cr = document.getElementById('phcr'); if (cr) cr.innerHTML = teamCreditHtml(s.id, photos[j].label); };
  const lv = document.getElementById('lv');
  if (lv) lv.onclick = e => { const b = e.target.closest('[data-l]'); if (!b) return; lv.querySelectorAll('.chip').forEach(c => c.classList.toggle('on', c === b)); drawEv(b.dataset.l); };
  const ssCols = [
    { k: 'name', h: 'Wrestler', v: r => r.w.name, html: r => wLink(r.w), cls: 'lead' },
    { k: 'yr', h: 'Yr', v: r => YEARS.indexOf(schoolYr(r.w, s)), html: r => schoolYr(r.w, s) || '—' },
    { k: 'wt', h: 'Wt', v: r => num(r.weight), html: r => esc(r.weight), num: 1 },
    { k: 'won', h: 'Record', v: r => r.won, html: r => record(r.won, r.lost, r.tied) + (r.est ? '<span class="est" title="from bouts on file only — likely incomplete">*</span>' : ''), num: 1 },
    { k: 'falls', h: 'Falls', v: r => r.falls, html: r => r.falls == null ? '<span class="muted">—</span>' : r.falls + (r.est || r.mv?.falls ? STAR : ''), num: 1 },
    { k: 'td', h: 'TD', v: r => r.td, html: mvCell('td'), num: 1 },
    { k: 'tp', h: 'Team Pts', v: r => r.tp, html: mvCell('tp'), num: 1 },
    { k: 'pts', h: 'Total', v: r => r.pts, html: mvCell('pts'), num: 1, cls: 'hide-m' },
  ];
  for (const [id, , rows] of ssGroups) fillTable('sst' + id, id === 'v' ? ssCols : ssCols.slice(0, 5), rows);
  const sslv = document.getElementById('sslv');
  if (sslv) sslv.onclick = e => { const b = e.target.closest('[data-s]'); if (!b) return; sslv.querySelectorAll('.chip').forEach(c => c.classList.toggle('on', c === b)); for (const [id] of ssGroups) document.getElementById('ss' + id).hidden = b.dataset.s !== id; };
}

/* Team points in a dual, counted from the bouts on file (John, 2026-12-11: "just want to see the points add up").
 * Fall / forfeit / injury default / DQ = 6, tech fall = 5, major decision = 4, decision (incl. OT, SV, RD) = 3, draw = 2 each.
 * Only from 1975-76 on: earlier seasons used other values (e.g. a fall was 5). A bout whose result type is blank
 * counts as unknown, so the running score stops there and the total says how many are missing.
 * Running score follows the page's bout order, which may not be the real order when Start_Weight isn't known. */
// bracket order of a round name; no round listed = early (same order the tournament bout lists use)
const ROUND_ORDER = ['pigtail', '1st round', '2nd round', 'quarter-finals', 'semi-finals', 'consolation', 'consolation semi-finals', 'consolation finals', '1st place match', '3rd place match', '5th place match'];
// "Early Round" = a bout known to come before every named round (e.g. "pinned his first two opponents") but not which round
function roundRank(m) {
  if (!m.round) return -1;
  const r = m.round.toLowerCase().trim().replace(/^semi-?finals?$/, 'semi-finals').replace(/^finals?$/, '1st place match').replace(/^quarter-?finals?$/, 'quarter-finals');
  if (r === 'early round') return -0.5;
  const i = ROUND_ORDER.indexOf(r); return i < 0 ? 50 : i;
}
// medal round = finals and place matches; on a tournament's video order, a "Medal round" divider goes before the
// first of them when everything after it is also a medal-round bout (they usually run at the same time, like the video chapters)
const isMedal = m => /place match|^finals?$/i.test((m.round || '').trim());
const DIVIDER = (t, cls = '') => `<div class="list-div${cls ? ' ' + cls : ''}">${t}</div>`;
function medalSplit(list, rows) {
  const k = list.findIndex(isMedal);
  if (k <= 0 || !list.slice(k).every(isMedal)) return rows(list);
  return rows(list.slice(0, k)) + DIVIDER('🏅 Medal round <span>· finals and place matches</span>') + rows(list.slice(k));
}
// "By round" view (John, 2026-12-14): every bout grouped under its round, in bracket order; bouts with no round
// listed go last under "Round not listed". Chronological stays the default (video order, Medal round divider only).
const ROUND_GROUPS = ['Pigtail', 'Early round', '1st round', '2nd round', 'Quarterfinals', 'Semifinals', 'Consolation', 'Medal round'];
const roundGroup = m => { const r = (m.round || '').trim();
  if (!r) return '';
  if (isMedal(m)) return 'Medal round';
  if (/pigtail/i.test(r)) return 'Pigtail';
  if (/early round/i.test(r)) return 'Early round';
  if (/cons|wrestle-?back/i.test(r)) return 'Consolation';
  if (/semi/i.test(r)) return 'Semifinals';
  if (/quarter/i.test(r)) return 'Quarterfinals';
  if (/^(1st|first) round|champ\.? round 1|^round 1$/i.test(r)) return '1st round';
  if (/^(2nd|second) round|champ\.? round 2|^round 2$/i.test(r)) return '2nd round';
  return r; };
function byRound(list, rows) {
  const groups = new Map(); for (const m of list) { const g = roundGroup(m); if (!groups.has(g)) groups.set(g, []); groups.get(g).push(m); }
  const rank = g => { const i = ROUND_GROUPS.indexOf(g); return g === '' ? 999 : i < 0 ? 50 : i; };
  return [...groups.keys()].sort((a, b) => rank(a) - rank(b)).map(g => DIVIDER(g === 'Medal round' ? '🏅 Medal round <span>· finals and place matches</span>' : g ? esc(g) : 'Round not listed', g ? '' : 'quiet') + rows(groups.get(g))).join('');
}
window.ordPick = b => { b.parentNode.querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b)); ['bv', 'bw', 'br'].forEach(id => { const el = document.getElementById(id); if (el) el.hidden = id !== b.dataset.t; }); };
function boutTeamPts(m) {
  const o = m.outcome, t = (m.rtype || '').toLowerCase();
  if (o === 'T') return 2;
  if (o !== 'W' && o !== 'L') return null;
  if (/^(fall|for|m ?for|mff|inj|dq|def)/.test(t)) return 6;   // M FOR = medical forfeit
  if (t === 'tf') return 5;
  if (t === 'md') return 4;
  if (/^(dec|ot|sv|rd)$/.test(t)) return 3;
  return null;
}
/* Team point deductions (Events "Team_Deduction", John 2026-12-30): "Opp -1 at 135", "Us -2", several separated by ";".
 * "at <weight>" places it after that bout in the running score; without it, it comes off after the last bout. */
function parseDed(v) {
  return (v || '').split(';').map(x => x.match(/^\s*(us|opp)\s*-?\s*(\d+(?:\.\d+)?)(?:\s*(?:at|@)\s*(\S+))?/i)).filter(Boolean)
    .map(x => ({ us: /^us/i.test(x[1]), pts: +x[2], at: (x[3] || '').toLowerCase().replace(/lbs?$/, '') }));
}
function dualPoints(e) {
  if (e.type !== 'Dual' || !(parseInt(e.season?.id) >= 1975)) return null;
  const bouts = eBouts(e).filter(m => !m.noCount);
  if (!bouts.length) return null;
  const line = new Map(); let us = 0, them = 0, unk = 0;
  for (const m of bouts) {
    const p = boutTeamPts(m);
    if (p == null) { unk++; line.set(m, `<div class="sub tp">Team score: ? <span class="muted">(result type not known)</span></div>`); continue; }
    const mine = m.outcome === 'W' || m.outcome === 'T', theirs = m.outcome === 'L' || m.outcome === 'T';
    if (mine) us += p; if (theirs) them += p;
    const who = m.outcome === 'T' ? `+${p} each` : `+${p} ${mine ? esc(SCHOOL.name) : esc(oppName(e.opp || 'Opponent'))}`;
    let dl = '';
    for (const d of (e.ded || []).filter(d => d.at && d.at === String(m.weight || '').toLowerCase().replace(/lbs?$/, ''))) {
      d.used = true; if (d.us) us -= d.pts; else them -= d.pts; dl += ` · −${d.pts} ${d.us ? esc(SCHOOL.name) : esc(oppName(e.opp || 'Opponent'))} (team point deduction)`; }
    line.set(m, `<div class="sub tp">Team score: ${who}${dl}${unk ? '' : ` · <b>${us}–${them}</b>`}</div>`);
  }
  for (const d of (e.ded || [])) { if (!d.used) { if (d.us) us -= d.pts; else them -= d.pts; } delete d.used; }
  const dedTxt = (e.ded || []).map(d => `${d.pts} team point${d.pts === 1 ? '' : 's'} taken from ${d.us ? esc(SCHOOL.name) : esc(oppName(e.opp || 'Opponent'))}`).join(' and ');
  const fin = e.nw && e.os && !isNaN(parseFloat(e.nw)) && !isNaN(parseFloat(e.os)) ? [parseFloat(e.nw), parseFloat(e.os)] : null;
  const match = fin && !unk && fin[0] === us && fin[1] === them;
  const summary = `<p class="small muted" style="margin:10px 0 0">Team score from the bouts on file: <b>${us}–${them}</b>${unk ? ` plus ${unk} bout${unk > 1 ? 's' : ''} with an unknown result type` : ''}${dedTxt ? `, after ${dedTxt}` : ''}${fin ? ` · final score ${fin[0]}–${fin[1]}${match ? ' ✓' : ''}` : ''}. ${dedTxt ? 'Double forfeits aren’t counted.' : 'Double forfeits and team penalty points aren’t counted.'} ${e.startW ? `The first bout was at ${esc(wtTxt(e.startW))}, so the running score follows the real order.` : 'Starting weight not known, so the running score follows the order shown.'}</p>`;
  return { line, summary };
}

/* Share button: the event's share page (e/<id>/, built nightly by .github/scripts/share_pages.py) carries its own
   Facebook preview (video thumbnail) and forwards to #/e/<id>. Phones open the share sheet; computers copy the link. */
async function shareEv(btn, id) {
  const url = location.origin + location.pathname.replace(/[^/]*$/, '') + 'e/' + id.split('/').map(encodeURIComponent).join('/') + '/';
  if (navigator.share && matchMedia('(pointer:coarse)').matches) { try { await navigator.share({ url }); } catch (_) {} return; }
  try { await navigator.clipboard.writeText(url); btn.textContent = 'Link copied'; }
  catch (_) { prompt('Copy this link:', url); return; }
  setTimeout(() => { btn.textContent = 'Share'; }, 2500);
}
function pageEvent(id) {
  const e = DB.events.get(id); if (!e) return notFound();
  const d = e.date, bouts = eBouts(e), clips = e.matches.filter(m => !isBout(m));
  // girls brackets held inside the boys tournament (same name, same day): one combined team standings
  const boysTwin = isGirls(e.gender) && e.type === 'Tournament' ? BOY_EVENTS.find(b => b.date === e.id.slice(0, 10) && b.name === e.name) : null;
  $app.innerHTML = `${crumbs('<a href="#/seasons">Seasons</a>', sLink(e.season), esc(eTitle(e)))}
  <h1>${esc(eTitle(e))}</h1>
  <div class="muted">${[fmtDate(d), e.type === 'Dual' && e.name ? e.name : '', e.level, e.gender, e.host ? 'at ' + e.host : '', e.conf ? 'Conference' : '', e.type === 'Dual' && e.startW ? 'Started at ' + wtTxt(e.startW) : ''].filter(Boolean).map(esc).join(' · ')}</div>
  <div style="margin:14px 0;display:flex;gap:10px;align-items:center;flex-wrap:wrap">${eResult(e)} ${e.video ? watchBtn(e.video, 'Watch full meet') : ''}
    ${ihsaPdf(e) ? `<a class="chip" href="${ihsaPdf(e)}" target="_blank" rel="noopener">📄 IHSA state bracket (PDF) ↗</a>` : ''}
    ${srcLinks(e)}
    ${e.tourn && DB.tourns.get(e.tourn)?.years.size > 1 ? `<a class="chip" href="#/t/${enc(e.tourn)}">Every year of ${esc(e.tourn)} →</a>` : ''}
    ${e.type === 'Dual' && DB.opps.has(e.opp) ? `<a class="chip" href="#/o/${enc(e.opp)}">All-time vs. ${esc(oppName(e.opp))} · ${record(DB.opps.get(e.opp).won, DB.opps.get(e.opp).lost, DB.opps.get(e.opp).tied)}</a>` : ''}</div>
  ${e.note ? `<p class="small" style="margin:0 0 10px">${esc(e.note)}</p>` : ''}
  ${boysTwin ? `<p class="small" style="margin:0 0 6px">Girls wrestled their own brackets at the same tournament as the boys; the team standings were kept as one combined boys-and-girls list. <a href="#/e/${enc(boysTwin.id)}" data-side="Boys">See the boys results →</a></p>` : ''}
  ${e.placings?.length ? `<h2>${esc(SCHOOL.name)} placers <span class="muted small">· ${e.placings.length}</span></h2><div class="list">${e.placings.map(p => `<a class="row" href="#/w/${enc(p.w.key)}"><div class="main"><div class="title">${esc(p.w.name)}${p.weight ? ` <span class="muted small">${esc(wtTxt(p.weight))}</span>` : ''}</div></div><b>${placeTxt(p.place, p.ptxt)}</b></a>`).join('')}</div>` : ''}
  ${e.teamScores?.length ? `<h2>Team standings <span class="muted small">· ${e.teamScores.length} teams${boysTwin ? ' · boys &amp; girls combined' : ''}</span></h2><div class="list">${e.teamScores.map(x => {
      const nwRow = US_RE.test(x.school);
      // Niles West row: pink tint + red left bar + red place/points (John, 2026-12-12)
      return `<div class="row${nwRow ? ' nw-row' : ''}"><div class="main"><div class="title">${x.place ? `<span class="muted nw-hl">${esc(ordinal(x.place))}</span> ` : ''}${nwRow ? '<b>' + esc(x.school) + '</b>' : esc(x.school)}</div></div><b class="nw-hl">${esc(x.pts)}</b></div>`; }).join('')}</div>` : ''}
  ${(() => { const tp = dualPoints(e);
    // tournaments: bouts are grouped by wrestler (bracket order); when 2+ bouts have a video time, offer video order too
    // (default), untimed bouts after the timed ones in wrestler order (John, 2026-12-11)
    const tourn = e.type !== 'Dual';
    const timed = tourn ? bouts.filter(m => m.video?.id) : [];
    const hasVid = timed.length >= 2;
    let vidList = bouts; const unplaced = [];
    if (!hasVid && tourn) {
      // no video: chronological from BracketRound alone (round order, then weight, then Match_ID); no round = order unknown
      const wn = m => { const n = parseFloat(m.weight); return isNaN(n) ? (/h/i.test(m.weight || '') ? 999 : 1e4) : n; };
      vidList = bouts.filter(m => m.round).sort((a, b) => roundRank(a) - roundRank(b) || wn(a) - wn(b) || a.id - b.id);
      unplaced.push(...bouts.filter(m => !m.round));
    }
    // offer the chronological view only when most bouts can actually be placed
    const canVid = tourn && vidList.length >= 2 && vidList.length >= unplaced.length;
    if (hasVid) {
      vidList = [...timed].sort((a, b) => (a.video.id === b.video.id ? a.video.t - b.video.t : bouts.indexOf(a) - bouts.indexOf(b)));
      // a bout not on video goes next to the same wrestler's filmed bouts, by bracket round: before the first filmed bout
      // from a later round (no round listed = early), else right after their last filmed bout; a wrestler with nothing
      // on film goes at the end. Several unfilmed bouts of one wrestler keep their bracket / Match_ID order.
      const who = m => m.unknown ? 'u' + m.id : m.label;
      for (const m of bouts.filter(x => !x.video?.id)) {
        const mine = vidList.map((x, i) => [x, i]).filter(([x]) => x.video?.id && who(x) === who(m));
        // no round listed: its place in the day isn't known, so it goes in the group at the end instead of a guess
        if (!mine.length || !m.round) { unplaced.push(m); continue; }
        const later = mine.find(([x]) => roundRank(x) > roundRank(m));
        const at = later ? later[1] : mine[mine.length - 1][1] + 1;
        vidList.splice(at, 0, m);
      }
    }
    const tail = unplaced.length;
    const rows = list => list.map(m => matchRow(m, { showWrestler: true, noLevel: true, extra: tp ? x => tp.line.get(x) || '' : null }).replace(/<div class="when">.*?<\/div>/, '')).join('');
    const hasRounds = tourn && bouts.some(m => roundGroup(m));
    const chip = (t, label, on) => `<button class="chip${on ? ' on' : ''}" data-t="${t}" onclick="ordPick(this)">${label}</button>`;
    const toggle = canVid || hasRounds ? `<div class="small" style="margin:-4px 0 8px;display:flex;flex-wrap:wrap;gap:6px;align-items:center"><span class="muted">Order:</span>${canVid ? chip('bv', 'Chronological', true) : ''}${chip('bw', 'By wrestler', !canVid)}${hasRounds ? chip('br', 'By round', false) : ''}${!canVid ? '' : !hasVid ? `<span class="muted" style="flex-basis:100%">From bracket rounds${tail ? `; ${tail} with no round listed last` : ''}</span>` : timed.length < bouts.length ? `<span class="muted" style="flex-basis:100%">${bouts.length - timed.length} not on video${tail ? `, ${tail} with order unknown listed last` : ', placed by round'}</span>` : ''}</div>` : '';
    return `<h2>Bouts${bouts.length ? ` <span class="muted small">· ${bouts.length}</span>` : ''}</h2>${toggle}
  ${bouts.length ? (canVid ? `<div class="list" id="bv">${medalSplit(vidList, rows)}${tail ? DIVIDER(hasVid ? 'Not on video · order unknown' : 'No round listed · order unknown', 'quiet') + rows(unplaced) : ''}</div><div class="list" id="bw" hidden>${rows(bouts)}</div>` : `<div class="list" id="bw">${rows(bouts)}</div>`) : '<div class="card empty">No individual bouts recorded for this event.</div>'}${hasRounds ? `<div class="list" id="br" hidden>${byRound(canVid ? [...vidList, ...unplaced] : bouts, rows)}</div>` : ''}${tp ? tp.summary : ''}`; })()}
  ${clips.length ? `<h2>Video clips <span class="muted small">· ${clips.length} · awards, intros &amp; more</span></h2><div class="list">${clips.map(m => matchRow(m, { showWrestler: true, noLevel: true }).replace(/<div class="when">.*?<\/div>/, '')).join('')}</div>` : ''}
  <p class="small muted" style="margin:28px 0 4px;text-align:center"><a href="javascript:void 0" class="share-link" onclick="shareEv(this, '${esc(e.id).replace(/'/g, '&#39;')}')">Share</a></p>`;
}

/* Record Book leaderboards, shared with wrestler pages ("In the record book") so the ranks always match */
const RB_BOARDS = [
  { k: 'won', h: 'Wins' }, { k: 'falls', h: 'Falls (pins)' }, { k: 'td', h: 'Takedowns' },
  { k: 'tp', h: 'Team points' }, { k: 'pts', h: 'Total points' }, { k: 'nf', h: 'Near-fall points', f: nfPts },
  { k: 'esc', h: 'Escapes' }, { k: 'rev', h: 'Reversals' },
];
let RB = null;
// a Season_Stats row with no won / lost / tied filled in (wrestler listed, record unknown)
const blankStat = s => s.won == null && s.lost == null && s.tied == null;
// one wrestler's record in a season (varsity unless a lower level is given), counted from the bouts on file (partial)
function boutTally(w, s, lvl) {
  const r = { won: 0, lost: 0, tied: 0, falls: 0, n: 0 };
  for (const m of w.matches) {
    if (m.event?.season !== s || !isBout(m) || m.noCount || !atLvl(m.event, lvl) || !/^[WLT]$/.test(m.outcome || '')) continue;
    r.n++; if (m.outcome === 'W') { r.won++; if (m.rtype === 'Fall') r.falls++; } else if (m.outcome === 'L') r.lost++; else r.tied++;
  }
  return r;
}
function recordData() {
  if (RB) return RB;
  let allStats = DB.seasonList.flatMap(s => s.stats);
  // a varsity season with bouts on file but no Season_Stats record (no row, or a row with W/L left blank):
  // count W / L / falls from those bouts (est = partial, shown with *)
  const have = new Set(allStats.filter(s => !blankStat(s)).map(s => s.w.name + '|' + s.season?.id)), est = new Map();
  for (const m of DB.matches) {
    const s = m.event?.season;
    if (!m.w || !s || !isBout(m) || m.noCount || m.event.level !== 'Varsity' || !/^[WL]$/.test(m.outcome || '')) continue;
    const k = m.w.name + '|' + s.id; if (have.has(k)) continue;
    let r = est.get(k); if (!r) est.set(k, r = { w: m.w, season: s, won: 0, lost: 0, falls: 0, est: true });
    if (m.outcome === 'W') { r.won++; if (m.rtype === 'Fall') r.falls++; } else r.lost++;
  }
  allStats = allStats.filter(s => !(blankStat(s) && est.has(s.w.name + '|' + s.season?.id)));
  allStats.push(...est.values());
  allStats = allStats.map(withMoves);
  const byW = new Map(); for (const s of allStats) { if (!byW.has(s.w)) byW.set(s.w, []); byW.get(s.w).push(s); }
  const career = [...byW].map(([w, ss]) => {
    const sum = k => sumN(ss, k);
    return { w, won: sum('won'), lost: ss.some(s => s.lost == null) ? null : sum('lost'), falls: sum('falls'), td: sum('td'), tp: sum('tp'), pts: sum('pts'), esc: sum('esc'), rev: sum('rev'), nfp: sumN(ss.map(s => ({ v: nfPts(s) })), 'v'), seasons: ss.length, est: ss.some(s => s.est), tpMin: ss.some(s => s.tpMin), mv: Object.assign({}, ...ss.map(s => s.mv || {})) };
  });
  const sorted = (rows, b) => rows.map(r => ({ r, v: b.f ? b.f(r) : r[b.k], star: !!(r.est || r.mv?.[b.k]), min: b.k === 'tp' && !!r.tpMin })).filter(x => x.v > 0).sort((a, b) => b.v - a.v);
  const pctSorted = rows => rows.filter(r => r.won != null && r.lost != null && r.won + r.lost >= 15).map(r => ({ r, v: r.won / (r.won + r.lost) })).sort((a, b) => b.v - a.v);
  return RB = { career, allStats, sorted, pctSorted };
}
// every board where this wrestler (a season of theirs, or their career) is in the top `max`
/* Fastest pins: every win by fall with a pin time (IndividualMatches Time) plus the Quick_Pins tab.
 * Levels fold into Varsity / JV (JV + sophomore) / Freshman. */
const pinSecs = t => { const m = /^(\d{1,2}):(\d\d)$/.exec(String(t || '').trim()); return m ? +m[1] * 60 + +m[2] : null; };
// Niles West vs. Niles West bouts (e.g. two NW entries in one bracket) don't count: too easy to set up (John, 2026-12-08)
const nwVsNw = school => US_START.test(String(school || '').trim());
const pinLvl = l => /fresh|frosh/i.test(l || '') ? 'Freshman' : /jv|junior varsity/i.test(l || '') ? 'JV' : /soph/i.test(l || '') ? 'Sophomore' : 'Varsity';
const PIN_LV = [['Varsity', 'Varsity', 'Varsity'], ['JV', 'JV', 'JV'], ['Sophomore', 'Soph', 'Sophomore'], ['Freshman', 'Frosh', 'Freshman'], ['all', 'All', 'All levels']];
let PINS = null;
function fastPins() {
  if (PINS) return PINS;
  const out = [];
  for (const m of DB.matches) {
    if (m.outcome !== 'W' || !/^fall$/i.test(m.rtype || '') || !m.w || nwVsNw(m.oppSchool)) continue;
    const s = pinSecs(m.time); if (s == null) continue;
    out.push({ s, time: m.time.trim(), w: m.w, label: m.w.name, weight: m.weight, lvl: pinLvl(m.event?.level), lraw: m.event?.level || '', opp: m.opp, school: m.oppSchool, e: m.event, date: m.event?.date, season: m.event?.season, video: m.video });
  }
  for (const q of DB.quickPins || []) {
    const s = pinSecs(q.time); if (s == null || nwVsNw(q.school)) continue;
    if (out.some(x => x.s === s && x.w && x.w === q.w && x.e && x.e === q.e)) continue;   // same pin already in the bouts
    out.push({ ...q, s, lvl: pinLvl(q.level), lraw: q.level });
  }
  return (PINS = out.sort((a, b) => a.s - b.s || (a.date || 0) - (b.date || 0)));
}
const pinWtKey = w => /^\d/.test(String(w || '')) ? num(w) : /h/i.test(w || '') ? 999 : 1000;

function recordRanks(w, max = 50) {
  const { career, allStats, sorted, pctSorted } = recordData(), out = [];
  for (const [t, rows] of [['season', allStats], ['career', career]]) {
    const lists = [...RB_BOARDS.map(b => [b.h, sorted(rows, b), v => v]), ['Win %', pctSorted(rows), v => (v * 100).toFixed(1) + '%']];
    for (const [h, list, fmt] of lists) list.forEach((x, i) => { if (i < max && x.r.w === w) out.push({ t, h, rank: i + 1, v: (x.min ? '≥' : '') + fmt(x.v), season: t === 'season' ? x.r.season : null, est: x.star ?? x.r.est }); });
  }
  // fastest pins: the wrestler's best spot on each level's list (Varsity, JV, Sophomore, Freshman)
  for (const [lv, , lname] of PIN_LV.filter(([k]) => k !== 'all')) {
    const list = fastPins().filter(x => x.lvl === lv), pi = list.findIndex(x => x.w === w);
    if (pi > -1 && pi < max) out.push({ t: 'pins', lv, lname, h: 'Fastest pins', rank: pi + 1, v: list[pi].time, season: list[pi].season });
  }
  return out.sort((a, b) => a.rank - b.rank || (a.t === 'career' ? -1 : 1));
}

function pageRecords(params) {
  let tab = params.get('t') || 'season';
  // how many rows each leaderboard shows: 10 / 25 / 50 / all (0)
  let n = [10, 25, 50, 0].includes(+params.get('n')) && params.get('n') !== null ? +params.get('n') : 10;
  const cut = list => n ? list.slice(0, n) : list;
  const boards = RB_BOARDS;
  let wt = (params.get('wt') || '').toUpperCase();
  let lv = PIN_LV.some(([k]) => k === params.get('lv')) ? params.get('lv') : 'Varsity';
  let focus = params.get('h') ? { h: params.get('h'), r: +params.get('r') || 0 } : null;
  const { career, allStats, sorted, pctSorted } = recordData();
  const top = (rows, b) => cut(sorted(rows, b));
  const pct = rows => cut(pctSorted(rows));

  const draw = () => {
    let body = '';
    if (tab === 'pins') {
      const wk = x => { const k = String(x.weight || '?').trim().toUpperCase(); return /^H/.test(k) ? 'HWT' : k; };
      const wLbl = k => k === 'HWT' ? 'Hwt' : k;
      const atLv = fastPins().filter(x => lv === 'all' || x.lvl === lv);
      const wts = [...new Set(atLv.map(wk))].filter(k => k !== '?').sort((a, b) => pinWtKey(a) - pinWtKey(b));
      if (wt && !wts.includes(wt)) wt = '';
      const all = wt ? atLv.filter(x => wk(x) === wt) : atLv;
      const lvTag = x => lv === 'all' && x.lvl !== 'Varsity' ? ` <span class="lvl ${lvlCls(x.lvl)}">${x.lvl === 'Freshman' ? 'Frosh' : x.lvl === 'Sophomore' ? 'Soph' : 'JV'}</span>` : '';
      const who = x => x.w ? wLink(x.w) : esc(x.label);
      const when = x => { const d = x.date ? fmtDate(x.date) : x.season?.id || x.seasonTxt || ''; return x.e ? `<a href="#/e/${enc(x.e.id)}">${esc(d || 'event')}</a>` : esc(d); };
      const sub = (x, wt = true) => [wt && x.weight ? esc(wtTxt(x.weight)) : '', x.school ? 'vs. ' + esc(x.opp ? `${x.opp}, ${x.school}` : x.school) : '', when(x)].filter(Boolean).join(' · ');
      const vid = x => x.video?.url ? ` <a class="pin-vid" href="${esc(x.video.url)}" target="_blank" rel="noopener" title="Watch">${PLAY}</a>` : '';
      const row = (x, rk, wt) => `<li><span class="rk">${rk}</span><span class="who">${who(x)}${lvTag(x)}<span class="pin-sub">${sub(x, !wt)}</span></span><span class="val">${esc(x.time)}${vid(x)}</span></li>`;
      const tabLbl = (PIN_LV.find(([k]) => k === lv) || [])[2];
      const best = new Map(); for (const x of all) { const k = wk(x); if (!best.has(k)) best.set(k, x); }
      const byWt = [...best].sort((a, b) => pinWtKey(a[0]) - pinWtKey(b[0]));
      const lvChips = `<div class="chips topn" role="group" aria-label="Level">${PIN_LV.map(([k, l]) => `<button class="chip${k === lv ? ' on' : ''}" data-lv="${k}">${l}</button>`).join('')}</div>`;
      const wtChips = `<div class="chips topn wtchips" role="group" aria-label="Weight class"><button class="chip${!wt ? ' on' : ''}" data-wt="">All weights</button>${wts.map(k => `<button class="chip${k === wt ? ' on' : ''}" data-wt="${esc(k)}">${esc(wLbl(k))}</button>`).join('')}</div>`;
      body = lvChips + wtChips + (all.length ? `<div class="grid cols-2">
        <div class="card board pins" data-h="Fastest pins"><h3><span>⚡ Fastest pins${wt ? ` · ${esc(wtTxt(wLbl(wt)))}` : ''}</span><span class="bd-tab">${esc(tabLbl)}</span></h3><ol>${all.slice(0, n || Infinity).map((x, i) => wt ? row(x, i + 1, true) : row(x, i + 1)).join('')}</ol>${wt && n && all.length > n ? `<p class="muted small" style="margin:8px 0 0">${all.length} pins at this weight. Tap All above to see every one.</p>` : ''}</div>
        ${wt ? '' : `<div class="card board pins wt" data-h="By weight"><h3><span>Fastest at each weight</span><span class="bd-tab">${esc(tabLbl)}</span></h3><ol>${byWt.map(([k, x]) => row(x, `<button class="wt-go" data-wt="${esc(k)}" title="All pins at ${esc(wLbl(k))}">${esc(wLbl(k))}</button>`, true)).join('')}</ol><p class="muted small" style="margin:8px 0 0">Tap a weight to see every pin at that weight.</p></div>`}
      </div>` : '<div class="card empty">No pin times recorded at this level yet.</div>') +
        `<p class="muted small" style="margin-top:14px">${fastPins().length} pins with a recorded time, ${SCHOOL.pinSources} Many pins, especially older ones, have no time recorded, so this list is far from complete. Weight classes changed over the years, so the weight list groups by the number on file. Bouts between two ${esc(SCHOOL.name)} wrestlers aren't counted. Know a faster one? ${mailLink('Send it in', 'Fastest pin')}.</p>`;
    } else if (tab === 'places') {
      const by = new Map(); for (const p of DB.placings) { if (!by.has(p.w)) by.set(p.w, []); by.get(p.w).push(p); }
      const rows = [...by].map(([w, ps]) => ({ w, n: ps.length, t: ps.filter(p => p.place === 1).length, top3: ps.filter(p => p.place && p.place <= 3).length }));
      const board = (title, k) => `<div class="card board"><h3>${title}</h3><ol>${rows.filter(r => r[k]).sort((a, b) => b[k] - a[k] || b.n - a.n).slice(0, n || Infinity).map((r, i) => `<li><span class="rk">${i + 1}</span><span class="who">${wLink(r.w)}</span><span class="val">${r[k]}</span></li>`).join('')}</ol></div>`;
      body = `<div class="grid cols-2 cols-3">${board('🥇 Tournament titles', 't')}${board('🏅 Top-3 finishes', 'top3')}${board('All placings', 'n')}</div>
        <p class="muted small" style="margin-top:14px">${DB.placings.length} individual placings from district, regional, sectional, state and invitational tournaments (from the old Access database; mostly 1961–2002).</p>`;
    } else if (tab === 'honors') {
      const types = new Map(); for (const s of DB.seasonList) for (const a of honorList(s.accolades)) { if (!types.has(a.type)) types.set(a.type, []); types.get(a.type).push(a); }
      const order = [...types.keys()].sort((a, b) => honorRank(a) - honorRank(b) || types.get(a).length - types.get(b).length);
      body = `<p class="muted small"><a href="#/awards">What each award means →</a></p><div class="grid cols-2">${order.map(t => `<div class="card board"><h3><a href="${awardHref(t)}" style="color:inherit" title="${esc(awardInfo(t)?.short || '')}">${honorIcon(t)} ${esc(t)}</a> <span class="muted small">${types.get(t).length}</span></h3><ol>${types.get(t).slice().reverse().map(a =>
        `<li><span class="who">${wLink(a.w)}${a.n > 1 ? ` <span class="muted small">×${a.n}</span>` : ''}${isState(t) && a.notes ? ` <span class="muted small">${esc(placeWt(a.notes))}</span>` : ''}</span><span class="muted small">${sLink(a.season)}</span></li>`).join('')}</ol></div>`).join('')}</div>`;
    } else {
      const rows = tab === 'season' ? allStats : career;
      const label = x => tab === 'season' ? `${wLink(x.r.w)} <span class="muted small">${esc(x.r.season?.id || '')}</span>` : `${wLink(x.r.w)} <span class="muted small">${x.r.w.cls ? '’' + String(x.r.w.cls).slice(-2) + ' · ' : ''}${x.r.seasons} yr${x.r.seasons > 1 ? 's' : ''}</span>`;
      const card = (title, list, fmt = v => v, key = title) => `<div class="card board" data-h="${esc(key)}"><h3><span>${title}</span><span class="bd-tab">${tab === 'season' ? 'Single season' : 'Career'}</span></h3><ol>${list.map((x, i) => `<li><span class="rk">${i + 1}</span><span class="who">${label(x)}</span><span class="val">${x.min ? `<span title="${TP_MIN_NOTE}">≥</span>` : ''}${fmt(x.v)}${x.star ?? x.r.est ? '<span class="est" title="from bouts on file only — likely incomplete">*</span>' : ''}</span></li>`).join('')}</ol></div>`;
      // boards with nothing to show are left out (e.g. takedowns on the girls side, where only bracket bouts exist)
      const cards = [...boards.map(b => [b.h, top(rows, b)]), ['Win % <span class="muted small">min 15 matches</span>', pct(rows), v => (v * 100).toFixed(1) + '%', 'Win %']].filter(([, l]) => l.length);
      const real = allStats.filter(s => !s.est), nEst = allStats.length - real.length;
      body = `${cards.length ? `<div class="grid cols-2 cols-3">${cards.map(([h, l, f, k]) => card(h, l, f, k)).join('')}</div>` : '<div class="card empty">No records yet.</div>'}
        <p class="muted small" style="margin-top:14px">${real.length ? `Based on ${real.length} season-stat lines from ${new Set(real.map(s => s.season?.id)).size} seasons` : 'No season stat sheets yet'}${nEst ? `${real.length ? ', plus' : ' — using'} ${nEst} season${nEst > 1 ? 's' : ''} counted from bouts on file (* — likely incomplete)` : ''}.${allStats.some(s => s.mvN) ? ' Takedowns, escapes, reversals, near-fall points and total points marked * come only from matches with move-by-move scoring, mostly tournaments since 2016. Takedowns were worth 2 points until 2024-25, when they became 3, so total points aren’t even across eras.' : ''}${allStats.some(s => s.tpMin) ? ' ' + TP_MIN_NOTE : ''}</p>`;
    }
    const picker = tab === 'honors' ? '' : `<div class="chips topn" role="group" aria-label="How many to show">${[[10, 'Top 10'], [25, 'Top 25'], [50, 'Top 50'], [0, 'All']].map(([v, l]) => `<button class="chip${v === n ? ' on' : ''}" data-n="${v}">${l}</button>`).join('')}</div>`;
    document.getElementById('rb').innerHTML = picker + body;
    { const c = document.querySelector('.wtchips'), on = c?.querySelector('.on'); if (on) c.scrollLeft = on.offsetLeft - c.offsetLeft - c.clientWidth / 2 + on.offsetWidth / 2; }
    document.querySelectorAll('.seg button').forEach(b => b.classList.toggle('on', b.dataset.t === tab));
    history.replaceState(null, '', '#/records?t=' + tab + (n !== 10 ? '&n=' + n : '') + (tab === 'pins' && lv !== 'Varsity' ? '&lv=' + lv : '') + (tab === 'pins' && wt ? '&wt=' + enc(wt) : ''));
    if (focus) {
      const f = focus; focus = null;
      const board = [...document.querySelectorAll('#rb .board')].find(c => c.dataset.h === f.h);
      const li = board && (board.querySelectorAll('li')[f.r - 1] || board);
      if (li) { li.classList.add('rb-hit'); window.rbFocusT = setTimeout(() => li.scrollIntoView({ block: 'center' }), 120); }
    }
  };
  $app.innerHTML = `<h1>Record Book</h1><div class="seg"><button data-t="season">Single season</button><button data-t="career">Career</button><button data-t="honors">Honors</button><button data-t="places">Placings</button><button data-t="pins">Fastest pins</button></div><div id="rb"></div>`;
  document.querySelector('.seg').onclick = e => { if (e.target.dataset.t) { tab = e.target.dataset.t; draw(); } };
  document.getElementById('rb').onclick = e => { const b = e.target.closest('.topn button, .wt-go'); if (!b) return; if (b.dataset.wt != null) { wt = b.dataset.wt; draw(); if (b.classList.contains('wt-go')) document.getElementById('rb').scrollIntoView(); return; } if (b.dataset.lv) lv = b.dataset.lv; else n = +b.dataset.n; draw(); };
  draw();
}

/* Coaches: every head coach in order (years, seasons, dual record), then assistants who were never head coach */
function pageCoaches() {
  const head = DB.coachList.filter(c => c.head.length).sort((a, b) => a.head[0].start - b.head[0].start);
  const asst = DB.coachList.filter(c => !c.head.length).sort((a, b) => a.asst[0].start - b.asst[0].start || a.name.localeCompare(b.name));
  const row = (c, sub) => `<a class="row" href="#/c/${enc(c.name)}">${listAvatar(COACH_PHOTOS[c.name], c.name, ' style="background:var(--brand);color:#fff"')}
    <div class="main"><div class="title">${esc(c.name)}${memTag(c.memorial)}${hofTag(c)}</div><div class="sub">${esc(sub)}</div></div>${CHEV}</a>`;
  const lvls = c => [...new Set(Object.values(c.levels || {}).filter(Boolean))].join(' / ');
  $app.innerHTML = `${crumbs('<a href="#/seasons">Seasons</a>', 'Coaches')}<h1>Coaches</h1>
  ${head.length ? `<h2>Head coaches <span class="muted small">· ${head.length}</span></h2><div class="list">${head.map(c => row(c, [spans(c.head), `${c.head.length} season${c.head.length > 1 ? 's' : ''}`,
      c.rec?.n ? 'duals ' + record(c.rec.w, c.rec.l, c.rec.t) : '', c.asst.length ? 'also assistant ' + spans(c.asst) : ''].filter(Boolean).join(' · '))).join('')}</div>` : ''}
  ${asst.length ? `<h2>Assistant coaches <span class="muted small">· ${asst.length}</span></h2><div class="list">${asst.map(c => row(c, [spans(c.asst), lvls(c)].filter(Boolean).join(' · '))).join('')}</div>` : ''}
  ${!head.length && !asst.length ? '<div class="empty">No coaches recorded yet.</div>' : ''}`;
}
function pageCoach(name) {
  const c = DB.coaches.get(name); if (!c) return notFound();
  const r = c.rec, last = c.name.split(' ').pop().toLowerCase();
  // clips/videos whose label mentions the coach, e.g. "Coach Fogel and others"
  const clips = DB.matches.filter(m => !m.w?.stats.length && (m.label || '').toLowerCase().includes(last) && /coach/i.test(m.label || ''));
  const honors = c.head.flatMap(s => s.accolades.filter(a => /all-conf/i.test(a.type)));
  $app.innerHTML = `${crumbs('<a href="#/seasons">Seasons</a>', '<a href="#/c">Coaches</a>', esc(c.name))}
  <div class="phead">${photoAvatar(COACH_PHOTOS[c.name], c.name, `<div class="avatar" style="background:var(--brand);color:#fff">${esc(initials(c.name))}</div>`)}<div><h1>${esc(c.name)}</h1>${hofTag(c) ? `<div>${hofTag(c).trim()}</div>` : ''}
    <div class="sub">${c.head.length ? `Head coach · ${esc(spans(c.head))}` : ''}${c.asst.length ? `${c.head.length ? '<br>' : ''}Assistant coach · ${esc(spans(c.asst))}` : ''}</div></div></div>
  ${memLine(c.memorial)}${linkBtns(c.links)}
  ${c.name === 'Bob Porter' ? `<p class="small" style="margin:6px 0 0">🏅 The <a href="${awardHref('Robert E Porter Award')}">Robert E. Porter Award</a> is named in his honor.</p>` : ''}
  ${c.wrestler ? `<p class="small" style="margin:6px 0 0">Also wrestled for ${esc(SCHOOL.name)}: <a href="#/w/${enc(c.wrestler.key)}">${esc(c.wrestler.name)}${c.wrestler.cls ? ', Class of ' + esc(c.wrestler.cls) : ''} →</a></p>` : ''}
  ${c.wrestler?.note ? noteBlock(c.wrestler.note, true) : ''}${aboutBlock(c.about)}
  ${c.head.length ? `<div class="tiles">
    <div class="tile"><b>${c.head.length}</b><span>seasons as head coach</span></div>
    <div class="tile"><b>${r.n ? record(r.w, r.l, r.t) : '—'}</b><span>dual record${r.n && r.n < c.head.length ? ` (${r.n} of ${c.head.length} seasons known)` : ''}</span></div>
    <div class="tile"><b>${r.n && r.w + r.l ? (r.w / (r.w + r.l) * 100).toFixed(0) + '%' : '—'}</b><span>dual win %</span></div>
    <div class="tile"><b>${honors.length}</b><span>All-Conference selections</span></div>
  </div>` : ''}
  ${c.head.length ? `<h2>Seasons as head coach</h2><div class="list">${c.head.map(s => { const d = seasonDual(s); return `<a class="row" href="#/s/${enc(s.id)}">
      <div class="main"><div class="title">${esc(s.id)}${s.team ? ` <span class="muted small">${esc(s.team)}</span>` : ''}</div>
      <div class="sub">${d.w + d.l + d.t ? 'Duals ' + record(d.w, d.l, d.t) : 'Dual record not recorded'}${s.events.length ? ' · ' + s.events.length + (s.events.length > 1 ? ' events' : ' event') : ''}</div></div>${CHEV}</a>`; }).join('')}</div>` : ''}
  ${c.asst.length ? `<h2>Seasons as assistant</h2><div class="list">${c.asst.map(s => `<a class="row" href="#/s/${enc(s.id)}"><div class="main"><div class="title">${esc(s.id)}</div><div class="sub">${esc([c.levels?.[s.id] ? c.levels[s.id] + ' coach' : 'Assistant', s.coach ? 'Head coach ' + s.coach : ''].filter(Boolean).join(' · '))}</div></div>${CHEV}</a>`).join('')}</div>` : ''}
  ${(tp => tp.length ? `<h2>Team photos</h2><div class="ygal">${tp.map(p => `<a href="${esc(p.url)}" data-lb data-cap="${esc(`${p.id} ${p.label} team photo${p.src ? ' · ' + p.src : ''}`)}"><img src="${esc(p.url)}" alt="${esc(p.id + ' ' + p.label)} team photo" loading="lazy"><span>${esc(p.id)} ${esc(p.label)}</span></a>`).join('')}</div><p class="muted small">Tap a photo to see it full size, or open the <a href="#/s/${enc(tp[0].id)}">season page</a> for the names.</p>` : '')(coachTeamPhotos(c.name))}
  ${clips.length ? `<h2>On video</h2><div class="list">${clips.map(m => matchRow(m, { showWrestler: true, year: true })).join('')}</div>` : ''}`;
}

/* Head-to-head: all-time varsity dual record vs. each opponent */
function oppRow(o) {
  return `<a class="row" href="#/o/${enc(o.name)}"><div class="avatar">🤼</div><div class="main"><div class="title">${esc(oppName(o.name))}</div>
    <div class="sub">${o.meets ? `${record(o.won, o.lost, o.tied)} all-time` : 'No varsity results recorded'} · ${esc(o.first)}${o.last !== o.first ? ' to ' + esc(o.last) : ''}</div></div>${CHEV}</a>`;
}
function pageOpps() {
  const rows = DB.oppList.filter(o => o.meets);
  const W = rows.reduce((t, o) => t + o.won, 0), L = rows.reduce((t, o) => t + o.lost, 0), T = rows.reduce((t, o) => t + o.tied, 0);
  $app.innerHTML = `<h1>Head-to-head</h1>
    <p class="muted">${esc(SCHOOL.name)}'s all-time <b>varsity dual meet</b> record against every opponent. Tap a school to see every meeting.</p>
    <div class="tiles"><div class="tile"><b>${record(W, L, T)}</b><span>all-time duals</span></div><div class="tile"><b>${pct3(W + L + T ? W / (W + L + T) : null)}</b><span>win %</span></div><div class="tile"><b>${rows.length}</b><span>opponents</span></div></div>
    <label class="searchbox">${SEARCH_ICON}<input id="of" type="search" autocomplete="off" placeholder="Filter schools…"><button type="button" class="clr" aria-label="Clear search">&times;</button></label>
    <div class="desk-only">${table('ot', [], [], 'won', 'desc')}</div><div id="ol" class="list mob-only"></div>`;
  const cols = [
    { k: 'name', h: 'Opponent', v: o => oppName(o.name), html: o => oLink(o.name), cls: 'lead' },
    { k: 'won', h: 'W', num: 1, v: o => o.won }, { k: 'lost', h: 'L', num: 1, v: o => o.lost }, { k: 'tied', h: 'T', num: 1, v: o => o.tied },
    { k: 'pct', h: 'Win %', num: 1, v: o => o.pct, html: o => pct3(o.pct) },
    { k: 'streak', h: 'Streak', v: o => o.streak, cls: 'hide-m' },
    { k: 'first', h: 'First', v: o => o.first, cls: 'hide-m' }, { k: 'last', h: 'Last', v: o => o.last },
  ];
  const mrow = o => `<a class="row" href="#/o/${enc(o.name)}"><div class="main"><div class="title">${esc(oppName(o.name))}</div><div class="sub">${esc(o.first)}${o.last !== o.first ? ' – ' + esc(o.last) : ''}${o.streak ? ' · streak ' + esc(o.streak) : ''}</div></div>
    <div style="text-align:right;white-space:nowrap"><b>${record(o.won, o.lost, o.tied)}</b><div class="muted small">${pct3(o.pct)}</div></div>${CHEV}</a>`;
  const draw = q => { const f = rows.filter(o => !q || o.name.toLowerCase().includes(q)); fillTable('ot', cols, f);
    document.getElementById('ol').innerHTML = [...f].sort((a, b) => b.won - a.won || a.lost - b.lost).map(mrow).join('') || '<div class="empty">No schools match.</div>'; };
  draw(''); document.getElementById('of').addEventListener('input', ev => draw(ev.target.value.trim().toLowerCase()));
}
function pageOpp(name) {
  const o = DB.opps.get(name); if (!o) return notFound();
  // oldest first by default (John 2026-12-31: a head-to-head reads like a history); the choice is remembered like the Seasons page
  let order = (() => { try { return localStorage.getItem('oppOrder') === 'new' ? 'new' : 'old'; } catch (e) { return 'old'; } })();
  const evsNew = [...o.events].reverse(), evs = evsNew;
  const nb = 40;
  const OLV = ['Varsity', 'JV', 'Sophomore', 'Frosh-Soph', 'Freshman'], orank = l => { const i = OLV.indexOf(l); return i < 0 ? 99 : i; };
  const olevels = [...new Set(evs.map(e => e.level || 'Varsity'))].sort((a, b) => orank(a) - orank(b));
  const olRec = l => { const d = evs.filter(e => (e.level || 'Varsity') === l), c = r => d.filter(e => e.result === r).length; return c('W') + c('L') + c('T') ? `${c('W')}-${c('L')}${c('T') ? '-' + c('T') : ''}` : ''; };
  $app.innerHTML = `${crumbs('<a href="#/opp">Head-to-head</a>', esc(oppName(o.name)))}
  <h1>${esc(SCHOOL.name)} vs. ${esc(oppName(o.name))}</h1>
  <div class="tiles">
    <div class="tile"><b>${o.meets ? record(o.won, o.lost, o.tied) : '—'}</b><span>varsity duals</span></div>
    <div class="tile"><b>${pct3(o.pct)}</b><span>win %</span></div>
    <div class="tile"><b>${esc(o.streak || '—')}</b><span>current streak</span></div>
    <div class="tile"><b>${esc(o.first)}</b><span>first meeting</span></div>
  </div>
  <div class="sl-tools"><div class="seg sl-order" id="oord"><button type="button" data-o="old">Oldest first</button><button type="button" data-o="new">Newest first</button></div></div>
  <h2>Every dual <span class="muted small" id="oevn">· ${evs.length}</span></h2>
  ${olevels.length > 1 ? `<div class="chips" id="olv">${olevels.map((l, i) => `<button class="chip${i ? '' : ' on'}" data-l="${esc(l)}">${esc(l)}${olRec(l) ? `<span class="chip-rec">${olRec(l)}</span>` : ''}</button>`).join('')}</div>` : ''}
  <div class="list" id="oev"></div>
  ${o.bouts.length ? `<h2>Bouts vs. ${esc(oppName(o.name))} <span class="muted small">· ${o.bouts.length}</span></h2>
    <p class="muted small">Includes tournaments, not just duals.</p>
    ${lvlChips('obt', lvlCounts(o.bouts.map(m => m.event?.level)), o.bouts.length)}<div id="obt"></div>` : ''}`;
  let blvl = '';   // level chips on the bouts list (John 2026-12-31), same as search's "Bouts vs. these schools"
  const drawB = () => { const el = document.getElementById('obt'); if (!el) return;
    const bs0 = order === 'old' ? [...o.bouts].sort((a, b) => (a.event?.date || 0) - (b.event?.date || 0)) : o.bouts,   /* stable sort: a day's bouts keep their order */ row = m => matchRow(m, { showWrestler: true, year: true, v: true });
    const bs = bs0.filter(m => !blvl || lvlName(m.event?.level) === blvl);
    el.innerHTML = `<div class="list">${bs.slice(0, nb).map(row).join('')}</div>${bs.length > nb ? `<details><summary class="btn" style="margin-top:10px">Show all ${bs.length}</summary><div class="list">${bs.slice(nb).map(row).join('')}</div></details>` : ''}`; };
  let lvl = olevels.length > 1 ? olevels[0] : null;
  const drawO = () => { const ev = (order === 'old' ? [...evsNew].reverse() : evsNew).filter(e => !lvl || (e.level || 'Varsity') === lvl); document.getElementById('oev').innerHTML = ev.map(e => eventRow(e)).join('') || '<div class="empty">No duals recorded.</div>'; document.getElementById('oevn').textContent = '· ' + ev.length;
    document.querySelectorAll('#oord button').forEach(b => b.classList.toggle('on', b.dataset.o === order)); };
  drawO(); drawB();
  const olv = document.getElementById('olv');
  if (olv) olv.onclick = e => { const b = e.target.closest('[data-l]'); if (!b) return; olv.querySelectorAll('.chip').forEach(c => c.classList.toggle('on', c === b)); lvl = b.dataset.l; drawO(); };
  const obl = document.querySelector('.lvchips[data-for="obt"]');
  if (obl) obl.onclick = e => { const b = e.target.closest('.chip'); if (!b) return; obl.querySelectorAll('.chip').forEach(c => { c.classList.toggle('on', c === b); c.setAttribute('aria-pressed', String(c === b)); }); blvl = b.dataset.l; drawB(); };
  document.getElementById('oord').onclick = e => { const v = e.target.closest('button')?.dataset.o; if (!v || v === order) return; order = v; try { localStorage.setItem('oppOrder', v); } catch (x) {} drawO(); drawB(); };
}

/* Tournaments: every tournament Niles West entered, with its finish each year */
function tournRow(t) {
  const n = t.years.size;
  return `<a class="row" href="#/t/${enc(t.name)}"><div class="avatar">${t.ihsa ? '🏛️' : '🏆'}</div><div class="main"><div class="title">${esc(t.name)}</div>
    <div class="sub">${n} season${n > 1 ? 's' : ''} · ${esc(t.first)}${t.last !== t.first ? ' – ' + esc(t.last) : ''}${t.best ? ` · best finish ${ordinal(t.best)}` : ''}${t.wins > 1 ? ` (${t.wins}× champion)` : ''}</div></div>${CHEV}</a>`;
}
function pageTourns() {
  const order = ['IHSA District Tournament', 'IHSA Regional Tournament', 'IHSA Sectional Tournament', 'IHSA State Tournament'];
  const ihsa = DB.tournList.filter(t => t.ihsa).sort((a, b) => (order.indexOf(a.name) + 1 || 99) - (order.indexOf(b.name) + 1 || 99));
  const rest = DB.tournList.filter(t => !t.ihsa).sort((a, b) => b.years.size - a.years.size || a.name.localeCompare(b.name));
  $app.innerHTML = `<h1>Seasons</h1>${seasonSeg('t')}
    <p class="muted">Every tournament ${esc(SCHOOL.name)} wrestled in, with the team's finish each year. Tap one to see every year.</p>
    <h2>IHSA postseason</h2><div class="list">${ihsa.map(tournRow).join('')}</div>
    <h2>Invitationals &amp; holiday tournaments</h2><div class="list">${rest.map(tournRow).join('')}</div>`;
}
function pageTourn(name) {
  const t = DB.tourns.get(name); if (!t) return notFound();
  const yrs = [...t.years].sort((a, b) => b[0].localeCompare(a[0]));
  const bouts = t.events.reduce((n, e) => n + eBouts(e).length, 0);
  const isState = /State/i.test(t.name);
  const quals = isState ? DB.matches.filter(m => m.event?.tourn === t.name && m.w).reduce((acc, m) => acc.add(m.w), new Set()) : null;
  $app.innerHTML = `${crumbs('<a href="#/seasons">Seasons</a>', '<a href="#/t">Tournaments</a>', esc(t.name))}
  <h1>${esc(t.name)}</h1>
  <div class="tiles">
    <div class="tile"><b>${t.years.size}</b><span>seasons</span></div>
    <div class="tile"><b>${t.best ? ordinal(t.best) : '—'}</b><span>best team finish</span></div>
    <div class="tile"><b>${t.wins || '—'}</b><span>team titles</span></div>
    <div class="tile"><b>${bouts}</b><span>bouts recorded</span></div>
  </div>
  <h2>Year by year</h2>
  <div class="list">${yrs.map(([sid, evs]) => {
    const e = evs[0], d = e.date, n = evs.reduce((k, x) => k + eBouts(x).length, 0), vid = evs.some(x => x.video || x.matches.some(m => m.video?.url));
    const place = evs.find(x => x.place);
    const href = evs.length === 1 ? `#/e/${enc(e.id)}` : `#/s/${enc(sid)}`;
    return `<a class="row" href="${href}">${d ? `<div class="when" style="flex:none;width:46px;text-align:center;font-size:.72rem;color:var(--muted);line-height:1.1">${MONTHS[d.getMonth()]}<b style="display:block;font-size:1.05rem;color:var(--ink)">${d.getDate()}</b>${d.getFullYear()}</div>` : ''}
      <div class="main"><div class="title">${esc(sid)}${lvlTag(e)}</div><div class="sub">${[e.host ? '@ ' + e.host : '', evs.length > 1 ? `${evs.length} events` : '', n ? `${n} bout${n > 1 ? 's' : ''}` : ''].filter(Boolean).map(esc).join(' · ') || '&nbsp;'}</div></div>
      ${place ? eResult(place) : ''}${vid ? ' <span title="Video available">🎥</span>' : ''}</a>`;
  }).join('')}</div>`;
}

/* Extras: video clips that aren't bouts (MatchType = Misc or Awards) */
const isExtra = m => m.mtype && m.mtype !== 'Match' && !m.exh && m.video?.url;
const clipRow = m => {
  const e = m.event, d = e?.date, title = (m.label || '').replace(/\s*\(\)\s*$/, '');
  return `<div class="row match">${d ? `<div class="when">${MONTHS[d.getMonth()]}<b>${d.getDate()}</b>${d.getFullYear()}</div>` : ''}
    <div class="main"><div class="title">${esc(title)}</div><div class="sub">${e ? `<a href="#/e/${enc(e.id)}">${esc(eTitle(e))}</a> · ` : ''}${esc(m.mtype)}</div></div>${watchBtn(m.video.url)}</div>`;
};
function pageClips(params) {
  const all = DB.matches.filter(isExtra);
  const kinds = [...new Set(all.map(m => m.mtype))].sort();
  const k = params.get('k') || 'All';
  const list = all.filter(m => k === 'All' || m.mtype === k).sort((a, b) => (b.event?.date || 0) - (a.event?.date || 0) || b.id - a.id);
  const bySeason = new Map();
  for (const m of list) { const s = m.event?.season?.id || 'Unknown season'; if (!bySeason.has(s)) bySeason.set(s, []); bySeason.get(s).push(m); }
  $app.innerHTML = `<h1>Moments &amp; extras</h1>
    <p class="muted">Fun clips from the videos that aren't matches: warm-ups, introductions, award ceremonies and more. In the Sheet these are IndividualMatches rows with MatchType <b>Misc</b> or <b>Awards</b>.</p>
    <div class="seg">${['All', ...kinds].map(x => `<a class="${x === k ? 'on' : ''}" href="#/clips${x === 'All' ? '' : '?k=' + enc(x)}">${esc(x)} (${x === 'All' ? all.length : all.filter(m => m.mtype === x).length})</a>`).join('')}</div>
    ${[...bySeason].map(([s, ms]) => `<h2>${esc(s)}</h2><div class="list">${ms.map(clipRow).join('')}</div>`).join('') || '<div class="card empty">No clips yet.</div>'}`;
}

const idLink = m => `<div class="sub">${mailLink('✉️ I know who this is', `Match ${m.id}: unidentified wrestler`, `Match ${m.id}\n${eTitle(m.event)} ${m.event?.date ? fmtDate(m.event.date) : ''}\n${mailCtx(m)}${m.guess ? 'Current guess: ' + m.guess + '\n' : ''}\nThe ${SCHOOL.name} wrestler is: `)}</div>`;
/* Help identify: bouts whose wrestler is still the "Unknown Wrestler ()" placeholder */
function pageIdentify() {
  const all = DB.matches.filter(m => m.unknown && !m.openFF).sort((a, b) => (a.event?.date || 0) - (b.event?.date || 0) || a.id - b.id);
  const bySeason = new Map();
  for (const m of all) { const s = m.event?.season?.id || 'Unknown season'; if (!bySeason.has(s)) bySeason.set(s, []); bySeason.get(s).push(m); }
  $app.innerHTML = `<h1>Help identify</h1>
    <p class="muted">${all.length} bouts have a ${esc(SCHOOL.name)} wrestler nobody has named yet. Recognize someone? Post in the ${fbLink('Facebook group')} or tap <b>I know who this is</b> to email the archive, and it'll be updated. "Possibly" means there's a guess that still needs confirming.</p>
    <div class="chips">${[...bySeason].map(([s, ms]) => `<a class="chip" href="#id-${enc(s)}" onclick="document.getElementById('id-${esc(s)}').scrollIntoView();return false">${esc(s)} (${ms.length})</a>`).join('')}</div>
    ${[...bySeason].map(([s, ms]) => `<h2 id="id-${esc(s)}">${esc(s)}</h2><div class="list">${ms.map(m => matchRow(m, { showWrestler: true, year: true, extra: idLink })).join('')}</div>`).join('') || '<div class="card empty">Everyone is identified!</div>'}`;
}

/* In memoriam: Niles West wrestlers and coaches who have passed away (In_Memoriam tab) */
function pageMemoriam() {
  const coaches = DB.memoriam.filter(x => x.coach), wr = DB.memoriam.filter(x => x.w).sort((a, b) => (a.w.cls || '9999').localeCompare(b.w.cls || '9999') || a.w.name.localeCompare(b.w.name));
  const extra = mem => [mem.died, mem.tribute].filter(Boolean).map(esc).join(' · ');
  $app.innerHTML = `<h1>In memoriam</h1>
    <p class="muted">Remembering the ${esc(SCHOOL.name)} wrestlers and coaches who are no longer with us. If someone is missing, or something here should be changed, ${mailLink('please let the archive know', 'In memoriam')}.</p>
    ${coaches.length ? `<h2>Coaches</h2><div class="list mem-list">${coaches.map(({ coach: c, mem }) => `<a class="row" href="#/c/${enc(c.name)}">${listAvatar(COACH_PHOTOS[c.name], c.name, ' style="background:var(--brand);color:#fff"')}<div class="main"><div class="title">${esc(c.name)}</div><div class="sub">${esc([c.head.length ? 'Head coach ' + spans(c.head) : '', c.asst.length ? 'Assistant ' + spans(c.asst) : ''].filter(Boolean).join(' · '))}${extra(mem) ? ' · ' + extra(mem) : ''}</div></div>${CHEV}</a>`).join('')}</div>` : ''}
    ${wr.length ? `<h2>Wrestlers</h2><div class="list mem-list">${wr.map(({ w, mem }) => `<a class="row" href="#/w/${enc(w.key)}">${listAvatar(PROFILE_PHOTOS[w.key], w.name)}<div class="main"><div class="title">${esc(w.name)}</div><div class="sub">${w.cls ? 'Class of ' + esc(w.cls) : ''}${extra(mem) ? ' · ' + extra(mem) : ''}</div></div>${CHEV}</a>`).join('')}</div>` : ''}
    ${DB.memoriam.length ? '' : '<div class="card empty">No one is listed yet.</div>'}`;
}

/* Data check: names in other tabs that don't exactly match Roster → Search Name */
function pageCheck() {
  const uniq = new Map();
  for (const i of DB.issues) { const k = i.tab + '|' + i.raw; if (!uniq.has(k)) uniq.set(k, { ...i, n: 0 }); uniq.get(k).n++; }
  const all = [...uniq.values()].sort((a, b) => a.tab.localeCompare(b.tab) || a.raw.localeCompare(b.raw));
  const fixed = all.filter(i => i.fixed), missing = all.filter(i => !i.fixed);
  const rows = list => `<div class="list">${list.map(i => `<div class="row"><div class="main">
      <div class="title">${esc(i.raw)}</div>
      <div class="sub">${esc(i.tab)} · ${i.n} row${i.n > 1 ? 's' : ''}${i.fixed ? ` · site is using <b>${esc(i.key)}</b>` : ''}</div></div>
      ${i.fixed ? `<a class="chip" href="#/w/${enc(i.key)}">View</a>` : ''}</div>`).join('')}</div>`;
  $app.innerHTML = `<h1>Data check</h1>
    <p class="muted">Every wrestler name in Accolades, Season_Stats and IndividualMatches should match the Roster, by Wrestler_ID or, when the ID is blank, by name plus class year in parentheses. Names that don't match, and IDs that don't fit the name beside them, are listed here. When this page is empty, the data is clean.</p>
    <div class="tiles"><div class="tile"><b>${fixed.length}</b><span>auto-matched</span></div><div class="tile"><b>${missing.length}</b><span>not on Roster</span></div></div>
    ${missing.length ? `<h2>Not on the Roster (${missing.length})</h2><p class="muted small">Add these people to Roster, correct the spelling, or ignore them if they aren't wrestlers. Clips that aren't matches don't get a wrestler page.</p>${rows(missing)}` : ''}
    ${fixed.length ? `<h2>Auto-matched (${fixed.length})</h2><p class="muted small">The site figured these out, but you should still change them in the Sheet to the Roster spelling shown.</p>${rows(fixed)}` : ''}
    ${!all.length ? '<div class="card empty">✅ All names match the Roster.</div>' : ''}`;
}

const awardKey = t => String(t || '').toLowerCase().replace(/\./g, '').trim();
const awardInfo = t => HONOR_INFO[awardKey(t)];
const awardSlug = t => awardKey(t).replace(/[^a-z0-9]+/g, '-');
const awardHref = t => `#/awards?a=${awardSlug(t)}`;

function pageAwards(params) {
  const by = new Map(); for (const s of DB.seasonList) for (const a of honorList(s.accolades)) { const k = awardKey(a.type); if (!by.has(k)) by.set(k, []); by.get(k).push(a); }
  const keys = [...AWARD_ORDER.filter(k => by.has(k) || HONOR_INFO[k]), ...[...by.keys()].filter(k => !AWARD_ORDER.includes(k))];
  const card = k => { const info = HONOR_INFO[k] || {}, list = (by.get(k) || []).slice().reverse(), title = info.name || (list[0]?.type) || k;
    const seasons = new Map(); for (const a of list) { const id = a.season?.id || ''; if (!seasons.has(id)) seasons.set(id, []); seasons.get(id).push(a); }
    const winners = [...seasons].map(([id, as]) => `<li><span class="muted small">${esc(id)}</span> ${as.map(a => wLink(a.w) + (a.n > 1 ? ` <span class="muted small">×${a.n}</span>` : '')).join(', ')}</li>`).join('');
    return `<div class="card award-card" id="aw-${awardSlug(k)}"><h2 style="margin-top:0">${honorIcon(title)} ${esc(title)} <span class="muted small">${list.length ? list.length + (list.length > 1 ? ' honors' : ' honor') : ''}</span></h2>
      ${(info.text || []).map(p => `<p>${esc(p)}</p>`).join('')}
      ${info.coach && DB.coaches.has(info.coach) ? `<p class="small"><a href="#/c/${enc(info.coach)}">Coach ${esc(info.coach)} →</a></p>` : ''}
      ${info.source ? `<p class="muted small">Source: ${esc(info.source)}</p>` : ''}
      ${list.length ? `<details${list.length <= 20 ? ' open' : ''}><summary class="small">Winners by season</summary><ul class="aw-list">${winners}</ul></details>` : ''}</div>`; };
  $app.innerHTML = `${crumbs('<a href="#/records">Record Book</a>', 'Awards')}<h1>Awards &amp; honors</h1>
    <p class="muted">What each ${esc(SCHOOL.name)} wrestling award means, and everyone who has won it. Know the story behind an award, or see a name missing? ${mailLink('Let the archive know', 'Awards')}.</p>
    ${keys.map(card).join('')}`;
  const a = params.get('a'); if (a) { const el = document.getElementById('aw-' + a); if (el) setTimeout(() => el.scrollIntoView({ behavior: 'smooth', block: 'start' }), 50); }
}

function notFound() { $app.innerHTML = `<div class="card empty"><h2>Not found</h2><p>That page isn't in the archive.</p><a class="btn" href="#/">Go home</a></div>`; }

/* ---------------- router ---------------- */
// the same person in the partner school's archive (Niles West <-> Niles East): a career note that names
// the other school's ID, e.g. "Also wrestled for Niles West (W0272)", links to that profile via #/wid/W0272
const PARTNER_RE = () => SCHOOL.partner ? new RegExp('\\b(' + SCHOOL.partner.prefix + '\\d{4})\\b', 'g') : null;
const partnerHref = id => `${SCHOOL.partner.url}#/wid/${id}`;
// "Niles West (W0272)" shows as a linked "Niles West" (no ID on screen); any other bare ID shows as a linked "profile"
const partnerLinks = html => { const re = PARTNER_RE(); if (!re) return html;
  const nm = esc(SCHOOL.partner.name).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return html.replace(new RegExp(nm + '\\s*\\((' + SCHOOL.partner.prefix + '\\d{4})\\)', 'g'), (m, id) => `<a href="${partnerHref(id)}"${SCHOOL.partner.color ? ` style="color:${SCHOOL.partner.color};font-weight:600"` : ''}>${esc(SCHOOL.partner.name)}</a>`)
    .replace(new RegExp('(?<!wid/)\\b(' + SCHOOL.partner.prefix + '\\d{4})\\b', 'g'), id => `<a href="${partnerHref(id)}"${SCHOOL.partner.color ? ` style="color:${SCHOOL.partner.color};font-weight:600"` : ''}>profile</a>`); };
// Career note: a sentence like "Also wrestled for Niles West (W0272) in 1980-81." becomes one button in that
// school's colors ("Also wrestled for Niles West in 1980-81 →"); whatever else the note says stays in the note box
const noteBlock = (note, chipsOnly = false) => {
  if (!note) return '';
  let rest = String(note), chips = '';
  const P = SCHOOL.partner;
  if (P) {
    const nm = P.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const re = new RegExp('Also (wrestled|coached) (?:for|at) ' + nm + '\\s*\\((' + P.prefix + '\\d{4})\\)([^.]*)\\.?', 'g');
    rest = rest.replace(re, (m, verb, id, tail) => {
      chips += `<a class="chip" href="${partnerHref(id)}"${partnerStyle()}>${esc(`Also ${verb} for ${P.name}${tail}`)} →</a>`;
      return '';
    }).trim();
  }
  if (chipsOnly) return chips ? `<div class="plinks">${chips}</div>` : '';
  return (rest ? `<div class="note">${partnerLinks(esc(rest))}</div>${partnerChip(rest)}` : '') + (chips ? `<div class="plinks">${chips}</div>` : '');
};
const partnerChip = note => { const re = PARTNER_RE(); const ids = re ? [...new Set(String(note).match(re) || [])] : [];
  return ids.length ? `<div class="plinks">${ids.map(id => `<a class="chip" href="${partnerHref(id)}"${partnerStyle()}>${esc(SCHOOL.partner.name)} archive profile →</a>`).join('')}</div>` : ''; };
function route() {
  const raw = location.hash.slice(1) || '/';
  // #/wid/E0057: open a wrestler by Wrestler_ID (used by links from the partner school's site)
  const wid = raw.match(/^\/wid\/([A-Za-z]\d{4})/);
  if (wid) { const k = ID_KEY.get(wid[1].toUpperCase()); if (k) { location.replace('#/w/' + enc(k)); return; } }
  const [path, qs] = raw.split('?'); const params = new URLSearchParams(qs || '');
  const parts = path.split('/').filter(Boolean).map(decodeURIComponent);
  const section = parts[0] || 'home';
  document.querySelectorAll('[data-nav]').forEach(a => a.classList.toggle('active',
    a.dataset.nav === section || (a.dataset.nav === 'opp' && section === 'o') || (a.dataset.nav === 'wrestlers' && section === 'w') || (a.dataset.nav === 'records' && section === 'awards') || (a.dataset.nav === 'seasons' && (section === 's' || section === 'e' || section === 't' || section === 'c'))));
  const views = {
    home: () => pageHome(params), search: () => pageSearch(params), wrestlers: () => pageWrestlers(params), w: () => pageWrestler(parts[1], params),
    seasons: () => pageSeasons(params), s: () => pageSeason(parts[1]), e: () => pageEvent(parts[1]), records: () => pageRecords(params), clips: () => pageClips(params), id: () => pageIdentify(), memoriam: () => pageMemoriam(), awards: () => pageAwards(params), t: () => parts[1] ? pageTourn(parts[1]) : pageTourns(), opp: () => pageOpps(), o: () => pageOpp(parts[1]), check: () => pageCheck(), c: () => parts[1] ? pageCoach(parts[1]) : pageCoaches(),
  };
  (views[section] || notFound)();
  $app.insertAdjacentHTML('beforeend', contactFoot());
  const t = { home: '', search: 'Search', wrestlers: 'Wrestlers', w: parts[1] && (findWrestler(parts[1])?.name || parseName(parts[1]).name), seasons: 'Seasons', s: parts[1] && `${parts[1]} Season`, e: 'Event', records: 'Record Book', c: parts[1], check: 'Data check', clips: 'Moments & extras', id: 'Help identify', memoriam: 'In memoriam', t: parts[1] || 'Tournaments', opp: 'Head-to-head', o: parts[1] && `vs. ${oppName(parts[1])}` }[section];
  document.title = (t ? t + ' · ' : '') + SCHOOL.title;
  restorePicks();
  countView();
}
/* Visitor counts (GoatCounter, no cookies; John 2026-12-31): the script in index.html loads with no_onload, and each page
   of the site is counted here as its own path, e.g. /e/2000-12-09-Marist or /east/w/... (the part after "#"). A page
   re-drawn in place (scoring loading late) is not counted twice; local test copies are not counted. */
let lastCounted = '';
function countView(tries = 0) {
  if (!/^https:/.test(location.protocol) || /localhost|127\.0\.0\.1/.test(location.hostname)) return;
  let path = location.pathname.replace(/index\.html$/, '') + (location.hash.slice(1).split('?')[0] || '/').replace(/^\//, '');
  try { path = decodeURIComponent(path); } catch (_) {}   // "John Kessel (1997)", not "John%20Kessel"
  if (path === lastCounted) return;
  if (!window.goatcounter?.count) { if (tries < 20) setTimeout(() => countView(tries + 1), 300); return; }
  lastCounted = path;
  window.goatcounter.count({ path, title: document.title });
}
// Back also returns to the same view: the level / photo button you had picked, a table's sort, an opened "Show all".
// (Pages that keep their choice in the URL, like the Record Book, already do this themselves.)
const PICK_IDS = ['ph', 'lv', 'sslv', 'olv', 'wslv', 'plv'];
const pickMem = JSON.parse(sessionStorage.getItem('pickMem') || '{}');
const savePicks = () => sessionStorage.setItem('pickMem', JSON.stringify(pickMem));
let restoring = false;
function restorePicks() {
  const m = pickMem[urlKey(location.href)]; if (!m) return;
  restoring = true;
  for (const id of PICK_IDS) if (m.c?.[id] != null) document.getElementById(id)?.querySelectorAll('button')[m.c[id]]?.click();
  for (const [id, [k, dir]] of Object.entries(m.t || {})) {
    const tb = document.getElementById(id), th = tb && [...tb.querySelectorAll('th')].find(x => x.dataset.k === k); if (!th) continue;
    tb.dataset.sort = k; tb.dataset.dir = dir === 'asc' ? 'desc' : 'asc'; th.click();   // a click on the sorted column flips it
  }
  const ds = $app.querySelectorAll('details');
  for (const [i, open] of Object.entries(m.d || {})) if (ds[i]) ds[i].open = open;
  restoring = false;
}
document.addEventListener('click', ev => {
  if (restoring || !$app.contains(ev.target)) return;
  const key = urlKey(location.href), mem = () => (pickMem[key] ||= { c: {}, t: {}, d: {} });
  const btn = ev.target.closest('.chips button'), box = btn?.closest('.chips'), th = ev.target.closest('table.rt th'), sum = ev.target.closest('summary');
  if (box && PICK_IDS.includes(box.id)) { mem().c[box.id] = [...box.querySelectorAll('button')].indexOf(btn); if (box.id === 'wslv') delete mem().t.ws; }
  else if (th) { const tb = th.closest('table'); if (tb.id) mem().t[tb.id] = [tb.dataset.sort, tb.dataset.dir]; }
  else if (sum) { const d = sum.parentElement; mem().d[[...$app.querySelectorAll('details')].indexOf(d)] = !d.open; }   // runs just before it flips
  else return;
  savePicks();
});
// Back/forward returns to where you were on the previous page (search results, long lists); clicking a link starts at the top.
let lastPath = '', clicked = false;
const scrollMem = JSON.parse(sessionStorage.getItem('scrollMem') || '{}');
const urlKey = u => (u.split('#')[1] || '/');
// Remember the position continuously while you scroll (not at the moment you leave): phone browsers can move the page
// during a Back before the site hears about it, which used to save the wrong spot.
let curKey = urlKey(location.href), memT = 0;
// pages tidy their own URL with history.replaceState (filters, tabs, search box): keep tracking under the new address
const _replace = history.replaceState.bind(history);
history.replaceState = (...args) => { const was = curKey, from = urlKey(location.href); _replace(...args); const to = urlKey(location.href); if (to !== from && /^\/w\//.test(to) && pickMem[from]) { pickMem[to] = pickMem[from]; savePicks(); } if (was !== null) { curKey = urlKey(location.href); if (scrollMem[was] != null) scrollMem[curKey] = window.scrollY; } };
window.addEventListener('scroll', () => {
  if (urlKey(location.href) !== curKey) return;            // mid-navigation: don't credit this page with another's scroll
  scrollMem[curKey] = window.scrollY;
  clearTimeout(memT); memT = setTimeout(() => sessionStorage.setItem('scrollMem', JSON.stringify(scrollMem)), 150);
}, { passive: true });
document.addEventListener('click', ev => { if (ev.target.closest('a[href^="#"]')) { clicked = true; if (curKey && urlKey(location.href) === curKey) scrollMem[curKey] = window.scrollY; } }, true);
if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
let restoreT = [];
window.addEventListener('hashchange', () => {
  sessionStorage.setItem('scrollMem', JSON.stringify(scrollMem));
  restoreT.forEach(clearTimeout); restoreT = []; clearTimeout(window.rbFocusT);
  const p = location.hash.split('?')[0], back = !clicked; clicked = false;
  if (!back) { delete pickMem[urlKey(location.href)]; savePicks(); }   // a fresh visit starts on the page's usual view
  curKey = null;                                           // ignore scrolls until the new page is drawn and placed
  route();
  const key = urlKey(location.href), saved = scrollMem[key];
  const place = y => { window.scrollTo(0, y); curKey = key; };
  if (back && saved != null) {
    place(saved);
    // re-apply once the browser has finished its own Back handling (iPhone Safari can nudge it)
    requestAnimationFrame(() => { if (window.scrollY !== saved) window.scrollTo(0, saved); });
    restoreT = [80, 300].map(ms => setTimeout(() => { if (Math.abs(window.scrollY - saved) > 2 && urlKey(location.href) === key) window.scrollTo(0, saved); }, ms));
  } else if (p !== lastPath && !location.hash.includes('m=')) place(0);
  else curKey = key;
  lastPath = p;
});

/* Boys / Girls: the whole site shows one side at a time (default Boys), so records, leaderboards and seasons never mix.
 * An event is girls when its BoysOrGirls column says Girls; its bouts, placers and team scores go with it.
 * Season_Stats and Accolades follow the wrestler's Roster BoysOrGirls. A girl who wrestled in boys events is Boys. */
// The side is in the URL ("/?girls#/..."), so links can be shared and Back returns to the side you came from.
const SIDE = new URLSearchParams(location.search).has('girls') ? 'Girls' : 'Boys';
try { localStorage.removeItem('side'); } catch (e) {}   // the old way of remembering the side
const sideUrl = (side, hash) => location.pathname + (side === 'Girls' ? '?girls' : '') + (hash || '#/');
const isGirls = v => (v || '').trim().toLowerCase() === 'girls';
// cross-side bits the filtered data can't see: girls who wrestled on the boys team (Roster Career Note starts
// "Girl on the boys team"), and boys events, so a girls bracket held at the same tournament can point to them
let PIONEERS = [], BOY_EVENTS = [], BOTH_SIDES = new Set();
function sideFilter(t) {
  const evSeason = new Map(t.events.map(r => [r['Event ID'], r['Season']]));
  PIONEERS = t.roster.filter(r => /^girl on the boys team/i.test((r['Career Note'] || '').trim())).map(r => {
    const key = (r['Search Name'] || '').trim() || `${r['Wrestler Name'].trim()} (${(r['ClassOf'] || '').trim()})`;
    const seasons = t.matches.filter(m => (m['Wrestler'] || '').trim() === key).map(m => evSeason.get(m['Event_ID'])).filter(Boolean).sort();
    const mem = (t.memoriam || []).some(m => !/coach/i.test(m['Role'] || '') && (m['Name'] || '').trim().toLowerCase() === key.toLowerCase());
    return { key, name: r['Wrestler Name'].trim(), cls: (r['ClassOf'] || '').trim(), season: seasons[0] || '', mem, note: r['Career Note'].trim().replace(/^girl on the boys team\s*[—–-]?\s*/i, '') };
  }).sort((a, b) => (a.season || '9999').localeCompare(b.season || '9999'));
  BOY_EVENTS = t.events.filter(r => !isGirls(r['BoysOrGirls'])).map(r => ({ id: r['Event ID'], date: r['Date'], name: (r['EventName'] || '').trim() }));
  const gEv = new Set(t.events.filter(r => isGirls(r['BoysOrGirls'])).map(r => r['Event ID']));
  const gW = new Set(t.roster.filter(r => isGirls(r['BoysOrGirls'])).flatMap(r => [r['Search Name'], `${r['Wrestler Name']} (${r['ClassOf'] || ''})`].filter(Boolean)));
  const g = SIDE === 'Girls', keep = inGirls => inGirls === g;
  // a wrestler with bouts on both sides (e.g. a girl in a boys dual and a girls tournament the same season) shows on both
  const rkey = r => (r['Search Name'] || '').trim() || `${(r['Wrestler Name'] || '').trim()} (${(r['ClassOf'] || '').trim()})`;
  const wOn = inG => new Set(t.matches.filter(m => gEv.has(m['Event_ID']) === inG).map(m => (m['Wrestler'] || '').trim()).filter(k => k && !/^(unknown|nw) wrestler\b/i.test(k)));
  const here = wOn(g), there = wOn(!g);
  BOTH_SIDES = new Set(t.roster.filter(r => here.has(rkey(r)) && there.has(rkey(r))).map(rkey));
  return { ...t,
    events: t.events.filter(r => keep(gEv.has(r['Event ID']))),
    matches: t.matches.filter(r => keep(gEv.has(r['Event_ID']))),
    placements: (t.placements || []).filter(r => keep(gEv.has(r['Event ID']))),
    teamscores: (t.teamscores || []).filter(r => keep(gEv.has(r['Event ID']))),
    roster: t.roster.filter(r => keep(isGirls(r['BoysOrGirls'])) || here.has(rkey(r))),
    stats: t.stats.filter(r => keep(gW.has((r['Wrestler'] || '').trim()))),
    accolades: t.accolades.filter(r => keep(gW.has((r['Wrestler'] || '').trim()))),
    ...(g ? { summaries: [], staff: [], standings: [], memoriam: [], links: [], quickpins: [] } : {}) };
}
function sideToggle() {
  const el = document.getElementById('side'); if (!el) return;
  if (SCHOOL.girls === false) { el.remove(); return; }
  el.innerHTML = ['Boys', 'Girls'].map(s => `<button type="button" data-s="${s}" class="${s === SIDE ? 'on' : ''}" aria-pressed="${s === SIDE}">${s}</button>`).join('');
  el.onclick = ev => {
    const s = ev.target.closest('button')?.dataset.s; if (!s || s === SIDE) return;
    // a boys wrestler/event/season page won't exist on the girls side (and vice versa): go to that side's home
    location.assign(sideUrl(s, /^#\/(w|e|s|o|c|t\/)/.test(location.hash) ? '#/' : location.hash));
  };
  document.body.classList.toggle('girls', SIDE === 'Girls');
}

// search boxes: the × clears the box, re-runs the search and keeps the keyboard up
document.addEventListener('click', ev => { const b = ev.target.closest('.searchbox .clr'); if (!b) return;
  ev.preventDefault(); const i = b.parentElement.querySelector('input'); i.value = ''; i.dispatchEvent(new Event('input', { bubbles: true })); i.focus(); });
// a link into the other side (data-side="Boys"/"Girls"): switch, then open that page
document.addEventListener('click', ev => {
  const a = ev.target.closest('a[data-side]'); if (!a || a.dataset.side === SIDE) return;
  ev.preventDefault(); location.assign(sideUrl(a.dataset.side, a.getAttribute('href')));
});
(async function init() {
  try {
    sideToggle();
    const names = Object.keys(TABS);
    const scoring = loadScoring();   // alongside the other tabs
    const former = fetchText('data/former_names.csv').then(parseCSV).catch(() => []);
    const got = await Promise.all(names.map(n => loadTab(TABS[n])));
    const t = {}; names.forEach((n, i) => t[n] = parseCSV(got[i].text));
    DB.live = got.every(g => g.live);
    applyIds(t, await former); applyPhotos(t.photos); applyCaptions(t.captions); applyAwards(t.awards); applyTournNames(t.tournNames);
    build(sideFilter(t));
    lastPath = location.hash.split('?')[0];
    const late = !(await Promise.race([scoring.then(() => true), new Promise(r => setTimeout(() => r(false), 1500))]));
    route();
    if (late) scoring.then(() => { RB = null; if (/^#\/(w|s|records)\b/.test(location.hash)) { const y = scrollY; route(); scrollTo(0, y); } });
  } catch (err) {
    console.error(err);
    $app.innerHTML = `<div class="card empty"><h2>Couldn't load the archive</h2><p>${esc(err.message)}</p><button class="btn" onclick="location.reload()">Try again</button></div>`;
  }
})();

// keep the sticky Record Book list titles just under the top bar, whatever its height on this device
(() => { const tb = document.querySelector('.topbar'); if (!tb) return; const set = () => document.documentElement.style.setProperty('--tb', tb.offsetHeight + 'px'); set(); new ResizeObserver(set).observe(tb); })();
