try {
  const saved = localStorage.getItem('cast-color-scheme');
  const scheme = saved === null ? localStorage.getItem('cast-vue:color-scheme') : saved;
  if (scheme === 'light' || scheme === 'dark') document.documentElement.dataset.theme = scheme;
} catch {}
