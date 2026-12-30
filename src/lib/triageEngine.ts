import { TAOYUAN_DEMO_CLINICS } from "../data/demoData.ts";
import { evaluateTriage } from "./triage.ts";
import {
  detectAmbiguousEmergencyMentions,
  detectRound3AmberMentions,
  analyzeLayeredFallback,
  FALLBACK_DOMAIN_SPECS,
  FALLBACK_EMERGENCY_QUESTIONS,
  findUnconfirmedComplaintClauses,
  getFallbackQuestionsForDomains,
  getFallbackQuestionsForSelection,
  MAX_AI_FALLBACK_DOMAINS,
  MAX_AI_FALLBACK_QUESTIONS,
  sanitizeAiFallbackSuggestions,
  type FallbackDomainId,
  type FallbackDomainSpec,
  type FallbackEmergencyAnswer,
  type FallbackEmergencyQuestion,
  type FallbackGuidanceLayer,
  type LayeredFallbackAnalysis,
  detectCategoriesNegationAware,
  extractCriticalTextItems,
  extractRuleCriticalPrechecks,
  hasAffirmativePattern,
  hasHeatstrokeEmergencyText,
  type CriticalTextItem,
} from "./triageTextRules.ts";
export type { CriticalTextItem };
export {
  analyzeLayeredFallback,
  FALLBACK_DOMAIN_SPECS,
  FALLBACK_EMERGENCY_QUESTIONS,
  findUnconfirmedComplaintClauses,
  getFallbackQuestionsForDomains,
  getFallbackQuestionsForSelection,
  MAX_AI_FALLBACK_DOMAINS,
  MAX_AI_FALLBACK_QUESTIONS,
  sanitizeAiFallbackSuggestions,
  type FallbackDomainId,
  type FallbackDomainSpec,
  type FallbackEmergencyAnswer,
  type FallbackEmergencyQuestion,
  type FallbackGuidanceLayer,
  type LayeredFallbackAnalysis,
};
import type {
  Medication,
  PetProfile,
  SoapHandover,
  TriageLevel,
  TriageQuestion,
} from "../types/pet.ts";

export type TriageCategory =
  | "trauma"
  | "paralysis_gait"
  | "seizure_neuro"
  | "respiratory"
  | "hematemesis_bleeding"
  | "foreign_body"
  | "toxin"
  | "urinary"
  | "eye"
  | "gi_distress"
  | "reproductive"
  | "derm_allergy"
  | "other"
  | "general";

export interface VitalSignsSelection {
  mentation: string[];
  breathing: string[];
  mucousMembrane: string[];
  painResponse: string[];
  appetite: string[];
}

export function asList(value: string | string[] | undefined | null): string[] {
  if (!value) return [];
  return (Array.isArray(value) ? value : [value]).filter(Boolean);
}

export interface QuickSymptomChip {
  id: string;
  label: string;
  template: string;
  category: TriageCategory;
  urgentTag?: boolean;
}

export const QUICK_SYMPTOM_CHIPS: QuickSymptomChip[] = [
  {
    id: "chip-car-accident",
    label: "車禍／高處墜落／撞擊外傷",
    template: "剛發生車禍撞擊（或高處墜落／嚴重外力撞擊），擔心有深層受傷。",
    category: "trauma",
    urgentTag: true,
  },
  {
    id: "chip-urinary",
    label: "排尿異常／蹲砂盆無尿",
    template: "頻繁進出貓砂盆或廁所，排尿困難或沒有尿液排出。",
    category: "urinary",
    urgentTag: true,
  },
  {
    id: "chip-resp",
    label: "呼吸急促／張口呼吸",
    template: "呼吸明顯變快費力，或出現張口呼吸。",
    category: "respiratory",
    urgentTag: true,
  },
  {
    id: "chip-seizure",
    label: "抽搐／倒地／意識改變",
    template: "出現肢體抽搐、倒地或突然意識呆滯。",
    category: "seizure_neuro",
    urgentTag: true,
  },
  {
    id: "chip-paralysis",
    label: "後肢癱瘓／走路異常",
    template: "突然後腳無力、拖行或無法站立。",
    category: "paralysis_gait",
  },
  {
    id: "chip-bleeding",
    label: "吐血／血便／黑便",
    template: "嘔吐物帶有血色、咖啡渣樣，或排便帶血／呈全黑柏油狀。",
    category: "hematemesis_bleeding",
  },
  {
    id: "chip-toxin",
    label: "誤食毒物／藥物／百合巧克力",
    template: "疑似誤食巧克力、百合花、木糖醇或人類藥物。",
    category: "toxin",
  },
  {
    id: "chip-fb",
    label: "吞入異物（線／骨頭／玩具）",
    template: "疑似吞入線狀物、骨頭、玩具或尖銳異物。",
    category: "foreign_body",
  },
  {
    id: "chip-eye",
    label: "眼部突發紅腫／睜不開",
    template: "眼睛突然緊閉睜不開、明顯紅腫或流淚。",
    category: "eye",
  },
  {
    id: "chip-gi",
    label: "反覆嘔吐／腹瀉／腹脹",
    template: "短時間內多次嘔吐、軟便腹瀉或腹部鼓脹。",
    category: "gi_distress",
  },
  {
    id: "chip-other",
    label: "其他異常狀況",
    template: "",
    category: "other",
  },
];

/**
 * Pure toggle helper for emergency symptom quick buttons:
 * Clicking an unselected chip adds its phrase ONCE; clicking an active chip removes its phrase cleanly.
 * Guarantees zero duplicate text insertion on repeated clicks!
 */
export function toggleQuickSymptomChip(
  currentText: string,
  selectedChipIds: string[],
  chipId: string
): { nextText: string; nextChipIds: string[] } {
  const chip = QUICK_SYMPTOM_CHIPS.find((c) => c.id === chipId);
  if (!chip) return { nextText: currentText, nextChipIds: selectedChipIds };

  const alreadySelected = selectedChipIds.includes(chipId);
  if (alreadySelected) {
    const nextChipIds = selectedChipIds.filter((id) => id !== chipId);
    let cleaned = currentText;
    if (chip.template) {
      cleaned = cleaned.split(chip.template).join(" ").replace(/\s{2,}/g, " ").trim();
    }
    return { nextText: cleaned, nextChipIds };
  }

  const nextChipIds = [...selectedChipIds, chipId];
  if (!chip.template) {
    return { nextText: currentText, nextChipIds };
  }
  if (currentText.includes(chip.template)) {
    return { nextText: currentText, nextChipIds };
  }
  const nextText = currentText.trim()
    ? `${currentText.trim()} ${chip.template}`
    : chip.template;
  return { nextText, nextChipIds };
}

export interface TriageInput {
  pet: PetProfile;
  activeMeds: Medication[];
  symptomText: string;
  otherComplaintNote?: string;
  otherSectionNotes?: Record<string, string>;
  category: TriageCategory;
  extraCategories?: TriageCategory[];
  /** Categories explicitly chosen by the owner (excludes AI auto-filled categories). */
  manualCategories?: TriageCategory[];
  /**
   * Answers prechecked by AI (not deterministic rule prechecks).
   * Used only to decide whether layered fallback is shown. Does not change the scored light by itself.
   */
  aiPrecheckedAnswers?: Record<string, string[]>;
  /** Vitals prechecked by AI (not deterministic rule prechecks). Visibility of fallback only. */
  aiPrecheckedVitals?: Partial<VitalSignsSelection>;
  /**
   * True when the current categories were auto-filled by AI and the owner has not manually changed them.
   * Used only for fallback visibility.
   */
  categoriesFilledByAi?: boolean;
  answers: Record<string, string | string[]>;
  vitals: VitalSignsSelection;
  temperatureC?: number;
  restingRR?: number;
  hasMedia: boolean;
  mediaNote?: string;
  recentChronicSnapshot?: string;
  includeDemoClinics?: boolean;
  eccYesIds?: string[];
  eccToxinIds?: string[];
  labValues?: { code: string; value: number; unit?: string }[];
  contradictionConfirmations?: Record<string, "still_present" | "resolved">;
  fallbackAnswers?: Record<string, FallbackEmergencyAnswer>;
  fallbackSelectedDomains?: FallbackDomainId[];
  fallbackUnsureDomain?: boolean;
  fallbackIsAboutPet?: "yes" | "no";
  aiSuggestedFallbackDomains?: FallbackDomainId[];
  aiSuggestedFallbackQuestionIds?: string[];
  /** Internal: skip Step 7 fallback escalation to inspect pure base rule level. */
  _skipFallback?: boolean;
}

export const EMPTY_VITALS: VitalSignsSelection = {
  mentation: [],
  breathing: [],
  mucousMembrane: [],
  painResponse: [],
  appetite: [],
};

