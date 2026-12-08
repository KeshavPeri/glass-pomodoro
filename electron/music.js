// Talks to Apple Music through macOS scripting (osascript).
// A small JavaScript-for-Automation loop reports what is playing once a second;
// one-off AppleScript commands handle play, pause, volume and so on.

const { app, net } = require('electron');
const { spawn, execFile } = require('child_process');
const fs = require('fs');
const path = require('path');

const POLL_JS = `ObjC.import('Foundation');
function out(o) { $.NSFileHandle.fileHandleWithStandardOutput.writeData($(JSON.stringify(o) + "\\n").dataUsingEncoding($.NSUTF8StringEncoding)); }
function g(f, d) { try { const v = f(); return (v === undefined || v === null) ? d : v; } catch (e) { return d; } }
function run() {
  const m = Application('Music');
  while (true) {
    try {
      if (!m.running()) { out({ running: false }); }
      else {
        const st = m.playerState();
        const o = { running: true, state: st, volume: g(() => m.soundVolume(), null), shuffle: g(() => m.shuffleEnabled(), false), repeat: g(() => m.songRepeat(), 'off') };
        if (st !== 'stopped') {
          const t = m.currentTrack;
          o.name = g(() => t.name(), ''); o.artist = g(() => t.artist(), ''); o.album = g(() => t.album(), '');
          o.duration = g(() => t.duration(), 0); o.position = g(() => m.playerPosition(), 0);
          if (!o.name) o.name = g(() => m.currentStreamTitle(), '');
        }
        out(o);
      }
    } catch (e) { out({ error: String(e) }); }
    delay(1);
  }
}`;

const ART_AS = `on run argv
	set outPath to item 1 of argv
	try
		tell application "Music"
			if (count of artworks of current track) is 0 then return "none"
			set d to raw data of artwork 1 of current track
		end tell
	on error
		return "none"
	end try
	try
		set f to open for access (POSIX file outPath) with write permission
		set eof f to 0
		write d to f
		close access f
	on error
		try
			close access (POSIX file outPath)
		end try
		return "none"
	end try
	return "ok"
end run`;

const FADE_OUT = `tell application "Music"
	if player state is playing then
		set v to sound volume
		repeat with i from 1 to 12
			set sound volume to (v * (12 - i) div 12)
			delay 0.1
		end repeat
		pause
		set sound volume to v
	end if
end tell`;

const FADE_IN = `tell application "Music"
	if player state is not playing then
		set v to sound volume
		set sound volume to 0
		play
		repeat with i from 1 to 12
			set sound volume to (v * i div 12)
			delay 0.1
		end repeat
	end if
end tell`;

const isMac = process.platform === 'darwin';
let dir = null;
let poller = null;
let onState = null;
let stopped = false;
let artSeq = 0;

function scriptsDir() {
  if (dir) return dir;
  dir = path.join(app.getPath('userData'), 'scripts');
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'now-playing.js'), POLL_JS, 'utf8');
  fs.writeFileSync(path.join(dir, 'artwork.applescript'), ART_AS, 'utf8');
  return dir;
}

function run(cmd, args, timeout = 15000) {
  return new Promise((resolve) => {
    execFile(cmd, args, { timeout, encoding: 'utf8' }, (err, stdout) => resolve({ ok: !err, out: String(stdout || '').trim() }));
  });
}
const osa = (script) => run('osascript', ['-e', script]);
const tell = (line) => osa(`tell application "Music" to ${line}`);

