// Phone/tablet screen lock, same approach as HaRUNbe:
//  - Fullscreen + landscape lock on the first tap, where the platform allows it
//    (Android Chrome, installed PWAs). iOS Safari supports neither, so...
//  - ...phones held upright get a "Rotate your device" prompt instead.
//  - Pinch-zoom and stray page scrolling are blocked (CSS does most of it).
// Desktop (mouse) users are never affected.

const coarse = window.matchMedia('(pointer: coarse)');
let portraitAccepted = false;

const isPortrait = () => window.innerHeight > window.innerWidth;
const isTouchDevice = () => coarse.matches;

/** Best effort: browsers only allow this right after a user tap. */
export function requestLandscape() {
  if (!isTouchDevice()) return;
  const el = document.documentElement;
  const installed = window.matchMedia('(display-mode: fullscreen)').matches;
  let fs = null;
  try {
    if (!installed && !document.fullscreenElement) {
      if (el.requestFullscreen) fs = el.requestFullscreen({ navigationUI: 'hide' });
      else if (el.webkitRequestFullscreen) el.webkitRequestFullscreen();
    }
  } catch { fs = null; }
  const lock = () => {
    try { screen.orientation?.lock?.('landscape').catch(() => {}); } catch { /* unsupported */ }
  };
  if (fs && fs.then) fs.then(lock, lock); else lock();
}

function updateRotatePrompt() {
  const show = isTouchDevice() && isPortrait() && !portraitAccepted;
  document.getElementById('rotateOverlay').classList.toggle('hidden', !show);
}

export function setupScreenLock() {
  // First tap anywhere (and every tap after leaving fullscreen) asks again.
  document.addEventListener('pointerup', (e) => {
    if (e.target.closest('#rotateAnyway')) return;
    if (!document.fullscreenElement) requestLandscape();
  });

  document.getElementById('rotateAnyway').addEventListener('click', () => {
    portraitAccepted = true;
    updateRotatePrompt();
  });

  // iOS ignores user-scalable=no, so block pinch gestures directly.
  for (const ev of ['gesturestart', 'gesturechange', 'gestureend']) {
    document.addEventListener(ev, (e) => e.preventDefault(), { passive: false });
  }
  // Two-finger pinch on Android/others outside the scrolling panels.
  document.addEventListener('touchmove', (e) => {
    if (e.touches.length > 1) e.preventDefault();
  }, { passive: false });

  window.addEventListener('resize', updateRotatePrompt);
  window.addEventListener('orientationchange', () => setTimeout(updateRotatePrompt, 50));
  coarse.addEventListener?.('change', updateRotatePrompt);
  updateRotatePrompt();
}
