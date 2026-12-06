'use strict';

// Run with: node project/src/check-onoff.cjs
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const data = path.resolve(__dirname, '../data');
function load(file, key) {
  const window = {};
  vm.runInNewContext(fs.readFileSync(path.join(data, file), 'utf8'), {window});
  return window[key];
}

const career = load('NBA-career.js', 'careerData');
const counts = {};
const missing = [];
let checked = 0;
for (let year = 2011; year <= 2027; year++) {
  const season = load(`NBA-${year}.js`, 'seasonData');
  for (const [stage, teams] of Object.entries(season.roster)) {
    const total = counts[stage] ||= {direct: 0, estimated: 0, missing: 0};
    for (const [team, players] of Object.entries(teams)) {
      for (const player of players) {
        const extra = player[11];
        const rows = career[player[0]].filter(r => r[0] === year && r[1] === stage && r[2] === team);
        assert.equal(rows.length, 1, `Unique career row: ${year}/${stage}/${team}/${player[0]}`);
        assert.equal(rows[0][12], extra.onoff ?? null);
        assert.equal(rows[0][13], extra.onoffGames ?? null);
        if (extra.onoff == null) {
          total.missing++;
          missing.push(`${year}/${stage}/${team}/${player[0]}`);
        } else {
          assert.ok(Number.isFinite(extra.onoff));
          if (extra.onoffGames != null) {
            assert.ok(Number.isInteger(extra.onoffGames) && extra.onoffGames > 0 && extra.onoffGames <= player[2]);
            total.estimated++;
          } else total.direct++;
        }
        checked++;
      }
    }
  }
}
assert.equal(checked, Object.values(career).reduce((n, rows) => n + rows.length, 0));
assert.deepEqual(counts, {
  playoffs: {direct: 3349, estimated: 72, missing: 3},
  regular_season: {direct: 9453, estimated: 544, missing: 0},
  play_in: {direct: 0, estimated: 545, missing: 0}
});
assert.deepEqual(missing.sort(), [
  '2011/playoffs/1610612757/2853',
  '2014/playoffs/1610612744/203517',
  '2020/playoffs/1610612748/1629216'
]);
console.log(`PASS: ${checked} roster/career rows; coverage, estimate provenance, and three known undefined values.`);
console.table(counts);
