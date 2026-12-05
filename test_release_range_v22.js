const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

const html = fs.readFileSync(process.argv[2] || 'flauta_osmd22.html', 'utf8');
const extract = name => html.match(new RegExp(`function ${name}\\([^]*?\\n\\}`))[0];
const elements = {
  releaseDrainInput: { value: '' }, releaseDrainValue: { textContent: '' },
  cmpTarget: { textContent: 'D4' }, cmpDetected: { textContent: 'C4' },
  holdLabel: { textContent: '' },
  holdBarFill: { style: {}, classList: { remove() {} } },
};
const context = {
  document: { getElementById: id => elements[id] },
  releaseDrainMs: 100, releaseBarPercent: 100, releaseLastFrameTimestamp: 0,
  isAutoplayActive: true, isNoteBeingPlayed: false, autoplayWaitingForNoteRelease: true,
  holdAccumulatedMs: 0, holdLastFrameTimestamp: null, holdRequiredMs: 1000,
  getNoteHoldDurationMs: () => 250, requestAnimationFrame: () => 1,
};
vm.createContext(context);
vm.runInContext(extract('setReleaseDrainMs'), context);
context.setReleaseDrainMs(101);
assert.equal(context.releaseDrainMs, 100, 'upper limit must be 100 ms');
for (const value of [0, 1, 50, 100]) {
  context.setReleaseDrainMs(value);
  assert.equal(context.releaseDrainMs, value);
  assert.equal(Number(elements.releaseDrainInput.value), value);
  assert.equal(elements.releaseDrainValue.textContent, `${value} ms`);
}
context.setReleaseDrainMs(-1);
assert.equal(context.releaseDrainMs, 0);
for (const value of [NaN, Infinity]) {
  context.setReleaseDrainMs(value);
  assert.equal(context.releaseDrainMs, 100, 'fallback must stay within the new range');
}
assert.match(html, /id="releaseDrainInput"[^>]*min="0"[^>]*max="100"[^>]*step="1"[^>]*value="100"/);
assert.match(html, /let releaseDrainMs = 100;/);
assert.match(html, /id="releaseDrainValue"[^>]*>100 ms<\/output>/);
context.setReleaseDrainMs(50);
vm.runInContext(extract('runAutoplayLoop'), context);
context.runAutoplayLoop(25);
assert.equal(parseFloat(elements.holdBarFill.style.width), 50);
assert.equal(context.autoplayWaitingForNoteRelease, true);
context.runAutoplayLoop(50);
assert.equal(parseFloat(elements.holdBarFill.style.width), 0);
assert.equal(context.autoplayWaitingForNoteRelease, false);
context.setReleaseDrainMs(0);
Object.assign(context, { releaseBarPercent: 100, autoplayWaitingForNoteRelease: true });
context.runAutoplayLoop(51);
assert.equal(parseFloat(elements.holdBarFill.style.width), 0);
assert.equal(context.autoplayWaitingForNoteRelease, false);
console.log('Release range 0–100 ms: step 1, valid default, bounds, 50 ms drain and zero verified.');