export const ATOMIC_VITAL_QUESTIONS: {
  key: keyof VitalSignsSelection;
  label: string;
  options: { label: string; value: string; risk: number; redFlag?: boolean; catOnlyRedFlag?: boolean; isNormal?: boolean }[];
}[] = [
  {
    key: "mentation",
    label: "意識與精神狀態（可複選）",
    options: [
      { label: "清醒正常", value: "清醒正常", risk: 0, isNormal: true },
      { label: "明顯焦躁不安", value: "明顯焦躁不安", risk: 2 },
      { label: "精神低落／嗜睡", value: "精神低落／嗜睡", risk: 2 },
      { label: "極度虛弱／反應遲鈍", value: "極度虛弱／反應遲鈍", risk: 6, redFlag: true },
      { label: "昏迷／意識喪失", value: "昏迷／意識喪失", risk: 10, redFlag: true },
    ],
  },
  {
    key: "breathing",
    label: "呼吸狀態（可複選）",
    options: [
      { label: "呼吸平穩", value: "呼吸平穩", risk: 0, isNormal: true },
      { label: "呼吸變快／起伏變大", value: "呼吸變快／胸腹起伏變大", risk: 4 },
      { label: "張口呼吸", value: "張口呼吸", risk: 5, catOnlyRedFlag: true },
      { label: "明顯呼吸費力／伸頸喘氣", value: "明顯呼吸費力／伸頸喘氣", risk: 10, redFlag: true },
    ],
  },
  {
    key: "mucousMembrane",
    label: "牙齦／黏膜顏色（可複選）",
    options: [
      { label: "粉紅正常", value: "牙齦粉紅正常", risk: 0, isNormal: true },
      { label: "蒼白／發白", value: "牙齦蒼白發白", risk: 9, redFlag: true },
      { label: "發紫／發藍（發紺）", value: "黏膜發紫發紺", risk: 10, redFlag: true },
      { label: "鮮紅充血或泛黃", value: "黏膜異常充血或泛黃", risk: 6 },
      { label: "未查看／不確定", value: "牙齦未查看", risk: 1 },
    ],
  },
  {
    key: "painResponse",
    label: "疼痛／觸碰反應（可複選）",
    options: [
      { label: "無明顯異常", value: "無明顯疼痛反應", risk: 0, isNormal: true },
      { label: "抗拒觸碰特定部位", value: "抗拒觸碰特定部位", risk: 2 },
      { label: "低鳴／弓背保護腹部", value: "低鳴／弓背保護", risk: 4 },
      { label: "持續哀嚎／劇烈痛苦", value: "持續劇烈哀嚎痛苦", risk: 8, redFlag: true },
    ],
  },
  {
    key: "appetite",
    label: "食慾與飲水（可複選）",
    options: [
      { label: "正常", value: "食慾飲水正常", risk: 0, isNormal: true },
      { label: "食慾減少", value: "食慾減少", risk: 1 },
      { label: "完全拒食／不喝水", value: "完全拒食或不喝水", risk: 3 },
      { label: "尚未到餵食時間", value: "尚未觀察進食", risk: 0 },
    ],
  },
];

export const TRIAGE_PRESET_SCENARIOS = [
  {
    id: "sc-car-accident",
    tag: "車禍創傷紅燈",
    tone: "red" as const,
    label: "車禍擦撞後驚嚇喘氣・外表無明顯大傷口",
    petId: "pet-odi",
    category: "trauma" as const,
    symptomText: "剛散步時遭遇機車車禍擦撞，目前站得起來但一直發抖喘氣，外觀只有後腿小擦傷，擔心有看不見的深層受傷。",
    mediaNote: "後肢擦傷與呼吸起伏 10 秒短片",
  },
  {
    id: "sc-urinary",
    tag: "紅燈示範",
    tone: "red" as const,
    label: "公貓夜間蹲砂盆無尿排出",
    petId: "pet-pudding",
    category: "urinary" as const,
    symptomText: "凌晨 01:30 開始頻繁進出貓砂盆超過 6 次，每次蹲很久但完全沒有尿液結塊，伴隨低鳴與舔舐下腹。",
    mediaNote: "貓砂盆無尿結塊照片 ＋ 12 秒行為短片",
  },
  {
    id: "sc-hypo",
    tag: "慢性病聯動",
    tone: "red" as const,
    label: "糖尿病貓注射後無力搖晃",
    petId: "pet-mochi",
    category: "seizure_neuro" as const,
    symptomText: "早上施打胰島素後中午突然走路搖晃、精神極差、呼喚不太回應。",
    mediaNote: "10 秒步態不穩短片",
  },
  {
    id: "sc-eye",
    tag: "眼科急症",
    tone: "red" as const,
    label: "右眼突發紅腫緊閉流淚",
    petId: "pet-pudding",
    category: "eye" as const,
    symptomText: "剛剛突然抓眼睛，現在右眼完全睜不開、眼白明顯紅腫而且一直流眼淚。",
    mediaNote: "右眼近拍照片（清晰對焦）",
  },
  {
    id: "sc-toxin",
    tag: "毒理高敏",
    tone: "red" as const,
    label: "誤食黑巧克力／百合暴露",
    petId: "pet-odi",
    category: "toxin" as const,
    symptomText: "大約 30 分鐘前偷吃到桌上的黑巧克力，目前還沒吐但很擔心。",
    mediaNote: "包裝成分表照片",
  },
  {
    id: "sc-mild-gi",
    tag: "綠燈示範",
    tone: "green" as const,
    label: "單次吐毛球・活動力如常",
    petId: "pet-pudding",
    category: "gi_distress" as const,
    symptomText: "剛剛吐了一小坨毛球與透明口水，吐完馬上又跑去玩耍也想吃零食。",
    mediaNote: "嘔吐物照片",
  },
];

export const CATEGORY_LABELS: Record<TriageCategory, string> = {
  trauma: "車禍／高處墜樓／創傷外傷評估",
  urinary: "排尿困難／泌尿系統評估",
  respiratory: "呼吸系統急症評估",
  seizure_neuro: "抽搐／意識與平衡異常",
  paralysis_gait: "神經運動異常（癱瘓／步態／肢體無力）",
  hematemesis_bleeding: "吐血／血便／出血評估",
  toxin: "毒物／藥物／危險食物暴露",
  foreign_body: "疑似異物吞食評估",
  eye: "急性眼部異常評估",
  gi_distress: "消化道嘔吐／腹瀉／腹脹評估",
  reproductive: "生殖系統／難產評估",
  derm_allergy: "急性過敏／腫脹／皮膚急症",
  other: "其他主訴／複合特殊狀況",
  general: "一般異常評估",
};

export function detectCategories(text: string): TriageCategory[] {
  return detectCategoriesNegationAware(text) as TriageCategory[];
}

export function detectCategory(text: string): TriageCategory {
  return detectCategories(text)[0];
}

export function getMultiCategoryQuestions(
  categories: TriageCategory[],
  pet: PetProfile
): TriageQuestion[] {
  const seen = new Set<string>();
  const combined: TriageQuestion[] = [];
  for (const cat of categories) {
    for (const q of getDynamicQuestions(cat, pet)) {
      if (!seen.has(q.id)) {
        seen.add(q.id);
        combined.push({ ...q, multiSelect: true, allowOther: true });
      }
    }
  }
  return combined;
}

