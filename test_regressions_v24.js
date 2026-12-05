const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

const html = fs.readFileSync('flauta_osmd24.html', 'utf8');
const helpers = ['getAutoplayPitchId', 'hasAutoplayReleaseGesture']
  .map(name => html.match(new RegExp(`function ${name}\\([^]*?\\n\\}`))[0]).join('\n');
const cases = [
  ['test_bpm_override_v16.js', 'flauta_osmd20.html'],
  ['test_click_selected_note_v20.js', 'flauta_osmd20.html'],
  ['test_multi_note_slur_autoplay_v19.js', 'flauta_osmd20.html'],
  ['test_note_duration_autoplay_v21.js', 'flauta_osmd21.html'],
  ['test_release_range_v23.js', 'flauta_osmd23.html'],
];
for (const [file, original] of cases) {
  let source = fs.readFileSync(file, 'utf8').replaceAll(original, 'flauta_osmd24.html');
  source = source.replace('vm.createContext(context);', `
    Object.assign(context, {
      detectedPitchCents: 0, previousReleaseNote: null,
      previousReleaseCents: null, releaseGestureDetected: false,
    });
    vm.createContext(context);
    vm.runInContext(${JSON.stringify(helpers)}, context);
  `);
  vm.runInNewContext(source, { require, console, process: { argv: [] } }, { filename: file });
}
for (const match of html.matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/g)) {
  new vm.Script(match[1]);
}
// Exercise the real detector callback with controlled frequency estimates.
const elements = new Map();
const context = {
  document: { getElementById: id => {
    if (!elements.has(id)) elements.set(id, { style: {} });
    return elements.get(id);
  } },
  analyserNode: { fftSize: 2048, getFloatTimeDomainData() {} },
  audioContext: { sampleRate: 48000 },
  frequency: 440,
  estimateFundamentalFrequency: () => context.frequency,
  updateMatchIndicator() {}, CHROMATIC_NOTE_NAMES: ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'],
  requestAnimationFrame: callback => { context.nextFrame = callback; return 1; },
};
vm.createContext(context);
for (const name of ['frequencyToNote', 'startPitchDetectionLoop']) {
  vm.runInContext(html.match(new RegExp(`function ${name}\\([^]*?\\n\\}`))[0], context);
}
context.startPitchDetectionLoop();
assert.equal(context.isNoteBeingPlayed, true);
assert.equal(context.detectedPitchCents, 0);
context.frequency = 440 * 2 ** (14.9 / 1200);
context.nextFrame();
assert.ok(Math.abs(context.detectedPitchCents - 14.9) < 1e-9, 'cents must not be rounded to 15 prematurely');
context.frequency = -1;
context.nextFrame();
assert.equal(context.isNoteBeingPlayed, false);
assert.equal(context.detectedPitchCents, null, 'silence clears live cents');
console.log('v24 regressions: tempo, click selection, multi-note slurs, Bolero durations, slider defaults, real detector callback and syntax verified.');
