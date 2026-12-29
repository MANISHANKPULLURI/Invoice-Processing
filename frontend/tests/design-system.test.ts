import { describe, expect, test } from 'bun:test';
import { Glob } from 'bun';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';

const root = join(import.meta.dir, '..', 'src');

/**
 * Reads every source file that draws UI.
 */
async function uiSources(): Promise<Array<{ file: string; text: string }>> {
  const files = [...new Glob('{components,app}/**/*.tsx').scanSync({ cwd: root })];
  return Promise.all(
    files.map(async (file) => ({ file, text: await readFile(join(root, file), 'utf8') })),
  );
}

describe('one shape for every control', () => {
  test('no element uses a stray radius: only rounded-lg controls, rounded-xl panels and rounded-full labels', async () => {
    for (const { file, text } of await uiSources()) {
      expect({ file, bad: /\brounded-md\b/.test(text) }).toEqual({ file, bad: false });
      expect({ file, bad: /className="[^"]*\brounded\s/.test(text) }).toEqual({ file, bad: false });
    }
  });

  test('buttons share the same classes from the stylesheet', async () => {
    const css = await readFile(join(root, 'app', 'globals.css'), 'utf8');
    const btn = /\.btn\s*\{[^}]*\}/.exec(css)?.[0] ?? '';

    expect(btn).toContain('rounded-lg');
    expect(btn).toContain('focus:ring-accent-500');
    for (const name of [
      'btn-primary',
      'btn-secondary',
      'btn-accent',
      'btn-soft',
      'btn-quiet',
      'btn-icon',
      'badge',
    ]) {
      expect(css).toContain(`.${name}`);
    }
    expect(/\.badge\s*\{[^}]*rounded-full/.test(css)).toBe(true);
  });

  test('the main controls are built from those classes', async () => {
    const sources = await uiSources();
    const text = (file: string): string => sources.find((item) => item.file === file)?.text ?? '';

    expect(text('components/UploadForm.tsx')).toContain('btn btn-primary');
    expect(text('components/ThemeToggle.tsx')).toContain('btn btn-secondary btn-icon');
    expect(text('components/EmailDraftBox.tsx')).toContain('btn btn-primary');
    expect(text('components/HelpView.tsx')).toContain('btn btn-secondary');
  });
});

describe('the same colours in light and dark mode', () => {
  test('the lifecycle ramp is defined once and not changed for dark mode', async () => {
    const css = await readFile(join(root, 'app', 'globals.css'), 'utf8');
    const dark = css.slice(css.indexOf('.dark {'), css.indexOf('}', css.indexOf('.dark {')));

    expect(dark).not.toContain('--stage-');
    expect(css.match(/--stage-1:/g)?.length).toBe(1);
    for (let index = 1; index <= 7; index += 1) {
      expect(css).toContain(`--stage-${index}:`);
      expect(css).toContain(`--stage-text-${index}:`);
    }
  });

  test('every hue keeps its name across modes: dark only changes lightness', async () => {
    const css = await readFile(join(root, 'app', 'globals.css'), 'utf8');
    const dark = css.slice(css.indexOf('.dark {'));
    const families = [...dark.matchAll(/--color-([a-z]+)-\d+:/g)].map((match) => match[1]);

    expect(new Set(families)).toEqual(
      new Set(['slate', 'emerald', 'amber', 'red', 'accent', 'brand']),
    );
  });
});