export function getDynamicQuestions(category: TriageCategory, pet: PetProfile): TriageQuestion[] {
  const durationQ: TriageQuestion = {
    id: "duration",
    question: "症狀大約持續多久了？",
    options: [
      { label: "1 小時內（剛發生）", value: "1 小時內", riskWeight: 1 },
      { label: "1–6 小時", value: "1–6 小時", riskWeight: 2 },
      { label: "6–24 小時", value: "6–24 小時", riskWeight: 3 },
      { label: "超過 24 小時", value: "超過 24 小時", riskWeight: 3 },
      { label: "不確定開始時間", value: "開始時間不確定", riskWeight: 2 },
      { label: "無此狀況（目前無症狀）", value: "無此狀況", riskWeight: 0 },
    ],
  };

  switch (category) {
    case "trauma":
      return [
        {
          id: "traumaMechanism",
          question: "受傷機制與外力狀況（可複選）？",
          options: [
            { label: "車禍撞擊／擦撞（含汽機車，即使外表看似正常）", value: "車禍高能量撞擊", riskWeight: 10 },
            { label: "高處墜樓或重物壓傷", value: "高處墜樓或重物壓傷", riskWeight: 10 },
            { label: "遭其他動物咬傷胸腹部或頸部", value: "胸腹／頸部咬傷", riskWeight: 9 },
            { label: "四肢外傷、跛行或懷疑骨折／脫臼", value: "肢體外傷或疑似骨折", riskWeight: 7 },
            { label: "表層小擦傷或抓傷", value: "表層輕微外傷", riskWeight: 1 },
            { label: "無此狀況（無外傷或撞擊）", value: "無此狀況", riskWeight: 0 },
          ],
        },
        {
          id: "traumaBleeding",
          question: "傷口與體表出血控制狀況（可複選）？",
          options: [
            { label: "外觀無明顯出血，但受撞擊後喘氣／發抖", value: "外觀無大出血但受撞擊需防內出血", riskWeight: 6 },
            { label: "無明顯出血或表淺已止血", value: "無活動性出血", riskWeight: 0 },
            { label: "持續滲血需加壓包紮", value: "持續滲血", riskWeight: 6 },
            { label: "大量噴射或湧出鮮血／傷口深見組織", value: "大量活動性出血或深部創傷", riskWeight: 10 },
          ],
        },
        durationQ,
      ];

    case "paralysis_gait":
      return [
        {
          id: "limbScope",
          question: "受影響的肢體範圍（可複選）？",
          options: [
            { label: "單一肢體不敢著地或跛行", value: "單肢跛行／不負重", riskWeight: 3 },
            { label: "雙後肢無力、拖行或完全癱瘓", value: "雙後肢無力或癱瘓", riskWeight: 8 },
            { label: "四肢皆無力或完全無法起身", value: "四肢癱瘓無法起身", riskWeight: 10 },
            { label: "走路搖晃但四肢仍可交替站立", value: "步態不穩但尚可站立", riskWeight: 5 },
            { label: "無此狀況（四肢行走正常）", value: "無此狀況", riskWeight: 0 },
          ],
        },
        {
          id: "onsetSpeed",
          question: "發生的速度？",
          options: [
            { label: "突然發生（數分鐘至數小時內）", value: "急性突發", riskWeight: 5 },
            { label: "漸進惡化（數天至數週）", value: "漸進惡化", riskWeight: 2 },
            { label: "不確定（剛回家才發現）", value: "發生速度不明", riskWeight: 4 },
            { label: "無此狀況（無異常發生）", value: "無此狀況", riskWeight: 0 },
          ],
        },
        {
          id: "pawPerfusion",
          question: "觸摸癱瘓／異常肢體的肉墊溫度與顏色（周邊循環觀察）？",
          options: [
            { label: "肉墊溫暖、顏色與其他腳一致", value: "肢端溫暖色澤正常", riskWeight: 0 },
            { label: "肉墊明顯冰冷、蒼白或發紫", value: "肢端冰冷／蒼白發紫", riskWeight: 10 },
            { label: "尚未觸摸確認", value: "未檢查肢端溫度", riskWeight: 2 },
          ],
        },
        {
          id: "bladderControl",
          question: "目前的排尿狀態是否受影響？",
          options: [
            { label: "仍可正常自主排尿", value: "排尿正常", riskWeight: 0 },
            { label: "無法排尿或出現漏尿／失禁", value: "排尿困難或失禁", riskWeight: 6 },
            { label: "尚未觀察到排尿", value: "尚未觀察排尿", riskWeight: 1 },
          ],
        },
      ];

    case "seizure_neuro":
      return [
        {
          id: "neuroEvent",
          question: "目前觀察到的神經表現型態（可複選）？",
          options: [
            { label: "正在抽搐中或單次抽搐超過 5 分鐘", value: "持續抽搐超過 5 分鐘", riskWeight: 10 },
            { label: "24 小時內發生 2 次以上抽搐（叢集）", value: "24h 內多次叢集發作", riskWeight: 9 },
            { label: "單次短暫抽搐（<3 分鐘）已停止", value: "單次短暫抽搐已停止", riskWeight: 4 },
            { label: "歪頭、眼球快速左右跳動或原地轉圈", value: "前庭症狀（歪頭／眼震／轉圈）", riskWeight: 5 },
            { label: "突然暈倒或走路搖晃（無抽搐）", value: "突發昏厥或步態搖晃", riskWeight: 7 },
            { label: "無此狀況（無抽搐或神經異常）", value: "無此狀況", riskWeight: 0 },
          ],
        },
        {
          id: "postIctal",
          question: "發作結束後的恢復情況？",
          options: [
            { label: "已完全恢復清醒互動", value: "已恢復清醒", riskWeight: 0 },
            { label: "仍呆滯、撞牆或暫時看不見", value: "發作後意識尚未完全恢復", riskWeight: 5 },
            { label: "發作間隔中完全沒有恢復意識", value: "發作間未恢復意識", riskWeight: 10 },
            { label: "目前仍在持續異常中", value: "持續異常中", riskWeight: 8 },
          ],
        },
        durationQ,
      ];

    case "respiratory":
      return [
        {
          id: "respEffort",
          question: "安靜休息時的胸腹呼吸費力程度（可複選）？",
          options: [
            { label: "胸腹起伏平順，無費力感", value: "休息時起伏平順", riskWeight: 0 },
            { label: "呼吸明顯加快（超過 40 次／分）", value: "休息呼吸急促 >40/分", riskWeight: 6 },
            { label: "腹部用力起伏、伸長脖子或無法趴下休息", value: "嚴重呼吸窘迫姿勢", riskWeight: 10 },
          ],
        },
        {
          id: "respSound",
          question: "是否伴隨異常呼吸音或咳嗽（可複選）？",
          options: [
            { label: "無明顯雜音", value: "無呼吸雜音", riskWeight: 0 },
            { label: "間歇咳嗽（類似清喉嚨或乾咳）", value: "間歇咳嗽", riskWeight: 2 },
            { label: "尖銳吸氣喘鳴音、濕囉音或咳出粉紅泡沫", value: "異常吸氣喘鳴或濕音", riskWeight: 8 },
          ],
        },
        durationQ,
      ];

    case "hematemesis_bleeding":
      return [
        {
          id: "bleedSource",
          question: "出血的來源部位（可複選）？",
          options: [
            { label: "嘔吐物含鮮血或暗紅血塊", value: "嘔吐帶鮮血／血塊", riskWeight: 8 },
            { label: "嘔吐物呈深褐色咖啡渣樣", value: "嘔吐物呈咖啡渣樣", riskWeight: 8 },
            { label: "糞便帶鮮血或呈現瀝青樣全黑便", value: "鮮血便或瀝青樣黑便", riskWeight: 7 },
            { label: "口腔、鼻腔或皮膚出現出血／瘀斑", value: "鼻腔／口腔／體表出血", riskWeight: 7 },
            { label: "無此狀況（無出血）", value: "無此狀況", riskWeight: 0 },
          ],
        },
        {
          id: "bleedVolume",
          question: "出血量與頻率？",
          options: [
            { label: "僅偶爾少量血絲（1 次）", value: "單次少量血絲", riskWeight: 2 },
            { label: "反覆出現 2 次以上或有血塊", value: "反覆出血或含血塊", riskWeight: 7 },
            { label: "大量鮮血或持續流血無法止住", value: "大量或持續性出血", riskWeight: 10 },
            { label: "無此狀況（無出血）", value: "無此狀況", riskWeight: 0 },
          ],
        },
        {
          id: "bleedHistory",
          question: "近期是否曾服用止痛消炎藥（NSAIDs）、類固醇，或有誤食異物／老鼠藥可能？",
          options: [
            { label: "否，完全沒有", value: "無相關用藥或暴露史", riskWeight: 0 },
            { label: "是，近期有服用消炎止痛藥或類固醇", value: "近期有 NSAIDs／類固醇用藥史", riskWeight: 4 },
            { label: "是，高度懷疑接觸老鼠藥或尖銳異物", value: "疑似接觸抗凝血物或尖銳異物", riskWeight: 8 },
            { label: "不確定", value: "暴露史不確定", riskWeight: 2 },
          ],
        },
        durationQ,
      ];

    case "foreign_body":
      return [
        {
          id: "fbType",
          question: "疑似吞入的異物特性（可複選）？",
          options: [
            { label: "尖銳物（碎玻璃、針、尖銳骨頭、魚刺）", value: "尖銳異物", riskWeight: 9 },
            { label: "線狀物（縫衣線、毛線、髮圈、塑膠繩）", value: "線狀異物", riskWeight: 8 },
            { label: "電池、磁鐵、硬幣或化學包", value: "電池／磁鐵／腐蝕性異物", riskWeight: 10 },
            { label: "布料、玩具塊、果核或其他鈍物", value: "一般固體異物", riskWeight: 5 },
            { label: "無此狀況（無異物吞食）", value: "無此狀況", riskWeight: 0 },
          ],
        },
        {
          id: "fbSwallow",
          question: `${pet.name} 目前是否有卡喉、反覆乾嘔或無法吞嚥口水？`,
          options: [
            { label: "是，不斷用爪抓嘴、反覆作嘔或大量流口水", value: "明顯卡喉／無法吞嚥", riskWeight: 9 },
            { label: "偶爾嘔吐但未見卡喉", value: "偶爾嘔吐無卡喉", riskWeight: 4 },
            { label: "目前外觀尚無異常", value: "暫無明顯外顯症狀", riskWeight: 1 },
            { label: "無此狀況（吞嚥正常無卡喉）", value: "無此狀況", riskWeight: 0 },
          ],
        },
        durationQ,
      ];

    case "toxin":
      return [
        {
          id: "toxinClass",
          question: "接觸或誤食的物質分類（可複選）？",
          options: [
            { label: "百合花（貓極危）、防凍液、老鼠藥、殺蟲劑", value: "極高毒性物質暴露", riskWeight: 10 },
            { label: "人類處方藥／成藥（止痛藥、感冒藥、安眠藥）", value: "人類藥物暴露", riskWeight: 9 },
            { label: "黑巧克力、葡萄／葡萄乾、木糖醇、洋蔥大蒜", value: "高風險食物暴露", riskWeight: 8 },
            { label: "毒蛇、蟾蜍或毒蜂螫咬", value: "毒蛇／蟾蜍／毒蟲暴露", riskWeight: 10 },
            { label: "不明物質（成分無法確認）", value: "不明物質暴露", riskWeight: 6 },
            { label: "無此狀況（未接觸毒物或危險食物）", value: "無此狀況", riskWeight: 0 },
          ],
        },
        {
          id: "toxinElapsed",
          question: "距離暴露大約經過多久？",
          options: [
            { label: "2 小時內（急診黃金評估期）", value: "暴露後 2 小時內", riskWeight: 4 },
            { label: "2–6 小時", value: "暴露後 2–6 小時", riskWeight: 3 },
            { label: "超過 6 小時", value: "暴露超過 6 小時", riskWeight: 3 },
            { label: "不確定時間", value: "暴露時間不明", riskWeight: 4 },
            { label: "無此狀況（無暴露）", value: "無此狀況", riskWeight: 0 },
          ],
        },
      ];

    case "urinary":
      return [
        {
          id: "urineVolume",
          question: "目前實際排出的尿量觀察（可複選）？",
          options: [
            { label: "完全沒有尿（空蹲無尿塊）", value: "完全無尿排出", riskWeight: 9 },
            { label: "僅滴出數滴或極小尿塊", value: "僅滴出極少量尿液", riskWeight: 7 },
            { label: "次數變多但每次仍有尿量", value: "頻尿但有尿排出", riskWeight: 3 },
            { label: "多寵家庭不確定有無排尿", value: "不確定是否排尿", riskWeight: 5 },
            { label: "無此狀況（排尿量正常）", value: "無此狀況", riskWeight: 0 },
          ],
        },
        {
          id: "urineColor",
          question: "尿液顏色觀察？",
          options: [
            { label: "淡黃清澈", value: "尿色正常", riskWeight: 0 },
            { label: "粉紅、暗紅或可見血絲血塊", value: "肉眼可見血尿", riskWeight: 5 },
            { label: "未見尿液無法判斷", value: "無尿可判斷色澤", riskWeight: 2 },
          ],
        },
        durationQ,
      ];

    case "eye":
      return [
        {
          id: "eyeAppearance",
          question: "眼球外觀與開閉狀態（可複選）？",
          options: [
            { label: "眼球脫出、穿刺外傷或明顯出血", value: "眼球外傷／脫出／出血", riskWeight: 10 },
            { label: "眼球混濁發白、瞳孔異常放大或突然撞東西", value: "角膜混濁／瞳孔異常／失明", riskWeight: 9 },
            { label: "緊閉睜不開、劇烈瞇眼或眼白劇紅", value: "劇烈瞇眼睜不開／眼白紅腫", riskWeight: 6 },
            { label: "輕微流淚或分泌物，仍可正常睜眼", value: "輕微流淚可正常睜眼", riskWeight: 1 },
            { label: "無此狀況（眼睛外觀正常）", value: "無此狀況", riskWeight: 0 },
          ],
        },
        durationQ,
      ];

    case "gi_distress":
      return [
        {
          id: "giFreq",
          question: "本次嘔吐或腹瀉的觀察次數？",
          options: [
            { label: "僅 1 次", value: "單次發作（1 次）", riskWeight: 0 },
            { label: "2–3 次", value: "反覆 2–3 次", riskWeight: 3 },
            { label: "4 次以上或每小時反覆發作", value: "頻繁發作 4 次以上", riskWeight: 7 },
            { label: "不確定次數", value: "次數不確定", riskWeight: 3 },
          ],
        },
        {
          id: "giWater",
          question: "喝水後的反應？",
          options: [
            { label: "喝水後可留住未吐", value: "可正常喝水未吐", riskWeight: 0 },
            { label: "一喝水就吐出", value: "喝水即吐", riskWeight: 6 },
            { label: "尚未嘗試飲水", value: "尚未飲水", riskWeight: 1 },
          ],
        },
        {
          id: "giAbdomen",
          question: "腹部外觀與乾嘔觀察？",
          options: [
            { label: "腹部柔軟、無反覆空乾嘔", value: "腹部外觀正常", riskWeight: 0 },
            { label: "腹部明顯鼓脹變硬，或反覆空乾嘔吐不出東西", value: "腹部鼓脹／反覆空乾嘔", riskWeight: 10 },
            { label: "不確定", value: "腹部狀態不確定", riskWeight: 2 },
          ],
        },
        durationQ,
      ];

    case "reproductive":
      return [
        {
          id: "reproSign",
          question: "觀察到的生殖系統現象（可複選）？",
          options: [
            { label: "用力陣痛超過 30 分鐘仍無胎兒產出，或產出間距超過 2 小時", value: "疑似難產警戒", riskWeight: 10 },
            { label: "未絕育母犬／母貓陰部流出膿樣、血樣或惡臭分泌物", value: "陰部異常膿血分泌物", riskWeight: 8 },
            { label: "乳腺紅腫熱痛", value: "乳腺局部紅腫", riskWeight: 4 },
            { label: "無此狀況（無生殖或生產異常）", value: "無此狀況", riskWeight: 0 },
          ],
        },
        durationQ,
      ];

    case "derm_allergy":
      return [
        {
          id: "allergyScope",
          question: "腫脹或皮膚變化的範圍（可複選）？",
          options: [
            { label: "臉部、嘴唇、眼皮急速腫脹，或全身冒出大量膨疹", value: "急性臉部腫脹／全身蕁麻疹", riskWeight: 7 },
            { label: "局部小範圍紅疹、抓癢或局部腫塊", value: "局部皮膚紅疹／腫塊", riskWeight: 2 },
            { label: "傷口化膿滲液或明顯異味", value: "局部化膿滲液", riskWeight: 4 },
            { label: "無此狀況（無紅腫過敏）", value: "無此狀況", riskWeight: 0 },
          ],
        },
        durationQ,
      ];

    case "other":
    default:
      return [
        {
          id: "genFreq",
          question: `${pet.name} 這個異常出現的頻率或型態（可複選）？`,
          options: [
            { label: "僅發生 1 次", value: "僅發生 1 次", riskWeight: 0 },
            { label: "2–3 次", value: "發生 2–3 次", riskWeight: 2 },
            { label: "持續存在或反覆超過 3 次", value: "持續存在或超過 3 次", riskWeight: 5 },
            { label: "行為或外觀與平常完全不同", value: "行為或外觀明顯異常", riskWeight: 4 },
            { label: "不確定", value: "次數不確定", riskWeight: 2 },
          ],
        },
        {
          id: "genTrend",
          question: "這段期間的變化趨勢？",
          options: [
            { label: "已逐漸緩解", value: "逐漸緩解", riskWeight: 0 },
            { label: "維持原狀未改善", value: "維持原狀", riskWeight: 2 },
            { label: "明顯持續惡化", value: "明顯惡化", riskWeight: 6 },
          ],
        },
        durationQ,
      ];
  }
}

