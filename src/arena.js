"use strict";

const W = 2240,
  H = 1600,
  TARGET_RADIUS = 36,
  TAU = Math.PI * 2;
const rand = (a, b) => a + Math.random() * (b - a);
const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const angle = (a, b) => Math.atan2(b.y - a.y, b.x - a.x);
const angleDelta = (from, to) => Math.atan2(Math.sin(to - from), Math.cos(to - from));
function turnBow(a, desired, dt) {
  const delta = angleDelta(a.aim, desired);
  const step = clamp(delta * (1 - Math.exp(-dt * 15)), -dt * 6.5, dt * 6.5);
  a.aim = angleDelta(0, a.aim + step);
  return Math.abs(delta - step);
}
const huntRate = 0.7; // Keep 70% of the original waves per minute.
const upgrades = [
  [
    "Залп",
    "Ещё одна стрела в веере",
    6,
    "#29bbff",
    "M22 51V13m-7 9 7-10 7 10M13 53 5 25l-3 9m3-9 9 5M34 53l10-28-10 5m10-5 2 9",
    (a) => a.count++,
  ],
  [
    "Огненная стрела",
    "Цель горит ещё 2 секунды",
    1,
    "#ff7335",
    "M23 56Q-1 48 13 25L16 32Q28 24 20 7Q48 23 38 47L33 51Q36 39 26 33Q26 43 23 44Z",
    (a) => (a.fire = true),
  ],
  [
    "Рикошет",
    "Ещё один отскок от стен",
    3,
    "#b882ff",
    "M6 48 22 17 42 46M30 43l12 3 2-12M6 10h36",
    (a) => a.bounce++,
  ],
  [
    "Беглый огонь",
    "Стрельба на 25% быстрее",
    6,
    "#ffcc2a",
    "M28 6 6 36h16l-3 21 24-32H28Z",
    (a) => (a.rate *= 1.25),
  ],
  [
    "Мощный выстрел",
    "+9 урона каждой стрелой",
    Infinity,
    "#ff5667",
    "M6 53 39 15M16 20 43 9l-5 27-9-13ZM17 41 6 42M17 41l1 11",
    (a) => (a.damage += 9),
  ],
  [
    "Ледяной удар",
    "Замедляет врага на 1,5 секунды",
    1,
    "#28dae7",
    "M24 7V57M17 13l7 6 7-6M17 51l7-6 7 6M4 20l40 24M4 44l40-24M6 29l8-3-1-9M35 47l-1-9 8-3M42 29l-8-3 1-9M13 47l1-9-8-3",
    (a) => (a.frost = true),
  ],
  [
    "Живучесть",
    "+40 здоровья и лечение",
    Infinity,
    "#ff4a79",
    "M24 53 6 33C-5 15 13 4 24 19 35 4 53 15 42 33Z",
    (a) => {
      a.max += Math.round(40 * healthFactor(a));
      a.hp = a.max;
    },
  ],
  [
    "Ядовитый лук",
    "Яд наносит 20 урона за 4 секунды",
    1,
    "#87d840",
    "M17 8h14M19 8v17L6 46q-3 8 6 8h24q9 0 6-8L29 25V8M15 34h18",
    (a) => (a.poison = true),
  ],
  [
    "Вампиризм",
    "Верни 15% от урона при попадании",
    2,
    "#e34591",
    "M24 7Q43 30 42 39a18 18 0 1 1-36 0Q5 32 24 7ZM14 39q1 7 7 8",
    (a) => (a.drain += 0.15),
  ],
  [
    "Лёгкий шаг",
    "Скорость +18%, рывок на 20% чаще",
    2,
    "#3ddaa4",
    "M4 18h17M5 28h10M4 38h7M29 11l14 7-12 21 5 13H10Q7 44 20 41Z",
    (a) => {
      a.speed *= 1.18;
      a.recharge /= 1.2;
    },
  ],
  [
    "Орбита",
    "+1 оборот каждой стрелы",
    5,
    "#9049fe",
    "M15 12A22 22 0 1 1 5 41M9 10L20 11L16 22M17 33L24 25L31 33L24 40Z",
    (a) => a.orbit++,
  ],
  ["Молния", "Разряд на соседнюю цель", 5, "#347fff", "M28 7L7 35H23L18 55L43 25H27Z", (a) => a.chain++],
  [
    "Разрывные",
    "Взрыв при попадании",
    4,
    "#ff6428",
    "M24 7L28 21L44 16L36 31L46 42L30 40L23 56L17 40L2 43L12 30L5 17L20 22Z",
    (a) => a.blast++,
  ],
  [
    "Наведение",
    "Стрелы доворачивают к цели",
    4,
    "#14bfa5",
    "M23 13a18 18 0 1 0 2 0ZM24 6v14m0 22v14M0 31h14m20 0h14",
    (a) => a.seek++,
  ],
  [
    "Пробитие",
    "Стрела пронзает ещё одну цель",
    6,
    "#5788fb",
    "M24 54V8L13 22M24 8L35 22M6 32H15M33 32H42M6 42H15M33 42H42",
    (a) => a.pierce++,
  ],
  [
    "Шрапнель",
    "При ударе вылетают осколки",
    4,
    "#ff9034",
    "M24 55V35M24 8V22M11 28L2 18M37 28L46 18M12 41L4 48M36 41L44 48",
    (a) => a.split++,
  ],
  [
    "Нова",
    "Рывок выпускает кольцо стрел",
    5,
    "#bc49eb",
    "M4 31H44M24 10V52M9 16L39 46M9 46L39 16M14 10H24V20",
    (a) => a.nova++,
  ],
  [
    "Снайпер",
    "Чаще криты и выше их урон",
    Infinity,
    "#f04970",
    "M24 7L30 23L46 24L33 35L37 53L24 43L10 53L15 35L2 24L18 23Z",
    (a) => {
      a.crit = Math.min(0.8, a.crit + 0.08);
      a.critPower += 0.45;
    },
  ],
  [
    "Фантом",
    "Спутник стреляет в ближайшего",
    4,
    "#7560ff",
    "M6 50V26a18 18 0 1 1 36 0V50L34 44L24 52L14 44ZM17 26V32M31 26V32",
    (a) => a.pets++,
  ],
  [
    "Ураган",
    "После убийства — град стрел",
    4,
    "#2ab1e2",
    "M5 22Q20 11 42 17M6 33Q20 21 41 27M12 41Q23 34 36 37M20 50L29 48",
    (a) => a.storm++,
  ],
  [
    "Барьер",
    "Щит отражает вражескую стрелу",
    4,
    "#24b2ce",
    "M24 8L43 16V31Q40 46 24 54Q8 46 5 31V16ZM15 30L22 37L34 23",
    (a) => {
      a.guard++;
      a.shield = a.guard;
    },
  ],
  [
    "Тяжёлая стрела",
    "+6 урона и рост до ×2,4",
    Infinity,
    "#ed8240",
    "M24 7L43 34L29 29L29 53H19V29L5 34Z",
    (a) => {
      a.size = Math.min(2.4, a.size + 0.22);
      a.damage += 6;
    },
  ],
  [
    "Бумеранг",
    "Стрелы летят обратно к тебе",
    1,
    "#e33991",
    "M8 46H28A15 15 0 0 0 28 16H7L17 6M7 16L17 26",
    (a) => (a.returning = true),
  ],
  [
    "Вихрь",
    "Попадания стягивают врагов",
    4,
    "#673cff",
    "M43 32A19 19 0 1 1 24 13A13 13 0 1 1 11 26A8 8 0 1 1 22 34",
    (a) => a.vortex++,
  ],
  [
    "Инферно",
    "Огонь сильнее на 12 урона/с",
    Infinity,
    "#fc5b2b",
    "M10 44Q0 21 24 6Q24 21 39 27Q47 47 24 54Q31 42 21 34Q14 39 16 49Z",
    (a) => (a.heat += 12),
    (a) => a.fire,
  ],
  [
    "Спутники",
    "Урон орбиты и фантомов +35%",
    Infinity,
    "#7349dd",
    "M5 31H43M24 12V50M9 17L39 45M9 45L39 17",
    (a) => (a.satellitePower += 0.35),
    (a) => a.orbit || a.pets,
  ],
  [
    "Крест",
    "Стрелы в обе стороны",
    1,
    "#329ed8",
    "M3 32H45M3 32L13 22M3 32L13 42M45 32L35 22M45 32L35 42",
    (a) => (a.sides = true),
  ],
  [
    "Дуплет",
    "Повтор залпа через 0,16 с",
    1,
    "#fd8833",
    "M12 52V10L3 20M12 10L21 20M35 52V10L26 20M35 10L44 20",
    (a) => (a.echo = true),
  ],
  [
    "Залп в спину",
    "Ещё одна стрела назад",
    1,
    "#1099ae",
    "M24 8V54L10 40M24 54L38 40",
    (a) => (a.rear = true),
  ],
  [
    "Поток",
    "Скорость стрел и орбиты +20%",
    3,
    "#1ebaa1",
    "M4 13L20 31L4 49M24 13L40 31L24 49",
    (a) => (a.velocity += 0.2),
  ],
  [
    "Ледокол",
    "Крит по замедленным целям ×1,6",
    1,
    "#358ded",
    "M3 32L23 7L45 32L23 54ZM23 7L14 28L30 32L23 54",
    (a) => (a.shatter = true),
    (a) => a.frost,
  ],
  [
    "Детонация",
    "Поджог яда вызывает взрыв",
    1,
    "#de5489",
    "M24 7L31 23L45 20L37 35L40 51L24 43L8 51L12 34L2 20L18 23Z",
    (a) => (a.ignite = true),
    (a) => a.fire && a.poison,
  ],
  [
    "Замыкание",
    "Цепь бьёт ещё раз по первой цели",
    1,
    "#9957f7",
    "M6 38Q0 10 28 12L19 5M28 12L19 20M42 25Q48 52 21 51L29 43M21 51L29 58",
    (a) => (a.loop = true),
    (a) => a.chain > 0,
  ],
  [
    "Охотник",
    "Последние 20% HP снимает крит",
    1,
    "#ec4f61",
    "M24 8V54M2 32H46M7 16L42 48M7 48L42 16",
    (a) => (a.execute = true),
  ],
  [
    "Гравитация",
    "Орбита подтягивает врагов",
    1,
    "#9846ff",
    "M36 16A21 21 0 1 0 42 39M25 25L42 16V35",
    (a) => (a.gravity = true),
    (a) => a.orbit,
  ],
  [
    "Закалка",
    "После рывка ещё 0,6 с защиты",
    1,
    "#279ebe",
    "M4 14L24 8L44 14V32L24 54L4 32ZM14 26L21 33L33 19",
    (a) => (a.phase = true),
  ],
  [
    "Импульс",
    "Каждый 4-й залп вдвое мощнее",
    1,
    "#f49b26",
    "M9 49L24 7L39 49L24 38Z",
    (a) => (a.pulseShot = true),
  ],
  [
    "Раскол",
    "Взрывы оставляют осколки",
    1,
    "#ed5838",
    "M24 9V21M8 16L15 25M42 16L33 25M7 39L16 34M32 34L42 39M24 42V54",
    (a) => (a.bust = true),
    (a) => a.blast > 0,
  ],
  [
    "Жаростойкость",
    "Лава наносит на 75% меньше урона",
    1,
    "#e96526",
    "M24 7L42 15V31Q40 44 24 55Q7 44 6 31V15ZM24 20L17 37H31Z",
    (a) => (a.boots = true),
  ],
  [
    "Охота на драконов",
    "+60% урона драконам",
    1,
    "#ef6c43",
    "M3 28L16 32L9 10L24 20L39 10L32 32L45 28L24 54Z",
    (a) => (a.bane = true),
  ],
  [
    "Чешуя",
    "Вдвое меньше урона от драконов",
    1,
    "#dc9229",
    "M5 10H43L24 33ZM5 30L24 51L43 30",
    (a) => (a.scales = true),
    (a) => a.dragons > 0,
  ],
  [
    "Дальний бой",
    "+45% урона дальше 350 шагов",
    1,
    "#2aa8e0",
    "M6 48L42 12M14 12H42V40M6 28L23 45",
    (a) => (a.range = true),
  ],
  [
    "Дуэлянт",
    "+33% урона вплотную",
    1,
    "#ed6e36",
    "M6 10L42 52M42 10L6 52M3 36L19 52M45 36L29 52",
    (a) => (a.duelist = true),
  ],
  [
    "Берсерк",
    "+45% урона при HP ниже 40%",
    1,
    "#ce3564",
    "M7 9L24 23L41 9L36 42L24 54L12 42ZM14 26L21 33M34 26L27 33",
    (a) => (a.frenzy = true),
  ],
  [
    "Доспехи",
    "Снижение урона от попаданий на 9%",
    3,
    "#677ac7",
    "M16 8L24 19L32 8L46 16L38 27V52H10V27L2 16Z",
    (a) => (a.armor = (a.armor || 0) + 0.09),
  ],
  [
    "Последний рубеж",
    "При низком HP защита на 2 с",
    1,
    "#8664ff",
    "M24 6L43 15L38 42L24 55L10 42L5 15ZM24 21V39M15 30H33",
    (a) => {
      a.lastStand = true;
      a.wardTime = -12;
    },
  ],
  [
    "Преследование",
    "Убийство возвращает рывок",
    1,
    "#31ba99",
    "M5 10L22 30L5 50M24 10L41 30L24 50",
    (a) => (a.refresh = true),
  ],
  [
    "Эхо льда",
    "Ледяной удар замедляет врагов рядом",
    1,
    "#48c1f2",
    "M5 13L43 47M5 47L43 13M24 6V55M3 30H45",
    (a) => (a.iceRing = true),
    (a) => a.frost,
  ],
  [
    "Раскалённый лук",
    "Стрелы над лавой получают +60% урона",
    1,
    "#fb7539",
    "M24 6Q42 22 42 38A18 18 0 1 1 6 38Q6 29 16 21L18 33Z",
    (a) => (a.magma = true),
  ],
  [
    "Разряд щита",
    "Отражение вызывает залп по кругу",
    1,
    "#467ffd",
    "M5 14L24 6L43 14V34L24 54L5 34ZM27 17L17 32H27L22 42",
    (a) => (a.shockGuard = true),
    (a) => a.guard > 0,
  ],
];
// Weight applies to individual cards. Prerequisites keep combo upgrades out until they work.
const tiers = [
  { name: "Обычная", color: "#46ac83", weight: 12 },
  { name: "Редкая", color: "#2686e9", weight: 6 },
  { name: "Эпическая", color: "#a849f4", weight: 2.6 },
  { name: "Легендарная", color: "#f69417", weight: 0.95 },
];
const rarityByIndex = [
  1, 0, 1, 0, 0, 0, 0, 0, 2, 0, 2, 2, 1, 2, 1, 1, 1, 0, 2, 2, 2, 0, 2, 2, 1, 1, 1, 3, 0, 0, 2, 3, 3, 2, 2, 1,
  2, 3, 0, 1, 1, 0, 0, 1, 1, 2, 2, 2, 1, 3,
];
for (const [i, u] of upgrades.entries()) u.tier = rarityByIndex[i];
tiers.push({ name: "Мифическая", color: "#94424f", weight: 0.65 });
const disruptive = new Set([
  "Алчность",
  "Орбита",
  "Бумеранг",
  "Наведение",
  "Вихрь",
  "Гравитация",
  "Чёрная дыра",
  "Гигантизм",
  "Спираль",
  "Двойная орбита",
  "Стеклянная пушка",
  "Пулемёт",
  "Колосс",
  "Сингулярность",
]);
const rankOf = (a, name) => a.skills[name] || 0;
const mastery = (a, key) => (a[key] ? 1 + 0.25 * Math.log2(a[key]) : 0);
const healthFactor = (a) =>
  (a.greed ? 0.8 : 1) * (a.glass ? 0.4 : 1) * (a.colossus ? 3 : 1) * (1 + 0.22 * (a.giant || 0));
