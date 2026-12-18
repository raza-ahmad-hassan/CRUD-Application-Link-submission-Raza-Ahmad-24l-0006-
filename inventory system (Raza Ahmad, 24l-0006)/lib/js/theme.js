(function () {
  var STORAGE_KEY = 'pis_theme';

  function getPreferredTheme() {
    try {
      var saved = localStorage.getItem(STORAGE_KEY);
      if (saved === 'dark' || saved === 'light') {
        return saved;
      }
    } catch (e) {
      // Ignore storage errors
    }
    if (window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches) {
      return 'dark';
    }
    return 'light';
  }

  function applyTheme(theme) {
    document.documentElement.setAttribute('data-bs-theme', theme);
    var label = document.getElementById('themeToggleLabel');
    if (label) {
      label.textContent = theme === 'dark' ? 'Light Mode' : 'Dark Mode';
    }
  }

  function toggleTheme() {
    var current = document.documentElement.getAttribute('data-bs-theme') === 'dark' ? 'dark' : 'light';
    var next = current === 'dark' ? 'light' : 'dark';
    try {
      localStorage.setItem(STORAGE_KEY, next);
    } catch (e) {
      // Ignore storage errors
    }
    applyTheme(next);
  }

  applyTheme(getPreferredTheme());

  window.PISTheme = {
    applyTheme: applyTheme,
    toggleTheme: toggleTheme,
    getPreferredTheme: getPreferredTheme,
  };

  document.addEventListener('DOMContentLoaded', function () {
    applyTheme(getPreferredTheme());
    var btn = document.getElementById('themeToggleBtn');
    if (btn) {
      btn.addEventListener('click', toggleTheme);
    }
  });
})();
