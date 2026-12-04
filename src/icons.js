const strokes = {
  'cloud-rain': '<path d="M5 16a4 4 0 1 1 1-7.9 6 6 0 0 1 11.6 1A3.5 3.5 0 1 1 19 16H5m2 3-1 2m6-2-1 2m6-2-1 2"/>',
  thermometer: '<path d="M9 14.5V5a3 3 0 0 1 6 0v9.5a5 5 0 1 1-6 0Z"/><path d="M12 9v8"/><circle cx="12" cy="18.2" r="1.3"/>',
  'calendar-days': '<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M7 3v4m10-4v4M3 10h18m-13 4h.01M12 14h.01M16 14h.01M8 17h.01M12 17h.01"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  'chevron-down': '<path d="m6 9 6 6 6-6"/>',
  pin: '<path d="M20 10c0 5-8 11-8 11S4 15 4 10a8 8 0 1 1 16 0Z"/><circle cx="12" cy="10" r="2.5"/>',
  home: '<path d="m3 10 9-7 9 7M5 9v11h5v-6h4v6h5V9"/>',
  chart: '<path d="M4 20h16M6 17v-6m6 6V7m6 10V4"/>',
  radar: '<circle cx="12" cy="12" r="9"/><path d="M17 7a7 7 0 1 0 2 5m-7 0 6-6"/><circle cx="12" cy="12" r="2"/>',
  bell: '<path d="M18 8a6 6 0 0 0-12 0c0 8-3 8-3 10h18c0-2-3-2-3-10m-8 13h4"/>',
  settings: '<path d="M10 2h4l.7 2.8 2 .9 2.5-1.4 2.8 2.8-1.4 2.5.9 2L24 12l-.5 3-2.8.7-.9 2 1.4 2.5-2.8 2.8-2.5-1.4-2 .9L13 25" transform="translate(2 1) scale(.8)"/><path d="m12.4 21-2.4-2.2-1.7-.7-1.9 1-2.2-2.2 1-1.9-.7-1.7-2.1-.6V9.6l2.1-.6.7-1.7-1-1.9 2.2-2.2 1.9 1 1.7-.7 1.6-1.2"/><circle cx="12" cy="11.5" r="3"/>',
  droplet: '<path d="M12 2c2 4 7 8.5 7 13a7 7 0 1 1-14 0c0-4.5 5-9 7-13Z"/><path d="M9 16c.2 1.5 1.1 2.5 2.5 2.9"/>',
  wind: '<path d="M3 8h13a2.5 2.5 0 1 0-2.4-3M2 12h17a2.5 2.5 0 1 1-2.4 3M5 16h6a2.5 2.5 0 1 1-2.4 3"/>',
  gauge: '<path d="M3 18a9 9 0 1 1 18 0H3Zm9-8v2m-5 0 1.5 1.5M17 12l-3.5 4"/><circle cx="12" cy="17" r="1"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M4.93 4.93l1.42 1.42m11.3 11.3 1.42 1.42m0-14.14-1.42 1.42M6.35 17.65l-1.42 1.42"/>',
  leaf: '<path d="M20.5 3.5c-8 0-15 2.5-15 9.5a5 5 0 0 0 5 5c7 0 9.5-7 10-14.5ZM3 21c3-4 6-7 11-10"/>',
  eye: '<path d="M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6-10-6-10-6Z"/><circle cx="12" cy="12" r="2.5"/>',
  sunrise: '<path d="M2 20h20M4 16h16m-12 0a4 4 0 0 1 8 0m-4-7V3m-2 2 2-2 2 2M5 9l2 2m12-2-2 2"/>',
  sunset: '<path d="M2 20h20M4 16h16m-12 0a4 4 0 0 1 8 0m-4-7V3m-2 4 2 2 2-2M5 9l2 2m12-2-2 2"/>',
  refresh: '<path d="M20 7v5h-5M4 17v-5h5m-4-3a8 8 0 0 1 13-4l2 3M4 16l2 3a8 8 0 0 0 13-4"/>',
  wifi: '<path d="M3 9a14 14 0 0 1 18 0M6 13a9 9 0 0 1 12 0m-9 4a4 4 0 0 1 6 0m-3 3h.01"/>',
  'wifi-off': '<path d="m3 3 18 18M3 9a14 14 0 0 1 18 0M6 13a9 9 0 0 1 5-2m-2 6a4 4 0 0 1 6 0m-3 3h.01"/>',
  crosshair: '<circle cx="12" cy="12" r="7"/><path d="M12 2v5m0 10v5M2 12h5m10 0h5"/><circle cx="12" cy="12" r="2"/>',
  search: '<circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 4 4"/>',
  star: '<path d="m12 3 2.8 5.7 6.2.9-4.5 4.4 1 6.2-5.5-3-5.5 3 1-6.2L3 9.6l6.2-.9L12 3Z"/>',
  x: '<path d="m6 6 12 12M18 6 6 18"/>',
  fullscreen: '<path d="M9 3H3v6m12-6h6v6M3 15v6h6m12-6v6h-6"/>',
  download: '<path d="M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4"/>',
  layers: '<path d="m12 3 9 5-9 5-9-5 9-5Zm-9 9 9 5 9-5M3 16l9 5 9-5"/>',
};

