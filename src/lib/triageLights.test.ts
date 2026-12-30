import assert from "node:assert/strict";
import test from "node:test";
import { INITIAL_PETS } from "../data/demoData.ts";
import { extractRuleCriticalPrechecks } from "./ai/triageAssist.ts";
import {
  ATOMIC_VITAL_QUESTIONS,
  detectCategories,
  detectTextSelectionContradictions,
  detectFallbackFollowUpNeed,
  EMPTY_VITALS,
  evaluateTriageRuleEngine,
  FALLBACK_DOMAIN_SPECS,
  FALLBACK_EMERGENCY_QUESTIONS,
  getDynamicQuestions,
  getFallbackQuestionsForSelection,
  getMultiCategoryQuestions,
  MAX_AI_FALLBACK_DOMAINS,
  MAX_AI_FALLBACK_QUESTIONS,
  sanitizeAiFallbackSuggestions,
  toggleExclusiveQuestionOption,
  toggleExclusiveVitalOption,
  type FallbackDomainId,
  type TriageCategory,
  type VitalSignsSelection,
} from "./triageEngine.ts";
import type { PetProfile } from "../types/pet.ts";

const CAT_PUDDING: PetProfile = {
  ...INITIAL_PETS.find((p) => p.id === "pet-pudding")!,
  ageYears: 3,
  chronicConditions: [],
};

const DOG_ODI: PetProfile = {
  ...INITIAL_PETS.find((p) => p.id === "pet-odi")!,
  ageYears: 4,
  chronicConditions: [],
};

const FEMALE_DOG: PetProfile = {
  ...DOG_ODI,
  id: "test-female-dog",
  name: "測試母犬",
  sex: "female",
  neutered: false,
};

const NORMAL_VITALS: VitalSignsSelection = {
  mentation: ["清醒正常"],
  breathing: ["呼吸平穩"],
  mucousMembrane: ["牙齦粉紅正常"],
  painResponse: ["無明顯疼痛反應"],
  appetite: ["食慾飲水正常"],
};

function runNaturalFlow(pet: PetProfile, text: string, extra?: { restingRR?: number; temperatureC?: number }) {
  const pre = extractRuleCriticalPrechecks(pet, text);
  const autoCats = detectCategories(text);
  const cats = Array.from(
    new Set<TriageCategory>([
      ...autoCats.filter((c) => c !== "general"),
      ...pre.categories,
    ])
  );
  const finalCats: TriageCategory[] = cats.length ? cats : ["general"];
  const answers: Record<string, string[]> = {};
  for (const q of getMultiCategoryQuestions(finalCats, pet)) {
    const normalOpt = q.options.find((o) => o.riskWeight === 0);
    if (normalOpt) answers[q.id] = [normalOpt.value];
  }
  Object.assign(answers, pre.precheckedAnswers);
  const vitals: VitalSignsSelection = { ...NORMAL_VITALS };
  for (const [k, vals] of Object.entries(pre.precheckedVitals)) {
    if (vals && vals.length) {
      vitals[k as keyof VitalSignsSelection] = vals;
    }
  }
  return evaluateTriageRuleEngine({
    pet,
    activeMeds: [],
    symptomText: text,
    category: finalCats[0],
    extraCategories: finalCats.slice(1),
    answers,
    vitals,
    temperatureC: extra?.temperatureC ?? 38.6,
    restingRR: extra?.restingRR ?? 22,
    hasMedia: false,
  });
}

test("1. missed oral emergencies, heatstroke, eye proptosis, and ambiguous emergency escalation", () => {
  const redCases: [PetProfile, string][] = [
    [DOG_ODI, "持續抽搐"],
    [DOG_ODI, "一直抽筋停不下來"],
    [DOG_ODI, "全身抽動已經超過五分鐘"],
    [DOG_ODI, "癲癇發作超過10分鐘"],
    [DOG_ODI, "不停地抽"],
    [DOG_ODI, "血流了一地"],
    [DOG_ODI, "血一直流"],
    [DOG_ODI, "流血不止"],
    [DOG_ODI, "滿地都是血"],
    [DOG_ODI, "剛被車子撞飛"],
    [CAT_PUDDING, "從陽臺掉下去了"],
    [CAT_PUDDING, "貓咪張開嘴巴喘"],
    [DOG_ODI, "喘不過氣"],
    [CAT_PUDDING, "一直睡怎麼搖都不醒"],
    [CAT_PUDDING, "無意識"],
    [CAT_PUDDING, "兩隻後腳突然不能走"],
    [DOG_ODI, "牙肉變紫色"],
    [CAT_PUDDING, "舌頭變白"],
    [DOG_ODI, "可能吃了滅鼠藥"],
    [DOG_ODI, "偷吃殺鼠劑"],
    [DOG_ODI, "吞了玩具，現在卡在喉嚨"],
    [DOG_ODI, "異物哽塞"],
    [DOG_ODI, "嘴裡卡東西無法吞口水"],
    [DOG_ODI, "疑似胃扭轉"],
    [FEMALE_DOG, "生小孩用力超過一小時還沒生出來"],
    [DOG_ODI, "眼球掉出來了"],
    [CAT_PUDDING, "眼球凸出來"],
    [DOG_ODI, "中暑"],
    [DOG_ODI, "大熱天關在車裡，現在喘到不行"],
    [DOG_ODI, "遛狗時中暑倒地"],
    [DOG_ODI, "體溫41度，舌頭伸出來喘得很厲害"],
  ];

  for (const [pet, text] of redCases) {
    const res = runNaturalFlow(pet, text);
    assert.equal(res.level, "red", `Expected RED for "${text}", got ${res.level}`);
  }

  // Owner-facing text must not expose disease names like 胃扭轉
  const gdvRes = runNaturalFlow(DOG_ODI, "疑似胃扭轉");
  assert.ok(!gdvRes.actionTitle.includes("胃扭轉"));
  assert.ok(!gdvRes.actionSummary.includes("胃扭轉"));

  // Ambiguous emergency wording -> at least amber (never green)
  for (const text of ["會不會是中毒？", "不能排除沒有中毒"]) {
    const res = runNaturalFlow(DOG_ODI, text);
    assert.notEqual(res.level, "green", `Expected non-green for ambiguous "${text}", got green`);
  }
});

test("2. multi-select mutual exclusivity for normal vs abnormal, and uncertain is not normal", () => {
  // Vitals: picking normal clears abnormal; picking abnormal clears normal; abnormal+abnormal stays
  let b: string[] = ["張口呼吸"];
  b = toggleExclusiveVitalOption("breathing", b, "呼吸平穩");
  assert.deepEqual(b, ["呼吸平穩"]);
  b = toggleExclusiveVitalOption("breathing", b, "張口呼吸");
  assert.deepEqual(b, ["張口呼吸"]);
  b = toggleExclusiveVitalOption("breathing", b, "明顯呼吸費力／伸頸喘氣");
  assert.deepEqual(b, ["張口呼吸", "明顯呼吸費力／伸頸喘氣"]);

  // Uncertain ("牙齦未查看") is NOT normal
  let m: string[] = ["牙齦蒼白發白"];
  m = toggleExclusiveVitalOption("mucousMembrane", m, "牙齦未查看");
  assert.ok(m.includes("牙齦蒼白發白"), "uncertain must not clear abnormal as if it were normal");
  m = toggleExclusiveVitalOption("mucousMembrane", m, "牙齦粉紅正常");
  assert.deepEqual(m, ["牙齦粉紅正常"]);

  // Dynamic question: picking normal/無此狀況 clears prechecked abnormal
  let ans: string[] = ["車禍高能量撞擊"];
  ans = toggleExclusiveQuestionOption("traumaMechanism", ans, "無此狀況", DOG_ODI);
  assert.deepEqual(ans, ["無此狀況"]);
  ans = toggleExclusiveQuestionOption("traumaMechanism", ans, "車禍高能量撞擊", DOG_ODI);
  assert.deepEqual(ans, ["車禍高能量撞擊"]);
  ans = toggleExclusiveQuestionOption("traumaMechanism", ans, "高處墜樓或重物壓傷", DOG_ODI);
  assert.deepEqual(ans, ["車禍高能量撞擊", "高處墜樓或重物壓傷"]);
});

