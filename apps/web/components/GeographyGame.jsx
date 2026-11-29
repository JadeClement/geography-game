"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import AppHeader from "@/components/AppHeader";
import MapCountryInfoPanels from "@/components/MapCountryInfoPanels";
import FlagPrompt from "@/components/FlagPrompt";
import GameModeIntro from "@/components/GameModeIntro";
import GameTutorial from "@/components/GameTutorial";
import GameTutorialButton from "@/components/GameTutorialButton";
import DiscoverCompleteModal from "@/components/DiscoverCompleteModal";
import DiscoverCountrySheet from "@/components/DiscoverCountrySheet";
import DiscoverMapLabels from "@/components/DiscoverMapLabels";
import DiscoverTerritoryModal from "@/components/DiscoverTerritoryModal";
import GameCompleteModal from "@/components/GameCompleteModal";
import LearnRoundOverlay from "@/components/learn/LearnRoundOverlay";
import { ShapeDropPlacement, DistanceRevealOverlay } from "@/components/learn/ShapeDropQuestion";
import IdlePromptModal from "@/components/IdlePromptModal";
import UpgradeModal from "@/components/UpgradeModal";
import { buildLearnWrongReveal, formatCapitalMapChoiceMessage, isNeighborLearnQuestion, isShapeLearnQuestion, getNeighborIdsForQuestion, getNeighborTeachExtraCountries, classifyNeighborTeachPaint } from "@/lib/learn/wrongReveal";
import { formatCoastlineSubtitle } from "@/lib/learn/coastlines";
import { resolveGuessedCountry, resolveGuessedCountryInRegion } from "@/lib/learn/resolveGuessedCountry";
import {
  getOutOfRegionClickFeedback,
  matchDiscoverTerritoryNote,
} from "@/lib/discoverTerritories";
import MapFeedback from "@/components/MapFeedback";
import MapboxMap from "@/components/MapboxMap";
import PacificMap from "@/components/PacificMap";
import PronunciationButton from "@/components/PronunciationButton";
import FitText from "@/components/FitText";
import PromptActions from "@/components/PromptActions";
import SoundVolumeButton from "@/components/SoundVolumeButton";
import StartScreen from "@/components/StartScreen";
import { CORRECT_ROUND_DELAY_MS, MAX_ATTEMPTS, REVEAL_ROUND_DELAY_MS, normalizeName } from "@/lib/constants";
import {
  fetchMasteryStats,
  recordCountryStat,
  completeSession,
  ROUND_OUTCOMES,
} from "@/lib/countryStats";
import {
  countryFromFeature,
  isCorrectCountry,
  isCorrectTextAnswer,
  loadCountriesGeoJSON,
  shuffleCountries,
} from "@/lib/countries";
import { getSpellingSuggestion } from "@/lib/spelling";
import { cn } from "@/lib/cn";
import { enrichGeojsonWithColors, getCountryColorMap, CORRECT_COUNTRY_COLOR, MISSED_COUNTRY_COLOR, WRONG_COUNTRY_COLOR } from "@/lib/countryColors";
import { getMapViewForRegion, getLearnFocusMapView, getLearnHighlightMapView, getLearnLandlockedMapView, getCountryWithNeighbors, buildSmallCountriesGeoJSON } from "@/lib/geometry";
import { GAME_TYPES, getGameTypeLabel } from "@/lib/gameTypes";
import { GAME_TYPE_FOR_STATS, GO_SESSION_SIZE } from "@/lib/mastery";
import {
  appendGuestRound,
  clearPendingGuestGame,
  getPendingGuestGame,
  setPendingGuestScore,
  syncPendingGuestGame,
} from "@/lib/pendingGuestGame";
import {
  buildSavedLearnSession,
  clearSavedLearnSession,
  getSavedLearnSession,
  saveLearnSession,
} from "@/lib/savedLearnSession";
import { buildGoQueue, buildFullRegionLearningQueue } from "@/lib/learning";
import { clampLearnSessionSize, getLearnSessionSize } from "@/lib/learnSessionSize";
import { buildLearnSession, selectQuestionForCountry } from "@/lib/learn/sessionSequencer";
import { buildDomainMasteryMap, getOverallMastery } from "@/lib/learn/domainMastery";
import { buildLearnStatPayloads, logLearnEmaUpdate, outcomeFromEvent } from "@/lib/learn/emaIntegration";
import {
  applyLearnEscalation,
  createLearnEscalation,
  normalizeLearnEscalation,
  shouldRewriteQuestion,
  tierFromEaseCap,
} from "@/lib/learn/escalation";
import {
  evaluateGeoGuess,
  evaluateShapeDrop,
  formatDistanceKm,
  formatMapClickDistanceFeedback,
  isBorderlessMapQuestion,
  isMapChoiceQuestion,
  MAP_CLICK_HIT_KM,
  SHAPE_DROP_HIT_KM,
} from "@/lib/learn/mapGuess";
import { fetchSeenFacts } from "@/lib/learn/factsClient";
import { claimLearnSessionStart } from "@/lib/billingClient";
import { buildLearnSessionSummary } from "@/lib/learn/sessionSummary";
import { getGameTourId } from "@/lib/gameTutorial";
import { getGameModeIntro } from "@/lib/gameModeIntro";
import { getGameTutorialSteps } from "@/lib/gameTutorialSteps";
import { useMobileViewport } from "@/lib/hooks/useMobileViewport";
import {
  hasCompletedGameTourLocally,
  markGameTourCompletedLocally,
} from "@/lib/onboardingPrefs";
import { getReferencePanelDefaultOpen } from "@/lib/referencePanelPrefs";
import {
  COUNTRY_FLASH_MS,
  GAME_LEVELS,
  getLevelLabel,
  isFindLevel,
  isNameLevel,
  isProgressiveFillLevel,
  usesColorFlash,
  WRONG_CLICK_FLASH_MS,
} from "@/lib/levels";
import {
  GAME_MODES,
  getModeLabel,
  REGIONS,
  buildGameGeojson,
  buildInactiveGeojson,
  filterCountriesByRegion,
} from "@/lib/regions";
import {
  START_STEPS,
  buildPlayingUrl,
  buildStartScreenUrl,
  isPlayingSearchParams,
} from "@/lib/startNavigation";
import { playCorrectSound, playIncorrectSound } from "@/lib/sounds";
import { playCapitalPronunciation, playCountryPronunciation } from "@/lib/pronunciation";
import { PRONUNCIATION_KINDS } from "@/lib/pronunciationVoices";
import {
  getDiscoverInstructionText,
  getDiscoverLabelContent,
} from "@/lib/discoverLabels";
import { formatElapsedTime } from "@/lib/time";
import {
  answerInput,
  answerPrompt,
  flagCard,
  gameControlBtn,
  gameControlBtnStop,
  gameControls,
  gameHeader,
  gameHeaderActions,
  gameHeaderCenter,
  gameHeaderCenterDiscoverMobile,
  gameHeaderDiscoverMobile,
  gameHeaderDiscoverPrompt,
  gameHeaderLeft,
  gameHeaderLeftDiscoverMobile,
  gameHeaderMobileDefault,
  gameHeaderRightDiscoverMobile,
  gameHeaderRightMobilePlay,
  gameHeaderTimerMobile,
  gameHeaderStats,
  gamePromptMobileFloat,
  gamePromptMobileCard,
  gamePromptMobileInput,
  gameMeta,
  gameMetaTag,
  gameMetaTagButton,
  gameProgress,
  gameProgressFill,
  gameShell,
  gameTimer,
  mapPauseOverlay,
  mapFeedbackAnchor,
  mapOverlayStack,
  mapStage,
  mapStageFill,
  modalActions,
  modalCard,
  modalOverlay,
  modalSubtitle,
  modalTitle,
  primaryBtn,
  prompt,
  promptFeedback,
  promptWithPronunciation,
  scoreboard,
  scoreCorrect,
  scoreIncorrect,
  secondaryBtn,
  spellingSuggestion,
  spellingSuggestionLink,
  startScreen,
  startSubtitle,
  focusRing,
} from "@/lib/ui";
import { useSyncRef } from "@/lib/hooks/useSyncRef";
import { useFocusTrap } from "@/lib/hooks/useFocusTrap";
import { useGameTimer } from "@/lib/hooks/useGameTimer";
import { useRoundScoring } from "@/lib/hooks/useRoundScoring";
import { useCountryQueue } from "@/lib/hooks/useCountryQueue";
import { useIdleDetection } from "@/lib/hooks/useIdleDetection";
import { useGameBoard } from "@/lib/hooks/useGameBoard";
import { useSession } from "next-auth/react";

function CountryPromptLabel({
  text,
  iso3,
  kind = PRONUNCIATION_KINDS.COUNTRY,
  toneClassName,
  pronunciationDisabled = false,
}) {
  if (!text) return null;

  if (!iso3) {
    return toneClassName ? (
      <span className={cn(toneClassName, "whitespace-nowrap")}>{text}</span>
    ) : (
      text
    );
  }

  return (
    <span className={promptWithPronunciation}>
      <PronunciationButton
        iso3={iso3}
        label={text}
        kind={kind}
        inline
        disabled={pronunciationDisabled}
      />
      <span className={cn(toneClassName, "whitespace-nowrap")}>{text}</span>
    </span>
  );
}

// A country counts as already mastered if its general cell is graduated.
// `level` on the row is last-played, not identity, so it is not a filter.
function getMasteredCountryIds(masteryRows) {
  const mastered = new Set();
  for (const row of masteryRows) {
    if (!row.graduated) continue;
    if ((row.skillDomain ?? row.skill_domain ?? "general") !== "general") continue;
    mastered.add(row.countryId);
  }
  return mastered;
}

/** Test/Learn map toast titles: Correct (green), Correct second try (orange), Incorrect (red). */
function outcomeFeedback({ correct, secondTry = false, detail = null }) {
  if (correct) {
    const feedback = secondTry
      ? { text: "Correct second try", type: "second-try" }
      : { text: "Correct", type: "correct" };
    return detail ? { ...feedback, detail } : feedback;
  }
  return detail
    ? { text: "Incorrect", type: "incorrect", detail }
    : { text: "Incorrect", type: "incorrect" };
}

function NeighborTeachLegend({ foundCount, missedCount, wrongCount }) {
  const items = [];
  if (foundCount > 0) {
    items.push({
      color: CORRECT_COUNTRY_COLOR,
      label: missedCount === 0 && wrongCount === 0 ? "Neighbors" : "Found",
    });
  }
  if (missedCount > 0) items.push({ color: MISSED_COUNTRY_COLOR, label: "Missed" });
  if (wrongCount > 0) items.push({ color: WRONG_COUNTRY_COLOR, label: "Not a neighbor" });
  if (items.length === 0) return null;
  return (
    <div className="pointer-events-none flex flex-wrap justify-center gap-x-3 gap-y-1 rounded-pill border border-border bg-surface/90 px-3 py-1.5 text-xs font-semibold text-text shadow-lg backdrop-blur">
      {items.map((item) => (
        <span key={item.label} className="inline-flex items-center gap-1.5">
          <span
            className="h-2.5 w-2.5 shrink-0 rounded-sm"
            style={{ background: item.color }}
            aria-hidden="true"
          />
          {item.label}
        </span>
      ))}
    </div>
  );
}

const WRONG_CONTINENT_FEEDBACK_MS = 3500;

/** Screen position of the country's centroid inside a dropped silhouette box. */
function clientPointForDroppedCentroid(target, dropRect, api) {
  if (!dropRect || !(dropRect.width > 0) || !(dropRect.height > 0) || !api) {
    return null;
  }
  const [lng, lat] = target?.centroid ?? [];
  const trueRect = api.projectBoundsClient?.(target);
  const trueCentroid =
    Number.isFinite(lng) && Number.isFinite(lat)
      ? api.projectClient?.(lng, lat)
      : null;
  if (
    trueRect?.width > 0 &&
    trueRect?.height > 0 &&
    trueCentroid &&
    Number.isFinite(trueCentroid.x) &&
    Number.isFinite(trueCentroid.y)
  ) {
    return {
      x: dropRect.left + ((trueCentroid.x - trueRect.left) / trueRect.width) * dropRect.width,
      y: dropRect.top + ((trueCentroid.y - trueRect.top) / trueRect.height) * dropRect.height,
    };
  }
  return {
    x: dropRect.left + dropRect.width / 2,
    y: dropRect.top + dropRect.height / 2,
  };
}

