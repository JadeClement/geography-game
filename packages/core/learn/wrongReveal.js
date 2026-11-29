/**
 * Post-wrong Learn reveal helpers: continue messaging + neighbor map paint.
 */

const NEIGHBOR_QUESTION_TYPES = new Set([
  "neighbor_free_recall",
  "neighbor_recall_all",
  "neighbor_confirm",
  "neighbor_select_all",
  "neighbor_identification",
]);

export function isNeighborLearnQuestion(question) {
  return Boolean(question?.type && NEIGHBOR_QUESTION_TYPES.has(question.type));
}

const SHAPE_QUESTION_TYPES = new Set([
  "shape_identification",
  "shape_name_entry",
  "shape_drop",
]);

export function isShapeLearnQuestion(question) {
  return Boolean(question?.type && SHAPE_QUESTION_TYPES.has(question.type));
}

function formatNameList(names) {
  if (names.length === 0) return "";
  if (names.length === 1) return names[0];
  if (names.length === 2) return `${names[0]} and ${names[1]}`;
  return `${names.slice(0, -1).join(", ")}, and ${names[names.length - 1]}`;
}

function resolveCorrectLabel(question, allCountriesById) {
  const answer = question?.correctAnswer;
  if (typeof answer === "boolean") {
    return answer ? "Yes" : "No";
  }
  if (typeof answer === "string") {
    const byId = allCountriesById?.get(answer);
    return byId?.name ?? answer;
  }
  if (Array.isArray(answer)) {
    const names = answer
      .map((value) => {
        if (typeof value !== "string") return null;
        return allCountriesById?.get(value)?.name ?? value;
      })
      .filter(Boolean);
    return formatNameList(names);
  }
  return null;
}

const UNLABELED_COUNTRY_CHOICE_TYPES = new Set([
  "flag_identification",
  "shape_identification",
]);

/**
 * Neighbor IDs for the question's primary country (iso3), excluding the primary itself.
 */
export function getNeighborIdsForQuestion(question, allCountriesById) {
  const country = allCountriesById?.get(question?.countryId);
  if (!country) return [];
  return (country.neighbors ?? []).filter(
    (id) => id && id !== question.countryId && allCountriesById.has(id)
  );
}

/**
 * Neighbors (and optional extra paint ids) that sit outside the current
 * regional map filter. Promote these onto the active map so a teach step can
 * still fill and label a border like Turkey when Europe is in play.
 */
export function getNeighborTeachExtraCountries(
  neighborIds,
  activeCountries,
  allCountriesById,
  extraIds = []
) {
  const activeIds = new Set(
    (activeCountries ?? []).map((country) => country.id).filter(Boolean)
  );
  const extra = [];
  const seen = new Set();
  for (const id of [...(neighborIds ?? []), ...(extraIds ?? [])]) {
    if (!id || seen.has(id) || activeIds.has(id)) continue;
    seen.add(id);
    const country = allCountriesById?.get(id);
    if (!country) continue;
    extra.push(country);
  }
  return extra;
}

function collectAnswerValues(selectedValue, wrongValues) {
  const values = [];
  if (Array.isArray(selectedValue)) values.push(...selectedValue);
  else if (typeof selectedValue === "string") values.push(selectedValue);
  if (Array.isArray(wrongValues)) values.push(...wrongValues);
  return values.filter((value) => typeof value === "string" && value.trim());
}

/**
 * Split a neighbor teach step into found (green), missed (orange), and
 * non-neighbor guesses (red). Correct answers paint the full border set green.
 *
 * `resolveId(value)` should turn a typed name or iso3 into a country id.
 */
export function classifyNeighborTeachPaint({
  neighborIds = [],
  mainId = null,
  selectedValue = null,
  wrongValues = [],
  feedbackType = "wrong",
  resolveId = null,
} = {}) {
  const neighborIdSet = new Set(neighborIds);
  const found = new Set();
  const wrong = new Set();

  const lookup = (value) => {
    if (neighborIdSet.has(value) || value === mainId) return value;
    if (typeof resolveId === "function") return resolveId(value);
    return null;
  };

  for (const value of collectAnswerValues(selectedValue, [])) {
    const id = lookup(value);
    if (!id || id === mainId) continue;
    if (neighborIdSet.has(id)) found.add(id);
    else wrong.add(id);
  }
  for (const value of collectAnswerValues(wrongValues, [])) {
    const id = lookup(value);
    if (!id || id === mainId || neighborIdSet.has(id)) continue;
    wrong.add(id);
  }

  if (feedbackType === "correct") {
    return {
      foundIds: neighborIds.filter((id) => id && id !== mainId),
      missedIds: [],
      wrongIds: [...wrong],
    };
  }

  const isListAnswer =
    Array.isArray(selectedValue) ||
    (Array.isArray(wrongValues) && wrongValues.length > 0);

  if (!isListAnswer) {
    // Yes/no and single-pick ID: teach the full border set in green, and paint
    // a wrong country pick red when we can resolve it.
    return {
      foundIds: neighborIds.filter((id) => id && id !== mainId),
      missedIds: [],
      wrongIds: [...wrong],
    };
  }

  return {
    foundIds: neighborIds.filter((id) => found.has(id)),
    missedIds: neighborIds.filter((id) => !found.has(id) && id !== mainId),
    wrongIds: [...wrong],
  };
}

