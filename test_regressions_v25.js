const fs = require('node:fs');
const vm = require('node:vm');

for (const file of ['test_release_gestures_v24.js', 'test_regressions_v24.js']) {
  let source = fs.readFileSync(file, 'utf8')
    .replaceAll('flauta_osmd24.html', 'flauta_osmd25.html');
  source = file === 'test_release_gestures_v24.js'
    ? source.replace('vm.createContext(context);', 'context.noteChangeCents = 15; vm.createContext(context);')
    : source.replace('detectedPitchCents: 0, previousReleaseNote: null,',
      'noteChangeCents: 15, detectedPitchCents: 0, previousReleaseNote: null,');
  vm.runInNewContext(source, { require, console, process: { argv: [] } }, { filename: file });
}
console.log('Version 25: prior release, silent-rest, score-duration, tempo, selection, detector and slider regressions passed.');
