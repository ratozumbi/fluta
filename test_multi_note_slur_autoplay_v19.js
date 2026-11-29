const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

const html = fs.readFileSync('flauta_osmd19.html', 'utf8');
const slurredFromPrevious = html.match(
  /function isCurrentNoteSlurredFromPrevious\(\) \{[\s\S]*?\n\}/
);

assert.ok(slurredFromPrevious, 'slur continuation helper must exist');

const start = { slurs: [] };
const middle = { slurs: [] };
const end = { slurs: [] };
const slur = { startNote: start, endNote: end };
start.slurs.push(slur);
end.slurs.push(slur);
const voiceEntries = [{ notes: [start] }, { notes: [middle] }, { notes: [end] }];
for (const note of [start, middle, end]) {
  note.voiceEntry = { parentVoice: { voiceEntries } };
}

const context = { scoreRenderer: { cursor: { NotesUnderCursor: () => [start] } } };
vm.createContext(context);
vm.runInContext(slurredFromPrevious[0], context);

assert.equal(context.isCurrentNoteSlurredFromPrevious(), false, 'slur start is not a continuation');
context.scoreRenderer.cursor.NotesUnderCursor = () => [middle];
assert.equal(context.isCurrentNoteSlurredFromPrevious(), true, 'intermediate slur note continues the phrase');
context.scoreRenderer.cursor.NotesUnderCursor = () => [end];
assert.equal(context.isCurrentNoteSlurredFromPrevious(), true, 'slur end continues the phrase');

console.log('Multi-note slur continuation behavior verified.');
