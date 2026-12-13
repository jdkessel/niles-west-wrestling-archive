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
// for the archive's "name them?" emails: the event page link, and the video link with its start time spelled out (1:22:17)
const hms = s => { s = Math.max(0, Math.floor(s || 0)); const h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60, x = s % 60; return h + ':' + String(m).padStart(2, '0') + ':' + String(x).padStart(2, '0'); };
const mailCtx = m => [m.event ? `Event page: https://nileswestwrestlingarchive.com/#/e/${encodeURIComponent(m.event.id)}` : '', m.video?.url ? `Video: ${m.video.url}${m.video.t ? ` (starts at ${hms(m.video.t)})` : ''}` : ''].filter(Boolean).join('\n') + '\n';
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

/* ---------------- permanent wrestler IDs ----------------
 * Roster → Wrestler_ID is the link between tabs. applyIds() runs once, right after the tabs load: every row that has an ID gets
 * the wrestler's current Roster name and class year written into its name field, so a name fixed on the Roster alone is fixed everywhere.
 * Rows with no ID still match by name. Nothing is written back to the Sheet.
 * data/former_names.csv lists the names each ID has had, so photos, captions and old links still find a renamed wrestler.
 * It only ever grows: when code here uses a new "Name (Year)", add that name to the file. */
const ID_KEY = new Map(), FORMER = new Map();          // ID → current "Name (Year)"; earlier "Name (Year)" → ID
const ID_FIELDS = { matches: 'NW Wrestler', stats: 'Wrestler', accolades: 'NW Wrestler', placements: 'Wrestler', quickpins: 'Wrestler', staff: 'Wrestler', memoriam: 'Name', links: 'Name' };
const formerKey = k => ID_KEY.get(FORMER.get(k)) || k;  // the current key of whoever had this name
function applyIds(t, former) {
  for (const r of former || []) if (r['Name'] && !FORMER.has(r['Name'])) FORMER.set(r['Name'], r['Wrestler_ID']);
  const live = new Map(), rosterKey = r => `${r['Wrestler Name']} (${r['ClassOf'] || ''})`;   // live: current key → ID
  // two Roster rows with the same ID are one person: use the row the ID was first given to, and keep the other name as an earlier name
  const main = new Map();
  for (const r of t.roster) { const id = r['Wrestler_ID'], was = FORMER.get(rosterKey(r)), own = !was || was === id; if (id && (!main.has(id) || (own && !main.get(id).own))) main.set(id, { r, own }); }
  t.roster = t.roster.filter(r => {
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
    Object.assign(s, { coach: r['Head Coach'], assistants: r['Assistant Coaches'], dual: r['Dual Record'], conf: r['Conference Finish'],
      photo: r['Team Photo URL'], recap: r['Season Recap'], team: r['Team Name'] });
  }
  for (const r of t.events) {
    const s = S(r['Season']);
    const e = { id: r['Event ID'], date: parseDate(r['Date']), season: s, gender: r['BoysOrGirls'], level: r['Level'] || 'Varsity', type: r['Type'],
      name: r['EventName'], opp: r['Opponent'], host: r['HostSite'], result: r['Result'], nw: r['NW_Score'], os: r['Opp_Score'],
      place: r['NW_Place'], teams: r['Total Teams'], video: r['Full Video URL'], conf: r['Conference'] === 'TRUE', startW: (r['Start_Weight'] || '').trim(), matches: [] };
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
    // a forfeit loss on the placeholder: nobody wrestled for Niles West, so there's no one to identify
    m.openFF = unknown && /^for/i.test(m.rtype || '') && m.outcome === 'L';
    if (m.openFF) m.label = 'No Niles West wrestler (forfeit)';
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
    const w = W(canon(r['NW Wrestler'], 'Accolades')); const s = S(r['Season']); if (!w) continue;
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
// team levels below varsity, as grouped on wrestler pages ('' = varsity or not stated)
const SUB_LVLS = ['JV / Soph', 'Frosh-Soph', 'Freshman'];
const subLvl = l => { l = l || ''; return /fr(osh|esh\w*)\W*soph/i.test(l) ? 'Frosh-Soph' : /fresh|frosh/i.test(l) ? 'Freshman' : /jv|junior varsity|soph/i.test(l) ? 'JV / Soph' : ''; };
const atLvl = (e, lvl) => lvl ? subLvl(e.level) === lvl : e.level === 'Varsity';
const isBout = m => !m.mtype || m.mtype === 'Match';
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
  const idNW = m.unknown && !m.openFF ? ` <span class="idq">${mailLink('name them?', `Match ${m.id}: Niles West wrestler`, `Match ${m.id}\n${eTitle(e)} ${d ? fmtDate(d) : ''}\n${m.weight ? 'Weight: ' + m.weight + '\n' : ''}Opponent: ${[m.opp, m.oppSchool].filter(Boolean).join(', ') || '?'}\n${mailCtx(m)}\nThe Niles West wrestler was: `)}</span>` : '';
  const who = opts.showWrestler ? `<div class="title">${m.openFF ? esc(m.label) : m.unknown ? `<span class="unk" title="Unidentified Niles West wrestler">?</span>${idNW}${m.guess ? ` <span class="muted small">· possibly ${esc(m.guess.replace(/\?+$/, ''))}</span>` : ''}` : esc(m.w ? m.w.name : m.label)}${m.weight ? ` <span class="muted small">${esc(wtTxt(m.weight))}</span>` : ''}${opts.noLevel ? '' : lvlTag(e)}</div>`
    : `<div class="title">${esc(eTitle(e))}${lvlTag(e)}${dualTag(e)}</div>`;
  const oppBits = [m.opp, m.oppSchool].filter(Boolean).join(', ');
  const kind = m.mtype && m.mtype !== 'Match' ? m.mtype : m.round;
  if (m.prevDec) m = { ...m, rtype: `previous decision${m.pdTo ? ' to ' + m.pdTo : ''} · not wrestled, not counted`, outcome: '' };
  const vs = isBout(m) ? 'vs. ' : '';
  // opponent not named yet: show "vs. ?" plus a small "name them?" email link (opponents' families see the site too)
  const unkOpp = isBout(m) && !m.opp && e && !m.prevDec && !/^for/i.test(m.rtype || '');   // a forfeit has no opponent to name
  const oppTxt = unkOpp ? 'vs. ?' + (m.oppSchool && (opts.showWrestler || e.type !== 'Dual') ? ' (' + oppName(m.oppSchool) + ')' : '')
    : opts.showWrestler ? (oppBits ? vs + oppBits : '') : (m.opp ? vs + m.opp + (e?.type !== 'Dual' && m.oppSchool ? ' (' + oppName(m.oppSchool) + ')' : '') : '');
  const sub = [oppTxt, kind, m.rtype, m.score && m.oscore ? `${m.score}–${m.oscore}` : '', m.time]
    .filter(Boolean).join(' · ');
  const idOpp = unkOpp ? ` <span class="idq">${mailLink('name them?', `Match ${m.id}: opponent`, `Match ${m.id}\n${eTitle(e)} ${d ? fmtDate(d) : ''}\nNiles West: ${m.w ? m.w.name : m.label || ''}${m.weight ? ' (' + m.weight + ')' : ''}\n${m.oppSchool ? 'Opponent school: ' + m.oppSchool + '\n' : ''}${mailCtx(m)}\nThe opponent was: `)}</span>` : '';
  const href = opts.showWrestler && m.w ? `#/w/${enc(m.w.key)}` : opts.showWrestler && m.unknown ? '' : e ? `#/e/${enc(e.id)}` : '';
  // on cross-event lists (search, head-to-head, clips) say which meet the bout was at
  const evLine = opts.showWrestler && opts.year && e ? `<div class="sub ev"><a href="#/e/${enc(e.id)}">${e.type === 'Dual' ? 'Dual meet' : '🏆 ' + esc(eTitle(e))}${e.type !== 'Dual' && e.host && e.host !== 'Niles West' && !(eTitle(e) || '').includes(e.host) ? ' @ ' + esc(e.host) : ''}</a></div>` : '';
  return `<div class="row match">
    ${d ? `<div class="when">${MONTHS[d.getMonth()]}<b>${d.getDate()}</b>${opts.year ? d.getFullYear() : ''}</div>` : ''}
    <div class="main">${href ? `<a href="${href}" style="color:inherit">${who}</a>` : who}<div class="sub">${esc(sub) || '&nbsp;'}${idOpp}</div>${evLine}${opts.extra ? opts.extra(m) : ''}${isBout(m) ? scSlot(m.id) : ''}</div>
    ${m.prevDec ? '<span class="badge n" title="Previous decision: settled by an earlier bout, not wrestled and not counted in records">PD</span>' : badge(m.outcome)} ${watchBtn(m.video?.url)}</div>`;
}

/* ---------------- match scoring (Match_Scoring tab) ----------------
 * One row per move: Match_ID, Seq, Period, Clock (time left, may be blank), By (Us/Opp), Move, Detail, Points, Source.
 * Points are what the move was worth that day, so rule changes (2- vs 3-point takedowns) need no special handling.
 * It loads after the page is up; rows that have scoring then get a "Scoring" button. */
const SCORING_TAB = { gid: 777000007, file: 'Match_Scoring.csv' };
let SCORING = null;   // Match_ID → moves, in order
const scBtn = id => `<button type="button" class="sc-btn" data-scid="${id}" aria-expanded="false">Scoring</button>`;
const scSlot = id => !SCORING ? `<span class="sc-slot" data-scid="${id}"></span>` : SCORING.has(id) ? scBtn(id) : '';
async function loadScoring() {
  const read = txt => parseCSV(txt).filter(r => /^\d+$/.test(r['Match_ID'] || '') && r['Move']);
  let rows = [];
  try { rows = read(await fetchText(`${SHEET}?gid=${SCORING_TAB.gid}&single=true&output=csv`, 15000)); } catch { /* use the snapshot */ }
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
    if (m.event?.season !== s || !isBout(m) || m.prevDec || !atLvl(m.event, lvl) || !SCORING.has(m.id)) continue;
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
  if (/^(fall|for|inj|dq|def)/i.test(m.rtype || '')) return 6; if (/^tf/i.test(m.rtype || '')) return 5; if (/^md/i.test(m.rtype || '')) return 4;
  if (/^(dec|ot|sv|tb|ut)/i.test(m.rtype || '')) return 3;
  const d = m.score && m.oscore ? num(m.score) - num(m.oscore) : 0;
  return d >= 15 ? 5 : d >= 8 ? 4 : 3;
}
function teamPts(w, s, lvl) {
  const r = { n: 0, wins: 0, tp: 0 };
  for (const m of w.matches) { if (m.event?.season !== s || !isBout(m) || m.prevDec || !atLvl(m.event, lvl) || !/^[WLT]$/.test(m.outcome || '')) continue;
    r.n++; if (m.outcome === 'W') r.wins++; r.tp += winPoints(m); }
  return r;
}
// minimum team points from a typed record (John, 2026-12-11): 6 per typed fall, plus the non-fall wins on file at their
// real value (MD 4, TF 5, forfeit 6...), plus 3 for each win still unaccounted for, plus 2 per typed tie
function tpFloor(r) {
  const falls = Math.min(r.falls, r.won); let n = 0, p = 0;
  for (const m of r.w.matches) { if (m.event?.season !== r.season || !isBout(m) || m.prevDec || !atLvl(m.event, r.lvl) || m.outcome !== 'W' || /^fall/i.test(m.rtype || '')) continue;
    if (n < r.won - falls) { n++; p += winPoints(m); } }
  return 6 * falls + p + 3 * (r.won - falls - n) + 2 * (r.tied || 0);
}
function withMoves(r) {
  if (!r.w && !r.season) return r;
  // falls left blank beside a typed record: show the pins we do have (none on file stays blank: it doesn't mean zero)
  if (r.falls == null && r.season) { const f = boutTally(r.w, r.season, r.lvl).falls; if (f) r = { ...r, falls: f, mv: { ...r.mv, falls: true } }; }
  if (r.tp == null && r.season && r.season.start >= TP_FROM) { const p = teamPts(r.w, r.season, r.lvl);
    // floor from a typed season record (John, 2026-12-11): 6 per typed fall + 3 per other typed win, shown as "≥" when it beats the bouts on file
    const fl = !r.est && r.won != null && r.falls != null && !r.mv?.falls ? tpFloor(r) : 0;
    if (fl > p.tp) r = { ...r, tp: fl, tpMin: true };
    else if (p.tp || (r.est && p.n)) r = { ...r, tp: p.tp, mv: { ...r.mv, tp: true } }; }
  const t = r.season ? moveTally(r.w, r.season, r.lvl) : { n: 0 }; if (!t.n) return r;
  const o = { ...r, mv: { ...r.mv }, mvN: t.n };
  for (const k of ['td', 'esc', 'rev', 'pts']) if (o[k] == null) { o[k] = t[k]; o.mv[k] = true; }
  if (nfPts(o) == null) { o.nfp = t.nfp; o.mv.nf = true; }
  return o;
}
const TP_MIN_NOTE = '≥ = at least: 6 team points for each fall in the season record, the other wins on file at their value (major 4, tech fall 5, forfeit 6), and 3 for each remaining win.';
const mvCell = k => r => { const v = k === 'nf' ? nfPts(r) : r[k]; return v == null ? '<span class="muted">—</span>' : k === 'tp' && r.tpMin ? `<span title="${TP_MIN_NOTE}">≥${v}</span>` : v + (r.mv?.[k] ? STAR : ''); };
function scoringPanel(m) {
  const moves = SCORING.get(m.id), us = m.w ? m.w.name : 'Niles West', opp = m.opp || m.oppSchool || 'Opponent';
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
  const how = { Fall: 'pin', TF: 'technical fall', MD: 'major decision', Inj: 'injury default', For: 'forfeit', DQ: 'disqualification' }[m.rtype] || (m.score && m.oscore ? 'decision' : '');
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
  return { clips: clipsAll.slice(0, 12), clipsTotal: clipsAll.length, guesses, coaches, wrestlers, events, seasons, opps, schools, tourns, vs: vsAll.slice(0, 50), vsTotal: vsAll.length };
}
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
      const t = boutTally(w, s, lvl), n = t.n + qp.length, unk = bouts.filter(m => m.event.season === s && !m.prevDec && !/^[WLT]$/.test(m.outcome || '') && !qp.some(q => samePin(q, m))).length;   // unk: on video, result never recorded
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
  for (let i = 0; i < wsRows.length; i++) wsRows[i] = withMoves({ ...wsRows[i], w });
  // chips above the table: Varsity, then any lower levels we have. A freshman-team listing with no varsity record belongs under Freshman
  const plv = [...new Set((w.placings || []).map(p => p.e.level || 'Varsity'))].sort((a, b) => (x => x(a) - x(b))(l => ['Varsity', 'JV', 'Sophomore', 'Freshman'].indexOf(l) + 1 || 9));
  const EST = STAR, vRows = wsRows.filter(r => !(subLvl(r.level) && blankStat(r))).map(r => ({ ...r, lvl: '' })), lowRows = subRows(w);
  const wsViews = [['Varsity', vRows], ...SUB_LVLS.map(l => [l, lowRows.filter(r => r.lvl === l)])].filter(([, rs]) => rs.length);
  if (wsViews.length > 1) wsViews.push(['All', wsViews.flatMap(([, rs]) => rs)]);
  const wsNote = rows => { const mvR = rows.filter(r => r.mvN); return !rows.some(r => r.est || r.mv || r.tpMin) ? '' : `<p class="muted small" style="margin-top:6px">* Counted from the bouts on file only${rows.some(r => r.qp) ? ' (and the team’s old quickest-pins lists)' : ''}, so likely incomplete. Not an official season record.${rows.some(r => r.mv?.tp) ? ' Team points: 6 for a fall or forfeit, 5 technical fall, 4 major decision, 3 decision, tournaments included.' : ''}${mvR.length ? ` Takedowns and other scoring come only from matches with a Scoring button (${mvR.sort((a, b) => a.season.start - b.season.start).map(r => `${r.season.id}${r.lvl ? ' ' + r.lvl : ''}: ${r.mvN} match${r.mvN > 1 ? 'es' : ''}`).join(', ')}).` : ''}${rows.some(r => r.tpMin) ? ' ' + TP_MIN_NOTE : ''}</p>`; };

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
    ${plv.length > 1 ? `<div class="chips" id="plv" role="group" aria-label="Show placings at one level"><button class="chip on" data-l="" aria-pressed="true">All<span class="chip-rec">${w.placings.length}</span></button>${plv.map(l => `<button class="chip" data-l="${esc(l)}" aria-pressed="false">${esc(l)}<span class="chip-rec">${w.placings.filter(p => (p.e.level || 'Varsity') === l).length}</span></button>`).join('')}</div>` : ''}
    <div class="list" id="pls">${w.placings.map(p => `<a class="row" data-l="${esc(p.e.level || 'Varsity')}" href="#/e/${enc(p.e.id)}"><div class="main"><div class="title">${placeTxt(p.place)}${p.weight ? ` <span class="muted small">${esc(wtTxt(p.weight))}</span>` : ''}${lvlTag(p.e)}</div><div class="sub">${esc(eTitle(p.e).replace(/\s*\((JV|Freshman|Sophomore)\)$/, ''))} · ${esc(p.e.season?.id || '')}</div></div>${CHEV}</a>`).join('')}</div>` : ''}
  ${wsViews.length ? `<h2>Season by season${wsViews.length === 1 && wsViews[0][0] !== 'Varsity' ? ` <span class="muted small">· ${esc(wsViews[0][0])}</span>` : ''}</h2>${wsViews.length > 1 ? `<div class="chips" id="wslv" role="group" aria-label="Show one level">${wsViews.map(([l], i) => `<button class="chip${i ? '' : ' on'}" data-i="${i}" aria-pressed="${!i}">${esc(l)}</button>`).join('')}</div>` : ''}${table('ws', [], [], 'season', 'asc')}<div id="wsnote"></div>` : ''}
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
  const drawWs = i => {
    const [name, rows] = wsViews[i], varsity = name === 'Varsity', has = k => rows.some(r => r[k] != null);
    const tb = document.getElementById('ws'); tb.dataset.sort = 'season'; tb.dataset.dir = 'asc';
    fillTable('ws', [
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
    ], rows);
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
  'Steve Brown (1963)': ['photos/pf/steve-brown-1963.jpg', 'photos/1962-63-varsity.jpg', 'Photo courtesy of the 1963 Spectrum yearbook (varsity team photo)'],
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
  "Larry Fogel (1983)": ["photos/pf/larry-fogel-1981.jpg", "photos/1980-81-jv.jpg", "Photo courtesy of the 1981 Spectrum yearbook (JV team photo)"],
  "Jerry Coursey ()": ["photos/pf/jerry-coursey-1981.jpg", "photos/1980-81-jv.jpg", "Photo courtesy of the 1981 Spectrum yearbook (JV team photo)"],
  "Dino Varnavas (1982)": ["photos/pf/dino-varnavas-1981.jpg", "photos/1980-81-jv.jpg", "Photo courtesy of the 1981 Spectrum yearbook (JV team photo)"],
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
  "Pat Shemroske (1980)": ["photos/pf/pat-shemroski-1978.jpg", "photos/1977-78-sophomore.jpg", "Photo courtesy of the 1978 Spectrum yearbook (sophomore team photo)"],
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
  "Paul Mitsui (1977)": ["photos/pf/pat-mitsui-1977.jpg", "photos/1976-77-varsity.jpg", "Photo courtesy of the 1977 Spectrum yearbook (varsity team photo)"],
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
  "Don Seidman (1976)": ["photos/pf/d-sideman-1976.jpg", "photos/1975-76-varsity.jpg", "Photo courtesy of the 1976 Spectrum yearbook (varsity team photo)"],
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
  "Elias Shiheiber (2011)": ["photos/pf/elias-shiheiber-2011-2010.jpg", "photos/2009-10-varsity.jpg", "Photo courtesy of the 2010 Spectrum yearbook (varsity team photo)"],
  "Mike Bahrmasel (2010)": ["photos/pf/mike-bahrmasel-2010-2010.jpg", "photos/2009-10-varsity.jpg", "Photo courtesy of the 2010 Spectrum yearbook (varsity team photo)"],
  "Timothy Aguila (2010)": ["photos/pf/timothy-aguila-2010-2010.jpg", "photos/2009-10-varsity.jpg", "Photo courtesy of the 2010 Spectrum yearbook (varsity team photo)"],
  "Steven Stock (2010)": ["photos/pf/steven-stock-2010-2010.jpg", "photos/2009-10-varsity.jpg", "Photo courtesy of the 2010 Spectrum yearbook (varsity team photo)"],
  "Christopher Nguyen (2010)": ["photos/pf/christopher-nguyen-2010-2010.jpg", "photos/2009-10-varsity.jpg", "Photo courtesy of the 2010 Spectrum yearbook (varsity team photo)"],
  "Jesse Heng ()": ["photos/pf/jesse-heng-2010.jpg", "photos/2009-10-varsity.jpg", "Photo courtesy of the 2010 Spectrum yearbook (varsity team photo)"],
  "Sunil Kallumkal ()": ["photos/pf/sunil-kallumkal-2010.jpg", "photos/2009-10-varsity.jpg", "Photo courtesy of the 2010 Spectrum yearbook (varsity team photo)"],
  "Khuram Khan ()": ["photos/pf/khuram-khan-2010.jpg", "photos/2009-10-varsity.jpg", "Photo courtesy of the 2010 Spectrum yearbook (varsity team photo)"],
  "Mergan Batdelger ()": ["photos/pf/mergan-batdelger-2010.jpg", "photos/2009-10-varsity.jpg", "Photo courtesy of the 2010 Spectrum yearbook (varsity team photo)"],
  "Nadin Alijanovic (2011)": ["photos/pf/nadin-alijanovic-2011-2010.jpg", "photos/2009-10-varsity.jpg", "Photo courtesy of the 2010 Spectrum yearbook (varsity team photo)"],
  "Ben Rosen (2010)": ["photos/pf/ben-rosen-2010-2010.jpg", "photos/2009-10-varsity.jpg", "Photo courtesy of the 2010 Spectrum yearbook (varsity team photo)"],
  "Kardiae Rucker (2010)": ["photos/pf/kardiae-rucker-2010-2010.jpg", "photos/2009-10-varsity.jpg", "Photo courtesy of the 2010 Spectrum yearbook (varsity team photo)"],
  "Dylan Mahoney-Muno ()": ["photos/pf/dylan-mahoney-muno-2010.jpg", "photos/2009-10-varsity.jpg", "Photo courtesy of the 2010 Spectrum yearbook (varsity team photo)"],
  "Evan Shields ()": ["photos/pf/evan-shields-2010.jpg", "photos/2009-10-varsity.jpg", "Photo courtesy of the 2010 Spectrum yearbook (varsity team photo)"],
  "Anthony Suarez (2010)": ["photos/pf/anthony-suarez-2010-2010.jpg", "photos/2009-10-varsity.jpg", "Photo courtesy of the 2010 Spectrum yearbook (varsity team photo)"],
  "Eric Ronning (2010)": ["photos/pf/eric-ronning-2010-2010.jpg", "photos/2009-10-varsity.jpg", "Photo courtesy of the 2010 Spectrum yearbook (varsity team photo)"],
  "Daniel Trausch (2010)": ["photos/pf/daniel-trausch-2010-2010.jpg", "photos/2009-10-varsity.jpg", "Photo courtesy of the 2010 Spectrum yearbook (varsity team photo)"],
  "Bayarjargal Bayarsaikhan ()": ["photos/pf/bayarjargal-bayarsaikhan-2010.jpg", "photos/2009-10-varsity.jpg", "Photo courtesy of the 2010 Spectrum yearbook (varsity team photo)"],
  "Akeem Brackenridge ()": ["photos/pf/akeem-brackenridge-2010.jpg", "photos/2009-10-varsity.jpg", "Photo courtesy of the 2010 Spectrum yearbook (varsity team photo)"],
  "James Rosati (2010)": ["photos/pf/james-rosati-2010-2010.jpg", "photos/2009-10-varsity.jpg", "Photo courtesy of the 2010 Spectrum yearbook (varsity team photo)"],
  "Zachary Warso ()": ["photos/pf/zachary-warso-2010.jpg", "photos/2009-10-varsity.jpg", "Photo courtesy of the 2010 Spectrum yearbook (varsity team photo)"],
  "Ridge Navarro (2013)": ["photos/pf/ridge-navarro-2013-2010.jpg", "photos/2009-10-freshman.jpg", "Photo courtesy of the 2010 Spectrum yearbook (freshman team photo)"],
  "Connor Lee (2013)": ["photos/pf/connor-lee-2013-2010.jpg", "photos/2009-10-freshman.jpg", "Photo courtesy of the 2010 Spectrum yearbook (freshman team photo)"],
  "Justin Mitchell (2013)": ["photos/pf/justin-mitchell-2013-2010.jpg", "photos/2009-10-freshman.jpg", "Photo courtesy of the 2010 Spectrum yearbook (freshman team photo)"],
  "Sophia Catalano (2013)": ["photos/pf/sophia-catalano-2013-2010.jpg", "photos/2009-10-freshman.jpg", "Photo courtesy of the 2010 Spectrum yearbook (freshman team photo)"],
  "Nathaniel Schapmann (2013)": ["photos/pf/nathaniel-schapmann-2013-2010.jpg", "photos/2009-10-freshman.jpg", "Photo courtesy of the 2010 Spectrum yearbook (freshman team photo)"],
  "Jaspal Singh (2013)": ["photos/pf/jaspal-singh-2013-2010.jpg", "photos/2009-10-freshman.jpg", "Photo courtesy of the 2010 Spectrum yearbook (freshman team photo)"],
  "Nick Yonan (2013)": ["photos/pf/nick-yonan-2013-2010.jpg", "photos/2009-10-freshman.jpg", "Photo courtesy of the 2010 Spectrum yearbook (freshman team photo)"],
  "Steve Apple (2013)": ["photos/pf/steve-apple-2013-2010.jpg", "photos/2009-10-freshman.jpg", "Photo courtesy of the 2010 Spectrum yearbook (freshman team photo)"],
  "Michael Gonzales (2013)": ["photos/pf/michael-gonzales-2013-2010.jpg", "photos/2009-10-freshman.jpg", "Photo courtesy of the 2010 Spectrum yearbook (freshman team photo)"],
  "Evangellos Kazamias (2013)": ["photos/pf/evangellos-kazamias-2013-2010.jpg", "photos/2009-10-freshman.jpg", "Photo courtesy of the 2010 Spectrum yearbook (freshman team photo)"],
  "Carlos Trujillo (2013)": ["photos/pf/carlos-trujillo-2013-2010.jpg", "photos/2009-10-freshman.jpg", "Photo courtesy of the 2010 Spectrum yearbook (freshman team photo)"],
  "Tom Williams (2013)": ["photos/pf/tom-williams-2013-2010.jpg", "photos/2009-10-freshman.jpg", "Photo courtesy of the 2010 Spectrum yearbook (freshman team photo)"],
  "Helen Terrell (2013)": ["photos/pf/helen-terrell-2013-2010.jpg", "photos/2009-10-freshman.jpg", "Photo courtesy of the 2010 Spectrum yearbook (freshman team photo)"],
  "Kyle Colletta (2013)": ["photos/pf/kyle-colletta-2013-2010.jpg", "photos/2009-10-freshman.jpg", "Photo courtesy of the 2010 Spectrum yearbook (freshman team photo)"],
  "Anthony Underwood (2013)": ["photos/pf/anthony-underwood-2013-2010.jpg", "photos/2009-10-freshman.jpg", "Photo courtesy of the 2010 Spectrum yearbook (freshman team photo)"],
  "Muhammad Qureshi (2013)": ["photos/pf/muhammad-qureshi-2013-2010.jpg", "photos/2009-10-freshman.jpg", "Photo courtesy of the 2010 Spectrum yearbook (freshman team photo)"],
  "Kevin Kauhfold (2013)": ["photos/pf/kevin-kauhfold-2013-2010.jpg", "photos/2009-10-freshman.jpg", "Photo courtesy of the 2010 Spectrum yearbook (freshman team photo)"],
  "Jason Prado (2013)": ["photos/pf/jason-prado-2013-2010.jpg", "photos/2009-10-freshman.jpg", "Photo courtesy of the 2010 Spectrum yearbook (freshman team photo)"],
  "Nino Mateo (2013)": ["photos/pf/nino-mateo-2013-2010.jpg", "photos/2009-10-freshman.jpg", "Photo courtesy of the 2010 Spectrum yearbook (freshman team photo)"],
  "Marc Coss (2013)": ["photos/pf/marc-coss-2013-2010.jpg", "photos/2009-10-freshman.jpg", "Photo courtesy of the 2010 Spectrum yearbook (freshman team photo)"],
  "Zachary Mubark (2013)": ["photos/pf/zachary-mubark-2013-2010.jpg", "photos/2009-10-freshman.jpg", "Photo courtesy of the 2010 Spectrum yearbook (freshman team photo)"],
  "Alexander Petroulakis (2013)": ["photos/pf/alexander-petroulakis-2013-2010.jpg", "photos/2009-10-freshman.jpg", "Photo courtesy of the 2010 Spectrum yearbook (freshman team photo)"],
  "Libardo Coronado (2013)": ["photos/pf/libardo-coronado-2013-2010.jpg", "photos/2009-10-freshman.jpg", "Photo courtesy of the 2010 Spectrum yearbook (freshman team photo)"],
  "Shayan Zulfiqar (2013)": ["photos/pf/shayan-zulfiqar-2013-2010.jpg", "photos/2009-10-freshman.jpg", "Photo courtesy of the 2010 Spectrum yearbook (freshman team photo)"],
  "Nicholas Pignato (2013)": ["photos/pf/nicholas-pignato-2013-2010.jpg", "photos/2009-10-freshman.jpg", "Photo courtesy of the 2010 Spectrum yearbook (freshman team photo)"],
  "Sam Conrad (2013)": ["photos/pf/sam-conrad-2013-2010.jpg", "photos/2009-10-freshman.jpg", "Photo courtesy of the 2010 Spectrum yearbook (freshman team photo)"],
  "Vaughn Monreal-Berner (2013)": ["photos/pf/vaughn-monreal-berner-2013-2010.jpg", "photos/2009-10-freshman.jpg", "Photo courtesy of the 2010 Spectrum yearbook (freshman team photo)"],
  "Albert Jarrett (2013)": ["photos/pf/albert-jarrett-2013-2010.jpg", "photos/2009-10-freshman.jpg", "Photo courtesy of the 2010 Spectrum yearbook (freshman team photo)"],
  "Cody Inglesby (2013)": ["photos/pf/cody-inglesby-2013-2010.jpg", "photos/2009-10-freshman.jpg", "Photo courtesy of the 2010 Spectrum yearbook (freshman team photo)"],
  "Kyle Mchugh (2013)": ["photos/pf/kyle-mchugh-2013-2010.jpg", "photos/2009-10-freshman.jpg", "Photo courtesy of the 2010 Spectrum yearbook (freshman team photo)"],
  "Bobby Tran (2013)": ["photos/pf/bobby-tran-2013-2010.jpg", "photos/2009-10-freshman.jpg", "Photo courtesy of the 2010 Spectrum yearbook (freshman team photo)"],
  "Dustin Easter (2013)": ["photos/pf/dustin-easter-2013-2010.jpg", "photos/2009-10-freshman.jpg", "Photo courtesy of the 2010 Spectrum yearbook (freshman team photo)"],
  "Andre Spence (2013)": ["photos/pf/andre-spence-2013-2010.jpg", "photos/2009-10-freshman.jpg", "Photo courtesy of the 2010 Spectrum yearbook (freshman team photo)"],
  "Isaiah Gardner (2013)": ["photos/pf/isaiah-gardner-2013-2010.jpg", "photos/2009-10-freshman.jpg", "Photo courtesy of the 2010 Spectrum yearbook (freshman team photo)"],
  "Darntriele Singleton (2013)": ["photos/pf/darntriele-singleton-2013-2010.jpg", "photos/2009-10-freshman.jpg", "Photo courtesy of the 2010 Spectrum yearbook (freshman team photo)"],
  "Jeremy Sifuentes ()": ["photos/pf/jeremy-sifuentes-2010.jpg", "photos/2009-10-jv.jpg", "Photo courtesy of the 2010 Spectrum yearbook (JV team photo)"],
  "Alejandro Coronel ()": ["photos/pf/alejandro-coronel-2010.jpg", "photos/2009-10-jv.jpg", "Photo courtesy of the 2010 Spectrum yearbook (JV team photo)"],
  "Daniel Bembea ()": ["photos/pf/daniel-bembea-2010.jpg", "photos/2009-10-jv.jpg", "Photo courtesy of the 2010 Spectrum yearbook (JV team photo)"],
  "Shayan Aptinfar ()": ["photos/pf/shayan-aptinfar-2010.jpg", "photos/2009-10-jv.jpg", "Photo courtesy of the 2010 Spectrum yearbook (JV team photo)"],
  "Daniel Gassel (2012)": ["photos/pf/daniel-gassel-2012-2010.jpg", "photos/2009-10-jv.jpg", "Photo courtesy of the 2010 Spectrum yearbook (JV team photo)"],
  "Konstantinos Maris ()": ["photos/pf/konstantinos-maris-2010.jpg", "photos/2009-10-jv.jpg", "Photo courtesy of the 2010 Spectrum yearbook (JV team photo)"],
  "Sanchir Bayarsaikhan ()": ["photos/pf/sanchir-bayarsaikhan-2010.jpg", "photos/2009-10-jv.jpg", "Photo courtesy of the 2010 Spectrum yearbook (JV team photo)"],
  "Demir Prasko ()": ["photos/pf/demir-prasko-2010.jpg", "photos/2009-10-jv.jpg", "Photo courtesy of the 2010 Spectrum yearbook (JV team photo)"],
  "Dimitar Toshkov ()": ["photos/pf/dimitar-toshkov-2010.jpg", "photos/2009-10-jv.jpg", "Photo courtesy of the 2010 Spectrum yearbook (JV team photo)"],
  "Zachary Kenney (2012)": ["photos/pf/zachary-kenney-2012-2010.jpg", "photos/2009-10-jv.jpg", "Photo courtesy of the 2010 Spectrum yearbook (JV team photo)"],
  "German Tumanov ()": ["photos/pf/german-tumanov-2010.jpg", "photos/2009-10-jv.jpg", "Photo courtesy of the 2010 Spectrum yearbook (JV team photo)"],
  "Dabin Chen (2011)": ["photos/pf/dabin-chen-2011-2010.jpg", "photos/2009-10-jv.jpg", "Photo courtesy of the 2010 Spectrum yearbook (JV team photo)"],
  "Ameen Salehitezangi (2011)": ["photos/pf/ameen-salehitezangi-2011-2010.jpg", "photos/2009-10-jv.jpg", "Photo courtesy of the 2010 Spectrum yearbook (JV team photo)"],
  "Demetrios Alevizos (2012)": ["photos/pf/demetrios-alevizos-2012-2010.jpg", "photos/2009-10-jv.jpg", "Photo courtesy of the 2010 Spectrum yearbook (JV team photo)"],
  "Jason Enviya ()": ["photos/pf/jason-enviya-2010.jpg", "photos/2009-10-jv.jpg", "Photo courtesy of the 2010 Spectrum yearbook (JV team photo)"],
  "Jacob Miller (2010)": ["photos/pf/jacob-miller-2010-2009.jpg", "photos/2008-09-varsity.jpg", "Photo courtesy of the 2009 Spectrum yearbook (varsity & JV team photo)"],
  "Mir Hussaini ()": ["photos/pf/mir-hussaini-2009.jpg", "photos/2008-09-varsity.jpg", "Photo courtesy of the 2009 Spectrum yearbook (varsity & JV team photo)"],
  "Shinebayer Bumstead (2010)": ["photos/pf/shinebayer-bumstead-2010-2009.jpg", "photos/2008-09-varsity.jpg", "Photo courtesy of the 2009 Spectrum yearbook (varsity & JV team photo)"],
  "Ken Sanchez (2009)": ["photos/pf/ken-sanchez-2009-2009.jpg", "photos/2008-09-varsity.jpg", "Photo courtesy of the 2009 Spectrum yearbook (varsity & JV team photo)"],
  "Andres Osorio ()": ["photos/pf/andres-osorio-2009.jpg", "photos/2008-09-varsity.jpg", "Photo courtesy of the 2009 Spectrum yearbook (varsity & JV team photo)"],
  "Kevin Kalappurayil ()": ["photos/pf/kevin-kalappurayil-2009.jpg", "photos/2008-09-varsity.jpg", "Photo courtesy of the 2009 Spectrum yearbook (varsity & JV team photo)"],
  "Muhammad-Iyaz Cheema ()": ["photos/pf/muhammad-iyaz-cheema-2009.jpg", "photos/2008-09-varsity.jpg", "Photo courtesy of the 2009 Spectrum yearbook (varsity & JV team photo)"],
  "Munaiz Ahmed ()": ["photos/pf/munaiz-ahmed-2009.jpg", "photos/2008-09-varsity.jpg", "Photo courtesy of the 2009 Spectrum yearbook (varsity & JV team photo)"],
  "Micah Simon ()": ["photos/pf/micah-simon-2009.jpg", "photos/2008-09-varsity.jpg", "Photo courtesy of the 2009 Spectrum yearbook (varsity & JV team photo)"],
  "Mustafa Salam ()": ["photos/pf/mustafa-salam-2009.jpg", "photos/2008-09-varsity.jpg", "Photo courtesy of the 2009 Spectrum yearbook (varsity & JV team photo)"],
  "Carlos Rosario (2010)": ["photos/pf/carlos-rosario-2010-2009.jpg", "photos/2008-09-varsity.jpg", "Photo courtesy of the 2009 Spectrum yearbook (varsity & JV team photo)"],
  "Jamal Johnson (2009)": ["photos/pf/jamal-johnson-2009-2009.jpg", "photos/2008-09-varsity.jpg", "Photo courtesy of the 2009 Spectrum yearbook (varsity & JV team photo)"],
  "Joe Mummery ()": ["photos/pf/joe-mummery-2009.jpg", "photos/2008-09-varsity.jpg", "Photo courtesy of the 2009 Spectrum yearbook (varsity & JV team photo)"],
  "Zane Wagner (2011)": ["photos/pf/zane-wagner-2011-2009.jpg", "photos/2008-09-varsity.jpg", "Photo courtesy of the 2009 Spectrum yearbook (varsity & JV team photo)"],
  "Kostandean Kazamias (2010)": ["photos/pf/kostandean-kazamias-2010-2009.jpg", "photos/2008-09-varsity.jpg", "Photo courtesy of the 2009 Spectrum yearbook (varsity & JV team photo)"],
  "Kevin Nguyen ()": ["photos/pf/kevin-nguyen-2009.jpg", "photos/2008-09-varsity.jpg", "Photo courtesy of the 2009 Spectrum yearbook (varsity & JV team photo)"],
  "Ryan Sison (2011)": ["photos/pf/ryan-sison-2011-2009.jpg", "photos/2008-09-varsity.jpg", "Photo courtesy of the 2009 Spectrum yearbook (varsity & JV team photo)"],
  "David Shields (2011)": ["photos/pf/david-shields-2011-2009.jpg", "photos/2008-09-varsity.jpg", "Photo courtesy of the 2009 Spectrum yearbook (varsity & JV team photo)"],
  "Demarcus Curtis ()": ["photos/pf/demarcus-curtis-2009.jpg", "photos/2008-09-varsity.jpg", "Photo courtesy of the 2009 Spectrum yearbook (varsity & JV team photo)"],
  "Steven Morzy (2009)": ["photos/pf/steven-morzy-2009-2009.jpg", "photos/2008-09-varsity.jpg", "Photo courtesy of the 2009 Spectrum yearbook (varsity & JV team photo)"],
  "Andy Pham ()": ["photos/pf/andy-pham-2009.jpg", "photos/2008-09-varsity.jpg", "Photo courtesy of the 2009 Spectrum yearbook (varsity & JV team photo)"],
  "Matthew Goodwin ()": ["photos/pf/matthew-goodwin-2009.jpg", "photos/2008-09-varsity.jpg", "Photo courtesy of the 2009 Spectrum yearbook (varsity & JV team photo)"],
  "Jacob Friedland (2009)": ["photos/pf/jacob-friedland-2009-2009.jpg", "photos/2008-09-varsity.jpg", "Photo courtesy of the 2009 Spectrum yearbook (varsity & JV team photo)"],
  "Matthew Scheler (2009)": ["photos/pf/matthew-scheler-2009-2009.jpg", "photos/2008-09-varsity.jpg", "Photo courtesy of the 2009 Spectrum yearbook (varsity & JV team photo)"],
  "Jeff Kim ()": ["photos/pf/jeff-kim-2009.jpg", "photos/2008-09-varsity.jpg", "Photo courtesy of the 2009 Spectrum yearbook (varsity & JV team photo)"],
  "Damian Gomez (2011)": ["photos/pf/damian-gomez-2011-2009.jpg", "photos/2008-09-varsity.jpg", "Photo courtesy of the 2009 Spectrum yearbook (varsity & JV team photo)"],
  "Omeed Esfahani ()": ["photos/pf/omeed-esfahani-2009.jpg", "photos/2008-09-varsity.jpg", "Photo courtesy of the 2009 Spectrum yearbook (varsity & JV team photo)"],
  "Patrick Conrad (2009)": ["photos/pf/patrick-conrad-2009-2009.jpg", "photos/2008-09-varsity.jpg", "Photo courtesy of the 2009 Spectrum yearbook (varsity & JV team photo)"],
  "Christian Blanco (2012)": ["photos/pf/christian-blanco-2012-2009.jpg", "photos/2008-09-freshman.jpg", "Photo courtesy of the 2009 Spectrum yearbook (freshman team photo)"],
  "Anthony Perez (2012)": ["photos/pf/anthony-perez-2012-2009.jpg", "photos/2008-09-freshman.jpg", "Photo courtesy of the 2009 Spectrum yearbook (freshman team photo)"],
  "Jahangir Hussain (2012)": ["photos/pf/jahangir-hussain-2012-2009.jpg", "photos/2008-09-freshman.jpg", "Photo courtesy of the 2009 Spectrum yearbook (freshman team photo)"],
  "David Iverson (2012)": ["photos/pf/david-iverson-2012-2009.jpg", "photos/2008-09-freshman.jpg", "Photo courtesy of the 2009 Spectrum yearbook (freshman team photo)"],
  "Milan Erturk (2012)": ["photos/pf/milan-erturk-2012-2009.jpg", "photos/2008-09-freshman.jpg", "Photo courtesy of the 2009 Spectrum yearbook (freshman team photo)"],
  "Brandon Mueller (2012)": ["photos/pf/brandon-mueller-2012-2009.jpg", "photos/2008-09-freshman.jpg", "Photo courtesy of the 2009 Spectrum yearbook (freshman team photo)"],
  "Jacob Uyeda (2012)": ["photos/pf/jacob-uyeda-2012-2009.jpg", "photos/2008-09-freshman.jpg", "Photo courtesy of the 2009 Spectrum yearbook (freshman team photo)"],
  "Mitchel Hassim (2012)": ["photos/pf/mitchel-hassim-2012-2009.jpg", "photos/2008-09-freshman.jpg", "Photo courtesy of the 2009 Spectrum yearbook (freshman team photo)"],
  "Norman Schwarkopf (2012)": ["photos/pf/norman-schwarkopf-2012-2009.jpg", "photos/2008-09-freshman.jpg", "Photo courtesy of the 2009 Spectrum yearbook (freshman team photo)"],
  "Alexis Ayala (2012)": ["photos/pf/alexis-ayala-2012-2009.jpg", "photos/2008-09-freshman.jpg", "Photo courtesy of the 2009 Spectrum yearbook (freshman team photo)"],
  "Teddy Jorrin (2012)": ["photos/pf/teddy-jorrin-2012-2009.jpg", "photos/2008-09-freshman.jpg", "Photo courtesy of the 2009 Spectrum yearbook (freshman team photo)"],
  "Ryan Johanson (2012)": ["photos/pf/ryan-johanson-2012-2009.jpg", "photos/2008-09-freshman.jpg", "Photo courtesy of the 2009 Spectrum yearbook (freshman team photo)"],
  "Joe Ramos (2012)": ["photos/pf/joe-ramos-2012-2009.jpg", "photos/2008-09-freshman.jpg", "Photo courtesy of the 2009 Spectrum yearbook (freshman team photo)"],
  "John Wheeler (2012)": ["photos/pf/john-wheeler-2012-2009.jpg", "photos/2008-09-freshman.jpg", "Photo courtesy of the 2009 Spectrum yearbook (freshman team photo)"],
  "Brian Kacynski (2012)": ["photos/pf/brian-kacynski-2012-2009.jpg", "photos/2008-09-freshman.jpg", "Photo courtesy of the 2009 Spectrum yearbook (freshman team photo)"],
  "Frank Ramos (2012)": ["photos/pf/frank-ramos-2012-2009.jpg", "photos/2008-09-freshman.jpg", "Photo courtesy of the 2009 Spectrum yearbook (freshman team photo)"],
  "David Robertson (2008)": ["photos/pf/david-robertson-2008-2008.jpg", "photos/2007-08-varsity.jpg", "Photo courtesy of the 2008 Spectrum yearbook (varsity & JV team photo)"],
  "Anthony Acajosi (2010)": ["photos/pf/anthony-acajosi-2010-2008.jpg", "photos/2007-08-varsity.jpg", "Photo courtesy of the 2008 Spectrum yearbook (varsity & JV team photo)"],
  "Kevin Burnett ()": ["photos/pf/kevin-burnett-2008.jpg", "photos/2007-08-varsity.jpg", "Photo courtesy of the 2008 Spectrum yearbook (varsity & JV team photo)"],
  "Victor Suarez ()": ["photos/pf/victor-suarez-2008.jpg", "photos/2007-08-varsity.jpg", "Photo courtesy of the 2008 Spectrum yearbook (varsity & JV team photo)"],
  "Stephen Robertson (2011)": ["photos/pf/stephen-robertson-2011-2008.jpg", "photos/2007-08-varsity.jpg", "Photo courtesy of the 2008 Spectrum yearbook (varsity & JV team photo)"],
  "David Mummery (2009)": ["photos/pf/david-mummery-2009-2008.jpg", "photos/2007-08-varsity.jpg", "Photo courtesy of the 2008 Spectrum yearbook (varsity & JV team photo)"],
  "Kevin Villanueva (2010)": ["photos/pf/kevin-villanueva-2010-2008.jpg", "photos/2007-08-varsity.jpg", "Photo courtesy of the 2008 Spectrum yearbook (varsity & JV team photo)"],
  "Ali Shariff (2009)": ["photos/pf/ali-shariff-2009-2008.jpg", "photos/2007-08-varsity.jpg", "Photo courtesy of the 2008 Spectrum yearbook (varsity & JV team photo)"],
  "David Gould (2008)": ["photos/pf/david-gould-2008-2008.jpg", "photos/2007-08-varsity.jpg", "Photo courtesy of the 2008 Spectrum yearbook (varsity & JV team photo)"],
  "Robert Hayes ()": ["photos/pf/robert-hayes-2008.jpg", "photos/2007-08-varsity.jpg", "Photo courtesy of the 2008 Spectrum yearbook (varsity & JV team photo)"],
  "Danyal Mukhi (2009)": ["photos/pf/danyal-mukhi-2009-2008.jpg", "photos/2007-08-varsity.jpg", "Photo courtesy of the 2008 Spectrum yearbook (varsity & JV team photo)"],
  "Adam Suljic ()": ["photos/pf/adam-suljic-2008.jpg", "photos/2007-08-varsity.jpg", "Photo courtesy of the 2008 Spectrum yearbook (varsity & JV team photo)"],
  "John Paul Monreal-Berner (2008)": ["photos/pf/john-paul-monreal-berner-2008-2008.jpg", "photos/2007-08-varsity.jpg", "Photo courtesy of the 2008 Spectrum yearbook (varsity & JV team photo)"],
  "Andrew Alsterda (2010)": ["photos/pf/andrew-alsterda-2010-2008.jpg", "photos/2007-08-varsity.jpg", "Photo courtesy of the 2008 Spectrum yearbook (varsity & JV team photo)"],
  "Anes Kuduzovic ()": ["photos/pf/anes-kuduzovic-2008.jpg", "photos/2007-08-varsity.jpg", "Photo courtesy of the 2008 Spectrum yearbook (varsity & JV team photo)"],
  "Nathan Borjas (2010)": ["photos/pf/nathan-borjas-2010-2008.jpg", "photos/2007-08-varsity.jpg", "Photo courtesy of the 2008 Spectrum yearbook (varsity & JV team photo)"],
  "Tim Kosiba (2008)": ["photos/pf/tim-kosiba-2008-2008.jpg", "photos/2007-08-varsity.jpg", "Photo courtesy of the 2008 Spectrum yearbook (varsity & JV team photo)"],
  "Zach Igra (2008)": ["photos/pf/zach-igra-2008-2008.jpg", "photos/2007-08-varsity.jpg", "Photo courtesy of the 2008 Spectrum yearbook (varsity & JV team photo)"],
  "George Lanzourakis (2008)": ["photos/pf/george-lanzourakis-2008-2008.jpg", "photos/2007-08-varsity.jpg", "Photo courtesy of the 2008 Spectrum yearbook (varsity & JV team photo)"],
  "Dimitrios Tripkos (2010)": ["photos/pf/dimitrios-tripkos-2010-2008.jpg", "photos/2007-08-varsity.jpg", "Photo courtesy of the 2008 Spectrum yearbook (varsity & JV team photo)"],
  "Angelos Tripkos (2010)": ["photos/pf/angelos-tripkos-2010-2008.jpg", "photos/2007-08-varsity.jpg", "Photo courtesy of the 2008 Spectrum yearbook (varsity & JV team photo)"],
  "Shawn Afryl (2010)": ["photos/pf/shawn-afryl-2010-2008.jpg", "photos/2007-08-varsity.jpg", "Photo courtesy of the 2008 Spectrum yearbook (varsity & JV team photo)"],
  "William \"Bud\" Hayes (2008)": ["photos/pf/william-hayes-2008-2008.jpg", "photos/2007-08-varsity.jpg", "Photo courtesy of the 2008 Spectrum yearbook (varsity & JV team photo)"],
  "Theodore Kunach (2011)": ["photos/pf/theodore-kunach-2011-2008.jpg", "photos/2007-08-freshman.jpg", "Photo courtesy of the 2008 Spectrum yearbook (freshman team photo)"],
  "James Hayes (2011)": ["photos/pf/james-hayes-2011-2008.jpg", "photos/2007-08-freshman.jpg", "Photo courtesy of the 2008 Spectrum yearbook (freshman team photo)"],
  "Constantine Davros (2011)": ["photos/pf/constantine-davros-2011-2008.jpg", "photos/2007-08-freshman.jpg", "Photo courtesy of the 2008 Spectrum yearbook (freshman team photo)"],
  "Daniel Langer (2011)": ["photos/pf/daniel-langer-2011-2008.jpg", "photos/2007-08-freshman.jpg", "Photo courtesy of the 2008 Spectrum yearbook (freshman team photo)"],
  "Jason Kaatz (2011)": ["photos/pf/jason-kaatz-2011-2008.jpg", "photos/2007-08-freshman.jpg", "Photo courtesy of the 2008 Spectrum yearbook (freshman team photo)"],
  "Matthew Gorski (2011)": ["photos/pf/matthew-gorski-2011-2008.jpg", "photos/2007-08-freshman.jpg", "Photo courtesy of the 2008 Spectrum yearbook (freshman team photo)"],
  "Kevin Tena (2011)": ["photos/pf/kevin-tena-2011-2008.jpg", "photos/2007-08-freshman.jpg", "Photo courtesy of the 2008 Spectrum yearbook (freshman team photo)"],
  "Vishal Piryani (2011)": ["photos/pf/vishal-piryani-2011-2008.jpg", "photos/2007-08-freshman.jpg", "Photo courtesy of the 2008 Spectrum yearbook (freshman team photo)"],
  "David Galimore (2011)": ["photos/pf/david-galimore-2011-2008.jpg", "photos/2007-08-freshman.jpg", "Photo courtesy of the 2008 Spectrum yearbook (freshman team photo)"],
  "Patrick Zelazko (2011)": ["photos/pf/patrick-zelazko-2011-2008.jpg", "photos/2007-08-freshman.jpg", "Photo courtesy of the 2008 Spectrum yearbook (freshman team photo)"],
  "Nicholas Flatley (2011)": ["photos/pf/nicholas-flatley-2011-2008.jpg", "photos/2007-08-freshman.jpg", "Photo courtesy of the 2008 Spectrum yearbook (freshman team photo)"],
  "Bayor Bayarsalkhan (2011)": ["photos/pf/bayor-bayarsalkhan-2011-2008.jpg", "photos/2007-08-freshman.jpg", "Photo courtesy of the 2008 Spectrum yearbook (freshman team photo)"],
  "Kevin Maciuba (2011)": ["photos/pf/kevin-maciuba-2011-2008.jpg", "photos/2007-08-freshman.jpg", "Photo courtesy of the 2008 Spectrum yearbook (freshman team photo)"],
  "Jeremy Dover (2007)": ["photos/pf/jeremy-dover-2007-2005.jpg", "photos/2004-05-varsity.jpg", "Photo courtesy of the 2005 Spectrum yearbook (varsity & JV team photo)"],
  "Martin Christian (2006)": ["photos/pf/martin-christian-2006-2005.jpg", "photos/2004-05-varsity.jpg", "Photo courtesy of the 2005 Spectrum yearbook (varsity & JV team photo)"],
  "Alex Ronning (2007)": ["photos/pf/alex-ronning-2007-2005.jpg", "photos/2004-05-varsity.jpg", "Photo courtesy of the 2005 Spectrum yearbook (varsity & JV team photo)"],
  "Aaron Friedman ()": ["photos/pf/aaron-friedman-2005.jpg", "photos/2004-05-varsity.jpg", "Photo courtesy of the 2005 Spectrum yearbook (varsity & JV team photo)"],
  "Emily Anderson (2007)": ["photos/pf/emily-anderson-2007-2005.jpg", "photos/2004-05-varsity.jpg", "Photo courtesy of the 2005 Spectrum yearbook (varsity & JV team photo)"],
  "Jon Eng (2006)": ["photos/pf/jon-eng-2006-2005.jpg", "photos/2004-05-varsity.jpg", "Photo courtesy of the 2005 Spectrum yearbook (varsity & JV team photo)"],
  "Marc Klein (2005)": ["photos/pf/marc-klein-2005-2003c.jpg", "photos/2002-03-varsity-color.jpg", "Photo courtesy of Sergio Alzate (2002-03 varsity team photo)"],
  "Wesley Chow ()": ["photos/pf/wesley-chow-2005.jpg", "photos/2004-05-varsity.jpg", "Photo courtesy of the 2005 Spectrum yearbook (varsity & JV team photo)"],
  "Teddy Kupiec ()": ["photos/pf/teddy-kupiec-2005.jpg", "photos/2004-05-varsity.jpg", "Photo courtesy of the 2005 Spectrum yearbook (varsity & JV team photo)"],
  "Raanan Simand ()": ["photos/pf/raanan-simand-2005.jpg", "photos/2004-05-varsity.jpg", "Photo courtesy of the 2005 Spectrum yearbook (varsity & JV team photo)"],
  "Dallas Monreal-Berner (2006)": ["photos/pf/dallas-monreal-berner-2006-b.jpg", "photos/2003-04-varsity.jpg", "Photo courtesy of the 2004 Spectrum yearbook (varsity & JV team photo)"],
  "Kevin Hogan (2007)": ["photos/pf/kevin-hogan-2007-2005.jpg", "photos/2004-05-varsity.jpg", "Photo courtesy of the 2005 Spectrum yearbook (varsity & JV team photo)"],
  "John Alsterda (2006)": ["photos/pf/john-alsterda-2006-2005.jpg", "photos/2004-05-varsity.jpg", "Photo courtesy of the 2005 Spectrum yearbook (varsity & JV team photo)"],
  "Jordan Rothstein ()": ["photos/pf/jordan-rothstein-2003c.jpg", "photos/2002-03-varsity-color.jpg", "Photo courtesy of Sergio Alzate (2002-03 varsity team photo)"],
  "Lewis Hutchinson (2005)": ["photos/pf/lewis-hutchinson-2005.jpg", "photos/2004-05-varsity.jpg", "Photo courtesy of the 2005 Spectrum yearbook (varsity & JV team photo)"],
  "Marty Gould (2005)": ["photos/pf/marty-gould-2005-2003c.jpg", "photos/2002-03-varsity-color.jpg", "Photo courtesy of Sergio Alzate (2002-03 varsity team photo)"],
  "David Nejad ()": ["photos/pf/david-nejad-2005.jpg", "photos/2004-05-varsity.jpg", "Photo courtesy of the 2005 Spectrum yearbook (varsity & JV team photo)"],
  "Usman Khan ()": ["photos/pf/usman-khan-2005.jpg", "photos/2004-05-varsity.jpg", "Photo courtesy of the 2005 Spectrum yearbook (varsity & JV team photo)"],
  "Max Estes (2005)": ["photos/pf/max-estes-2005-2005.jpg", "photos/2004-05-varsity.jpg", "Photo courtesy of the 2005 Spectrum yearbook (varsity & JV team photo)"],
  "Tommy Maddex (2005)": ["photos/pf/tommy-maddex-2005-2005.jpg", "photos/2004-05-varsity.jpg", "Photo courtesy of the 2005 Spectrum yearbook (varsity & JV team photo)"],
  "Ioan Cardos ()": ["photos/pf/ioan-cardos-2005.jpg", "photos/2004-05-varsity.jpg", "Photo courtesy of the 2005 Spectrum yearbook (varsity & JV team photo)"],
  "Dan Howe (2007)": ["photos/pf/dan-howe-2007-2005.jpg", "photos/2004-05-varsity.jpg", "Photo courtesy of the 2005 Spectrum yearbook (varsity & JV team photo)"],
  "Olzvoi Barkhas (2008)": ["photos/pf/olzvoi-barkhas-2008-2005.jpg", "photos/2004-05-freshman.jpg", "Photo courtesy of the 2005 Spectrum yearbook (freshman team photo)"],
  "Kenny Ivanovic (2008)": ["photos/pf/kenny-ivanovic-2008-2005.jpg", "photos/2004-05-freshman.jpg", "Photo courtesy of the 2005 Spectrum yearbook (freshman team photo)"],
  "Anthony Calomino (2008)": ["photos/pf/anthony-calomino-2008-2005.jpg", "photos/2004-05-freshman.jpg", "Photo courtesy of the 2005 Spectrum yearbook (freshman team photo)"],
  "Kevin Alsterda (2008)": ["photos/pf/kevin-alsterda-2008-2005.jpg", "photos/2004-05-freshman.jpg", "Photo courtesy of the 2005 Spectrum yearbook (freshman team photo)"],
  "Paul Dankha (2008)": ["photos/pf/paul-dankha-2008-2005.jpg", "photos/2004-05-freshman.jpg", "Photo courtesy of the 2005 Spectrum yearbook (freshman team photo)"],
  "Ben Gould (2008)": ["photos/pf/ben-gould-2008-2005.jpg", "photos/2004-05-freshman.jpg", "Photo courtesy of the 2005 Spectrum yearbook (freshman team photo)"],
  "Kyle Nakawatase (2008)": ["photos/pf/kyle-nakawatase-2008-2005.jpg", "photos/2004-05-freshman.jpg", "Photo courtesy of the 2005 Spectrum yearbook (freshman team photo)"],
  "David Zaia (2008)": ["photos/pf/david-zaia-2008-2005.jpg", "photos/2004-05-freshman.jpg", "Photo courtesy of the 2005 Spectrum yearbook (freshman team photo)"],
  "Justin Ghofrani (2008)": ["photos/pf/justin-ghofrani-2008-2005.jpg", "photos/2004-05-freshman.jpg", "Photo courtesy of the 2005 Spectrum yearbook (freshman team photo)"],
  "George Fourkas (2008)": ["photos/pf/george-fourkas-2008-2005.jpg", "photos/2004-05-freshman.jpg", "Photo courtesy of the 2005 Spectrum yearbook (freshman team photo)"],
  "George Yonan (2008)": ["photos/pf/george-yonan-2008-2005.jpg", "photos/2004-05-freshman.jpg", "Photo courtesy of the 2005 Spectrum yearbook (freshman team photo)"],
  "Matt Flores (2008)": ["photos/pf/matt-flores-2008-2005.jpg", "photos/2004-05-freshman.jpg", "Photo courtesy of the 2005 Spectrum yearbook (freshman team photo)"],
  "Daniel Krueger (2008)": ["photos/pf/daniel-krueger-2008-2005.jpg", "photos/2004-05-freshman.jpg", "Photo courtesy of the 2005 Spectrum yearbook (freshman team photo)"],
  "Michael Sanders (2008)": ["photos/pf/michael-sanders-2008-2005.jpg", "photos/2004-05-freshman.jpg", "Photo courtesy of the 2005 Spectrum yearbook (freshman team photo)"],
  "Kevin Brooks (2008)": ["photos/pf/kevin-brooks-2008-2005.jpg", "photos/2004-05-freshman.jpg", "Photo courtesy of the 2005 Spectrum yearbook (freshman team photo)"],
  "Wade Wicker (2008)": ["photos/pf/wade-wicker-2008-2005.jpg", "photos/2004-05-freshman.jpg", "Photo courtesy of the 2005 Spectrum yearbook (freshman team photo)"],
  "Ibrahim Khan (2008)": ["photos/pf/ibrahim-khan-2008-2005.jpg", "photos/2004-05-freshman.jpg", "Photo courtesy of the 2005 Spectrum yearbook (freshman team photo)"],
  "Henry Estes (2008)": ["photos/pf/henry-estes-2008-2005.jpg", "photos/2004-05-freshman.jpg", "Photo courtesy of the 2005 Spectrum yearbook (freshman team photo)"],
  "Stephen Park (2005)": ["photos/pf/stephen-park-2005-2004.jpg", "photos/2003-04-varsity.jpg", "Photo courtesy of the 2004 Spectrum yearbook (varsity & JV team photo)"],
  "Zachary Zuckerman (2005)": ["photos/pf/zachary-zuckerman-2005-2004.jpg", "photos/2003-04-varsity.jpg", "Photo courtesy of the 2004 Spectrum yearbook (varsity & JV team photo)"],
  "Brian McGovern (2004)": ["photos/pf/brian-mcgovern-2004-2004.jpg", "photos/2003-04-varsity.jpg", "Photo courtesy of the 2004 Spectrum yearbook (varsity & JV team photo)"],
  "Edward \"EJ\" Rouzin-Moy ()": ["photos/pf/edward-ej-rouzin-moy-2003c.jpg", "photos/2002-03-varsity-color.jpg", "Photo courtesy of Sergio Alzate (2002-03 varsity team photo)"],
  "Vlad Bezuyevskiy (2004)": ["photos/pf/vlad-bezuyevskiy-2004-2003c.jpg", "photos/2002-03-varsity-color.jpg", "Photo courtesy of Sergio Alzate (2002-03 varsity team photo)"],
  "Jack Gould (2004)": ["photos/pf/jack-gould-2004-2003c.jpg", "photos/2002-03-varsity-color.jpg", "Photo courtesy of Sergio Alzate (2002-03 varsity team photo)"],
  "Marc Javanshad (2004)": ["photos/pf/marc-javanshad-2004-2003c.jpg", "photos/2002-03-varsity-color.jpg", "Photo courtesy of Sergio Alzate (2002-03 varsity team photo)"],
  "Min Hong ()": ["photos/pf/min-hong-2004.jpg", "photos/2003-04-varsity.jpg", "Photo courtesy of the 2004 Spectrum yearbook (varsity & JV team photo)"],
  "David Lee (2004)": ["photos/pf/david-lee-2004-2003c.jpg", "photos/2002-03-varsity-color.jpg", "Photo courtesy of Sergio Alzate (2002-03 varsity team photo)"],
  "Shaun Ralph ()": ["photos/pf/shaun-ralph-2004.jpg", "photos/2003-04-varsity.jpg", "Photo courtesy of the 2004 Spectrum yearbook (varsity & JV team photo)"],
  "Iqbal Shariff (2004)": ["photos/pf/iqbal-shariff-2004-2004.jpg", "photos/2003-04-varsity.jpg", "Photo courtesy of the 2004 Spectrum yearbook (varsity & JV team photo)"],
  "Chris Grigoriou ()": ["photos/pf/chris-grigoriou-2004.jpg", "photos/2003-04-varsity.jpg", "Photo courtesy of the 2004 Spectrum yearbook (varsity & JV team photo)"],
  "Adrian Slemmons (2004)": ["photos/pf/adrian-slemmons-2004-2004.jpg", "photos/2003-04-varsity.jpg", "Photo courtesy of the 2004 Spectrum yearbook (varsity & JV team photo)"],
  "Anthony Hernandez ()": ["photos/pf/anthony-hernandez-2004.jpg", "photos/2003-04-varsity.jpg", "Photo courtesy of the 2004 Spectrum yearbook (varsity & JV team photo)"],
  "Bernhard Ralph (2006)": ["photos/pf/bernhard-ralph-2006-2004.jpg", "photos/2003-04-varsity.jpg", "Photo courtesy of the 2004 Spectrum yearbook (varsity & JV team photo)"],
  "John Davis ()": ["photos/pf/john-davis-2004.jpg", "photos/2003-04-varsity.jpg", "Photo courtesy of the 2004 Spectrum yearbook (varsity & JV team photo)"],
  "Josh Solomon ()": ["photos/pf/josh-solomon-2004.jpg", "photos/2003-04-varsity.jpg", "Photo courtesy of the 2004 Spectrum yearbook (varsity & JV team photo)"],
  "Jeremy Klein (2007)": ["photos/pf/jeremy-klein-2007-2004.jpg", "photos/2003-04-freshman.jpg", "Photo courtesy of the 2004 Spectrum yearbook (freshman team photo)"],
  "Rich Karpushka (2007)": ["photos/pf/rich-karpushka-2007-2004.jpg", "photos/2003-04-freshman.jpg", "Photo courtesy of the 2004 Spectrum yearbook (freshman team photo)"],
  "Salem Husary (2007)": ["photos/pf/salem-husary-2007-2004.jpg", "photos/2003-04-freshman.jpg", "Photo courtesy of the 2004 Spectrum yearbook (freshman team photo)"],
  "Thomas Dugan (2007)": ["photos/pf/thomas-dugan-2007-2004.jpg", "photos/2003-04-freshman.jpg", "Photo courtesy of the 2004 Spectrum yearbook (freshman team photo)"],
  "Kitcack Park (2007)": ["photos/pf/kitcack-park-2007-2004.jpg", "photos/2003-04-freshman.jpg", "Photo courtesy of the 2004 Spectrum yearbook (freshman team photo)"],
  "Neal Richardson (2007)": ["photos/pf/neal-richardson-2007-2004.jpg", "photos/2003-04-freshman.jpg", "Photo courtesy of the 2004 Spectrum yearbook (freshman team photo)"],
  "Simon Pasia (2007)": ["photos/pf/simon-pasia-2007-2004.jpg", "photos/2003-04-freshman.jpg", "Photo courtesy of the 2004 Spectrum yearbook (freshman team photo)"],
  "Chris Hernandez (2007)": ["photos/pf/chris-hernandez-2007-2004.jpg", "photos/2003-04-freshman.jpg", "Photo courtesy of the 2004 Spectrum yearbook (freshman team photo)"],
  "Gourav Auluck (2007)": ["photos/pf/gourav-auluck-2007-2004.jpg", "photos/2003-04-freshman.jpg", "Photo courtesy of the 2004 Spectrum yearbook (freshman team photo)"],
  "Christopher Davis (2007)": ["photos/pf/christopher-davis-2007-2004.jpg", "photos/2003-04-freshman.jpg", "Photo courtesy of the 2004 Spectrum yearbook (freshman team photo)"],
  "Phil Trinh (2007)": ["photos/pf/phil-trinh-2007-2004.jpg", "photos/2003-04-freshman.jpg", "Photo courtesy of the 2004 Spectrum yearbook (freshman team photo)"],
  "Ben Shabad (2005)": ["photos/pf/ben-shabad-2005-2003c.jpg", "photos/2002-03-varsity-color.jpg", "Photo courtesy of Sergio Alzate (2002-03 varsity team photo)"],
  "Robert Finnerman ()": ["photos/pf/robert-finnerman-2003c.jpg", "photos/2002-03-varsity-color.jpg", "Photo courtesy of Sergio Alzate (2002-03 varsity team photo)"],
  "Rendell Padilla (2003)": ["photos/pf/rendell-padilla-2003-2003c.jpg", "photos/2002-03-varsity-color.jpg", "Photo courtesy of Sergio Alzate (2002-03 varsity team photo)"],
  "Dan Carnow ()": ["photos/pf/dan-carnow-2003c.jpg", "photos/2002-03-varsity-color.jpg", "Photo courtesy of Sergio Alzate (2002-03 varsity team photo)"],
  "Eric Courtney (2004)": ["photos/pf/eric-courtney-2004-2003c.jpg", "photos/2002-03-varsity-color.jpg", "Photo courtesy of Sergio Alzate (2002-03 varsity team photo)"],
  "Aaron Bendel (2003)": ["photos/pf/aaron-bendel-2003-2003c.jpg", "photos/2002-03-varsity-color.jpg", "Photo courtesy of Sergio Alzate (2002-03 varsity team photo)"],
  "James Ralph (2003)": ["photos/pf/james-ralph-2003-2003c.jpg", "photos/2002-03-varsity-color.jpg", "Photo courtesy of Sergio Alzate (2002-03 varsity team photo)"],
  "Shabbaz Ahmed (2003)": ["photos/pf/shabbaz-ahmed-2003-2003c.jpg", "photos/2002-03-varsity-color.jpg", "Photo courtesy of Sergio Alzate (2002-03 varsity team photo)"],
  "Dino Kalabogias (2003)": ["photos/pf/dino-kalabogias-2003-2003c.jpg", "photos/2002-03-varsity-color.jpg", "Photo courtesy of Sergio Alzate (2002-03 varsity team photo)"],
  "Sergio Alzate (2003)": ["photos/pf/sergio-alzate-2003-2003c.jpg", "photos/2002-03-varsity-color.jpg", "Photo courtesy of Sergio Alzate (2002-03 varsity team photo)"],
  "Jesus Colon (2003)": ["photos/pf/jesus-colon-2003-2003c.jpg", "photos/2002-03-varsity-color.jpg", "Photo courtesy of Sergio Alzate (2002-03 varsity team photo)"],
  "Adil Kolovic (2003)": ["photos/pf/adil-kolovic-2003-2003c.jpg", "photos/2002-03-varsity-color.jpg", "Photo courtesy of Sergio Alzate (2002-03 varsity team photo)"],
  "Sean Finnerman (2003)": ["photos/pf/sean-finnerman-2003-2003c.jpg", "photos/2002-03-varsity-color.jpg", "Photo courtesy of Sergio Alzate (2002-03 varsity team photo)"],
  "Steve VanderPorten (2005)": ["photos/pf/steve-vanderporten-2005-2003.jpg", "photos/2002-03-jv.jpg", "Photo courtesy of the 2003 Spectrum yearbook (JV team photo)"],
  "Steven Janossy ()": ["photos/pf/steven-janossy-2003.jpg", "photos/2002-03-jv.jpg", "Photo courtesy of the 2003 Spectrum yearbook (JV team photo)"],
  "Bart Williams ()": ["photos/pf/bart-williams-2003.jpg", "photos/2002-03-jv.jpg", "Photo courtesy of the 2003 Spectrum yearbook (JV team photo)"],
  "Andrey Melikhov ()": ["photos/pf/andrey-melikhov-2003.jpg", "photos/2002-03-jv.jpg", "Photo courtesy of the 2003 Spectrum yearbook (JV team photo)"],
  "Steven Stein (2003)": ["photos/pf/steven-stein-2003-2003.jpg", "photos/2002-03-jv.jpg", "Photo courtesy of the 2003 Spectrum yearbook (JV team photo)"],
  "Sergie Grebenschikov ()": ["photos/pf/sergie-grebenschikov-2003.jpg", "photos/2002-03-jv.jpg", "Photo courtesy of the 2003 Spectrum yearbook (JV team photo)"],
  "Michael Flannery (2006)": ["photos/pf/michael-flannery-2006-2003.jpg", "photos/2002-03-freshman.jpg", "Photo courtesy of the 2003 Spectrum yearbook (freshman team photo)"],
  "Benjamin Sun (2006)": ["photos/pf/benjamin-sun-2006-2003.jpg", "photos/2002-03-freshman.jpg", "Photo courtesy of the 2003 Spectrum yearbook (freshman team photo)"],
  "Johnny Joseph (2006)": ["photos/pf/johnny-joseph-2006-2003.jpg", "photos/2002-03-freshman.jpg", "Photo courtesy of the 2003 Spectrum yearbook (freshman team photo)"],
  "Matthew Goeber (2006)": ["photos/pf/matthew-goeber-2006-2003.jpg", "photos/2002-03-freshman.jpg", "Photo courtesy of the 2003 Spectrum yearbook (freshman team photo)"],
  "Mohsin Fazil (2006)": ["photos/pf/mohsin-fazil-2006-2003.jpg", "photos/2002-03-freshman.jpg", "Photo courtesy of the 2003 Spectrum yearbook (freshman team photo)"],
  "Marek Rzepka (2006)": ["photos/pf/marek-rzepka-2006-2003.jpg", "photos/2002-03-freshman.jpg", "Photo courtesy of the 2003 Spectrum yearbook (freshman team photo)"],
  "Frank Marchman (2006)": ["photos/pf/frank-marchman-2006-2003.jpg", "photos/2002-03-freshman.jpg", "Photo courtesy of the 2003 Spectrum yearbook (freshman team photo)"],
  "Michael Poloz (2006)": ["photos/pf/michael-poloz-2006-2003.jpg", "photos/2002-03-freshman.jpg", "Photo courtesy of the 2003 Spectrum yearbook (freshman team photo)"],
  "Anthony Heard (2006)": ["photos/pf/anthony-heard-2006-2003.jpg", "photos/2002-03-freshman.jpg", "Photo courtesy of the 2003 Spectrum yearbook (freshman team photo)"],
  "Chris Kimura (2002)": ["photos/pf/chris-kimura-2002-2002.jpg", "photos/2001-02-varsity.jpg", "Photo courtesy of the 2002 Spectrum yearbook (varsity team photo)"],
  "Ryan Brkljacic (2004)": ["photos/pf/ryan-brkljacic-2004-2002.jpg", "photos/2001-02-varsity.jpg", "Photo courtesy of the 2002 Spectrum yearbook (varsity team photo)"],
  "Dan Poloz (2002)": ["photos/pf/dan-poloz-2002-2002.jpg", "photos/2001-02-varsity.jpg", "Photo courtesy of the 2002 Spectrum yearbook (varsity team photo)"],
  "Damien Kulikowski (2004)": ["photos/pf/damien-kulikowski-2004-2002.jpg", "photos/2001-02-varsity.jpg", "Photo courtesy of the 2002 Spectrum yearbook (varsity team photo)"],
  "Larry Masarsky (2002)": ["photos/pf/larry-masarsky-2002-2002.jpg", "photos/2001-02-varsity.jpg", "Photo courtesy of the 2002 Spectrum yearbook (varsity team photo)"],
  "Jeff Elster ()": ["photos/pf/jeff-elster-2002.jpg", "photos/2001-02-jv.jpg", "Photo courtesy of the 2002 Spectrum yearbook (JV team photo)"],
  "Jon Levine (2004)": ["photos/pf/jon-levine-2004-2002.jpg", "photos/2001-02-jv.jpg", "Photo courtesy of the 2002 Spectrum yearbook (JV team photo)"],
  "Chris Matsus ()": ["photos/pf/chris-matsus-2002.jpg", "photos/2001-02-jv.jpg", "Photo courtesy of the 2002 Spectrum yearbook (JV team photo)"],
  "Charlie Gockenbach ()": ["photos/pf/charlie-gockenbach-2002.jpg", "photos/2001-02-jv.jpg", "Photo courtesy of the 2002 Spectrum yearbook (JV team photo)"],
  "David Van Roeyen-Warda ()": ["photos/pf/david-van-roeyen-warda-2002.jpg", "photos/2001-02-jv.jpg", "Photo courtesy of the 2002 Spectrum yearbook (JV team photo)"],
  "Samir Bektasevic (2004)": ["photos/pf/samir-bektasevic-2004-2002.jpg", "photos/2001-02-jv.jpg", "Photo courtesy of the 2002 Spectrum yearbook (JV team photo)"],
  "Mike Artemchik ()": ["photos/pf/mike-artemchik-2002.jpg", "photos/2001-02-jv.jpg", "Photo courtesy of the 2002 Spectrum yearbook (JV team photo)"],
  "Charlie Piasny (2004)": ["photos/pf/charlie-piasny-2004-2002.jpg", "photos/2001-02-jv.jpg", "Photo courtesy of the 2002 Spectrum yearbook (JV team photo)"],
  "George Michael ()": ["photos/pf/george-michael-2002.jpg", "photos/2001-02-jv.jpg", "Photo courtesy of the 2002 Spectrum yearbook (JV team photo)"],
  "Jon Kollath (2005)": ["photos/pf/jon-kollath-2005-2002.jpg", "photos/2001-02-freshman.jpg", "Photo courtesy of the 2002 Spectrum yearbook (freshman team photo)"],
  "Jorge Lopez (2005)": ["photos/pf/jorge-lopez-2005-2002.jpg", "photos/2001-02-freshman.jpg", "Photo courtesy of the 2002 Spectrum yearbook (freshman team photo)"],
  "Kevin Kambool (2005)": ["photos/pf/kevin-kambool-2005-2002.jpg", "photos/2001-02-freshman.jpg", "Photo courtesy of the 2002 Spectrum yearbook (freshman team photo)"],
  "Alex Sacha (2005)": ["photos/pf/alex-sacha-2005-2002.jpg", "photos/2001-02-freshman.jpg", "Photo courtesy of the 2002 Spectrum yearbook (freshman team photo)"],
  "Bryan Gartner (2005)": ["photos/pf/bryan-gartner-2005-2002.jpg", "photos/2001-02-freshman.jpg", "Photo courtesy of the 2002 Spectrum yearbook (freshman team photo)"],
  "Michael Chon (2005)": ["photos/pf/michael-chon-2005-2002.jpg", "photos/2001-02-freshman.jpg", "Photo courtesy of the 2002 Spectrum yearbook (freshman team photo)"],
  "Elliott Sang (2005)": ["photos/pf/elliott-sang-2005-2002.jpg", "photos/2001-02-freshman.jpg", "Photo courtesy of the 2002 Spectrum yearbook (freshman team photo)"],
  "Timothy Gates (2005)": ["photos/pf/timothy-gates-2005-2002.jpg", "photos/2001-02-freshman.jpg", "Photo courtesy of the 2002 Spectrum yearbook (freshman team photo)"],
  "Tim O'Reilly (2005)": ["photos/pf/tim-o-reilly-2005-2002.jpg", "photos/2001-02-freshman.jpg", "Photo courtesy of the 2002 Spectrum yearbook (freshman team photo)"],
  "Chris Toy (2005)": ["photos/pf/chris-toy-2005-2002.jpg", "photos/2001-02-freshman.jpg", "Photo courtesy of the 2002 Spectrum yearbook (freshman team photo)"],
  "Shehzad Lakhani (2005)": ["photos/pf/shehzad-lakhani-2005-2002.jpg", "photos/2001-02-freshman.jpg", "Photo courtesy of the 2002 Spectrum yearbook (freshman team photo)"],
  "Robert Pocztowski (2005)": ["photos/pf/robert-pocztowski-2005-2002.jpg", "photos/2001-02-freshman.jpg", "Photo courtesy of the 2002 Spectrum yearbook (freshman team photo)"],
  "Sandor Nagyivan (2005)": ["photos/pf/sandor-nagyivan-2005-2002.jpg", "photos/2001-02-freshman.jpg", "Photo courtesy of the 2002 Spectrum yearbook (freshman team photo)"],
  "Nicholas Jacobucci (2003)": ["photos/pf/nicholas-jacobucci-2003-2001.jpg", "photos/2000-01-varsity.jpg", "Photo courtesy of the 2001 Spectrum yearbook (varsity & JV team photo)"],
  "Gary Kachaturian ()": ["photos/pf/gary-kachaturian-2001.jpg", "photos/2000-01-varsity.jpg", "Photo courtesy of the 2001 Spectrum yearbook (varsity & JV team photo)"],
  "David Hawk (2003)": ["photos/pf/david-hawk-2003-2001.jpg", "photos/2000-01-varsity.jpg", "Photo courtesy of the 2001 Spectrum yearbook (varsity & JV team photo)"],
  "Michael Holmes (2003)": ["photos/pf/michael-holmes-2003-2001.jpg", "photos/2000-01-varsity.jpg", "Photo courtesy of the 2001 Spectrum yearbook (varsity & JV team photo)"],
  "Art Zygmun (1982)": ["photos/pf/art-zygmun-1982-1982.jpg", "photos/1981-82-zygmun.jpg", "Photo courtesy of the 1982 Spectrum yearbook (\"Art Zygmun wrestles to victory\")"],
  "Tim Horvath (2002)": ["photos/pf/tim-horvath-2002-b.jpg", "photos/2000-01-varsity.jpg", "Photo courtesy of the 2001 Spectrum yearbook (varsity & JV team photo)"],
  "Nick Pizzolato (2003)": ["photos/pf/nick-pizzolato-2003-2001.jpg", "photos/2000-01-varsity.jpg", "Photo courtesy of the 2001 Spectrum yearbook (varsity & JV team photo)"],
  "Chris Neitlich (2003)": ["photos/pf/chris-neitlich-2003-2001.jpg", "photos/2000-01-varsity.jpg", "Photo courtesy of the 2001 Spectrum yearbook (varsity & JV team photo)"],
  "Kyle Kozlowski (2001)": ["photos/pf/kyle-kozlowski-2001-2001.jpg", "photos/2000-01-varsity.jpg", "Photo courtesy of the 2001 Spectrum yearbook (varsity & JV team photo)"],
  "Artem Boldetskiy (2001)": ["photos/pf/artem-boldetskiy-2001-2001.jpg", "photos/2000-01-varsity.jpg", "Photo courtesy of the 2001 Spectrum yearbook (varsity & JV team photo)"],
  "Matthew Petra (2001)": ["photos/pf/matthew-petra-2001-2001.jpg", "photos/2000-01-varsity.jpg", "Photo courtesy of the 2001 Spectrum yearbook (varsity & JV team photo)"],
  "Cory Freeman (2003)": ["photos/pf/cory-freeman-2003-2001.jpg", "photos/2000-01-varsity.jpg", "Photo courtesy of the 2001 Spectrum yearbook (varsity & JV team photo)"],
  "Wayne Westby (2004)": ["photos/pf/wayne-westby-2004-2001.jpg", "photos/2000-01-freshman.jpg", "Photo courtesy of the 2001 Spectrum yearbook (freshman team photo)"],
  "Garret Kozlowski ()": ["photos/pf/garret-kozlowski-2001.jpg", "photos/2000-01-freshman.jpg", "Photo courtesy of the 2001 Spectrum yearbook (freshman team photo)"],
  "Jason Sachs (2004)": ["photos/pf/jason-sachs-2004-2001.jpg", "photos/2000-01-freshman.jpg", "Photo courtesy of the 2001 Spectrum yearbook (freshman team photo)"],
  "Joey Galambos ()": ["photos/pf/joey-galambos-2001.jpg", "photos/2000-01-freshman.jpg", "Photo courtesy of the 2001 Spectrum yearbook (freshman team photo)"],
  "Patrick Nikodem (2004)": ["photos/pf/patrick-nikodem-2004-2001.jpg", "photos/2000-01-freshman.jpg", "Photo courtesy of the 2001 Spectrum yearbook (freshman team photo)"],
  "Kevin Borkenhagen (2004)": ["photos/pf/kevin-borkenhagen-2004-2001.jpg", "photos/2000-01-freshman.jpg", "Photo courtesy of the 2001 Spectrum yearbook (freshman team photo)"],
  "Othon Gomez (2004)": ["photos/pf/othon-gomez-2004-2001.jpg", "photos/2000-01-freshman.jpg", "Photo courtesy of the 2001 Spectrum yearbook (freshman team photo)"],
  "Patrick Dogiakos (2004)": ["photos/pf/patrick-dogiakos-2004-2001.jpg", "photos/2000-01-freshman.jpg", "Photo courtesy of the 2001 Spectrum yearbook (freshman team photo)"],
  "Greg Saraceno (2004)": ["photos/pf/greg-saraceno-2004-2001.jpg", "photos/2000-01-freshman.jpg", "Photo courtesy of the 2001 Spectrum yearbook (freshman team photo)"],
  "Sherley Delma (2004)": ["photos/pf/sherley-delma-2004-2001.jpg", "photos/2000-01-freshman.jpg", "Photo courtesy of the 2001 Spectrum yearbook (freshman team photo)"],
  "Michael Johanson (2004)": ["photos/pf/michael-johanson-2004-2001.jpg", "photos/2000-01-freshman.jpg", "Photo courtesy of the 2001 Spectrum yearbook (freshman team photo)"],
  "Andrew Johnson (2004)": ["photos/pf/andrew-johnson-2004-2001.jpg", "photos/2000-01-freshman.jpg", "Photo courtesy of the 2001 Spectrum yearbook (freshman team photo)"],
  "Adrian Briones ()": ["photos/pf/adrian-briones-2001.jpg", "photos/2000-01-freshman.jpg", "Photo courtesy of the 2001 Spectrum yearbook (freshman team photo)"],
  "Sarum Azul (2003)": ["photos/pf/sarum-azul-2003-2000.jpg", "photos/1999-00-freshman.jpg", "Photo courtesy of the 2000 Spectrum yearbook (freshman team photo)"],
  "Kevin Henrick (2003)": ["photos/pf/kevin-henrick-2003-2000.jpg", "photos/1999-00-freshman.jpg", "Photo courtesy of the 2000 Spectrum yearbook (freshman team photo)"],
  "Lenny Hong (2003)": ["photos/pf/lenny-hong-2003-2000.jpg", "photos/1999-00-freshman.jpg", "Photo courtesy of the 2000 Spectrum yearbook (freshman team photo)"],
  "Steve Sarangay (2003)": ["photos/pf/steve-sarangay-2003-2000.jpg", "photos/1999-00-freshman.jpg", "Photo courtesy of the 2000 Spectrum yearbook (freshman team photo)"],
  "Eric Haizel (2003)": ["photos/pf/eric-haizel-2003-2000.jpg", "photos/1999-00-freshman.jpg", "Photo courtesy of the 2000 Spectrum yearbook (freshman team photo)"],
  "Jeremy Kawakami ()": ["photos/pf/jeremy-kawakami-1999.jpg", "photos/1998-99-varsity.jpg", "Photo courtesy of the 1999 Spectrum yearbook (varsity team photo)"],
  "Jimmy Lochner (1999)": ["photos/pf/jimmy-lochner-1999-1999.jpg", "photos/1998-99-varsity.jpg", "Photo courtesy of the 1999 Spectrum yearbook (varsity team photo)"],
  "Julio Adrian Aponte (2000)": ["photos/pf/julio-adrian-aponte-2000-b.jpg", "photos/1998-99-varsity.jpg", "Photo courtesy of the 1999 Spectrum yearbook (varsity team photo)"],
  "Slava Medvin (1999)": ["photos/pf/slava-medvin-1999-1999.jpg", "photos/1998-99-varsity.jpg", "Photo courtesy of the 1999 Spectrum yearbook (varsity team photo)"],
  "Jarrett Spiegel (1999)": ["photos/pf/jarrett-spiegel-1999-1999.jpg", "photos/1998-99-varsity.jpg", "Photo courtesy of the 1999 Spectrum yearbook (varsity team photo)"],
  "Matt Iles (2000)": ["photos/pf/matt-iles-2000-1999.jpg", "photos/1998-99-varsity.jpg", "Photo courtesy of the 1999 Spectrum yearbook (varsity team photo)"],
  "Joe Ravenna (1999)": ["photos/pf/joe-ravenna-1999-1999.jpg", "photos/1998-99-varsity.jpg", "Photo courtesy of the 1999 Spectrum yearbook (varsity team photo)"],
  "Chris Jordan (1999)": ["photos/pf/chris-jordan-1999-1999.jpg", "photos/1998-99-varsity.jpg", "Photo courtesy of the 1999 Spectrum yearbook (varsity team photo)"],
  "Dave Brodsky (1999)": ["photos/pf/dave-brodsky-1999-1999.jpg", "photos/1998-99-varsity.jpg", "Photo courtesy of the 1999 Spectrum yearbook (varsity team photo)"],
  "Mike Schaab (1999)": ["photos/pf/mike-schaab-1999-1999.jpg", "photos/1998-99-varsity.jpg", "Photo courtesy of the 1999 Spectrum yearbook (varsity team photo)"],
  "Sliwo Samano (2002)": ["photos/pf/silio-sammano-2002-1999.jpg", "photos/1998-99-freshman.jpg", "Photo courtesy of the 1999 Spectrum yearbook (freshman team photo)"],
  "Shoba Gowda (2002)": ["photos/pf/shoba-gowda-2002-1999.jpg", "photos/1998-99-freshman.jpg", "Photo courtesy of the 1999 Spectrum yearbook (freshman team photo)"],
  "Dan Stock (2002)": ["photos/pf/dan-stock-2002-1999.jpg", "photos/1998-99-freshman.jpg", "Photo courtesy of the 1999 Spectrum yearbook (freshman team photo)"],
  "Manuel Roman (2002)": ["photos/pf/manuel-roman-2002-1999.jpg", "photos/1998-99-freshman.jpg", "Photo courtesy of the 1999 Spectrum yearbook (freshman team photo)"],
  "Simon Chang (2002)": ["photos/pf/simon-chang-2002-1999.jpg", "photos/1998-99-freshman.jpg", "Photo courtesy of the 1999 Spectrum yearbook (freshman team photo)"],
  "Norman Moore (2002)": ["photos/pf/norman-moore-2002-1999.jpg", "photos/1998-99-freshman.jpg", "Photo courtesy of the 1999 Spectrum yearbook (freshman team photo)"],
  "Silvio Anca (2002)": ["photos/pf/silvio-anca-2002-1999.jpg", "photos/1998-99-freshman.jpg", "Photo courtesy of the 1999 Spectrum yearbook (freshman team photo)"],
  "Daniel Subotich (2002)": ["photos/pf/daniel-subotich-2002-1999.jpg", "photos/1998-99-freshman.jpg", "Photo courtesy of the 1999 Spectrum yearbook (freshman team photo)"],
  "William Toy (2002)": ["photos/pf/william-toy-2002-1999.jpg", "photos/1998-99-freshman.jpg", "Photo courtesy of the 1999 Spectrum yearbook (freshman team photo)"],
  "Renju Varunny (2001)": ["photos/pf/renju-varunny-2001-1999.jpg", "photos/1998-99-jv.jpg", "Photo courtesy of the 1999 Spectrum yearbook (JV team photo)"],
  "Emmanuel Gomez (2001)": ["photos/pf/emmanuel-gomez-2001-1999.jpg", "photos/1998-99-jv.jpg", "Photo courtesy of the 1999 Spectrum yearbook (JV team photo)"],
  "Eugene Nikolaev (2001)": ["photos/pf/eugene-nikolaev-2001-1999.jpg", "photos/1998-99-jv.jpg", "Photo courtesy of the 1999 Spectrum yearbook (JV team photo)"],
  "Vitally Gashpar (2001)": ["photos/pf/vitally-gashpar-2001-1999.jpg", "photos/1998-99-jv.jpg", "Photo courtesy of the 1999 Spectrum yearbook (JV team photo)"],
  "Breandan Holmes (1998)": ["photos/pf/breandan-holmes-1998-1998.jpg", "photos/1997-98-varsity-full.jpg", "Photo courtesy of the 1998 Spectrum yearbook (varsity team photo)"],
  "Dan Flood (1998)": ["photos/pf/dan-flood-1998-1998.jpg", "photos/1997-98-varsity-full.jpg", "Photo courtesy of the 1998 Spectrum yearbook (varsity team photo)"],
  "Afrim Delisi (2000)": ["photos/pf/afrim-delisi-2000-1998.jpg", "photos/1997-98-varsity-full.jpg", "Photo courtesy of the 1998 Spectrum yearbook (varsity team photo)"],
  "Ross Kozlowski (2000)": ["photos/pf/ross-kozlowski-2000-b.jpg", "photos/1997-98-varsity-full.jpg", "Photo courtesy of the 1998 Spectrum yearbook (varsity team photo)"],
  "Eliot Costianis (1999)": ["photos/pf/eliot-costianis-1999-b.jpg", "photos/1997-98-varsity-full.jpg", "Photo courtesy of the 1998 Spectrum yearbook (varsity team photo)"],
  "Albert Goldstein (1998)": ["photos/pf/albert-goldstein-1998-b.jpg", "photos/1997-98-varsity-full.jpg", "Photo courtesy of the 1998 Spectrum yearbook (varsity team photo)"],
  "Peng Guo (1998)": ["photos/pf/peng-guo-1998-1998.jpg", "photos/1997-98-jv-full.jpg", "Photo courtesy of the 1998 Spectrum yearbook (JV team photo)"],
  "Harris Abassi (2000)": ["photos/pf/harris-abassi-2000-1998.jpg", "photos/1997-98-jv-full.jpg", "Photo courtesy of the 1998 Spectrum yearbook (JV team photo)"],
  "Jason Limjoco ()": ["photos/pf/jason-limjoco-1998.jpg", "photos/1997-98-jv-full.jpg", "Photo courtesy of the 1998 Spectrum yearbook (JV team photo)"],
  "Jeff Holmblad ()": ["photos/pf/jeff-holmblad-1998.jpg", "photos/1997-98-jv-full.jpg", "Photo courtesy of the 1998 Spectrum yearbook (JV team photo)"],
  "Vince Claunch ()": ["photos/pf/vince-claunch-1998.jpg", "photos/1997-98-jv-full.jpg", "Photo courtesy of the 1998 Spectrum yearbook (JV team photo)"],
  "Eric Weyrauch (2000)": ["photos/pf/eric-weyrauch-2000-1998.jpg", "photos/1997-98-jv-full.jpg", "Photo courtesy of the 1998 Spectrum yearbook (JV team photo)"],
  "Tom Gawron (1999)": ["photos/pf/tom-gawron-1998.jpg", "photos/1997-98-jv-full.jpg", "Photo courtesy of the 1998 Spectrum yearbook (JV team photo)"],
  "Karl Lursky ()": ["photos/pf/karl-lursky-1998.jpg", "photos/1997-98-jv-full.jpg", "Photo courtesy of the 1998 Spectrum yearbook (JV team photo)"],
  "Joel Caluncagon (2001)": ["photos/pf/joel-caluncagon-2001-1998.jpg", "photos/1997-98-freshman-full.jpg", "Photo courtesy of the 1998 Spectrum yearbook (freshman team photo)"],
  "Natalie Phillips (2001)": ["photos/pf/natalie-phillips-2001-1998.jpg", "photos/1997-98-freshman-full.jpg", "Photo courtesy of the 1998 Spectrum yearbook (freshman team photo)"],
  "Chris Lembessis (2001)": ["photos/pf/chris-lembessis-2001-1998.jpg", "photos/1997-98-freshman-full.jpg", "Photo courtesy of the 1998 Spectrum yearbook (freshman team photo)"],
  "Vlad Kudinok (2001)": ["photos/pf/vlad-kudinok-2001-1998.jpg", "photos/1997-98-freshman-full.jpg", "Photo courtesy of the 1998 Spectrum yearbook (freshman team photo)"],
  "Ashish Soni (2001)": ["photos/pf/ashish-soni-2001-1998.jpg", "photos/1997-98-freshman-full.jpg", "Photo courtesy of the 1998 Spectrum yearbook (freshman team photo)"],
  "Chris Lee (2001)": ["photos/pf/chris-lee-2001-1998.jpg", "photos/1997-98-freshman-full.jpg", "Photo courtesy of the 1998 Spectrum yearbook (freshman team photo)"],
  "Greg Toushin (2001)": ["photos/pf/greg-toushin-2001-1998.jpg", "photos/1997-98-freshman-full.jpg", "Photo courtesy of the 1998 Spectrum yearbook (freshman team photo)"],
  "Nick Cimmarusti (1997)": ["photos/pf/nick-cimmarusti-1997-1997.jpg", "photos/1996-97-varsity.jpg", "Photo courtesy of the 1997 Spectrum yearbook (varsity team photo)"],
  "Dan Kim (1998)": ["photos/pf/dan-kim-1998-1997.jpg", "photos/1996-97-varsity.jpg", "Photo courtesy of the 1997 Spectrum yearbook (varsity team photo)"],
  "Hyung-Sup Kim (1997)": ["photos/pf/hyung-sup-kim-1997-1997.jpg", "photos/1996-97-varsity.jpg", "Photo courtesy of the 1997 Spectrum yearbook (varsity team photo)"],
  "Matt Smith (1997)": ["photos/pf/matt-smith-1997-1997.jpg", "photos/1996-97-varsity.jpg", "Photo courtesy of the 1997 Spectrum yearbook (varsity team photo)"],
  "Adam Kriticos (1998)": ["photos/pf/adam-kriticos-1998-1997.jpg", "photos/1996-97-varsity.jpg", "Photo courtesy of the 1997 Spectrum yearbook (varsity team photo)"],
  "Tim Moy (1997)": ["photos/pf/tim-moy-1997-1997.jpg", "photos/1996-97-varsity.jpg", "Photo courtesy of the 1997 Spectrum yearbook (varsity team photo)"],
  "Cliff Ramos (1997)": ["photos/pf/cliff-ramos-1997-1997.jpg", "photos/1996-97-varsity.jpg", "Photo courtesy of the 1997 Spectrum yearbook (varsity team photo)"],
  "Justin Loeffler (1997)": ["photos/pf/justin-loeffler-1997-1997.jpg", "photos/1996-97-varsity.jpg", "Photo courtesy of the 1997 Spectrum yearbook (varsity team photo)"],
  "BJ Youngsteadt (1997)": ["photos/pf/bj-youngsteadt-1997-1997.jpg", "photos/1996-97-varsity.jpg", "Photo courtesy of the 1997 Spectrum yearbook (varsity team photo)"],
  "Brian Gitlin (1998)": ["photos/pf/brian-gitlin-1998-1997.jpg", "photos/1996-97-varsity.jpg", "Photo courtesy of the 1997 Spectrum yearbook (varsity team photo)"],
  "John Kessel (1997)": ["photos/pf/john-kessel-1997-b.jpg", "photos/1996-97-varsity.jpg", "Photo courtesy of the 1997 Spectrum yearbook (varsity team photo)"],
  "Anthony Jones (1999)": ["photos/pf/anthony-jones-1999-1997.jpg", "photos/1996-97-jv.jpg", "Photo courtesy of the 1997 Spectrum yearbook (JV team photo)"],
  "Sa'ad Quadri (1999)": ["photos/pf/sa-ad-quadri-1999-1997.jpg", "photos/1996-97-jv.jpg", "Photo courtesy of the 1997 Spectrum yearbook (JV team photo)"],
  "Mickey Arabelovic ()": ["photos/pf/mickey-arabelovic-1997.jpg", "photos/1996-97-jv.jpg", "Photo courtesy of the 1997 Spectrum yearbook (JV team photo)"],
  "George Adamidis (1999)": ["photos/pf/george-adamidis-1997.jpg", "photos/1996-97-jv.jpg", "Photo courtesy of the 1997 Spectrum yearbook (JV team photo)"],
  "Reginald Michael ()": ["photos/pf/reginald-michael-1997.jpg", "photos/1996-97-jv.jpg", "Photo courtesy of the 1997 Spectrum yearbook (JV team photo)"],
  "Andy Zalon ()": ["photos/pf/andy-zalon-1997.jpg", "photos/1996-97-jv.jpg", "Photo courtesy of the 1997 Spectrum yearbook (JV team photo)"],
  "Luke Kim ()": ["photos/pf/luke-kim-1997.jpg", "photos/1996-97-jv.jpg", "Photo courtesy of the 1997 Spectrum yearbook (JV team photo)"],
  "Juan Alzate (1997)": ["photos/pf/juan-alzate-1997.jpg", "photos/1996-97-jv.jpg", "Photo courtesy of the 1997 Spectrum yearbook (JV team photo)"],
  "Sean Henrick (1998)": ["photos/pf/sean-henrick-1998-1997.jpg", "photos/1996-97-jv.jpg", "Photo courtesy of the 1997 Spectrum yearbook (JV team photo)"],
  "Kevin Georgas (2000)": ["photos/pf/kevin-georgas-2000-1997.jpg", "photos/1996-97-freshman.jpg", "Photo courtesy of the 1997 Spectrum yearbook (freshman team photo)"],
  "Jim Lombardo (2000)": ["photos/pf/jim-lombardo-2000-1997.jpg", "photos/1996-97-freshman.jpg", "Photo courtesy of the 1997 Spectrum yearbook (freshman team photo)"],
  "Joung Park (2000)": ["photos/pf/joung-park-2000-1997.jpg", "photos/1996-97-freshman.jpg", "Photo courtesy of the 1997 Spectrum yearbook (freshman team photo)"],
  "Ron Djiarno (2000)": ["photos/pf/ron-djiarno-2000-1997.jpg", "photos/1996-97-freshman.jpg", "Photo courtesy of the 1997 Spectrum yearbook (freshman team photo)"],
  "Dan Cho (1998)": ["photos/pf/dan-cho-1998-1996.jpg", "photos/1995-96-varsity.jpg", "Photo courtesy of the 1996 Spectrum yearbook (varsity team photo)"],
  "Tony Ricotta (1998)": ["photos/pf/tony-ricotta-1998-1996.jpg", "photos/1995-96-varsity.jpg", "Photo courtesy of the 1996 Spectrum yearbook (varsity team photo)"],
  "Kent Kozlowski (1996)": ["photos/pf/kent-kozlowski-1996-1996.jpg", "photos/1995-96-varsity.jpg", "Photo courtesy of the 1996 Spectrum yearbook (varsity team photo)"],
  "Erik Hildebrandt (1996)": ["photos/pf/erik-hildebrandt-1996-1996.jpg", "photos/1995-96-varsity.jpg", "Photo courtesy of the 1996 Spectrum yearbook (varsity team photo)"],
  "Joey Lama (1998)": ["photos/pf/joey-lama-1998-1996.jpg", "photos/1995-96-jv.jpg", "Photo courtesy of the 1996 Spectrum yearbook (JV team photo)"],
  "Jordan Freeman (1997)": ["photos/pf/jordan-freeman-1997-1996.jpg", "photos/1995-96-jv.jpg", "Photo courtesy of the 1996 Spectrum yearbook (JV team photo)"],
  "Gustavo Veliz (1997)": ["photos/pf/gustavo-veliz-1996.jpg", "photos/1995-96-jv.jpg", "Photo courtesy of the 1996 Spectrum yearbook (JV team photo)"],
  "James Lee ()": ["photos/pf/james-lee-1996.jpg", "photos/1995-96-jv.jpg", "Photo courtesy of the 1996 Spectrum yearbook (JV team photo)"],
  "Kosta Benetatos ()": ["photos/pf/kosta-benetatos-1996.jpg", "photos/1995-96-jv.jpg", "Photo courtesy of the 1996 Spectrum yearbook (JV team photo)"],
  "Randy Plasencia ()": ["photos/pf/randy-plasencia-1996.jpg", "photos/1995-96-jv.jpg", "Photo courtesy of the 1996 Spectrum yearbook (JV team photo)"],
  "Isho Zaia (1998)": ["photos/pf/isho-zaia-1998-1996.jpg", "photos/1995-96-jv.jpg", "Photo courtesy of the 1996 Spectrum yearbook (JV team photo)"],
  "Martin Kramarz (1998)": ["photos/pf/martin-kramarz-1998-1996.jpg", "photos/1995-96-jv.jpg", "Photo courtesy of the 1996 Spectrum yearbook (JV team photo)"],
  "Charlie Kim ()": ["photos/pf/charlie-kim-1996.jpg", "photos/1995-96-freshman.jpg", "Photo courtesy of the 1996 Spectrum yearbook (freshman team photo)"],
  "Telly Benetatos (1999)": ["photos/pf/telly-benetatos-1999-1996.jpg", "photos/1995-96-freshman.jpg", "Photo courtesy of the 1996 Spectrum yearbook (freshman team photo)"],
  "Joseph Berg (1999)": ["photos/pf/joseph-berg-1999-1996.jpg", "photos/1995-96-freshman.jpg", "Photo courtesy of the 1996 Spectrum yearbook (freshman team photo)"],
  "Baron Reznik (1999)": ["photos/pf/baron-reznik-1996.jpg", "photos/1995-96-freshman.jpg", "Photo courtesy of the 1996 Spectrum yearbook (freshman team photo)"],
  "Robert Sher ()": ["photos/pf/robert-sher-1996.jpg", "photos/1995-96-freshman.jpg", "Photo courtesy of the 1996 Spectrum yearbook (freshman team photo)"],
  "Nick Endres ()": ["photos/pf/nick-endres-1996.jpg", "photos/1995-96-freshman.jpg", "Photo courtesy of the 1996 Spectrum yearbook (freshman team photo)"],
  "Aaron Marshall ()": ["photos/pf/aaron-marshall-1996.jpg", "photos/1995-96-freshman.jpg", "Photo courtesy of the 1996 Spectrum yearbook (freshman team photo)"],
  "Nathan Bradley (1999)": ["photos/pf/nathan-bradley-1999-1996.jpg", "photos/1995-96-freshman.jpg", "Photo courtesy of the 1996 Spectrum yearbook (freshman team photo)"],
  "Dave Wishnick (1995)": ["photos/pf/dave-wishnick-1995-1995.jpg", "photos/1994-95-varsity.jpg", "Photo courtesy of the 1995 Spectrum yearbook (varsity team photo)"],
  "Rich Park (1995)": ["photos/pf/rich-park-1995-1995b.jpg", "photos/1994-95-varsity.jpg", "Photo courtesy of the 1995 Spectrum yearbook (varsity team photo)"],
  "Mat Javanshad (1995)": ["photos/pf/mat-javanshad-1995-1995.jpg", "photos/1994-95-varsity.jpg", "Photo courtesy of the 1995 Spectrum yearbook (varsity team photo)"],
  "Will Song (1996)": ["photos/pf/will-song-1996-1995.jpg", "photos/1994-95-varsity.jpg", "Photo courtesy of the 1995 Spectrum yearbook (varsity team photo)"],
  "John Hedrick (1995)": ["photos/pf/john-hedrick-1995-1995.jpg", "photos/1994-95-varsity.jpg", "Photo courtesy of the 1995 Spectrum yearbook (varsity team photo)"],
  "Jason Boucher (1997)": ["photos/pf/jason-boucher-1997-1995.jpg", "photos/1994-95-jv.jpg", "Photo courtesy of the 1995 Spectrum yearbook (JV team photo)"],
  "Bobby Mendoza (1997)": ["photos/pf/bobby-mendoza-1997-1995.jpg", "photos/1994-95-jv.jpg", "Photo courtesy of the 1995 Spectrum yearbook (JV team photo)"],
  "Ignatius \"Dadi\" Benetatos (1997)": ["photos/pf/ignatius-dadi-benetatos-1997-1995.jpg", "photos/1994-95-jv.jpg", "Photo courtesy of the 1995 Spectrum yearbook (JV team photo)"],
  "Pete Costianis (1996)": ["photos/pf/pete-costianis-1996-1995.jpg", "photos/1994-95-jv.jpg", "Photo courtesy of the 1995 Spectrum yearbook (JV team photo)"],
  "Anand Soni (1997)": ["photos/pf/anand-soni-1997-1995.jpg", "photos/1994-95-jv.jpg", "Photo courtesy of the 1995 Spectrum yearbook (JV team photo)"],
  "George Rhee (1996)": ["photos/pf/george-rhee-1996-1995.jpg", "photos/1994-95-jv.jpg", "Photo courtesy of the 1995 Spectrum yearbook (JV team photo)"],
  "Brad Alper (1997)": ["photos/pf/brad-alper-1997-1995.jpg", "photos/1994-95-jv.jpg", "Photo courtesy of the 1995 Spectrum yearbook (JV team photo)"],
  "Andrew Pudosenov ()": ["photos/pf/andrew-pudosenov-1995.jpg", "photos/1994-95-jv.jpg", "Photo courtesy of the 1995 Spectrum yearbook (JV team photo)"],
  "Nick Mitria (1997)": ["photos/pf/nick-mitria-1997-1995.jpg", "photos/1994-95-jv.jpg", "Photo courtesy of the 1995 Spectrum yearbook (JV team photo)"],
  "Eric Vassilatos (1997)": ["photos/pf/eric-vassilatos-1997-1995.jpg", "photos/1994-95-jv.jpg", "Photo courtesy of the 1995 Spectrum yearbook (JV team photo)"],
  "Chris Karlin (1998)": ["photos/pf/chris-karlin-1998-1995.jpg", "photos/1994-95-freshman.jpg", "Photo courtesy of the 1995 Spectrum yearbook (freshman team photo)"],
  "Kraig Foyteck (1998)": ["photos/pf/kraig-foyteck-1998-b.jpg", "photos/1994-95-freshman.jpg", "Photo courtesy of the 1995 Spectrum yearbook (freshman team photo)"],
  "Hoor Bhanpuri (1998)": ["photos/pf/hoor-bhanpuri-1998-1995.jpg", "photos/1994-95-freshman.jpg", "Photo courtesy of the 1995 Spectrum yearbook (freshman team photo)"],
  "John Govis (1998)": ["photos/pf/john-govis-1998-1995.jpg", "photos/1994-95-freshman.jpg", "Photo courtesy of the 1995 Spectrum yearbook (freshman team photo)"],
  "Chester Chae (1998)": ["photos/pf/chester-chae-1998-1995.jpg", "photos/1994-95-freshman.jpg", "Photo courtesy of the 1995 Spectrum yearbook (freshman team photo)"],
  "Danny Kim (1995)": ["photos/pf/danny-kim-1995-b.jpg", "photos/1993-94-varsity.jpg", "Photo courtesy of the 1994 Spectrum yearbook (varsity team photo)"],
  "Jay Jay Volchenboum (1994)": ["photos/pf/jay-jay-volchenboum-1994-1994.jpg", "photos/1993-94-varsity.jpg", "Photo courtesy of the 1994 Spectrum yearbook (varsity team photo)"],
  "Abe Rayan (1994)": ["photos/pf/abe-rayan-1994-1994.jpg", "photos/1993-94-varsity.jpg", "Photo courtesy of the 1994 Spectrum yearbook (varsity team photo)"],
  "Rick Lochner (1994)": ["photos/pf/rick-lochner-1994-1994.jpg", "photos/1993-94-varsity.jpg", "Photo courtesy of the 1994 Spectrum yearbook (varsity team photo)"],
  "Steve Kim (1995)": ["photos/pf/steve-kim-1995-1994.jpg", "photos/1993-94-varsity.jpg", "Photo courtesy of the 1994 Spectrum yearbook (varsity team photo)"],
  "Eddie Rayan (1994)": ["photos/pf/eddie-rayan-1994-1994.jpg", "photos/1993-94-varsity.jpg", "Photo courtesy of the 1994 Spectrum yearbook (varsity team photo)"],
  "Andy Rosenthal (1994)": ["photos/pf/andy-rosenthal-1994-1994.jpg", "photos/1993-94-varsity.jpg", "Photo courtesy of the 1994 Spectrum yearbook (varsity team photo)"],
  "Pravit Kopsombut (1994)": ["photos/pf/pravit-kopsombut-1994-1994.jpg", "photos/1993-94-varsity.jpg", "Photo courtesy of the 1994 Spectrum yearbook (varsity team photo)"],
  "Bobby Wescott (1996)": ["photos/pf/bobby-wescott-1994.jpg", "photos/1993-94-varsity.jpg", "Photo courtesy of the 1994 Spectrum yearbook (varsity team photo)"],
  "Chris Gorka (1994)": ["photos/pf/chris-gorka-1994-1994.jpg", "photos/1993-94-varsity.jpg", "Photo courtesy of the 1994 Spectrum yearbook (varsity team photo)"],
  "Mike Jameson (1994)": ["photos/pf/mike-jameson-1994-1994.jpg", "photos/1993-94-varsity.jpg", "Photo courtesy of the 1994 Spectrum yearbook (varsity team photo)"],
  "Nick Piekos (1997)": ["photos/pf/nick-piekos-1997-1994.jpg", "photos/1993-94-freshman.jpg", "Photo courtesy of the 1994 Spectrum yearbook (freshman team photo)"],
  "Jason Abbey (1997)": ["photos/pf/jason-abbey-1997-1994.jpg", "photos/1993-94-freshman.jpg", "Photo courtesy of the 1994 Spectrum yearbook (freshman team photo)"],
  "David Rosen (1997)": ["photos/pf/david-rosen-1997-1994.jpg", "photos/1993-94-freshman.jpg", "Photo courtesy of the 1994 Spectrum yearbook (freshman team photo)"],
  "Seth Miller (1997)": ["photos/pf/seth-miller-1997-1994.jpg", "photos/1993-94-freshman.jpg", "Photo courtesy of the 1994 Spectrum yearbook (freshman team photo)"],
  "David Craig (1997)": ["photos/pf/david-craig-1997-1994.jpg", "photos/1993-94-freshman.jpg", "Photo courtesy of the 1994 Spectrum yearbook (freshman team photo)"],
  "Eric Rosenbush (1997)": ["photos/pf/eric-rosenbush-1997-1994.jpg", "photos/1993-94-freshman.jpg", "Photo courtesy of the 1994 Spectrum yearbook (freshman team photo)"],
  "David Janossy (1997)": ["photos/pf/david-janossy-1997-1994.jpg", "photos/1993-94-freshman.jpg", "Photo courtesy of the 1994 Spectrum yearbook (freshman team photo)"],
  "Josh Smith (1997)": ["photos/pf/josh-smith-1997-1994.jpg", "photos/1993-94-freshman.jpg", "Photo courtesy of the 1994 Spectrum yearbook (freshman team photo)"],
  "Lou Calamaras (1997)": ["photos/pf/lou-calamaras-1997-1994.jpg", "photos/1993-94-freshman.jpg", "Photo courtesy of the 1994 Spectrum yearbook (freshman team photo)"],
  "Mark Purtell (1997)": ["photos/pf/mark-purtell-1997-1994.jpg", "photos/1993-94-freshman.jpg", "Photo courtesy of the 1994 Spectrum yearbook (freshman team photo)"],
  "Gary Hocutt (1997)": ["photos/pf/gary-hocutt-1997-1994.jpg", "photos/1993-94-freshman.jpg", "Photo courtesy of the 1994 Spectrum yearbook (freshman team photo)"],
  "Roumen Rayov (1997)": ["photos/pf/roumen-rayov-1997-1994.jpg", "photos/1993-94-freshman.jpg", "Photo courtesy of the 1994 Spectrum yearbook (freshman team photo)"],
  "Chris Torres (1995)": ["photos/pf/chris-torres-1995-1994.jpg", "photos/1993-94-jv.jpg", "Photo courtesy of the 1994 Spectrum yearbook (JV team photo)"],
  "James Patdu ()": ["photos/pf/james-patdu-1994.jpg", "photos/1993-94-jv.jpg", "Photo courtesy of the 1994 Spectrum yearbook (JV team photo)"],
  "Al Gandhi ()": ["photos/pf/al-gandhi-1994.jpg", "photos/1993-94-jv.jpg", "Photo courtesy of the 1994 Spectrum yearbook (JV team photo)"],
  "Chuck Fagiano (1996)": ["photos/pf/chuck-fagiano-1994.jpg", "photos/1993-94-jv.jpg", "Photo courtesy of the 1994 Spectrum yearbook (JV team photo)"],
  "Pete Konstantos (1997)": ["photos/pf/pete-konstantos-1994.jpg", "photos/1993-94-jv.jpg", "Photo courtesy of the 1994 Spectrum yearbook (JV team photo)"],
  "Mark Nabong (1996)": ["photos/pf/mark-nabong-1996-1994.jpg", "photos/1993-94-jv.jpg", "Photo courtesy of the 1994 Spectrum yearbook (JV team photo)"],
  "Lester Krzysik (1995)": ["photos/pf/lester-krzak-1995-1994.jpg", "photos/1993-94-jv.jpg", "Photo courtesy of the 1994 Spectrum yearbook (JV team photo)"],
  "Danny Yoon ()": ["photos/pf/danny-yoon-1994.jpg", "photos/1993-94-jv.jpg", "Photo courtesy of the 1994 Spectrum yearbook (JV team photo)"],
  "Joe Muszynski ()": ["photos/pf/joe-muszynski-1994.jpg", "photos/1993-94-jv.jpg", "Photo courtesy of the 1994 Spectrum yearbook (JV team photo)"],
  "Sol Ashbach (1993)": ["photos/pf/sol-ashbach-1993-1993.jpg", "photos/1992-93-varsity.jpg", "Photo courtesy of the 1993 Spectrum yearbook (varsity team photo)"],
  "Eric Mendoza (1993)": ["photos/pf/eric-mendoza-1993-1993.jpg", "photos/1992-93-varsity.jpg", "Photo courtesy of the 1993 Spectrum yearbook (varsity team photo)"],
  "Freddy Delgado ()": ["photos/pf/freddy-delgado-1993.jpg", "photos/1992-93-varsity.jpg", "Photo courtesy of the 1993 Spectrum yearbook (varsity team photo)"],
  "Mark Davino (1993)": ["photos/pf/mark-davino-1993-1993.jpg", "photos/1992-93-varsity.jpg", "Photo courtesy of the 1993 Spectrum yearbook (varsity team photo)"],
  "Vince Flores ()": ["photos/pf/vince-flores-1993.jpg", "photos/1992-93-varsity.jpg", "Photo courtesy of the 1993 Spectrum yearbook (varsity team photo)"],
  "Joe Patyk ()": ["photos/pf/joe-patyk-1993.jpg", "photos/1992-93-varsity.jpg", "Photo courtesy of the 1993 Spectrum yearbook (varsity team photo)"],
  "Kerem Korkmaz (1996)": ["photos/pf/kerem-korkmaz-1996-1993.jpg", "photos/1992-93-varsity.jpg", "Photo courtesy of the 1993 Spectrum yearbook (varsity team photo)"],
  "Danial Ilagon ()": ["photos/pf/danial-ilagon-1993.jpg", "photos/1992-93-varsity.jpg", "Photo courtesy of the 1993 Spectrum yearbook (varsity team photo)"],
  "Nick Sideris (1993)": ["photos/pf/nick-sideris-1993-1993.jpg", "photos/1992-93-varsity.jpg", "Photo courtesy of the 1993 Spectrum yearbook (varsity team photo)"],
  "Angelo Apostolou ()": ["photos/pf/angelo-apostolou-1993.jpg", "photos/1992-93-varsity.jpg", "Photo courtesy of the 1993 Spectrum yearbook (varsity team photo)"],
  "Tom Watanabe (1995)": ["photos/pf/tom-wantanabe-1993.jpg", "photos/1992-93-varsity.jpg", "Photo courtesy of the 1993 Spectrum yearbook (varsity team photo)"],
  "Mike Farr (1995)": ["photos/pf/mike-farr-1995-1993.jpg", "photos/1992-93-varsity.jpg", "Photo courtesy of the 1993 Spectrum yearbook (varsity team photo)"],
  "Matt Malooly ()": ["photos/pf/matt-malooly-1993.jpg", "photos/1992-93-varsity.jpg", "Photo courtesy of the 1993 Spectrum yearbook (varsity team photo)"],
  "Bill Spreitzer ()": ["photos/pf/bill-spreitzer-1993.jpg", "photos/1992-93-varsity.jpg", "Photo courtesy of the 1993 Spectrum yearbook (varsity team photo)"],
  "George Lagis (1994)": ["photos/pf/george-lagis-1993.jpg", "photos/1992-93-varsity.jpg", "Photo courtesy of the 1993 Spectrum yearbook (varsity team photo)"],
  "Dave Hildebrandt (1993)": ["photos/pf/dave-hildebrandt-1993-1993.jpg", "photos/1992-93-varsity.jpg", "Photo courtesy of the 1993 Spectrum yearbook (varsity team photo)"],
  "Vadim Fridman ()": ["photos/pf/vadim-fridman-1993.jpg", "photos/1992-93-varsity.jpg", "Photo courtesy of the 1993 Spectrum yearbook (varsity team photo)"],
  "Alex Huen ()": ["photos/pf/alex-huen-1993.jpg", "photos/1992-93-varsity.jpg", "Photo courtesy of the 1993 Spectrum yearbook (varsity team photo)"],
  "Chris Kriticos ()": ["photos/pf/chris-kriticos-1993.jpg", "photos/1992-93-jv.jpg", "Photo courtesy of the 1993 Spectrum yearbook (JV team photo)"],
  "Alex Garcia (1996)": ["photos/pf/alex-garcia-1996-1993.jpg", "photos/1992-93-jv.jpg", "Photo courtesy of the 1993 Spectrum yearbook (JV team photo)"],
  "Gary Farr ()": ["photos/pf/gary-farr-1993.jpg", "photos/1992-93-jv.jpg", "Photo courtesy of the 1993 Spectrum yearbook (JV team photo)"],
  "Mas Nonaka ()": ["photos/pf/mas-nonaka-1993.jpg", "photos/1992-93-jv.jpg", "Photo courtesy of the 1993 Spectrum yearbook (JV team photo)"],
  "Mike Shimanski (1996)": ["photos/pf/mike-shimansky-1993.jpg", "photos/1992-93-jv.jpg", "Photo courtesy of the 1993 Spectrum yearbook (JV team photo)"],
  "Rich Hoffman ()": ["photos/pf/rich-hoffman-1993.jpg", "photos/1992-93-jv.jpg", "Photo courtesy of the 1993 Spectrum yearbook (JV team photo)"],
  "Alex Actipis (1996)": ["photos/pf/alex-actipis-1996-1993.jpg", "photos/1992-93-jv.jpg", "Photo courtesy of the 1993 Spectrum yearbook (JV team photo)"],
  "Keith Bonadanna ()": ["photos/pf/keith-bonadanna-1993.jpg", "photos/1992-93-jv.jpg", "Photo courtesy of the 1993 Spectrum yearbook (JV team photo)"],
  "Dennis Lee ()": ["photos/pf/dennis-lee-1993.jpg", "photos/1992-93-jv.jpg", "Photo courtesy of the 1993 Spectrum yearbook (JV team photo)"],
  "John Vopodic ()": ["photos/pf/john-vopodic-1993.jpg", "photos/1992-93-jv.jpg", "Photo courtesy of the 1993 Spectrum yearbook (JV team photo)"],
  "Xavier Navarro ()": ["photos/pf/xavier-navarro-1993.jpg", "photos/1992-93-jv.jpg", "Photo courtesy of the 1993 Spectrum yearbook (JV team photo)"],
  "James Flores ()": ["photos/pf/james-flores-1993.jpg", "photos/1992-93-jv.jpg", "Photo courtesy of the 1993 Spectrum yearbook (JV team photo)"],
  "Matt Mendoza ()": ["photos/pf/matt-mendoza-1993.jpg", "photos/1992-93-jv.jpg", "Photo courtesy of the 1993 Spectrum yearbook (JV team photo)"],
  "Sean Strama (1996)": ["photos/pf/sean-strama-1996-1993.jpg", "photos/1992-93-jv.jpg", "Photo courtesy of the 1993 Spectrum yearbook (JV team photo)"],
  "Dan Ruzicka (1996)": ["photos/pf/dan-ruzicka-1996-1993.jpg", "photos/1992-93-jv.jpg", "Photo courtesy of the 1993 Spectrum yearbook (JV team photo)"],
  "Sam Tzakis (1996)": ["photos/pf/sam-tzakis-1996-1993.jpg", "photos/1992-93-jv.jpg", "Photo courtesy of the 1993 Spectrum yearbook (JV team photo)"],
  "Kevin Geimer ()": ["photos/pf/kevin-geimer-1992.jpg", "photos/1991-92-varsity.jpg", "Photo courtesy of the 1992 Spectrum yearbook (varsity team photo)"],
  "Shashi Gowda (1992)": ["photos/pf/shashi-gowda-1992-1992.jpg", "photos/1991-92-varsity.jpg", "Photo courtesy of the 1992 Spectrum yearbook (varsity team photo)"],
  "Shintaro Shimosawa (1992)": ["photos/pf/shintaro-shimosawa-1992-1992.jpg", "photos/1991-92-varsity.jpg", "Photo courtesy of the 1992 Spectrum yearbook (varsity team photo)"],
  "Jim Tsagalis (1993)": ["photos/pf/jim-tsagalis-1993-1992.jpg", "photos/1991-92-varsity.jpg", "Photo courtesy of the 1992 Spectrum yearbook (varsity team photo)"],
  "Mike Parapetti ()": ["photos/pf/mike-parapetti-1992.jpg", "photos/1991-92-varsity.jpg", "Photo courtesy of the 1992 Spectrum yearbook (varsity team photo)"],
  "Peter Hepner ()": ["photos/pf/peter-hepner-1992.jpg", "photos/1991-92-varsity.jpg", "Photo courtesy of the 1992 Spectrum yearbook (varsity team photo)"],
  "Brett Rubin (1994)": ["photos/pf/brett-rubin-1994-1992.jpg", "photos/1991-92-sophomore.jpg", "Photo courtesy of the 1992 Spectrum yearbook (sophomore team photo)"],
  "Andrew Park (1994)": ["photos/pf/andrew-park-1994-1992.jpg", "photos/1991-92-sophomore.jpg", "Photo courtesy of the 1992 Spectrum yearbook (sophomore team photo)"],
  "Bon Hernandez (1994)": ["photos/pf/bon-hernandez-1994-1992.jpg", "photos/1991-92-sophomore.jpg", "Photo courtesy of the 1992 Spectrum yearbook (sophomore team photo)"],
  "Alex Meirin (1994)": ["photos/pf/alex-meirin-1994-1992.jpg", "photos/1991-92-sophomore.jpg", "Photo courtesy of the 1992 Spectrum yearbook (sophomore team photo)"],
  "Chung Wu (1994)": ["photos/pf/chung-wu-1994-1992.jpg", "photos/1991-92-sophomore.jpg", "Photo courtesy of the 1992 Spectrum yearbook (sophomore team photo)"],
  "Aaron Oberman (1994)": ["photos/pf/aaron-oberman-1994-1992.jpg", "photos/1991-92-sophomore.jpg", "Photo courtesy of the 1992 Spectrum yearbook (sophomore team photo)"],
  "Vlad Khodosh ()": ["photos/pf/vlad-khodosh-1992.jpg", "photos/1991-92-freshman.jpg", "Photo courtesy of the 1992 Spectrum yearbook (freshman team photo)"],
  "Keith Mukai (1995)": ["photos/pf/keith-mukai-1995-1992.jpg", "photos/1991-92-freshman.jpg", "Photo courtesy of the 1992 Spectrum yearbook (freshman team photo)"],
  "Don Sukatavanich ()": ["photos/pf/don-sukatavanich-1992.jpg", "photos/1991-92-freshman.jpg", "Photo courtesy of the 1992 Spectrum yearbook (freshman team photo)"],
  "Boris Batnnoff (1995)": ["photos/pf/boris-batnnoff-1995-1992.jpg", "photos/1991-92-freshman.jpg", "Photo courtesy of the 1992 Spectrum yearbook (freshman team photo)"],
  "Mike Lejeune (1995)": ["photos/pf/mike-lejeune-1995-1992.jpg", "photos/1991-92-freshman.jpg", "Photo courtesy of the 1992 Spectrum yearbook (freshman team photo)"],
  "John Hedich (1995)": ["photos/pf/john-hedich-1995-1992.jpg", "photos/1991-92-freshman.jpg", "Photo courtesy of the 1992 Spectrum yearbook (freshman team photo)"],
  "Dave Mitria (1995)": ["photos/pf/dave-mitria-1995-1992.jpg", "photos/1991-92-freshman.jpg", "Photo courtesy of the 1992 Spectrum yearbook (freshman team photo)"],
  "Kacper Stojowski ()": ["photos/pf/kacper-stojowski-1992.jpg", "photos/1991-92-freshman.jpg", "Photo courtesy of the 1992 Spectrum yearbook (freshman team photo)"],
  "Fran Hampanlis (1995)": ["photos/pf/fran-hampanlis-1995-1992.jpg", "photos/1991-92-freshman.jpg", "Photo courtesy of the 1992 Spectrum yearbook (freshman team photo)"],
  "Faneed Atlast (1995)": ["photos/pf/faneed-atlast-1995-1992.jpg", "photos/1991-92-freshman.jpg", "Photo courtesy of the 1992 Spectrum yearbook (freshman team photo)"],
  "Blau Chen (1995)": ["photos/pf/blau-chen-1995-1992.jpg", "photos/1991-92-freshman.jpg", "Photo courtesy of the 1992 Spectrum yearbook (freshman team photo)"],
  "Chris Pozdol (1995)": ["photos/pf/chris-pozdol-1995-1992.jpg", "photos/1991-92-freshman.jpg", "Photo courtesy of the 1992 Spectrum yearbook (freshman team photo)"],
  "Matt Shehan (1995)": ["photos/pf/matt-shehan-1995-1992.jpg", "photos/1991-92-freshman.jpg", "Photo courtesy of the 1992 Spectrum yearbook (freshman team photo)"],
  "Matt Nuprin (1995)": ["photos/pf/matt-nuprin-1995-1992.jpg", "photos/1991-92-freshman.jpg", "Photo courtesy of the 1992 Spectrum yearbook (freshman team photo)"],
  "Jack Burns (1995)": ["photos/pf/jack-burns-1995-1992.jpg", "photos/1991-92-freshman.jpg", "Photo courtesy of the 1992 Spectrum yearbook (freshman team photo)"],
  "Josef Bergnan ()": ["photos/pf/josef-bergnan-1992.jpg", "photos/1991-92-freshman.jpg", "Photo courtesy of the 1992 Spectrum yearbook (freshman team photo)"],
  "Tarun Goyal (1995)": ["photos/pf/taryn-goyal-1995-1992.jpg", "photos/1991-92-freshman.jpg", "Photo courtesy of the 1992 Spectrum yearbook (freshman team photo)"],
  "Matt Novoselsky ()": ["photos/pf/matt-novoselsky-1991.jpg", "photos/1990-91-varsity.jpg", "Photo courtesy of the 1991 Spectrum yearbook (varsity & JV team photo)"],
  "Elliot Malkin (1991)": ["photos/pf/elliot-malkin-1991-1991.jpg", "photos/1990-91-varsity.jpg", "Photo courtesy of the 1991 Spectrum yearbook (varsity & JV team photo)"],
  "Fadi Khoshaba ()": ["photos/pf/fadi-khoshaba-1991.jpg", "photos/1990-91-varsity.jpg", "Photo courtesy of the 1991 Spectrum yearbook (varsity & JV team photo)"],
  "Jordan Dorf ()": ["photos/pf/jordan-dorf-1991.jpg", "photos/1990-91-varsity.jpg", "Photo courtesy of the 1991 Spectrum yearbook (varsity & JV team photo)"],
  "Sung-Jin Choi ()": ["photos/pf/sung-jin-choi-1991.jpg", "photos/1990-91-varsity.jpg", "Photo courtesy of the 1991 Spectrum yearbook (varsity & JV team photo)"],
  "Murat Guzeldere ()": ["photos/pf/murat-guzeldere-1991.jpg", "photos/1990-91-varsity.jpg", "Photo courtesy of the 1991 Spectrum yearbook (varsity & JV team photo)"],
  "Mike Cho ()": ["photos/pf/mike-cho-1991.jpg", "photos/1990-91-varsity.jpg", "Photo courtesy of the 1991 Spectrum yearbook (varsity & JV team photo)"],
  "Preston Alper (1991)": ["photos/pf/preston-alper-1991-1991.jpg", "photos/1990-91-varsity.jpg", "Photo courtesy of the 1991 Spectrum yearbook (varsity & JV team photo)"],
  "Keith Mutinoyic ()": ["photos/pf/keith-mutinoyic-1991.jpg", "photos/1990-91-varsity.jpg", "Photo courtesy of the 1991 Spectrum yearbook (varsity & JV team photo)"],
  "Ryan Gonzalez (1992)": ["photos/pf/ryan-gonzales-1992-1991.jpg", "photos/1990-91-varsity.jpg", "Photo courtesy of the 1991 Spectrum yearbook (varsity & JV team photo)"],
  "Pete Axelrad (1991)": ["photos/pf/pete-axelrad-1991-1991.jpg", "photos/1990-91-varsity.jpg", "Photo courtesy of the 1991 Spectrum yearbook (varsity & JV team photo)"],
  "Van Arpornrat ()": ["photos/pf/van-arpornrat-1991.jpg", "photos/1990-91-varsity.jpg", "Photo courtesy of the 1991 Spectrum yearbook (varsity & JV team photo)"],
  "Rolando Sanchez (1994)": ["photos/pf/rolando-sanchez-1994-1991.jpg", "photos/1990-91-freshman.jpg", "Photo courtesy of the 1991 Spectrum yearbook (freshman team photo)"],
  "Jeff Pecs (1994)": ["photos/pf/jeff-pecs-1994-1991.jpg", "photos/1990-91-freshman.jpg", "Photo courtesy of the 1991 Spectrum yearbook (freshman team photo)"],
  "Jeff Lin (1994)": ["photos/pf/jeff-lin-1994-1991.jpg", "photos/1990-91-freshman.jpg", "Photo courtesy of the 1991 Spectrum yearbook (freshman team photo)"],
  "Jason Trylovich (1994)": ["photos/pf/jason-trylovich-1994-1991.jpg", "photos/1990-91-freshman.jpg", "Photo courtesy of the 1991 Spectrum yearbook (freshman team photo)"],
  "Andy Glatz (1994)": ["photos/pf/andy-glatz-1994-1991.jpg", "photos/1990-91-freshman.jpg", "Photo courtesy of the 1991 Spectrum yearbook (freshman team photo)"],
  "Russ Lukashefsky (1994)": ["photos/pf/russ-lukashefsky-1994-1991.jpg", "photos/1990-91-freshman.jpg", "Photo courtesy of the 1991 Spectrum yearbook (freshman team photo)"],
  "Jeff Kougias (1994)": ["photos/pf/jeff-kougias-1994-1991.jpg", "photos/1990-91-freshman.jpg", "Photo courtesy of the 1991 Spectrum yearbook (freshman team photo)"],
  "Aaron Miller (1994)": ["photos/pf/aaron-miller-1994-1991.jpg", "photos/1990-91-freshman.jpg", "Photo courtesy of the 1991 Spectrum yearbook (freshman team photo)"],
  "Tom Fontana (1994)": ["photos/pf/tom-fontana-1994-1991.jpg", "photos/1990-91-freshman.jpg", "Photo courtesy of the 1991 Spectrum yearbook (freshman team photo)"],
  "Mike Marks (1994)": ["photos/pf/mike-marks-1994-1991.jpg", "photos/1990-91-freshman.jpg", "Photo courtesy of the 1991 Spectrum yearbook (freshman team photo)"],
  "Mike Krone (1994)": ["photos/pf/mike-krone-1994-1991.jpg", "photos/1990-91-freshman.jpg", "Photo courtesy of the 1991 Spectrum yearbook (freshman team photo)"],
  "Steve Furno (1994)": ["photos/pf/steve-furno-1994-1991.jpg", "photos/1990-91-freshman.jpg", "Photo courtesy of the 1991 Spectrum yearbook (freshman team photo)"],
  "Prafeek Datt (1994)": ["photos/pf/prafeek-datt-1994-1991.jpg", "photos/1990-91-freshman.jpg", "Photo courtesy of the 1991 Spectrum yearbook (freshman team photo)"],
  "Dan Ryklin (1994)": ["photos/pf/dan-ryklin-1994-1991.jpg", "photos/1990-91-freshman.jpg", "Photo courtesy of the 1991 Spectrum yearbook (freshman team photo)"],
  "Paul Bienderer (1994)": ["photos/pf/paul-bienderer-1994-1991.jpg", "photos/1990-91-freshman.jpg", "Photo courtesy of the 1991 Spectrum yearbook (freshman team photo)"],
  "Riki Utsunomiya (1990)": ["photos/pf/ricky-utsunomiya-1990-1990.jpg", "photos/1989-90-varsity.jpg", "Photo courtesy of the 1990 Spectrum yearbook (varsity team photo)"],
  "Joo Park ()": ["photos/pf/joo-park-1990.jpg", "photos/1989-90-varsity.jpg", "Photo courtesy of the 1990 Spectrum yearbook (varsity team photo)"],
  "Marc Tadelman (1990)": ["photos/pf/marc-tadelman-1990-1990.jpg", "photos/1989-90-varsity.jpg", "Photo courtesy of the 1990 Spectrum yearbook (varsity team photo)"],
  "Corey Stern (1990)": ["photos/pf/corey-stern-1990-1990.jpg", "photos/1989-90-varsity.jpg", "Photo courtesy of the 1990 Spectrum yearbook (varsity team photo)"],
  "Matt Stern (1990)": ["photos/pf/matt-stern-1990-1990.jpg", "photos/1989-90-varsity.jpg", "Photo courtesy of the 1990 Spectrum yearbook (varsity team photo)"],
  "Adrian Murillo (1990)": ["photos/pf/adrian-murillo-1990-1990.jpg", "photos/1989-90-varsity.jpg", "Photo courtesy of the 1990 Spectrum yearbook (varsity team photo)"],
  "Eric Gazdowicz ()": ["photos/pf/eric-gazdowicz-1990.jpg", "photos/1989-90-varsity.jpg", "Photo courtesy of the 1990 Spectrum yearbook (varsity team photo)"],
  "Bill Tsagalis (1990)": ["photos/pf/bill-tsagalis-1990-1990.jpg", "photos/1989-90-varsity.jpg", "Photo courtesy of the 1990 Spectrum yearbook (varsity team photo)"],
  "Scott Shapiro (1989)": ["photos/pf/scott-shapiro-1989-1989.jpg", "photos/1988-89-varsity.jpg", "Photo courtesy of the 1989 Spectrum yearbook (varsity team photo)"],
  "Marc Bechar (1989)": ["photos/pf/marc-bechar-1989-1989.jpg", "photos/1988-89-varsity.jpg", "Photo courtesy of the 1989 Spectrum yearbook (varsity team photo)"],
  "Rory Seleman (1989)": ["photos/pf/rory-seleman-1989-1989.jpg", "photos/1988-89-varsity.jpg", "Photo courtesy of the 1989 Spectrum yearbook (varsity team photo)"],
  "Larry Wishnick (1989)": ["photos/pf/larry-wishnick-1989-1989.jpg", "photos/1988-89-varsity.jpg", "Photo courtesy of the 1989 Spectrum yearbook (varsity team photo)"],
  "Howie Amiel (1990)": ["photos/pf/howie-amiel-1990-1989.jpg", "photos/1988-89-varsity.jpg", "Photo courtesy of the 1989 Spectrum yearbook (varsity team photo)"],
  "Kevin Hansen (1989)": ["photos/pf/kevin-hansen-1989-1989.jpg", "photos/1988-89-varsity.jpg", "Photo courtesy of the 1989 Spectrum yearbook (varsity team photo)"],
  "Brett Youstra (1989)": ["photos/pf/brett-youstra-1989-1989.jpg", "photos/1988-89-varsity.jpg", "Photo courtesy of the 1989 Spectrum yearbook (varsity team photo)"],
  "Bob Pine (1989)": ["photos/pf/bob-pine-1989-1989.jpg", "photos/1988-89-varsity.jpg", "Photo courtesy of the 1989 Spectrum yearbook (varsity team photo)"],
  "Sam Jones ()": ["photos/pf/sam-jones-1989.jpg", "photos/1988-89-varsity.jpg", "Photo courtesy of the 1989 Spectrum yearbook (varsity team photo)"],
  "Andy Lundsberg (1989)": ["photos/pf/andy-lundsberg-1989-1989.jpg", "photos/1988-89-varsity.jpg", "Photo courtesy of the 1989 Spectrum yearbook (varsity team photo)"],
  "Ari Dorf ()": ["photos/pf/ari-dorf-1989.jpg", "photos/1988-89-jv.jpg", "Photo courtesy of the 1989 Spectrum yearbook (JV team photo)"],
  "Michael Hartman ()": ["photos/pf/michael-hartman-1989.jpg", "photos/1988-89-jv.jpg", "Photo courtesy of the 1989 Spectrum yearbook (JV team photo)"],
  "Jim Ponto (1991)": ["photos/pf/jim-ponto-1991-1989.jpg", "photos/1988-89-jv.jpg", "Photo courtesy of the 1989 Spectrum yearbook (JV team photo)"],
  "Spiro Tsipianitis ()": ["photos/pf/spiro-tsipianitis-1989.jpg", "photos/1988-89-jv.jpg", "Photo courtesy of the 1989 Spectrum yearbook (JV team photo)"],
  "Peter Kardaras ()": ["photos/pf/peter-kardaras-1989.jpg", "photos/1988-89-jv.jpg", "Photo courtesy of the 1989 Spectrum yearbook (JV team photo)"],
  "Matt Burns ()": ["photos/pf/matt-burns-1989.jpg", "photos/1988-89-jv.jpg", "Photo courtesy of the 1989 Spectrum yearbook (JV team photo)"],
  "Vince Luisi (1992)": ["photos/pf/vince-luisi-1992-1989.jpg", "photos/1988-89-freshman.jpg", "Photo courtesy of the 1989 Spectrum yearbook (freshman team photo)"],
  "Chad Twoday (1992)": ["photos/pf/chad-twoday-1992-1989.jpg", "photos/1988-89-freshman.jpg", "Photo courtesy of the 1989 Spectrum yearbook (freshman team photo)"],
  "Jose Gormaz (1992)": ["photos/pf/jose-gormaz-1992-1989.jpg", "photos/1988-89-freshman.jpg", "Photo courtesy of the 1989 Spectrum yearbook (freshman team photo)"],
  "Kurt Baran (1992)": ["photos/pf/kurt-baran-1992-1989.jpg", "photos/1988-89-freshman.jpg", "Photo courtesy of the 1989 Spectrum yearbook (freshman team photo)"],
  "Steve Novakovsky (1992)": ["photos/pf/steve-novakovsky-1992-1989.jpg", "photos/1988-89-freshman.jpg", "Photo courtesy of the 1989 Spectrum yearbook (freshman team photo)"],
  "Scott D'Agostino (1988)": ["photos/pf/scott-d-agostino-1988-1988.jpg", "photos/1987-88-varsity.jpg", "Photo courtesy of the 1988 Spectrum yearbook (varsity team photo)"],
  "Pablo Blanco (1988)": ["photos/pf/pablo-blanco-1988-1988.jpg", "photos/1987-88-varsity.jpg", "Photo courtesy of the 1988 Spectrum yearbook (varsity team photo)"],
  "Gregory Rudin (1988)": ["photos/pf/gregory-rudin-1988-1988.jpg", "photos/1987-88-varsity.jpg", "Photo courtesy of the 1988 Spectrum yearbook (varsity team photo)"],
  "Andy Browder ()": ["photos/pf/andy-browder-1988.jpg", "photos/1987-88-varsity.jpg", "Photo courtesy of the 1988 Spectrum yearbook (varsity team photo)"],
  "Rogie Calara ()": ["photos/pf/rogie-calara-1988.jpg", "photos/1987-88-varsity.jpg", "Photo courtesy of the 1988 Spectrum yearbook (varsity team photo)"],
  "Edward Lee (1989)": ["photos/pf/edward-lee-1989-1988.jpg", "photos/1987-88-varsity.jpg", "Photo courtesy of the 1988 Spectrum yearbook (varsity team photo)"],
  "Tony Carollo (1988)": ["photos/pf/tony-carollo-1988-1988.jpg", "photos/1987-88-varsity.jpg", "Photo courtesy of the 1988 Spectrum yearbook (varsity team photo)"],
  "Bill Pergl ()": ["photos/pf/bill-pergl-1988.jpg", "photos/1987-88-varsity.jpg", "Photo courtesy of the 1988 Spectrum yearbook (varsity team photo)"],
  "Ramel Failma (1988)": ["photos/pf/ramel-failma-1988-1988.jpg", "photos/1987-88-varsity.jpg", "Photo courtesy of the 1988 Spectrum yearbook (varsity team photo)"],
  "Mike Naumann (1988)": ["photos/pf/mike-nauman-1988.jpg", "photos/1987-88-varsity.jpg", "Photo courtesy of the 1988 Spectrum yearbook (varsity team photo)"],
  "Joe Camilli (1988)": ["photos/pf/joe-camilli-1988-1988.jpg", "photos/1987-88-varsity.jpg", "Photo courtesy of the 1988 Spectrum yearbook (varsity team photo)"],
  "Angelo Tsagalis (1988)": ["photos/pf/angelo-tsagalis-1988-1988.jpg", "photos/1987-88-varsity.jpg", "Photo courtesy of the 1988 Spectrum yearbook (varsity team photo)"],
  "Mike Gershbein (1988)": ["photos/pf/mike-gershbein-1988-1988.jpg", "photos/1987-88-varsity.jpg", "Photo courtesy of the 1988 Spectrum yearbook (varsity team photo)"],
  "Rack Lee (1990)": ["photos/pf/rack-lee-1990-1988.jpg", "photos/1987-88-varsity.jpg", "Photo courtesy of the 1988 Spectrum yearbook (varsity team photo)"],
  "Preston Clark (1988)": ["photos/pf/preston-clark-1988-1988.jpg", "photos/1987-88-varsity.jpg", "Photo courtesy of the 1988 Spectrum yearbook (varsity team photo)"],
  "Tim Sauerman (1990)": ["photos/pf/tim-sauerman-1990-1987.jpg", "photos/1986-87-freshman.jpg", "Photo courtesy of the 1987 Spectrum yearbook (freshman team photo)"],
  "Do Young Son (1990)": ["photos/pf/do-young-son-1990-1987.jpg", "photos/1986-87-freshman.jpg", "Photo courtesy of the 1987 Spectrum yearbook (freshman team photo)"],
  "Marc Mar-Yohana (1990)": ["photos/pf/marc-mar-yohana-1990-1987.jpg", "photos/1986-87-freshman.jpg", "Photo courtesy of the 1987 Spectrum yearbook (freshman team photo)"],
  "Danny Schnaitmann (1990)": ["photos/pf/danny-schnaitmann-1990-1987.jpg", "photos/1986-87-freshman.jpg", "Photo courtesy of the 1987 Spectrum yearbook (freshman team photo)"],
  "Ricky Danguilan (1990)": ["photos/pf/ricky-danguilan-1990-1987.jpg", "photos/1986-87-freshman.jpg", "Photo courtesy of the 1987 Spectrum yearbook (freshman team photo)"],
  "Eric Hayes (1990)": ["photos/pf/eric-hayes-1990-1987.jpg", "photos/1986-87-freshman.jpg", "Photo courtesy of the 1987 Spectrum yearbook (freshman team photo)"],
  "Nadar Fakhoury (1990)": ["photos/pf/nadar-fakhoury-1990-1987.jpg", "photos/1986-87-freshman.jpg", "Photo courtesy of the 1987 Spectrum yearbook (freshman team photo)"],
  "Erik Bataller (1987)": ["photos/pf/erik-bataller-1987-1984.jpg", "photos/1983-84-freshman.jpg", "Photo courtesy of the 1984 Spectrum yearbook (freshman team photo)"],
  "Pat Cattern (1987)": ["photos/pf/pat-cattern-1987-1984.jpg", "photos/1983-84-freshman.jpg", "Photo courtesy of the 1984 Spectrum yearbook (freshman team photo)"],
  "T. Anifiotis (1987)": ["photos/pf/t-anifiotis-1987-1984.jpg", "photos/1983-84-freshman.jpg", "Photo courtesy of the 1984 Spectrum yearbook (freshman team photo)"],
  "P. Yi (1987)": ["photos/pf/p-yi-1987-1984.jpg", "photos/1983-84-freshman.jpg", "Photo courtesy of the 1984 Spectrum yearbook (freshman team photo)"],
  "Kevin Bradbury (1987)": ["photos/pf/kevin-bradbury-1987-1984.jpg", "photos/1983-84-freshman.jpg", "Photo courtesy of the 1984 Spectrum yearbook (freshman team photo)"],
  "Joel Antman (1987)": ["photos/pf/joel-antman-1987-1984.jpg", "photos/1983-84-freshman.jpg", "Photo courtesy of the 1984 Spectrum yearbook (freshman team photo)"],
  "K. Takiguchi (1987)": ["photos/pf/k-takiguchi-1987-1984.jpg", "photos/1983-84-freshman.jpg", "Photo courtesy of the 1984 Spectrum yearbook (freshman team photo)"],
  "Jerry Medved (1987)": ["photos/pf/jerry-medvedovsky-1987-1984.jpg", "photos/1983-84-freshman.jpg", "Photo courtesy of the 1984 Spectrum yearbook (freshman team photo)"],
  "J. Kalo (1987)": ["photos/pf/j-kalo-1987-1984.jpg", "photos/1983-84-freshman.jpg", "Photo courtesy of the 1984 Spectrum yearbook (freshman team photo)"],
  "M. Klapman (1987)": ["photos/pf/m-klapman-1987-1984.jpg", "photos/1983-84-freshman.jpg", "Photo courtesy of the 1984 Spectrum yearbook (freshman team photo)"],
  "B. Barbvish (1987)": ["photos/pf/b-barbvish-1987-1984.jpg", "photos/1983-84-freshman.jpg", "Photo courtesy of the 1984 Spectrum yearbook (freshman team photo)"],
  "Steve Erickson (1984)": ["photos/pf/steve-erickson-1984-1983.jpg", "photos/1982-83-varsity.jpg", "Photo courtesy of the 1983 Spectrum yearbook (varsity team photo)"],
  "Brad Kolar (1985)": ["photos/pf/brad-kolar-1985-1983.jpg", "photos/1982-83-varsity.jpg", "Photo courtesy of the 1983 Spectrum yearbook (varsity team photo)"],
  "Mike Lochner (1985)": ["photos/pf/mike-lochner-1985-1983.jpg", "photos/1982-83-varsity.jpg", "Photo courtesy of the 1983 Spectrum yearbook (varsity team photo)"],
  "Matt Unterberger (1985)": ["photos/pf/matt-unterberger-1985-1983.jpg", "photos/1982-83-varsity.jpg", "Photo courtesy of the 1983 Spectrum yearbook (varsity team photo)"],
  "Tom McCarthy (1983)": ["photos/pf/tom-mccarthy-1983-1983.jpg", "photos/1982-83-varsity.jpg", "Photo courtesy of the 1983 Spectrum yearbook (varsity team photo)"],
  "Steve Brooks (1983)": ["photos/pf/steve-brooks-1983-1983.jpg", "photos/1982-83-varsity.jpg", "Photo courtesy of the 1983 Spectrum yearbook (varsity team photo)"],
  "Tony Tripicchio (1984)": ["photos/pf/tony-tripicchio-1984-1983.jpg", "photos/1982-83-varsity.jpg", "Photo courtesy of the 1983 Spectrum yearbook (varsity team photo)"],
  "Pat Ruehrdanz (1985)": ["photos/pf/pat-ruehrdanz-1985-1983.jpg", "photos/1982-83-varsity.jpg", "Photo courtesy of the 1983 Spectrum yearbook (varsity team photo)"],
  "Steve Brabec ()": ["photos/pf/steve-brabec-1983.jpg", "photos/1982-83-varsity.jpg", "Photo courtesy of the 1983 Spectrum yearbook (varsity team photo)"],
  "Phil Lotsoff (1984)": ["photos/pf/phil-lotsoff-1984-1983.jpg", "photos/1982-83-varsity.jpg", "Photo courtesy of the 1983 Spectrum yearbook (varsity team photo)"],
  "Jose Gonzalez (1984)": ["photos/pf/jose-gonzalez-1984-1983.jpg", "photos/1982-83-varsity.jpg", "Photo courtesy of the 1983 Spectrum yearbook (varsity team photo)"],
  "Dave Kolber (1985)": ["photos/pf/dave-kolber-1985-1983.jpg", "photos/1982-83-varsity.jpg", "Photo courtesy of the 1983 Spectrum yearbook (varsity team photo)"],
  "Robert Gershbein (1985)": ["photos/pf/robert-gershbein-1985-b.jpg", "photos/1982-83-varsity.jpg", "Photo courtesy of the 1983 Spectrum yearbook (varsity team photo)"],
  "Louis Mitchell ()": ["photos/pf/louis-mitchell-1983.jpg", "photos/1982-83-varsity.jpg", "Photo courtesy of the 1983 Spectrum yearbook (varsity team photo)"],
  "Alex Govis (1983)": ["photos/pf/alex-govis-1983-1983.jpg", "photos/1982-83-varsity.jpg", "Photo courtesy of the 1983 Spectrum yearbook (varsity team photo)"],
  "Dan Rotblatt (1984)": ["photos/pf/dan-rotblatt-1984-1983.jpg", "photos/1982-83-varsity.jpg", "Photo courtesy of the 1983 Spectrum yearbook (varsity team photo)"],
  "Mark Silverstein (1985)": ["photos/pf/mark-silverstein-1985-1983.jpg", "photos/1982-83-varsity.jpg", "Photo courtesy of the 1983 Spectrum yearbook (varsity team photo)"],
  "Rich Begoun (1985)": ["photos/pf/rich-begoun-1985-1983.jpg", "photos/1982-83-varsity.jpg", "Photo courtesy of the 1983 Spectrum yearbook (varsity team photo)"],
  "David Paul ()": ["photos/pf/david-paul-1983.jpg", "photos/1982-83-varsity.jpg", "Photo courtesy of the 1983 Spectrum yearbook (varsity team photo)"],
  "Dan McCarthy ()": ["photos/pf/dan-mccarthy-1983.jpg", "photos/1982-83-varsity.jpg", "Photo courtesy of the 1983 Spectrum yearbook (varsity team photo)"],
  "B. Kim (1986)": ["photos/pf/b-kim-1986-1983.jpg", "photos/1982-83-freshman.jpg", "Photo courtesy of the 1983 Spectrum yearbook (freshman team photo)"],
  "Frank Delphin (1986)": ["photos/pf/frank-delphin-1986-1983.jpg", "photos/1982-83-freshman.jpg", "Photo courtesy of the 1983 Spectrum yearbook (freshman team photo)"],
  "B. Boshes (1986)": ["photos/pf/b-boshes-1986-1983.jpg", "photos/1982-83-freshman.jpg", "Photo courtesy of the 1983 Spectrum yearbook (freshman team photo)"],
  "K. Kreiter (1986)": ["photos/pf/k-kreiter-1986-1983.jpg", "photos/1982-83-freshman.jpg", "Photo courtesy of the 1983 Spectrum yearbook (freshman team photo)"],
  "A. Teschky (1986)": ["photos/pf/a-teschky-1986-1983.jpg", "photos/1982-83-freshman.jpg", "Photo courtesy of the 1983 Spectrum yearbook (freshman team photo)"],
  "J. Angelakos (1986)": ["photos/pf/j-angelakos-1986-1983.jpg", "photos/1982-83-freshman.jpg", "Photo courtesy of the 1983 Spectrum yearbook (freshman team photo)"],
  "S. Baren (1986)": ["photos/pf/s-baren-1986-1983.jpg", "photos/1982-83-freshman.jpg", "Photo courtesy of the 1983 Spectrum yearbook (freshman team photo)"],
  "Ethan Lanoff (2009)": ["photos/pf/ethan-lanoff-2009-2007.jpg", "photos/2006-07-varsity.jpg", "Photo courtesy of the 2007 Spectrum yearbook (varsity & JV team photo)"],
  "Sharoken Audisho ()": ["photos/pf/sharoken-audisho-2007.jpg", "photos/2006-07-varsity.jpg", "Photo courtesy of the 2007 Spectrum yearbook (varsity & JV team photo)"],
  "Balil Dosa ()": ["photos/pf/balil-dosa-2007.jpg", "photos/2006-07-varsity.jpg", "Photo courtesy of the 2007 Spectrum yearbook (varsity & JV team photo)"],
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
  'Howard Fogel': ['photos/pf/howard-fogel-2003c.jpg', 'photos/2002-03-varsity-color.jpg', 'From the 2002-03 varsity team photo (courtesy of Sergio Alzate)'],
  'Mario Faso': ['photos/pf/mario-faso-2003c.jpg', 'photos/2002-03-varsity-color.jpg', 'From the 2002-03 varsity team photo (courtesy of Sergio Alzate)'],
  'Coach Lain': ['photos/pf/coach-lain-1971.jpg', 'photos/1970-71-varsity.jpg', 'Photo courtesy of the 1971 Spectrum yearbook (varsity team photo)'],
  "Coach Krieger": ["photos/pf/coach-krieger-1978.jpg", "photos/1977-78-varsity.jpg", "Photo courtesy of the 1978 Spectrum yearbook (varsity team photo)"],
  "Bill Mitz": ["photos/pf/bill-mitz-1978.jpg", "photos/1977-78-sophomore.jpg", "Photo courtesy of the 1978 Spectrum yearbook (sophomore team photo)"],
  "Coach Huff": ["photos/pf/coach-huff-1976.jpg", "photos/1975-76-varsity.jpg", "Photo courtesy of the 1976 Spectrum yearbook (varsity team photo)"],
  "D. Schusteff": ["photos/pf/d-schusteff-1975.jpg", "photos/1974-75-freshman.jpg", "Photo courtesy of the 1975 Spectrum yearbook (freshman team photo)"],
  "Gary Huff": ["photos/pf/gary-huff-1974.jpg", "photos/1973-74-freshman.jpg", "Photo courtesy of the 1974 Spectrum yearbook (freshman team photo)"],
  'Richard Yantz': ['photos/pf/richard-yantz-1973.jpg', 'photos/1972-73-varsity.jpg', 'Photo courtesy of the 1973 Spectrum yearbook (varsity team photo)'],
  'Bill Richardson': ['photos/pf/bill-richardson-1973.jpg', 'photos/1972-73-sophomore.jpg', 'Photo courtesy of the 1973 Spectrum yearbook (sophomore team photo)'],
  'Don Huff': ['photos/pf/don-huff-1973.jpg', 'photos/1972-73-freshman.jpg', 'Photo courtesy of the 1973 Spectrum yearbook (freshman team photo)'],
  "Chris Ravenna": ["photos/pf/chris-ravenna-2010.jpg", "photos/2009-10-varsity.jpg", "Photo courtesy of the 2010 Spectrum yearbook (varsity team photo)"],
  "Anthony Genovesi": ["photos/pf/anthony-genovesi-2010.jpg", "photos/2009-10-varsity.jpg", "Photo courtesy of the 2010 Spectrum yearbook (varsity team photo)"],
  "Rick Ramirez": ["photos/pf/rick-ramirez-2010.jpg", "photos/2009-10-varsity.jpg", "Photo courtesy of the 2010 Spectrum yearbook (varsity team photo)"],
  "Coach Snow": ["photos/pf/coach-snow-2010.jpg", "photos/2009-10-freshman.jpg", "Photo courtesy of the 2010 Spectrum yearbook (freshman team photo)"],
  "Martin Christian": ["photos/pf/martin-christian-2009.jpg", "photos/2008-09-varsity.jpg", "Photo courtesy of the 2009 Spectrum yearbook (varsity & JV team photo)"],
  "Coach Howe": ["photos/pf/coach-howe-2009.jpg", "photos/2008-09-varsity.jpg", "Photo courtesy of the 2009 Spectrum yearbook (varsity & JV team photo)"],
  "Bryan Wittersheim": ["photos/pf/bryan-wittersheim-2009.jpg", "photos/2008-09-varsity.jpg", "Photo courtesy of the 2009 Spectrum yearbook (varsity & JV team photo)"],
  "Coach Hutchison": ["photos/pf/coach-hutchison-2009.jpg", "photos/2008-09-varsity.jpg", "Photo courtesy of the 2009 Spectrum yearbook (varsity & JV team photo)"],
  "Bill Lowney": ["photos/pf/bill-lowney-2008.jpg", "photos/2007-08-varsity.jpg", "Photo courtesy of the 2008 Spectrum yearbook (varsity & JV team photo)"],
  "Sean Delahanty": ["photos/pf/sean-delahanty-2005.jpg", "photos/2004-05-freshman.jpg", "Photo courtesy of the 2005 Spectrum yearbook (freshman team photo)"],
  "Coach Goldstein": ["photos/pf/coach-goldstein-2005.jpg", "photos/2004-05-freshman.jpg", "Photo courtesy of the 2005 Spectrum yearbook (freshman team photo)"],
  "Dino Kalabogias": ["photos/pf/dino-kalabogias-2004.jpg", "photos/2003-04-varsity.jpg", "Photo courtesy of the 2004 Spectrum yearbook (varsity & JV team photo)"],
  "Ed Gimerez": ["photos/pf/ed-gimerez-2004.jpg", "photos/2003-04-varsity.jpg", "Photo courtesy of the 2004 Spectrum yearbook (varsity & JV team photo)"],
  "Artem Boldetskiy": ["photos/pf/artem-boldetskiy-2003.jpg", "photos/2002-03-freshman.jpg", "Photo courtesy of the 2003 Spectrum yearbook (freshman team photo)"],
  "Marv Bornschlegl": ["photos/pf/marv-bornschlegl-2001.jpg", "photos/2000-01-freshman.jpg", "Photo courtesy of the 2001 Spectrum yearbook (freshman team photo)"],
  "Matt Hampton": ["photos/pf/matt-hampton-1999.jpg", "photos/1998-99-varsity.jpg", "Photo courtesy of the 1999 Spectrum yearbook (varsity team photo)"],
  "Larry Fogel": ["photos/pf/larry-fogel-1998.jpg", "photos/1997-98-freshman-full.jpg", "Photo courtesy of the 1998 Spectrum yearbook (freshman team photo)"],
  "Steve Kasprzyk": ["photos/pf/steve-kasprzyk-1997.jpg", "photos/1996-97-freshman.jpg", "Photo courtesy of the 1997 Spectrum yearbook (freshman team photo)"],
  "Steve Hankenson": ["photos/pf/steve-hankenson-1996.jpg", "photos/1995-96-freshman.jpg", "Photo courtesy of the 1996 Spectrum yearbook (freshman team photo)"],
  "Jim Ossey": ["photos/pf/jim-ossey-1994.jpg", "photos/1993-94-varsity.jpg", "Photo courtesy of the 1994 Spectrum yearbook (varsity team photo)"],
  "Dan Rusk": ["photos/pf/dan-rusk-1992.jpg", "photos/1991-92-varsity.jpg", "Photo courtesy of the 1992 Spectrum yearbook (varsity team photo)"],
  "Paul Swanson": ["photos/pf/paul-swanson-1992.jpg", "photos/1991-92-freshman.jpg", "Photo courtesy of the 1992 Spectrum yearbook (freshman team photo)"],
  "Tony Tripicchio": ["photos/pf/tony-tripicchio-1991.jpg", "photos/1990-91-varsity.jpg", "Photo courtesy of the 1991 Spectrum yearbook (varsity & JV team photo)"],
  "George Jurinek": ["photos/pf/george-jurinek-1990.jpg", "photos/1989-90-varsity.jpg", "Photo courtesy of the 1990 Spectrum yearbook (varsity team photo)"],
  "Gary Hutchinson": ["photos/pf/gary-hutchinson-1989.jpg", "photos/1988-89-varsity.jpg", "Photo courtesy of the 1989 Spectrum yearbook (varsity team photo)"],
  "Ron Silverstein": ["photos/pf/ron-silverstein-1989.jpg", "photos/1988-89-varsity.jpg", "Photo courtesy of the 1989 Spectrum yearbook (varsity team photo)"],
  "M. Valenzia": ["photos/pf/m-valenzia-1989.jpg", "photos/1988-89-jv.jpg", "Photo courtesy of the 1989 Spectrum yearbook (JV team photo)"],
  "Karlo Harootunian": ["photos/pf/karlo-harootunian-1987.jpg", "photos/1986-87-freshman.jpg", "Photo courtesy of the 1987 Spectrum yearbook (freshman team photo)"],
  "Fred Richardi": ["photos/pf/fred-richardi-b.jpg", "photos/1982-83-varsity.jpg", "Photo courtesy of the 1983 Spectrum yearbook (varsity team photo)"],
  "Adil Kolovic": ["photos/pf/adil-kolovic-2007.jpg", "photos/2006-07-varsity.jpg", "Photo courtesy of the 2007 Spectrum yearbook (varsity & JV team photo)"],
};

/* Yearbook / action photos shown on a season page (team photos stay in Season_Summaries "Team Photo URL").
   Files live in photos/; tap a photo to open it full size. */
// Season recaps written from a yearbook: shown as a source line under the recap
const RECAP_SOURCES = { '1962-63': '1963 Spectrum yearbook', '1963-64': '1964 Spectrum yearbook', '1964-65': '1965 Spectrum yearbook', '1965-66': '1966 Spectrum yearbook', '1966-67': '1967 Spectrum yearbook', '1967-68': '1968 Spectrum yearbook', '1968-69': '1969 Spectrum yearbook', '1969-70': '1970 Spectrum yearbook', '1970-71': '1971 Spectrum yearbook', '1971-72': '1972 Spectrum yearbook', '1972-73': '1973 Spectrum yearbook', '1973-74': '1974 Spectrum yearbook', '1974-75': '1975 Spectrum yearbook', '1975-76': '1976 Spectrum yearbook', '1976-77': '1977 Spectrum yearbook', '1977-78': '1978 Spectrum yearbook', '1978-79': '1979 Spectrum yearbook', '1979-80': '1980 Spectrum yearbook', '1980-81': '1981 Spectrum yearbook', '1981-82': '1982 Spectrum yearbook', '1982-83': '1983 Spectrum yearbook', '1983-84': '1984 Spectrum yearbook', '1984-85': '1985 Spectrum yearbook', '1985-86': '1986 Spectrum yearbook', '1986-87': '1987 Spectrum yearbook', '1987-88': '1988 Spectrum yearbook', '1988-89': '1989 Spectrum yearbook', '1989-90': '1990 Spectrum yearbook', '1990-91': '1991 Spectrum yearbook', '1991-92': '1992 Spectrum yearbook', '1992-93': '1993 Spectrum yearbook', '1993-94': '1994 Spectrum yearbook', '1994-95': '1995 Spectrum yearbook', '1995-96': '1996 Spectrum yearbook', '1996-97': '1997 Spectrum yearbook', '1997-98': '1998 Spectrum yearbook', '1998-99': '1999 Spectrum yearbook', '1999-00': '2000 Spectrum yearbook', '2000-01': '2001 Spectrum yearbook', '2001-02': '2002 Spectrum yearbook', '2002-03': '2003 Spectrum yearbook', '2003-04': '2004 Spectrum yearbook', '2004-05': '2005 Spectrum yearbook', '2005-06': '2006 Spectrum yearbook', '2006-07': '2007 Spectrum yearbook', '2007-08': '2008 Spectrum yearbook' };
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
  '1981-82': { source: '1982 Spectrum yearbook', team: '1982 Spectrum yearbook', items: [
    ["photos/1981-82-team-watches.jpg", "The team watches with total concentration"],
    ["photos/1981-82-lobue.jpg", "Victory is won by Sammy LoBue"],
    ["photos/1981-82-zygmun.jpg", "Art Zygmun wrestles to victory"],
    ["photos/1981-82-santillan.jpg", "Ken Santillan awaits the decision"],
    ["photos/1981-82-kim.jpg", "Y. Kim maneuvers for position over his opponent"],
    ["photos/1981-82-richardi-rug.jpg", "Coach Richardi thanks Mrs. Eleanor Mulsoff and her daughter Mrs. LaManna for the wrestling rug"],
    ["photos/1981-82-varnavas.jpg", "D. Varnavas performs a power-half on his opponent"],
    ["photos/1981-82-hartoonian.jpg", "Coach Hartoonian demonstrates a new form of headlock"],
    ["photos/1981-82-turton-potts.jpg", "C. Turton (bottom) and S. Potts work on new moves during practice"],
  ] },
  '1982-83': { source: '1983 Spectrum yearbook', team: '1983 Spectrum yearbook', items: [
    ["photos/1982-83-cohen.jpg", "Senior Mark Cohen tries to subdue his opponent"],
    ["photos/1982-83-abed.jpg", "Senior Tim Abed uses some quick moves to take his opponent to the mat"],
    ["photos/1982-83-kolar.jpg", "After a tough match, sophomore Brad Kolar is victorious"],
    ["photos/1982-83-cohen-reversal.jpg", "The referee awards M. Cohen two points for the reversal"],
    ["photos/1982-83-control.jpg", "Keeping control, a West wrestler works his man"],
    ["photos/1982-83-grappler.jpg", "An Indian grappler has his opponent where he wants him"],
    ["photos/1982-83-cohen-control.jpg", "M. Cohen is in full control of his man late in the third period"],
    ["photos/1982-83-titans.jpg", "\"The Clash of the Titans\""],
    ["photos/1982-83-breakdown.jpg", "A West grappler executes a breakdown move"],
    ["photos/1982-83-richardi.jpg", "Coach Richardi gives a wrestler a few pointers between matches"],
    ["photos/1982-83-erickson.jpg", "Junior Steve Erickson tries to out-maneuver his opponent"],
    ["photos/1982-83-mccarthy.jpg", "Psyching out his foe, senior Tom McCarthy is ready to attack"],
    ["photos/1982-83-cheer.jpg", "Varsity wrestlers cheer a teammate on to victory"],
    ["photos/1982-83-tripicchio.jpg", "Junior Tony Tripicchio traps his opponent in a cradle for three points"],
  ] },
  '1983-84': { source: '1984 Spectrum yearbook', team: '1984 Spectrum yearbook', items: [
    ["photos/1983-84-lamanna.jpg", "Senior Bill LaManna squares off with his opponent"],
    ["photos/1983-84-erickson.jpg", "Senior Steve Erickson moves in for the pin"],
    ["photos/1983-84-lochner.jpg", "Junior Mike Lochner pins another opponent for a victory"],
    ["photos/1983-84-rotblatt.jpg", "Dan Rotblatt is proclaimed number one (the yearbook calls him a \"Super Sophomore,\" though he was a senior)"],
    ["photos/1983-84-unterberger.jpg", "Junior Matt Unterberger with the thrill of victory"],
    ["photos/1983-84-erickson-2.jpg", "Senior Steve Erickson"],
  ] },
  '1984-85': { source: '1985 Spectrum yearbook', team: '1985 Spectrum yearbook', items: [
    ["photos/1984-85-unterberger.jpg", "Senior Matt Unterberger takes down his opponent from Glenbard North"],
    ["photos/1984-85-albach.jpg", "Junior Barry Albach controls his opponent with a power half"],
    ["photos/1984-85-bravos.jpg", "Junior Dean Bravos lifts his opponent for a takedown; he went downstate to the state tournament"],
    ["photos/1984-85-kolar.jpg", "Senior Brad Kolar puts his New Trier opponent in a cradle"],
    ["photos/1984-85-lochner.jpg", "Senior Mike Lochner applies his power half"],
    ["photos/1984-85-kornit.jpg", "Senior Billy Kornit works for the pin against Deerfield"],
    ["photos/1984-85-wiltgen.jpg", "Junior varsity wrestler Mike Wiltgen after a superior decision over Proviso"],
    ["photos/1984-85-begoun.jpg", "Senior Rich Begoun works for control against Deerfield"],
    ["photos/1984-85-delphin.jpg", "Junior Frank Delphin covers his opponent from Glenbard North"],
    ["photos/1984-85-s-brabec.jpg", "Senior Steve Brabec sizes up his opponent on the way to a win over New Trier"],
    ["photos/1984-85-c-brabec.jpg", "Junior Craig Brabec controls his Glenbard North opponent with a power half"],
  ] },
  '1986-87': { source: '1987 Spectrum yearbook', team: '1987 Spectrum yearbook', items: [
    ["photos/1986-87-chang.jpg", "Senior Dave Chang, a dominant wrestler on the JV team, gains more points"],
    ["photos/1986-87-a-rudin.jpg", "An opponent tries to escape senior Andy Rudin's strong headlock"],
    ["photos/1986-87-antman.jpg", "Senior Joel Antman, primed for action, approaches his opponent"],
    ["photos/1986-87-g-rudin.jpg", "The victor: junior Greg Rudin, one of West's top wrestlers"],
    ["photos/1986-87-action.jpg", "Action from the 1987 Spectrum yearbook"],
    ["photos/1986-87-porter.jpg", "From the sidelines, Coach Bob Porter shouts encouragement to his wrestler"],
    ["photos/1986-87-clark.jpg", "Head to head: Indian Preston Clark faces an opponent"],
    ["photos/1986-87-stern.jpg", "Freshman Matt Stern overpowers his opponent"],
    ["photos/1986-87-tadelman.jpg", "Freshman Marc Tadelman, an asset to the varsity team, gets ready to compete"],
    ["photos/1986-87-mohrdieck.jpg", "Senior Greg Mohrdieck locks a hold on his opponent"],
    ["photos/1986-87-spiratos.jpg", "Fans cheer for junior George Spiratos as his opponent is pinned"],
  ] },
  '1987-88': { source: '1988 Spectrum yearbook', team: '1988 Spectrum yearbook', items: [
    ["photos/1987-88-nauman.jpg", "Senior Mike Naumann (printed \"Mike Nullman\") advances to take down his opponent"],
    ["photos/1987-88-gershbein.jpg", "Four-year veteran Mike Gershbein tries to pin his Highland Park opponent"],
    ["photos/1987-88-clark.jpg", "Preston Clark, with four years of experience, in complete control of the match"],
    ["photos/1987-88-tadelman.jpg", "Sophomore varsity wrestler Mark Tadelman prepares to move in for the takedown"],
    ["photos/1987-88-malkin.jpg", "98-pound freshman Elliot Malkin maintains control of his opponent"],
    ["photos/1987-88-atsaves.jpg", "Nick Atsaves waits for the opportunity to pin his opponent; he won by pin"],
  ] },
  '1988-89': { source: '1989 Spectrum yearbook', team: '1989 Spectrum yearbook', items: [
    ["photos/1988-89-youstra.jpg", "Senior Brett Youstra stacks his opponent; he went downstate to compete in the state finals"],
    ["photos/1988-89-bechar.jpg", "Senior Marc Bechar wins a two-point lead with an ankle-tight waist breakdown"],
    ["photos/1988-89-shapiro.jpg", "Senior Scott Shapiro overpowers his opponent and comes up with a victory"],
    ["photos/1988-89-spectators.jpg", "Wrestling has become a popular sport for students to take part in and watch"],
    ["photos/1988-89-amiel.jpg", "Howie Amiel takes his opponent down with an overhead lock"],
    ["photos/1988-89-varsity.jpg", "A varsity wrestler takes down his opponent"],
    ["photos/1988-89-murillo.jpg", "Junior Adrian Murillo wrestles his opponent as the referee signals"],
    ["photos/1988-89-referee.jpg", "Action from the 1989 Spectrum yearbook"],
    ["photos/1988-89-shimosawa.jpg", "Freshman Shintaro Shimosawa gives it his all for a victory"],
    ["photos/1988-89-dorf.jpg", "JV wrestler Ari Dorf works to earn points against his opponent"],
  ] },
  '1989-90': { source: '1990 Spectrum yearbook', team: '1990 Spectrum yearbook', items: [
    ["photos/1989-90-stern.jpg", "Varsity wrestler Matt Stern pins his opponent during a home meet"],
    ["photos/1989-90-ghandi.jpg", "Freshman Mahoot Ghandi gets his hand raised after winning his match"],
    ["photos/1989-90-gazdowicz.jpg", "Eric Gazdowicz on the mat"],
    ["photos/1989-90-gonzales.jpg", "Sophomore Ryan Gonzales faces his opponent as he plans his takedown"],
  ] },
  '1990-91': { source: '1991 Spectrum yearbook', team: '1991 Spectrum yearbook', items: [
    ["photos/1990-91-novoselsky.jpg", "Senior co-captain Matt Novoselsky crossfaces his opponent on the way to a conference win"],
    ["photos/1990-91-alper.jpg", "135-pounder Preston Alper ties up with his Highland Park opponent"],
    ["photos/1990-91-malkin.jpg", "140-pounder Elliott Malkin, a two-year varsity letterman, glances at his coach between periods"],
    ["photos/1990-91-hepner.jpg", "Junior Peter Hepner, eye to eye with his opponent, waits for the moment to shoot in"],
  ] },
  '1991-92': { source: '1992 Spectrum yearbook', team: '1992 Spectrum yearbook', items: [
    ["photos/1991-92-sideris.jpg", "Junior Nick Sideris in control in the third period of his match"],
    ["photos/1991-92-gowda.jpg", "Shashi Gowda uses a leg ride to control and turn his opponent"],
    ["photos/1991-92-shimosawa.jpg", "Senior Shintaro Shimosawa works for control of his opponent's arm; he missed qualifying for sectionals by only one match"],
  ] },
  '1992-93': { source: '1993 Spectrum yearbook', team: '1993 Spectrum yearbook', items: [
    ["photos/1992-93-berger.jpg", "Senior Jeff Berger discusses mat strategy with coaches Steve Kasprzyk and Howard Fogel, both former Niles Township wrestlers"],
    ["photos/1992-93-davino.jpg", "Co-captain Mark Davino, the 145-pound conference champ, pins another opponent"],
    ["photos/1992-93-ashbach.jpg", "All-conference senior Sol Ashbach controls his opponent with a two-on-one arm ride; he placed third at regionals at 112"],
    ["photos/1992-93-park.jpg", "Sophomore varsity starter Richard Park pins his opponent with a headlock"],
  ] },
  '1993-94': { source: '1994 Spectrum yearbook', team: '1994 Spectrum yearbook', items: [
    ["photos/1993-94-kim.jpg", "Senior Steve Kim stays up and tries to take control of his opponent"],
    ["photos/1993-94-torres.jpg", "Junior Chris Torres rises up victoriously with a fist of satisfaction"],
    ["photos/1993-94-hildebrandt.jpg", "Sophomore Erik Hildebrandt grabs hold of his opponent and overpowers him"],
    ["photos/1993-94-fogel.jpg", "Coach Howard Fogel gives an encouraging speech at the start of the meet"],
    ["photos/1993-94-yoon.jpg", "Sophomore Danny Yoon locks a hold onto his opponent as the crowd looks on"],
  ] },
  '1994-95': { source: '1995 Spectrum yearbook', team: '1995 Spectrum yearbook', items: [
    ["photos/1994-95-wishnick.jpg", "Senior Dave Wishnick prepares to cradle his opponent against Highland Park"],
    ["photos/1994-95-cimmarusti.jpg", "Sophomore Nick Cimmarusti locks up with a Highland Park opponent at West"],
    ["photos/1994-95-hedrick.jpg", "Senior John Hedrick tries to escape from his opponent at home against Waukegan"],
    ["photos/1994-95-kim.jpg", "Senior Dan Kim, who wrestled all four years at West, looks for an opening"],
  ] },
  '1995-96': { source: '1996 Spectrum yearbook', team: '1996 Spectrum yearbook', items: [
    ["photos/1995-96-loeffler.jpg", "Junior Justin Loeffler attempts a reversal against his opponent"],
    ["photos/1995-96-gitlin.jpg", "Sophomore Brian Gitlin works to pin his opponent"],
    ["photos/1995-96-smith-lama.jpg", "Juniors Matthew Smith and Joseph Lama: \"The wrestling team is not just a team, it is a family\" (1996 Spectrum)"],
    ["photos/1995-96-cimmarusti.jpg", "Junior Nicholas Cimmarusti works a chicken wing on his opponent"],
    ["photos/1995-96-kozlowski.jpg", "Captain Kent Kozlowski"],
  ] },
  '1996-97': { source: '1997 Spectrum yearbook', team: '1997 Spectrum yearbook', items: [
    ["photos/1996-97-horvath.jpg", "Winner! Freshman George Horvath wins over his Notre Dame opponent; he wrestled several varsity matches"],
    ["photos/1996-97-holmes.jpg", "Gotcha: junior Breandan Holmes puts his opponent in an uncomfortable position"],
    ["photos/1996-97-cimmarusti.jpg", "Senior varsity captain Nick Cimmarusti gets a congratulatory kiss from his mom"],
    ["photos/1996-97-costianis.jpg", "Pin-Ya: sophomore Eliot Costianis breaks his opponent down with a death grip"],
    ["photos/1996-97-schaab.jpg", "Aggression: sophomore Mike Schaab has a tight grip on his opponent in a bar arm"],
  ] },
  '1997-98': { source: '1998 Spectrum yearbook', team: '1998 Spectrum yearbook', items: [
    ["photos/1997-98-schaab.jpg", "Junior Mike Schaab works one shoulder at a time to get out of trouble"],
    ["photos/1997-98-spiegel.jpg", "Junior Jarrett Spiegel sizes up his opponent before the start of the match"],
    ["photos/1997-98-schaab-gbs.jpg", "Junior Mike Schaab (top) gets hold of the leg of his Glenbrook South opponent"],
    ["photos/1997-98-gawron.jpg", "Junior Tom Gawron holds his shoulders just inches above the mat"],
    ["photos/1997-98-kozlowski.jpg", "Freshman Kyle Kozlowski looks for a foothold before pushing his opponent away"],
  ] },
  '1998-99': { source: '1999 Spectrum yearbook', team: '1999 Spectrum yearbook', items: [
    ["photos/1998-99-brodsky.jpg", "Dave Brodsky"],
    ["photos/1998-99-quiz.jpg", "The yearbook's multiple-choice caption: \"This wrestler's name is a) Adrian Aponte b) Dan Poloz c) Coach Hampton or d) Matt Uyeno\""],
    ["photos/1998-99-coaches.jpg", "The coaches are just as much a part of the action as the wrestlers"],
    ["photos/1998-99-action-1.jpg", "Action from the 1999 Spectrum yearbook"],
    ["photos/1998-99-action-2.jpg", "Action from the 1999 Spectrum yearbook"],
    ["photos/1998-99-spiegel.jpg", "Senior Jarrett Spiegel, \"The Ram\""],
  ] },
  '1999-00': { source: '2000 Spectrum yearbook', team: '2000 Spectrum yearbook', items: [
    ["photos/1999-00-horvath.jpg", "Senior George Horvath has his Glenbrook South opponent down for the count"],
    ["photos/1999-00-nikolaev.jpg", "Junior Eugene Nikolaev tries to out-maneuver his Glenbrook South opponent"],
    ["photos/1999-00-rusinak.jpg", "Senior Anthony Rusinak has his opponent right where he wants him as he goes for the pin"],
  ] },
  '2000-01': { source: '2001 Spectrum yearbook', team: '2001 Spectrum yearbook', items: [
    ["photos/2000-01-ravenna.jpg", "Christopher Ravenna ('02) waits for the referee's whistle against Niles North"],
    ["photos/2000-01-alzate.jpg", "Sergio Alzate ('03) keeps his opponent in a headlock"],
    ["photos/2000-01-ravenna-feature.jpg", "Christopher Ravenna, varsity captain and Julio Adrian Aponte Award recipient"],
    ["photos/2000-01-patel.jpg", "Kaushal Patel ('01) works to turn his opponent; he won the match on points"],
    ["photos/2000-01-celebrate.jpg", "Varsity wrestlers celebrate after a win over New Trier"],
  ] },
  '2001-02': { source: '2002 Spectrum yearbook', team: '2002 Spectrum yearbook', items: [
    ["photos/2001-02-kalabogias.jpg", "Dino Kalabogias ('03) keeps his opponent down and off balance in the varsity win over Waukegan"],
    ["photos/2001-02-brackets.jpg", "Larry Masarsky ('02), Christopher Ravenna ('02), Aaron Bendel ('03) and Martin Gould ('05) hold up their brackets after the meet that put the team in a tie for first in the conference"],
  ] },
  '2002-03': { source: '2003 Spectrum yearbook', team: '2003 Spectrum yearbook', teamBy: { Varsity: 'Sergio Alzate (color print from his 2002-03 MVP plaque)' }, items: [
    ["photos/2002-03-niedzielski.jpg", "Lester Niedzielski ('03) sticks his tongue out as he prepares to make a move on his opponent"],
    ["photos/2002-03-gould.jpg", "Martin Gould ('05) attacks his opponent and uses all of his strength to keep him down"],
  ] },
  '2003-04': { source: '2004 Spectrum yearbook', team: '2004 Spectrum yearbook', items: [
    ["photos/2003-04-captains.jpg", "Captains Jack Gould ('04), Martin Gould ('05) and Vlad Bezuyevskiy ('04) go over the rules with the referee before the meet"],
    ["photos/2003-04-j-gould.jpg", "Jack Gould ('04) works his opponent down in the final seconds"],
    ["photos/2003-04-ralph.jpg", "Bernhard Ralph and his teammates watch the last match of the night against Evanston"],
    ["photos/2003-04-hutchinson.jpg", "Newcomer Lewis Hutchinson ('05) shows his strength during his six-minute match"],
    ["photos/2003-04-monreal-berner.jpg", "Dallas Monreal-Berner, one of the only girls on the team, showed her strength during meets"],
    ["photos/2003-04-m-gould.jpg", "Martin Gould ('05) with his first-place bracket from the regional at Maine South"],
  ] },
  '2004-05': { source: '2005 Spectrum yearbook', team: '2005 Spectrum yearbook', items: [
    ["photos/2004-05-m-gould.jpg", "Returning All-State wrestler Martin Gould ('05) at the Barrington Tournament"],
    ["photos/2004-05-maddex.jpg", "Tommy Maddex ('05) shows strength and the will to win"],
    ["photos/2004-05-seniors.jpg", "Seniors Lewis Hutchinson, Marty Gould and Max Estes after wrestling at the Fenton Tournament"],
    ["photos/2004-05-freshmen.jpg", "Freshman wrestlers applaud their teammates as they wait for their weight classes to be called"],
    ["photos/2004-05-d-gould.jpg", "David Gould ('08) takes his New Trier opponent to the mat at his first home meet"],
  ] },
  '2005-06': { source: '2006 Spectrum yearbook', team: '2006 Spectrum yearbook', items: [
    ["photos/2005-06-j-alsterda.jpg", "John Alsterda ('06) plans out his next move"],
    ["photos/2005-06-k-alsterda.jpg", "Kevin Alsterda ('08) stands proudly after a victory over a tough opponent"],
    ["photos/2005-06-chow.jpg", "Varsity wrestler Wesley Chow ('06) stays composed while pinning his opponent"],
    ["photos/2005-06-d-gould.jpg", "David Gould ('08) holds his opponent to the mat"],
  ] },
  '2006-07': { source: '2007 Spectrum yearbook', team: '2007 Spectrum yearbook', items: [
    ["photos/2006-07-action-1.jpg", "Action from the 2007 Spectrum yearbook"],
    ["photos/2006-07-action-2.jpg", "Action from the 2007 Spectrum yearbook"],
    ["photos/2006-07-action-3.jpg", "Action from the 2007 Spectrum yearbook"],
    ["photos/2006-07-action-4.jpg", "Action from the 2007 Spectrum yearbook"],
    ["photos/2006-07-action-5.jpg", "Action from the 2007 Spectrum yearbook"],
    ["photos/2006-07-action-6.jpg", "Action from the 2007 Spectrum yearbook"],
    ["photos/2006-07-action-7.jpg", "Action from the 2007 Spectrum yearbook"],
  ] },
  '2007-08': { source: '2008 Spectrum yearbook', team: '2008 Spectrum yearbook', items: [
    ["photos/2007-08-action-1.jpg", "Action from the 2008 Spectrum yearbook"],
    ["photos/2007-08-action-2.jpg", "Action from the 2008 Spectrum yearbook"],
    ["photos/2007-08-action-3.jpg", "Action from the 2008 Spectrum yearbook"],
  ] },
  '2008-09': { source: '2009 Spectrum yearbook', team: '2009 Spectrum yearbook', items: [
    ["photos/2008-09-action-1.jpg", "Action from the 2009 Spectrum yearbook"],
    ["photos/2008-09-action-2.jpg", "Action from the 2009 Spectrum yearbook"],
    ["photos/2008-09-action-3.jpg", "Action from the 2009 Spectrum yearbook"],
    ["photos/2008-09-action-4.jpg", "Action from the 2009 Spectrum yearbook"],
    ["photos/2008-09-action-5.jpg", "Action from the 2009 Spectrum yearbook"],
    ["photos/2008-09-action-6.jpg", "Action from the 2009 Spectrum yearbook"],
    ["photos/2008-09-action-7.jpg", "Action from the 2009 Spectrum yearbook"],
    ["photos/2008-09-1962.jpg", "A 1962 Niles West wrestler in a good defensive position as he faces his opponent (reprinted in the 2009 Spectrum)"],
  ] },
  '2009-10': { source: '2010 Spectrum yearbook', team: '2010 Spectrum yearbook', items: [
    ["photos/2009-10-action-1.jpg", "Action from the 2010 Spectrum yearbook"],
    ["photos/2009-10-action-2.jpg", "Action from the 2010 Spectrum yearbook"],
    ["photos/2009-10-action-3.jpg", "Action from the 2010 Spectrum yearbook"],
    ["photos/2009-10-action-4.jpg", "Action from the 2010 Spectrum yearbook"],
    ["photos/2009-10-action-5.jpg", "Action from the 2010 Spectrum yearbook"],
    ["photos/2009-10-action-6.jpg", "Action from the 2010 Spectrum yearbook"],
    ["photos/2009-10-action-7.jpg", "Action from the 2010 Spectrum yearbook"],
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
  '1981-82': {"Full Team": [["Front row", ["Spressa Jusufi", "Jill Leibowitz", "Dan Rotblatt=Dan Rotblatt (1984)", "Bill LaManna=Bill LaManna (1984)", "Alex Govis=Alex Govis (1983)", "Sally Cohen", "Shanna McLean"]], ["Second row", ["Jordon Lotsoff=Jordon Lotsoff ()", "Goeff Wexler=Goeff Wexler ()", "John Lee=John Lee ()", "Larry Fogle=Larry Fogel (1983)", "Tony Trippichio=Tony Tripicchio (1984)", "Phil Lotsoff=Phil Lotsoff (1984)", "Steve Brooks=Steve Brooks (1983)", "Rick Van Roeyen=Rick Van Roeyen (1982)", "Diana Santillian", "Ken Santillan=K. Santillan ()", "Tom McCarthy=Tom McCarthy (1983)", "Rich Tonsul=Rich Tonsul (1982)", "Matt Unterburger=Matt Unterberger (1985)"]], ["Third row", ["Coach Porter=@Bob Porter", "Coach Shane=@Coach Shane", "Coach Hartoonian=@Karlo Harootunian", "Dan Vishny=Dan Vishny ()", "Jim Horiike=Jim Horiike ()", "Art Zygmun=Art Zygmun (1982)", "Bill Numrich=Bill Numrich ()", "Tom Becknell=Tom Becknell ()", "Jim Ossey=Jim Ossey (1981)", "Sam LoBue=Sam Lobue (1982)", "Mark Cohen=Mark Cohen (1983)", "Randy Jemc=Randee Jemc (1984)", "Dave Gershbein=Dave Gershbein (1984)"]]], "Freshman": [["Top row", ["Coach Porter=@Bob Porter", "D. Lasky=D. Lasky (1985)", "D. Kolber=Dave Kolber (1985)", "S. Brabec=Steve Brabec ()", "B. Kormit=B. Kornit (1985)", "M. King=M. King (1985)", "R. Gerstein=R. Gerstein (1985)", "K. Wexler=K. Wexler (1985)", "B. Kolar=Brad Kolar (1985)", "H. …ang (cut off)", "D. Schmidt=D. Schmidt (1985)", "F. Epstein=F. Epstein (1985)", "T. Brabeck=T. Brabec (1985)"]], ["Middle row", ["P. Ruehrdanz=Pat Ruehrdanz (1985)", "M. Lochner=Mike Lochner (1985)", "K. Schulman=K. Schulman (1985)", "J. Noyola=J. Noyola (1985)", "K. …ner (cut off)", "R. Putz=R. Putz (1985)", "T. Hehn=T. Hehn (1985)"]], ["Bottom row", ["M. Silverstein=Mark Silverstein (1985)", "R. Begoun=Rich Begoun (1985)", "M. Unterberger=Matt Unterberger (1985)", "M. Pomerantz=M. Pomerantz (1985)"]]]},
  '1982-83': {"Varsity": [["Front row", ["Steve Erickson=Steve Erickson (1984)", "Brad Kolar=Brad Kolar (1985)", "Mark Cohen=Mark Cohen (1983)", "Mike Lochner=Mike Lochner (1985)", "Matt Unterburger=Matt Unterberger (1985)", "Tom McCarthy=Tom McCarthy (1983)", "Steve Brooks=Steve Brooks (1983)"]], ["Second row", ["Tony Tripicchio=Tony Tripicchio (1984)", "Pat Ruehrdanz=Pat Ruehrdanz (1985)", "Steve Brabec=Steve Brabec ()", "Phil Lotsoff=Phil Lotsoff (1984)", "Jose Gonzalez=Jose Gonzalez (1984)", "Dave Kolber=Dave Kolber (1985)", "Rob Gershbein=Robert Gershbein (1985)", "Louis Mitchell=Louis Mitchell ()", "Alex Govis=Alex Govis (1983)"]], ["Back row", ["Coach Porter=@Bob Porter", "Dan Rotblatt=Dan Rotblatt (1984)", "Mark Silverstein=Mark Silverstein (1985)", "Rich Begoun=Rich Begoun (1985)", "David Paul=David Paul ()", "Dean Bravos=Dean Bravos (1986)", "Dan McCarthy=Dan McCarthy ()", "Coach Richardi=@Fred Richardi"]]], "Freshman": [["Front row", ["S. Binstock=Scott Binstock (1986)", "E. Nutting=Eric Nutting (1986)", "E. Mirkovic=Ed Mirkovic (1986)", "B. Kim=B. Kim (1986)", "F. Delphin=Frank Delphin (1986)", "C. Brabec=Craig Brabec (1986)", "B. Boshes=B. Boshes (1986)"]], ["Back row", ["K. Kreiter=K. Kreiter (1986)", "A. Teschky=A. Teschky (1986)", "M. Wiltgen=Mike Wiltgen (1986)", "J. Angelakos=J. Angelakos (1986)", "B. Albach=Barry Albach (1986)", "D. St. Marie=Doug St. Marie (1986)", "T. George=Theodore George (1986)", "S. Baren=S. Baren (1986)", "D. Bravos=Dean Bravos (1986)", "Coach Porter=@Bob Porter"]]]},
  '1983-84': {"Varsity": [["Front row", ["B. LaManna=Bill LaManna (1984)", "M. Lochner=Mike Lochner (1985)", "D. Rotblatt=Dan Rotblatt (1984)", "S. Binstock=Scott Binstock (1986)", "B. Albach=Barry Albach (1986)", "M. Silverstein=Mark Silverstein (1985)", "N. Ackter=N. Akhter ()"]], ["Second row", ["F. Delphin=Frank Delphin (1986)", "R. Begoun=Rich Begoun (1985)", "M. Wilkin=M. Wilkin ()", "C. Brabec=Craig Brabec (1986)", "B. Kornit=B. Kornit (1985)", "J. Hansen=Joseph Hansen (1986)", "R. Bernstein=R. Bernstein ()"]], ["Third row", ["R. Jemc=Randee Jemc (1984)", "R. Gershbein=Robert Gershbein (1985)", "B. Koler=Brad Kolar (1985)", "D. Liebowitz=D. Liebowitz ()", "E. Nutting=Eric Nutting (1986)", "H. Chang=H. Chang ()", "S. Brabec=Steve Brabec ()"]], ["Back row", ["M. Unterberger=Matt Unterberger (1985)", "D. Kolber=Dave Kolber (1985)", "E. Mierkovic=Ed Mirkovic (1986)", "S. Erickson=Steve Erickson (1984)", "T. Trippichio=Tony Tripicchio (1984)", "D. St. Marie=Doug St. Marie (1986)", "P. Lotsoff=Phil Lotsoff (1984)", "D. Bravos=Dean Bravos (1986)", "L. Mitchell=Louis Mitchell ()", "P. Ruherdance=Pat Ruehrdanz (1985)", "D. Paul=David Paul ()"]]], "Freshman": [["Kneeling", ["E. Battaler=Erik Bataller (1987)", "P. Catern=Pat Cattern (1987)", "T. Anifiotis=T. Anifiotis (1987)", "J. McCulloh=JJ McCulloh (1987)", "P. Yi=P. Yi (1987)"]], ["Standing", ["Coach Porter Sr=@Bob Porter", "K. Bradburry=Kevin Bradbury (1987)", "J. Antman=Joel Antman (1987)", "K. Takiguchi=K. Takiguchi (1987)", "J. Medvidoski=Jerry Medved (1987)", "J. Kalo=J. Kalo (1987)", "M. Klapman=M. Klapman (1987)", "B. Barbvish=B. Barbvish (1987)", "A. Rudin=Andy Rudin (1987)", "T. Malkin=T. Malkin (1987)", "D. Chen=D. Chen (1987)"]]]},
  '1984-85': {"Full Team": [["Front row", ["J. Mededovsky=Jerry Medved (1987)", "B. Albach=Barry Albach (1986)", "M. Unterberger=Matt Unterberger (1985)", "M. Lochner=Mike Lochner (1985)", "S. Binstock=Scott Binstock (1986)", "P. Yi=P. Yi (1987)", "J. Atman=J. Atman ()", "A. Cohn=A. Cohn ()", "J. Hansen=Joseph Hansen (1986)"]], ["Second row", ["Coach J. Karlo Hartoonian=@Karlo Harootunian", "M. Silverstein=Mark Silverstein (1985)", "B. Barrish=B. Barrish ()", "B. Kornit=B. Kornit (1985)", "B. Kim=B. Kim (1986)", "F. Epstein=F. Epstein (1985)", "M. Wiltgen=Mike Wiltgen (1986)", "D. Bravos=Dean Bravos (1986)", "E. Nutting=Eric Nutting (1986)", "R. Gershbein=Robert Gershbein (1985)"]], ["Third row", ["Coach Fred Richardi=@Fred Richardi", "B. Kolar=Brad Kolar (1985)", "S. Brabec=Steve Brabec ()", "D. Kolber=Dave Kolber (1985)", "G. McCulloh=G. McCulloh ()", "D. Virchinsky=D. Virchinsky ()", "A. Poet=A. Poet ()", "C. Brabec=Craig Brabec (1986)", "E. Merkovic=Ed Mirkovic (1986)", "D. Paul=David Paul ()", "R. Begoun=Rich Begoun (1985)", "Coach Robert Porter=@Bob Porter"]], ["Back row", ["E. Brabec=Eric Brabec ()", "P. Taldone=P. Taldone ()", "J. Calo=J. Calo ()", "E. Bataller=Erik Bataller (1987)", "A. Rudin=Andy Rudin (1987)", "M. Klapman=M. Klapman (1987)", "E. Winandi=E. Winandi ()", "T. Moss=T. Moss ()", "J. Hartman=J. Hartman ()", "D. St. Marie=Doug St. Marie (1986)", "K. Bradbury=Kevin Bradbury (1987)", "A. Odishoo=A. Odishoo ()", "S. Volchenbaum=S. Volchenboum ()", "M. Hamideh=M. Hamideh ()"]]]},
  '1986-87': {"Team": [["Front row", ["Bob Pine=Bob Pine (1989)", "Matt Reznik=Matt Reznik ()", "Alan Auerbach=Alan Auerbach ()", "Ed Lee=Edward Lee (1989)", "Greg Rudin=Gregory Rudin (1988)", "John Lee=John Lee (1988)"]], ["Second row", ["Dave Chang=Dave Chang (1987)", "George Santillan=George Santillan (1988)", "Pablo Blanco=Pablo Blanco (1988)", "Scott D'Agostino=Scott D'Agostino (1988)", "Ramel Failma=Ramel Failma (1988)", "Jerry Medvedovsky=Jerry Medved (1987)", "Joel Antman=Joel Antman (1987)", "Pat Catten=Pat Cattern (1987)"]], ["Third row", ["Coach Harootunian=@Karlo Harootunian", "Tony Carollo=Tony Carollo (1988)", "Kevin Lochner=Kevin Lochner (1988)", "Pierce Andrews=Pierce Andrews ()", "Coach Porter Sr=@Bob Porter", "Mike Gershbein=Mike Gershbein (1988)", "Erik Bataller=Erik Bataller (1987)", "Preston Clark=Preston Clark (1988)", "Coach Spagnoli=@Chuck Spagnoli"]], ["Fourth row", ["Angelo Tsagalis=Angelo Tsagalis (1988)", "Kevin Bradbury=Kevin Bradbury (1987)", "Brad Jones=Brad Jones ()", "Eric Brabec=Eric Brabec ()", "Greg Mohrdieck=Greg Mohrdieck ()", "Joe Born=Joe Born (1987)"]]], "Freshman": [["Front row", ["Tim Sauerman=Tim Sauerman (1990)", "Do Young Son=Do Young Son (1990)"]], ["Second row", ["Howie Amiel=Howie Amiel (1990)", "Marc Tadelman=Marc Tadelman (1990)", "Marc Mar-Yohana=Marc Mar-Yohana (1990)", "Adrian Murillo=Adrian Murillo (1990)", "Danny Schnaitmann=Danny Schnaitmann (1990)", "Corey Stern=Corey Stern (1990)"]], ["Third row", ["Coach Spagnoli=@Chuck Spagnoli", "Ricky Danguilan=Ricky Danguilan (1990)", "Eric Hayes=Eric Hayes (1990)", "Bill Tsagalis=Bill Tsagalis (1990)", "Nadar Fakhoury=Nadar Fakhoury (1990)", "Rack Lee=Rack Lee (1990)", "Coach Harootunian=@Karlo Harootunian"]], ["Not pictured", ["Joe Adam=Joe Adam (1990)", "Nick Atsaves=Nick Atsaves (1990)", "Henry Chun=Henry Chun (1990)", "Matt Stern=Matt Stern (1990)", "Bret Strusiner=Bret Strusiner (1990)", "Riki Utsunomiya=Riki Utsunomiya (1990)"]]], "Full Team": [["Front row", ["Pablo Blanco=Pablo Blanco (1988)", "Dave Chang=Dave Chang (1987)", "Larry Wishnick=Larry Wishnick (1989)", "Marc Bechar=Marc Bechar (1989)", "David Rhee=David Rhee ()", "Greg Rudin=Gregory Rudin (1988)", "Rory Seleman=Rory Seleman (1989)", "Joe Patel=Joe Patel ()", "John Lee=John Lee (1988)", "Bob Pine=Bob Pine (1989)", "Jeff Goby=Jeff Goby ()", "Howie Arnesti=Howie Arnesti ()"]], ["Second row", ["Scott D'Agostino=Scott D'Agostino (1988)", "Alan Auerbach=Alan Auerbach ()", "Dennis Dougherty=Dennis Dougherty ()", "Pat Cattern=Pat Cattern (1987)", "Joel Antman=Joel Antman (1987)", "Imran Akhter=Imran Akhter ()", "Brett Youstra=Brett Youstra (1989)", "Tony Carollo=Tony Carollo (1988)", "Ramel Failma=Ramel Failma (1988)", "Jerry Medvedovsky=Jerry Medved (1987)", "Matt Reznik=Matt Reznik ()", "Scott Shapiro=Scott Shapiro (1989)"]], ["Third row", ["Coach Harootunian=@Karlo Harootunian", "George Santillan=George Santillan (1988)", "Ed Lee=Edward Lee (1989)", "Preston Clark=Preston Clark (1988)", "Kevin Lochner=Kevin Lochner (1988)", "Ross Luisi=Ross Luisi ()", "Mike Gershbein=Mike Gershbein (1988)", "Pierce Andrews=Pierce Andrews ()", "Erik Bataller=Erik Bataller (1987)", "Joe Camilli=Joe Camilli (1988)", "Kevin Hansen=Kevin Hansen (1989)", "Coach Porter Sr=@Bob Porter", "Coach Porter Jr.=@Bill Porter"]], ["Fourth row", ["Coach Spagnoli=@Chuck Spagnoli", "Chris Bradbury=Chris Bradbury ()", "Alan Vrbos=Alan Vrbos ()", "Matt Nowikowski=Matt Nowikowski ()", "Angelo Tsagalis=Angelo Tsagalis (1988)", "Eric Brabec=Eric Brabec ()", "Brad Jones=Brad Jones ()", "Joe Born=Joe Born (1987)", "Greg Mohrdieck=Greg Mohrdieck ()", "Kevin Bradbury=Kevin Bradbury (1987)", "George Sotiropoulos=George Sotiropoulos ()", "Jeff Seidman=Jeff Seidman ()"]]]},
  '1987-88': {"Varsity": [["Front row", ["Scott D'Agostino=Scott D'Agostino (1988)", "George Santillan=George Santillan (1988)", "Pablo Blanco=Pablo Blanco (1988)", "Spiro Tsipianitis=Spiro Tsipianitis ()", "Greg Rudin=Gregory Rudin (1988)", "Larry Wishnick=Larry Wishnick (1989)", "Bob Pine=Bob Pine (1989)", "Rory Seleman=Rory Seleman (1989)", "Andy Browder=Andy Browder ()", "John Lee=John Lee (1988)", "Scott Shapiro=Scott Shapiro (1989)"]], ["Second row", ["Rogie Calara=Rogie Calara ()", "Marc Bechar=Marc Bechar (1989)", "Ed Lee=Edward Lee (1989)", "Marc Tadleman=Marc Tadelman (1990)", "Tony Carollo=Tony Carollo (1988)", "Bill Pergl=Bill Pergl ()", "Ramel Failma=Ramel Failma (1988)", "Kevin Hansen=Kevin Hansen (1989)"]], ["Top row", ["Coach Porter Sr=@Bob Porter", "Brett Youstra=Brett Youstra (1989)", "Mike Nauman=Mike Naumann (1988)", "Joe Camilli=Joe Camilli (1988)", "Angelo Tsagalis=Angelo Tsagalis (1988)", "Mike Gershbein=Mike Gershbein (1988)", "Rack Lee=Rack Lee (1990)", "Preston Clark=Preston Clark (1988)", "Coach Porter Jr=@Bill Porter"]]]},
  '1988-89': {"Varsity": [["Front row", ["Scott Shapiro=Scott Shapiro (1989)", "Marc Bechar=Marc Bechar (1989)", "Rory Seleman=Rory Seleman (1989)", "Larry Wishnick=Larry Wishnick (1989)"]], ["Second row", ["Matt Stern=Matt Stern (1990)", "Marc Tadelman=Marc Tadelman (1990)", "Howie Amiel=Howie Amiel (1990)", "Kevin Hansen=Kevin Hansen (1989)", "Brett Youstra=Brett Youstra (1989)", "Bob Pine=Bob Pine (1989)"]], ["Back row", ["Coach Hutchinson=@Gary Hutchinson", "Sam Jones=Sam Jones ()", "Andy Lundsberg=Andy Lundsberg (1989)", "Bill Tsagalis=Bill Tsagalis (1990)", "Coach Silverstein=@Ron Silverstein"]]], "JV": [["Front row", ["Matthew Novoselsky=Matt Novoselsky ()", "Elliott Malkin=Elliot Malkin (1991)", "Ari Dorf=Ari Dorf ()", "Jordan Dorf=Jordan Dorf ()", "Riki Utsunomiya=Riki Utsunomiya (1990)"]], ["Second row", ["Michael Hartman=Michael Hartman ()", "Sun Jin Choi=Sung-Jin Choi ()", "Jim Ponto=Jim Ponto (1991)", "Preston Alper=Preston Alper (1991)", "Adrian Murillo=Adrian Murillo (1990)", "Spiro Tsipianitis=Spiro Tsipianitis ()"]], ["Back row", ["Peter Kardaras=Peter Kardaras ()", "Pete Axelrad=Pete Axelrad (1991)", "Matt Burns=Matt Burns ()", "Mike Cho=Mike Cho ()", "Coach Valenzia=@M. Valenzia"]]], "Freshman": [["Front row", ["Vince Luisi=Vince Luisi (1992)", "Chad Twoday=Chad Twoday (1992)", "Peter Hepner=Peter Hepner ()", "Shashi Gowda=Shashi Gowda (1992)", "Jose Gormaz=Jose Gormaz (1992)"]], ["Back row", ["Kurt Baran=Kurt Baran (1992)", "Steve Novakovsky=Steve Novakovsky (1992)", "Ryan Gonzales=Ryan Gonzalez (1992)", "Shintavo Shimosawa=Shintaro Shimosawa (1992)", "Coach Porter=@Bob Porter"]]]},
  '1989-90': {"Varsity": [["Bottom row", ["Ricky Ustonomia=Riki Utsunomiya (1990)", "Elliot Malkin=Elliot Malkin (1991)", "Matt Novaselsky=Matt Novoselsky ()"]], ["Second row", ["Joo Park=Joo Park ()", "Mark Tadelman=Marc Tadelman (1990)", "Corey Stern=Corey Stern (1990)", "Matt Stern=Matt Stern (1990)", "Peter Hepner=Peter Hepner ()", "Adrian Murillo=Adrian Murillo (1990)"]], ["Back row", ["Dan Rusk=@Dan Rusk", "Eric Gazdowicz=Eric Gazdowicz ()", "Bill Tsagalis=Bill Tsagalis (1990)", "Shintaro Shimawawa=Shintaro Shimosawa (1992)", "Coach George Jurnek=@George Jurinek"]]]},
  '1990-91': {"Varsity & JV": [["Front row", ["Nick Sideris=Nick Sideris (1993)", "Kevin Geimer=Kevin Geimer ()", "Shashi Gowda=Shashi Gowda (1992)", "Matt Novoselsky=Matt Novoselsky ()", "Elliott Malkin=Elliot Malkin (1991)", "Sol Ashbach=Sol Ashbach (1993)", "Andrew Park=Andrew Park (1994)", "Fadi Khoshaba=Fadi Khoshaba ()"]], ["Second row", ["Jordan Dorf=Jordan Dorf ()", "Mark Davino=Mark Davino (1993)", "Sung-Jin Choi=Sung-Jin Choi ()", "Murat Guzeldere=Murat Guzeldere ()", "Peter Hepner=Peter Hepner ()", "Mike Cho=Mike Cho ()", "Shintaro Shimosawa=Shintaro Shimosawa (1992)", "Preston Alper=Preston Alper (1991)"]], ["Third row", ["Coach Howard Fogel=@Howard Fogel", "Coach Tony Trippiccio=@Tony Tripicchio", "Keith Mutinoyic=Keith Mutinoyic ()", "Mike Parapetti=Mike Parapetti ()", "Ryan Gonzales=Ryan Gonzalez (1992)", "Peter Axelrad=Pete Axelrad (1991)", "Van Arpornrat=Van Arpornrat ()", "Coach Dan Rusk=@Dan Rusk"]]], "Freshman": [["Front row", ["Rolando Sanchez=Rolando Sanchez (1994)", "Jeff Pecs=Jeff Pecs (1994)", "Jeff Lin=Jeff Lin (1994)", "Brett Rubin=Brett Rubin (1994)", "Mike Jameson=Mike Jameson (1994)", "Jason Trylovich=Jason Trylovich (1994)", "Eddie Rayan=Eddie Rayan (1994)"]], ["Second row", ["Andy Glatz=Andy Glatz (1994)", "Andy Park=Andrew Park (1994)", "Abe Rayan=Abe Rayan (1994)", "Bon Hernadez=Bon Hernandez (1994)", "Russ Lukashefsky=Russ Lukashefsky (1994)", "Jeff Kougias=Jeff Kougias (1994)", "Aaron Miller=Aaron Miller (1994)", "Pravitt Kopsombut=Pravit Kopsombut (1994)", "Tom Fontana=Tom Fontana (1994)"]], ["Third row", ["Coach Swanson=@Paul Swanson", "Chris Gorka=Chris Gorka (1994)", "Mike Marks=Mike Marks (1994)", "Mike Krone=Mike Krone (1994)", "Steve Furno=Steve Furno (1994)", "Tom Watanabe=Tom Watanabe (1995)"]], ["Fourth row", ["Prafeek Datt=Prafeek Datt (1994)", "Dan Ryklin=Dan Ryklin (1994)", "George Lagis=George Lagis (1994)", "Paul Bienderer=Paul Bienderer (1994)", "Alex Mierin=Alex Meirin (1994)"]]]},
  '1991-92': {"Freshman": [["Front row", ["Vlad Khodosh=Vlad Khodosh ()", "Chris Torres=Chris Torres (1995)", "Keith Mukai=Keith Mukai (1995)", "Mat Javanshad=Mat Javanshad (1995)", "Don Sukatavanich=Don Sukatavanich ()", "Boris Batnnoff=Boris Batnnoff (1995)", "Richard Park=Rich Park (1995)", "Mike Lejeune=Mike Lejeune (1995)", "Dave Wishnick=Dave Wishnick (1995)"]], ["Second row", ["Lester Krzak=Lester Krzysik (1995)", "John Hedich=John Hedich (1995)", "Mike Farr=Mike Farr (1995)", "Dave Mitria=Dave Mitria (1995)", "Matt Malooly=Matt Malooly ()", "Kacper Stojowski=Kacper Stojowski ()", "Fran Hampanlis=Fran Hampanlis (1995)", "Faneed Atlast=Faneed Atlast (1995)"]], ["Third row", ["Coach Dan Rusk=@Dan Rusk", "Blau Chen=Blau Chen (1995)", "Chris Pozdol=Chris Pozdol (1995)", "Matt Shehan=Matt Shehan (1995)", "Matt Nuprin=Matt Nuprin (1995)", "Jack Burns=Jack Burns (1995)", "Josef Bergnan=Josef Bergnan ()", "Taryn Goyal=Tarun Goyal (1995)", "Coach Swanson=@Paul Swanson"]]], "Sophomore": [["Front row", ["Brett Rubin=Brett Rubin (1994)", "Eddie Rayon=Eddie Rayan (1994)"]], ["Second row", ["Andy Park=Andrew Park (1994)", "Jay Jay Volchenbaum=Jay Jay Volchenboum (1994)", "Mike Jameson=Mike Jameson (1994)", "Steve Kim=Steve Kim (1995)", "Bon Hernandez=Bon Hernandez (1994)", "Abe Rayon=Abe Rayan (1994)"]], ["Third row", ["Pravit Kopsombut=Pravit Kopsombut (1994)", "Alex Meirin=Alex Meirin (1994)", "Chung Wu=Chung Wu (1994)", "Coach Dan Rusk=@Dan Rusk", "George Lagis=George Lagis (1994)", "Chris Gorka=Chris Gorka (1994)", "Aaron Oberman=Aaron Oberman (1994)"]]], "Varsity": [["Front row", ["Kevin Geimer=Kevin Geimer ()", "Shashi Gowda=Shashi Gowda (1992)", "Nick Siceris=Nick Sideris (1993)", "Sol Ashbach=Sol Ashbach (1993)", "Mark Davino=Mark Davino (1993)"]], ["Second row", ["Coach Howard Fogel=@Howard Fogel", "Shintaro Shimosawa=Shintaro Shimosawa (1992)", "Jim Tsagalis=Jim Tsagalis (1993)", "Mike Parapetti=Mike Parapetti ()", "Peter Hepner=Peter Hepner ()", "Coach Dan Rusk=@Dan Rusk"]]]},
  '1992-93': {"Varsity": [["Front row", ["Sol Asbach=Sol Ashbach (1993)", "Abe Rayan=Abe Rayan (1994)", "Eric Mendoza=Eric Mendoza (1993)", "Eddie Rayan=Eddie Rayan (1994)", "Freddy Delgado=Freddy Delgado ()", "Dan Kim=Danny Kim (1995)"]], ["Second row", ["Mat Javanshad=Mat Javanshad (1995)", "Chris Torres=Chris Torres (1995)", "Mark Davino=Mark Davino (1993)", "Jay Jay Volchenboum=Jay Jay Volchenboum (1994)", "Vince Flores=Vince Flores ()", "Andy Rosenthal=Andy Rosenthal (1994)", "David Wishnick=Dave Wishnick (1995)", "Richard Park=Rich Park (1995)", "Joe Patyk=Joe Patyk ()", "Kerem Korkmaz=Kerem Korkmaz (1996)"]], ["Third row", ["Coach Steve Kasperzyk=@Steve Kasprzyk", "Prauit Kopsombut=Pravit Kopsombut (1994)", "Rick Lochner=Rick Lochner (1994)", "Danial Ilagon=Danial Ilagon ()", "John Hedrick=John Hedrick (1995)", "Nick Sideris=Nick Sideris (1993)", "Chris Gorka=Chris Gorka (1994)", "Angelo Apostolou=Angelo Apostolou ()", "Mike Jameson=Mike Jameson (1994)", "Steve Kim=Steve Kim (1995)", "Coach Howard Fogel=@Howard Fogel"]], ["Back row", ["Tom Wantanabe=Tom Watanabe (1995)", "Mike Farr=Mike Farr (1995)", "Matt Malooly=Matt Malooly ()", "Bill Spreitzer=Bill Spreitzer ()", "George Lagis=George Lagis (1994)", "David Hildebrandt=Dave Hildebrandt (1993)", "Vadim Fridman=Vadim Fridman ()", "Alex Huen=Alex Huen ()"]]], "JV": [["Front row", ["Chris Kriticos=Chris Kriticos ()", "Alex Garcia=Alex Garcia (1996)", "Gary Farr=Gary Farr ()", "Mas Nonaka=Mas Nonaka ()", "Mike Shimansky=Mike Shimanski (1996)"]], ["Second row", ["Rich Hoffman=Rich Hoffman ()", "Alex Actipis=Alex Actipis (1996)", "Keith Bonadanna=Keith Bonadanna ()", "Dennis Lee=Dennis Lee ()", "Peter Costianis=Pete Costianis (1996)", "Kent Kozlowski=Kent Kozlowski (1996)", "John Vopodic=John Vopodic ()"]], ["Third row", ["Coach Steve Kasperzyk=@Steve Kasprzyk", "Xavier Navarro=Xavier Navarro ()", "Mark Nabong=Mark Nabong (1996)", "James Flores=James Flores ()", "Matt Mendoza=Matt Mendoza ()", "Danny Yoon=Danny Yoon ()", "Coach Ken Lecomte=@Ken Lecompte", "Coach Howard Fogel=@Howard Fogel"]], ["Back row", ["George Rhee=George Rhee (1996)", "William Song=Will Song (1996)", "Bob Wescott=Bobby Wescott (1996)", "Erik Hildebrandt=Erik Hildebrandt (1996)", "Sean Strama=Sean Strama (1996)", "Dan Ruzicka=Dan Ruzicka (1996)", "Sam Tzakis=Sam Tzakis (1996)"]]]},
  '1993-94': {"Varsity": [["Front row", ["Danny Kim=Danny Kim (1995)", "Kent Kozlowski=Kent Kozlowski (1996)"]], ["Second row", ["Dave Wishnick=Dave Wishnick (1995)", "Jay Jay Volchenboum=Jay Jay Volchenboum (1994)", "captain Abe Rayan=Abe Rayan (1994)", "coach Howard Fogel=@Howard Fogel", "Rick Lochner=Rick Lochner (1994)", "Steve Kim=Steve Kim (1995)", "captain Eddie Rayan=Eddie Rayan (1994)"]], ["Back row", ["Coach James Ossey=@Jim Ossey", "Andy Rosenthal=Andy Rosenthal (1994)", "Pravit Kopsombut=Pravit Kopsombut (1994)", "Erik Hildebrandt=Erik Hildebrandt (1996)", "Bob Wescott=Bobby Wescott (1996)", "captain Chris Gorka=Chris Gorka (1994)", "Mike Jameson=Mike Jameson (1994)", "coach Steve Kasperzyk=@Steve Kasprzyk"]]], "JV": [["Front row", ["Chris Torres=Chris Torres (1995)", "James Patdu=James Patdu ()", "Al Gandhi=Al Gandhi ()", "Matt Javanshad=Mat Javanshad (1995)"]], ["Second row", ["Chuck Fagiano=Chuck Fagiano (1996)", "Pete Konstantos=Pete Konstantos (1997)", "George Rhee=George Rhee (1996)", "Mark Nabong=Mark Nabong (1996)", "Lester Krzysik=Lester Krzysik (1995)", "Danny Yoon=Danny Yoon ()"]], ["Top row", ["Coach James Ossey=@Jim Ossey", "John Hedrick=John Hedrick (1995)", "Joe Muszynski=Joe Muszynski ()", "coach Steve Kasperzyk=@Steve Kasprzyk", "Will Song=Will Song (1996)", "Pravit Kopsombut=Pravit Kopsombut (1994)", "coach Howard Fogel=@Howard Fogel"]]], "Freshman": [["Front row", ["Matt Smith=Matt Smith (1997)", "Nick Piekos=Nick Piekos (1997)", "Jason Abbey=Jason Abbey (1997)", "coach Howard Fogel=@Howard Fogel", "David Rosen=David Rosen (1997)", "Seth Miller=Seth Miller (1997)", "Justin Loeffley=Justin Loeffler (1997)"]], ["Middle row", ["David Craig=David Craig (1997)", "Eric Rosenbush=Eric Rosenbush (1997)", "David Janossy=David Janossy (1997)", "Hyung-Sup Kim=Hyung-Sup Kim (1997)", "Brett Youngsteadt=BJ Youngsteadt (1997)", "Ignatios Benetatos=Ignatius \"Dadi\" Benetatos (1997)", "Josh Smith=Josh Smith (1997)"]], ["Back row", ["Coach Steve Kasperzyk=@Steve Kasprzyk", "Brad Alper=Brad Alper (1997)", "Anand Soni=Anand Soni (1997)", "Louis Calamaras=Lou Calamaras (1997)", "Mark Purtell=Mark Purtell (1997)", "Gary Hocutt=Gary Hocutt (1997)", "Roumen Rayov=Roumen Rayov (1997)", "coach James Ossey=@Jim Ossey"]]]},
  '1994-95': {"Freshman": [["First row", ["Dan Flood=Dan Flood (1998)", "Joey Lama=Joey Lama (1998)", "Chris Karlin=Chris Karlin (1998)", "Brian Gitlin=Brian Gitlin (1998)"]], ["Second row", ["Dan Kim=Dan Kim (1998)", "Albert Goldstein=Albert Goldstein (1998)", "Kraig Foyteck=Kraig Foyteck (1998)", "Dan Cho=Dan Cho (1998)", "Adam Kriticos=Adam Kriticos (1998)", "Hoor Bhanpuri=Hoor Bhanpuri (1998)"]], ["Third row", ["Coach Fogel=@Howard Fogel", "Isho Zaia=Isho Zaia (1998)", "John Govis=John Govis (1998)", "Chester Chae=Chester Chae (1998)", "Coach Hankenson=@Steve Hankenson"]]], "Varsity": [["First row", ["Breandan Holmes=Breandan Holmes (1998)", "David Wishnick=Dave Wishnick (1995)", "Dan Kim=Danny Kim (1995)", "Kent Kozlowski=Kent Kozlowski (1996)", "Richard Park=Rich Park (1995)", "Matt Javanshad=Mat Javanshad (1995)"]], ["Second row", ["Coach Fogel=@Howard Fogel", "Will Song=Will Song (1996)", "Erik Hildebrandt=Erik Hildebrandt (1996)", "John Hedrick=John Hedrick (1995)", "Nick Cimmarusti=Nick Cimmarusti (1997)"]]], "JV": [["First row", ["Jason Boucher=Jason Boucher (1997)", "B.J. Youngsteadt=BJ Youngsteadt (1997)", "Bobby Mendoza=Bobby Mendoza (1997)", "Dadi Benetatos=Ignatius \"Dadi\" Benetatos (1997)", "Cliff Ramos=Cliff Ramos (1997)"]], ["Second row", ["Hyung-sup Kim=Hyung-Sup Kim (1997)", "Peter Costianis=Pete Costianis (1996)", "Anand Soni=Anand Soni (1997)", "George Rhee=George Rhee (1996)", "Brad Alper=Brad Alper (1997)", "Justin Loeffler=Justin Loeffler (1997)", "Andrew Pudosenov=Andrew Pudosenov ()"]], ["Third row", ["Coach Steve Kasprzyk=@Steve Kasprzyk", "Nick Mitria=Nick Mitria (1997)", "Louis Calamaras=Lou Calamaras (1997)", "Eric Vassilatos=Eric Vassilatos (1997)", "Gary Hocuh=Gary Hocutt (1997)", "Coach Fogel=@Howard Fogel"]]]},
  '1995-96': {"Varsity": [["Front row", ["Brian Gitlin=Brian Gitlin (1998)", "Breandan Holmes=Breandan Holmes (1998)"]], ["Second row", ["Brett J. Youngsteadt=BJ Youngsteadt (1997)", "Daniel Cho=Dan Cho (1998)", "Albert Goldstein=Albert Goldstein (1998)", "Anthony Ricotta=Tony Ricotta (1998)", "Kent Kozlowski=Kent Kozlowski (1996)", "Hyung-Sup Kim=Hyung-Sup Kim (1997)"]], ["Back row", ["Coach Howard Fogel=@Howard Fogel", "Nicholas Cimmarusti=Nick Cimmarusti (1997)", "Erik Hildebrandt=Erik Hildebrandt (1996)", "Justin Loffler=Justin Loeffler (1997)", "Daniel Kim=Dan Kim (1998)"]]], "JV": [["Front row", ["Joseph Lama=Joey Lama (1998)", "Matthew Smith=Matt Smith (1997)", "Jordan Freeman=Jordan Freeman (1997)", "Daniel Flood=Dan Flood (1998)"]], ["Second row", ["Gustavo Veliz=Gustavo Veliz (1997)", "Timothy Moy=Tim Moy (1997)", "James Lee=James Lee ()", "Daniel Cho=Dan Cho (1998)", "Kosta Benetatos=Kosta Benetatos ()", "Randy Plasencia=Randy Plasencia ()"]], ["Back row", ["Anthony Ricotta=Tony Ricotta (1998)", "Justin Loffler=Justin Loeffler (1997)", "Isho Zaia=Isho Zaia (1998)", "Coach Steve Kasprzyk=@Steve Kasprzyk", "John Kessel=John Kessel (1997)", "Marin Kramarz=Martin Kramarz (1998)", "Sean Henrick=Sean Henrick (1998)"]]], "Freshman": [["Front row", ["Michael Schaab=Mike Schaab (1999)", "Charlie Kim=Charlie Kim ()", "Rumson", "Neeson", "Telly Benetatos=Telly Benetatos (1999)", "Slava Medvin=Slava Medvin (1999)", "George Adamidis=George Adamidis (1999)", "Mickey Arabelovic=Mickey Arabelovic ()"]], ["Second row", ["Anthony Jones=Anthony Jones (1999)", "Jarrett Spiegel=Jarrett Spiegel (1999)", "Joseph Berg=Joseph Berg (1999)", "Baron Reznik=Baron Reznik (1999)", "Joseph Ravenna=Joe Ravenna (1999)", "Andrew Zalon=Andy Zalon ()", "Thomas Gawron=Tom Gawron (1999)", "Saad Quadri=Sa'ad Quadri (1999)"]], ["Back row", ["Robert Sher=Robert Sher ()", "Nicholas Endres=Nick Endres ()", "Eliot Costianis=Eliot Costianis (1999)", "Coach Steve Hankrenson=@Steve Hankenson", "Aaron Marshall=Aaron Marshall ()", "Dave Brodsky=Dave Brodsky (1999)", "Nathan Bradley=Nathan Bradley (1999)", "Chris Jordan=Chris Jordan (1999)"]]]},
  '1996-97': {"Freshman": [["Front row", ["Brian Dibasillo=Brian DiBasilio (2000)", "Adrian Julio Aponte=Julio Adrian Aponte (2000)", "Kevin Georgas=Kevin Georgas (2000)"]], ["Second row", ["Harris Abbassi=Harris Abassi (2000)", "Matt Isles=Matt Iles (2000)", "Jim Lombardo=Jim Lombardo (2000)", "Joung Park=Joung Park (2000)", "Tony Rusinak=Tony Rusinak (2000)", "George Horvath=George Horvath (2000)"]], ["Back row", ["Coach Steve Kasprzyk=@Steve Kasprzyk", "Ron Djiarno=Ron Djiarno (2000)", "Afirim Delisi=Afrim Delisi (2000)", "Ross Kozlowski=Ross Kozlowski (2000)", "Eric Weuruch=Eric Weyrauch (2000)"]]], "JV": [["Front row", ["Tony jones=Anthony Jones (1999)", "Slava Medvin=Slava Medvin (1999)", "Mike Schaab=Mike Schaab (1999)", "Saad Quadri=Sa'ad Quadri (1999)", "Mickey Arabelovic=Mickey Arabelovic ()"]], ["Second row", ["Jarret Spiegel=Jarrett Spiegel (1999)", "George Adamidis=George Adamidis (1999)", "Joe Ravenna=Joe Ravenna (1999)", "Reginald Michael=Reginald Michael ()", "Andy Zalon=Andy Zalon ()", "Tom Gawron=Tom Gawron (1999)", "Cliff Ramos=Cliff Ramos (1997)"]], ["Back row", ["Coach Larry Fogel=@Larry Fogel", "Luke Kim=Luke Kim ()", "Juan Alzate=Juan Alzate (1997)", "Eliot Costianis=Eliot Costianis (1999)", "David Brodsky=Dave Brodsky (1999)", "Sean Henrick=Sean Henrick (1998)"]]], "Varsity": [["Front row", ["Albert Goldstein=Albert Goldstein (1998)", "Nick Cimmarusti=Nick Cimmarusti (1997)", "Elliot Costanis=Eliot Costianis (1999)", "Dan Kim=Dan Kim (1998)"]], ["Second row", ["Hyung-Sup Kim=Hyung-Sup Kim (1997)", "Matt Smith=Matt Smith (1997)", "Breandan Holmes=Breandan Holmes (1998)", "Adam Kriticos=Adam Kriticos (1998)", "Tim Moy=Tim Moy (1997)", "Clifford Ramos=Cliff Ramos (1997)"]], ["Third row", ["Justin Loeffler=Justin Loeffler (1997)", "B.J. Youngsteadt=BJ Youngsteadt (1997)", "Coach Fogel=@Howard Fogel", "Brian Gitlin=Brian Gitlin (1998)", "John Kessel=John Kessel (1997)"]]]},
  '1997-98': {"Freshman": [["Front row", ["Kyle Kozlowski=Kyle Kozlowski (2001)", "Joel Caluncagon=Joel Caluncagon (2001)", "Artem Boldetsky=Artem Boldetskiy (2001)"]], ["Middle row", ["Natalie Phillips=Natalie Phillips (2001)", "Chris Lembessis=Chris Lembessis (2001)", "Vlad Kudinok=Vlad Kudinok (2001)", "Emmanuel Gomez=Emmanuel Gomez (2001)", "Renju Varunny=Renju Varunny (2001)", "Shaun Kimura=Shaun Kimura (2001)"]], ["Top row", ["Kaushal Patel=Kaushal Patel (2001)", "Ashish Soni=Ashish Soni (2001)", "Vitaly Gashpar=Vitally Gashpar (2001)", "Coach Larry Fogel=@Larry Fogel", "Chris Lee=Chris Lee (2001)", "Greg Toushin=Greg Toushin (2001)", "Will Alleguez=Will Alleguez (2001)"]], ["Not pictured", ["Jeremy Kowakami=Jeremy Kawakami ()"]]], "JV": [["Front row", ["Brian Dibasilio=Brian DiBasilio (2000)", "Peng Guo=Peng Guo (1998)", "Matt Iles=Matt Iles (2000)", "Tony Rusinak=Tony Rusinak (2000)", "Haaris Abassi=Harris Abassi (2000)"]], ["Middle row", ["Jason Limjoco=Jason Limjoco ()", "Jeff Holmblad=Jeff Holmblad ()", "Adrian Aponte=Julio Adrian Aponte (2000)", "Slava Medvin=Slava Medvin (1999)", "Afrim Delisi=Afrim Delisi (2000)", "Vince Claunch=Vince Claunch ()"]], ["Top row", ["Coach Mel Schmitt=@Mel Schmidt", "Ross Kozlowski=Ross Kozlowski (2000)", "Eric Weyrauch=Eric Weyrauch (2000)", "Tom Gawron=Tom Gawron (1999)", "Karl Lursky=Karl Lursky ()"]]], "Varsity": [["Front row", ["George Horvath=George Horvath (2000)", "Brian Dibasilio=Brian DiBasilio (2000)", "Matt Iles=Matt Iles (2000)"]], ["Middle row", ["Captain Breandan Holmes=Breandan Holmes (1998)", "Jarrett Spiegel=Jarrett Spiegel (1999)", "Dan Flood=Dan Flood (1998)", "Afrim Delisi=Afrim Delisi (2000)", "Mike Schaab=Mike Schaab (1999)", "Saad Quadri=Sa'ad Quadri (1999)"]], ["Top row", ["Coach Steve Kasprzyk=@Steve Kasprzyk", "Joe Ravenna=Joe Ravenna (1999)", "Ross Kozlowski=Ross Kozlowski (2000)", "Eliot Costianis=Eliot Costianis (1999)", "Captain Albert Goldstein=Albert Goldstein (1998)", "Adrian Aponte=Julio Adrian Aponte (2000)", "Coach Howard Folgel=@Howard Fogel"]], ["Not pictured", ["Captain Sean Henrick=Sean Henrick (1998)", "David Brodsky=Dave Brodsky (1999)"]]]},
  '1998-99': {"Freshman": [["Front row", ["Silio Sammano=Sliwo Samano (2002)", "Chris Ravenna=Chris Ravenna (2002)", "Chris Kimura=Chris Kimura (2002)", "Shoba Gouda=Shoba Gowda (2002)", "Dan Stock=Dan Stock (2002)"]], ["Middle row", ["Emmanuel Simon=Emmanuel Simon (2002)", "Manuel Roman=Manuel Roman (2002)", "Simon Chang=Simon Chang (2002)", "David Kramarz=David Kramarz (2002)", "Norman Moore=Norman Moore (2002)", "Larry Masarsky=Larry Masarsky (2002)", "Silvio Anca=Silvio Anca (2002)"]], ["Back row", ["Dan Subotich=Daniel Subotich (2002)", "Matt Uyeno=Matt Uyeno (2002)", "Coach Fogel=@Howard Fogel", "Coach Corrigan=@Chuck Corrigan", "Billy Toy=William Toy (2002)", "Dan Poloz=Dan Poloz (2002)"]]], "Varsity": [["Front row", ["George Horvath=George Horvath (2000)", "Bryan Dibasilio=Brian DiBasilio (2000)", "Jeremy Kawakami=Jeremy Kawakami ()", "Tony Rusniak=Tony Rusinak (2000)"]], ["Middle row", ["Jimmy Lochner=Jimmy Lochner (1999)", "Adrian Aponte=Julio Adrian Aponte (2000)", "Slava Medvin=Slava Medvin (1999)", "Jarett Speigel=Jarrett Spiegel (1999)", "Matt Iles=Matt Iles (2000)"]], ["Back row", ["Coach Fogel=@Howard Fogel", "Joe Ravenna=Joe Ravenna (1999)", "Kris Jordan=Chris Jordan (1999)", "Coach Hampton=@Matt Hampton", "Dave Brodsky=Dave Brodsky (1999)", "Mike Schaab=Mike Schaab (1999)"]]], "JV": [["Front row", ["Shaun Kimura=Shaun Kimura (2001)", "Kyle Kozlowski=Kyle Kozlowski (2001)"]], ["Middle row", ["Renju Varunny=Renju Varunny (2001)", "Emmanuel Gomez=Emmanuel Gomez (2001)", "Arten Boldelsky=Artem Boldetskiy (2001)", "Eugene Nikolaev=Eugene Nikolaev (2001)"]], ["Back row", ["Vitally Gashpar=Vitally Gashpar (2001)", "Coach Schimdt=@Mel Schmidt", "Kaushal Patel=Kaushal Patel (2001)"]]]},
  '1999-00': {"Varsity": [["First row", ["Shaun Kimura=Shaun Kimura (2001)", "George Horvath=George Horvath (2000)"]], ["Second row", ["Christopher Ravenna=Chris Ravenna (2002)", "Kyle Kozlowski=Kyle Kozlowski (2001)", "Eugene Nikolaev=Eugene Nikolaev (2001)", "Artem Boldetskiy=Artem Boldetskiy (2001)", "Anthony Rusinak=Tony Rusinak (2000)", "Brian Dibasilio=Brian DiBasilio (2000)"]], ["Third row", ["Coach Chuck Corrigan=@Chuck Corrigan", "Coach Howard Fogel=@Howard Fogel", "Kaushal Patel=Kaushal Patel (2001)", "Matthew Uyeno=Matt Uyeno (2002)", "Coach Mario Faso=@Mario Faso"]]], "JV": [["First row", ["Daniel Stock=Dan Stock (2002)", "Sliwo Samano=Sliwo Samano (2002)", "Christopher Kimura=Chris Kimura (2002)", "Rainier Reyes=Rainer Reyes ()", "Don Kim=Don Kim ()", "Brandon Murphy=Brandon Murphy ()"]], ["Second row", ["Emmanuel Simon=Emmanuel Simon (2002)", "Timothy Horvath=Tim Horvath (2002)", "Larry Masarsky=Larry Masarsky (2002)", "Daniel Subotich=Daniel Subotich (2002)", "David Kramarz=David Kramarz (2002)", "Daniel Poloz=Dan Poloz (2002)", "Babar Razzaq=Babar Razzaq ()"]], ["Third row", ["Coach Chuck Corrigan=@Chuck Corrigan", "Tom Elzanawski=Tom Elzanawski ()", "Matthew Petra=Matthew Petra (2001)", "William Toy=William Toy (2002)", "Coach Todd Fenchel=@Todd Fenchel", "Coach Mario Faso=@Mario Faso"]]], "Freshman": [["First row", ["Sarum Azul=Sarum Azul (2003)", "Kevin Henrick=Kevin Henrick (2003)", "Robert Finnerman=Robert Finnerman ()", "Aaron Bendel=Aaron Bendel (2003)", "Sean Finnerman=Sean Finnerman (2003)", "David Hawk=David Hawk (2003)", "Nicholas Jacobucci=Nicholas Jacobucci (2003)"]], ["Second row", ["Michael Holmes=Michael Holmes (2003)", "Lenny Hong=Lenny Hong (2003)", "Adil Kolovic=Adil Kolovic (2003)", "Steven Stein=Steven Stein (2003)", "James Ralph=James Ralph (2003)", "Cory Freeman=Cory Freeman (2003)", "Steve Sarangay=Steve Sarangay (2003)"]], ["Third row", ["Coach Marvin Bornschlegl=@Marv Bornschlegl", "Dino Kalabogias=Dino Kalabogias (2003)", "Eric Haizel=Eric Haizel (2003)", "Sergio Alzate=Sergio Alzate (2003)", "Chris Weitlich=Chris Neitlich (2003)", "Coach Bryan Wittersheim=@Bryan Wittersheim"]]]},
  '2000-01': {"Varsity & JV": [["Front row", ["Nicholas Jacobucci=Nicholas Jacobucci (2003)", "Emmanuel Simon=Emmanuel Simon (2002)", "Christopher Kimura=Chris Kimura (2002)", "Gary Kachaturian=Gary Kachaturian ()", "David Hawk=David Hawk (2003)", "Robert Finnerman=Robert Finnerman ()", "Shaun Kimura=Shaun Kimura (2001)"]], ["Second row", ["Michael Holmes=Michael Holmes (2003)", "Sean Finnerman=Sean Finnerman (2003)", "Timothy Horvath=Tim Horvath (2002)", "Nicholas Pizzolato=Nick Pizzolato (2003)", "Christopher Neitlich=Chris Neitlich (2003)", "Christopher Ravenna=Chris Ravenna (2002)", "Dino Kalabogias=Dino Kalabogias (2003)", "Aaron Bendel=Aaron Bendel (2003)", "Daniel Poloz=Dan Poloz (2002)"]], ["Third row", ["Coach Chuck Corrigan=@Chuck Corrigan", "Coach Howard Fogel=@Howard Fogel", "Kyle Kozlowski=Kyle Kozlowski (2001)", "Larry Masarsky=Larry Masarsky (2002)", "Artem Boldetskiy=Artem Boldetskiy (2001)", "Shaun Ralph=Shaun Ralph ()", "Coach Sean Delahanty=@Sean Delahanty", "Coach Mario Faso=@Mario Faso"]], ["Back row", ["Kaushal Patel=Kaushal Patel (2001)", "Matthew Uyeno=Matt Uyeno (2002)", "David Kramarz=David Kramarz (2002)", "Matthew Petra=Matthew Petra (2001)", "Sergio Alzate=Sergio Alzate (2003)", "Adil Kolovic=Adil Kolovic (2003)", "Cory Freeman=Cory Freeman (2003)"]]], "Freshman": [["Front row", ["Wayne Westby=Wayne Westby (2004)", "Jack Gould=Jack Gould (2004)", "Danny Carnow=Dan Carnow ()", "Garret Kozlowski=Garret Kozlowski ()", "Edward Rouzin-Moy=Edward \"EJ\" Rouzin-Moy ()", "Jeffrey Elster=Jeff Elster ()", "Jason Sachs=Jason Sachs (2004)", "Samir Bektasevic=Samir Bektasevic (2004)"]], ["Second row", ["Joey Galambos=Joey Galambos ()", "Patrick Nikodem=Patrick Nikodem (2004)", "Jon Levine=Jon Levine (2004)", "Charlie Gockenbach=Charlie Gockenbach ()", "Shaun Ralph=Shaun Ralph ()", "Damian Kulikowski=Damien Kulikowski (2004)", "Marc Javanshad=Marc Javanshad (2004)", "Vlad Bezuyevskiy=Vlad Bezuyevskiy (2004)", "Ryan Brkljacic=Ryan Brkljacic (2004)"]], ["Third row", ["Coach Bryan Wittersheim=@Bryan Wittersheim", "Kevin Borkenhagen=Kevin Borkenhagen (2004)", "Othon Gomez=Othon Gomez (2004)", "Eric Courtney=Eric Courtney (2004)", "David Lee=David Lee (2004)", "Iqbal Shariff=Iqbal Shariff (2004)", "Patrick Dogiakos=Patrick Dogiakos (2004)", "Coach Marv Bornschlegl=@Marv Bornschlegl"]], ["Back row", ["Greg Saraceno=Greg Saraceno (2004)", "Sherley Delma=Sherley Delma (2004)", "Charlie Piasny=Charlie Piasny (2004)", "Michael Johanson=Michael Johanson (2004)", "Andrew Johnson=Andrew Johnson (2004)", "Adrian Slemmons=Adrian Slemmons (2004)", "Adrian Briones=Adrian Briones ()"]]]},
  '2001-02': {"Freshman": [["Front row", ["Marc Klein=Marc Klein (2005)", "Zachary Zucherman=Zachary Zuckerman (2005)", "Jonathon Kollath=Jon Kollath (2005)", "Jorge Lopez=Jorge Lopez (2005)", "Kevin Kambool=Kevin Kambool (2005)"]], ["Second row", ["Matthew Schaab=Matthew Schaab (2005)", "Michael Croon=Mike Croon (2005)", "Marko Djordjevic=Marko Djordjevic (2005)", "Vladimir Borun=Vlad Borun (2005)", "Dimitri Dallas=Dimitri Dallas (2005)", "Paul Bialkowski=Paul Bialkowski (2005)", "Mike Kopera=Mike Kopera (2005)", "Jordan Rothstein=Jordan Rothstein ()"]], ["Third row", ["Coach Bryan Wittersheim=@Bryan Wittersheim", "Timothy Payne=Tim Payne (2005)", "Max Lee=Max Lee (2005)", "Peter Stilling=Peter Stilling (2005)", "Benjamin Fox=Benjamin Fox (2005)", "Dmitriy Pikovskiy=Dmitry Pikovskiy (2005)", "Coach Gimenez=@Coach Gimenez", "Coach Joe Ravenna=@Joe Ravenna"]], ["Fourth row", ["Alex Sacha=Alex Sacha (2005)", "Bryan Gartner=Bryan Gartner (2005)", "Michael Chon=Michael Chon (2005)", "Elliott Sang=Elliott Sang (2005)", "Timothy Gates=Timothy Gates (2005)", "Timothy O'Reilly=Tim O'Reilly (2005)", "Stephen Park=Stephen Park (2005)"]], ["Back row", ["Max Estes=Max Estes (2005)", "Chris Toy=Chris Toy (2005)", "Shehzad Lakhani=Shehzad Lakhani (2005)", "Thomas Maddex=Tommy Maddex (2005)", "Robert Pocztowski=Robert Pocztowski (2005)", "Sandor Nagyivan=Sandor Nagyivan (2005)"]]], "JV": [["Front row", ["Brian Mc Govern=Brian McGovern (2004)", "Marc Javanshad=Marc Javanshad (2004)", "Vlad Bezayevskiy=Vlad Bezuyevskiy (2004)", "Iqbal Sharif=Iqbal Shariff (2004)", "Jeffrey Elster=Jeff Elster ()", "Rendell Padilla=Rendell Padilla (2003)"]], ["Second row", ["David Lee=David Lee (2004)", "John Levine=Jon Levine (2004)", "Eric Courtney=Eric Courtney (2004)", "Chris Matsus=Chris Matsus ()", "Charlie Gockenbach=Charlie Gockenbach ()", "David Van Roeyen-Warda=David Van Roeyen-Warda ()", "Samir Bektasevic=Samir Bektasevic (2004)"]], ["Back row", ["Coach Sean Delahanty=@Sean Delahanty", "Adrian Slemmons=Adrian Slemmons (2004)", "Mike Artemchik=Mike Artemchik ()", "Charlie Piasny=Charlie Piasny (2004)", "George Michael=George Michael ()", "Coach Mario Faso=@Mario Faso"]]], "Varsity": [["Front row", ["E.J. Rouzin-Moy=Edward \"EJ\" Rouzin-Moy ()", "Jack Gould=Jack Gould (2004)", "Christopher Kimura=Chris Kimura (2002)", "Sean Finnerman=Sean Finnerman (2003)", "Martin Gould=Marty Gould (2005)", "Benjamin Shabad=Ben Shabad (2005)"]], ["Second row", ["Ryan Brkljacic=Ryan Brkljacic (2004)", "Daniel Poloz=Dan Poloz (2002)", "Dino Kalabogias=Dino Kalabogias (2003)", "Damien Kulikowski=Damien Kulikowski (2004)", "Shabbaz Ahmed=Shabbaz Ahmed (2003)", "Christopher Ravenna=Chris Ravenna (2002)"]], ["Back row", ["Coach Sean Delahanty=@Sean Delahanty", "Adil Kolovic=Adil Kolovic (2003)", "Jesis Colon=Jesus Colon (2003)", "Coach Howard Fogel=@Howard Fogel", "Matthew Uyeno=Matt Uyeno (2002)", "Larry Masarsky=Larry Masarsky (2002)"]], ["Not pictured", ["Aaron Bendel=Aaron Bendel (2003)", "Sergio Alzate=Sergio Alzate (2003)", "Michael Holmes=Michael Holmes (2003)", "David Kramarz=David Kramarz (2002)"]]]},
  '2002-03': {"Freshman": [["Front row", ["Jonathon Eng=Jon Eng (2006)", "Martin Christian=Martin Christian (2006)", "Michael Flannery=Michael Flannery (2006)"]], ["Second row", ["Benjamin Sun=Benjamin Sun (2006)", "Johnny Joseph=Johnny Joseph (2006)", "Matthew Goeber=Matthew Goeber (2006)", "Mohsin Fazil=Mohsin Fazil (2006)", "Marek Rzepka=Marek Rzepka (2006)"]], ["Back row", ["Coach Artem Boldetskiy=@Artem Boldetskiy", "Frank Marchman=Frank Marchman (2006)", "Michael Poloz=Michael Poloz (2006)", "Bernard Ralph=Bernhard Ralph (2006)", "Anthony Heard=Anthony Heard (2006)", "Coach Bryan Wittersheim=@Bryan Wittersheim"]]], "JV": [["Front row", ["Steve Vanderporten=Steve VanderPorten (2005)", "Zachary Zuckerman=Zachary Zuckerman (2005)", "Steven Janossy=Steven Janossy ()", "Bart Williams=Bart Williams ()", "Andrey Melikhov=Andrey Melikhov ()"]], ["Second row", ["Lester Niedzielski=Lester Niedzielski ()", "Michael Ferentinos=Michael Ferentinos ()", "Adrian Slemmons=Adrian Slemmons (2004)", "Anthony Hernandez=Anthony Hernandez ()", "Shaun Ralph=Shaun Ralph ()", "Rommel Cuevo=Rommel Cuevo ()"]], ["Back row", ["Coach Mario Faso=@Mario Faso", "Steven Stein=Steven Stein (2003)", "Thomas Maddex=Tommy Maddex (2005)", "Sergie Grebenschikov=Sergie Grebenschikov ()", "Max Estes=Max Estes (2005)", "Coach Sean Delahanty=@Sean Delahanty"]]], "Varsity": [["Front row", ["Benjamin Shabad=Ben Shabad (2005)", "Edward Rouzin-Moy=Edward \"EJ\" Rouzin-Moy ()", "Jordan Rothstein=Jordan Rothstein ()", "Robert Finnerman=Robert Finnerman ()", "Marc Klein=Marc Klein (2005)", "Rendell Padilla=Rendell Padilla (2003)"]], ["Second row", ["Martin Gould=Marty Gould (2005)", "Danny Carnow=Dan Carnow ()", "Marc Javanshad=Marc Javanshad (2004)", "Eric Courtney=Eric Courtney (2004)", "Captain Aaron Bendel=Aaron Bendel (2003)", "David Lee=David Lee (2004)", "James Ralph=James Ralph (2003)", "Shabbaz Ahmed=Shabbaz Ahmed (2003)", "Vlad Bezuyevskiy=Vlad Bezuyevskiy (2004)"]], ["Back row", ["Coach Mario Faso=@Mario Faso", "Dino Kalabogias=Dino Kalabogias (2003)", "Captain Sergio Alzate=Sergio Alzate (2003)", "Jesus Colon=Jesus Colon (2003)", "Captain Adil Kolovic=Adil Kolovic (2003)", "Sean Finnerman=Sean Finnerman (2003)", "Jack Gould=Jack Gould (2004)", "Coach Howard Fogel=@Howard Fogel"]]]},
  '2003-04': {"Freshman": [["Front row", ["Jeremy Klein=Jeremy Klein (2007)", "Emily Anderson=Emily Anderson (2007)", "Rich Karpushka=Rich Karpushka (2007)", "Salem Husary=Salem Husary (2007)", "Kevin Hogan=Kevin Hogan (2007)"]], ["Second row", ["Thomas Dugan=Thomas Dugan (2007)", "Daniel Howe=Dan Howe (2007)", "Kitcack Park=Kitcack Park (2007)", "Alex Ronning=Alex Ronning (2007)", "Neal Richardson=Neal Richardson (2007)", "Simon Pasia=Simon Pasia (2007)"]], ["Back row", ["Coach Sean Delahanty=@Sean Delahanty", "Chris Hernandez=Chris Hernandez (2007)", "Gourav Auluck=Gourav Auluck (2007)", "Christopher Davis=Christopher Davis (2007)", "Phil Trinh=Phil Trinh (2007)"]]], "Varsity & JV": [["Front row", ["Aaron Friedman=Aaron Friedman ()", "Martin Christian=Martin Christian (2006)", "Jonathan Eng=Jon Eng (2006)"]], ["Second row", ["Marc Klein=Marc Klein (2005)", "Martin Gould=Marty Gould (2005)", "Stephen Park=Stephen Park (2005)", "Zachary Zuckerman=Zachary Zuckerman (2005)", "Brian McGovern=Brian McGovern (2004)", "Dallas Monreal Berner=Dallas Monreal-Berner (2006)", "Edward Rouzin-Moy=Edward \"EJ\" Rouzin-Moy ()"]], ["Third row", ["Vlad Bezuyevskiy=Vlad Bezuyevskiy (2004)", "Jack Gould=Jack Gould (2004)", "Marc Javanshad=Marc Javanshad (2004)", "Coach Dino Kalabogias=@Dino Kalabogias", "Coach Bryan Wittersheim=@Bryan Wittersheim", "Coach Ed Gimerez=@Ed Gimerez", "Min Hong=Min Hong ()", "John Alsterada=John Alsterda (2006)"]], ["Fourth row", ["Teddy Kupiac=Teddy Kupiec ()", "Lewis Hutchinson=Lewis Hutchinson (2005)", "David Lee=David Lee (2004)", "Shaun Ralph=Shaun Ralph ()", "Iqbal Shariff=Iqbal Shariff (2004)", "Chris Grigoriou=Chris Grigoriou ()", "Wesley Chow=Wesley Chow ()", "Jordan Rothstein=Jordan Rothstein ()"]], ["Back row", ["Adrian Slemmens=Adrian Slemmons (2004)", "Anthony Hernandez=Anthony Hernandez ()", "Tommy Maddex=Tommy Maddex (2005)", "Bernhard Ralph=Bernhard Ralph (2006)", "John Davis=John Davis ()", "Max Estes=Max Estes (2005)", "Josh Solomon=Josh Solomon ()"]]]},
  '2004-05': {"Freshman": [["Front row", ["David Robertson=David Robertson (2008)", "Oz Barkhas=Olzvoi Barkhas (2008)", "Kenny Ivanovic=Kenny Ivanovic (2008)", "Anthony Calomino=Anthony Calomino (2008)"]], ["Second row", ["Kevin Alsterda=Kevin Alsterda (2008)", "Paul Dankha=Paul Dankha (2008)", "Ben Gould=Ben Gould (2008)", "John-Paul Monreal Berner=John Paul Monreal-Berner (2008)", "Billy Hayes=William \"Bud\" Hayes (2008)", "Tim Kosiba=Tim Kosiba (2008)", "Kyle Nakawatase=Kyle Nakawatase (2008)", "David Zaia=David Zaia (2008)"]], ["Third row", ["Coach Sean Delahanty=@Sean Delahanty", "Justin Ghofrani=Justin Ghofrani (2008)", "George Fourkas=George Fourkas (2008)", "George Yonan=George Yonan (2008)", "Matt Flores=Matt Flores (2008)", "Danny Krueger=Daniel Krueger (2008)", "Coach Goldstein=@Coach Goldstein"]], ["Back row", ["Michael Sanders=Michael Sanders (2008)", "Kevin Brooks=Kevin Brooks (2008)", "Wade Wicker=Wade Wicker (2008)", "Ibrahim Khan=Ibrahim Khan (2008)", "Henry Estes=Henry Estes (2008)", "George Lanzourakis=George Lanzourakis (2008)"]]], "Varsity & JV": [["Front row", ["Jeremy Dover=Jeremy Dover (2007)", "Martin Christian=Martin Christian (2006)", "Alex Ronning=Alex Ronning (2007)", "Aaron Friedman=Aaron Friedman ()", "Emily Anderson=Emily Anderson (2007)"]], ["Second row", ["Jonathan Eng=Jon Eng (2006)", "Marc Klein=Marc Klein (2005)", "Wesley Chow=Wesley Chow ()", "Teddy Kupiec=Teddy Kupiec ()", "Raanan Simand=Raanan Simand ()", "Dallas Monreal Berner=Dallas Monreal-Berner (2006)", "Kevin Hogan=Kevin Hogan (2007)", "David Gould=David Gould (2008)"]], ["Third row", ["Coach Chuck Corrigan=@Chuck Corrigan", "John Alsterda=John Alsterda (2006)", "Jordan Rothstein=Jordan Rothstein ()", "Coach Bryan Wittersheim=@Bryan Wittersheim", "Lewis Hutchinson=Lewis Hutchinson (2005)", "Martin Gould=Marty Gould (2005)", "Coach Lowney=@Bill Lowney"]], ["Back row", ["David Nejad=David Nejad ()", "Usman Khan=Usman Khan ()", "Max Estes=Max Estes (2005)", "Tommy Maddex=Tommy Maddex (2005)", "Ioan Cardos=Ioan Cardos ()", "Dan Howe=Dan Howe (2007)"]]]},
  '2005-06': {"Freshman": [["Front row", ["Conrad Zeisel=Conrad Zeisel (2009)", "Ethan Lanoff=Ethan Lanoff (2009)", "Christopher Olivares=Christopher Olivares (2009)", "Jesus Blanco=Jesus Blanco (2009)", "Andres Osori… (cut off)", "Jacob Ganellen=Jacob Ganellen (2009)"]], ["Second row", ["David Mummery=David Mummery (2009)", "Matthew Hutchinson=Matthew Hutchinson (2009)", "Johnnathan Bedoya=Johnnathan Bedoya (2009)", "Patrick Conrad=Patrick Conrad (2009)", "Alexander Alegria Arreaza=Alexander Alegria Arreaza (2009)", "Peter Nickell=Peter Nickell (2009)", "Dezmond Deal-Banks=Dezmond Deal-Banks (2009)", "Christopher Lieu=Christopher Lieu (2009)", "Ali Shariff=Ali Shariff (2009)", "Kenneth Sanchez=Ken Sanchez (2009)"]], ["Third row", ["Coach McDonagh=@Jay McDonagh", "Danyal Mukhi=Danyal Mukhi (2009)", "Jacob Friedland=Jacob Friedland (2009)", "Steven Morzy=Steven Morzy (2009)", "Timmy Tsang=Timmy Tsang (2009)", "Munkh Nyamsuren=Munkh Nyamsuren (2009)", "Brian Robak=Brian Robak (2009)", "Nichola… Gremley (cut off)", "Coach Corrigan=@Chuck Corrigan"]], ["Back row", ["Matthew Scheler=Matthew Scheler (2009)", "Johnathan May=Johnathan May (2009)", "Stephen Gabourel=Stephen Gabourel (2009)", "Jonathan Kowalczyk=Jonathan Kowalczyk (2009)", "Joseph Johnson=Joseph Johnson (2009)", "Abad Sharaf=Abad Sharaf (2009)", "Juan Lopez=Juan Lopez (2009)", "Jonathan Solovastr… (cut off)"]]], "Varsity": [["Front row", ["David Robertson=David Robertson (2008)", "Aaron Friedman=Aaron Friedman ()", "David Zaia=David Zaia (2008)", "Sally Audisho=Sally Audisho ()", "Martin Christian=Martin Christian (2006)", "Jeremy Dover=Jeremy Dover (2007)"]], ["Second row", ["Olzvoi Barkhas=Olzvoi Barkhas (2008)", "Jonathan Eng=Jon Eng (2006)", "Kevin Hogan=Kevin Hogan (2007)", "Timothy Kosiba=Tim Kosiba (2008)", "Kyle Nakawatase=Kyle Nakawatase (2008)", "John Alsterda=John Alsterda (2006)", "Dallas Monreal-Berner=Dallas Monreal-Berner (2006)", "David Gould=David Gould (2008)", "Yehuda Maman=Yehuda Maman ()", "Victor Suarez=Victor Suarez ()"]], ["Third row", ["Coach Lowney=@Bill Lowney", "Kevin Alsterda=Kevin Alsterda (2008)", "Justin Ghofrani=Justin Ghofrani (2008)", "George Yonan=George Yonan (2008)", "Alex Ronning=Alex Ronning (2007)", "Wesley Chow=Wesley Chow ()", "John Paul Monreal-Berner=John Paul Monreal-Berner (2008)", "Coach Wittersheim=@Bryan Wittersheim"]], ["Back row", ["Daniel Howe=Dan Howe (2007)", "Glenn McElfresh=Glenn McElfresh ()", "William Hayes=William \"Bud\" Hayes (2008)", "Wade Wicker=Wade Wicker (2008)", "George Lanzourakis=George Lanzourakis (2008)", "Daniel Krueger=Daniel Krueger (2008)", "Nicholas Lanzourakis=Nicholas Lanzourakis ()", "Usman Khan=Usman Khan ()"]]]},
  '2006-07': {"Varsity & JV": [["Front row", ["Jeremy Dover=Jeremy Dover (2007)", "Emily Anderson=Emily Anderson (2007)", "Andres Osorio=Andres Osorio ()", "Ethan Lanoff=Ethan Lanoff (2009)", "David Robertson=David Robertson (2008)"]], ["Second row", ["Ali Shariff=Ali Shariff (2009)", "Kevin Hogan=Kevin Hogan (2007)", "Sharoken Audisho=Sharoken Audisho ()", "Balil Dosa=Balil Dosa ()", "Patrick Conrad=Patrick Conrad (2009)", "Kenneth Sanchez=Ken Sanchez (2009)", "David Mummery=David Mummery (2009)", "Robert Hayes=Robert Hayes ()"]], ["Third row", ["Timothy Kosiba=Tim Kosiba (2008)", "John Paul Monreal-Berner=John Paul Monreal-Berner (2008)", "Kevin Alsterda=Kevin Alsterda (2008)", "Daniel Howe=Dan Howe (2007)", "George Yonan=George Yonan (2008)", "Alex Ronning=Alex Ronning (2007)", "David Gould=David Gould (2008)", "Patrick Hayes=Patrick Hayes ()"]], ["Back row", ["William Hayes=William \"Bud\" Hayes (2008)", "Coach Martin Christian=@Martin Christian", "Coach Rick Ramierez=@Rick Ramirez", "Coach Adil Kolovic=@Adil Kolovic", "Coach Bill Lowney=@Bill Lowney", "Coach Bryan Wittersheim=@Bryan Wittersheim", "Coach Sean Delahanty=@Sean Delahanty", "Usman Khan=Usman Khan ()"]]], "Freshman": [["Front row", ["Benjamin Rosen=Ben Rosen (2010)", "James Rosati=James Rosati (2010)", "Timothy Aguila=Timothy Aguila (2010)", "Jonathan Narcise=Jonathan Narcise (2010)", "Steven Stock=Steven Stock (2010)"]], ["Second row", ["Anthony Acajosi=Anthony Acajosi (2010)", "Michael Bahrmasel=Mike Bahrmasel (2010)", "John Yi=John Yi (2010)", "Kevin Villanueva=Kevin Villanueva (2010)", "Daniel Trausch=Daniel Trausch (2010)", "Jacob Miller=Jacob Miller (2010)", "Ricardo Quiroz=Ricardo Quiroz (2010)", "Carlos Rosario=Carlos Rosario (2010)", "Dean Kazamias=Kostandean Kazamias (2010)", "Jeffrey Portesky=Jeffrey Portesky (2010)"]], ["Third row", ["Coach Jay McDonagh=@Jay McDonagh", "Brendan Melnick=Brendan Melnick (2010)", "Billy Partalis=Billy Partalis (2010)", "Anthony Suarez=Anthony Suarez (2010)", "Christopher Nguyen=Christopher Nguyen (2010)", "Dylan Nunez=Dylan Nunez (2010)", "George Deamont=George Deamont (2010)", "Shinebayer Bumstead=Shinebayer Bumstead (2010)", "Coach Charles Corrigan=@Chuck Corrigan"]], ["Back row", ["Andrew Alsterda=Andrew Alsterda (2010)", "Eric Jensen=Eric Jensen (2010)", "Angelos Tripkos=Angelos Tripkos (2010)", "Shawn Afryl=Shawn Afryl (2010)", "Dimitrios Tripkos=Dimitrios Tripkos (2010)", "Kardiae Rucker=Kardiae Rucker (2010)", "Nathan Borjas=Nathan Borjas (2010)", "Collin Jaffe=Collin Jaffe (2010)"]]]},
  '2007-08': {"Varsity & JV": [["Front row", ["Steven Stock=Steven Stock (2010)", "Rabina Balbolan", "Timothy Aguila=Timothy Aguila (2010)", "Natalie Juarez", "Benjamin Rosen=Ben Rosen (2010)", "Annie Futia"]], ["Second row", ["Kenneth Sanchez=Ken Sanchez (2009)", "David Robertson=David Robertson (2008)", "Anthony Acajosi=Anthony Acajosi (2010)", "Jamal Johnson=Jamal Johnson (2009)", "Kevin Nguyen=Kevin Nguyen ()", "Kevin Burnett=Kevin Burnett ()", "Kostandean Kazamias=Kostandean Kazamias (2010)", "Victor Suarez=Victor Suarez ()", "Michael Bahrmasel=Mike Bahrmasel (2010)", "Stephen Robertson=Stephen Robertson (2011)"]], ["Third row", ["James Rosati=James Rosati (2010)", "David Mummery=David Mummery (2009)", "Kevin Villanueva=Kevin Villanueva (2010)", "Coach Rick Ramirez=@Rick Ramirez", "Coach Bryan Wittersheim=@Bryan Wittersheim", "Coach Bill Lowney=@Bill Lowney", "Ali Shariff=Ali Shariff (2009)", "Eric Ronning=Eric Ronning (2010)", "Andres Osorio=Andres Osorio ()"]], ["Fourth row", ["David Gould=David Gould (2008)", "Robert Hayes=Robert Hayes ()", "Dylan Mohoney-Muno=Dylan Mahoney-Muno ()", "Danyal Mukhi=Danyal Mukhi (2009)", "Adam Suljic=Adam Suljic ()", "Anthony Suarez=Anthony Suarez (2010)", "Christopher Nguyen=Christopher Nguyen (2010)", "David Shields=David Shields (2011)"]], ["Fifth row", ["Patrick Conrad=Patrick Conrad (2009)", "John Paul Monreal-Berner=John Paul Monreal-Berner (2008)", "Jacob Friedland=Jacob Friedland (2009)", "Andrew Alsterda=Andrew Alsterda (2010)", "Anes Kuduzovic=Anes Kuduzovic ()", "Nathan Borjas=Nathan Borjas (2010)", "Timothy Kosiba=Tim Kosiba (2008)"]], ["Back row", ["Zachary Igra=Zach Igra (2008)", "George Lanzourakis=George Lanzourakis (2008)", "Dimitrios Tripkos=Dimitrios Tripkos (2010)", "Angelos Tripkos=Angelos Tripkos (2010)", "Shawn Afryl=Shawn Afryl (2010)", "William Hayes=William \"Bud\" Hayes (2008)"]]], "Freshman": [["Front row", ["Theodore Kunach=Theodore Kunach (2011)", "James Hayes=James Hayes (2011)", "Constantine Davros=Constantine Davros (2011)", "Elias Shiheiber=Elias Shiheiber (2011)"]], ["Second row", ["Daniel Langer=Daniel Langer (2011)", "Jason Kaatz=Jason Kaatz (2011)", "Nadin Alijanovic=Nadin Alijanovic (2011)", "Matthew Gorski=Matthew Gorski (2011)", "Kevin Tena=Kevin Tena (2011)", "Zane Wagner=Zane Wagner (2011)", "Vishal Piryani=Vishal Piryani (2011)"]], ["Third row", ["Coach Chris Ravenna=@Chris Ravenna", "Ryan Sison=Ryan Sison (2011)", "Dabin Chen=Dabin Chen (2011)", "Damian Gomez=Damian Gomez (2011)", "David Galimore=David Galimore (2011)", "Coach Chuck Corrigan=@Chuck Corrigan"]], ["Back row", ["Patrick Zelazko=Patrick Zelazko (2011)", "Nicholas Flatley=Nicholas Flatley (2011)", "Ameen Salehitzangi=Ameen Salehitezangi (2011)", "Bayor Bayarsalkhan=Bayor Bayarsalkhan (2011)", "Kevin Maciuba=Kevin Maciuba (2011)"]]]},
  '2008-09': {"Varsity & JV": [["Front row", ["Timothy Aguila=Timothy Aguila (2010)", "Jacob Miller=Jacob Miller (2010)", "Mir Hussaini=Mir Hussaini ()", "Shinebayar Bumstend=Shinebayer Bumstead (2010)", "Elias Shiheiber=Elias Shiheiber (2011)", "Benjamin Rosen=Ben Rosen (2010)"]], ["Second row", ["Kenneth Sanchez=Ken Sanchez (2009)", "Michael Bahrmasel=Mike Bahrmasel (2010)", "Andres Osorio=Andres Osorio ()", "Kevin Kalappurayil=Kevin Kalappurayil ()", "Muhammad-Iyaz Cheema=Muhammad-Iyaz Cheema ()", "Munaiz Ahmed=Munaiz Ahmed ()", "Micah Simon=Micah Simon ()", "Nadin Alijanovic=Nadin Alijanovic (2011)", "Mustafa Salam=Mustafa Salam ()", "Carlos Rosario=Carlos Rosario (2010)", "Steven Stock=Steven Stock (2010)"]], ["Third row", ["Jamal Johnson=Jamal Johnson (2009)", "Joe Mummery=Joe Mummery ()", "Coach Christian=@Martin Christian", "Coach Howe=@Coach Howe", "Coach Wittersheim=@Bryan Wittersheim", "Coach Hutchison=@Coach Hutchison", "Coach Ramirez=@Rick Ramirez", "Zane Wagner=Zane Wagner (2011)", "Kostandean Kazamias=Kostandean Kazamias (2010)", "Kevin Nguyen=Kevin Nguyen ()"]], ["Fourth row", ["Mergan Batdelger=Mergan Batdelger ()", "Christopher Nguyen=Christopher Nguyen (2010)", "Dylan Mahoney-Muno=Dylan Mahoney-Muno ()", "Ryan Sison=Ryan Sison (2011)", "David Shields=David Shields (2011)", "Sunil Kallumkal=Sunil Kallumkal ()", "Anthony Suarez=Anthony Suarez (2010)", "Demarcus Curtis=Demarcus Curtis ()", "Khuram Khan=Khuram Khan ()"]], ["Fifth row", ["Steven Morzy=Steven Morzy (2009)", "Eric Ronning=Eric Ronning (2010)", "Andy Pham=Andy Pham ()", "Dabin Chen=Dabin Chen (2011)", "Zachary Warso=Zachary Warso ()", "Jesse Heng=Jesse Heng ()", "James Rosati=James Rosati (2010)", "Matthew Goodwin=Matthew Goodwin ()"]], ["Back row", ["Jacob Friedland=Jacob Friedland (2009)", "Matthew Scheler=Matthew Scheler (2009)", "Jeff Kim=Jeff Kim ()", "Ameen Salehitezangi=Ameen Salehitezangi (2011)", "Damian Gomez=Damian Gomez (2011)", "Omeed Esfahani=Omeed Esfahani ()", "Patrick Conrad=Patrick Conrad (2009)"]]], "Freshman": [["Front row", ["Christian Blanco=Christian Blanco (2012)", "Anthony Perez=Anthony Perez (2012)", "Zachary Kenney=Zachary Kenney (2012)", "Jahangir Hussain=Jahangir Hussain (2012)", "David Iverson=David Iverson (2012)", "Daniel Gassel=Daniel Gassel (2012)"]], ["Middle row", ["Milan Erturk=Milan Erturk (2012)", "Brandon Mueller=Brandon Mueller (2012)", "Jacob Uyeda=Jacob Uyeda (2012)", "Mitchel Hassim=Mitchel Hassim (2012)", "Norman Schwarkopf=Norman Schwarkopf (2012)", "Alexis Ayala=Alexis Ayala (2012)", "Teddy Jorrin=Teddy Jorrin (2012)"]], ["Back row", ["Coach Corrigan=@Chuck Corrigan", "Ryan Johanson=Ryan Johanson (2012)", "Demetrios Alevizos=Demetrios Alevizos (2012)", "Joe Ramos=Joe Ramos (2012)", "John Wheeler=John Wheeler (2012)", "Brian Kacynski=Brian Kacynski (2012)", "Frank Ramos=Frank Ramos (2012)", "Coach Ravenna=@Chris Ravenna"]]]},
  '2009-10': {"Freshman": [["Front row", ["Ridge Navarro=Ridge Navarro (2013)", "Connor Lee=Connor Lee (2013)", "Justin Mitchell=Justin Mitchell (2013)", "Sophia Catalano=Sophia Catalano (2013)", "Nathaniel Schapmann=Nathaniel Schapmann (2013)"]], ["Second row", ["Jaspal Singh=Jaspal Singh (2013)", "Nicholas Yonan=Nick Yonan (2013)", "Steven Apple=Steve Apple (2013)", "Michael Gonzales=Michael Gonzales (2013)", "Evangellos Kazamias=Evangellos Kazamias (2013)", "Carlos Trujillo=Carlos Trujillo (2013)", "Thomas Williams=Tom Williams (2013)", "Helen Terrell=Helen Terrell (2013)"]], ["Third row", ["Coach Corrigan=@Chuck Corrigan", "Kyle Colletta=Kyle Colletta (2013)", "Anthony Underwood=Anthony Underwood (2013)", "Muhammad Qureshi=Muhammad Qureshi (2013)", "Kevin Kauhfold=Kevin Kauhfold (2013)", "Jason Prado=Jason Prado (2013)", "Nino Mateo=Nino Mateo (2013)", "Marc Coss=Marc Coss (2013)", "Coach Snow=@Coach Snow"]], ["Fourth row", ["Zachary Mubark=Zachary Mubark (2013)", "Alexander Petroulakis=Alexander Petroulakis (2013)", "Libardo Coronado=Libardo Coronado (2013)", "Shayan Zulfiqar=Shayan Zulfiqar (2013)", "Nicholas Pignato=Nicholas Pignato (2013)", "Samuel Conrad=Sam Conrad (2013)", "Vaughn Monreal-Berner=Vaughn Monreal-Berner (2013)", "Albert Jarrett=Albert Jarrett (2013)"]], ["Back row", ["Cody Inglesby=Cody Inglesby (2013)", "Kyle Mchugh=Kyle Mchugh (2013)", "Bobby Tran=Bobby Tran (2013)", "Dustin Easter=Dustin Easter (2013)", "Andre Spence=Andre Spence (2013)", "Isaiah Gardner=Isaiah Gardner (2013)", "Darntriele Singleton=Darntriele Singleton (2013)"]]], "JV": [["Front row", ["Jeremy Sifuentes=Jeremy Sifuentes ()", "Alejandro Coronel=Alejandro Coronel ()", "Daniel Bembea=Daniel Bembea ()", "Shayan Aptinfar=Shayan Aptinfar ()", "Daniel Gassel=Daniel Gassel (2012)"]], ["Second row", ["Konstantinos Maris=Konstantinos Maris ()", "Sanchir Bayarsaikhan=Sanchir Bayarsaikhan ()", "Vaughn Monreal-Berner=Vaughn Monreal-Berner (2013)", "Samuel Conrad=Sam Conrad (2013)", "Demir Prasko=Demir Prasko ()", "Dimitar Toshkov=Dimitar Toshkov ()", "Zachary Kenney=Zachary Kenney (2012)"]], ["Back row", ["German Tumanov=German Tumanov ()", "Dabin Chen=Dabin Chen (2011)", "Ameen Salehitezangi=Ameen Salehitezangi (2011)", "Demetrios Alevizos=Demetrios Alevizos (2012)", "Jason Enviya=Jason Enviya ()", "Coach Ramirez=@Rick Ramirez"]]], "Varsity": [["Front row", ["Elias Shiheiber=Elias Shiheiber (2011)", "Michael Bahrmasel=Mike Bahrmasel (2010)", "Timothy Aguila=Timothy Aguila (2010)"]], ["Second row", ["Steven Stock=Steven Stock (2010)", "Christopher Nguyen=Christopher Nguyen (2010)", "Jesse Heng=Jesse Heng ()", "Sunil Kallumkal=Sunil Kallumkal ()", "Khuram Khan=Khuram Khan ()", "Mergen Batdelger=Mergan Batdelger ()", "Nadin Alijanovic=Nadin Alijanovic (2011)", "Benjamin Rosen=Ben Rosen (2010)"]], ["Third row", ["Kardiae Rucker=Kardiae Rucker (2010)", "Dylan Mahoney-Muno=Dylan Mahoney-Muno ()", "Coach Ravenna=@Chris Ravenna", "Coach Genovesi=@Anthony Genovesi", "Coach Ramirez=@Rick Ramirez", "Evan Shields=Evan Shields ()", "Anthony Suarez=Anthony Suarez (2010)"]], ["Back row", ["Eric Ronning=Eric Ronning (2010)", "Daniel Trausch=Daniel Trausch (2010)", "Bayarjargal Bayarsaikhan=Bayarjargal Bayarsaikhan ()", "Akeem Brackenridge=Akeem Brackenridge ()", "James Rosati=James Rosati (2010)", "Zachary Warso=Zachary Warso ()"]]]},
  '1973-74': {"Varsity": [["Top row", ["Coach Richard Yanz=@Richard Yantz", "P. Frazee=Paul Frazee (1974)", "K. Gokbudak=K. Gokbudak ()", "J. Springer=Jim Springer ()", "S. Spielman=S. Spielman ()", "R. Wilson=R. Wilson ()", "E. Anderson=E. Anderson ()", "C. McClean=C. McLean ()", "Coach Bob Porter=@Bob Porter"]], ["Row two", ["D. Bailey=D. Bailey ()", "R. Cohen=R. Cohen ()", "M. Schnurr=Mike Schnurr (1974)", "F. Verstraet=F. Verstraet ()", "M. DiBasilio=M. DiBasilio ()", "B. Burns=B. Burns ()", "J. Kaplan=J. Kaplan ()", "R. Schneider=R Schneider ()"]], ["Row three", ["M. Begoun=M. Begoun ()", "H. Trever=H. Trevor ()", "G. Hoshizaki=G. Hoshizaki ()", "M. Garcia=M. Garcia ()", "W. Diamond=W. Diamond ()", "B. Porter=Bob Porter (1977)"]]], "Sophomore": [["Top row", ["P. Dordick=P. Dordick ()", "W. Martin=W. Martin ()", "B. Wibel=B. Wibel ()", "J. Dulleck=J. Dulleck ()", "J. Bergreen=J. Bergreen ()", "B. Brandwein=B. Brandwein ()", "Coach W. Richardson=@Bill Richardson"]], ["Row two", ["L. Rotheiser=L. Rothheiser ()", "C. Hojnacki=C. Hojnacki ()", "M. Puetz=M. Puetz ()", "K. Beider=K. Beider ()", "M. Jakubik=M. Jakubik ()"]], ["Row three", ["M. Ericksen=M. Ericksen ()", "M. Halap=M. Halap ()", "M. Harris=M. Harris ()", "B. Brunning=B. Brunning ()"]]], "Freshman": [["Top row", ["Coach Gary Huff=@Gary Huff", "R. Kadota=R. Kadota (1977)", "F. Kruzinski=F. Kruzinski (1977)", "R. Johansen=R. Johansen (1977)", "R. Kenneth=R. Kenneth (1977)", "J. Deppong=J. Deppong (1977)", "T. Weld=T. Weld (1977)", "A. Kaplan=A. Kaplan (1977)"]], ["Row two", ["R. Conn=R. Conn (1977)", "S. Goldsher=S. Goldsher (1977)", "C. Berman=C. Berman (1977)", "M. Stern=M. Stern (1977)", "B. Rosset=B. Rosset (1977)", "M. Mooradian=M. Mooradian (1977)", "D. Meier=D. Meier (1977)"]], ["Row three", ["M. Jacobs=Mike Jacobs (1977)", "G. Blackman=G. Blackman (1977)", "D. Seidman=Don Seidman (1976)", "P. Mitsui=Paul Mitsui (1977)", "C. Becker=C. Becker (1977)", "P. Anderson=P. Anderson (1977)", "B. Casey=B. Casey (1977)"]]]},
  '1974-75': {"Varsity": [["Top row", ["Coach R. Yanz=@Richard Yantz", "D. Casey=D. Casey ()", "E. Anderson=E. Anderson ()", "F. Verstraet=F. Verstraet ()", "S. DiBasilio=S. DiBasilio ()", "B. Burns=B. Burns ()", "B. Martin=B. Martin ()", "M. Harris=M. Harris ()", "C. McLean=C. McLean ()", "J. Springer=Jim Springer ()", "R. Groeling=R. Groeling ()", "J. McNamara=J. McNamara ()", "Coach B. Porter=@Bob Porter"]], ["Bottom row", ["M. Rosen=M. Rosen ()", "L. Rotheiser=L. Rothheiser ()", "G. Cavalenes=G. Cavalenes ()", "B. Porter=Bob Porter (1977)", "B. Brunning=B. Brunning ()", "W. Diamond=W. Diamond ()", "B. Porter=Bill Porter (1978)", "R. Cohen=R. Cohen ()"]]], "Sophomore": [["Top row", ["Coach W. Richardson=@Bill Richardson", "C. Pizzolato=C. Pizzolato ()", "L. Atsaves=L. Atsaves ()", "R. Kadota=R. Kadota (1977)", "M. Manes=M. Manes ()", "S. Kaplan=S. Kaplan ()", "R. Johansen=R. Johansen (1977)", "E. Cohen=E. Cohen ()", "F. Kruczinski=F. Kruzinski (1977)", "T. Weld=T. Weld (1977)", "J. Graham=J. Graham ()", "C. Berman=C. Berman (1977)", "M. Chin=M. Chin ()"]], ["Bottom row", ["M. Stern=M. Stern (1977)", "M. Mooradion=M. Mooradian (1977)", "P. Anderson=P. Anderson (1977)", "C. Becker=C. Becker (1977)", "P. Wynn=P. Wynn ()", "P. Mitsui=Paul Mitsui (1977)", "B. Gokbudak=B. Gokbudak ()", "R. Kahn=R. Kahn ()", "M. Jacobs=Mike Jacobs (1977)", "B. Rosset=B. Rosset (1977)"]]], "Freshman": [["Top row", ["Coach Schusteff=@D. Schusteff", "R. Korb=Rich Korb (1978)", "M. Ehas=M. Ehas (1978)", "G. Dmytrot=G. Dmytrot (1978)", "T. Payne=T. Payne (1978)", "S. Goldstein=Scott Goldstein (1978)", "D. Vishny=D. Vishny (1978)"]], ["Row two", ["M. Calderon=M. Calderon (1978)", "K. Murphy=Kevin Murphy (1978)", "G. Portugal=G. Portugal (1978)", "M. Coward=Mike Coward (1978)", "R. Benjoya=R. Benjoya (1978)", "A. Coletto=A. Coletto (1978)"]], ["Row three", ["D. Ginsberg=D. Ginsberg (1978)", "C. Nudelman=C. Nudelman (1978)", "C. Ginsberg=C. Ginsberg (1978)", "C. Atsaves=Chris Atsaves (1978)", "J. Catune=Joe Catrone (1978)", "J. Lamm=J. Lamm (1978)"]]]},
  '1975-76': {"Varsity": [["Top row", ["Coach Huff=@Coach Huff", "L. Atsavas=L. Atsaves ()", "M. Stern=M. Stern (1977)", "B. Brandwein=B. Brandwein ()", "R. Johansen=R. Johansen (1977)", "D. Casey=D. Casey ()", "E. Cohen=E. Cohen ()", "M. Considine=M. Considine ()", "F. Krucinski=F. Kruzinski (1977)", "C. Berman=C. Berman (1977)", "Coach Porter=@Bob Porter"]], ["Row two", ["D. Sideman=Don Seidman (1976)", "H. Trevor=H. Trevor ()", "R. Kahn=R. Kahn ()", "B. Rossett=B. Rosset (1977)", "B. Martin=B. Martin ()", "M. Harris=M. Harris ()", "J. DeLeo=J. DeLeo ()", "C. Pizzalato=C. Pizzolato ()", "P. Anderson=P. Anderson (1977)"]], ["Row one", ["Bill Porter=Bill Porter (1978)", "Bob Porter=Bob Porter (1977)", "M. Jacobs=Mike Jacobs (1977)", "B. Gokbudak=B. Gokbudak ()", "C. Becker=C. Becker (1977)", "L. Topol=L. Topol ()", "P. Mitsui=Paul Mitsui (1977)"]]], "Sophomore": [["Top row", ["K. Ladin=Kevin Ladin ()", "M. Rappin=M. Rappin ()", "R. Benjoya=R. Benjoya (1978)", "L. Roberts=L. Roberts ()", "M. Coward=Mike Coward (1978)", "K. Murphy=Kevin Murphy (1978)", "R. Korb=Rich Korb (1978)"]], ["Bottom row", ["L. Pike=L. Pike ()", "R. Milewski=R. Milewski ()", "J. Catrone=Joe Catrone (1978)", "C. Ginsberg=C. Ginsberg (1978)", "J. Barasch=J. Barasch ()", "C. Atsaves=Chris Atsaves (1978)", "M. Bordenet=Mike Bordenet ()"]]], "Freshman": [["Top row", ["L. Pants=L. Pants (1979)", "M. Pollack=M. Pollack (1979)", "R. Weinraub=R. Weinraub (1979)", "D. Sackoff=D. Sackoff (1979)", "E. Gladden=E. Gladden (1979)", "B. Sienkowski=Bruce Sienkowski ()", "B. Heidkamp=B. Heidkamp (1979)", "J. Olander=J. Olander (1979)", "Coach Schusteff=@D. Schusteff"]], ["Row two", ["K. Ridley=K. Ridley (1979)", "S. Colletta=S. Colletta (1979)", "J. Provost=J. Provost (1979)", "N. Marquardt=N. Marquardt (1979)", "A. Gunnarson=A. Gunnarson (1979)", "M. Schwartz=Murray Schwartz (1979)", "J. Hosfield=J. Hosfield (1979)", "R. Catrone=Robby Catrone (1979)"]], ["Row three", ["J. Travis=Jeff Travis (1979)", "S. Edwards=Steve Edwards (1979)", "E. Chelby=E. Chelby (1979)", "J. Body=J. Body (1979)", "M. Abrams=Mitch Abrams (1979)", "E. Gokbudak=E. Gokbudak (1979)", "L. Stern=Larry Stern (1979)", "S. Binder=Steve Binder (1979)"]], ["Not shown", ["P. Mader=P. Mader (1979)", "K. Tralmer=K. Tralmer (1979)"]]]},
  '1976-77': {"Varsity": [["Top row", ["Coach Porter=@Bob Porter", "K. Murphy=Kevin Murphy (1978)", "L. Roberts=L. Roberts ()", "M. Coward=Mike Coward (1978)", "F. Kruzinski=F. Kruzinski (1977)", "M. Stern=M. Stern (1977)", "G. George=George George ()", "L. Atsaves=L. Atsaves ()", "Coach Yanz=@Richard Yantz"]], ["Row 2", ["R. Korb=Rich Korb (1978)", "C. Becker=C. Becker (1977)", "K. Ladin=Kevin Ladin ()", "M. Rappin=M. Rappin ()", "B. Rossett=B. Rosset (1977)", "J. Catrone=Joe Catrone (1978)", "A. Perl=A. Perl ()", "C. Atsaves=Chris Atsaves (1978)", "M. Jacobs=Mike Jacobs (1977)"]], ["Row 3", ["P. Mitsui=Paul Mitsui (1977)", "M. Bordenet=Mike Bordenet ()", "Bob Porter=Bob Porter (1977)", "B. Gokbudak=B. Gokbudak ()", "R. Milewski=R. Milewski ()", "Bill Porter=Bill Porter (1978)", "P. Shemroske=Pat Shemroske (1980)"]]], "Sophomore": [["Top row", ["C. Mueller=C. Mueller ()", "N. Mahan=N. Mahan ()", "B. Sienkowski=Bruce Sienkowski ()", "R. Catrone=Robby Catrone (1979)"]], ["Row 2", ["S. Nitsche=S. Nitsche ()", "M. Abrams=Mitch Abrams (1979)", "S. Fritz=S. Fritz ()"]], ["Bottom row", ["S. Binder=Steve Binder (1979)", "J. Travis=Jeff Travis (1979)", "S. Edwards=Steve Edwards (1979)", "L. Stern=Larry Stern (1979)"]]], "Freshman": [["Top row", ["Coach Schusteff=@D. Schusteff", "C. LaPak=Chris LaPak (1980)", "M. Besterman=Mitch Besterman (1980)", "M. Kasch=M. Kasch (1980)"]], ["Row 2", ["G. Rubiano=Gus Rubiano (1980)", "M. Chao=Mark Chao (1980)", "T. Sprague=Tom Sprague (1980)"]], ["Bottom row", ["R. Peterson=Rob Peterson (1980)", "M. Loukis=M. Loukis (1980)", "G. Rose=Gary Rose (1980)", "S. Rubinstein=Steve Rubenstein (1980)"]], ["Not pictured", ["C. Wheeler=Chris Wheeler (1980)", "B. Abrahams=B. Abrahams (1980)", "B. Sokniewicz=B. Sokniewicz (1980)", "J. Dittrich=J. Dittrich (1980)"]]]},
  '1977-78': {"Varsity": [["Top row", ["Coach Porter=@Bob Porter", "George George=George George ()", "Kevin Murphy=Kevin Murphy (1978)", "Robby Catrone=Robby Catrone (1979)", "Murray Schwartz=Murray Schwartz (1979)", "Bruce Sienkowski=Bruce Sienkowski ()", "Mike Coward=Mike Coward (1978)", "Coach Krieger=@Coach Krieger"]], ["Row 2", ["Mike Jacobs=Mike Jacobs (1977)", "Kevin Laden=Kevin Ladin ()", "Scott Goldstein=Scott Goldstein (1978)", "Chris Atsaves=Chris Atsaves (1978)", "Steve Binder=Steve Binder (1979)", "Joe Catrone=Joe Catrone (1978)"]], ["Bottom row", ["Bill Porter=Bill Porter (1978)", "Mike Bordenet=Mike Bordenet ()", "Jeff Travis=Jeff Travis (1979)", "Larry Stern=Larry Stern (1979)", "Tom Sprague=Tom Sprague (1980)", "Rich Korb=Rich Korb (1978)"]], ["Not pictured", ["Pat Shemroske=Pat Shemroske (1980)", "Gus Haramaras=Gus Haramaras ()"]]], "Sophomore": [["Standing", ["Rob Peterson=Rob Peterson (1980)", "Eric Keisel=Eric Keisel ()", "Daryl Musick=Daryl Musick ()", "Coach Mitz=@Bill Mitz", "Howard Stolberg=Howard Stolberg ()", "Mark Chai=Mark Chai ()", "Jim Brown=Jim Brown ()"]], ["Kneeling", ["Emmanuel Militois=Emmanuel Militois ()", "Steve Rubenstein=Steve Rubenstein (1980)", "Gary Rose=Gary Rose (1980)", "Pat Shemroske=Pat Shemroske (1980)", "Mike Buchinio=Mike Buchino ()"]], ["Not pictured", ["Al Moltz=Al Moltz ()", "Cris LaPak=Chris LaPak (1980)", "Mike Schuman=Mike Schuman ()"]]], "Freshman": [["Standing", ["Coach Huff=@Don Huff", "Jay Susaman=Jay Susaman (1981)", "Jeff Brown=Jeff Brown (1981)", "Paul Rooth=Paul Rooth (1981)", "Roger Wendt=Roger Wendt (1981)", "Dave Rubenstein=Dave Rubenstein (1981)"]], ["Kneeling", ["Marty Dean=Marty Dean (1981)", "Carlos Fadwel=Carlos Fadel ()", "Marc Zissman=Mark Zissman (1981)", "Steve Sanders=Steve Sanders (1981)", "Steve King=Steve King (1981)"]]]},
  '1978-79': {"Varsity": [["Row I", ["S. Edwards=Steve Edwards (1979)", "P. Shemroske=Pat Shemroske (1980)", "C. Wheeler=Chris Wheeler (1980)", "M. Buchino=Mike Buchino ()", "M. Dean=Marty Dean (1981)", "G. Rose=Gary Rose (1980)", "M. Zissman=Mark Zissman (1981)", "C. Fidel=C. Fidel ()", "R. Weissman=R. Weissman ()"]], ["Row II", ["G. Speizman=Gary Speizman ()", "D. Musick=Daryl Musick ()", "S. Binder=Steve Binder (1979)", "G. Harmaras=Gus Haramaras ()", "E. Kiesel=Eric Keisel ()", "M. Chao=Mark Chao (1980)", "M. Abrams=Mitch Abrams (1979)", "L. Stern=Larry Stern (1979)", "S. Bychowski=S. Bychowski ()"]], ["Row III", ["Manager W. Nemanich", "Coach Richardson=@Bill Richardson", "M. Schwartz=Murray Schwartz (1979)", "P. Mader=P. Mader (1979)", "B. Sienkowski=Bruce Sienkowski ()", "R. Wendt=Roger Wendt (1981)", "J. Coursey=Jerry Coursey ()", "D. Rubinstein=Dave Rubenstein (1981)", "J. Travis=Jeff Travis (1979)", "T. Sprague=Tom Sprague (1980)", "P. Rooth=Paul Rooth (1981)", "S. Milewski=Steve Melewske (1981)", "Coach Mitz=@Bill Mitz", "Coach Krieger=@Coach Krieger"]]], "Freshman": [["Top row", ["Coach John Porter", "Pete Bourdeair=Pete Bourdeair (1982)", "Walter Dones=Walter Dones (1982)", "Tim Schlueter=Tim Schlueter (1982)", "Dave Albach=Dave Albach (1982)", "Mike Figurelli=Mike Figurelli (1982)", "Mike McMillan=Mike McMillan (1982)"]], ["Middle row", ["Bob Kron=Bob Kron (1982)", "Angelo Valenti=Angelo Valenti (1982)", "Mike Rosnick=Mike Rosnick (1982)", "Craig Turton=Craig Turton (1982)", "Mark Ehas=Mark Ehas (1982)", "Stu Cohen=Stuart Cohen (1982)", "Johnny Perperas=Johnny Perperas (1982)"]], ["Bottom row", ["Paul Shemroske=Paul Shemroske (1982)", "Rob Bailey=Rob Bailey (1982)", "Kevin Kestler=Kevin Kessler (1982)", "Pete Perrota=Pete Perrota (1982)", "Todd Kasik=Todd Kasik (1982)"]]]},
  '1979-80': {"Varsity": [["Top row", ["Coach Richardson=@Bill Richardson", "Paul Rooth=Paul Rooth (1981)", "Mike Figurelli=Mike Figurelli (1982)", "Dave Rubenstein=Dave Rubenstein (1981)", "Jerry Coursey=Jerry Coursey ()", "Tim Schluter=Tim Schlueter (1982)", "Gus Haramarras=Gus Haramaras ()", "Dino Varnavas=Dino Varnavas (1982)", "Steve Milewski=Steve Melewske (1981)", "Mike McMillen=Mike McMillan (1982)", "George Milios=George Milios ()", "Craig Turton=Craig Turton (1982)", "Coach Huff=@Coach Huff", "Coach Nelson=@Coach Nelson"]], ["Second row", ["Chris Wheeler=Chris Wheeler (1980)", "Brian Murphy=Brian Murphy ()", "Mike Resnick=Mike Resnick ()", "Jack Havdalah=Jack Havdalah ()", "Gary Speizman=Gary Speizman ()", "Mark Chao=Mark Chao (1980)", "Ayhan Kideys=Ayhan Kideys ()", "Stuart Cohen=Stuart Cohen (1982)", "Earl Goldberg=Earl Goldberg ()"]], ["Third row", ["Bob Kilkenny=Bob Kilkenny ()", "Tod Kasik=Todd Kasik (1982)", "Rob Bailey=Rob Bailey (1982)", "Paul Shemroske=Paul Shemroske (1982)", "Gary Rose=Gary Rose (1980)", "Kevin Kessler=Kevin Kessler (1982)", "Chris Flommer=Chris Flommer ()"]], ["Last row (wrestlettes)", ["Shannon McLean", "Sharon Christensen", "Laura Gaughrin", "Jewel Desmond"]]], "Freshman": [["Standing", ["Coach Porter=@Bob Porter", "Bill Decker=Bill Decker (1983)", "Alex Mozner=Alex Mozner (1983)", "Rae Chao=Rae Chao (1983)", "Carl Ducha=Carl Ducha (1983)", "Shain Koshmen=Shain Koshmen (1983)", "Efrem Silensky=Efrem Silensky (1983)", "Scott Herbold=Scott Herbold (1983)"]], ["Kneeling", ["Mark Cohen=Mark Cohen (1983)", "Mike Stern=Mike Stern (1983)", "Dino Miliotis=Dino Miliotis (1983)", "Armin Babarian=Armin Babarian (1983)", "Steve Robinson=Steve Robinson (1983)", "Alan Citlerman=Alan Citlerman (1983)", "Bill Bravos=Bill Bravos (1983)", "Fred Stokes=Fred Stokes (1983)"]]]},
  '1980-81': {"Varsity": [["Top row", ["M. Haupers=M. Haupers ()", "S. Milewski=Steve Melewske (1981)", "D. Rubenstein=Dave Rubenstein (1981)", "A. Solomon=Al Selemon (1981)", "T. Cristopolis=Tim Christopolos (1982)", "S. McManaman=Steve McManamon (1981)", "A. Zygmun=Art Zygmun (1982)", "A. Herbold=A. Herbold ()", "J. Karnow=Jim Carnow (1983)", "Coach Fred Richardi=@Fred Richardi"]], ["2nd row", ["V. Onsey=V. Onsey ()", "M. Winston=Mark Winston (1983)", "D. Varnavas=Dino Varnavas (1982)", "S. Potts=Steve Potts (1982)", "J. Ossey=Jim Ossey (1981)", "N. Rowe=Nick Rowe (1981)", "K. Santillan=K. Santillan ()", "R. VanRoyan=Rick Van Roeyen (1982)"]], ["3rd row", ["S. Cristensen (wrestlette)", "J. McCarthy=Tom McCarthy (1983)", "C. Turton=Craig Turton (1982)", "D. Freedman=D. Freedman ()", "K. Hoss=Keith Hohs (1981)", "A. Govis=Alex Govis (1983)", "M. Pechter=Mike Pechter (1981)", "S. Sylvan=Steve Sylvan (1981)", "C. Mamari=Chris Mamaril (1982)", "C. Spreggins=C. Spreggins ()"]], ["4th row", ["S. McLean (wrestlette)", "R. Bailey=Rob Bailey (1982)", "S. Brooks=Steve Brooks (1983)", "M. Cohen=Mark Cohen (1983)", "F. Meridian=F. Meridian ()", "P. Kahn=Paul Kahan (1981)", "B. LaManna=Bill LaManna (1984)", "J. Wexler=J. Wexler ()", "L. Fullett (wrestlette)"]]], "JV": [["Top row", ["Save Welter=Save Welter ()", "Larry Fogel=Larry Fogel (1983)", "Jerry Coursey=Jerry Coursey ()", "Dino Varnavas=Dino Varnavas (1982)", "Dave Gershbein=Dave Gershbein (1984)", "Steve Potts=Steve Potts (1982)"]], ["Bottom row", ["Larry Blume=Larry Blume ()", "Bill Decker=Bill Decker (1983)", "Rob Bailey=Rob Bailey (1982)", "Paul Shemroske=Paul Shemroske (1982)", "Victor Ousey=Victor Ousey ()"]]]},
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
      ['First row', ['J. McMurry', 'J. Wernikoff', 'M. Friedman', 'J. Cutrone=Jack Cutrone (1966)', 'R. Taylor', 'G. Steinberg']],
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
      ['Third row', ['D. Schmidt=D. Schmidt (1972)', 'P. Clesi', 'A. Holstein', 'E. Turton', 'J. Astrene', 'R. Ferrard']],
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
      ['First row', ['J. Kahn', 'W. Kummerow', 'M. Cahan', 'G. Lindeman=Gary Lindemann ()', 'S. Sweinsberg', 'R. Lain', 'J. Blitztein=Joel Blitstein (1963)', 'H. Simon']],
      ['Second row', ['Mr. Charles Anderson=@Charles Anderson', 'C. Chang=Charlie Chang ()', 'D. Baumhart=D. Baumhart ()', 'J. Davidow', 'D. Lipman=Doug Lipman (1964)', 'S. Shipka', 'R. Henrikson=Ray Henriksen (1963)', 'B. Feigenbaum', 'J. Yardly=Jim Yardley ()', 'Mr. Robert Porter=@Bob Porter']],
      ['Third row', ['R. Thigpen', 'B. Grossman', 'R. Herkert', 'J. Cutrone=James Cutrone (1964)', 'G. Maston=Glenn Masten ()', 'D. Herkert', 'T. Forsberg=Ted Forsberg (1964)', 'L. Mink', 'J. Pitzer=Joe Pitzer ()']],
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
  const ssGroups = [['v', 'Varsity', ''], ['j', 'JV / Soph', 'JV / Soph'], ['fs', 'Frosh-Soph', 'Frosh-Soph'], ['f', 'Freshman', 'Freshman']]
    .map(([id, l, k]) => [id, l, statRows.filter(r => (r.lvl || '') === k)]).filter(g => g[2].length);
  const starNote = rows => rows.some(r => r.est || r.mv || r.tpMin) ? `<p class="muted small" style="margin-top:6px">${rows.some(r => r.est || r.mv) ? '* Counted from the bouts on file only (newspaper and other sources), so likely incomplete. Not an official season record.' : ''}${rows.some(r => r.tpMin) ? ' ' + TP_MIN_NOTE : ''}</p>` : '';
  // lower-level dual records from the results on file (varsity's official record is the big tile)
  const lvRec = l => { if (l === 'Varsity') return ''; const d = s.events.filter(e => e.level === l && e.type === 'Dual'), c = o => d.filter(e => e.result === o).length; return c('W') + c('L') + c('T') ? `${c('W')}-${c('L')}${c('T') ? '-' + c('T') : ''}` : ''; };
  const photos = (s.photo || '').split(/\s*[;\n]\s*/).filter(Boolean).map((x, j) => { const m = x.match(/^([^:]{1,30}):\s*(?!\/\/)(.+)$/); return m && !/^https?$/i.test(m[1]) ? { label: m[1].trim(), url: m[2].trim() } : { label: j ? 'Photo ' + (j + 1) : 'Varsity', url: x.trim() }; });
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
  ${ssGroups.length ? `<h2>Individual stats</h2>${ssGroups.length > 1 ? `<div class="chips" id="sslv">${ssGroups.map(([id, l, rows], j) => `<button class="chip${j ? '' : ' on'}" data-s="${id}">${l}<span class="chip-rec">${rows.length}</span></button>`).join('')}</div>` : ''}` : ''}
  ${ssGroups.map(([id, , rows], j) => `<div id="ss${id}"${j ? ' hidden' : ''}>${table('sst' + id, [], [], 'won')}${starNote(rows)}</div>`).join('')}
  <div class="pager">${prev ? `<a class="btn ghost" href="#/s/${enc(prev.id)}">‹ ${esc(prev.id)}</a>` : '<span></span>'}${next ? `<a class="btn ghost" href="#/s/${enc(next.id)}">${esc(next.id)} ›</a>` : ''}</div>`;
  const drawEv = lvl => { const ev = s.events.filter(e => !lvl || e.level === lvl); document.getElementById('ev').innerHTML = ev.map(eventRow).join('') || '<div class="empty">No events recorded.</div>'; };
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
const ROUND_ORDER = ['1st round', '2nd round', 'quarter-finals', 'semi-finals', 'consolation', 'consolation semi-finals', 'consolation finals', '1st place match', '3rd place match', '5th place match'];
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
function boutTeamPts(m) {
  const o = m.outcome, t = (m.rtype || '').toLowerCase();
  if (o === 'T') return 2;
  if (o !== 'W' && o !== 'L') return null;
  if (/^(fall|for|inj|dq|def)/.test(t)) return 6;
  if (t === 'tf') return 5;
  if (t === 'md') return 4;
  if (/^(dec|ot|sv|rd)$/.test(t)) return 3;
  return null;
}
function dualPoints(e) {
  if (e.type !== 'Dual' || !(parseInt(e.season?.id) >= 1975)) return null;
  const bouts = eBouts(e).filter(m => !m.prevDec);
  if (!bouts.length) return null;
  const line = new Map(); let us = 0, them = 0, unk = 0;
  for (const m of bouts) {
    const p = boutTeamPts(m);
    if (p == null) { unk++; line.set(m, `<div class="sub tp">Team score: ? <span class="muted">(result type not known)</span></div>`); continue; }
    const mine = m.outcome === 'W' || m.outcome === 'T', theirs = m.outcome === 'L' || m.outcome === 'T';
    if (mine) us += p; if (theirs) them += p;
    const who = m.outcome === 'T' ? `+${p} each` : `+${p} ${mine ? 'Niles West' : esc(oppName(e.opp || 'Opponent'))}`;
    line.set(m, `<div class="sub tp">Team score: ${who}${unk ? '' : ` · <b>${us}–${them}</b>`}</div>`);
  }
  const fin = e.nw && e.os && !isNaN(parseFloat(e.nw)) && !isNaN(parseFloat(e.os)) ? [parseFloat(e.nw), parseFloat(e.os)] : null;
  const match = fin && !unk && fin[0] === us && fin[1] === them;
  const summary = `<p class="small muted" style="margin:-4px 0 8px">Team score from the bouts on file: <b>${us}–${them}</b>${unk ? ` plus ${unk} bout${unk > 1 ? 's' : ''} with an unknown result type` : ''}${fin ? ` · final score ${fin[0]}–${fin[1]}${match ? ' ✓' : ''}` : ''}. Double forfeits and team penalty points aren't counted. ${e.startW ? `The first bout was at ${esc(wtTxt(e.startW))}, so the running score follows the real order.` : 'Starting weight not known, so the running score follows the order shown.'}</p>`;
  return { line, summary };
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
    ${e.tourn && DB.tourns.get(e.tourn)?.years.size > 1 ? `<a class="chip" href="#/t/${enc(e.tourn)}">Every year of ${esc(e.tourn)} →</a>` : ''}
    ${e.type === 'Dual' && DB.opps.has(e.opp) ? `<a class="chip" href="#/o/${enc(e.opp)}">All-time vs. ${esc(oppName(e.opp))} · ${record(DB.opps.get(e.opp).won, DB.opps.get(e.opp).lost, DB.opps.get(e.opp).tied)}</a>` : ''}</div>
  ${boysTwin ? `<p class="small" style="margin:0 0 6px">Girls wrestled their own brackets at the same tournament as the boys; the team standings were kept as one combined boys-and-girls list. <a href="#/e/${enc(boysTwin.id)}" data-side="Boys">See the boys results →</a></p>` : ''}
  ${e.placings?.length ? `<h2>Niles West placers <span class="muted small">· ${e.placings.length}</span></h2><div class="list">${e.placings.map(p => `<a class="row" href="#/w/${enc(p.w.key)}"><div class="main"><div class="title">${esc(p.w.name)}${p.weight ? ` <span class="muted small">${esc(wtTxt(p.weight))}</span>` : ''}</div></div><b>${placeTxt(p.place)}</b></a>`).join('')}</div>` : ''}
  ${e.teamScores?.length ? `<h2>Team standings <span class="muted small">· ${e.teamScores.length} teams${boysTwin ? ' · boys &amp; girls combined' : ''}</span></h2><div class="list">${e.teamScores.map(x => {
      const nwRow = /Niles\s*West/i.test(x.school);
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
    const toggle = canVid ? `<div class="small" style="margin:-4px 0 8px;display:flex;flex-wrap:wrap;gap:6px;align-items:center"><span class="muted">Order:</span><button class="chip on" data-ord="v" onclick="this.parentNode.querySelectorAll('button').forEach(b=>b.classList.toggle('on',b===this));document.getElementById('bv').hidden=false;document.getElementById('bw').hidden=true">Chronological</button><button class="chip" data-ord="w" onclick="this.parentNode.querySelectorAll('button').forEach(b=>b.classList.toggle('on',b===this));document.getElementById('bv').hidden=true;document.getElementById('bw').hidden=false">By wrestler</button>${!hasVid ? `<span class="muted" style="flex-basis:100%">From bracket rounds${tail ? `; ${tail} with no round listed last` : ''}</span>` : timed.length < bouts.length ? `<span class="muted" style="flex-basis:100%">${bouts.length - timed.length} not on video${tail ? `, ${tail} with order unknown listed last` : ', placed by round'}</span>` : ''}</div>` : '';
    return `<h2>Bouts${bouts.length ? ` <span class="muted small">· ${bouts.length}</span>` : ''}</h2>${tp ? tp.summary : ''}${toggle}
  ${bouts.length ? (canVid ? `<div class="list" id="bv">${medalSplit(vidList, rows)}${tail ? DIVIDER(hasVid ? 'Not on video · order unknown' : 'No round listed · order unknown', 'quiet') + rows(unplaced) : ''}</div><div class="list" id="bw" hidden>${rows(bouts)}</div>` : `<div class="list">${rows(bouts)}</div>`) : '<div class="card empty">No individual bouts recorded for this event.</div>'}`; })()}
  ${clips.length ? `<h2>Video clips <span class="muted small">· ${clips.length} · awards, intros &amp; more</span></h2><div class="list">${clips.map(m => matchRow(m, { showWrestler: true, noLevel: true }).replace(/<div class="when">.*?<\/div>/, '')).join('')}</div>` : ''}`;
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
    if (m.event?.season !== s || !isBout(m) || m.prevDec || !atLvl(m.event, lvl) || !/^[WLT]$/.test(m.outcome || '')) continue;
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
    for (const [h, list, fmt] of lists) list.forEach((x, i) => { if (i < max && x.r.w === w) out.push({ t, h, rank: i + 1, v: (x.min ? '≥' : '') + fmt(x.v), season: t === 'season' ? x.r.season : null, est: x.star ?? x.r.est }); });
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

const idLink = m => `<div class="sub">${mailLink('✉️ I know who this is', `Match ${m.id}: unidentified wrestler`, `Match ${m.id}\n${eTitle(m.event)} ${m.event?.date ? fmtDate(m.event.date) : ''}\n${mailCtx(m)}${m.guess ? 'Current guess: ' + m.guess + '\n' : ''}\nThe Niles West wrestler is: `)}</div>`;
/* Help identify: bouts whose Niles West wrestler is still "NW Wrestler ()" */
function pageIdentify() {
  const all = DB.matches.filter(m => m.unknown && !m.openFF).sort((a, b) => (a.event?.date || 0) - (b.event?.date || 0) || a.id - b.id);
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
  const t = { home: '', search: 'Search', wrestlers: 'Wrestlers', w: parts[1] && (findWrestler(parts[1])?.name || parseName(parts[1]).name), seasons: 'Seasons', s: parts[1] && `${parts[1]} Season`, e: 'Event', records: 'Record Book', c: parts[1], check: 'Data check', clips: 'Moments & extras', id: 'Help identify', memoriam: 'In memoriam', t: parts[1] || 'Tournaments', opp: 'Head-to-head', o: parts[1] && `vs. ${oppName(parts[1])}` }[section];
  document.title = (t ? t + ' · ' : '') + 'Niles West Wrestling Archive';
  restorePicks();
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
    const scoring = loadScoring();   // alongside the other tabs
    const former = fetchText('data/former_names.csv').then(parseCSV).catch(() => []);
    const got = await Promise.all(names.map(n => loadTab(TABS[n])));
    const t = {}; names.forEach((n, i) => t[n] = parseCSV(got[i].text));
    DB.live = got.every(g => g.live);
    build(sideFilter(applyIds(t, await former)));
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
