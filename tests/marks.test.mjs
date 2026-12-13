import { strict as assert } from 'node:assert';
import { readdirSync, readFileSync } from 'node:fs';
import { test } from 'node:test';

const folder = new URL('../public/phalcon/images/svg/', import.meta.url);

/* The marks of the packages: the glyph of the command line banner of each package, in the xterm color of the banner. */
const MARKS = { crest: ['Crest', '#FF8700'], quill: ['Quill', '#5F5FD7'], talon: ['Talon', '#00AF87'] };

test('the marks of the packages are crest, quill and talon', () => {
    const marks = readdirSync(folder).filter((file) => file.endsWith('-mark.svg')).sort();

    assert.deepEqual(marks, Object.keys(MARKS).map((name) => `${name}-mark.svg`));
});

test('each mark has the same frame and the color of its banner', () => {
    // The nav of the docs kit shows a mark at 35 x 20 px: the frame keeps every mark at that ratio.
    for (const [name, [label, color]] of Object.entries(MARKS)) {
        const svg = readFileSync(new URL(`${name}-mark.svg`, folder), 'utf8');

        assert.ok(svg.startsWith(`<svg xmlns="http://www.w3.org/2000/svg" width="42" height="24" viewBox="0 0 42 24" role="img" aria-label="${label}">`), name);
        assert.ok(svg.includes(`"${color}"`), `${name}: ${color}`);
    }
});
