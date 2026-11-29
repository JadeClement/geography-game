import {
  ACTIVE_LAND_COLOR,
  CORRECT_COUNTRY_COLOR,
  MISSED_COUNTRY_COLOR,
  SUBJECT_COUNTRY_COLOR,
  TARGET_HIGHLIGHT_COLOR,
  WRONG_COUNTRY_COLOR,
} from "@/lib/countryColors";
import { MIN_CLICK_TARGET_PX, shouldUseSmallCountryCircle } from "@/lib/geometry";
import { isHighlightedCountry } from "@/lib/mapHighlight";
import { GAME_LEVELS, usesColorFlash } from "@/lib/levels";

function showColorFill(level, assignedColor, activeLandColor) {
  if (usesColorFlash(level)) return TARGET_HIGHLIGHT_COLOR;
  return assignedColor ?? activeLandColor;
}

/** Match Mapbox feature-state highlightKind values. */
function highlightFillColor(tone) {
  if (tone === "error") return WRONG_COUNTRY_COLOR;
  if (tone === "success") return SUBJECT_COUNTRY_COLOR;
  if (tone === "correct") return CORRECT_COUNTRY_COLOR;
  return TARGET_HIGHLIGHT_COLOR;
}

export function getPacificCountryFill({
  countryId,
  level,
  assignedColor,
  wrongCountryIds,
  flashWrongCountryIds,
  showColorCountryIds,
  filledCountryIdSet,
  secondTryCountryIds = [],
  correctCountryIds = [],
  missedCountryIds = [],
  neighborWrongIds = [],
  highlightTargetCountryId,
  highlightCountryId = null,
  highlightTone = "prompt",
  targetFlashOn = true,
  isActive,
  activeLandColor = ACTIVE_LAND_COLOR,
}) {
  const isWrong =
    neighborWrongIds.includes(countryId) || wrongCountryIds.includes(countryId);
  const isFlashWrong = flashWrongCountryIds.includes(countryId);
  const isFilled = filledCountryIdSet.has(countryId);
  const isSecondTry = secondTryCountryIds.includes(countryId);
  const showColor = showColorCountryIds.includes(countryId);
  const isCorrect = correctCountryIds.includes(countryId);
  const isMissed = missedCountryIds.includes(countryId);
  const isTarget = highlightTargetCountryId === countryId;
  const isHighlighted = isHighlightedCountry(highlightCountryId, countryId);

  if (!isActive) {
    return null;
  }

  // Error/red flashes on the overlay path — painting it on the base fill hides
  // the pulse (Find It L1 reveal looked solid red).
  const solidHighlight =
    isHighlighted && highlightTone !== "error"
      ? highlightFillColor(highlightTone)
      : null;

  if (level === GAME_LEVELS.FIND_FILL) {
    if (isWrong || isFlashWrong) return WRONG_COUNTRY_COLOR;
    if (isMissed) return MISSED_COUNTRY_COLOR;
    if (isCorrect) return CORRECT_COUNTRY_COLOR;
    if (isSecondTry) return TARGET_HIGHLIGHT_COLOR;
    if (solidHighlight) return solidHighlight;
    if (isFilled) return assignedColor ?? activeLandColor;
    if (showColor) return showColorFill(level, assignedColor, activeLandColor);
    return activeLandColor;
  }

  if (level === GAME_LEVELS.NAME_FILL) {
    if (isWrong) return WRONG_COUNTRY_COLOR;
    if (isSecondTry) return TARGET_HIGHLIGHT_COLOR;
    if (solidHighlight) return solidHighlight;
    if (isFilled) return CORRECT_COUNTRY_COLOR;
    if (isTarget) return targetFlashOn ? TARGET_HIGHLIGHT_COLOR : activeLandColor;
    return activeLandColor;
  }

  if (isWrong || isFlashWrong) return WRONG_COUNTRY_COLOR;
  if (isSecondTry) return TARGET_HIGHLIGHT_COLOR;
  if (solidHighlight) return solidHighlight;
  if (showColor) return showColorFill(level, assignedColor, activeLandColor);
  return activeLandColor;
}

export function shouldShowPacificCircle(country, screenSizePx) {
  return shouldUseSmallCountryCircle(country.isSmall, screenSizePx ?? MIN_CLICK_TARGET_PX);
}
