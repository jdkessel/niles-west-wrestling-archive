/* Niles West Wrestling Archive
 * Reads the published Google Sheet tabs (CSV) and builds the whole site in the browser.
 * Edit the Sheet → the site updates on next load. If Google can't be reached,
 * it falls back to the snapshot CSVs in ./data/.
 */
const SHEET = 'https://docs.google.com/spreadsheets/d/e/2PACX-1vRTqlhxpjjeElhIYzpsOYkWxeMhPKSQrFtePVH8u8Hrnc33_oaPri88wmf8CF5IyK6QqVTHfIR77hGE/pub';
const TABS = {
  events:    { gid: 0,          file: 'Events.csv' },
  matches:   { gid: 189243341,  file: 'IndividualMatches.csv' },
  stats:     { gid: 554488905,  file: 'Season_Stats.csv' },
  summaries: { gid: 904814565,  file: 'Season_Summaries.csv' },
  accolades: { gid: 2031887200, file: 'Accolades.csv' },
  roster:    { gid: 1848966924, file: 'Roster.csv' },
  memoriam:  { gid: 777000001,  file: 'In_Memoriam.csv' },
  links:     { gid: 777000002,  file: 'Links.csv' },
  staff:     { gid: 777000003,  file: 'Assistant_Coaches.csv' },
  standings: { gid: 777000004,  file: 'Conference_Standings.csv' },
  placements:{ gid: 777000005,  file: 'Placements.csv' },
  teamscores:{ gid: 777000006,  file: 'Team_Scores.csv' },
  quickpins: { gid: 1695993402, file: 'Quick_Pins.csv' },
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
  const head = (rows.shift() || []).map(s => s.trim());
  return rows.filter(r => r.some(x => x.trim()))
    .map(r => Object.fromEntries(head.map((k, i) => [k, (r[i] || '').trim()])));
}