const NORMAL_QUESTION_OPTION_VALUES = new Set<string>([
  "無此狀況",
  "無活動性出血",
  "尿色正常",
  "休息時起伏平順",
  "無呼吸雜音",
  "已恢復清醒",
  "肢端溫暖色澤正常",
  "排尿正常",
  "無相關用藥或暴露史",
  "可正常喝水未吐",
  "腹部外觀正常",
]);

export function isNormalQuestionOptionValue(optionValue: string): boolean {
  return NORMAL_QUESTION_OPTION_VALUES.has(optionValue);
}

export function isNormalVitalOptionValue(
  key: keyof VitalSignsSelection,
  optionValue: string
): boolean {
  const vq = ATOMIC_VITAL_QUESTIONS.find((q) => q.key === key);
  const opt = vq?.options.find((o) => o.value === optionValue);
  return Boolean(opt?.isNormal);
}

export function toggleExclusiveQuestionOption(
  _questionId: string,
  current: string[],
  optionValue: string,
  _pet?: PetProfile
): string[] {
  if (current.includes(optionValue)) {
    return current.filter((v) => v !== optionValue);
  }
  if (isNormalQuestionOptionValue(optionValue)) {
    return [optionValue];
  }
  return [...current.filter((v) => !isNormalQuestionOptionValue(v)), optionValue];
}

export function toggleExclusiveVitalOption(
  key: keyof VitalSignsSelection,
  current: string[],
  optionValue: string
): string[] {
  if (current.includes(optionValue)) {
    return current.filter((v) => v !== optionValue);
  }
  if (isNormalVitalOptionValue(key, optionValue)) {
    return [optionValue];
  }
  return [...current.filter((v) => !isNormalVitalOptionValue(key, v)), optionValue];
}

export function detectTextSelectionContradictions(input: {
  pet: PetProfile;
  symptomText: string;
  otherComplaintNote?: string;
  otherSectionNotes?: Record<string, string>;
  allCategories: TriageCategory[];
  answers: Record<string, string | string[]>;
  vitals: VitalSignsSelection;
}): CriticalTextItem[] {
  const freeText = [
    input.symptomText || "",
    input.otherComplaintNote || "",
    ...Object.values(input.otherSectionNotes || {}),
  ]
    .map((s) => s.trim())
    .filter(Boolean)
    .join(" ");

  const items = extractCriticalTextItems(input.pet, freeText);
  if (items.length === 0) return [];

  const questions = getMultiCategoryQuestions(input.allCategories, input.pet);
  const contradictions: CriticalTextItem[] = [];

  for (const item of items) {
    let covered = false;

    if (item.vitalKey) {
      const picked = asList(input.vitals[item.vitalKey]);
      const vq = ATOMIC_VITAL_QUESTIONS.find((q) => q.key === item.vitalKey);
      if (picked.includes(item.expectedValue)) {
        covered = true;
      } else if (vq) {
        covered = picked.some((val) => {
          const opt = vq.options.find((o) => o.value === val);
          return Boolean(opt?.redFlag || (opt?.catOnlyRedFlag && input.pet.species === "cat"));
        });
      }
    } else if (item.questionId) {
      if (input.allCategories.includes(item.category as TriageCategory)) {
        const picked = asList(input.answers[item.questionId]);
        const q = questions.find((itemQ) => itemQ.id === item.questionId);
        if (picked.includes(item.expectedValue)) {
          covered = true;
        } else if (q) {
          covered = picked.some((val) => {
            const opt = q.options.find((o) => o.value === val);
            return Boolean(opt && opt.riskWeight >= 8);
          });
        }
      }
    }

    if (!covered) {
      contradictions.push(item);
    }
  }

  return contradictions;
}

interface ResolvedFallbackGuidance extends LayeredFallbackAnalysis {
  aiSuggestedQuestionIds: string[];
}

/**
 * Computes categories eligible for layered fallback domain mapping:
 * ONLY deterministic rule-detected categories from freeText plus owner manually-selected categories.
 * AI auto-filled `input.category` / `input.extraCategories` are excluded so vague / confirm_pet
 * complaints are never forced into categorized whole-domain questions by AI category guesses.
 */
function getRuleAndManualFallbackCategories(
  pet: Pick<PetProfile, "species">,
  freeText: string,
  manualCategories: readonly TriageCategory[] = []
): TriageCategory[] {
  const ruleCats = detectCategories(freeText);
  const ruleCriticalCats = extractRuleCriticalPrechecks(pet, freeText).categories as TriageCategory[];
  const merged = Array.from(
    new Set<TriageCategory>([
      ...ruleCats.filter((c) => c !== "general"),
      ...ruleCriticalCats.filter((c) => c !== "general"),
      ...manualCategories.filter((c) => c !== "general"),
    ])
  );
  return merged.length > 0 ? merged : ["general"];
}

