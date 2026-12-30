import type { PetProfile } from "../types/pet.ts";

export type TriageCategoryId =
  | "trauma"
  | "urinary"
  | "respiratory"
  | "seizure_neuro"
  | "paralysis_gait"
  | "hematemesis_bleeding"
  | "toxin"
  | "foreign_body"
  | "eye"
  | "gi_distress"
  | "reproductive"
  | "derm_allergy"
  | "other"
  | "general";

export interface VitalSignsSelectionLike {
  mentation: string[];
  breathing: string[];
  mucousMembrane: string[];
  painResponse: string[];
  appetite: string[];
}

export type EvidencePolarity = "abnormal" | "normal";

export interface EvidenceRule {
  pattern: RegExp;
  polarity: EvidencePolarity;
  intrinsicAbsence?: boolean;
}

export const DOUBLE_NEG_CHUNK =
  "(?:(?:不是|並非|並不是|才不是|絕不是|決不是|沒有|沒|並未|不會|不算)(?:說)?(?:完全|真的|徹底|全都|都|很|太)?|不(?:完全|真的|徹底)|(?:不能|無法|不)排除)(?:沒有|沒|無|未|不|不會)";

export const SAFE_GAP_3 = `(?:${DOUBLE_NEG_CHUNK}|有沒有|有無|[^，。！？、；沒無未不]){0,3}`;
export const SAFE_GAP_4 = `(?:${DOUBLE_NEG_CHUNK}|有沒有|有無|[^，。！？、；沒無未不]){0,4}`;
export const SAFE_GAP_5 = `(?:${DOUBLE_NEG_CHUNK}|有沒有|有無|[^，。！？、；沒無未不]){0,5}`;
export const SAFE_GAP_6 = `(?:${DOUBLE_NEG_CHUNK}|有沒有|有無|[^，。！？、；沒無未不]){0,6}`;

/**
 * Splits complaint text into independent clauses so negation in one clause
 * ("沒有車禍") NEVER leaks across punctuation or contrastive/conjunctive transitions
 * into a later emergency ("但一直喘", "，牙齦發紫", "而且持續抽搐").
 */
export const CLAUSE_SPLIT_RE =
  /[，,。！？!?;；、\n]+|(?=(?:但是|但|(?<![喘撐躲走活熬受跨透])不過|可是|然而|反而|卻|結果|後來|現在|只是|另外|還有|同時|而且))/;

export const UNCERTAIN_QUERY_PREFIX_RE =
  /(?:(?:不確定|不太確定|不知道|不清楚|看不出來|看不太出來|分不出來|沒辦法確認|無法確認|不能排除|無法排除|不排除)[^，。！？、；沒無未不]{0,4}(?:有沒有|有沒|有無|是否|是不是)?|有沒有|有無|是不是|會不會(?:是)?|(?<!不)可能(?:是)?|懷疑(?:是)?|疑似|好像(?:有點|有)?|似乎(?:有點|有)?)(?:有|在|一直|出現|很|太|吃到|吃了|吃過|吃|吞到|吞了|誤食|接觸|發生)?\s*$/;

export const NORMAL_UNCERTAIN_INNER_RE = /(?:有沒有|有無|是否|是不是|正不正常|會不會)/;

export const DOUBLE_NEG_PREFIX_RE = new RegExp(
  `${DOUBLE_NEG_CHUNK}(?:有|在|一直|出現|明顯|特別|很|太|發生|发生|看到|看見|吃過|吃到|吃了|吃|吞過|吞到|吞了|吞|咬過|咬到|咬|舔過|舔到|舔|服用|誤食|误食|接觸|接触|從|从)?\\s*$`
);

export const AMBIGUOUS_NEG_PREFIX_RE =
  /(?:沒有完全|沒完全|不是完全|並非完全|不完全|好像沒|似乎沒|應該沒|可能沒)(?:有|在|一直|出現|明顯)?\s*$/;

export const SINGLE_NEG_PREFIX_RE =
  /(?:不可能|不太可能|不存在|從來沒有|從來沒|從沒|從未|从来没有|从来没|不曾|未曾|沒有|沒|無|並無|未|未見|並未|不|不會|不是|並非|不算|無明顯|否認|否认)(?:\s*(?:有|在|一直|持續|持续|出現|出现|明顯|特別|很|太|什麼|任何|發生過|发生过|發生|发生|過|过|出|遭受|遭遇|遭到|被|看到|看見|發現|牠|它|他|她|吃過|吃到|吃了|吃|吞過|吞到|吞了|吞下|吞入|吞|咬過|咬到|咬|舔過|舔到|舔|服用過|服用|誤食過|誤食|误食|接觸過|接觸到|接觸|接触|碰過|碰到|碰|摸過|摸到|卡到|從|从|車子|汽车|汽車|轎車|機車|机车|摩托車|摩托车|腳踏車|脚踏车|自行車|自行车|貨車|卡車|公車|計程車|休旅車|一點點|一点点|一點|一点|看起來|看起来|看上去|像))*(?:[^，。！？、；但可而\n]{0,8}(?:或|或是|及|以及|跟|與))?(?:\s*(?:看到|看見|見到|發現|觀察到|注意到)(?:了)?(?:\s*(?:牠|它|他|她))?\s*(?:(?!(?:有|在|出現|明顯|被|任何|什麼|其他|別|另|牠|它))[^，。！？、；但可而沒無未不\s\n]){1,4}(?:\s*(?:有|在|出現))?)?\s*$/;

export const NORMAL_CANCEL_PREFIX_RE =
  /(?:(?:不是|並非|並不是|才不是|絕不是|決不是|不算|沒有|沒|並未)(?:說|很|太|算|完全|真的|徹底)?|不(?:完全|真的|徹底))\s*$/;

const ABSENCE_START_RE = /^(?:完全)?(?:沒有|沒|無|未|無法|不能|不)/;

export function abnormalRule(pattern: RegExp, intrinsicAbsence?: boolean): EvidenceRule {
  return { pattern, polarity: "abnormal", intrinsicAbsence };
}

export function normalRule(pattern: RegExp): EvidenceRule {
  return { pattern, polarity: "normal" };
}

export function splitComplaintClauses(text: string): string[] {
  if (!text || !text.trim()) return [];
  return text
    .split(CLAUSE_SPLIT_RE)
    .map((c) => c.trim())
    .filter(Boolean);
}

export function isAbnormalMatchNegated(
  clause: string,
  matchIndex: number,
  matchText = "",
  intrinsicAbsence = false
): boolean {
  const prefix = clause.slice(Math.max(0, matchIndex - 16), matchIndex);
  if (!prefix) return false;

  // For absence-worded emergencies (e.g. "沒有尿", "無意識", "沒有呼吸"),
  // a single negator immediately before it ("不是沒有尿", "並非無尿") cancels the absence.
  if (intrinsicAbsence || ABSENCE_START_RE.test(matchText)) {
    if (/(?:不是|並非|並不是|才不是|沒有|沒|並非完全|不算)(?:完全|真的|都)?\s*$/.test(prefix)) {
      // "是不是沒有呼吸" / "是否沒有呼吸" is a question, not a denial: uncertainty about a
      // life-threatening absence must never cancel it.
      if (/(?:是不是|是否|有沒有|有無)\s*$/.test(prefix)) return false;
      return true;
    }
    // "沒有出現無尿的狀況", "沒看到無尿": denial of an absence-worded emergency via a perception/occurrence verb.
    if (
      /(?:從來沒有|從未|不曾|未曾|沒有|沒|並無|無|未|並未)(?:有)?\s*(?:出現|出现|看到|看見|發現|发现|發生|发生)(?:過|过)?\s*$/.test(
        prefix
      )
    ) {
      return true;
    }
    return false;
  }

  if (UNCERTAIN_QUERY_PREFIX_RE.test(prefix)) return false;
  if (DOUBLE_NEG_PREFIX_RE.test(prefix)) return false;
  if (AMBIGUOUS_NEG_PREFIX_RE.test(prefix)) return false;
  if (!SINGLE_NEG_PREFIX_RE.test(prefix)) return false;
  // "好像沒有看到布丁張口呼吸": a hedge before the denial keeps it uncertain, not a clean denial.
  const negStart = prefix.search(
    /(?:從來沒有|從來沒|從沒|從未|不曾|未曾|沒有|沒|無|並無|未|並未|不|不會|不是|並非|不算|否認)(?:(?!(?:但是|但|不過|可是|然而|反而|卻)).)*$/
  );
  if (negStart > 0 && /(?:好像|似乎|應該|可能|大概|也許|或許)\s*$/.test(prefix.slice(0, negStart))) return false;
  return true;
}

export function isNormalMatchCancelled(
  clause: string,
  matchIndex: number,
  matchText: string
): boolean {
  if (NORMAL_UNCERTAIN_INNER_RE.test(matchText)) return true;
  const prefix = clause.slice(Math.max(0, matchIndex - 16), matchIndex);
  if (!prefix) return false;
  if ((matchText.startsWith("沒有") || matchText.startsWith("沒")) && prefix.endsWith("有")) {
    return true;
  }
  if (UNCERTAIN_QUERY_PREFIX_RE.test(prefix)) return true;
  return NORMAL_CANCEL_PREFIX_RE.test(prefix);
}

export function matchesEvidenceWithNegation(rule: EvidenceRule, complaintText: string): boolean {
  if (!complaintText || !complaintText.trim()) return false;
  const clauses = splitComplaintClauses(complaintText);
  const baseFlags = rule.pattern.flags.replace(/g/g, "");
  const globalRe = new RegExp(rule.pattern.source, `${baseFlags}g`);

  for (const clause of clauses) {
    globalRe.lastIndex = 0;
    let match: RegExpExecArray | null;
    while ((match = globalRe.exec(clause)) !== null) {
      if (match[0].length === 0) {
        globalRe.lastIndex += 1;
        continue;
      }
      if (rule.polarity === "normal") {
        if (!isNormalMatchCancelled(clause, match.index, match[0])) return true;
      } else {
        if (!isAbnormalMatchNegated(clause, match.index, match[0], rule.intrinsicAbsence)) {
          return true;
        }
      }
    }
  }
  return false;
}

export function hasAffirmativePattern(
  pattern: RegExp,
  text: string,
  intrinsicAbsence = false
): boolean {
  return matchesEvidenceWithNegation({ pattern, polarity: "abnormal", intrinsicAbsence }, text);
}

/**
 * Shared heatstroke / severe hyperthermia text detector.
 * Owner-facing messages NEVER display diagnostic disease names.
 */
export const HEATSTROKE_TEXT_RE =
  /中暑|熱衰竭|熱傷害|热射病|(?:大熱天|高溫|炎熱|烈日|大太陽|太陽下|曬太陽|悶熱|車內|車裡|車上|關在車)[^，。！？；\n]{0,18}(?:喘|呼吸|倒地|虛弱|無力|昏|吐|舌頭|燙|發熱|流口水)|體溫\s*(?:4[0-3](?:\.\d+)?|39\.[89])\s*(?:度|℃|°c|c)?/i;

export function hasHeatstrokeEmergencyText(text: string): boolean {
  return (
    hasAffirmativePattern(HEATSTROKE_TEXT_RE, text) || hasOralHeatCollapseEvidence(text) || hasR3HeatEvidence(text)
  );
}

/**
 * Detects emergency keywords whose phrasing is uncertain/ambiguous
 * (e.g. "會不會是中毒？", "不能排除沒有中毒", "不確定有沒有抽搐") so the engine
 * escalates to at least AMBER and asks for confirmation instead of returning GREEN.
 */
const AMBIGUOUS_EMERGENCY_STEMS: { label: string; stem: RegExp }[] = [
  { label: "疑似誤食危險物質", stem: /中毒|毒物|老鼠藥|滅鼠藥|殺鼠劑|防凍液|百合|巧克力|巧克立|葡萄/ },
  { label: "疑似抽搐或意識異常", stem: /抽搐|抽畜|抽筋|癲癇|昏迷|叫不醒|無意識/ },
  { label: "疑似嚴重呼吸異常", stem: /張口呼吸|喘不過氣|呼吸困難|停止呼吸/ },
  { label: "疑似大量出血", stem: /大出血|大量出血|吐血|流血不止|血一直流/ },
  { label: "疑似嚴重外傷或墜落", stem: /車禍|被車撞|墜樓|高處掉下/ },
  { label: "疑似異物卡喉", stem: /異物哽塞|卡喉|卡在喉嚨|無法吞嚥/ },
  { label: "疑似嚴重排尿異常", stem: /完全無尿|尿不出來/ },
  { label: "疑似高溫環境或體溫過高不適", stem: /中暑|熱衰竭/ },
];

export function detectAmbiguousEmergencyMentions(text: string): string[] {
  if (!text || !text.trim()) return [];
  const clauses = splitComplaintClauses(text);
  const found: string[] = [];

  for (const { label, stem } of AMBIGUOUS_EMERGENCY_STEMS) {
    const globalRe = new RegExp(stem.source, "gi");
    let matched = false;
    for (const clause of clauses) {
      globalRe.lastIndex = 0;
      let m: RegExpExecArray | null;
      while ((m = globalRe.exec(clause)) !== null) {
        if (m[0].length === 0) {
          globalRe.lastIndex += 1;
          continue;
        }
        const prefix = clause.slice(Math.max(0, m.index - 16), m.index);
        const isQuestionOrUncertain =
          UNCERTAIN_QUERY_PREFIX_RE.test(prefix) ||
          AMBIGUOUS_NEG_PREFIX_RE.test(prefix) ||
          DOUBLE_NEG_PREFIX_RE.test(prefix) ||
          /[？?]$/.test(clause);
        const isCleanSingleDenial =
          !DOUBLE_NEG_PREFIX_RE.test(prefix) &&
          !UNCERTAIN_QUERY_PREFIX_RE.test(prefix) &&
          !AMBIGUOUS_NEG_PREFIX_RE.test(prefix) &&
          SINGLE_NEG_PREFIX_RE.test(prefix);
        if (isQuestionOrUncertain && !isCleanSingleDenial) {
          matched = true;
          break;
        }
      }
      if (matched) break;
    }
    if (matched) found.push(label);
  }
  return found;
}

/**
 * Shared negation-aware category detector used across classification, early banner,
 * pre-checking, and final rule-engine evaluation.
 */
