const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

const html = fs.readFileSync('flauta_osmd20.html', 'utf8');
const tiedFromPrevious = html.match(
  /function isCurrentNoteTiedFromPrevious\(\) \{[\s\S]*?\n\}/
);
const shouldWaitForRelease = html.match(
  /function shouldWaitForNoteReleaseAfterAdvance\(isRest, continuesLegato\) \{[\s\S]*?\n\}/
);

assert.ok(tiedFromPrevious, 'tie-continuation helper must exist');
assert.ok(shouldWaitForRelease, 'release policy helper must exist');

const firstTiedNote = {};
const finalTiedNote = {};
const context = {
  scoreRenderer: {
    cursor: {
      NotesUnderCursor: () => [firstTiedNote],
    },
  },
};
vm.createContext(context);
vm.runInContext(`${tiedFromPrevious[0]}\n${shouldWaitForRelease[0]}`, context);

firstTiedNote.tie = { notes: [firstTiedNote, finalTiedNote] };
finalTiedNote.tie = firstTiedNote.tie;
assert.equal(context.isCurrentNoteTiedFromPrevious(), false, 'a tie start must not be treated as a continuation');

context.scoreRenderer.cursor.NotesUnderCursor = () => [finalTiedNote];
assert.equal(context.isCurrentNoteTiedFromPrevious(), true, 'a tied continuation must be recognized');
assert.equal(
  context.shouldWaitForNoteReleaseAfterAdvance(false, true),
  false,
  'a tied continuation must not require releasing the note'
);
assert.equal(
  context.shouldWaitForNoteReleaseAfterAdvance(false, false),
  true,
  'an untied pitched note must still require release'
);
assert.equal(
  context.shouldWaitForNoteReleaseAfterAdvance(true, false),
  false,
  'rests never require release'
);

assert.match(
  html,
  /const continuesLegato = isCurrentNoteLegatoFromPrevious\(\);[\s\S]*?autoplayWaitingForNoteRelease = shouldWaitForNoteReleaseAfterAdvance\(isRest, continuesLegato\);/,
  'cursor advance must use the tied-note release policy'
);

console.log('Tied-note autoplay behavior verified.');
