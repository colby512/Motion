// Prints time to feature freeze / submit / hard stop. Edit T0 if the official start differs.
const T0 = Date.parse('2026-12-11T00:22:00Z');
const marks = [['feature freeze', 48], ['SUBMIT', 53], ['hard stop', 60]];
const now = Date.now();
const fmt = (ms) => `${ms < 0 ? '-' : ''}${Math.floor(Math.abs(ms) / 60000)}m ${String(Math.floor(Math.abs(ms) / 1000) % 60).padStart(2, '0')}s`;
console.log(`Elapsed since T0: ${fmt(now - T0)}`);
for (const [name, min] of marks) {
  const left = T0 + min * 60000 - now;
  console.log(`${left < 0 ? 'PASSED ' : '       '}${name.padEnd(15)} T+${min}  ${left < 0 ? fmt(left) + ' ago' : 'in ' + fmt(left)}`);
}
const next = marks.find(([, m]) => T0 + m * 60000 > now);
console.log(next ? `Next: ${next[0]}. See docs/SUBMISSION.md checklist.` : 'Past hard stop: do not submit new changes.');