export function detectCategoriesNegationAware(text: string): TriageCategoryId[] {
  if (!text || !text.trim()) return ["general"];
  const lower = text.toLowerCase();
  const matched: TriageCategoryId[] = [];

  if (
    hasAffirmativePattern(
      /車禍|车祸|車貨|被(?:車|車子|汽車|機車|摩托車|貨車|卡車|公車|計程車)撞|被车撞|撞飛|輾過|擦撞|汽機車|汽机车|汽車|汽车|機車|机车|墜樓|坠楼|高處墜落|高处坠落|高處摔|高处摔|高處掉|高处掉|(?:從|从)[^，。！？、；]{0,6}(?:陽台|陽臺|阳台|樓上|楼上|窗戶|窗户|窗台|窗臺|窗邊|窗边|頂樓|顶楼|屋頂|屋顶|高處|高处|高樓|高楼|樓梯|楼梯|貓跳台|猫跳台|\d+[樓楼]|[二三四五六七八九十兩两][樓楼])[^，。！？、；]{0,4}(?:掉|摔|跌|墜|坠)|(?:陽台|陽臺|阳台|樓上|楼上|窗戶|窗户|窗台|窗臺|窗邊|窗边|頂樓|顶楼|屋頂|屋顶|高處|高处|高樓|高楼|貓跳台|猫跳台|\d+[樓楼]|[二三四五六七八九十兩两][樓楼])[^。！？；]{0,8}(?:掉下|摔下|跌下|跌落|摔落|墜落|坠落)|摔下[樓楼]|掉下[樓楼]|跌下[樓楼]|撞到車|撞到车|咬傷|咬伤|骨折|大傷口|大伤口|燙傷|烫伤|燒傷|烧伤|壓傷|压伤|外傷|外伤/,
      lower
    )
  ) {
    matched.push("trauma");
  }

  if (
    hasAffirmativePattern(
      /癱瘓|癱|後腳|後肢|前腳|前肢|(?:後腿|前腿)[^，。！？、；]{0,6}(?:無力|沒力|使不上力|站不起|撐不起|拖|癱|軟|不能動|動不了|不會動|不能走|走不了|無法走|不負重|抬不起|跛|瘸)|拖腳|拖著走|用拖的|拖行|無法站|站不起|站不穩|跛|瘸|不能走|走不動|軟腳|腿軟|脊椎|背痛/,
      lower
    )
  ) {
    matched.push("paralysis_gait");
  }

  if (
    hasAffirmativePattern(
      /抽搐|抽畜|抽動|痙攣|癲癇|發作|不停(?:地|的)?抽|昏倒|昏厥|昏迷|昏過去|暈倒|暈過去|叫不醒|搖不醒|搖都不醒|失去意識|沒意識|無意識|无意识|沒有意識|意識喪失|不省人事|倒地不起|歪頭|斜頸|眼球震顫|眼震|轉圈|呆滯|抽筋|無力搖晃|搖晃/,
      lower
    )
  ) {
    matched.push("seizure_neuro");
  }

  if (
    hasAffirmativePattern(
      /喘|張口|张口|張開嘴|张开嘴|open\s*mouth|呼吸(?:快|急促|費力|困難|吃力|變快|停止|音)|(?:沒|沒有)呼吸(?!(?:急促|困難|費力|吃力|變快|快|雜音|異常|不順|很喘|喘|窘迫|音|問題|次數))|停止呼吸|舌頭.{0,4}(?:發紫|發白|變紫|變白|蒼白)|牙肉.{0,4}(?:紫|白|蒼白)|牙齦.{0,4}(?:發紫|發白|變紫|變白|蒼白)|發紺|發紫|胸腹|窒息|嗆到|咳|哮鳴|中暑|熱衰竭/,
      lower
    ) ||
    hasHeatstrokeEmergencyText(text)
  ) {
    matched.push("respiratory");
  }

  if (
    hasAffirmativePattern(
      /吐血|咳血|咖啡渣|血便|黑便|柏油|大出血|流血|出血|血流|滿地(?:都是)?血|止不住血|流鼻血|血塊|瘀斑|瘀血/,
      lower
    )
  ) {
    matched.push("hematemesis_bleeding");
  }

  if (
    hasAffirmativePattern(
      /異物|异物|吞了|吞入|吞下|吃進|吃进|咬斷|咬断|釣魚線|钓鱼线|魚線|鱼线|牙線|牙线|耳機線|耳机线|充電線|充电线|電線|电线|毛線|毛线|縫衣線|缝衣线|縫線|缝线|線頭|线头|線狀|线状|髮圈|发圈|橡皮筋|繩|绳|玩具|布塊|布块|襪子|袜子|塑膠|塑料|骨頭|骨头|魚刺|鱼刺|針|针|玻璃|電池|电池|磁鐵|磁铁|卡喉|卡在喉嚨|卡東西|哽塞|噎到|噎住|無法吞口水|無法吞嚥/,
      lower
    )
  ) {
    matched.push("foreign_body");
  }

  if (
    hasAffirmativePattern(
      /百合|巧克力|巧克立|葡萄|藥|药|止痛|普拿疼|布洛芬|退燒|退烧|感冒|安眠|殺蟲|杀虫|誤食|误食|清潔劑|清洁剂|中毒|洋蔥|洋葱|大蒜|木糖醇|防凍液|防冻液|老鼠藥|老鼠药|滅鼠藥|灭鼠药|殺鼠劑|杀鼠剂|鼠藥|鼠药|農藥|农药|精油|咖啡|葡萄乾|葡萄干/,
      lower
    )
  ) {
    matched.push("toxin");
  }

  if (
    hasAffirmativePattern(
      /尿不出|排不出尿|擠不出尿|上不出尿|無尿|完全沒有尿(?!(?:血|不出))|沒(?:有)?尿(?!(?:血|不出))|砂盆|蹲|血尿|滴尿|膀胱|憋尿|頻尿|一直.{0,6}尿|上廁所尿/,
      lower
    )
  ) {
    matched.push("urinary");
  }

  if (
    hasAffirmativePattern(
      /眼球|眼白|睜不開|流淚|瞇眼|白濁|角膜|瞳孔|失明|看不見|撞到東西|眼睛.{0,5}(?:紅|腫|痛|流|傷|掉|凸|突|出血|破|白)/,
      lower
    )
  ) {
    matched.push("eye");
  }

  if (
    hasAffirmativePattern(
      /生產|難產|分娩|懷孕|生小孩|生寶寶|生小狗|生小貓|待產|臨盆|破水|陰部|流膿|子宮|乳腺/,
      lower
    )
  ) {
    matched.push("reproductive");
  }

  if (
    hasAffirmativePattern(
      /臉腫|眼皮腫|臉.{0,8}腫|眼皮.{0,8}腫|嘴唇.{0,6}腫|腫成|水腫|過敏|蕁麻疹|腫起來|紅疹|腫塊|化膿|蜂螫|蚊蟲咬/,
      lower
    )
  ) {
    matched.push("derm_allergy");
  }

  if (
    hasAffirmativePattern(
      /吐|嘔|乾嘔|胃扭轉|胃翻轉|gdv|拉肚子|軟便|偏軟.{0,4}便|稀便|拉稀|水便|腹瀉|水瀉|脹氣|肚子大|肚子脹|腹脹/,
      lower
    )
  ) {
    matched.push("gi_distress");
  }

  return matched.length ? matched : ["general"];
}

/**
 * Deterministic evidence-grounding rules for EVERY pre-checkable option value across
 * ATOMIC_VITAL_QUESTIONS and getDynamicQuestions.
 */
