const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

const html = fs.readFileSync('flauta_osmd16.html', 'utf8');
const overrideState = html.match(/let isTempoOverriddenByUser = false;/);
const shouldApplyScoreTempo = html.match(
  /function shouldApplyScoreTempo\(tempo\) \{[\s\S]*?\n\}/
);

assert.ok(overrideState, 'tempo override state must start disabled for a new score');
assert.ok(shouldApplyScoreTempo, 'score tempo policy helper must exist');

const context = {};
vm.createContext(context);
vm.runInContext(`${overrideState[0]}\n${shouldApplyScoreTempo[0]}`, context);

assert.equal(context.shouldApplyScoreTempo(80), true, 'score tempo applies before a manual edit');
assert.equal(context.shouldApplyScoreTempo(0), false, 'invalid score tempo is ignored');
vm.runInContext('isTempoOverriddenByUser = true;', context);
assert.equal(context.shouldApplyScoreTempo(120), false, 'manual BPM edit blocks later score tempo changes');

const loadScoreBody = html.match(/async function loadScore\([\s\S]*?\n\}/)?.[0] ?? '';
assert.match(
  loadScoreBody,
  /isTempoOverriddenByUser = false;[\s\S]*?shouldApplyScoreTempo\(scoreTempo\)/,
  'loading a score resets the override before applying its initial tempo'
);

const bpmInputHandler = html.match(
  /document\.getElementById\('tempoInput'\)\.addEventListener\('change',[\s\S]*?\n\}\);/
)?.[0] ?? '';
assert.match(
  bpmInputHandler,
  /const bpmWasChanged = raw !== beatsPerMinute;[\s\S]*?if \(bpmWasChanged\) isTempoOverriddenByUser = true;/,
  'only a changed valid BPM value must enable the manual override'
);

console.log('BPM override behavior verified.');