export function icon(name, size = 24) {
  return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${strokes[name] || ''}</svg>`;
}

const conditions = new Map([
  [0, 'Despejado'], [1, 'Mayormente despejado'], [2, 'Parcialmente nublado'], [3, 'Nublado'],
  [45, 'Niebla'], [48, 'Niebla con escarcha'], [51, 'Llovizna débil'], [53, 'Llovizna'],
  [55, 'Llovizna intensa'], [56, 'Llovizna helada'], [57, 'Llovizna helada intensa'],
  [61, 'Lluvia débil'], [63, 'Lluvia moderada'], [65, 'Lluvia intensa'],
  [66, 'Lluvia helada'], [67, 'Lluvia helada intensa'], [71, 'Nieve débil'], [73, 'Nieve'],
  [75, 'Nevada intensa'], [77, 'Granizo fino'], [80, 'Chubascos débiles'], [81, 'Chubascos'],
  [82, 'Chubascos intensos'], [85, 'Chubascos de nieve'], [86, 'Chubascos de nieve intensos'],
  [95, 'Tormenta'], [96, 'Tormenta con granizo'], [99, 'Tormenta con granizo intenso'],
]);

export function weatherLabel(code) {
  return conditions.get(code) ?? 'Sin datos';
}

export function weatherIcon(code, {night = false, size = 48} = {}) {
  const sunRays = '<path d="M22 4v5m0 26v5M4 22h5m26 0h5M9 9l3.5 3.5m19 19L35 35m0-26-3.5 3.5m-19 19L9 35" stroke="#f8b51f" stroke-width="2.4" stroke-linecap="round"/><circle cx="22" cy="22" r="10" fill="#ffc94e" stroke="#f8b51f" stroke-width="1.5"/>';
  const crescent = '<path d="M31 7a15 15 0 1 0 10 25A14 14 0 0 1 31 7Z" fill="#f3d880" stroke="#edbe54"/>';
  const sun = night ? crescent : sunRays;
  const cloud = '<path d="M17.5 47a9.5 9.5 0 0 1-.7-19c2.4-7 8.4-10.7 15-10.7 7.6 0 13.5 5.2 15 12.1h1.8A8.8 8.8 0 0 1 48.5 47Z" fill="#e1f3ff" stroke="#a9cce6" stroke-width="1.15"/><path d="M13 44.5c3.4 1.2 12 .9 18 .9 11 0 17-.1 20-1.3" fill="none" stroke="#bcdaf0" stroke-linecap="round" stroke-width="1.2"/>';
  const drops = '<path d="m22 51-2 5m11-5-2 6m11-6-2 5" stroke="#42a9ea" stroke-width="2.8" stroke-linecap="round"/>';
  const flakes = '<path d="M20 53h4m-2-2v4m8 1h4m-2-2v4m8-5h4m-2-2v4" stroke="#83caf0" stroke-width="1.8" stroke-linecap="round"/>';
  const fog = '<path d="M13 51h36m-31 5h23" stroke="#93bbd8" stroke-width="2" stroke-linecap="round"/>';
  const lightning = '<path d="m34 42-11 13h7l-3 8 13-15h-8Z" fill="#f6b40e"/>';
  let drawing = cloud;

  if (code === 0 || code === 1) drawing = `<g transform="translate(7 7) scale(1.13)">${sun}</g>`;
  if (code === 2) drawing = sun + cloud;
  if (code === 45 || code === 48) drawing = cloud + fog;
  if ((code >= 51 && code <= 67) || (code >= 80 && code <= 82)) drawing = cloud + drops;
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) drawing = cloud + flakes;
  if (code >= 95) drawing = cloud + lightning;

  return `<svg width="${size}" height="${size}" viewBox="0 0 64 64" aria-hidden="true" focusable="false">${drawing}</svg>`;
}
