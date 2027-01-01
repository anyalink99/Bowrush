const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const path = require("node:path");
const code = fs.readFileSync(path.join(__dirname, "../src/i18n.js"), "utf8");
function language(locale) {
  const context = {
    navigator: { language: locale },
    document: { documentElement: {}, addEventListener() {} },
  };
  return vm.runInNewContext(code + "\n({translateText,isRussian,englishText})", context);
}
test("Russian is used only when the browser language is Russian", () => {
  assert.equal(language("ru-RU").translateText("Пауза"), "Пауза");
  assert.equal(language("en-US").translateText("Пауза"), "Pause");
  assert.equal(language("de-DE").translateText("Пауза"), "Pause");
  assert.equal(language("uk-UA").translateText("Пауза"), "Pause");
});
test("all ability names and descriptions can be displayed in English", () => {
  const arena = fs.readFileSync(path.join(__dirname, "../src/arena.js"), "utf8");
  const context = {
    navigator: { language: "en-US" },
    document: { documentElement: {}, addEventListener() {} },
  };
  const { upgrades, translateText } = vm.runInNewContext(
    arena + "\n" + code + "\n({upgrades,translateText})",
    context,
  );
  for (const u of upgrades)
    for (const field of u.slice(0, 2)) assert.doesNotMatch(translateText(field), /[А-Яа-яЁё]/u, field);
});
