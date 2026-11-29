const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

const html = fs.readFileSync('flauta_osmd20.html', 'utf8');
const tiedFromPrevious = html.match(
  /function isCurrentNoteTiedFromPrevious\(\) \{[\s\S]*?\n\}/
);
const slurredFromPrevious = html.match(
  /function isCurrentNoteSlurredFromPrevious\(\) \{[\s\S]*?\n\}/
);
const legatoFromPrevious = html.match(
  /function isCurrentNoteLegatoFromPrevious\(\) \{[\s\S]*?\n\}/
);
const shouldWaitForRelease = html.match(
  /function shouldWaitForNoteReleaseAfterAdvance\(isRest, continuesLegato\) \{[\s\S]*?\n\}/
);

assert.ok(tiedFromPrevious, 'tie-continuation helper must remain available');
assert.ok(slurredFromPrevious, 'slur-continuation helper must exist');
assert.ok(legatoFromPrevious, 'combined legato helper must exist');
assert.ok(shouldWaitForRelease, 'release policy must support legato continuations');

const firstSlurredNote = {};
const secondSlurredNote = {};
const slur = { startNote: firstSlurredNote, endNote: secondSlurredNote };
firstSlurredNote.slurs = [slur];
secondSlurredNote.slurs = [slur];
const voiceEntries = [{ notes: [firstSlurredNote] }, { notes: [secondSlurredNote] }];
for (const note of [firstSlurredNote, secondSlurredNote]) {
  note.voiceEntry = { parentVoice: { voiceEntries } };
}

const context = {
  scoreRenderer: {
    cursor: {
      NotesUnderCursor: () => [firstSlurredNote],
    },
  },
};
vm.createContext(context);
vm.runInContext(
  `${tiedFromPrevious[0]}\n${slurredFromPrevious[0]}\n${legatoFromPrevious[0]}\n${shouldWaitForRelease[0]}`,
  context
);

assert.equal(context.isCurrentNoteSlurredFromPrevious(), false, 'the start of a slur is not a continuation');
context.scoreRenderer.cursor.NotesUnderCursor = () => [secondSlurredNote];
assert.equal(context.isCurrentNoteSlurredFromPrevious(), true, 'a slurred note with a different pitch continues legato');
assert.equal(context.isCurrentNoteLegatoFromPrevious(), true, 'slur continuation is treated as legato');
assert.equal(
  context.shouldWaitForNoteReleaseAfterAdvance(false, true),
  false,
  'a slur continuation must not require releasing the note'
);
assert.match(
  html,
  /const continuesLegato = isCurrentNoteLegatoFromPrevious\(\);[\s\S]*?shouldWaitForNoteReleaseAfterAdvance\(isRest, continuesLegato\)/,
  'cursor advance must apply the legato rule to ties and slurs'
);

console.log('Slurred-note autoplay behavior verified.');
