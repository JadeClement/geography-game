"use client";

import { useSession } from "next-auth/react";
import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import AuthModal from "@/components/AuthModal";
import RegionMapPicker from "@/components/RegionMapPicker";
import StartBackButton from "@/components/StartBackButton";
import SpaceBackground from "@/components/SpaceBackground";
import SpinningGlobe from "@/components/SpinningGlobe";
import { GAME_TYPES } from "@/lib/gameTypes";
import { LEVEL_SECTIONS } from "@/lib/levels";
import { GAME_MODES, REGIONS, getModeLabel } from "@/lib/regions";
import {
  DEFAULT_LEARN_LEVEL,
  START_STEPS,
  buildStartScreenUrl,
  normalizeStartScreenRoute,
  parseStartScreenSearchParams,
} from "@/lib/startNavigation";
import { cn } from "@/lib/cn";
import { fetchLearnQuota, openBillingPortal, startCheckout } from "@/lib/billingClient";
import { buildHomeGreeting } from "@/lib/homeGreeting";
import {
  formatSavedLearnResumeLabel,
  getSavedLearnSession,
} from "@/lib/savedLearnSession";
import {
  DEFAULT_LEARN_SESSION_SIZE,
  formatLearnSessionSizeLabel,
  getLearnSessionSize,
  subscribeLearnSessionSize,
} from "@/lib/learnSessionSize";
import {
  choiceBtnLevel,
  choiceBtnLevelDesc,
  choiceBtnLevelTitle,
  exploreBtn,
  exploreBtnDesc,
  gameTypeBtnDiscover,
  gameTypeBtnLearn,
  gameTypeBtnTest,
  goBtn,
  goBtnIcon,
  goBtnLabel,
  goBtnSub,
  startBrandSubtitle,
  startGameTypeList,
  startHeroTitleGroup,
  startHomeActions,
  startHomeGreeting,
  startLevelList,
  startLevelBtn,
  startLevelNote,
  startLevelSection,
  startLevelSectionDesc,
  startLevelSectionHeader,
  startLevelSectionList,
  startLevelSections,
  startLevelSectionTitle,
  startMessageError,
  startModeBtn,
  startModeRow,
  startRow,
  startScreen,
  startScreenContent,
  startScreenExplore,
  startScreenSub,
  startScreenWithGlobe,
  startSection,
  startExploreSection,
  startSectionWide,
  startStepHeader,
  startSubtitle,
  startTitle,
  startTitleGlobe,
  linkBtn,
} from "@/lib/ui";

function formatLearnQuotaLabel({ sessionsRemaining }) {
  if (sessionsRemaining === 0) return "No free Learn sessions left today";
  return `${sessionsRemaining} free Learn session${sessionsRemaining === 1 ? "" : "s"} left today`;
}

function StartStepHeader({ title, subtitle }) {
  return (
    <div className={startStepHeader}>
      <h1 className={startTitle}>{title}</h1>
      {subtitle && <p className={startSubtitle}>{subtitle}</p>}
    </div>
  );
}