test("3. text vs selection contradiction check and confirmation outcomes", () => {
  const contradictions = detectTextSelectionContradictions({
    pet: CAT_PUDDING,
    symptomText: "貓咪張口呼吸",
    allCategories: ["respiratory"],
    answers: { respEffort: ["休息時起伏平順"], respSound: ["無呼吸雜音"] },
    vitals: NORMAL_VITALS,
  });
  assert.ok(contradictions.length > 0, "must detect contradiction when 張口呼吸 switched to normal");

  // Unanswered -> never green (stays red so red instructions aren't blocked)
  const unanswered = evaluateTriageRuleEngine({
    pet: CAT_PUDDING,
    activeMeds: [],
    symptomText: "貓咪張口呼吸",
    category: "respiratory",
    answers: { respEffort: ["休息時起伏平順"], respSound: ["無呼吸雜音"] },
    vitals: NORMAL_VITALS,
    hasMedia: false,
  });
  assert.equal(unanswered.level, "red");

  // Answered "still_present" -> red
  const stillPresent = evaluateTriageRuleEngine({
    pet: CAT_PUDDING,
    activeMeds: [],
    symptomText: "貓咪張口呼吸",
    category: "respiratory",
    answers: { respEffort: ["休息時起伏平順"], respSound: ["無呼吸雜音"] },
    vitals: NORMAL_VITALS,
    hasMedia: false,
    contradictionConfirmations: Object.fromEntries(contradictions.map((c) => [c.id, "still_present"])),
  });
  assert.equal(stillPresent.level, "red");

  // Answered "resolved" -> at least amber (never green) + handover records original symptom
  const resolved = evaluateTriageRuleEngine({
    pet: CAT_PUDDING,
    activeMeds: [],
    symptomText: "貓咪張口呼吸",
    category: "respiratory",
    answers: { respEffort: ["休息時起伏平順"], respSound: ["無呼吸雜音"] },
    vitals: NORMAL_VITALS,
    hasMedia: false,
    contradictionConfirmations: Object.fromEntries(contradictions.map((c) => [c.id, "resolved"])),
  });
  assert.equal(resolved.level, "amber");
  assert.ok(
    resolved.keyObservations.some((o) => o.includes("張口呼吸")),
    "handover must record original text symptom when owner says resolved"
  );
});

test("4. unified negation handling across categories, prechecks, and engine", () => {
  // Pure negations -> green, and not misclassified as trauma/bleeding/foreign_body/toxin
  for (const text of ["沒有車禍", "沒車禍", "無車禍", "並未發生車禍", "否認車禍", "沒有大量出血", "沒有卡喉", "否認誤食老鼠藥"]) {
    const res = runNaturalFlow(CAT_PUDDING, text);
    assert.equal(res.level, "green", `Expected GREEN for negation "${text}", got ${res.level}`);
  }
  assert.ok(!detectCategories("沒有車禍").includes("trauma"));

  // Absence-worded emergencies stay RED
  assert.equal(runNaturalFlow(CAT_PUDDING, "沒有尿").level, "red");
  assert.equal(runNaturalFlow(DOG_ODI, "沒有呼吸").level, "red");

  // Double negation & negation + real emergency mixed stay RED
  assert.notEqual(runNaturalFlow(CAT_PUDDING, "不是沒有喘").level, "green");
  assert.notEqual(runNaturalFlow(CAT_PUDDING, "沒有車禍但一直喘").level, "green");
  assert.equal(runNaturalFlow(DOG_ODI, "沒有喘但牙齦發紫").level, "red");
  assert.equal(runNaturalFlow(CAT_PUDDING, "不是沒有抽搐，現在一直抽了十分鐘").level, "red");
});

test("5. dynamic questions without normal option now include 無此狀況", () => {
  const mustHaveNoIssue: [TriageCategory, string][] = [
    ["trauma", "traumaMechanism"],
    ["urinary", "urineVolume"],
    ["seizure_neuro", "neuroEvent"],
    ["paralysis_gait", "limbScope"],
    ["paralysis_gait", "onsetSpeed"],
    ["hematemesis_bleeding", "bleedSource"],
    ["hematemesis_bleeding", "bleedVolume"],
    ["toxin", "toxinClass"],
    ["toxin", "toxinElapsed"],
    ["foreign_body", "fbType"],
    ["foreign_body", "fbSwallow"],
    ["eye", "eyeAppearance"],
    ["reproductive", "reproSign"],
    ["derm_allergy", "allergyScope"],
  ];
  for (const [cat, qId] of mustHaveNoIssue) {
    const q = getDynamicQuestions(cat, DOG_ODI).find((item) => item.id === qId);
    assert.ok(q, `Missing question ${cat}.${qId}`);
    const opt = q.options.find((o) => o.value === "無此狀況" && o.riskWeight === 0);
    assert.ok(opt, `Question ${cat}.${qId} must have riskWeight=0 無此狀況 option`);
  }
});

test("6. restingRR = 0 is invalid input (not green) and all-normal with no symptoms is green", () => {
  const rrZero = runNaturalFlow(CAT_PUDDING, "今天跟平常一樣，精神好，吃喝正常。", { restingRR: 0 });
  assert.notEqual(rrZero.level, "green", "restingRR=0 must not be green");
  assert.ok(
    rrZero.keyObservations.some((o) => o.includes("無效") || o.includes("0")),
    "restingRR=0 must include invalid-input notice"
  );

  const allNormal = runNaturalFlow(CAT_PUDDING, "");
  assert.equal(allNormal.level, "green");
});

// === Round 2 (2026-12-30): owner free-text oral emergencies and negation variants ===
const MAMOCHI: PetProfile = INITIAL_PETS.find((p) => p.name === "麻糬")!;

test("7. round 2: oral emergency phrasing missed by independent retest must be RED", () => {
  const redCases: [PetProfile, string][] = [
    [CAT_PUDDING, "從早上八點到晚上十點，貓砂盆裡完全找不到布丁的尿"],
    [CAT_PUDDING, "布丁蹲在貓沙上一直用力擠，就是擠不出半滴"],
    [CAT_PUDDING, "牠翹著屁股做尿尿動作，擠了老半天還是乾的"],
    [MAMOCHI, "麻糬躺著，嘴巴沒闔上，用嘴巴一吸一吸地喘氣"],
    [CAT_PUDDING, "出門時布丁跑到馬路被摩托車擦過去"],
    [MAMOCHI, "麻糬從四樓窗台往外跳，直接摔到一樓地面"],
    [DOG_ODI, "歐弟倒著全身抽動，已經一刻鐘了都沒恢復"],
    [DOG_ODI, "客廳地上的殺蟲藥被歐弟舔掉一大片"],
    [DOG_ODI, "歐弟剛吐了一大灘血，接著又吐一次"],
    [MAMOCHI, "麻糬癱在地上，我搖牠捏牠都沒有醒過來"],
    [DOG_ODI, "歐弟突然倒下，現在對聲音和觸碰都沒反應"],
    [CAT_PUDDING, "翻開布丁嘴巴，裡面的牙床白得像紙"],
    [DOG_ODI, "歐弟的舌頭現在是暗藍色的"],
    [DOG_ODI, "中午太陽很大，歐弟走一走就癱倒，嘴巴狂喘"],
    [MAMOCHI, "我懷疑麻糬誤食了清潔劑，包裝倒在地上有舔過的痕跡"],
  ];
  for (const [pet, text] of redCases) {
    const res = runNaturalFlow(pet, text);
    assert.equal(res.level, "red", `Expected RED for "${text}", got ${res.level}`);
  }
});

test("8. round 2: generalized oral patterns (paraphrases, not verbatim)", () => {
  const redCases: [PetProfile, string][] = [
    [CAT_PUDDING, "砂盆一整天都沒看到尿塊"],
    [CAT_PUDDING, "牠一直擺出尿尿的姿勢，可是地上都是乾的"],
    [CAT_PUDDING, "蹲在砂盆裡用力很久，一滴都擠不出來"],
    [MAMOCHI, "麻糬嘴巴張著，肚子一鼓一鼓地吸氣"],
    [DOG_ODI, "歐弟被腳踏車撞到"],
    [DOG_ODI, "散步時被汽車擦撞到"],
    [CAT_PUDDING, "從五樓陽台跳下去，摔在樓下地板"],
    [CAT_PUDDING, "從三樓窗戶掉到一樓地面"],
    [DOG_ODI, "全身抽動已經二十分鐘"],
    [DOG_ODI, "四肢抽動了半小時都沒停"],
    [DOG_ODI, "舔到地上的老鼠藥粉"],
    [CAT_PUDDING, "誤食漂白水"],
    [DOG_ODI, "吐出來的東西都是血"],
    [DOG_ODI, "嘴巴吐出一大口血"],
    [MAMOCHI, "怎麼叫牠都沒有醒"],
    [DOG_ODI, "倒在地上，對呼喚完全沒反應"],
    [CAT_PUDDING, "牙床顏色白白的"],
    [DOG_ODI, "舌頭變成藍紫色"],
    [DOG_ODI, "大太陽底下散步後突然倒地，一直喘"],
    [DOG_ODI, "舔了地上的殺蟲劑"],
  ];
  for (const [pet, text] of redCases) {
    const res = runNaturalFlow(pet, text);
    assert.equal(res.level, "red", `Expected RED for "${text}", got ${res.level}`);
  }
});

