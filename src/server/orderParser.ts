import type { CatalogItem, OrderLineItem, PaymentMode } from "../../shared/types.js";
import { SHOP_CATALOG } from "./catalog.js";

const BENGALI_DIGITS: Record<string, string> = {
  "০": "0",
  "১": "1",
  "২": "2",
  "৩": "3",
  "৪": "4",
  "৫": "5",
  "৬": "6",
  "৭": "7",
  "৮": "8",
  "৯": "9",
};

export function normalizeDigits(input: string): string {
  return input.replace(/[০-৯]/g, (ch) => BENGALI_DIGITS[ch] ?? ch);
}

export interface RawParseResult {
  items: OrderLineItem[];
  unmatchedPhrases: string[];
  isRepeatOrder: boolean;
  isBalanceQuery: boolean;
  detectedPaymentAmount: number | null;
  detectedPartialRatio: number | null;
  detectedPaymentMode: PaymentMode;
  promiseNote: string | null;
  preferenceNotes: string[];
}

const REPEAT_PATTERNS = [
  /ager\s*(barer\s*)?moto/i,
  /aager\s*(barer\s*)?moto/i,
  /same\s*(as\s*)?(last\s*(week|time|month)?|before|usual)/i,
  /usual\s*order/i,
  /repeat\s*(last\s*)?order/i,
  /pichle\s*(baar|bar|hafte)\s*jaisa/i,
  /আগের\s*(বারের\s*)?মতো/,
  /গত\s*সপ্তাহের\s*মতো/,
];

const BALANCE_QUERY_PATTERNS = [
  /koto\s*(baki|due|holo|taka)/i,
  /baki\s*koto/i,
  /total\s*(baki|due|hisab|hishab)/i,
  /hisab\s*(dao|pathao|koto)/i,
  /how\s*much\s*(due|pending|balance)/i,
  /কত\s*বাকি/,
  /হিসাব/,
];

const BAKI_PATTERNS = [
  /\bbaki\b/i,
  /\bbaaki\b/i,
  /\budhar\b/i,
  /\bkhata\b/i,
  /likhe\s*rakh/i,
  /likhe\s*rekho/i,
  /pore\s*debo/i,
  /sunday\s*debo/i,
  /monday\s*debo/i,
  /kal\s*debo/i,
  /porshu\s*debo/i,
  /mas\s*shesh/i,
  /month\s*end/i,
  /বাকি/,
];

const PAYMENT_KEYWORDS = [
  /\bjama\b/i,
  /\bpaid\b/i,
  /\bpay\b/i,
  /\bdiyechh?i\b/i,
  /\bdilam\b/i,
  /\bdiya\b/i,
  /\bsettled\b/i,
  /\bupi\b/i,
  /\bgpay\b/i,
  /\bphonepe\b/i,
  /\bpaytm\b/i,
  /\bcash\b/i,
  /জমা/,
  /দিলাম/,
];

function convertUnitQuantity(rawQty: number, rawUnit: string | undefined, item: CatalogItem): number {
  if (!rawUnit) return rawQty;
  const u = rawUnit.toLowerCase();

  if (item.unit === "kg") {
    if (u === "g" || u === "gm" || u === "gram" || u === "grams" || u === "গ্রাম") {
      return Number((rawQty / 1000).toFixed(3));
    }
    return rawQty;
  }

  if (item.unit === "L") {
    if (u === "ml" || u === "মিলি") {
      return Number((rawQty / 1000).toFixed(3));
    }
    return rawQty;
  }

  if (item.unit === "pcs" && (u === "dozen" || u === "doz" || u === "ডজন")) {
    return rawQty * 12;
  }

  return rawQty;
}

function findMatchingCatalogItem(clause: string, lastOrderItems: OrderLineItem[] = []): CatalogItem | null {
  const lower = clause.toLowerCase();

  const prioritized = [...SHOP_CATALOG].sort((a, b) => {
    const maxA = Math.max(...a.aliases.map((al) => al.length));
    const maxB = Math.max(...b.aliases.map((al) => al.length));
    return maxB - maxA;
  });

  const genericOil = /\b(tel|oil)\b|তেল/i.test(lower) && !/fortune|dhara|ফরচুন|ধারা/i.test(lower);
  if (genericOil) {
    const rememberedOil = lastOrderItems.find((i) => i.catalogId.includes("oil"));
    if (rememberedOil) {
      const cat = SHOP_CATALOG.find((c) => c.id === rememberedOil.catalogId);
      if (cat) return cat;
    }
  }

  const genericRice = /\b(chal|chaal|rice)\b|চাল/i.test(lower) && !/miniket|gobindobhog|মিনিকেট|গোবিন্দভোগ/i.test(lower);
  if (genericRice) {
    const rememberedRice = lastOrderItems.find((i) => i.catalogId.includes("chal"));
    if (rememberedRice) {
      const cat = SHOP_CATALOG.find((c) => c.id === rememberedRice.catalogId);
      if (cat) return cat;
    }
  }

  for (const item of prioritized) {
    for (const alias of item.aliases) {
      const escaped = alias.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      const isAscii = /^[\x00-\x7F]+$/.test(alias);
      const regex = isAscii ? new RegExp(`\\b${escaped}\\b`, "i") : new RegExp(escaped, "i");
      if (regex.test(lower)) {
        return item;
      }
    }
  }
  return null;
}

