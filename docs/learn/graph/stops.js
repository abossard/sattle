// The recording owns the clock, including after a seek with the native controls.
const video = document.querySelector('video');
const stops = document.querySelector('.stage-stops');
const buttons = [...stops.querySelectorAll('button')];
for (const button of buttons) {
  button.addEventListener('click', () => { video.currentTime = Number(button.dataset.start); });
}
function markPosition() {
  const current = buttons.findLast(button => Number(button.dataset.start) <= video.currentTime);
  for (const button of buttons) button.setAttribute('aria-pressed', String(button === current));
}
video.addEventListener('timeupdate', markPosition);
markPosition();
stops.hidden = false;

// Some simple HTTP servers return the whole MP4 but offer no byte ranges.
// A local copy gives native controls and chapter buttons a seekable timeline.
async function enableSeeking() {
  if (!/^https?:$/.test(location.protocol) || (video.seekable.length && video.seekable.end(0) > 0)) return;
  const response = await fetch(video.currentSrc);
  if (!response.ok) return;
  const url = URL.createObjectURL(await response.blob());
  const { paused, currentTime } = video;
  video.src = url;
  video.currentTime = currentTime;
  if (!paused) await video.play();
}
const prepare = () => enableSeeking().catch(() => { /* Keep ordinary playback available. */ });
if (video.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA) prepare();
else video.addEventListener('loadeddata', prepare, { once: true });