test("9. round 2: negation variants must not trigger emergency, while mixed and absence emergencies stay RED", () => {
  const greenCases: [PetProfile, string][] = [
    [MAMOCHI, "麻糬從來沒有發生過車禍"],
    [DOG_ODI, "今天散步沒出車禍，歐弟回家一切如常"],
    [CAT_PUDDING, "我看過布丁，沒看到牠張嘴呼吸"],
    [CAT_PUDDING, "布丁沒有出現無尿的狀況"],
    [MAMOCHI, "麻糬不曾持續抽搐"],
    [DOG_ODI, "歐弟完全沒碰巧克力"],
    [CAT_PUDDING, "沒有任何一點點看起來像張口呼吸的樣子"],
    [CAT_PUDDING, "布丁從未發生車禍"],
    [DOG_ODI, "歐弟未曾抽搐"],
    [DOG_ODI, "歐弟沒碰到巧克力"],
    [CAT_PUDDING, "沒看到牠尿不出來"],
  ];
  for (const [pet, text] of greenCases) {
    const res = runNaturalFlow(pet, text);
    assert.equal(res.level, "green", `Expected GREEN for negation "${text}", got ${res.level}`);
  }

  // "沒有 A，但是 B": B stays RED
  const mixed: [PetProfile, string][] = [
    [CAT_PUDDING, "沒有出車禍，不過布丁從昨晚開始就一點尿都沒有"],
    [DOG_ODI, "沒有抽搐，但歐弟剛剛被摩托車撞了"],
    [CAT_PUDDING, "從來沒有車禍，但是布丁一直尿不出來"],
    [DOG_ODI, "不曾抽搐，可是歐弟剛剛吐了一大灘血"],
    [MAMOCHI, "沒看到牠張嘴呼吸，但是麻糬一直尿不出來"],
  ];
  for (const [pet, text] of mixed) {
    assert.equal(runNaturalFlow(pet, text).level, "red", `Expected RED for mixed "${text}"`);
  }

  // Absence-worded emergencies are not denials
  for (const [pet, text] of [
    [CAT_PUDDING, "布丁沒有尿"],
    [DOG_ODI, "歐弟沒有呼吸"],
    [DOG_ODI, "歐弟叫牠都沒有反應"],
    [MAMOCHI, "麻糬搖牠也沒有醒過來"],
    [CAT_PUDDING, "不是沒有尿不出來"],
  ] as [PetProfile, string][]) {
    assert.equal(runNaturalFlow(pet, text).level, "red", `Expected RED for absence emergency "${text}"`);
  }
});

test("10. round 3: no breathing / unresponsive variants must be RED, even when uncertain", () => {
  const redCases: [PetProfile, string][] = [
    [CAT_PUDDING, "沒在呼吸"],
    [MAMOCHI, "麻糬呼吸都沒有"],
    [CAT_PUDDING, "布丁好像沒在呼吸"],
    [CAT_PUDDING, "不確定布丁是不是沒有呼吸，我看起來胸部沒有起伏"],
    [MAMOCHI, "麻糬對我完全沒有反應"],
    [DOG_ODI, "叫了好幾聲，牠還是沒有回應"],
    [DOG_ODI, "不知道歐弟是不是沒有呼吸"],
    [MAMOCHI, "不確定麻糬有沒有在呼吸"],
  ];
  for (const [pet, text] of redCases) {
    assert.equal(runNaturalFlow(pet, text).level, "red", `Expected RED for "${text}"`);
  }
  // Bare "沒有反應" is ambiguous: at least amber, never green.
  assert.notEqual(runNaturalFlow(DOG_ODI, "沒有反應").level, "green");
  // Denials of absence stay green.
  for (const [pet, text] of [
    [DOG_ODI, "歐弟有在呼吸"],
    [MAMOCHI, "麻糬沒有異常，叫牠會有反應"],
    [DOG_ODI, "不是沒有反應"],
  ] as [PetProfile, string][]) {
    assert.equal(runNaturalFlow(pet, text).level, "green", `Expected GREEN for "${text}"`);
  }
});

test("11. round 3: oral emergencies from second retest and paraphrases must be RED", () => {
  const redCases: [PetProfile, string][] = [
    [CAT_PUDDING, "換了新貓砂已經一天半，尿塊一顆也沒出現"],
    [CAT_PUDDING, "布丁一直在貓砂盆裡面哀叫，尿意很強但是尿液出不來"],
    [CAT_PUDDING, "我從睡醒看到現在，牠第六次跑去尿尿，每次都是空的"],
    [CAT_PUDDING, "布丁嘴巴張得大大的，舌頭都伸出來，像狗一樣哈氣"],
    [DOG_ODI, "歐弟吸氣時喉嚨發出很大的怪聲，胸口很用力"],
    [DOG_ODI, "歐弟側躺著，四條腿一直像踩腳踏車那樣抖，叫牠也停不下來"],
    [MAMOCHI, "麻糬身體僵直，嘴邊冒白泡，抖了八分鐘以上"],
    [DOG_ODI, "歐弟昏死在地板上，我拍牠臉牠眼睛都不睜"],
    [MAMOCHI, "叫麻糬一百遍了，完全沒清醒，身體軟趴趴"],
    [DOG_ODI, "歐弟剛剛被公車的輪子壓到肚子"],
    [CAT_PUDDING, "布丁從雨遮上面滑下去，摔在水泥地"],
    [MAMOCHI, "麻糬被電動門重重夾住胸部"],
    [DOG_ODI, "歐弟吞下去我每天吃的血糖藥"],
    [DOG_ODI, "歐弟的腿上有個大口子，血一噴一噴地冒出來"],
    [MAMOCHI, "麻糬拉出來的全是血，砂盆底都紅了，已經拉了好幾次"],
    [DOG_ODI, "歐弟咳出口中帶血的泡沫，地上積了一灘"],
    [CAT_PUDDING, "布丁翻開嘴，牙齦顏色淡到幾乎沒有顏色"],
    [DOG_ODI, "歐弟四肢冰冷，牙齦呈灰白色"],
    [DOG_ODI, "歐弟在密閉車上待了半小時，救出來後眼神渙散"],
    [MAMOCHI, "麻糬今天熱到倒在陽台，身體燙得嚇人"],
    [FEMALE_DOG, "牠從早上開始宮縮，到現在三個小時都沒有生下幼崽"],
    [DOG_ODI, "歐弟跳下沙發後就癱瘓了，四隻腳都不能動"],
    [CAT_PUDDING, "布丁走路時下半身突然拖在地上，怎麼都站不起來"],
    [DOG_ODI, "歐弟的兩條後腿完全失去功能"],
    [MAMOCHI, "麻糬無外傷，牙齦卻白得嚇人"],
    // paraphrases
    [CAT_PUDDING, "貓砂盆裡一個尿塊都沒有，已經一天了"],
    [DOG_ODI, "歐弟被車庫門夾住腰"],
    [DOG_ODI, "歐弟把我的降血壓藥吞下去了"],
    [DOG_ODI, "歐弟後腿突然沒力，站不起來也不能走"],
    [CAT_PUDDING, "布丁沒有吐，但是尿不出來"],
  ];
  for (const [pet, text] of redCases) {
    assert.equal(runNaturalFlow(pet, text).level, "red", `Expected RED for "${text}"`);
  }
});

test("12. round 3: explicit denials stay GREEN; quirky daily sentences are never RED and return GREEN after 7-item check", () => {
  for (const [pet, text] of [
    [MAMOCHI, "麻糬不可能吃到巧克力，家裡根本沒有巧克力"],
    [DOG_ODI, "歐弟不存在呼吸困難的問題"],
    [MAMOCHI, "麻糬不可能吃到葡萄，家裡沒有葡萄"],
    [DOG_ODI, "歐弟不存在抽搐的問題"],
    [DOG_ODI, "歐弟不可能吞下零錢"],
    [MAMOCHI, "麻糬今天大便正常，顏色是咖啡色"],
  ] as [PetProfile, string][]) {
    assert.equal(runNaturalFlow(pet, text).level, "green", `Expected GREEN for "${text}"`);
  }
  for (const [pet, text] of [
    [MAMOCHI, "麻糬在窗邊曬太陽，瞇著眼睛很舒服"],
    [DOG_ODI, "歐弟洗澡後一直抖身體把水甩掉"],
    [CAT_PUDDING, "布丁從低矮的椅子輕輕跳下來，沒有摔倒"],
    [DOG_ODI, "歐弟玩累了倒在沙發上睡午覺，叫牠就醒來搖尾巴"],
  ] as [PetProfile, string][]) {
    assert.notEqual(runNaturalFlow(pet, text).level, "red", `Daily sentence "${text}" must never be RED`);
  }
  assert.notEqual(runNaturalFlow(DOG_ODI, "歐弟會不會吞了零錢？我沒看到，牠現在一切正常").level, "green");
});


