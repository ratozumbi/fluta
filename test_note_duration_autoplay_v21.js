const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

const html = fs.readFileSync(process.argv[2] || 'flauta_osmd21.html', 'utf8');
const names = [
  'currentNoteDurationMs', 'getNoteHoldDurationMs', 'runAutoplayLoop',
  'isCurrentNoteTiedFromPrevious', 'isCurrentNoteSlurredFromPrevious',
  'isCurrentNoteLegatoFromPrevious', 'shouldWaitForNoteReleaseAfterAdvance',
];
const functions = names.map(name => {
  const match = html.match(new RegExp(`function ${name}\\([^]*?\\n\\}`));
  assert.ok(match, `${name} must exist`);
  return match[0];
}).join('\n');

// Bolero measure 20: half-note A, tied sixteenth A, then G, F#, E
// under one slur. syncCursorToUI deliberately does not update timing.
const notes = ['A4', 'A4', 'G4', 'F#4', 'E4', 'D4'].map((key, index) => ({
  key, Length: { Numerator: 1, Denominator: index === 0 ? 2 : index === 5 ? 8 : 16 },
  slurs: [],
}));
const slur = { startNote: notes[0], endNote: notes[4] };
notes[0].slurs.push(slur);
notes[4].slurs.push(slur);
const tie = { notes: notes.slice(0, 2) };
notes[0].tie = notes[1].tie = tie;
const voiceEntries = notes.map(note => ({ notes: [note] }));
notes.forEach(note => { note.voiceEntry = { parentVoice: { voiceEntries } }; });
const element = textContent => ({ textContent, style: {}, classList: { add() {}, remove() {} } });
const elements = {
  cmpTarget: element('A4'), cmpDetected: element('A4'),
  holdBarFill: element(''), holdLabel: element(''),
};
let position = 0;
const context = {
  beatsPerMinute: 60,
  isAutoplayActive: true,
  isNoteBeingPlayed: true,
  autoplayWaitingForNoteRelease: false,
  releaseDrainMs: 300,
  releaseBarPercent: 0,
  releaseLastFrameTimestamp: null,
  holdAccumulatedMs: 0,
  holdRequiredMs: 2000,
  holdLastFrameTimestamp: null,
  scoreRenderer: { cursor: {
    NotesUnderCursor: () => [notes[position]],
    next: () => { position += 1; },
    Iterator: { EndReached: false },
  } },
  document: { getElementById: id => elements[id] },
  syncCursorToUI: () => { elements.cmpTarget.textContent = notes[position].key; },
  requestAnimationFrame: () => 1,
};
vm.createContext(context);
vm.runInContext(functions, context);
let time = 0;
context.runAutoplayLoop(time);
for (let index = 0; index < 5; index += 1) {
  const duration = index === 0 ? 2000 : 250;
  assert.equal(context.currentNoteDurationMs(), duration);
  time += duration + 0.01;
  context.runAutoplayLoop(time);
  assert.equal(position, index + 1, `must finish ${notes[index].key} at its own duration`);
  assert.equal(context.holdRequiredMs, index === 4 ? 500 : 250,
    `must refresh timing after advancing from ${notes[index].key}`);
  assert.equal(context.holdAccumulatedMs, 0);
  assert.equal(context.holdLastFrameTimestamp, null);
  assert.equal(elements.cmpDetected.textContent, notes[index].key, 'detected pitch must remain untouched');
  if (index < 4) {
    assert.equal(context.autoplayWaitingForNoteRelease, false, 'legato must not require silence');
    elements.cmpDetected.textContent = notes[position].key;
    time += 1;
    context.runAutoplayLoop(time);
  }
}
assert.equal(context.autoplayWaitingForNoteRelease, true, 'ordinary note must still require release');
console.log('Bolero measure 20: half note 2000 ms, sixteenths 250 ms; release policy preserved.');
