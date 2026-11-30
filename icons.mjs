const paths = {
  flame:'<path d="M12 22c4 0 7-3 7-7 0-3-1.5-5.5-4-7 0 2-1 3-2 3 0-4-2-7-5-9 1 5-3 7-3 13 0 4 3 7 7 7Z"/><path d="M12 22a3 3 0 0 0 3-3c0-1.7-1.2-3-3-4-1.8 1-3 2.3-3 4a3 3 0 0 0 3 3Z"/>',
  pin:'<path d="M20 10c0 5-8 11-8 11S4 15 4 10a8 8 0 1 1 16 0Z"/><circle cx="12" cy="10" r="2.5"/>',
  menu:'<path d="M4 6h16M4 12h16M4 18h16"/>',
  layers:'<path d="m12 2 10 5-10 5L2 7l10-5Zm10 10-10 5-10-5m20 5-10 5-10-5"/>',
  plus:'<path d="M12 5v14M5 12h14"/>', minus:'<path d="M5 12h14"/>',
  close:'<path d="m6 6 12 12M18 6 6 18"/>',
  locate:'<circle cx="12" cy="12" r="7"/><circle cx="12" cy="12" r="2.5"/><path d="M12 2v3m0 14v3M2 12h3m14 0h3"/>',
  boundary:'<path d="m5 6 13-2 2 13-13 3-2-14Z" stroke-dasharray="3 2"/><circle cx="5" cy="6" r="1.6" fill="currentColor"/><circle cx="18" cy="4" r="1.6" fill="currentColor"/><circle cx="20" cy="17" r="1.6" fill="currentColor"/><circle cx="7" cy="20" r="1.6" fill="currentColor"/>',
  record:'<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="3.2" fill="currentColor"/>',
  check:'<circle cx="12" cy="12" r="9"/><path d="m8 12 2.5 2.5L16 9"/>',
  chevron:'<path d="m6 9 6 6 6-6"/>',
  right:'<path d="m9 6 6 6-6 6"/>',
  folder:'<path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2Z"/>',
  download:'<path d="M12 3v12m-5-5 5 5 5-5M4 16v4a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-4"/>',
  shield:'<path d="m12 2 8 3v6c0 5-3 8-8 11-5-3-8-6-8-11V5l8-3Z"/><path d="m9 12 2 2 4-4"/>',
  chart:'<path d="M4 3v17h17M8 16v-4m5 4V8m5 8V5"/>',
  hazard:'<path d="M10 4 2 19a1 1 0 0 0 1 1h18a1 1 0 0 0 1-1L14 4a2.3 2.3 0 0 0-4 0Zm2 5v4m0 3v.2"/>',
  equipment:'<rect x="3" y="7" width="18" height="13" rx="2"/><path d="M8 7V5a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1v2M3 12h18m-13 0v3m8-3v3"/>'
};
export const icon = name => '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + paths[name] + '</svg>';