export const PRECHECK_EVIDENCE_RULES: Record<string, EvidenceRule> = {
  // === ATOMIC_VITAL_QUESTIONS: mentation ===
  "清醒正常": normalRule(
    new RegExp(`清醒|很有精神|精神${SAFE_GAP_3}(?:正常|很好)|活力${SAFE_GAP_3}(?:正常|如常)|跑去玩`)
  ),
  "明顯焦躁不安": abnormalRule(/焦躁|坐立不安|走來走去|躁動|焦慮不安/),
  "精神低落／嗜睡": abnormalRule(
    new RegExp(
      `精神${SAFE_GAP_3}(?:差|低|不好|不佳|變差)|沒精神|嗜睡|懶洋洋|有點懶|不太想動|不想動|不太動|趴著不動|躺著不動|無精打采`
    )
  ),
  "極度虛弱／反應遲鈍": abnormalRule(
    new RegExp(
      `虛弱|反應遲鈍|叫${SAFE_GAP_4}(?:沒反應|不理|不太理|沒回應|不太回應)|喚${SAFE_GAP_4}不|呆滯|癱軟`
    )
  ),
  "昏迷／意識喪失": abnormalRule(
    new RegExp(
      `昏迷|昏倒|昏厥|暈倒|暈過去|昏過去|叫不醒|叫${SAFE_GAP_4}(?:好久才醒|半天才醒|不醒)|搖不醒|搖都不醒|怎麼搖都不醒|叫不起來|失去意識|沒意識|無意識|无意识|沒有意識|没有意识|意識喪失|完全沒反應|毫無反應|失去知覺|不省人事|倒地不起`
    )
  ),

  // === ATOMIC_VITAL_QUESTIONS: breathing ===
  "呼吸平穩": normalRule(
    new RegExp(`呼吸${SAFE_GAP_5}(?:平穩|正常|平順)|沒有喘|沒喘|不喘`)
  ),
  "呼吸變快／胸腹起伏變大": abnormalRule(
    new RegExp(
      `呼吸${SAFE_GAP_4}(?:快|急促|變快)|胸腹${SAFE_GAP_4}起伏|肚子${SAFE_GAP_4}(?:用力|起伏)|一直喘|喘氣|喘`
    )
  ),
  "張口呼吸": abnormalRule(
    new RegExp(
      `張口呼吸|张口呼吸|張口喘|张口喘|張口|张口|張嘴|张嘴|張著嘴|張開嘴|张开嘴|開嘴喘|开嘴喘|開口呼吸|嘴巴${SAFE_GAP_4}(?:張開|張著|開開|打開|張大)|open\\s*mouth\\s*(?:breath|pant)|breath(?:ing)?\\s+with\\s+(?:an?\\s+)?open\\s+mouth`,
      "i"
    )
  ),
  "明顯呼吸費力／伸頸喘氣": abnormalRule(
    new RegExp(
      `呼吸${SAFE_GAP_4}(?:費力|困難|吃力)|肚子${SAFE_GAP_4}(?:大力|用力)|腹部${SAFE_GAP_4}(?:大力|用力)|伸頸|伸長脖子|喘不過氣|喘不上氣|吸不到氣|喘到不行|喘得很厲害|大口喘|(?:沒|沒有)呼吸(?!(?:急促|困難|費力|吃力|變快|快|雜音|異常|不順|很喘|喘|窘迫|音|問題|次數))|呼吸停止|停止呼吸|安靜(?:躺著|休息)[^，。！？；\n]{0,8}一直喘|休息[^，。！？；\n]{0,10}還(?:是)?一直喘`
    )
  ),

  // === ATOMIC_VITAL_QUESTIONS: mucousMembrane ===
  "牙齦粉紅正常": normalRule(new RegExp(`(?:牙齦|牙肉|齒齦|舌頭|黏膜)${SAFE_GAP_4}(?:粉紅|正常)`)),
  "牙齦蒼白發白": abnormalRule(
    new RegExp(
      `(?:牙齦|牙肉|齒齦|舌頭|嘴唇|黏膜)${SAFE_GAP_6}(?:蒼白|慘白|發白|變白|泛白|很白|偏白|白白|沒血色|無血色|顏色${SAFE_GAP_3}(?:很淡|偏淡|泛白|發白|很白)|很淡|偏淡)`
    )
  ),
  "黏膜發紫發紺": abnormalRule(
    new RegExp(`(?:牙齦|牙肉|齒齦|舌頭|嘴唇|黏膜)${SAFE_GAP_5}(?:發紫|變紫|發藍|變藍|發紺|紫紺|青紫|黑紫|紫|藍|灰暗)|發紫|發藍|發紺|紫紺`)
  ),
  "黏膜異常充血或泛黃": abnormalRule(
    new RegExp(`(?:牙齦|牙肉|齒齦|舌頭|黏膜)${SAFE_GAP_4}(?:充血|鮮紅|泛黃|發黃)|黃疸`)
  ),

  // === ATOMIC_VITAL_QUESTIONS: painResponse ===
  "無明顯疼痛反應": normalRule(/沒有痛|沒痛|無痛|不痛|沒有疼痛/),
  "抗拒觸碰特定部位": abnormalRule(
    new RegExp(`不給碰|不讓碰|抗拒觸碰|一(?:摸|碰)就|(?:摸|碰)${SAFE_GAP_4}(?:叫|縮|咬|痛|躲|閃)`)
  ),
  "低鳴／弓背保護": abnormalRule(
    new RegExp(`低鳴|嗚咽|弓背|護肚|保護腹部|肚子痛|腹痛|舔${SAFE_GAP_3}(?:下腹|肚子)`)
  ),
  "持續劇烈哀嚎痛苦": abnormalRule(
    new RegExp(
      `痛到${SAFE_GAP_4}(?:哀嚎|慘叫|尖叫|哭叫|叫|哭|哀|嚎|吠)|哀嚎|慘叫|尖叫|劇痛|一直(?:叫痛|痛叫|哭叫|慘叫|哀嚎)`
    )
  ),

  // === ATOMIC_VITAL_QUESTIONS: appetite ===
  "食慾飲水正常": normalRule(
    new RegExp(`食慾${SAFE_GAP_3}(?:正常|很好|如常)|會吃|想吃|討吃|討罐|討零食|喝水吃飯`)
  ),
  "食慾減少": abnormalRule(
    new RegExp(`食慾${SAFE_GAP_3}(?:減|差|變差|低|不好)|胃口${SAFE_GAP_3}(?:差|不好)|吃很少|少吃|不愛吃`)
  ),
  "完全拒食或不喝水": abnormalRule(
    /拒食|完全不吃|都不吃|不吃飯|沒吃飯|不喝水|沒喝水|不吃不喝|吃不下|喝不下/
  ),

  // === duration ===
  "1 小時內": abnormalRule(
    /剛剛|剛才|幾分鐘|十幾分鐘|半小時|三十分鐘|30\s*分鐘|15\s*分鐘|不到.{0,3}小時|剛發生|一小時內|1\s*小時內/
  ),
  "1–6 小時": abnormalRule(/(?:[1-6]|一|兩|二|三|四|五|六)\s*(?:個)?小時|半天|從早上到下午/),
  "6–24 小時": abnormalRule(/昨晚|昨天|一整天|半天以上|超過\s*6\s*小時|十幾小時/),
  "超過 24 小時": abnormalRule(/前天|兩天|三天|幾天|超過\s*24\s*小時|超過一天|\d+\s*天/),

  // === trauma ===
  "車禍高能量撞擊": abnormalRule(
    /車禍|车祸|車貨|被(?:車|車子|汽車|機車|摩托車|貨車|卡車|公車|計程車)撞|被车撞|撞飛|輾過|擦撞|汽機車|汽机车|汽車|汽车|機車|机车|撞到車|撞到车/
  ),
  "高處墜樓或重物壓傷": abnormalRule(
    new RegExp(
      `(?:[從从]${SAFE_GAP_4})?(?:高處|高处|陽台|陽臺|阳台|阳臺|露台|露臺|樓上|楼上|窗戶|窗户|窗台|窗臺|窗邊|窗边|頂樓|顶楼|屋頂|屋顶|高樓|高楼|高台|樓梯|楼梯|貓跳台|猫跳台|櫃子|柜子|桌子|空中|半空|\\d+[樓楼]|[二三四五六七八九十兩两][樓楼])${SAFE_GAP_4}(?:掉下|摔下|跌下|跌落|摔落|墜落|坠落|掉|摔|跌|墜|坠)|墜樓|坠楼|墜落|坠落|掉下[樓楼]|摔下[樓楼]|跌下[樓楼]|重物|壓傷|压伤|砸到`
    )
  ),
  "胸腹／頸部咬傷": abnormalRule(/咬傷|咬伤|被狗咬|被貓咬|被猫咬|被咬/),
  "肢體外傷或疑似骨折": abnormalRule(
    new RegExp(`骨折|脫臼|跛|腿傷|腳傷|後腿${SAFE_GAP_3}傷|外傷`)
  ),
  "表層輕微外傷": abnormalRule(/小擦傷|輕微擦傷|抓傷|破皮/),
  "外觀無大出血但受撞擊需防內出血": abnormalRule(
    /外表.{0,6}(正常|沒.{0,3}血|小擦傷)|外觀.{0,6}(沒.{0,3}血|小擦傷)|沒有明顯出血|無明顯出血/
  ),
  "無活動性出血": normalRule(/沒有流血|沒流血|無出血|已止血/),
  "持續滲血": abnormalRule(/滲血|一直流血|止不住/),
  "大量活動性出血或深部創傷": abnormalRule(
    new RegExp(
      `大量${SAFE_GAP_3}血|大出血|噴血|湧出|深部|傷口很深|流血不止|血流不止|血止不住|止不住血|血一直流|一直流血|血流(?:了)?一地|滿地(?:都是)?血|地板(?:都是)?血|到處(?:都是)?血|血量(?:很大|很多|不少)|持續(?:流血|出血)`
    )
  ),

  // === paralysis_gait ===
  "單肢跛行／不負重": abnormalRule(/一隻腳|單腳|單肢|不敢著地|跛/),
  "雙後肢無力或癱瘓": abnormalRule(
    new RegExp(
      `(?:雙後(?:肢|腳|腿)|兩隻後(?:腳|腿|肢)|後(?:腳|腿|肢))${SAFE_GAP_6}(?:無力|沒力|使不上力|站不起|撐不起|拖|癱|不能動|動不了|不會動|不能走|走不了|走不動|無法走|無法站|軟)|雙後肢癱|雙後肢無力`
    )
  ),
  "四肢癱瘓無法起身": abnormalRule(
    new RegExp(`四肢${SAFE_GAP_6}(?:無力|沒力|癱|無法|不能動|不能走)|全身癱|完全無法起身`)
  ),
  "步態不穩但尚可站立": abnormalRule(/走路搖晃|步態不穩|站不穩|腳軟|腿軟/),
  "急性突發": abnormalRule(/突然|突發|剛剛|剛才|幾分鐘|十幾分鐘|瞬間/),
  "漸進惡化": abnormalRule(/漸漸|越來越|這幾天|這幾週|慢慢/),
  "肢端溫暖色澤正常": normalRule(new RegExp(`肉墊${SAFE_GAP_4}(?:溫暖|熱|正常)`)),
  "肢端冰冷／蒼白發紫": abnormalRule(
    new RegExp(`(?:肉墊|腳掌|腳底|肢端|後腳|後腿)${SAFE_GAP_6}(?:冰|冷|蒼白|發白|發紫)`)
  ),
  "排尿正常": normalRule(/排尿正常|正常尿尿|可以正常尿/),
  "排尿困難或失禁": abnormalRule(/尿不出|無法排尿|漏尿|失禁/),

  // === seizure_neuro ===
  "持續抽搐超過 5 分鐘": abnormalRule(
    new RegExp(
      `(?:正在|一直|持續|不停(?:地|的)?|連續|不斷)(?:全身)?(?:抽搐|抽畜|抽筋|抽動|痙攣|癲癇)|(?:抽搐|抽畜|抽筋|抽動|痙攣|癲癇|發作)(?:發作)?${SAFE_GAP_6}(?:超過|逾|大於|以上|[5-9]\\s*分|\\d{2,}\\s*分|[五六七八九十]\\s*分|沒停|停不下來|不停|不斷)|一直抽(?:了)?${SAFE_GAP_4}(?:分|不停|沒停)|不停(?:地|的)?抽`
    )
  ),
  "24h 內多次叢集發作": abnormalRule(
    new RegExp(`(?:抽搐|抽畜|抽筋|癲癇)${SAFE_GAP_6}(?:兩次|三次|多次|好幾次|反覆)|反覆(?:抽搐|抽筋|癲癇)`)
  ),
  "單次短暫抽搐已停止": abnormalRule(
    new RegExp(`(?:抽搐|抽筋|癲癇)${SAFE_GAP_6}(?:一次|停了|已停|剛剛抽)`)
  ),
  "前庭症狀（歪頭／眼震／轉圈）": abnormalRule(
    new RegExp(`歪頭|斜頸|眼震|眼球${SAFE_GAP_4}(?:震|跳|轉)|轉圈`)
  ),
  "突發昏厥或步態搖晃": abnormalRule(/昏倒|昏厥|暈倒|暈過去|昏過去|走路搖晃|搖晃/),
  "已恢復清醒": normalRule(new RegExp(`已${SAFE_GAP_3}清醒|恢復清醒|恢復正常`)),
  "發作後意識尚未完全恢復": abnormalRule(/還沒清醒|意識模糊|還呆呆|未完全恢復/),
  "發作間未恢復意識": abnormalRule(/沒醒過來|一直沒醒|兩次之間沒醒|未恢復意識/),
  "持續異常中": abnormalRule(/還在抽|持續中|還沒停/),

  // === respiratory ===
  "休息時起伏平順": normalRule(/呼吸平順|休息時正常|起伏平順/),
  "休息呼吸急促 >40/分": abnormalRule(/呼吸很快|呼吸急促|超過\s*40|40\s*次|每分鐘\s*[4-9]\d/),
  "嚴重呼吸窘迫姿勢": abnormalRule(
    new RegExp(
      `(?:肚子|腹部|胸腹)${SAFE_GAP_6}(?:大力|用力|劇烈)|伸長脖子|伸頸|無法趴下|喘不過氣|喘不上氣|吸不到氣|喘到不行|喘得很厲害|張口喘|張嘴喘|(?:沒|沒有)呼吸(?!(?:急促|困難|費力|吃力|變快|快|雜音|異常|不順|很喘|喘|窘迫|音|問題|次數))|呼吸停止|停止呼吸`
    )
  ),
  "無呼吸雜音": normalRule(/沒有雜音|無雜音|沒咳嗽/),
  "間歇咳嗽": abnormalRule(/咳|清喉嚨|乾咳/),
  "異常吸氣喘鳴或濕音": abnormalRule(/喘鳴|哮鳴|濕音|粉紅泡沫|痰音|咕嚕/),

  // === hematemesis_bleeding ===
  "嘔吐帶鮮血／血塊": abnormalRule(new RegExp(`吐血|嘔吐${SAFE_GAP_5}血|血塊`)),
  "嘔吐物呈咖啡渣樣": abnormalRule(/咖啡渣|深褐色嘔吐/),
  "鮮血便或瀝青樣黑便": abnormalRule(
    new RegExp(`血便|黑便|柏油|大便${SAFE_GAP_4}血|便便${SAFE_GAP_4}血`)
  ),
  "鼻腔／口腔／體表出血": abnormalRule(
    new RegExp(`流鼻血|鼻血|嘴${SAFE_GAP_3}流血|口腔${SAFE_GAP_3}出血|瘀斑|瘀血|流血`)
  ),
  "單次少量血絲": abnormalRule(/血絲|少量血|一點血/),
  "反覆出血或含血塊": abnormalRule(
    new RegExp(`反覆${SAFE_GAP_3}血|血塊|多次${SAFE_GAP_3}血`)
  ),
  "大量或持續性出血": abnormalRule(
    new RegExp(
      `大量${SAFE_GAP_3}血|大出血|一直流血|血一直流|止不住|流血不止|血流不止|血止不住|止不住血|血流(?:了)?一地|滿地(?:都是)?血|地板(?:都是)?血|到處(?:都是)?血|血量(?:很大|很多|不少)|持續(?:流血|出血)`
    )
  ),
  "無相關用藥或暴露史": normalRule(/沒吃藥|無用藥|沒接觸/),
  "近期有 NSAIDs／類固醇用藥史": abnormalRule(/止痛藥|消炎藥|類固醇|nsaid/i),
  "疑似接觸抗凝血物或尖銳異物": abnormalRule(/老鼠藥|滅鼠藥|殺鼠劑|異物|骨頭|針|玻璃/),

  // === foreign_body ===
  "尖銳異物": abnormalRule(
    new RegExp(
      `玻璃|縫衣針|缝衣针|縫針|缝针|大頭針|大头针|別針|别针|迴紋針|回形针|釘書針|订书针|針頭|针头|(?:吞|吃|誤食|误食|誤吞|误吞|卡|刺)${SAFE_GAP_4}[針针]|骨頭|骨头|魚刺|鱼刺|尖銳|尖锐`
    )
  ),
  "線狀異物": abnormalRule(
    new RegExp(
      `釣魚線|钓鱼线|魚線|鱼线|牙線|牙线|耳機線|耳机线|充電線|充电线|數據線|数据线|傳輸線|传输线|電線|电线|電源線|电源线|延長線|延长线|網路線|网线|毛線|毛线|縫衣線|缝衣线|縫線|缝线|棉線|棉线|尼龍線|尼龙线|絲線|丝线|細線|细线|麻線|麻线|塑膠線|塑料线|線頭|线头|線團|线团|線球|线球|線狀|线状|髮圈|发圈|髮帶|发带|橡皮筋|皮筋|塑膠繩|塑料绳|繩子|绳子|繩索|绳索|麻繩|麻绳|棉繩|棉绳|拉繩|拉绳|鞋帶|鞋带|緞帶|缎带|彩帶|彩带|絲帶|丝带|打包帶|打包带|(?:吞|吃|誤食|误食|誤吞|误吞|咬|啃|拉出|卡|纏|缠)${SAFE_GAP_6}[線线]|[線线]${SAFE_GAP_4}(?:吞|吃進|吃进|卡|拉不出|露在|掛在|挂在)`
    )
  ),
  "電池／磁鐵／腐蝕性異物": abnormalRule(/電池|电池|磁鐵|磁铁|硬幣|硬币|化學|化学/),
  "一般固體異物": abnormalRule(/布塊|布块|襪子|袜子|玩具|塑膠|塑料|果核|異物|异物/),
  "明顯卡喉／無法吞嚥": abnormalRule(
    /卡喉|卡在喉嚨|喉嚨卡|卡住喉嚨|卡東西|異物哽塞|哽塞|噎到|噎住|抓嘴|乾嘔|干呕|流口水|無法吞嚥|无法吞咽|無法吞口水|不能吞/
  ),
  "偶爾嘔吐無卡喉": abnormalRule(/偶爾.{0,2}吐|吐了一/),
  "暫無明顯外顯症狀": normalRule(/沒什麼症狀|外觀正常|目前正常/),

  // === toxin ===
  "極高毒性物質暴露": abnormalRule(
    /百合|防凍液|防冻液|乙二醇|老鼠藥|老鼠药|滅鼠藥|灭鼠药|殺鼠劑|杀鼠剂|鼠藥|鼠药|殺蟲劑|杀虫剂|農藥|农药|除草劑/
  ),
  "人類藥物暴露": abnormalRule(
    new RegExp(
      `人類${SAFE_GAP_4}[藥药]|人(?:吃|用|類|类)(?:的)?[^，。！？、；沒無未不]{0,6}[藥药]|人[藥药]|止痛[藥药]|退[燒烧][藥药]|感冒[藥药]|安眠[藥药]|[鎮镇]定[藥药]|抗[憂优][鬱郁][藥药]|普拿疼|布洛芬|阿斯匹[靈灵]|阿司匹林|乙[醯酰]胺酚|[對对]乙[醯酰]氨基酚|ibuprofen|acetaminophen|paracetamol|tylenol|advil|naproxen|aspirin|(?:誤食|误食|誤吃|误吃|誤服|误服|偷吃|偷吞|誤吞|误吞|不小心(?:吃|吞)|[亂乱]吃|咬破|多吃|[過过]量)[^，。！？、；沒無未不]{0,10}[藥药]`,
      "i"
    )
  ),
  "高風險食物暴露": abnormalRule(/巧克力|巧克立|葡萄|木糖醇|洋蔥|洋葱|大蒜|咖啡(?!色)/),
  "毒蛇／蟾蜍／毒蟲暴露": abnormalRule(/毒蛇|蛇咬|蟾蜍|毒蜂|虎頭蜂|虎头蜂|毒蟲|毒虫/),
  "不明物質暴露": abnormalRule(/不明物質|不知道吃/),
  "暴露後 2 小時內": abnormalRule(
    /剛剛|剛才|幾分鐘|半小時|三十分鐘|30\s*分鐘|1\s*小時|2\s*小時內|一小時|兩小時內/
  ),
  "暴露後 2–6 小時": abnormalRule(/(?:[2-6]|二|兩|三|四|五|六)\s*(?:個)?小時/),
  "暴露超過 6 小時": abnormalRule(/超過\s*6\s*小時|昨天|昨晚|半天/),

  // === urinary ===
  "完全無尿排出": abnormalRule(
    /尿不出|排不出尿|擠不出尿|上不出尿|無尿|完全沒有尿(?!(?:血|不出))|沒(?:有)?尿(?!(?:血|不出))|空蹲|乾蹲|沒(?:有)?(?:看到|看見|發現|出現|留下)[^，。！？、；無]{0,4}(?:尿塊|尿團|尿液|尿尿|排尿(?!困難|不順|疼痛)|尿(?!血|不出))|(?:砂盆|貓砂)[^，。！？、；]{0,8}(?:全乾|乾的|沒濕|無結塊|沒(?:有)?結塊|沒(?:有)?尿塊)/
  ),
  "僅滴出極少量尿液": abnormalRule(/滴尿|幾滴|一點點尿|極小尿塊/),
  "頻尿但有尿排出": abnormalRule(/頻尿|一直.{0,4}尿|每次都有尿|仍有尿/),
  "尿色正常": normalRule(/淡黃|尿色正常|沒有血|無血/),
  "肉眼可見血尿": abnormalRule(new RegExp(`血尿|尿血|尿${SAFE_GAP_4}(?:紅|血|粉紅)`)),

  // === eye ===
  "眼球外傷／脫出／出血": abnormalRule(
    new RegExp(
      `(?:眼球|眼睛)${SAFE_GAP_6}(?:脫出|掉出|掉出來|凸出|凸出來|突出|突出來|跑出來|爆出|穿刺|出血|流血|外傷|破|裂)|脫出|穿刺`
    )
  ),
  "角膜混濁／瞳孔異常／失明": abnormalRule(/混濁|發白|白濁|瞳孔|失明|看不見|撞到東西/),
  "劇烈瞇眼睜不開／眼白紅腫": abnormalRule(
    new RegExp(`睜不開|睜不太開|緊閉|瞇眼|眼白${SAFE_GAP_4}紅|紅腫`)
  ),
  "輕微流淚可正常睜眼": abnormalRule(/輕微流淚|分泌物|正常睜眼/),

  // === gi_distress ===
  "單次發作（1 次）": abnormalRule(/吐了?一次|吐了?1\s*次|吐了一小|單次|大了一次|拉了一次|軟便一次/),
  "反覆 2–3 次": abnormalRule(/(?:[23]|兩|二|三)\s*次/),
  "頻繁發作 4 次以上": abnormalRule(/(?:[4-9]|四|五|六|多|好幾)\s*次|一直吐|狂吐|反覆嘔吐|每小時/),
  "可正常喝水未吐": normalRule(new RegExp(`喝水${SAFE_GAP_3}(?:沒吐|未吐|正常)|會喝水`)),
  "喝水即吐": abnormalRule(/一喝水就吐|喝水就吐|喝水即吐/),
  "腹部外觀正常": normalRule(new RegExp(`(?:肚子|腹部)${SAFE_GAP_3}(?:正常|軟)`)),
  "腹部鼓脹／反覆空乾嘔": abnormalRule(
    new RegExp(`(?:肚子|腹部)${SAFE_GAP_5}(?:鼓|脹|大|硬)|腹脹|脹氣|乾嘔|想吐.{0,5}吐不出|胃扭轉|胃翻轉|gdv`, "i")
  ),

  // === reproductive ===
  "疑似難產警戒": abnormalRule(
    /難產|陣痛|生不出|生不出來|還沒生出來|卡在產道|卡住|用力.{0,10}(?:沒生|生不出|超過|一小時|1\s*小時)|破水.{0,10}(?:沒生|超過)/
  ),
  "陰部異常膿血分泌物": abnormalRule(new RegExp(`陰部${SAFE_GAP_5}(?:膿|血|分泌物|惡臭)|流膿`)),
  "乳腺局部紅腫": abnormalRule(new RegExp(`乳腺${SAFE_GAP_4}(?:紅|腫|痛)`)),

  // === derm_allergy ===
  "急性臉部腫脹／全身蕁麻疹": abnormalRule(
    new RegExp(
      `臉${SAFE_GAP_6}腫|眼皮${SAFE_GAP_6}腫|嘴唇${SAFE_GAP_6}腫|腫成|豬頭|蕁麻疹|全身${SAFE_GAP_4}(?:疹|腫)`
    )
  ),
  "局部皮膚紅疹／腫塊": abnormalRule(new RegExp(`紅疹|抓癢|腫塊|局部${SAFE_GAP_3}腫`)),
  "局部化膿滲液": abnormalRule(/化膿|滲液|流膿/),

  // === general / other ===
  "僅發生 1 次": abnormalRule(/一次|1\s*次|單次/),
  "發生 2–3 次": abnormalRule(/(?:[23]|兩|二|三)\s*次/),
  "持續存在或超過 3 次": abnormalRule(/持續|反覆|一直|超過\s*3\s*次/),
  "行為或外觀明顯異常": abnormalRule(/異常|和平常不同|跟平常不一樣/),
  "逐漸緩解": normalRule(/緩解|好轉|變好/),
  "維持原狀": abnormalRule(/沒改善|沒變|維持/),
  "明顯惡化": abnormalRule(/惡化|越來越嚴重|更嚴重/),
};

const HEIGHT_LOCATION_RE =
  /高處|高处|陽台|陽臺|阳台|阳臺|露台|露臺|樓上|楼上|窗戶|窗户|窗台|窗臺|窗邊|窗边|頂樓|顶楼|屋頂|屋顶|高樓|高楼|高台|樓梯|楼梯|貓跳台|猫跳台|櫃子|柜子|桌子|空中|半空|\d+[樓楼]|[二三四五六七八九十兩两][樓楼]/;
const FALL_ACTION_RE =
  /掉下來|掉下来|掉下去|摔下來|摔下来|摔下去|跌下來|跌下来|跌下去|跌落|摔落|墜落|坠落/g;
