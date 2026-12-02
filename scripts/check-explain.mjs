// scripts/check-explain.mjs
// Проверки модуля «Объяснение материала» без тестовых библиотек.
// Запуск из корня проекта: node scripts/check-explain.mjs
// (нужен Node с поддержкой запуска .ts: 22.18+ или новее)

import { explain, BADGE } from "../lib/explain.ts";

// ---------- Тестовые лекции (абзацы без переносов строк) ----------

const LECTURE = `1. Введение в объектно-ориентированное программирование

Объектно-ориентированное программирование (ООП) — это подход к разработке программ, в котором программа строится из взаимодействующих объектов. Объект — это совокупность данных и методов, которые работают с этими данными. Такой подход появился потому, что большие программы трудно поддерживать без чёткой структуры. Важно понимать, что объект объединяет состояние и поведение в одном месте. Например, объект «Студент» хранит имя и группу, а метод «получитьОценку» возвращает оценку по предмету.

2. Классы и объекты

Класс называется шаблоном, по которому создаются объекты. Под экземпляром класса понимается конкретный объект, созданный по этому шаблону. Класс описывает поля и методы, а каждый экземпляр хранит собственные значения полей. Следует отметить, что один класс может породить любое количество экземпляров. Например, класс «Студент» порождает сотни объектов с разными именами. Конструктор вызывается при создании экземпляра, поэтому именно он задаёт начальные значения полей.

3. Наследование и полиморфизм

Наследование — механизм, при котором новый класс получает поля и методы существующего класса. Наследование позволяет повторно использовать код, а значит уменьшает количество ошибок. Полиморфизм означает способность объектов с одинаковым интерфейсом вести себя по-разному. Инкапсуляция скрывает внутреннее устройство объекта, следовательно, внешний код не может испортить его состояние. Таким образом, наследование, полиморфизм и инкапсуляция образуют основу объектного подхода. Абстракция помогает выделить главное в объекте и отбросить второстепенное.
`;

const NO_DEFINITIONS = `Сортировка массива применяется очень часто. Сортировка массива влияет на скорость поиска. Быстрая сортировка массива выполняется за разумное время. Сортировка массива нужна во многих программах. Выбор способа сортировки массива зависит от задачи. Сортировка массива бывает разной по сложности.`;

const ABBREVIATIONS = `Система управления базами данных (СУБД) — это программа для хранения информации. СУБД обеспечивает быстрый доступ к записям. Например, СУБД позволяет искать записи по условию. Структурированный язык запросов (SQL) используется для работы с таблицами. Запрос на языке SQL выбирает нужные строки таблицы. Таблица хранит записи одного вида.`;

const SHORT = "Это короткий текст. Здесь мало материала.";

const THIN_SECTION = `1. Большой раздел

Алгоритм — это конечная последовательность действий для решения задачи. Алгоритм должен завершаться за конечное число шагов. Например, сортировка массива является алгоритмом. Каждый шаг алгоритма описан однозначно и понятно. Алгоритм принимает входные данные и выдаёт результат.

2. Пустой раздел

Здесь пока ничего нет.
`;

// ---------- Вспомогательные функции ----------

const norm = (s) => s.replace(/\s+/g, " ");
const labels = (block) => block.groups.map((g) => g.label);
const allPoints = (result) => result.blocks.flatMap((b) => b.groups.flatMap((g) => g.points));
const block = (result, startsWith) => result.blocks.find((b) => b.heading.startsWith(startsWith));

let failed = 0;
let total = 0;

function check(name, condition, details = "") {
  total++;
  if (!condition) failed++;
  console.log(`${condition ? "OK  " : "FAIL"} ${name}`);
  if (!condition && details) console.log("     " + details);
}

// ---------- Проверки ----------

// 1. Пустой ввод: понятная ошибка, а не падение
for (const mode of ["simple", "detailed", "terms"]) {
  let message = "";
  try { explain("   \n  ", mode); } catch (e) { message = e.message; }
  check(`пустой текст (${mode}): понятная ошибка`, message.includes("Нет текста"), message);
}

// 2. Недостаточно материала: сообщение вместо выдумывания
for (const mode of ["simple", "detailed", "terms"]) {
  const r = explain(SHORT, mode);
  check(`короткий текст (${mode}): «недостаточно» и ни одного блока`,
    typeof r.insufficient === "string" && r.blocks.length === 0, JSON.stringify(r.insufficient));
}

// 3. Режим терминов: определения берутся из текста
{
  const r = explain(LECTURE, "terms");
  const cls = block(r, "Класс");
  const definition = cls?.groups.find((g) => g.label === "Определение из лекции")?.points[0];
  check("термины: «Класс» найден с бейджем «Есть определение»", cls?.badge === BADGE.defined, cls?.badge);
  check("термины: определение «Класс» — дословное предложение лекции",
    definition?.text === "Класс называется шаблоном, по которому создаются объекты.", definition?.text);

  const poly = block(r, "Полиморфизм");
  check("термины: «означает» распознано как определение", poly?.badge === BADGE.defined, poly?.badge);

  const ooп = r.blocks.find((b) => b.heading.includes("(ООП)"));
  check("термины: «ООП» объединён с полным названием", Boolean(ooп) && ooп.heading.startsWith("Объектно-ориентированное"), ooп?.heading);

  const noise = r.blocks.filter((b) => ["шаблоном", "создаются", "котором", "получитьОценку"].includes(b.heading));
  check("термины: нет мусорных «терминов» (шаблоном, создаются, котором, получитьОценку)", noise.length === 0, noise.map((b) => b.heading).join(", "));
}

