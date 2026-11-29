const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

const html = fs.readFileSync('flauta_osmd20.html', 'utf8');
function extractFunction(name) {
  const start = html.indexOf(`function ${name}(`);
  if (start < 0) return null;
  const firstBrace = html.indexOf('{', start);
  let depth = 0;
  for (let index = firstBrace; index < html.length; index += 1) {
    if (html[index] === '{') depth += 1;
    if (html[index] === '}' && --depth === 0) return html.slice(start, index + 1);
  }
  return null;
}

const moveCursorToVoiceEntry = extractFunction('moveCursorToVoiceEntry');
const clickedVoiceEntry = extractFunction('getClickedVoiceEntry');

assert.ok(moveCursorToVoiceEntry, 'click-to-cursor navigation helper must exist');
assert.ok(clickedVoiceEntry, 'clicked score-note lookup helper must exist');

const first = {};
const second = {};
const third = {};
let position = 0;
const positions = [[{ voiceEntry: first }], [{ voiceEntry: second }], [{ voiceEntry: third }]];
const cursor = {
  reset: () => { position = 0; },
  next: () => { position += 1; },
  NotesUnderCursor: () => positions[position] || [],
  Iterator: { get EndReached() { return position >= positions.length - 1; } },
};
const context = { scoreRenderer: { cursor } };
vm.createContext(context);
vm.runInContext(moveCursorToVoiceEntry, context);

assert.equal(context.moveCursorToVoiceEntry(third), true, 'must reach the clicked future note');
assert.equal(position, 2, 'cursor must land exactly on the clicked note');
assert.equal(context.moveCursorToVoiceEntry(second), true, 'must navigate backwards by resetting then walking');
assert.equal(position, 1, 'cursor must land on a clicked earlier note');
assert.equal(context.moveCursorToVoiceEntry({}), false, 'unknown score entry must not move the cursor');

assert.match(
  html,
  /getClickedVoiceEntry\(event\)[\s\S]*?moveCursorToVoiceEntry\(targetVoiceEntry\)[\s\S]*?syncCursorToUI\(\)/,
  'score clicks must select the clicked note rather than advance once'
);

console.log('Click-to-selected-note behavior verified.');
