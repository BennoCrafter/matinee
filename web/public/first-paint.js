// Runs before the first paint: the colours of last time, as lib/theme.ts left them.
try {
  const { style, classes } = JSON.parse(localStorage.look);
  document.documentElement.style.cssText = style;
  document.documentElement.className = classes;
} catch {}