function extractQuantity(clause: string, item: CatalogItem): number {
  const normalized = normalizeDigits(clause);
  if (/\bhalf\b|\badha\b|\b500\s*(g|gm|ml)\b/i.test(normalized)) {
    if (item.unit === "kg" || item.unit === "L") return 0.5;
  }

  const qtyMatch = normalized.match(
    /(\d+(?:\.\d+)?)\s*(kg|kgs|কেজি|g|gm|gram|grams|গ্রাম|l|ltr|litre|liter|লিটার|ml|মিলি|pkt|packet|packets|প্যাকেট|pcs|pc|piece|pieces|dozen|doz|ডজন)?\b/i
  );
  if (qtyMatch) {
    const num = Number(qtyMatch[1]);
    if (Number.isFinite(num) && num > 0 && num <= 500) {
      return convertUnitQuantity(num, qtyMatch[2], item);
    }
  }

  return item.defaultQty;
}

function extractPromisesAndPreferences(text: string): { promiseNote: string | null; preferenceNotes: string[] } {
  const normalized = normalizeDigits(text);
  let promiseNote: string | null = null;
  const preferenceNotes: string[] = [];

  const promiseMatch = normalized.match(
    /(sunday|monday|tuesday|wednesday|thursday|friday|saturday|kal|porshu|tomorrow|month\s*end|mas\s*shesh|salary|1st|next\s*week)[^,.!\n]{0,40}(debo|dibo|pay|settle|clear|দিব|দেবো)/i
  );
  if (promiseMatch) {
    promiseNote = `Promised settlement: "${promiseMatch[0].trim()}"`;
  } else if (/sunday\s*debo|kal\s*debo|porshu\s*debo|pore\s*debo|month\s*end/i.test(normalized)) {
    const m = normalized.match(/(sunday|kal|porshu|pore|month\s*end)[^,.!\n]{0,25}/i);
    if (m) promiseNote = `Payment timing note: "${m[0].trim()}"`;
  }

  const prefPatterns: Array<{ regex: RegExp; label: (m: RegExpMatchArray) => string }> = [
    {
      regex: /(?:loose|khola)\s*(?:oil|tel|chal)?\s*(?:na|nahi|lagbe\s*na|pathaben\s*na|no)/i,
      label: () => "Prefers sealed branded packs/bottles — no loose oil/grains",
    },
    {
      regex: /(?:delivery|patha[ob]|send|debe)[^,.!\n]{0,35}(?:after|por|pore)\s*(\d{1,2}\s*(?:pm|am|ta|tar)?)/i,
      label: (m) => `Prefers delivery after ${m[1].trim()}`,
    },
    {
      regex: /(?:after|por|pore)\s*(\d{1,2}\s*(?:pm|am|ta))\b/i,
      label: (m) => `Preferred delivery window: after ${m[1].trim()}`,
    },
    {
      regex: /(?:ground\s*floor|gate|flat\s*\w+|son\s*will\s*(?:pick|collect)|chele\s*niye\s*jabe|daughter\s*will)/i,
      label: (m) => `Delivery / pickup note: "${m[0].trim()}"`,
    },
    {
      regex: /(?:bottle|pouch|sealed|packet)\s*(?:chai|lagbe|dao|only|prefer)/i,
      label: (m) => `Packaging preference: "${m[0].trim()}"`,
    },
  ];

  for (const p of prefPatterns) {
    const match = normalized.match(p.regex);
    if (match) {
      const note = p.label(match);
      if (!preferenceNotes.includes(note)) {
        preferenceNotes.push(note);
      }
    }
  }

  return { promiseNote, preferenceNotes };
}