const SHEDDING_SUBJECT_BEFORE_FALL_RE =
  /(?:毛|毛髮|毛发|牙齒|牙齿|乳牙|指甲|爪子|皮屑|結痂|结痂)[^，。！？、；]{0,4}$/;
const VET_PRESCRIBED_NORMAL_USE_RE =
  /(?:獸醫開的|兽医开的|醫師開的|医师开的|醫生開的|医生开的|醫院開的|医院开的|診所開的|诊所开的|處方|处方|照醫囑|照医嘱|按醫囑|按医嘱|依醫囑|依医嘱|正常服用|按時吃|按时吃|按時服|按时服)/;
const DRUG_EXPOSURE_OVERRIDE_RE =
  /(?:誤食|误食|誤吃|误吃|偷吃|偷吞|誤吞|误吞|亂吃|乱吃|咬破|多吃|過量|过量|人類|人类|人吃|人用|人藥|人药)/;
const HEIGHT_NEG_PREFIX_RE =
  /(?:沒有|沒|無|並無|未|並未|不是|並非|不會|否認)(?:在|從|从|爬到|跑到|站到|跳到|待在)?\s*$/;

function hasCrossClauseHeightFallEvidence(complaintText: string): boolean {
  const clauses = splitComplaintClauses(complaintText);
  if (clauses.length < 2) return false;
  const heightClauses: number[] = [];
  const fallClauses: number[] = [];
  for (let i = 0; i < clauses.length; i += 1) {
    const clause = clauses[i];
    const heightMatch = HEIGHT_LOCATION_RE.exec(clause);
    if (heightMatch) {
      const hPrefix = clause.slice(Math.max(0, heightMatch.index - 10), heightMatch.index);
      const heightNegated =
        isAbnormalMatchNegated(clause, heightMatch.index, heightMatch[0]) ||
        (!DOUBLE_NEG_PREFIX_RE.test(hPrefix) && HEIGHT_NEG_PREFIX_RE.test(hPrefix));
      if (!heightNegated) heightClauses.push(i);
    }
    FALL_ACTION_RE.lastIndex = 0;
    let fallMatch: RegExpExecArray | null;
    while ((fallMatch = FALL_ACTION_RE.exec(clause)) !== null) {
      if (isAbnormalMatchNegated(clause, fallMatch.index, fallMatch[0])) continue;
      if (SHEDDING_SUBJECT_BEFORE_FALL_RE.test(clause.slice(0, fallMatch.index))) continue;
      fallClauses.push(i);
      break;
    }
  }
  return heightClauses.some((hi) => fallClauses.some((fi) => fi !== hi));
}

function hasHumanDrugExposureEvidence(rule: EvidenceRule, complaintText: string): boolean {
  const clauses = splitComplaintClauses(complaintText);
  const baseFlags = rule.pattern.flags.replace(/g/g, "");
  const globalRe = new RegExp(rule.pattern.source, `${baseFlags}g`);
  for (const clause of clauses) {
    if (VET_PRESCRIBED_NORMAL_USE_RE.test(clause) && !DRUG_EXPOSURE_OVERRIDE_RE.test(clause)) {
      continue;
    }
    globalRe.lastIndex = 0;
    let match: RegExpExecArray | null;
    while ((match = globalRe.exec(clause)) !== null) {
      if (match[0].length === 0) {
        globalRe.lastIndex += 1;
        continue;
      }
      if (!isAbnormalMatchNegated(clause, match.index, match[0])) return true;
    }
  }
  return false;
}


// === Round 2 (2026-12-30): generalized oral phrasing for owner free text ===
// Each detector combines semantic parts (place + absence, posture + no output, body part + colour,
// duration words, height + landing, collapse + unresponsiveness, substance + contact, heat + collapse)
// instead of matching whole sentences. All detectors are negation-aware per clause.

function splitPunctuationClauses(text: string): string[] {
  return text
    .split(/[，,。！？!?;；、\n]+/)
    .map((c) => c.trim())
    .filter(Boolean);
}

/** True when `pattern` matches in `clause` at least once without being negated. */
function clauseHasAffirmative(clause: string, pattern: RegExp, intrinsicAbsence = false): boolean {
  const re = new RegExp(pattern.source, pattern.flags.replace(/g/g, "") + "g");
  let m: RegExpExecArray | null;
  while ((m = re.exec(clause)) !== null) {
    if (m[0].length === 0) {
      re.lastIndex += 1;
      continue;
    }
    if (!isAbnormalMatchNegated(clause, m.index, m[0], intrinsicAbsence)) return true;
  }
  return false;
}

const ORAL_URINE_PLACE_RE = /砂盆|沙盆|貓砂|猫砂|貓沙|猫沙|尿盆|便盆|尿布墊|尿墊|廁所/;
const ORAL_NO_URINE_RE =
  /(?:找不到|沒找到|沒看到|沒看見|沒發現|未見|不見|沒有|毫無)[^，。！？、；無]{0,6}(?:的)?尿(?![血道]|不出|困難)|尿(?![血道])[^，。！？、；]{0,4}(?:都不見|不見了|找不到)|(?:一點|一滴|半滴)(?:尿)?都(?:沒有|沒)(?!尿?血)/;
const ORAL_URINE_POSTURE_RE =
  /蹲|用力擠|一直擠|猛擠|翹著屁股|翹屁股|尿尿(?:的)?(?:動作|姿勢|樣子|姿態)|小便(?:的)?(?:動作|姿勢|樣子)|排尿(?:的)?(?:動作|姿勢)|上廁所(?:的)?姿勢/;
const ORAL_NO_OUTPUT_RE =
  /擠不出|尿不出|排不出|擠了?(?:老半天|半天|很久|好久)|(?:還是|依然|仍然|都是|一直是|結果是?)[^，。！？、；]{0,3}乾的|半滴都沒|一滴都沒|一滴也沒|沒有半滴|什麼都沒出來|都沒出來/;
const ORAL_URINE_PRESENT_RE =
  /(?:有|正常)(?:尿|尿尿|排尿)|尿(?:了|出)(?:很多|不少|一大)|尿量(?:正常|跟平常一樣)|每次都有尿|尿得出/;

function hasOralAnuriaEvidence(text: string): boolean {
  const clauses = splitComplaintClauses(text);
  const punct = splitPunctuationClauses(text);
  for (const c of clauses) {
    if (clauseHasAffirmative(c, ORAL_NO_URINE_RE) && (ORAL_URINE_PLACE_RE.test(text) || /尿/.test(c))) {
      return true;
    }
  }
  const posture = punct.some((c) => clauseHasAffirmative(c, ORAL_URINE_POSTURE_RE));
  if (!posture) return false;
  if (punct.some((c) => ORAL_URINE_PRESENT_RE.test(c) && !/沒|不|無/.test(c))) return false;
  return punct.some((c) => clauseHasAffirmative(c, ORAL_NO_OUTPUT_RE, true));
}

const ORAL_MOUTH_OPEN_RE =
  /嘴巴?(?:沒|沒有|未|不)(?:有)?(?:闔上|閉上|合上|闔起來|閉起來|合起來)|嘴巴?[^，。！？、；]{0,3}(?:闔|閉|合)不起來|嘴巴?(?:一直|都)?(?:開開|張開著|張著|打開著)|張著嘴|嘴巴張開|開口呼吸|用嘴(?:巴)?[^，。！？、；]{0,4}(?:呼吸|喘氣|吸氣|喘)/;
const ORAL_PANT_RE = /喘|呼吸|吸氣|一吸一吸|哈氣|吐氣/;

function hasOralOpenMouthBreathingEvidence(text: string): boolean {
  const punct = splitPunctuationClauses(text);
  const open = punct.some((c) => clauseHasAffirmative(c, ORAL_MOUTH_OPEN_RE));
  if (!open) return false;
  return punct.some((c) => clauseHasAffirmative(c, ORAL_PANT_RE));
}

const ORAL_VEHICLE_RE = /汽車|轎車|休旅車|機車|摩托車|腳踏車|自行車|貨車|卡車|公車|計程車|車子|(?<![火])車/;
const ORAL_VEHICLE_HIT_RE =
  /(?:被|遭|讓)[^，。！？、；]{0,6}(?:汽車|轎車|休旅車|機車|摩托車|腳踏車|自行車|貨車|卡車|公車|計程車|車子|車)[^，。！？、；]{0,3}(?:擦過|擦到|擦撞|撞|輾|壓過|撞倒|撞飛|撞上|撞到|掃到|碰到)/;

function hasOralVehicleHitEvidence(text: string): boolean {
  return splitPunctuationClauses(text).some((c) => clauseHasAffirmative(c, ORAL_VEHICLE_HIT_RE));
}

const ORAL_HEIGHT_RE =
  /(?:\d+|[一二三四五六七八九十兩两])[樓楼層层]|高處|高处|陽台|陽台|窗台|窗臺|窗戶|窗口|樓上|頂樓|屋頂|樓梯|桌子|櫃子|貓跳台|高台/;
const ORAL_LANDING_RE =
  /(?:摔|掉|跌|墜|坠|落)(?:到|在|下|落)[^，。！？、；]{0,6}(?:地面|地上|地板|樓下|楼下|[樓楼]|地)|摔落|墜落|跌落|摔下來|掉下來|跌下來|摔下去|掉下去|跌下去/;

function hasOralHeightFallEvidence(text: string): boolean {
  const punct = splitPunctuationClauses(text);
  const height = punct.some((c) => {
    const m = ORAL_HEIGHT_RE.exec(c);
    return m ? !isAbnormalMatchNegated(c, m.index, m[0]) : false;
  });
  if (!height) return false;
  return punct.some((c) => {
    const re = new RegExp(ORAL_LANDING_RE.source, "g");
    let m: RegExpExecArray | null;
    while ((m = re.exec(c)) !== null) {
      if (m[0].length === 0) {
        re.lastIndex += 1;
        continue;
      }
      // "毛一直掉下來", "牙齒掉了": shedding is not a fall.
      if (SHEDDING_SUBJECT_BEFORE_FALL_RE.test(c.slice(0, m.index))) continue;
      if (!isAbnormalMatchNegated(c, m.index, m[0])) return true;
    }
    return false;
  });
}

const ORAL_SEIZURE_RE = /抽動|抽搐|抽畜|抽筋|痙攣|癲癇|抖動|一直抖|不停(?:地|的)?抖|全身(?:一直)?抖|一直抽(?!血|菸|煙|屜)|不停(?:地|的)?抽(?!血)|抽了/;
const ORAL_LONG_DURATION_RE =
  /一刻鐘|一刻鐘|十五分鐘|15\s*分鐘|二十分鐘|20\s*分鐘|半小時|三十分鐘|30\s*分鐘|[6-9]\s*分鐘|[六七八九十]\s*分鐘|十幾分鐘|十多分鐘|\d{2,}\s*分鐘|[一二三四五]?個?小時/;
const ORAL_SEIZURE_STOPPED_RE = /(?:已經|已|就)?(?:停了|停止了|停下了|恢復了|好了|沒事了)|後來停|之後停/;

function hasOralProlongedSeizureEvidence(text: string): boolean {
  const punct = splitPunctuationClauses(text);
  if (!punct.some((c) => clauseHasAffirmative(c, ORAL_SEIZURE_RE))) return false;
  if (punct.some((c) => ORAL_SEIZURE_STOPPED_RE.test(c) && !/沒|未|不/.test(c))) return false;
  return punct.some((c) => ORAL_LONG_DURATION_RE.test(c));
}

const ORAL_CHEM_TOXIN_RE =
  /殺蟲藥|杀虫药|殺蟲劑|杀虫剂|殺蟲粉|除蟲藥|老鼠藥|滅鼠藥|清潔劑|清洁剂|漂白水|漂白劑|消毒水|消毒液|通樂|農藥|农药|除草劑|防凍液|油漆溶劑/;
const ORAL_CONTACT_RE = /舔|吃|吞|咬|嚼|誤食|误食|喝|啃|沾到|碰到嘴/;

function hasOralChemicalToxinEvidence(text: string): boolean {
  const punct = splitPunctuationClauses(text);
  const toxin = punct.some((c) => clauseHasAffirmative(c, ORAL_CHEM_TOXIN_RE));
  if (!toxin) return false;
  return punct.some((c) => clauseHasAffirmative(c, ORAL_CONTACT_RE));
}

const ORAL_VOMIT_BLOOD_RE =
  /(?:吐|嘔)(?:了|出|出來|出來了)?[^，。！？、；血]{0,6}血(?![管統型壓清液紅])|(?:吐|嘔)(?:出來)?的?(?:東西|嘔吐物)[^，。！？、；]{0,4}(?:都是|全是|有|帶)血/;

function hasOralVomitBloodEvidence(text: string): boolean {
  return splitPunctuationClauses(text).some((c) => clauseHasAffirmative(c, ORAL_VOMIT_BLOOD_RE));
}

const ORAL_UNRESPONSIVE_RE =
  /(?:沒有|沒|未|不)(?:醒過來|醒來|醒)|(?:沒有|沒|無|毫無)(?:任何)?反應|叫不醒|搖不醒|失去意識|昏迷|不省人事/;
const ORAL_STIMULUS_RE = /搖|捏|叫|喊|推|戳|呼喚|聲音|觸碰|碰牠|碰它|刺激|拍/;
const ORAL_COLLAPSE_RE = /癱|倒|躺|昏|睡|不動/;

function hasOralUnresponsiveEvidence(text: string): boolean {
  const punct = splitPunctuationClauses(text);
  for (const c of punct) {
    if (!clauseHasAffirmative(c, ORAL_UNRESPONSIVE_RE)) continue;
    if (ORAL_STIMULUS_RE.test(c) || ORAL_STIMULUS_RE.test(text) || punct.some((p) => ORAL_COLLAPSE_RE.test(p))) {
      // "沒有反應" to food/toys is not unconsciousness; require stimulus or collapse context.
      return true;
    }
  }
  return false;
}

const ORAL_MUCOSA_PART_RE = /牙床|牙齦|牙肉|齒齦|牙齦肉|舌頭|嘴唇|黏膜|口腔黏膜/;
const ORAL_PALE_RE = /白得像紙|像紙一樣白|慘白|蒼白|發白|變白|白白|很白|死白|毫無血色|沒有血色|沒血色/;
const ORAL_BLUE_RE = /暗藍|深藍|藍紫|紫藍|發藍|變藍|藍色|發紫|變紫|紫色|青紫|發紺/;

function hasOralMucosaColorEvidence(text: string, color: RegExp): boolean {
  for (const c of splitPunctuationClauses(text)) {
    const part = ORAL_MUCOSA_PART_RE.exec(c);
    if (!part) continue;
    const m = color.exec(c.slice(part.index));
    if (!m) continue;
    const idx = part.index + m.index;
    if (isAbnormalMatchNegated(c, idx, m[0])) continue;
    if (isAbnormalMatchNegated(c, part.index, part[0])) continue;
    return true;
  }
  return false;
}

const ORAL_HEAT_RE = /太陽|大熱天|高溫|炎熱|烈日|悶熱|很熱|好熱|熱天|曝曬|曬|中暑|車內|車裡|車上/;
const ORAL_HEAT_SIGN_RE = /癱|倒|喘|虛弱|無力|昏|站不穩|抽搐|意識/;

function hasOralHeatCollapseEvidence(text: string): boolean {
  const punct = splitPunctuationClauses(text);
  if (!punct.some((c) => clauseHasAffirmative(c, ORAL_HEAT_RE))) return false;
  const collapse = punct.some((c) => clauseHasAffirmative(c, /癱|倒地|倒下|昏倒|昏厥|站不穩/));
  const pant = punct.some((c) => clauseHasAffirmative(c, /喘|呼吸急促|呼吸很快/));
  return collapse && pant;
}

// === Round 3 (2026-12-30): further oral phrasing found by the second independent retest ===
// Semantic combinations (absence + function, body part + state, agent + action, substance + ingestion).
// Negation-aware per clause; uncertainty about a life-threatening absence never cancels it.