function resizeHealth(a, factor) {
  const hp = a.hp / a.max;
  a.max = Math.round(a.max * factor);
  a.hp = a.max * hp;
}
function addCard(name, desc, tier, key, icon, cap = 1, needs = null) {
  const evolution = !!needs && typeof needs === "object";
  const card = [
    name,
    desc,
    evolution ? Infinity : cap,
    tiers[tier].color,
    upgrades[icon][4],
    (a) => {
      const old = healthFactor(a);
      a[key] = (a[key] || 0) + 1;
      if (old !== healthFactor(a)) resizeHealth(a, healthFactor(a) / old);
    },
    evolution ? (a) => Object.entries(needs).every(([n, min]) => rankOf(a, n) >= min) : needs,
  ];
  Object.assign(card, {
    tier,
    key,
    evolution,
    requirements: evolution ? needs : {},
    needs: evolution ? Object.keys(needs) : [],
  });
  upgrades.push(card);
}
addCard("Чёрная дыра", "Каждый 5-й залп стягивает врагов", 2, "hole", 23);
addCard("Гигантизм", "+22% HP и размера стрел, −8% скорости", 1, "giant", 21, 3);
addCard("Разгон", "Серия попаданий ускоряет стрельбу до +45%", 1, "ramp", 3);
addCard("Метка смерти", "Повторный удар за 2 с даёт +8% урона, до +48%", 1, "mark", 33);
addCard("Теневой след", "После рывка копия стреляет 3 с", 2, "shadow", 18);
addCard("Казнь", "Убийство выпускает веер в следующую цель", 2, "execution", 0);
addCard("Таран", "Рывок отбрасывает врагов и бьёт на ×1,8", 1, "ram", 9);
addCard("Колчан", "За секунду без стрельбы запасай стрелу, до 3", 1, "quiver", 28);
addCard("Паразит", "Попадание наносит ещё 3 удара по 18%", 2, "parasite", 7);
addCard("Каскад", "При пробитии две стрелы по 45% урона", 2, "cascade", 15, 1, (a) => a.pierce > 0);
addCard("Второе дыхание", "Два убийства за 2 с лечат на 25% HP", 1, "doubleHeal", 6);
addCard("Передышка", "После 4 с без урона лечись на 2% HP в секунду", 1, "restHeal", 8, 3);
addCard("Перевязка", "Рывок при HP ниже 40% лечит на 15% раз в 8 с", 2, "dashHeal", 35);
addCard("Жатва", "Каждое убийство лечит на 6% HP", 2, "harvest", 19, 2);
addCard("Спираль", "Радиус растёт с каждым кругом", 3, "spiral", 10, 1, { Орбита: 5 });
addCard("Затмение", "После орбиты стрела летит в цель", 3, "eclipse", 13, 1, { Орбита: 5 });
addCard("Двойная орбита", "Каждый второй залп вращается обратно", 3, "counter", 22, 1, { Орбита: 5 });
addCard("Центробежная сила", "+25% урона за пройденный круг", 3, "centrifuge", 10, 1, { Орбита: 5 });
addCard("Перехват", "Орбита сбивает стрелы раз в 0,6 с", 3, "intercept", 20, 1, { Орбита: 5 });
addCard("Тесла", "Молния между стрелами орбиты", 3, "tesla", 11, 1, { Орбита: 3, Молния: 2 });
addCard("Солнечное кольцо", "Орбита оставляет огненный след", 3, "solar", 1, 1, {
  Орбита: 3,
  "Огненная стрела": 1,
  Инферно: 1,
});
addCard("Циркулярка", "На обратном пути урон удваивается", 3, "saw", 22, 1, { Бумеранг: 1, Пробитие: 3 });
addCard("Хрусталь", "Из замедленных врагов летят осколки", 3, "crystal", 5, 1, {
  "Ледяной удар": 1,
  Шрапнель: 2,
});
addCard("Чумная воронка", "Вихрь отравляет притянутых врагов", 3, "plague", 7, 1, {
  "Ядовитый лук": 1,
  Вихрь: 2,
});
addCard("Бильярд", "Отскок направляет стрелу в цель", 3, "bank", 2, 1, { Рикошет: 2, Наведение: 2 });
addCard("Кровавый щит", "Лишнее лечение даёт щит до 25% HP", 3, "bloodShield", 8, 1, {
  Вампиризм: 2,
  Барьер: 2,
});
addCard("Зеркало", "Фантом повторяет твои залпы", 3, "mirror", 18, 1, { Фантом: 1, Дуплет: 1 });
addCard("Сатурн", "Стрелы новы остаются на орбите", 3, "saturn", 16, 1, { Нова: 2, Орбита: 3 });
const myth = (a) => a.level >= 20;
addCard("Стеклянная пушка", "Урон ×2,5, максимум HP −60%", 4, "glass", 17, 1, myth);
addCard("Пулемёт", "Скорострельность ×3, урон вдвое ниже", 4, "machine", 3, 1, myth);
addCard("Колосс", "Здоровье ×3, скорость −30%", 4, "colossus", 6, 1, myth);
addCard("Сингулярность", "Стрелы поглощают снаряды, темп −30%", 4, "singularity", 23, 1, myth);
// Reserve repeatable legendary options for builds without enough unlocked evolutions.
addCard("Точный удар", "+18% урона первого попадания за секунду", 3, "firstStrike", 17, Infinity);
addCard("Стойкость", "Раз в 6 с поглоти 40% урона удара", 3, "resilience", 20, Infinity);
addCard("Источник", "Раз в 8 с восстанови 10% здоровья", 3, "spring", 6, Infinity);
addCard("Боевая аптечка", "Сердца дополнительно лечат на 12% HP", 3, "medkit", 6, Infinity);
addCard("Уклонение", "Рывок уничтожает стрелы рядом", 3, "purge", 9, Infinity);
addCard("Ответный огонь", "Получив удар, выпусти 6 стрел раз в 4 с", 3, "retaliate", 16, Infinity);
addCard("Алхимия", "При полном HP сердце даёт 3 XP. Сначала пополняет щит", 1, "alchemy", 6);
addCard("Магнит", "Притягивай добычу издалека. Радиус растёт с каждым рангом", 0, "magnet", 23, Infinity);
addCard("Карманник", "12% при попадании выбить до 7 XP из наследства. Раз в 3 с", 2, "pocket", 17);
addCard("Старатель", "Три кристалла подряд дают +18% скорости на 2 с", 1, "miner", 9);
addCard("Охотник за головами", "За цель с наградой восстанови 18% HP и рывок", 2, "hunter", 6);
addCard("Алчность", "+25% XP кроме наследства, −20% максимума HP", 4, "greed", 21, 1, myth);
const evolutionCards = upgrades.filter((u) => u.evolution);
const botPlans = evolutionCards.filter((u) => u.needs.length >= 2);
const exileKeys = {
  Орбита: "orbit",
  Бумеранг: "returning",
  Наведение: "seek",
  Вихрь: "vortex",
  Гравитация: "gravity",
};
function syncEvolutions(a) {
  for (const u of evolutionCards) a[u.key] = u[6](a) ? rankOf(a, u[0]) : 0;
  if (!a.bloodShield) a.blood = 0;
  a.gravity = !!(a.orbit && rankOf(a, "Гравитация"));
}
// Separate action, never part of the random upgrade pool.
const exileCard = Object.assign(
  [
    "Изгнать навык",
    "Выбрать из списка",
    0,
    "#922f25",
    "M7 17H41M19 11H29M12 23L15 51H33L36 23M21 27V44M27 27V44",
  ],
  { tier: 0 },
);
const cardId = (u) => (u === exileCard ? -1 : upgrades.indexOf(u));
const cardById = (id) => (id === -1 ? exileCard : upgrades[id]);
function exileOptions(a) {
  if (!a.pending || (a.level - a.pending + 1) % 7 !== 0) return [];
  return upgrades.filter((u) => disruptive.has(u[0]) && rankOf(a, u[0]) > 0);
}
function canReroll(a) {
  return a.reroll > 0;
}
function validDraft(a, cards) {
  return (
    cards.length === 3 &&
    new Set(cards).size === 3 &&
    cards.includes(exileCard) === exileOptions(a).length > 0 &&
    cards.every((u) => u === exileCard || (u && rankOf(a, u[0]) < u[2] && (!u[6] || u[6](a))))
  );
}
const partners = new Map();
for (const u of upgrades)
  if (u.needs?.length >= 2)
    for (const name of u.needs)
      partners.set(name, [...(partners.get(name) || []), ...u.needs.filter((n) => n !== name)]);
function rollUpgrade(pool, a) {
  const weight = (u) => {
    const n = rankOf(a, u[0]);
    if (u.evolution) return n ? 3 / Math.sqrt(n) : 14;
    if (u.tier === 4) return 4;
    const link = partners.get(u[0])?.some((name) => rankOf(a, name));
    return tiers[u.tier].weight * (link ? 2 : 1) * (n && n < 5 ? 2 : 1);
  };
  let roll = Math.random() * pool.reduce((n, u) => n + weight(u), 0);
  return pool.find((u) => (roll -= weight(u)) <= 0) || pool.at(-1);
}
function bodyScale(a) {
  return (a.giant || 0) * 0.13 + (a.id ? 1.46 : 1.24) + Math.min(0.62, Math.max(0, a.level - 1) * 0.056);
}
// A fixed-size appearance code keeps cosmetic data out of the combat stats.
const outfits = [
  ["Бродяга", "00010000001", "39818a", "a64f38", "ffda81"],
  ["Самурай", "51122111121", "a53e39", "47333b", "ffbd56"],
  ["Некромант", "63243222231", "58406c", "342d47", "d1a1ff"],
  ["Пустынный охотник", "72010101311", "b07a4a", "3a6968", "ffcf62"],
  ["Рыцарь", "10102012201", "708895", "973f3c", "ffe2a4"],
  ["Ворон", "81233122321", "404052", "282835", "90dbe0"],
  ["Лесной дух", "94253103231", "527456", "794f36", "beef88"],
  ["Призрак", "a3333022221", "71acac", "436583", "d0ffff"],
  ["Кот", "b4060103101", "c97748", "f4bf79", "fef3ce"],
  ["Демон", "c1173211111", "853843", "452b3e", "ff8440"],
];
const outfitCode = ([, parts, ...colors]) => parts + colors.join("");
const validLook = (code) =>
  typeof code === "string" && /^[0-9a-c][0-4][0-3][0-7][0-3][0-2]{2}[0-3]{3}[01][0-9a-f]{18}$/.test(code)
    ? code
    : outfitCode(outfits[0]);
const effectColor = (a, index, base) =>
  [base, "#ff9b48", "#7ce1eb", "#" + a.look?.slice(23)][a.look?.[index]] || base;
const handles =
  "sanya котик MaxPro ninja 404 булочка R1ko xXDarkXx EZ kirill Мишка alex топ1 кто_я Kira Toxic NoName player Чипсик pro100Den Fox дед zxc 777 Limon ツ барсик Shadow M4X Бэтмен лол Vova SK1LL Mocha lucky naomi Артём лёха 0_o стрелок 1hp neo xd боб Ross qwerty おに spoony Neko дым тостер void укус Пельмень Casper KILLER 2fast ежик fire Rat King [GG]Max 🐾 Alexey CatBoy".split(
    " ",
  );
function botName(list) {
  const used = new Set(list.map((a) => a.name.toLowerCase()));
  const base = pick(handles.filter((n) => !used.has(n.toLowerCase())));
  const candidate = pick([
    base,
    base,
    base,
    base.toLowerCase(),
    base + Math.floor(rand(1, 100)),
    "_" + base + "_",
  ]);
  return used.has(candidate.toLowerCase()) ? base : candidate;
}
const inheritance = (a) => Math.max(0, Math.floor((a.lifeXP * 7) / 10) - a.stolen);
function runStats() {
  return { damage: 0, taken: 0, peak: 0, shots: 0, hits: 0, seconds: 0, prize: 0, victim: "" };
}
const colors = [
  "#fc263d",
  "#3287fa",
  "#9749ee",
  "#ff9425",
  "#16afa7",
  "#ef498e",
  "#5773ca",
  "#078b6b",
  "#7c57df",
  "#e87531",
  "#4984ff",
  "#b74eaf",
  "#4bb5c8",
  "#636678",
];
const CAPACITY = 14;
const nests = [
  { x: 325, y: 800 },
  { x: 1915, y: 800 },
  { x: 1120, y: 253 },
];
const bridges = [320, 800, 1280];
const riverX = (y, side) =>
  side ? W - riverX(y, 0) : 653 + 28 * Math.sin(y * 0.011) + 26 * Math.cos(y * 0.005);