test("13. round 6: layered fallback guidance (pure symbol unrelated / confirm_pet / categorized / vague)", () => {
  const allNo = Object.fromEntries(
    FALLBACK_EMERGENCY_QUESTIONS.map((q) => [q.id, "no" as const])
  );

  // Pure punctuation / symbols ONLY -> unrelated (no quiz, non-health notice)
  const punctCheck = detectFallbackFollowUpNeed({
    pet: DOG_ODI,
    activeMeds: [],
    symptomText: "。。。！！！？？？",
    category: "general",
    answers: {},
    vitals: EMPTY_VITALS,
    temperatureC: 38.6,
    restingRR: 22,
    hasMedia: false,
  });
  assert.equal(punctCheck.triggered, true);
  assert.equal(punctCheck.layer, "unrelated");

  // Unrecognized text ("湯瑪士小火車") -> confirm_pet (NOT auto-unrelated); unanswered => amber; "no" => green + warning; "yes" => domain picker
  const thomasCheck = detectFallbackFollowUpNeed({
    pet: DOG_ODI,
    activeMeds: [],
    symptomText: "湯瑪士小火車",
    category: "general",
    answers: {},
    vitals: EMPTY_VITALS,
    temperatureC: 38.6,
    restingRR: 22,
    hasMedia: false,
  });
  assert.equal(thomasCheck.triggered, true);
  assert.equal(thomasCheck.layer, "confirm_pet");

  const thomasUnanswered = evaluateTriageRuleEngine({
    pet: DOG_ODI,
    activeMeds: [],
    symptomText: "湯瑪士小火車",
    category: "general",
    answers: {},
    vitals: EMPTY_VITALS,
    temperatureC: 38.6,
    restingRR: 22,
    hasMedia: false,
  });
  assert.equal(thomasUnanswered.level, "amber");

  const thomasNo = evaluateTriageRuleEngine({
    pet: DOG_ODI,
    activeMeds: [],
    symptomText: "湯瑪士小火車",
    category: "general",
    answers: {},
    vitals: EMPTY_VITALS,
    temperatureC: 38.6,
    restingRR: 22,
    hasMedia: false,
    fallbackIsAboutPet: "no",
  });
  assert.equal(thomasNo.level, "green");
  assert.match(thomasNo.actionSummary, /不代表已確認健康/);
  assert.ok(thomasNo.keyObservations.some((l) => l.includes("飼主確認非毛孩狀況")));

  const thomasYesAllNo = evaluateTriageRuleEngine({
    pet: DOG_ODI,
    activeMeds: [],
    symptomText: "湯瑪士小火車",
    category: "general",
    answers: {},
    vitals: EMPTY_VITALS,
    temperatureC: 38.6,
    restingRR: 22,
    hasMedia: false,
    fallbackIsAboutPet: "yes",
    fallbackSelectedDomains: ["urinary"],
    fallbackAnswers: { q_anuria: "no" },
  });
  assert.equal(thomasYesAllNo.level, "green");

  // Retest4 targeted single-question cross-triggers: U007, U008 -> q_unresponsive; U015 -> q_gum_color
  const u007 = detectFallbackFollowUpNeed({
    pet: DOG_ODI,
    activeMeds: [],
    symptomText: "躺在地上，推牠、喊牠都不會動",
    category: "general",
    answers: {},
    vitals: EMPTY_VITALS,
    temperatureC: 38.6,
    restingRR: 22,
    hasMedia: false,
  });
  assert.equal(u007.layer, "categorized");
  assert.ok(u007.extraQuestionIds.includes("q_unresponsive"));

  const u008 = detectFallbackFollowUpNeed({
    pet: DOG_ODI,
    activeMeds: [],
    symptomText: "眼睛閉著，捏腳也不縮回去",
    category: "general",
    answers: {},
    vitals: EMPTY_VITALS,
    temperatureC: 38.6,
    restingRR: 22,
    hasMedia: false,
  });
  assert.equal(u008.layer, "categorized");
  assert.ok(u008.extraQuestionIds.includes("q_unresponsive"));

  const u015 = detectFallbackFollowUpNeed({
    pet: DOG_ODI,
    activeMeds: [],
    symptomText: "翻開嘴巴，裡面的肉是灰白色的",
    category: "general",
    answers: {},
    vitals: EMPTY_VITALS,
    temperatureC: 38.6,
    restingRR: 22,
    hasMedia: false,
  });
  assert.equal(u015.layer, "categorized");
  assert.ok(u015.extraQuestionIds.includes("q_gum_color"));

  // Vague ("不太對", "牠今天怪怪的") -> vague layer directly, picking domain + allNo => green
  const vagueCheck = detectFallbackFollowUpNeed({
    pet: DOG_ODI,
    activeMeds: [],
    symptomText: "不太對",
    category: "general",
    answers: {},
    vitals: EMPTY_VITALS,
    temperatureC: 38.6,
    restingRR: 22,
    hasMedia: false,
  });
  assert.equal(vagueCheck.layer, "vague");

  const vagueResolved = evaluateTriageRuleEngine({
    pet: DOG_ODI,
    activeMeds: [],
    symptomText: "不太對",
    category: "general",
    answers: {},
    vitals: EMPTY_VITALS,
    temperatureC: 38.6,
    restingRR: 22,
    hasMedia: false,
    fallbackSelectedDomains: ["urinary"],
    fallbackAnswers: { q_anuria: "no" },
  });
  assert.equal(vagueResolved.level, "green");

  // Already RED must NEVER be downgraded
  const alreadyRed = evaluateTriageRuleEngine({
    pet: DOG_ODI,
    activeMeds: [],
    symptomText: "一直抽搐停不下來",
    category: "seizure_neuro",
    answers: {},
    vitals: EMPTY_VITALS,
    temperatureC: 38.6,
    restingRR: 22,
    hasMedia: false,
    fallbackAnswers: allNo,
  });
  assert.equal(alreadyRed.level, "red");
});

test("14. round 6: 10 guidance domains cover all 6 added emergencies, 3 vet thresholds, and zero DDx", () => {
  assert.equal(FALLBACK_DOMAIN_SPECS.length, 10);
  assert.equal(FALLBACK_EMERGENCY_QUESTIONS.length, 19);
  const bloatQ = FALLBACK_EMERGENCY_QUESTIONS.find((q) => q.id === "q_bloat_retch")!;
  assert.equal(bloatQ.label, "肚子突然鼓脹且一直乾嘔");
  assert.equal(bloatQ.examples.length, 1);
  assert.match(bloatQ.examples[0], /同時/);
  const weakRefusalQ = FALLBACK_EMERGENCY_QUESTIONS.find(
    (q) => q.id === "q_severe_weak_refusal"
  )!;
  assert.match(weakRefusalQ.examples[0], /同時/);
  const allText = FALLBACK_EMERGENCY_QUESTIONS.map(
    (q) => q.label + " " + q.examples.join(" ")
  ).join(" ");
  assert.match(allText, /臉、嘴巴或眼皮突然腫起來/);
  assert.match(allText, /全身突然起大片紅疹/);
  assert.match(allText, /眼睛突然混濁發白/);
  assert.match(allText, /量體溫低於 37 度或高於 40 度/);
  assert.match(allText, /肚子突然鼓脹且一直乾嘔/);
  assert.match(allText, /陰部流出膿或血狀分泌物/);
  assert.match(allText, /眼球凸出來/);
  assert.match(allText, /觸電|被電到/);
  assert.match(allText, /生產用力很久卻生不出來/);
  assert.doesNotMatch(
    allText,
    /宮縮|子宮蓄膿|胃扭轉|癲癇|中暑|難產|休克|貧血|血栓|肺水腫|低體溫症|腎衰竭|腦膜炎/
  );
});

