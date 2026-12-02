import { TestBed } from '@angular/core/testing';
import { THEME_KEY, ThemeService } from './theme';

describe('ThemeService', () => {
  const root = document.documentElement;

  beforeEach(() => {
    localStorage.clear();
    root.classList.remove('dark');
  });

  const create = () => {
    const theme = TestBed.inject(ThemeService);
    TestBed.tick(); // run the effect that applies the class
    return theme;
  };

  it('uses a saved choice over the OS setting', () => {
    localStorage.setItem(THEME_KEY, 'dark');
    const theme = create();
    expect(theme.theme()).toBe('dark');
    expect(root.classList.contains('dark')).toBe(true);
  });

  it('toggles, saves the choice and updates <html>', () => {
    localStorage.setItem(THEME_KEY, 'light');
    const theme = create();
    expect(root.classList.contains('dark')).toBe(false);

    theme.toggle();
    TestBed.tick();
    expect(root.classList.contains('dark')).toBe(true);
    expect(localStorage.getItem(THEME_KEY)).toBe('dark');

    theme.toggle();
    TestBed.tick();
    expect(root.classList.contains('dark')).toBe(false);
    expect(localStorage.getItem(THEME_KEY)).toBe('light');
  });
});