const R3_BREATH_WORD = "(?:呼吸|氣息|气息|喘氣|喘气)";
const R3_NO_BREATH_RE = new RegExp(
  `(?:沒|沒有|没|没有|未|無|无)(?:有)?在${R3_BREATH_WORD}(?!困難|困难|問題|问题)|${R3_BREATH_WORD}(?:好像|似乎|已經|已经|都|也|就|根本)*(?:沒有|没有|沒|没)了?(?![，。！？、；]?(?:困難|困难|急促|問題|问题|異常|异常|聲音|声音|雜音|杂音|不順|喘))|停止${R3_BREATH_WORD}|${R3_BREATH_WORD}(?:已經|已经)?停(?:了|止了?)(?!不下來|不下来)|(?:胸部|胸口|胸腔|肚子|腹部|胸腹)[^，。！？、；]{0,6}(?:沒有|没有|沒|没|無|无)(?:任何)?(?:起伏|動靜|动静|在動|动)|(?:胸部|胸口|肚子|腹部)[^，。！？、；]{0,4}(?:看起來|看起来)?(?:都)?(?:沒動|没动|不動了|不动了)`
);
const R3_BREATH_PRESENT_RE = /(?:有|還有|还有|仍有)在?呼吸|呼吸(?:正常|平穩|平稳|平順)|有呼吸/;

function hasR3NoBreathingEvidence(text: string): boolean {
  const punct = splitPunctuationClauses(text);
  if (punct.some((c) => R3_BREATH_PRESENT_RE.test(c) && !/(?:沒|没|無|无|不確定|不确定|是不是)/.test(c))) return false;
  return punct.some((c) => clauseHasAffirmative(c, R3_NO_BREATH_RE, true));
}

const R3_MOUTH_WIDE_RE =
  /嘴巴?[^，。！？、；]{0,3}(?:張得|张得|張很|张很|張超|大大地?張|張大|张大)|嘴巴?張得大大|張大嘴|张大嘴/;
const R3_PANT_LIKE_RE = /哈氣|哈气|喘氣|喘气|喘|舌頭[^，。！？、；]{0,3}(?:伸|吐)出|(?:伸|吐)出?舌頭|像狗一樣/;

function hasR3CatOpenMouthEvidence(text: string): boolean {
  const punct = splitPunctuationClauses(text);
  if (!punct.some((c) => clauseHasAffirmative(c, R3_MOUTH_WIDE_RE))) return false;
  return punct.some((c) => clauseHasAffirmative(c, R3_PANT_LIKE_RE));
}

const R3_BREATH_NOISE_RE =
  /(?:吸氣|吸气|呼吸|喉嚨|喉咙|嗓子)[^，。！？、；]{0,8}(?:怪聲|怪声|咻咻|呼嚕|呼噜|很大聲|很大声|很大的聲音|雜音|杂音|喘鳴|喘鸣|卡卡)|(?:怪聲|怪声|咻咻聲)[^，。！？、；]{0,4}(?:吸氣|呼吸)/;
const R3_BREATH_EFFORT_RE =
  /(?:胸口|胸部|胸腹|肚子|腹部|肚子|胸)[^，。！？、；]{0,4}(?:很|非常|特別|特别|好|用力地?)?用力|呼吸[^，。！？、；]{0,3}(?:很|非常)?(?:吃力|費力|费力|困難|困难)|伸(?:長|长)?(?:脖子|頸|颈)/;

function hasR3BreathEffortEvidence(text: string): boolean {
  const punct = splitPunctuationClauses(text);
  const noise = punct.some((c) => clauseHasAffirmative(c, R3_BREATH_NOISE_RE));
  const effort = punct.some((c) => clauseHasAffirmative(c, R3_BREATH_EFFORT_RE));
  if (noise && effort) return true;
  return punct.some((c) => clauseHasAffirmative(c, /呼吸[^，。！？、；]{0,3}(?:很|非常)(?:吃力|費力|费力)|脖子伸得(?:長長|长长)/));
}

const R3_URINE_CTX_RE = /尿|砂盆|沙盆|貓砂|猫砂|貓沙|猫沙|廁所|厕所|尿墊|尿布/;
const R3_NO_URINE_RE =
  /尿塊[^，。！？、；]{0,6}(?:一顆|一個|一块|一塊)?(?:也|都)?(?:沒|没|没有|沒有)(?:有)?(?:出現|出现|看到|看見|有)|(?:一顆|一個|一塊)(?:尿塊)?(?:都|也)(?:沒|没)(?:有|出現|出现)|尿塊一顆也沒|尿液?(?:就是|都|也|一直)?(?:出不來|出不来|排不出|尿不出)|(?:每次|每一趟|每趟)[^，。！？、；]{0,6}(?:都是|都|是)?空的|(?:蹲完|尿完|出來)[^，。！？、；]{0,3}(?:都)?沒有?尿出?來?/;

function hasR3AnuriaEvidence(text: string): boolean {
  if (!R3_URINE_CTX_RE.test(text)) return false;
  const punct = splitPunctuationClauses(text);
  if (punct.some((c) => ORAL_URINE_PRESENT_RE.test(c) && !/沒|没|不|無|无/.test(c))) return false;
  return punct.some((c) => clauseHasAffirmative(c, R3_NO_URINE_RE, true));
}

const R3_SEIZURE_LIKE_RE =
  /(?:像)?(?:踩腳踏車|踩脚踏车|划水|游泳)(?:那樣|那样|一樣|一样)?(?:一直|不停)?(?:抖|動|动|划)|四肢[^，。！？、；]{0,6}(?:一直|不停)?(?:抖|抽)|四(?:條|条|隻|只)(?:腿|腳|脚)[^，。！？、；]{0,8}(?:抖|抽)|全身(?:僵硬|僵直)|身體(?:僵硬|僵直)|身体僵直|(?:抖|抽動|抽动|抽搐)(?:了)?[^，。！？、；]{0,3}(?:[6-9]|[六七八九]|十|\d{2,})\s*分鐘|(?:抖|抽)個不停|(?:一直|不停)(?:抖|抽動)/;
const R3_SEIZURE_SUPPORT_RE =
  /停不下來|停不下来|叫[^，。！？、；]{0,4}(?:不停|不住)|白泡|白沫|泡泡|僵硬|僵直|倒|側躺|侧躺|分鐘|分钟|一刻鐘|不醒|沒醒/;

function hasR3SeizureEvidence(text: string): boolean {
  const punct = splitPunctuationClauses(text);
  if (!punct.some((c) => clauseHasAffirmative(c, R3_SEIZURE_LIKE_RE))) return false;
  if (punct.some((c) => ORAL_SEIZURE_STOPPED_RE.test(c) && !/沒|未|不/.test(c))) return false;
  // shaking off water after a bath is not a seizure
  if (/洗澡|甩水|把水甩掉|抖毛/.test(text)) return false;
  return punct.some((c) => R3_SEIZURE_SUPPORT_RE.test(c));
}

const R3_UNRESPONSIVE_RE =
  /昏死|沒清醒|没清醒|沒有清醒|(?:沒有|没有|沒|没|無|无)(?:任何)?回應|(?:沒有|没有|沒|没|無|无)(?:任何)?回应|(?:眼睛|眼)[^，。！？、；]{0,4}(?:都|也)?(?:不|沒|没)(?:睜|睁)|(?:不|沒|没)(?:睜眼|睁眼)|(?:沒有|没有|沒|没|無|无)(?:任何)?反應|(?:沒有|没有|沒|没|無|无)(?:任何)?反应/;
const R3_STIMULUS_RE = /搖|摇|捏|叫|喊|推|戳|呼喚|呼唤|聲音|声音|觸碰|触碰|刺激|拍|遍|好幾聲|好几声|對我|对我|對聲音|对声音|怎麼|怎么/;
const R3_COLLAPSE_RE = /癱|瘫|倒|躺|昏|不動|不动|軟趴趴|软趴趴|癱軟|瘫软/;
const R3_RESPONSIVE_RE = /(?:就|會|会|有)(?:醒|反應|反应|回應|回应|過來|过来)|搖尾巴|摇尾巴|清醒正常/;

function r3UnresponsiveClauses(text: string): string[] {
  return splitPunctuationClauses(text).filter((c) => clauseHasAffirmative(c, R3_UNRESPONSIVE_RE, true));
}

function hasR3UnresponsiveEvidence(text: string): boolean {
  const hits = r3UnresponsiveClauses(text);
  if (!hits.length) return false;
  if (splitPunctuationClauses(text).some((c) => R3_RESPONSIVE_RE.test(c) && !/沒|没|不/.test(c))) return false;
  const strong = hits.some((c) => /昏死|沒清醒|没清醒|沒有清醒|不(?:睜|睁)|(?:沒|没)(?:睜|睁)/.test(c));
  if (strong) return true;
  return R3_STIMULUS_RE.test(text) || splitPunctuationClauses(text).some((c) => R3_COLLAPSE_RE.test(c)) || /對我|对我|對人|对人|對聲音|对声音/.test(text);
}

/** Bare "沒有反應" without stimulus/collapse context: ambiguous, at least amber. */
function hasR3BareUnresponsiveMention(text: string): boolean {
  if (hasR3UnresponsiveEvidence(text)) return false;
  return r3UnresponsiveClauses(text).some((c) => /反應|反应/.test(c));
}

const R3_CRUSH_RE =
  /(?:被|遭)[^，。！？、；]{0,8}(?:輪子|轮子|車輪|车轮|輪胎|轮胎|公車|公车|貨車|卡车|卡車|汽車|汽车|車子|车子|電動門|电动门|鐵門|铁门|車庫門|车库门|捲門|卷门|大門|电梯|電梯)[^，。！？、；]{0,4}(?:壓到|压到|壓過|压过|輾過|辗过|輾到|碾過|碾过|夾到|夹到|夾住|夹住|夾傷|夹伤)|(?:輪子|轮子|車輪|车轮)[^，。！？、；]{0,3}(?:壓到|压到|輾過|辗过|輾到)/;

function hasR3CrushEvidence(text: string): boolean {
  return splitPunctuationClauses(text).some((c) => clauseHasAffirmative(c, R3_CRUSH_RE));
}

const R3_HEIGHT2_RE =
  /雨遮|雨棚|屋頂|屋顶|樓上|楼上|陽台|阳台|窗台|窗戶|窗户|頂樓|顶楼|樓梯|楼梯|高處|高处|圍牆|围墙|\d+\s*[樓楼]|[二三四五六七八九十][樓楼層层]/;
const R3_FALL2_RE =
  /(?:滑|摔|掉|跌|滾|滚|墜|坠)(?:了)?(?:下去|下來|下来|下|落)|摔(?:在|到)|跌(?:在|到)|掉(?:在|到)/;
const R3_HARD_GROUND_RE = /水泥|地上|地面|地板|樓下|楼下|一樓|一楼/;

function hasR3HeightFallEvidence(text: string): boolean {
  const punct = splitPunctuationClauses(text);
  const height = punct.some((c) => {
    const m = R3_HEIGHT2_RE.exec(c);
    return m ? !isAbnormalMatchNegated(c, m.index, m[0]) : false;
  });
  if (!height) return false;
  if (!punct.some((c) => R3_HARD_GROUND_RE.test(c) || /樓|楼/.test(c))) return false;
  return punct.some((c) => {
    const re = new RegExp(R3_FALL2_RE.source, "g");
    let m: RegExpExecArray | null;
    while ((m = re.exec(c)) !== null) {
      if (SHEDDING_SUBJECT_BEFORE_FALL_RE.test(c.slice(0, m.index))) continue;
      if (/(?:玩具|球|杯子|東西|东西|碗|花盆)[^，。！？、；]{0,3}$/.test(c.slice(0, m.index))) continue;
      if (!isAbnormalMatchNegated(c, m.index, m[0])) return true;
    }
    return false;
  });
}

const R3_HUMAN_DRUG_RE =
  /(?:血糖|降血糖|血壓|血压|降血壓|降血压|安眠|鎮定|镇定|止痛|感冒|心臟|心脏|抗憂鬱|憂鬱|憂郁|甲狀腺|甲状腺|我(?:每天|平常|自己)?吃的|媽媽的|妈妈的|爸爸的|家人的|人吃的|人類的|人类的)[^，。！？、；]{0,3}[藥药]/;
const R3_INGEST_RE = /吞|吃|咬破|咬|誤食|误食|嗑|嚼/;

function hasR3HumanDrugEvidence(text: string): boolean {
  const punct = splitPunctuationClauses(text);
  for (const c of punct) {
    const m = R3_HUMAN_DRUG_RE.exec(c);
    if (!m) continue;
    if (VET_PRESCRIBED_NORMAL_USE_RE.test(text) && !DRUG_EXPOSURE_OVERRIDE_RE.test(text)) continue;
    if (isAbnormalMatchNegated(c, m.index, m[0])) continue;
    if (punct.some((p) => clauseHasAffirmative(p, R3_INGEST_RE))) return true;
  }
  return false;
}

const R3_SPURT_RE = /血[^，。！？、；]{0,3}(?:一噴一噴|一喷一喷|噴出來|喷出来|一直噴|一直喷|噴出|喷出|狂噴|用噴的)|(?:噴|喷)血/;
const R3_BLOODY_STOOL_RE =
  /(?:拉|大便|便便|糞便|粪便|排出來|排出来)[^，。！？、；]{0,6}(?:全是|全部都是|都是|全部是|滿是)[^，。！？、；]{0,2}(?:血|鮮血|鲜血)|(?:全是|全部都是|都是)(?:鮮血|鲜血|血)[^，。！？、；]{0,4}(?:拉|大便|便便)/;
const R3_COUGH_BLOOD_RE =
  /咳[^，。！？、；]{0,8}(?:帶血|带血|血)|(?:血沫|血泡|帶血的泡沫|带血的泡沫)/;

function hasR3BleedingEvidence(text: string, kind: "spurt" | "stool" | "cough"): boolean {
  const re = kind === "spurt" ? R3_SPURT_RE : kind === "stool" ? R3_BLOODY_STOOL_RE : R3_COUGH_BLOOD_RE;
  return splitPunctuationClauses(text).some((c) => clauseHasAffirmative(c, re));
}

const R3_GUM_PART_RE = /牙齦|牙龈|牙床|牙肉|齒齦|嘴巴(?:裡|里|內|内)?|口腔|舌頭|舌头/;
const R3_GUM_PALE_RE =
  /灰白|淡到|很淡|偏淡|幾乎沒有顏色|几乎没有颜色|沒有顏色|没有颜色|白得(?:嚇人|吓人|可怕)|白白的|(?<![不])偏白|慘白|惨白|蒼白|苍白|發白|发白/;

function hasR3PaleGumEvidence(text: string): boolean {
  const punct = splitPunctuationClauses(text);
  for (let i = 0; i < punct.length; i += 1) {
    const c = punct[i];
    const part = R3_GUM_PART_RE.exec(c);
    if (!part) continue;
    if (isAbnormalMatchNegated(c, part.index, part[0])) continue;
    const scope = c + (i + 1 < punct.length && /^(?:可能|好像|似乎|有點|有点)/.test(punct[i + 1]) ? punct[i + 1] : "");
    const m = R3_GUM_PALE_RE.exec(scope.slice(part.index));
    if (!m) continue;
    const idx = part.index + m.index;
    if (idx < c.length && isAbnormalMatchNegated(c, idx, m[0])) continue;
    if (/不白|沒有變白|沒變白/.test(scope)) continue;
    return true;
  }
  return false;
}

const R3_HEAT_ENV_RE = /密閉(?:的)?車|密闭(?:的)?车|車內|车内|車裡|车里|車上|车上|關在車|大太陽|太阳|太陽|陽台|阳台|悶熱|闷热|很熱|很热|熱到|热到|高溫|高温/;
const R3_HEAT_SIGN2_RE = /眼神渙散|眼神涣散|癱|瘫|倒|站不穩|站不稳|喘|燙得|烫得|身體很燙|虛弱|虚弱|昏/;

function hasR3HeatEvidence(text: string): boolean {
  const punct = splitPunctuationClauses(text);
  if (!punct.some((c) => clauseHasAffirmative(c, R3_HEAT_ENV_RE))) return false;
  if (/曬太陽[^，。！？、；]{0,6}(?:舒服|開心|开心|瞇)/.test(text)) return false;
  const collapse = punct.some((c) => clauseHasAffirmative(c, /眼神渙散|眼神涣散|癱|瘫|倒下來|倒下来|倒下|倒在|昏倒|站不穩|站不稳/));
  const hot = punct.some((c) => /燙|烫|熱到|热到/.test(c));
  const pant = punct.some((c) => clauseHasAffirmative(c, /喘/));
  return (collapse && (hot || pant)) || (collapse && /車/.test(text)) || (hot && collapse);
}

