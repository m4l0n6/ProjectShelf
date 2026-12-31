export const isDark = () => localStorage.getItem('theme') === 'dark';

export function setTheme(dark: boolean) {
  localStorage.setItem('theme', dark ? 'dark' : 'light');
  document.documentElement.classList.toggle('dark', dark);
}
