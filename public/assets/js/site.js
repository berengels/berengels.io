(() => {
  const pages = Array.from(document.querySelectorAll('[data-page]'));
  const links = Array.from(document.querySelectorAll('[data-nav]'));
  const labels = { strategie: 'Strategie', aanpak: 'Aanpak', over: 'Over mij', contact: 'Contact' };
  const main = document.querySelector('main');
  const toggle = document.querySelector('.theme-toggle');
  function displayPage(moveFocus = false) {
    const requested = location.hash.slice(1);
    const id = requested === 'inhoud' ? (pages.find(page => !page.hidden)?.dataset.page || 'strategie') : (Object.hasOwn(labels, requested) ? requested : 'strategie');
    pages.forEach(page => { page.hidden = page.dataset.page !== id; });
    links.forEach(link => {
      if (link.dataset.nav === id) link.setAttribute('aria-current', 'page');
      else link.removeAttribute('aria-current');
    });
    document.querySelector('#active-page-title').textContent = labels[id];
    document.title = `${labels[id]} — Bér Engels`;
    if (requested === 'inhoud') main.focus();
    else if (moveFocus) {
      const page = pages.find(page => page.dataset.page === id);
      page.querySelector('.note').scrollTop = 0;
      page.querySelector('h1,h2').focus({ preventScroll: true });
      window.scrollTo({ top: 0, behavior: 'instant' });
    }
  }
  function setTheme(theme) {
    document.documentElement.dataset.theme = theme;
    const next = theme === 'dark' ? 'lichte' : 'donkere';
    toggle.setAttribute('aria-label', `Schakel naar het ${next} thema`);
    document.querySelector('#theme-label').textContent = theme === 'dark' ? 'Licht' : 'Donker';
    document.querySelector('meta[name="theme-color"]').content = theme === 'dark' ? '#242424' : '#faf6f0';
    try { localStorage.setItem('ber-theme', theme); } catch {}
  }
  let saved = 'dark';
  try { saved = localStorage.getItem('ber-theme') || 'dark'; } catch {}
  setTheme(saved === 'light' ? 'light' : 'dark');
  document.documentElement.classList.add('app-ready');
  toggle.hidden = false;
  toggle.addEventListener('click', () => setTheme(document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark'));
  window.addEventListener('hashchange', () => displayPage(true));
  displayPage();
})();