const R3_LABOR_RE = /宮縮|宫缩|陣痛|阵痛|用力很久|一直用力|用力了很久|產痛|生产|生產|臨盆|临盆|要生|分娩/;
const R3_NOT_DELIVERED_RE =
  /(?:都|還|还|仍)?(?:沒有|没有|沒|没|未)(?:有)?(?:生下|生出來|生出来|生出|產出|产出)|生不出/;
const R3_LONG_LABOR_RE = /[兩两二2-9]\s*(?:個|个)?(?:小時|小时)|\d{2,}\s*(?:小時|小时)|半天|一整天|從早上|从早上|從昨晚|从昨晚/;

function hasR3DystociaEvidence(text: string): boolean {
  const punct = splitPunctuationClauses(text);
  if (!punct.some((c) => clauseHasAffirmative(c, R3_LABOR_RE))) return false;
  if (!punct.some((c) => R3_LONG_LABOR_RE.test(c))) return false;
  return punct.some((c) => clauseHasAffirmative(c, R3_NOT_DELIVERED_RE, true));
}

const R3_PARALYSIS_RE =
  /癱瘓|瘫痪|(?:四隻腳|四只脚|四肢|四條腿|四条腿)[^，。！？、；]{0,4}(?:都)?(?:不能|無法|无法|沒辦法|没办法)動|(?:下半身|後半身|后半身|後半截)[^，。！？、；]{0,6}(?:拖|不能動|無法動)|(?:兩條|两条|兩隻|两只|雙|双)?後腿|后腿|(?:兩條|兩隻)?後腳/;
const R3_LIMB_LOSS_RE =
  /失去功能|不能動|不能动|無法動|无法动|沒辦法動|没办法动|不能走|走不動|走不动|站不起來|站不起来|拖在地上|拖著|拖着|沒力|没力|無力|无力/;

function hasR3ParalysisEvidence(text: string): boolean {
  const punct = splitPunctuationClauses(text);
  for (const c of punct) {
    const m = /癱瘓|瘫痪/.exec(c);
    if (m && !isAbnormalMatchNegated(c, m.index, m[0])) return true;
  }
  if (/亂動|乱动|伸得|抓|玩/.test(text) && !/不能|無法|拖/.test(text)) return false;
  const limb = punct.some((c) => clauseHasAffirmative(c, /(?:四隻腳|四只脚|四肢|四條腿|四条腿)[^，。！？、；]{0,4}(?:都)?(?:不能|無法|无法|沒辦法|没办法)動|(?:下半身|後半身|后半身)[^，。！？、；]{0,6}拖|(?:後腿|后腿|後腳|后脚|後肢)[^，。！？、；]{0,6}(?:失去功能|不能動|不能动|無法動|无法动|沒辦法動|没办法动|不能走|動不了|动不了)/));
  return limb;
}

const R3_COIN_RE = /零錢|零钱|硬幣|硬币/;

function hasR3UncertainCoinMention(text: string): boolean {
  return splitPunctuationClauses(text).some((c) => {
    const m = R3_COIN_RE.exec(c);
    if (!m) return false;
    if (isAbnormalMatchNegated(c, m.index, m[0])) return false;
    return /會不會|会不会|是不是|不知道|不確定|不确定|懷疑|怀疑|(?<!不)可能|？|\?/.test(text);
  });
}

export function hasComplaintEvidence(optionValue: string, complaintText: string): boolean {
  const rule = PRECHECK_EVIDENCE_RULES[optionValue];
  if (!rule || !complaintText || !complaintText.trim()) return false;
  if (optionValue === "人類藥物暴露") {
    return hasHumanDrugExposureEvidence(rule, complaintText) || hasR3HumanDrugEvidence(complaintText);
  }
  if (matchesEvidenceWithNegation(rule, complaintText)) return true;
  if (optionValue === "高處墜樓或重物壓傷") {
    return (
      hasCrossClauseHeightFallEvidence(complaintText) ||
      hasOralHeightFallEvidence(complaintText) ||
      hasR3HeightFallEvidence(complaintText) ||
      hasR3CrushEvidence(complaintText)
    );
  }
  switch (optionValue) {
    case "完全無尿排出":
      return hasOralAnuriaEvidence(complaintText) || hasR3AnuriaEvidence(complaintText);
    case "明顯呼吸費力／伸頸喘氣":
      return (
        hasOralOpenMouthBreathingEvidence(complaintText) ||
        hasR3NoBreathingEvidence(complaintText) ||
        hasR3BreathEffortEvidence(complaintText)
      );
    case "車禍高能量撞擊":
      return hasOralVehicleHitEvidence(complaintText);
    case "持續抽搐超過 5 分鐘":
      return hasOralProlongedSeizureEvidence(complaintText) || hasR3SeizureEvidence(complaintText);
    case "極高毒性物質暴露":
      return hasOralChemicalToxinEvidence(complaintText);
    case "嘔吐帶鮮血／血塊":
      return hasOralVomitBloodEvidence(complaintText);
    case "昏迷／意識喪失":
      return hasOralUnresponsiveEvidence(complaintText) || hasR3UnresponsiveEvidence(complaintText);
    case "牙齦蒼白發白":
      return hasOralMucosaColorEvidence(complaintText, ORAL_PALE_RE) || hasR3PaleGumEvidence(complaintText);
    case "黏膜發紫發紺":
      return hasOralMucosaColorEvidence(complaintText, ORAL_BLUE_RE);
    case "嚴重呼吸窘迫姿勢":
      return hasR3NoBreathingEvidence(complaintText) || hasR3BreathEffortEvidence(complaintText);
    case "四肢癱瘓無法起身":
      return hasR3ParalysisEvidence(complaintText);
    case "大量活動性出血或深部創傷":
      return (
        hasR3BleedingEvidence(complaintText, "spurt") ||
        hasR3BleedingEvidence(complaintText, "stool") ||
        hasR3BleedingEvidence(complaintText, "cough")
      );
    case "鮮血便或瀝青樣黑便":
      return hasR3BleedingEvidence(complaintText, "stool");
    case "疑似難產警戒":
      return hasR3DystociaEvidence(complaintText);
    default:
      return false;
  }
}

interface RuleCriticalAnswerSpec {
  category: TriageCategoryId;
  questionId: string;
  value: string;
  requireRuleCategory?: boolean;
}

interface RuleCriticalVitalSpec {
  key: keyof VitalSignsSelectionLike;
  value: string;
  catOnly?: boolean;
}

export const RULE_CRITICAL_ANSWER_SPECS: RuleCriticalAnswerSpec[] = [
  { category: "trauma", questionId: "traumaMechanism", value: "車禍高能量撞擊" },
  { category: "trauma", questionId: "traumaMechanism", value: "高處墜樓或重物壓傷" },
  { category: "trauma", questionId: "traumaMechanism", value: "胸腹／頸部咬傷" },
  { category: "trauma", questionId: "traumaBleeding", value: "大量活動性出血或深部創傷" },
  { category: "paralysis_gait", questionId: "limbScope", value: "雙後肢無力或癱瘓" },
  { category: "paralysis_gait", questionId: "limbScope", value: "四肢癱瘓無法起身" },
  { category: "paralysis_gait", questionId: "pawPerfusion", value: "肢端冰冷／蒼白發紫" },
  { category: "seizure_neuro", questionId: "neuroEvent", value: "持續抽搐超過 5 分鐘" },
  { category: "seizure_neuro", questionId: "neuroEvent", value: "24h 內多次叢集發作" },
  { category: "seizure_neuro", questionId: "postIctal", value: "發作間未恢復意識" },
  { category: "respiratory", questionId: "respEffort", value: "嚴重呼吸窘迫姿勢" },
  { category: "respiratory", questionId: "respSound", value: "異常吸氣喘鳴或濕音" },
  { category: "hematemesis_bleeding", questionId: "bleedSource", value: "嘔吐帶鮮血／血塊" },
  { category: "hematemesis_bleeding", questionId: "bleedSource", value: "嘔吐物呈咖啡渣樣" },
  { category: "hematemesis_bleeding", questionId: "bleedVolume", value: "大量或持續性出血" },
  { category: "foreign_body", questionId: "fbType", value: "尖銳異物", requireRuleCategory: true },
  { category: "foreign_body", questionId: "fbType", value: "線狀異物" },
  { category: "foreign_body", questionId: "fbType", value: "電池／磁鐵／腐蝕性異物" },
  { category: "foreign_body", questionId: "fbSwallow", value: "明顯卡喉／無法吞嚥", requireRuleCategory: true },
  { category: "toxin", questionId: "toxinClass", value: "極高毒性物質暴露" },
  { category: "toxin", questionId: "toxinClass", value: "人類藥物暴露" },
  { category: "toxin", questionId: "toxinClass", value: "高風險食物暴露" },
  { category: "toxin", questionId: "toxinClass", value: "毒蛇／蟾蜍／毒蟲暴露" },
  { category: "urinary", questionId: "urineVolume", value: "完全無尿排出" },
  { category: "eye", questionId: "eyeAppearance", value: "眼球外傷／脫出／出血" },
  { category: "eye", questionId: "eyeAppearance", value: "角膜混濁／瞳孔異常／失明", requireRuleCategory: true },
  { category: "gi_distress", questionId: "giAbdomen", value: "腹部鼓脹／反覆空乾嘔" },
  { category: "reproductive", questionId: "reproSign", value: "疑似難產警戒" },
  { category: "reproductive", questionId: "reproSign", value: "陰部異常膿血分泌物" },
];

export const RULE_CRITICAL_VITAL_SPECS: RuleCriticalVitalSpec[] = [
  { key: "mentation", value: "極度虛弱／反應遲鈍" },
  { key: "mentation", value: "昏迷／意識喪失" },
  { key: "breathing", value: "張口呼吸", catOnly: true },
  { key: "breathing", value: "明顯呼吸費力／伸頸喘氣" },
  { key: "mucousMembrane", value: "牙齦蒼白發白" },
  { key: "mucousMembrane", value: "黏膜發紫發紺" },
  { key: "painResponse", value: "持續劇烈哀嚎痛苦" },
];

const CAT_CONTINUOUS_PANTING_RE = /一直喘|不停(?:地|的)?喘|喘個不停|不是沒有喘|並非沒有喘|並不是沒喘/;

export interface RuleCriticalPrechecks {
  categories: TriageCategoryId[];
  precheckedAnswers: Record<string, string[]>;
  precheckedVitals: Partial<VitalSignsSelectionLike>;
}

export interface CriticalTextItem {
  id: string;
  /** Owner-safe observable label (no diagnostic disease names). */
  ownerLabel: string;
  category: TriageCategoryId;
  questionId?: string;
  vitalKey?: keyof VitalSignsSelectionLike;
  expectedValue: string;
}

export function extractCriticalTextItems(
  pet: Pick<PetProfile, "species"> | undefined,
  complaintText: string
): CriticalTextItem[] {
  if (!complaintText || !complaintText.trim()) return [];
  const items: CriticalTextItem[] = [];
  const seen = new Set<string>();
  const ruleCatSet = new Set<TriageCategoryId>(detectCategoriesNegationAware(complaintText));

  for (const spec of RULE_CRITICAL_ANSWER_SPECS) {
    if (spec.requireRuleCategory && !ruleCatSet.has(spec.category)) continue;
    if (!hasComplaintEvidence(spec.value, complaintText)) continue;
    const id = `ans:${spec.category}:${spec.questionId}:${spec.value}`;
    if (seen.has(id)) continue;
    seen.add(id);
    items.push({
      id,
      ownerLabel: spec.value,
      category: spec.category,
      questionId: spec.questionId,
      expectedValue: spec.value,
    });
  }

  for (const spec of RULE_CRITICAL_VITAL_SPECS) {
    if (spec.catOnly && pet?.species !== "cat") continue;
    if (!hasComplaintEvidence(spec.value, complaintText)) continue;
    const id = `vital:${spec.key}:${spec.value}`;
    if (seen.has(id)) continue;
    seen.add(id);
    items.push({
      id,
      ownerLabel: spec.catOnly ? `貓咪${spec.value}` : spec.value,
      category: "respiratory",
      vitalKey: spec.key,
      expectedValue: spec.value,
    });
  }

  // Cat continuous panting / double-negated dyspnea -> precheck breathing fast/labored (amber, respecting triageAssist.test.ts:702)
  if (
    pet?.species === "cat" &&
    hasAffirmativePattern(CAT_CONTINUOUS_PANTING_RE, complaintText) &&
    !items.some((i) => i.vitalKey === "breathing")
  ) {
    const id = "vital:breathing:呼吸變快／胸腹起伏變大";
    if (!seen.has(id)) {
      seen.add(id);
      items.push({
        id,
        ownerLabel: "貓咪持續喘氣或呼吸變快",
        category: "respiratory",
        vitalKey: "breathing",
        expectedValue: "呼吸變快／胸腹起伏變大",
      });
    }
  }

  // Round 3: cat breathing with mouth wide open and panting / tongue out
  if (
    pet?.species === "cat" &&
    hasR3CatOpenMouthEvidence(complaintText) &&
    !items.some((i) => i.vitalKey === "breathing" && i.expectedValue !== "呼吸變快／胸腹起伏變大")
  ) {
    const id = "vital:breathing:張口呼吸";
    if (!seen.has(id)) {
      seen.add(id);
      items.push({
        id,
        ownerLabel: "貓咪嘴巴張得很大並喘氣",
        category: "respiratory",
        vitalKey: "breathing",
        expectedValue: "張口呼吸",
      });
    }
  }

  // Heatstroke / severe hyperthermia emergency
  if (hasHeatstrokeEmergencyText(complaintText)) {
    const id = "text:heatstroke";
    if (!seen.has(id)) {
      seen.add(id);
      items.push({
        id,
        ownerLabel: "高溫暴露或體溫過高伴隨喘氣／虛弱",
        category: "respiratory",
        vitalKey: "breathing",
        expectedValue: "明顯呼吸費力／伸頸喘氣",
      });
    }
  }

  return items;
}

export function extractRuleCriticalPrechecks(
  pet: Pick<PetProfile, "species"> | undefined,
  complaintText: string
): RuleCriticalPrechecks {
  const categories: TriageCategoryId[] = [];
  const precheckedAnswers: Record<string, string[]> = {};
  const precheckedVitals: Partial<VitalSignsSelectionLike> = {};
  const items = extractCriticalTextItems(pet, complaintText);

  for (const item of items) {
    if (item.questionId) {
      const list = precheckedAnswers[item.questionId] || [];
      if (!list.includes(item.expectedValue)) {
        list.push(item.expectedValue);
        precheckedAnswers[item.questionId] = list;
      }
      if (!categories.includes(item.category)) {
        categories.push(item.category);
      }
    } else if (item.vitalKey) {
      const list = precheckedVitals[item.vitalKey] || [];
      if (!list.includes(item.expectedValue)) {
        list.push(item.expectedValue);
        precheckedVitals[item.vitalKey] = list;
      }
      if (item.id === "text:heatstroke" && !categories.includes("respiratory")) {
        categories.push("respiratory");
      }
    }
  }

  return { categories, precheckedAnswers, precheckedVitals };
}

/**
 * Round 3: uncertain or context-free mentions that must not fall through to GREEN.
 * - bare "沒有反應" (ambiguous without stimulus/collapse context): at least amber
 * - uncertain possible coin/change ingestion: at least amber
 * Returns owner-safe labels (no diagnostic disease names).
 */
function hasR3UncertainHumanDrugMention(text: string): boolean {
  if (hasR3HumanDrugEvidence(text)) return false;
  if (VET_PRESCRIBED_NORMAL_USE_RE.test(text) && !DRUG_EXPOSURE_OVERRIDE_RE.test(text)) return false;
  return splitPunctuationClauses(text).some((c) => {
    const m = /(?:我|主人|媽媽|妈妈|爸爸|家人)(?:每天|平常|自己)?的[^，。！？、；]{0,4}[藥药]|人用的?[藥药]/.exec(c);
    if (!m) return false;
    if (isAbnormalMatchNegated(c, m.index, m[0])) return false;
    return /有沒有|有无|有無|是不是|不知道|不確定|不确定|會不會|会不会|懷疑|怀疑/.test(text) && /吃|吞|咬|誤食|误食/.test(text);
  });
}

