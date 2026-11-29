import { describe, expect, it } from 'vitest';
import { APP_NAME, TAGLINE } from './index';

describe('core package', () => {
  it('exports the app name and tagline', () => {
    expect(APP_NAME).toBe('BiteLens');
    expect(TAGLINE).toBe('Snap your plate. Know your date.');
  });
});