export default function GeographyGame() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { data: authSession, status: authStatus } = useSession();
  const isMobile = useMobileViewport();
  const [allCountries, setAllCountries] = useState([]);
  const [displayMapCountries, setDisplayMapCountries] = useState([]);
  const [territoryGeojson, setTerritoryGeojson] = useState({
    type: "FeatureCollection",
    features: [],
  });
  const [loadError, setLoadError] = useState(null);
  const [session, setSession] = useState(null);
  const [gameActive, setGameActive] = useState(false);
  const [gameComplete, setGameComplete] = useState(false);
  const [answerText, setAnswerText] = useState("");
  const [spellingSuggestionText, setSpellingSuggestionText] = useState(null);
  const [showMenuConfirm, setShowMenuConfirm] = useState(false);
  const [leaveConfirmUrl, setLeaveConfirmUrl] = useState(null);
  const [flagsClickHeader, setFlagsClickHeader] = useState(null);
  const [learnMorePanelOpen, setLearnMorePanelOpen] = useState(false);
  const [discoverCountrySheetOpen, setDiscoverCountrySheetOpen] = useState(false);
  const [discoverTerritoryNote, setDiscoverTerritoryNote] = useState(null);
  const [discoverLabelsById, setDiscoverLabelsById] = useState({});
  const [discoverAnimatingLabel, setDiscoverAnimatingLabel] = useState(null);
  const [discoverHoveredCountryId, setDiscoverHoveredCountryId] = useState(null);
  /** Country name titles shown on the map after a wrong "highlighted country" answer. */
  const [learnFeedbackLabelsById, setLearnFeedbackLabelsById] = useState({});
  const [mapViewRevision, setMapViewRevision] = useState(0);
  const [tutorialOpen, setTutorialOpen] = useState(false);
  const [tutorialManualOpen, setTutorialManualOpen] = useState(false);
  const [tutorialStepId, setTutorialStepId] = useState(null);
  const [modeIntroOpen, setModeIntroOpen] = useState(false);
  const [tourCompleted, setTourCompleted] = useState(false);
  const [tourStatusReady, setTourStatusReady] = useState(false);
  // Stays true from game start until the mode intro / first-run tour is dismissed,
  // so the first country is not announced during the open-race before the modal mounts.
  const [onboardingGateOpen, setOnboardingGateOpen] = useState(false);
  const [masteryLoadWarning, setMasteryLoadWarning] = useState(false);
  const [upgradeModal, setUpgradeModal] = useState({ open: false, cap: null });

  // ── Learn-mode mixed-question engine (separate from the classic Find/Name loop).
  // Only active for Learn sessions started from the wizard — NOT Go (find-only) or
  // Test/Discover, which keep the classic round loop untouched.
  const [learnQuestions, setLearnQuestions] = useState(null);
  const [learnIndex, setLearnIndex] = useState(0);
  const [learnSummary, setLearnSummary] = useState(null);
  const learnQuestionsRef = useRef(null);
  const learnIndexRef = useRef(0);
  const learnAnswersRef = useRef([]);
  const learnMasteryBeforeRef = useRef(new Map());
  const learnMasteryAfterRef = useRef(new Map());
  const learnSeenFactsRef = useRef({});
  const learnMapEmitRef = useRef(null);
  const learnQuestionStartRef = useRef(0);
  const learnLockRef = useRef(false);
  const learnAdvanceTimerRef = useRef(null);
  const currentLearnQuestionRef = useRef(null);
  // After a wrong Learn answer, pause until the learner taps Continue.
  const [learnAwaitingContinue, setLearnAwaitingContinue] = useState(false);
  const [learnContinueMessage, setLearnContinueMessage] = useState(null);
  const learnAwaitingContinueRef = useRef(false);
  // Neighbor wrongs: map teach step (highlight + border colors + titles).
  const [learnNeighborMapVisible, setLearnNeighborMapVisible] = useState(false);
  const [learnNeighborPaint, setLearnNeighborPaint] = useState({
    foundIds: [],
    missedIds: [],
    wrongIds: [],
  });
  // Area-compare wrongs: larger green / smaller red on the map with area labels.
  const [learnAreaCompareReveal, setLearnAreaCompareReveal] = useState(null);
  // Landlocked wrongs: show the country on the map with bottom Continue.
  const [learnLandlockedReveal, setLearnLandlockedReveal] = useState(null);
  // Highlight wrongs ("which country is highlighted"): correct + guessed titles.
  const [learnHighlightWrongReveal, setLearnHighlightWrongReveal] = useState(null);
  // Capital map choice: the right country turns green once the answer is correct.
  const [learnHighlightCorrectId, setLearnHighlightCorrectId] = useState(null);
  // Borderless map / shape-drop: green target, optional red click, miss line + km.
  const [learnDistanceReveal, setLearnDistanceReveal] = useState(null);
  // Soft miss on map-click: toast names the clicked country; map stays clickable.
  const [learnAwaitingRetry, setLearnAwaitingRetry] = useState(false);
  const [learnRetryMessage, setLearnRetryMessage] = useState(null);
  const learnMapMissedRef = useRef(false);
  const learnSampledRef = useRef([]);
  const learnMasteryStatsRef = useRef(new Map());
  const learnCategoryRef = useRef("countries");
  const learnRegionRef = useRef(null);
  const learnEscalationRef = useRef(createLearnEscalation());

  const mapContainerRef = useRef(null);
  const gamePromptAnchorRef = useRef(null);
  const mobilePromptRef = useRef(null);
  const gameControlsRef = useRef(null);
  const gameHeaderStatsRef = useRef(null);
  const pacificControlsRef = useRef(null);
  const pendingOnboardingPromptRef = useRef(false);
  const discoverHeaderAnchorRef = useRef(null);
  const discoverMobileAnchorRef = useRef(null);
  const learnMorePanelRef = useRef(null);
  const mapProjectRef = useRef(null);

  const closeInfoPanels = useCallback(() => {
    setLearnMorePanelOpen(false);
    setDiscoverCountrySheetOpen(false);
    setDiscoverTerritoryNote(null);
  }, []);

  const closeDiscoverCountrySheet = useCallback(() => {
    setDiscoverCountrySheetOpen(false);
  }, []);

  const closeDiscoverTerritoryNote = useCallback(() => {
    setDiscoverTerritoryNote(null);
  }, []);

  const toggleLearnMorePanel = useCallback(() => {
    setLearnMorePanelOpen((open) => !open);
  }, []);

  const assignGamePromptAnchorRef = useCallback((node) => {
    gamePromptAnchorRef.current = node;
    discoverHeaderAnchorRef.current = node;
  }, []);

  const assignMobilePromptRef = useCallback((node) => {
    mobilePromptRef.current = node;
    discoverMobileAnchorRef.current = node;
  }, []);
  const [gamePaused, setGamePaused] = useState(false);
  const [showResumeConfirm, setShowResumeConfirm] = useState(false);
  const resumeDialogRef = useFocusTrap(showResumeConfirm);
  const menuDialogRef = useFocusTrap(showMenuConfirm);
  const [discoverCompleteModalOpen, setDiscoverCompleteModalOpen] = useState(false);
  const discoverCompleteShownRef = useRef(false);
  // Snapshot of mastery before/after the just-finished game, used to detect
  // milestones in the complete modal. `undefined` until the game finishes.
  const [milestoneStats, setMilestoneStats] = useState(undefined);
  const [guestSyncState, setGuestSyncState] = useState(null);

  // Game stopwatch (runs only while a scored game is active and not finished).
  const timer = useGameTimer(
    Boolean(session) &&
      gameActive &&
      !gameComplete &&
      session?.gameType !== GAME_TYPES.DISCOVER
  );
  const {
    elapsedMs,
    finalElapsedMs,
    getElapsedMs,
    resetPause: resetTimerPause,
    pause: pauseGameTimer,
    resume: resumeGameTimer,
    start: startGameTimer,
    restore: restoreGameTimer,
    stop: stopGameTimer,
    reset: resetGameTimer,
  } = timer;

  // Right/wrong counts and the list of missed countries.
  const scoring = useRoundScoring();
  const {
    rightCount,
    wrongCount,
    rightCountRef,
    wrongCountRef,
    roundMarkedIncorrectRef,
    incorrectTargetsRef,
    reset: resetScoring,
    restore: restoreScoring,
    beginRound: beginRoundScoring,
    markRoundCorrect,
    markRoundIncorrect,
  } = scoring;

  // The shuffled country queue and the current target.
  const queue = useCountryQueue();
  const {
    targetCountry,
    targetCountryRef,
    queueRef: countryQueueRef,
    setTarget,
    loadQueue,
    advance: advanceQueue,
    reset: resetQueue,
  } = queue;

  // Everything the map currently displays (highlights, fills, flashes, feedback).
  const gameBoard = useGameBoard();
  const {
    board,
    revealModeRef,
    setFeedback,
    setRevealMode,
    setHighlightCountryId,
    setFlashSmallCountryId,
    addWrongCountry,
    addRoundWrongCountry,
    setFlashWrongCountryIds,
    clearFlashWrongIfOnly,
    clearRoundWrongCountries,
    addFilledCountry,
    addSecondTryCountry,
    setFilledCountryIds,
    setSecondTryCountryIds,
    setWrongCountryIds,
    setShowColorCountryIds,
    clearShowColorIfOnly,
    startGameBoard,
    startRoundBoard,
    finishGameBoard,
    resetBoard,
  } = gameBoard;
  const {
    revealMode,
    feedback,
    highlightCountryId,
    flashSmallCountryId,
    wrongCountryIds,
    roundWrongCountryIds,
    flashWrongCountryIds,
    filledCountryIds,
    secondTryCountryIds,
    showColorCountryIds,
  } = board;

  const filledCountryIdSet = useMemo(() => new Set(filledCountryIds), [filledCountryIds]);

  const wrongAttemptsRef = useRef(0);
  const nextRoundTimeoutRef = useRef(null);
  const colorFlashTimeoutRef = useRef(null);
  const wrongFlashTimeoutRef = useRef(null);
  const continentFeedbackTimeoutRef = useRef(null);
  const answerInputRef = useRef(null);
  const handleBackToMenuRef = useRef(() => {});
  const gameInHistoryRef = useRef(false);
  const suppressPlayCheckRef = useRef(false);
  const wasPlayingRef = useRef(false);
  const roundStartTimeRef = useRef(null);
  const revealStatRecordedRef = useRef(false);
  const correctStatRecordedRef = useRef(false);
  // Per-country mastery records captured from the round-stat responses the game
  // already makes, so milestones need no extra API calls.
  const sessionStatRecordsRef = useRef(new Map());
  const pendingStatPromisesRef = useRef([]);
  const preCreditedIdsRef = useRef([]);
  const regionCountryIdsRef = useRef([]);

  // Refs that always mirror the latest state for synchronous reads in handlers.
  const gameActiveRef = useSyncRef(gameActive);
  const gamePausedRef = useSyncRef(gamePaused);

  const signedIn = authStatus === "authenticated" && authSession?.user;
  const signedInRef = useSyncRef(signedIn);
  const sessionRef = useSyncRef(session);
  const userIdRef = useSyncRef(authSession?.user?.id ?? null);
  const gameCompleteRef = useSyncRef(gameComplete);
  const learnSaveClosedRef = useRef(false);
  const persistLearnProgressRef = useRef(() => {});
  const currentSessionNumberRef = useRef(0);
  const sessionCountedRef = useRef(false);
  const [currentSessionNumber, setCurrentSessionNumber] = useState(0);

  useEffect(() => {
    if (!signedIn) {
      currentSessionNumberRef.current = 0;
      setCurrentSessionNumber(0);
      return undefined;
    }
    let cancelled = false;
    fetch("/api/streak")
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (cancelled || data?.totalSessions == null) return;
        const next = Number(data.totalSessions) || 0;
        currentSessionNumberRef.current = next;
        setCurrentSessionNumber(next);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [signedIn]);

  const markSessionComplete = useCallback(() => {
    if (!signedInRef.current) return;
    if (sessionCountedRef.current) return;
    sessionCountedRef.current = true;
    completeSession()
      .then((data) => {
        if (data?.totalSessions == null) return;
        const next = Number(data.totalSessions) || 0;
        currentSessionNumberRef.current = next;
        setCurrentSessionNumber(next);
      })
      .catch((error) => {
        sessionCountedRef.current = false;
        console.error("Failed to increment session count:", error);
      });
  }, [signedInRef]);

  const persistLearnProgress = useCallback(
    ({ leaving = false, resumeIndex, sessionOverride, questionsOverride } = {}) => {
      if (learnSaveClosedRef.current) return;
      const activeSession = sessionOverride ?? sessionRef.current;
      if (!activeSession || activeSession.go) return;
      if (activeSession.gameType !== GAME_TYPES.LEARNING) return;
      if (gameCompleteRef.current && !sessionOverride) return;

      const questions = questionsOverride ?? learnQuestionsRef.current;
      if (!Array.isArray(questions) || questions.length === 0) return;

      const userId = userIdRef.current;
      if (!userId) return;

      let index =
        resumeIndex != null ? resumeIndex : learnIndexRef.current;
      if (leaving && resumeIndex == null && learnAwaitingContinueRef.current) {
        index += 1;
      }
      index = Math.max(0, Math.min(index, questions.length));

      const snapshot = buildSavedLearnSession({
        mode: activeSession.mode,
        region: activeSession.region,
        level: activeSession.level,
        learningSessionSize: activeSession.learningSessionSize ?? getLearnSessionSize(),
        questions,
        index,
        answers: learnAnswersRef.current,
        rightCount: rightCountRef.current,
        wrongCount: wrongCountRef.current,
        elapsedMs: getElapsedMs(),
        sampled: learnSampledRef.current,
        masteryBefore: learnMasteryBeforeRef.current,
        masteryAfter: learnMasteryAfterRef.current,
        queueIds:
          activeSession.learningCountryIds ??
          (learnSampledRef.current ?? []).map((entry) => entry.countryId),
        seenFacts: learnSeenFactsRef.current,
        escalation: learnEscalationRef.current,
      });
      if (!snapshot) return;
      saveLearnSession({ userId, snapshot });
    },
    [gameCompleteRef, getElapsedMs, rightCountRef, sessionRef, userIdRef, wrongCountRef]
  );
  persistLearnProgressRef.current = persistLearnProgress;

  useEffect(() => {
    const persistOnLeave = () => persistLearnProgressRef.current?.({ leaving: true });
    window.addEventListener("pagehide", persistOnLeave);
    return () => window.removeEventListener("pagehide", persistOnLeave);
  }, []);

  // "Are you still there?" idle handling. onIdleReturn runs handleBackToMenu,
  // which is defined later, so we route it through a ref to break the cycle.
  const handleIdleReturn = useCallback(() => handleBackToMenuRef.current(), []);
  const idle = useIdleDetection({
    active:
      Boolean(session) &&
      gameActive &&
      !gameComplete &&
      session?.gameType !== GAME_TYPES.DISCOVER,
    paused: gamePaused,
    pauseTimer: pauseGameTimer,
    resumeTimer: resumeGameTimer,
    resetTimerPause,
    onIdleReturn: handleIdleReturn,
  });
  const {
    promptOpen: idlePromptOpen,
    resetIdleState,
    scheduleIdlePrompt,
    handleIdleContinue,
    clearIdleTimers,
    closePrompt: closeIdlePrompt,
  } = idle;

  const hasToken = Boolean(process.env.NEXT_PUBLIC_MAPBOX_TOKEN);

  useEffect(() => {
    loadCountriesGeoJSON()
      .then(({ countries, displayMapCountries: mapOnly, territoryGeojson: territories }) => {
        setAllCountries(countries);
        setDisplayMapCountries(mapOnly ?? []);
        setTerritoryGeojson(
          territories ?? { type: "FeatureCollection", features: [] }
        );
      })
      .catch((error) => setLoadError(error.message || "Failed to load country data."));
  }, []);

  useEffect(() => {
    if (!masteryLoadWarning) return;
    const timeoutId = setTimeout(() => setMasteryLoadWarning(false), 8000);
    return () => clearTimeout(timeoutId);
  }, [masteryLoadWarning]);

  useEffect(() => {
    return () => {
      if (nextRoundTimeoutRef.current) {
        clearTimeout(nextRoundTimeoutRef.current);
      }
      if (colorFlashTimeoutRef.current) {
        clearTimeout(colorFlashTimeoutRef.current);
      }
      if (wrongFlashTimeoutRef.current) {
        clearTimeout(wrongFlashTimeoutRef.current);
      }
      if (continentFeedbackTimeoutRef.current) {
        clearTimeout(continentFeedbackTimeoutRef.current);
      }
      if (learnAdvanceTimerRef.current) {
        clearTimeout(learnAdvanceTimerRef.current);
      }
    };
  }, []);

  const activeCountries = useMemo(() => {
    if (!session) return [];
    return filterCountriesByRegion(allCountries, session.region);
  }, [allCountries, session]);

  const regionMapCountries = useMemo(
    () => [...allCountries, ...displayMapCountries],
    [allCountries, displayMapCountries]
  );

  const allCountriesById = useMemo(
    () => new Map(allCountries.map((country) => [country.id, country])),
    [allCountries]
  );

  // Country lookup for the Learn engine UI (flags, comparative stats) and summary.
  const resolveLearnCountry = useCallback(
    (countryId) => {
      const country = allCountriesById.get(countryId);
      if (!country) return {};
      return {
        name: country.name,
        iso2: country.iso2,
        population: country.population,
        gdp: country.gdp,
        area: country.area,
        neighborCount: Array.isArray(country.neighbors) ? country.neighbors.length : 0,
        capital: country.capital,
        facts: country.facts,
        feature: country.feature ?? null,
      };
    },
    [allCountriesById]
  );

  const rewriteLearnQuestionForCap = useCallback(
    (question, easeCap) => {
      if (!shouldRewriteQuestion(question, easeCap)) return question;
      const record = allCountriesById.get(question.countryId);
      if (!record) return question;
      const rewritten = selectQuestionForCountry({
        category: learnCategoryRef.current,
        record,
        allCountries,
        masteryStats: learnMasteryStatsRef.current,
        mastery: question.domainMasteryScore ?? question.countryMastery ?? 0,
        attempts: question.countryAttempts ?? 0,
        forceTier: tierFromEaseCap(easeCap),
      });
      if (!rewritten || shouldRewriteQuestion(rewritten, easeCap)) return question;
      return rewritten;
    },
    [allCountries, allCountriesById]
  );

  const lookupLearnCountryByName = useCallback(
    (rawName) => {
      const guessed = resolveGuessedCountry(rawName, { allCountriesById });
      if (!guessed) return null;
      const meta = resolveLearnCountry(guessed.id);
      return {
        id: guessed.id,
        name: meta.name || guessed.name,
        feature: meta.feature ?? null,
      };
    },
    [allCountriesById, resolveLearnCountry]
  );

  // Countries that crossed the graduation bar for the first time this round
  // (were not graduated before, are now), surfaced in the end-of-game modal.
  const newlyGraduatedNames = useMemo(() => {
    const records = milestoneStats?.statRecords;
    if (!records) return [];

    const nameById = new Map(allCountries.map((country) => [country.id, country.name]));
    const names = [];
    for (const [countryId, record] of Object.entries(records)) {
      if (record?.afterGraduated && !record?.beforeGraduated) {
        names.push(nameById.get(countryId) ?? countryId);
      }
    }
    return names.sort((a, b) => a.localeCompare(b));
  }, [milestoneStats, allCountries]);

  useEffect(() => {
    regionCountryIdsRef.current = activeCountries.map((country) => country.id);
  }, [activeCountries]);

  const isOceaniaRegion = session?.region === "oceania";

  // Neighbor teach may need a country that isn't in the session region
  // (Bulgaria → Turkey). Pull those onto the active map so they can be filled
  // and labeled instead of staying merged into borderless other-region land.
  const neighborTeachExtraCountries = useMemo(() => {
    if (!learnNeighborMapVisible || !Array.isArray(learnQuestions)) return [];
    const question = learnQuestions[learnIndex];
    if (!isNeighborLearnQuestion(question)) return [];
    return getNeighborTeachExtraCountries(
      getNeighborIdsForQuestion(question, allCountriesById),
      activeCountries,
      allCountriesById,
      learnNeighborPaint.wrongIds
    );
  }, [
    learnNeighborMapVisible,
    learnQuestions,
    learnIndex,
    allCountriesById,
    activeCountries,
    learnNeighborPaint.wrongIds,
  ]);
  const neighborTeachExtraIds = useMemo(
    () => new Set(neighborTeachExtraCountries.map((country) => country.id)),
    [neighborTeachExtraCountries]
  );
  const mapFillCountries = useMemo(
    () =>
      neighborTeachExtraCountries.length === 0
        ? activeCountries
        : [...activeCountries, ...neighborTeachExtraCountries],
    [activeCountries, neighborTeachExtraCountries]
  );

  const inactiveCountries = useMemo(() => {
    if (!isOceaniaRegion) return [];
    return [
      ...allCountries.filter(
        (country) =>
          country.region !== "oceania" && !neighborTeachExtraIds.has(country.id)
      ),
      ...displayMapCountries.filter(
        (country) => !neighborTeachExtraIds.has(country.id)
      ),
    ];
  }, [
    allCountries,
    displayMapCountries,
    isOceaniaRegion,
    neighborTeachExtraIds,
  ]);

  const countryColorMap = useMemo(
    () => getCountryColorMap(activeCountries),
    [activeCountries]
  );

  const activeGeojson = useMemo(() => {
    const base = buildGameGeojson(
      mapFillCountries.filter((country) => country?.feature)
    );
    return enrichGeojsonWithColors(base, countryColorMap);
  }, [mapFillCountries, countryColorMap]);

  const activeSmallCountriesGeojson = useMemo(() => {
    // Territory rings are Discover-only so Test/Learn doesn't treat them as
    // clickable small-country targets.
    const includeTerritoryCircles = session?.gameType === GAME_TYPES.DISCOVER;
    const regionTerritories = includeTerritoryCircles
      ? displayMapCountries.filter((country) => {
          if (!country.isSmall) return false;
          if (!session?.region || session.region === "world") return true;
          return country.region === session.region || country.region === "world";
        })
      : [];
    const base = buildSmallCountriesGeoJSON([
      ...mapFillCountries,
      ...regionTerritories,
    ]);
    return enrichGeojsonWithColors(base, countryColorMap);
  }, [mapFillCountries, countryColorMap, displayMapCountries, session?.gameType, session?.region]);

  const inactiveGeojson = useMemo(() => {
    const roster =
      neighborTeachExtraIds.size === 0
        ? allCountries
        : allCountries.filter((country) => !neighborTeachExtraIds.has(country.id));
    const inactive = buildInactiveGeojson(roster, session?.region);
    const territoryFeatures = territoryGeojson?.features ?? [];
    if (territoryFeatures.length === 0) return inactive;
    return {
      type: "FeatureCollection",
      features: [...inactive.features, ...territoryFeatures],
    };
  }, [allCountries, session?.region, territoryGeojson, neighborTeachExtraIds]);

  const mapWrongCountryIds = useMemo(() => {
    if (roundWrongCountryIds.length === 0) return wrongCountryIds;
    return [...new Set([...wrongCountryIds, ...roundWrongCountryIds])];
  }, [wrongCountryIds, roundWrongCountryIds]);

  const mapView = useMemo(() => {
    if (!session) return null;
    return getMapViewForRegion(activeCountries, session.region);
  }, [activeCountries, session]);

  const regionLabel =
    REGIONS.find((region) => region.id === session?.region)?.label ?? "";
  const modeLabel = getModeLabel(session?.mode);
  const isFlagsMode = session?.mode === GAME_MODES.FLAGS;
  const levelLabel = session?.level ? getLevelLabel(session.level) : "";
  const isDiscoverGame = session?.gameType === GAME_TYPES.DISCOVER;
  const isTestGame = session?.gameType === GAME_TYPES.TEST;
  const isLearningGame = session?.gameType === GAME_TYPES.LEARNING;
  const isGoGame = Boolean(session?.go);
  // Discover on phone uses DiscoverCountrySheet instead of the Learn More panel.
  const showLearnMorePanel =
    (isDiscoverGame && !isMobile) ||
    isLearningGame ||
    Boolean(session?.review);
  const isFindGame = Boolean(
    session?.level && isFindLevel(session.level) && !isDiscoverGame
  );
  const isNameGame = session?.level ? isNameLevel(session.level) : false;
  // The mixed-question engine runs for wizard Learn sessions only (Go stays
  // find-only, so it keeps the classic loop). `learnQuestions` is only populated
  // by the engine start path, so this is false for every other game type.
  const learnEngineActive =
    isLearningGame && !isGoGame && Array.isArray(learnQuestions);
  const currentLearnQuestion = learnEngineActive
    ? (learnQuestions[learnIndex] ?? null)
    : null;
  const isLearnMapClickQuestion = currentLearnQuestion?.answerType === "map_click";
  const isLearnShapeDropQuestion = currentLearnQuestion?.answerType === "shape_drop";
  const isLearnBorderlessQuestion = isBorderlessMapQuestion(currentLearnQuestion);
  const learnDistanceRevealActive = Boolean(learnDistanceReveal);
  // Questions that reference the map ("find"/"which is highlighted") use the top
  // layout so the map stays visible; everything else is a centered card. Wrong
  // neighbor answers also force the map layout so borders can be taught on-map.
  // Neighbor map teach step paints borders without a question modal.
  // Highlight wrongs do the same: map feedback + labels stay visible, only Continue.
  const learnNeighborRevealActive = learnNeighborMapVisible;
  // Overlay card over the region (blurred, borderless) until the teach step.
  const isNeighborBackdrop =
    isNeighborLearnQuestion(currentLearnQuestion) && !learnNeighborRevealActive;
  // Shape-ID / name-the-shape cards sit over the region map — hide outlines so
  // the country's real shape isn't readable behind the choices.
  const isShapeBackdrop =
    isShapeLearnQuestion(currentLearnQuestion) &&
    currentLearnQuestion?.answerType !== "shape_drop";
  const learnAreaCompareRevealActive = Boolean(learnAreaCompareReveal);
  const learnLandlockedRevealActive = Boolean(learnLandlockedReveal);
  const learnLandlockedTopMessage = (() => {
    if (!learnLandlockedReveal?.countryId) return null;
    const country = allCountriesById.get(learnLandlockedReveal.countryId);
    if (!country?.name) return null;
    return learnLandlockedReveal.isLandlocked
      ? `${country.name} is landlocked!`
      : `${country.name} is not landlocked!`;
  })();
  const learnLandlockedTopSubtext =
    learnLandlockedReveal && !learnLandlockedReveal.isLandlocked
      ? formatCoastlineSubtitle(learnLandlockedReveal.countryId)
      : null;
  // Area-compare / highlight-map continue: keep the question one-liner at the
  // top (no country cards) so the prompt still frames the map teach step.
  const learnAreaCompareTopPrompt =
    learnAreaCompareRevealActive && currentLearnQuestion?.type === "area_compare"
      ? (currentLearnQuestion.prompt?.trim() || null)
      : null;
  // MC highlight wrongs drop the card for a map teach step. Free-recall text
  // entry keeps the card so the typed answer can turn green/red in place.
  const learnHighlightMapContinue =
    learnAwaitingContinue &&
    currentLearnQuestion?.mapConfig?.display === "highlight" &&
    !currentLearnQuestion?.mapConfig?.keepOverlay &&
    currentLearnQuestion?.answerType !== "text_entry";
  const learnHighlightTopPrompt = learnHighlightMapContinue
    ? (currentLearnQuestion?.prompt?.trim() || null)
    : null;
  const learnMapContinueTopPrompt =
    learnAreaCompareTopPrompt || learnHighlightTopPrompt;
  const learnMapOnlyContinue =
    learnNeighborMapVisible ||
    learnHighlightMapContinue ||
    learnAreaCompareRevealActive ||
    learnLandlockedRevealActive ||
    (learnDistanceRevealActive && learnAwaitingContinue);
  const learnUsesMap =
    Boolean(currentLearnQuestion?.mapConfig) ||
    isLearnShapeDropQuestion ||
    learnNeighborRevealActive ||
    learnAreaCompareRevealActive ||
    learnLandlockedRevealActive ||
    learnDistanceRevealActive;
  // Highlight prompts paint their subject yellow on the region backdrop. The
  // question card is top-pinned (see LearnRoundOverlay). We keep the region
  // camera (no subject close-up) and inset the top so northern land isn't
  // hidden under the card — without cover-fit, which used to crop Europe to
  // the Mediterranean after a large top pad.
  const learnHighlightRevealsAnchor =
    learnEngineActive &&
    currentLearnQuestion?.mapConfig?.display === "highlight" &&
    !learnMapOnlyContinue;
  // Highlight-wrong reveal: keep the subject yellow (prompt) and paint only the
  // guess red via wrongCountryIds — two reds made correct vs guess ambiguous.
  const learnHighlightTone = learnAreaCompareRevealActive
    ? "correct"
    : learnDistanceRevealActive
      ? "correct"
      : learnNeighborRevealActive
        ? "success"
        : learnHighlightWrongReveal ||
            learnLandlockedRevealActive ||
            learnHighlightRevealsAnchor ||
            learnHighlightMapContinue
          ? "prompt"
          : "error";

  // Derive Learn highlights from the question / teach step — never rely on a
  // board-state race between startRoundBoard, clearLearnContinueState, and a
  // follow-up useEffect (that race left language prompts with no yellow fill).
  const mapHighlightCountryId = useMemo(() => {
    if (isDiscoverGame) return null;
    if (!learnEngineActive) return highlightCountryId;
    if (learnAreaCompareReveal?.largerId) return learnAreaCompareReveal.largerId;
    if (learnDistanceReveal?.targetId) return learnDistanceReveal.targetId;
    if (learnLandlockedReveal?.countryId) return learnLandlockedReveal.countryId;
    if (learnNeighborRevealActive && currentLearnQuestion?.countryId) {
      return currentLearnQuestion.countryId;
    }
    if (learnHighlightWrongReveal?.correctId) {
      return learnHighlightWrongReveal.correctId;
    }
    if (currentLearnQuestion?.mapConfig?.display === "highlight") {
      const ids = currentLearnQuestion.mapConfig.highlightIds ?? [];
      if (ids.length > 1) return ids;
      return ids[0] ?? currentLearnQuestion.countryId ?? null;
    }
    return highlightCountryId;
  }, [
    isDiscoverGame,
    learnEngineActive,
    highlightCountryId,
    learnAreaCompareReveal,
    learnDistanceReveal,
    learnLandlockedReveal,
    learnNeighborRevealActive,
    learnHighlightWrongReveal,
    currentLearnQuestion,
  ]);

  const mapViewForRender = useMemo(() => {
    // Frame subject (+ land neighbors) at ~3× combined land area — for teach
    // steps that paint the whole border cluster on the map. Cover-fit with no
    // chrome padding: Correct/Continue overlay the map instead of shoving it
    // down (fitBounds padding used to reserve a header band for those controls).
    const coverFocus = (view) =>
      view ? { ...view, padding: 0, fit: "cover" } : view;
    const focusCluster = (countryId) => {
      const subject = allCountriesById.get(countryId);
      if (!subject) return null;
      return getLearnFocusMapView(getCountryWithNeighbors(subject, allCountriesById), {
        regionId: session?.region,
        padding: 0,
      });
    };

    if (learnAreaCompareRevealActive && learnAreaCompareReveal) {
      const pair = [learnAreaCompareReveal.largerId, learnAreaCompareReveal.smallerId]
        .map((id) => allCountriesById.get(id))
        .filter(Boolean);
      if (pair.length > 0) {
        const pairView = getLearnFocusMapView(pair, {
          regionId: session?.region,
          padding: 0,
        });
        if (pairView) return coverFocus(pairView);
      }
    }
    const choiceIds = currentLearnQuestion?.mapConfig?.highlightIds;
    // capital_map_choice highlights four countries but must keep the session
    // region in frame (before the click and after the teach step).
    if (
      learnEngineActive &&
      currentLearnQuestion?.type !== "capital_map_choice" &&
      Array.isArray(choiceIds) &&
      choiceIds.length > 1 &&
      !learnNeighborRevealActive &&
      !learnLandlockedRevealActive
    ) {
      const focusIds = learnHighlightWrongReveal
        ? [learnHighlightWrongReveal.correctId, learnHighlightWrongReveal.guessedId]
        : choiceIds;
      const cluster = focusIds
        .map((id) => allCountriesById.get(id))
        .filter(Boolean);
      if (cluster.length > 0) {
        const choiceView = getLearnFocusMapView(cluster, {
          regionId: session?.region,
          padding: 0,
        });
        if (choiceView) return coverFocus(choiceView);
      }
    }
    // Neighbor teach: subject + every land neighbor (what's painted on the map).
    if (learnNeighborRevealActive && currentLearnQuestion?.countryId) {
      const view = focusCluster(currentLearnQuestion.countryId);
      if (view) return coverFocus(view);
    }
    // Landlocked teach: frame the subject (not the whole region). Cover-fitting
    // Africa cropped Mauritania's north under the header/banner.
    if (learnLandlockedRevealActive && learnLandlockedReveal?.countryId) {
      const subject = allCountriesById.get(learnLandlockedReveal.countryId);
      const view = getLearnLandlockedMapView(subject, { regionId: session?.region });
      if (view) return view;
    }
    // All Learn prompts share one region camera. Overlay cards blur it; map
    // questions read it. Per-question cover-fit / padding used to flash the globe.
    if (learnEngineActive) {
      return mapView ? getLearnHighlightMapView(mapView) : null;
    }
    return mapView;
  }, [
    mapView,
    learnEngineActive,
    currentLearnQuestion,
    learnNeighborRevealActive,
    learnAreaCompareRevealActive,
    learnAreaCompareReveal,
    learnLandlockedRevealActive,
    learnLandlockedReveal,
    learnHighlightWrongReveal,
    allCountriesById,
    session?.region,
  ]);

  // Mirror the latest engine values into refs for synchronous reads in handlers.
  learnQuestionsRef.current = learnQuestions;
  learnIndexRef.current = learnIndex;
  currentLearnQuestionRef.current = currentLearnQuestion;
  const tourId = useMemo(() => getGameTourId(session), [session]);
  const pronunciationAllowed =
    !tutorialOpen && !modeIntroOpen && !onboardingGateOpen && tourCompleted;
  const modeIntro = useMemo(
    () =>
      getGameModeIntro({
        isMobile,
        isDiscover: isDiscoverGame,
        isNameGame,
        isLearning: isLearningGame,
        mode: session?.mode,
      }),
    [isMobile, isDiscoverGame, isNameGame, isLearningGame, session?.mode]
  );
  const tutorialSteps = useMemo(
    () =>
      getGameTutorialSteps(tourId, {
        isMobile,
        isOceania: isOceaniaRegion,
        isDiscover: isDiscoverGame,
        isNameGame,
        isFindGame,
        isLearning: isLearningGame,
        signedIn: Boolean(signedIn),
        mode: session?.mode,
        modeLabel,
      }),
    [
      tourId,
      isMobile,
      isOceaniaRegion,
      isDiscoverGame,
      isNameGame,
      isFindGame,
      isLearningGame,
      signedIn,
      session?.mode,
      modeLabel,
    ]
  );
  const tutorialTargetRefs = useMemo(
    () => ({
      map: mapContainerRef,
      prompt: gamePromptAnchorRef,
      mobilePrompt: mobilePromptRef,
      controls: gameControlsRef,
      score: gameHeaderStatsRef,
      pacificControls: pacificControlsRef,
    }),
    []
  );

  const persistTourCompleted = useCallback(() => {
    markGameTourCompletedLocally();
    setTourCompleted(true);
    if (!signedInRef.current) return;
    fetch("/api/users/game-tour", { method: "POST" }).catch(() => {});
  }, []);

  const openGameTutorial = useCallback(
    ({ manual = false } = {}) => {
      setModeIntroOpen(false);
      setTutorialManualOpen(manual);
      setTutorialOpen(true);
      setGamePaused(true);
      pauseGameTimer();
    },
    [pauseGameTimer]
  );

  const closeGameTutorial = useCallback(
    ({ completed = false, skipped = false } = {}) => {
      setTutorialOpen(false);
      setTutorialStepId(null);
      const wasManual = tutorialManualOpen;
      setTutorialManualOpen(false);
      setOnboardingGateOpen(false);
      setGamePaused(false);
      resumeGameTimer();
      if (completed || (!wasManual && skipped)) {
        persistTourCompleted();
      }
    },
    [persistTourCompleted, resumeGameTimer, tutorialManualOpen]
  );

  const openModeIntro = useCallback(() => {
    setModeIntroOpen(true);
    setGamePaused(true);
    pauseGameTimer();
  }, [pauseGameTimer]);

  const closeModeIntro = useCallback(() => {
    setModeIntroOpen(false);
    setOnboardingGateOpen(false);
    setGamePaused(false);
    resumeGameTimer();
  }, [resumeGameTimer]);

  // Resolve once-per-user tour status: localStorage + signed-in account.
  useEffect(() => {
    if (authStatus === "loading") return;

    const localDone = hasCompletedGameTourLocally();

    if (!signedIn) {
      setTourCompleted(localDone);
      setTourStatusReady(true);
      return undefined;
    }

    if (localDone) {
      setTourCompleted(true);
      setTourStatusReady(true);
      // Sync guest completion up to the account if needed.
      fetch("/api/users/game-tour", { method: "POST" }).catch(() => {});
      return undefined;
    }

    let cancelled = false;
    setTourStatusReady(false);
    fetch("/api/users/game-tour")
      .then((response) => (response.ok ? response.json() : null))
      .then((data) => {
        if (cancelled) return;
        if (data?.completed) {
          markGameTourCompletedLocally();
          setTourCompleted(true);
        } else {
          setTourCompleted(false);
        }
        setTourStatusReady(true);
      })
      .catch(() => {
        if (!cancelled) {
          setTourCompleted(false);
          setTourStatusReady(true);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [authStatus, signedIn]);

  useEffect(() => {
    if (!session) {
      pendingOnboardingPromptRef.current = false;
      setOnboardingGateOpen(false);
    }
  }, [session]);

  // First game ever → full tour. Later games → short mode intro every start.
  useEffect(() => {
    if (!pendingOnboardingPromptRef.current) return;
    if (!session || !gameActive || gameComplete) return;
    if (tutorialOpen || modeIntroOpen) return;
    if (!tourStatusReady) return;

    if (!tourId) {
      pendingOnboardingPromptRef.current = false;
      setOnboardingGateOpen(false);
      return;
    }

    pendingOnboardingPromptRef.current = false;

    if (!tourCompleted) {
      openGameTutorial({ manual: false });
    } else {
      openModeIntro();
    }
  }, [
    session,
    gameActive,
    gameComplete,
    tourId,
    tourStatusReady,
    tourCompleted,
    tutorialOpen,
    modeIntroOpen,
    openGameTutorial,
    openModeIntro,
  ]);

  const findRoundPronouncedTargetRef = useRef(null);

  useEffect(() => {
    if (!gameActive || gameComplete || isDiscoverGame || !targetCountry?.id) {
      return;
    }
    // The Learn engine drives its own prompts; auto-pronouncing the target would
    // read out the answer for "name it" questions.
    if (isLearningGame && !isGoGame) return;
    if (!pronunciationAllowed) {
      return;
    }
    if (!session?.level || !isFindLevel(session.level)) return;

    const isCountriesMode = session?.mode === GAME_MODES.COUNTRIES;
    const isCapitalsMode = session?.mode === GAME_MODES.CAPITALS;
    if (!isCountriesMode && !isCapitalsMode) return;
    if (isCapitalsMode && !targetCountry.capital?.trim()) return;
    if (findRoundPronouncedTargetRef.current === targetCountry.id) return;

    findRoundPronouncedTargetRef.current = targetCountry.id;
    if (isCapitalsMode) {
      playCapitalPronunciation(targetCountry.id);
    } else {
      playCountryPronunciation(targetCountry.id);
    }
  }, [
    gameActive,
    gameComplete,
    isDiscoverGame,
    isGoGame,
    isLearningGame,
    session?.level,
    session?.mode,
    targetCountry,
    tourId,
    tutorialOpen,
    pronunciationAllowed,
  ]);

  useEffect(() => {
    if (!session || gameComplete) {
      findRoundPronouncedTargetRef.current = null;
    }
  }, [session, gameComplete]);

  useEffect(() => {
    if (!gameActive || gameComplete || !targetCountry || !showLearnMorePanel) return;

    const onKeyDown = (event) => {
      if (event.key === "Escape") {
        if (learnMorePanelOpen) {
          setLearnMorePanelOpen(false);
        }
        return;
      }

      const isLearnMoreShortcut =
        (event.metaKey || event.ctrlKey) &&
        !event.altKey &&
        !event.shiftKey &&
        (event.key === "i" || event.key === "I");

      if (isLearnMoreShortcut) {
        event.preventDefault();
        toggleLearnMorePanel();
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [
    gameActive,
    gameComplete,
    showLearnMorePanel,
    learnMorePanelOpen,
    targetCountry,
    toggleLearnMorePanel,
  ]);

  const preCreditedCount = session?.preCreditedCount ?? 0;
  const displayedCorrect = rightCount + preCreditedCount;
  const totalRounds = session?.totalRounds ?? activeCountries.length;
  const roundsCompleted = rightCount + wrongCount;
  const queuePosition = gameComplete
    ? totalRounds
    : Math.min(
        roundsCompleted + (gameActive && targetCountry ? 1 : 0),
        totalRounds
      );
  const queueProgress = totalRounds > 0 ? queuePosition / totalRounds : 0;

  const isFindFlagsGame =
    isFlagsMode && session?.level != null && isFindLevel(session.level);
  const isFlashLevel = session?.level ? usesColorFlash(session.level) : false;

  const highlightTargetCountryId =
    session?.level === GAME_LEVELS.NAME_FILL &&
    !isFlagsMode &&
    !learnEngineActive &&
    targetCountry &&
    !revealMode &&
    !gameComplete &&
    !filledCountryIdSet.has(targetCountry.id) &&
    !secondTryCountryIds.includes(targetCountry.id)
      ? targetCountry.id
      : null;

  const buildMilestoneStats = useCallback(() => {
    setMilestoneStats({
      statRecords: Object.fromEntries(sessionStatRecordsRef.current),
      preCreditedIds: [...preCreditedIdsRef.current],
      regionCountryIds: [...regionCountryIdsRef.current],
    });
  }, []);

  const finishGame = useCallback(() => {
    markSessionComplete();
    stopGameTimer();
    setGameActive(false);
    setGameComplete(true);
    finishGameBoard();

    const activeSession = sessionRef.current;
    if (
      !signedInRef.current &&
      activeSession?.gameType === GAME_TYPES.TEST &&
      !activeSession.review
    ) {
      setPendingGuestScore({
        mode: activeSession.mode,
        region: activeSession.region,
        level: activeSession.level,
        score:
          rightCountRef.current + (activeSession.preCreditedCount ?? 0),
      });
    }

    // Wait for the in-flight round-stat saves to resolve so the snapshot
    // reflects the final round's mastery/graduation before we detect milestones.
    const pending = [...pendingStatPromisesRef.current];
    if (pending.length === 0) {
      buildMilestoneStats();
      return;
    }
    Promise.allSettled(pending).then(() => {
      pendingStatPromisesRef.current = [];
      buildMilestoneStats();
    });
  }, [buildMilestoneStats, finishGameBoard, markSessionComplete, stopGameTimer]);

  const finishRound = useCallback(() => {
    const total = countryQueueRef.current.length;
    const completed = rightCountRef.current + wrongCountRef.current;
    if (completed >= total) {
      finishGame();
      return true;
    }
    return false;
  }, [countryQueueRef, finishGame, rightCountRef, wrongCountRef]);

  const recordRoundOutcome = useCallback(
    (outcome) => {
      const target = targetCountryRef.current;
      const activeSession = sessionRef.current;
      if (!target || !activeSession) return;

      const responseTimeMs =
        outcome === ROUND_OUTCOMES.NEEDED_REVEAL || roundStartTimeRef.current == null
          ? undefined
          : Date.now() - roundStartTimeRef.current;

      const gameType = activeSession.review
        ? GAME_TYPE_FOR_STATS.REVIEW
        : (activeSession.gameType ?? GAME_TYPES.TEST);

      if (!signedInRef.current) {
        appendGuestRound({
          countryId: target.id,
          mode: activeSession.mode,
          level: activeSession.level,
          outcome,
          responseTimeMs,
          gameType,
        });
        return;
      }

      const promise = recordCountryStat({
        countryId: target.id,
        mode: activeSession.mode,
        level: activeSession.level,
        outcome,
        responseTimeMs,
        gameType,
        currentSessionNumber: currentSessionNumberRef.current,
      })
        .then((res) => {
          const stat = res?.stat;
          if (!stat?.countryId) return;
          const prior = sessionStatRecordsRef.current.get(stat.countryId);
          sessionStatRecordsRef.current.set(stat.countryId, {
            beforeMastery: prior?.beforeMastery ?? stat.previousMasteryScore ?? 0,
            beforeGraduated: prior?.beforeGraduated ?? stat.previousGraduated ?? false,
            afterMastery: stat.masteryScore ?? 0,
            afterGraduated: stat.graduated ?? false,
          });
        })
        .catch((error) => {
          console.error("Failed to record country stat:", error);
        });

      pendingStatPromisesRef.current.push(promise);
    },
    [targetCountryRef]
  );

  useEffect(() => {
    if (!signedIn) {
      setGuestSyncState(null);
      return undefined;
    }

    const pending = getPendingGuestGame();
    if (!pending?.rounds?.length && !pending?.score) {
      return undefined;
    }

    let cancelled = false;
    setGuestSyncState({ loading: true, result: null, error: null, synced: false });

    syncPendingGuestGame({
      onRoundRecorded: (stat) => {
        if (!stat?.countryId) return;
        const prior = sessionStatRecordsRef.current.get(stat.countryId);
        sessionStatRecordsRef.current.set(stat.countryId, {
          beforeMastery: prior?.beforeMastery ?? stat.previousMasteryScore ?? 0,
          beforeGraduated: prior?.beforeGraduated ?? stat.previousGraduated ?? false,
          afterMastery: stat.masteryScore ?? 0,
          afterGraduated: stat.graduated ?? false,
        });
      },
    })
      .then(({ synced, saveResult }) => {
        if (cancelled) return;
        if (synced) {
          buildMilestoneStats();
          setGuestSyncState({
            loading: false,
            result: saveResult,
            error: null,
            synced: true,
          });
        } else {
          setGuestSyncState(null);
        }
      })
      .catch((error) => {
        if (!cancelled) {
          setGuestSyncState({
            loading: false,
            result: null,
            error: error.message || "Could not save your game progress.",
            synced: false,
          });
        }
      });

    return () => {
      cancelled = true;
    };
  }, [signedIn, buildMilestoneStats]);

  const clearColorFlash = useCallback(() => {
    if (colorFlashTimeoutRef.current) {
      clearTimeout(colorFlashTimeoutRef.current);
      colorFlashTimeoutRef.current = null;
    }
  }, []);

  const clearWrongFlash = useCallback(() => {
    if (wrongFlashTimeoutRef.current) {
      clearTimeout(wrongFlashTimeoutRef.current);
      wrongFlashTimeoutRef.current = null;
    }
  }, []);

  const clearContinentFeedbackTimer = useCallback(() => {
    if (continentFeedbackTimeoutRef.current) {
      clearTimeout(continentFeedbackTimeoutRef.current);
      continentFeedbackTimeoutRef.current = null;
    }
  }, []);

  const showWrongContinentFeedback = useCallback(
    (feature, context = {}) => {
      playIncorrectSound();
      clearContinentFeedbackTimer();
      setFeedback(
        getOutOfRegionClickFeedback({
          feature,
          lngLat: context.lngLat,
          regionId: session?.region,
          allCountriesById,
        })
      );
      continentFeedbackTimeoutRef.current = setTimeout(() => {
        continentFeedbackTimeoutRef.current = null;
        setFeedback({ text: "", type: "" });
      }, WRONG_CONTINENT_FEEDBACK_MS);
    },
    [allCountriesById, clearContinentFeedbackTimer, session?.region, setFeedback]
  );

  const triggerWrongFlash = useCallback(
    (countryId) => {
      clearWrongFlash();
      setFlashWrongCountryIds([countryId]);

      wrongFlashTimeoutRef.current = setTimeout(() => {
        clearFlashWrongIfOnly(countryId);
        wrongFlashTimeoutRef.current = null;
      }, WRONG_CLICK_FLASH_MS);
    },
    [clearFlashWrongIfOnly, clearWrongFlash, setFlashWrongCountryIds]
  );

  const triggerColorFlash = useCallback(
    (countryId, onComplete) => {
      clearColorFlash();
      clearWrongFlash();
      setShowColorCountryIds([countryId]);

      colorFlashTimeoutRef.current = setTimeout(() => {
        clearShowColorIfOnly(countryId);
        colorFlashTimeoutRef.current = null;
        onComplete?.();
      }, COUNTRY_FLASH_MS);
    },
    [clearColorFlash, clearShowColorIfOnly, clearWrongFlash, setShowColorCountryIds]
  );

  const updateShowColorForRound = useCallback(
    (target, level, mode) => {
      if (level === GAME_LEVELS.NAME_FLASH && target && mode !== GAME_MODES.FLAGS) {
        setShowColorCountryIds([target.id]);
        return;
      }
      setShowColorCountryIds([]);
    },
    [setShowColorCountryIds]
  );

  const startRound = useCallback(() => {
    clearColorFlash();
    clearWrongFlash();
    wrongAttemptsRef.current = 0;
    beginRoundScoring();
    revealStatRecordedRef.current = false;
    correctStatRecordedRef.current = false;
    roundStartTimeRef.current = Date.now();
    startRoundBoard(!isProgressiveFillLevel(session?.level ?? 0));
    setAnswerText("");
    setSpellingSuggestionText(null);
    setFlagsClickHeader(null);

    const next = advanceQueue();

    if (session?.level) {
      updateShowColorForRound(next, session.level, session.mode);
    } else {
      setShowColorCountryIds([]);
    }

    if (isNameLevel(session?.level ?? 0)) {
      requestAnimationFrame(() => answerInputRef.current?.focus());
    }
  }, [
    advanceQueue,
    beginRoundScoring,
    clearColorFlash,
    clearWrongFlash,
    session?.level,
    session?.mode,
    setShowColorCountryIds,
    startRoundBoard,
    updateShowColorForRound,
  ]);

  const scheduleNextRound = useCallback(
    (delay = CORRECT_ROUND_DELAY_MS) => {
      if (nextRoundTimeoutRef.current) {
        clearTimeout(nextRoundTimeoutRef.current);
      }
      if (delay <= 0) {
        if (gameActiveRef.current) startRound();
        return;
      }
      nextRoundTimeoutRef.current = setTimeout(() => {
        if (gameActiveRef.current) startRound();
      }, delay);
    },
    [startRound]
  );

  const startGame = useCallback(
    ({
      gameType = GAME_TYPES.TEST,
      mode,
      region,
      level,
      countries,
      review = false,
      reviewCountryIds = null,
      learningCountryIds = null,
      learningSessionSize = null,
      preCreditedCountryIds = null,
      go = false,
      showMasteryLoadWarning = false,
    }) => {
      const pool = countries ?? filterCountriesByRegion(allCountries, region);
      const preCredited = preCreditedCountryIds ?? [];
      const totalRounds = pool.length + preCredited.length;
      if (totalRounds === 0) return;

      clearPendingGuestGame();
      setMasteryLoadWarning(showMasteryLoadWarning);
      sessionCountedRef.current = false;

      if (nextRoundTimeoutRef.current) {
        clearTimeout(nextRoundTimeoutRef.current);
      }
      clearColorFlash();
      clearWrongFlash();
      resetIdleState();

      sessionStatRecordsRef.current = new Map();
      pendingStatPromisesRef.current = [];
      preCreditedIdsRef.current = preCredited;
      setMilestoneStats(undefined);

      startGameTimer();

      loadQueue(shuffleCountries(pool));
      resetScoring();
      beginRoundScoring();

      const countryIds =
        reviewCountryIds ?? learningCountryIds ?? pool.map((country) => country.id);

      setSession({
        gameType,
        mode,
        region,
        level,
        review,
        go,
        learningSessionSize,
        totalRounds,
        preCreditedCount: preCredited.length,
        reviewCountryIds: review ? countryIds : null,
        learningCountryIds: gameType === GAME_TYPES.LEARNING ? countryIds : null,
      });
      setGameComplete(false);
      setGamePaused(false);
      setShowResumeConfirm(false);
      // Pre-credited (already mastered) countries show as filled from the start.
      startGameBoard(preCredited);

      // Everything was already mastered — nothing left to quiz.
      if (pool.length === 0) {
        setGameActive(false);
        setGameComplete(true);
        setTarget(null);
        regionCountryIdsRef.current = preCredited;
        buildMilestoneStats();
        return;
      }

      setGameActive(true);
      pendingOnboardingPromptRef.current = true;
      setOnboardingGateOpen(true);

      const first = advanceQueue();
      wrongAttemptsRef.current = 0;
      revealStatRecordedRef.current = false;
      correctStatRecordedRef.current = false;
      roundStartTimeRef.current = Date.now();
      setAnswerText("");
      setSpellingSuggestionText(null);
      setLearnMorePanelOpen(
        (gameType === GAME_TYPES.LEARNING || review) && getReferencePanelDefaultOpen()
      );
      updateShowColorForRound(first, level, mode);

      if (isNameLevel(level)) {
        requestAnimationFrame(() => answerInputRef.current?.focus());
      }

      router.push(buildPlayingUrl());
      gameInHistoryRef.current = true;
    },
    [
      advanceQueue,
      allCountries,
      beginRoundScoring,
      buildMilestoneStats,
      clearColorFlash,
      clearWrongFlash,
      loadQueue,
      resetIdleState,
      resetScoring,
      router,
      setTarget,
      startGameBoard,
      startGameTimer,
      updateShowColorForRound,
    ]
  );

  const startDiscoverGame = useCallback(
    ({ mode, region }) => {
      const pool = filterCountriesByRegion(allCountries, region);
      if (pool.length === 0) return;

      clearPendingGuestGame();
      sessionCountedRef.current = false;

      if (nextRoundTimeoutRef.current) {
        clearTimeout(nextRoundTimeoutRef.current);
      }
      clearColorFlash();
      clearWrongFlash();
      resetIdleState();

      sessionStatRecordsRef.current = new Map();
      pendingStatPromisesRef.current = [];
      preCreditedIdsRef.current = [];
      setMilestoneStats(undefined);

      resetGameTimer();
      loadQueue([]);
      resetScoring();
      resetBoard();

      setSession({
        gameType: GAME_TYPES.DISCOVER,
        mode,
        region,
        level: null,
        totalRounds: pool.length,
      });
      setGameComplete(false);
      setGamePaused(false);
      setShowResumeConfirm(false);
      setGameActive(true);
      pendingOnboardingPromptRef.current = true;
      setOnboardingGateOpen(true);
      setTarget(null);
      setHighlightCountryId(null);
      setFlashSmallCountryId(null);
      setFlagsClickHeader(null);
      setLearnMorePanelOpen(true);
      setDiscoverCountrySheetOpen(false);
      setDiscoverTerritoryNote(null);
      setFeedback({ text: "", type: "" });
      discoverCompleteShownRef.current = false;
      setDiscoverCompleteModalOpen(false);
      setDiscoverLabelsById({});
      setDiscoverAnimatingLabel(null);

      router.push(buildPlayingUrl());
      gameInHistoryRef.current = true;
    },
    [
      allCountries,
      clearColorFlash,
      clearWrongFlash,
      loadQueue,
      resetBoard,
      resetGameTimer,
      resetIdleState,
      resetScoring,
      router,
      setFeedback,
      setFlashSmallCountryId,
      setHighlightCountryId,
      setTarget,
    ]
  );

  // "Go": a 10-country mix of this player's weak / middle / near-mastered
  // countries plus a never-seen one (Countries · Find it · Level 1).
  const startGoSession = useCallback(async (region = "world") => {
    const regionPool = filterCountriesByRegion(allCountries, region);
    if (regionPool.length === 0) return;

    if (pendingStatPromisesRef.current.length > 0) {
      await Promise.allSettled(pendingStatPromisesRef.current);
      pendingStatPromisesRef.current = [];
    }

    const inPlayStats = [];
    if (signedIn) {
      try {
        const data = await fetchMasteryStats({ mode: GAME_MODES.COUNTRIES });
        if (Number.isInteger(data.totalSessions)) {
          currentSessionNumberRef.current = data.totalSessions;
          setCurrentSessionNumber(data.totalSessions);
        }
        const regionIds = new Set(regionPool.map((country) => country.id));
        for (const row of data.mastery ?? []) {
          if ((row.skillDomain ?? "general") !== "general") continue;
          if (!regionIds.has(row.countryId)) continue;
          if (row.graduated) continue;
          if (!row.lastAttemptAt) continue;
          inPlayStats.push({
            countryId: row.countryId,
            masteryScore: Number(row.masteryScore) || 0,
            graduated: false,
            lastAttemptAt: row.lastAttemptAt,
            lastOutcome: row.lastOutcome,
            lastCorrectAt: row.lastCorrectAt ?? null,
            lastCorrectSession:
              row.lastCorrectSession == null ? null : Number(row.lastCorrectSession),
          });
        }
      } catch (error) {
        console.error("Go: failed to load mastery", error);
      }
    }

    const ids = buildGoQueue({
      regionCountryIds: regionPool.map((country) => country.id),
      inPlayStats,
      sessionSize: GO_SESSION_SIZE,
      currentSessionNumber: currentSessionNumberRef.current,
      now: Date.now(),
    });
    const regionById = new Map(regionPool.map((country) => [country.id, country]));
    const chosen = ids.map((id) => regionById.get(id)).filter(Boolean);
    if (chosen.length === 0) return;

    startGame({
      gameType: GAME_TYPES.LEARNING,
      mode: GAME_MODES.COUNTRIES,
      region,
      level: GAME_LEVELS.FIND_FILL,
      countries: chosen,
      learningCountryIds: chosen.map((country) => country.id),
      learningSessionSize: GO_SESSION_SIZE,
      go: true,
    });
  }, [allCountries, signedIn, startGame]);

  // World Test: pre-credit countries already mastered (graduated general cell)
  // in any region so they aren't re-quizzed.
  const buildWorldTestCountries = useCallback(
    async ({ mode, level }) => {
      const worldPool = filterCountriesByRegion(allCountries, "world");
      try {
        const data = await fetchMasteryStats({ mode });
        const masteredIds = getMasteredCountryIds(data.mastery ?? []);
        return {
          countries: worldPool.filter((country) => !masteredIds.has(country.id)),
          preCreditedCountryIds: worldPool
            .filter((country) => masteredIds.has(country.id))
            .map((country) => country.id),
          masteryLoadFailed: false,
        };
      } catch (error) {
        console.error("Failed to load mastery for World Test:", error);
        return { countries: worldPool, preCreditedCountryIds: [], masteryLoadFailed: true };
      }
    },
    [allCountries]
  );

  // ── Learn mixed-question engine: build, start, answer, advance, finish ────────

  // Fetch mastery for the whole mode, then sample a Learn session from the
  // region. Size comes from Settings (default 20) and is capped at the
  // number of countries. Per-country EMA (MASTERY_BANDS) drives question
  // tiers; weaker EMA still weights which countries are drawn.
  const buildLearnEngineData = useCallback(
    async ({ mode, level, region, learningSessionSize } = {}) => {
      const regionPool = filterCountriesByRegion(allCountries, region);
      if (regionPool.length === 0) return null;

      const masteryById = new Map();
      const recencyById = new Map();
      let masteryRows = [];
      try {
        const data = await fetchMasteryStats({ mode });
        if (Number.isInteger(data.totalSessions)) {
          currentSessionNumberRef.current = data.totalSessions;
          setCurrentSessionNumber(data.totalSessions);
        }
        masteryRows = data.mastery ?? [];
        const domainMap = buildDomainMasteryMap(masteryRows);
        for (const country of regionPool) {
          masteryById.set(country.id, getOverallMastery(domainMap, country.id));
        }
        for (const row of masteryRows) {
          const prevRecency = recencyById.get(row.countryId);
          const rowAttempt = row.lastAttemptAt ? new Date(row.lastAttemptAt).getTime() : 0;
          const prevAttempt = prevRecency?.lastAttemptAt
            ? new Date(prevRecency.lastAttemptAt).getTime()
            : 0;
          if (!prevRecency || rowAttempt >= prevAttempt) {
            recencyById.set(row.countryId, {
              lastAttemptAt: row.lastAttemptAt,
              lastOutcome: row.lastOutcome,
              lastCorrectAt: row.lastCorrectAt ?? null,
              lastCorrectSession:
                row.lastCorrectSession == null
                  ? null
                  : Number(row.lastCorrectSession),
              masteryScore: Number(row.masteryScore) || 0,
            });
          }
        }
      } catch (error) {
        console.error("Learn: failed to load mastery for weighting", error);
      }

      const sessionSize = clampLearnSessionSize(
        learningSessionSize ?? getLearnSessionSize()
      );
      const now = Date.now();
      const sessionNumber = currentSessionNumberRef.current;
      const queueIds = buildFullRegionLearningQueue(
        regionPool.map((country) => country.id),
        masteryById,
        recencyById,
        sessionSize,
        sessionNumber,
        now
      );
      const regionById = new Map(regionPool.map((country) => [country.id, country]));
      const countries = queueIds.map((id) => regionById.get(id)).filter(Boolean);
      if (countries.length === 0) return null;

      const sampled = countries.map((country) => ({
        countryId: country.id,
        mastery: masteryById.get(country.id) ?? 0,
        lastAttemptAt: recencyById.get(country.id)?.lastAttemptAt ?? null,
      }));

      const statsById = new Map(
        sampled.map((entry) => [
          entry.countryId,
          {
            countryId: entry.countryId,
            masteryScore: entry.mastery,
            lastAttemptAt: entry.lastAttemptAt,
          },
        ])
      );

      const { questions, sessionMeta } = buildLearnSession({
        countries: sampled,
        category: mode,
        allCountries,
        masteryStats: masteryRows.length > 0 ? masteryRows : statsById,
        sessionSize,
        currentSessionNumber: sessionNumber,
        now,
      });
      if (!Array.isArray(questions) || questions.length === 0) return null;

      return {
        countries,
        queueIds,
        questions,
        sessionMeta,
        sampled,
        masteryStats: statsById,
        sessionSize,
        masteryBefore: new Map(sampled.map((entry) => [entry.countryId, entry.mastery])),
      };
    },
    [allCountries]
  );

  const finishLearnGame = useCallback(() => {
    markSessionComplete();
    learnSaveClosedRef.current = true;
    const activeSession = sessionRef.current;
    const userId = userIdRef.current;
    if (
      userId &&
      activeSession?.gameType === GAME_TYPES.LEARNING &&
      activeSession?.mode &&
      activeSession?.region
    ) {
      clearSavedLearnSession({
        userId,
        mode: activeSession.mode,
        region: activeSession.region,
      });
    }
    stopGameTimer();
    setGameActive(false);
    setGameComplete(true);
    finishGameBoard();
    if (learnAdvanceTimerRef.current) {
      clearTimeout(learnAdvanceTimerRef.current);
      learnAdvanceTimerRef.current = null;
    }

    const build = () => {
      if (activeSession?.gameType !== GAME_TYPES.TEST) {
        setLearnSummary(
          buildLearnSessionSummary({
            answers: learnAnswersRef.current,
            masteryBefore: learnMasteryBeforeRef.current,
            masteryAfter: learnMasteryAfterRef.current,
            resolveCountry: resolveLearnCountry,
            category: sessionRef.current?.mode ?? learnCategoryRef.current,
            seenByCountry: learnSeenFactsRef.current,
          })
        );
      } else {
        setLearnSummary(null);
      }
      buildMilestoneStats();
    };

    const pending = [...pendingStatPromisesRef.current];
    if (pending.length === 0) {
      build();
      return;
    }
    Promise.allSettled(pending).then(() => {
      pendingStatPromisesRef.current = [];
      build();
    });
  }, [buildMilestoneStats, finishGameBoard, markSessionComplete, resolveLearnCountry, sessionRef, stopGameTimer, userIdRef]);

  // Advances to the next question after a brief pause so the answer feedback is
  // seen. (Between-question facts intentionally removed — facts stay in the Learn
  // More panel and the end-of-session recap.) Wrong answers use Continue instead
  // of this timer (see handleLearnAnswer / handleLearnContinue).
  const clearLearnContinueState = useCallback(() => {
    learnAwaitingContinueRef.current = false;
    setLearnAwaitingContinue(false);
    setLearnContinueMessage(null);
    setLearnNeighborMapVisible(false);
    setLearnNeighborPaint({ foundIds: [], missedIds: [], wrongIds: [] });
    setLearnAreaCompareReveal(null);
    setLearnLandlockedReveal(null);
    setLearnHighlightWrongReveal(null);
    setLearnHighlightCorrectId(null);
    setLearnDistanceReveal(null);
    setLearnAwaitingRetry(false);
    setLearnRetryMessage(null);
    learnMapMissedRef.current = false;
    setLearnFeedbackLabelsById({});
    // Do NOT clear highlightCountryId here — the per-question highlight sync
    // owns it. Clearing here raced with that sync and left language / "which
    // country is highlighted" prompts with no yellow fill.
    setFlashSmallCountryId(null);
    setShowColorCountryIds([]);
    setFilledCountryIds([]);
    setSecondTryCountryIds([]);
    setWrongCountryIds([]);
    clearRoundWrongCountries();
  }, [
    clearRoundWrongCountries,
    setFilledCountryIds,
    setFlashSmallCountryId,
    setSecondTryCountryIds,
    setShowColorCountryIds,
    setWrongCountryIds,
  ]);

  /** Paint the subject + all land neighbors on the map (post-answer teach step). */
  const showLearnNeighborMapReveal = useCallback(
    (
      neighborReveal,
      {
        selectedValue = null,
        wrongValues = [],
        feedbackType = "wrong",
        message = "",
        secondTry = false,
      } = {}
    ) => {
      const { mainId, neighborIds } = neighborReveal;
      const neighborIdSet = new Set(neighborIds);
      const resolveId = (value) => {
        if (typeof value === "string" && neighborIdSet.has(value)) return value;
        const inRegion = resolveGuessedCountryInRegion(value, {
          allCountriesById,
          activeCountries,
          excludeIds: [mainId],
        })?.id;
        if (inRegion) return inRegion;
        // Real land neighbors still count when they sit outside the region
        // filter (Turkey for Bulgaria in Europe).
        const worldwide = resolveGuessedCountry(value, { allCountriesById });
        if (
          worldwide &&
          neighborIdSet.has(worldwide.id) &&
          worldwide.id !== mainId
        ) {
          return worldwide.id;
        }
        return null;
      };

      const paint = classifyNeighborTeachPaint({
        neighborIds,
        mainId,
        selectedValue,
        wrongValues,
        feedbackType,
        resolveId,
      });

      const labels = {};
      const mainCountry = allCountriesById.get(mainId);
      if (
        mainCountry?.name &&
        activeCountries.some((country) => country.id === mainId)
      ) {
        labels[mainId] = {
          kind: "text",
          text: mainCountry.name,
          countryId: mainId,
          emphasized: true,
          alwaysShow: true,
        };
      }
      for (const id of [
        ...neighborIds,
        ...paint.wrongIds,
      ]) {
        if (labels[id]) continue;
        const country = allCountriesById.get(id);
        if (!country?.name) continue;
        labels[id] = {
          kind: "text",
          text: country.name,
          countryId: id,
          alwaysShow: true,
        };
      }

      setHighlightCountryId(mainId);
      setLearnNeighborPaint(paint);
      setFilledCountryIds([]);
      setShowColorCountryIds([]);
      setLearnFeedbackLabelsById(labels);
      setLearnNeighborMapVisible(true);
      setLearnAreaCompareReveal(null);
      setLearnLandlockedReveal(null);
      setLearnHighlightWrongReveal(null);
      setFeedback(
        outcomeFeedback({
          correct: feedbackType === "correct",
          secondTry: feedbackType === "correct" && secondTry,
          detail: message || null,
        })
      );
    },
    [
      activeCountries,
      allCountriesById,
      setFeedback,
      setFilledCountryIds,
      setHighlightCountryId,
      setShowColorCountryIds,
    ]
  );

  const advanceLearnAfterAnswer = useCallback(
    (delayMs = 650) => {
      const idx = learnIndexRef.current;
      const questions = learnQuestionsRef.current ?? [];
      const isLast = idx >= questions.length - 1;

      learnAdvanceTimerRef.current = setTimeout(() => {
        learnLockRef.current = false;
        clearLearnContinueState();
        if (isLast) {
          finishLearnGame();
          return;
        }
        const nextIndex = idx + 1;
        learnIndexRef.current = nextIndex;
        setLearnIndex(nextIndex);
        persistLearnProgress({ resumeIndex: nextIndex });
      }, delayMs);
    },
    [clearLearnContinueState, finishLearnGame, persistLearnProgress]
  );

  const handleLearnContinue = useCallback(() => {
    if (!learnAwaitingContinueRef.current) return;
    if (learnAdvanceTimerRef.current) {
      clearTimeout(learnAdvanceTimerRef.current);
      learnAdvanceTimerRef.current = null;
    }

    // Keep the lock until the next question's board-setup effect unlocks it,
    // so a Continue click can't also land as a map guess on the question we
    // just left (and re-paint the miss line).
    const idx = learnIndexRef.current;
    const questions = learnQuestionsRef.current ?? [];
    const isLast = idx >= questions.length - 1;
    clearLearnContinueState();
    if (isLast) {
      finishLearnGame();
      return;
    }
    const nextIndex = idx + 1;
    learnIndexRef.current = nextIndex;
    setLearnIndex(nextIndex);
    persistLearnProgress({ resumeIndex: nextIndex });
  }, [clearLearnContinueState, finishLearnGame, persistLearnProgress]);

  const handleLearnTryAgain = useCallback(() => {
    setLearnAwaitingRetry(false);
    setLearnRetryMessage(null);
    clearWrongFlash();
    setFeedback({ text: "", type: "" });
    learnLockRef.current = false;
  }, [clearWrongFlash, setFeedback]);

  useEffect(() => {
    if (!learnAwaitingContinue && !learnAwaitingRetry) return undefined;

    const onKeyDown = (event) => {
      if (event.key !== "Enter") return;
      const tag = event.target?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA") return;
      event.preventDefault();
      if (learnAwaitingRetry) {
        handleLearnTryAgain();
        return;
      }
      handleLearnContinue();
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [
    learnAwaitingContinue,
    learnAwaitingRetry,
    handleLearnContinue,
    handleLearnTryAgain,
  ]);

  // Immediate map/text feedback for "which country is highlighted" questions:
  // wrong guess → paint that country red and name the correct one.
  const handleLearnSelectFeedback = useCallback(
    (event) => {
      const question = currentLearnQuestionRef.current;
      if (!question || question.mapConfig?.display !== "highlight") return;

      // Highlight free-recall paints the typed answer green/red in the form —
      // skip the floating toast so the card stays compact.
      const inlineTextFeedback = question.answerType === "text_entry";
      // Capital / language / religion prompts highlight a named country as
      // backdrop. Only identity questions should treat the answer as a country.
      const answersHighlightedCountry =
        question.type === "free_name_entry" ||
        question.type === "binary_map_choice";

      if (event.correct) {
        if (!inlineTextFeedback) {
          setFeedback(outcomeFeedback({ correct: true }));
        }
        return;
      }

      if (!answersHighlightedCountry) {
        if (!inlineTextFeedback) {
          setFeedback(outcomeFeedback({ correct: false }));
        }
        return;
      }

      const selected = event.selectedValue;
      let wrongId = null;
      if (typeof selected === "string" && selected) {
        if (allCountriesById.has(selected)) {
          wrongId = selected;
        } else {
          const normalized = normalizeName(selected);
          wrongId =
            allCountries.find((country) => normalizeName(country.name) === normalized)
              ?.id ?? null;
        }
      }

      if (wrongId && wrongId !== question.countryId) {
        clearWrongFlash();
        addRoundWrongCountry(wrongId);
      }

      if (!inlineTextFeedback) {
        setFeedback(outcomeFeedback({ correct: false }));
      }

      // Title both countries on the map so the miss is easy to compare.
      setLearnHighlightWrongReveal({
        correctId: question.countryId,
        guessedId:
          wrongId && wrongId !== question.countryId ? wrongId : null,
      });
      setLearnFeedbackLabelsById({});
    },
    [
      addRoundWrongCountry,
      allCountries,
      allCountriesById,
      clearWrongFlash,
      setFeedback,
    ]
  );

  // Unified answer handler for every Learn question type. Records the primary
  // country, plus every country in a ranking set (weighted per placement).
  // Outcomes come from outcomeFromEvent: first_try_correct, second_try_correct
  // (correct after a miss), needed_reveal, or incorrect (complete miss, no reveal).
  const handleLearnAnswer = useCallback(
    (event) => {
      if (learnLockRef.current) return;
      const activeSession = sessionRef.current;
      if (!activeSession) return;
      learnLockRef.current = true;

      beginRoundScoring();
      if (event.correct) {
        markRoundCorrect();
        playCorrectSound();
      } else {
        markRoundIncorrect(
          allCountriesById.get(event.countryId) ?? { id: event.countryId }
        );
        if (!event.givenUp) {
          playIncorrectSound();
        }
      }

      const payloads = buildLearnStatPayloads(event, {
        mode: activeSession.mode,
        level: activeSession.level,
        currentSessionNumber: currentSessionNumberRef.current,
      });
      const meta = payloads[0]?.meta ?? {
        outcome: null,
        multiplierKey: null,
        multiplier: 1,
      };
      logLearnEmaUpdate(event, meta);
      learnAnswersRef.current.push({
        countryId: event.countryId,
        questionType: event.questionType,
        relatedCountryIds: (event.countryUpdates ?? [])
          .map((update) => update.countryId)
          .filter((id) => id && id !== event.countryId),
      });

      const question = currentLearnQuestionRef.current;
      learnEscalationRef.current = applyLearnEscalation(learnEscalationRef.current, {
        tier: question?.tier ?? event.tier,
        outcome: outcomeFromEvent(event),
      });

      const questions = Array.isArray(learnQuestionsRef.current)
        ? [...learnQuestionsRef.current]
        : [];
      const nextIndex = learnIndexRef.current + 1;
      if (nextIndex < questions.length) {
        const rewritten = rewriteLearnQuestionForCap(
          questions[nextIndex],
          learnEscalationRef.current.easeCap
        );
        if (rewritten && rewritten !== questions[nextIndex]) {
          questions[nextIndex] = rewritten;
          learnQuestionsRef.current = questions;
          setLearnQuestions(questions);
        }
      }

      persistLearnProgress({
        resumeIndex: nextIndex,
        questionsOverride: questions.length > 0 ? questions : undefined,
      });

      if (signedInRef.current) {
        const applyRecordedStat = (res) => {
          const stat = res?.stat;
          if (!stat?.countryId) return;
          learnMasteryAfterRef.current.set(stat.countryId, stat.masteryScore ?? 0);
          if (!learnMasteryBeforeRef.current.has(stat.countryId)) {
            learnMasteryBeforeRef.current.set(
              stat.countryId,
              stat.previousMasteryScore ?? 0
            );
          }
          const prior = sessionStatRecordsRef.current.get(stat.countryId);
          sessionStatRecordsRef.current.set(stat.countryId, {
            beforeMastery: prior?.beforeMastery ?? stat.previousMasteryScore ?? 0,
            beforeGraduated: prior?.beforeGraduated ?? stat.previousGraduated ?? false,
            afterMastery: stat.masteryScore ?? 0,
            afterGraduated: stat.graduated ?? false,
          });
        };

        for (const { payload } of payloads) {
          const nextPayload =
            activeSession.gameType === GAME_TYPES.TEST
              ? {
                  ...payload,
                  gameType: GAME_TYPE_FOR_STATS.TEST,
                  learnModeMultiplier: 1,
                }
              : payload;
          const promise = recordCountryStat(nextPayload)
            .then(applyRecordedStat)
            .catch((error) => {
              console.error("Failed to record learn stat:", error);
            });
          pendingStatPromisesRef.current.push(promise);
        }
      } else {
        for (const { payload } of payloads) {
          appendGuestRound(
            activeSession.gameType === GAME_TYPES.TEST
              ? {
                  ...payload,
                  gameType: GAME_TYPE_FOR_STATS.TEST,
                  learnModeMultiplier: 1,
                }
              : payload
          );
        }
      }

      const secondTry = Boolean(event.priorMiss);
      if (event.correct) {
        // Neighbor questions: always show every land border on the map.
        if (isNeighborLearnQuestion(question)) {
          const reveal = buildLearnWrongReveal(question, allCountriesById, {
            selectedValue: event.selectedValue,
          });
          learnAwaitingContinueRef.current = true;
          setLearnAwaitingContinue(true);
          setLearnContinueMessage(null);
          if (reveal.neighborReveal) {
            showLearnNeighborMapReveal(reveal.neighborReveal, {
              selectedValue: event.selectedValue,
              wrongValues: event.wrongValues,
              feedbackType: "correct",
              message: reveal.message,
              secondTry,
            });
          } else {
            setFeedback(outcomeFeedback({ correct: true, secondTry }));
          }
          return;
        }
        // Highlight free-recall without a teaching note: green flash, then
        // auto-advance (no arrow). Notes still pause with Continue so they
        // can be read.
        if (
          question?.mapConfig?.display === "highlight" &&
          question?.answerType === "text_entry" &&
          !question?.continueNote
        ) {
          setFeedback({ text: "", type: "" });
          advanceLearnAfterAnswer(CORRECT_ROUND_DELAY_MS);
          return;
        }
        // Teaching notes pause for Continue on correct answers too.
        if (question?.continueNote) {
          learnAwaitingContinueRef.current = true;
          setLearnAwaitingContinue(true);
          setLearnContinueMessage(null);
          setFeedback(
            question?.mapConfig?.display === "highlight" &&
              question?.answerType === "text_entry"
              ? { text: "", type: "" }
              : outcomeFeedback({ correct: true, secondTry })
          );
          return;
        }
        // Borderless hit: keep the green outline on screen so the learner
        // sees where the country actually is, not just a flash of Correct.
        if (isBorderlessMapQuestion(question)) {
          learnAwaitingContinueRef.current = true;
          setLearnAwaitingContinue(true);
          if (question.answerType === "map_click") {
            const copy = formatMapClickDistanceFeedback({
              correct: true,
              inside: Boolean(event.inside),
              distanceKm: event.distanceKm,
            });
            setLearnContinueMessage(copy.continueMessage);
            setFeedback({ text: copy.text, type: copy.type, detail: copy.detail });
          } else {
            setLearnContinueMessage(null);
            setFeedback(outcomeFeedback({ correct: true, secondTry }));
          }
          return;
        }
        // Capital map choice: pause so the learner can read which country
        // owns the named capital before the next question. Paint that country
        // green; the other highlighted choices stay yellow.
        if (question?.type === "capital_map_choice") {
          const correctId =
            typeof question.correctAnswer === "string" && question.correctAnswer
              ? question.correctAnswer
              : question.countryId;
          setLearnHighlightCorrectId(correctId ?? null);
          learnAwaitingContinueRef.current = true;
          setLearnAwaitingContinue(true);
          setLearnContinueMessage(
            formatCapitalMapChoiceMessage(
              question,
              allCountriesById,
              event.selectedValue
            )
          );
          setFeedback(outcomeFeedback({ correct: true, secondTry }));
          return;
        }
        // Correct path keeps a brief pause so option/map feedback is seen.
        setFeedback(outcomeFeedback({ correct: true, secondTry }));
        advanceLearnAfterAnswer(650);
        return;
      }

      // Give up on map/shape questions: no guess to measure, so teach the
      // country in place and pause for Continue (same as a scored miss).
      if (
        event.givenUp &&
        (question?.answerType === "map_click" || question?.answerType === "shape_drop")
      ) {
        const targetId = question.correctAnswer ?? question.countryId;
        const target = allCountriesById.get(targetId);
        const name = target?.name ?? "this country";
        const capital = target?.capital?.trim();
        learnAwaitingContinueRef.current = true;
        setLearnAwaitingContinue(true);
        setLearnContinueMessage(
          (question.type === "capital_map_click" ||
            question.type === "capital_map_choice") &&
            capital
            ? `${capital} is the capital of ${name}.`
            : `That's ${name}.`
        );
        if (targetId) {
          addRoundWrongCountry(targetId);
          setHighlightCountryId(targetId);
          setLearnFeedbackLabelsById(
            target?.name
              ? {
                  [targetId]: {
                    kind: "text",
                    text: target.name,
                    countryId: targetId,
                    emphasized: true,
                    alwaysShow: true,
                  },
                }
              : {}
          );
        }
        setShowColorCountryIds([]);
        setLearnNeighborMapVisible(false);
        setLearnAreaCompareReveal(null);
        setLearnLandlockedReveal(null);
        setLearnHighlightWrongReveal(null);
        setLearnDistanceReveal(null);
        setFeedback(outcomeFeedback({ correct: false }));
        return;
      }

      // Borderless map / shape-drop: distance overlay is already painted;
      // pause so the learner can read how far off they were.
      if (isBorderlessMapQuestion(question)) {
        const clicked =
          typeof event.selectedValue === "string"
            ? allCountriesById.get(event.selectedValue)
            : null;
        const clickedName =
          clicked?.name && clicked.id !== question.countryId ? clicked.name : null;
        if (question.answerType === "map_click") {
          const copy = formatMapClickDistanceFeedback({
            correct: false,
            distanceKm: event.distanceKm,
            clickedName,
          });
          learnAwaitingContinueRef.current = true;
          setLearnAwaitingContinue(true);
          setLearnContinueMessage(copy.continueMessage);
          setFeedback({ text: copy.text, type: copy.type, detail: copy.detail });
          return;
        }
        const kmLabel =
          event.distanceKm != null && Number.isFinite(event.distanceKm)
            ? formatDistanceKm(event.distanceKm)
            : null;
        const message = kmLabel
          ? clickedName
            ? `${kmLabel} away. That is ${clickedName}.`
            : `${kmLabel} away.`
          : "Not quite.";
        learnAwaitingContinueRef.current = true;
        setLearnAwaitingContinue(true);
        setLearnContinueMessage(message);
        setFeedback({
          text: "Not quite.",
          type: "wrong",
          detail: kmLabel ? `${kmLabel} away` : null,
        });
        return;
      }

      // Wrong answers pause for an explicit Continue — teach copy names the
      // selection (and paint bordering countries on the map when relevant).
      const reveal = buildLearnWrongReveal(question, allCountriesById, {
        selectedValue: event.selectedValue,
      });
      learnAwaitingContinueRef.current = true;
      setLearnAwaitingContinue(true);
      setLearnContinueMessage(reveal.message);

      if (reveal.neighborReveal) {
        showLearnNeighborMapReveal(reveal.neighborReveal, {
          selectedValue: event.selectedValue,
          wrongValues: event.wrongValues,
          feedbackType: "wrong",
          message: reveal.message,
        });
      } else if (reveal.areaCompareReveal) {
        const { largerId, smallerId } = reveal.areaCompareReveal;
        const formatAreaLabel = (country) => {
          if (!country?.name) return null;
          if (typeof country.area !== "number") return country.name;
          return `${country.name} · ${country.area.toLocaleString()} km²`;
        };
        const labels = {};
        const larger = allCountriesById.get(largerId);
        const smaller = allCountriesById.get(smallerId);
        const largerLabel = formatAreaLabel(larger);
        const smallerLabel = formatAreaLabel(smaller);
        // Prefer active-region geometry; fall back to full roster so a peer that
        // somehow sits outside the filtered pool still gets a map title.
        const labelCountry = (id) =>
          activeCountries.find((country) => country.id === id) ??
          allCountriesById.get(id) ??
          null;
        if (largerLabel && labelCountry(largerId)) {
          labels[largerId] = {
            kind: "text",
            text: largerLabel,
            countryId: largerId,
            emphasized: true,
            alwaysShow: true,
          };
        }
        if (smallerLabel && labelCountry(smallerId)) {
          labels[smallerId] = {
            kind: "text",
            text: smallerLabel,
            countryId: smallerId,
            emphasized: true,
            alwaysShow: true,
          };
        }
        clearWrongFlash();
        addRoundWrongCountry(smallerId);
        setHighlightCountryId(largerId);
        setShowColorCountryIds([]);
        setLearnFeedbackLabelsById(labels);
        setLearnNeighborMapVisible(false);
        setLearnAreaCompareReveal({ largerId, smallerId });
        setLearnLandlockedReveal(null);
        setLearnHighlightWrongReveal(null);
        setFeedback(outcomeFeedback({ correct: false }));
      } else if (reveal.landlockedReveal) {
        const { countryId, isLandlocked } = reveal.landlockedReveal;
        const country = allCountriesById.get(countryId);
        const labels = {};
        if (
          country?.name &&
          activeCountries.some((entry) => entry.id === countryId)
        ) {
          labels[countryId] = {
            kind: "text",
            text: country.name,
            countryId,
            emphasized: true,
            alwaysShow: true,
          };
        }
        setHighlightCountryId(countryId);
        setShowColorCountryIds([]);
        setLearnFeedbackLabelsById(labels);
        setLearnNeighborMapVisible(false);
        setLearnAreaCompareReveal(null);
        setLearnLandlockedReveal({ countryId, isLandlocked });
        setLearnHighlightWrongReveal(null);
        // Amber landlocked banner already states the answer — skip redundant Incorrect toast.
        setFeedback({ text: "", type: "" });
      } else if (
        question?.mapConfig?.display === "highlight" &&
        question?.answerType === "text_entry"
      ) {
        // Keep the question card: typed answer turns red in-form and Submit
        // becomes the continue arrow. Keep the correct country yellow; paint
        // the guess red when the answer is a country identity.
        const guessed =
          question.type === "free_name_entry"
            ? resolveGuessedCountryInRegion(event.selectedValue, {
                allCountriesById,
                activeCountries,
                excludeIds: question.countryId ? [question.countryId] : [],
              })
            : null;
        if (guessed) {
          clearWrongFlash();
          addRoundWrongCountry(guessed.id);
        }
        setHighlightCountryId(question.countryId);
        setLearnHighlightWrongReveal({
          correctId: question.countryId,
          guessedId: guessed?.id ?? null,
        });
        setLearnFeedbackLabelsById({});
        setLearnNeighborMapVisible(false);
        setLearnAreaCompareReveal(null);
        setLearnLandlockedReveal(null);
        setFeedback({ text: "", type: "" });
      } else if (
        question?.mapConfig?.display === "highlight" &&
        (!question?.mapConfig?.keepOverlay ||
          question?.type === "capital_map_choice")
      ) {
        // Keep the correct country yellow and paint the guess red.
        // capital_map_choice also keeps the question card (keepOverlay) so
        // the capital pairing can sit above Continue.
        const guessed = resolveGuessedCountryInRegion(event.selectedValue, {
          allCountriesById,
          activeCountries,
          excludeIds: question.countryId ? [question.countryId] : [],
        });
        if (guessed) {
          clearWrongFlash();
          addRoundWrongCountry(guessed.id);
        }
        setHighlightCountryId(question.countryId);
        setLearnHighlightWrongReveal({
          correctId: question.countryId,
          guessedId: guessed?.id ?? null,
        });
        setLearnFeedbackLabelsById({});
        setLearnNeighborMapVisible(false);
        setLearnAreaCompareReveal(null);
        setLearnLandlockedReveal(null);
        setFeedback(outcomeFeedback({ correct: false }));
      } else {
        // Card keep the teach copy in continueMessage; toast is just the title.
        setLearnNeighborMapVisible(false);
        setLearnAreaCompareReveal(null);
        setLearnLandlockedReveal(null);
        setLearnHighlightWrongReveal(null);
        setFeedback(outcomeFeedback({ correct: false }));
      }
    },
    [
      activeCountries,
      addRoundWrongCountry,
      advanceLearnAfterAnswer,
      allCountries,
      allCountriesById,
      beginRoundScoring,
      clearWrongFlash,
      markRoundCorrect,
      markRoundIncorrect,
      persistLearnProgress,
      rewriteLearnQuestionForCap,
      sessionRef,
      setFeedback,
      setHighlightCountryId,
      setShowColorCountryIds,
      showLearnNeighborMapReveal,
      signedInRef,
    ]
  );

  const dropRectForGeoGuess = useCallback((target, lngLat, existing) => {
    if (existing && existing.width > 0 && existing.height > 0) return existing;
    const api = mapProjectRef.current;
    if (!api || typeof api === "function" || !target || !lngLat) return null;
    const size = api.projectBoundsClient?.(target) ?? null;
    const point = api.projectClient?.(lngLat.lng, lngLat.lat);
    if (!size || !point || !Number.isFinite(point.x) || !Number.isFinite(point.y)) {
      return null;
    }
    return {
      left: point.x - size.width / 2,
      top: point.y - size.height / 2,
      width: size.width,
      height: size.height,
    };
  }, []);

  const applyLearnGeoGuess = useCallback(
    (lngLat, feature, { hitKm, responseTimeMs, revealUsed, dropRect, centroid } = {}) => {
      const question = currentLearnQuestionRef.current;
      const emit = learnMapEmitRef.current;
      if (!question || typeof emit !== "function" || !lngLat) return;

      const targetId = question.correctAnswer ?? question.countryId;
      const target = allCountriesById.get(targetId);
      const geometry = target?.feature?.geometry ?? null;
      const guess = centroid
        ? evaluateShapeDrop({
            lng: lngLat.lng,
            lat: lngLat.lat,
            centroid,
            hitKm: hitKm ?? SHAPE_DROP_HIT_KM,
          })
        : evaluateGeoGuess({
            lng: lngLat.lng,
            lat: lngLat.lat,
            geometry,
            hitKm,
          });
      const clicked = feature ? countryFromFeature(feature, activeCountries) : null;
      const guessRect = guess.correct
        ? null
        : dropRectForGeoGuess(target, lngLat, dropRect);

      const labels = {};
      if (target?.name) {
        labels[targetId] = {
          kind: "text",
          text: target.name,
          countryId: targetId,
          emphasized: true,
          alwaysShow: true,
        };
      }
      setLearnFeedbackLabelsById(labels);
      setLearnDistanceReveal({
        questionId: question.id,
        targetId,
        clickedId: null,
        from: { lng: lngLat.lng, lat: lngLat.lat },
        to: guess.closestPoint
          ? { lng: guess.closestPoint[0], lat: guess.closestPoint[1] }
          : null,
        distanceKm: guess.distanceKm,
        correct: guess.correct,
        label: guess.correct ? null : `${formatDistanceKm(guess.distanceKm)} away`,
        dropRect: guessRect,
      });

      emit({
        correct: guess.correct,
        responseTimeMs: responseTimeMs ?? Date.now() - learnQuestionStartRef.current,
        revealUsed: Boolean(revealUsed),
        timedOut: false,
        selectedValue: clicked?.id ?? null,
        distanceKm: guess.distanceKm,
        inside: guess.inside,
      });
    },
    [activeCountries, allCountriesById, dropRectForGeoGuess]
  );

  const handleLearnMapClick = useCallback(
    (feature, context = {}) => {
      if (gamePausedRef.current) {
        if (tutorialStepId === "map") return;
        setShowResumeConfirm(true);
        return;
      }
      if (!gameActiveRef.current || learnLockRef.current) return;
      if (learnAwaitingContinueRef.current) return;

      const question = currentLearnQuestionRef.current;
      const emit = learnMapEmitRef.current;
      if (!question || question.answerType !== "map_click" || typeof emit !== "function") {
        return;
      }

      const territoryNote = matchDiscoverTerritoryNote({
        countryId: feature?.properties?.id ?? feature?.id ?? null,
        lngLat: context.lngLat,
        regionId: session?.region,
      });
      if (territoryNote) return;

      const borderless = isBorderlessMapQuestion(question);
      if (context.inactive && !borderless) {
        showWrongContinentFeedback(feature, context);
        return;
      }

      clearContinentFeedbackTimer();

      if (borderless) {
        const lngLat = context.lngLat;
        if (!lngLat || !Number.isFinite(lngLat.lng) || !Number.isFinite(lngLat.lat)) {
          return;
        }
        applyLearnGeoGuess(lngLat, feature, { hitKm: MAP_CLICK_HIT_KM });
        return;
      }

      const clicked = countryFromFeature(feature, activeCountries);
      if (!clicked) return;

      if (isMapChoiceQuestion(question)) {
        const choiceIds = question.mapConfig?.highlightIds ?? [];
        if (!choiceIds.includes(clicked.id)) {
          setFeedback({
            text: "Pick one of the highlighted countries.",
            type: "wrong",
          });
          return;
        }
        const correct = clicked.id === question.correctAnswer;
        if (correct) {
          addFilledCountry(clicked.id);
          setFeedback(outcomeFeedback({ correct: true }));
        } else {
          playIncorrectSound();
        }
        emit({
          correct,
          responseTimeMs: Date.now() - learnQuestionStartRef.current,
          revealUsed: false,
          timedOut: false,
          selectedValue: clicked.id,
        });
        return;
      }

      const correctIds = Array.isArray(question.correctAnswer)
        ? question.correctAnswer
        : [question.correctAnswer];
      const correct = correctIds.includes(clicked.id);

      if (correct) {
        if (learnMapMissedRef.current) {
          addSecondTryCountry(clicked.id);
        } else {
          addFilledCountry(clicked.id);
        }
        setFeedback(
          outcomeFeedback({
            correct: true,
            secondTry: learnMapMissedRef.current,
          })
        );
        emit({
          correct: true,
          responseTimeMs: Date.now() - learnQuestionStartRef.current,
          revealUsed: false,
          priorMiss: learnMapMissedRef.current,
          timedOut: false,
          selectedValue: clicked.id,
        });
        return;
      }

      // Soft miss: name the clicked country in the toast and let them click
      // again immediately (no Try-again button / lock).
      learnMapMissedRef.current = true;
      addRoundWrongCountry(clicked.id);
      playIncorrectSound();
      setLearnAwaitingRetry(false);
      setLearnRetryMessage(null);
      setFeedback({
        text: "Try again.",
        type: "wrong",
        detail: `That is ${clicked.name}.`,
      });
    },
    [
      activeCountries,
      addFilledCountry,
      addSecondTryCountry,
      addRoundWrongCountry,
      clearContinentFeedbackTimer,
      gameActiveRef,
      gamePausedRef,
      session?.region,
      setFeedback,
      showWrongContinentFeedback,
      tutorialStepId,
      applyLearnGeoGuess,
    ]
  );

  const handleLearnShapeDrop = useCallback(
    ({ clientX, clientY, responseTimeMs, revealUsed, dropRect } = {}) => {
      if (gamePausedRef.current) {
        if (tutorialStepId === "map") return;
        setShowResumeConfirm(true);
        return;
      }
      if (learnLockRef.current) return;
      if (learnAwaitingContinueRef.current) return;

      const question = currentLearnQuestionRef.current;
      const emit = learnMapEmitRef.current;
      if (!question || question.answerType !== "shape_drop" || typeof emit !== "function") {
        return;
      }

      const dropX =
        dropRect && Number.isFinite(dropRect.left) && Number.isFinite(dropRect.width)
          ? dropRect.left + dropRect.width / 2
          : clientX;
      const dropY =
        dropRect && Number.isFinite(dropRect.top) && Number.isFinite(dropRect.height)
          ? dropRect.top + dropRect.height / 2
          : clientY;

      const api = mapProjectRef.current;
      const targetId = question.correctAnswer ?? question.countryId;
      const target = allCountriesById.get(targetId);
      const droppedCentroid = clientPointForDroppedCentroid(target, dropRect, api);
      const lngLat = api?.unprojectClient?.(
        droppedCentroid?.x ?? dropX,
        droppedCentroid?.y ?? dropY
      );
      if (!lngLat || !Number.isFinite(lngLat.lng) || !Number.isFinite(lngLat.lat)) {
        return;
      }

      applyLearnGeoGuess(lngLat, null, {
        hitKm: SHAPE_DROP_HIT_KM,
        responseTimeMs,
        revealUsed,
        dropRect: dropRect ?? null,
        centroid: target?.centroid ?? null,
      });
    },
    [allCountriesById, applyLearnGeoGuess, gamePausedRef, tutorialStepId]
  );

  // Subscription seam: the server counts a fresh Learn session against the
  // free daily quota (or lets premium through) before any session is built.
  // Resumed sessions were already counted when they first started.
  const claimFreshLearnSession = useCallback(async () => {
    const claim = await claimLearnSessionStart();
    if (claim.unauthorized) {
      return { ok: false, reason: "auth", message: "Please sign in to use Learn." };
    }
    if (!claim.allowed) {
      setUpgradeModal({ open: true, cap: claim.cap ?? null });
      return { ok: false, reason: "quota", quota: claim };
    }
    return { ok: true, quota: claim };
  }, []);

  const startLearnEngineGame = useCallback(
    ({
      gameType = GAME_TYPES.LEARNING,
      mode,
      region,
      level,
      learningSessionSize,
      learn,
      resume = null,
      preCreditedCountryIds = [],
    }) => {
      clearPendingGuestGame();
      setMasteryLoadWarning(false);

      if (nextRoundTimeoutRef.current) clearTimeout(nextRoundTimeoutRef.current);
      if (learnAdvanceTimerRef.current) {
        clearTimeout(learnAdvanceTimerRef.current);
        learnAdvanceTimerRef.current = null;
      }
      clearColorFlash();
      clearWrongFlash();
      clearLearnContinueState();
      resetIdleState();

      sessionStatRecordsRef.current = new Map();
      pendingStatPromisesRef.current = [];
      preCreditedIdsRef.current = preCreditedCountryIds ?? [];
      setMilestoneStats(undefined);

      const resumeIndex = resume
        ? Math.max(0, Math.min(Number(resume.index) || 0, (learn.questions ?? []).length))
        : 0;
      const questionIndex = Math.min(
        resumeIndex,
        Math.max((learn.questions ?? []).length - 1, 0)
      );
      const masteryAfterEntries = resume?.masteryAfter ?? [];
      const masteryStats = new Map(learn.masteryStats ?? []);
      for (const [countryId, score] of masteryAfterEntries) {
        masteryStats.set(countryId, { countryId, masteryScore: score });
      }

      learnSaveClosedRef.current = false;
      learnLockRef.current = false;
      learnAnswersRef.current = resume?.answers ?? [];
      learnMasteryBeforeRef.current = new Map(learn.masteryBefore);
      learnMasteryAfterRef.current = new Map(masteryAfterEntries);
      learnSeenFactsRef.current = resume?.seenFacts ?? {};
      learnMapEmitRef.current = null;
      learnSampledRef.current = learn.sampled ?? [];
      learnMasteryStatsRef.current = masteryStats;
      learnCategoryRef.current = mode;
      learnRegionRef.current = region;
      learnEscalationRef.current = resume
        ? normalizeLearnEscalation(resume.escalation)
        : createLearnEscalation();

      const questions = [...(learn.questions ?? [])];
      if (resume && questions[questionIndex]) {
        questions[questionIndex] = rewriteLearnQuestionForCap(
          questions[questionIndex],
          learnEscalationRef.current.easeCap
        );
      }
      learnIndexRef.current = questionIndex;
      learnQuestionsRef.current = questions;
      learnQuestionStartRef.current = Date.now();
      setLearnSummary(null);
      setLearnIndex(questionIndex);
      setLearnQuestions(questions);

      resetQueue();
      if (resume) {
        restoreScoring({
          rightCount: resume.rightCount,
          wrongCount: resume.wrongCount,
        });
        restoreGameTimer(resume.elapsedMs);
      } else {
        resetScoring();
        startGameTimer();
      }
      beginRoundScoring();
      startGameBoard(preCreditedCountryIds ?? []);

      const nextSession = {
        gameType,
        mode,
        region,
        level,
        review: false,
        go: false,
        learningSessionSize,
        totalRounds: questions.length + (preCreditedCountryIds?.length ?? 0),
        preCreditedCount: preCreditedCountryIds?.length ?? 0,
        reviewCountryIds: null,
        learningCountryIds: learn.queueIds,
      };
      sessionRef.current = nextSession;
      setSession(nextSession);
      setGameComplete(false);
      sessionCountedRef.current = false;
      setGamePaused(false);
      setShowResumeConfirm(false);
      setGameActive(true);
      pendingOnboardingPromptRef.current = !resume;
      setOnboardingGateOpen(!resume);
      setLearnMorePanelOpen(false);

      if (gameType === GAME_TYPES.LEARNING) {
        fetchSeenFacts(learn.queueIds ?? []).then((seen) => {
          learnSeenFactsRef.current = {
            ...(seen ?? {}),
            ...learnSeenFactsRef.current,
          };
        });
      }

      if (resume && resumeIndex >= questions.length) {
        finishLearnGame();
        router.push(buildPlayingUrl());
        gameInHistoryRef.current = true;
        return;
      }

      if (!resume && gameType === GAME_TYPES.LEARNING) {
        persistLearnProgress({
          resumeIndex: 0,
          sessionOverride: nextSession,
          questionsOverride: questions,
        });
      }

      router.push(buildPlayingUrl());
      gameInHistoryRef.current = true;

      if (!resume && questions.length === 0) {
        finishLearnGame();
      }
    },
    [
      beginRoundScoring,
      clearColorFlash,
      clearLearnContinueState,
      clearWrongFlash,
      finishLearnGame,
      persistLearnProgress,
      resetIdleState,
      resetQueue,
      resetScoring,
      restoreGameTimer,
      restoreScoring,
      rewriteLearnQuestionForCap,
      router,
      sessionRef,
      startGameBoard,
      startGameTimer,
      userIdRef,
    ]
  );

  // Per-question board setup for the Learn engine: point the map at the current
  // country, reset per-question timing, and clear teach-step paints.
  useEffect(() => {
    if (!learnEngineActive || !currentLearnQuestion) return;
    const question = currentLearnQuestion;

    beginRoundScoring();
    // Clear neighbor/wrong paints; keep highlight for the sync effect below.
    startRoundBoard(true, { clearHighlight: false });
    learnLockRef.current = false;
    learnQuestionStartRef.current = Date.now();
    clearLearnContinueState();
    setFeedback({ text: "", type: "" });
    setRevealMode(false);

    setTarget(allCountriesById.get(question.countryId) ?? null);
  }, [
    learnEngineActive,
    currentLearnQuestion,
    allCountriesById,
    beginRoundScoring,
    clearLearnContinueState,
    setFeedback,
    setRevealMode,
    setTarget,
    startRoundBoard,
  ]);

  // Keep the yellow subject highlight in sync with the active Learn question.
  // Separate from the reset effect so startRoundBoard / continue clears can't
  // leave highlightCountryId stuck at null (Georgia language bug).
  useEffect(() => {
    if (!learnEngineActive) return;
    const question = currentLearnQuestion;
    if (!question) {
      setHighlightCountryId(null);
      return;
    }
    const revealsAnchor = question.mapConfig?.display === "highlight";
    setHighlightCountryId(revealsAnchor ? question.countryId : null);
  }, [
    learnEngineActive,
    currentLearnQuestion,
    setHighlightCountryId,
  ]);

  const handleSessionStart = useCallback(
    async (config) => {
      if (config.go) {
        await startGoSession(config.region ?? "world");
        return { ok: true };
      }

      if (config.gameType === GAME_TYPES.DISCOVER) {
        startDiscoverGame({ mode: config.mode, region: config.region });
        return { ok: true };
      }

      if (config.gameType === GAME_TYPES.LEARNING) {
        try {
          const userId = userIdRef.current;
          if (!config.fresh && userId) {
            const snapshot = getSavedLearnSession({
              userId,
              mode: config.mode,
              region: config.region,
            });
            if (snapshot) {
              const masteryBefore = new Map(snapshot.masteryBefore);
              const masteryStats = new Map(
                snapshot.sampled.map((entry) => [
                  entry.countryId,
                  { countryId: entry.countryId, masteryScore: entry.mastery },
                ])
              );
              startLearnEngineGame({
                mode: snapshot.mode,
                region: snapshot.region,
                level: snapshot.level ?? config.level ?? GAME_LEVELS.FIND_FILL,
                learningSessionSize: snapshot.learningSessionSize ?? getLearnSessionSize(),
                learn: {
                  questions: snapshot.questions,
                  queueIds: snapshot.queueIds,
                  sampled: snapshot.sampled,
                  masteryStats,
                  challenge: snapshot.challenge,
                  masteryBefore,
                },
                resume: {
                  index: snapshot.index,
                  answers: snapshot.answers,
                  rightCount: snapshot.rightCount,
                  wrongCount: snapshot.wrongCount,
                  elapsedMs: snapshot.elapsedMs,
                  challenge: snapshot.challenge,
                  masteryAfter: snapshot.masteryAfter,
                  seenFacts: snapshot.seenFacts,
                  escalation: snapshot.escalation,
                },
              });
              return { ok: true };
            }
          }

          const claim = await claimFreshLearnSession();
          if (!claim.ok) return claim;

          const learn = await buildLearnEngineData(config);
          if (!learn) {
            return { ok: false, reason: "no-eligible" };
          }

          startLearnEngineGame({
            mode: config.mode,
            region: config.region,
            level: config.level ?? GAME_LEVELS.FIND_FILL,
            learningSessionSize: learn.sessionSize,
            learn,
          });
          return { ok: true };
        } catch (error) {
          console.error("Failed to start learning session:", error);
          return {
            ok: false,
            reason: "error",
            message: error.message || "Could not start learning session.",
          };
        }
      }

      if (config.region === "world" && signedIn) {
        const world = await buildWorldTestCountries({
          mode: config.mode,
          level: config.level,
        });
        startGame({
          gameType: GAME_TYPES.TEST,
          mode: config.mode,
          region: config.region,
          level: config.level,
          countries: world.countries,
          preCreditedCountryIds: world.preCreditedCountryIds,
          showMasteryLoadWarning: world.masteryLoadFailed,
        });
        return { ok: true };
      }

      startGame(config);
      return { ok: true };
    },
    [
      buildLearnEngineData,
      buildWorldTestCountries,
      claimFreshLearnSession,
      signedIn,
      startDiscoverGame,
      startGame,
      startGoSession,
      startLearnEngineGame,
      userIdRef,
    ]
  );

  const exitToStartScreen = useCallback(
    (url = "/") => {
      persistLearnProgress({ leaving: true });
      learnSaveClosedRef.current = true;
      resetIdleState();
      setShowMenuConfirm(false);
      setLeaveConfirmUrl(null);
      setShowResumeConfirm(false);
      setGamePaused(false);
      if (nextRoundTimeoutRef.current) {
        clearTimeout(nextRoundTimeoutRef.current);
      }
      clearColorFlash();
      clearWrongFlash();
      if (learnAdvanceTimerRef.current) {
        clearTimeout(learnAdvanceTimerRef.current);
        learnAdvanceTimerRef.current = null;
      }
      resetGameTimer();
      setSession(null);
      setGameActive(false);
      setGameComplete(false);
      setMilestoneStats(undefined);
      setMasteryLoadWarning(false);
      setLearnQuestions(null);
      setLearnIndex(0);
      setLearnSummary(null);
      learnQuestionsRef.current = null;
      learnIndexRef.current = 0;
      learnLockRef.current = false;
      learnEscalationRef.current = createLearnEscalation();
      resetQueue();
      resetScoring();
      beginRoundScoring();
      resetBoard();
      wrongAttemptsRef.current = 0;
      setAnswerText("");
      setSpellingSuggestionText(null);
      suppressPlayCheckRef.current = true;
      gameInHistoryRef.current = false;
      router.replace(url);
    },
    [
      beginRoundScoring,
      clearColorFlash,
      clearWrongFlash,
      persistLearnProgress,
      resetBoard,
      resetGameTimer,
      resetIdleState,
      resetQueue,
      resetScoring,
      router,
    ]
  );

  const handleBackToMenu = () => {
    exitToStartScreen("/");
  };

  const handleConfirmLeave = () => {
    exitToStartScreen(leaveConfirmUrl || "/");
  };

  const handleMenuClick = () => {
    if (!gameComplete) {
      setLeaveConfirmUrl(null);
      setShowMenuConfirm(true);
      return;
    }
    handleBackToMenu();
  };

  const dismissMenuConfirm = () => {
    setShowMenuConfirm(false);
    setLeaveConfirmUrl(null);
  };

  const requestLeaveTo = (url) => {
    if (!session) return;
    if (gameComplete) {
      exitToStartScreen(url);
      return;
    }
    setLeaveConfirmUrl(url);
    setShowMenuConfirm(true);
  };

  const handleMetaModeClick = () => {
    requestLeaveTo(buildStartScreenUrl({ step: START_STEPS.EXPLORE }));
  };

  const handleMetaRegionClick = () => {
    requestLeaveTo(
      buildStartScreenUrl({
        step: isGoGame ? START_STEPS.GO_REGION : START_STEPS.EXPLORE,
      })
    );
  };

  const handleMetaLevelClick = () => {
    if (!session?.mode || !session?.region || isGoGame) return;
    if (isDiscoverGame || isLearningGame) {
      requestLeaveTo(
        buildStartScreenUrl({
          step: START_STEPS.CHOOSE_TYPE,
          mode: session.mode,
          region: session.region,
        })
      );
      return;
    }
    requestLeaveTo(
      buildStartScreenUrl({
        step: START_STEPS.LEVEL,
        mode: session.mode,
        region: session.region,
        gameType: session.gameType ?? GAME_TYPES.TEST,
      })
    );
  };

  const handleHeaderHome = () => {
    if (session) {
      handleMenuClick();
      return;
    }
    router.replace("/");
  };

  handleBackToMenuRef.current = handleBackToMenu;

  useEffect(() => {
    const playing = isPlayingSearchParams(searchParams);
    // Only react when the URL actually transitions out of the playing state
    // (i.e. a back navigation). This ignores the initial start transition and
    // any render where `useSearchParams()` hasn't yet caught up to the freshly
    // pushed playing URL, which would otherwise pop the leave prompt on start.
    const leftPlaying = wasPlayingRef.current && !playing;
    wasPlayingRef.current = playing;

    if (!session || !gameInHistoryRef.current) return;
    if (playing || !leftPlaying) return;

    if (suppressPlayCheckRef.current) {
      suppressPlayCheckRef.current = false;
      return;
    }

    if (!gameComplete) {
      setShowMenuConfirm(true);
      router.replace(buildPlayingUrl());
      return;
    }

    handleBackToMenuRef.current();
  }, [searchParams, session, gameComplete, router]);

  const handleResumeGame = useCallback(() => {
    setShowResumeConfirm(false);
    setGamePaused(false);
    resumeGameTimer();
    scheduleIdlePrompt();
  }, [resumeGameTimer, scheduleIdlePrompt]);

  const handleTogglePause = useCallback(() => {
    if (gamePaused) {
      handleResumeGame();
      return;
    }

    clearIdleTimers();
    closeIdlePrompt();
    setShowResumeConfirm(false);
    setGamePaused(true);
    pauseGameTimer();
  }, [clearIdleTimers, closeIdlePrompt, gamePaused, handleResumeGame, pauseGameTimer]);

  const handlePausedMapInteraction = useCallback(() => {
    if (!gamePausedRef.current) return;
    setShowResumeConfirm(true);
  }, []);

  const startLearningAgain = useCallback(async () => {
    if (!session || !isLearningGame || isGoGame) return;

    try {
      const claim = await claimFreshLearnSession();
      if (!claim.ok) return;
    } catch (error) {
      console.error("Failed to start learning session:", error);
      return;
    }

    const learn = await buildLearnEngineData({
      mode: session.mode,
      level: session.level,
      region: session.region,
    });
    if (!learn) return;

    startLearnEngineGame({
      mode: session.mode,
      region: session.region,
      level: session.level,
      learningSessionSize: learn.sessionSize,
      learn,
    });
  }, [
    buildLearnEngineData,
    claimFreshLearnSession,
    isGoGame,
    isLearningGame,
    session,
    startLearnEngineGame,
  ]);

  const handlePlayAgain = () => {
    if (!session) return;
    if (session.go) {
      exitToStartScreen(buildStartScreenUrl({ step: START_STEPS.GO_REGION }));
      return;
    }
    if (isLearningGame) {
      startLearningAgain();
      return;
    }
    if (session.review && session.reviewCountryIds?.length) {
      const regionPool = filterCountriesByRegion(allCountries, session.region);
      const reviewPool = regionPool.filter((country) =>
        session.reviewCountryIds.includes(country.id)
      );
      startGame({
        gameType: session.gameType ?? GAME_TYPES.TEST,
        mode: session.mode,
        region: session.region,
        level: session.level,
        countries: reviewPool,
        review: true,
        reviewCountryIds: session.reviewCountryIds,
      });
      return;
    }
    handleSessionStart(session);
  };

  const handleReviewIncorrect = () => {
    if (!session || incorrectTargetsRef.current.length === 0) return;

    const reviewPool = [...incorrectTargetsRef.current];
    startGame({
      mode: session.mode,
      region: session.region,
      level: session.level,
      gameType: session.gameType ?? GAME_TYPES.TEST,
      countries: reviewPool,
      review: true,
      reviewCountryIds: reviewPool.map((country) => country.id),
    });
  };

  const handleCorrectRound = useCallback(
    (target) => {
      // Guards against a second correct click/submit for the same round (e.g. a fast
      // double-click on the still-highlighted country before scheduleNextRound advances
      // targetCountryRef) re-recording the stat, double-counting the score, and
      // re-scheduling the round advance.
      if (correctStatRecordedRef.current) return;
      correctStatRecordedRef.current = true;

      const attemptsBeforeCorrect = wrongAttemptsRef.current;
      // second_try_correct only when they actually got it right after a miss.
      // A second miss with no correct answer uses handleRevealRound → needed_reveal.
      const outcome =
        attemptsBeforeCorrect === 0
          ? ROUND_OUTCOMES.FIRST_TRY_CORRECT
          : ROUND_OUTCOMES.SECOND_TRY_CORRECT;
      recordRoundOutcome(outcome);

      if (attemptsBeforeCorrect === 0) {
        setFeedback(outcomeFeedback({ correct: true }));
      } else {
        setFeedback(outcomeFeedback({ correct: true, secondTry: true }));
      }
      markRoundCorrect();
      playCorrectSound();

      if (
        session?.level === GAME_LEVELS.FIND_FILL ||
        session?.level === GAME_LEVELS.NAME_FILL
      ) {
        if (attemptsBeforeCorrect === 0) {
          addFilledCountry(target.id);
        } else {
          addSecondTryCountry(target.id);
        }
      }

      if (finishRound()) return;

      if (isFlashLevel && !(isFlagsMode && isNameGame)) {
        clearColorFlash();
        clearWrongFlash();
        setShowColorCountryIds([target.id]);
        scheduleNextRound(Math.max(COUNTRY_FLASH_MS, CORRECT_ROUND_DELAY_MS));
        return;
      }

      scheduleNextRound(CORRECT_ROUND_DELAY_MS);
    },
    [
      addFilledCountry,
      addSecondTryCountry,
      clearColorFlash,
      clearWrongFlash,
      finishRound,
      isFlashLevel,
      isFlagsMode,
      isNameGame,
      markRoundCorrect,
      scheduleNextRound,
      session?.level,
      setFeedback,
      setShowColorCountryIds,
      recordRoundOutcome,
    ]
  );

  const handleRevealRound = useCallback(
    (target, { outcome = ROUND_OUTCOMES.NEEDED_REVEAL } = {}) => {
      if (!revealStatRecordedRef.current) {
        revealStatRecordedRef.current = true;
        recordRoundOutcome(outcome);
      }

      const revealDetail = isNameGame
        ? session?.mode === GAME_MODES.CAPITALS
          ? `${target.capital} is the capital of ${target.name}. Press Enter to continue.`
          : `That's ${target.name}. Press Enter to continue.`
        : "Please click the flashing red country.";

      const showReveal = () => {
        setRevealMode(true);

        if (isFindLevel(session?.level ?? 0)) {
          setHighlightCountryId(target.id);
          setShowColorCountryIds([]);
        } else if (session?.level === GAME_LEVELS.NAME_FLASH) {
          if (session?.mode !== GAME_MODES.FLAGS) {
            setShowColorCountryIds([target.id]);
          }
          setHighlightCountryId(null);
        } else if (session?.level === GAME_LEVELS.NAME_FILL) {
          addWrongCountry(target.id);
          setHighlightCountryId(null);
        } else {
          setHighlightCountryId(target.id);
        }

        if (target.isSmall && isFindLevel(session?.level ?? 0)) {
          setFlashSmallCountryId(target.id);
        } else {
          setFlashSmallCountryId(null);
        }

        setFeedback(
          outcomeFeedback({
            correct: false,
            detail: revealDetail,
          })
        );
      };

      if (session?.level === GAME_LEVELS.NAME_FLASH && session?.mode !== GAME_MODES.FLAGS) {
        triggerColorFlash(target.id, showReveal);
        return;
      }

      showReveal();
    },
    [
      addWrongCountry,
      isNameGame,
      recordRoundOutcome,
      session?.level,
      session?.mode,
      setFeedback,
      setFlashSmallCountryId,
      setHighlightCountryId,
      setRevealMode,
      setShowColorCountryIds,
      triggerColorFlash,
    ]
  );

  const handleGiveUp = useCallback(() => {
    if (gamePausedRef.current) {
      setShowResumeConfirm(true);
      return;
    }

    const target = targetCountryRef.current;
    if (!gameActiveRef.current || !target || revealModeRef.current) return;

    markRoundIncorrect(target);
    setSpellingSuggestionText(null);
    setAnswerText("");
    handleRevealRound(target, { outcome: ROUND_OUTCOMES.INCORRECT });
  }, [
    gameActiveRef,
    gamePausedRef,
    handleRevealRound,
    markRoundIncorrect,
    revealModeRef,
    targetCountryRef,
  ]);

  const handleCountryClick = useCallback(
    (feature, context = {}) => {
      if (gamePausedRef.current) {
        if (tutorialStepId === "map") return;
        setShowResumeConfirm(true);
        return;
      }

      const target = targetCountryRef.current;
      if (!gameActiveRef.current || !target || !isFindLevel(session?.level ?? 0)) return;

      const territoryNote = matchDiscoverTerritoryNote({
        countryId: feature?.properties?.id ?? feature?.id ?? null,
        lngLat: context.lngLat,
        regionId: session?.region,
      });
      if (territoryNote) return;

      if (context.inactive) {
        showWrongContinentFeedback(feature, context);
        return;
      }

      clearContinentFeedbackTimer();

      const clicked = countryFromFeature(feature, activeCountries);
      if (!clicked) return;

      if (isFindFlagsGame) {
        setFlagsClickHeader({
          name: clicked.name,
          iso3: clicked.id,
          tone: isCorrectCountry(clicked, target) ? "correct" : "wrong",
        });
      }

      if (isCorrectCountry(clicked, target)) {
        if (revealModeRef.current) {
          setHighlightCountryId(null);
          setFlashSmallCountryId(null);
          setRevealMode(false);

          if (session?.level === GAME_LEVELS.FIND_FILL) {
            addWrongCountry(target.id);
          }

          setFeedback({ text: "Got it!", type: "got-it" });

          if (finishRound()) return;
          scheduleNextRound(REVEAL_ROUND_DELAY_MS);
          return;
        }

        handleCorrectRound(target);
        return;
      }

      if (revealModeRef.current) return;

      wrongAttemptsRef.current += 1;
      const attempts = wrongAttemptsRef.current;

      if (session?.level === GAME_LEVELS.FIND_FILL) {
        triggerWrongFlash(clicked.id);
      }

      addRoundWrongCountry(clicked.id);

      if (attempts === 1) {
        markRoundIncorrect(target);
      }

      playIncorrectSound();

      if (attempts >= MAX_ATTEMPTS) {
        handleRevealRound(target);
      } else {
        setFeedback({ text: "Try again.", type: "wrong" });
      }
    },
    [
      activeCountries,
      addRoundWrongCountry,
      addWrongCountry,
      clearContinentFeedbackTimer,
      finishRound,
      gamePausedRef,
      handleCorrectRound,
      handleRevealRound,
      markRoundIncorrect,
      revealModeRef,
      scheduleNextRound,
      session?.level,
      session?.region,
      setFeedback,
      setFlashSmallCountryId,
      setHighlightCountryId,
      setRevealMode,
      showWrongContinentFeedback,
      targetCountryRef,
      isFindFlagsGame,
      triggerWrongFlash,
      tutorialStepId,
    ]
  );

  const handleDiscoverCountryClick = useCallback(
    (feature, context = {}) => {
      if (gamePausedRef.current) {
        if (tutorialStepId === "map") return;
        setShowResumeConfirm(true);
        return;
      }

      if (!gameActiveRef.current) return;

      const countryId = feature?.properties?.id ?? feature?.id ?? null;
      const territoryNote = matchDiscoverTerritoryNote({
        countryId,
        lngLat: context.lngLat,
        regionId: session?.region,
      });
      if (territoryNote) {
        setDiscoverTerritoryNote(territoryNote);
        setDiscoverCountrySheetOpen(false);
        return;
      }

      // Ignore other out-of-region land clicks.
      if (context.inactive) return;

      const clicked = countryFromFeature(feature, activeCountries);
      if (!clicked) return;

      const isNewDiscovery = !filledCountryIdSet.has(clicked.id);

      setTarget(clicked);
      addFilledCountry(clicked.id);
      setHighlightCountryId(null);
      setFlashSmallCountryId(null);
      setFeedback({ text: "", type: "" });
      setDiscoverCountrySheetOpen(true);

      if (isNewDiscovery) {
        setDiscoverAnimatingLabel((current) => {
          if (current) {
            setDiscoverLabelsById((labels) => ({
              ...labels,
              [current.countryId]: current,
            }));
          }
          return {
            countryId: clicked.id,
            ...getDiscoverLabelContent(clicked, session?.mode),
          };
        });
      }

      if (pronunciationAllowed && clicked.id && session?.mode === GAME_MODES.COUNTRIES) {
        playCountryPronunciation(clicked.id);
      } else if (
        pronunciationAllowed &&
        clicked.id &&
        session?.mode === GAME_MODES.CAPITALS &&
        clicked.capital?.trim()
      ) {
        playCapitalPronunciation(clicked.id);
      } else if (pronunciationAllowed && clicked.id && session?.mode === GAME_MODES.FLAGS) {
        playCountryPronunciation(clicked.id);
      }
    },
    [
      activeCountries,
      addFilledCountry,
      filledCountryIdSet,
      gamePausedRef,
      pronunciationAllowed,
      session?.mode,
      session?.region,
      setFeedback,
      setFlashSmallCountryId,
      setHighlightCountryId,
      setTarget,
      tutorialStepId,
    ]
  );

  const activeCountriesById = useMemo(
    () => Object.fromEntries(activeCountries.map((country) => [country.id, country])),
    [activeCountries]
  );
  // Area-compare / highlight-wrong teach: always derive titles from the reveal
  // so an edge country (e.g. Japan) can't lose its name if layout raced the camera.
  const learnMapLabelsById = useMemo(() => {
    const labels = { ...learnFeedbackLabelsById };

    if (learnAreaCompareReveal) {
      const { largerId, smallerId } = learnAreaCompareReveal;
      const formatAreaLabel = (country) => {
        if (!country?.name) return null;
        if (typeof country.area !== "number") return country.name;
        return `${country.name} · ${country.area.toLocaleString()} km²`;
      };
      for (const id of [largerId, smallerId]) {
        if (!id) continue;
        const country =
          activeCountriesById[id] ?? allCountriesById.get(id) ?? null;
        const text = formatAreaLabel(country);
        if (!text) continue;
        labels[id] = {
          kind: "text",
          text,
          countryId: id,
          emphasized: true,
          alwaysShow: true,
        };
      }
    }

    if (learnHighlightWrongReveal) {
      const { correctId, guessedId } = learnHighlightWrongReveal;
      for (const [id, emphasized] of [
        [correctId, true],
        [guessedId, false],
      ]) {
        if (!id) continue;
        const country =
          activeCountriesById[id] ?? allCountriesById.get(id) ?? null;
        if (!country?.name) continue;
        labels[id] = {
          kind: "text",
          text: country.name,
          countryId: id,
          emphasized,
          alwaysShow: true,
        };
      }
    }

    if (learnDistanceReveal?.targetId) {
      const { targetId, clickedId } = learnDistanceReveal;
      for (const [id, emphasized] of [
        [targetId, true],
        [clickedId, false],
      ]) {
        if (!id) continue;
        const country =
          activeCountriesById[id] ?? allCountriesById.get(id) ?? null;
        if (!country?.name) continue;
        labels[id] = {
          kind: "text",
          text: country.name,
          countryId: id,
          emphasized,
          alwaysShow: true,
        };
      }
    }

    if (
      currentLearnQuestion?.mapConfig?.showLabels &&
      !learnHighlightWrongReveal &&
      !learnDistanceReveal
    ) {
      for (const id of currentLearnQuestion.mapConfig.highlightIds ?? []) {
        if (!id || labels[id]) continue;
        const country =
          activeCountriesById[id] ?? allCountriesById.get(id) ?? null;
        if (!country?.name) continue;
        labels[id] = {
          kind: "text",
          text: country.name,
          countryId: id,
          alwaysShow: true,
        };
      }
    }

    return labels;
  }, [
    learnAreaCompareReveal,
    learnHighlightWrongReveal,
    learnDistanceReveal,
    learnFeedbackLabelsById,
    currentLearnQuestion,
    activeCountriesById,
    allCountriesById,
  ]);
  const hasLearnMapLabels = Object.keys(learnMapLabelsById).length > 0;
  // Learn teach labels may name a peer that isn't in the active filter — keep
  // those countries projectable so title/area text can still render.
  const learnLabelCountriesById = useMemo(() => {
    if (!hasLearnMapLabels) return activeCountriesById;
    const next = { ...activeCountriesById };
    for (const id of Object.keys(learnMapLabelsById)) {
      if (next[id]) continue;
      const country = allCountriesById.get(id);
      if (country) next[id] = country;
    }
    return next;
  }, [
    activeCountriesById,
    allCountriesById,
    hasLearnMapLabels,
    learnMapLabelsById,
  ]);
  const needsMapProjection = isDiscoverGame || learnEngineActive;
  // Neighbor teach: derive border paints from the question (same pattern as
  // mapHighlightCountryId) so a board clear / camera settle can't leave India
  // & co. unlabeled-only gray while Bangladesh stays white.
  const learnNeighborPaintIds = useMemo(() => {
    if (!learnNeighborRevealActive || !currentLearnQuestion?.countryId) return [];
    return getNeighborIdsForQuestion(currentLearnQuestion, allCountriesById);
  }, [
    learnNeighborRevealActive,
    currentLearnQuestion,
    allCountriesById,
  ]);
  const mapNeighborPaint = useMemo(() => {
    if (!learnNeighborRevealActive) {
      return { foundIds: [], missedIds: [], wrongIds: [] };
    }
    if (
      learnNeighborPaint.foundIds.length ||
      learnNeighborPaint.missedIds.length ||
      learnNeighborPaint.wrongIds.length
    ) {
      return learnNeighborPaint;
    }
    return { foundIds: learnNeighborPaintIds, missedIds: [], wrongIds: [] };
  }, [learnNeighborRevealActive, learnNeighborPaint, learnNeighborPaintIds]);
  const mapCorrectCountryIds = useMemo(() => {
    if (
      !learnHighlightCorrectId ||
      mapNeighborPaint.foundIds.includes(learnHighlightCorrectId)
    ) {
      return mapNeighborPaint.foundIds;
    }
    return [...mapNeighborPaint.foundIds, learnHighlightCorrectId];
  }, [mapNeighborPaint, learnHighlightCorrectId]);
  const mapFilledCountryIds = learnNeighborRevealActive ? [] : filledCountryIds;
  // Learn only uses showColor for the neighbor-teach step. Gate it on that flag so
  // a stale id list can't leave the "Y" country painted after Continue.
  const mapShowColorCountryIds = learnNeighborRevealActive
    ? []
    : learnEngineActive
      ? []
      : showColorCountryIds;

  const handleMapViewChange = useCallback(() => {
    setMapViewRevision((revision) => revision + 1);
  }, []);

  // Discover labels subscribe here so pan frames don't re-render GeographyGame.
  const discoverMapMoveHandlerRef = useRef(null);
  const distanceOverlayMoveRef = useRef(null);
  const handleMapMove = useCallback(() => {
    discoverMapMoveHandlerRef.current?.();
    distanceOverlayMoveRef.current?.();
  }, []);

  const handleDiscoverCountryHover = useCallback((countryId) => {
    setDiscoverHoveredCountryId(countryId);
  }, []);

  const registerMapProject = useCallback((projectFn) => {
    mapProjectRef.current = projectFn;
    setMapViewRevision((revision) => revision + 1);
  }, []);

  const projectCountry = useCallback((country) => {
    const api = mapProjectRef.current;
    if (!api) return null;
    if (typeof api === "function") return api(country);
    return api.projectPoint?.(country) ?? null;
  }, []);

  const projectDiscoverAnchor = useCallback((country, viewportRect) => {
    const api = mapProjectRef.current;
    if (!api || typeof api === "function") return null;
    // No centroid fallback — off-screen countries must not get a label.
    return api.projectDiscoverAnchor?.(country, viewportRect) ?? null;
  }, []);

  const projectCountryBounds = useCallback((country) => {
    const api = mapProjectRef.current;
    if (!api || typeof api === "function") return null;
    return api.projectBounds?.(country) ?? null;
  }, []);

  const getShapeDropMapRect = useCallback((country) => {
    const api = mapProjectRef.current;
    if (!api || typeof api === "function") return null;
    return api.projectBoundsClient?.(country) ?? null;
  }, [mapViewRevision]);

  const projectClientPoint = useCallback((lng, lat) => {
    const api = mapProjectRef.current;
    if (!api || typeof api === "function") return null;
    return api.projectClient?.(lng, lat) ?? null;
  }, [mapViewRevision]);

  const getDiscoverLabelScale = useCallback(() => {
    const api = mapProjectRef.current;
    if (!api || typeof api === "function") return 1;
    return api.getDiscoverLabelScale?.() ?? 1;
  }, []);

  const handleDiscoverLabelLanded = useCallback((label) => {
    setDiscoverLabelsById((labels) => ({
      ...labels,
      [label.countryId]: label,
    }));
    setDiscoverAnimatingLabel((current) =>
      current?.countryId === label.countryId ? null : current
    );
  }, []);

  useEffect(() => {
    if (!isDiscoverGame || !gameActive || discoverCompleteShownRef.current) return;
    if (activeCountries.length === 0) return;

    const allDiscovered = activeCountries.every((country) =>
      filledCountryIdSet.has(country.id)
    );
    if (!allDiscovered) return;

    discoverCompleteShownRef.current = true;
    markSessionComplete();
    setDiscoverCompleteModalOpen(true);
    setDiscoverCountrySheetOpen(false);
  }, [activeCountries, filledCountryIdSet, gameActive, isDiscoverGame, markSessionComplete]);

  const handleKeepDiscovering = useCallback(() => {
    setDiscoverCompleteModalOpen(false);
    setDiscoverCountrySheetOpen(false);
  }, []);

  const handleDiscoverStartTest = useCallback(() => {
    if (!session?.mode || !session?.region) return;

    setDiscoverCompleteModalOpen(false);
    setDiscoverCountrySheetOpen(false);
    setShowMenuConfirm(false);
    startGame({
      gameType: GAME_TYPES.TEST,
      mode: session.mode,
      region: session.region,
      level: GAME_LEVELS.FIND_FILL,
    });
  }, [session?.mode, session?.region, startGame]);

  const handleAnswerSubmit = useCallback(() => {
    if (gamePausedRef.current) {
      setShowResumeConfirm(true);
      return;
    }

    const target = targetCountryRef.current;
    if (!gameActiveRef.current || !target || !session || !isNameLevel(session.level)) {
      return;
    }

    if (revealModeRef.current) {
      setHighlightCountryId(null);
      setFlashSmallCountryId(null);
      setRevealMode(false);
      setFeedback({ text: "", type: "" });

      if (finishRound()) return;
      scheduleNextRound(REVEAL_ROUND_DELAY_MS);
      return;
    }

    if (isCorrectTextAnswer(answerText, target, session.mode)) {
      setSpellingSuggestionText(null);
      handleCorrectRound(target);
      return;
    }

    const suggestion = getSpellingSuggestion(answerText, target, session.mode);
    setAnswerText("");
    setSpellingSuggestionText(suggestion);

    wrongAttemptsRef.current += 1;
    const attempts = wrongAttemptsRef.current;

    if (attempts === 1) {
      markRoundIncorrect(target);
    }

    playIncorrectSound();

    if (attempts >= MAX_ATTEMPTS) {
      setSpellingSuggestionText(null);
      handleRevealRound(target);
    } else {
      setFeedback({ text: "Try again.", type: "wrong" });
    }
  }, [
    answerText,
    finishRound,
    gameActiveRef,
    gamePausedRef,
    handleCorrectRound,
    handleRevealRound,
    markRoundIncorrect,
    revealModeRef,
    scheduleNextRound,
    session,
    setFeedback,
    setFlashSmallCountryId,
    setHighlightCountryId,
    setRevealMode,
    targetCountryRef,
  ]);

  const handleAnswerKeyDown = (event) => {
    if (event.key === "Enter") {
      event.preventDefault();
      handleAnswerSubmit();
    }
  };

  const handleSpellingSuggestionClick = () => {
    if (!spellingSuggestionText) return;
    setAnswerText(spellingSuggestionText);
    setSpellingSuggestionText(null);
    requestAnimationFrame(() => answerInputRef.current?.focus());
  };

  const handleAnswerInputChange = (event) => {
    setAnswerText(event.target.value);
    setSpellingSuggestionText(null);
  };

  const ready = allCountries.length > 0 && hasToken && !loadError;

  const promptText = !hasToken
    ? "Add NEXT_PUBLIC_MAPBOX_TOKEN to a .env file (see .env.example)"
    : loadError
      ? loadError
      : isDiscoverGame
        ? getDiscoverInstructionText(session?.mode)
        : session?.mode === GAME_MODES.CAPITALS
          ? targetCountry?.capital
          : session?.mode === GAME_MODES.FLAGS
            ? null
            : targetCountry?.name;

  const showFlagPrompt =
    !isDiscoverGame &&
    !learnEngineActive &&
    isFlagsMode &&
    targetCountry?.iso2 &&
    !gameComplete &&
    (isNameGame || isFindLevel(session?.level ?? 0));

  const flagPromptAlt =
    revealMode ||
    feedback.type === "correct" ||
    feedback.type === "second-try" ||
    feedback.type === "got-it" ||
    feedback.type === "reveal" ||
    feedback.type === "incorrect"
      ? targetCountry?.name ?? ""
      : "Flag — identify this country";

  const mapInteractionEnabled =
    gameActive &&
    (!gamePaused || tutorialStepId === "map") &&
    (learnEngineActive
      ? isLearnMapClickQuestion
      : isDiscoverGame || (session?.level != null && isFindLevel(session.level)));

  // Overlay cards blur the region map — hide outlines so land borders can't
  // give the answer away. Teach-step reveals restore them.
  const hideCountryBorders =
    Boolean(isLearnBorderlessQuestion) ||
    Boolean(isNeighborBackdrop) ||
    Boolean(isShapeBackdrop);
  const allowEmptyMapClicks =
    isLearnBorderlessQuestion && isLearnMapClickQuestion && !learnDistanceRevealActive;
  const distanceFeedback = useMemo(() => {
    if (!learnDistanceReveal?.from || !learnDistanceReveal?.to) return null;
    if (learnDistanceReveal.correct) return null;
    const questionId = currentLearnQuestion?.id;
    if (
      learnDistanceReveal.questionId &&
      questionId &&
      learnDistanceReveal.questionId !== questionId
    ) {
      return null;
    }
    if (
      !isLearnBorderlessQuestion &&
      currentLearnQuestion?.answerType !== "shape_drop"
    ) {
      return null;
    }
    return {
      from: learnDistanceReveal.from,
      to: learnDistanceReveal.to,
      label: learnDistanceReveal.label,
      correct: false,
      hideFromMarker: Boolean(learnDistanceReveal.dropRect),
    };
  }, [
    learnDistanceReveal,
    currentLearnQuestion?.id,
    currentLearnQuestion?.answerType,
    isLearnBorderlessQuestion,
  ]);
  const droppedShapeReveal = useMemo(() => {
    if (!learnDistanceReveal?.dropRect || learnDistanceReveal.correct) return null;
    const questionId = currentLearnQuestion?.id;
    if (
      learnDistanceReveal.questionId &&
      questionId &&
      learnDistanceReveal.questionId !== questionId
    ) {
      return null;
    }
    return learnDistanceReveal;
  }, [learnDistanceReveal, currentLearnQuestion?.id]);

  // Learn: map-click, neighbor/area teach steps, and highlight prompts may
  // pan/zoom so small yellow countries stay inspectable. Centered-card
  // questions stay locked so comparison answers can't be peeked from shapes.
  const mapNavigationEnabled =
    !learnEngineActive ||
    isDiscoverGame ||
    (learnUsesMap &&
      !learnLandlockedRevealActive &&
      !isLearnShapeDropQuestion);

  const mapLevel =
    isDiscoverGame || learnEngineActive ? GAME_LEVELS.FIND_FILL : session?.level;

  const mapCountryClickHandler = isDiscoverGame
    ? handleDiscoverCountryClick
    : learnEngineActive
      ? handleLearnMapClick
      : handleCountryClick;

  const allowInactiveCountryClicks =
    isDiscoverGame ||
    (mapInteractionEnabled && session?.region != null && session.region !== "world") ||
    allowEmptyMapClicks;

  const promptWrong =
    feedback.type === "wrong" ||
    feedback.type === "reveal" ||
    feedback.type === "incorrect" ||
    feedback.type === "got-it";

  const showTargetPronunciation =
    targetCountry?.id &&
    ((session?.mode === GAME_MODES.COUNTRIES && promptText === targetCountry.name) ||
      (session?.mode === GAME_MODES.CAPITALS &&
        targetCountry.capital &&
        promptText === targetCountry.capital));

  const targetPronunciationKind =
    session?.mode === GAME_MODES.CAPITALS
      ? PRONUNCIATION_KINDS.CAPITAL
      : PRONUNCIATION_KINDS.COUNTRY;

  const canGiveUp =
    gameActive &&
    !gamePaused &&
    !gameComplete &&
    !revealMode &&
    !learnEngineActive &&
    !isDiscoverGame &&
    feedback.type !== "correct" &&
    feedback.type !== "second-try" &&
    feedback.type !== "got-it" &&
    feedback.type !== "incorrect" &&
    feedback.type !== "reveal";

  const renderGamePrompt = (className, { showFlagInPrompt = false, compactInput = false } = {}) => {
    if (isDiscoverGame) {
      return (
        <FitText className={cn(className ?? prompt, promptWrong && "text-error")}>
          {getDiscoverInstructionText(session?.mode)}
        </FitText>
      );
    }

    const promptActions = (
      <PromptActions
        showSubmit={isNameGame}
        onSubmit={handleAnswerSubmit}
        submitDisabled={!gameActive || gamePaused || !answerText.trim()}
        showGiveUp={canGiveUp}
        onGiveUp={handleGiveUp}
        reserveGiveUp
      />
    );

    return (
    <div className={promptFeedback({ wrong: promptWrong, className })}>
      {isNameGame ? (
        <div className={answerPrompt}>
          <input
            ref={answerInputRef}
            type="text"
            className={compactInput ? gamePromptMobileInput : answerInput}
            value={answerText}
            placeholder={
              session.mode === GAME_MODES.CAPITALS
                ? "Type the capital…"
                : "Type the country…"
            }
            aria-label={
              session.mode === GAME_MODES.CAPITALS
                ? "Capital answer"
                : session.mode === GAME_MODES.FLAGS
                  ? "Country answer — identify the flag"
                  : "Country answer"
            }
            autoComplete="off"
            spellCheck={false}
            disabled={!gameActive || gamePaused}
            onChange={handleAnswerInputChange}
            onKeyDown={handleAnswerKeyDown}
          />
          {promptActions}
          {spellingSuggestionText && (
            <p className={spellingSuggestion}>
              Did you mean{" "}
              <button
                type="button"
                className={spellingSuggestionLink}
                onClick={handleSpellingSuggestionClick}
              >
                {spellingSuggestionText}
              </button>
              ?
            </p>
          )}
        </div>
      ) : (
        <div className={answerPrompt}>
          {isFindFlagsGame ? (
            flagsClickHeader ? (
              <CountryPromptLabel
                text={flagsClickHeader.name}
                iso3={flagsClickHeader.iso3}
                toneClassName={
                  flagsClickHeader.tone === "correct" ? "prompt-correct" : "prompt-wrong"
                }
                pronunciationDisabled={!pronunciationAllowed}
              />
            ) : showFlagPrompt ? (
              <span className="sr-only">{flagPromptAlt}</span>
            ) : null
          ) : showFlagInPrompt && showFlagPrompt ? (
            <FlagPrompt
              iso2={targetCountry.iso2}
              size="card"
              className="mx-auto"
              alt={flagPromptAlt}
            />
          ) : isFlagsMode ? null : showTargetPronunciation ? (
            <CountryPromptLabel
              text={promptText}
              iso3={targetCountry.id}
              kind={targetPronunciationKind}
              pronunciationDisabled={!pronunciationAllowed}
            />
          ) : (
            <span className="whitespace-nowrap">{promptText}</span>
          )}
          {promptActions}
        </div>
      )}
    </div>
    );
  };

  const showMobilePrompt =
    !gameComplete &&
    !learnEngineActive &&
    !isDiscoverGame &&
    (isNameGame ||
      (isFindFlagsGame && flagsClickHeader) ||
      showFlagPrompt ||
      Boolean(promptText));

  return (
    <div className={gameShell}>
      <AppHeader onHomeClick={handleHeaderHome} />

      {!session ? (
        !hasToken || loadError ? (
          <div className={startScreen}>
            <p className={startSubtitle}>{promptText}</p>
          </div>
        ) : (
          <StartScreen
            onStart={handleSessionStart}
            gameReady={ready}
            countries={regionMapCountries}
          />
        )
      ) : (
        <>
          {masteryLoadWarning && (
            <div
              className="flex shrink-0 items-start justify-between gap-3 border-b border-amber-500/30 bg-amber-500/10 px-4 py-2.5 text-sm text-text max-md:px-3"
              role="status"
            >
              <p className="m-0 text-amber-100">
                Couldn&apos;t load mastery data — playing the full World Test.
              </p>
              <button
                type="button"
                className={cn(
                  "shrink-0 rounded-sm border-0 bg-transparent px-3 py-2 text-lg leading-none text-text-muted cursor-pointer hover:text-text",
                  focusRing
                )}
                onClick={() => setMasteryLoadWarning(false)}
                aria-label="Dismiss mastery load notice"
              >
                ×
              </button>
            </div>
          )}
          <header
            className={cn(
              gameHeader,
              isDiscoverGame ? gameHeaderDiscoverMobile : gameHeaderMobileDefault
            )}
          >
            <div
              className={
                isDiscoverGame ? gameHeaderLeftDiscoverMobile : gameHeaderLeft
              }
            >
              {isDiscoverGame && (
                <div className="md:hidden">
                  <GameTutorialButton
                    onClick={() => openGameTutorial({ manual: true })}
                  />
                </div>
              )}
              <div className={cn(gameMeta, isDiscoverGame && "max-md:hidden")}>
                <button
                  type="button"
                  className={gameMetaTagButton}
                  onClick={handleMetaModeClick}
                  aria-label={`Change mode (currently ${modeLabel})`}
                >
                  {modeLabel}
                </button>
                <button
                  type="button"
                  className={gameMetaTagButton}
                  onClick={handleMetaRegionClick}
                  aria-label={`Change region (currently ${regionLabel})`}
                >
                  {regionLabel}
                </button>
                {isDiscoverGame ? (
                  <button
                    type="button"
                    className={gameMetaTagButton}
                    onClick={handleMetaLevelClick}
                    aria-label="Change game type (currently Discover)"
                  >
                    {getGameTypeLabel(GAME_TYPES.DISCOVER)}
                  </button>
                ) : (
                  levelLabel && (
                    <button
                      type="button"
                      className={gameMetaTagButton}
                      onClick={handleMetaLevelClick}
                      aria-label={`Change level (currently ${levelLabel})`}
                    >
                      {levelLabel}
                    </button>
                  )
                )}
                {session.review && (
                  <span className={cn(gameMetaTag, "max-sm:hidden")}>Review</span>
                )}
                {isLearningGame && (
                  <span className={cn(gameMetaTag, "max-sm:hidden")}>Learning</span>
                )}
              </div>
            </div>

            {!gameComplete && !learnEngineActive && (
              <div
                ref={assignGamePromptAnchorRef}
                className={
                  isDiscoverGame
                    ? gameHeaderCenterDiscoverMobile
                    : gameHeaderCenter
                }
              >
                {renderGamePrompt(
                  isDiscoverGame ? gameHeaderDiscoverPrompt : undefined
                )}
              </div>
            )}

            <div
              className={
                isDiscoverGame
                  ? gameHeaderRightDiscoverMobile
                  : gameHeaderRightMobilePlay
              }
            >
              {!gameComplete && (
                <div className={cn(gameHeaderActions, "max-md:justify-self-start")}>
                  {!isDiscoverGame && (
                    <>
                      <span className={cn(gameTimer, "max-md:hidden")}>
                        {formatElapsedTime(elapsedMs)}
                      </span>
                      <div
                        className={cn(gameProgress, "max-md:hidden")}
                        role="progressbar"
                        aria-valuenow={queuePosition}
                        aria-valuemin={0}
                        aria-valuemax={totalRounds}
                        aria-label={`Game progress: ${queuePosition} of ${totalRounds}`}
                      >
                        <div
                          className={gameProgressFill}
                          style={{ width: `${queueProgress * 100}%` }}
                        />
                      </div>
                    </>
                  )}
                  <div className={gameControls} ref={gameControlsRef}>
                    <SoundVolumeButton />
                    <span className={cn(isDiscoverGame && "max-md:hidden")}>
                      <GameTutorialButton
                        onClick={() => openGameTutorial({ manual: true })}
                      />
                    </span>
                    {!isDiscoverGame && (
                      <button
                        type="button"
                        className={gameControlBtn}
                        onClick={handleTogglePause}
                        aria-label={gamePaused ? "Resume game" : "Pause game"}
                        title={gamePaused ? "Resume" : "Pause"}
                      >
                        {gamePaused ? (
                          <svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor" aria-hidden="true">
                            <path d="M8 5v14l11-7z" />
                          </svg>
                        ) : (
                          <svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor" aria-hidden="true">
                            <path d="M6 5h4v14H6V5zm8 0h4v14h-4V5z" />
                          </svg>
                        )}
                      </button>
                    )}
                    <button
                      type="button"
                      className={`${gameControlBtn} ${gameControlBtnStop}`}
                      onClick={handleMenuClick}
                      aria-label="Stop game"
                      title="Stop"
                    >
                      <svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor" aria-hidden="true">
                        <rect x="6" y="6" width="12" height="12" rx="1" />
                      </svg>
                    </button>
                  </div>
                </div>
              )}
              {!isDiscoverGame && !gameComplete && (
                <span className={gameHeaderTimerMobile} aria-live="off">
                  {formatElapsedTime(elapsedMs)}
                </span>
              )}
              {!isDiscoverGame && (
                <div
                  className={cn(gameHeaderStats, "max-md:justify-self-end")}
                  ref={gameHeaderStatsRef}
                >
                  <div className={scoreboard}>
                    <span className={scoreCorrect}>
                      <span className="max-md:hidden">correct: </span>
                      <span className="md:hidden" aria-hidden="true">
                        ✓{" "}
                      </span>
                      {displayedCorrect}/{totalRounds}
                    </span>
                    <span className={scoreIncorrect}>
                      <span className="max-md:hidden">incorrect: </span>
                      <span className="md:hidden" aria-hidden="true">
                        ✗{" "}
                      </span>
                      {wrongCount}/{totalRounds}
                    </span>
                  </div>
                  {!gameComplete && (
                    <div
                      className={cn(gameProgress, "md:hidden")}
                      role="progressbar"
                      aria-valuenow={queuePosition}
                      aria-valuemin={0}
                      aria-valuemax={totalRounds}
                      aria-label={`Game progress: ${queuePosition} of ${totalRounds}`}
                    >
                      <div
                        className={gameProgressFill}
                        style={{ width: `${queueProgress * 100}%` }}
                      />
                    </div>
                  )}
                </div>
              )}
            </div>
          </header>
          {(isOceaniaRegion || hasToken) && !gameComplete && (
            <div className={mapStage} ref={mapContainerRef}>
              <div className={mapOverlayStack}>
                {showMobilePrompt && (
                  <div ref={assignMobilePromptRef} className={gamePromptMobileFloat}>
                    {renderGamePrompt(gamePromptMobileCard, {
                      showFlagInPrompt: true,
                      compactInput: true,
                    })}
                  </div>
                )}
                {/* Learn card hosts its own toast under the question; map-stack
                    toast covers test mode + map-only learn continue steps. */}
                {(!learnEngineActive || learnMapOnlyContinue) && (
                  <div className={mapFeedbackAnchor}>
                    <MapFeedback
                      text={feedback.text}
                      type={feedback.type}
                      detail={feedback.detail}
                    />
                  </div>
                )}
                {/* Desktop: Continue sits directly under the feedback banner on
                    neighbor teach steps so it isn't lost at the bottom of a tall
                    map. Landlocked uses its own top column (below). Mobile keeps
                    the bottom Continue chrome. */}
                {learnEngineActive &&
                  learnMapOnlyContinue &&
                  !gameComplete &&
                  !learnLandlockedTopMessage &&
                  !learnMapContinueTopPrompt && (
                    <div className="pointer-events-none hidden w-full flex-col items-center gap-3 md:flex">
                      {currentLearnQuestion?.continueNote && (
                        <p className="pointer-events-none m-0 max-w-md rounded-xl border border-border bg-surface/95 px-4 py-3 text-center text-sm leading-snug text-text-muted shadow-xl backdrop-blur">
                          {currentLearnQuestion.continueNote}
                        </p>
                      )}
                      <button
                        type="button"
                        className={cn(primaryBtn, "pointer-events-auto max-w-xs shadow-xl")}
                        onClick={handleLearnContinue}
                        autoFocus
                      >
                        Continue
                      </button>
                    </div>
                  )}
              </div>
              <div className={mapStageFill}>
              {isOceaniaRegion ? (
                <PacificMap
                  activeCountries={mapFillCountries}
                  inactiveCountries={inactiveCountries}
                  countryColorMap={countryColorMap}
                  gameActive={mapInteractionEnabled}
                  level={mapLevel}
                  wrongCountryIds={mapWrongCountryIds}
                  flashWrongCountryIds={flashWrongCountryIds}
                  showColorCountryIds={mapShowColorCountryIds}
                  filledCountryIds={mapFilledCountryIds}
                  secondTryCountryIds={secondTryCountryIds}
                  correctCountryIds={mapCorrectCountryIds}
                  missedCountryIds={mapNeighborPaint.missedIds}
                  neighborWrongIds={mapNeighborPaint.wrongIds}
                  highlightTargetCountryId={highlightTargetCountryId}
                  highlightCountryId={mapHighlightCountryId}
                  highlightTone={learnHighlightTone}
                  flashSmallCountryId={flashSmallCountryId}
                  onCountryClick={mapCountryClickHandler}
                  onCountryHover={isDiscoverGame ? handleDiscoverCountryHover : undefined}
                  onRegisterMapProject={needsMapProjection ? registerMapProject : undefined}
                  onMapViewChange={needsMapProjection ? handleMapViewChange : undefined}
                  onMapMove={needsMapProjection ? handleMapMove : undefined}
                  mapControlsRef={pacificControlsRef}
                  forceShowSmallCountryCircles={tutorialOpen}
                  allowInactiveCountryClicks={allowInactiveCountryClicks}
                  mapNavigationEnabled={mapNavigationEnabled}
                  hideCountryBorders={hideCountryBorders}
                  allowEmptyMapClicks={allowEmptyMapClicks}
                />
              ) : (
                <MapboxMap
                  geojson={activeGeojson}
                  inactiveGeojson={inactiveGeojson}
                  smallCountriesGeojson={activeSmallCountriesGeojson}
                  gameActive={mapInteractionEnabled}
                  mapNavigationEnabled={mapNavigationEnabled}
                  level={mapLevel}
                  wrongCountryIds={mapWrongCountryIds}
                  flashWrongCountryIds={flashWrongCountryIds}
                  showColorCountryIds={mapShowColorCountryIds}
                  filledCountryIds={mapFilledCountryIds}
                  secondTryCountryIds={secondTryCountryIds}
                  correctCountryIds={mapCorrectCountryIds}
                  missedCountryIds={mapNeighborPaint.missedIds}
                  neighborWrongIds={mapNeighborPaint.wrongIds}
                  highlightTargetCountryId={highlightTargetCountryId}
                  highlightCountryId={mapHighlightCountryId}
                  highlightTone={learnHighlightTone}
                  flashSmallCountryId={flashSmallCountryId}
                  mapView={mapViewForRender}
                  forceShowSmallCountryCircles={tutorialOpen}
                  allowInactiveCountryClicks={allowInactiveCountryClicks}
                  hideCountryBorders={hideCountryBorders}
                  allowEmptyMapClicks={allowEmptyMapClicks}
                  onCountryClick={mapCountryClickHandler}
                  onCountryHover={isDiscoverGame ? handleDiscoverCountryHover : undefined}
                  onRegisterMapProject={needsMapProjection ? registerMapProject : undefined}
                  onMapViewChange={needsMapProjection ? handleMapViewChange : undefined}
                  onMapMove={needsMapProjection ? handleMapMove : undefined}
                />
              )}
              </div>
              {learnNeighborRevealActive && (
                <div className="pointer-events-none absolute inset-x-0 bottom-3 z-[4] flex justify-center px-4 max-md:bottom-[calc(4.5rem+env(safe-area-inset-bottom))]">
                  <NeighborTeachLegend
                    foundCount={mapNeighborPaint.foundIds.length}
                    missedCount={mapNeighborPaint.missedIds.length}
                    wrongCount={mapNeighborPaint.wrongIds.length}
                  />
                </div>
              )}
              {droppedShapeReveal && (
                <ShapeDropPlacement
                  rect={droppedShapeReveal.dropRect}
                  feature={
                    resolveLearnCountry(droppedShapeReveal.targetId).feature
                  }
                  countryId={droppedShapeReveal.targetId}
                  tone="wrong"
                />
              )}
              {distanceFeedback && (
                <DistanceRevealOverlay
                  from={distanceFeedback.from}
                  to={distanceFeedback.to}
                  label={distanceFeedback.label}
                  projectClient={projectClientPoint}
                  mapMoveHandlerRef={distanceOverlayMoveRef}
                  revision={mapViewRevision}
                />
              )}
              {gamePaused &&
                !gameComplete &&
                !isDiscoverGame &&
                !tutorialOpen &&
                !modeIntroOpen && (
                <button
                  type="button"
                  className={mapPauseOverlay}
                  onClick={handlePausedMapInteraction}
                  aria-label="Game paused. Click to resume."
                />
              )}
              {showFlagPrompt && (
                <div className={cn(flagCard, "max-md:hidden")}>
                  <FlagPrompt
                    iso2={targetCountry.iso2}
                    size="card"
                    alt={flagPromptAlt}
                  />
                </div>
              )}
              {showLearnMorePanel && (
                <MapCountryInfoPanels
                  panelRef={learnMorePanelRef}
                  country={targetCountry}
                  allCountries={allCountries}
                  mode={session.mode}
                  level={session.level}
                  revealMode={isDiscoverGame || revealMode}
                  isDiscover={isDiscoverGame}
                  open={learnMorePanelOpen}
                  onToggle={toggleLearnMorePanel}
                  onClose={closeInfoPanels}
                />
              )}
              {isDiscoverGame && (
                <DiscoverCountrySheet
                  country={targetCountry}
                  open={discoverCountrySheetOpen}
                  onClose={closeDiscoverCountrySheet}
                />
              )}
              {learnEngineActive &&
                currentLearnQuestion &&
                !gameComplete &&
                !learnMapOnlyContinue &&
                !modeIntroOpen &&
                !tutorialOpen && (
                <LearnRoundOverlay
                  question={currentLearnQuestion}
                  variant={learnUsesMap ? "top" : "center"}
                  onAnswer={handleLearnAnswer}
                  onSelectFeedback={handleLearnSelectFeedback}
                  resolveCountry={resolveLearnCountry}
                  lookupCountryByName={lookupLearnCountryByName}
                  speedBaselineMs={null}
                  awaitingContinue={learnAwaitingContinue}
                  continueMessage={learnContinueMessage}
                  continueLabel="Continue"
                  onContinue={handleLearnContinue}
                  awaitingRetry={learnAwaitingRetry}
                  retryMessage={learnRetryMessage}
                  onTryAgain={handleLearnTryAgain}
                  feedbackText={feedback.text || null}
                  feedbackType={feedback.type || null}
                  feedbackDetail={feedback.detail || null}
                  emaScore={
                    learnMasteryAfterRef.current.get(
                      currentLearnQuestion.countryId
                    ) ??
                    learnMasteryBeforeRef.current.get(
                      currentLearnQuestion.countryId
                    ) ??
                    null
                  }
                  onMapClickReady={(emit) => {
                    learnMapEmitRef.current = emit;
                  }}
                  onShapeDropReady={(emit) => {
                    learnMapEmitRef.current = emit;
                  }}
                  onShapeDropPoint={handleLearnShapeDrop}
                  getMapShapeRect={getShapeDropMapRect}
                  mapViewRevision={mapViewRevision}
                />
              )}
              {learnEngineActive && learnMapOnlyContinue && !gameComplete && (
                <>
                  {learnLandlockedTopMessage && (
                    <div className="pointer-events-none absolute inset-x-0 top-0 z-30 flex flex-col items-center gap-3 px-3 pt-3">
                      <p className="m-0 max-w-md rounded-xl border border-amber-300/45 bg-gradient-to-br from-amber-900/95 to-orange-800/90 px-4 py-3 text-center text-sm font-semibold leading-snug text-amber-50 shadow-[0_10px_40px_rgba(245,158,11,0.28),0_0_0_1px_rgba(255,255,255,0.06)_inset] backdrop-blur">
                        {learnLandlockedTopMessage}
                        {learnLandlockedTopSubtext && (
                          <span className="mt-1 block text-xs font-medium leading-snug text-amber-100/85">
                            {learnLandlockedTopSubtext}
                          </span>
                        )}
                      </p>
                      {/* Desktop: Continue directly under the landlocked banner. */}
                      <div className="hidden w-full flex-col items-center gap-3 md:flex">
                        {currentLearnQuestion?.continueNote && (
                          <p className="pointer-events-none m-0 max-w-md rounded-xl border border-border bg-surface/95 px-4 py-3 text-center text-sm leading-snug text-text-muted shadow-xl backdrop-blur">
                            {currentLearnQuestion.continueNote}
                          </p>
                        )}
                        <button
                          type="button"
                          className={cn(primaryBtn, "pointer-events-auto max-w-xs shadow-xl")}
                          onClick={handleLearnContinue}
                          autoFocus
                        >
                          Continue
                        </button>
                      </div>
                    </div>
                  )}
                  {learnMapContinueTopPrompt && (
                    <div className="pointer-events-none absolute inset-x-0 top-0 z-30 flex justify-center px-3 pt-3">
                      <div className="flex max-w-lg items-center gap-2.5 rounded-xl border border-border bg-surface/95 py-2 pl-4 pr-2 shadow-xl backdrop-blur">
                        <p className="m-0 min-w-0 flex-1 text-center text-base font-semibold leading-snug text-text">
                          {learnMapContinueTopPrompt}
                        </p>
                        <button
                          type="button"
                          className={cn(
                            "pointer-events-auto flex h-10 w-10 shrink-0 items-center justify-center rounded-full border-0 text-white",
                            "cursor-pointer bg-[image:var(--accent-gradient)] shadow-[var(--shadow-accent)]",
                            "transition-[transform,box-shadow,background] duration-150 ease-out",
                            "enabled:hover:-translate-y-px enabled:hover:bg-[image:var(--accent-gradient-hover)]",
                            "enabled:active:translate-y-0",
                            focusRing
                          )}
                          onClick={handleLearnContinue}
                          aria-label="Continue"
                          autoFocus
                        >
                          <svg
                            viewBox="0 0 24 24"
                            width="20"
                            height="20"
                            fill="none"
                            aria-hidden="true"
                          >
                            <path
                              d="M5 12h12M13 6l6 6-6 6"
                              stroke="currentColor"
                              strokeWidth="2.25"
                              strokeLinecap="round"
                              strokeLinejoin="round"
                            />
                          </svg>
                        </button>
                      </div>
                    </div>
                  )}
                  {/* Mobile bottom Continue (desktop uses the top placements above). */}
                  {(currentLearnQuestion?.continueNote ||
                    !learnMapContinueTopPrompt) && (
                    <div className="pointer-events-none absolute inset-x-0 bottom-0 z-30 flex flex-col items-center gap-3 px-3 pb-[max(1rem,env(safe-area-inset-bottom))] pt-6 md:hidden">
                      {currentLearnQuestion?.continueNote && (
                        <p className="pointer-events-none m-0 max-w-md rounded-xl border border-border bg-surface/95 px-4 py-3 text-center text-sm leading-snug text-text-muted shadow-xl backdrop-blur">
                          {currentLearnQuestion.continueNote}
                        </p>
                      )}
                      {!learnMapContinueTopPrompt && (
                        <button
                          type="button"
                          className={cn(primaryBtn, "pointer-events-auto max-w-xs shadow-xl")}
                          onClick={handleLearnContinue}
                          autoFocus
                        >
                          Continue
                        </button>
                      )}
                    </div>
                  )}
                </>
              )}
              {(isDiscoverGame || hasLearnMapLabels) && (
                <div className={droppedShapeReveal ? "relative z-[5]" : undefined}>
                <DiscoverMapLabels
                  mapContainerRef={mapContainerRef}
                  headerAnchorRef={discoverHeaderAnchorRef}
                  mobileAnchorRef={discoverMobileAnchorRef}
                  labelsById={isDiscoverGame ? discoverLabelsById : learnMapLabelsById}
                  animatingLabel={isDiscoverGame ? discoverAnimatingLabel : null}
                  countriesById={
                    isDiscoverGame ? activeCountriesById : learnLabelCountriesById
                  }
                  projectCountry={projectCountry}
                  projectDiscoverAnchor={projectDiscoverAnchor}
                  projectCountryBounds={projectCountryBounds}
                  getDiscoverLabelScale={getDiscoverLabelScale}
                  mapViewRevision={mapViewRevision}
                  mapMoveHandlerRef={discoverMapMoveHandlerRef}
                  hoveredCountryId={isDiscoverGame ? discoverHoveredCountryId : null}
                  learnMorePanelRef={learnMorePanelRef}
                  learnMorePanelActive={Boolean(
                    showLearnMorePanel && learnMorePanelOpen
                  )}
                  onLabelLanded={handleDiscoverLabelLanded}
                />
                </div>
              )}
            </div>
          )}
          <GameCompleteModal
            open={gameComplete}
            score={displayedCorrect}
            rightCount={displayedCorrect}
            wrongCount={wrongCount}
            total={totalRounds}
            mode={session.mode}
            region={session.region}
            level={session.level}
            modeLabel={modeLabel}
            regionLabel={regionLabel}
            levelLabel={levelLabel}
            totalElapsedMs={finalElapsedMs}
            isReview={session.review}
            isLearning={isLearningGame}
            isGo={isGoGame}
            learnSummary={learnSummary}
            milestoneStats={milestoneStats}
            graduatedCountryNames={newlyGraduatedNames}
            guestSyncState={guestSyncState}
            canReviewIncorrect={isTestGame && !session.review && wrongCount > 0}
            onReviewIncorrect={handleReviewIncorrect}
            onPlayAgain={handlePlayAgain}
            onBackToMenu={handleBackToMenu}
          />
          <IdlePromptModal open={idlePromptOpen} onContinue={handleIdleContinue} />
          <DiscoverTerritoryModal
            open={Boolean(discoverTerritoryNote)}
            note={discoverTerritoryNote}
            onClose={closeDiscoverTerritoryNote}
          />
          <GameModeIntro
            open={modeIntroOpen}
            title={modeIntro.title}
            paragraphs={modeIntro.paragraphs}
            onClose={closeModeIntro}
          />
          <GameTutorial
            open={tutorialOpen}
            steps={tutorialSteps}
            targets={tutorialTargetRefs}
            isMobile={isMobile}
            onClose={closeGameTutorial}
            onStepChange={(step) => setTutorialStepId(step?.id ?? null)}
          />
          {showResumeConfirm && (
            <div className={modalOverlay}>
              <div
                ref={resumeDialogRef}
                className={modalCard}
                role="dialog"
                aria-modal="true"
                aria-labelledby="resume-confirm-title"
              >
                <h2 id="resume-confirm-title" className={modalTitle}>
                  Resume game?
                </h2>
                <p className={modalSubtitle}>
                  The game is paused. Do you want to resume?
                </p>
                <div className={modalActions}>
                  <button type="button" className={primaryBtn} onClick={handleResumeGame}>
                    Resume
                  </button>
                  <button
                    type="button"
                    className={secondaryBtn}
                    onClick={() => setShowResumeConfirm(false)}
                  >
                    Stay paused
                  </button>
                </div>
              </div>
            </div>
          )}
          {showMenuConfirm && (
            <div className={modalOverlay}>
              <div
                ref={menuDialogRef}
                className={modalCard}
                role="dialog"
                aria-modal="true"
                aria-labelledby="menu-confirm-title"
              >
                <h2 id="menu-confirm-title" className={modalTitle}>
                  Leave this game?
                </h2>
                <p className={modalSubtitle}>
                  {learnEngineActive
                    ? "Your Learn session will be saved. You can pick up where you left off."
                    : leaveConfirmUrl
                      ? "Are you sure you want to leave this game? Your progress in this game will be lost."
                      : isDiscoverGame
                        ? "Jump into a Find it · Level 1 quiz, keep exploring, or return to the menu."
                        : "Are you sure you want to go back to menu? Your progress in this game will be lost."}
                </p>
                <div className={modalActions}>
                  {isDiscoverGame && !leaveConfirmUrl && (
                    <button
                      type="button"
                      className={primaryBtn}
                      onClick={handleDiscoverStartTest}
                    >
                      Ready to test yourself?
                    </button>
                  )}
                  <button
                    type="button"
                    className={
                      isDiscoverGame && !leaveConfirmUrl ? secondaryBtn : primaryBtn
                    }
                    onClick={handleConfirmLeave}
                  >
                    {learnEngineActive
                      ? leaveConfirmUrl
                        ? "Save and go back"
                        : "Save and go to menu"
                      : leaveConfirmUrl
                        ? "Yes, go back"
                        : "Yes, go to menu"}
                  </button>
                  <button
                    type="button"
                    className={secondaryBtn}
                    onClick={dismissMenuConfirm}
                  >
                    Keep playing
                  </button>
                </div>
              </div>
            </div>
          )}
          {discoverCompleteModalOpen && (
            <DiscoverCompleteModal
              open={discoverCompleteModalOpen}
              countryCount={activeCountries.length}
              regionLabel={regionLabel}
              modeLabel={modeLabel}
              testLevelLabel={getLevelLabel(GAME_LEVELS.FIND_FILL)}
              onKeepDiscovering={handleKeepDiscovering}
              onStartTest={handleDiscoverStartTest}
            />
          )}
        </>
      )}
      <UpgradeModal
        open={upgradeModal.open}
        cap={upgradeModal.cap}
        onClose={() => setUpgradeModal({ open: false, cap: null })}
      />
    </div>
  );
}