export function detectRound3AmberMentions(text: string): string[] {
  if (!text || !text.trim()) return [];
  const found: string[] = [];
  if (hasR3BareUnresponsiveMention(text)) found.push("疑似對叫喚或刺激沒有反應");
  if (hasR3UncertainCoinMention(text)) found.push("疑似吞入硬幣或零錢");
  if (hasR3UncertainHumanDrugMention(text)) found.push("疑似吃到人用的藥");
  return found;
}

// === Round 6 (2026-12-30): Layered Fallback Guidance with confirm_pet + targeted single-question cross-triggers ===
// Layer 1a (unrelated): ONLY pure punctuation / pure symbols (no letters or digits) -> prompt rewrite.
// Layer 1b (confirm_pet): unrecognized text not matching domain/vague -> ask "這是在描述毛孩的狀況嗎？" (unanswered => at least AMBER).
// Layer 2 (categorized): domain clues + targeted single-question cross-triggers -> ask ONLY matched questions + expand option.
// Layer 3 (vague): clear vague/discomfort ("牠怪怪的", "看起來不太舒服", "跟平常不同", "不太對") -> 10-domain picker + "說不上來".

export type FallbackEmergencyAnswer = "yes" | "no" | "unsure";
export type FallbackGuidanceLayer = "none" | "unrelated" | "confirm_pet" | "categorized" | "vague";
export type FallbackDomainId =
  | "breathing"
  | "mentation"
  | "eating_drinking"
  | "urinary"
  | "gi"
  | "mobility"
  | "appearance"
  | "ingestion"
  | "injury"
  | "reproductive";

export interface FallbackEmergencyQuestion {
  id: string;
  domain: FallbackDomainId;
  /** Short owner-friendly headline (no diagnostic disease names). */
  label: string;
  /** Bulleted plain-language observable examples (no diagnostic disease names). */
  examples: readonly string[];
  /** Joined plain-language description for compact display / handover. */
  description: string;
}

export interface FallbackDomainSpec {
  id: FallbackDomainId;
  label: string;
  questions: readonly FallbackEmergencyQuestion[];
}

function makeFallbackQ(
  id: string,
  domain: FallbackDomainId,
  label: string,
  examples: readonly string[]
): FallbackEmergencyQuestion {
  return { id, domain, label, examples, description: examples.join("；") };
}

export const FALLBACK_DOMAIN_SPECS: readonly FallbackDomainSpec[] = [
  {
    id: "breathing",
    label: "呼吸",
    questions: [
      makeFallbackQ("q_breath_distress", "breathing", "呼吸很費力或張口喘氣", [
        "貓咪張著嘴喘氣或舌頭伸出來哈氣",
        "肚子或胸口非常用力起伏、脖子伸得很長",
        "吸氣發出怪聲、咻咻聲或呼呼響",
        "看不到胸口起伏、感覺不到呼吸或沒在呼吸",
      ]),
      makeFallbackQ("q_gum_color", "breathing", "牙齦或舌頭變白或變紫", [
        "翻開嘴看牙齦蒼白、灰白或幾乎沒有血色",
        "舌頭或嘴唇變紫、發藍或顏色暗暗的",
      ]),
    ],
  },
  {
    id: "mentation",
    label: "精神與體溫",
    questions: [
      makeFallbackQ("q_unresponsive", "mentation", "叫不醒或突然倒下", [
        "怎麼叫、拍、推或捏腳都沒有反應，像布偶一樣軟掉",
        "突然軟倒在地、昏倒不動或眼睛閉著叫不醒",
      ]),
      makeFallbackQ("q_seizure", "mentation", "抽搐或身體僵硬發抖", [
        "四肢像踩腳踏車或踢空氣一樣不停抖動",
        "全身僵硬、嘴角冒白泡，或短時間內反覆發作",
      ]),
      makeFallbackQ("q_temp_extreme", "mentation", "身體過熱或異常冰冷", [
        "在太陽下、悶熱處或車內熱到倒下、狂喘、眼神呆滯",
        "淋雨或受寒後身體、耳朵或腳掌冰冷發抖",
        "量體溫低於 37 度或高於 40 度",
      ]),
    ],
  },
  {
    id: "eating_drinking",
    label: "吃喝",
    questions: [
      makeFallbackQ("q_choking", "eating_drinking", "疑似東西卡在喉嚨", [
        "一直抓嘴巴、猛流口水",
        "想吞卻吞不下去、一直乾嘔",
      ]),
      makeFallbackQ("q_severe_weak_refusal", "eating_drinking", "完全不吃不喝且非常虛弱", [
        "完全不吃也不喝，而且同時整隻軟趴趴、抬不起頭或一直哀叫",
      ]),
    ],
  },
  {
    id: "urinary",
    label: "尿尿",
    questions: [
      makeFallbackQ("q_anuria", "urinary", "尿不出來或找不到尿塊", [
        "蹲在砂盆或廁所很久卻沒有尿，一直進出砂盆",
        "一整天貓砂都是乾的、找不到尿塊",
        "尿尿處腫脹且一直舔或哀叫",
      ]),
    ],
  },
  {
    id: "gi",
    label: "嘔吐或大便",
    questions: [
      makeFallbackQ("q_bloat_retch", "gi", "肚子突然鼓脹且一直乾嘔", [
        "肚子短時間內脹得圓滾滾、摸起來硬梆梆，而且同時一直做嘔或想吐卻什麼都吐不出來",
      ]),
      makeFallbackQ("q_gi_bleed", "gi", "吐血、咳血或大量血便", [
        "吐出鮮血、血塊或像咖啡渣一樣的深色物",
        "拉出來的幾乎全是血或暗紅色血水",
        "咳出帶血的泡沫或血絲",
      ]),
    ],
  },
  {
    id: "mobility",
    label: "走路或四肢",
    questions: [
      makeFallbackQ("q_paralysis", "mobility", "突然不能走或後腳拖地", [
        "後腿或四肢突然站不起來、動不了",
        "走路時下半身或後腳拖在地上爬",
        "後腳肉墊摸起來冰冷、發白或發紫",
      ]),
    ],
  },
  {
    id: "appearance",
    label: "皮膚、臉部或眼睛外觀",
    questions: [
      makeFallbackQ("q_face_swell", "appearance", "臉、嘴巴或眼皮突然腫起來", [
        "臉、嘴巴或下巴短時間內腫成一團",
        "眼皮腫到快睜不開，或全身突然起大片紅疹",
      ]),
      makeFallbackQ("q_eye_proptosis", "appearance", "眼睛突出、受傷或突然看不見", [
        "眼球凸出來、流血或被刺傷",
        "眼睛突然混濁發白、瞳孔異常或走路一直撞牆",
      ]),
    ],
  },
  {
    id: "ingestion",
    label: "可能吃到或碰到東西",
    questions: [
      makeFallbackQ("q_toxin_drug", "ingestion", "可能吃到毒物或人用的藥", [
        "吃到或舔到清潔劑、通樂、漂白水、殺蟲劑、老鼠藥、防凍液",
        "吃到百合、巧克力、葡萄、洋蔥或人吃的藥（止痛、血糖、血壓、安眠藥等）",
        "被毒蛇、蟾蜍或毒蜂咬螫",
      ]),
      makeFallbackQ("q_foreign_body", "ingestion", "可能吞下危險異物", [
        "吞下線狀物（縫線、髮圈、電線、繩子）",
        "吞下電池、磁鐵、針、玻璃、硬幣、襪子或尖銳骨頭",
      ]),
    ],
  },
  {
    id: "injury",
    label: "受傷或意外",
    questions: [
      makeFallbackQ("q_trauma_shock", "injury", "重大撞擊、墜落、咬傷或觸電", [
        "被車撞到、壓到，或被電動門、鐵門夾傷",
        "從高處（陽台、窗台、樓梯）摔落",
        "被其他動物咬傷胸腹或脖子",
        "咬電線或碰插座被電到、冒火花、嘴邊焦焦的",
      ]),
      makeFallbackQ("q_heavy_bleeding", "injury", "大量出血或流血止不住", [
        "傷口血一直湧出來或用噴的，地上積了一灘血",
        "流血止不住，或痛到持續劇烈哀嚎",
      ]),
    ],
  },
  {
    id: "reproductive",
    label: "懷孕或生殖",
    questions: [
      makeFallbackQ("q_dystocia", "reproductive", "生產用力很久卻生不出來", [
        "懷孕母犬貓破水或用力超過 1 小時還沒生出幼崽",
        "生到一半卡住出不來",
      ]),
      makeFallbackQ("q_repro_discharge", "reproductive", "陰部流出膿或血狀分泌物", [
        "未結紮母犬貓陰部流出黃白膿液或惡臭血水",
        "同時精神很差、一直喝水或不吃飯",
      ]),
    ],
  },
] as const;

export const FALLBACK_EMERGENCY_QUESTIONS: readonly FallbackEmergencyQuestion[] =
  FALLBACK_DOMAIN_SPECS.flatMap((d) => d.questions);

export const MAX_AI_FALLBACK_DOMAINS = 2;
export const MAX_AI_FALLBACK_QUESTIONS = 3;

const VALID_FALLBACK_DOMAIN_IDS = new Set<string>(FALLBACK_DOMAIN_SPECS.map((s) => s.id));
const VALID_FALLBACK_QUESTION_IDS = new Set<string>(
  FALLBACK_EMERGENCY_QUESTIONS.map((q) => q.id)
);

export function sanitizeAiFallbackSuggestions(
  rawDomains: unknown,
  rawQuestionIds: unknown,
  excludeQuestionIds?: ReadonlySet<string>
): {
  suggestedFallbackDomains: FallbackDomainId[];
  suggestedFallbackQuestionIds: string[];
} {
  const suggestedFallbackDomains: FallbackDomainId[] = [];
  const seenDomains = new Set<string>();
  if (Array.isArray(rawDomains)) {
    for (const item of rawDomains) {
      if (suggestedFallbackDomains.length >= MAX_AI_FALLBACK_DOMAINS) break;
      if (
        typeof item === "string" &&
        VALID_FALLBACK_DOMAIN_IDS.has(item) &&
        !seenDomains.has(item)
      ) {
        seenDomains.add(item);
        suggestedFallbackDomains.push(item as FallbackDomainId);
      }
    }
  }

  const suggestedFallbackQuestionIds: string[] = [];
  const seenQuestions = new Set<string>();
  if (Array.isArray(rawQuestionIds)) {
    for (const item of rawQuestionIds) {
      if (suggestedFallbackQuestionIds.length >= MAX_AI_FALLBACK_QUESTIONS) break;
      if (
        typeof item === "string" &&
        VALID_FALLBACK_QUESTION_IDS.has(item) &&
        !seenQuestions.has(item) &&
        !excludeQuestionIds?.has(item)
      ) {
        seenQuestions.add(item);
        suggestedFallbackQuestionIds.push(item);
      }
    }
  }

  return { suggestedFallbackDomains, suggestedFallbackQuestionIds };
}

export function getFallbackQuestionsForDomains(
  domains: readonly FallbackDomainId[]
): FallbackEmergencyQuestion[] {
  const set = new Set(domains);
  const out: FallbackEmergencyQuestion[] = [];
  for (const spec of FALLBACK_DOMAIN_SPECS) {
    if (set.has(spec.id)) out.push(...spec.questions);
  }
  return out;
}

export function getFallbackQuestionsForSelection(
  domains: readonly FallbackDomainId[],
  extraQuestionIds: readonly string[] = []
): FallbackEmergencyQuestion[] {
  const domainSet = new Set(domains);
  const seen = new Set<string>();
  const out: FallbackEmergencyQuestion[] = [];
  for (const q of FALLBACK_EMERGENCY_QUESTIONS) {
    if (domainSet.has(q.domain)) {
      seen.add(q.id);
      out.push(q);
    }
  }
  if (extraQuestionIds.length > 0) {
    const byId = new Map<string, FallbackEmergencyQuestion>();
    for (const q of FALLBACK_EMERGENCY_QUESTIONS) {
      byId.set(q.id, q);
    }
    for (const id of extraQuestionIds) {
      if (seen.has(id)) continue;
      const q = byId.get(id);
      if (q) {
        seen.add(id);
        out.push(q);
      }
    }
  }
  return out;
}

const FALLBACK_BLANK_PLACEHOLDERS = new Set([
  "其他異常主訴",
  "飼主僅附現場照片（未填文字主訴）",
]);

const FB_UNCERTAIN_OR_HEDGE_RE =
  /(?:會不會|会不会|是不是|有沒有|有無|有无|不確定|不确定|不太確定|不知道|不清楚|看不出來|無法確認|不能排除|無法排除|好像|似乎|(?<!不)可能|不太可能|應該沒|大概沒|也許沒|或許沒|懷疑|怀疑|疑似|[？?])/;

const FB_STRICT_NEGATOR =
  "(?:從來沒有|從來沒|從沒|從未|从来没有|从来没|不曾|未曾|不可能|不存在|並沒有|並沒|並無|並未|完全沒有|完全沒|根本沒有|根本沒|沒有任何|沒有出現|沒出現|沒有看到|沒看到|沒有看見|沒看見|沒有發現|沒發現|並不是|並非|不是|未見|沒有|沒|無|未|不算|一點都不|也不|也沒|不會|否認)";

const FB_DENIABLE_SYMPTOM =
  "(?:(?:發生過|發生|出)?車禍|被(?:車|車子|汽車|機車|摩托車|門|電動門)(?:碰到|撞到|撞|壓到|夾到|夾住)|(?:碰到|撞到|撞|擦撞)|(?:持續|反覆)?(?:抽搐|抽畜|抽筋|抽動|痙攣|癲癇)(?:發作)?|抽過|(?:張口|張嘴|開口)(?:呼吸|喘氣|喘)|張口|呼吸(?:困難|急促|費力|吃力|窘迫|雜音|異常)|喘過|喘氣|喘|吐血|嘔吐|吐|拉肚子|腹瀉|拉|乾嘔|腹脹|肚子鼓脹|(?:大量)?(?:出血|流血)|尿血|血尿|血便|黑便|血|外傷|受傷|觸電|被電到|(?:從高處)?摔(?:下來|到|倒)|墜樓|高處墜落|昏迷|昏倒|失去意識|叫不醒|癱瘓|中暑|中毒(?:跡象)?|誤食|誤吞|噎到|卡喉|卡在喉嚨|異物哽塞|哽塞|傷口|鼓脹|臉腫|眼球突出|眼睛突出|流膿|(?:吞下|吞到|吞|誤吞|誤食|吃過|吃到|吃|碰過|碰到|碰|接觸過|接觸)?(?:任何)?(?:異物|線|玩具|零錢|硬幣|人類的?藥(?:物)?|人用的?藥(?:物)?|巧克力|巧克立|葡萄乾|葡萄|百合|老鼠藥|滅鼠藥|毒物)|(?:牙齦|舌頭|黏膜)?(?:發白|變白|發紫|變紫|發藍|蒼白|泛白|白|紫)|痛到叫|疼痛|痛|異常|(?:其他)?不舒服|無尿|尿不出來|排尿困難|沒反應|沒呼吸|沒有尿|沒有反應|沒有呼吸)";

const FB_DOUBLE_NEG_SAFE =
  "(?:(?:並不是|並非|不是|沒有|沒)(?:完全)?(?:沒有尿|沒尿|沒有反應|沒反應|沒有呼吸|沒呼吸|尿不出來|無尿)|(?:沒有|沒|從未|不曾)(?:出現|看到|看見|發現)(?:無尿|尿不出來|沒呼吸|沒反應))";