const bridgeAt = (y) => bridges.some((center) => Math.abs(center - y) <= 68);
const lava = (x, y) => !bridgeAt(y) && Math.abs(Math.min(x, W - x) - riverX(y, 0)) < 72;
const neutral = { x: 0, y: 0, id: -1, name: "Лава", skills: {}, hp: 0, kills: 0 };
const idleInput = () => ({ x: 0, y: 0, aim: 0, fire: false, dash: false });
const blocks = [];
// Mirrored groups leave an open crossing at the centre.
for (const flipX of [false, true])
  for (const flipY of [false, true]) {
    for (const [x, y, w, h, crate] of [
      [130, 212, 182, 58],
      [352, 374, 62, 132],
      [411, 374, 60, 60, 1],
      [880, 396, 63, 131],
      [935, 470, 86, 57],
      [474, 594, 66, 66, 1],
      [140, 595, 66, 66, 1],
      [72, 760, 86, 40],
      [784, 672, 58, 58, 1],
    ]) {
      blocks.push({ x: flipX ? W - x - w : x, y: flipY ? H - y - h : y, w, h, crate });
    }
  }
blocks.push(
  { x: 1088, y: 1404, w: 64, h: 64, crate: 1 },
  { x: 1056, y: 1102, w: 128, h: 56 },
  { x: 1210, y: 1310, w: 60, h: 60, crate: 1 },
);
function overlap(x, y, r, b) {
  return x + r > b.x && x - r < b.x + b.w && y + r > b.y && y - r < b.y + b.h;
}
function walkable(x, y) {
  if (x < 19 || y < 19 || x > W - 19 || y > H - 19 || lava(x, y)) return false;
  for (const b of blocks) if (overlap(x, y, 18, b)) return false;
  return true;
}