function start(cb) {
  onState = cb;
  if (!isMac) { cb({ fatal: 'Apple Music control needs macOS' }); return; }
  if (poller) return;
  stopped = false;
  let d;
  try { d = scriptsDir(); } catch (e) { cb({ fatal: e.message }); return; }
  const p = spawn('osascript', ['-l', 'JavaScript', path.join(d, 'now-playing.js')]);
  poller = p;
  let buf = '';
  p.stdout.setEncoding('utf8');
  p.stdout.on('data', (chunk) => {
    buf += chunk;
    let i;
    while ((i = buf.indexOf('\n')) >= 0) {
      const line = buf.slice(0, i); buf = buf.slice(i + 1);
      try { onState && onState(JSON.parse(line)); } catch (e) { /* ignore partial lines */ }
    }
  });
  p.on('error', (e) => { onState && onState({ fatal: e.message }); });
  p.on('exit', () => {
    if (poller !== p) return;
    poller = null;
    if (!stopped) setTimeout(() => start(onState), 3000);
  });
}

function stop() {
  stopped = true;
  if (poller) { const p = poller; poller = null; p.kill(); }
}

// Only these commands can reach Music. Arguments are checked before use.
async function command(cmd, arg) {
  if (!isMac) return false;
  switch (cmd) {
    case 'playpause': return (await tell('playpause')).ok;
    case 'next': return (await tell('next track')).ok;
    case 'prev': return (await tell('back track')).ok;
    case 'volume': {
      const v = Math.max(0, Math.min(100, Math.round(Number(arg) || 0)));
      return (await tell(`set sound volume to ${v}`)).ok;
    }
    case 'position': {
      const s = Math.max(0, Number(arg) || 0);
      return (await tell(`set player position to ${s.toFixed(1)}`)).ok;
    }
    case 'shuffle': return (await tell(`set shuffle enabled to ${arg ? 'true' : 'false'}`)).ok;
    case 'repeat': {
      const m = ['off', 'all', 'one'].includes(arg) ? arg : 'off';
      return (await tell(`set song repeat to ${m}`)).ok;
    }
    case 'fadeOut': return (await osa(FADE_OUT)).ok;
    case 'fadeIn': return (await osa(FADE_IN)).ok;
    case 'open': return (await run('open', ['-a', 'Music'])).ok;
    default: return false;
  }
}

function toDataUrl(file) {
  try {
    const b = fs.readFileSync(file).toString('base64');
    if (!b) return null;
    const mime = b.startsWith('/9j/') ? 'image/jpeg' : b.startsWith('iVBOR') ? 'image/png' : b.startsWith('R0lG') ? 'image/gif' : 'image/jpeg';
    return `data:${mime};base64,${b}`;
  } catch (e) { return null; }
}

// Artwork comes from Music itself; streamed songs often have none there,
// so fall back to Apple's public iTunes Search API.
async function itunesArt(meta) {
  const term = `${meta.artist || ''} ${meta.album || meta.name || ''}`.trim();
  if (!term) return null;
  try {
    const url = 'https://itunes.apple.com/search?' + new URLSearchParams({ term, media: 'music', entity: 'album', limit: '1' });
    const res = await net.fetch(url, { signal: AbortSignal.timeout(6000) });
    const json = await res.json();
    let art = json.results && json.results[0] && json.results[0].artworkUrl100;
    if (!art || !art.startsWith('https://')) return null;
    art = art.replace(/\/\d+x\d+bb\./, '/1000x1000bb.');
    const img = await net.fetch(art, { signal: AbortSignal.timeout(10000) });
    if (!img.ok) return null;
    const type = img.headers.get('content-type') || 'image/jpeg';
    const buf = Buffer.from(await img.arrayBuffer());
    return `data:${type};base64,${buf.toString('base64')}`;
  } catch (e) { return null; }
}

async function artwork(meta) {
  if (!isMac) return null;
  const my = ++artSeq;
  const file = path.join(scriptsDir(), `art-${my % 3}.img`);
  const r = await run('osascript', [path.join(scriptsDir(), 'artwork.applescript'), file]);
  if (r.ok && r.out === 'ok') {
    const url = toDataUrl(file);
    if (url) return url;
  }
  return itunesArt(meta);
}

module.exports = { start, stop, command, artwork };
