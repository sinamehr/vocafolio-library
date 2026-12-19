const status = document.getElementById('status');
const list = document.getElementById('tracks');
let playing;

async function loadTracks() {
  const response = await fetch('./tracks.json', { cache: 'no-cache' });
  if (!response.ok) throw new Error('Catalog unavailable');
  const tracks = await response.json();
  for (const track of tracks) {
    if (typeof track.name !== 'string' || !/^audio\/[0-9a-f]{64}\.(mp3|wav|m4a)$/.test(track.path)) {
      throw new Error('Invalid audio catalog');
    }
    const row = document.createElement('li');
    const title = document.createElement('span');
    title.className = 'track-name';
    title.textContent = track.name;
    const player = document.createElement('audio');
    player.controls = true;
    player.preload = 'none';
    player.src = './' + track.path;
    player.setAttribute('aria-label', track.name);
    player.addEventListener('play', () => {
      if (playing && playing !== player) playing.pause();
      playing = player;
      status.textContent = '';
    });
    player.addEventListener('error', () => {
      status.textContent = 'Could not play ' + track.name + '.';
    });
    row.append(title, player);
    list.append(row);
  }
  status.textContent = tracks.length ? '' : 'No audio published yet.';
}

loadTracks().catch(() => { status.textContent = 'The track list could not be loaded.'; });
