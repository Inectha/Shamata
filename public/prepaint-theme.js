/* Pre-paint theme bootstrap (CSP script-src 'self' safe, zero boot-flash) */
(function () {
  var THEME_MAP = {
    dark: { theme: 'dark', tone: 'warm', bg: '#141312' },
    dark_cool: { theme: 'dark', tone: 'cool', bg: '#0E131A' },
    dark_forest: { theme: 'dark', tone: 'forest', bg: '#101613' },
    dark_burgundy: { theme: 'dark', tone: 'burgundy', bg: '#181213' },
    dark_oled: { theme: 'dark', tone: 'oled', bg: '#070707' },
    light: { theme: 'light', tone: 'warm', bg: '#EDE6DA' },
    light_cool: { theme: 'light', tone: 'cool', bg: '#E6ECF4' },
    light_sage: { theme: 'light', tone: 'sage', bg: '#E6ECE5' },
  };
  try {
    var root = document.documentElement;
    var savedTheme = window.localStorage.getItem('shamata.uiTheme.v1') || 'light';
    var entry = THEME_MAP[savedTheme] || THEME_MAP.light;
    root.setAttribute('data-theme', entry.theme);
    root.setAttribute('data-tone', entry.tone);
    root.style.backgroundColor = entry.bg;

    var rawCustom = window.localStorage.getItem('shamata.customTheme.v1');
    if (rawCustom) {
      var parsed = JSON.parse(rawCustom);
      if (parsed && parsed.useCustomAccent && typeof parsed.accentColor === 'string' && /^#[0-9a-fA-F]{6}$/.test(parsed.accentColor)) {
        root.setAttribute('data-custom-accent', 'true');
        root.style.setProperty('--shamata-accent', parsed.accentColor);
      }
    }
  } catch (_err) {
    // Fallback to static light warm attributes already on <html>
  }
})();