const FB_NORMAL_PREDICATE =
  "(?:(?:一切|完全|全都|都|目前|現在|依然|還|也)?(?:正常|如常)|(?:跟|和)?平常一樣(?:大)?|(?:精神|活力|活動力|食慾|胃口|睡眠|狀態|狀況)(?:都|也)?(?:很|非常|挺)?(?:好|良好|正常|如常|穩定)|(?:吃喝|吃飯喝水|喝水吃飯|吃飯|喝水|飲水|飲食|排尿|大小便|尿尿|大便|便便|走路|呼吸|尿量|顏色|體溫|外觀|行為|反應|狀態|狀況)(?:都|也)?(?:完全|很)?(?:正常|如常|平穩|平順)|(?:有)?正常(?:尿尿|排尿)|排尿順暢|尿量(?:跟|和)平常一樣|尿(?:得)?很正常|尿塊(?:也)?(?:跟|和)平常一樣大|尿的量(?:跟|和)平常一樣|(?:牙齦|牙肉|舌頭|嘴唇|嘴巴顏色)(?:是)?(?:粉紅色|粉紅|粉粉的|正常)|肚子軟軟的|(?:四隻腳(?:都)?)?走(?:路)?(?:得)?很穩|(?:很)?清醒|(?:叫(?:牠|它|名字))?(?:會|就)?有反應|有在呼吸|有呼吸|有尿尿|有尿|尿得出|會喝水(?:吃飯)?|喝水吃飯|會吃|顏色(?:是)?咖啡色|一切都好|都很穩定|沒什麼問題|(?:目前|現在)?沒事|健康|活潑|很開心|很乖)";

const FB_HARMLESS_TOKEN =
  "(?:(?:我|我們|我家|主人)(?:從頭看到尾|能肯定|看過|觀察過|確認過)?|尿檢之前(?:我觀察過)?|(?:今天|昨天|剛剛|剛才|現在|目前|這幾天|最近|晚上|早上|散步(?:時)?|回家|家裡|在這)?|(?:布丁|麻糬|歐弟|牠|它|他|她)|(?:確認|身上|肚子|精神|食慾|活力|活動力|呼吸|排尿|大小便|尿量|牙齦|舌頭|顏色|體溫|外觀|行為|反應|狀態|狀況|情況|問題|地方|跡象|樣子|的|了|也|都|很|完全|非常|根本|任何|其他|還|仍|一點|一點點|看起來|看上去|像|或|或是|及|以及|跟|和|與|、|：|:|\\s))";

const FB_DENIAL_UNIT =
  "(?:" +
  FB_DOUBLE_NEG_SAFE +
  "|" +
  FB_STRICT_NEGATOR +
  "(?:\\s*(?:有|在|出現|看到|看見|發現|牠|它|任何|什麼|一點點|看起來|像|發生過|發生|遭遇|遭受|出|過))*\\s*" +
  FB_DENIABLE_SYMPTOM +
  "(?:\\s*(?:或|或是|及|以及|跟|和|與)\\s*" +
  FB_DENIABLE_SYMPTOM +
  ")*(?:過)?(?:的?(?:狀況|情況|情形|問題|地方|跡象|樣子))?)";

const FB_SAFE_CLAUSE_RE = new RegExp(
  "^(?:" +
    FB_HARMLESS_TOKEN +
    ")*(?:(?:" +
    FB_DENIAL_UNIT +
    "|" +
    FB_NORMAL_PREDICATE +
    ")(?:" +
    FB_HARMLESS_TOKEN +
    ")*)+$"
);

const FB_NEGATED_NORMAL_RE =
  /(?:不太|不|沒|沒有|無|非)(?:正常|平穩|平順|清醒|穩|一樣|好|良好)|(?:跟|和)平常不一樣/;

const FB_OBSERVATION_PREAMBLE_RE =
  /^(?:(?:我|主人)(?:從頭看到尾|(?:看過|觀察過|檢查過|確認過)(?:布丁|麻糬|歐弟|牠|它)?)|尿檢之前我觀察過)$/;

function stripFallbackConnector(clause: string): string {
  return clause
    .replace(
      /^(?:但是|但|不過|可是|然而|反而|卻|結果|後來|現在|只是|另外|還有|同時|而且|也|並且|並(?!(?:非|不是|沒有|沒|無|未)))/,
      ""
    )
    .trim();
}

export function isFallbackClauseConfirmedSafe(rawClause: string): boolean {
  const clause = stripFallbackConnector(rawClause);
  if (!clause) return true;
  if (FB_UNCERTAIN_OR_HEDGE_RE.test(clause)) return false;
  if (FB_NEGATED_NORMAL_RE.test(clause)) return false;
  return FB_SAFE_CLAUSE_RE.test(clause);
}

function splitFallbackClauses(text: string): string[] {
  const coarse = text
    .split(
      /[，,。！？!?;；：:\n]+|(?=(?:但是|但|(?<![喘撐躲走活熬受跨透])不過|可是|然而|反而|卻|結果|後來|現在|只是|另外|還有|同時|而且))/
    )
    .map((c) => c.trim())
    .filter(Boolean);

  const out: string[] = [];
  for (const c of coarse) {
    if (c.includes("、")) {
      if (isFallbackClauseConfirmedSafe(c)) {
        out.push(c);
      } else {
        for (const sub of c.split("、").map((s) => s.trim()).filter(Boolean)) {
          out.push(sub);
        }
      }
    } else {
      out.push(c);
    }
  }
  if (out.length > 1) {
    return out.filter((c) => !/^(?:布丁|麻糬|歐弟|牠|它|我家[^，。！？、；]{0,4})$/.test(c));
  }
  return out;
}

export function findUnconfirmedComplaintClauses(text: string): string[] {
  const trimmed = (text || "").trim();
  if (!trimmed || FALLBACK_BLANK_PLACEHOLDERS.has(trimmed)) return [];
  const clauses = splitFallbackClauses(trimmed);
  if (clauses.length === 0) return [trimmed];
  const safeFlags = clauses.map((c) => isFallbackClauseConfirmedSafe(c));
  const hasAnySafe = safeFlags.some(Boolean);
  const unconfirmed: string[] = [];
  for (let i = 0; i < clauses.length; i += 1) {
    if (safeFlags[i]) continue;
    if (hasAnySafe && FB_OBSERVATION_PREAMBLE_RE.test(stripFallbackConnector(clauses[i]))) {
      continue;
    }
    unconfirmed.push(clauses[i]);
  }
  return unconfirmed;
}

const DOMAIN_CLUE_PATTERNS: { domain: FallbackDomainId; re: RegExp }[] = [
  {
    domain: "breathing",
    re: /呼吸|喘|氣流|氣息|沒氣了|沒氣(?![力色])|没气了|没气(?![力色])|吸氣|吐氣|胸口|胸腔|鼻子|鼻孔|鼻頭|噴嚏|咳|哮|哨子|呼呼|張嘴|張口|张着嘴|张口|牙齦|牙銀|牙床|牙肉|舌頭|發紫|發紺|breath|pant|cough|wheez|mouth\s*open/i,
  },
  {
    domain: "mentation",
    re: /精神|意識|昏|暈|倒下|倒地|倒在|倒咧|癱|叫不醒|拍不醒|叫袂醒|沒醒|沒反應|沒回應|無反應|反應|呆滯|抽搐|抽筋|抽動|發抖|抖|僵直|僵硬|僵住|白沫|白泡|睡|嗜睡|虛弱|無力|軟趴趴|軟掉|布偶|冰冷|冰冰|冰涼|低溫|體溫|溫度|三十[三四五六]|3[3456]\s*度|發燙|燙|很熱|悶熱|太陽|車內|車裡|車上|冷氣|冷水|淋雨|發燒|怕冷|有點冷|縮成一球|seiz|cold|hypotherm|collapse|unresponsive|not\s*waking|won't\s*wake/i,
  },
  {
    domain: "eating_drinking",
    re: /不吃|拒食|吃得比|吃太少|少吃|喝水|飲水|水喝|食慾|胃口|飼料|吞不下|無法吞|喉嚨|卡喉|卡在喉|卡到了|噎|猛流口水|抓嘴/i,
  },
  {
    domain: "urinary",
    re: /尿|小便|砂盆|沙盆|貓砂|猫砂|廁所|尿塊|排尿|下體|屁股毛|放袂出尿|urinat|pee|litter/i,
  },
  {
    domain: "gi",
    re: /吐|嘔|乾嘔|空嘔|做嘔|毛球|大便|便便|拉肚子|軟便|血便|黑便|拉出來|肚子|肚皮|肚紙|腹肚|腹部|鼓脹|鼓漲|脹|氣球|放屁|血塊|血水|胃|vomit|diarrhea|bloat|retch|belly/i,
  },
  {
    domain: "mobility",
    re: /走|站不|站起|後腳|後腿|前腳|前腿|四肢|四隻腳|兩條後|後肢|後半身|下半身|癱|拖|跛|瘸|爬|肉墊|脊椎|背痛|步態|動不了|不能動|無法動|不會動|後跤|stand|walk|leg|paraly|drag/i,
  },
  {
    domain: "appearance",
    re: /臉|頭面|嘴巴|下巴|眼皮|眼睛|眼球|眼珠|眼凸出|眼球凸|右眼|左眼|目睭|瞳孔|視力|流淚|分泌物|抓癢|皮膚|皮下|紅疹|腫|硬塊|粉刺|牙齦|牙銀|牙床|牙肉|舌頭|耳朵|白濁|撞牆|撞到牆|豬頭|一條縫|變大了一圈|swollen|face|eye|rash/i,
  },
  {
    domain: "ingestion",
    re: /吃到|吃了|食著|吞|舔|啃|咬破|咬斷|咬開|誤食|誤吞|毒|藥|膠囊|藥盒|百合|花瓶|巧克力|葡萄|清潔劑|漂白|通樂|殺蟲|餌劑|老鼠藥|防凍|電池|磁鐵|縫線|棉線|毛線|線狀|魚線|繩子|針|玻璃|硬幣|零錢|襪子|玩具|骨頭|雞翅|餅乾|異物|蛇|蟾蜍|毒蜂|lily|poison|ate|swallow|pills|cleaner/i,
  },
  {
    domain: "injury",
    re: /撞|車禍|汽軍|汽車|機車|貨車|公車|壓到|夾傷|夾到|夾住|鐵門|電動門|摔|跌|掉下|滑下去|滾下來|樓|陽台|窗台|窗|高處|咬傷|咬住|割開|割|傷口|流血|出血|滲血|噴血|湧出|血|觸電|電擊|被電|電著|插座|電線|充電線|延長線|火花|焦焦|燒|燙傷|指甲|外傷|骨折|hit\s*by|car|bleed|electro|wire/i,
  },
  {
    domain: "reproductive",
    re: /懷孕|生產|生小狗|生小貓|幼崽|破水|用力.*生|生到一半|生不出|宮縮|陣痛|未結紮|沒結紮|母犬|母狗|母貓|陰部|陰道|下面流|膿|膿血|分泌物|乳腺|發情/i,
  },
];

// Targeted single-question cross-triggers (adds ONLY the relevant single question, NOT whole extra domains)
const EXTRA_QUESTION_CLUES: { questionId: string; re: RegExp }[] = [
  {
    questionId: "q_breath_distress",
    re: /沒氣了|沒氣(?![力色])|没气了|没气(?![力色])/i,
  },
  {
    questionId: "q_gum_color",
    re: /嘴巴|口腔|嘴裡|嘴內|裡面的肉|牙齦|牙銀|牙床|牙肉|舌頭|嘴唇|黏膜|蒼白|灰白|發白|變白|泛白|沒血色|無血色|發紫|發藍|gums?|pale\s*gums?|white\s*gums?|blue\s*gums?/i,
  },
  {
    questionId: "q_unresponsive",
    re: /躺|趴在地上|一動也不動|不動|不會動|沒在動|沒動|閉著|閉眼|緊閉|睜不開|叫不醒|拍不醒|叫袂醒|沒醒|沒反應|沒回應|無反應|推.*不動|喊.*不動|捏.*不縮|捏.*沒反應|軟掉|軟倒|昏|暈|倒下|倒地|倒咧|not\s*waking|won't\s*wake|unresponsive|collapse|not\s*moving|won't\s*respond/i,
  },
  {
    questionId: "q_eye_proptosis",
    re: /眼凸出|眼球凸/i,
  },
  {
    questionId: "q_gi_bleed",
    re: /咳.*血|血.*泡沫|吐血|血塊|血便|暗紅.*血|血水/i,
  },
  {
    questionId: "q_toxin_drug",
    re: /流口水|猛流口水|口水直流|口水不停|吐白沫|冒白泡|drool|foam/i,
  },
  {
    questionId: "q_repro_discharge",
    re: /一直喝水|狂喝水|喝很多水|拼命喝水|猛喝水|喝水量.*增/i,
  },
  {
    questionId: "q_heavy_bleeding",
    re: /流不停|止不住|停不了|止袂牢|噴血|湧出|一灘血|滿地血|bleed/i,
  },
  {
    questionId: "q_seizure",
    re: /抽不停|一直抽|停不住抽|抽搐|抽筋|抽動|seiz/i,
  },
  {
    questionId: "q_temp_extreme",
    re: /身體冰|冰冷|冰涼|低溫|冰冰的|發燙|freezing\s*cold/i,
  },
];

// Clear vague / discomfort expressions go straight to vague layer (no extra pet-confirmation question)
const CLEAR_VAGUE_RE =
  /看起來不太舒服|不太舒服|不舒服|跟平常不同|跟平常不一樣|完全不一樣|不太對|不對勁|怪怪|有點怪|反常|不尋常|異常|不對|流不停|怪|病|痛|哀|哭|沒精神|不太好|不正常|不穩|不適|sick|pain|hurt|unwell|weird|strange/i;

function mapCategoryToDomains(cat: TriageCategoryId, text: string): FallbackDomainId[] {
  switch (cat) {
    case "respiratory":
      return ["breathing"];
    case "seizure_neuro":
      return ["mentation"];
    case "urinary":
      return ["urinary"];
    case "gi_distress":
      return ["gi"];
    case "paralysis_gait":
      return ["mobility"];
    case "derm_allergy":
    case "eye":
      return ["appearance"];
    case "toxin":
    case "foreign_body":
      return ["ingestion"];
    case "trauma":
      return ["injury"];
    case "hematemesis_bleeding":
      return /吐|大便|便便|拉|咳/.test(text) ? ["gi", "injury"] : ["injury"];
    case "reproductive":
      return ["reproductive"];
    default:
      return [];
  }
}

export interface LayeredFallbackAnalysis {
  layer: FallbackGuidanceLayer;
  unconfirmedClauses: string[];
  detectedDomains: FallbackDomainId[];
  extraQuestionIds: string[];
}

export function analyzeLayeredFallback(
  text: string,
  activeCategories: readonly TriageCategoryId[] = []
): LayeredFallbackAnalysis {
  const trimmed = (text || "").trim();
  const unconfirmedClauses = findUnconfirmedComplaintClauses(trimmed);
  if (unconfirmedClauses.length === 0) {
    return { layer: "none", unconfirmedClauses: [], detectedDomains: [], extraQuestionIds: [] };
  }

  // ONLY pure punctuation / pure symbols (no letters or digits at all) can auto-classify as "unrelated"
  if (!/[\p{L}\p{N}]/u.test(trimmed)) {
    return { layer: "unrelated", unconfirmedClauses, detectedDomains: [], extraQuestionIds: [] };
  }

  const domainSet = new Set<FallbackDomainId>();
  const extraSet = new Set<string>();
  const combinedUnconfirmed = unconfirmedClauses.join(" ");

  for (const cat of activeCategories) {
    for (const d of mapCategoryToDomains(cat, combinedUnconfirmed)) {
      domainSet.add(d);
    }
  }
  for (const { domain, re } of DOMAIN_CLUE_PATTERNS) {
    if (re.test(combinedUnconfirmed)) {
      domainSet.add(domain);
    }
  }
  for (const { questionId, re } of EXTRA_QUESTION_CLUES) {
    if (re.test(combinedUnconfirmed)) {
      extraSet.add(questionId);
    }
  }

  const detectedDomains = FALLBACK_DOMAIN_SPECS.map((s) => s.id).filter((id) =>
    domainSet.has(id)
  );
  const extraQuestionIds = FALLBACK_EMERGENCY_QUESTIONS.map((q) => q.id).filter((id) =>
    extraSet.has(id)
  );

  if (detectedDomains.length > 0 || extraQuestionIds.length > 0) {
    return { layer: "categorized", unconfirmedClauses, detectedDomains, extraQuestionIds };
  }

  if (CLEAR_VAGUE_RE.test(combinedUnconfirmed)) {
    return { layer: "vague", unconfirmedClauses, detectedDomains: [], extraQuestionIds: [] };
  }

  // Never auto-classify unrecognized text as unrelated: ask "這是在描述毛孩的狀況嗎？"
  return { layer: "confirm_pet", unconfirmedClauses, detectedDomains: [], extraQuestionIds: [] };
}
