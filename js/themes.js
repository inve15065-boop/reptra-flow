// Theme System - 4 themes

const themes = {
  dark: {
    '--bg-primary': '#0f0f1a',
    '--bg-secondary': '#1a1a2e',
    '--bg-card': '#16213e',
    '--bg-sidebar': '#0d0d1a',
    '--text-primary': '#e8e8f0',
    '--text-secondary': '#9999bb',
    '--text-muted': '#666688',
    '--accent': '#7c3aed',
    '--accent-hover': '#6d28d9',
    '--accent-light': 'rgba(124,58,237,0.15)',
    '--border': '#2a2a4a',
    '--success': '#10b981',
    '--warning': '#f59e0b',
    '--danger': '#ef4444',
    '--info': '#3b82f6',
    '--shadow': '0 4px 24px rgba(0,0,0,0.4)',
    '--radius': '12px',
  },
  blue: {
    '--bg-primary': '#0a0f1e',
    '--bg-secondary': '#0f1b35',
    '--bg-card': '#132040',
    '--bg-sidebar': '#080e1c',
    '--text-primary': '#e0eaff',
    '--text-secondary': '#8899cc',
    '--text-muted': '#556699',
    '--accent': '#2563eb',
    '--accent-hover': '#1d4ed8',
    '--accent-light': 'rgba(37,99,235,0.15)',
    '--border': '#1e3060',
    '--success': '#10b981',
    '--warning': '#f59e0b',
    '--danger': '#ef4444',
    '--info': '#06b6d4',
    '--shadow': '0 4px 24px rgba(0,0,0,0.5)',
    '--radius': '12px',
  },
  red: {
    '--bg-primary': '#1a0a0a',
    '--bg-secondary': '#2a0f0f',
    '--bg-card': '#331515',
    '--bg-sidebar': '#150808',
    '--text-primary': '#ffe8e8',
    '--text-secondary': '#cc9999',
    '--text-muted': '#996666',
    '--accent': '#dc2626',
    '--accent-hover': '#b91c1c',
    '--accent-light': 'rgba(220,38,38,0.15)',
    '--border': '#4a1515',
    '--success': '#10b981',
    '--warning': '#f59e0b',
    '--danger': '#ff6b6b',
    '--info': '#3b82f6',
    '--shadow': '0 4px 24px rgba(0,0,0,0.5)',
    '--radius': '12px',
  },
  gold: {
    '--bg-primary': '#0f0e00',
    '--bg-secondary': '#1a1800',
    '--bg-card': '#221f00',
    '--bg-sidebar': '#0a0900',
    '--text-primary': '#fff8e0',
    '--text-secondary': '#ccbb77',
    '--text-muted': '#998844',
    '--accent': '#d97706',
    '--accent-hover': '#b45309',
    '--accent-light': 'rgba(217,119,6,0.15)',
    '--border': '#3a3300',
    '--success': '#10b981',
    '--warning': '#fbbf24',
    '--danger': '#ef4444',
    '--info': '#3b82f6',
    '--shadow': '0 4px 24px rgba(0,0,0,0.5)',
    '--radius': '12px',
  }
};

export function setTheme(name) {
  const theme = themes[name] || themes.dark;
  const root = document.documentElement;
  Object.entries(theme).forEach(([key, val]) => {
    root.style.setProperty(key, val);
  });
  root.setAttribute('data-theme', name);
  localStorage.setItem('gymflow_theme', name);

  // Sync all theme selectors
  document.querySelectorAll('[id$="-theme"], #theme-select').forEach(el => {
    el.value = name;
  });
}