export default function StartScreen({ onStart, gameReady = false, countries = [] }) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { data: session, status } = useSession();
  const [authOpen, setAuthOpen] = useState(false);
  const [authPendingLearn, setAuthPendingLearn] = useState(false);
  const [starting, setStarting] = useState(false);
  const [learnStartError, setLearnStartError] = useState(null);
  const [savedLearnPreview, setSavedLearnPreview] = useState(null);
  const [learnSessionSize, setLearnSessionSize] = useState(DEFAULT_LEARN_SESSION_SIZE);
  const [exploreMode, setExploreMode] = useState(null);
  const [exploreRegion, setExploreRegion] = useState(null);
  const [homeGreeting, setHomeGreeting] = useState(null);
  const [learnQuota, setLearnQuota] = useState(null);
  const [billingBusy, setBillingBusy] = useState(false);

  const route = normalizeStartScreenRoute(parseStartScreenSearchParams(searchParams));
  const { step, mode: selectedMode, region: selectedRegion } = route;

  const signedIn = status === "authenticated" && session?.user;

  useEffect(() => {
    if (!signedIn) {
      setHomeGreeting(null);
      return;
    }
    setHomeGreeting(buildHomeGreeting(session.user));
  }, [signedIn, session?.user?.name, session?.user?.username]);

  useEffect(() => {
    if (!signedIn || !session?.user?.id || !selectedMode || !selectedRegion) {
      setSavedLearnPreview(null);
      return;
    }
    setSavedLearnPreview(
      getSavedLearnSession({
        userId: session.user.id,
        mode: selectedMode,
        region: selectedRegion,
      })
    );
  }, [signedIn, session?.user?.id, selectedMode, selectedRegion, step]);

  // Learn quota badge: fetched once each time the Learn entry step is shown.
  // Display only — the server decides allowed/not-allowed on session start.
  useEffect(() => {
    if (step !== START_STEPS.CHOOSE_TYPE || !signedIn) {
      setLearnQuota(null);
      return;
    }
    let cancelled = false;
    fetchLearnQuota()
      .then((quota) => {
        if (!cancelled) setLearnQuota(quota);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [step, signedIn]);

  useEffect(() => {
    const syncSize = () => setLearnSessionSize(getLearnSessionSize());
    syncSize();
    return subscribeLearnSessionSize(syncSize);
  }, []);

  const navigate = useCallback(
    (next, { replace = false } = {}) => {
      const url = buildStartScreenUrl(next);
      if (replace) router.replace(url);
      else router.push(url);
    },
    [router]
  );

  const goBack = () => router.back();

  const goBackToExplore = () => {
    navigate({ step: START_STEPS.EXPLORE }, { replace: true });
  };

  useEffect(() => {
    const parsed = parseStartScreenSearchParams(searchParams);
    const normalized = normalizeStartScreenRoute(parsed);
    const parsedUrl = buildStartScreenUrl(parsed);
    const normalizedUrl = buildStartScreenUrl(normalized);
    if (parsedUrl !== normalizedUrl) {
      router.replace(normalizedUrl);
    }
  }, [searchParams, router]);

  useEffect(() => {
    if (step !== START_STEPS.EXPLORE) return;
    setExploreMode(null);
    setExploreRegion(null);
  }, [step]);

  const handleGo = () => {
    if (!gameReady || starting) return;
    navigate({ step: START_STEPS.GO_REGION });
  };

  const handleGoRegionSelect = async (regionId) => {
    if (!gameReady || starting) return;
    setStarting(true);
    try {
      await onStart({ go: true, region: regionId });
    } finally {
      setStarting(false);
    }
  };

  const handleTestStart = (level) => {
    if (selectedMode && selectedRegion && gameReady) {
      onStart({
        gameType: GAME_TYPES.TEST,
        mode: selectedMode,
        region: selectedRegion,
        level,
      });
    }
  };

  const handleDiscoverStart = () => {
    if (selectedMode && selectedRegion && gameReady) {
      onStart({
        gameType: GAME_TYPES.DISCOVER,
        mode: selectedMode,
        region: selectedRegion,
      });
    }
  };

  const startLearningSession = async ({ fresh = false } = {}) => {
    if (!selectedMode || !selectedRegion || !gameReady || starting) return;

    setLearnStartError(null);
    setStarting(true);
    try {
      const result = await onStart({
        gameType: GAME_TYPES.LEARNING,
        mode: selectedMode,
        region: selectedRegion,
        level: DEFAULT_LEARN_LEVEL,
        fresh,
      });
      if (result?.ok === false) {
        if (result.reason === "quota") {
          // GeographyGame shows the upgrade modal; just sync the badge.
          setLearnQuota((prev) => ({ ...prev, ...result.quota }));
        } else if (result.reason === "auth") {
          setAuthPendingLearn(true);
          setAuthOpen(true);
        } else {
          setLearnStartError(
            result.message || "Could not start learning session. Please try again."
          );
        }
      }
    } finally {
      setStarting(false);
    }
  };

  const handleBillingAction = async (action) => {
    if (billingBusy) return;
    setLearnStartError(null);
    setBillingBusy(true);
    try {
      await action();
    } catch (error) {
      setLearnStartError(error.message);
      setBillingBusy(false);
    }
  };

  const handleModeSelect = (mode) => {
    if (!exploreRegion) return;
    setExploreMode(mode);
    navigate({
      step: START_STEPS.CHOOSE_TYPE,
      mode,
      region: exploreRegion,
    });
  };

  const handleRegionSelect = (regionId) => {
    setExploreRegion(regionId);
  };

  const getSectionSubtitle = (section) => {
    if (selectedMode === GAME_MODES.FLAGS) {
      if (section.id === "find") {
        return "Given a flag, click the country on the map.";
      }
      if (section.id === "name") {
        return "Given a flag, type the country's name.";
      }
    }
    return section.subtitle;
  };

  if (step === START_STEPS.LEVEL) {
    return (
      <div className={cn(startScreen, startScreenSub)}>
        <StartBackButton onClick={goBack} />
        <StartStepHeader
          title="Choose a level"
          subtitle={`Test · ${getModeLabel(selectedMode)} · ${
            REGIONS.find((region) => region.id === selectedRegion)?.label
          }`}
        />

        <div className={startLevelSections}>
          {LEVEL_SECTIONS.map((section) => (
            <div key={section.id} className={startLevelSection}>
              <div className={startLevelSectionHeader}>
                <h2 className={startLevelSectionTitle}>{section.title}</h2>
                {getSectionSubtitle(section) && (
                  <p className={startLevelSectionDesc}>{getSectionSubtitle(section)}</p>
                )}
              </div>
              <div className={cn(startSection, startLevelSectionList, startLevelList)}>
                {section.levels.map((option) => (
                  <button
                    key={option.level}
                    type="button"
                    className={cn(
                      choiceBtnLevel({ disabled: !gameReady }),
                      startLevelBtn,
                    )}
                    disabled={!gameReady}
                    onClick={() => handleTestStart(option.level)}
                  >
                    <span className={choiceBtnLevelTitle}>{option.title}</span>
                    <span className={choiceBtnLevelDesc}>{option.description}</span>
                  </button>
                ))}
              </div>
            </div>
          ))}
        </div>

        <p className={startLevelNote}>
          The harder the level, the faster a first-try correct answer raises your
          mastery. Misses cost the same at every level.
        </p>
      </div>
    );
  }

  if (step === START_STEPS.CHOOSE_TYPE) {
    const regionLabel = REGIONS.find((region) => region.id === selectedRegion)?.label;

    const handleLearnSelect = () => {
      if (!signedIn) {
        setAuthPendingLearn(true);
        setAuthOpen(true);
        return;
      }
      startLearningSession();
    };

    const handleAuthClose = () => {
      setAuthOpen(false);
      setAuthPendingLearn(false);
    };

    const handleAuthSuccess = () => {
      if (authPendingLearn && selectedMode && selectedRegion) {
        startLearningSession();
      }
      setAuthPendingLearn(false);
    };

    return (
      <div className={cn(startScreen, startScreenSub)}>
        <StartBackButton onClick={goBackToExplore} />
        <StartStepHeader
          title="Discover, Test, or Learn?"
          subtitle={`${getModeLabel(selectedMode)} · ${regionLabel}`}
        />

        <div className={cn(startSection, startGameTypeList)}>
          <button
            type="button"
            className={choiceBtnLevel({ disabled: !gameReady, className: gameTypeBtnDiscover })}
            disabled={!gameReady}
            onClick={handleDiscoverStart}
          >
            <span className={choiceBtnLevelTitle}>Discover</span>
            <span className={choiceBtnLevelDesc}>Tap countries to see their names. No score.</span>
          </button>
          <button
            type="button"
            className={choiceBtnLevel({ className: gameTypeBtnTest })}
            onClick={() => {
              navigate({
                step: START_STEPS.LEVEL,
                mode: selectedMode,
                region: selectedRegion,
                gameType: GAME_TYPES.TEST,
              });
            }}
          >
            <span className={choiceBtnLevelTitle}>Test</span>
            <span className={choiceBtnLevelDesc}>
              Full quiz — track mastery for every country.
            </span>
          </button>
          <div className="flex w-full flex-col items-center gap-2">
            <button
              type="button"
              className={choiceBtnLevel({
                disabled: !gameReady || starting,
                className: cn(gameTypeBtnLearn, "w-full"),
              })}
              disabled={!gameReady || starting}
              onClick={handleLearnSelect}
            >
              <span className={choiceBtnLevelTitle}>Learn</span>
              <span className={choiceBtnLevelDesc}>
                {starting
                  ? "Starting…"
                  : formatSavedLearnResumeLabel(savedLearnPreview) ??
                    formatLearnSessionSizeLabel(learnSessionSize)}
              </span>
            </button>
            {savedLearnPreview && !starting && (
              <button
                type="button"
                className={cn(linkBtn, "text-sm text-text-muted")}
                disabled={!gameReady}
                onClick={() => startLearningSession({ fresh: true })}
              >
                Start over
              </button>
            )}
            {learnQuota && !learnQuota.isPremium && (
              <p className="m-0 text-center text-sm text-text-muted">
                {formatLearnQuotaLabel(learnQuota)}
                {" · "}
                <button
                  type="button"
                  className={cn(linkBtn, "text-sm")}
                  disabled={billingBusy}
                  onClick={() => handleBillingAction(startCheckout)}
                >
                  {billingBusy ? "Opening checkout…" : "Get unlimited with Learn+"}
                </button>
              </p>
            )}
            {learnQuota?.isPremium && learnQuota.accessSource !== "comp" && (
              <button
                type="button"
                className={cn(linkBtn, "text-sm text-text-muted")}
                disabled={billingBusy}
                onClick={() => handleBillingAction(openBillingPortal)}
              >
                {billingBusy ? "Opening…" : "Manage subscription"}
              </button>
            )}
          </div>
        </div>

        {learnStartError && (
          <div className={startMessageError()}>
            <p>{learnStartError}</p>
          </div>
        )}

        <AuthModal
          open={authOpen}
          onClose={handleAuthClose}
          onSuccess={handleAuthSuccess}
          signInSubtitle="Please sign in to use Learn."
        />
      </div>
    );
  }

  if (step === START_STEPS.GO_REGION) {
    return (
      <div className={cn(startScreen, startScreenSub, startScreenExplore)}>
        <StartBackButton onClick={() => navigate({ step: START_STEPS.HOME }, { replace: true })} />
        <StartStepHeader
          title="Pick a region"
          subtitle="10 countries from your learning list in this region."
        />

        <div className={startExploreSection}>
          {starting && <p className={startSubtitle}>Starting…</p>}
          <RegionMapPicker
            countries={countries}
            selectedRegion={null}
            onSelect={handleGoRegionSelect}
            disabled={!gameReady || starting}
          />
        </div>
      </div>
    );
  }

  if (step === START_STEPS.EXPLORE) {
    return (
      <div className={cn(startScreen, startScreenSub, startScreenExplore)}>
        <StartBackButton
          onClick={
            exploreRegion
              ? () => {
                  setExploreMode(null);
                  setExploreRegion(null);
                }
              : goBack
          }
        />
        <StartStepHeader
          title="Explore"
          subtitle={
            exploreRegion
              ? "Choose Countries, Capitals, or Flags."
              : "Pick a region on the map."
          }
        />

        <div className={startExploreSection}>
          {exploreRegion && (
            <div className={cn(startRow, startModeRow, "start-mode-row-enter mx-auto w-full max-w-xl")}>
              <button
                type="button"
                className={startModeBtn({ selected: exploreMode === GAME_MODES.COUNTRIES })}
                onClick={() => handleModeSelect(GAME_MODES.COUNTRIES)}
              >
                Countries
              </button>
              <button
                type="button"
                className={startModeBtn({ selected: exploreMode === GAME_MODES.CAPITALS })}
                onClick={() => handleModeSelect(GAME_MODES.CAPITALS)}
              >
                Capitals
              </button>
              <button
                type="button"
                className={startModeBtn({ selected: exploreMode === GAME_MODES.FLAGS })}
                onClick={() => handleModeSelect(GAME_MODES.FLAGS)}
              >
                Flags
              </button>
            </div>
          )}

          <RegionMapPicker
            countries={countries}
            selectedRegion={exploreRegion}
            onSelect={handleRegionSelect}
          />
        </div>
      </div>
    );
  }

  return (
    <div className={cn(startScreen, startScreenWithGlobe)}>
      <SpaceBackground />
      {homeGreeting && <p className={startHomeGreeting}>{homeGreeting}</p>}
      <div className={startScreenContent}>
        <div className="start-hero-wrap">
          <div className="start-hero-stage">
            <SpinningGlobe />
          </div>
          <div className={startHeroTitleGroup}>
            <h1 className={startTitleGlobe}>Worldly</h1>
            <p className={cn(startSubtitle, startBrandSubtitle)}>learning geography</p>
          </div>
        </div>

        <div className={startHomeActions}>
          <button
            type="button"
            className={goBtn}
            disabled={!gameReady || starting}
            onClick={handleGo}
          >
            <span className={goBtnIcon} aria-hidden="true">
              <svg viewBox="0 0 24 24" width="32" height="32" fill="currentColor">
                <path d="M8 5v14l11-7z" />
              </svg>
            </span>
            <span className={goBtnLabel}>{starting ? "Starting…" : "Go!"}</span>
            <span className={goBtnSub}>Learn 10 countries today.</span>
          </button>

          <button
            type="button"
            className={choiceBtnLevel({ className: exploreBtn })}
            onClick={() => navigate({ step: START_STEPS.EXPLORE })}
          >
            <span className={choiceBtnLevelTitle}>Explore</span>
            <span className={exploreBtnDesc}>
              Choose countries, capitals, or flags by region.
            </span>
          </button>
        </div>
      </div>
    </div>
  );
}