/**
 * Monotonic merge of AI fallback suggestions into deterministic layered fallback analysis.
 * INVARIANTS:
 * - AI can ONLY add specific single questions (`suggestedFallbackQuestionIds`); `suggestedFallbackDomains`
 *   NEVER expands into whole-domain questions.
 * - Re-enforces strict whitelist, deduplication, and hard cap of MAX_AI_FALLBACK_QUESTIONS (3)
 *   NEWLY ADDED questions, preserving AI's input array order before truncation.
 * - Rule-selected questions are NEVER removed and do NOT count toward the 3-question AI addition cap.
 * - NEVER alters "none" or pure-punctuation "unrelated".
 * - NEVER cancels fallback, never answers on the owner's behalf, never downgrades.
 * - When rule layer is "confirm_pet" or "vague" and AI provides >= 1 valid question ID, promotes to
 *   "categorized" showing ONLY those specific AI questions (`detectedDomains` stays `[]`).
 * - When rule layer is "categorized", preserves all rule domains & rule questions and appends up to
 *   MAX_AI_FALLBACK_QUESTIONS newly added AI question IDs.
 * - When AI question suggestions are empty/invalid (even if domains are provided), preserves rule
 *   layer and selections 100%.
 */
function resolveFallbackGuidanceWithAi(
  base: LayeredFallbackAnalysis,
  rawAiDomains: unknown,
  rawAiQuestionIds: unknown
): ResolvedFallbackGuidance {
  if (base.layer === "none" || base.layer === "unrelated") {
    return { ...base, aiSuggestedQuestionIds: [] };
  }

  const ruleQuestionIds = new Set(
    base.layer === "categorized"
      ? getFallbackQuestionsForSelection(base.detectedDomains, base.extraQuestionIds).map((q) => q.id)
      : []
  );

  const { suggestedFallbackQuestionIds: aiAddedQuestionIds } = sanitizeAiFallbackSuggestions(
    rawAiDomains,
    rawAiQuestionIds,
    ruleQuestionIds
  );

  if (aiAddedQuestionIds.length === 0) {
    return { ...base, aiSuggestedQuestionIds: [] };
  }

  if (base.layer === "confirm_pet" || base.layer === "vague") {
    return {
      layer: "categorized",
      unconfirmedClauses: base.unconfirmedClauses,
      detectedDomains: [],
      extraQuestionIds: [...aiAddedQuestionIds],
      aiSuggestedQuestionIds: [...aiAddedQuestionIds],
    };
  }

  // base.layer === "categorized": preserve ALL rule domains & rule questions, append AI single questions
  return {
    layer: "categorized",
    unconfirmedClauses: base.unconfirmedClauses,
    detectedDomains: [...base.detectedDomains],
    extraQuestionIds: [...base.extraQuestionIds, ...aiAddedQuestionIds],
    aiSuggestedQuestionIds: [...aiAddedQuestionIds],
  };
}


function stripAiOnlySelections(
  answers: Record<string, string | string[]>,
  vitals: VitalSignsSelection,
  aiAnswers: Record<string, string[]> | undefined,
  aiVitals: Partial<VitalSignsSelection> | undefined,
  ruleAnswers: Record<string, string[]>,
  ruleVitals: Partial<VitalSignsSelection>
): { answers: Record<string, string | string[]>; vitals: VitalSignsSelection } {
  const nextAnswers: Record<string, string | string[]> = { ...answers };
  if (aiAnswers) {
    for (const [qId, vals] of Object.entries(aiAnswers)) {
      const ruleSet = new Set(ruleAnswers[qId] || []);
      const remove = new Set((vals || []).filter((v) => !ruleSet.has(v)));
      if (remove.size === 0) continue;
      nextAnswers[qId] = asList(nextAnswers[qId]).filter((v) => !remove.has(v));
    }
  }
  const nextVitals: VitalSignsSelection = {
    mentation: [...(vitals.mentation || [])],
    breathing: [...(vitals.breathing || [])],
    mucousMembrane: [...(vitals.mucousMembrane || [])],
    painResponse: [...(vitals.painResponse || [])],
    appetite: [...(vitals.appetite || [])],
  };
  if (aiVitals) {
    for (const key of Object.keys(nextVitals) as (keyof VitalSignsSelection)[]) {
      const ruleSet = new Set(ruleVitals[key] || []);
      const remove = new Set((aiVitals[key] || []).filter((v) => !ruleSet.has(v)));
      if (remove.size === 0) continue;
      nextVitals[key] = (nextVitals[key] || []).filter((v) => !remove.has(v));
    }
  }
  return { answers: nextAnswers, vitals: nextVitals };
}

function fallbackLevelAllowsGuidance(
  level: TriageLevel,
  hasSupplementText: boolean,
  categories: readonly TriageCategory[]
): boolean {
  return level === "green" || (level === "amber" && (hasSupplementText || categories.includes("other")));
}

/**
 * Fallback visibility only.
 * If AI prechecks or AI-filled categories made the pre-fallback result amber and hid fallback,
 * restore fallback when removing those AI effects would have shown it, unless the current result is red.
 * Rule prechecks and owner manual selections are kept in the counterfactual.
 */
function shouldKeepFallbackDespiteAi(
  input: TriageInput,
  currentLevel: TriageLevel,
  currentlyEligible: boolean
): boolean {
  if (currentlyEligible || currentLevel === "red") return currentlyEligible;
  const aiAnswers = input.aiPrecheckedAnswers;
  const aiVitals = input.aiPrecheckedVitals;
  const aiCategories = Boolean(input.categoriesFilledByAi) && (input.manualCategories || []).length === 0;
  const hasAiAnswers = Boolean(aiAnswers && Object.values(aiAnswers).some((v) => (v || []).length > 0));
  const hasAiVitals = Boolean(aiVitals && Object.values(aiVitals).some((v) => (v || []).length > 0));
  if (!aiCategories && !hasAiAnswers && !hasAiVitals) return false;

  const extraOtherLines = [
    (input.otherComplaintNote || "").trim(),
    ...Object.values(input.otherSectionNotes || {}).map((s) => s.trim()),
  ].filter(Boolean);
  const freeText = [input.symptomText || "", ...extraOtherLines].filter(Boolean).join(" ");
  const ruleCritical = extractRuleCriticalPrechecks(input.pet, freeText);
  const stripped = stripAiOnlySelections(
    input.answers || {},
    input.vitals || EMPTY_VITALS,
    aiAnswers,
    aiVitals,
    ruleCritical.precheckedAnswers || {},
    ruleCritical.precheckedVitals || {}
  );
  const ruleCats = getRuleAndManualFallbackCategories(input.pet, freeText, input.manualCategories);
  const counterfactual = evaluateTriageRuleEngine({
    ...input,
    answers: stripped.answers,
    vitals: stripped.vitals,
    category: aiCategories ? (ruleCats[0] || "general") : input.category,
    extraCategories: aiCategories ? ruleCats.slice(1) : input.extraCategories,
    includeDemoClinics: false,
    _skipFallback: true,
    aiPrecheckedAnswers: undefined,
    aiPrecheckedVitals: undefined,
    categoriesFilledByAi: false,
  });
  const cfCategories = aiCategories
    ? ruleCats
    : Array.from(new Set<TriageCategory>([input.category, ...(input.extraCategories || [])]));
  return fallbackLevelAllowsGuidance(
    counterfactual.level,
    extraOtherLines.length > 0,
    cfCategories
  );
}