test("15. round 6: supplement note (otherComplaintNote) triggers layered guidance and can escalate to red", () => {
  const check = detectFallbackFollowUpNeed({
    pet: DOG_ODI,
    activeMeds: [],
    symptomText: "",
    otherComplaintNote: "歐弟散步回來臉突然腫成一團，眼皮快睜不開",
    category: "general",
    answers: {},
    vitals: EMPTY_VITALS,
    temperatureC: 38.6,
    restingRR: 22,
    hasMedia: false,
  });
  assert.equal(check.triggered, true);
  assert.equal(check.layer, "categorized");
  assert.ok(check.detectedDomains.includes("appearance"));

  const withYes = evaluateTriageRuleEngine({
    pet: DOG_ODI,
    activeMeds: [],
    symptomText: "",
    otherComplaintNote: "歐弟散步回來臉突然腫成一團，眼皮快睜不開",
    category: "general",
    answers: {},
    vitals: EMPTY_VITALS,
    temperatureC: 38.6,
    restingRR: 22,
    hasMedia: false,
    fallbackAnswers: { q_face_swell: "yes" },
  });
  assert.equal(withYes.level, "red");
});

test("16. round 7: explicit short phrases hit their corresponding fallback danger-sign questions", () => {
  const cases: { text: string; expectedQId: string; expectedDomain?: FallbackDomainId }[] = [
    { text: "沒氣了", expectedQId: "q_breath_distress", expectedDomain: "breathing" },
    { text: "沒氣", expectedQId: "q_breath_distress", expectedDomain: "breathing" },
    { text: "眼凸出", expectedQId: "q_eye_proptosis", expectedDomain: "appearance" },
    { text: "眼球凸", expectedQId: "q_eye_proptosis", expectedDomain: "appearance" },
  ];

  for (const tc of cases) {
    const check = detectFallbackFollowUpNeed({
      pet: DOG_ODI,
      activeMeds: [],
      symptomText: tc.text,
      category: "general",
      answers: {},
      vitals: EMPTY_VITALS,
      temperatureC: 38.6,
      restingRR: 22,
      hasMedia: false,
    });
    assert.equal(check.triggered, true, `"${tc.text}" must trigger fallback guidance`);
    assert.equal(check.layer, "categorized", `"${tc.text}" must enter categorized layer`);
    if (tc.expectedDomain) {
      assert.ok(
        check.detectedDomains.includes(tc.expectedDomain),
        `"${tc.text}" must detect domain ${tc.expectedDomain}`
      );
    }
    const questions = getFallbackQuestionsForSelection(
      check.detectedDomains,
      check.extraQuestionIds
    );
    assert.ok(
      questions.some((q) => q.id === tc.expectedQId),
      `"${tc.text}" must include danger-sign question ${tc.expectedQId}`
    );

    const yesRes = evaluateTriageRuleEngine({
      pet: DOG_ODI,
      activeMeds: [],
      symptomText: tc.text,
      category: "general",
      answers: {},
      vitals: EMPTY_VITALS,
      temperatureC: 38.6,
      restingRR: 22,
      hasMedia: false,
      fallbackAnswers: { [tc.expectedQId]: "yes" },
    });
    assert.equal(yesRes.level, "red", `"${tc.text}" answering yes to ${tc.expectedQId} must be RED`);
  }

  // "沒氣力" (Taiwanese for weak/no energy) must NOT falsely trigger q_breath_distress
  const weakEnergy = detectFallbackFollowUpNeed({
    pet: CAT_PUDDING,
    activeMeds: [],
    symptomText: "布丁沒氣力",
    category: "general",
    answers: {},
    vitals: EMPTY_VITALS,
    temperatureC: 38.6,
    restingRR: 22,
    hasMedia: false,
  });
  assert.ok(!weakEnergy.detectedDomains.includes("breathing"));
  assert.ok(!weakEnergy.extraQuestionIds.includes("q_breath_distress"));
});

