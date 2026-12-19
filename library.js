const find = id => document.getElementById(id);
const unlock = find('unlock');
const upload = find('upload');
const password = find('password');
const status = find('status');
const list = find('tracks');
const players = new Map();
const maxBytes = 95 * 1024 ** 2;
const api = window.VOCAFOLIO_API_ORIGIN;
let session;
let needsAccount;

async function showLogin() {
  ({ needsAccount } = await (await request('/api/setup')).json());
  const setupCode = find('setup-code');
  find('setup-fields').hidden = !needsAccount;
  setupCode.required = needsAccount;
  password.minLength = needsAccount ? 12 : 0;
  password.autocomplete = needsAccount ? 'new-password' : 'current-password';
  unlock.querySelector('button').textContent = needsAccount ? 'Create owner account' : 'Sign in';
  unlock.hidden = false;
  status.textContent = '';
}

async function request(path, options) {
  if (!api) throw new Error('The library backend has not been configured.');
  const headers = new Headers(options?.headers);
  if (session) headers.set('Authorization', 'Bearer ' + session);
  const response = await fetch(api + path, { ...options, headers, credentials: 'omit' });
  if (!response.ok) throw new Error(response.status >= 500 ? 'The library is temporarily unavailable.' : await response.text());
  return response;
}

async function loadTracks() {
  const tracks = await (await request('/api/tracks')).json();
  find('empty').hidden = tracks.length > 0;
  // Add new tracks without replacing an audio element that is already playing.
  for (const { id, name, stream } of tracks) {
    if (players.has(id)) continue;
    const row = document.createElement('li');
    const title = document.createElement('span');
    title.className = 'track-name';
    title.textContent = name;
    const audio = document.createElement('audio');
    audio.controls = true;
    audio.preload = 'none';
    audio.src = api + stream;
    audio.setAttribute('aria-label', name);
    audio.addEventListener('play', () => {
      for (const player of players.values()) {
        if (player !== audio && !player.paused) player.pause();
      }
    });
    audio.addEventListener('error', () => {
      status.textContent = 'Playback failed. Sign in again if your session has expired.';
    });
    players.set(id, audio);
    row.append(title, audio);
    list.append(row);
  }
}

unlock.addEventListener('submit', async event => {
  event.preventDefault();
  const button = event.submitter;
  button.disabled = true;
  status.textContent = '';
  try {
    const credentials = { username: find('username').value, password: password.value };
    if (needsAccount) credentials.setupCode = find('setup-code').value;
    const response = await request(needsAccount ? '/api/setup' : '/api/login', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(credentials),
    });
    ({ token: session } = await response.json());
    password.value = '';
    find('setup-code').value = '';
    await loadTracks();
    unlock.hidden = true;
    find('library').hidden = false;
    find('files').focus();
  } catch (error) {
    status.textContent = error.message;
  } finally {
    button.disabled = false;
  }
});

upload.addEventListener('submit', async event => {
  event.preventDefault();
  const files = Array.from(find('files').files);
  const button = event.submitter;
  button.disabled = true;
  find('files').disabled = true;
  find('lock').disabled = true;
  let uploaded = 0;
  const failures = [];
  try {
    for (const file of files) {
      status.textContent = `Uploading ${uploaded + failures.length + 1} of ${files.length}… ${file.name}`;
      try {
        if (file.size > maxBytes) throw new Error('Exceeds 95 MiB.');
        await request('/api/tracks', {
          method: 'PUT', headers: { 'X-Filename': encodeURIComponent(file.name) }, body: file,
        });
        uploaded++;
      } catch (error) {
        failures.push(`${file.name} — ${error.message}`);
      }
    }
    upload.reset();
    status.textContent = [`Uploaded ${uploaded} of ${files.length}.`, ...failures].join(' ');
    await loadTracks();
  } catch (error) {
    status.textContent += ' ' + error.message;
  } finally {
    button.disabled = false;
    find('files').disabled = false;
    find('lock').disabled = false;
  }
});

find('lock').addEventListener('click', async () => {
  try {
    if (session) await request('/api/logout', { method: 'POST' });
    session = undefined;
    location.reload();
  } catch (error) {
    status.textContent = error.message;
  }
});

// A back/forward cache restore is a fresh visit to the library.
addEventListener('pageshow', event => {
  if (event.persisted) location.reload();
});

showLogin().catch(error => { status.textContent = error.message; });