export function parseWhatsAppMessage(rawText: string, lastOrderItems: OrderLineItem[] = []): RawParseResult {
  const text = normalizeDigits(rawText.trim());
  const isRepeatOrder = REPEAT_PATTERNS.some((re) => re.test(text));
  const isBalanceQuery = BALANCE_QUERY_PATTERNS.some((re) => re.test(text));

  let detectedPartialRatio: number | null = null;
  if (/(?:pay|paid|debo|dibo|dilam|give)?\s*(?:half|50%|ardhek|ordhek)/i.test(text)) {
    detectedPartialRatio = 0.5;
  }

  let detectedPaymentMode: PaymentMode = "baki";
  if (detectedPartialRatio !== null) {
    detectedPaymentMode = "partial";
  } else if (/\bupi\b|\bgpay\b|\bphonepe\b|\bpaytm\b/i.test(text)) {
    detectedPaymentMode = "upi";
  } else if (/\bcash\b|\bhaate\b/i.test(text)) {
    detectedPaymentMode = "cash";
  } else if (BAKI_PATTERNS.some((re) => re.test(text))) {
    detectedPaymentMode = "baki";
  }

  let detectedPaymentAmount: number | null = null;
  const hasPaymentKeyword = PAYMENT_KEYWORDS.some((re) => re.test(text));
  if (hasPaymentKeyword && detectedPartialRatio === null) {
    const amtMatch = text.match(/(?:rs\.?|₹|inr)?\s*(\d{2,6})\s*(?:taka|tk|rs|rupees|টাকা)?/i);
    if (amtMatch) {
      const amount = Number(amtMatch[1]);
      if (Number.isFinite(amount) && amount >= 10) {
        detectedPaymentAmount = amount;
        if (detectedPaymentMode === "baki") {
          detectedPaymentMode = /\bupi\b|\bgpay\b|\bphonepe\b|\bpaytm\b/i.test(text) ? "upi" : "cash";
        }
      }
    }
  }

  // Split into clauses on commas, newlines, sentence periods (not decimals), "ar", "and", "plus", "&", "+"
  const clauses = text
    .split(/[\n,;]+|(?<!\d)\.(?!\d)|\b(?:ar|aar|and|aur|plus)\b|আর|\+|&/i)
    .map((c) => c.trim())
    .filter(Boolean);

  const itemsMap = new Map<string, OrderLineItem>();
  const unmatchedPhrases: string[] = [];

  for (const clause of clauses) {
    if (
      BALANCE_QUERY_PATTERNS.some((re) => re.test(clause)) ||
      /(?:loose|khola)\s*(?:oil|tel|chal)?\s*(?:na|nahi|lagbe\s*na|pathaben\s*na|no)/i.test(clause)
    ) {
      continue;
    }

    // Strip leading repeat phrase if user wrote "same as last week plus 2 kg atta" without punctuation
    const cleanedClause = clause
      .replace(/same\s*(as\s*)?(last\s*(week|time|month)?|before|usual)/gi, "")
      .replace(/ager\s*(barer\s*)?moto/gi, "")
      .trim();

    if (!cleanedClause) continue;

    const catalogItem = findMatchingCatalogItem(cleanedClause, lastOrderItems);
    if (catalogItem) {
      const qty = extractQuantity(cleanedClause, catalogItem);
      const totalPrice = Math.round(qty * catalogItem.pricePerUnit);
      const existing = itemsMap.get(catalogItem.id);
      if (existing) {
        const mergedQty = Number((existing.qty + qty).toFixed(3));
        existing.qty = mergedQty;
        existing.totalPrice = Math.round(mergedQty * catalogItem.pricePerUnit);
      } else {
        itemsMap.set(catalogItem.id, {
          catalogId: catalogItem.id,
          name: catalogItem.name,
          qty,
          unit: catalogItem.unit,
          unitPrice: catalogItem.pricePerUnit,
          totalPrice,
        });
      }
    } else if (
      cleanedClause.length > 3 &&
      !BAKI_PATTERNS.some((re) => re.test(cleanedClause)) &&
      !PAYMENT_KEYWORDS.some((re) => re.test(cleanedClause)) &&
      !/^(dada|kaku|bhai|didi|uncle|please|pathiye\s*dao|pathao|send|hello|hi|namaskar)$/i.test(cleanedClause)
    ) {
      unmatchedPhrases.push(cleanedClause);
    }
  }

  const { promiseNote, preferenceNotes } = extractPromisesAndPreferences(text);

  return {
    items: Array.from(itemsMap.values()),
    unmatchedPhrases,
    isRepeatOrder,
    isBalanceQuery,
    detectedPaymentAmount,
    detectedPartialRatio,
    detectedPaymentMode,
    promiseNote,
    preferenceNotes,
  };
}
