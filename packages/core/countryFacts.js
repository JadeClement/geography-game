import { NAME_ALIASES } from "@worldly/constants";

export const FACT_CATEGORY_LABELS = {
  history: "History",
  politics: "Politics",
  society: "Society",
  geography: "Geography",
  highlight: "Did you know?",
};

export function partitionCountryFacts(facts) {
  const standardFacts = [];
  const highlights = [];

  for (const fact of facts ?? []) {
    if (!fact?.text) continue;
    if (fact.category === "highlight") {
      highlights.push(fact);
    } else {
      standardFacts.push(fact);
    }
  }

  return { standardFacts, highlights };
}

/** Hints carousel: show standout facts first, then the standard profile facts. */
export function getHintsFacts(facts) {
  const { standardFacts, highlights } = partitionCountryFacts(facts);
  return [...highlights, ...standardFacts];
}

/** Prefer a highlight, then geography, then any other standard fact. */
export function getDidYouKnowFact(facts) {
  const { standardFacts, highlights } = partitionCountryFacts(facts);
  if (highlights[0]?.text) return highlights[0].text;

  const geography = standardFacts.find((fact) => fact.category === "geography");
  if (geography?.text) return geography.text;

  return standardFacts[0]?.text ?? null;
}

/**
 * Names a highlight uses that are not the canonical country name: short forms,
 * demonyms, former names, and a second mention that would still give the answer away.
 */
const SPOILER_ALIASES = {
  "Antigua and Barbuda": ["Antigua"],
  "Republic of Serbia": ["Serbia"],
  "United Republic of Tanzania": ["Tanzania"],
  Croatia: ["Croatian"],
  "Democratic Republic of the Congo": ["Congo"],
  "Republic of the Congo": ["Congo"],
  Mexico: ["Mexico City"],
  Vatican: ["Vatican City"],
};

/** A different country named in the same fact, which would still give the answer away. */
const OTHER_COUNTRY_ALIASES = {
  "North Korea": ["South Korea"],
};

const DEMONYMS = new Set(["croatian"]);

function stripDiacritics(value) {
  return value.normalize("NFD").replace(/\p{Diacritic}/gu, "");
}

function foldName(value) {
  return stripDiacritics(value).toLowerCase();
}

function escapeRegExp(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function countryNameVariants(countryName) {
  const variants = new Set([countryName]);
  const withoutArticle = countryName.replace(/^the\s+/i, "").trim();
  if (withoutArticle) variants.add(withoutArticle);

  const foldedName = foldName(countryName);
  for (const [raw, display] of Object.entries(NAME_ALIASES)) {
    if (foldName(raw) === foldedName || foldName(display) === foldedName) {
      variants.add(raw);
      variants.add(display);
    }
  }
  for (const alias of SPOILER_ALIASES[countryName] ?? []) variants.add(alias);
  for (const alias of OTHER_COUNTRY_ALIASES[countryName] ?? []) variants.add(alias);

  const unique = [];
  const seen = new Set();
  for (const variant of variants) {
    const key = foldName(variant);
    if (key.length < 4 || seen.has(key)) continue;
    seen.add(key);
    unique.push(variant);
  }
  unique.sort((a, b) => stripDiacritics(b).length - stripDiacritics(a).length);
  return unique;
}

function leadingGuard(foldedVariant) {
  if (foldedVariant === "sudan" || foldedVariant === "korea") {
    return "(?<!South )(?<!North )";
  }
  if (foldedVariant === "guinea") {
    return "(?<!Equatorial )(?<!Papua New )";
  }
  return "";
}

function variantBody(variant) {
  return [...stripDiacritics(variant)]
    .map((char) => `${escapeRegExp(char)}\\p{M}*`)
    .join("");
}

/**
 * Rewrite a fact so it does not name the country. Used while the question is
 * still asking the player to identify that country.
 * "Argentina has…" → "This country has…"
 */
export function concealCountryName(text, countryName) {
  if (!text || !countryName) return text;

  let result = text.normalize("NFD");
  const otherCountries = new Set(
    (OTHER_COUNTRY_ALIASES[countryName] ?? []).map((alias) => foldName(alias)),
  );

  for (const variant of countryNameVariants(countryName)) {
    const folded = foldName(variant);
    const pattern = new RegExp(
      `(^|[^\\p{L}\\p{N}])${leadingGuard(folded)}(?:((?:[Tt]he\\s+)?name\\s+)|([Ll]ake\\s+|[Gg]reat\\s+)|([Tt]he\\s+))?${variantBody(variant)}(['’]s?)?(?![\\p{L}\\p{N}-])`,
      "gu",
    );

    result = result.replace(
      pattern,
      (match, prefix, nameLead, _title, _article, possessive, offset) => {
        const phraseStart = offset + prefix.length;
        const lead = result.slice(0, phraseStart);
        const atStart = phraseStart === 0 || /(?:^|[.!?])\s*$/.test(lead);
        const tail = result.slice(offset + match.length);
        const asAdjective = DEMONYMS.has(folded) && /^\s+\p{L}/u.test(tail);
        const other = otherCountries.has(folded);
        const noun = other ? "another country" : "this country";
        const Noun = other ? "Another country" : "This country";

        let phrase;
        if (nameLead) {
          phrase = atStart ? `${Noun}'s name` : `${noun}'s name`;
        } else if (possessive || asAdjective) {
          phrase = atStart ? `${Noun}'s` : `${noun}'s`;
        } else {
          phrase = atStart ? Noun : noun;
        }
        return `${prefix}${phrase}`;
      },
    );
  }

  return result.normalize("NFC");
}
