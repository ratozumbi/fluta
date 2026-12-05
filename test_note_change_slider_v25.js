const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

const html = fs.readFileSync(process.argv[2] || 'flauta_osmd25.html', 'utf8');
const extract = name => html.match(new RegExp(`function ${name}\\([^]*?\\n\\}`))?.[0];
const elements = { noteChangeInput: { value: '' }, noteChangeValue: { textContent: '' } };
const context = {
  document: { getElementById: id => elements[id] },
  noteChangeCents: 50, previousReleaseNote: 'C4', previousReleaseCents: 5,
  isNoteBeingPlayed: true, detectedPitchCents: 54.9,
};
vm.createContext(context);
vm.runInContext(extract('getAutoplayPitchId') + '\n' + extract('hasAutoplayReleaseGesture'), context);
assert.equal(context.hasAutoplayReleaseGesture('C4', 'C4'), false, '49.9 cents must not release at threshold 50');
const setter = extract('setNoteChangeCents');
assert.ok(setter, 'threshold setter must exist');
vm.runInContext(setter, context);
for (const threshold of [0, 1, 15, 50]) {
  context.setNoteChangeCents(threshold);
  assert.equal(context.noteChangeCents, threshold);
  assert.equal(Number(elements.noteChangeInput.value), threshold);
  assert.equal(elements.noteChangeValue.textContent, `±${threshold} ¢`);
  for (const sign of [-1, 1]) {
    context.detectedPitchCents = 5 + sign * threshold;
    assert.equal(context.hasAutoplayReleaseGesture('C4', 'C4'), true, 'threshold boundary must release in both directions');
    if (threshold > 0) {
      context.detectedPitchCents = 5 + sign * (threshold - 0.1);
      assert.equal(context.hasAutoplayReleaseGesture('C4', 'C4'), false, 'sub-threshold drift must wait');
    }
  }
}
context.setNoteChangeCents(51);
assert.equal(context.noteChangeCents, 50);
context.setNoteChangeCents(-1);
assert.equal(context.noteChangeCents, 0);
context.setNoteChangeCents(NaN);
assert.equal(context.noteChangeCents, 15);
context.setNoteChangeCents(Infinity);
assert.equal(context.noteChangeCents, 15);
context.setNoteChangeCents(50);
context.detectedPitchCents = 25;
assert.equal(context.hasAutoplayReleaseGesture('C4', 'C4'), false);
context.setNoteChangeCents(20);
assert.equal(context.hasAutoplayReleaseGesture('C4', 'C4'), true, 'live adjustment must apply without restarting');
assert.equal(context.hasAutoplayReleaseGesture('D4', 'D4'), true, 'different pitches remain independent of cents threshold');
assert.equal(context.hasAutoplayReleaseGesture('—', 'D4'), false, 'pitch gestures must not release rests');
context.isNoteBeingPlayed = false;
assert.equal(context.hasAutoplayReleaseGesture('C4', 'C4'), true, 'silence remains an alternative');
assert.match(html, /id="noteChangeInput"[^>]*min="0"[^>]*max="50"[^>]*step="1"[^>]*value="15"/);
assert.match(html, /let noteChangeCents = 15;/);
assert.match(html, /id="noteChangeValue"[^>]*>±15 ¢<\/output>/);
assert.match(html, /getElementById\('noteChangeInput'\)\.addEventListener\('input'/);
console.log('Note-change slider: ±0–50 cents, default 15, both directions, zero, bounds, live updates and rest protection verified.');
