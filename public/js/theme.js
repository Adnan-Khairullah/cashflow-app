/**
 * Light or dark mode. Loaded in <head> so the page never flashes the wrong one.
 * Follows the phone's own setting until the person picks one with the switch.
 */
(() => {
  const KEY = 'cashflow-theme';
  const deviceDark = window.matchMedia('(prefers-color-scheme: dark)');

  // Storage can be blocked, for example in private browsing
  const saved = () => { try { return localStorage.getItem(KEY); } catch { return null; } };
  const save = theme => { try { localStorage.setItem(KEY, theme); } catch { /* lasts for this page only */ } };

  function apply(theme) {
    document.documentElement.dataset.theme = theme;
    document.querySelector('meta[name="theme-color"]').content = theme === 'dark' ? '#1f242b' : '#eff1f3';
    document.querySelectorAll('[data-theme-switch]').forEach(button => {
      button.textContent = t(theme === 'dark' ? 'Light mode' : 'Dark mode');
    });
  }

  const current = () => saved() || (deviceDark.matches ? 'dark' : 'light');

  apply(current());
  deviceDark.addEventListener('change', () => apply(current()));

  // Dark pages waste ink, so always print the light version
  window.addEventListener('beforeprint', () => apply('light'));
  window.addEventListener('afterprint', () => apply(current()));

  document.addEventListener('DOMContentLoaded', () => {
    apply(document.documentElement.dataset.theme); // name the switches
    document.querySelectorAll('[data-theme-switch]').forEach(button => {
      button.addEventListener('click', () => {
        const next = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
        save(next);
        apply(next);
      });
    });
  });
})();