/**
 * Continue copy for "Which country has the capital X?" on the map.
 * Always names the true pairing. A different click also names that country's
 * capital (or just the country, when it has no capital string).
 *
 * @returns {string|null}
 */
export function formatCapitalMapChoiceMessage(
  question,
  allCountriesById,
  selectedValue
) {
  const owner =
    allCountriesById?.get(question?.countryId) ??
    allCountriesById?.get(question?.correctAnswer);
  const capital = owner?.capital?.trim();
  const correctLine =
    capital && owner?.name ? `${capital} is the capital of ${owner.name}.` : null;

  const guessedId = typeof selectedValue === "string" ? selectedValue : null;
  const isCorrectGuess =
    guessedId != null &&
    (guessedId === question?.countryId || guessedId === question?.correctAnswer);
  const guessed =
    guessedId && !isCorrectGuess ? allCountriesById?.get(guessedId) : null;
  if (!guessed?.name) return correctLine;

  const guessedCapital = guessed.capital?.trim();
  const guessLine = guessedCapital
    ? `${guessedCapital} is the capital of ${guessed.name}.`
    : `You clicked ${guessed.name}.`;
  return [correctLine, guessLine].filter(Boolean).join(" ");
}

/**
 * Build the continue-screen copy (and whether to paint borders on the map).
 */
