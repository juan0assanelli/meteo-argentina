const systemDark = matchMedia('(prefers-color-scheme: dark)');

function inWindow(now, start, end) {
  if (start === end) return false;
  return start < end ? now >= start && now < end : now >= start || now < end;
}

export function timeZoneFor(weather, location) {
  for (const zone of [weather?.timezone, location?.timezone]) {
    if (!zone) continue;
    try {
      return new Intl.DateTimeFormat('es', {timeZone: zone}).resolvedOptions().timeZone;
    } catch {
      continue;
    }
  }
  return Intl.DateTimeFormat().resolvedOptions().timeZone;
}

export function createStation() {
  let lock = null;
  let requesting = false;
  let keepAwake = false;

  async function syncLock() {
    if (lock?.released) lock = null;
    if (!keepAwake || document.visibilityState !== 'visible') {
      if (lock) {
        const previous = lock;
        lock = null;
        await previous.release().catch(() => {});
      }
      return;
    }
    if (lock || requesting || !navigator.wakeLock?.request) return;
    requesting = true;
    try {
      const current = await navigator.wakeLock.request('screen');
      lock = current;
      current.addEventListener('release', () => {
        if (lock === current) lock = null;
      }, {once: true});
      if (!keepAwake || document.visibilityState !== 'visible') await syncLock();
    } catch {
      // The next visible update retries if the platform permits it.
    } finally {
      requesting = false;
    }
  }

  document.addEventListener('visibilitychange', syncLock);

  function apply(settings, weather, now) {
    const timeZone = timeZoneFor(weather, settings.location);
    const localClock = new Intl.DateTimeFormat('es-ES', {timeZone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23'}).format(now);
    const localDate = new Intl.DateTimeFormat('en-CA', {timeZone, dateStyle: 'short'});
    const day = weather?.daily.find(item => localDate.format(item.time) === localDate.format(now));
    const hasSun = Number.isFinite(day?.sunrise) && Number.isFinite(day?.sunset);
    const scheduledNight = inWindow(localClock, settings.nightStart, settings.nightEnd);
    const dark = settings.theme === 'dark'
      || (settings.theme === 'system' && systemDark.matches)
      || (settings.theme === 'schedule' && scheduledNight)
      || (settings.theme === 'sun' && (hasSun ? now < day.sunrise || now >= day.sunset : scheduledNight));
    const resting = settings.station && settings.rest && inWindow(localClock, settings.restStart, settings.restEnd);
    document.body.dataset.theme = dark || resting ? 'dark' : 'light';
    document.body.dataset.dim = String(resting || (dark && settings.dimAtNight));
    document.body.dataset.station = String(settings.station);
    document.body.dataset.resting = String(resting);
    document.body.dataset.orientation = settings.orientation;
    document.body.style.setProperty('--text-scale', settings.textScale / 100);

    const shift = settings.station ? Math.floor(now / 300_000) % 4 : 0;
    document.body.style.setProperty('--station-shift-x', `${[0, 2, 0, -2][shift]}px`);
    document.body.style.setProperty('--station-shift-y', `${[0, -1, 2, 0][shift]}px`);
    keepAwake = settings.station && settings.wakeLock && !resting;
    void syncLock();
  }

  async function fullscreen(orientation) {
    if (!document.documentElement.requestFullscreen) return 'El navegador no ofrece pantalla completa.';
    try {
      if (!document.fullscreenElement) await document.documentElement.requestFullscreen();
    } catch {
      return 'Android o el navegador impidieron activar la pantalla completa.';
    }
    if (orientation === 'auto') {
      screen.orientation?.unlock?.();
      return '';
    }
    if (!screen.orientation?.lock) return 'Puedes ajustar la rotación desde Android.';
    try {
      await screen.orientation.lock(orientation);
      return '';
    } catch {
      return 'Puedes ajustar la rotación desde Android.';
    }
  }

  function exitFullscreen() {
    if (document.fullscreenElement) void document.exitFullscreen().catch(() => {});
    screen.orientation?.unlock?.();
  }

  return {apply, fullscreen, exitFullscreen};
}
