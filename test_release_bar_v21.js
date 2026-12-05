const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

const html = fs.readFileSync('flauta_osmd21.html', 'utf8');
const extract = name => {
  const match = html.match(new RegExp(`function ${name}\\([^]*?\\n\\}`));
  assert.ok(match, `${name} must exist`);
  return match[0];
};
const element = textContent => ({ textContent, style: {}, classList: { add() {}, remove() {} } });
const elements = {
  cmpTarget: element('D4'), cmpDetected: element('C4'), holdBarFill: element(''),
  holdLabel: element(''), holdProgressWrap: element(''), releaseDrainInput: { value: '400' },
  releaseDrainValue: element(''),
};
elements.holdBarFill.style.width = '100%';
const context = {
  document: { getElementById: id => elements[id] },
  isAutoplayActive: true, isNoteBeingPlayed: true,
  autoplayWaitingForNoteRelease: true,
  releaseDrainMs: 400, releaseBarPercent: 100, releaseLastFrameTimestamp: 0,
  holdAccumulatedMs: 0, holdRequiredMs: 1000, holdLastFrameTimestamp: null,
  getNoteHoldDurationMs: () => 250, requestAnimationFrame: () => 1,
  cancelAnimationFrame() {}, refreshAutoplayButton() {}, autoplayAnimationFrame: null,
};
vm.createContext(context);
vm.runInContext(extract('runAutoplayLoop'), context);
const frame = time => context.runAutoplayLoop(time);
frame(100);
assert.equal(parseFloat(elements.holdBarFill.style.width), 75, 'bar must drain while note is still sounding');
frame(200);
assert.equal(parseFloat(elements.holdBarFill.style.width), 50);
context.isNoteBeingPlayed = false;
frame(300);
assert.equal(parseFloat(elements.holdBarFill.style.width), 25, 'silence must not reset or instantly clear the bar');
assert.equal(context.autoplayWaitingForNoteRelease, true);
frame(400);
assert.equal(parseFloat(elements.holdBarFill.style.width), 0);
assert.equal(context.autoplayWaitingForNoteRelease, false);
assert.equal(context.holdRequiredMs, 250, 'written duration must remain intact');
assert.equal(elements.cmpDetected.textContent, 'C4', 'detected pitch must not be cleared');

// Draining is elapsed time from the note boundary, not a silence debounce.
Object.assign(context, { autoplayWaitingForNoteRelease: true, releaseBarPercent: 100,
  releaseLastFrameTimestamp: 500, isNoteBeingPlayed: true });
frame(900);
assert.equal(parseFloat(elements.holdBarFill.style.width), 0);
assert.equal(context.autoplayWaitingForNoteRelease, true, 'empty bar must still wait for actual release');
context.isNoteBeingPlayed = false;
frame(901);
assert.equal(context.autoplayWaitingForNoteRelease, false, 'silence after emptying must release immediately');

Object.assign(context, { autoplayWaitingForNoteRelease: true, releaseBarPercent: 100,
  releaseLastFrameTimestamp: 1000, releaseDrainMs: 1000 });
frame(1250);
assert.equal(parseFloat(elements.holdBarFill.style.width), 75);
context.releaseDrainMs = 500;
frame(1500);
assert.equal(parseFloat(elements.holdBarFill.style.width), 25, 'live adjustment must change speed without refilling');
context.releaseDrainMs = 0;
frame(1501);
assert.equal(context.autoplayWaitingForNoteRelease, false, 'zero must empty immediately');

Object.assign(context, { autoplayWaitingForNoteRelease: true, releaseBarPercent: 100,
  releaseLastFrameTimestamp: 1600, releaseDrainMs: 2000, isNoteBeingPlayed: true });
elements.cmpTarget.textContent = '—';
frame(1601);
assert.equal(context.autoplayWaitingForNoteRelease, false, 'rests must bypass release');

vm.runInContext(extract('setReleaseDrainMs'), context);
context.setReleaseDrainMs(750);
assert.equal(context.releaseDrainMs, 750);
assert.equal(elements.releaseDrainValue.textContent, '750 ms');
context.setReleaseDrainMs(3000);
assert.equal(context.releaseDrainMs, 2000);
context.setReleaseDrainMs(-1);
assert.equal(context.releaseDrainMs, 0);
context.setReleaseDrainMs(NaN);
assert.equal(context.releaseDrainMs, 300);
vm.runInContext(extract('stopAutoplay'), context);
context.releaseBarPercent = 50;
context.releaseLastFrameTimestamp = 100;
context.stopAutoplay();
assert.equal(context.releaseBarPercent, 0);
assert.equal(context.releaseLastFrameTimestamp, null);
assert.match(html, /id="releaseDrainInput"[^>]*min="0"[^>]*max="2000"[^>]*step="25"[^>]*value="300"/);
assert.match(html, /getElementById\('releaseDrainInput'\)\.addEventListener\('input'/);
assert.doesNotMatch(html, /releaseSilenceStartedAt|releaseRequiredMs/);
console.log('Release bar: timed drain while sounding, silence gating, live speed, zero, rests, bounds and stop verified.');