// Keep moving through the crossing instead of alternating between strafing and
// returning to the bridge centre on consecutive simulation steps.
function steerBot(a, dt, destination) {
  const side = a.x > W / 2;
  const offset = a.x - riverX(a.y, side);
  const bridge = bridges.reduce((best, y) => (Math.abs(y - a.y) < Math.abs(best - a.y) ? y : best));
  let vx = a.vx,
    vy = a.vy;
  const speed = Math.hypot(vx, vy);
  const inLava = lava(a.x, a.y);
  if (inLava || a.evade > 0 || Math.abs(offset) > 148) a.crossing = null;
  if (inLava) {
    // Knockback can put a bot just beyond a bridge. Take the shorter way out.
    a.slide = null;
    const nearDeck = Math.abs(bridge - a.y) - 68 < 72 - Math.abs(offset);
    vx = nearDeck ? 0 : Math.sign(offset) || 1;
    vy = nearDeck ? Math.sign(bridge - a.y) : 0;
  } else {
    if (!a.crossing && a.evade <= 0 && Math.abs(offset) < 120) {
      const bank = Math.sign(offset) || 1;
      const across = destination && bank * (destination.x - riverX(destination.y, side)) < -72;
      const unsafe = lava(a.x + vx * 48, a.y + vy * 48);
      if (across) {
        const cost = (y) => Math.abs(a.y - y) + Math.abs(destination.y - y);
        const y = bridges.reduce((best, y) => (cost(y) < cost(best) ? y : best), bridge);
        a.crossing = { x: riverX(y, side) - bank * 118, y, bank };
      } else if (unsafe && Math.abs(a.y - bridge) <= 68) {
        const sign = Math.abs(vx) > 0.25 ? Math.sign(vx) : bank;
        a.crossing = { x: riverX(bridge, side) + sign * 118, y: bridge };
      }
    }
    if (a.crossing) {
      const route = a.crossing;
      if (Math.abs(route.y - a.y) < 40) route.bank = 0;
      if (route.bank) {
        // Keep following the curved bank even when the next few steps look clear.
        vy = clamp(route.y - a.y, -55, 55);
        vx = riverX(a.y + vy, side) + route.bank * 98 - a.x;
      } else {
        vx = route.x - a.x;
        vy = route.y - a.y;
        if (Math.hypot(vx, vy) < 15) a.crossing = null;
      }
    }
    const length = Math.hypot(vx, vy) || 1;
    vx /= length;
    vy /= length;
    // A wall or a river edge can block the preferred heading. Slide along it,
    // favouring the side we already move towards at corners.
    const remaining = destination && !a.crossing ? dist(a, destination) : Infinity;
    const look = clamp(remaining - 12, 6, 38);
    const free = (x, y) =>
      walkable(a.x + look * x, a.y + look * y) && walkable(a.x + look * x * 0.5, a.y + look * y * 0.5);
    const slide = a.slide;
    a.slide = null;
    if (
      slide &&
      (slide.time -= dt) > 0 &&
      a.evade <= 0 &&
      remaining > 30 &&
      walkable(a.x + 14 * slide.x, a.y + 14 * slide.y)
    ) {
      vx = slide.x;
      vy = slide.y;
      a.slide = slide;
    } else if (!free(vx, vy)) {
      const dir = Math.atan2(vy, vx);
      const turn = Math.sign(vx * (a.driveY || 0) - vy * (a.driveX || 0)) || a.turn;
      for (let i = 1; i <= 12; i++) {
        const test = dir + (turn * (i % 2 ? 1 : -1) * Math.ceil(i / 2) * Math.PI) / 6;
        const x = Math.cos(test),
          y = Math.sin(test);
        if (free(x, y)) {
          vx = x;
          vy = y;
          if (a.evade <= 0) a.slide = { x, y, time: 0.16 };
          break;
        }
      }
    }
    const pace = Math.min(speed, remaining / 22);
    vx *= pace;
    vy *= pace;
  }
  // Smooth only voluntary movement. Hits, dashes and separation still use their actual velocities.
  const inertia = inLava || a.evade > 0 ? 0 : Math.exp(-dt * 16);
  a.vx = a.driveX = vx + ((a.driveX ?? vx) - vx) * inertia;
  a.vy = a.driveY = vy + ((a.driveY ?? vy) - vy) * inertia;
}
function clearShot(a, b) {
  const dx = b.x - a.x || 0.001,
    dy = b.y - a.y || 0.001;
  const x0 = Math.min(a.x, b.x),
    x1 = Math.max(a.x, b.x),
    y0 = Math.min(a.y, b.y),
    y1 = Math.max(a.y, b.y);
  for (const wall of blocks) {
    if (wall.x > x1 || wall.y > y1 || wall.x + wall.w < x0 || wall.y + wall.h < y0) continue;
    const l = (wall.x - a.x) / dx,
      r = (wall.x + wall.w - a.x) / dx;
    const t = (wall.y - a.y) / dy,
      d = (wall.y + wall.h - a.y) / dy;
    if (Math.max(0, Math.min(l, r), Math.min(t, d)) <= Math.min(1, Math.max(l, r), Math.max(t, d)))
      return false;
  }
  return true;
}
const classNames = ["", "Ветеран", "Элита", "Чемпион", "Легенда"];
const classReward = [1, 1.5, 2, 3, 5];
const bounty = (kills) => (kills >= 35 ? 1.5 : kills >= 20 ? 1 : kills >= 10 ? 0.5 : kills >= 5 ? 0.25 : 0);
const multiBonus = (n) => clamp((n - 1) * 0.25, 0, 1);
const levelReward = (gap) => clamp(1 + gap * (gap < 0 ? 0.05 : 0.1), 0.5, 3);
const hoardLimit = 28;
const nextLevelXP = (level) => {
  const n = level - 1;
  return Math.round(
    16 + Math.min(n * 3, 7) + 6 * Math.sqrt(n) + Math.min(16, n) + Math.min(78, Math.max(0, n - 4) * 1.8),
  );
};
const treasureSites = [
  { x: 1120, y: 552 },
  { x: 1120, y: 986 },
  { x: 463, y: 800 },
  { x: W - 463, y: 800 },
  { x: 814, y: 320 },
  { x: W - 814, y: 1280 },
  { x: 1120, y: 400 },
];
const lootFloor = (p) => !lava(p.x, p.y) && !blocks.some((b) => overlap(p.x, p.y, 12, b));
class Match {
  constructor(name, sound) {
    this.sound = sound;
    this.time = 0;
    this.list = [];
    this.drops = [];
    this.nextTreasure = 48;
    this.nextRush = 150;
    this.rushEnd = 0;
    this.nextPulse = 0;
    this.shots = [];
    this.fx = [];
    this.network = false;
    this.hazards = [];
    this.zones = [];
    this.threat = 1;
    this.nextWave = 0;
    this.hero = this.spawn(0, name);
    this.choices = [];
    this.pending = 0;
    this.combo = this.bestCombo = this.comboTime = this.shake = 0;
    this.pulse = 0;
    this.over = false;
    for (let i = 1; i < CAPACITY; i++) this.spawn(i, botName(this.list));
    nests.forEach((nest, i) => {
      const d = this.spawn(CAPACITY + i, ["Уголь", "Магма", "Рокот"][i]);
      Object.assign(d, nest, {
        dragon: true,
        hoard: 0,
        color: ["#de4932", "#914cce", "#227eaa"][i],
        hp: 1200,
        max: 1200,
        immune: 0,
        delay: 1,
        damage: 24,
        velocity: 0.85,
        stance: 0,
      });
    });
    while (this.drops.length < 125) {
      const p = this.place();
      if (dist(p, this.hero) > 170 && !this.drops.some((d) => dist(d, p) < 42))
        this.drop(p, this.drops.length < 10 ? "heart" : "gem");
    }
    for (let i = 0; i < 7; i++) {
      const a = (i * TAU) / 7;
      this.drop({ x: W / 2 + Math.cos(a) * 110, y: H / 2 + Math.sin(a) * 110 }, "gem");
    }
  }
  place(safe = 0) {
    for (let i = 0; ; i++) {
      const p = { x: rand(44, W - 44), y: rand(44, H - 44) };
      if (
        lava(p.x, p.y) ||
        nests.some((d) => dist(d, p) < (safe ? 215 : 85)) ||
        blocks.some((b) => overlap(p.x, p.y, 31, b))
      )
        continue;
      if (safe && i < 100 && this.list.some((a) => a.hp > 0 && dist(a, p) < (a.id ? safe : 340))) continue;
      return p;
    }
  }
  spawn(id, name) {
    const a = {
      id,
      slot: this.list.length,

      choices: [],
      pending: 0,
      version: 0,
      combo: 0,
      comboTime: 0,
      bestCombo: 0,
      pulse: 0,
      shake: 0,

      input: idleInput(),
      huntTimer: 3 / huntRate,
      deaths: 0,
      dragons: 0,
      evade: 0,
      evadeWait: 0,
      healBudget: 18,
      wardTime: 0,
      name,
      look: outfitCode(id ? pick(outfits) : outfits[0]),
      color: colors[id],
      ...(id ? this.place(220) : { x: W / 2, y: H / 2 }),
      max: id ? 170 : 155,
      hp: id ? 170 : 155,
      kills: 0,
      lifeKills: 0,
      lifeXP: 0,
      reserve: 0,
      absorbCarry: 0,
      stolen: 0,
      xpCarry: 0,
      run: runStats(),
      haul: 0,
      haulUntil: 0,
      streak: 0,
      sprintUntil: 0,
      grade: 0,
      recentKills: [],
      damageLog: [],
      revenge: null,
      level: 1,
      xp: 0,
      next: id ? 9 : 16,
      skills: {},
      count: 1,
      velocity: id && id % 3 === 2 ? 1.16 : 1,
      shotsFired: 0,
      echoWait: 0,
      gravityWait: 0,
      // Bots alternate between close pursuit, flanking and long shots.
      stance: id % 3,
      damage: id ? (id % 3 === 2 ? 23 : 19) : 30,
      rate: id ? (id % 3 === 2 ? 1.06 : 1.34) : 2.8,
      speed: id ? (id % 3 === 0 ? rand(157, 178) : rand(128, 154)) : 220,
      returning: false,
      vortex: 0,
      heat: 9,
      satellitePower: 1,
      orbit: 0,
      chargedAt: 1,
      reroll: 1,

      blood: 0,
      chain: 0,
      blast: 0,
      seek: 0,
      pierce: 0,
      split: 0,
      nova: 0,
      pets: 0,
      storm: 0,
      guard: 0,
      shield: 0,
      shieldTimer: 0,
      petTimer: 0,
      size: 1,
      crit: 0.12,
      critPower: 1.8,
      shoveX: 0,
      shoveY: 0,

      recoil: 0,
      trail: 0,
      bounce: 0,
      drain: 0,
      aim: 0,
      vx: 0,
      vy: 0,
      walk: 0,
      delay: id ? 1 : 0,
      immune: id ? 1 : 2,
      dash: 0,
      dashWait: 0,
      recharge: 3,
      flash: 0,
      rest: 0,
      brain: 0,
      slow: 0,
      burn: 0,
      venom: 0,
      turn: pick([-1, 1]),
    };
    this.list.push(a);
    return a;
  }
  replaceSlot(slot, human, name) {
    const old = this.list[slot];
    this.clearCarrier(slot);
    const a = this.spawn(human ? 0 : slot || 1, name || botName(this.list));
    this.list.pop();
    let p = this.place(205);
    // Bring a new opponent within sight when a safe open approach exists.
    if (human && this.network) {
      const other = this.list.find((b) => !b.id && b.hp > 0);
      if (other)
        for (let i = 0; i < 32; i++) {
          const d = rand(345, 430),
            dir = rand(0, TAU);
          const q = { x: other.x + d * Math.cos(dir), y: other.y + d * Math.sin(dir) };
          if (q.x < 44 || q.x > W - 44 || q.y < 44 || q.y > H - 44 || lava(q.x, q.y) || !clearShot(other, q))
            continue;
          if (
            blocks.some((b) => overlap(q.x, q.y, 31, b)) ||
            this.list.some((b) => b !== old && b.hp > 0 && dist(b, q) < (b.id ? 205 : 340))
          )
            continue;
          p = q;
          break;
        }
    }
    Object.assign(a, p, { slot, color: colors[slot], immune: 2.3 });
    this.list[slot] = a;
    this.shots = this.shots.filter((s) => s.owner !== old);
    this.zones = this.zones.filter((z) => z.source !== old);
    for (const b of this.list) {
      if (b.infest?.source === old) b.infest = null;
      if (b.burner === old) {
        b.burner = null;
        b.burn = 0;
      }
      if (b.poisoner === old) {
        b.poisoner = null;
        b.venom = 0;
      }
      if (b.revenge === slot) b.revenge = null;
      b.damageLog = b.damageLog.filter((hit) => hit.slot !== slot);
      if (b.enemy === old) b.enemy = null;
      if (b.attacker === old) b.attacker = null;
    }
    return a;
  }
  cue(a, key, n = 0) {
    if (!a.id) this.sound(key, n, a.slot);
  }
  get choices() {
    return this.hero.choices;
  }
  set choices(value) {
    this.hero.choices = value;
  }
  get pending() {
    return this.hero.pending;
  }
  set pending(value) {
    this.hero.pending = value;
  }
  get combo() {
    return this.hero.combo;
  }
  set combo(value) {
    this.hero.combo = value;
  }
  get bestCombo() {
    return this.hero.bestCombo;
  }
  set bestCombo(value) {
    this.hero.bestCombo = value;
  }
  get comboTime() {
    return this.hero.comboTime;
  }
  set comboTime(value) {
    this.hero.comboTime = value;
  }
  get shake() {
    return this.hero.shake;
  }
  set shake(value) {
    this.hero.shake = value;
  }
  get pulse() {
    return this.hero.pulse;
  }
  set pulse(value) {
    this.hero.pulse = value;
  }
  drop(p, type, value = 1, motion = {}) {
    if (lava(p.x, p.y)) return;
    if (this.drops.length >= 210) {
      // Prefer replacing ordinary ambient crystals. Never evict treasure for filler.
      const i = this.drops.findIndex((d) => d.type === "gem" && !(d.value > 1) && !d.flight && !d.legacy);
      if (i >= 0) this.drops.splice(i, 1);
      else if (value === 1 && !motion.flight) return;
    }
    this.drops.push({ x: p.x, y: p.y, type, value, phase: rand(0, TAU), ...motion });
  }
  scatter(p, amount, site = false, legacy = false, trace = null) {
    // Find a nearby bank for lava deaths or a free edge after a dash.
    let origin = p;
    for (let r = 16; !lootFloor(origin) && r <= 192; r += 16) {
      for (let i = 0; i < 12; i++) {
        const point = {
          x: clamp(p.x + Math.cos((i * TAU) / 12) * r, 16, W - 16),
          y: clamp(p.y + Math.sin((i * TAU) / 12) * r, 16, H - 16),
        };
        if (lootFloor(point)) {
          origin = point;
          break;
        }
      }
    }
    const values = [];
    // Group exceptionally large drops into stacks of cores.
    if (amount >= 3600) {
      const stack = Math.floor(amount / 3600) * 300;
      for (let i = 0; i < 12; i++) values.push(stack);
      amount -= stack * 12;
    }
    for (const v of [300, 150, 75, 35, 15, 7, 3, 1])
      while (amount >= v) {
        values.push(v);
        amount -= v;
      }
    const start = rand(0, TAU);
    values.forEach((value, i) => {
      const dir = start + (TAU * i) / values.length + rand(-0.16, 0.16);
      const speed = rand(235, 440);
      this.drop(origin, "gem", value, {
        dx: Math.cos(dir) * speed,
        dy: Math.sin(dir) * speed,
        flight: 0.72,
        site,
        legacy,
        trace,
      });
    });
  }
  animateLoot(dt) {
    for (const d of this.drops) {
      if (!d.flight) continue;
      const step = Math.min(d.flight, dt);
      const decay = Math.exp(-4.6 * step);
      for (const key of ["x", "y"]) {
        const velocity = "d" + key;
        const old = d[key];
        d[key] += (d[velocity] * (1 - decay)) / 4.6;
        if (d[key] < 14 || d[key] > (key === "x" ? W : H) - 14 || !lootFloor(d)) {
          d[key] = old;
          d[velocity] *= -0.58;
        }
        d[velocity] *= decay;
      }
      d.flight -= step;
      if (!d.flight) d.dx = d.dy = 0;
    }
  }
  treasure(dt) {
    if (this.time >= this.nextRush) {
      this.rushEnd = this.time + 20;
      this.nextPulse = this.time;
      this.nextRush = this.time + rand(210, 280);
    }
    if (this.time < this.rushEnd && this.time >= this.nextPulse) {
      this.nextPulse = this.time + 4;
      const center = { x: W / 2, y: H / 2 };
      this.scatter(center, this.threat >= 20 ? 15 : 7, true);
      this.ring(center, 115, "#ffca44");
    }
    if (this.time >= this.nextTreasure) {
      const site = pick(treasureSites.filter((p) => p.x !== this.lastSite?.x || p.y !== this.lastSite?.y));
      this.lastSite = site;
      this.nextTreasure = this.time + rand(58, 78);
      // A single contested cache, not a new passive XP source for every player.
      this.scatter(site, this.threat >= 20 ? 28 : 13, true);
      this.ring(site, 100, "#ffca44");
    }
    for (const a of this.list) if (a.dragon && a.hp > 0) a.hoard = Math.min(hoardLimit, a.hoard + dt * 0.2);
    this.animateLoot(dt);
  }
  burst(p, color, n = 8) {
    for (let i = 0; i < n; i++) {
      const a = rand(0, TAU),
        v = rand(30, 165);
      this.fx.push({
        x: p.x,
        y: p.y,
        dx: Math.cos(a) * v,
        dy: Math.sin(a) * v,
        life: rand(0.16, 0.42),
        burstCount: i === 0 ? n : 0,
        color,
      });
    }
  }
  label(p, text, color, viewer) {
    this.fx.push({ x: p.x, y: p.y - 42, dx: 0, dy: -54, life: 0.8, text, color, viewer });
  }
  heal(a, n) {
    if (a.hp <= 0) return;
    if (a.bloodShield && a.hp + n > a.max)
      a.blood = Math.min(a.max * 0.25 * mastery(a, "bloodShield"), (a.blood || 0) + a.hp + n - a.max);
    a.hp = Math.min(a.max, a.hp + n);
  }
  catchUp(a) {
    if (!this.network || a.id) return 0;
    let count = 0,
      total = 0;
    for (const b of this.list)
      if (b !== a && !b.dragon && b.hp > 0) {
        count++;
        total += b.level;
      }
    return clamp((total / (count || 1) - a.level - 4) / 32, 0, 0.5);
  }
  clearCarrier(slot) {
    for (const a of this.list) {
      const mark = a.grave;
      if (!mark) continue;
      delete mark.totals[slot];
      if (mark.carrier === slot) {
        mark.expiry = 0;
        mark.largest = 0;
        mark.carrier = null;
      }
    }
  }
  collect(a, d) {
    let gain = d.value || 1;
    if (d.legacy) {
      // Credit the whole amount once, including XP still waiting to level up.
      a.lifeXP += gain;
      a.reserve += gain;
      const mark = this.list[d.trace?.slot]?.grave;
      if (mark && mark.id === d.trace.id && mark.until > this.time) {
        const collected = (mark.totals[a.slot] || 0) + gain;
        mark.totals[a.slot] = collected;
        if (
          a.slot !== d.trace.slot &&
          collected >= Math.max(3, mark.amount * 0.25) &&
          collected >= mark.largest
        ) {
          Object.assign(mark, { largest: collected, carrier: a.slot, expiry: this.time + 16 });
        }
      }
    } else gain = this.earn(a, gain);
    const chain = a.haulUntil > this.time;
    a.haul = gain + (chain ? a.haul : 0);
    a.streak = 1 + (chain ? a.streak : 0);
    a.haulUntil = this.time + 1.1;
    if (a.miner && a.streak >= 3) a.sprintUntil = this.time + 2;
  }
  absorb(a, dt) {
    if (!a.reserve) return;
    const available = a.absorbCarry + dt * Math.min(8, a.next / 15);
    const paid = Math.min(a.reserve, Math.floor(available));
    a.reserve -= paid;
    a.xp += paid;
    a.absorbCarry = a.reserve ? available - paid : 0;
  }
  earn(a, n, bonus = this.catchUp(a)) {
    if (a.hp <= 0 || a.dragon || a === neutral) return 0;
    // Carry fractional catch-up between pickups, even for one-point crystals.
    const extra = (a.xpCarry || 0) + n * (bonus + (a.greed ? 0.25 : 0));
    const gain = n + Math.floor(extra);
    a.xpCarry = extra - Math.floor(extra);
    a.xp += gain;
    a.lifeXP += gain;
    return gain;
  }
  recordDamage(target, by, amount) {
    if (by === neutral || by.dragon || by.hp <= 0) return;
    const log = target.damageLog;
    while (log.length && log[0].at < this.time - 6) log.shift();
    const last = log.at(-1);
    // Coalesce consecutive ticks from fire and poison.
    if (last && last.slot === by.slot && this.time - last.at < 0.1) last.amount += amount;
    else log.push({ slot: by.slot, amount, at: this.time });
  }
  assists(target, by, pool) {
    const totals = new Map();
    let total = 0;
    for (const h of target.damageLog) {
      const a = this.list[h.slot];
      if (h.at < this.time - 6 || !a || a.hp <= 0) continue;
      total += h.amount;
      if (a !== by) totals.set(a, (totals.get(a) || 0) + h.amount);
    }
    // Cumulative rounding preserves the pool even when many archers contribute.
    let paid = 0,
      damage = 0;
    for (const [a, amount] of totals) {
      damage += amount;
      const share = Math.round((pool * damage) / total) - paid;
      if (share > 0) {
        const gain = this.earn(a, share, 0);
        if (!a.id) this.label(a, "Помощь +" + gain + " XP", "#97f3ef", a.slot);
        paid += share;
      }
    }
    return paid;
  }
  reward(target, by) {
    const active = by !== neutral && !by.dragon && by.hp > 0;
    if (active) {
      by.lifeKills++;
      if (!target.dragon) {
        by.recentKills = by.recentKills.filter((t) => t >= this.time - 4);
        by.recentKills.push(this.time);
        by.multi = by.recentKills.length;
        by.multiAt = this.time;
        if (by.multi >= 2) this.cue(by, "multi", by.multi);
      }
    }
    if (this.network && !target.id) target.revenge = active && !by.id ? by.slot : null;
    if (by.dragon && by.hp > 0 && !target.id) by.hoard = Math.min(hoardLimit, by.hoard + 7);
    let payout = 0,
      loot = 0;
    const revenge = active && this.network && !by.id && !target.id && by.revenge === target.slot;
    if (target.dragon) {
      payout = Math.max(42, by.next + 18);
      loot = 14 + Math.floor(target.hoard);
      target.hoard = 0;
    } else {
      const gap = active ? target.level - by.level : 0;
      const base = 3 + Math.min(4, (target.level - 1) * 0.065) + (!target.id ? 2 : 0);
      const multiplier = levelReward(gap) * classReward[target.grade] * (1 + bounty(target.lifeKills));
      const chain = active ? multiBonus(by.multi) : 0;
      payout = active
        ? Math.min(
            Math.floor(by.next * 0.4),
            Math.max(1, Math.round(base * multiplier * (1 + chain) * (1 + this.catchUp(by)))),
          )
        : 0;
      loot = inheritance(target);
      if (active && by.hunter && bounty(target.lifeKills)) {
        this.heal(by, by.max * 0.18);
        by.dashWait = 0;
      }
      if (revenge) {
        by.revenge = null;
        payout *= 2;
        this.heal(by, by.max * 0.2);
      }
    }
    if (active) {
      const gain = this.earn(by, payout, 0);
      if (!by.id)
        this.label(
          { x: target.x, y: target.y - 30 },
          (revenge ? "Месть  " : "") + "+" + gain + " XP",
          "#ffe66d",
          by.slot,
        );
    }
    if (active && by.run.prize < payout + loot)
      Object.assign(by.run, { prize: payout + loot, victim: target.name });
    if (target.dragon) {
      loot -= this.assists(target, by, Math.round(loot * 0.75));
      this.scatter(target, loot);
    } else {
      this.assists(target, by, Math.round(payout * 0.5));
      const trace = !target.id && loot ? { slot: target.slot, id: this.time } : null;
      target.grave = trace
        ? { ...trace, x: target.x, y: target.y, until: this.time + 45, amount: loot, totals: {}, largest: 0 }
        : null;
      target.lastRun = { ...target.run, kills: target.lifeKills, earned: target.lifeXP, lost: loot };
      this.scatter(target, loot, false, true, trace);
      if (loot >= 35) this.ring(target, 110, "#ffcd57");
    }
    this.clearCarrier(target.slot);
    if (Math.random() < 0.22 && lootFloor(target)) this.drop(target, "heart");
    target.damageLog = [];
    for (const a of this.list) a.damageLog = a.damageLog.filter((h) => h.slot !== target.slot);
  }
  offer(a = this.hero) {
    if (this.over) return;
    while (a.xp >= a.next) {
      a.xp -= a.next;
      a.level++;
      a.next = nextLevelXP(a.level);
      a.pending++;
      a.max += Math.round(8 * healthFactor(a));
      this.heal(a, 34);
      this.cue(a, "level");
    }
    if (!a.pending || a.choices.length) return;
    const level = a.level - a.pending + 1;
    if (level > a.chargedAt) {
      if (level % 5 === 0) a.reroll = 1;

      a.chargedAt = level;
    }
    this.draft(a);
  }
  draft(a, skip = []) {
    const level = a.level - a.pending + 1;
    const cards = exileOptions(a).length ? [exileCard] : [];
    const firstUpgrade = cards.length;
    const available = upgrades.filter(
      (u) => rankOf(a, u[0]) < u[2] && (!u[6] || u[6](a)) && (u.tier !== 4 || level >= 20),
    );
    while (cards.length < 3) {
      const min = level % 10 === 0 ? 3 : cards.length === firstUpgrade && level % 5 === 0 ? 2 : 0;
      let pool = available.filter((u) => u.tier >= min);
      if (!pool.length) pool = available;
      if (
        cards.length === firstUpgrade &&
        level % 10 === 0 &&
        pool.some((u) => u.evolution && !rankOf(a, u[0]) && !skip.includes(u))
      )
        pool = pool.filter((u) => u.evolution && !rankOf(a, u[0]));
      if (cards.length === 2 && cards.every((u) => u.tier === 4)) pool = pool.filter((u) => u.tier !== 4);
      const fresh = pool.filter((u) => !skip.includes(u));
      if (fresh.length) pool = fresh;
      const card = rollUpgrade(pool, a);
      cards.push(card);
      available.splice(available.indexOf(card), 1);
    }
    a.choices = cards;
    a.version++;
  }
  revise(a, i) {
    if (!a.choices.length || a.hp <= 0) return;
    if (i === -1 && canReroll(a)) {
      a.reroll = 0;
      this.draft(a, a.choices);
    }
  }
  removeSkill(a, card) {
    const name = card[0];
    const old = healthFactor(a);
    delete a.skills[name];
    a[card.key || exileKeys[name]] = 0;
    if (old !== healthFactor(a)) resizeHealth(a, healthFactor(a) / old);

    if (name === "Орбита") this.shots = this.shots.filter((s) => s.owner !== a || !s.spin);
    if (name === "Чёрная дыра") {
      this.zones = this.zones.filter((z) => z.source !== a || z.type !== "void");
      for (const s of this.shots) if (s.owner === a) s.hole = false;
    }
  }
  choose(i, a = this.hero, removalId) {
    const u = a.choices[i];
    if (!u || a.hp <= 0 || !a.pending) return;
    if (u === exileCard) {
      if (!Number.isInteger(removalId) || !exileOptions(a).includes(upgrades[removalId])) return;
      this.removeSkill(a, upgrades[removalId]);
    } else {
      if (rankOf(a, u[0]) >= u[2] || (u[6] && !u[6](a))) return;
      a.skills[u[0]] = rankOf(a, u[0]) + 1;
      u[5](a);
    }
    syncEvolutions(a);
    a.version++;
    a.pending--;
    a.choices = [];
    if (!a.id) this.burst(a, "#efbd59", 16);
    this.offer(a);
  }
  ring(p, r, color, impact) {
    this.fx.push({ x: p.x, y: p.y - 5, dx: 0, dy: 0, life: 0.27, r, color, impact });
  }
  impact(target, by, n, dir, critical, secondary) {
    const big = critical || target.hp <= 0;
    const power = secondary ? 110 : big ? 360 : 222;
    target.shoveX = Math.cos(dir) * power;
    target.shoveY = Math.sin(dir) * power;
    by.combo++;
    by.comboTime = 1.65;
    by.bestCombo = Math.max(by.bestCombo, by.combo);
    by.shake = Math.max(by.shake, big ? 5 : secondary ? 1.4 : 2.7);
    by.pulse = 0.115;
    const color = critical ? "#ffcd26" : secondary ? "#83ffff" : effectColor(by, 8, "#fff7c0");
    this.ring(target, big ? 56 : 36, color, { dir, big });
    this.cue(by, critical ? "crit" : "hit", by.combo);
    this.sparks(target, dir, big, color);
    const sign = by.combo % 2 ? 1 : -1;
    this.fx.push({
      x: target.x + sign * 25,
      y: target.y - 25,
      dx: sign * rand(20, 62),
      dy: -164,
      life: 0.64,
      viewer: by.slot,
      text: (critical ? "✦ " : "") + Math.ceil(n),
      color: critical ? "#ffdf36" : secondary ? "#80ffff" : "white",
      size: critical ? 36 : secondary ? 21 : 28,
    });
  }
  sparks(target, dir, big, color) {
    for (let i = 0; i < (big ? 13 : 7); i++) {
      const angle = dir + rand(-1.6, 1.6),
        speed = rand(110, 410);
      this.fx.push({
        x: target.x,
        y: target.y - 10,
        dx: Math.cos(angle) * speed,
        dy: Math.sin(angle) * speed,
        life: rand(0.09, 0.21),
        spark: true,
        color: i % 2 ? color : "#ff8a17",
      });
    }
  }
  get comboBonus() {
    return Math.min(30, this.combo * 3);
  }
  hit(target, by, n, direct = false, dir = angle(by, target), secondary = false) {
    if (target.immune > 0 || target.dash > 0 || target.hp <= 0 || this.over) return;
    if (direct && by.id && !target.id) {
      // A single volley should not instantly remove a player at point blank.
      if (target.grace > 0) return;
      target.grace = 0.34;
    }
    if (!Number.isFinite(n) || n <= 0) return;
    const critical = direct && !by.dragon && Math.random() < by.crit * (by.id ? 0.55 : 1);
    if (direct) {
      if (by.firstStrike && !(by.strikeAt > this.time)) {
        n *= 1 + 0.18 * mastery(by, "firstStrike");
        by.strikeAt = this.time + 1;
      }
      if (target.resilience && !(target.resistAt > this.time)) {
        n *= 0.6;
        target.resistAt = this.time + 6 / mastery(target, "resilience");
      }
      if (by.glass) n *= 2.5;
      if (by.machine) n *= 0.5;
      if (by.mark) {
        by.stacks = by.markSlot === target.slot && by.markUntil >= this.time ? Math.min(6, by.stacks + 1) : 0;
        by.markSlot = target.slot;
        by.markUntil = this.time + 2;
        n *= 1 + 0.08 * by.stacks;
      }
    }
    if (target.dragon && by.id) return;
    if (target.dragon && by.bane) n *= 1.6;
    if (direct && by.range && dist(by, target) > 350) n *= 1.45;
    if (direct && by.duelist && dist(by, target) < 165) n *= 1.33;
    if (direct && by.frenzy && by.hp < by.max * 0.4) n *= 1.45;
    if (direct && target.armor) n *= 1 - target.armor;
    if (target.wardTime > 0) n *= 0.45;
    if (!target.id && by.id && !by.dragon && target.level + 3 < this.threat) {
      // Late entrants face the same enemies, with less burst from high-tier bots.
      n *= Math.max(0.45, (target.level + 6) / (this.threat + 4));
    }
    if (by.dragon && target.scales) n *= 0.5;
    if (target.dragon && target.hp < target.max * 0.4) n *= 0.82;
    if (target.elite && secondary) n *= 0.68;
    if (direct && !by.id) n *= 1 + Math.min(0.3, by.combo * 0.03);
    if (critical) {
      n *= by.critPower;
      if (by.shatter && target.slow > 0) n *= 1.6;
      if (!target.dragon && by.execute && target.hp - n <= target.max * 0.2) n = Math.max(n, target.hp);
    }
    if (by.id && !by.dragon && !target.id && direct) n = Math.min(n, target.max * 0.24);
    if (target.blood > 0) {
      const absorb = Math.min(n, target.blood);
      target.blood -= absorb;
      n -= absorb;
      if (n <= 0) return;
    }
    const dealt = Math.min(n, target.hp);
    target.run.taken += dealt;
    if (by.run && by.hp > 0) {
      by.run.damage += dealt;
      by.run.peak = Math.max(by.run.peak, dealt);
      if (
        direct &&
        !secondary &&
        by.pocket &&
        !target.dragon &&
        target.hp > n &&
        !(by.pocketAt > this.time) &&
        Math.random() < 0.12
      ) {
        const take = Math.min(7, inheritance(target));
        if (take) {
          by.pocketAt = this.time + 3;
          target.stolen += take;
          this.scatter(target, take, false, true);
        }
      }
    }
    target.trail = Math.max(target.trail, target.hp);
    this.recordDamage(target, by, dealt);
    target.hp -= n;
    target.rest = 4;
    if (target.dragon) target.attacker = by;
    if (direct) {
      target.flash = 0.12;
      if (target.hp > 0 && target.retaliate && !(target.retaliateAt > this.time)) {
        target.retaliateAt = this.time + 4;
        this.volley(target, target, 6, 0.58 * mastery(target, "retaliate"));
      }
      if (by.ramp) {
        by.haste = Math.min(0.45, (by.hasteUntil > this.time ? by.haste : 0) + 0.075);
        by.hasteUntil = this.time + 1.6;
      }
      if (by.parasite && !secondary && !target.infest)
        target.infest = { source: by, remaining: 3, at: this.time + 0.5, damage: n * 0.18 };
      if (by.fire) {
        target.burn = 2;
        target.burner = by;
      }
      if (by.poison) {
        target.venom = 4;
        target.poisoner = by;
      }
      if (by.frost) target.slow = 1.5;
      if (by.drain && by.hp > 0) {
        const amount = Math.min(by.healBudget, dealt * by.drain);
        this.heal(by, amount);
        by.healBudget -= amount;
      }
      this.burst(target, effectColor(by, 8, by.frost ? "#a8feff" : "#fff7c0"), 7);
      if (!by.id) this.impact(target, by, n, dir, critical, secondary);
      if (!target.id) {
        this.cue(target, "hurt");
        this.label(target, "−" + Math.round(n), "#ff8b79", target.slot);
      }
    }
    if (target.hp > 0) {
      if (target.lastStand && target.hp < target.max * 0.25 && target.wardTime <= -12) target.wardTime = 2;
      return;
    }
    target.hp = 0;
    target.landing = null;
    target.dash = 0;
    target.infest = null;
    target.doubleAt = null;
    target.shadowPos = null;
    target.respawn = target.dragon ? 34 : target.id ? 2.45 : 4;
    target.deaths++;
    target.finisher = by.name;
    target.input = idleInput();
    by.kills++;
    this.reward(target, by);
    if (by.hp > 0) this.heal(by, target.dragon ? 60 : by.id ? 18 : 6);
    if (by.hp > 0 && !by.dragon) {
      if (by.refresh) by.dashWait = 0;
      if (by.storm) this.volley(by, target, 8 + 4 * by.storm, 0.6);
      if (by.harvest) this.heal(by, by.max * 0.06 * by.harvest);
      if (by.doubleHeal && !target.dragon) {
        if (by.doubleAt != null && this.time - by.doubleAt <= 2) {
          this.heal(by, by.max * 0.25);
          this.label(by, "+25% HP", "#96e2ad");
          by.doubleAt = null;
        } else by.doubleAt = this.time;
      }
      if (by.execution) {
        const next = this.nearest(target, 650, null, by);
        if (next)
          for (const offset of [-0.14, 0, 0.14])
            this.launch(by, target, angle(target, next) + offset, 0.75, true);
      }
    }
    this.burst(target, target.dragon ? target.color : effectColor(target, 9, target.color), 24);
    if (!target.dragon && Number(target.look?.[9]))
      this.ring(target, 64, effectColor(target, 9, target.color));
    if (target.dragon) {
      by.dragons++;

      this.ring(target, 148, "#ff8627");
    }
    if (!by.id) {
      by.shake = 6;

      this.ring(target, 76, "#ffd437");

      if (target.dragon || !(by.multi >= 2)) this.cue(by, "kill");
      this.label(by, "+1  •  " + target.name, "#ffe354", by.slot);
    }
    if (!target.id) {
      this.cue(target, "loss");
      if (!this.network) {
        this.over = true;
        this.finisher = by.name;
      }
    }
  }
  launch(owner, origin, dir, power = 1, secondary = false, orbitalNova = false) {
    if (!secondary && !owner.dragon) owner.run.shots++;
    const speed = (owner.id ? 430 : 715) * owner.velocity;
    const orbit = owner.orbit && (!secondary || orbitalNova);
    const spin = orbit
      ? {
          dir,
          angle: 0,
          laps: Number(owner.orbit),
          rotation: owner.counter && owner.shotsFired % 2 === 0 ? -1 : 1,
          radius: 36,
          lap: 0,
          rate: 4.85 * owner.velocity,
        }
      : null;
    // Rokot can retaliate as far as the opposite edge. Terrain still blocks each shot.
    const lifetime = owner.dragon && owner.id === CAPACITY + 2 ? Math.hypot(W, H) / speed : 1.55;
    this.shots.push({
      owner,
      x: origin.x,
      y: origin.y,
      dx: Math.cos(dir) * speed,
      dy: Math.sin(dir) * speed,
      spin,
      speed,
      ttl: spin ? Infinity : secondary ? 0.73 : lifetime,
      bounces: secondary ? 0 : owner.bounce,
      pierce: secondary ? 0 : owner.pierce,
      power,
      secondary,
      seen: new Set(),
    });
  }
  shoot(a) {
    a.delay =
      1 /
      (a.rate *
        (a.machine ? 3 : 1) *
        (a.singularity ? 0.7 : 1) *
        (a.hasteUntil > this.time ? 1 + a.haste : 1));
    a.shotsFired++;
    const power = a.pulseShot && a.shotsFired % 4 === 0 ? 2 : 1;
    const extra = a.quiver ? clamp(Math.floor(this.time - (a.lastShot ?? 0)), 0, 3) : 0;
    a.lastShot = this.time;
    const start = this.shots.length;
    this.salvo(a, power, extra);
    if (a.hole && a.shotsFired % 5 === 0) this.shots[start].hole = true;
    if (a.echo) {
      a.echoWait = Math.min(0.16, a.delay * 0.5);
      a.echoPower = power * 0.7;
    }
  }
  salvo(a, power, extra = 0) {
    a.recoil = 0.115;
    this.cue(a, "arrow");
    const count = a.count + extra,
      spread = a.orbit ? Math.min(0.7, TAU / (count + 1)) : 0.14;
    const fire = (dir) => {
      this.launch(a, a, dir, power);
      if (a.mirror)
        for (let i = 0; i < a.pets; i++) {
          const pet = this.satellite(i, a);
          if (clearShot(a, pet))
            this.launch(a, pet, dir, power * 0.42 * a.satellitePower * mastery(a, "mirror"), true);
        }
    };
    for (let i = 0; i < count; i++) fire(a.aim + (i - (count - 1) / 2) * spread);
    if (a.rear) fire(a.aim + Math.PI);
    if (a.sides) for (const d of [-1, 1]) fire(a.aim + (d * Math.PI) / 2);
  }
  volley(a, p, count, power, nova = false) {
    for (let i = 0; i < count; i++) this.launch(a, p, (TAU * i) / count, power, true, nova && a.saturn);
  }
  nearest(p, limit, skip, owner = this.hero) {
    let best = null;
    for (const a of this.list) {
      if (a === owner || (owner.id && a.dragon) || a.hp <= 0 || a.immune > 0 || skip?.has(a)) continue;
      const r = dist(p, a);
      if (r < limit && owner.id && this.focusFull(owner, a)) continue;
      if (r < limit && clearShot(p, a)) {
        limit = r;
        best = a;
      }
    }
    return best;
  }
  satellite(i, a = this.hero) {
    const dir = -this.time * 1.65 + (i * TAU) / a.pets;
    return { x: a.x + Math.cos(dir) * 73, y: a.y + Math.sin(dir) * 73, dir };
  }
  companions(dt, a = this.hero) {
    if (a.hp <= 0) return;
    if (a.shield < a.guard && (a.shieldTimer -= dt) <= 0) {
      a.shield++;
      a.shieldTimer = 6;
    }
    if (a.echoWait > 0 && (a.echoWait -= dt) <= 0) this.salvo(a, a.echoPower);
    if (a.gravity && (a.gravityWait -= dt) <= 0 && this.shots.some((s) => s.owner === a && s.spin)) {
      a.gravityWait = 0.14;
      for (const b of this.list) {
        if (b === a || b.dragon || b.hp <= 0 || dist(a, b) > 285 || !clearShot(a, b)) continue;
        const force = clamp((dist(a, b) - 145) * 6, -300, 540);
        b.shoveX += Math.cos(angle(b, a)) * force;
        b.shoveY += Math.sin(angle(b, a)) * force;
      }
    }
    if (a.shadowPos) {
      const p = a.shadowPos;
      if (this.time >= p.until) a.shadowPos = null;
      else if (this.time >= p.at) {
        p.at = this.time + 0.48;
        const enemy = this.nearest(p, 510, null, a);
        if (enemy) this.launch(a, p, angle(p, enemy), 0.6, true);
      }
    }
    if (a.orbit && (a.solar || a.tesla) && !(a.arcAt > this.time)) {
      a.arcAt = this.time + 0.18;
      const orbit = this.shots.filter((s) => s.spin && s.owner === a && !s.hidden && s.ttl > 0);
      if (a.solar) for (const s of orbit.slice(-12)) this.zone(a, s, "fire", 32, 0.6);
      if (a.tesla && orbit.length > 1) {
        const p = orbit[0],
          q = orbit.reduce((u, v) => (dist(p, u) > dist(p, v) ? u : v));
        if (clearShot(p, q)) {
          this.fx.push({
            x: p.x,
            y: p.y,
            to: { x: q.x, y: q.y },
            dx: 0,
            dy: 0,
            life: 0.17,
            color: "#80ddea",
          });
          const dx = q.x - p.x,
            dy = q.y - p.y;
          for (const b of this.list) {
            if (b === a || b.hp <= 0) continue;
            const t = clamp(((b.x - p.x) * dx + (b.y - p.y) * dy) / (dx * dx + dy * dy || 1), 0, 1);
            if (Math.hypot(b.x - p.x - t * dx, b.y - p.y - t * dy) < 30)
              this.hit(b, a, a.damage * 0.14 * mastery(a, "tesla"), true, angle(p, b), true);
          }
        }
      }
    }
    if (a.pets && !a.mirror && (a.petTimer -= dt) <= 0) {
      a.petTimer = 0.85;
      for (let i = 0; i < a.pets; i++) {
        const p = this.satellite(i, a),
          enemy = this.nearest(p, 465, null, a);
        if (enemy && clearShot(a, p)) {
          this.launch(a, p, angle(p, enemy), 0.68 * a.satellitePower, true);
          this.shots.at(-1).assist = true;
        }
      }
    }
  }
  zone(source, p, type, r, life) {
    this.zones.push({ x: p.x, y: p.y, source, r, type, until: this.time + life, at: this.time });
  }
  fields() {
    this.zones = this.zones.filter((z) => z.until > this.time);
    for (const z of this.zones) {
      if (z.at > this.time) continue;
      z.at = this.time + 0.12;
      for (const b of this.list) {
        if (
          b === z.source ||
          b.hp <= 0 ||
          b.dragon ||
          dist(b, z) > z.r ||
          !clearShot(z, b) ||
          b.dash > 0 ||
          b.immune > 0
        )
          continue;
        if (z.type === "fire") {
          b.burn = Math.max(b.burn, 0.7 * mastery(z.source, "solar"));
          b.burner = z.source;
        } else {
          b.shoveX = clamp((z.x - b.x) * 5, -490, 490);
          b.shoveY = clamp((z.y - b.y) * 5, -490, 490);
        }
      }
    }
  }
  proc(s, target) {
    const a = s.owner;
    if (a.dragon || (s.secondary && !s.assist)) return;
    if (s.hole) {
      this.zone(a, target, "void", 155, 1.35);
      s.hole = false;
    }
    const dir = Math.atan2(s.dy, s.dx);
    for (let i = 0; i < a.split * 2; i++) {
      this.launch(a, target, dir + (i % 2 ? 1 : -1) * (0.5 + Math.floor(i / 2) * 0.42), 0.43, true);
      this.shots.at(-1).seen.add(target);
    }
    if (a.crystal && target.slow > 0 && !(target.shardsAt > this.time)) {
      target.shardsAt = this.time + 0.45;
      for (let i = 0; i < 6; i++) {
        this.launch(a, target, (TAU * i) / 6, 0.45 * mastery(a, "crystal"), true);
        this.shots.at(-1).seen.add(target);
      }
    }
    if (a.iceRing) {
      this.ring(target, 124, "#67eaff");
      for (const b of this.list)
        if (b !== a && b.hp > 0 && dist(b, target) < 124 && clearShot(b, target)) b.slow = 1.6;
    }
    if (a.vortex) {
      this.ring(target, 124, "#ae83ff");
      for (const b of this.list) {
        if (
          b === a ||
          b.dragon ||
          b === target ||
          b.hp <= 0 ||
          dist(b, target) > 230 ||
          !clearShot(b, target)
        )
          continue;
        if (a.plague) {
          b.venom = 4 * mastery(a, "plague");
          b.poisoner = a;
        }
        const force = Math.min(dist(b, target) * 10, 460 + a.vortex * 205);
        b.shoveX = Math.cos(angle(b, target)) * force;
        b.shoveY = Math.sin(angle(b, target)) * force;
      }
    }
    if (a.blast || (a.ignite && target.venom > 0 && target.burn > 0)) {
      const detonate = a.ignite && target.venom > 0 && target.burn > 0;
      const r = 100 + a.blast * 26 + (detonate ? 54 : 0);
      if (detonate) this.hit(target, a, a.damage * 0.42, true, dir, true);
      if (a.bust)
        for (let k = 0; k < 6; k++) {
          this.launch(a, target, (k * TAU) / 6, 0.39, true);
          this.shots.at(-1).seen.add(target);
        }
      this.ring(target, r, "#ff8822");
      for (const b of this.list) {
        if (b !== a && b !== target && b.hp > 0 && dist(b, target) < r && clearShot(target, b))
          this.hit(
            b,
            a,
            a.damage * s.power * (0.42 + 0.12 * a.blast + (detonate ? 0.33 : 0)),
            true,
            angle(target, b),
            true,
          );
      }
    }
    let from = target;
    const chained = new Set([target]);
    for (let j = 0; j < a.chain; j++) {
      const to = this.nearest(from, 290, chained, a);
      if (!to) break;
      this.fx.push({
        x: from.x,
        y: from.y,
        dx: 0,
        dy: 0,
        to: { x: to.x, y: to.y },
        life: 0.2,
        color: "#70faff",
      });
      this.hit(to, a, a.damage * s.power * 0.72, true, angle(from, to), true);
      if (a.loop && j === 0) this.hit(target, a, a.damage * 0.55, true, dir, true);
      chained.add(to);
      from = to;
    }
  }
  turnBack(s) {
    s.back = true;
    s.ttl = 1.35;
    s.bounces = 0;
    s.seen.clear();
  }
  spinArrow(s, dt) {
    const p = s.spin,
      a = s.owner;
    const step = p.rate * dt;
    p.angle += step;
    if (a.hp <= 0 || p.angle >= TAU * p.laps - 1e-8) {
      const enemy = a.eclipse && a.hp > 0 && !s.hidden && this.nearest(s, 620, null, a);
      if (enemy) {
        s.spin = null;
        s.ttl = 1;
        s.seen.clear();
        s.dx = s.speed * Math.cos(angle(s, enemy));
        s.dy = s.speed * Math.sin(angle(s, enemy));
        s.power *= mastery(a, "eclipse");
        return false;
      }
      s.ttl = 0;
      return false;
    }
    const lap = Math.floor(p.angle / TAU);
    if (lap !== p.lap) {
      p.lap = lap;
      s.seen.clear();
      s.pierce = a.pierce;
      if (a.returning) p.rotation *= -1;
    }
    p.dir += step * p.rotation;
    let radius = a.returning && lap ? 174 - 105 * (p.angle / TAU - lap) : 166;
    if (a.seek) {
      const lock = this.nearest(s, 100 + a.seek * 35, s.seen, a);
      if (lock) radius = clamp(dist(a, lock), 75, 210 + a.seek * 14);
    }
    if (a.spiral) radius += Math.min(190, ((32 * p.angle) / TAU) * mastery(a, "spiral"));
    p.radius += clamp(radius - p.radius, -dt * 550, dt * 550);
    const x = a.x + p.radius * Math.cos(p.dir),
      y = a.y + p.radius * Math.sin(p.dir);
    s.dx = (x - s.x) / dt;
    s.dy = (y - s.y) / dt;
    s.x = x;
    s.y = y;
    s.hidden = x < 0 || x > W || y < 0 || y > H || !clearShot(a, s);
    if (s.hidden && s.bounces > 0 && !p.blocked) {
      p.rotation *= -1;
      s.bounces--;
      p.radius *= 0.85;
    }
    p.blocked = s.hidden;
    return !s.hidden;
  }
  arrows(dt) {
    // Process only this step's original shots. Fragments start moving next step.
    const count = this.shots.length;
    // Index interceptable arrows once per tick. Large orbits must not scan one another.
    const cells = new Map(),
      cell = (x, y) => Math.floor(x / 128) + Math.floor(y / 128) * 32;
    const index = (key, s) => {
      let group = cells.get(key);
      if (!group) cells.set(key, (group = new Set()));
      group.add(s);
    };
    const intercept = this.list.some((a) => a.intercept || a.singularity);
    if (intercept)
      for (const shot of this.shots) {
        if (!shot.spin && !shot.owner.dragon) index(cell(shot.x, shot.y), shot);
      }
    const guards = this.list.filter((a) => !a.dragon && a.shield && a.hp > 0);
    for (let i = 0; i < count; i++) {
      const s = this.shots[i];
      if (s.ttl <= 0) continue;
      s.ttl -= dt;
      const owner = s.owner;
      if (s.hole && (s.ttl < 0.98 || s.spin?.angle > Math.PI)) {
        this.zone(owner, s, "void", 155, 1.35);
        s.hole = false;
      }
      if (
        !s.hidden &&
        ((s.spin && owner.intercept && !(owner.blockAt > this.time)) ||
          (owner.singularity && !s.secondary && !(owner.absorbAt > this.time)))
      ) {
        const absorb = owner.singularity && !s.secondary && !(owner.absorbAt > this.time);
        const here = cell(s.x, s.y);
        nearby: for (let j = -1; j <= 1; j++)
          for (let k = -1; k <= 1; k++) {
            const group = cells.get(here + j * 32 + k);
            if (!group) continue;
            for (const other of group) {
              if (
                other.owner === owner ||
                other.ttl <= 0 ||
                other.spin ||
                other.owner.dragon ||
                dist(other, s) > (absorb ? 85 : 32) ||
                !clearShot(s, other)
              )
                continue;
              if (absorb && dist(other, s) > 32) {
                other.dx += (s.x - other.x) * dt * 160;
                other.dy += (s.y - other.y) * dt * 160;
                continue;
              }
              other.ttl = 0;
              if (absorb) {
                s.power = Math.min(s.power + 0.6, 5);
                owner.absorbAt = this.time + 0.24;
              } else owner.blockAt = this.time + 0.6 / mastery(owner, "intercept");
              this.burst(s, "#86cfcd", 4);
              break nearby;
            }
          }
      }
      if (s.spin) {
        if (!this.spinArrow(s, dt)) {
          if (intercept && !s.spin && s.ttl > 0) index(cell(s.x, s.y), s);
          continue;
        }
      } else {
        if (s.owner.returning && !s.secondary && !s.back && s.ttl < 0.86) this.turnBack(s);
        if (s.back) {
          if (dist(s, s.owner) < 23) {
            s.ttl = 0;
            continue;
          }
          const dir = angle(s, s.owner);
          s.dx = Math.cos(dir) * 765;
          s.dy = Math.sin(dir) * 765;
        } else if (s.owner.seek && (!s.secondary || s.assist)) {
          const b = this.nearest(s, 280, s.seen, s.owner);
          if (b) {
            const dir = Math.atan2(s.dy, s.dx),
              offset = angle(s, b) - dir;
            const turn = dt * s.owner.seek * (s.owner.id ? 1.05 : 2.35);
            const heading = dir + clamp(Math.atan2(Math.sin(offset), Math.cos(offset)), -turn, turn);
            s.dx = Math.cos(heading) * s.speed;
            s.dy = Math.sin(heading) * s.speed;
          }
        }
        const x = s.x + s.dx * dt,
          y = s.y + s.dy * dt;
        const b = blocks.find((b) => overlap(x, y, 3, b));
        if (x < 0 || x > W || y < 0 || y > H || b) {
          if (s.owner.returning && !s.secondary && !s.back && s.bounces === 0) {
            this.turnBack(s);
            continue;
          }
          if (s.bounces-- <= 0) {
            if (s.hole) this.zone(s.owner, s, "void", 155, 1.35);
            s.ttl = 0;
            this.burst(s, b ? "#bb9664" : "#f8e6ab", b ? 5 : 3);
            continue;
          }
          if (b ? s.x <= b.x - 3 || s.x >= b.x + b.w + 3 : x < 0 || x > W) s.dx *= -1;
          else s.dy *= -1;
          const lock = owner.bank && this.nearest(s, 560, s.seen, owner);
          if (lock) {
            s.dx = Math.cos(angle(s, lock)) * s.speed;
            s.dy = Math.sin(angle(s, lock)) * s.speed;
            s.power *= mastery(owner, "bank");
          }
          continue;
        }
        if (intercept && !s.owner.dragon && cell(x, y) !== cell(s.x, s.y)) {
          cells.get(cell(s.x, s.y))?.delete(s);
          index(cell(x, y), s);
        }
        s.x = x;
        s.y = y;
      }
      if (s.owner.magma && !s.heated && lava(s.x, s.y)) {
        s.heated = true;
        s.power *= 1.6;
      }
      const defender =
        !s.spin &&
        !s.reflected &&
        guards.find(
          (d) => d !== s.owner && !d.dragon && d.hp > 0 && d.shield && dist(s, d) < 70 && clearShot(s, d),
        );
      if (defender) {
        s.reflected = true;
        defender.shield--;
        defender.shieldTimer = 6;
        s.owner = defender;
        s.back = false;
        s.assist = false;
        s.dx *= -1.52;
        s.dy *= -1.52;
        s.ttl = 1;
        s.secondary = true;
        this.ring(defender, 72, "#8effff");
        if (defender.shockGuard) this.volley(defender, defender, 10, 0.65);
        this.cue(defender, "gem");
      }
      for (const a of this.list) {
        if (a === s.owner || (a.dragon && s.owner.id) || a.hp <= 0 || a.dash > 0 || s.seen.has(a)) continue;
        if (Math.abs(s.x - a.x) > 90 || Math.abs(s.y - a.y) > 100) continue;
        const radius = a.dragon
          ? 60
          : s.owner.dragon
            ? 31
            : s.owner.id
              ? 24
              : TARGET_RADIUS + 5 + (bodyScale(a) - 1.46) * 22 + (s.owner.size - 1) * 7;
        if (
          Math.hypot(s.x - a.x, s.y - a.y + (s.owner.id ? 0 : 10)) >
            radius + ((s.owner.giant || 0) + (a.giant || 0)) * 3 ||
          !clearShot(s, a)
        )
          continue;
        s.seen.add(a);
        if (a.immune <= 0 && !(s.owner.id && !a.id && a.grace > 0)) {
          const o = s.owner;
          let boost = s.spin
            ? o.satellitePower * (0.72 + 0.1 * o.pierce) * (1 + 0.25 * s.spin.lap * mastery(o, "centrifuge"))
            : 1;
          if (s.spin && s.secondary && o.saturn) boost *= mastery(o, "saturn");
          if (s.spin && s.spin.rotation < 0 && o.counter) boost *= mastery(o, "counter");
          if ((s.back || (o.returning && s.spin?.lap % 2)) && o.saw) boost *= 2 * mastery(o, "saw");
          if (o.cascade && s.pierce > 0 && !s.secondary) {
            for (const sign of [-1, 1]) {
              this.launch(o, a, Math.atan2(s.dy, s.dx) + sign * 0.32, s.power * 0.45, true);
              this.shots.at(-1).seen.add(a);
            }
          }
          this.hit(a, s.owner, s.owner.damage * s.power * boost, true, Math.atan2(s.dy, s.dx), s.secondary);
          if (!s.secondary && !s.landed && !o.dragon && o.hp > 0) {
            s.landed = true;
            o.run.hits++;
          }
          this.proc(s, a);
        }
        if (s.spin) continue;
        if (s.pierce-- <= 0) {
          if (s.owner.returning && !s.back && !s.secondary) {
            this.turnBack(s);
            s.seen.add(a);
          } else s.ttl = 0;
          break;
        }
      }
    }
    this.shots = this.shots.filter((s) => s.ttl > 0);
  }
  warning(source, p, r, damage, time) {
    this.hazards.push({
      x: clamp(p.x, 0, W),
      y: clamp(p.y, 0, H),
      r,
      damage,
      source,
      t: time,
      duration: time,
    });
  }
  updateHazards(dt) {
    for (const z of this.hazards) {
      if (z.source.hp <= 0) {
        z.t = 0;
        continue;
      }
      z.t -= dt;
      if (z.t > 0) continue;
      this.burst(z, "#ff9b24", 15);
      this.ring(z, z.r, "#ff6519");
      for (const a of this.list)
        if (!a.dragon && a.hp > 0 && dist(a, z) < z.r) this.hit(a, z.source, z.damage, true, angle(z, a));
    }
    this.hazards = this.hazards.filter((z) => z.t > 0);
  }
  dragonMind(d) {
    if (d.delay > 0) return;
    const target = this.list
      .filter(
        (a) => !a.id && a.hp > 0 && a.immune <= 0 && (dist(a, d) < 390 || (a === d.attacker && d.rest > 0)),
      )
      .sort((a, b) => dist(a, d) - dist(b, d) - 8 * (a.level - b.level))[0];
    if (!target) {
      d.delay = 0.2;
      return;
    }
    const power = target.level + Math.floor(target.kills / 9);
    const stage = Math.min(5, Math.floor(power / 5));
    const rage = d.hp < d.max * 0.4;
    d.damage = 18 + power * 1.03;
    d.velocity = 0.82 + 0.066 * stage;
    d.delay = Math.max(1.15, 2.35 - 0.13 * stage - (rage ? 0.29 : 0));
    d.aim = angle(d, { x: target.x + target.vx * 0.29, y: target.y + target.vy * 0.29 });
    d.recoil = 0.2;
    const count = 1 + Math.floor(stage / 3) + (rage ? 1 : 0);
    for (let i = -count; i <= count; i++) this.launch(d, d, d.aim + i * 0.19, 1);
    d.shotsFired++;
    if (d.id === CAPACITY + 1 && d.shotsFired % 3 === 0) {
      for (let j = 0; j < 10; j++) this.launch(d, d, d.aim + (j * TAU) / 10, 0.76);
    }
    // Keep the local warning separate from global hunts.
    if (
      (stage || rage) &&
      d.shotsFired % 3 === 0 &&
      dist(d, target) < 350 &&
      clearShot(d, target) &&
      !this.hazards.some((z) => dist(z, target) < 220)
    ) {
      this.warning(d, target, 64, Math.min(target.max * 0.14, d.damage), 1.65);
    }
  }
  director(dt) {
    // Escalation follows the strongest live contender. A death never heals a surviving NPC.
    this.threat = Math.max(
      1,
      ...this.list
        .filter((a) => !a.id && a.hp > 0)
        .map((a) => a.level + Math.min(5, Math.floor(a.kills / 12))),
    );
    if ((this.balanceTime = (this.balanceTime || 0) - dt) <= 0) {
      this.balanceTime = 0.8;
      for (let a of this.list)
        if (a.id && a.hp > 0) {
          // After the last high-level player leaves, retire over-levelled builds.
          if (!a.dragon && a.level > this.threat + 4) {
            const { x, y, kills, deaths, slot, name, lifeKills, lifeXP, stolen, reserve, look, run } = a;
            const fraction = a.hp / a.max;
            a = this.replaceSlot(slot, false, name);
            Object.assign(a, {
              x,
              y,
              kills,
              deaths,
              lifeKills,
              lifeXP,
              stolen,
              reserve,
              look,
              run,
              hp: a.max * fraction,
              immune: 0,
            });
          }
          this.scaleOpponent(a);
        }
    }
    for (const p of this.list) {
      if (p.id || p.hp <= 0 || p.level < 15) continue;
      // Saves made while global hunts were disabled have no timer.
      p.huntTimer ??= 3 / huntRate;
      if ((p.huntTimer -= dt) > 0) continue;
      const d = this.list.filter((a) => a.dragon && a.hp > 0).sort((a, b) => dist(a, p) - dist(b, p))[0];
      if (!d) continue;
      p.huntTimer = Math.max(4, 10 - (p.level - 15) * 0.25) / huntRate;
      const n = p.level >= 24 ? 5 : 3;
      for (let i = 0; i < n; i++) {
        const t = (TAU * (i - 1)) / (n - 1) + this.time;
        this.warning(
          d,
          { x: p.x + (i ? 135 * Math.cos(t) : 0), y: p.y + (i ? 135 * Math.sin(t) : 0) },
          88,
          35 + p.level * 1.55,
          1.22 + i * 0.14,
        );
      }
    }
  }
  train(a, level) {
    // Each bot works toward the required ranks for its preferred evolution.
    const start = (a.id - 1) % botPlans.length;
    const plans = botPlans.slice(start).concat(botPlans.slice(0, start));
    let plan = plans[0];
    const score = (u) => {
      if (u === exileCard) return -100;
      if (u === plan) return 100;
      if (rankOf(a, u[0]) < plan.requirements[u[0]]) return 90;
      if (u.evolution) return 75;
      if (u.tier === 4) return 63;
      if (["Жаростойкость", "Охота на драконов", "Чешуя"].includes(u[0])) return -5;
      if (u === upgrades[10] && !a.orbit && !plan.needs.includes("Орбита")) return -2;
      if (a.orbit && u === upgrades[10]) return 60;
      return u.tier * 4 + Math.random() * 7;
    };
    while (a.level < level) {
      plan = plans.find((p) => !a[p.key]) || plans[0];
      a.xp = a.next;
      this.offer(a);
      if (a.reroll && !a.choices.some((u) => score(u) >= 75)) this.revise(a, -1);
      // Focus a limited number of normal level-ups on a real recipe. No free ranks.
      const builds = evolutionCards.filter((u) => a[u.key]).length;
      const focus = a.grade >= 2 || a.level >= 16 || (a.grade === 1 && a.level % 2 === 0);
      if (focus && builds < Math.max(a.grade, Math.floor(a.level / 9)) && builds < 3) {
        const next = plan[6](a)
          ? plan
          : upgrades.find((u) => rankOf(a, u[0]) < plan.requirements[u[0]] && (!u[6] || u[6](a)));
        if (next && !a.choices.includes(next)) a.choices[0] = next;
      }
      const scores = a.choices.map(score);
      this.choose(scores.indexOf(Math.max(...scores)), a);
    }
  }
  scaleOpponent(a, reset = false) {
    const t = this.threat - 1;
    const specialist = t >= 6 && (a.id % 4 === 0 || (t >= 14 && a.id % 3 === 0));
    const elite = !a.dragon && (specialist || (a.lifeKills >= 3 && t >= 4) || a.grade >= 2);
    a.elite = elite;
    if (!a.dragon) {
      const veteran = (t >= 4 && a.id % 5 === 0) || a.lifeKills >= 2;
      a.grade = Math.max(a.grade, elite ? 2 : veteran ? 1 : 0);
      const natural = a.xp >= a.next && a.level < this.threat + 2 ? 1 : 0;
      const level = Math.max(a.level + natural, Math.floor(1 + t * (elite ? 1 : 0.82)));
      const fraction = a.hp / a.max;
      this.train(a, level);
      const builds = evolutionCards.filter((u) => a[u.key]).length;
      if (a.level >= 18 && builds >= 2 && (a.lifeKills >= 4 || a.id === 12)) a.grade = Math.max(3, a.grade);
      if (
        a.level >= 28 &&
        builds >= 3 &&
        a.lifeKills >= 5 &&
        !this.list.some((b) => b !== a && b.hp > 0 && b.grade === 4)
      )
        a.grade = 4;
      a.hp = fraction * a.max;
    }
    const skill = (i) => rankOf(a, upgrades[i][0]);
    const hp = a.dragon
      ? 1200 + 105 * t + 3 * t * t
      : Math.round(
          (170 + 14 * t + Math.min(t, 45) * 0.38 * t + 18 * skill(6)) * (elite ? 1.18 : 1) * healthFactor(a),
        );
    if (reset || hp !== a.max) {
      a.hp = reset ? hp : (a.hp * hp) / a.max;
      a.max = hp;
    }
    if (a.dragon) return;
    a.damage = (a.stance === 2 ? 21 : 17) + 0.76 * t + skill(4) * 3 + skill(21) * 2;
    a.speed = ((a.stance === 0 ? 178 : 154) + Math.min(85, t * 3)) * 1.12 ** skill(9);
    a.rate = ((a.stance === 2 ? 1.22 : 1.55) + Math.min(0.48, t * 0.022)) * 1.13 ** skill(3);
    a.velocity = (a.stance === 2 ? 1.18 : 1.02) + Math.min(0.25, t * 0.01) + 0.09 * skill(29);
    a.count = Math.max(1 + skill(0), elite ? 2 : 1);
    a.bounce = Math.max(skill(2), elite ? 1 : 0);
    a.pierce = Math.max(skill(14), elite ? 1 : 0);
  }
  focusFull(a, b) {
    if (b.id) return false;
    let n = 0;
    for (const v of this.list)
      if (v !== a && v.id && !v.dragon && v.hp > 0 && v.enemy === b && ++n >= 2) return true;
    return false;
  }
  bot(a, dt) {
    if ((a.brain -= dt) <= 0) {
      a.brain = rand(0.09, 0.18);
      const previous = a.enemy;
      let best = a.elite ? 580 : 515;
      a.enemy = null;
      for (const b of this.list) {
        if (b === a || b.hp <= 0 || b.dragon) continue;
        if (this.focusFull(a, b)) continue;
        // Champions finish wounded targets and flank from outside their firing line.
        const vulnerable = a.grade >= 3 && b.hp < b.max * 0.4;
        const d = dist(a, b) * (b === previous ? 0.84 : 1) * (vulnerable ? 0.78 : 1);
        if (d < best && clearShot(a, b)) {
          a.enemy = b;
          best = d;
        }
      }
      if (a.enemy !== previous) {
        a.leadX = a.leadY = 0;
        a.aimError = rand(-0.065, 0.065);
      }
      a.prize = null;
      let priority = 0;
      for (const d of this.drops) {
        if (!(d.value >= 3)) continue;
        const distance = dist(a, d);
        const score = (d.value + (d.site ? 7 : 0)) / (distance + 80);
        if (score > priority && distance < (d.site ? 1000 : d.legacy ? 720 : 510) && clearShot(a, d)) {
          a.prize = d;
          priority = score;
        }
      }
      // Keep contesting the central cache in between waves, even when a crystal is taken immediately.
      if (!a.prize && this.rushEnd > this.time && (a.id % 3 !== 0 || !a.enemy)) {
        const center = { x: W / 2, y: H / 2 };
        if (dist(a, center) > 95 && clearShot(a, center)) a.prize = center;
      }
      if (!a.enemy) {
        if (!a.goal || dist(a, a.goal) < 20 || a.until < this.time || a.blocked) {
          a.goal =
            pick(
              this.drops.filter(
                (d) => dist(a, d) < 420 && (d.type === "gem" || a.hp < a.max || a.alchemy) && clearShot(a, d),
              ),
            ) || this.place();
          a.until = this.time + 2.25;
        }
      }
      if (!(a.turnWait > 0) && (a.blocked || Math.random() < 0.14)) {
        a.turn *= -1;
        a.turnWait = 0.75;
      }
    }
    if (a.turnWait > 0) a.turnWait -= dt;
    const b = a.enemy;
    let destination = null;
    if (b && b.hp > 0) {
      const d = dist(a, b);
      const hold = a.orbit ? 145 : b.orbit && this.threat >= 4 ? 355 : [155, 265, 350][a.stance];
      // Approach and retreat continuously around the preferred firing distance.
      const dir = angle(a, b) + a.turn * Math.acos(clamp((d - hold) / 95, -0.77, 0.84));
      a.vx = Math.cos(dir);
      a.vy = Math.sin(dir);
      // Smooth target velocity before predicting. A dash should not swing the bow across the arena.
      const lead = Math.min(0.58, d * 0.0018);
      const blend = 1 - Math.exp(-dt * 9);
      const factor = Math.min(1, 240 / (Math.hypot(b.vx, b.vy) || 1));
      a.leadX = (a.leadX || 0) * (1 - blend) + b.vx * factor * blend;
      a.leadY = (a.leadY || 0) * (1 - blend) + b.vy * factor * blend;
      const desired = angle(a, { x: b.x + a.leadX * lead, y: b.y + a.leadY * lead }) + (a.aimError || 0);
      const error = turnBow(a, desired, dt);
      const crowded = a.delay <= 0 && this.shots.reduce((n, s) => n + (s.owner === a && s.ttl > 0), 0) >= 14;
      if (crowded) a.delay = 0.18;
      if (error < 0.105 && a.delay <= 0 && b.immune <= 0.3 && a.immune <= 0.25 && clearShot(a, b)) {
        this.shoot(a);
        a.aimError = rand(-0.065, 0.065);
        a.delay = Math.max(0.22, a.delay * rand(0.97, 1.22));
        if (a.count >= 3 || a.echo) a.delay *= 1.24;
      }
    } else {
      destination = a.goal || this.hero;
      const heading = angle(a, destination);
      if (!a.goal || dist(a, a.goal) > 18) turnBow(a, heading, dt);
      a.vx = Math.cos(heading);
      a.vy = Math.sin(heading);
    }
    if (a.prize && (!b || dist(a, b) > (a.collecting ? 90 : 120) || dist(a, a.prize) < 100)) {
      destination = a.prize;
      const dir = angle(a, a.prize);
      a.vx = Math.cos(dir);
      a.vy = Math.sin(dir);
    } else if (a.grade >= 3 && b && dist(a, b) < 380 && Math.cos(angle(b, a) - b.aim) > 0.9) {
      const flank = angle(a, b) + a.turn * 1.65;
      a.vx = Math.cos(flank);
      a.vy = Math.sin(flank);
    }
    a.collecting = !!a.prize && destination === a.prize;
    if (a.evadeWait <= 0 && a.enemy) {
      const incoming = this.shots.find(
        (s) =>
          !s.owner.id &&
          Math.abs(s.x - a.x) < 145 &&
          Math.abs(s.y - a.y) < 145 &&
          (a.x - s.x) * s.dx + (a.y - s.y) * s.dy > 0 &&
          Math.abs((a.x - s.x) * s.dy - (a.y - s.y) * s.dx) < s.speed * 42,
      );
      if (incoming) {
        a.evadeWait = Math.max(0.92, 2.45 - 0.07 * this.threat);
        a.evade = 0.24;
        a.sidestepping = Math.atan2(incoming.dy, incoming.dx) + (a.turn * Math.PI) / 2;
      }
    }
    if (a.evade > 0) {
      a.vx = Math.cos(a.sidestepping) * 1.6;
      a.vy = Math.sin(a.sidestepping) * 1.6;
    }
    steerBot(a, dt, a.evade > 0 ? null : destination);
  }
  dash(a, dir, predict = false) {
    a.dir = dir;
    a.dash = 0.15;
    a.dashWait = a.recharge;
    if (!predict) {
      a.rammed = [];
      if (a.purge) {
        const radius = 120 * mastery(a, "purge");
        for (const s of this.shots)
          if (s.owner !== a && !s.owner.dragon && !s.spin && dist(s, a) < radius && clearShot(a, s))
            s.ttl = 0;
        this.ring(a, radius, "#72acbc");
      }
      if (a.nova) this.volley(a, a, 8 + 4 * a.nova, 1, true);
      if (a.phase) a.immune = Math.max(a.immune, 0.75);
      if (a.shadow) a.shadowPos = { x: a.x, y: a.y, at: this.time, until: this.time + 3 };
      if (a.dashHeal && a.hp < a.max * 0.4 && !(a.bandageAt > this.time)) {
        a.bandageAt = this.time + 8;
        this.heal(a, a.max * 0.15);
      }
      this.cue(a, "dash");
    }
    // Reserve a free landing before crossing a wall, including the archer's radius.
    const at = (d) => ({
      x: clamp(a.x + d * Math.cos(dir), 19, W - 19),
      y: clamp(a.y + d * Math.sin(dir), 19, H - 19),
    });
    const open = (p) => !blocks.some((b) => overlap(p.x, p.y, 18, b));
    let end = at(126);
    if (!open(end)) {
      let d = 130;
      while (d <= 208 && !open(at(d))) d += 4;
      if (d > 208) {
        d = 122;
        while (d > 0 && !open(at(d))) d -= 4;
      }
      end = at(Math.max(0, d));
    }
    a.landing = end;
  }
  move(a, dt, input, predict = false) {
    if (a.id) {
      this.bot(a, dt);
      if (a.dashWait <= 0 && a.enemy && (a.evade > 0.22 || (a.ram && dist(a, a.enemy) < 150))) {
        this.dash(a, a.ram && dist(a, a.enemy) < 150 ? angle(a, a.enemy) : Math.atan2(a.vy, a.vx));
      }
    } else {
      a.aim = input.aim;
      a.vx = input.x;
      a.vy = input.y;
      if (input.dash && a.dashWait <= 0) {
        this.dash(a, a.vx || a.vy ? Math.atan2(a.vy, a.vx) : a.aim, predict);
      }
      if (!predict && input.fire && a.delay <= 0) this.shoot(a);
    }
    const speed =
      a.speed *
      (a.sprintUntil > this.time ? 1.18 : 1) *
      (a.slow > 0 ? 0.56 : 1) *
      (a.colossus ? 0.7 : 1) *
      (1 - 0.08 * (a.giant || 0));
    a.vx = a.vx * speed + a.shoveX;
    a.vy = a.vy * speed + a.shoveY;
    a.shoveX *= Math.exp(-dt * 14);
    a.shoveY *= Math.exp(-dt * 14);
    if (a.landing) {
      const f = Math.min(1, dt / Math.max(a.dash, dt));
      a.vx = ((a.landing.x - a.x) * f) / dt;
      a.vy = ((a.landing.y - a.y) * f) / dt;
      a.x += a.vx * dt;
      a.y += a.vy * dt;
      if (f === 1) a.landing = null;
      if (!predict) this.burst(a, effectColor(a, 7, "white"), 1);
      if (!predict && a.ram)
        for (const b of this.list) {
          if (
            b === a ||
            b.hp <= 0 ||
            b.immune > 0 ||
            b.dash > 0 ||
            a.rammed.includes(b.slot) ||
            dist(a, b) > 52
          )
            continue;
          a.rammed.push(b.slot);
          this.hit(b, a, a.damage * 1.8, true, a.dir);
          b.shoveX = 700 * Math.cos(a.dir);
          b.shoveY = 700 * Math.sin(a.dir);
        }
      a.dash = Math.max(0, a.dash - dt);
      return;
    }
    // Separate overlapping archers without pushing either through a wall.
    if (a.dash > 0) a.dash = Math.max(0, a.dash - dt);
    if (a.dash <= 0) {
      for (const b of this.list) {
        if (b.slot === a.slot || b.hp <= 0 || b.dash > 0) continue;
        const r = dist(a, b);
        if (r >= 52) continue;
        const push = ((52 - r) * 7) / (r || 1);
        a.vx += (a.x - b.x) * push;
        a.vy += (a.y - b.y) * push;
      }
    }
    a.blocked = false;
    for (const axis of ["x", "y"]) {
      const prev = a[axis],
        v = a["v" + axis],
        limit = axis === "x" ? W : H;
      a[axis] = clamp(prev + dt * v, 19, limit - 19);
      if (blocks.some((b) => overlap(a.x, a.y, 18, b))) {
        a[axis] = prev;
        a.blocked = true;
      }
      a.walk += Math.abs(a[axis] - prev) * 0.056;
    }
  }
  respawnActor(a) {
    a.xp = 0;
    this.shots = this.shots.filter((s) => s.owner !== a);
    this.zones = this.zones.filter((z) => z.source !== a);
    Object.assign(a, {
      lifeKills: 0,
      lifeXP: 0,
      reserve: 0,
      absorbCarry: 0,
      stolen: 0,
      xpCarry: 0,
      run: runStats(),
      haul: 0,
      haulUntil: 0,
      streak: 0,
      sprintUntil: 0,
      recentKills: [],
      multi: 0,
      damageLog: [],
      grade: 0,
      hoard: 0,
    });
    if (a.dragon) {
      this.scaleOpponent(a, true);
      Object.assign(a, { delay: 2, rest: 0, immune: 1.5, burn: 0, venom: 0, attacker: null });
      return;
    }
    if (!a.id) {
      const fresh = this.spawn(0, a.name);
      this.list.pop();
      const { kills, deaths, dragons, slot, color, bestCombo, version, revenge, grave, lastRun, look } = a;
      for (const key of Object.keys(a)) if (!Object.hasOwn(fresh, key)) delete a[key];
      Object.assign(a, fresh, {
        kills,
        deaths,
        dragons,
        slot,
        color,
        bestCombo,
        revenge,
        grave,
        lastRun,
        look,
        version: version + 1,
      });
    } else this.scaleOpponent(a, true);
    Object.assign(a, this.place(225), {
      hp: a.max,
      immune: 2.1,
      delay: 0.9,
      brain: 0,
      burn: 0,
      venom: 0,
      slow: 0,
      goal: null,
      prize: null,
      crossing: null,
      driveX: null,
      driveY: null,
      slide: null,
      turnWait: 0,
      collecting: false,
      enemy: null,
      shoveX: 0,
      shoveY: 0,
    });
  }
  tick(dt, input) {
    if (this.over) return;
    this.time += dt;
    this.director(dt);
    this.treasure(dt);
    this.updateHazards(dt);
    this.fields();
    for (const a of this.list) {
      if (a.hp <= 0) {
        if ((a.id || this.network) && (a.respawn -= dt) <= 0) this.respawnActor(a);
        continue;
      }
      a.run.seconds += dt;
      this.absorb(a, dt);
      a.grace = Math.max(0, (a.grace || 0) - dt);
      a.evadeWait -= dt;
      a.evade -= dt;
      a.wardTime -= dt;
      a.shake = Math.max(0, a.shake - 47 * dt);
      a.pulse = Math.max(0, a.pulse - dt);
      if ((a.comboTime -= dt) <= 0) a.combo = 0;
      a.healBudget = Math.min(18, a.healBudget + dt * 13);
      for (const key of ["dashWait", "flash", "delay", "immune", "slow", "rest"]) {
        if (a[key] > 0) a[key] -= dt;
      }
      if (a.spring && a.hp < a.max && !(a.springAt > this.time)) {
        this.heal(a, a.max * 0.1 * mastery(a, "spring"));
        a.springAt = this.time + 8;
      }
      if (a.infest && this.time >= a.infest.at) {
        const bug = a.infest;
        bug.at += 0.5;
        this.hit(a, bug.source, bug.damage);
        if (--bug.remaining === 0) a.infest = null;
      }
      if (a.hp <= 0) continue;
      if (a.burn > 0) {
        a.burn -= dt;
        this.hit(a, a.burner, a.burner.heat * dt);
        if (Math.random() < 0.24) this.burst(a, "#ff861a", 1);
      }
      if (a.venom > 0) {
        a.venom -= dt;
        this.hit(a, a.poisoner, 5 * dt);
        if (Math.random() < 0.18) this.burst(a, "#a4ff48", 1);
      }
      if (this.over) return;
      if (a.hp <= 0) continue;
      if (a.rest <= 0 && !a.dragon) this.heal(a, ((a.id ? 2 : 3) + a.max * 0.02 * (a.restHeal || 0)) * dt);

      a.recoil = Math.max(0, a.recoil - dt);
      if (a.flash <= 0) a.trail = Math.max(a.hp, a.trail - a.max * dt * 1.6);
      if (a.dragon) {
        this.dragonMind(a);
        continue;
      }
      const cmd = a === this.hero ? input : a.input;
      this.move(a, dt, cmd);
      if (a !== this.hero) cmd.dash = false;
      if (lava(a.x, a.y) && a.dash <= 0) {
        this.hit(a, neutral, a.max * dt * (a.boots ? 0.1 : 0.4));
        if (Math.random() < dt * 12) this.burst(a, "#ff9122", 2);
        if (a.hp <= 0) continue;
      }
      const reach = (a.id ? 24 : 88) + 45 * Math.sqrt(a.magnet || 0);
      for (let j = this.drops.length - 1; j >= 0; j--) {
        const d = this.drops[j],
          heart = d.type === "heart";
        if (d.flight > 0.4 || (heart && a.hp >= a.max && !a.alchemy)) continue;
        if (Math.abs(d.x - a.x) > reach || Math.abs(d.y - a.y) > reach) continue;
        const r = dist(d, a);
        if (r < (a.id ? 24 : 32)) {
          this.drops.splice(j, 1);
          const shieldMissing = a.bloodShield && a.blood < a.max * 0.25 * mastery(a, "bloodShield");
          if (heart && (a.hp < a.max || shieldMissing))
            this.heal(a, 32 + a.max * 0.12 * mastery(a, "medkit"));
          else {
            if (heart) this.label(d, "+" + this.earn(a, 3) + " XP", "#ffe66d", a.slot);
            else this.collect(a, d);
          }
          this.burst(d, heart ? "#ff7584" : "#8affff", 5);
          if (!a.id) this.cue(a, heart ? "heart" : "crystal");
        } else if (r < reach && clearShot(a, d)) {
          d.x += (a.x - d.x) * dt * 10;
          d.y += (a.y - d.y) * dt * 10;
        }
      }
    }
    if (this.drops.length < 125 && Math.random() < dt * 8) {
      const p = this.place();
      if (dist(p, this.hero) > 100) this.drop(p, Math.random() < 0.06 ? "heart" : "gem");
    }
    for (const a of this.list) if (!a.dragon) this.companions(dt, a);
    this.arrows(dt);
    this.animateEffects(dt);
    for (const a of this.list) if (!a.id && a.hp > 0) this.offer(a);
  }
  animateEffects(dt) {
    this.fx = this.fx.filter((f) => {
      if (f.size) f.dy += 265 * dt;
      f.x += f.dx * dt;
      f.y += f.dy * dt;
      f.life -= dt;
      return f.life > 0;
    });
  }
}
