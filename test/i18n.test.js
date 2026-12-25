const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const publicDir = path.join(__dirname, '..', 'public');
const read = file => fs.readFileSync(path.join(publicDir, file), 'utf8');

function load(language) {
  const page = { documentElement: {}, addEventListener() {} };
  return vm.runInNewContext(`${read('js/i18n.js')}; ({ t, language, TRANSLATIONS })`,
    { document: page, navigator: { language }, localStorage: { getItem: () => null } });
}

test('every text shown to workers has a Hindi and a Marathi version', () => {
  const { TRANSLATIONS } = load('en');
  const used = new Set();
  for (const file of fs.readdirSync(path.join(publicDir, 'js')).filter(f => f !== 'i18n.js')) {
    for (const [, , text] of read(`js/${file}`).matchAll(/\bt\((['"])(.+?)\1[,)]/g)) used.add(text);
  }
  for (const file of ['index.html', 'password.html', 'dashboard.html']) {
    for (const [, text] of read(file).matchAll(/data-t(?:\s[^>]*)?>([^<]+)</g)) used.add(text.trim());
  }
  assert.ok(used.size > 80, `only found ${used.size} texts`);
  assert.deepEqual([...used].filter(text => !TRANSLATIONS[text]), []);

  // Messages on the bill screens, which workers use, must go through t()
  assert.deepEqual(read('js/bills.js').match(/showToast\(['"`].*/g) || [], []);

  const slots = text => (text.match(/\{\w+\}/g) || []).sort().join();
  for (const [english, versions] of Object.entries(TRANSLATIONS)) {
    assert.equal(versions.length, 2, english);
    for (const version of versions) assert.equal(slots(version), slots(english), english);
  }
});

test('the phone language is used when it is Hindi or Marathi, otherwise English', () => {
  assert.equal(load('hi-IN').t('Home'), 'होम');
  assert.equal(load('mr-IN').t('Welcome, {name}', { name: 'Ravi' }), 'नमस्कार, Ravi');
  assert.equal(load('ta-IN').t('Home'), 'Home');
  assert.equal(load('hi-IN').t('Not translated'), 'Not translated');
});