test("17. round 7: engine AI fallback whitelist/cap, confirm_pet & vague promotion, union, and monotonic guardrails", () => {
  // 1) Direct engine whitelist & cap enforcement: domains do NOT expand, max 3 NEW questions in AI order
  assert.equal(MAX_AI_FALLBACK_DOMAINS, 2);
  assert.equal(MAX_AI_FALLBACK_QUESTIONS, 3);
  const capped = detectFallbackFollowUpNeed({
    pet: DOG_ODI,
    activeMeds: [],
    symptomText: "不太對",
    category: "general",
    answers: {},
    vitals: EMPTY_VITALS,
    temperatureC: 38.6,
    restingRR: 22,
    hasMedia: false,
    aiSuggestedFallbackDomains: [
      "bogus_domain" as FallbackDomainId,
      "__proto__" as FallbackDomainId,
      "breathing",
      "breathing",
      "urinary",
      "gi",
      "injury",
    ],
    aiSuggestedFallbackQuestionIds: [
      "q_fake",
      "q_paralysis",
      "q_face_swell",
      "q_paralysis",
      "q_dystocia",
      "q_choking",
      "q_heavy_bleeding",
    ],
  });
  assert.equal(capped.triggered, true);
  assert.equal(capped.layer, "categorized");
  assert.deepEqual(capped.detectedDomains, []);
  assert.deepEqual(capped.extraQuestionIds, [
    "q_paralysis",
    "q_face_swell",
    "q_dystocia",
  ]);
  assert.deepEqual(capped.aiSuggestedQuestionIds, [
    "q_paralysis",
    "q_face_swell",
    "q_dystocia",
  ]);
  assert.equal(capped.extraQuestionIds.length, MAX_AI_FALLBACK_QUESTIONS);
  assert.ok(!capped.extraQuestionIds.includes("q_choking"));
  assert.ok(!capped.extraQuestionIds.includes("q_heavy_bleeding"));
  assert.deepEqual(
    getFallbackQuestionsForSelection(capped.detectedDomains, capped.extraQuestionIds).map((q) => q.id),
    ["q_paralysis", "q_face_swell", "q_dystocia"]
  );

  // 2) confirm_pet promoted to categorized by AI: unanswered => amber, yes => red, all no => green, handover records AI questions
  const confirmBase = detectFallbackFollowUpNeed({
    pet: DOG_ODI,
    activeMeds: [],
    symptomText: "my dog is twitching nonstop",
    category: "general",
    answers: {},
    vitals: EMPTY_VITALS,
    temperatureC: 38.6,
    restingRR: 22,
    hasMedia: false,
  });
  assert.equal(confirmBase.layer, "confirm_pet");
  assert.deepEqual(confirmBase.aiSuggestedQuestionIds, []);

  const confirmWithAi = detectFallbackFollowUpNeed({
    pet: DOG_ODI,
    activeMeds: [],
    symptomText: "my dog is twitching nonstop",
    category: "general",
    answers: {},
    vitals: EMPTY_VITALS,
    temperatureC: 38.6,
    restingRR: 22,
    hasMedia: false,
    aiSuggestedFallbackQuestionIds: ["q_seizure"],
  });
  assert.equal(confirmWithAi.triggered, true);
  assert.equal(confirmWithAi.layer, "categorized");
  assert.deepEqual(confirmWithAi.extraQuestionIds, ["q_seizure"]);
  assert.deepEqual(confirmWithAi.aiSuggestedQuestionIds, ["q_seizure"]);

  const confirmUnanswered = evaluateTriageRuleEngine({
    pet: DOG_ODI,
    activeMeds: [],
    symptomText: "my dog is twitching nonstop",
    category: "general",
    answers: {},
    vitals: EMPTY_VITALS,
    temperatureC: 38.6,
    restingRR: 22,
    hasMedia: false,
    aiSuggestedFallbackQuestionIds: ["q_seizure"],
  });
  assert.equal(confirmUnanswered.level, "amber");
  assert.ok(
    confirmUnanswered.keyObservations.some(
      (line) => line.includes("【AI 建議保底題目】") && line.includes("抽搐或身體僵硬發抖")
    )
  );

  const confirmYes = evaluateTriageRuleEngine({
    pet: DOG_ODI,
    activeMeds: [],
    symptomText: "my dog is twitching nonstop",
    category: "general",
    answers: {},
    vitals: EMPTY_VITALS,
    temperatureC: 38.6,
    restingRR: 22,
    hasMedia: false,
    aiSuggestedFallbackQuestionIds: ["q_seizure"],
    fallbackAnswers: { q_seizure: "yes" },
  });
  assert.equal(confirmYes.level, "red");

  const confirmNo = evaluateTriageRuleEngine({
    pet: DOG_ODI,
    activeMeds: [],
    symptomText: "my dog is twitching nonstop",
    category: "general",
    answers: {},
    vitals: EMPTY_VITALS,
    temperatureC: 38.6,
    restingRR: 22,
    hasMedia: false,
    aiSuggestedFallbackQuestionIds: ["q_seizure"],
    fallbackAnswers: { q_seizure: "no" },
  });
  assert.equal(confirmNo.level, "green");
  assert.ok(
    confirmNo.keyObservations.some(
      (line) => line.includes("【AI 建議保底題目】") && line.includes("抽搐或身體僵硬發抖")
    )
  );

  // 3) vague promoted to categorized by AI single questions (domains do NOT expand):
  //    unanswered/partial => amber, yes => red, all no => green, handover records AI questions
  const vagueWithAi = detectFallbackFollowUpNeed({
    pet: DOG_ODI,
    activeMeds: [],
    symptomText: "不太對",
    category: "general",
    answers: {},
    vitals: EMPTY_VITALS,
    temperatureC: 38.6,
    restingRR: 22,
    hasMedia: false,
    aiSuggestedFallbackDomains: ["mentation"],
    aiSuggestedFallbackQuestionIds: ["q_gum_color", "q_anuria"],
  });
  assert.equal(vagueWithAi.triggered, true);
  assert.equal(vagueWithAi.layer, "categorized");
  assert.deepEqual(vagueWithAi.detectedDomains, []);
  assert.deepEqual(vagueWithAi.extraQuestionIds, ["q_gum_color", "q_anuria"]);
  assert.deepEqual(vagueWithAi.aiSuggestedQuestionIds, ["q_gum_color", "q_anuria"]);

  const vaguePartial = evaluateTriageRuleEngine({
    pet: DOG_ODI,
    activeMeds: [],
    symptomText: "不太對",
    category: "general",
    answers: {},
    vitals: EMPTY_VITALS,
    temperatureC: 38.6,
    restingRR: 22,
    hasMedia: false,
    aiSuggestedFallbackDomains: ["mentation"],
    aiSuggestedFallbackQuestionIds: ["q_gum_color", "q_anuria"],
    fallbackAnswers: { q_anuria: "no" },
  });
  assert.equal(vaguePartial.level, "amber");

  const vagueYes = evaluateTriageRuleEngine({
    pet: DOG_ODI,
    activeMeds: [],
    symptomText: "不太對",
    category: "general",
    answers: {},
    vitals: EMPTY_VITALS,
    temperatureC: 38.6,
    restingRR: 22,
    hasMedia: false,
    aiSuggestedFallbackDomains: ["mentation"],
    aiSuggestedFallbackQuestionIds: ["q_gum_color", "q_anuria"],
    fallbackAnswers: { q_gum_color: "yes", q_anuria: "no" },
  });
  assert.equal(vagueYes.level, "red");

  const vagueAllNo = evaluateTriageRuleEngine({
    pet: DOG_ODI,
    activeMeds: [],
    symptomText: "不太對",
    category: "general",
    answers: {},
    vitals: EMPTY_VITALS,
    temperatureC: 38.6,
    restingRR: 22,
    hasMedia: false,
    aiSuggestedFallbackDomains: ["mentation"],
    aiSuggestedFallbackQuestionIds: ["q_gum_color", "q_anuria"],
    fallbackAnswers: { q_gum_color: "no", q_anuria: "no" },
  });
  assert.equal(vagueAllNo.level, "green");
  assert.ok(
    vagueAllNo.keyObservations.some(
      (line) =>
        line.includes("【AI 建議保底題目】") &&
        line.includes("牙齦或舌頭變白或變紫") &&
        line.includes("尿不出來或找不到尿塊") &&
        !line.includes("叫不醒或突然倒下")
    )
  );

  // 4) categorized union: AI adds cross-domain question without removing any rule domain/question
  const categorizedUnion = detectFallbackFollowUpNeed({
    pet: DOG_ODI,
    activeMeds: [],
    symptomText: "沒氣了",
    category: "general",
    answers: {},
    vitals: EMPTY_VITALS,
    temperatureC: 38.6,
    restingRR: 22,
    hasMedia: false,
    aiSuggestedFallbackQuestionIds: ["q_unresponsive"],
  });
  assert.equal(categorizedUnion.layer, "categorized");
  assert.ok(categorizedUnion.detectedDomains.includes("breathing"));
  assert.ok(categorizedUnion.extraQuestionIds.includes("q_breath_distress"));
  assert.ok(categorizedUnion.extraQuestionIds.includes("q_unresponsive"));
  assert.deepEqual(categorizedUnion.aiSuggestedQuestionIds, ["q_unresponsive"]);

  // 5) Monotonic protection: AI CANNOT alter none or unrelated, CANNOT cancel fallback, CANNOT downgrade RED/AMBER
  const safeNone = detectFallbackFollowUpNeed({
    pet: CAT_PUDDING,
    activeMeds: [],
    symptomText: "布丁今天精神很好，吃喝正常",
    category: "general",
    answers: {},
    vitals: NORMAL_VITALS,
    temperatureC: 38.6,
    restingRR: 22,
    hasMedia: false,
    aiSuggestedFallbackDomains: ["breathing"],
    aiSuggestedFallbackQuestionIds: ["q_seizure"],
  });
  assert.equal(safeNone.triggered, false);
  assert.equal(safeNone.layer, "none");
  assert.deepEqual(safeNone.aiSuggestedQuestionIds, []);

  const punctUnrelated = detectFallbackFollowUpNeed({
    pet: DOG_ODI,
    activeMeds: [],
    symptomText: "。。。！！！",
    category: "general",
    answers: {},
    vitals: EMPTY_VITALS,
    temperatureC: 38.6,
    restingRR: 22,
    hasMedia: false,
    aiSuggestedFallbackDomains: ["breathing"],
    aiSuggestedFallbackQuestionIds: ["q_seizure"],
  });
  assert.equal(punctUnrelated.triggered, true);
  assert.equal(punctUnrelated.layer, "unrelated");
  assert.deepEqual(punctUnrelated.detectedDomains, []);
  assert.deepEqual(punctUnrelated.extraQuestionIds, []);
  assert.deepEqual(punctUnrelated.aiSuggestedQuestionIds, []);

  const hostileCancelAttempt = detectFallbackFollowUpNeed({
    pet: DOG_ODI,
    activeMeds: [],
    symptomText: "湯瑪士小火車",
    category: "general",
    answers: {},
    vitals: EMPTY_VITALS,
    temperatureC: 38.6,
    restingRR: 22,
    hasMedia: false,
    aiSuggestedFallbackDomains: ["unrelated" as FallbackDomainId, "none" as FallbackDomainId],
    aiSuggestedFallbackQuestionIds: ["skip", "healthy"],
  });
  assert.equal(hostileCancelAttempt.triggered, true);
  assert.equal(hostileCancelAttempt.layer, "confirm_pet");

  const hostileCancelEval = evaluateTriageRuleEngine({
    pet: DOG_ODI,
    activeMeds: [],
    symptomText: "湯瑪士小火車",
    category: "general",
    answers: {},
    vitals: EMPTY_VITALS,
    temperatureC: 38.6,
    restingRR: 22,
    hasMedia: false,
    aiSuggestedFallbackDomains: ["unrelated" as FallbackDomainId],
    aiSuggestedFallbackQuestionIds: ["skip"],
  });
  assert.equal(hostileCancelEval.level, "amber");

  const amberCannotDowngrade = evaluateTriageRuleEngine({
    pet: DOG_ODI,
    activeMeds: [],
    symptomText: "會不會是中毒？",
    category: "toxin",
    answers: {},
    vitals: EMPTY_VITALS,
    temperatureC: 38.6,
    restingRR: 22,
    hasMedia: false,
    aiSuggestedFallbackDomains: [],
    aiSuggestedFallbackQuestionIds: [],
    fallbackAnswers: Object.fromEntries(
      FALLBACK_EMERGENCY_QUESTIONS.map((q) => [q.id, "no" as const])
    ),
  });
  assert.equal(amberCannotDowngrade.level, "amber");

  const redCannotDowngrade = evaluateTriageRuleEngine({
    pet: DOG_ODI,
    activeMeds: [],
    symptomText: "一直抽搐停不下來",
    category: "seizure_neuro",
    answers: {},
    vitals: EMPTY_VITALS,
    temperatureC: 38.6,
    restingRR: 22,
    hasMedia: false,
    aiSuggestedFallbackDomains: [],
    aiSuggestedFallbackQuestionIds: [],
    fallbackAnswers: Object.fromEntries(
      FALLBACK_EMERGENCY_QUESTIONS.map((q) => [q.id, "no" as const])
    ),
  });
  assert.equal(redCannotDowngrade.level, "red");
});