async function fetchText(url, ms = 9000) {
  const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), ms);
  try { const r = await fetch(url, { signal: ctl.signal }); if (!r.ok) throw new Error(r.status); return await r.text(); }
  finally { clearTimeout(t); }
}
async function loadTab({ gid, file }) {
  try { return { text: await fetchText(`${SHEET}?gid=${gid}&single=true&output=csv`), live: true }; }
  catch { return { text: await fetchText(`data/${file}`), live: false }; }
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
const FB_GROUP = 'https://www.facebook.com/groups/nileswesthighschoolwrestling';
const MAIL_PARTS = ['info', 'nileswestwrestlingarchive', 'com'];   // forwards to the archive Gmail (Porkbun email forwarding)
const mailAddr = () => `${MAIL_PARTS[0]}@${MAIL_PARTS[1]}.${MAIL_PARTS[2]}`;
const mailLink = (text, subject = '', body = '') =>
  `<a href="#" class="mail" data-subject="${esc(subject)}" data-body="${esc(body)}">${text}</a>`;
document.addEventListener('click', ev => {
  const a = ev.target.closest('a.mail'); if (!a) return;
  ev.preventDefault();
  const q = [a.dataset.subject && 'subject=' + encodeURIComponent(a.dataset.subject), a.dataset.body && 'body=' + encodeURIComponent(a.dataset.body)].filter(Boolean).join('&');
  location.href = `mailto:${mailAddr()}${q ? '?' + q : ''}`;
});
const fbLink = (text = 'Facebook group') => `<a href="${FB_GROUP}" target="_blank" rel="noopener">${text}</a>`;
const contactFoot = () => `<div class="footer contact">Questions, corrections, photos or old results? ${mailLink('Email the archive', 'Niles West Wrestling Archive')} · Join the ${fbLink('Niles West wrestling Facebook group')}${DB.memoriam?.length ? ' · <a href="#/memoriam">In memoriam</a>' : ''}</div>`;

const linkBtns = links => links?.length ? `<div class="plinks">${links.map(l => `<a class="chip" href="${esc(l.url)}" target="_blank" rel="noopener">${esc(l.label)} ↗</a>`).join('')}</div>` : '';
const confShort = n => (n || '').replace(/^Central Suburban League\s*-\s*(\w+) Division$/i, 'CSL $1');
const medal = p => p === 1 ? '🥇' : p === 2 ? '🥈' : p === 3 ? '🥉' : '';
const placeTxt = p => p ? `${medal(p)} ${ordinal(p)}`.trim() : 'Placed';
// IHSA's archive of state brackets: one PDF per year (single class through 1973, then AA, then 3A from 2009)
const ihsaPdf = e => {
  if (!e?.season || !/state/i.test(`${e.id} ${e.name}`) || /sectional|regional/i.test(`${e.id} ${e.name}`)) return '';
  const y = num(e.season.id) + 1;
  return `https://www.ihsa.org/archive/wr/PDF-Brackets/${encodeURIComponent(`State Wrestling ${y}${y <= 1973 ? '' : y <= 2008 ? '-AA' : '-3A'}`)}.pdf`;
};
const memTag = mem => mem ? ' <span class="mem-tag">In memoriam</span>' : '';
// 🏅 tag for anyone whose Links tab entries include a Hall of Fame (e.g. National Wrestling Hall of Fame)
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

function build(t) {
  for (const r of t.roster) {
    const key = r['Search Name'] || `${r['Wrestler Name']} (${r['ClassOf'] || ''})`;
    ROSTER.add(key);
    const n = parseName(key).name.toLowerCase(); BY_NAME.set(n, [...(BY_NAME.get(n) || []), key]);
    const w = W(key); if (w) { w.note = r['Career Note']; w.gender = r['BoysOrGirls']; if (r['ClassOf']) w.cls = r['ClassOf']; }
  }
  for (const r of t.summaries) {
    const s = S(r['Season']); if (!s) continue;
    Object.assign(s, { coach: r['Head Coach'], assistants: r['Assistant Coaches'], dual: r['Dual Record'], conf: r['Conference Finish'],
      photo: r['Team Photo URL'], recap: r['Season Recap'], team: r['Team Name'] });
  }
  for (const r of t.events) {
    const s = S(r['Season']);
    const e = { id: r['Event ID'], date: parseDate(r['Date']), season: s, gender: r['BoysOrGirls'], level: r['Level'] || 'Varsity', type: r['Type'],
      name: r['EventName'], opp: r['Opponent'], host: r['HostSite'], result: r['Result'], nw: r['NW_Score'], os: r['Opp_Score'],
      place: r['NW_Place'], teams: r['Total Teams'], video: r['Full Video URL'], conf: r['Conference'] === 'TRUE', matches: [] };
    DB.events.set(e.id, e); if (s) s.events.push(e);
  }
  for (const r of t.matches) {
    const e = DB.events.get(r['Event_ID']);
    // Clips (MatchType Misc / Awards) like "Introduction" stay on the event page and the Extras page,
    // but don't get a wrestler page and aren't flagged on the Data check
    const isClip = r['MatchType'] && r['MatchType'] !== 'Match';
    // "NW Wrestler ()" = a Niles West wrestler nobody has identified yet; any guess lives in the ID Guess column
    const unknown = /^NW Wrestler\s*(\(\))?$/i.test((r['NW Wrestler'] || '').trim());
    const key = canon(r['NW Wrestler'], 'IndividualMatches', isClip || unknown);
    const w = unknown ? null : ROSTER.has(key) || !isClip ? W(key) : null;
    const m = { id: num(r['Match_ID']), event: e, w, label: r['NW Wrestler'], weight: r['Weight'], opp: r['Opp_Wrestler'], oppSchool: r['Opp_School'] || e?.opp || '',
      outcome: r['Outcome'], rtype: r['ResultType'], time: r['Time'], score: r['Score'], oscore: r['OpponentScore'],
      video: yt(r['YouTubeLink']), mtype: r['MatchType'], round: r['BracketRound'], unknown, guess: (r['ID Guess'] || '').trim() };
    if (unknown) m.label = 'Unidentified wrestler';
    // "Prev Dec" (previous decision): a bracket spot settled by an earlier result; no bout was wrestled and it isn't counted in records
    m.prevDec = /prev/i.test(m.rtype || '');
    if (m.prevDec) m.pdTo = ((r['Raw Description Line'] || '').match(/:\s*(.+?) over /) || [])[1] || '';
    DB.matches.push(m); if (e) e.matches.push(m); if (w) { if (isClip) (w.clips ||= []).push(m); else w.matches.push(m); }
  }
  for (const r of t.stats) {
    const w = W(canon(r['Wrestler'], 'Season_Stats')); const s = S(r['Season']); if (!w) continue;
    const st = { w, season: s, weight: r['Weight'], level: r['Level'], grade: r['Grade'], won: nz(r['Won']), lost: nz(r['Lost']), tied: nz(r['Tied']),
      tp: nz(r['Team Points']), falls: nz(r['Falls']), ftd: nz(r['First Takedown']), td: nz(r['Takedowns']), esc: nz(r['Escapes']), rev: nz(r['Reverses']),
      nf2: nz(r['2-point Near Falls']), nf3: nz(r['3-point Near Falls']), pts: nz(r['Total Points']) };
    w.stats.push(st); if (s) s.stats.push(st);
  }
  for (const r of t.accolades) {
    const w = W(canon(r['NW Wrestler'], 'Accolades')); const s = S(r['Season']); if (!w) continue;
    const a = { w, season: s, type: r['Accolade Type'], notes: r['Notes'] };
    w.accolades.push(a); if (s) s.accolades.push(a);
  }
  const byDate = (a, b) => (a.date || 0) - (b.date || 0);
  for (const s of DB.seasons.values()) s.events.sort(byDate);
  const RND = ['1st round', '2nd round', 'quarter-finals', 'semi-finals', 'consolation', 'consolation semi-finals', 'consolation finals', '1st place match', '3rd place match', '5th place match'];
  // a bout with no round listed is treated as an early round, so it lands before semis/finals of the same tournament
  const rr = m => { if (!m.round) return -1; const i = RND.indexOf(m.round.toLowerCase().trim()); return i < 0 ? 50 : i; };
  // bracket bouts: keep each wrestler's run together, in bracket order (so a Prev Dec added later still lands in the right spot)
  // duals: video order when every bout is timed in one video, otherwise weight order (HWT last), then Match_ID
  const wnum = m => { const n = parseFloat(m.weight); return isNaN(n) ? (/h/i.test(m.weight || '') ? 999 : 1e4) : n; };
  for (const e of DB.events.values()) {
    if (e.type === 'Dual') {
      const v = e.matches[0]?.video?.id, timed = v && e.matches.every(m => m.video?.id === v);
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
    const nw = s.standings?.find(x => x.school === 'Niles West');
    const flagged = s.events.filter(e => e.conf && e.type === 'Dual' && e.level === 'Varsity' && /^[WLT]$/.test(e.result));
    const cnt = o => flagged.filter(e => e.result === o).length;
    s.confRec = nw && nw.w != null && nw.l != null ? { w: nw.w, l: nw.l, t: nw.t || 0 } : flagged.length ? { w: cnt('W'), l: cnt('L'), t: cnt('T') } : null;
    if (s.standings) {
      const pct = x => (x.w + (x.t || 0) / 2) / ((x.w + x.l + (x.t || 0)) || 1);
      const full = s.standings.every(x => x.w != null && x.l != null);
      s.standings.sort((a, b) => (b.w ?? -1) - (a.w ?? -1) || (a.l ?? 99) - (b.l ?? 99) || a.school.localeCompare(b.school));
      if (full && nw && s.standings.length > 1) s.confPlace = 1 + s.standings.filter(x => pct(x) > pct(nw)).length;
    }
  }
  // Placements tab: individual tournament placings (from the old Access DB), linked to Events + Roster
  DB.placings = [];
  for (const r of t.placements || []) {
    const e = DB.events.get((r['Event ID'] || '').trim()), w = DB.wrestlers.get(canon(r['Wrestler'], 'Placements')); if (!e || !w) continue;
    const p = { e, w, weight: (r['Weight'] || '').trim(), place: num(r['Place']) || null };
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
    const name = (r['Name'] || '').trim(), url = (r['URL'] || '').trim(); if (!name || !/^https?:\/\//i.test(url)) continue;
    const who = DB.coaches.get(name) || DB.wrestlers.get(canon(name, 'Links'));
    if (who) (who.links ||= []).push({ label: (r['Label'] || '').trim() || url, url });
  }
  DB.coachList = [...DB.coaches.values()].sort((a, b) => (a.head[0] || a.asst[0]).start - (b.head[0] || b.asst[0]).start);
  for (const [k, w] of DB.wrestlers) if (/^NW Wrestler$/i.test(w.name) || ((/\?/.test(w.name) || /^NW /.test(w.name)) && !w.matches.length && !w.stats.length && !w.accolades.length)) DB.wrestlers.delete(k);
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
// weekly honors (Chief of the Week, Alpha Wolf…) are one Accolades row per week; show them once per wrestler per season with a count
const WEEKLY = /^(chief of the week|alpha wolf)$/i;
function honorList(accs) {
  const out = [], seen = new Map();
  for (const a of accs) {
    if (!WEEKLY.test(a.type)) { out.push(a); continue; }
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
const TOURN_ALIAS = { 'Bulldog Invitational': 'Mahomet-Seymour Bulldog Invitational', 'Mahomet Seymour Tournament': 'Mahomet-Seymour Bulldog Invitational',
  'Bob Moore - Prettyman Tournament': 'Bob Moore Invitational', 'Glenbrook North': 'Glenbrook North Tournament', 'Niles West': 'Niles West Tournament',
  'Glenbrook South Tournament': 'Rus Erb Tournament', 'Rus Erb Memorial Tournament': 'Rus Erb Tournament' };
const tournKey = n => TOURN_ALIAS[n.trim()] || n.trim();
const oppName = n => (n || '').replace(/\s+High School$/i, '');
const oLink = n => DB.opps?.has(n) ? `<a href="#/o/${enc(n)}">${esc(oppName(n))}</a>` : esc(oppName(n));
const pct3 = v => v == null ? '—' : v.toFixed(3).replace(/^0/, '');
const LVL_SHORT = { JV: 'JV', Freshman: 'Frosh', Sophomore: 'Soph' };
const lvlTag = e => e && e.level && e.level !== 'Varsity' ? ` <span class="lvl" title="${esc(e.level)}">${esc(LVL_SHORT[e.level] || e.level)}</span>` : '';
const isBout = m => !m.mtype || m.mtype === 'Match';
const eBouts = e => e.matches.filter(isBout);
// a "Dual Team Tournament" event with one opponent is really a dual: show it as "vs. Holy Cross" with the tournament name underneath
const isDualLike = e => !!e && (e.type === 'Dual' || (!!e.opp && /dual/i.test(e.name || '')));
const eTitle = e => !e ? '' : isDualLike(e) ? `vs. ${e.opp || 'Unknown'}` : (e.name || e.opp || 'Tournament');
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
  const idNW = m.unknown ? ` <span class="idq">${mailLink('name them?', `Match ${m.id}: Niles West wrestler`, `Match ${m.id}\n${eTitle(e)} ${d ? fmtDate(d) : ''}\n${m.weight ? 'Weight: ' + m.weight + '\n' : ''}Opponent: ${[m.opp, m.oppSchool].filter(Boolean).join(', ') || '?'}\n${m.video?.url || ''}\n\nThe Niles West wrestler was: `)}</span>` : '';
  const who = opts.showWrestler ? `<div class="title">${m.unknown ? `<span class="unk" title="Unidentified Niles West wrestler">?</span>${idNW}${m.guess ? ` <span class="muted small">· possibly ${esc(m.guess.replace(/\?+$/, ''))}</span>` : ''}` : esc(m.w ? m.w.name : m.label)}${m.weight ? ` <span class="muted small">${esc(wtTxt(m.weight))}</span>` : ''}${opts.noLevel ? '' : lvlTag(e)}</div>`
    : `<div class="title">${esc(eTitle(e))}${lvlTag(e)}</div>`;
  const oppBits = [m.opp, m.oppSchool].filter(Boolean).join(', ');
  const kind = m.mtype && m.mtype !== 'Match' ? m.mtype : m.round;
  if (m.prevDec) m = { ...m, rtype: `previous decision${m.pdTo ? ' to ' + m.pdTo : ''} · not wrestled, not counted`, outcome: '' };
  const vs = isBout(m) ? 'vs. ' : '';
  // opponent not named yet: show "vs. ?" plus a small "name them?" email link (opponents' families see the site too)
  const unkOpp = isBout(m) && !m.opp && e && !m.prevDec;
  const oppTxt = unkOpp ? 'vs. ?' + (m.oppSchool && (opts.showWrestler || e.type !== 'Dual') ? ' (' + oppName(m.oppSchool) + ')' : '')
    : opts.showWrestler ? (oppBits ? vs + oppBits : '') : (m.opp ? vs + m.opp + (e?.type !== 'Dual' && m.oppSchool ? ' (' + oppName(m.oppSchool) + ')' : '') : '');
  const sub = [oppTxt, kind, m.rtype, m.score && m.oscore ? `${m.score}–${m.oscore}` : '', m.time]
    .filter(Boolean).join(' · ');
  const idOpp = unkOpp ? ` <span class="idq">${mailLink('name them?', `Match ${m.id}: opponent`, `Match ${m.id}\n${eTitle(e)} ${d ? fmtDate(d) : ''}\nNiles West: ${m.w ? m.w.name : m.label || ''}${m.weight ? ' (' + m.weight + ')' : ''}\n${m.oppSchool ? 'Opponent school: ' + m.oppSchool + '\n' : ''}${m.video?.url || ''}\n\nThe opponent was: `)}</span>` : '';
  const href = opts.showWrestler && m.w ? `#/w/${enc(m.w.key)}` : opts.showWrestler && m.unknown ? '' : e ? `#/e/${enc(e.id)}` : '';
  // on cross-event lists (search, head-to-head, clips) say which meet the bout was at
  const evLine = opts.showWrestler && opts.year && e ? `<div class="sub ev"><a href="#/e/${enc(e.id)}">${e.type === 'Dual' ? 'Dual meet' : '🏆 ' + esc(eTitle(e))}${e.type !== 'Dual' && e.host && e.host !== 'Niles West' && !(eTitle(e) || '').includes(e.host) ? ' @ ' + esc(e.host) : ''}</a></div>` : '';
  return `<div class="row match">
    ${d ? `<div class="when">${MONTHS[d.getMonth()]}<b>${d.getDate()}</b>${opts.year ? d.getFullYear() : ''}</div>` : ''}
    <div class="main">${href ? `<a href="${href}" style="color:inherit">${who}</a>` : who}<div class="sub">${esc(sub) || '&nbsp;'}${idOpp}</div>${evLine}${opts.extra ? opts.extra(m) : ''}</div>
    ${m.prevDec ? '<span class="badge n" title="Previous decision: settled by an earlier bout, not wrestled and not counted in records">PD</span>' : badge(m.outcome)} ${watchBtn(m.video?.url)}</div>`;
}

/* sortable responsive tables */
function table(id, cols, rows, sortKey, dir = 'desc') {
  return `<div class="tbl-wrap"><table class="rt" id="${id}" data-sort="${sortKey}" data-dir="${dir}">
    <thead><tr>${cols.map(c => `<th class="${c.num ? 'num' : ''}" data-k="${c.k}">${c.h}</th>`).join('')}</tr></thead>
    <tbody></tbody></table></div>`;
}
function fillTable(id, cols, rows) {
  const tb = document.getElementById(id); if (!tb) return;
  tb.querySelector('thead tr').innerHTML = cols.map(c => `<th class="${c.num ? 'num' : ''} ${c.cls === 'hide-m' ? 'hide-m' : ''}" data-k="${c.k}">${c.h}</th>`).join('');
  const draw = () => {
    const k = tb.dataset.sort, dir = tb.dataset.dir === 'asc' ? 1 : -1, col = cols.find(c => c.k === k);
    const sorted = [...rows].sort((a, b) => { const x = col.v(a), y = col.v(b); if (x == null || y == null) return (x == null) - (y == null); return (typeof x === 'number' ? x - y : String(x).localeCompare(String(y))) * dir; });
    tb.querySelectorAll('th').forEach(th => th.dataset.k === k ? th.dataset.dir = tb.dataset.dir : delete th.dataset.dir);
    tb.querySelector('tbody').innerHTML = sorted.map(r => `<tr>${cols.map(c => `<td class="${c.num ? 'num' : ''} ${c.cls || ''}" data-label="${c.h}">${c.html ? c.html(r) : c.v(r) == null ? '<span class="muted">—</span>' : esc(c.v(r))}</td>`).join('')}</tr>`).join('');
  };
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
  const events = [...DB.events.values()].filter(e => hit(`${e.opp} ${e.name} ${e.season?.id || ''} ${e.host === 'Niles West' ? '' : e.host}`))
    .sort((a, b) => (b.date || 0) - (a.date || 0)).slice(0, 40);
  const seasons = DB.seasonList.filter(s => hit(`${s.id} ${s.team || ''}`)).slice(0, 10);
  // bouts vs. an opposing wrestler, oldest first so a rivalry reads in order
  const opps = DB.matches.filter(m => m.opp && hit(m.opp))
    .sort((a, b) => (a.event?.date || 0) - (b.event?.date || 0) || a.id - b.id).slice(0, 25);
  // bouts against a school (Opp_School), newest first — e.g. "mahomet" finds every bout vs. Mahomet-Seymour
  const guesses = DB.matches.filter(m => m.unknown && m.guess && hit(m.guess)).slice(0, 25);
  const vsAll = DB.matches.filter(m => (m.w || m.unknown) && (!m.mtype || m.mtype === 'Match') && m.oppSchool && hit(m.oppSchool) && !opps.includes(m))
    .sort((a, b) => (b.event?.date || 0) - (a.event?.date || 0));
  const coaches = DB.coachList.filter(c => hit(c.name));
  const schools = DB.oppList.filter(o => hit(o.name)).slice(0, 10);
  // tournament series: by name, or by host only when (nearly) every year was held there — so "glenbard north" doesn't
  // pull in the IHSA Sectional just because it rotated there once, but a school's own invitational still shows
  const tourns = DB.tournList.filter(t => hit(t.name) || (t.events.length && t.events.filter(e => e.host && hit(e.host)).length >= 0.75 * t.events.length)).slice(0, 8);
  return { guesses, coaches, wrestlers, events, seasons, opps, schools, tourns, vs: vsAll.slice(0, 50), vsTotal: vsAll.length };
}
function renderResults(r) {
  if (!r) return '';
  const n = r.guesses.length + r.tourns.length + r.vs.length + r.schools.length + r.coaches.length + r.wrestlers.length + r.events.length + r.seasons.length + r.opps.length;
  if (!n) return '<div class="empty">No matches found.</div>';
  let h = '';
  if (r.coaches.length) h += `<h3>Coaches</h3><div class="list">${r.coaches.map(coachRow).join('')}</div>`;
  if (r.schools.length) h += `<h3>Head-to-head</h3><div class="list">${r.schools.map(oppRow).join('')}</div>`;
  if (r.tourns.length) h += `<h3>Tournaments</h3><div class="list">${r.tourns.map(tournRow).join('')}</div>`;
  if (r.wrestlers.length) h += `<h3>Wrestlers</h3><div class="list">${r.wrestlers.map(wrestlerRow).join('')}</div>`;
  if (r.guesses.length) h += `<h3>Unidentified clips that might be them</h3><div class="list">${r.guesses.map(m => matchRow(m, { showWrestler: true, year: true })).join('')}</div>`;
  if (r.seasons.length) h += `<h3>Seasons</h3><div class="list">${r.seasons.map(s => `<a class="row" href="#/s/${enc(s.id)}"><div class="main"><div class="title">${esc(s.id)} season</div><div class="sub">${esc(s.coach || '')}</div></div>${CHEV}</a>`).join('')}</div>`;
  if (r.events.length) h += `<h3>Meets &amp; tournaments</h3><div class="list">${r.events.map(eventRow).join('')}</div>`;
  if (r.vs.length) {
    const one = r.schools.length === 1 ? r.schools[0] : null;
    h += `<h3>Bouts vs. these schools <span class="muted small">· ${r.vsTotal}${r.vsTotal > r.vs.length ? `, newest ${r.vs.length} shown` : ''}</span></h3>
      <div class="list">${r.vs.map(m => matchRow(m, { showWrestler: true, year: true })).join('')}</div>
      ${one && r.vsTotal > r.vs.length ? `<p><a class="chip" href="#/o/${enc(one.name)}">See all bouts vs. ${esc(oppName(one.name))} →</a></p>` : ''}`;
  }
  if (r.opps.length) h += `<h3>Opposing wrestlers</h3><div class="list">${r.opps.map(m => matchRow(m, { showWrestler: true, year: true })).join('')}</div>`;
  return h;
}
function wrestlerRow(w) {
  const bits = [w.cls ? `Class of ${w.cls}` : '', w.stats.length ? `${record(w.won, w.lost, w.tied)} career` : '', w.bouts ? `${w.bouts} match${w.bouts > 1 ? 'es' : ''}` : '', w.accolades.length ? `🏅 ${honorList(w.accolades).length}` : ''].filter(Boolean).join(' · ');
  return `<a class="row" href="#/w/${enc(w.key)}">${listAvatar(PROFILE_PHOTOS[w.key], w.name)}<div class="main"><div class="title">${esc(w.name)}${memTag(w.memorial)}${hofTag(w)}</div><div class="sub">${bits}</div></div>${CHEV}</a>`;
}
function eventRow(e) {
  const d = e.date;
  const sub = [isDualLike(e) ? e.name : '',e.level !== 'Varsity' ? e.level : '', e.host ? '@ ' + e.host : '', eBouts(e).length ? `${eBouts(e).length} bout${eBouts(e).length > 1 ? 's' : ''}` : ''].filter(Boolean).join(' · ');
  return `<a class="row" href="#/e/${enc(e.id)}">${d ? `<div class="when" style="flex:none;width:46px;text-align:center;font-size:.72rem;color:var(--muted);line-height:1.1">${MONTHS[d.getMonth()]}<b style="display:block;font-size:1.05rem;color:var(--ink)">${d.getDate()}</b>${d.getFullYear()}</div>` : ''}
    <div class="main"><div class="title">${esc(eTitle(e))}</div><div class="sub">${esc(sub) || '&nbsp;'}</div></div>${eResult(e)}${e.video || e.matches.some(m => m.video?.url) ? ' <span title="Video available">🎥</span>' : ''}</a>`;
}
function bindSearch(input, out, syncUrl) {
  // syncUrl = the page's base hash ('#/search' or '#/'): the typed search is kept in the address so Back returns to it
  const go = () => { out.innerHTML = renderResults(search(input.value)); if (syncUrl) history.replaceState(null, '', syncUrl + (input.value.trim() ? '?q=' + enc(input.value) : '')); };
  let t; input.addEventListener('input', () => { clearTimeout(t); t = setTimeout(go, 120); });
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
    $app.innerHTML = `<section class="hero"><h1>Niles West Girls Wrestling</h1><p>Girls wrestling results are being added to the archive. Check back soon, or switch to <b>Boys</b> at the top.</p></section>`;
    return;
  }
  const vids = DB.matches.filter(m => m.video?.url && isBout(m)).length;  // bouts only, not award/intro clips
  const first = DB.seasonList[0]?.id.slice(0, 4);
  const decades = [...new Set(DB.seasonList.map(s => decadeOf(s.start)))];
  $app.innerHTML = `
  <section class="hero">
    <h1>Niles West ${SIDE === 'Girls' ? 'Girls ' : ''}Wrestling</h1>
    <p>Preserving Niles West wrestling history — results, stats and video since ${esc(first)}.</p>
    ${searchBox(params?.get('q') || '')}
    <div class="stats-row">
      <div class="stat"><b>${DB.seasonList.length}</b><span>seasons</span></div>
      <div class="stat"><b>${DB.wrestlers.size}</b><span>wrestlers</span></div>
      <div class="stat"><b>${DB.events.size}</b><span>meets &amp; tournaments</span></div>
      <div class="stat"><b>${vids.toLocaleString()}</b><span>matches on video</span></div>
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
      <a class="tile" href="#/id"><b>🔎</b>Help identify<br><span>Know who's in these clips?</span></a>
      <a class="tile" href="#/memoriam"><b>🕯️</b>In memoriam<br><span>Remembering wrestlers &amp; coaches</span></a>
    </div>
    ${SIDE === 'Girls' && PIONEERS.length ? `<h2>Girls on the boys team</h2>
    <p class="muted small" style="margin-top:-4px">Before Niles West had girls wrestling, these girls wrestled for the boys team. Their matches count on the Boys side.</p>
    <div class="list">${PIONEERS.map((p, i) => `<a class="row" href="#/w/${enc(p.key)}" data-side="Boys">${listAvatar(PROFILE_PHOTOS[p.key], p.name)}<div class="main"><div class="title">${esc(p.name)}${p.cls ? ` <span class="muted small">Class of ${esc(p.cls)}</span>` : ''}${i === 0 ? ' <span class="badge first">first known</span>' : ''}</div><div class="sub">${esc([p.season, p.note].filter(Boolean).join(' · '))}</div></div>${CHEV}</a>`).join('')}</div>` : ''}
    <h2>Jump to a decade</h2>
    <div class="chips">${decades.map(d => `<a class="chip" href="#/seasons?d=${d}">${d}s</a>`).join('')}</div>
    <h2>Latest video additions</h2>
    <div class="list">${latestVideoEvents(6).map(eventRow).join('')}</div>
  </div>
  <div class="footer">${DB.live ? 'Live from the archive spreadsheet' : 'Showing saved snapshot of the archive'} · <a href="https://www.youtube.com/results?search_query=Niles+West+Wrestling" target="_blank" rel="noopener">YouTube</a> · <a href="#/check">Data check</a></div>`;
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

function pageWrestler(key, params) {
  const w = DB.wrestlers.get(key);
  if (!w) return notFound();
  const falls = sumN(w.stats, 'falls');
  const recTile = w.won != null && w.lost == null ? [w.won, 'career wins (losses not recorded)'] : [record(w.won, w.lost, w.tied), 'career record' + (w.recIncomplete ? ' (some seasons incomplete)' : '')];
  const known = w.matches.filter(m => 'WLT'.includes(m.outcome) && m.outcome);
  const hl = +params.get('m');
  const bySeason = new Map();
  for (const m of w.matches) { const k = m.event?.season?.id || 'Unknown season'; if (!bySeason.has(k)) bySeason.set(k, []); bySeason.get(k).push(m); }
  // season by season: Season_Stats rows; a blank row, or a varsity season with bouts but no row, gets a partial record from bouts on file (*)
  const hasOfficial = w.stats.some(s => !blankStat(s));
  const wsRows = w.stats.map(r => { if (!blankStat(r) || !r.season) return r; const t = boutTally(w, r.season); return t.n ? { ...r, won: t.won, lost: t.lost, tied: t.tied || null, falls: t.falls, est: true } : r; });
  for (const s of new Set(w.matches.map(m => m.event?.season).filter(s => s && !w.stats.some(r => r.season === s)))) {
    const t = boutTally(w, s); if (!t.n) continue;
    const c = new Map(); for (const m of w.matches) if (m.event?.season === s && m.event.level === 'Varsity' && m.weight) c.set(m.weight, (c.get(m.weight) || 0) + 1);
    wsRows.push({ season: s, weight: [...c].sort((a, b) => b[1] - a[1])[0]?.[0] || '', won: t.won, lost: t.lost, tied: t.tied || null, falls: t.falls, est: true });
  }
  const EST = '<span class="est" title="from bouts on file only — likely incomplete">*</span>';

  $app.innerHTML = `${crumbs('<a href="#/wrestlers">Wrestlers</a>', esc(w.name))}
  <div class="phead">${photoAvatar(PROFILE_PHOTOS[w.key], w.name, `<div class="avatar">${esc(initials(w.name))}</div>`)}<div><h1>${esc(w.name)}</h1>${hofTag(w) ? `<div>${hofTag(w).trim()}</div>` : ''}
    <div class="sub">${w.cls ? `Class of ${esc(w.cls)}` : 'Class year unknown'}${(() => { const wts = [...new Set(w.stats.map(s => s.weight).filter(Boolean))]; return wts.length ? ` · ${esc(wts.join(', '))} lbs` : ''; })()}</div></div></div>
  ${memLine(w.memorial)}${linkBtns(w.links)}
  ${w.coach ? `<p class="small" style="margin:6px 0 0">Also coached at Niles West: <a href="#/c/${enc(w.coach.name)}">${esc([...new Set(Object.values(w.coach.levels || {}))].join(' / ') || 'Assistant')} coach ${esc(spans(w.coach.asst))} →</a></p>` : ''}
  ${w.note ? `<div class="note">${esc(w.note)}</div>` : ''}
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
    <div class="list">${w.placings.map(p => `<a class="row" href="#/e/${enc(p.e.id)}"><div class="main"><div class="title">${placeTxt(p.place)}${p.weight ? ` <span class="muted small">${esc(wtTxt(p.weight))}</span>` : ''}</div><div class="sub">${esc(eTitle(p.e))} · ${esc(p.e.season?.id || '')}</div></div>${CHEV}</a>`).join('')}</div>` : ''}
  ${wsRows.length ? `<h2>Season by season</h2>${table('ws', [], [], 'season', 'asc')}${wsRows.some(r => r.est) ? `<p class="muted small" style="margin-top:6px">* Counted from the bouts on file only, so likely incomplete. Not an official season record.</p>` : ''}` : ''}
  <h2>Matches${w.matches.length ? ` <span class="muted small">· ${w.matches.length}${(t => t > w.matches.length ? ` of ${t} on file` : '')(w.stats.length && w.won != null && w.lost != null ? w.won + w.lost + (w.tied || 0) : 0)}${w.videos && w.videos < w.matches.length ? ` · ${w.videos} on video` : ''}</span>` : ''}</h2>
  ${bySeason.size > 1 ? `<div class="chips" id="wsel" role="group" aria-label="Show one season"><button class="chip on" data-s="">All</button>${[...bySeason].map(([sid, ms]) => { const s = DB.seasons.get(sid), y = s ? schoolYr(w, s) : ''; return `<button class="chip" data-s="${esc(sid)}">${esc(sid)}${y ? ` · ${y}` : ''} <span class="muted small">${ms.length}</span></button>`; }).join('')}</div>` : ''}
  ${w.matches.length ? [...bySeason].map(([sid, ms]) => `<div class="sgrp" data-s="${esc(sid)}"><h3 style="margin-top:14px">${DB.seasons.has(sid) ? sLink(DB.seasons.get(sid)) + yrTag(w, DB.seasons.get(sid)) : esc(sid)} <span class="muted small">· ${ms.length}</span></h3>
    <div class="list">${ms.map(m => matchRow(m).replace('<div class="row match"', `<div class="row match" ${m.id === hl ? 'id="hl" style="background:var(--gold-soft)"' : ''}`)).join('')}</div></div>`).join('')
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
  if (wsRows.length) fillTable('ws', [
    { k: 'season', h: 'Season', v: r => r.season?.start || 0, html: r => sLink(r.season), cls: 'lead' },
    { k: 'yr', h: 'Yr', v: r => YEARS.indexOf(schoolYr(w, r.season)), html: r => schoolYr(w, r.season) || '—' },
    { k: 'wt', h: 'Wt', v: r => num(r.weight), html: r => esc(r.weight), num: 1 },
    { k: 'rec', h: 'Record', v: r => r.won, html: r => record(r.won, r.lost, r.tied) + (r.est ? EST : ''), num: 1 },
    { k: 'falls', h: 'Falls', v: r => r.falls, html: r => r.falls == null ? '' : r.falls + (r.est ? EST : ''), num: 1 },
    { k: 'td', h: 'TD', v: r => r.td, num: 1 },
    { k: 'tp', h: 'Team Pts', v: r => r.tp, num: 1 },
    { k: 'pts', h: 'Total Pts', v: r => r.pts, num: 1, cls: 'hide-m' },
  ], wsRows);
  if (hl) document.getElementById('hl')?.scrollIntoView({ block: 'center' });
}

// Seasons and Tournaments are two views of the same schedule, so they share one switch
const seasonSeg = on => `<div class="seg"><a href="#/seasons"${on === 's' ? ' class="on"' : ''}>By season</a><a href="#/t"${on === 't' ? ' class="on"' : ''}>By tournament</a></div>`;
function pageSeasons(params) {
  const decades = [...new Set(DB.seasonList.map(s => decadeOf(s.start)))];
  let dec = params.get('d') || '';
  $app.innerHTML = `<h1>Seasons</h1>${seasonSeg('s')}<div class="chips" id="dec"><button class="chip" data-d="">All</button>${decades.map(d => `<button class="chip" data-d="${d}">${d}s</button>`).join('')}</div><div class="grid cols-2 cols-3" id="sl"></div>`;
  const draw = () => {
    const list = DB.seasonList.filter(s => !dec || decadeOf(s.start) === +dec).reverse();
    document.getElementById('sl').innerHTML = list.map(s => {
      const duals = s.events.filter(e => e.type === 'Dual' && e.level === 'Varsity');
      const w = duals.filter(e => e.result === 'W').length, l = duals.filter(e => e.result === 'L').length, t = duals.filter(e => e.result === 'T').length;
      const bouts = s.events.reduce((n, e) => n + eBouts(e).length, 0), vids = s.events.reduce((n, e) => n + e.matches.filter(m => isBout(m) && m.video?.url).length, 0);
      return `<a class="card season-card" href="#/s/${enc(s.id)}"><div class="yr">${esc(s.id)}</div>
        <div class="muted small">${esc(s.coach ? 'Coach ' + s.coach : '')}</div>
        <div style="margin-top:6px">${s.dual ? esc(s.dual) : w + l + t ? `Duals ${record(w, l, t)}` : '<span class="muted">No results yet</span>'}</div>
        <div class="muted small" style="margin-top:4px">${[s.events.length ? s.events.length + (s.events.length > 1 ? ' events' : ' event') : '', bouts ? bouts + (bouts > 1 ? ' bouts' : ' bout') : '', vids ? `<span title="Bouts with video">🎥 ${vids}</span>` : '', s.accolades.length ? '🏅 ' + honorList(s.accolades).length : ''].filter(Boolean).join(' · ')}</div></a>`;
    }).join('');
    document.querySelectorAll('#dec .chip').forEach(c => c.classList.toggle('on', c.dataset.d === dec));
    history.replaceState(null, '', `#/seasons${dec ? '?d=' + dec : ''}`);
  };
  document.getElementById('dec').onclick = e => { if (e.target.dataset.d !== undefined) { dec = e.target.dataset.d; draw(); } };
  draw();
}

/* Profile photos on wrestler pages, keyed "Name (ClassOf)": [square crop, full-size photo, credit]. Tap to enlarge. */
const listAvatar = (p, name, style = '') => p ? `<div class="avatar lphoto"><img src="${esc(p[0])}" alt="" loading="lazy"></div>` : `<div class="avatar"${style}>${esc(initials(name))}</div>`;
const photoAvatar = (p, name, fallback) => p ? `<a class="avatar pphoto" href="${esc(p[1])}" data-lb data-cap="${esc(name + ' · ' + p[2])}"><img src="${esc(p[0])}" alt="${esc(name)}"></a>` : fallback;
const PROFILE_PHOTOS = {
  'Robert Herkert (1962)': ['photos/herkert-profile.jpg', 'photos/1961-62-herkert-portrait.jpg', 'Photo courtesy of the 1962 Spectrum yearbook'],

  'Jerry Kahn ()': ['photos/pf/jerry-kahn-1962.jpg', 'photos/1961-62-varsity.jpg', 'Photo courtesy of the 1962 Spectrum yearbook (varsity team photo)'],
  'Walter Kummerow (1964)': ['photos/pf/walter-kummerow-1964-1962.jpg', 'photos/1961-62-varsity.jpg', 'Photo courtesy of the 1962 Spectrum yearbook (varsity team photo)'],
  'Russ Lain (1964)': ['photos/pf/russ-lain-1964-1962.jpg', 'photos/1961-62-varsity.jpg', 'Photo courtesy of the 1962 Spectrum yearbook (varsity team photo)'],
  'Barry Gelfand (1966)': ['photos/pf/barry-gelfand-1966-1964.jpg', 'photos/1963-64-varsity.jpg', 'Photo courtesy of the 1964 Spectrum yearbook (varsity team photo)'],
  'Robert Mueller (1965)': ['photos/pf/robert-mueller-1965-1964.jpg', 'photos/1963-64-varsity.jpg', 'Photo courtesy of the 1964 Spectrum yearbook (varsity team photo)'],
  'Rich Lee (1967)': ['photos/pf/rich-lee-1967-1964.jpg', 'photos/1963-64-varsity.jpg', 'Photo courtesy of the 1964 Spectrum yearbook (varsity team photo)'],
  'Chuck Friedman (1966)': ['photos/pf/chuck-friedman-1966-1964.jpg', 'photos/1963-64-varsity.jpg', 'Photo courtesy of the 1964 Spectrum yearbook (varsity team photo)'],
  'Mark Yohanna (1967)': ['photos/pf/mark-yohanna-1967-1964.jpg', 'photos/1963-64-frosh-soph.jpg', 'Photo courtesy of the 1964 Spectrum yearbook (frosh-soph team photo)'],
  'R. Thomas ()': ['photos/pf/r-thomas-1964.jpg', 'photos/1963-64-varsity.jpg', 'Photo courtesy of the 1964 Spectrum yearbook (varsity team photo)'],
  'P. Chaitkin ()': ['photos/pf/p-chaitkin-1964.jpg', 'photos/1963-64-varsity.jpg', 'Photo courtesy of the 1964 Spectrum yearbook (varsity team photo)'],
  'J. Phelan ()': ['photos/pf/j-phelan-1964.jpg', 'photos/1963-64-varsity.jpg', 'Photo courtesy of the 1964 Spectrum yearbook (varsity team photo)'],
  'D. Swanson ()': ['photos/pf/d-swanson-1964.jpg', 'photos/1963-64-varsity.jpg', 'Photo courtesy of the 1964 Spectrum yearbook (varsity team photo)'],
  'S. Soloman ()': ['photos/pf/s-soloman-1964.jpg', 'photos/1963-64-varsity.jpg', 'Photo courtesy of the 1964 Spectrum yearbook (varsity team photo)'],
  'Don Kuehn (1964)': ['photos/pf/don-kuehn-1964-1964.jpg', 'photos/1963-64-varsity.jpg', 'Photo courtesy of the 1964 Spectrum yearbook (varsity team photo)'],
  'D. Saultzman ()': ['photos/pf/d-saultzman-1964.jpg', 'photos/1963-64-varsity.jpg', 'Photo courtesy of the 1964 Spectrum yearbook (varsity team photo)'],
  'Raymond Burke ()': ['photos/pf/r-burke-1964.jpg', 'photos/1963-64-varsity.jpg', 'Photo courtesy of the 1964 Spectrum yearbook (varsity team photo)'],
  'Jack Wu ()': ['photos/pf/jack-wu-1964.jpg', 'photos/1963-64-varsity.jpg', 'Photo courtesy of the 1964 Spectrum yearbook (varsity team photo)'],
  'W. Rosenquist ()': ['photos/pf/w-rosenquist-1964.jpg', 'photos/1963-64-varsity.jpg', 'Photo courtesy of the 1964 Spectrum yearbook (varsity team photo)'],
  'J. Novotny ()': ['photos/pf/j-novotny-1964.jpg', 'photos/1963-64-varsity.jpg', 'Photo courtesy of the 1964 Spectrum yearbook (varsity team photo)'],
  'G. Zimmerman ()': ['photos/pf/g-zimmerman-1964.jpg', 'photos/1963-64-varsity.jpg', 'Photo courtesy of the 1964 Spectrum yearbook (varsity team photo)'],
  'Doug Lipman (1964)': ['photos/pf/doug-lipman-1964-1964.jpg', 'photos/1963-64-varsity.jpg', 'Photo courtesy of the 1964 Spectrum yearbook (varsity team photo)'],
  'G. Portugal ()': ['photos/pf/g-portugal-1964.jpg', 'photos/1963-64-varsity.jpg', 'Photo courtesy of the 1964 Spectrum yearbook (varsity team photo)'],
  'J. Rosenbloom ()': ['photos/pf/j-rosenbloom-1964.jpg', 'photos/1963-64-varsity.jpg', 'Photo courtesy of the 1964 Spectrum yearbook (varsity team photo)'],
  'S. Lee ()': ['photos/pf/s-lee-1964.jpg', 'photos/1963-64-varsity.jpg', 'Photo courtesy of the 1964 Spectrum yearbook (varsity team photo)'],
  'J. Lerner ()': ['photos/pf/j-lerner-1964.jpg', 'photos/1963-64-varsity.jpg', 'Photo courtesy of the 1964 Spectrum yearbook (varsity team photo)'],
  'D. Lueber ()': ['photos/pf/d-lueber-1964.jpg', 'photos/1963-64-varsity.jpg', 'Photo courtesy of the 1964 Spectrum yearbook (varsity team photo)'],
  'R. Raubolt ()': ['photos/pf/r-raubolt-1964.jpg', 'photos/1963-64-frosh-soph.jpg', 'Photo courtesy of the 1964 Spectrum yearbook (frosh-soph team photo)'],
  'W. Moe ()': ['photos/pf/w-moe-1964.jpg', 'photos/1963-64-frosh-soph.jpg', 'Photo courtesy of the 1964 Spectrum yearbook (frosh-soph team photo)'],
  'J. Trasatti ()': ['photos/pf/j-trasatti-1964.jpg', 'photos/1963-64-frosh-soph.jpg', 'Photo courtesy of the 1964 Spectrum yearbook (frosh-soph team photo)'],
  'C. Talan ()': ['photos/pf/c-talan-1964.jpg', 'photos/1963-64-frosh-soph.jpg', 'Photo courtesy of the 1964 Spectrum yearbook (frosh-soph team photo)'],
  'P. Johnopolos ()': ['photos/pf/p-johnopolos-1964.jpg', 'photos/1963-64-frosh-soph.jpg', 'Photo courtesy of the 1964 Spectrum yearbook (frosh-soph team photo)'],
  'S. Danzinger ()': ['photos/pf/s-danzinger-1964.jpg', 'photos/1963-64-frosh-soph.jpg', 'Photo courtesy of the 1964 Spectrum yearbook (frosh-soph team photo)'],
  'J. Perlman ()': ['photos/pf/j-perlman-1964.jpg', 'photos/1963-64-frosh-soph.jpg', 'Photo courtesy of the 1964 Spectrum yearbook (frosh-soph team photo)'],
  'S. Wishoff ()': ['photos/pf/s-wishoff-1964.jpg', 'photos/1963-64-frosh-soph.jpg', 'Photo courtesy of the 1964 Spectrum yearbook (frosh-soph team photo)'],
  'D. Drier ()': ['photos/pf/d-drier-1964.jpg', 'photos/1963-64-frosh-soph.jpg', 'Photo courtesy of the 1964 Spectrum yearbook (frosh-soph team photo)'],
  'S. Liss ()': ['photos/pf/s-liss-1964.jpg', 'photos/1963-64-frosh-soph.jpg', 'Photo courtesy of the 1964 Spectrum yearbook (frosh-soph team photo)'],
  'Chuck Levin (1967)': ['photos/pf/chuck-levin-1967-1964.jpg', 'photos/1963-64-frosh-soph.jpg', 'Photo courtesy of the 1964 Spectrum yearbook (frosh-soph team photo)'],
  'D. McAvoy ()': ['photos/pf/d-mcavoy-1964.jpg', 'photos/1963-64-frosh-soph.jpg', 'Photo courtesy of the 1964 Spectrum yearbook (frosh-soph team photo)'],
  'R. Greenspan ()': ['photos/pf/r-greenspan-1964.jpg', 'photos/1963-64-frosh-soph.jpg', 'Photo courtesy of the 1964 Spectrum yearbook (frosh-soph team photo)'],
  'Larry Soldinger ()': ['photos/pf/l-soldinger-1964.jpg', 'photos/1963-64-frosh-soph.jpg', 'Photo courtesy of the 1964 Spectrum yearbook (frosh-soph team photo)'],
  'Elliott Greenberg (1967)': ['photos/pf/elliott-greenberg-1967-1964.jpg', 'photos/1963-64-frosh-soph.jpg', 'Photo courtesy of the 1964 Spectrum yearbook (frosh-soph team photo)'],
  'B. Varvaris ()': ['photos/pf/b-varvaris-1964.jpg', 'photos/1963-64-frosh-soph.jpg', 'Photo courtesy of the 1964 Spectrum yearbook (frosh-soph team photo)'],
  'R. Rosenquist ()': ['photos/pf/r-rosenquist-1964.jpg', 'photos/1963-64-frosh-soph.jpg', 'Photo courtesy of the 1964 Spectrum yearbook (frosh-soph team photo)'],
  'J. Stengl ()': ['photos/pf/j-stengl-1964.jpg', 'photos/1963-64-frosh-soph.jpg', 'Photo courtesy of the 1964 Spectrum yearbook (frosh-soph team photo)'],
  'R. Spencer ()': ['photos/pf/r-spencer-1964.jpg', 'photos/1963-64-frosh-soph.jpg', 'Photo courtesy of the 1964 Spectrum yearbook (frosh-soph team photo)'],
  'G. Goldberg ()': ['photos/pf/g-goldberg-1964.jpg', 'photos/1963-64-frosh-soph.jpg', 'Photo courtesy of the 1964 Spectrum yearbook (frosh-soph team photo)'],
  'M. Schmidt ()': ['photos/pf/m-schmidt-1964.jpg', 'photos/1963-64-frosh-soph.jpg', 'Photo courtesy of the 1964 Spectrum yearbook (frosh-soph team photo)'],
  'S. Rosenbloom ()': ['photos/pf/s-rosenbloom-1964.jpg', 'photos/1963-64-frosh-soph.jpg', 'Photo courtesy of the 1964 Spectrum yearbook (frosh-soph team photo)'],
  'S. Ginsburgh ()': ['photos/pf/s-ginsburgh-1964.jpg', 'photos/1963-64-frosh-soph.jpg', 'Photo courtesy of the 1964 Spectrum yearbook (frosh-soph team photo)'],
  'R. Sonnenblum ()': ['photos/pf/r-sonnenblum-1964.jpg', 'photos/1963-64-frosh-soph.jpg', 'Photo courtesy of the 1964 Spectrum yearbook (frosh-soph team photo)'],
  'M. Fung ()': ['photos/pf/m-fung-1964.jpg', 'photos/1963-64-frosh-soph.jpg', 'Photo courtesy of the 1964 Spectrum yearbook (frosh-soph team photo)'],
  'Terry Weiss ()': ['photos/pf/t-weiss-1964.jpg', 'photos/1963-64-frosh-soph.jpg', 'Photo courtesy of the 1964 Spectrum yearbook (frosh-soph team photo)'],
  'M. Cahan ()': ['photos/pf/m-cahan-1962.jpg', 'photos/1961-62-varsity.jpg', 'Photo courtesy of the 1962 Spectrum yearbook (varsity team photo)'],
  'S. Sweinsberg ()': ['photos/pf/s-sweinsberg-1962.jpg', 'photos/1961-62-varsity.jpg', 'Photo courtesy of the 1962 Spectrum yearbook (varsity team photo)'],
  'J. Davidow ()': ['photos/pf/j-davidow-1962.jpg', 'photos/1961-62-varsity.jpg', 'Photo courtesy of the 1962 Spectrum yearbook (varsity team photo)'],
  'B. Grossman ()': ['photos/pf/b-grossman-1962.jpg', 'photos/1961-62-varsity.jpg', 'Photo courtesy of the 1962 Spectrum yearbook (varsity team photo)'],
  'J. Cutrone ()': ['photos/pf/j-cutrone-1962.jpg', 'photos/1961-62-varsity.jpg', 'Photo courtesy of the 1962 Spectrum yearbook (varsity team photo)'],
  'D. Adlee ()': ['photos/pf/d-adlee-1962.jpg', 'photos/1961-62-frosh-soph.jpg', 'Photo courtesy of the 1962 Spectrum yearbook (frosh-soph team photo)'],
  'T. Matzkin ()': ['photos/pf/t-matzkin-1962.jpg', 'photos/1961-62-frosh-soph.jpg', 'Photo courtesy of the 1962 Spectrum yearbook (frosh-soph team photo)'],
  'J. Lees ()': ['photos/pf/j-lees-1962.jpg', 'photos/1961-62-frosh-soph.jpg', 'Photo courtesy of the 1962 Spectrum yearbook (frosh-soph team photo)'],
  'J. Simmons ()': ['photos/pf/j-simmons-1962.jpg', 'photos/1961-62-frosh-soph.jpg', 'Photo courtesy of the 1962 Spectrum yearbook (frosh-soph team photo)'],
  'B. Sotello ()': ['photos/pf/b-sotello-1962.jpg', 'photos/1961-62-frosh-soph.jpg', 'Photo courtesy of the 1962 Spectrum yearbook (frosh-soph team photo)'],
  'Y. Simole ()': ['photos/pf/y-simole-1962.jpg', 'photos/1961-62-frosh-soph.jpg', 'Photo courtesy of the 1962 Spectrum yearbook (frosh-soph team photo)'],
  'R. Bader ()': ['photos/pf/r-bader-1962.jpg', 'photos/1961-62-frosh-soph.jpg', 'Photo courtesy of the 1962 Spectrum yearbook (frosh-soph team photo)'],
  'T. Lewis ()': ['photos/pf/t-lewis-1962.jpg', 'photos/1961-62-frosh-soph.jpg', 'Photo courtesy of the 1962 Spectrum yearbook (frosh-soph team photo)'],
  'B. Elden ()': ['photos/pf/b-elden-1962.jpg', 'photos/1961-62-frosh-soph.jpg', 'Photo courtesy of the 1962 Spectrum yearbook (frosh-soph team photo)'],
  'P. Russell ()': ['photos/pf/p-russell-1962.jpg', 'photos/1961-62-frosh-soph.jpg', 'Photo courtesy of the 1962 Spectrum yearbook (frosh-soph team photo)'],
  'S. Weiss ()': ['photos/pf/s-weiss-1965.jpg', 'photos/1964-65-varsity.jpg', 'Photo courtesy of the 1965 Spectrum yearbook (varsity team photo)'],
  'C. Koziol ()': ['photos/pf/c-koziol-1965.jpg', 'photos/1964-65-varsity.jpg', 'Photo courtesy of the 1965 Spectrum yearbook (varsity team photo)'],
  'M. Silvert ()': ['photos/pf/m-silvert-1965.jpg', 'photos/1964-65-varsity.jpg', 'Photo courtesy of the 1965 Spectrum yearbook (varsity team photo)'],
  'L. Bell ()': ['photos/pf/l-bell-1965.jpg', 'photos/1964-65-varsity.jpg', 'Photo courtesy of the 1965 Spectrum yearbook (varsity team photo)'],
  'Richard Klyman (1966)': ['photos/pf/richard-klyman-1966-1965.jpg', 'photos/1964-65-varsity.jpg', 'Photo courtesy of the 1965 Spectrum yearbook (varsity team photo)'],
  'M. Bass ()': ['photos/pf/m-bass-1966.jpg', 'photos/1965-66-varsity.jpg', 'Photo courtesy of the 1966 Spectrum yearbook (varsity team photo)'],
  'R. Comyn ()': ['photos/pf/r-comyn-1966.jpg', 'photos/1965-66-varsity.jpg', 'Photo courtesy of the 1966 Spectrum yearbook (varsity team photo)'],
  'Buddy Glassberg ()': ['photos/pf/buddy-glassberg-1966.jpg', 'photos/1965-66-varsity.jpg', 'Photo courtesy of the 1966 Spectrum yearbook (varsity team photo)'],
  'J. Kahn ()': ['photos/pf/j-kahn-1966.jpg', 'photos/1965-66-varsity.jpg', 'Photo courtesy of the 1966 Spectrum yearbook (varsity team photo)'],
  'C. Gold (1968)': ['photos/pf/c-gold-1965.jpg', 'photos/1964-65-freshman.jpg', 'Photo courtesy of the 1965 Spectrum yearbook (freshman team photo)'],
  'L. Rice (1968)': ['photos/pf/l-rice-1965.jpg', 'photos/1964-65-freshman.jpg', 'Photo courtesy of the 1965 Spectrum yearbook (freshman team photo)'],
  'Larry Zeman (1968)': ['photos/pf/l-zeman-1965.jpg', 'photos/1964-65-freshman.jpg', 'Photo courtesy of the 1965 Spectrum yearbook (freshman team photo)'],
  'J. Koziol (1968)': ['photos/pf/j-koziol-1965.jpg', 'photos/1964-65-freshman.jpg', 'Photo courtesy of the 1965 Spectrum yearbook (freshman team photo)'],
  'J. Guenther (1968)': ['photos/pf/j-guenther-1965.jpg', 'photos/1964-65-freshman.jpg', 'Photo courtesy of the 1965 Spectrum yearbook (freshman team photo)'],
  'Tom Carey (1968)': ['photos/pf/t-carey-1965.jpg', 'photos/1964-65-freshman.jpg', 'Photo courtesy of the 1965 Spectrum yearbook (freshman team photo)'],
  'E. Kretschar (1968)': ['photos/pf/e-kretschar-1965.jpg', 'photos/1964-65-freshman.jpg', 'Photo courtesy of the 1965 Spectrum yearbook (freshman team photo)'],
  'B. Dalin (1968)': ['photos/pf/b-dalin-1965.jpg', 'photos/1964-65-freshman.jpg', 'Photo courtesy of the 1965 Spectrum yearbook (freshman team photo)'],
  'R. McCrackin (1968)': ['photos/pf/r-mccrackin-1965.jpg', 'photos/1964-65-freshman.jpg', 'Photo courtesy of the 1965 Spectrum yearbook (freshman team photo)'],
  'J. Golaris (1968)': ['photos/pf/j-golaris-1965.jpg', 'photos/1964-65-freshman.jpg', 'Photo courtesy of the 1965 Spectrum yearbook (freshman team photo)'],
  'M. Fisher (1968)': ['photos/pf/m-fisher-1965.jpg', 'photos/1964-65-freshman.jpg', 'Photo courtesy of the 1965 Spectrum yearbook (freshman team photo)'],
  'D. Glatt (1968)': ['photos/pf/d-glatt-1965.jpg', 'photos/1964-65-freshman.jpg', 'Photo courtesy of the 1965 Spectrum yearbook (freshman team photo)'],
  'J. Simon (1968)': ['photos/pf/j-simon-1965.jpg', 'photos/1964-65-freshman.jpg', 'Photo courtesy of the 1965 Spectrum yearbook (freshman team photo)'],
  'S. Willner (1968)': ['photos/pf/s-willner-1965.jpg', 'photos/1964-65-freshman.jpg', 'Photo courtesy of the 1965 Spectrum yearbook (freshman team photo)'],
  'C. Carlson (1968)': ['photos/pf/c-carlson-1965.jpg', 'photos/1964-65-freshman.jpg', 'Photo courtesy of the 1965 Spectrum yearbook (freshman team photo)'],
  'Randy Rosen (1968)': ['photos/pf/randy-rosen-1965.jpg', 'photos/1964-65-freshman.jpg', 'Photo courtesy of the 1965 Spectrum yearbook (freshman team photo)'],
  'John Beutler (1968)': ['photos/pf/john-beutler-1968-1965.jpg', 'photos/1964-65-freshman.jpg', 'Photo courtesy of the 1965 Spectrum yearbook (freshman team photo)'],
  'M. Goch ()': ['photos/pf/m-goch-1966.jpg', 'photos/1965-66-frosh-soph.jpg', 'Photo courtesy of the 1966 Spectrum yearbook (frosh-soph team photo)'],
  'R. Hoshizaki ()': ['photos/pf/r-hoshizaki-1966.jpg', 'photos/1965-66-frosh-soph.jpg', 'Photo courtesy of the 1966 Spectrum yearbook (frosh-soph team photo)'],
  'T. Woods ()': ['photos/pf/t-woods-1966.jpg', 'photos/1965-66-frosh-soph.jpg', 'Photo courtesy of the 1966 Spectrum yearbook (frosh-soph team photo)'],
  'J. Potkin ()': ['photos/pf/j-potkin-1966.jpg', 'photos/1965-66-frosh-soph.jpg', 'Photo courtesy of the 1966 Spectrum yearbook (frosh-soph team photo)'],
  'R. Przybylski ()': ['photos/pf/r-przybylski-1966.jpg', 'photos/1965-66-frosh-soph.jpg', 'Photo courtesy of the 1966 Spectrum yearbook (frosh-soph team photo)'],
  'R. Weiss ()': ['photos/pf/r-weiss-1966.jpg', 'photos/1965-66-frosh-soph.jpg', 'Photo courtesy of the 1966 Spectrum yearbook (frosh-soph team photo)'],
  'M. Morris ()': ['photos/pf/m-morris-1966.jpg', 'photos/1965-66-frosh-soph.jpg', 'Photo courtesy of the 1966 Spectrum yearbook (frosh-soph team photo)'],
  'J. Cooper ()': ['photos/pf/j-cooper-1966.jpg', 'photos/1965-66-frosh-soph.jpg', 'Photo courtesy of the 1966 Spectrum yearbook (frosh-soph team photo)'],
  'G. Gildin ()': ['photos/pf/g-gildin-1966.jpg', 'photos/1965-66-frosh-soph.jpg', 'Photo courtesy of the 1966 Spectrum yearbook (frosh-soph team photo)'],
  'V. Hill ()': ['photos/pf/v-hill-1966.jpg', 'photos/1965-66-frosh-soph.jpg', 'Photo courtesy of the 1966 Spectrum yearbook (frosh-soph team photo)'],
  'R. Brown ()': ['photos/pf/r-brown-1966.jpg', 'photos/1965-66-frosh-soph.jpg', 'Photo courtesy of the 1966 Spectrum yearbook (frosh-soph team photo)'],
  'M. Siegel ()': ['photos/pf/m-siegel-1966.jpg', 'photos/1965-66-frosh-soph.jpg', 'Photo courtesy of the 1966 Spectrum yearbook (frosh-soph team photo)'],
  'H. Brown ()': ['photos/pf/h-brown-1966.jpg', 'photos/1965-66-frosh-soph.jpg', 'Photo courtesy of the 1966 Spectrum yearbook (frosh-soph team photo)'],
  'Bruce Stauffenberg (1969)': ['photos/pf/bruce-stauffenberg-1969.jpg', 'photos/1968-69-bruce-stauffenberg.jpg', 'Photo courtesy of the 1969 Spectrum yearbook'],
  'Pat Caracciolo (1969)': ['photos/pf/pat-caracciolo-1969.jpg', 'photos/1968-69-pat-caracciolo.jpg', 'Photo courtesy of the 1969 Spectrum yearbook'],
  'Steve Richter ()': ['photos/pf/steve-richter-1969.jpg', 'photos/1968-69-steve-richter.jpg', 'Photo courtesy of the 1969 Spectrum yearbook'],
  'Bob Perz (1969)': ['photos/pf/bob-perz-1969.jpg', 'photos/1968-69-bob-perz.jpg', 'Photo courtesy of the 1969 Spectrum yearbook'],
  'Tom Woods ()': ['photos/pf/tom-woods-1969.jpg', 'photos/1968-69-tom-woods.jpg', 'Photo courtesy of the 1969 Spectrum yearbook'],
  'Paul Springborn (1970)': ['photos/pf/paul-springborn-1969.jpg', 'photos/1968-69-paul-springborn.jpg', 'Photo courtesy of the 1969 Spectrum yearbook'],
  'Mark Myrant (1970)': ['photos/pf/mark-myrant-1969.jpg', 'photos/1968-69-mark-myrant.jpg', 'Photo courtesy of the 1969 Spectrum yearbook'],
  'Tom Brunning ()': ['photos/pf/tom-brunning-1969.jpg', 'photos/1968-69-tom-brunning.jpg', 'Photo courtesy of the 1969 Spectrum yearbook'],
  'Kevin Dohm ()': ['photos/pf/kevin-dohm-1969.jpg', 'photos/1968-69-kevin-dohm.jpg', 'Photo courtesy of the 1969 Spectrum yearbook'],
  'Marc Gilbert (1970)': ['photos/pf/mark-gilbert-1969.jpg', 'photos/1968-69-mark-gilbert.jpg', 'Photo courtesy of the 1969 Spectrum yearbook'],
  'Gregg Schneider (1970)': ['photos/pf/gregg-schneider-1969.jpg', 'photos/1968-69-gregg-schneider.jpg', 'Photo courtesy of the 1969 Spectrum yearbook'],
  'Chriss Miller (1971)': ['photos/pf/chriss-miller-1969.jpg', 'photos/1968-69-chriss-miller.jpg', 'Photo courtesy of the 1969 Spectrum yearbook'],
  'Barry Rosen (1970)': ['photos/pf/barry-rosen-1969.jpg', 'photos/1968-69-barry-rosen.jpg', 'Photo courtesy of the 1969 Spectrum yearbook'],
  'Pat Garrett (1969)': ['photos/pf/pat-garrett-1969.jpg', 'photos/1968-69-pat-garrett.jpg', 'Photo courtesy of the 1969 Spectrum yearbook'],
  'Jim Gilson (1969)': ['photos/pf/jim-gilson-1969.jpg', 'photos/1968-69-jim-gilson.jpg', 'Photo courtesy of the 1969 Spectrum yearbook'],
  'Jeff Kramer ()': ['photos/pf/jeff-kramer-1969.jpg', 'photos/1968-69-jeff-kramer.jpg', 'Photo courtesy of the 1969 Spectrum yearbook'],
  'Pete Sakas (1970)': ['photos/pf/pete-sakas-1969.jpg', 'photos/1968-69-pete-sakas.jpg', 'Photo courtesy of the 1969 Spectrum yearbook'],
  'Jeff Conrad ()': ['photos/pf/jeff-conrad-1969.jpg', 'photos/1968-69-jeff-conrad.jpg', 'Photo courtesy of the 1969 Spectrum yearbook'],
  'G. Sulser ()': ['photos/pf/g-sulser-1963.jpg', 'photos/1962-63-varsity.jpg', 'Photo courtesy of the 1963 Spectrum yearbook (varsity team photo)'],
  'Steve Brown ()': ['photos/pf/steve-brown-1963.jpg', 'photos/1962-63-varsity.jpg', 'Photo courtesy of the 1963 Spectrum yearbook (varsity team photo)'],
  'S. Pitzer ()': ['photos/pf/s-pitzer-1963.jpg', 'photos/1962-63-varsity.jpg', 'Photo courtesy of the 1963 Spectrum yearbook (varsity team photo)'],
  'K. Baumhart ()': ['photos/pf/k-baumhart-1963.jpg', 'photos/1962-63-varsity.jpg', 'Photo courtesy of the 1963 Spectrum yearbook (varsity team photo)'],
  'Fred Rolak (1966)': ['photos/pf/fred-rolak-1966-1963.jpg', 'photos/1962-63-varsity.jpg', 'Photo courtesy of the 1963 Spectrum yearbook (varsity team photo)'],
  'Ray Hendrickson ()': ['photos/pf/ray-hendrickson-1963.jpg', 'photos/1962-63-varsity.jpg', 'Photo courtesy of the 1963 Spectrum yearbook (varsity team photo)'],
  'R. White ()': ['photos/pf/r-white-1963.jpg', 'photos/1962-63-varsity.jpg', 'Photo courtesy of the 1963 Spectrum yearbook (varsity team photo)'],
  'J. Stein ()': ['photos/pf/j-stein-1963.jpg', 'photos/1962-63-varsity.jpg', 'Photo courtesy of the 1963 Spectrum yearbook (varsity team photo)'],
  'D. Hill ()': ['photos/pf/d-hill-1963.jpg', 'photos/1962-63-varsity.jpg', 'Photo courtesy of the 1963 Spectrum yearbook (varsity team photo)'],
  'C. Brill ()': ['photos/pf/c-brill-1963.jpg', 'photos/1962-63-varsity.jpg', 'Photo courtesy of the 1963 Spectrum yearbook (varsity team photo)'],
  'Duane Alder ()': ['photos/pf/duane-alder-1963.jpg', 'photos/1962-63-varsity.jpg', 'Photo courtesy of the 1963 Spectrum yearbook (varsity team photo)'],
  'D. Smith ()': ['photos/pf/d-smith-1963.jpg', 'photos/1962-63-frosh-soph.jpg', 'Photo courtesy of the 1963 Spectrum yearbook (frosh-soph team photo)'],
  'R. Swanson ()': ['photos/pf/r-swanson-1963.jpg', 'photos/1962-63-frosh-soph.jpg', 'Photo courtesy of the 1963 Spectrum yearbook (frosh-soph team photo)'],
  'R. Karl ()': ['photos/pf/r-karl-1963.jpg', 'photos/1962-63-frosh-soph.jpg', 'Photo courtesy of the 1963 Spectrum yearbook (frosh-soph team photo)'],
  'B. Greenspan ()': ['photos/pf/b-greenspan-1963.jpg', 'photos/1962-63-frosh-soph.jpg', 'Photo courtesy of the 1963 Spectrum yearbook (frosh-soph team photo)'],
  'D. Lucary ()': ['photos/pf/d-lucary-1963.jpg', 'photos/1962-63-frosh-soph.jpg', 'Photo courtesy of the 1963 Spectrum yearbook (frosh-soph team photo)'],
  'G. Drier ()': ['photos/pf/g-drier-1963.jpg', 'photos/1962-63-frosh-soph.jpg', 'Photo courtesy of the 1963 Spectrum yearbook (frosh-soph team photo)'],
  'L. Goldinger ()': ['photos/pf/l-goldinger-1963.jpg', 'photos/1962-63-frosh-soph.jpg', 'Photo courtesy of the 1963 Spectrum yearbook (frosh-soph team photo)'],
  'J. McMurry ()': ['photos/pf/j-mcmurry-1963.jpg', 'photos/1962-63-frosh-soph.jpg', 'Photo courtesy of the 1963 Spectrum yearbook (frosh-soph team photo)'],
  'J. Wernikoff ()': ['photos/pf/j-wernikoff-1963.jpg', 'photos/1962-63-frosh-soph.jpg', 'Photo courtesy of the 1963 Spectrum yearbook (frosh-soph team photo)'],
  'M. Friedman ()': ['photos/pf/m-friedman-1963.jpg', 'photos/1962-63-frosh-soph.jpg', 'Photo courtesy of the 1963 Spectrum yearbook (frosh-soph team photo)'],
  'R. Taylor ()': ['photos/pf/r-taylor-1963.jpg', 'photos/1962-63-frosh-soph.jpg', 'Photo courtesy of the 1963 Spectrum yearbook (frosh-soph team photo)'],
  'G. Steinberg ()': ['photos/pf/g-steinberg-1963.jpg', 'photos/1962-63-frosh-soph.jpg', 'Photo courtesy of the 1963 Spectrum yearbook (frosh-soph team photo)'],
  'Al Greenberg ()': ['photos/pf/al-greenberg-1967.jpg', 'photos/1966-67-varsity.jpg', 'Photo courtesy of the 1967 Spectrum yearbook (varsity team photo)'],
  'Bruce Muslin ()': ['photos/pf/bruce-muslin-1967.jpg', 'photos/1966-67-varsity.jpg', 'Photo courtesy of the 1967 Spectrum yearbook (varsity team photo)'],
  'Daryl Ortmann (1969)': ['photos/pf/daryl-ortmann-1969-1967.jpg', 'photos/1966-67-sophomore.jpg', 'Photo courtesy of the 1967 Spectrum yearbook (sophomore team photo)'],
  'A. Moir ()': ['photos/pf/a-moir-1967.jpg', 'photos/1966-67-sophomore.jpg', 'Photo courtesy of the 1967 Spectrum yearbook (sophomore team photo)'],
  'J. Saltz ()': ['photos/pf/j-saltz-1967.jpg', 'photos/1966-67-sophomore.jpg', 'Photo courtesy of the 1967 Spectrum yearbook (sophomore team photo)'],
  'B. Herdrich (1969)': ['photos/pf/b-herdrich-1967.jpg', 'photos/1966-67-sophomore.jpg', 'Photo courtesy of the 1967 Spectrum yearbook (sophomore team photo)'],
  'S. Berger (1969)': ['photos/pf/s-berger-1967.jpg', 'photos/1966-67-sophomore.jpg', 'Photo courtesy of the 1967 Spectrum yearbook (sophomore team photo)'],
  'A. Fritz ()': ['photos/pf/a-fritz-1968.jpg', 'photos/1967-68-varsity.jpg', 'Photo courtesy of the 1968 Spectrum yearbook (varsity team photo)'],
  'M. Zizzi ()': ['photos/pf/m-zizzi-1968.jpg', 'photos/1967-68-varsity.jpg', 'Photo courtesy of the 1968 Spectrum yearbook (varsity team photo)'],
  'M. Bauer ()': ['photos/pf/m-bauer-1968.jpg', 'photos/1967-68-varsity.jpg', 'Photo courtesy of the 1968 Spectrum yearbook (varsity team photo)'],
  'N. Gordon ()': ['photos/pf/n-gordon-1968.jpg', 'photos/1967-68-varsity.jpg', 'Photo courtesy of the 1968 Spectrum yearbook (varsity team photo)'],
  'D. Kessler ()': ['photos/pf/d-kessler-1968.jpg', 'photos/1967-68-varsity.jpg', 'Photo courtesy of the 1968 Spectrum yearbook (varsity team photo)'],
  'Chuck Jackson (1970)': ['photos/pf/chuck-jackson-1968.jpg', 'photos/1967-68-sophomore.jpg', 'Photo courtesy of the 1968 Spectrum yearbook (sophomore team photo)'],
  'G. Jakubik ()': ['photos/pf/g-jakubik-1968.jpg', 'photos/1967-68-sophomore.jpg', 'Photo courtesy of the 1968 Spectrum yearbook (sophomore team photo)'],
  'K. Hoffman ()': ['photos/pf/k-hoffman-1968.jpg', 'photos/1967-68-sophomore.jpg', 'Photo courtesy of the 1968 Spectrum yearbook (sophomore team photo)'],
  'R. Ross ()': ['photos/pf/r-ross-1968.jpg', 'photos/1967-68-sophomore.jpg', 'Photo courtesy of the 1968 Spectrum yearbook (sophomore team photo)'],
  'R. Epstein ()': ['photos/pf/r-epstein-1968.jpg', 'photos/1967-68-sophomore.jpg', 'Photo courtesy of the 1968 Spectrum yearbook (sophomore team photo)'],
  'M. Boree ()': ['photos/pf/m-boree-1968.jpg', 'photos/1967-68-sophomore.jpg', 'Photo courtesy of the 1968 Spectrum yearbook (sophomore team photo)'],
  'R. Ashner (1970)': ['photos/pf/r-ashner-1968.jpg', 'photos/1967-68-sophomore.jpg', 'Photo courtesy of the 1968 Spectrum yearbook (sophomore team photo)'],
  'J. Reifenberg ()': ['photos/pf/j-reifenberg-1968.jpg', 'photos/1967-68-sophomore.jpg', 'Photo courtesy of the 1968 Spectrum yearbook (sophomore team photo)'],
  'M. Nelson (1970)': ['photos/pf/m-nelson-1968.jpg', 'photos/1967-68-sophomore.jpg', 'Photo courtesy of the 1968 Spectrum yearbook (sophomore team photo)'],
  'T. Weidberg ()': ['photos/pf/t-weidberg-1968.jpg', 'photos/1967-68-sophomore.jpg', 'Photo courtesy of the 1968 Spectrum yearbook (sophomore team photo)'],
  'T. Hoffberg ()': ['photos/pf/t-hoffberg-1968.jpg', 'photos/1967-68-sophomore.jpg', 'Photo courtesy of the 1968 Spectrum yearbook (sophomore team photo)'],
  'L. Steinlauf (1971)': ['photos/pf/l-steinlauf-1968.jpg', 'photos/1967-68-freshman.jpg', 'Photo courtesy of the 1968 Spectrum yearbook (freshman team photo)'],
  'Sandor Nagy (1971)': ['photos/pf/sandor-nagy-1968.jpg', 'photos/1967-68-freshman.jpg', 'Photo courtesy of the 1968 Spectrum yearbook (freshman team photo)'],
  'Pete Witt (1971)': ['photos/pf/pete-witt-1968.jpg', 'photos/1967-68-freshman.jpg', 'Photo courtesy of the 1968 Spectrum yearbook (freshman team photo)'],
  'R. Knudson (1971)': ['photos/pf/r-knudson-1968.jpg', 'photos/1967-68-freshman.jpg', 'Photo courtesy of the 1968 Spectrum yearbook (freshman team photo)'],
  'B. Rosenbloom (1971)': ['photos/pf/b-rosenbloom-1968.jpg', 'photos/1967-68-freshman.jpg', 'Photo courtesy of the 1968 Spectrum yearbook (freshman team photo)'],
  'D. John (1971)': ['photos/pf/d-john-1968.jpg', 'photos/1967-68-freshman.jpg', 'Photo courtesy of the 1968 Spectrum yearbook (freshman team photo)'],
  'Scott Perz (1971)': ['photos/pf/scott-perz-1968.jpg', 'photos/1967-68-freshman.jpg', 'Photo courtesy of the 1968 Spectrum yearbook (freshman team photo)'],
  'D. Conrad (1971)': ['photos/pf/d-conrad-1968.jpg', 'photos/1967-68-freshman.jpg', 'Photo courtesy of the 1968 Spectrum yearbook (freshman team photo)'],
  'H. Barlett (1971)': ['photos/pf/h-barlett-1968.jpg', 'photos/1967-68-freshman.jpg', 'Photo courtesy of the 1968 Spectrum yearbook (freshman team photo)'],
  'R. Soskin (1971)': ['photos/pf/r-soskin-1968.jpg', 'photos/1967-68-freshman.jpg', 'Photo courtesy of the 1968 Spectrum yearbook (freshman team photo)'],
  'B. Cohen (1971)': ['photos/pf/b-cohen-1968.jpg', 'photos/1967-68-freshman.jpg', 'Photo courtesy of the 1968 Spectrum yearbook (freshman team photo)'],
  'B. Fisher (1971)': ['photos/pf/b-fisher-1968.jpg', 'photos/1967-68-freshman.jpg', 'Photo courtesy of the 1968 Spectrum yearbook (freshman team photo)'],
  'F. Fortuna (1971)': ['photos/pf/f-fortuna-1968.jpg', 'photos/1967-68-freshman.jpg', 'Photo courtesy of the 1968 Spectrum yearbook (freshman team photo)'],
  'A. Gelfand (1971)': ['photos/pf/a-gelfand-1968.jpg', 'photos/1967-68-freshman.jpg', 'Photo courtesy of the 1968 Spectrum yearbook (freshman team photo)'],
  'K. Gurentz (1971)': ['photos/pf/k-gurentz-1968.jpg', 'photos/1967-68-freshman.jpg', 'Photo courtesy of the 1968 Spectrum yearbook (freshman team photo)'],
  'S. Bell (1971)': ['photos/pf/s-bell-1968.jpg', 'photos/1967-68-freshman.jpg', 'Photo courtesy of the 1968 Spectrum yearbook (freshman team photo)'],
  'Gary Lindemann ()': ['photos/pf/gary-lindemann-1962.jpg', 'photos/1961-62-varsity.jpg', 'Photo courtesy of the 1962 Spectrum yearbook (varsity team photo)'],
  'Jim Yardley ()': ['photos/pf/jim-yardley-1962.jpg', 'photos/1961-62-varsity.jpg', 'Photo courtesy of the 1962 Spectrum yearbook (varsity team photo)'],
  'Howard Simon ()': ['photos/pf/howard-simon-1962.jpg', 'photos/1961-62-varsity.jpg', 'Photo courtesy of the 1962 Spectrum yearbook (varsity team photo)'],
  'Charlie Chang ()': ['photos/pf/charlie-chang-1962.jpg', 'photos/1961-62-varsity.jpg', 'Photo courtesy of the 1962 Spectrum yearbook (varsity team photo)'],
  'D. Baumhart ()': ['photos/pf/d-baumhart-1962.jpg', 'photos/1961-62-varsity.jpg', 'Photo courtesy of the 1962 Spectrum yearbook (varsity team photo)'],
  'Steve Shipka ()': ['photos/pf/steve-shipka-1962.jpg', 'photos/1961-62-varsity.jpg', 'Photo courtesy of the 1962 Spectrum yearbook (varsity team photo)'],
  'Ron Thigpen ()': ['photos/pf/ron-thigpen-1962.jpg', 'photos/1961-62-varsity.jpg', 'Photo courtesy of the 1962 Spectrum yearbook (varsity team photo)'],
  'Glenn Masten ()': ['photos/pf/glenn-masten-1962.jpg', 'photos/1961-62-varsity.jpg', 'Photo courtesy of the 1962 Spectrum yearbook (varsity team photo)'],
  'Dennis Herkert ()': ['photos/pf/dennis-herkert-1962.jpg', 'photos/1961-62-varsity.jpg', 'Photo courtesy of the 1962 Spectrum yearbook (varsity team photo)'],
  'Ted Forsberg (1964)': ['photos/pf/t-forsberg-1962.jpg', 'photos/1961-62-varsity.jpg', 'Photo courtesy of the 1962 Spectrum yearbook (varsity team photo)'],
  'Lyle Mink ()': ['photos/pf/lyle-mink-1962.jpg', 'photos/1961-62-varsity.jpg', 'Photo courtesy of the 1962 Spectrum yearbook (varsity team photo)'],
  'Joe Pitzer ()': ['photos/pf/joe-pitzer-1962.jpg', 'photos/1961-62-varsity.jpg', 'Photo courtesy of the 1962 Spectrum yearbook (varsity team photo)'],
  'Dean Bravos (1986)': ['photos/pf/dean-bravos-1986-1986.jpg', 'photos/1985-86-varsity.jpg', 'Photo courtesy of the 1986 Spectrum yearbook (varsity team photo)'],
  'Mike Wiltgen (1986)': ['photos/pf/mike-wiltgen-1986-1986.jpg', 'photos/1985-86-varsity.jpg', 'Photo courtesy of the 1986 Spectrum yearbook (varsity team photo)'],
  'Scott Binstock (1986)': ['photos/pf/scott-binstock-1986-1986.jpg', 'photos/1985-86-varsity.jpg', 'Photo courtesy of the 1986 Spectrum yearbook (varsity team photo)'],
  'Eric Nutting (1986)': ['photos/pf/eric-nutting-1986-1986.jpg', 'photos/1985-86-varsity.jpg', 'Photo courtesy of the 1986 Spectrum yearbook (varsity team photo)'],
  'George Santillan (1988)': ['photos/pf/george-santillan-1988-1986.jpg', 'photos/1985-86-varsity.jpg', 'Photo courtesy of the 1986 Spectrum yearbook (varsity team photo)'],
  'John Lee (1988)': ['photos/pf/john-lee-1988-1986.jpg', 'photos/1985-86-varsity.jpg', 'Photo courtesy of the 1986 Spectrum yearbook (varsity team photo)'],
  'Ed Mirkovic (1986)': ['photos/pf/ed-mirkovic-1986-1986.jpg', 'photos/1985-86-varsity.jpg', 'Photo courtesy of the 1986 Spectrum yearbook (varsity team photo)'],
  'Craig Brabec (1986)': ['photos/pf/craig-brabec-1986-1986.jpg', 'photos/1985-86-varsity.jpg', 'Photo courtesy of the 1986 Spectrum yearbook (varsity team photo)'],
  'Barry Albach (1986)': ['photos/pf/barry-albach-1986-1986.jpg', 'photos/1985-86-varsity.jpg', 'Photo courtesy of the 1986 Spectrum yearbook (varsity team photo)'],
  'Theodore George (1986)': ['photos/pf/theodore-george-1986-1986.jpg', 'photos/1985-86-varsity.jpg', 'Photo courtesy of the 1986 Spectrum yearbook (varsity team photo)'],
  'Joseph Hansen (1986)': ['photos/pf/joseph-hansen-1986-1986.jpg', 'photos/1985-86-varsity.jpg', 'Photo courtesy of the 1986 Spectrum yearbook (varsity team photo)'],
  'JJ McCulloh (1987)': ['photos/pf/jj-mcculloh-1987-1986.jpg', 'photos/1985-86-varsity.jpg', 'Photo courtesy of the 1986 Spectrum yearbook (varsity team photo)'],
  'Andy Rudin (1987)': ['photos/pf/andy-rudin-1987-1986.jpg', 'photos/1985-86-varsity.jpg', 'Photo courtesy of the 1986 Spectrum yearbook (varsity team photo)'],
  'Doug St. Marie (1986)': ['photos/pf/doug-st-marie-1986-1986.jpg', 'photos/1985-86-varsity.jpg', 'Photo courtesy of the 1986 Spectrum yearbook (varsity team photo)'],
  'Bill Porter (1978)': ['photos/pf/bill-porter-1978-1986.jpg', 'photos/1985-86-varsity.jpg', 'Photo courtesy of the 1986 Spectrum yearbook (varsity team photo)'],
  'Kaushal Patel (2001)': ['photos/pf/kaushal-patel-2001-2000.jpg', 'photos/1999-00-varsity.jpg', 'From the 1999-00 varsity team photo'],
  'Matt Uyeno (2002)': ['photos/pf/matt-uyeno-2002-2000.jpg', 'photos/1999-00-varsity.jpg', 'From the 1999-00 varsity team photo'],
  'Chris Ravenna (2002)': ['photos/pf/chris-ravenna-2002-2000.jpg', 'photos/1999-00-varsity.jpg', 'From the 1999-00 varsity team photo'],
  'Tony Rusinak (2000)': ['photos/pf/tony-rusinak-2000-2000.jpg', 'photos/1999-00-varsity.jpg', 'From the 1999-00 varsity team photo'],
  'Brian DiBasilio (2000)': ['photos/pf/brian-dibasilio-2000-2000.jpg', 'photos/1999-00-varsity.jpg', 'From the 1999-00 varsity team photo'],
  'Shaun Kimura (2001)': ['photos/pf/shaun-kimura-2001-2000.jpg', 'photos/1999-00-varsity.jpg', 'From the 1999-00 varsity team photo'],
  'George Horvath (2000)': ['photos/pf/george-horvath-2000-2000.jpg', 'photos/1999-00-varsity.jpg', 'From the 1999-00 varsity team photo'],
  'Emmanuel Simon (2002)': ['photos/pf/emmanuel-simon-2002-2000.jpg', 'photos/1999-00-jv.jpg', 'From the 1999-00 JV team photo'],
  'David Kramarz (2002)': ['photos/pf/david-kramarz-2002-2000.jpg', 'photos/1999-00-jv.jpg', 'From the 1999-00 JV team photo'],
  'R. Wilson ()': ['photos/pf/r-wilson-1973.jpg', 'photos/1972-73-varsity.jpg', 'Photo courtesy of the 1973 Spectrum yearbook (varsity team photo)'],
  'T. Springer ()': ['photos/pf/t-springer-1973.jpg', 'photos/1972-73-varsity.jpg', 'Photo courtesy of the 1973 Spectrum yearbook (varsity team photo)'],
  'Dan Yohanna (1973)': ['photos/pf/dan-yohanna-1973.jpg', 'photos/1972-73-varsity.jpg', 'Photo courtesy of the 1973 Spectrum yearbook (varsity team photo)'],
  'Paul Frazee (1974)': ['photos/pf/paul-frazee-1974-1973.jpg', 'photos/1972-73-varsity.jpg', 'Photo courtesy of the 1973 Spectrum yearbook (varsity team photo)'],
  'T. Flood ()': ['photos/pf/t-flood-1973.jpg', 'photos/1972-73-varsity.jpg', 'Photo courtesy of the 1973 Spectrum yearbook (varsity team photo)'],
  'R Schneider ()': ['photos/pf/r-schneider-1973.jpg', 'photos/1972-73-varsity.jpg', 'Photo courtesy of the 1973 Spectrum yearbook (varsity team photo)'],
  'J. Kaplan ()': ['photos/pf/j-kaplan-1973.jpg', 'photos/1972-73-varsity.jpg', 'Photo courtesy of the 1973 Spectrum yearbook (varsity team photo)'],
  'K. Piontek ()': ['photos/pf/k-piontek-1973.jpg', 'photos/1972-73-varsity.jpg', 'Photo courtesy of the 1973 Spectrum yearbook (varsity team photo)'],
  'E. Allard ()': ['photos/pf/e-allard-1973.jpg', 'photos/1972-73-varsity.jpg', 'Photo courtesy of the 1973 Spectrum yearbook (varsity team photo)'],
  'S. DiBasilio ()': ['photos/pf/s-dibasilio-1973.jpg', 'photos/1972-73-varsity.jpg', 'Photo courtesy of the 1973 Spectrum yearbook (varsity team photo)'],
  'B. Bereskin ()': ['photos/pf/b-bereskin-1973.jpg', 'photos/1972-73-varsity.jpg', 'Photo courtesy of the 1973 Spectrum yearbook (varsity team photo)'],
  'M. DiBasilio ()': ['photos/pf/m-dibasilio-1973.jpg', 'photos/1972-73-varsity.jpg', 'Photo courtesy of the 1973 Spectrum yearbook (varsity team photo)'],
  'M. Begoun ()': ['photos/pf/m-begoun-1973.jpg', 'photos/1972-73-varsity.jpg', 'Photo courtesy of the 1973 Spectrum yearbook (varsity team photo)'],
  'R. Dominick ()': ['photos/pf/r-dominick-1973.jpg', 'photos/1972-73-varsity.jpg', 'Photo courtesy of the 1973 Spectrum yearbook (varsity team photo)'],
  'R. Cohen ()': ['photos/pf/r-cohen-1973.jpg', 'photos/1972-73-varsity.jpg', 'Photo courtesy of the 1973 Spectrum yearbook (varsity team photo)'],
  'M. Garcia ()': ['photos/pf/m-garcia-1973.jpg', 'photos/1972-73-varsity.jpg', 'Photo courtesy of the 1973 Spectrum yearbook (varsity team photo)'],
  'Mike Schnurr (1974)': ['photos/pf/mike-schnurr-1974-1973.jpg', 'photos/1972-73-varsity.jpg', 'Photo courtesy of the 1973 Spectrum yearbook (varsity team photo)'],
  'G. Hoshizaki ()': ['photos/pf/g-hoshizaki-1973.jpg', 'photos/1972-73-varsity.jpg', 'Photo courtesy of the 1973 Spectrum yearbook (varsity team photo)'],
  'D. Bailey ()': ['photos/pf/d-bailey-1973.jpg', 'photos/1972-73-varsity.jpg', 'Photo courtesy of the 1973 Spectrum yearbook (varsity team photo)'],
  'C. McLean ()': ['photos/pf/c-mclean-1973.jpg', 'photos/1972-73-sophomore.jpg', 'Photo courtesy of the 1973 Spectrum yearbook (sophomore team photo)'],
  'M. Rueb (1976)': ['photos/pf/m-rueb-1976-1973.jpg', 'photos/1972-73-freshman.jpg', 'Photo courtesy of the 1973 Spectrum yearbook (freshman team photo)'],
  "Save Welter ()": ["photos/pf/save-welter-1981.jpg", "photos/1980-81-jv.jpg", "Photo courtesy of the 1981 Spectrum yearbook (JV team photo)"],
  "Larry Fogel ()": ["photos/pf/larry-fogel-1981.jpg", "photos/1980-81-jv.jpg", "Photo courtesy of the 1981 Spectrum yearbook (JV team photo)"],
  "Jerry Coursey ()": ["photos/pf/jerry-coursey-1981.jpg", "photos/1980-81-jv.jpg", "Photo courtesy of the 1981 Spectrum yearbook (JV team photo)"],
  "Dino Varnavas ()": ["photos/pf/dino-varnavas-1981.jpg", "photos/1980-81-jv.jpg", "Photo courtesy of the 1981 Spectrum yearbook (JV team photo)"],
  "Dave Gershbein (1984)": ["photos/pf/dave-gershbein-1984-1981.jpg", "photos/1980-81-jv.jpg", "Photo courtesy of the 1981 Spectrum yearbook (JV team photo)"],
  "Steve Potts (1982)": ["photos/pf/steve-potts-1982-1981.jpg", "photos/1980-81-jv.jpg", "Photo courtesy of the 1981 Spectrum yearbook (JV team photo)"],
  "Bill Decker (1983)": ["photos/pf/bill-decker-1983-1980.jpg", "photos/1979-80-freshman.jpg", "Photo courtesy of the 1980 Spectrum yearbook (freshman team photo)"],
  "Alex Mozner (1983)": ["photos/pf/alex-mozner-1983-1980.jpg", "photos/1979-80-freshman.jpg", "Photo courtesy of the 1980 Spectrum yearbook (freshman team photo)"],
  "Rae Chao (1983)": ["photos/pf/rae-chao-1983-1980.jpg", "photos/1979-80-freshman.jpg", "Photo courtesy of the 1980 Spectrum yearbook (freshman team photo)"],
  "Carl Ducha (1983)": ["photos/pf/carl-ducha-1983-1980.jpg", "photos/1979-80-freshman.jpg", "Photo courtesy of the 1980 Spectrum yearbook (freshman team photo)"],
  "Shain Koshmen (1983)": ["photos/pf/shain-koshmen-1983-1980.jpg", "photos/1979-80-freshman.jpg", "Photo courtesy of the 1980 Spectrum yearbook (freshman team photo)"],
  "Efrem Silensky (1983)": ["photos/pf/efrem-silensky-1983-1980.jpg", "photos/1979-80-freshman.jpg", "Photo courtesy of the 1980 Spectrum yearbook (freshman team photo)"],
  "Scott Herbold (1983)": ["photos/pf/scott-herbold-1983-1980.jpg", "photos/1979-80-freshman.jpg", "Photo courtesy of the 1980 Spectrum yearbook (freshman team photo)"],
  "Mark Cohen (1983)": ["photos/pf/mark-cohen-1983-1980.jpg", "photos/1979-80-freshman.jpg", "Photo courtesy of the 1980 Spectrum yearbook (freshman team photo)"],
  "Mike Stern (1983)": ["photos/pf/mike-stern-1983-1980.jpg", "photos/1979-80-freshman.jpg", "Photo courtesy of the 1980 Spectrum yearbook (freshman team photo)"],
  "Dino Miliotis (1983)": ["photos/pf/dino-miliotis-1983-1980.jpg", "photos/1979-80-freshman.jpg", "Photo courtesy of the 1980 Spectrum yearbook (freshman team photo)"],
  "Armin Babarian (1983)": ["photos/pf/armin-babarian-1983-1980.jpg", "photos/1979-80-freshman.jpg", "Photo courtesy of the 1980 Spectrum yearbook (freshman team photo)"],
  "Steve Robinson (1983)": ["photos/pf/steve-robinson-1983-1980.jpg", "photos/1979-80-freshman.jpg", "Photo courtesy of the 1980 Spectrum yearbook (freshman team photo)"],
  "Alan Citlerman (1983)": ["photos/pf/alan-citlerman-1983-1980.jpg", "photos/1979-80-freshman.jpg", "Photo courtesy of the 1980 Spectrum yearbook (freshman team photo)"],
  "Bill Bravos (1983)": ["photos/pf/bill-bravos-1983-1980.jpg", "photos/1979-80-freshman.jpg", "Photo courtesy of the 1980 Spectrum yearbook (freshman team photo)"],
  "Fred Stokes (1983)": ["photos/pf/fred-stokes-1983-1980.jpg", "photos/1979-80-freshman.jpg", "Photo courtesy of the 1980 Spectrum yearbook (freshman team photo)"],
  "Pete Bourdeair (1982)": ["photos/pf/pete-bourdeair-1982-1979.jpg", "photos/1978-79-freshman.jpg", "Photo courtesy of the 1979 Spectrum yearbook (freshman team photo)"],
  "Walter Dones (1982)": ["photos/pf/walter-dones-1982-1979.jpg", "photos/1978-79-freshman.jpg", "Photo courtesy of the 1979 Spectrum yearbook (freshman team photo)"],
  "Tim Schlueter (1982)": ["photos/pf/tim-schlueter-1982-1979.jpg", "photos/1978-79-freshman.jpg", "Photo courtesy of the 1979 Spectrum yearbook (freshman team photo)"],
  "Dave Albach (1982)": ["photos/pf/dave-albach-1982-1979.jpg", "photos/1978-79-freshman.jpg", "Photo courtesy of the 1979 Spectrum yearbook (freshman team photo)"],
  "Mike Figurelli (1982)": ["photos/pf/mike-figurelli-1982-1979.jpg", "photos/1978-79-freshman.jpg", "Photo courtesy of the 1979 Spectrum yearbook (freshman team photo)"],
  "Mike McMillan (1982)": ["photos/pf/mike-mcmillan-1982-1979.jpg", "photos/1978-79-freshman.jpg", "Photo courtesy of the 1979 Spectrum yearbook (freshman team photo)"],
  "Bob Kron (1982)": ["photos/pf/bob-kron-1982-1979.jpg", "photos/1978-79-freshman.jpg", "Photo courtesy of the 1979 Spectrum yearbook (freshman team photo)"],
  "Angelo Valenti (1982)": ["photos/pf/angelo-valenti-1982-1979.jpg", "photos/1978-79-freshman.jpg", "Photo courtesy of the 1979 Spectrum yearbook (freshman team photo)"],
  "Mike Rosnick (1982)": ["photos/pf/mike-rosnick-1982-1979.jpg", "photos/1978-79-freshman.jpg", "Photo courtesy of the 1979 Spectrum yearbook (freshman team photo)"],
  "Craig Turton (1982)": ["photos/pf/craig-turton-1982-1979.jpg", "photos/1978-79-freshman.jpg", "Photo courtesy of the 1979 Spectrum yearbook (freshman team photo)"],
  "Mark Ehas (1982)": ["photos/pf/mark-ehas-1982-1979.jpg", "photos/1978-79-freshman.jpg", "Photo courtesy of the 1979 Spectrum yearbook (freshman team photo)"],
  "Stuart Cohen (1982)": ["photos/pf/stuart-cohen-1982-1979.jpg", "photos/1978-79-freshman.jpg", "Photo courtesy of the 1979 Spectrum yearbook (freshman team photo)"],
  "Johnny Perperas (1982)": ["photos/pf/johnny-perperas-1982-1979.jpg", "photos/1978-79-freshman.jpg", "Photo courtesy of the 1979 Spectrum yearbook (freshman team photo)"],
  "Paul Shemroske (1982)": ["photos/pf/paul-shemroske-1982-1979.jpg", "photos/1978-79-freshman.jpg", "Photo courtesy of the 1979 Spectrum yearbook (freshman team photo)"],
  "Rob Bailey (1982)": ["photos/pf/rob-bailey-1982-1979.jpg", "photos/1978-79-freshman.jpg", "Photo courtesy of the 1979 Spectrum yearbook (freshman team photo)"],
  "Kevin Kessler (1982)": ["photos/pf/kevin-kessler-1982-1979.jpg", "photos/1978-79-freshman.jpg", "Photo courtesy of the 1979 Spectrum yearbook (freshman team photo)"],
  "Pete Perrota (1982)": ["photos/pf/pete-perrota-1982-1979.jpg", "photos/1978-79-freshman.jpg", "Photo courtesy of the 1979 Spectrum yearbook (freshman team photo)"],
  "Todd Kasik (1982)": ["photos/pf/todd-kasik-1982-1979.jpg", "photos/1978-79-freshman.jpg", "Photo courtesy of the 1979 Spectrum yearbook (freshman team photo)"],
  "George George ()": ["photos/pf/george-george-1978.jpg", "photos/1977-78-varsity.jpg", "Photo courtesy of the 1978 Spectrum yearbook (varsity team photo)"],
  "Kevin Murphy (1978)": ["photos/pf/kevin-murphy-1978-1978.jpg", "photos/1977-78-varsity.jpg", "Photo courtesy of the 1978 Spectrum yearbook (varsity team photo)"],
  "Robby Catrone (1979)": ["photos/pf/robby-catrone-1979-1978.jpg", "photos/1977-78-varsity.jpg", "Photo courtesy of the 1978 Spectrum yearbook (varsity team photo)"],
  "Murray Schwartz (1979)": ["photos/pf/murray-schwartz-1979-1978.jpg", "photos/1977-78-varsity.jpg", "Photo courtesy of the 1978 Spectrum yearbook (varsity team photo)"],
  "Bruce Sienkowski ()": ["photos/pf/bruce-sienkowski-1978.jpg", "photos/1977-78-varsity.jpg", "Photo courtesy of the 1978 Spectrum yearbook (varsity team photo)"],
  "Mike Coward (1978)": ["photos/pf/mike-coward-1978-1978.jpg", "photos/1977-78-varsity.jpg", "Photo courtesy of the 1978 Spectrum yearbook (varsity team photo)"],
  "Mike Bordenet ()": ["photos/pf/mike-bordenet-1978.jpg", "photos/1977-78-varsity.jpg", "Photo courtesy of the 1978 Spectrum yearbook (varsity team photo)"],
  "Jeff Travis (1979)": ["photos/pf/jeff-travis-1979-1978.jpg", "photos/1977-78-varsity.jpg", "Photo courtesy of the 1978 Spectrum yearbook (varsity team photo)"],
  "Larry Stern (1979)": ["photos/pf/larry-stern-1979-1978.jpg", "photos/1977-78-varsity.jpg", "Photo courtesy of the 1978 Spectrum yearbook (varsity team photo)"],
  "Tom Sprague (1980)": ["photos/pf/tom-sprague-1980-1978.jpg", "photos/1977-78-varsity.jpg", "Photo courtesy of the 1978 Spectrum yearbook (varsity team photo)"],
  "Rich Korb (1978)": ["photos/pf/rich-korb-1978-1978.jpg", "photos/1977-78-varsity.jpg", "Photo courtesy of the 1978 Spectrum yearbook (varsity team photo)"],
  "Rob Peterson (1980)": ["photos/pf/rob-peterson-1980-1978.jpg", "photos/1977-78-sophomore.jpg", "Photo courtesy of the 1978 Spectrum yearbook (sophomore team photo)"],
  "Eric Keisel ()": ["photos/pf/eric-keisel-1978.jpg", "photos/1977-78-sophomore.jpg", "Photo courtesy of the 1978 Spectrum yearbook (sophomore team photo)"],
  "Daryl Musick ()": ["photos/pf/daryl-musick-1978.jpg", "photos/1977-78-sophomore.jpg", "Photo courtesy of the 1978 Spectrum yearbook (sophomore team photo)"],
  "Howard Stolberg ()": ["photos/pf/howard-stolberg-1978.jpg", "photos/1977-78-sophomore.jpg", "Photo courtesy of the 1978 Spectrum yearbook (sophomore team photo)"],
  "Mark Chai ()": ["photos/pf/mark-chai-1978.jpg", "photos/1977-78-sophomore.jpg", "Photo courtesy of the 1978 Spectrum yearbook (sophomore team photo)"],
  "Jim Brown ()": ["photos/pf/jim-brown-1978.jpg", "photos/1977-78-sophomore.jpg", "Photo courtesy of the 1978 Spectrum yearbook (sophomore team photo)"],
  "Emmanuel Militois ()": ["photos/pf/emmanuel-militois-1978.jpg", "photos/1977-78-sophomore.jpg", "Photo courtesy of the 1978 Spectrum yearbook (sophomore team photo)"],
  "Steve Rubenstein (1980)": ["photos/pf/steve-rubenstein-1980-1978.jpg", "photos/1977-78-sophomore.jpg", "Photo courtesy of the 1978 Spectrum yearbook (sophomore team photo)"],
  "Gary Rose (1980)": ["photos/pf/gary-rose-1980-1978.jpg", "photos/1977-78-sophomore.jpg", "Photo courtesy of the 1978 Spectrum yearbook (sophomore team photo)"],
  "Pat Shemroski ()": ["photos/pf/pat-shemroski-1978.jpg", "photos/1977-78-sophomore.jpg", "Photo courtesy of the 1978 Spectrum yearbook (sophomore team photo)"],
  "Mike Buchino ()": ["photos/pf/mike-buchino-1978.jpg", "photos/1977-78-sophomore.jpg", "Photo courtesy of the 1978 Spectrum yearbook (sophomore team photo)"],
  "Jay Susaman (1981)": ["photos/pf/jay-susaman-1981-1978.jpg", "photos/1977-78-freshman.jpg", "Photo courtesy of the 1978 Spectrum yearbook (freshman team photo)"],
  "Jeff Brown (1981)": ["photos/pf/jeff-brown-1981-1978.jpg", "photos/1977-78-freshman.jpg", "Photo courtesy of the 1978 Spectrum yearbook (freshman team photo)"],
  "Paul Rooth (1981)": ["photos/pf/paul-rooth-1981-1978.jpg", "photos/1977-78-freshman.jpg", "Photo courtesy of the 1978 Spectrum yearbook (freshman team photo)"],
  "Roger Wendt (1981)": ["photos/pf/roger-wendt-1981-1978.jpg", "photos/1977-78-freshman.jpg", "Photo courtesy of the 1978 Spectrum yearbook (freshman team photo)"],
  "Dave Rubenstein (1981)": ["photos/pf/dave-rubenstein-1981-1978.jpg", "photos/1977-78-freshman.jpg", "Photo courtesy of the 1978 Spectrum yearbook (freshman team photo)"],
  "Marty Dean (1981)": ["photos/pf/marty-dean-1981-1978.jpg", "photos/1977-78-freshman.jpg", "Photo courtesy of the 1978 Spectrum yearbook (freshman team photo)"],
  "Carlos Fadel ()": ["photos/pf/carlos-fadel-1978.jpg", "photos/1977-78-freshman.jpg", "Photo courtesy of the 1978 Spectrum yearbook (freshman team photo)"],
  "Mark Zissman (1981)": ["photos/pf/mark-zissman-1981-1978.jpg", "photos/1977-78-freshman.jpg", "Photo courtesy of the 1978 Spectrum yearbook (freshman team photo)"],
  "Steve Sanders (1981)": ["photos/pf/steve-sanders-1981-1978.jpg", "photos/1977-78-freshman.jpg", "Photo courtesy of the 1978 Spectrum yearbook (freshman team photo)"],
  "Steve King (1981)": ["photos/pf/steve-king-1981-1978.jpg", "photos/1977-78-freshman.jpg", "Photo courtesy of the 1978 Spectrum yearbook (freshman team photo)"],
  "L. Roberts ()": ["photos/pf/l-roberts-1977.jpg", "photos/1976-77-varsity.jpg", "Photo courtesy of the 1977 Spectrum yearbook (varsity team photo)"],
  "F. Kruzinski (1977)": ["photos/pf/f-kruzinski-1977-1977.jpg", "photos/1976-77-varsity.jpg", "Photo courtesy of the 1977 Spectrum yearbook (varsity team photo)"],
  "M. Stern (1977)": ["photos/pf/m-stern-1977-1977.jpg", "photos/1976-77-varsity.jpg", "Photo courtesy of the 1977 Spectrum yearbook (varsity team photo)"],
  "L. Atsaves ()": ["photos/pf/l-atsaves-1977.jpg", "photos/1976-77-varsity.jpg", "Photo courtesy of the 1977 Spectrum yearbook (varsity team photo)"],
  "C. Becker (1977)": ["photos/pf/c-becker-1977-1977.jpg", "photos/1976-77-varsity.jpg", "Photo courtesy of the 1977 Spectrum yearbook (varsity team photo)"],
  "Kevin Ladin ()": ["photos/pf/kevin-ladin-1977.jpg", "photos/1976-77-varsity.jpg", "Photo courtesy of the 1977 Spectrum yearbook (varsity team photo)"],
  "M. Rappin ()": ["photos/pf/m-rappin-1977.jpg", "photos/1976-77-varsity.jpg", "Photo courtesy of the 1977 Spectrum yearbook (varsity team photo)"],
  "B. Rosset (1977)": ["photos/pf/b-rosset-1977-1977.jpg", "photos/1976-77-varsity.jpg", "Photo courtesy of the 1977 Spectrum yearbook (varsity team photo)"],
  "Joe Catrone (1978)": ["photos/pf/joe-catrone-1978-1977.jpg", "photos/1976-77-varsity.jpg", "Photo courtesy of the 1977 Spectrum yearbook (varsity team photo)"],
  "A. Perl ()": ["photos/pf/a-perl-1977.jpg", "photos/1976-77-varsity.jpg", "Photo courtesy of the 1977 Spectrum yearbook (varsity team photo)"],
  "Chris Atsaves (1978)": ["photos/pf/chris-atsaves-1978-1977.jpg", "photos/1976-77-varsity.jpg", "Photo courtesy of the 1977 Spectrum yearbook (varsity team photo)"],
  "Mike Jacobs (1977)": ["photos/pf/mike-jacobs-1977-1977.jpg", "photos/1976-77-varsity.jpg", "Photo courtesy of the 1977 Spectrum yearbook (varsity team photo)"],
  "Pat Mitsui ()": ["photos/pf/pat-mitsui-1977.jpg", "photos/1976-77-varsity.jpg", "Photo courtesy of the 1977 Spectrum yearbook (varsity team photo)"],
  "Bob Porter (1977)": ["photos/pf/bob-porter-1977-1977.jpg", "photos/1976-77-varsity.jpg", "Photo courtesy of the 1977 Spectrum yearbook (varsity team photo)"],
  "B. Gokbudak ()": ["photos/pf/b-gokbudak-1977.jpg", "photos/1976-77-varsity.jpg", "Photo courtesy of the 1977 Spectrum yearbook (varsity team photo)"],
  "R. Milewski ()": ["photos/pf/r-milewski-1977.jpg", "photos/1976-77-varsity.jpg", "Photo courtesy of the 1977 Spectrum yearbook (varsity team photo)"],
  "C. Mueller ()": ["photos/pf/c-mueller-1977.jpg", "photos/1976-77-sophomore.jpg", "Photo courtesy of the 1977 Spectrum yearbook (sophomore team photo)"],
  "N. Mahan ()": ["photos/pf/n-mahan-1977.jpg", "photos/1976-77-sophomore.jpg", "Photo courtesy of the 1977 Spectrum yearbook (sophomore team photo)"],
  "S. Nitsche ()": ["photos/pf/s-nitsche-1977.jpg", "photos/1976-77-sophomore.jpg", "Photo courtesy of the 1977 Spectrum yearbook (sophomore team photo)"],
  "Mitch Abrams (1979)": ["photos/pf/mitch-abrams-1979-1977.jpg", "photos/1976-77-sophomore.jpg", "Photo courtesy of the 1977 Spectrum yearbook (sophomore team photo)"],
  "S. Fritz ()": ["photos/pf/s-fritz-1977.jpg", "photos/1976-77-sophomore.jpg", "Photo courtesy of the 1977 Spectrum yearbook (sophomore team photo)"],
  "Steve Binder (1979)": ["photos/pf/steve-binder-1979-1977.jpg", "photos/1976-77-sophomore.jpg", "Photo courtesy of the 1977 Spectrum yearbook (sophomore team photo)"],
  "Steve Edwards (1979)": ["photos/pf/steve-edwards-1979-1977.jpg", "photos/1976-77-sophomore.jpg", "Photo courtesy of the 1977 Spectrum yearbook (sophomore team photo)"],
  "Chris LaPak (1980)": ["photos/pf/chris-lapak-1980-1977.jpg", "photos/1976-77-freshman.jpg", "Photo courtesy of the 1977 Spectrum yearbook (freshman team photo)"],
  "Mitch Besterman (1980)": ["photos/pf/mitch-besterman-1980-1977.jpg", "photos/1976-77-freshman.jpg", "Photo courtesy of the 1977 Spectrum yearbook (freshman team photo)"],
  "M. Kasch (1980)": ["photos/pf/m-kasch-1980-1977.jpg", "photos/1976-77-freshman.jpg", "Photo courtesy of the 1977 Spectrum yearbook (freshman team photo)"],
  "Gus Rubiano (1980)": ["photos/pf/gus-rubiano-1980-1977.jpg", "photos/1976-77-freshman.jpg", "Photo courtesy of the 1977 Spectrum yearbook (freshman team photo)"],
  "Mark Chao (1980)": ["photos/pf/mark-chao-1980-1977.jpg", "photos/1976-77-freshman.jpg", "Photo courtesy of the 1977 Spectrum yearbook (freshman team photo)"],
  "M. Loukis (1980)": ["photos/pf/m-loukis-1980-1977.jpg", "photos/1976-77-freshman.jpg", "Photo courtesy of the 1977 Spectrum yearbook (freshman team photo)"],
  "B. Brandwein ()": ["photos/pf/b-brandwein-1976.jpg", "photos/1975-76-varsity.jpg", "Photo courtesy of the 1976 Spectrum yearbook (varsity team photo)"],
  "R. Johansen (1977)": ["photos/pf/r-johansen-1977-1976.jpg", "photos/1975-76-varsity.jpg", "Photo courtesy of the 1976 Spectrum yearbook (varsity team photo)"],
  "D. Casey ()": ["photos/pf/d-casey-1976.jpg", "photos/1975-76-varsity.jpg", "Photo courtesy of the 1976 Spectrum yearbook (varsity team photo)"],
  "E. Cohen ()": ["photos/pf/e-cohen-1976.jpg", "photos/1975-76-varsity.jpg", "Photo courtesy of the 1976 Spectrum yearbook (varsity team photo)"],
  "M. Considine ()": ["photos/pf/m-considine-1976.jpg", "photos/1975-76-varsity.jpg", "Photo courtesy of the 1976 Spectrum yearbook (varsity team photo)"],
  "C. Berman (1977)": ["photos/pf/c-berman-1977-1976.jpg", "photos/1975-76-varsity.jpg", "Photo courtesy of the 1976 Spectrum yearbook (varsity team photo)"],
  "D. Sideman ()": ["photos/pf/d-sideman-1976.jpg", "photos/1975-76-varsity.jpg", "Photo courtesy of the 1976 Spectrum yearbook (varsity team photo)"],
  "H. Trevor ()": ["photos/pf/h-trevor-1976.jpg", "photos/1975-76-varsity.jpg", "Photo courtesy of the 1976 Spectrum yearbook (varsity team photo)"],
  "R. Kahn ()": ["photos/pf/r-kahn-1976.jpg", "photos/1975-76-varsity.jpg", "Photo courtesy of the 1976 Spectrum yearbook (varsity team photo)"],
  "B. Martin ()": ["photos/pf/b-martin-1976.jpg", "photos/1975-76-varsity.jpg", "Photo courtesy of the 1976 Spectrum yearbook (varsity team photo)"],
  "J. DeLeo ()": ["photos/pf/j-deleo-1976.jpg", "photos/1975-76-varsity.jpg", "Photo courtesy of the 1976 Spectrum yearbook (varsity team photo)"],
  "C. Pizzolato ()": ["photos/pf/c-pizzolato-1976.jpg", "photos/1975-76-varsity.jpg", "Photo courtesy of the 1976 Spectrum yearbook (varsity team photo)"],
  "P. Anderson (1977)": ["photos/pf/p-anderson-1977-1976.jpg", "photos/1975-76-varsity.jpg", "Photo courtesy of the 1976 Spectrum yearbook (varsity team photo)"],
  "L. Topol ()": ["photos/pf/l-topol-1976.jpg", "photos/1975-76-varsity.jpg", "Photo courtesy of the 1976 Spectrum yearbook (varsity team photo)"],
  "R. Benjoya (1978)": ["photos/pf/r-benjoya-1978-1976.jpg", "photos/1975-76-sophomore.jpg", "Photo courtesy of the 1976 Spectrum yearbook (sophomore team photo)"],
  "L. Pike ()": ["photos/pf/l-pike-1976.jpg", "photos/1975-76-sophomore.jpg", "Photo courtesy of the 1976 Spectrum yearbook (sophomore team photo)"],
  "C. Ginsberg (1978)": ["photos/pf/c-ginsberg-1978-1976.jpg", "photos/1975-76-sophomore.jpg", "Photo courtesy of the 1976 Spectrum yearbook (sophomore team photo)"],
  "J. Barasch ()": ["photos/pf/j-barasch-1976.jpg", "photos/1975-76-sophomore.jpg", "Photo courtesy of the 1976 Spectrum yearbook (sophomore team photo)"],
  "L. Pants (1979)": ["photos/pf/l-pants-1979-1976.jpg", "photos/1975-76-freshman.jpg", "Photo courtesy of the 1976 Spectrum yearbook (freshman team photo)"],
  "M. Pollack (1979)": ["photos/pf/m-pollack-1979-1976.jpg", "photos/1975-76-freshman.jpg", "Photo courtesy of the 1976 Spectrum yearbook (freshman team photo)"],
  "R. Weinraub (1979)": ["photos/pf/r-weinraub-1979-1976.jpg", "photos/1975-76-freshman.jpg", "Photo courtesy of the 1976 Spectrum yearbook (freshman team photo)"],
  "D. Sackoff (1979)": ["photos/pf/d-sackoff-1979-1976.jpg", "photos/1975-76-freshman.jpg", "Photo courtesy of the 1976 Spectrum yearbook (freshman team photo)"],
  "E. Gladden (1979)": ["photos/pf/e-gladden-1979-1976.jpg", "photos/1975-76-freshman.jpg", "Photo courtesy of the 1976 Spectrum yearbook (freshman team photo)"],
  "B. Heidkamp (1979)": ["photos/pf/b-heidkamp-1979-1976.jpg", "photos/1975-76-freshman.jpg", "Photo courtesy of the 1976 Spectrum yearbook (freshman team photo)"],
  "J. Olander (1979)": ["photos/pf/j-olander-1979-1976.jpg", "photos/1975-76-freshman.jpg", "Photo courtesy of the 1976 Spectrum yearbook (freshman team photo)"],
  "K. Ridley (1979)": ["photos/pf/k-ridley-1979-1976.jpg", "photos/1975-76-freshman.jpg", "Photo courtesy of the 1976 Spectrum yearbook (freshman team photo)"],
  "S. Colletta (1979)": ["photos/pf/s-colletta-1979-1976.jpg", "photos/1975-76-freshman.jpg", "Photo courtesy of the 1976 Spectrum yearbook (freshman team photo)"],
  "J. Provost (1979)": ["photos/pf/j-provost-1979-1976.jpg", "photos/1975-76-freshman.jpg", "Photo courtesy of the 1976 Spectrum yearbook (freshman team photo)"],
  "N. Marquardt (1979)": ["photos/pf/n-marquardt-1979-1976.jpg", "photos/1975-76-freshman.jpg", "Photo courtesy of the 1976 Spectrum yearbook (freshman team photo)"],
  "A. Gunnarson (1979)": ["photos/pf/a-gunnarson-1979-1976.jpg", "photos/1975-76-freshman.jpg", "Photo courtesy of the 1976 Spectrum yearbook (freshman team photo)"],
  "J. Hosfield (1979)": ["photos/pf/j-hosfield-1979-1976.jpg", "photos/1975-76-freshman.jpg", "Photo courtesy of the 1976 Spectrum yearbook (freshman team photo)"],
  "E. Chelby (1979)": ["photos/pf/e-chelby-1979-1976.jpg", "photos/1975-76-freshman.jpg", "Photo courtesy of the 1976 Spectrum yearbook (freshman team photo)"],
  "J. Body (1979)": ["photos/pf/j-body-1979-1976.jpg", "photos/1975-76-freshman.jpg", "Photo courtesy of the 1976 Spectrum yearbook (freshman team photo)"],
  "E. Gokbudak (1979)": ["photos/pf/e-gokbudak-1979-1976.jpg", "photos/1975-76-freshman.jpg", "Photo courtesy of the 1976 Spectrum yearbook (freshman team photo)"],
  "E. Anderson ()": ["photos/pf/e-anderson-1975.jpg", "photos/1974-75-varsity.jpg", "Photo courtesy of the 1975 Spectrum yearbook (varsity team photo)"],
  "F. Verstraet ()": ["photos/pf/f-verstraet-1975.jpg", "photos/1974-75-varsity.jpg", "Photo courtesy of the 1975 Spectrum yearbook (varsity team photo)"],
  "B. Burns ()": ["photos/pf/b-burns-1975.jpg", "photos/1974-75-varsity.jpg", "Photo courtesy of the 1975 Spectrum yearbook (varsity team photo)"],
  "R. Groeling ()": ["photos/pf/r-groeling-1975.jpg", "photos/1974-75-varsity.jpg", "Photo courtesy of the 1975 Spectrum yearbook (varsity team photo)"],
  "J. McNamara ()": ["photos/pf/j-mcnamara-1975.jpg", "photos/1974-75-varsity.jpg", "Photo courtesy of the 1975 Spectrum yearbook (varsity team photo)"],
  "G. Cavalenes ()": ["photos/pf/g-cavalenes-1975.jpg", "photos/1974-75-varsity.jpg", "Photo courtesy of the 1975 Spectrum yearbook (varsity team photo)"],
  "B. Brunning ()": ["photos/pf/b-brunning-1975.jpg", "photos/1974-75-varsity.jpg", "Photo courtesy of the 1975 Spectrum yearbook (varsity team photo)"],
  "W. Diamond ()": ["photos/pf/w-diamond-1975.jpg", "photos/1974-75-varsity.jpg", "Photo courtesy of the 1975 Spectrum yearbook (varsity team photo)"],
  "R. Kadota (1977)": ["photos/pf/r-kadota-1977-1975.jpg", "photos/1974-75-sophomore.jpg", "Photo courtesy of the 1975 Spectrum yearbook (sophomore team photo)"],
  "M. Manes ()": ["photos/pf/m-manes-1975.jpg", "photos/1974-75-sophomore.jpg", "Photo courtesy of the 1975 Spectrum yearbook (sophomore team photo)"],
  "S. Kaplan ()": ["photos/pf/s-kaplan-1975.jpg", "photos/1974-75-sophomore.jpg", "Photo courtesy of the 1975 Spectrum yearbook (sophomore team photo)"],
  "T. Weld (1977)": ["photos/pf/t-weld-1977-1975.jpg", "photos/1974-75-sophomore.jpg", "Photo courtesy of the 1975 Spectrum yearbook (sophomore team photo)"],
  "J. Graham ()": ["photos/pf/j-graham-1975.jpg", "photos/1974-75-sophomore.jpg", "Photo courtesy of the 1975 Spectrum yearbook (sophomore team photo)"],
  "M. Chin ()": ["photos/pf/m-chin-1975.jpg", "photos/1974-75-sophomore.jpg", "Photo courtesy of the 1975 Spectrum yearbook (sophomore team photo)"],
  "M. Mooradian (1977)": ["photos/pf/m-mooradian-1977-1975.jpg", "photos/1974-75-sophomore.jpg", "Photo courtesy of the 1975 Spectrum yearbook (sophomore team photo)"],
  "P. Wynn ()": ["photos/pf/p-wynn-1975.jpg", "photos/1974-75-sophomore.jpg", "Photo courtesy of the 1975 Spectrum yearbook (sophomore team photo)"],
  "M. Ehas (1978)": ["photos/pf/m-ehas-1978-1975.jpg", "photos/1974-75-freshman.jpg", "Photo courtesy of the 1975 Spectrum yearbook (freshman team photo)"],
  "G. Dmytrot (1978)": ["photos/pf/g-dmytrot-1978-1975.jpg", "photos/1974-75-freshman.jpg", "Photo courtesy of the 1975 Spectrum yearbook (freshman team photo)"],
  "T. Payne (1978)": ["photos/pf/t-payne-1978-1975.jpg", "photos/1974-75-freshman.jpg", "Photo courtesy of the 1975 Spectrum yearbook (freshman team photo)"],
  "Scott Goldstein (1978)": ["photos/pf/scott-goldstein-1978-1975.jpg", "photos/1974-75-freshman.jpg", "Photo courtesy of the 1975 Spectrum yearbook (freshman team photo)"],
  "D. Vishny (1978)": ["photos/pf/d-vishny-1978-1975.jpg", "photos/1974-75-freshman.jpg", "Photo courtesy of the 1975 Spectrum yearbook (freshman team photo)"],
  "M. Calderon (1978)": ["photos/pf/m-calderon-1978-1975.jpg", "photos/1974-75-freshman.jpg", "Photo courtesy of the 1975 Spectrum yearbook (freshman team photo)"],
  "G. Portugal (1978)": ["photos/pf/g-portugal-1978-1975.jpg", "photos/1974-75-freshman.jpg", "Photo courtesy of the 1975 Spectrum yearbook (freshman team photo)"],
  "A. Coletto (1978)": ["photos/pf/a-coletto-1978-1975.jpg", "photos/1974-75-freshman.jpg", "Photo courtesy of the 1975 Spectrum yearbook (freshman team photo)"],
  "D. Ginsberg (1978)": ["photos/pf/d-ginsberg-1978-1975.jpg", "photos/1974-75-freshman.jpg", "Photo courtesy of the 1975 Spectrum yearbook (freshman team photo)"],
  "C. Nudelman (1978)": ["photos/pf/c-nudelman-1978-1975.jpg", "photos/1974-75-freshman.jpg", "Photo courtesy of the 1975 Spectrum yearbook (freshman team photo)"],
  "J. Lamm (1978)": ["photos/pf/j-lamm-1978-1975.jpg", "photos/1974-75-freshman.jpg", "Photo courtesy of the 1975 Spectrum yearbook (freshman team photo)"],
  "S. Spielman ()": ["photos/pf/s-spielman-1974.jpg", "photos/1973-74-varsity.jpg", "Photo courtesy of the 1974 Spectrum yearbook (varsity team photo)"],
  "P. Dordick ()": ["photos/pf/p-dordick-1974.jpg", "photos/1973-74-sophomore.jpg", "Photo courtesy of the 1974 Spectrum yearbook (sophomore team photo)"],
  "W. Martin ()": ["photos/pf/w-martin-1974.jpg", "photos/1973-74-sophomore.jpg", "Photo courtesy of the 1974 Spectrum yearbook (sophomore team photo)"],
  "B. Wibel ()": ["photos/pf/b-wibel-1974.jpg", "photos/1973-74-sophomore.jpg", "Photo courtesy of the 1974 Spectrum yearbook (sophomore team photo)"],
  "J. Dulleck ()": ["photos/pf/j-dulleck-1974.jpg", "photos/1973-74-sophomore.jpg", "Photo courtesy of the 1974 Spectrum yearbook (sophomore team photo)"],
  "J. Bergreen ()": ["photos/pf/j-bergreen-1974.jpg", "photos/1973-74-sophomore.jpg", "Photo courtesy of the 1974 Spectrum yearbook (sophomore team photo)"],
  "C. Hojnacki ()": ["photos/pf/c-hojnacki-1974.jpg", "photos/1973-74-sophomore.jpg", "Photo courtesy of the 1974 Spectrum yearbook (sophomore team photo)"],
  "M. Puetz ()": ["photos/pf/m-puetz-1974.jpg", "photos/1973-74-sophomore.jpg", "Photo courtesy of the 1974 Spectrum yearbook (sophomore team photo)"],
  "M. Jakubik ()": ["photos/pf/m-jakubik-1974.jpg", "photos/1973-74-sophomore.jpg", "Photo courtesy of the 1974 Spectrum yearbook (sophomore team photo)"],
  "M. Ericksen ()": ["photos/pf/m-ericksen-1974.jpg", "photos/1973-74-sophomore.jpg", "Photo courtesy of the 1974 Spectrum yearbook (sophomore team photo)"],
  "M. Halap ()": ["photos/pf/m-halap-1974.jpg", "photos/1973-74-sophomore.jpg", "Photo courtesy of the 1974 Spectrum yearbook (sophomore team photo)"],
  "R. Kenneth (1977)": ["photos/pf/r-kenneth-1977-1974.jpg", "photos/1973-74-freshman.jpg", "Photo courtesy of the 1974 Spectrum yearbook (freshman team photo)"],
  "J. Deppong (1977)": ["photos/pf/j-deppong-1977-1974.jpg", "photos/1973-74-freshman.jpg", "Photo courtesy of the 1974 Spectrum yearbook (freshman team photo)"],
  "A. Kaplan (1977)": ["photos/pf/a-kaplan-1977-1974.jpg", "photos/1973-74-freshman.jpg", "Photo courtesy of the 1974 Spectrum yearbook (freshman team photo)"],
  "R. Conn (1977)": ["photos/pf/r-conn-1977-1974.jpg", "photos/1973-74-freshman.jpg", "Photo courtesy of the 1974 Spectrum yearbook (freshman team photo)"],
  "S. Goldsher (1977)": ["photos/pf/s-goldsher-1977-1974.jpg", "photos/1973-74-freshman.jpg", "Photo courtesy of the 1974 Spectrum yearbook (freshman team photo)"],
  "D. Meier (1977)": ["photos/pf/d-meier-1977-1974.jpg", "photos/1973-74-freshman.jpg", "Photo courtesy of the 1974 Spectrum yearbook (freshman team photo)"],
  "G. Blackman (1977)": ["photos/pf/g-blackman-1977-1974.jpg", "photos/1973-74-freshman.jpg", "Photo courtesy of the 1974 Spectrum yearbook (freshman team photo)"],
  "D. Seidman (1977)": ["photos/pf/d-seidman-1977-1974.jpg", "photos/1973-74-freshman.jpg", "Photo courtesy of the 1974 Spectrum yearbook (freshman team photo)"],
  "B. Casey (1977)": ["photos/pf/b-casey-1977-1974.jpg", "photos/1973-74-freshman.jpg", "Photo courtesy of the 1974 Spectrum yearbook (freshman team photo)"],
  'M. Rueb (1975)': ['photos/pf/m-rueb-1973.jpg', 'photos/1972-73-sophomore.jpg', 'Photo courtesy of the 1973 Spectrum yearbook (sophomore team photo)'],
  'S. Klopfer ()': ['photos/pf/s-klopfer-1973.jpg', 'photos/1972-73-sophomore.jpg', 'Photo courtesy of the 1973 Spectrum yearbook (sophomore team photo)'],
  'G. Anderson ()': ['photos/pf/g-anderson-1973.jpg', 'photos/1972-73-sophomore.jpg', 'Photo courtesy of the 1973 Spectrum yearbook (sophomore team photo)'],
  'S. Martin ()': ['photos/pf/s-martin-1973.jpg', 'photos/1972-73-sophomore.jpg', 'Photo courtesy of the 1973 Spectrum yearbook (sophomore team photo)'],
  'S. Witt ()': ['photos/pf/s-witt-1973.jpg', 'photos/1972-73-sophomore.jpg', 'Photo courtesy of the 1973 Spectrum yearbook (sophomore team photo)'],
  'R. Brunning ()': ['photos/pf/r-brunning-1973.jpg', 'photos/1972-73-sophomore.jpg', 'Photo courtesy of the 1973 Spectrum yearbook (sophomore team photo)'],
  'K. Verstrait ()': ['photos/pf/k-verstrait-1973.jpg', 'photos/1972-73-sophomore.jpg', 'Photo courtesy of the 1973 Spectrum yearbook (sophomore team photo)'],
  'M. Harris ()': ['photos/pf/m-harris-1973.jpg', 'photos/1972-73-sophomore.jpg', 'Photo courtesy of the 1973 Spectrum yearbook (sophomore team photo)'],
  'M. Rosen ()': ['photos/pf/m-rosen-1973.jpg', 'photos/1972-73-sophomore.jpg', 'Photo courtesy of the 1973 Spectrum yearbook (sophomore team photo)'],
  'K. Cohen ()': ['photos/pf/k-cohen-1973.jpg', 'photos/1972-73-sophomore.jpg', 'Photo courtesy of the 1973 Spectrum yearbook (sophomore team photo)'],
  'I. Stevens ()': ['photos/pf/i-stevens-1973.jpg', 'photos/1972-73-freshman.jpg', 'Photo courtesy of the 1973 Spectrum yearbook (freshman team photo)'],
  'K. Beider ()': ['photos/pf/k-beider-1973.jpg', 'photos/1972-73-freshman.jpg', 'Photo courtesy of the 1973 Spectrum yearbook (freshman team photo)'],
  'S. Hedrick ()': ['photos/pf/s-hedrick-1973.jpg', 'photos/1972-73-freshman.jpg', 'Photo courtesy of the 1973 Spectrum yearbook (freshman team photo)'],
  'D. Weibol ()': ['photos/pf/d-weibol-1973.jpg', 'photos/1972-73-freshman.jpg', 'Photo courtesy of the 1973 Spectrum yearbook (freshman team photo)'],
  'R. Zeedyk ()': ['photos/pf/r-zeedyk-1973.jpg', 'photos/1972-73-freshman.jpg', 'Photo courtesy of the 1973 Spectrum yearbook (freshman team photo)'],
  'M. Casey ()': ['photos/pf/m-casey-1973.jpg', 'photos/1972-73-freshman.jpg', 'Photo courtesy of the 1973 Spectrum yearbook (freshman team photo)'],
  'S. Dzielsky ()': ['photos/pf/s-dzielsky-1973.jpg', 'photos/1972-73-freshman.jpg', 'Photo courtesy of the 1973 Spectrum yearbook (freshman team photo)'],
  'R. Friedman ()': ['photos/pf/r-friedman-1973.jpg', 'photos/1972-73-freshman.jpg', 'Photo courtesy of the 1973 Spectrum yearbook (freshman team photo)'],
  'M. Prinz ()': ['photos/pf/m-prinz-1973.jpg', 'photos/1972-73-freshman.jpg', 'Photo courtesy of the 1973 Spectrum yearbook (freshman team photo)'],
  'L. Rothheiser ()': ['photos/pf/l-rothheiser-1973.jpg', 'photos/1972-73-freshman.jpg', 'Photo courtesy of the 1973 Spectrum yearbook (freshman team photo)'],
  'G. Torres ()': ['photos/pf/g-torres-1973.jpg', 'photos/1972-73-freshman.jpg', 'Photo courtesy of the 1973 Spectrum yearbook (freshman team photo)'],
  'D. Puetz ()': ['photos/pf/d-puetz-1973.jpg', 'photos/1972-73-freshman.jpg', 'Photo courtesy of the 1973 Spectrum yearbook (freshman team photo)'],
  'K. Schlesinger ()': ['photos/pf/k-schlesinger-1973.jpg', 'photos/1972-73-freshman.jpg', 'Photo courtesy of the 1973 Spectrum yearbook (freshman team photo)'],
  'Phil Clesi (1972)': ['photos/pf/phil-clesi-1972.jpg', 'photos/1971-72-varsity.jpg', 'Photo courtesy of the 1972 Spectrum yearbook (varsity team photo)'],
  'K. Gokbudak ()': ['photos/pf/k-gokbudak-1972.jpg', 'photos/1971-72-sophomore.jpg', 'Photo courtesy of the 1972 Spectrum yearbook (sophomore team photo)'],
  'J. Bowman ()': ['photos/pf/j-bowman-1972.jpg', 'photos/1971-72-sophomore.jpg', 'Photo courtesy of the 1972 Spectrum yearbook (sophomore team photo)'],
  'J. McDonald ()': ['photos/pf/j-mcdonald-1972.jpg', 'photos/1971-72-sophomore.jpg', 'Photo courtesy of the 1972 Spectrum yearbook (sophomore team photo)'],
  'J. Rostron ()': ['photos/pf/j-rostron-1972.jpg', 'photos/1971-72-sophomore.jpg', 'Photo courtesy of the 1972 Spectrum yearbook (sophomore team photo)'],
  'R. Schnurr ()': ['photos/pf/r-schnurr-1972.jpg', 'photos/1971-72-sophomore.jpg', 'Photo courtesy of the 1972 Spectrum yearbook (sophomore team photo)'],
  'M. Chapekis ()': ['photos/pf/m-chapekis-1972.jpg', 'photos/1971-72-freshman.jpg', 'Photo courtesy of the 1972 Spectrum yearbook (freshman team photo)'],
  'R. Gold ()': ['photos/pf/r-gold-1972.jpg', 'photos/1971-72-freshman.jpg', 'Photo courtesy of the 1972 Spectrum yearbook (freshman team photo)'],
  'Jim Springer ()': ['photos/pf/jim-springer-1972.jpg', 'photos/1971-72-freshman.jpg', 'Photo courtesy of the 1972 Spectrum yearbook (freshman team photo)'],
  'P. Johnopolos (1975)': ['photos/pf/p-johnopolos-1975-1972.jpg', 'photos/1971-72-freshman.jpg', 'Photo courtesy of the 1972 Spectrum yearbook (freshman team photo)'],
  'T. Kramer ()': ['photos/pf/t-kramer-1972.jpg', 'photos/1971-72-freshman.jpg', 'Photo courtesy of the 1972 Spectrum yearbook (freshman team photo)'],
  'D. Korb ()': ['photos/pf/d-korb-1972.jpg', 'photos/1971-72-freshman.jpg', 'Photo courtesy of the 1972 Spectrum yearbook (freshman team photo)'],
  'B. Hoffman ()': ['photos/pf/b-hoffman-1972.jpg', 'photos/1971-72-freshman.jpg', 'Photo courtesy of the 1972 Spectrum yearbook (freshman team photo)'],
  'S. Turton ()': ['photos/pf/s-turton-1972.jpg', 'photos/1971-72-freshman.jpg', 'Photo courtesy of the 1972 Spectrum yearbook (freshman team photo)'],
  'C. DeLeonardis ()': ['photos/pf/c-deleonardis-1972.jpg', 'photos/1971-72-freshman.jpg', 'Photo courtesy of the 1972 Spectrum yearbook (freshman team photo)'],
  'D. Arwine ()': ['photos/pf/d-arwine-1971.jpg', 'photos/1970-71-sophomore.jpg', 'Photo courtesy of the 1971 Spectrum yearbook (sophomore team photo)'],
  'D. Senensky ()': ['photos/pf/d-senensky-1971.jpg', 'photos/1970-71-sophomore.jpg', 'Photo courtesy of the 1971 Spectrum yearbook (sophomore team photo)'],
  'B. Bahcall ()': ['photos/pf/b-bahcall-1971.jpg', 'photos/1970-71-sophomore.jpg', 'Photo courtesy of the 1971 Spectrum yearbook (sophomore team photo)'],
  'B. Kelly ()': ['photos/pf/b-kelly-1971.jpg', 'photos/1970-71-sophomore.jpg', 'Photo courtesy of the 1971 Spectrum yearbook (sophomore team photo)'],
  'S. Katz ()': ['photos/pf/s-katz-1971.jpg', 'photos/1970-71-freshman.jpg', 'Photo courtesy of the 1971 Spectrum yearbook (freshman team photo)'],
  'E. Goldberg ()': ['photos/pf/e-goldberg-1971.jpg', 'photos/1970-71-freshman.jpg', 'Photo courtesy of the 1971 Spectrum yearbook (freshman team photo)'],
  'M. Stoklosa ()': ['photos/pf/m-stoklosa-1971.jpg', 'photos/1970-71-freshman.jpg', 'Photo courtesy of the 1971 Spectrum yearbook (freshman team photo)'],
  'M. Joseph ()': ['photos/pf/m-joseph-1971.jpg', 'photos/1970-71-freshman.jpg', 'Photo courtesy of the 1971 Spectrum yearbook (freshman team photo)'],
  'A. Sherbin ()': ['photos/pf/a-sherbin-1971.jpg', 'photos/1970-71-freshman.jpg', 'Photo courtesy of the 1971 Spectrum yearbook (freshman team photo)'],
  'K. Cocking ()': ['photos/pf/k-cocking-1971.jpg', 'photos/1970-71-freshman.jpg', 'Photo courtesy of the 1971 Spectrum yearbook (freshman team photo)'],
  'M. Lesser ()': ['photos/pf/m-lesser-1971.jpg', 'photos/1970-71-freshman.jpg', 'Photo courtesy of the 1971 Spectrum yearbook (freshman team photo)'],
  'P. Yamauchi ()': ['photos/pf/p-yamauchi-1971.jpg', 'photos/1970-71-freshman.jpg', 'Photo courtesy of the 1971 Spectrum yearbook (freshman team photo)'],
  'R. Sitrick ()': ['photos/pf/r-sitrick-1971.jpg', 'photos/1970-71-freshman.jpg', 'Photo courtesy of the 1971 Spectrum yearbook (freshman team photo)'],
  'E. Walovitch ()': ['photos/pf/e-walovitch-1971.jpg', 'photos/1970-71-freshman.jpg', 'Photo courtesy of the 1971 Spectrum yearbook (freshman team photo)'],
  'J. Lichten ()': ['photos/pf/j-lichten-1971.jpg', 'photos/1970-71-freshman.jpg', 'Photo courtesy of the 1971 Spectrum yearbook (freshman team photo)'],
  'G. Pavlik ()': ['photos/pf/g-pavlik-1971.jpg', 'photos/1970-71-freshman.jpg', 'Photo courtesy of the 1971 Spectrum yearbook (freshman team photo)'],
  'H. Begoun ()': ['photos/pf/h-begoun-1971.jpg', 'photos/1970-71-freshman.jpg', 'Photo courtesy of the 1971 Spectrum yearbook (freshman team photo)'],
  'M. Kanter ()': ['photos/pf/m-kanter-1970.jpg', 'photos/1969-70-varsity.jpg', 'Photo courtesy of the 1970 Spectrum yearbook (varsity team photo)'],
  'B. Knudsen ()': ['photos/pf/b-knudsen-1970.jpg', 'photos/1969-70-varsity.jpg', 'Photo courtesy of the 1970 Spectrum yearbook (varsity team photo)'],
  'J. Fish ()': ['photos/pf/j-fish-1970.jpg', 'photos/1969-70-varsity.jpg', 'Photo courtesy of the 1970 Spectrum yearbook (varsity team photo)'],
  'H. Bartlett ()': ['photos/pf/h-bartlett-1970.jpg', 'photos/1969-70-varsity.jpg', 'Photo courtesy of the 1970 Spectrum yearbook (varsity team photo)'],
  'T. McClosky ()': ['photos/pf/t-mcclosky-1970.jpg', 'photos/1969-70-varsity.jpg', 'Photo courtesy of the 1970 Spectrum yearbook (varsity team photo)'],
  'S. Saltz ()': ['photos/pf/s-saltz-1970.jpg', 'photos/1969-70-varsity.jpg', 'Photo courtesy of the 1970 Spectrum yearbook (varsity team photo)'],
  'J. Wilson ()': ['photos/pf/j-wilson-1970.jpg', 'photos/1969-70-varsity.jpg', 'Photo courtesy of the 1970 Spectrum yearbook (varsity team photo)'],
  'F. Coletto ()': ['photos/pf/f-coletto-1970.jpg', 'photos/1969-70-varsity.jpg', 'Photo courtesy of the 1970 Spectrum yearbook (varsity team photo)'],
  'A. Cirrincione ()': ['photos/pf/a-cirrincione-1970.jpg', 'photos/1969-70-sophomore.jpg', 'Photo courtesy of the 1970 Spectrum yearbook (sophomore team photo)'],
  'R. Dassinger ()': ['photos/pf/r-dassinger-1970.jpg', 'photos/1969-70-sophomore.jpg', 'Photo courtesy of the 1970 Spectrum yearbook (sophomore team photo)'],
  'B. Mitz ()': ['photos/pf/b-mitz-1970.jpg', 'photos/1969-70-sophomore.jpg', 'Photo courtesy of the 1970 Spectrum yearbook (sophomore team photo)'],
  'J. Welch ()': ['photos/pf/j-welch-1970.jpg', 'photos/1969-70-sophomore.jpg', 'Photo courtesy of the 1970 Spectrum yearbook (sophomore team photo)'],
  'D. Schmidt ()': ['photos/pf/d-schmidt-1970.jpg', 'photos/1969-70-sophomore.jpg', 'Photo courtesy of the 1970 Spectrum yearbook (sophomore team photo)'],
  'A. Holstein ()': ['photos/pf/a-holstein-1970.jpg', 'photos/1969-70-sophomore.jpg', 'Photo courtesy of the 1970 Spectrum yearbook (sophomore team photo)'],
  'E. Turton ()': ['photos/pf/e-turton-1970.jpg', 'photos/1969-70-sophomore.jpg', 'Photo courtesy of the 1970 Spectrum yearbook (sophomore team photo)'],
  'J. Astrene ()': ['photos/pf/j-astrene-1970.jpg', 'photos/1969-70-sophomore.jpg', 'Photo courtesy of the 1970 Spectrum yearbook (sophomore team photo)'],
  'R. Ferrard ()': ['photos/pf/r-ferrard-1970.jpg', 'photos/1969-70-sophomore.jpg', 'Photo courtesy of the 1970 Spectrum yearbook (sophomore team photo)'],
  'M. Perlow ()': ['photos/pf/m-perlow-1970.jpg', 'photos/1969-70-sophomore.jpg', 'Photo courtesy of the 1970 Spectrum yearbook (sophomore team photo)'],
  'Warren Nemanich ()': ['photos/pf/warren-nemanich-1970.jpg', 'photos/1969-70-sophomore.jpg', 'Photo courtesy of the 1970 Spectrum yearbook (sophomore team photo)'],
  'J. Nowicki ()': ['photos/pf/j-nowicki-1970.jpg', 'photos/1969-70-sophomore.jpg', 'Photo courtesy of the 1970 Spectrum yearbook (sophomore team photo)'],
  'P. Weiss ()': ['photos/pf/p-weiss-1970.jpg', 'photos/1969-70-sophomore.jpg', 'Photo courtesy of the 1970 Spectrum yearbook (sophomore team photo)'],
  'M. Dayan ()': ['photos/pf/m-dayan-1970.jpg', 'photos/1969-70-sophomore.jpg', 'Photo courtesy of the 1970 Spectrum yearbook (sophomore team photo)'],
  'G. Sisto ()': ['photos/pf/g-sisto-1970.jpg', 'photos/1969-70-sophomore.jpg', 'Photo courtesy of the 1970 Spectrum yearbook (sophomore team photo)'],
  'D. Duebner ()': ['photos/pf/d-duebner-1970.jpg', 'photos/1969-70-sophomore.jpg', 'Photo courtesy of the 1970 Spectrum yearbook (sophomore team photo)'],
  'Z. Ponski ()': ['photos/pf/z-ponski-1970.jpg', 'photos/1969-70-sophomore.jpg', 'Photo courtesy of the 1970 Spectrum yearbook (sophomore team photo)'],
  'B. Burger ()': ['photos/pf/b-burger-1970.jpg', 'photos/1969-70-sophomore.jpg', 'Photo courtesy of the 1970 Spectrum yearbook (sophomore team photo)'],
  'K. Edwardson ()': ['photos/pf/k-edwardson-1970.jpg', 'photos/1969-70-sophomore.jpg', 'Photo courtesy of the 1970 Spectrum yearbook (sophomore team photo)'],
  'J. Wehrmacher ()': ['photos/pf/j-wehrmacher-1970.jpg', 'photos/1969-70-sophomore.jpg', 'Photo courtesy of the 1970 Spectrum yearbook (sophomore team photo)'],
  'L. Goldsmith ()': ['photos/pf/l-goldsmith-1970.jpg', 'photos/1969-70-sophomore.jpg', 'Photo courtesy of the 1970 Spectrum yearbook (sophomore team photo)'],
  'B. Young ()': ['photos/pf/b-young-1970.jpg', 'photos/1969-70-freshman.jpg', 'Photo courtesy of the 1970 Spectrum yearbook (freshman team photo)'],
  'F. Sanchez ()': ['photos/pf/f-sanchez-1970.jpg', 'photos/1969-70-freshman.jpg', 'Photo courtesy of the 1970 Spectrum yearbook (freshman team photo)'],
  'G. Kwiecinski ()': ['photos/pf/g-kwiecinski-1970.jpg', 'photos/1969-70-freshman.jpg', 'Photo courtesy of the 1970 Spectrum yearbook (freshman team photo)'],
  'B. Kopinski ()': ['photos/pf/b-kopinski-1970.jpg', 'photos/1969-70-freshman.jpg', 'Photo courtesy of the 1970 Spectrum yearbook (freshman team photo)'],
  'P. Mensinger ()': ['photos/pf/p-mensinger-1970.jpg', 'photos/1969-70-freshman.jpg', 'Photo courtesy of the 1970 Spectrum yearbook (freshman team photo)'],
  'A. Jackson ()': ['photos/pf/a-jackson-1970.jpg', 'photos/1969-70-freshman.jpg', 'Photo courtesy of the 1970 Spectrum yearbook (freshman team photo)'],
  'J. Flannery ()': ['photos/pf/j-flannery-1970.jpg', 'photos/1969-70-freshman.jpg', 'Photo courtesy of the 1970 Spectrum yearbook (freshman team photo)'],
  'Ron Capodaglia ()': ['photos/pf/ron-capodaglia-1970.jpg', 'photos/1969-70-freshman.jpg', 'Photo courtesy of the 1970 Spectrum yearbook (freshman team photo)'],
  'G. Amarantos ()': ['photos/pf/g-amarantos-1970.jpg', 'photos/1969-70-freshman.jpg', 'Photo courtesy of the 1970 Spectrum yearbook (freshman team photo)'],
  'P. Smith ()': ['photos/pf/p-smith-1970.jpg', 'photos/1969-70-freshman.jpg', 'Photo courtesy of the 1970 Spectrum yearbook (freshman team photo)'],
  'S. Edmonds ()': ['photos/pf/s-edmonds-1970.jpg', 'photos/1969-70-freshman.jpg', 'Photo courtesy of the 1970 Spectrum yearbook (freshman team photo)'],
  'B. Goldberg ()': ['photos/pf/b-goldberg-1970.jpg', 'photos/1969-70-freshman.jpg', 'Photo courtesy of the 1970 Spectrum yearbook (freshman team photo)'],
  "M. O'Callaghan ()": ['photos/pf/m-o-callaghan-1970.jpg', 'photos/1969-70-freshman.jpg', 'Photo courtesy of the 1970 Spectrum yearbook (freshman team photo)'],
  'B. Sakas ()': ['photos/pf/b-sakas-1970.jpg', 'photos/1969-70-freshman.jpg', 'Photo courtesy of the 1970 Spectrum yearbook (freshman team photo)'],
  'B. Gibbons ()': ['photos/pf/b-gibbons-1970.jpg', 'photos/1969-70-freshman.jpg', 'Photo courtesy of the 1970 Spectrum yearbook (freshman team photo)'],
  'B. Blinick ()': ['photos/pf/b-blinick-1970.jpg', 'photos/1969-70-freshman.jpg', 'Photo courtesy of the 1970 Spectrum yearbook (freshman team photo)'],
  'M. Heeney ()': ['photos/pf/m-heeney-1970.jpg', 'photos/1969-70-freshman.jpg', 'Photo courtesy of the 1970 Spectrum yearbook (freshman team photo)'],
  'G. Paulic ()': ['photos/pf/g-paulic-1970.jpg', 'photos/1969-70-freshman.jpg', 'Photo courtesy of the 1970 Spectrum yearbook (freshman team photo)'],
  'B. Pizzolato ()': ['photos/pf/b-pizzolato-1970.jpg', 'photos/1969-70-freshman.jpg', 'Photo courtesy of the 1970 Spectrum yearbook (freshman team photo)'],
  'S. Kropp ()': ['photos/pf/s-kropp-1970.jpg', 'photos/1969-70-freshman.jpg', 'Photo courtesy of the 1970 Spectrum yearbook (freshman team photo)'],
  'D. Hoffman ()': ['photos/pf/d-hoffman-1970.jpg', 'photos/1969-70-freshman.jpg', 'Photo courtesy of the 1970 Spectrum yearbook (freshman team photo)'],
};
const COACH_PHOTOS = {
  'Charles Anderson': ['photos/pf/charles-anderson-1962.jpg', 'photos/1961-62-varsity.jpg', 'Photo courtesy of the 1962 Spectrum yearbook (varsity team photo)'],
  'Rex Whitlatch': ['photos/pf/rex-whitlatch-1962.jpg', 'photos/1961-62-frosh-soph.jpg', 'Photo courtesy of the 1962 Spectrum yearbook (frosh-soph team photo)'],
  'Mike Skuban': ['photos/pf/mike-skuban-1964.jpg', 'photos/1963-64-frosh-soph.jpg', 'Photo courtesy of the 1964 Spectrum yearbook (frosh-soph team photo)'],
  'Dennis Fickes': ['photos/pf/dennis-fickes-1965.jpg', 'photos/1964-65-varsity.jpg', 'Photo courtesy of the 1965 Spectrum yearbook (varsity team photo)'],
  'Ron Henrici': ['photos/pf/ron-henrici-1966.jpg', 'photos/1965-66-frosh-soph.jpg', 'Photo courtesy of the 1966 Spectrum yearbook (frosh-soph team photo)'],
  'Mel Schmidt': ['photos/pf/mel-schmidt-1966.jpg', 'photos/1965-66-varsity.jpg', 'Photo courtesy of the 1966 Spectrum yearbook (varsity team photo)'],
  'Bob Porter': ['photos/pf/bob-porter-1986.jpg', 'photos/1985-86-varsity.jpg', 'Photo courtesy of the 1986 Spectrum yearbook (varsity team photo)'],
  'Chuck Spagnoli': ['photos/pf/chuck-spagnoli-1986.jpg', 'photos/1985-86-varsity.jpg', 'Photo courtesy of the 1986 Spectrum yearbook (varsity team photo)'],
  'Bill Porter': ['photos/pf/bill-porter-1978-1986.jpg', 'photos/1985-86-varsity.jpg', 'Photo courtesy of the 1986 Spectrum yearbook (varsity team photo)'],
  'Chuck Corrigan': ['photos/pf/chuck-corrigan-2000.jpg', 'photos/1999-00-varsity.jpg', 'From the 1999-00 varsity team photo'],
  'Howard Fogel': ['photos/pf/howard-fogel-2000.jpg', 'photos/1999-00-varsity.jpg', 'From the 1999-00 varsity team photo'],
  'Mario Faso': ['photos/pf/mario-faso-2000.jpg', 'photos/1999-00-varsity.jpg', 'From the 1999-00 varsity team photo'],
  'Coach Lain': ['photos/pf/coach-lain-1971.jpg', 'photos/1970-71-varsity.jpg', 'Photo courtesy of the 1971 Spectrum yearbook (varsity team photo)'],
  "Coach Krieger": ["photos/pf/coach-krieger-1978.jpg", "photos/1977-78-varsity.jpg", "Photo courtesy of the 1978 Spectrum yearbook (varsity team photo)"],
  "Bill Mitz": ["photos/pf/bill-mitz-1978.jpg", "photos/1977-78-sophomore.jpg", "Photo courtesy of the 1978 Spectrum yearbook (sophomore team photo)"],
  "Coach Huff": ["photos/pf/coach-huff-1976.jpg", "photos/1975-76-varsity.jpg", "Photo courtesy of the 1976 Spectrum yearbook (varsity team photo)"],
  "D. Schusteff": ["photos/pf/d-schusteff-1975.jpg", "photos/1974-75-freshman.jpg", "Photo courtesy of the 1975 Spectrum yearbook (freshman team photo)"],
  "Gary Huff": ["photos/pf/gary-huff-1974.jpg", "photos/1973-74-freshman.jpg", "Photo courtesy of the 1974 Spectrum yearbook (freshman team photo)"],
  'Richard Yantz': ['photos/pf/richard-yantz-1973.jpg', 'photos/1972-73-varsity.jpg', 'Photo courtesy of the 1973 Spectrum yearbook (varsity team photo)'],
  'Bill Richardson': ['photos/pf/bill-richardson-1973.jpg', 'photos/1972-73-sophomore.jpg', 'Photo courtesy of the 1973 Spectrum yearbook (sophomore team photo)'],
  'Don Huff': ['photos/pf/don-huff-1973.jpg', 'photos/1972-73-freshman.jpg', 'Photo courtesy of the 1973 Spectrum yearbook (freshman team photo)'],
};

/* Yearbook / action photos shown on a season page (team photos stay in Season_Summaries "Team Photo URL").
   Files live in photos/; tap a photo to open it full size. */
// Season recaps written from a yearbook: shown as a source line under the recap
const RECAP_SOURCES = { '1962-63': '1963 Spectrum yearbook', '1963-64': '1964 Spectrum yearbook', '1964-65': '1965 Spectrum yearbook', '1965-66': '1966 Spectrum yearbook', '1966-67': '1967 Spectrum yearbook', '1967-68': '1968 Spectrum yearbook', '1968-69': '1969 Spectrum yearbook', '1969-70': '1970 Spectrum yearbook', '1970-71': '1971 Spectrum yearbook', '1971-72': '1972 Spectrum yearbook', '1972-73': '1973 Spectrum yearbook', '1973-74': '1974 Spectrum yearbook', '1974-75': '1975 Spectrum yearbook', '1975-76': '1976 Spectrum yearbook', '1976-77': '1977 Spectrum yearbook', '1977-78': '1978 Spectrum yearbook', '1978-79': '1979 Spectrum yearbook', '1979-80': '1980 Spectrum yearbook', '1980-81': '1981 Spectrum yearbook' };
const SEASON_PHOTOS = {
  '1961-62': { source: '1962 Spectrum yearbook', team: '1962 Spectrum yearbook', items: [
    ['photos/1961-62-herkert-portrait.jpg', 'Bob Herkert: 165-lb state champion, 29-0'],
    ['photos/1961-62-herkert.jpg', 'State champ Bob Herkert about to register another victory'],
    ['photos/1961-62-brown.jpg', 'Heavyweight Steve Brown closes in on his Maine West opponent'],
    ['photos/1961-62-hoffenberg.jpg', 'Earl Hoffenberg scores two'],
    ['photos/1961-62-shipka.jpg', 'Steve Shipka brings his man up and over'],
    ['photos/1961-62-feigenbaum.jpg', 'Barry Feigenbaum adds five to the Indian score'],
    ['photos/1961-62-kummerow.jpg', 'Walt Kummerow works to escape'],
    ['photos/1961-62-thigpen.jpg', 'Ronald Thigpen vs. Gene Klausen of Maine West'],
    ['photos/1961-62-herkert-tribune.jpg', 'Bob Herkert, 165-lb state champion', 'Chicago Tribune, March 8, 1962'],
  ] },
  '1962-63': { source: '1963 Spectrum yearbook', team: '1963 Spectrum yearbook', items: [
    ['photos/1962-63-brown.jpg', 'Interim League champ Steven Brown escapes from Wayne Sherman of Glenbard East (heavyweight)'],
    ['photos/1962-63-kummerow.jpg', 'Walter Kummerow vs. Alan Stern of Niles East'],
    ['photos/1962-63-hendrickson.jpg', 'Ray Hendrickson in a major bout with Jon Peterson of Niles East'],
    ['photos/1962-63-feigenbaum.jpg', 'Barry Feigenbaum sizes up Peter Dilz of New Trier'],
    ['photos/1962-63-burke.jpg', 'Raymond Burke trapped by Ken Smolski of East Leyden'],
    ['photos/1962-63-masten.jpg', 'Glen Masten wrestles for position with Phillip Cinman of East Leyden'],
    ['photos/1962-63-rolak.jpg', 'Freshman Fred Rolak escapes from George Murray of New Trier in a varsity match'],
  ] },
  '1966-67': { source: '1967 Spectrum yearbook', team: '1967 Spectrum yearbook', items: [
    ['photos/1966-67-weiss.jpg', 'T. Weiss in action'],
  ] },
  '1967-68': { source: '1968 Spectrum yearbook', team: '1968 Spectrum yearbook', items: [
    ['photos/1967-68-garrett.jpg', 'Pat Garrett'],
    ['photos/1967-68-rosen.jpg', 'Barry Rosen works a pinning combination'],
  ] },
  '1970-71': { source: '1971 Spectrum yearbook', team: '1971 Spectrum yearbook', items: [
    ['photos/1970-71-lain.jpg', 'R. Lain gains points while working for a pin'],
    ['photos/1970-71-miller.jpg', 'C. Miller applies pressure to his opponent'],
    ['photos/1970-71-flannery.jpg', 'Soph. J. Flannery struggles to flip his opponent'],
    ['photos/1970-71-yohanna.jpg', 'D. Yohanna attempts to take his opponent down'],
  ] },
  '1971-72': { source: '1972 Spectrum yearbook', team: '1972 Spectrum yearbook', items: [
    ['photos/1971-72-yohanna.jpg', 'Using his chin to pin his opponent, junior Dan Yohanna gains the advantage'],
    ['photos/1971-72-schnurr.jpg', 'Sophomore Mike Schnurr shows determination as he finally breaks down an anguished contender'],
  ] },
  '1973-74': { source: '1974 Spectrum yearbook', team: '1974 Spectrum yearbook', items: [
    ['photos/1973-74-cohen.jpg', 'R. Cohen is thrown to the mat'],
    ['photos/1973-74-porter.jpg', 'Freshman B. Porter gains control of his opponent'],
    ['photos/1973-74-spielman.jpg', 'S. Spielman attempts to hip throw his opponent'],
    ['photos/1973-74-bailey.jpg', 'D. Bailey fights to gain control of his opponent'],
    ['photos/1973-74-harris.jpg', 'M. Harris attempts to take his opponent to the mat'],
    ['photos/1973-74-kadota.jpg', 'R. Kadota struggles to avoid being pinned'],
  ] },
  '1974-75': { source: '1975 Spectrum yearbook', team: '1975 Spectrum yearbook', items: [
    ['photos/1974-75-porter.jpg', 'Opponent struggles, but B. Porter begins to take control'],
    ['photos/1974-75-harris.jpg', 'M. Harris attempts to cradle his rival'],
    ['photos/1974-75-springer.jpg', 'J. Springer works to pin his opponent after a takedown'],
    ['photos/1974-75-burns.jpg', 'B. Burns tries to conceive an escape plan'],
    ['photos/1974-75-berman.jpg', 'C. Berman strives to escape'],
    ['photos/1974-75-kadota.jpg', 'R. Kadota gains control of his rival'],
    ['photos/1974-75-rosset.jpg', 'B. Rosset prepares to take his opponent to the mat'],
    ['photos/1974-75-kruczinski.jpg', 'F. Kruczinski crushes his adversary into the mat'],
    ['photos/1974-75-coward.jpg', 'M. Coward is declared winner by the referee'],
    ['photos/1974-75-portugal.jpg', 'G. Portugal makes an effort to pin his rival'],
    ['photos/1974-75-diamond.jpg', 'W. Diamond struggles to drive his opponent to the mat'],
    ['photos/1974-75-atsaves.jpg', 'L. Atsaves is working for control of his opponent'],
  ] },
  '1975-76': { source: '1976 Spectrum yearbook', team: '1976 Spectrum yearbook', items: [
    ['photos/1975-76-martin.jpg', 'B. Martin slips out of his opponent\'s grasp in an attempt to escape'],
    ['photos/1975-76-trevor.jpg', 'The match nears an end as H. Trevor prepares to pin his opponent'],
    ['photos/1975-76-kahn.jpg', 'B. Kahn rides his opponent at the start of the second period'],
    ['photos/1975-76-mitsui.jpg', 'P. Mitsui grimaces as he wrestles his opponent to the mat'],
    ['photos/1975-76-tausch.jpg', 'C. Tausch controls his foe with a cradle'],
    ['photos/1975-76-coward.jpg', 'M. Coward\'s opponent tries in vain to avert a match-ending pin'],
    ['photos/1975-76-milewski.jpg', 'R. Milewski flips his foe over his left leg for a takedown'],
    ['photos/1975-76-chelby.jpg', 'Freshman E. Chelby struggles to escape from his opponent\'s grasp'],
    ['photos/1975-76-jacobs.jpg', 'Varsity wrestler M. Jacobs eyes his opponent for an opening to take him down'],
    ['photos/1975-76-binder.jpg', 'S. Binder cradles his opponent into a match-winning pin'],
  ] },
  '1976-77': { source: '1977 Spectrum yearbook', team: '1977 Spectrum yearbook', items: [
    ['photos/1976-77-bob-porter.jpg', 'Bob Porter uses a front headlock to pin his man'],
    ['photos/1976-77-kruzinski.jpg', 'F. Kruzinski moves for a single-leg takedown'],
    ['photos/1976-77-edwards.jpg', 'S. Edwards grapples with an opponent'],
    ['photos/1976-77-rubiano.jpg', 'G. Rubiano administers a breakdown on his opponent'],
  ] },
  '1977-78': { source: '1978 Spectrum yearbook', team: '1978 Spectrum yearbook', items: [
    ['photos/1977-78-sprague.jpg', 'Tom Sprague takes a breather while the referee gets into the act'],
    ['photos/1977-78-coward.jpg', 'Mike Coward executes a strong headlock while his opponent tries to break the hold'],
    ['photos/1977-78-bill-porter.jpg', 'Bill Porter, who placed third in the state competition, poses for the yearbook'],
    ['photos/1977-78-rose.jpg', 'Gary Rose has the advantage as he gets on top of his opponent'],
    ['photos/1977-78-rooth.jpg', 'Freshman Paul Rooth looks out at the referee before the match'],
    ['photos/1977-78-militois.jpg', 'Emmanuel Militois poses for the yearbook'],
    ['photos/1977-78-chai.jpg', 'Mark Chai poses for the yearbook'],
    ['photos/1977-78-keisel.jpg', 'Eric Keisel poses for the yearbook'],
  ] },
  '1978-79': { source: '1979 Spectrum yearbook', team: '1979 Spectrum yearbook', items: [
    ['photos/1978-79-travis.jpg', 'J. Travis stands triumphant'],
    ['photos/1978-79-musick.jpg', 'D. Musick circles his opponent'],
    ['photos/1978-79-krieger.jpg', 'Coach Krieger explains the rules to the referee'],
    ['photos/1978-79-travis-2.jpg', 'Jeff Travis, one of the varsity\'s best wrestlers, won most of his matches as he did this one'],
  ] },
  '1979-80': { source: '1980 Spectrum yearbook', team: '1980 Spectrum yearbook', items: [
    ['photos/1979-80-turton.jpg', 'J.V. wrestler Craig Turton is wary of his opponent'],
    ['photos/1979-80-chao-milewski.jpg', 'Mark Chao and Steve Milewski psyche up'],
    ['photos/1979-80-rose.jpg', 'Gary Rose makes his move'],
    ['photos/1979-80-palenske.jpg', 'Tim Palenske gets set for a takedown'],
    ['photos/1979-80-schlueter.jpg', 'Oblivious to the match next to him, Tim Schlueter retains control of his opponent'],
    ['photos/1979-80-havdalah.jpg', 'Jack Havdalah in command'],
    ['photos/1979-80-spiesman.jpg', 'Jeff Spiesman whips his foe to the mat'],
    ['photos/1979-80-citlerman.jpg', 'Coach Porter instructs Alan Citlerman as he takes control'],
    ['photos/1979-80-stern.jpg', 'Mike Stern shows his form'],
  ] },
  '1980-81': { source: '1981 Spectrum yearbook', team: '1981 Spectrum yearbook', items: [
    ['photos/1980-81-kahn.jpg', 'Paul Kahn tries to pull a drag on his opponent'],
    ['photos/1980-81-zygmun.jpg', 'Heavyweight Art Zygmun sticks his man'],
    ['photos/1980-81-richardi.jpg', 'Coach Fred Richardi watches from the sidelines'],
  ] },
  '1972-73': { source: '1973 Spectrum yearbook', team: '1973 Spectrum yearbook', items: [
    ['photos/1972-73-wilson.jpg', 'Heavyweight R. Wilson manipulates his opponent into scoring position'],
    ['photos/1972-73-piontek.jpg', 'Senior K. Piontek prepares for a takedown in his victory'],
    ['photos/1972-73-garcia.jpg', 'A takedown is scored by M. Garcia as he puts in his legs as an aid'],
    ['photos/1972-73-frazee.jpg', 'Arms are locked by P. Frazee and his opponent in this exciting Indian victory'],
    ['photos/1972-73-anderson.jpg', 'A tipover is executed by sophomore G. Anderson in his victory over North'],
    ['photos/1972-73-martin.jpg', 'B. Martin uses a chicken-wing to score points from his opponent'],
    ['photos/1972-73-witt.jpg', 'S. Witt scores a point for his team by this well executed escape'],
  ] },
  '1969-70': { source: '1970 Spectrum yearbook', team: '1970 Spectrum yearbook', items: [
    ['photos/1969-70-witt.jpg', 'Junior Pete Witt, at 155 pounds, has a cross-body ride on his Glenbrook South opponent; Pete won the match 2-0'],
    ['photos/1969-70-scott-perz.jpg', 'Junior Scott Perz tries to maneuver his rival into a pinning combination'],
    ['photos/1969-70-schneider.jpg', 'Senior Greg Schneider, at 115 pounds, takes down a Glenbrook South opponent on his way to a 9-0 victory'],
    ['photos/1969-70-nemanich.jpg', 'Sophomore Warren Nemanich wearily accepts a point decision victory'],
  ] },
  '1968-69': { source: '1969 Spectrum yearbook', team: '1969 Spectrum yearbook', items: [
    ['photos/1968-69-rosen.jpg', 'Junior Barry Rosen prepares to pin an opponent'],
    ['photos/1968-69-springborn.jpg', 'Paul Springborn applies an effective hold'],
    ['photos/1968-69-half-nelson.jpg', 'A Niles West wrestler applies a half-nelson'],
    ['photos/1968-69-takedown.jpg', 'A Niles West wrestler scores two points on a takedown'],
  ] },
  '1963-64': { source: '1964 Spectrum yearbook', team: '1964 Spectrum yearbook', items: [
    ['photos/1963-64-bench.jpg', 'Indian grapplers all shout advice to their teammate on the mat'],
    ['photos/1963-64-wu.jpg', 'Jack Wu "rides" Tony Heard of Morton West'],
    ['photos/1963-64-kummerow.jpg', 'Spike Kummerow drives to fasten a cross-face cradle on Morton West\'s Jerry Markham'],
  ] },
  '1964-65': { source: '1965 Spectrum yearbook', team: '1965 Spectrum yearbook', items: [] },
  '1965-66': { source: '1966 Spectrum yearbook', team: '1966 Spectrum yearbook', items: [
    ['photos/1965-66-all-conference.jpg', 'All-Conference wrestlers M. Yohanna, R. Klyman, B. Gelfand and C. Friedman'],
    ['photos/1965-66-porter-gelfand.jpg', 'Coach Porter and Captain Gelfand survey the scene'],
    ['photos/1965-66-gelfand-takedown.jpg', 'B. Gelfand gets two points for the takedown'],
    ['photos/1965-66-action.jpg', 'Niles West wrestler in action (no caption in the yearbook)'],
  ] },
  '1985-86': { source: '1986 Spectrum yearbook', team: '1986 Spectrum yearbook', items: [
    ['photos/1985-86-bravos-porter-spread3.jpg', 'Senior Dean Bravos struggles for position as Coach Porter and teammates look on'],
    ['photos/1985-86-hansen.jpg', 'Senior Jay Hansen lifts his foe high for the body slam'],
    ['photos/1985-86-cattern.jpg', 'Junior Pat Cattern takes total control of the match'],
    ['photos/1985-86-bataller.jpg', 'Junior Erik Bataller puts his opponent in an awkward position'],
    ['photos/1985-86-lochner.jpg', 'Sophomore Kevin Lochner charges in like a ram'],
    ['photos/1985-86-santillan-spread3.jpg', 'Sophomore George Santillan straddles his opponent and puts on the pressure'],
    ['photos/1985-86-wiltgen.jpg', 'Mike Wiltgen beat John Widule of Hillcrest 19-3 at the Leyden Invitational on his way to 2nd at 145', 'Life newspaper, Jan. 16, 1986 (photos by Al Martinez)'],
    ['photos/1985-86-nutting.jpg', 'Eric Nutting vs. Jim Palazzo of Glenbard North at 138, Leyden Invitational', 'Life newspaper, Jan. 16, 1986 (photos by Al Martinez)'],
    ['photos/1985-86-bravos.jpg', 'Dean Bravos (on top) beat Leo Alongi of Leyden 14-3 at 126, Leyden Invitational', 'Life newspaper, Jan. 16, 1986 (photos by Al Martinez)'],
  ] },
};
// Team photo captions as printed in the yearbook, keyed by the photo label in Team Photo URL.
// Each row: [row label, names]. A name links to a profile when it matches a wrestler from that season
// (same last name + first initial), or when written "Caption name=Roster key".
const TEAM_CAPTIONS = {
  '1973-74': {"Varsity": [["Top row", ["Coach Richard Yanz=@Richard Yantz", "P. Frazee=Paul Frazee (1974)", "K. Gokbudak=K. Gokbudak ()", "J. Springer=Jim Springer ()", "S. Spielman=S. Spielman ()", "R. Wilson=R. Wilson ()", "E. Anderson=E. Anderson ()", "C. McClean=C. McLean ()", "Coach Bob Porter=@Bob Porter"]], ["Row two", ["D. Bailey=D. Bailey ()", "R. Cohen=R. Cohen ()", "M. Schnurr=Mike Schnurr (1974)", "F. Verstraet=F. Verstraet ()", "M. DiBasilio=M. DiBasilio ()", "B. Burns=B. Burns ()", "J. Kaplan=J. Kaplan ()", "R. Schneider=R Schneider ()"]], ["Row three", ["M. Begoun=M. Begoun ()", "H. Trever=H. Trevor ()", "G. Hoshizaki=G. Hoshizaki ()", "M. Garcia=M. Garcia ()", "W. Diamond=W. Diamond ()", "B. Porter=Bob Porter (1977)"]]], "Sophomore": [["Top row", ["P. Dordick=P. Dordick ()", "W. Martin=W. Martin ()", "B. Wibel=B. Wibel ()", "J. Dulleck=J. Dulleck ()", "J. Bergreen=J. Bergreen ()", "B. Brandwein=B. Brandwein ()", "Coach W. Richardson=@Bill Richardson"]], ["Row two", ["L. Rotheiser=L. Rothheiser ()", "C. Hojnacki=C. Hojnacki ()", "M. Puetz=M. Puetz ()", "K. Beider=K. Beider ()", "M. Jakubik=M. Jakubik ()"]], ["Row three", ["M. Ericksen=M. Ericksen ()", "M. Halap=M. Halap ()", "M. Harris=M. Harris ()", "B. Brunning=B. Brunning ()"]]], "Freshman": [["Top row", ["Coach Gary Huff=@Gary Huff", "R. Kadota=R. Kadota (1977)", "F. Kruzinski=F. Kruzinski (1977)", "R. Johansen=R. Johansen (1977)", "R. Kenneth=R. Kenneth (1977)", "J. Deppong=J. Deppong (1977)", "T. Weld=T. Weld (1977)", "A. Kaplan=A. Kaplan (1977)"]], ["Row two", ["R. Conn=R. Conn (1977)", "S. Goldsher=S. Goldsher (1977)", "C. Berman=C. Berman (1977)", "M. Stern=M. Stern (1977)", "B. Rosset=B. Rosset (1977)", "M. Mooradian=M. Mooradian (1977)", "D. Meier=D. Meier (1977)"]], ["Row three", ["M. Jacobs=Mike Jacobs (1977)", "G. Blackman=G. Blackman (1977)", "D. Seidman=D. Seidman (1977)", "P. Mitsui=Pat Mitsui ()", "C. Becker=C. Becker (1977)", "P. Anderson=P. Anderson (1977)", "B. Casey=B. Casey (1977)"]]]},
  '1974-75': {"Varsity": [["Top row", ["Coach R. Yanz=@Richard Yantz", "D. Casey=D. Casey ()", "E. Anderson=E. Anderson ()", "F. Verstraet=F. Verstraet ()", "S. DiBasilio=S. DiBasilio ()", "B. Burns=B. Burns ()", "B. Martin=B. Martin ()", "M. Harris=M. Harris ()", "C. McLean=C. McLean ()", "J. Springer=Jim Springer ()", "R. Groeling=R. Groeling ()", "J. McNamara=J. McNamara ()", "Coach B. Porter=@Bob Porter"]], ["Bottom row", ["M. Rosen=M. Rosen ()", "L. Rotheiser=L. Rothheiser ()", "G. Cavalenes=G. Cavalenes ()", "B. Porter=Bob Porter (1977)", "B. Brunning=B. Brunning ()", "W. Diamond=W. Diamond ()", "B. Porter=Bill Porter (1978)", "R. Cohen=R. Cohen ()"]]], "Sophomore": [["Top row", ["Coach W. Richardson=@Bill Richardson", "C. Pizzolato=C. Pizzolato ()", "L. Atsaves=L. Atsaves ()", "R. Kadota=R. Kadota (1977)", "M. Manes=M. Manes ()", "S. Kaplan=S. Kaplan ()", "R. Johansen=R. Johansen (1977)", "E. Cohen=E. Cohen ()", "F. Kruczinski=F. Kruzinski (1977)", "T. Weld=T. Weld (1977)", "J. Graham=J. Graham ()", "C. Berman=C. Berman (1977)", "M. Chin=M. Chin ()"]], ["Bottom row", ["M. Stern=M. Stern (1977)", "M. Mooradion=M. Mooradian (1977)", "P. Anderson=P. Anderson (1977)", "C. Becker=C. Becker (1977)", "P. Wynn=P. Wynn ()", "P. Mitsui=Pat Mitsui ()", "B. Gokbudak=B. Gokbudak ()", "R. Kahn=R. Kahn ()", "M. Jacobs=Mike Jacobs (1977)", "B. Rosset=B. Rosset (1977)"]]], "Freshman": [["Top row", ["Coach Schusteff=@D. Schusteff", "R. Korb=Rich Korb (1978)", "M. Ehas=M. Ehas (1978)", "G. Dmytrot=G. Dmytrot (1978)", "T. Payne=T. Payne (1978)", "S. Goldstein=Scott Goldstein (1978)", "D. Vishny=D. Vishny (1978)"]], ["Row two", ["M. Calderon=M. Calderon (1978)", "K. Murphy=Kevin Murphy (1978)", "G. Portugal=G. Portugal (1978)", "M. Coward=Mike Coward (1978)", "R. Benjoya=R. Benjoya (1978)", "A. Coletto=A. Coletto (1978)"]], ["Row three", ["D. Ginsberg=D. Ginsberg (1978)", "C. Nudelman=C. Nudelman (1978)", "C. Ginsberg=C. Ginsberg (1978)", "C. Atsaves=Chris Atsaves (1978)", "J. Catune=Joe Catrone (1978)", "J. Lamm=J. Lamm (1978)"]]]},
  '1975-76': {"Varsity": [["Top row", ["Coach Huff=@Coach Huff", "L. Atsavas=L. Atsaves ()", "M. Stern=M. Stern (1977)", "B. Brandwein=B. Brandwein ()", "R. Johansen=R. Johansen (1977)", "D. Casey=D. Casey ()", "E. Cohen=E. Cohen ()", "M. Considine=M. Considine ()", "F. Krucinski=F. Kruzinski (1977)", "C. Berman=C. Berman (1977)", "Coach Porter=@Bob Porter"]], ["Row two", ["D. Sideman=D. Sideman ()", "H. Trevor=H. Trevor ()", "R. Kahn=R. Kahn ()", "B. Rossett=B. Rosset (1977)", "B. Martin=B. Martin ()", "M. Harris=M. Harris ()", "J. DeLeo=J. DeLeo ()", "C. Pizzalato=C. Pizzolato ()", "P. Anderson=P. Anderson (1977)"]], ["Row one", ["Bill Porter=Bill Porter (1978)", "Bob Porter=Bob Porter (1977)", "M. Jacobs=Mike Jacobs (1977)", "B. Gokbudak=B. Gokbudak ()", "C. Becker=C. Becker (1977)", "L. Topol=L. Topol ()", "P. Mitsui=Pat Mitsui ()"]]], "Sophomore": [["Top row", ["K. Ladin=Kevin Ladin ()", "M. Rappin=M. Rappin ()", "R. Benjoya=R. Benjoya (1978)", "L. Roberts=L. Roberts ()", "M. Coward=Mike Coward (1978)", "K. Murphy=Kevin Murphy (1978)", "R. Korb=Rich Korb (1978)"]], ["Bottom row", ["L. Pike=L. Pike ()", "R. Milewski=R. Milewski ()", "J. Catrone=Joe Catrone (1978)", "C. Ginsberg=C. Ginsberg (1978)", "J. Barasch=J. Barasch ()", "C. Atsaves=Chris Atsaves (1978)", "M. Bordenet=Mike Bordenet ()"]]], "Freshman": [["Top row", ["L. Pants=L. Pants (1979)", "M. Pollack=M. Pollack (1979)", "R. Weinraub=R. Weinraub (1979)", "D. Sackoff=D. Sackoff (1979)", "E. Gladden=E. Gladden (1979)", "B. Sienkowski=Bruce Sienkowski ()", "B. Heidkamp=B. Heidkamp (1979)", "J. Olander=J. Olander (1979)", "Coach Schusteff=@D. Schusteff"]], ["Row two", ["K. Ridley=K. Ridley (1979)", "S. Colletta=S. Colletta (1979)", "J. Provost=J. Provost (1979)", "N. Marquardt=N. Marquardt (1979)", "A. Gunnarson=A. Gunnarson (1979)", "M. Schwartz=Murray Schwartz (1979)", "J. Hosfield=J. Hosfield (1979)", "R. Catrone=Robby Catrone (1979)"]], ["Row three", ["J. Travis=Jeff Travis (1979)", "S. Edwards=Steve Edwards (1979)", "E. Chelby=E. Chelby (1979)", "J. Body=J. Body (1979)", "M. Abrams=Mitch Abrams (1979)", "E. Gokbudak=E. Gokbudak (1979)", "L. Stern=Larry Stern (1979)", "S. Binder=Steve Binder (1979)"]], ["Not shown", ["P. Mader=P. Mader (1979)", "K. Tralmer=K. Tralmer (1979)"]]]},
  '1976-77': {"Varsity": [["Top row", ["Coach Porter=@Bob Porter", "K. Murphy=Kevin Murphy (1978)", "L. Roberts=L. Roberts ()", "M. Coward=Mike Coward (1978)", "F. Kruzinski=F. Kruzinski (1977)", "M. Stern=M. Stern (1977)", "G. George=George George ()", "L. Atsaves=L. Atsaves ()", "Coach Yanz=@Richard Yantz"]], ["Row 2", ["R. Korb=Rich Korb (1978)", "C. Becker=C. Becker (1977)", "K. Ladin=Kevin Ladin ()", "M. Rappin=M. Rappin ()", "B. Rossett=B. Rosset (1977)", "J. Catrone=Joe Catrone (1978)", "A. Perl=A. Perl ()", "C. Atsaves=Chris Atsaves (1978)", "M. Jacobs=Mike Jacobs (1977)"]], ["Row 3", ["P. Mitsui=Pat Mitsui ()", "M. Bordenet=Mike Bordenet ()", "Bob Porter=Bob Porter (1977)", "B. Gokbudak=B. Gokbudak ()", "R. Milewski=R. Milewski ()", "Bill Porter=Bill Porter (1978)", "P. Shemroske=Pat Shemroski ()"]]], "Sophomore": [["Top row", ["C. Mueller=C. Mueller ()", "N. Mahan=N. Mahan ()", "B. Sienkowski=Bruce Sienkowski ()", "R. Catrone=Robby Catrone (1979)"]], ["Row 2", ["S. Nitsche=S. Nitsche ()", "M. Abrams=Mitch Abrams (1979)", "S. Fritz=S. Fritz ()"]], ["Bottom row", ["S. Binder=Steve Binder (1979)", "J. Travis=Jeff Travis (1979)", "S. Edwards=Steve Edwards (1979)", "L. Stern=Larry Stern (1979)"]]], "Freshman": [["Top row", ["Coach Schusteff=@D. Schusteff", "C. LaPak=Chris LaPak (1980)", "M. Besterman=Mitch Besterman (1980)", "M. Kasch=M. Kasch (1980)"]], ["Row 2", ["G. Rubiano=Gus Rubiano (1980)", "M. Chao=Mark Chao (1980)", "T. Sprague=Tom Sprague (1980)"]], ["Bottom row", ["R. Peterson=Rob Peterson (1980)", "M. Loukis=M. Loukis (1980)", "G. Rose=Gary Rose (1980)", "S. Rubinstein=Steve Rubenstein (1980)"]], ["Not pictured", ["C. Wheeler=Chris Wheeler (1980)", "B. Abrahams=B. Abrahams (1980)", "B. Sokniewicz=B. Sokniewicz (1980)", "J. Dittrich=J. Dittrich (1980)"]]]},
  '1977-78': {"Varsity": [["Top row", ["Coach Porter=@Bob Porter", "George George=George George ()", "Kevin Murphy=Kevin Murphy (1978)", "Robby Catrone=Robby Catrone (1979)", "Murray Schwartz=Murray Schwartz (1979)", "Bruce Sienkowski=Bruce Sienkowski ()", "Mike Coward=Mike Coward (1978)", "Coach Krieger=@Coach Krieger"]], ["Row 2", ["Mike Jacobs=Mike Jacobs (1977)", "Kevin Laden=Kevin Ladin ()", "Scott Goldstein=Scott Goldstein (1978)", "Chris Atsaves=Chris Atsaves (1978)", "Steve Binder=Steve Binder (1979)", "Joe Catrone=Joe Catrone (1978)"]], ["Bottom row", ["Bill Porter=Bill Porter (1978)", "Mike Bordenet=Mike Bordenet ()", "Jeff Travis=Jeff Travis (1979)", "Larry Stern=Larry Stern (1979)", "Tom Sprague=Tom Sprague (1980)", "Rich Korb=Rich Korb (1978)"]], ["Not pictured", ["Pat Shemroske=Pat Shemroski ()", "Gus Haramaras=Gus Haramaras ()"]]], "Sophomore": [["Standing", ["Rob Peterson=Rob Peterson (1980)", "Eric Keisel=Eric Keisel ()", "Daryl Musick=Daryl Musick ()", "Coach Mitz=@Bill Mitz", "Howard Stolberg=Howard Stolberg ()", "Mark Chai=Mark Chai ()", "Jim Brown=Jim Brown ()"]], ["Kneeling", ["Emmanuel Militois=Emmanuel Militois ()", "Steve Rubenstein=Steve Rubenstein (1980)", "Gary Rose=Gary Rose (1980)", "Pat Shemroske=Pat Shemroski ()", "Mike Buchinio=Mike Buchino ()"]], ["Not pictured", ["Al Moltz=Al Moltz ()", "Cris LaPak=Chris LaPak (1980)", "Mike Schuman=Mike Schuman ()"]]], "Freshman": [["Standing", ["Coach Huff=@Don Huff", "Jay Susaman=Jay Susaman (1981)", "Jeff Brown=Jeff Brown (1981)", "Paul Rooth=Paul Rooth (1981)", "Roger Wendt=Roger Wendt (1981)", "Dave Rubenstein=Dave Rubenstein (1981)"]], ["Kneeling", ["Marty Dean=Marty Dean (1981)", "Carlos Fadwel=Carlos Fadel ()", "Marc Zissman=Mark Zissman (1981)", "Steve Sanders=Steve Sanders (1981)", "Steve King=Steve King (1981)"]]]},
  '1978-79': {"Varsity": [["Row I", ["S. Edwards=Steve Edwards (1979)", "P. Shemroske=Pat Shemroski ()", "C. Wheeler=Chris Wheeler (1980)", "M. Buchino=Mike Buchino ()", "M. Dean=Marty Dean (1981)", "G. Rose=Gary Rose (1980)", "M. Zissman=Mark Zissman (1981)", "C. Fidel=C. Fidel ()", "R. Weissman=R. Weissman ()"]], ["Row II", ["G. Speizman=Gary Speizman ()", "D. Musick=Daryl Musick ()", "S. Binder=Steve Binder (1979)", "G. Harmaras=Gus Haramaras ()", "E. Kiesel=Eric Keisel ()", "M. Chao=Mark Chao (1980)", "M. Abrams=Mitch Abrams (1979)", "L. Stern=Larry Stern (1979)", "S. Bychowski=S. Bychowski ()"]], ["Row III", ["Manager W. Nemanich", "Coach Richardson=@Bill Richardson", "M. Schwartz=Murray Schwartz (1979)", "P. Mader=P. Mader (1979)", "B. Sienkowski=Bruce Sienkowski ()", "R. Wendt=Roger Wendt (1981)", "J. Coursey=Jerry Coursey ()", "D. Rubinstein=Dave Rubenstein (1981)", "J. Travis=Jeff Travis (1979)", "T. Sprague=Tom Sprague (1980)", "P. Rooth=Paul Rooth (1981)", "S. Milewski=Steve Melewske (1981)", "Coach Mitz=@Bill Mitz", "Coach Krieger=@Coach Krieger"]]], "Freshman": [["Top row", ["Coach John Porter", "Pete Bourdeair=Pete Bourdeair (1982)", "Walter Dones=Walter Dones (1982)", "Tim Schlueter=Tim Schlueter (1982)", "Dave Albach=Dave Albach (1982)", "Mike Figurelli=Mike Figurelli (1982)", "Mike McMillan=Mike McMillan (1982)"]], ["Middle row", ["Bob Kron=Bob Kron (1982)", "Angelo Valenti=Angelo Valenti (1982)", "Mike Rosnick=Mike Rosnick (1982)", "Craig Turton=Craig Turton (1982)", "Mark Ehas=Mark Ehas (1982)", "Stu Cohen=Stuart Cohen (1982)", "Johnny Perperas=Johnny Perperas (1982)"]], ["Bottom row", ["Paul Shemroske=Paul Shemroske (1982)", "Rob Bailey=Rob Bailey (1982)", "Kevin Kestler=Kevin Kessler (1982)", "Pete Perrota=Pete Perrota (1982)", "Todd Kasik=Todd Kasik (1982)"]]]},
  '1979-80': {"Varsity": [["Top row", ["Coach Richardson=@Bill Richardson", "Paul Rooth=Paul Rooth (1981)", "Mike Figurelli=Mike Figurelli (1982)", "Dave Rubenstein=Dave Rubenstein (1981)", "Jerry Coursey=Jerry Coursey ()", "Tim Schluter=Tim Schlueter (1982)", "Gus Haramarras=Gus Haramaras ()", "Dino Varnavas=Dino Varnavas ()", "Steve Milewski=Steve Melewske (1981)", "Mike McMillen=Mike McMillan (1982)", "George Milios=George Milios ()", "Craig Turton=Craig Turton (1982)", "Coach Huff=@Coach Huff", "Coach Nelson=@Coach Nelson"]], ["Second row", ["Chris Wheeler=Chris Wheeler (1980)", "Brian Murphy=Brian Murphy ()", "Mike Resnick=Mike Resnick ()", "Jack Havdalah=Jack Havdalah ()", "Gary Speizman=Gary Speizman ()", "Mark Chao=Mark Chao (1980)", "Ayhan Kideys=Ayhan Kideys ()", "Stuart Cohen=Stuart Cohen (1982)", "Earl Goldberg=Earl Goldberg ()"]], ["Third row", ["Bob Kilkenny=Bob Kilkenny ()", "Tod Kasik=Todd Kasik (1982)", "Rob Bailey=Rob Bailey (1982)", "Paul Shemroske=Paul Shemroske (1982)", "Gary Rose=Gary Rose (1980)", "Kevin Kessler=Kevin Kessler (1982)", "Chris Flommer=Chris Flommer ()"]], ["Last row (wrestlettes)", ["Shannon McLean", "Sharon Christensen", "Laura Gaughrin", "Jewel Desmond"]]], "Freshman": [["Standing", ["Coach Porter=@Bob Porter", "Bill Decker=Bill Decker (1983)", "Alex Mozner=Alex Mozner (1983)", "Rae Chao=Rae Chao (1983)", "Carl Ducha=Carl Ducha (1983)", "Shain Koshmen=Shain Koshmen (1983)", "Efrem Silensky=Efrem Silensky (1983)", "Scott Herbold=Scott Herbold (1983)"]], ["Kneeling", ["Mark Cohen=Mark Cohen (1983)", "Mike Stern=Mike Stern (1983)", "Dino Miliotis=Dino Miliotis (1983)", "Armin Babarian=Armin Babarian (1983)", "Steve Robinson=Steve Robinson (1983)", "Alan Citlerman=Alan Citlerman (1983)", "Bill Bravos=Bill Bravos (1983)", "Fred Stokes=Fred Stokes (1983)"]]]},
  '1980-81': {"Varsity": [["Top row", ["M. Haupers=M. Haupers ()", "S. Milewski=Steve Melewske (1981)", "D. Rubenstein=Dave Rubenstein (1981)", "A. Solomon=Al Selemon (1981)", "T. Cristopolis=Tim Christopolos (1982)", "S. McManaman=Steve McManamon (1981)", "A. Zygmun=Art Zygmun (1982)", "A. Herbold=A. Herbold ()", "J. Karnow=Jim Carnow (1983)", "Coach Fred Richardi=@Fred Richardi"]], ["2nd row", ["V. Onsey=V. Onsey ()", "M. Winston=Mark Winston (1983)", "D. Varnavas=Dino Varnavas ()", "S. Potts=Steve Potts (1982)", "J. Ossey=J. Ossey ()", "N. Rowe=Nick Rowe (1981)", "K. Santillan=K. Santillan ()", "R. VanRoyan=Rick Van Roeyen (1982)"]], ["3rd row", ["S. Cristensen (wrestlette)", "J. McCarthy=Tom McCarthy (1983)", "C. Turton=Craig Turton (1982)", "D. Freedman=D. Freedman ()", "K. Hoss=K. Hoss ()", "A. Govis=Alex Govis (1983)", "M. Pechter=Mike Pechtar (1981)", "S. Sylvan=Steve Sylvan (1981)", "C. Mamari=Chris Mamaril (1982)", "C. Spreggins=C. Spreggins ()"]], ["4th row", ["S. McLean (wrestlette)", "R. Bailey=Rob Bailey (1982)", "S. Brooks=Steve Brooks (1983)", "M. Cohen=Mark Cohen (1983)", "F. Meridian=F. Meridian ()", "P. Kahn=Paul Kahan (1981)", "B. LaManna=Bill LaManna (1984)", "J. Wexler=J. Wexler ()", "L. Fullett (wrestlette)"]]], "JV": [["Top row", ["Save Welter=Save Welter ()", "Larry Fogel=Larry Fogel ()", "Jerry Coursey=Jerry Coursey ()", "Dino Varnavas=Dino Varnavas ()", "Dave Gershbein=Dave Gershbein (1984)", "Steve Potts=Steve Potts (1982)"]], ["Bottom row", ["Larry Blume=Larry Blume ()", "Bill Decker=Bill Decker (1983)", "Rob Bailey=Rob Bailey (1982)", "Paul Shemroske=Paul Shemroske (1982)", "Victor Ousey=Victor Ousey ()"]]]},
  '1962-63': {
    'Varsity': [
      ['Last row', ['G. Sulser', 'J. Novotny', 'S. Brown', 'G. Maston=Glenn Masten ()', 'T. Forsberg', 'J. Wu']],
      ['Third row', ['Coach Porter=@Bob Porter', 'S. Pitzer', 'R. Mueller', 'K. Baumhart', 'J. Lerner', 'F. Rolak', 'R. Hendrickson', 'R. White']],
      ['Second row', ['J. Stein', 'W. Kummerow', 'J. Pitzer', 'J. Kahn', 'G. Zimmerman', 'D. Hill', 'R. Lain']],
      ['First row', ['R. Burk=Raymond Burke ()', 'R. Thomas', 'C. Brill', 'W. Rosenquist', 'D. Kuehn', 'D. Alder']],
    ],
    'Frosh-Soph': [
      ['Last row', ['D. Smith', 'J. Perlman', 'C. Kozial=C. Koziol ()', 'R. Swanson', 'J. Trasatti', 'R. Karl', 'B. Greenspan', 'R. Thomas', 'Coach Skuban=@Mike Skuban']],
      ['Third row', ['G. Schneider', 'D. Rubinstien', 'B. Gelfand', 'S. Michael', 'F. Hussar', 'D. Luber=D. Lueber ()', 'B. Sotello', 'Coach Whitlatch=@Rex Whitlatch']],
      ['Second row', ['D. Lucary', 'T. Matzkin', 'G. Drier', 'L. Goldinger', 'G. Portugal', 'J. Rosenbloom', 'J. Stengel=J. Stengl ()']],
      ['First row', ['J. McMurry', 'J. Wernikoff', 'M. Friedman', 'J. Cutrone', 'R. Taylor', 'G. Steinberg']],
    ],
  },
  '1966-67': {
    'Varsity': [
      ['Last row', ['Mr. Henrici=@Ron Henrici', 'J. Gunther=J. Guenther (1968)', 'T. Carey', 'L. Zeman', 'J. Kramer', 'B. Muslin', 'R. Perez=Bob Perz (1969)', 'Mr. Porter=@Bob Porter']],
      ['Second row', ['A. Greenberg', 'J. Kramer', 'S. Rosenbloom', 'E. Greenberg', 'M. Yohanna', 'T. Weiss']],
      ['First row', ['R. Rosen', 'B. Glassburg=Buddy Glassberg ()', 'J. Kahan=J. Kahn ()', 'M. Fisher', 'J. Beutler']],
    ],
    'Sophomore': [
      ['Last row', ['Mr. Fickes=@Dennis Fickes', 'S. Richter', 'D. Ortman=Daryl Ortmann (1969)', 'T. Woods', 'B. Lipman (Manager)']],
      ['Second row', ['P. Garrett', 'M. Seigel=M. Siegel ()', 'J. Saltz', 'G. Gildon=G. Gildin ()', 'J. Conrad']],
      ['First row', ['R. Hoshizaki', 'A. Moir', 'B. Stauffenberg', 'B. Herdrich', 'S. Berger', 'J. Gilson']],
    ],
    'Freshman': [
      ['Last row', ['Mr. Schmidt=@Mel Schmidt', 'P. Singer', 'S. Riftken', 'C. Wilson', 'M. Gold', 'P. Sakas', 'S. Tilitz', 'R. Perelman']],
      ['Third row', ['L. Baker', 'J. Saltz', 'M. Portugal', 'G. Gussis', 'M. Gilbert', 'M. Myrent=Mark Myrant (1970)', 'E. Ross', 'P. Springborn']],
      ['Second row', ['W. Norman', 'J. Fifenberg', 'W. Gruber', 'R. Mader', 'C. Jackson', 'B. Hoffenberg', 'M. Greenberg']],
      ['First row', ['D. Mann', 'D. Mann', 'B. Rosen', 'M. Nelson', 'R. Ashner', 'B. Brody', 'B. Levine']],
    ],
  },
  '1972-73': {
    'Varsity': [
      ["Row three", ["Coach Richard Yantz=@Richard Yantz", "R. Wilson", "T. Springer=T. Springer ()", "R. Capodagli=Ron Capodaglia ()", "A. Jackson", "D. Yohanna", "P. Frazee", "P. Mensinger", "T. Flood", "Coach Robert Porter=@Bob Porter"]],
      ["Row two", ["R. Schneider=R Schneider ()", "B. Blinick", "J. Kaplan", "K. Piontek", "E. Allard", "S. DiBassilio=S. DiBasilio ()", "B. Bereskin", "M. DiBassilio=M. DiBasilio ()"]],
      ["Row one", ["M. Begoun", "R. Dominick", "R. Cohen=R. Cohen ()", "M. Garcia", "M. Schnurr=Mike Schnurr (1974)", "G. Hoshasaki=G. Hoshizaki ()", "D. Bailey"]],
    ],
    'Sophomore': [
      ["Row two", ["Coach Richardson=@Bill Richardson", "C. McLean", "M. Rueb=M. Rueb (1975)", "S. Klopfer", "G. Anderson", "S. Martin", "S. Witt"]],
      ["Row one", ["R. Brunning=R. Brunning ()", "S. DiBassilio=S. DiBasilio ()", "K. Verstrait", "M. Harris", "M. Rosen", "K. Cohen=K. Cohen ()"]],
    ],
    'Freshman': [
      ["Row two", ["Coach Don Huff=@Don Huff", "M. Rueb=M. Rueb (1976)", "I. Stevens", "K. Beider", "S. Hedrick", "D. Weibol", "R. Zeedyk", "M. Casey"]],
      ["Row one", ["S. Dzielsky", "R. Friedman=R. Friedman ()", "M. Prinz", "L. Rothheiser", "G. Torres=G. Torres ()", "D. Puetz", "K. Schlesinger"]],
    ],
  },
  '1971-72': {
    'Varsity': [
      ["Top row", ["J. Wehrmacher", "D. Yohanna", "B. Kopinski", "R. Lain", "R. Lain", "B. Mitz", "F. Sanchez", "W. Nemanich", "Coach Porter=@Bob Porter"]],
      ["First row", ["P. Mensinger", "E. Turton", "B. Blinick", "R. Schneider=R Schneider ()", "P. Clesi", "J. Nowicki", "P. Smith"]],
    ],
    'Sophomore': [
      ["Top row", ["Coach Richardson=@Bill Richardson", "E. Allard", "K. Kobudak=K. Gokbudak ()", "T. Flood", "J. Bowman", "R. Wilson", "M. Dibasilio=M. DiBasilio ()", "J. McDonald", "J. Rostron", "Coach Sesso"]],
      ["First row", ["M. Begoun", "M. Schnurr=Mike Schnurr (1974)", "M. Garcia", "P. Frazee", "R. Schnurr=R. Schnurr ()", "D. Bailey", "G. Hoshizaki", "B. Bereskin"]],
    ],
    'Freshman': [
      ["Top row", ["Coach Huff=@Don Huff", "M. Rosen", "C. McLeon=C. McLean ()", "M. Chapekis", "R. Gold", "J. Springer=Jim Springer ()", "S. Witt", "K. Steffin", "Coach Lain=@Coach Lain"]],
      ["First row", ["P. Johnopolos=P. Johnopolos (1975)", "T. Kramer=T. Kramer ()", "D. Korb", "B. Hoffman", "S. Turton", "S. DeBasilio=S. DiBasilio ()", "C. DeLeonardis"]],
    ],
  },
  '1970-71': {
    'Varsity': [
      ["Top row", ["Coach Porter=@Bob Porter", "S. Perz", "P. Witt", "M. Dayan", "L. Steinlauf", "J. Welch", "B. Mitz", "R. Lain", "R. Lain", "Coach Lain=@Coach Lain"]],
      ["Second row", ["J. Nowicki", "T. Brunning", "T. Hoffberg", "W. Nemanich", "C. Miller", "A. Gelfand", "J. Wilson"]],
      ["Front row", ["R. Schneider=R Schneider ()", "B. Blinick", "J. Wehrmacher", "P. Clesi", "K. Gurrentz=K. Gurentz (1971)", "E. Turton", "P. Weiss", "B. Fisher"]],
    ],
    'Sophomore': [
      ["Top row", ["D. Arwine", "B. Gibbons", "B. Goldberg", "P. Mensinger", "B. Sakas", "B. Pizzalto=B. Pizzolato ()"]],
      ["Second row", ["Coach Schmidt=@Mel Schmidt", "R. Capodagli=Ron Capodaglia ()", "B. Kopinski", "D. Senensky", "G. Kwiecinski", "A. Jackson"]],
      ["Front row", ["B. Bahcall", "B. Kelly", "P. Smith", "D. Yohanna", "S. Kropp", "S. Edmonds"]],
    ],
    'Freshman': [
      ["Top row", ["Coach Curran", "S. Katz", "R. Wilson", "E. Goldberg", "M. Stoklosa", "T. Flood", "M. Joseph"]],
      ["Third row", ["J. Bowman", "E. Allard", "M. DiBasilio", "J. Rostron", "A. Sherbin", "K. Cocking"]],
      ["Second row", ["M. Lesser", "P. Yamauchi", "D. Bailey", "R. Sitrick", "K. Gokbudak", "M. Garlia=M. Garcia ()", "E. Walovitch"]],
      ["Front row", ["P. Frazee", "J. Kaplan", "M. Schnurr=Mike Schnurr (1974)", "B. Bereskin", "J. Lichten", "G. Pavlik", "H. Begoun"]],
    ],
  },
  '1969-70': {
    'Varsity': [
      ['Fourth row', ['Coach Porter=@Bob Porter', 'P. Witt', 'M. Kanter', 'P. Sakas', 'K. Dohm', 'B. Knudsen', 'Coach Laine=@Coach Lain']],
      ['Third row', ['T. Brunning', 'B. Fisher', 'P. Springborn', 'B. Rosen=Barry Rosen (1970)', 'M. Gilbert', 'G. Schneider=Gregg Schneider (1970)']],
      ['Second row', ['J. Fish', 'H. Bartlett', 'T. McClosky', 'S. Saltz', 'S. Perz=Scott Perz (1971)', 'C. Miller=Chriss Miller (1971)', 'Mgr. D. Jaffe (manager)']],
      ['First row', ['A. Gelfand', 'M. Myrent=Mark Myrant (1970)', 'J. Wilson', 'T. Hoffberg', 'F. Coletto']],
    ],
    'Sophomore': [
      ['Fourth row', ['A. Cirrincione', 'R. Dassinger', 'R. Lain', 'R. Lain', 'B. Mitz', 'J. Welch', 'Coach Fickes=@Dennis Fickes']],
      ['Third row', ['D. Schmidt', 'P. Clesi', 'A. Holstein', 'E. Turton', 'J. Astrene', 'R. Ferrard']],
      ['Second row', ['M. Perlow', 'W. Nemanich=Warren Nemanich ()', 'J. Nowicki', 'P. Weiss', 'M. Dayan', 'G. Sisto', 'D. Duebner']],
      ['First row', ['Z. Ponski', 'B. Burger', 'K. Edwardson', 'J. Wehrmacher', 'L. Goldsmith']],
    ],
    'Freshman': [
      ['Fourth row', ['B. Young', 'D. Yohanna', 'F. Sanchez', 'G. Kwiecinski', 'B. Kopinski', 'Coach Schmitt=@Mel Schmidt']],
      ['Third row', ['P. Mensinger', 'A. Jackson', 'J. Flannery', 'R. Capodagli=Ron Capodaglia ()', 'G. Amarantos', 'P. Smith']],
      ['Second row', ['S. Edmonds', 'B. Goldberg', "M. Ocallaghan=M. O'Callaghan ()", 'B. Sakas', 'B. Gibbons', 'B. Blinick']],
      ['First row', ['M. Heeney', 'G. Paulic', 'B. Pizzolato', 'S. Kropp', 'D. Hoffman']],
    ],
  },
  '1967-68': {
    'Varsity': [
      ['Last row', ['B. Perz', 'J. Guenther', 'A. Fritz', 'M. Zizzi', 'M. Bauer', 'D. Ortmann', 'V. Hill', 'L. Zeman', 'J. Conrad', 'T. Carey', 'P. Garrett']],
      ['Third row', ['P. Caracciola=Pat Caracciolo (1969)', 'B. Steuffenberg=Bruce Stauffenberg (1969)', 'T. Woods', 'J. Kramer', 'N. Gordon', 'J. Kahn']],
      ['Second row', ['M. Gilbert', 'J. Beuttler=John Beutler (1968)', 'D. Kessler', 'R. Rosen', 'J. Gelson=Jim Gilson (1969)', 'B. Herdrich']],
      ['First row', ['Coach R. Porter=@Bob Porter', 'Coach J. Vays']],
    ],
    'Sophomore': [
      ['Last row', ['P. Sakas', 'C. Jackson', 'G. Jakubik', 'K. Hoffman', 'Coach D. Fickes=@Dennis Fickes']],
      ['Second row', ['R. Ross', 'M. Myront=Mark Myrant (1970)', 'R. Epstein', 'M. Boree', 'R. Ashner', 'J. Reifenberg']],
      ['First row', ['P. Springborn', 'M. Nelson', 'B. Rosen', 'T. Weidberg', 'T. Hoffberg']],
    ],
    'Freshman': [
      ['Last row', ['D. Jaffe (Manager)', 'C. Miller (Co-Captain)=Chriss Miller (1971)', 'L. Steinlauf', 'S. Nagy', 'P. Witt', 'R. Knudson', 'M. Schmidt (Coach)=@Mel Schmidt']],
      ['Second row', ['B. Rosenbloom', 'D. John', 'S. Perz (Co-Captain)=Scott Perz (1971)', 'D. Conrad', 'H. Barlett', 'R. Soskin']],
      ['First row', ['B. Cohen', 'B. Fisher', 'F. Fortuna', 'A. Gelfand', 'K. Gurentz', 'S. Bell']],
    ],
  },
  '1964-65': {
    'Varsity': [
      ['Last row', ['S. Weiss', 'Mr. D. Fickes (J.V. Coach)=@Dennis Fickes', 'J. Novotny', 'D. Swanson', 'C. Koziol', 'B. Bergles (Manager)', 'R. Porter (Varsity Coach)=@Bob Porter']],
      ['Third row', ['J. Rosenbloom', 'R. Mueller (Captain)=Robert Mueller (1965)', 'E. Greenberg', 'L. Soldinger', 'J. Stengel=J. Stengl ()', 'C. Friedman', 'M. Silvert']],
      ['Second row', ['D. Luber=D. Lueber ()', 'G. Portugal', 'C. Levin', 'R. Greenspan', 'R. Lynch=Bob Lynch ()']],
      ['First row', ['R. Lee', 'B. Gelfand', 'M. Yohanna', 'T. Weiss', 'L. Bell', 'R. Klyman']],
    ],
    'Freshman': [
      ['Third row', ['C. Gold', 'L. Rice', 'L. Zeman', 'J. Kozial=J. Koziol (1968)', 'J. Guenther', 'Mr. Skuban (Coach)=@Mike Skuban']],
      ['Second row', ['T. Cary=Tom Carey (1968)', 'E. Kretschar', 'B. Dalin', 'R. McCrackin', 'J. Golaris', 'M. Fisher']],
      ['First row', ['D. Glatt', 'R. Rosen', 'J. Simon', 'J. Beutler', 'S. Willner', 'C. Carlson']],
    ],
  },
  '1965-66': {
    'Varsity': [
      ['Last row', ['Coach Porter=@Bob Porter', 'M. Bass', 'R. Comyn', 'G. Portugal', 'R. Greenspan', 'D. Luber=D. Lueber ()', 'C. Friedman', 'L. Soldinger', 'Coach Schmidt=@Mel Schmidt']],
      ['Second row', ['T. Weiss', 'S. Rosenbloom', 'R. Klyman', 'J. Stengel=J. Stengl ()', 'J. Jaeg… (cut off on the page)', 'M. Silvert', 'L. Bell', 'A. Greenberg (Manager)']],
      ['First row', ['B. Glossberg=Buddy Glassberg ()', 'J. Buetler=John Beutler (1968)', 'B. Gelfand', 'M. Yohanna', 'J. Kahn', 'P. Caracciolo=Pat Caracciolo (1969)']],
      ['Not pictured', ['R. Lynch=Bob Lynch ()']],
    ],
    'Frosh-Soph': [
      ['Last row', ['D. Goldfus', 'M. Mangurtan', 'J. Feldman', 'R. Lirtzman', 'J. Beutler', 'R. Baim', 'M. Gorsky', 'A. Moir']],
      ['Third row', ['V. Hill', 'R. Perz=Bob Perz (1969)', 'P. Garrett=Pat Garrett (1969)', 'J. Conrad', 'J. Koziol', 'L. Zeman', 'R. Brown', 'M. Siegel', 'H. Brown']],
      ['Second row', ['Coach Fickes=@Dennis Fickes', 'M. Goch', 'R. Hoshizaki', 'T. Woods', 'J. Potkin', 'R. Rosen', 'R. Przybylski', 'R. Weiss', 'M. Morris', 'J. Cooper', 'G. Gildin', 'Coach Henrici=@Ron Henrici']],
      ['First row', ['R. Randall', 'K. Meikle', 'J. Kramer', 'H. Anderson', 'T. Carey', 'M. Fisher', 'H. Sosin', 'M. Zizzi', 'D. Zehner', 'S. Richter']],
    ],
  },
  '1961-62': {
    'Varsity': [
      ['First row', ['J. Kahn', 'W. Kummerow', 'M. Cahan', 'G. Lindeman=Gary Lindemann ()', 'S. Sweinsberg', 'R. Lain', 'J. Blitztein', 'H. Simon']],
      ['Second row', ['Mr. Charles Anderson=@Charles Anderson', 'C. Chang=Charlie Chang ()', 'D. Baumhart=D. Baumhart ()', 'J. Davidow', 'D. Lipman=Doug Lipman (1964)', 'S. Shipka', 'R. Henrikson', 'B. Feigenbaum', 'J. Yardly=Jim Yardley ()', 'Mr. Robert Porter=@Bob Porter']],
      ['Third row', ['R. Thigpen', 'B. Grossman', 'R. Herkert', 'J. Cutrone', 'G. Maston=Glenn Masten ()', 'D. Herkert', 'T. Forsberg=Ted Forsberg (1964)', 'L. Mink', 'J. Pitzer=Joe Pitzer ()']],
    ],
    'Frosh-Soph': [
      ['First row', ['J. Lerner=J. Lerner ()', 'D. Adlee', 'T. Matzkin', 'D. Kuehn=Don Kuehn (1964)', 'J. Lees', 'J. Simmons']],
      ['Second row', ['B. Sotello', 'Y. Simole', 'R. Thomas=R. Thomas ()', 'R. Bader', 'T. Lewis', 'B. Elden', 'P. Russell', 'Mr. Rex Whitlatch=@Rex Whitlatch']],
      ['Third row', ['G. Zimmerman=G. Zimmerman ()', 'J. Wm.', 'R. Karl', 'L. Weiss', 'M. Owens', 'W. Novotny', 'B. Rosenquist']],
    ],
  },
  '1963-64': {
    'Varsity': [
      ['Last row', ['R. Thomas', 'P. Chaitkin', 'J. Phelan', 'D. Swanson', 'G. Masten', 'T. Forsberg', 'W. Kummerow', 'S. Soloman', 'D. Kuehn']],
      ['Third row', ['Coach Porter=@Bob Porter', 'D. Saultzman', 'R. Burke', 'J. Wu', 'W. Rosenquist', 'J. Novotny', 'D. Hill (Manager)', 'Coach Anderson=@Charles Anderson']],
      ['Second row', ['G. Zimmerman', 'D. Lipman', 'G. Portugal', 'C. Friedman', 'J. Rosenbloom', 'R. Lain', 'R. Zimmerman (Manager)']],
      ['First row', ['B. Gelfand', 'S. Lee', 'R. Mueller', 'J. Lerner', 'D. Lueber', 'R. Lee', 'G. Schneider']],
    ],
    'Frosh-Soph': [
      ['Last row', ['R. Raubolt', 'W. Moe', 'J. Trasatti', 'C. Talan', 'P. Johnopolos', 'S. Danzinger', 'J. Perlman', 'R. Thomas', 'S. Wishoff']],
      ['Third row', ['Coach Whitlatch=@Rex Whitlatch', 'D. Drier', 'S. Liss', 'C. Levin', 'D. McAvoy', 'R. Greenspan', 'L. Soldinger', 'Coach Skuban=@Mike Skuban']],
      ['Second row', ['E. Greenberg', 'B. Varvaris', 'R. Rosenquist', 'J. Stengl', 'R. Spencer', 'G. Goldberg', 'M. Schmidt', 'S. Rosenbloom']],
      ['First row', ['S. Ginsburgh', 'R. Sonnenblum', 'M. Fung', 'T. Weiss', 'M. Yohanna=Mark Yohanna (1967)']],
    ],
  },
};
const capLink = (s, raw) => {
  const [txt, key] = raw.split('=');
  if (key?.[0] === '@') return DB.coaches.has(key.slice(1)) ? `<a href="#/c/${enc(key.slice(1))}">${esc(txt)}</a>` : esc(txt);
  let w = key ? DB.wrestlers.get(key) : null;
  if (!w && !/^(mr\.|coach)|manager/i.test(txt)) {
    const m = txt.match(/^([A-Z])\.\s+(.+)$/);
    if (m) {
      const pool = [...new Set(s.stats.map(r => r.w).concat(s.events.flatMap(e => e.matches.map(x => x.w))))].filter(Boolean);
      const hits = pool.filter(x => { const n = x.name.split(/\s+/); return n[n.length - 1].toLowerCase() === m[2].toLowerCase() && n[0][0] === m[1]; });
      if (hits.length === 1) w = hits[0];
    }
  }
  return w ? wLink(w).replace(/>[^<]*<\/a>$/, `>${esc(txt)}</a>`) : esc(txt);
};
const capHtml = (s, label) => { const rows = TEAM_CAPTIONS[s.id]?.[label]; return rows ? rows.map(([r, ns]) => `<div><b>${esc(r)}:</b> ${ns.map(n => capLink(s, n)).join(', ')}</div>`).join('') : ''; };
// team photos whose caption names this coach ("…=@Coach Name"), newest first
const seasonPhotoList = s => (s?.photo || '').split(/\s*[;\n]\s*/).filter(Boolean).map((x, j) => { const m = x.match(/^([^:]{1,30}):\s*(?!\/\/)(.+)$/); return m && !/^https?$/i.test(m[1]) ? { label: m[1].trim(), url: m[2].trim() } : { label: j ? 'Photo ' + (j + 1) : 'Varsity', url: x.trim() }; });
const coachTeamPhotos = name => Object.entries(TEAM_CAPTIONS).flatMap(([id, labels]) => Object.entries(labels)
  .filter(([, rows]) => rows.some(([, ns]) => ns.some(n => n.endsWith('=@' + name))))
  .map(([label]) => { const s = DB.seasons.get(id), p = seasonPhotoList(s).find(x => x.label === label); return p ? { id, label, url: p.url, src: SEASON_PHOTOS[id]?.team } : null; })).filter(Boolean).sort((a, b) => b.id.localeCompare(a.id));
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
  const statRows = s.stats.map(r => { if (!blankStat(r)) return r; const t = boutTally(r.w, s); return t.n ? { ...r, weight: r.weight || boutWt(r.w), won: t.won, lost: t.lost, tied: t.tied || null, falls: t.falls, est: true } : r; });
  const listed = new Set(s.stats.map(r => r.w));
  for (const w of new Set(s.events.filter(e => e.level === 'Varsity').flatMap(e => e.matches.map(m => m.w)).filter(w => w && !listed.has(w)))) {
    const t = boutTally(w, s); if (t.n) statRows.push({ w, season: s, weight: boutWt(w), won: t.won, lost: t.lost, tied: t.tied || null, falls: t.falls, est: true });
  }
  // Season_Stats rows whose Level is freshman/sophomore get their own table under the varsity list
  const isLow = r => /fresh|frosh|soph/i.test(r.level || '');
  const lowRows = statRows.filter(isLow); for (let i = statRows.length - 1; i >= 0; i--) if (isLow(statRows[i])) statRows.splice(i, 1);
  // lower-level dual records from the results on file (varsity's official record is the big tile)
  const lvRec = l => { if (l === 'Varsity') return ''; const d = s.events.filter(e => e.level === l && e.type === 'Dual'), c = o => d.filter(e => e.result === o).length; return c('W') + c('L') + c('T') ? `${c('W')}-${c('L')}${c('T') ? '-' + c('T') : ''}` : ''; };
  const photos = (s.photo || '').split(/\s*[;\n]\s*/).filter(Boolean).map((x, j) => { const m = x.match(/^([^:]{1,30}):\s*(?!\/\/)(.+)$/); return m && !/^https?$/i.test(m[1]) ? { label: m[1].trim(), url: m[2].trim() } : { label: j ? 'Photo ' + (j + 1) : 'Varsity', url: x.trim() }; });
  $app.innerHTML = `${crumbs('<a href="#/seasons">Seasons</a>', esc(s.id))}
  <h1>${esc(s.id)} Season</h1>
  <div class="muted">${[s.team ? esc(s.team) : '', s.coach ? 'Head coach ' + cLink(s.coach) : '',
    s.staff?.length ? s.staff.map(x => `${esc(x.level || 'Assistant')} ${cLink(x.coach.name)}`).join(' · ')
      : s.assistants ? 'Assistants: ' + s.assistants.split(/,/).map(cLink).join(', ') : ''].filter(Boolean).join(' · ')}</div>
  ${titles.length ? `<div class="titles">${titles.join('')}</div>` : ''}
  ${photos.length ? `<div class="tphotos">${photos.length > 1 ? `<div class="chips" id="ph">${photos.map((p, j) => `<button class="chip ${j ? '' : 'on'}" data-p="${j}">${esc(p.label)}</button>`).join('')}</div>` : ''}<img id="phimg" data-lb src="${esc(photos[0].url)}" alt="${esc(s.id)} ${esc(photos[0].label)} team photo"><div id="phcap" class="phcap small">${capHtml(s, photos[0].label)}</div>${SEASON_PHOTOS[s.id]?.team ? `<div class="muted small" style="margin-top:4px">Team photo courtesy of the ${esc(SEASON_PHOTOS[s.id].team)} · tap to enlarge</div>` : ''}</div>` : ''}
  <div class="tiles" style="margin-top:14px">
    <div class="tile"><b>${esc(s.dual || (() => { const d = s.events.filter(e => e.type === 'Dual' && e.level === 'Varsity'); const c = o => d.filter(e => e.result === o).length; return c('W') + c('L') + c('T') ? record(c('W'), c('L'), c('T')) : '—'; })())}</b><span>dual record</span></div>
    <div class="tile"><b>${esc(s.conf || (s.confPlace ? `${ordinal(s.confPlace)} of ${s.standings.length}` : s.confRec ? record(s.confRec.w, s.confRec.l, s.confRec.t) : '—'))}</b><span>${s.confPlace || s.conf ? 'conference finish' : s.confRec ? 'conference record' : 'conference finish'}${s.confName ? ' · ' + esc(confShort(s.confName)) : ''}${s.confPlace && s.confRec ? ' · ' + record(s.confRec.w, s.confRec.l, s.confRec.t) : ''}</span></div>
    <div class="tile"><b>${s.events.length}</b><span>events</span></div>
    <div class="tile"><b>${s.events.reduce((n, e) => n + eBouts(e).length, 0)}</b><span>bouts recorded</span></div>
  </div>
  ${s.recap ? `<div class="card" style="margin-top:12px">${esc(s.recap)}${RECAP_SOURCES[s.id] ? `<div class="muted small" style="margin-top:6px">Summary based on the ${esc(RECAP_SOURCES[s.id])}; quoted words are the yearbook's.</div>` : ''}</div>` : ''}
  ${honors.size ? `<h2>Honors</h2><div class="grid cols-2">${[...honors].map(([t, ws]) => `<div class="card"><h3><a href="${awardHref(t)}" style="color:inherit" title="${esc(awardInfo(t)?.short || '')}">${honorIcon(t)} ${esc(t)}</a></h3>${ws.map(x => wLink(x) + (x.xN ? ` <span class="muted small">×${x.xN}</span>` : '') + (schoolYr(x, s) ? ` <span class="muted small">${schoolYr(x, s)}</span>` : '')).join(', ')}</div>`).join('')}</div>` : ''}
  ${seasonGallery(s.id)}
  ${s.standings?.length > 1 ? `<h2>Conference · ${esc(s.confName || '')}</h2>${s.standings.some(x => x.w != null) ? `<div class="list">${s.standings.map(x => {
      const nwRow = x.school === 'Niles West', rec = nwRow && s.confRec ? s.confRec : x;
      const name = DB.opps.has(x.school) ? `<a href="#/o/${enc(x.school)}">${esc(x.school)}</a>` : esc(x.school);
      return `<div class="row"${nwRow ? ' style="background:var(--gold-soft)"' : ''}><div class="main"><div class="title">${nwRow ? '<b>Niles West</b>' : name}</div><div class="sub">${esc(x.city || '')}</div></div><b>${rec.w != null ? record(rec.w, rec.l, rec.t || 0) : '<span class="muted">—</span>'}</b></div>`; }).join('')}</div>`
    : `<p class="muted">Members: ${s.standings.map(x => x.school === 'Niles West' ? '<b>Niles West</b>' : DB.opps.has(x.school) ? `<a href="#/o/${enc(x.school)}">${esc(x.school)}</a>` : esc(x.school)).join(', ')}${s.confRec ? ` · Niles West ${record(s.confRec.w, s.confRec.l, s.confRec.t)} in conference duals` : ''}</p>`}` : ''}
  <h2>Schedule &amp; results</h2>
  ${levels.length > 1 ? `<div class="chips" id="lv">${levels.map((l, j) => `<button class="chip ${j ? '' : 'on'}" data-l="${esc(l)}">${esc(l)}${lvRec(l) ? `<span class="chip-rec">${lvRec(l)}</span>` : ''}</button>`).join('')}</div>` : ''}
  <div class="list" id="ev"></div>
  ${statRows.length || lowRows.length ? `<h2>Individual stats</h2>${statRows.length && lowRows.length ? `<div class="chips" id="sslv"><button class="chip on" data-s="v">Varsity / JV<span class="chip-rec">${statRows.length}</span></button><button class="chip" data-s="f">Frosh-Soph<span class="chip-rec">${lowRows.length}</span></button></div>` : ''}` : ''}
  ${statRows.length ? `<div id="ssv">${table('ss', [], [], 'won')}${statRows.some(r => r.est) ? '<p class="muted small" style="margin-top:6px">* Counted from the bouts on file only (newspaper and other sources), so likely incomplete. Not an official season record.</p>' : ''}</div>` : ''}
  ${lowRows.length ? `<div id="ssf"${statRows.length ? ' hidden' : ''}>${table('ss2', [], [], 'name', 'asc')}</div>` : ''}
  <div class="pager">${prev ? `<a class="btn ghost" href="#/s/${enc(prev.id)}">‹ ${esc(prev.id)}</a>` : '<span></span>'}${next ? `<a class="btn ghost" href="#/s/${enc(next.id)}">${esc(next.id)} ›</a>` : ''}</div>`;
  const drawEv = lvl => { const ev = s.events.filter(e => !lvl || e.level === lvl); document.getElementById('ev').innerHTML = ev.map(eventRow).join('') || '<div class="empty">No events recorded.</div>'; };
  drawEv(levels.length > 1 ? levels[0] : null);
  const ph = document.getElementById('ph');
  if (ph) ph.onclick = e => { const j = e.target.dataset.p; if (j == null) return; ph.querySelectorAll('.chip').forEach(c => c.classList.toggle('on', c === e.target)); const img = document.getElementById('phimg'); img.src = photos[j].url; img.alt = `${s.id} ${photos[j].label} team photo`; document.getElementById('phcap').innerHTML = capHtml(s, photos[j].label); };
  const lv = document.getElementById('lv');
  if (lv) lv.onclick = e => { const b = e.target.closest('[data-l]'); if (!b) return; lv.querySelectorAll('.chip').forEach(c => c.classList.toggle('on', c === b)); drawEv(b.dataset.l); };
  const ssCols = [
    { k: 'name', h: 'Wrestler', v: r => r.w.name, html: r => wLink(r.w), cls: 'lead' },
    { k: 'yr', h: 'Yr', v: r => YEARS.indexOf(schoolYr(r.w, s)), html: r => schoolYr(r.w, s) || '—' },
    { k: 'wt', h: 'Wt', v: r => num(r.weight), html: r => esc(r.weight), num: 1 },
    { k: 'won', h: 'Record', v: r => r.won, html: r => record(r.won, r.lost, r.tied) + (r.est ? '<span class="est" title="from bouts on file only — likely incomplete">*</span>' : ''), num: 1 },
    { k: 'falls', h: 'Falls', v: r => r.falls, html: r => r.falls == null ? '' : r.falls + (r.est ? '<span class="est" title="from bouts on file only — likely incomplete">*</span>' : ''), num: 1 },
    { k: 'td', h: 'TD', v: r => r.td, num: 1 },
    { k: 'tp', h: 'Team Pts', v: r => r.tp, num: 1 },
    { k: 'pts', h: 'Total', v: r => r.pts, num: 1, cls: 'hide-m' },
  ];
  if (statRows.length) fillTable('ss', ssCols, statRows);
  const sslv = document.getElementById('sslv');
  if (sslv) sslv.onclick = e => { const b = e.target.closest('[data-s]'); if (!b) return; sslv.querySelectorAll('.chip').forEach(c => c.classList.toggle('on', c === b)); document.getElementById('ssv').hidden = b.dataset.s !== 'v'; document.getElementById('ssf').hidden = b.dataset.s !== 'f'; };
  if (lowRows.length) fillTable('ss2', [...ssCols.slice(0, 3), { k: 'lvl', h: 'Level', v: r => r.level, html: r => esc(r.level) }, ...ssCols.slice(3, 5)], lowRows);
}

function pageEvent(id) {
  const e = DB.events.get(id); if (!e) return notFound();
  const d = e.date, bouts = eBouts(e), clips = e.matches.filter(m => !isBout(m));
  // girls brackets held inside the boys tournament (same name, same day): one combined team standings
  const boysTwin = isGirls(e.gender) && e.type === 'Tournament' ? BOY_EVENTS.find(b => b.date === e.id.slice(0, 10) && b.name === e.name) : null;
  $app.innerHTML = `${crumbs('<a href="#/seasons">Seasons</a>', sLink(e.season), esc(eTitle(e)))}
  <h1>${esc(eTitle(e))}</h1>
  <div class="muted">${[fmtDate(d), e.type === 'Dual' && e.name ? e.name : '', e.level, e.gender, e.host ? 'at ' + e.host : '', e.conf ? 'Conference' : ''].filter(Boolean).map(esc).join(' · ')}</div>
  <div style="margin:14px 0;display:flex;gap:10px;align-items:center;flex-wrap:wrap">${eResult(e)} ${e.video ? watchBtn(e.video, 'Watch full meet') : ''}
    ${ihsaPdf(e) ? `<a class="chip" href="${ihsaPdf(e)}" target="_blank" rel="noopener">📄 IHSA state bracket (PDF) ↗</a>` : ''}
    ${e.tourn && DB.tourns.get(e.tourn)?.years.size > 1 ? `<a class="chip" href="#/t/${enc(e.tourn)}">Every year of ${esc(e.tourn)} →</a>` : ''}
    ${e.type === 'Dual' && DB.opps.has(e.opp) ? `<a class="chip" href="#/o/${enc(e.opp)}">All-time vs. ${esc(oppName(e.opp))} · ${record(DB.opps.get(e.opp).won, DB.opps.get(e.opp).lost, DB.opps.get(e.opp).tied)}</a>` : ''}</div>
  ${boysTwin ? `<p class="small" style="margin:0 0 6px">Girls wrestled their own brackets at the same tournament as the boys; the team standings were kept as one combined boys-and-girls list. <a href="#/e/${enc(boysTwin.id)}" data-side="Boys">See the boys results →</a></p>` : ''}
  ${e.placings?.length ? `<h2>Niles West placers <span class="muted small">· ${e.placings.length}</span></h2><div class="list">${e.placings.map(p => `<a class="row" href="#/w/${enc(p.w.key)}"><div class="main"><div class="title">${esc(p.w.name)}${p.weight ? ` <span class="muted small">${esc(wtTxt(p.weight))}</span>` : ''}</div></div><b>${placeTxt(p.place)}</b></a>`).join('')}</div>` : ''}
  ${e.teamScores?.length ? `<h2>Team standings <span class="muted small">· ${e.teamScores.length} teams${boysTwin ? ' · boys &amp; girls combined' : ''}</span></h2><div class="list">${e.teamScores.map(x => {
      const nwRow = /Niles\s*West/i.test(x.school);
      return `<div class="row"${nwRow ? ' style="background:var(--gold-soft)"' : ''}><div class="main"><div class="title">${x.place ? `<span class="muted">${esc(ordinal(x.place))}</span> ` : ''}${nwRow ? '<b>' + esc(x.school) + '</b>' : esc(x.school)}</div></div><b>${esc(x.pts)}</b></div>`; }).join('')}</div>` : ''}
  <h2>Bouts${bouts.length ? ` <span class="muted small">· ${bouts.length}</span>` : ''}</h2>
  ${bouts.length ? `<div class="list">${bouts.map(m => matchRow(m, { showWrestler: true, noLevel: true }).replace(/<div class="when">.*?<\/div>/, '')).join('')}</div>` : '<div class="card empty">No individual bouts recorded for this event.</div>'}
  ${clips.length ? `<h2>Video clips <span class="muted small">· ${clips.length} · awards, intros &amp; more</span></h2><div class="list">${clips.map(m => matchRow(m, { showWrestler: true, noLevel: true }).replace(/<div class="when">.*?<\/div>/, '')).join('')}</div>` : ''}`;
}

/* Record Book leaderboards, shared with wrestler pages ("In the record book") so the ranks always match */
const RB_BOARDS = [
  { k: 'won', h: 'Wins' }, { k: 'falls', h: 'Falls (pins)' }, { k: 'td', h: 'Takedowns' },
  { k: 'tp', h: 'Team points' }, { k: 'pts', h: 'Total points' }, { k: 'nf', h: 'Near-fall points', f: s => s.nf2 * 2 + s.nf3 * 3 },
  { k: 'esc', h: 'Escapes' }, { k: 'rev', h: 'Reversals' },
];
let RB = null;
// a Season_Stats row with no won / lost / tied filled in (wrestler listed, record unknown)
const blankStat = s => s.won == null && s.lost == null && s.tied == null;
// one wrestler's varsity record in a season, counted from the bouts on file (partial)
function boutTally(w, s) {
  const r = { won: 0, lost: 0, tied: 0, falls: 0, n: 0 };
  for (const m of w.matches) {
    if (m.event?.season !== s || !isBout(m) || m.prevDec || m.event.level !== 'Varsity' || !/^[WLT]$/.test(m.outcome || '')) continue;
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
    if (!m.w || !s || !isBout(m) || m.prevDec || m.event.level !== 'Varsity' || !/^[WL]$/.test(m.outcome || '')) continue;
    const k = m.w.name + '|' + s.id; if (have.has(k)) continue;
    let r = est.get(k); if (!r) est.set(k, r = { w: m.w, season: s, won: 0, lost: 0, falls: 0, est: true });
    if (m.outcome === 'W') { r.won++; if (m.rtype === 'Fall') r.falls++; } else r.lost++;
  }
  allStats = allStats.filter(s => !(blankStat(s) && est.has(s.w.name + '|' + s.season?.id)));
  allStats.push(...est.values());
  const byW = new Map(); for (const s of allStats) { if (!byW.has(s.w)) byW.set(s.w, []); byW.get(s.w).push(s); }
  const career = [...byW].map(([w, ss]) => {
    const sum = k => sumN(ss, k);
    return { w, won: sum('won'), lost: ss.some(s => s.lost == null) ? null : sum('lost'), falls: sum('falls'), td: sum('td'), tp: sum('tp'), pts: sum('pts'), esc: sum('esc'), rev: sum('rev'), nf2: sum('nf2'), nf3: sum('nf3'), seasons: ss.length, est: ss.some(s => s.est) };
  });
  const sorted = (rows, b) => rows.map(r => ({ r, v: b.f ? b.f(r) : r[b.k] })).filter(x => x.v > 0).sort((a, b) => b.v - a.v);
  const pctSorted = rows => rows.filter(r => r.won != null && r.lost != null && r.won + r.lost >= 15).map(r => ({ r, v: r.won / (r.won + r.lost) })).sort((a, b) => b.v - a.v);
  return RB = { career, allStats, sorted, pctSorted };
}
// every board where this wrestler (a season of theirs, or their career) is in the top `max`
/* Fastest pins: every win by fall with a pin time (IndividualMatches Time) plus the Quick_Pins tab.
 * Levels fold into Varsity / JV (JV + sophomore) / Freshman. */
const pinSecs = t => { const m = /^(\d{1,2}):(\d\d)$/.exec(String(t || '').trim()); return m ? +m[1] * 60 + +m[2] : null; };
// Niles West vs. Niles West bouts (e.g. two NW entries in one bracket) don't count: too easy to set up (John, 2026-12-08)
const nwVsNw = school => /^niles west\b/i.test(String(school || '').trim());
const pinLvl = l => /fresh|frosh/i.test(l || '') ? 'Freshman' : /jv|soph/i.test(l || '') ? 'JV' : 'Varsity';
const PIN_LV = [['Varsity', 'Varsity', 'Varsity'], ['JV', 'JV/Soph', 'JV / Soph'], ['Freshman', 'Frosh', 'Freshman'], ['all', 'All', 'All levels']];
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
    for (const [h, list, fmt] of lists) list.forEach((x, i) => { if (i < max && x.r.w === w) out.push({ t, h, rank: i + 1, v: fmt(x.v), season: t === 'season' ? x.r.season : null, est: x.r.est }); });
  }
  // fastest pins: the wrestler's best spot on each level's list (Varsity, JV/Soph, Freshman)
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
      const lvTag = x => lv === 'all' && x.lvl !== 'Varsity' ? ` <span class="lvl">${x.lvl === 'Freshman' ? 'Frosh' : /^soph/i.test(x.lraw || '') ? 'Soph' : 'JV'}</span>` : '';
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
        `<p class="muted small" style="margin-top:14px">${fastPins().length} pins with a recorded time, from three sources: wins by fall with a pin time in the bout records on file; the old Niles West wrestling website's quickest-pins lists for 1995-96 and 1996-97; and a 1983 paper pin record sheet (1980-81 to 1982-83, saved on that website's all-time page). Many pins, especially older ones, have no time recorded, so this list is far from complete. Weight classes changed over the years, so the weight list groups by the number on file. Bouts between two Niles West wrestlers aren't counted. Know a faster one? ${mailLink('Send it in', 'Fastest pin')}.</p>`;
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
        `<li><span class="who">${wLink(a.w)}${a.n > 1 ? ` <span class="muted small">×${a.n}</span>` : ''}${isState(t) && a.notes ? ` <span class="muted small">${esc(a.notes)}</span>` : ''}</span><span class="muted small">${sLink(a.season)}</span></li>`).join('')}</ol></div>`).join('')}</div>`;
    } else {
      const rows = tab === 'season' ? allStats : career;
      const label = x => tab === 'season' ? `${wLink(x.r.w)} <span class="muted small">${esc(x.r.season?.id || '')}</span>` : `${wLink(x.r.w)} <span class="muted small">${x.r.w.cls ? '’' + String(x.r.w.cls).slice(-2) + ' · ' : ''}${x.r.seasons} yr${x.r.seasons > 1 ? 's' : ''}</span>`;
      const card = (title, list, fmt = v => v, key = title) => `<div class="card board" data-h="${esc(key)}"><h3><span>${title}</span><span class="bd-tab">${tab === 'season' ? 'Single season' : 'Career'}</span></h3><ol>${list.map((x, i) => `<li><span class="rk">${i + 1}</span><span class="who">${label(x)}</span><span class="val">${fmt(x.v)}${x.r.est ? '<span class="est" title="from bouts on file only — likely incomplete">*</span>' : ''}</span></li>`).join('')}</ol></div>`;
      // boards with nothing to show are left out (e.g. takedowns on the girls side, where only bracket bouts exist)
      const cards = [...boards.map(b => [b.h, top(rows, b)]), ['Win % <span class="muted small">min 15 matches</span>', pct(rows), v => (v * 100).toFixed(1) + '%', 'Win %']].filter(([, l]) => l.length);
      const real = allStats.filter(s => !s.est), nEst = allStats.length - real.length;
      body = `${cards.length ? `<div class="grid cols-2 cols-3">${cards.map(([h, l, f, k]) => card(h, l, f, k)).join('')}</div>` : '<div class="card empty">No records yet.</div>'}
        <p class="muted small" style="margin-top:14px">${real.length ? `Based on ${real.length} season-stat lines from ${new Set(real.map(s => s.season?.id)).size} seasons` : 'No season stat sheets yet'}${nEst ? `${real.length ? ', plus' : ' — using'} ${nEst} season${nEst > 1 ? 's' : ''} counted from bouts on file (* — likely incomplete; wins, losses and falls only)` : ''}.</p>`;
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
  ${c.wrestler ? `<p class="small" style="margin:6px 0 0">Also wrestled for Niles West: <a href="#/w/${enc(c.wrestler.key)}">${esc(c.wrestler.name)}${c.wrestler.cls ? ', Class of ' + esc(c.wrestler.cls) : ''} →</a></p>` : ''}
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
    <p class="muted">Niles West's all-time <b>varsity dual meet</b> record against every opponent. Tap a school to see every meeting.</p>
    <div class="tiles"><div class="tile"><b>${record(W, L, T)}</b><span>all-time duals</span></div><div class="tile"><b>${pct3((W) / (W + L + T))}</b><span>win %</span></div><div class="tile"><b>${rows.length}</b><span>opponents</span></div></div>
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
  const evs = [...o.events].reverse();
  const nb = 40;
  const OLV = ['Varsity', 'JV', 'Sophomore', 'Frosh-Soph', 'Freshman'], orank = l => { const i = OLV.indexOf(l); return i < 0 ? 99 : i; };
  const olevels = [...new Set(evs.map(e => e.level || 'Varsity'))].sort((a, b) => orank(a) - orank(b));
  const olRec = l => { const d = evs.filter(e => (e.level || 'Varsity') === l), c = r => d.filter(e => e.result === r).length; return c('W') + c('L') + c('T') ? `${c('W')}-${c('L')}${c('T') ? '-' + c('T') : ''}` : ''; };
  $app.innerHTML = `${crumbs('<a href="#/opp">Head-to-head</a>', esc(oppName(o.name)))}
  <h1>Niles West vs. ${esc(oppName(o.name))}</h1>
  <div class="tiles">
    <div class="tile"><b>${o.meets ? record(o.won, o.lost, o.tied) : '—'}</b><span>varsity duals</span></div>
    <div class="tile"><b>${pct3(o.pct)}</b><span>win %</span></div>
    <div class="tile"><b>${esc(o.streak || '—')}</b><span>current streak</span></div>
    <div class="tile"><b>${esc(o.first)}</b><span>first meeting</span></div>
  </div>
  <h2>Every dual <span class="muted small" id="oevn">· ${evs.length}</span></h2>
  ${olevels.length > 1 ? `<div class="chips" id="olv">${olevels.map((l, i) => `<button class="chip${i ? '' : ' on'}" data-l="${esc(l)}">${esc(l)}${olRec(l) ? `<span class="chip-rec">${olRec(l)}</span>` : ''}</button>`).join('')}</div>` : ''}
  <div class="list" id="oev"></div>
  ${o.bouts.length ? `<h2>Bouts vs. ${esc(oppName(o.name))} <span class="muted small">· ${o.bouts.length}</span></h2>
    <p class="muted small">Includes tournaments, not just duals.</p>
    <div class="list">${o.bouts.slice(0, nb).map(m => matchRow(m, { showWrestler: true, year: true })).join('')}</div>
    ${o.bouts.length > nb ? `<details><summary class="btn" style="margin-top:10px">Show all ${o.bouts.length}</summary><div class="list">${o.bouts.slice(nb).map(m => matchRow(m, { showWrestler: true, year: true })).join('')}</div></details>` : ''}` : ''}`;
  const drawO = l => { const ev = evs.filter(e => !l || (e.level || 'Varsity') === l); document.getElementById('oev').innerHTML = ev.map(eventRow).join('') || '<div class="empty">No duals recorded.</div>'; document.getElementById('oevn').textContent = '· ' + ev.length; };
  drawO(olevels.length > 1 ? olevels[0] : null);
  const olv = document.getElementById('olv');
  if (olv) olv.onclick = e => { const b = e.target.closest('[data-l]'); if (!b) return; olv.querySelectorAll('.chip').forEach(c => c.classList.toggle('on', c === b)); drawO(b.dataset.l); };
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
    <p class="muted">Every tournament Niles West wrestled in, with the team's finish each year. Tap one to see every year.</p>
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
const isExtra = m => m.mtype && m.mtype !== 'Match' && m.video?.url;
function pageClips(params) {
  const all = DB.matches.filter(isExtra);
  const kinds = [...new Set(all.map(m => m.mtype))].sort();
  const k = params.get('k') || 'All';
  const list = all.filter(m => k === 'All' || m.mtype === k).sort((a, b) => (b.event?.date || 0) - (a.event?.date || 0) || b.id - a.id);
  const bySeason = new Map();
  for (const m of list) { const s = m.event?.season?.id || 'Unknown season'; if (!bySeason.has(s)) bySeason.set(s, []); bySeason.get(s).push(m); }
  const row = m => {
    const e = m.event, d = e?.date, title = (m.label || '').replace(/\s*\(\)\s*$/, '');
    return `<div class="row match">${d ? `<div class="when">${MONTHS[d.getMonth()]}<b>${d.getDate()}</b>${d.getFullYear()}</div>` : ''}
      <div class="main"><div class="title">${esc(title)}</div><div class="sub">${e ? `<a href="#/e/${enc(e.id)}">${esc(eTitle(e))}</a> · ` : ''}${esc(m.mtype)}</div></div>${watchBtn(m.video.url)}</div>`;
  };
  $app.innerHTML = `<h1>Moments &amp; extras</h1>
    <p class="muted">Fun clips from the videos that aren't matches: warm-ups, introductions, award ceremonies and more. In the Sheet these are IndividualMatches rows with MatchType <b>Misc</b> or <b>Awards</b>.</p>
    <div class="seg">${['All', ...kinds].map(x => `<a class="${x === k ? 'on' : ''}" href="#/clips${x === 'All' ? '' : '?k=' + enc(x)}">${esc(x)} (${x === 'All' ? all.length : all.filter(m => m.mtype === x).length})</a>`).join('')}</div>
    ${[...bySeason].map(([s, ms]) => `<h2>${esc(s)}</h2><div class="list">${ms.map(row).join('')}</div>`).join('') || '<div class="card empty">No clips yet.</div>'}`;
}

const idLink = m => `<div class="sub">${mailLink('✉️ I know who this is', `Match ${m.id}: unidentified wrestler`, `Match ${m.id}\n${eTitle(m.event)} ${m.event?.date ? fmtDate(m.event.date) : ''}\n${m.video?.url || ''}\n${m.guess ? 'Current guess: ' + m.guess + '\n' : ''}\nThe Niles West wrestler is: `)}</div>`;
/* Help identify: bouts whose Niles West wrestler is still "NW Wrestler ()" */
function pageIdentify() {
  const all = DB.matches.filter(m => m.unknown).sort((a, b) => (a.event?.date || 0) - (b.event?.date || 0) || a.id - b.id);
  const bySeason = new Map();
  for (const m of all) { const s = m.event?.season?.id || 'Unknown season'; if (!bySeason.has(s)) bySeason.set(s, []); bySeason.get(s).push(m); }
  $app.innerHTML = `<h1>Help identify</h1>
    <p class="muted">${all.length} bouts on video have a Niles West wrestler nobody has named yet. Recognize someone? Post in the ${fbLink('Facebook group')} or tap <b>I know who this is</b> to email the archive, and it'll be updated. "Possibly" means there's a guess that still needs confirming.</p>
    <div class="chips">${[...bySeason].map(([s, ms]) => `<a class="chip" href="#id-${enc(s)}" onclick="document.getElementById('id-${esc(s)}').scrollIntoView();return false">${esc(s)} (${ms.length})</a>`).join('')}</div>
    ${[...bySeason].map(([s, ms]) => `<h2 id="id-${esc(s)}">${esc(s)}</h2><div class="list">${ms.map(m => matchRow(m, { showWrestler: true, year: true, extra: idLink })).join('')}</div>`).join('') || '<div class="card empty">Everyone is identified!</div>'}`;
}

/* In memoriam: Niles West wrestlers and coaches who have passed away (In_Memoriam tab) */
function pageMemoriam() {
  const coaches = DB.memoriam.filter(x => x.coach), wr = DB.memoriam.filter(x => x.w).sort((a, b) => (a.w.cls || '9999').localeCompare(b.w.cls || '9999') || a.w.name.localeCompare(b.w.name));
  const extra = mem => [mem.died, mem.tribute].filter(Boolean).map(esc).join(' · ');
  $app.innerHTML = `<h1>In memoriam</h1>
    <p class="muted">Remembering the Niles West wrestlers and coaches who are no longer with us. If someone is missing, or something here should be changed, ${mailLink('please let the archive know', 'In memoriam')}.</p>
    ${coaches.length ? `<h2>Coaches</h2><div class="list">${coaches.map(({ coach: c, mem }) => `<a class="row" href="#/c/${enc(c.name)}"><div class="main"><div class="title">${esc(c.name)}</div><div class="sub">${esc([c.head.length ? 'Head coach ' + spans(c.head) : '', c.asst.length ? 'Assistant ' + spans(c.asst) : ''].filter(Boolean).join(' · '))}${extra(mem) ? ' · ' + extra(mem) : ''}</div></div>${CHEV}</a>`).join('')}</div>` : ''}
    ${wr.length ? `<h2>Wrestlers</h2><div class="list">${wr.map(({ w, mem }) => `<a class="row" href="#/w/${enc(w.key)}"><div class="main"><div class="title">${esc(w.name)}</div><div class="sub">${w.cls ? 'Class of ' + esc(w.cls) : ''}${extra(mem) ? ' · ' + extra(mem) : ''}</div></div>${CHEV}</a>`).join('')}</div>` : ''}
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
    <p class="muted">Every wrestler name in Accolades, Season_Stats and IndividualMatches should exactly match a <b>Search Name</b> on the Roster tab (name plus class year in parentheses). Names that don't match are listed here. When this page is empty, the data is clean.</p>
    <div class="tiles"><div class="tile"><b>${fixed.length}</b><span>auto-matched</span></div><div class="tile"><b>${missing.length}</b><span>not on Roster</span></div></div>
    ${missing.length ? `<h2>Not on the Roster (${missing.length})</h2><p class="muted small">Add these people to Roster, correct the spelling, or ignore them if they aren't wrestlers. Clips that aren't matches don't get a wrestler page.</p>${rows(missing)}` : ''}
    ${fixed.length ? `<h2>Auto-matched (${fixed.length})</h2><p class="muted small">The site figured these out, but you should still change them in the Sheet to the Roster spelling shown.</p>${rows(fixed)}` : ''}
    ${!all.length ? '<div class="card empty">✅ All names match the Roster.</div>' : ''}`;
}

/* Awards: what each honor means (Porter & Swanson text from the 2001–02 banquet programs), shown on #/awards and as hover text */
const HONOR_INFO = {
  'mvp': { name: 'Most Valuable Wrestler', short: "The team's top individual award, chosen each season since 1961-62.",
    text: ["The Most Valuable Wrestler award goes to the team's top wrestler each season. Some years it was shared by two wrestlers."] },
  'robert e porter award': { name: 'Robert E. Porter Award', short: 'Given each year since 1990-91 to the senior varsity wrestler who best shows the qualities Coach Porter valued.',
    text: ['From 1961 until his retirement in 1989, Coach Porter taught Niles West students to be wrestlers. He served as the head coach from 1962-1978 and again from 1985-1988. During his time 51 Niles West wrestlers earned All Conference designations, 27 wrestlers were District/Regional Champs, 9 wrestlers were sectional placers and 8 wrestlers were state place winners. Two of these state place-winning wrestlers were his sons Bill (a 3 x All State wrestler) and Bob (a 2 x All State wrestler). In recognition of his outstanding achievements as a wrestling coach, Coach Porter was elected to the Illinois Wrestling Coaches and Officials Association Hall of Fame in 1990.',
      'Each year we honor the senior varsity wrestler who demonstrates the following qualities most admired and emulated by Coach Porter: self-discipline, sound moral values, dedication, leadership, and motivation.'],
    source: 'Niles West Wrestling banquet program, 2002', coach: 'Bob Porter' },
  'james swanson award': { name: 'Jim Swanson Memorial Good Sportsmanship Award', short: 'A Booster Club award to one senior in each varsity sport: never a quitter, always gives his best, always pulls for the team.',
    text: ['Mr. Jim Swanson was the Athletic Director at Niles East High School, moving to Niles West as Building Manager when Niles East closed in 1980. Mr. Swanson passed away shortly after retiring from Niles West in 1983. Each year the Niles West Booster Club gives this award to one senior athlete in each of the varsity sports.',
      'The athlete is recognized as holding the qualities held highest by Jim Swanson: never a quitter, always gives his or her best effort, and always pulls for the team.'],
    source: 'Niles West Wrestling banquet program, 2002' },
  'captain': { name: 'Team Captain', short: 'Chosen team captain for the season.', text: ['Wrestlers chosen to captain the varsity team for the season.'] },
  'all-conference': { name: 'All-Conference', short: 'Named to the conference all-star team at his weight.',
    text: ["Wrestlers named to their conference's all-conference team. In the early years, before conference tournaments, this generally meant the top wrestler at a weight based on dual meets."] },
  'state champion': { name: 'State Champion', short: 'Won an IHSA individual state title.', text: ['Won his or her weight class at the IHSA individual state tournament.'] },
  'state placer': { name: 'State Placer (All-State)', short: 'Earned a medal at the IHSA state tournament.', text: ['Placed (medaled) at the IHSA individual state tournament, earning All-State honors.'] },
  'state qualifier': { name: 'State Qualifier', short: 'Qualified for the IHSA individual state tournament.', text: ['Advanced through the regional and sectional to wrestle at the IHSA individual state tournament.'] },
  'danny kim memorial scholarship': { name: 'Danny Kim Memorial Scholarship', short: 'A scholarship for Niles West wrestlers given in memory of Danny Kim, a 1994-95 captain.',
    text: ['Danny Kim (Class of 1995) was a captain of the 1994-95 team and a Robert E. Porter Award winner. After he died in 1998, the Daniel Kim Foundation was established by his family to raise money for scholarships for Niles West wrestlers. The first Danny Kim Memorial Scholarship was awarded in 1999.'],
    source: 'Niles West Wrestling banquet programs, 2001-2002' },
  'adrian aponte memorial scholarship': { name: 'Adrian Aponte Memorial Scholarship', short: 'A scholarship for Niles West wrestlers given in memory of Julio Adrian Aponte, a 1999-2000 captain.',
    text: ['Given in memory of Julio Adrian Aponte (Class of 2000), a three-time varsity letter winner and captain of the 1999-2000 team. It was first awarded in 2000.'],
    source: 'Niles West Wrestling banquet programs, 2001-2002' },
  'chief of the week': { name: 'Chief of the Week', short: "The coaches' weekly pick for outstanding wrestler (varsity, JV and freshman), 1999-2001.",
    text: ["The coaches' choice for Outstanding Wrestler of the Week, picked at the varsity, JV and freshman levels during the 1999-2000 and 2000-01 seasons. When the team became the Wolves in 2001-02, the honor was renamed Alpha Wolf."],
    source: 'Niles West Wrestling banquet programs, 2001-2002' },
  'alpha wolf': { name: 'Alpha Wolf', short: "The coaches' weekly pick for outstanding wrestler (varsity, JV and freshman) once the team became the Wolves.",
    text: ["The weekly Outstanding Wrestler honor after the team became the Wolves in 2001-02 (it had been called Chief of the Week). Picked at the varsity, JV and freshman levels."],
    source: 'Niles West Wrestling banquet program, 2002' },
  'desire to train award': { name: 'Desire to Train Award', short: 'Recognized for dedication in training (listed in the 2001-02 banquet programs for 1998-99).',
    text: ['Listed in the banquet programs for the 1998-99 season. The programs do not describe it further.'], source: 'Niles West Wrestling banquet programs, 2001-2002' },
};
const AWARD_ORDER = ['mvp', 'robert e porter award', 'james swanson award', 'captain', 'all-conference', 'state champion', 'state placer', 'state qualifier', 'danny kim memorial scholarship', 'adrian aponte memorial scholarship', 'chief of the week', 'alpha wolf', 'desire to train award'];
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
    <p class="muted">What each Niles West wrestling award means, and everyone who has won it. Know the story behind an award, or see a name missing? ${mailLink('Let the archive know', 'Awards')}.</p>
    ${keys.map(card).join('')}`;
  const a = params.get('a'); if (a) { const el = document.getElementById('aw-' + a); if (el) setTimeout(() => el.scrollIntoView({ behavior: 'smooth', block: 'start' }), 50); }
}

function notFound() { $app.innerHTML = `<div class="card empty"><h2>Not found</h2><p>That page isn't in the archive.</p><a class="btn" href="#/">Go home</a></div>`; }

/* ---------------- router ---------------- */
function route() {
  const raw = location.hash.slice(1) || '/';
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
  const t = { home: '', search: 'Search', wrestlers: 'Wrestlers', w: parts[1] && parseName(parts[1]).name, seasons: 'Seasons', s: parts[1] && `${parts[1]} Season`, e: 'Event', records: 'Record Book', c: parts[1], check: 'Data check', clips: 'Moments & extras', id: 'Help identify', memoriam: 'In memoriam', t: parts[1] || 'Tournaments', opp: 'Head-to-head', o: parts[1] && `vs. ${oppName(parts[1])}` }[section];
  document.title = (t ? t + ' · ' : '') + 'Niles West Wrestling Archive';
}
// Back/forward returns to where you were on the previous page (search results, long lists); clicking a link starts at the top.
let lastPath = '', clicked = false;
const scrollMem = JSON.parse(sessionStorage.getItem('scrollMem') || '{}');
const urlKey = u => (u.split('#')[1] || '/');
// Remember the position continuously while you scroll (not at the moment you leave): phone browsers can move the page
// during a Back before the site hears about it, which used to save the wrong spot.
let curKey = urlKey(location.href), memT = 0;
// pages tidy their own URL with history.replaceState (filters, tabs, search box): keep tracking under the new address
const _replace = history.replaceState.bind(history);
history.replaceState = (...args) => { const was = curKey; _replace(...args); if (was !== null) { curKey = urlKey(location.href); if (scrollMem[was] != null) scrollMem[curKey] = window.scrollY; } };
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
const SIDE = localStorage.getItem('side') === 'Girls' ? 'Girls' : 'Boys';
const isGirls = v => (v || '').trim().toLowerCase() === 'girls';
// cross-side bits the filtered data can't see: girls who wrestled on the boys team (Roster Career Note starts
// "Girl on the boys team"), and boys events, so a girls bracket held at the same tournament can point to them
let PIONEERS = [], BOY_EVENTS = [];
function sideFilter(t) {
  const evSeason = new Map(t.events.map(r => [r['Event ID'], r['Season']]));
  PIONEERS = t.roster.filter(r => /^girl on the boys team/i.test((r['Career Note'] || '').trim())).map(r => {
    const key = (r['Search Name'] || '').trim() || `${r['Wrestler Name'].trim()} (${(r['ClassOf'] || '').trim()})`;
    const seasons = t.matches.filter(m => (m['NW Wrestler'] || '').trim() === key).map(m => evSeason.get(m['Event_ID'])).filter(Boolean).sort();
    return { key, name: r['Wrestler Name'].trim(), cls: (r['ClassOf'] || '').trim(), season: seasons[0] || '', note: r['Career Note'].trim().replace(/^girl on the boys team\s*[—–-]?\s*/i, '') };
  }).sort((a, b) => (a.season || '9999').localeCompare(b.season || '9999'));
  BOY_EVENTS = t.events.filter(r => !isGirls(r['BoysOrGirls'])).map(r => ({ id: r['Event ID'], date: r['Date'], name: (r['EventName'] || '').trim() }));
  const gEv = new Set(t.events.filter(r => isGirls(r['BoysOrGirls'])).map(r => r['Event ID']));
  const gW = new Set(t.roster.filter(r => isGirls(r['BoysOrGirls'])).flatMap(r => [r['Search Name'], `${r['Wrestler Name']} (${r['ClassOf'] || ''})`].filter(Boolean)));
  const g = SIDE === 'Girls', keep = inGirls => inGirls === g;
  return { ...t,
    events: t.events.filter(r => keep(gEv.has(r['Event ID']))),
    matches: t.matches.filter(r => keep(gEv.has(r['Event_ID']))),
    placements: (t.placements || []).filter(r => keep(gEv.has(r['Event ID']))),
    teamscores: (t.teamscores || []).filter(r => keep(gEv.has(r['Event ID']))),
    roster: t.roster.filter(r => keep(isGirls(r['BoysOrGirls']))),
    stats: t.stats.filter(r => keep(gW.has((r['Wrestler'] || '').trim()))),
    accolades: t.accolades.filter(r => keep(gW.has((r['NW Wrestler'] || '').trim()))),
    ...(g ? { summaries: [], staff: [], standings: [], memoriam: [], links: [], quickpins: [] } : {}) };
}
function sideToggle() {
  const el = document.getElementById('side'); if (!el) return;
  el.innerHTML = ['Boys', 'Girls'].map(s => `<button type="button" data-s="${s}" class="${s === SIDE ? 'on' : ''}" aria-pressed="${s === SIDE}">${s}</button>`).join('');
  el.onclick = ev => {
    const s = ev.target.closest('button')?.dataset.s; if (!s || s === SIDE) return;
    localStorage.setItem('side', s);
    // a boys wrestler/event/season page won't exist on the girls side (and vice versa): go to that side's home
    if (/^#\/(w|e|s|o|c|t\/)/.test(location.hash)) location.hash = '#/';
    location.reload();
  };
  document.body.classList.toggle('girls', SIDE === 'Girls');
}

// search boxes: the × clears the box, re-runs the search and keeps the keyboard up
document.addEventListener('click', ev => { const b = ev.target.closest('.searchbox .clr'); if (!b) return;
  ev.preventDefault(); const i = b.parentElement.querySelector('input'); i.value = ''; i.dispatchEvent(new Event('input', { bubbles: true })); i.focus(); });
// a link into the other side (data-side="Boys"/"Girls"): switch, then open that page
document.addEventListener('click', ev => {
  const a = ev.target.closest('a[data-side]'); if (!a || a.dataset.side === SIDE) return;
  ev.preventDefault(); localStorage.setItem('side', a.dataset.side); location.hash = a.getAttribute('href'); location.reload();
});
(async function init() {
  try {
    sideToggle();
    const names = Object.keys(TABS);
    const got = await Promise.all(names.map(n => loadTab(TABS[n])));
    const t = {}; names.forEach((n, i) => t[n] = parseCSV(got[i].text));
    DB.live = got.every(g => g.live);
    build(sideFilter(t));
    lastPath = location.hash.split('?')[0];
    route();
  } catch (err) {
    console.error(err);
    $app.innerHTML = `<div class="card empty"><h2>Couldn't load the archive</h2><p>${esc(err.message)}</p><button class="btn" onclick="location.reload()">Try again</button></div>`;
  }
})();

// keep the sticky Record Book list titles just under the top bar, whatever its height on this device
(() => { const tb = document.querySelector('.topbar'); if (!tb) return; const set = () => document.documentElement.style.setProperty('--tb', tb.offsetHeight + 'px'); set(); new ResizeObserver(set).observe(tb); })();