export function buildLearnWrongReveal(
  question,
  allCountriesById,
  { selectedValue } = {}
) {
  if (!question) {
    return {
      message: "Not quite.",
      neighborReveal: null,
      areaCompareReveal: null,
      landlockedReveal: null,
    };
  }

  const country = allCountriesById?.get(question.countryId);
  const countryName = country?.name ?? "this country";

  if (isNeighborLearnQuestion(question)) {
    const neighborIds = getNeighborIdsForQuestion(question, allCountriesById);
    const neighborNames = neighborIds
      .map((id) => allCountriesById.get(id)?.name)
      .filter(Boolean);
    const message =
      neighborNames.length === 0
        ? `${countryName} has no land borders.`
        : neighborNames.length === 1
          ? `${countryName} only borders ${neighborNames[0]}.`
          : `${countryName} borders ${formatNameList(neighborNames)}.`;
    return {
      message,
      neighborReveal:
        neighborIds.length > 0
          ? { mainId: question.countryId, neighborIds }
          : null,
      areaCompareReveal: null,
      landlockedReveal: null,
    };
  }

  // Area compare: paint both countries on the map (larger green, smaller red).
  if (question.type === "area_compare") {
    const largerId =
      typeof question.correctAnswer === "string" ? question.correctAnswer : null;
    const optionIds = (question.options ?? [])
      .map((option) => option.countryId ?? option.value)
      .filter(Boolean);
    const smallerId = optionIds.find((id) => id !== largerId) ?? null;
    if (
      largerId &&
      smallerId &&
      allCountriesById?.has(largerId) &&
      allCountriesById?.has(smallerId)
    ) {
      return {
        message: null,
        neighborReveal: null,
        areaCompareReveal: { largerId, smallerId },
        landlockedReveal: null,
      };
    }
    return {
      message: null,
      neighborReveal: null,
      areaCompareReveal: null,
      landlockedReveal: null,
    };
  }

  // Landlocked: show the country on the map so the learner can see its coasts
  // (or lack of them).
  if (question.type === "landlocked_check" && question.countryId) {
    return {
      message: null,
      neighborReveal: null,
      areaCompareReveal: null,
      landlockedReveal: {
        countryId: question.countryId,
        isLandlocked: question.correctAnswer === true,
      },
    };
  }

  // Borderless map / shape-drop misses teach via the distance overlay, not a toast.
  if (question.mapConfig?.display === "borderless") {
    return {
      message: null,
      neighborReveal: null,
      areaCompareReveal: null,
      landlockedReveal: null,
    };
  }

  // Ranking / pie cards already mark each slice or row green/red.
  if (question.answerType === "drag_to_rank" || question.answerType === "drag_pie") {
    return {
      message: null,
      neighborReveal: null,
      areaCompareReveal: null,
      landlockedReveal: null,
    };
  }

  // Population/GDP compare cards already reveal the stats — no map paint.
  if (question.type === "population_compare" || question.type === "gdp_compare") {
    return {
      message: null,
      neighborReveal: null,
      areaCompareReveal: null,
      landlockedReveal: null,
    };
  }

  // Wrong capital pick: the green option already marks the right city.
  // Name the chosen city and the country that was asked. Runs before the
  // highlight skip so a map backdrop doesn't swallow this teaching copy.
  if (question.type === "capital_matching") {
    const option = (question.options ?? []).find(
      (entry) =>
        entry?.value === selectedValue || entry?.label === selectedValue
    );
    const capital =
      (typeof option?.label === "string" && option.label.trim()) ||
      (typeof option?.value === "string" && option.value.trim()) ||
      (typeof selectedValue === "string" ? selectedValue.trim() : "");
    const owner = option?.countryId
      ? allCountriesById?.get(option.countryId)
      : null;
    const subject = allCountriesById?.get(question.countryId);
    const correctCapital =
      (typeof question.correctAnswer === "string" &&
        question.correctAnswer.trim()) ||
      subject?.capital?.trim() ||
      "";
    const correctLine =
      correctCapital &&
      subject?.name &&
      correctCapital !== capital
        ? `${correctCapital} is the capital of ${subject.name}.`
        : null;
    if (capital && owner?.name) {
      return {
        message: [`${capital} is the capital of ${owner.name}.`, correctLine]
          .filter(Boolean)
          .join(" "),
        neighborReveal: null,
        areaCompareReveal: null,
        landlockedReveal: null,
      };
    }
    if (correctLine) {
      return {
        message: correctLine,
        neighborReveal: null,
        areaCompareReveal: null,
        landlockedReveal: null,
      };
    }
  }

  // Map capital pick: runs before the highlight skip. Real questions set
  // display: "highlight", which would otherwise swallow this teaching copy.
  if (question.type === "capital_map_choice") {
    const message = formatCapitalMapChoiceMessage(
      question,
      allCountriesById,
      selectedValue
    );
    if (message) {
      return {
        message,
        neighborReveal: null,
        areaCompareReveal: null,
        landlockedReveal: null,
      };
    }
  }

  // "Which country is highlighted" titles the answer on the map — don't also
  // toast "That's Malta." as a floating banner.
  if (question.mapConfig?.display === "highlight") {
    return {
      message: null,
      neighborReveal: null,
      areaCompareReveal: null,
      landlockedReveal: null,
    };
  }

  // Yes/No buttons already paint the correct answer — "That's No." adds nothing.
  if (typeof question.correctAnswer === "boolean") {
    return {
      message: null,
      neighborReveal: null,
      areaCompareReveal: null,
      landlockedReveal: null,
    };
  }

  // Flags/shapes label every option after the pick — don't also toast
  // "That's Kuwait." above Continue.
  if (UNLABELED_COUNTRY_CHOICE_TYPES.has(question.type)) {
    return {
      message: null,
      neighborReveal: null,
      areaCompareReveal: null,
      landlockedReveal: null,
    };
  }

  // Typed answers already show the correct value in-form (red input + green
  // reveal). Don't also put "That's Sarajevo." above Continue.
  if (question.answerType === "text_entry") {
    return {
      message: null,
      neighborReveal: null,
      areaCompareReveal: null,
      landlockedReveal: null,
    };
  }

  if (
    question.type === "country_from_capital" ||
    question.type === "capital_map_click"
  ) {
    const owner = allCountriesById?.get(question.countryId);
    const capital = owner?.capital?.trim();
    if (capital && owner?.name) {
      return {
        message: `${capital} is the capital of ${owner.name}.`,
        neighborReveal: null,
        areaCompareReveal: null,
        landlockedReveal: null,
      };
    }
  }

  if (question.type === "country_from_flag") {
    const owner = allCountriesById?.get(question.countryId);
    if (owner?.name) {
      return {
        message: `That's the flag of ${owner.name}.`,
        neighborReveal: null,
        areaCompareReveal: null,
        landlockedReveal: null,
      };
    }
  }

  const correctLabel = resolveCorrectLabel(question, allCountriesById);
  if (correctLabel != null) {
    return {
      message: `That's ${correctLabel}.`,
      neighborReveal: null,
      areaCompareReveal: null,
      landlockedReveal: null,
    };
  }

  return {
    message: "Not quite.",
    neighborReveal: null,
    areaCompareReveal: null,
    landlockedReveal: null,
  };
}