// 4. Нет определения — прямо сказано, ничего не придумано
{
  const r = explain(LECTURE, "terms");
  const student = block(r, "Студент");
  check("термины: «Студент» помечен как «Определения нет»", student?.badge === BADGE.missing, student?.badge);
  check("термины: у «Студент» есть предупреждение и нет блока определения",
    Boolean(student?.warning) && !labels(student).includes("Определение из лекции"));

  const noDefs = explain(NO_DEFINITIONS, "terms");
  check("термины без определений: все блоки с предупреждением", noDefs.blocks.length > 0 && noDefs.blocks.every((b) => b.warning && b.badge === BADGE.missing));
  check("термины без определений: «Определение из лекции» нигде не выдумано",
    noDefs.blocks.every((b) => !labels(b).includes("Определение из лекции")));
}

// 5. Аббревиатуры: расшифровка только из текста
{
  const r = explain(ABBREVIATIONS, "terms");
  const dbms = r.blocks.find((b) => b.heading.includes("СУБД"));
  check("аббревиатура СУБД найдена", Boolean(dbms), r.blocks.map((b) => b.heading).join(" | "));
  check("СУБД: заголовок содержит полное название из текста", dbms?.heading.toLowerCase().includes("систем") ?? false, dbms?.heading);
  const sql = r.blocks.find((b) => b.heading.includes("SQL"));
  check("аббревиатура SQL: расшифровка не выдумана (в тексте нет совпадающей)", !sql || !sql.groups.some((g) => g.label === "Расшифровка в лекции"));
}

// 6. «называется»: подлежащее слева или термин справа
{
  const text = `Конечная последовательность действий называется алгоритмом. Алгоритм завершается за конечное число шагов. Алгоритм описывает порядок действий. Каждый алгоритм имеет входные данные. Алгоритм выдаёт результат работы. Алгоритм можно записать на языке программирования.`;
  const r = explain(text, "terms");
  const heads = r.blocks.map((b) => b.heading.toLowerCase());
  check("«X … называется Y»: определяемый термин — «алгоритмом»", heads.some((h) => h.startsWith("алгоритм")), heads.join(" | "));
}

// 7. Подробное объяснение: структура по разделам
{
  const r = explain(LECTURE, "detailed");
  check("подробно: три раздела с исходными заголовками", r.blocks.length === 3 && r.blocks[0].heading.startsWith("1. Введение"), r.blocks.map((b) => b.heading).join(" | "));
  const all = r.blocks.flatMap(labels);
  for (const label of ["О чём раздел", "Определения", "Основные положения", "Причины и следствия", "Примеры из лекции"]) {
    check(`подробно: есть группа «${label}»`, all.includes(label));
  }
  const links = r.blocks.flatMap((b) => b.groups.filter((g) => g.label === "Связь с другими разделами"));
  check("подробно: найдены связи между разделами", links.length > 0);
  const weak = allPoints(r).filter((p) => p.fromText && p.text.startsWith("Абстракция помогает выделить главное"));
  const important = r.blocks.flatMap((b) => b.groups).filter((g) => g.label === "Важное и выводы").flatMap((g) => g.points);
  check("подробно: слово «главное» не делает предложение «важным»", !important.some((p) => weak.includes(p)));
}

// 8. Раздел с малым количеством текста: предупреждение
{
  const r = explain(THIN_SECTION, "detailed");
  const thin = block(r, "2. Пустой");
  check("подробно: в «пустом» разделе предупреждение о нехватке текста", Boolean(thin?.warning), JSON.stringify(thin));
}

// 9. Простое объяснение
{
  const r = explain(LECTURE, "simple");
  const b = r.blocks[0];
  const main = b?.groups.find((g) => g.label === "Главная мысль");
  const keys = b?.groups.find((g) => g.label === "Что нужно запомнить");
  check("просто: есть «Главная мысль» из одного предложения", main?.points.length === 1);
  check("просто: пунктов для запоминания от 3 до 6 и они пронумерованы", Boolean(keys?.ordered) && keys.points.length >= 3 && keys.points.length <= 6, String(keys?.points.length));
  check("просто: главная мысль не повторяется в пунктах", !keys?.points.some((p) => p.text === main?.points[0]?.text));
  const gloss = b?.groups.find((g) => g.label.startsWith("Слова из этих пунктов"));
  check("просто: словарик берёт определения только из лекции", !gloss || gloss.points.every((p) => p.fromText));
}

// 10. Главный инвариант: ничего не выдумано (каждая цитата — дословно из лекции)
for (const [name, text] of [["лекция", LECTURE], ["без определений", NO_DEFINITIONS], ["аббревиатуры", ABBREVIATIONS], ["раздел-пустышка", THIN_SECTION]]) {
  const source = norm(text);
  const missing = [];
  let quotes = 0;
  for (const mode of ["simple", "detailed", "terms"]) {
    for (const p of allPoints(explain(text, mode))) {
      if (!p.fromText) continue;
      quotes++;
      if (!source.includes(norm(p.text))) missing.push(p.text);
    }
  }
  check(`дословность («${name}»): все ${quotes} цитат есть в исходном тексте`, missing.length === 0, missing[0]);
}

// 11. Длинный текст: не падает и укладывается в разумное время
{
  let big = "";
  while (big.length < 420_000) big += LECTURE + "\n";
  const started = performance.now();
  const r = explain(big, "detailed");
  const ms = Math.round(performance.now() - started);
  check(`длинный текст (${big.length.toLocaleString("ru-RU")} симв.): уведомление об обрезке, ${ms} мс`,
    r.notices.some((n) => n.includes("первые 400")) && ms < 5000);
}

console.log(`\nПроверено случаев: ${total}, ошибок: ${failed}`);
process.exit(failed === 0 ? 0 : 1);