export function evaluateTriageRuleEngine(input: TriageInput): SoapHandover {
  const {
    pet,
    activeMeds,
    symptomText,
    otherComplaintNote = "",
    otherSectionNotes = {},
    category,
    extraCategories = [],
    manualCategories = [],
    answers,
    vitals,
    temperatureC,
    restingRR,
    hasMedia,
    mediaNote,
    recentChronicSnapshot,
    includeDemoClinics = false,
    eccYesIds = [],
    eccToxinIds = [],
    labValues = [],
    contradictionConfirmations = {},
    fallbackAnswers = {},
    fallbackSelectedDomains = [],
    fallbackUnsureDomain = false,
    fallbackIsAboutPet,
    aiSuggestedFallbackDomains,
    aiSuggestedFallbackQuestionIds,
    _skipFallback = false,
  } = input;

  const allCategories = Array.from(new Set<TriageCategory>([category, ...extraCategories]));

  let score = 0;
  let hardRedFlag = false;
  const triggerReasons: string[] = [];
  const firstAidWarnings: string[] = [];

  // 1. Score all matched category-specific atomic answers (supports multi-select!)
  const questions = getMultiCategoryQuestions(allCategories, pet);
  for (const q of questions) {
    for (const pickedVal of asList(answers[q.id])) {
      const opt = q.options.find((o) => o.value === pickedVal);
      if (!opt) continue;
      score += opt.riskWeight;
      if (opt.riskWeight >= 8) {
        hardRedFlag = true;
        triggerReasons.push(`高危紅燈條件：${opt.value}`);
      }
    }
  }

  // 1b. Objective numeric vital measurements
  if (typeof temperatureC === "number" && !Number.isNaN(temperatureC)) {
    if (temperatureC >= 40.0 || temperatureC <= 37.0) {
      hardRedFlag = true;
      score += 8;
      triggerReasons.push(`客觀體溫異常紅燈：${temperatureC} ℃（犬貓正常約 38.0–39.2 ℃）`);
    } else if (temperatureC >= 39.5 || temperatureC < 37.5) {
      score += 4;
      triggerReasons.push(`客觀體溫偏離正常：${temperatureC} ℃`);
    }
  }
  if (typeof restingRR === "number" && !Number.isNaN(restingRR)) {
    if (restingRR <= 0) {
      hardRedFlag = true;
      score += 8;
      triggerReasons.push(`休息呼吸次數輸入無效（${restingRR} 次／分）：不可視為正常呼吸，請重新測量確認；若毛孩疑似無呼吸請立即前往 24H 急診`);
    } else if (restingRR >= 45) {
      hardRedFlag = true;
      score += 8;
      triggerReasons.push(`休息呼吸次數過快紅燈：${restingRR} 次／分（正常熟睡通常 <30 次／分）`);
    } else if (restingRR > 32) {
      score += 4;
      triggerReasons.push(`休息呼吸次數偏高：${restingRR} 次／分`);
    }
  }

  // 2. Score each independent Vital Sign row separately
  for (const vq of ATOMIC_VITAL_QUESTIONS) {
    for (const pickedVal of asList(vitals[vq.key])) {
      const opt = vq.options.find((o) => o.value === pickedVal);
      if (!opt) continue;
      score += opt.risk;
      if (opt.redFlag) {
        hardRedFlag = true;
        triggerReasons.push(`生命徵象紅燈：${vq.label.replace(/（.*）/, "")}呈現「${opt.value}」`);
      }
      if (opt.catOnlyRedFlag && pet.species === "cat") {
        hardRedFlag = true;
        score += 6;
        triggerReasons.push("貓咪專屬紅燈條件：貓出現張口呼吸屬高度呼吸窘迫警戒");
      }
    }
  }

  // 3. Syndrome-specific clinical guardrails & safe first-aid rules (negation-aware on free text)
  const extraOtherLines = [
    otherComplaintNote.trim(),
    ...Object.values(otherSectionNotes).map((s) => s.trim()),
  ].filter(Boolean);

  const freeText = [symptomText, ...extraOtherLines].filter(Boolean).join(" ");
  const selectedText = [
    ...Object.values(answers).flatMap((v) => asList(v)),
    ...Object.values(vitals).flatMap((v) => asList(v)),
  ].join(" ");

  const hasSignal = (pattern: RegExp, intrinsicAbsence = false) =>
    pattern.test(selectedText) || hasAffirmativePattern(pattern, freeText, intrinsicAbsence);

  if (allCategories.includes("trauma") || hasSignal(/車禍|车祸|車貨|被(?:車|車子|汽車|機車)撞|撞飛|擦撞|墜樓|坠楼|重物壓傷/)) {
    if (hasSignal(/車禍|车祸|車貨|被(?:車|車子|汽車|機車)撞|撞飛|擦撞|墜樓|坠楼|高能量|重物壓傷/)) {
      hardRedFlag = true;
      triggerReasons.push("高能量創傷紅燈：車禍撞擊或高處墜落即使外表無明顯大傷口，仍可能存在看不見的深層胸腹或頭部受傷風險，須立即由獸醫師檢查");
    }
    firstAidWarnings.push("車禍／外傷搬運請使用硬板、硬紙箱或外出籠平穩水平托起，切勿懸空抱起折彎脊椎。");
    firstAidWarnings.push("因驚嚇疼痛可能反射性咬人，移動前可用毛巾輕柔保護頭部（但呼吸吃力時切勿遮住口鼻）；若有異物刺入切勿自行拔出。");
  }

  if (allCategories.includes("paralysis_gait")) {
    if (hasSignal(/雙後肢無力或癱瘓|四肢癱瘓|肢端冰冷/)) {
      hardRedFlag = true;
      if (pet.species === "cat" && hasSignal(/肢端冰冷/)) {
        triggerReasons.push("貓咪高危紅燈：突發後肢癱瘓合併肢端冰冷／蒼白發紫，須立即急診評估周邊循環與止痛");
      }
      firstAidWarnings.push("移動時請以平穩硬板或雙手托住胸腹與臀部，盡量減少脊椎彎折與劇烈晃動。");
      firstAidWarnings.push("切勿自行餵食未經獸醫師開立之藥物，也不要任意推拿或熱敷患肢。");
    }
  }

  if (allCategories.includes("hematemesis_bleeding")) {
    if (hasSignal(/吐血|咖啡渣|大量|持續|反覆出血|流血不止|血一直流|血流(?:了)?一地|滿地(?:都是)?血/)) {
      hardRedFlag = true;
      firstAidWarnings.push("請先暫停餵食與飲水，切勿自行催吐或餵食牛奶與任何未經醫師指示之藥物。");
      firstAidWarnings.push("請拍照留存嘔吐物或血便色澤與估算量，到院時提供獸醫師參考。");
    }
  }

  if (allCategories.includes("foreign_body")) {
    if (hasSignal(/尖銳|線狀|電池|磁鐵|卡喉|卡在喉嚨|異物哽塞|哽塞|無法吞口水/)) {
      hardRedFlag = true;
      firstAidWarnings.push("切勿自行催吐或拉扯露出口腔／肛門的線狀物，避免造成食道或腸道嚴重撕裂。");
    }
  }

  if (allCategories.includes("urinary") && pet.species === "cat" && pet.sex === "male" && hasSignal(/完全無尿|僅滴出|尿不出|排不出尿/, true)) {
    hardRedFlag = true;
    triggerReasons.push("公貓高危紅燈：反覆排尿困難且無尿或僅滴出數滴");
  }

  if (allCategories.includes("toxin")) {
    firstAidWarnings.push("未經獸醫師指示切勿自行催吐，出發時請攜帶物質外包裝或成分表照片。");
  }

  if (allCategories.includes("eye")) {
    firstAidWarnings.push("請立即配戴頭套防止抓揉眼睛，切勿自行點用先前殘留或未經本次醫師開立之眼藥水。");
  }

  if (allCategories.includes("respiratory") || hasSignal(/張口呼吸|呼吸費力|發紺/)) {
    firstAidWarnings.push("運送途中保持安靜涼爽通風、避免壓迫頸胸，出發前請先電聯確認急診室備有氧氣照護。");
  }

  if (hasHeatstrokeEmergencyText(freeText)) {
    hardRedFlag = true;
    score += 8;
    triggerReasons.push("高溫環境／體溫過高紅燈警戒：高溫暴露合併喘氣、虛弱或體溫異常偏高，須立即降溫並前往 24H 急診");
    firstAidWarnings.push("請立即移至陰涼通風處，以常溫微涼濕毛巾擦拭腳墊與腹部（切勿使用冰水或冰塊直接冰敷），並儘速前往急診。");
  }

  // 3b. Final text-vs-selection contradiction check & ambiguous emergency escalation
  const textContradictions = detectTextSelectionContradictions({
    pet,
    symptomText,
    otherComplaintNote,
    otherSectionNotes,
    allCategories,
    answers,
    vitals,
  });
  const contradictionRecords: string[] = [];
  for (const item of textContradictions) {
    const decision = contradictionConfirmations[item.id];
    if (decision === "resolved") {
      score = Math.max(score, 4);
      triggerReasons.push(
        `主訴原紀錄提及「${item.ownerLabel}」（飼主確認目前已無此狀況），因屬高危警戒徵象，系統維持至少黃燈並建議先電聯動物醫院確認`
      );
      contradictionRecords.push(
        `【文字與勾選差異紀錄】飼主原主訴曾寫到「${item.ownerLabel}」，確認時表示目前已無此狀況。`
      );
    } else if (decision === "still_present") {
      hardRedFlag = true;
      score += 8;
      triggerReasons.push(`飼主確認主訴提及之高危徵象「${item.ownerLabel}」目前仍然存在，依急診規則維持紅燈`);
    } else {
      hardRedFlag = true;
      score += 8;
      triggerReasons.push(
        `主訴文字提及「${item.ownerLabel}」，但檢核選項未勾選或已改選正常；在確認目前是否已無此狀況前，系統維持紅燈急診警戒`
      );
    }
  }

  const ambiguousMentions = [
    ...detectAmbiguousEmergencyMentions(freeText),
    ...detectRound3AmberMentions(freeText),
  ];
  if (ambiguousMentions.length > 0 && !hardRedFlag) {
    score = Math.max(score, 4);
    triggerReasons.push(
      `主訴提及疑似高危狀況（${ambiguousMentions.join("、")}）但敘述尚不明確，系統保守升級至黃燈並請進一步確認`
    );
  }

  // 4. High-risk patient profile modifiers
  const hasDiabetes = pet.chronicConditions.some((c) => c.includes("糖尿病"));
  const hasHypertension = pet.chronicConditions.some((c) => c.includes("高血壓"));

  if (hasDiabetes && hasSignal(/虛弱|搖晃|昏迷|抽搐|呆滯/)) {
    hardRedFlag = true;
    score += 8;
    triggerReasons.push("慢性病史修飾因子：既有內分泌照護史合併神經或意識異常，屬優先急診警戒");
  }
  if (hasHypertension && (allCategories.includes("eye") || hasSignal(/失明|瞳孔異常|抽搐/))) {
    hardRedFlag = true;
    score += 6;
    triggerReasons.push("慢性病史修飾因子：既有心血管／血壓照護史合併急性眼部或神經異常，須立即檢查");
  }
  if (pet.ageYears >= 10 || pet.ageYears < 1) {
    score += 2;
    triggerReasons.push(`高風險族群修飾：${pet.ageYears >= 10 ? "高齡" : "幼齡"}（縮短居家觀察容忍時限）`);
  }

  // 5. Conservative escalation on uncertain answers or custom "other" complaints
  const uncertainCount =
    Object.values(answers).filter((value) => /不確定|不明|未檢查/.test(asList(value).join(" "))).length +
    Object.values(vitals).filter((value) => /未查看|不確定/.test(asList(value).join(" "))).length;
  if (uncertainCount >= 2) {
    score = Math.max(score + 4, 4);
    triggerReasons.push(`安全護欄：共有 ${uncertainCount} 項關鍵資訊不確定，系統自動保守升級建議先電聯或就醫確認`);
  } else if (uncertainCount === 1) {
    score += 2;
    triggerReasons.push("安全護欄：部分關鍵資訊不確定，系統採保守評估原則");
  }
  if (allCategories.includes("other") || extraOtherLines.length > 0) {
    score = Math.max(score, 4);
    triggerReasons.push("其他補充主訴：含自訂未分類臨床觀察，建議至少電聯或門診由獸醫師確認");
  }

  // 6. Textbook ECC Checklist integration
  const ecc = evaluateTriage({
    species: pet.species,
    ageYears: pet.ageYears,
    yesIds: eccYesIds,
    toxinIds: eccToxinIds,
    temperatureC,
    restingRr: restingRR,
    labs: labValues,
  });
  for (const item of ecc.triggered) triggerReasons.push(`${item.id} ${item.ownerText}`);
  for (const tip of ecc.safetyTips) {
    if (!firstAidWarnings.includes(tip)) firstAidWarnings.push(tip);
  }
  if (ecc.level === "red") hardRedFlag = true;
  else if (ecc.level === "yellow") score = Math.max(score, 4);

  let level: TriageLevel = "green";
  if (hardRedFlag || score >= 8) level = "red";
  else if (score >= 4) level = "amber";

  // 7. Layered Fallback Guidance for unrecognized free text on GREEN (or supplement-note / "other"-category AMBER) base result
  const fallbackCategories = getRuleAndManualFallbackCategories(pet, freeText, manualCategories);
  const baseFallbackAnalysis = analyzeLayeredFallback(freeText, fallbackCategories);
  const fallbackAnalysis = resolveFallbackGuidanceWithAi(
    baseFallbackAnalysis,
    aiSuggestedFallbackDomains,
    aiSuggestedFallbackQuestionIds
  );
  const hasSupplementText = extraOtherLines.length > 0;
  const fallbackEligibleNow =
    level === "green" ||
    (level === "amber" && (hasSupplementText || allCategories.includes("other")));
  const fallbackEligible =
    !_skipFallback &&
    fallbackAnalysis.layer !== "none" &&
    (fallbackEligibleNow || shouldKeepFallbackDespiteAi(input, level, fallbackEligibleNow));
  const fallbackRecords: string[] = [];

  if (fallbackEligible) {
    const snippet = fallbackAnalysis.unconfirmedClauses.slice(0, 2).join("；");

    if (fallbackAnalysis.layer === "unrelated") {
      // Pure punctuation / pure symbols only -> prompt rewrite, explicit non-health warning if still submitted
      fallbackRecords.push(
        "【主訴僅含標點或符號提醒】您輸入的內容（「" +
          snippet +
          "」）沒有文字描述，本次分級僅依您勾選的項目計算，不代表已確認健康；若毛孩有不適請重新描述症狀或聯絡動物醫院。"
      );
    } else if (fallbackAnalysis.layer === "confirm_pet" && fallbackIsAboutPet === "no") {
      // Owner explicitly confirmed text is NOT about pet
      fallbackRecords.push(
        "【飼主確認非毛孩狀況】系統詢問「這是在描述毛孩的狀況嗎？」飼主回答「不是」（原文：「" +
          snippet +
          "」），本次分級僅依您勾選的項目計算，不代表已確認健康；若毛孩有不適請重新描述或聯絡動物醫院。"
      );
    } else if (fallbackAnalysis.layer === "confirm_pet" && fallbackIsAboutPet !== "yes") {
      // Unanswered confirm_pet (including UI unanswered, offline fallback, photo+text, LINE direct call) => at least AMBER
      score = Math.max(score, 4);
      level = "amber";
      triggerReasons.push(
        "分層保底保守升級黃燈：主訴（「" +
          snippet +
          "」）系統無法確認是否為毛孩狀況，且飼主尚未回答「這是在描述毛孩的狀況嗎？」，保守升為黃燈並建議確認或聯絡動物醫院"
      );
      fallbackRecords.push(
        "【分層保底引導（待確認是否描述毛孩）】主訴（「" +
          snippet +
          "」）尚未確認是否為毛孩狀況，保守維持至少黃燈。"
      );
    } else {
      // Layer 2 (categorized), Layer 3 (vague), or confirm_pet answered "yes"
      const isCategorized = fallbackAnalysis.layer === "categorized";
      const activeDomainSet = new Set<FallbackDomainId>(
        isCategorized
          ? [...fallbackAnalysis.detectedDomains, ...fallbackSelectedDomains]
          : fallbackSelectedDomains
      );
      const activeDomains = FALLBACK_DOMAIN_SPECS.map((s) => s.id).filter((id) =>
        activeDomainSet.has(id)
      );
      const activeQuestions = getFallbackQuestionsForSelection(
        activeDomains,
        isCategorized ? fallbackAnalysis.extraQuestionIds : []
      );
      const domainLabels = FALLBACK_DOMAIN_SPECS.filter((s) => activeDomainSet.has(s.id)).map(
        (s) => s.label
      );

      const yesLabels = FALLBACK_EMERGENCY_QUESTIONS.filter(
        (q) => fallbackAnswers[q.id] === "yes"
      ).map((q) => q.label);
      const unsureLabels = activeQuestions
        .filter((q) => fallbackAnswers[q.id] === "unsure")
        .map((q) => q.label);
      const unansweredCount = activeQuestions.filter(
        (q) => !fallbackAnswers[q.id]
      ).length;

      if (fallbackAnalysis.layer === "confirm_pet") {
        fallbackRecords.push(
          "【分層保底引導（確認為毛孩狀況）】飼主確認「" +
            snippet +
            "」為毛孩狀況，引導選擇異常方向" +
            (domainLabels.length > 0 ? "（已選：" + domainLabels.join("、") + "）" : "（尚未選定或選「說不上來」）") +
            "。"
        );
      } else if (fallbackAnalysis.layer === "vague") {
        fallbackRecords.push(
          "【分層保底引導（模糊主訴）】主訴描述較模糊（「" +
            snippet +
            "」），引導飼主確認異常方向" +
            (domainLabels.length > 0 ? "（已選：" + domainLabels.join("、") + "）" : "（尚未選定或選「說不上來」）") +
            "。"
        );
      } else {
        const scopeLabel =
          domainLabels.length > 0
            ? domainLabels.join("、")
            : activeQuestions.map((q) => q.label).join("、");
        fallbackRecords.push(
          "【分層保底引導（類別追問）】主訴含系統未完全確認的描述（「" +
            snippet +
            "」），針對相關危險徵兆（" +
            scopeLabel +
            "）追問 " +
            activeQuestions.length +
            " 項。"
        );
      }

      if (fallbackAnalysis.aiSuggestedQuestionIds.length > 0) {
        const questionById = new Map<string, FallbackEmergencyQuestion>();
        for (const q of FALLBACK_EMERGENCY_QUESTIONS) {
          questionById.set(q.id, q);
        }
        const aiSuggestedLabels = fallbackAnalysis.aiSuggestedQuestionIds
          .map((id) => questionById.get(id)?.label)
          .filter((label): label is string => Boolean(label));
        if (aiSuggestedLabels.length > 0) {
          fallbackRecords.push(
            "【AI 建議保底題目】系統依 AI 語意輔助加問：" +
              aiSuggestedLabels.join("、") +
              "（僅供飼主確認，AI 不代答且不直接改燈號）。"
          );
        }
      }

      if (yesLabels.length > 0) {
        hardRedFlag = true;
        score = Math.max(score + 8, 8);
        level = "red";
        triggerReasons.push(
          "急症保底追問紅燈：飼主確認出現「" + yesLabels.join("、") + "」，依急診規則升為紅燈"
        );
        fallbackRecords.push("【急症保底回答】勾選「有」：" + yesLabels.join("、") + "。");
      } else if (
        fallbackUnsureDomain ||
        activeQuestions.length === 0 ||
        unsureLabels.length > 0 ||
        unansweredCount > 0
      ) {
        score = Math.max(score, 4);
        level = "amber";
        const detailParts: string[] = [];
        if (fallbackUnsureDomain) detailParts.push("飼主選擇「說不上來」");
        else if (activeQuestions.length === 0) detailParts.push("尚未選擇異常方向");
        if (unsureLabels.length > 0) detailParts.push("不確定：" + unsureLabels.join("、"));
        if (unansweredCount > 0) detailParts.push("尚未回答 " + unansweredCount + " 項");
        triggerReasons.push(
          "急症保底保守升級黃燈：主訴有系統未完全確認的描述，且相關危險徵兆尚未全數確認為「沒有」（" +
            detailParts.join("；") +
            "），建議先聯絡動物醫院確認"
        );
        fallbackRecords.push("【急症保底回答】" + detailParts.join("；") + "。");
      } else {
        fallbackRecords.push(
          "【急症保底回答】飼主已確認相關共 " +
            activeQuestions.length +
            " 項危險徵兆皆為「沒有」，維持原規則評估結果。"
        );
      }
    }
  } else if (
    level !== "red" &&
    FALLBACK_EMERGENCY_QUESTIONS.some((q) => fallbackAnswers[q.id] === "yes")
  ) {
    const yesLabels = FALLBACK_EMERGENCY_QUESTIONS.filter(
      (q) => fallbackAnswers[q.id] === "yes"
    ).map((q) => q.label);
    hardRedFlag = true;
    score = Math.max(score + 8, 8);
    level = "red";
    triggerReasons.push(
      "急症保底追問紅燈：飼主確認出現「" + yesLabels.join("、") + "」，依急診規則升為紅燈"
    );
    fallbackRecords.push("【急症保底回答】勾選「有」：" + yesLabels.join("、") + "。");
  }

  const actionMap: Record<TriageLevel, { title: string; summary: string; reeval: string }> = {
    red: {
      title: "紅燈行動建議：請立即前往具 24H 急診條件之院所",
      summary:
        "依您勾選的可觀察現象與毛孩背景，已符合高危紅燈行動條件。請先電聯急診院所確認此刻可直接收治後立即出發，切勿等待觀察。",
      reeval: "立即出發（出發前先電聯確認可收治）",
    },
    amber: {
      title: "黃燈行動建議：請盡速預約今日門診或先電聯獸醫院諮詢",
      summary:
        "目前尚未命中立即危及生命之紅燈條件，但存在需獸醫師評估之異常或風險。建議今日內安排就診，或先致電原看診院所確認。",
      reeval: "未來 2–4 小時內密切觀察，惡化即改走紅燈",
    },
    green: {
      title: "綠燈行動建議：可先居家密切觀察並持續記錄",
      summary:
        "目前各項獨立生命徵象與主訴表現尚稱穩定，可先居家觀察並記錄變化。本結果絕非「保證沒事」，若出現下方任一警戒線請立即改走紅燈。",
      reeval: "每 4–6 小時重新檢視一次，超過 24 小時未改善請就診",
    },
  };

  const queryByCat: Record<TriageCategory, string> = {
    trauma: "small animal vehicular blunt trauma stabilization FAST ultrasound triage emergency",
    paralysis_gait:
      pet.species === "cat"
        ? "feline acute hindlimb paralysis aortic thromboembolism emergency"
        : "canine acute paraplegia intervertebral disc disease neurology emergency",
    seizure_neuro: "canine feline status epilepticus cluster seizures ACVIM consensus",
    respiratory: "canine feline acute respiratory distress dyspnea emergency",
    hematemesis_bleeding: "canine feline gastrointestinal hemorrhage hematemesis ulcer management",
    foreign_body: "canine feline gastrointestinal foreign body endoscopy surgery",
    toxin: "small animal toxicosis decontamination emergency management",
    urinary: "feline urethral obstruction emergency triage management",
    eye: "canine feline acute ocular emergency corneal ulcer glaucoma",
    gi_distress: "canine feline acute vomiting gastroenteritis gastric dilatation",
    reproductive: "canine feline dystocia pyometra emergency management",
    derm_allergy: "canine feline acute anaphylaxis angioedema urticaria emergency",
    other: "small animal emergency triage clinical assessment",
    general: "small animal emergency triage stabilization",
  };

  const vitalObservations = ATOMIC_VITAL_QUESTIONS.filter((vq) => asList(vitals[vq.key]).length > 0).map(
    (vq) => `${vq.label.replace(/（.*）/, "")}：${asList(vitals[vq.key]).join("、")}`
  );

  const matchedQIds = new Set(questions.map((q) => q.id));
  const unmappedOtherNotes = Object.entries(otherSectionNotes)
    .filter(([k, v]) => !matchedQIds.has(k) && v?.trim())
    .map(([, v]) => `其他補充觀察：${v.trim()}`);

  const DISPLAY_OBSERVATION_VALUE: Record<string, string> = {
    外觀無大出血但受撞擊需防內出血: "外觀無明顯出血，但受撞擊後喘氣／發抖",
    "近期有 NSAIDs／類固醇用藥史": "近期有消炎鎮痛或免疫調節類用藥史",
  };
  const specificObservations = [
    ...questions
      .filter((q) => asList(answers[q.id]).length > 0 || otherSectionNotes[q.id]?.trim())
      .map((q) => {
        const vals = [
          ...asList(answers[q.id]).map((v) => DISPLAY_OBSERVATION_VALUE[v] || v),
          otherSectionNotes[q.id]?.trim() ? `其他：${otherSectionNotes[q.id].trim()}` : "",
        ].filter(Boolean);
        return `${q.question.replace(/[？?]/g, "").replace(/（可複選）/, "")}：${vals.join("、")}`;
      }),
    ...unmappedOtherNotes,
  ];

  const durationList = asList(answers.duration);
  const fullComplaint = [
    symptomText.trim(),
    otherComplaintNote.trim() ? `【其他主訴補充】${otherComplaintNote.trim()}` : "",
  ]
    .filter(Boolean)
    .join("；");

  const now = new Date();
  const formattedTime = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(
    now.getDate()
  ).padStart(2, "0")} ${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;

  return {
    id: `ho-${Date.now()}`,
    petId: pet.id,
    createdAt: formattedTime,
    level,
    actionTitle: actionMap[level].title,
    actionSummary:
      fallbackEligible && (fallbackAnalysis.layer === "unrelated" || (fallbackAnalysis.layer === "confirm_pet" && fallbackIsAboutPet === "no")) && level === "green"
        ? "您輸入的文字看似與毛孩身體狀況無關，本次評估僅依您勾選的項目計算，不代表已確認健康。若毛孩有不適，請返回重新描述症狀或先聯絡動物醫院。"
        : actionMap[level].summary,
    chiefComplaintTimeline: `${fullComplaint || "未填寫文字描述（依勾選項目檢核）"}${
      durationList.length ? `（持續時間：${durationList.join("、")}）` : ""
    }`,
    otherComplaintNote: otherComplaintNote.trim() || undefined,
    keyObservations: [
      `臨床系統分類（支援複選）：${allCategories.map((c) => CATEGORY_LABELS[c]).join(" ＋ ")}`,
      ...(otherComplaintNote.trim() ? [`其他補充主訴：${otherComplaintNote.trim()}`] : []),
      ...(typeof temperatureC === "number" && !Number.isNaN(temperatureC)
        ? [`客觀量測體溫：${temperatureC} ℃`]
        : []),
      ...(typeof restingRR === "number" && !Number.isNaN(restingRR)
        ? [`休息呼吸次數：${restingRR} 次／分`]
        : []),
      ...specificObservations,
      ...vitalObservations,
      ...contradictionRecords,
      ...fallbackRecords,
      ...triggerReasons,
    ],
    multimodalNote: hasMedia ? mediaNote || "飼主已附加現場照片／短片（待診間檢視）" : undefined,
    authorizedHistory: {
      chronicConditions: pet.chronicConditions.length ? pet.chronicConditions : ["無已知慢性病史"],
      activeMedsSummary: activeMeds.length
        ? activeMeds.map(
            (m) =>
              `${m.name}${m.eyeSide ? ` (${m.eyeSide})` : ""}｜${m.frequencyText}${
                m.logs[0] ? `｜最近給藥 ${m.logs[0].takenAt}` : ""
              }`
          )
        : ["目前無登錄使用中處方藥"],
      allergies: pet.allergies.length ? pet.allergies : ["無已知藥物過敏"],
      recentChronicSnapshot,
    },
    escalationConditions: [
      "呼吸變得費力、貓咪出現張口呼吸，或牙齦轉為蒼白／發紫",
      "出現意識模糊、昏迷、抽搐、大量出血或劇烈疼痛哀嚎",
      "症狀在再評估時間窗內未見緩解或持續惡化",
    ],
    firstAidWarnings: firstAidWarnings.length ? firstAidWarnings : undefined,
    reevalWindow: actionMap[level].reeval,
    recommendedClinics: includeDemoClinics
      ? level === "red"
        ? TAOYUAN_DEMO_CLINICS.filter((c) => c.is24h)
        : TAOYUAN_DEMO_CLINICS
      : [],
    syncedToDiary: false,
    suggestedJournalQuery: queryByCat[category] || queryByCat.general,
  };
}