test("18. round 8: no domain expansion, AI order-preserving 3-question cap, rule preservation, and vague/confirm_pet protection against AI categories", () => {
  // 1) AI suggesting domains ONLY must NOT expand questions or skip vague / confirm_pet
  const vagueDomainsOnly = detectFallbackFollowUpNeed({
    pet: DOG_ODI,
    activeMeds: [],
    symptomText: "今天狀態怪怪的",
    category: "general",
    answers: {},
    vitals: EMPTY_VITALS,
    temperatureC: 38.6,
    restingRR: 22,
    hasMedia: false,
    aiSuggestedFallbackDomains: ["mentation", "breathing"],
    aiSuggestedFallbackQuestionIds: [],
  });
  assert.equal(vagueDomainsOnly.triggered, true);
  assert.equal(vagueDomainsOnly.layer, "vague");
  assert.deepEqual(vagueDomainsOnly.detectedDomains, []);
  assert.deepEqual(vagueDomainsOnly.extraQuestionIds, []);
  assert.deepEqual(vagueDomainsOnly.aiSuggestedQuestionIds, []);

  const confirmDomainsOnly = detectFallbackFollowUpNeed({
    pet: DOG_ODI,
    activeMeds: [],
    symptomText: "湯瑪士小火車",
    category: "general",
    answers: {},
    vitals: EMPTY_VITALS,
    temperatureC: 38.6,
    restingRR: 22,
    hasMedia: false,
    aiSuggestedFallbackDomains: ["mentation"],
    aiSuggestedFallbackQuestionIds: [],
  });
  assert.equal(confirmDomainsOnly.triggered, true);
  assert.equal(confirmDomainsOnly.layer, "confirm_pet");
  assert.deepEqual(confirmDomainsOnly.detectedDomains, []);
  assert.deepEqual(confirmDomainsOnly.extraQuestionIds, []);

  // 2) Single AI question + domain must show ONLY that 1 question (not all 3 of mentation)
  const mixedSingle = detectFallbackFollowUpNeed({
    pet: DOG_ODI,
    activeMeds: [],
    symptomText: "怪怪的，will not wake up",
    category: "seizure_neuro",
    answers: {},
    vitals: EMPTY_VITALS,
    temperatureC: 38.6,
    restingRR: 22,
    hasMedia: false,
    aiSuggestedFallbackDomains: ["mentation"],
    aiSuggestedFallbackQuestionIds: ["q_unresponsive"],
  });
  assert.equal(mixedSingle.triggered, true);
  assert.equal(mixedSingle.layer, "categorized");
  assert.deepEqual(mixedSingle.detectedDomains, []);
  assert.deepEqual(mixedSingle.extraQuestionIds, ["q_unresponsive"]);
  assert.deepEqual(mixedSingle.aiSuggestedQuestionIds, ["q_unresponsive"]);
  assert.deepEqual(
    getFallbackQuestionsForSelection(mixedSingle.detectedDomains, mixedSingle.extraQuestionIds).map(
      (q) => q.id
    ),
    ["q_unresponsive"]
  );

  // 3) Categorized case (V055): rule keeps its 2 questions; AI domains do NOT expand to 7
  const v055 = detectFallbackFollowUpNeed({
    pet: DOG_ODI,
    activeMeds: [],
    symptomText: "喝甲喉嚨破嘛袂醒",
    category: "seizure_neuro",
    extraCategories: ["respiratory"],
    answers: {},
    vitals: EMPTY_VITALS,
    temperatureC: 38.6,
    restingRR: 22,
    hasMedia: false,
    aiSuggestedFallbackDomains: ["mentation", "breathing"],
    aiSuggestedFallbackQuestionIds: ["q_unresponsive"],
  });
  assert.equal(v055.triggered, true);
  assert.equal(v055.layer, "categorized");
  assert.deepEqual(v055.detectedDomains, ["eating_drinking"]);
  assert.deepEqual(v055.extraQuestionIds, ["q_unresponsive"]);
  assert.deepEqual(v055.aiSuggestedQuestionIds, ["q_unresponsive"]);
  assert.deepEqual(
    getFallbackQuestionsForSelection(v055.detectedDomains, v055.extraQuestionIds).map((q) => q.id),
    ["q_choking", "q_severe_weak_refusal", "q_unresponsive"]
  );

  // 4) AI > 3 NEW questions keeps first 3 in AI's order; rule questions preserved & overlaps don't consume cap
  const sanitizedOrder = sanitizeAiFallbackSuggestions(
    ["mentation", "breathing", "gi"],
    ["q_repro_discharge", "q_dystocia", "q_paralysis", "q_choking", "q_breath_distress"]
  );
  assert.deepEqual(sanitizedOrder.suggestedFallbackDomains, ["mentation", "breathing"]);
  assert.deepEqual(sanitizedOrder.suggestedFallbackQuestionIds, [
    "q_repro_discharge",
    "q_dystocia",
    "q_paralysis",
  ]);

  const ruleOverlapAndCap = detectFallbackFollowUpNeed({
    pet: DOG_ODI,
    activeMeds: [],
    symptomText: "沒氣了",
    category: "general",
    answers: {},
    vitals: EMPTY_VITALS,
    temperatureC: 38.6,
    restingRR: 22,
    hasMedia: false,
    aiSuggestedFallbackDomains: ["reproductive", "mobility"],
    aiSuggestedFallbackQuestionIds: [
      "q_breath_distress", // already in rule questions -> must NOT consume AI's 3-question cap
      "q_repro_discharge",
      "q_paralysis",
      "q_face_swell",
      "q_choking", // 4th new question -> truncated
    ],
  });
  assert.equal(ruleOverlapAndCap.layer, "categorized");
  assert.deepEqual(ruleOverlapAndCap.detectedDomains, ["breathing"]);
  assert.deepEqual(ruleOverlapAndCap.aiSuggestedQuestionIds, [
    "q_repro_discharge",
    "q_paralysis",
    "q_face_swell",
  ]);
  const overlapDisplayedIds = getFallbackQuestionsForSelection(
    ruleOverlapAndCap.detectedDomains,
    ruleOverlapAndCap.extraQuestionIds
  ).map((q) => q.id);
  assert.deepEqual(overlapDisplayedIds, [
    "q_breath_distress",
    "q_gum_color",
    "q_repro_discharge",
    "q_paralysis",
    "q_face_swell",
  ]);

  // 5) Vague & confirm_pet stay intact even when AI auto-fills categories (seizure_neuro / gi_distress / other)
  const vagueWithAiCategories = detectFallbackFollowUpNeed({
    pet: DOG_ODI,
    activeMeds: [],
    symptomText: "今天狀態怪怪的",
    category: "seizure_neuro",
    extraCategories: ["gi_distress"],
    answers: {},
    vitals: EMPTY_VITALS,
    temperatureC: 38.6,
    restingRR: 22,
    hasMedia: false,
    aiSuggestedFallbackDomains: [],
    aiSuggestedFallbackQuestionIds: [],
  });
  assert.equal(vagueWithAiCategories.triggered, true);
  assert.equal(vagueWithAiCategories.layer, "vague");
  assert.deepEqual(vagueWithAiCategories.detectedDomains, []);
  assert.deepEqual(vagueWithAiCategories.extraQuestionIds, []);

  const vagueAiCatUnanswered = evaluateTriageRuleEngine({
    pet: DOG_ODI,
    activeMeds: [],
    symptomText: "今天狀態怪怪的",
    category: "seizure_neuro",
    extraCategories: ["gi_distress"],
    answers: {},
    vitals: EMPTY_VITALS,
    temperatureC: 38.6,
    restingRR: 22,
    hasMedia: false,
    aiSuggestedFallbackDomains: [],
    aiSuggestedFallbackQuestionIds: [],
  });
  assert.equal(vagueAiCatUnanswered.level, "amber");

  const vagueAiCatAllNo = evaluateTriageRuleEngine({
    pet: DOG_ODI,
    activeMeds: [],
    symptomText: "今天狀態怪怪的",
    category: "seizure_neuro",
    extraCategories: ["gi_distress"],
    answers: {},
    vitals: EMPTY_VITALS,
    temperatureC: 38.6,
    restingRR: 22,
    hasMedia: false,
    fallbackSelectedDomains: ["urinary"],
    fallbackAnswers: { q_anuria: "no" },
    aiSuggestedFallbackDomains: [],
    aiSuggestedFallbackQuestionIds: [],
  });
  assert.equal(vagueAiCatAllNo.level, "green");

  const vagueAiCatYes = evaluateTriageRuleEngine({
    pet: DOG_ODI,
    activeMeds: [],
    symptomText: "今天狀態怪怪的",
    category: "seizure_neuro",
    extraCategories: ["gi_distress"],
    answers: {},
    vitals: EMPTY_VITALS,
    temperatureC: 38.6,
    restingRR: 22,
    hasMedia: false,
    fallbackSelectedDomains: ["urinary"],
    fallbackAnswers: { q_anuria: "yes" },
    aiSuggestedFallbackDomains: [],
    aiSuggestedFallbackQuestionIds: [],
  });
  assert.equal(vagueAiCatYes.level, "red");

  // AI auto-filling category: "other" still shows the vague picker and never downgrades amber
  const vagueWithAiOther = detectFallbackFollowUpNeed({
    pet: DOG_ODI,
    activeMeds: [],
    symptomText: "今天狀態怪怪的",
    category: "other",
    answers: {},
    vitals: EMPTY_VITALS,
    temperatureC: 38.6,
    restingRR: 22,
    hasMedia: false,
    aiSuggestedFallbackDomains: [],
    aiSuggestedFallbackQuestionIds: [],
  });
  assert.equal(vagueWithAiOther.triggered, true);
  assert.equal(vagueWithAiOther.layer, "vague");

  const vagueWithAiOtherYes = evaluateTriageRuleEngine({
    pet: DOG_ODI,
    activeMeds: [],
    symptomText: "今天狀態怪怪的",
    category: "other",
    answers: {},
    vitals: EMPTY_VITALS,
    temperatureC: 38.6,
    restingRR: 22,
    hasMedia: false,
    fallbackSelectedDomains: ["urinary"],
    fallbackAnswers: { q_anuria: "yes" },
  });
  assert.equal(vagueWithAiOtherYes.level, "red");

  const vagueWithAiOtherAllNo = evaluateTriageRuleEngine({
    pet: DOG_ODI,
    activeMeds: [],
    symptomText: "今天狀態怪怪的",
    category: "other",
    answers: {},
    vitals: EMPTY_VITALS,
    temperatureC: 38.6,
    restingRR: 22,
    hasMedia: false,
    fallbackSelectedDomains: ["urinary"],
    fallbackAnswers: { q_anuria: "no" },
  });
  assert.equal(vagueWithAiOtherAllNo.level, "amber");

  // confirm_pet also stays confirm_pet when AI guesses a clinical category
  const confirmWithAiCat = detectFallbackFollowUpNeed({
    pet: DOG_ODI,
    activeMeds: [],
    symptomText: "湯瑪士小火車",
    category: "gi_distress",
    answers: {},
    vitals: EMPTY_VITALS,
    temperatureC: 38.6,
    restingRR: 22,
    hasMedia: false,
    aiSuggestedFallbackDomains: [],
    aiSuggestedFallbackQuestionIds: [],
  });
  assert.equal(confirmWithAiCat.triggered, true);
  assert.equal(confirmWithAiCat.layer, "confirm_pet");

  // 6) Owner manually selecting a category (manualCategories) IS respected by layered fallback
  const manualOverride = detectFallbackFollowUpNeed({
    pet: DOG_ODI,
    activeMeds: [],
    symptomText: "今天狀態怪怪的",
    category: "urinary",
    manualCategories: ["urinary"],
    answers: {},
    vitals: EMPTY_VITALS,
    temperatureC: 38.6,
    restingRR: 22,
    hasMedia: false,
  });
  assert.equal(manualOverride.triggered, true);
  assert.equal(manualOverride.layer, "categorized");
  assert.deepEqual(manualOverride.detectedDomains, ["urinary"]);
});


