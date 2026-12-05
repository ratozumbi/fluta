const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

const html = fs.readFileSync(process.argv[2] || 'flauta_osmd24.html', 'utf8');
const functions = [
  'getAutoplayPitchId', 'hasAutoplayReleaseGesture',
  'shouldWaitForNoteReleaseAfterAdvance', 'runAutoplayLoop',
].map(name => html.match(new RegExp(`function ${name}\\([^]*?\\n\\}`))?.[0] || '').join('\n');
function setup(events, drain = 1, cents = 5) {
  const element = textContent => ({ textContent, style: {}, classList: { add() {}, remove() {} } });
  const elements = {
    cmpTarget: element(events[0].note), cmpDetected: element(events[0].note),
    holdBarFill: element(''), holdLabel: element(''), bpmDisplay: element(''),
    holdProgressWrap: element(''),
  };
  let position = 0;
  const context = {
    document: { getElementById: id => elements[id] },
    isAutoplayActive: true, isNoteBeingPlayed: true, detectedPitchCents: cents,
    autoplayWaitingForNoteRelease: false, releaseDrainMs: drain,
    releaseBarPercent: 0, releaseLastFrameTimestamp: null,
    previousReleaseNote: null, previousReleaseCents: null, releaseGestureDetected: false,
    holdAccumulatedMs: 0, holdRequiredMs: 100, holdLastFrameTimestamp: null,
    scoreRenderer: { cursor: {
      next: () => { position += 1; }, Iterator: { EndReached: false },
    } },
    syncCursorToUI: () => { elements.cmpTarget.textContent = events[position].note; },
    getNoteHoldDurationMs: () => 100,
    isCurrentNoteLegatoFromPrevious: () => !!events[position].legato,
    requestAnimationFrame: () => 1,
  };
  vm.createContext(context);
  vm.runInContext(functions, context);
  const frame = time => context.runAutoplayLoop(time);
  const detect = (note, value = cents) => {
    context.isNoteBeingPlayed = note !== null;
    context.detectedPitchCents = note === null ? null : value;
    if (note !== null) elements.cmpDetected.textContent = note;
  };
  frame(0);
  frame(100);
  return { context, elements, frame, detect, position: () => position };
}
const event = note => ({ note });
let t = setup([event('C4'), event('D4')]);
assert.equal(t.context.autoplayWaitingForNoteRelease, true);
t.frame(101);
assert.equal(t.context.autoplayWaitingForNoteRelease, true, 'unchanged previous pitch must not release');
t.detect('D4'); t.frame(102);
assert.equal(t.context.autoplayWaitingForNoteRelease, false, 'different played note must release without silence');
assert.equal(t.context.holdRequiredMs, 100);
assert.equal(t.elements.cmpDetected.textContent, 'D4');

for (const delta of [15, -15]) {
  t = setup([event('C4'), event('C4')]);
  t.detect('C4', 5 + Math.sign(delta) * 14.9); t.frame(101);
  assert.equal(t.context.autoplayWaitingForNoteRelease, true, 'sub-threshold drift must not release');
  t.detect('C4', 5 + delta); t.frame(102);
  assert.equal(t.context.autoplayWaitingForNoteRelease, false, 'either 15-cent direction must release');
}
t = setup([event('C4'), event('C4')], 1, 25);
t.detect('C4', 25); t.frame(101);
assert.equal(t.context.autoplayWaitingForNoteRelease, true, 'compare to previous cents, not absolute tuning');
t.detect('D4', 40); t.frame(102);
assert.equal(t.context.autoplayWaitingForNoteRelease, true, 'wrong pitch is not a repeated-note gesture');
t.detect(null); t.frame(103);
assert.equal(t.context.autoplayWaitingForNoteRelease, false, 'silence must remain an alternative');

t = setup([event('C4'), event('D4')], 100);
t.detect('D4'); t.frame(110);
assert.equal(t.context.autoplayWaitingForNoteRelease, true, 'slider drain must still be respected');
t.detect('C4'); t.frame(200);
assert.equal(t.context.autoplayWaitingForNoteRelease, false, 'gesture observed while draining must be remembered');

t = setup([event('C4'), event('D4'), event('E4')]);
t.detect('F4'); t.frame(101); t.frame(102); t.frame(300);
assert.equal(t.position(), 1, 'release by another pitch must not bypass target matching');

t = setup([event('C4'), event('—'), event('D4')]);
assert.equal(t.context.autoplayWaitingForNoteRelease, true, 'entering rest must require silence');
t.detect('E4', 40); t.frame(101);
assert.equal(t.context.autoplayWaitingForNoteRelease, true, 'pitch change must never bypass a rest');
t.detect(null); t.frame(102);
assert.equal(t.context.autoplayWaitingForNoteRelease, false);
t.frame(103); t.frame(153);
assert.equal(t.context.holdAccumulatedMs, 50);
t.detect('D4'); t.frame(154);
assert.equal(t.context.holdAccumulatedMs, 0, 'sound must reset a partially timed rest');
t.detect(null); t.frame(155); t.frame(256);
assert.equal(t.position(), 2, 'rest completes only after its full continuous silence');
assert.equal(t.context.autoplayWaitingForNoteRelease, false, 'completed rest must not require another release');

t = setup([event('C4'), { note: 'D4', legato: true }]);
assert.equal(t.context.autoplayWaitingForNoteRelease, false, 'slurs and ties must keep their bypass');

t = setup([event('C4'), event('C4'), event('C4')]);
t.detect('C4', 20); t.frame(101); t.frame(102); t.frame(202);
assert.equal(t.position(), 2);
assert.equal(t.context.previousReleaseCents, 20, 'each repeated note must establish its own baseline');
t.frame(203);
assert.equal(t.context.autoplayWaitingForNoteRelease, true, 'old gesture must not unlock another repeat');
assert.equal(t.context.getAutoplayPitchId('Bb4'), t.context.getAutoplayPitchId('A#4'));
assert.notEqual(t.context.getAutoplayPitchId('C4'), t.context.getAutoplayPitchId('C5'));

// Start on a silent rest without an undefined first frame timestamp.
Object.assign(t.context, {
  isMicrophoneActive: true, isNoteBeingPlayed: false,
  pausePlayback() {}, refreshAutoplayButton() {}, cancelAnimationFrame() {},
});
t.elements.cmpTarget.textContent = '—';
for (const name of ['startAutoplay', 'stopAutoplay']) {
  vm.runInContext(html.match(new RegExp(`function ${name}\\([^]*?\\n\\}`))[0], t.context);
}
t.context.startAutoplay();
assert.equal(t.context.holdLastFrameTimestamp, null, 'startup must wait for a real animation timestamp');
assert.equal(t.context.previousReleaseNote, null);
assert.equal(t.context.previousReleaseCents, null);
assert.equal(t.context.releaseGestureDetected, false);
t.frame(1000); t.frame(1050);
assert.equal(t.context.holdAccumulatedMs, 50);
t.context.stopAutoplay();
assert.equal(t.context.previousReleaseNote, null);
assert.equal(t.context.previousReleaseCents, null);
assert.equal(t.context.releaseGestureDetected, false);
console.log('v24 release: pitch changes, ±15 cents relative to prior note, latched gestures, drain, repeats, legato and continuous silent rests verified.');