export function detectFallbackFollowUpNeed(input: TriageInput): {
  triggered: boolean;
  layer: FallbackGuidanceLayer;
  unconfirmedClauses: string[];
  detectedDomains: FallbackDomainId[];
  extraQuestionIds: string[];
  aiSuggestedQuestionIds: string[];
} {
  const extraOtherLines = [
    (input.otherComplaintNote || "").trim(),
    ...Object.values(input.otherSectionNotes || {}).map((s) => s.trim()),
  ].filter(Boolean);
  const freeText = [input.symptomText || "", ...extraOtherLines].filter(Boolean).join(" ");
  const allCategories = Array.from(
    new Set<TriageCategory>([input.category, ...(input.extraCategories || [])])
  );
  const fallbackCategories = getRuleAndManualFallbackCategories(
    input.pet,
    freeText,
    input.manualCategories
  );
  const baseAnalysis = analyzeLayeredFallback(freeText, fallbackCategories);
  if (baseAnalysis.layer === "none") {
    return {
      triggered: false,
      layer: "none",
      unconfirmedClauses: [],
      detectedDomains: [],
      extraQuestionIds: [],
      aiSuggestedQuestionIds: [],
    };
  }
  const analysis = resolveFallbackGuidanceWithAi(
    baseAnalysis,
    input.aiSuggestedFallbackDomains,
    input.aiSuggestedFallbackQuestionIds
  );
  const baseEval = evaluateTriageRuleEngine({
    ...input,
    includeDemoClinics: false,
    _skipFallback: true,
  });
  const eligibleNow =
    baseEval.level === "green" ||
    (baseEval.level === "amber" && (extraOtherLines.length > 0 || allCategories.includes("other")));
  const eligible =
    eligibleNow || shouldKeepFallbackDespiteAi(input, baseEval.level, eligibleNow);
  return {
    triggered: eligible,
    layer: eligible ? analysis.layer : "none",
    unconfirmedClauses: analysis.unconfirmedClauses,
    detectedDomains: analysis.detectedDomains,
    extraQuestionIds: analysis.extraQuestionIds,
    aiSuggestedQuestionIds: eligible ? analysis.aiSuggestedQuestionIds : [],
  };
}