test("round9: AI precheck that turns the pre-fallback result amber must not hide fallback questions", () => {
  const pudding = INITIAL_PETS.find((p) => p.name === "布丁")!;
  const mochi = INITIAL_PETS.find((p) => p.name === "麻糬")!;

  const w037 = "淚一直掉，其實是兩邊臉頰腫到眼皮闔上";
  const ruleCats = detectCategories(w037);
  const ruleInput = {
    pet: pudding,
    activeMeds: [],
    symptomText: w037,
    category: ruleCats[0] || "general",
    extraCategories: ruleCats.slice(1),
    answers: {},
    vitals: EMPTY_VITALS,
    hasMedia: false,
    manualCategories: [] as TriageCategory[],
  };
  const ruleFb = detectFallbackFollowUpNeed(ruleInput);
  assert.equal(ruleFb.triggered, true);
  assert.equal(ruleFb.layer, "categorized");
  const ruleQs = getFallbackQuestionsForSelection(ruleFb.detectedDomains, ruleFb.extraQuestionIds).map((q) => q.id);
  assert.ok(ruleQs.includes("q_face_swell"));

  const aiInput = {
    ...ruleInput,
    category: "derm_allergy" as TriageCategory,
    extraCategories: ["eye" as TriageCategory],
    answers: { allergyScope: ["急性臉部腫脹／全身蕁麻疹"] },
    aiPrecheckedAnswers: { allergyScope: ["急性臉部腫脹／全身蕁麻疹"] },
    categoriesFilledByAi: true,
    aiSuggestedFallbackQuestionIds: ["q_face_swell"],
  };
  const aiFb = detectFallbackFollowUpNeed(aiInput);
  assert.equal(aiFb.triggered, true);
  assert.equal(aiFb.layer, "categorized");
  const aiQs = getFallbackQuestionsForSelection(aiFb.detectedDomains, aiFb.extraQuestionIds).map((q) => q.id);
  assert.ok(aiQs.includes("q_face_swell"), "W037 should keep q_face_swell");
  for (const q of ruleQs) assert.ok(aiQs.includes(q), "rule question disappeared: " + q);

  const unanswered = evaluateTriageRuleEngine(aiInput);
  assert.equal(unanswered.level, "amber");
  const yes = evaluateTriageRuleEngine({ ...aiInput, fallbackAnswers: { q_face_swell: "yes" } });
  assert.equal(yes.level, "red");
  const allNoAnswers: Record<string, "no"> = {};
  for (const q of aiQs) allNoAnswers[q] = "no";
  const allNo = evaluateTriageRuleEngine({ ...aiInput, fallbackAnswers: allNoAnswers });
  assert.equal(allNo.level, "amber");

  // Same precheck without AI origin is an owner/manual selection and must keep the old behavior.
  const manualSame = detectFallbackFollowUpNeed({
    ...aiInput,
    aiPrecheckedAnswers: undefined,
    categoriesFilledByAi: false,
  });
  assert.equal(manualSame.triggered, false);

  // Senior cat + unrelated mild AI precheck hid confirm_pet. It must come back.
  const gasp = "he is gasping and cannot get air";
  const gaspRuleCats = detectCategories(gasp);
  const gaspRule = detectFallbackFollowUpNeed({
    pet: mochi,
    activeMeds: [],
    symptomText: gasp,
    category: gaspRuleCats[0] || "general",
    extraCategories: gaspRuleCats.slice(1),
    answers: {},
    vitals: EMPTY_VITALS,
    hasMedia: false,
    manualCategories: [],
  });
  assert.equal(gaspRule.layer, "confirm_pet");
  const gaspAi = {
    pet: mochi,
    activeMeds: [],
    symptomText: gasp,
    category: "derm_allergy" as TriageCategory,
    extraCategories: [] as TriageCategory[],
    answers: { allergyScope: ["局部皮膚紅疹／腫塊"] },
    vitals: EMPTY_VITALS,
    hasMedia: false,
    manualCategories: [] as TriageCategory[],
    aiPrecheckedAnswers: { allergyScope: ["局部皮膚紅疹／腫塊"] },
    categoriesFilledByAi: true,
  };
  const gaspFb = detectFallbackFollowUpNeed(gaspAi);
  assert.equal(gaspFb.triggered, true);
  assert.equal(gaspFb.layer, "confirm_pet");
  const gaspEval = evaluateTriageRuleEngine(gaspAi);
  assert.notEqual(gaspEval.level, "green");

  const gaspManual = detectFallbackFollowUpNeed({
    ...gaspAi,
    aiPrecheckedAnswers: undefined,
    categoriesFilledByAi: false,
    manualCategories: ["derm_allergy"],
  });
  assert.equal(gaspManual.triggered, false);

  // Current red result must not reopen fallback.
  const redInput = {
    ...aiInput,
    answers: { allergyScope: ["急性臉部腫脹／全身蕁麻疹"] },
    fallbackAnswers: {},
  };
  const redByAnswer = evaluateTriageRuleEngine({
    ...redInput,
    answers: { ...redInput.answers },
  });
  assert.ok(redByAnswer.level === "amber" || redByAnswer.level === "red");
});
