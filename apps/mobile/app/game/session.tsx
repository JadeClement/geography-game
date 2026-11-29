import { router, useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { DEFAULT_LEARN_LEVEL, DEFAULT_LEARN_SESSION_SIZE } from "@worldly/constants";
import { buildFullRegionLearningQueue } from "@worldly/core/learning";
import { buildLearnSession } from "@worldly/core/learn/sessionSequencer";
import { buildLearnStatPayload } from "@worldly/core/learn/emaIntegration";
import { buildDomainMasteryMap, getOverallMastery } from "@worldly/core/learn/domainMastery";
import { selectLearnFact } from "@worldly/core/learn/factSelection";
import { normalizeName } from "@worldly/core/nameUtils";
import { BinaryChoice } from "../../components/game/BinaryChoice";
import { CountrySilhouette } from "../../components/game/CountrySilhouette";
import { FactModal } from "../../components/game/FactModal";
import { MultipleChoice } from "../../components/game/MultipleChoice";
import { SessionHeader } from "../../components/game/SessionHeader";
import { SessionMap } from "../../components/game/SessionMap";
import {
  PauseOverlay,
  StopConfirmOverlay,
} from "../../components/game/SessionOverlays";
import { YesNo } from "../../components/game/YesNo";
import { Button } from "../../components/ui/Button";
import { NotificationPermissionPrompt } from "../../components/ui/NotificationPermissionPrompt";
import { StreakMilestoneOverlay } from "../../components/ui/StreakMilestoneOverlay";
import { Colors, Font, Radius, Spacing } from "../../constants/theme";
import { api } from "../../lib/api";
import { playPronunciation } from "../../lib/audio/pronunciation";
import { useGameTimer } from "../../lib/game/useGameTimer";
import { haptics } from "../../lib/haptics";
import {
  enableNotificationsFromUser,
  getPermissionStatus,
  registerPushIfPermitted,
} from "../../lib/notifications/setup";
import { soundManager } from "../../lib/sound";
import {
  getCountriesFromCache,
  getMeta,
  getSeenFactsForCountry,
  markFactSeen,
  recordPendingAnswer,
  setMeta,
} from "../../lib/storage/db";
import { writeWidgetData } from "../../lib/storage/widgetData";
import { useSettingsStore } from "../../store/settingsStore";

const STREAK_MILESTONES = [7, 14, 30, 60, 100, 365];

function questionNeedsMap(q: any) {
  if (!q) return false;
  const mapConfig = q.mapConfig;
  return (
    q.answerType === "map_click" ||
    mapConfig?.display === "highlight" ||
    mapConfig?.display === "blank" ||
    mapConfig?.display === "borderless"
  );
}

export default function GameSessionScreen() {
  const params = useLocalSearchParams<{
    mode?: string;
    region?: string;
    gameType?: string;
    level?: string;
    source?: string;
  }>();

  const mode = params.mode || "countries";
  const region = params.region || "world";
  const gameType = params.gameType || "learning";
  const level = params.level || DEFAULT_LEARN_LEVEL;
  const isGo = params.source === "go";

  const preferredVoice = useSettingsStore((s) => s.preferredVoice);
  const soundEnabled = useSettingsStore((s) => s.soundEnabled);
  const setSoundEnabled = useSettingsStore((s) => s.setSoundEnabled);

  const [loading, setLoading] = useState(true);
  const [questions, setQuestions] = useState<any[]>([]);
  const [index, setIndex] = useState(0);
  const [countriesById, setCountriesById] = useState<Map<string, any>>(
    new Map()
  );
  const [text, setText] = useState("");
  const [feedback, setFeedback] = useState<string | null>(null);
  const [highlightId, setHighlightId] = useState<string | null>(null);
  const [wrongId, setWrongId] = useState<string | null>(null);
  const [fact, setFact] = useState<any>(null);
  const [startedAt, setStartedAt] = useState(Date.now());
  const [showNotifPrompt, setShowNotifPrompt] = useState(false);
  const [milestoneDays, setMilestoneDays] = useState<number | null>(null);
  const [pendingFinish, setPendingFinish] = useState(false);
  const [streakAtStart, setStreakAtStart] = useState(0);
  const [correctCount, setCorrectCount] = useState(0);
  const [wrongCount, setWrongCount] = useState(0);
  const [paused, setPaused] = useState(false);
  const [confirmStop, setConfirmStop] = useState(false);

  const current = questions[index];
  const timerRunning =
    !loading && questions.length > 0 && !paused && !pendingFinish;
  const {
    elapsedMs,
    pause: pauseTimer,
    resume: resumeTimer,
    start: startTimer,
  } = useGameTimer(timerRunning);

  useEffect(() => {
    soundManager.load().catch(() => {});
    return () => {
      soundManager.unload().catch(() => {});
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const [countries, mastery, streak] = await Promise.all([
          getCountriesFromCache(),
          api
            .getAllMastery()
            .catch(() => ({
              mastery: { countries: [], capitals: [], flags: [] },
            })),
          api.getStreak().catch(() => ({ currentStreak: 0 })),
        ]);
        if (cancelled) return;

        setStreakAtStart(Number(streak?.currentStreak) || 0);

        const byId = new Map(countries.map((c) => [c.id || c.iso3, c]));
        setCountriesById(byId);

        const regionCountries =
          region === "world"
            ? countries
            : countries.filter((c) => c.region === region);

        const masteryRows = mastery.mastery?.[mode] || [];
        const domainMap = buildDomainMasteryMap(masteryRows);
        const masteryById = new Map(
          regionCountries.map((c) => {
            const id = c.id || c.iso3;
            return [id, getOverallMastery(domainMap, id)];
          })
        );
        const recencyById = new Map();
        for (const row of masteryRows) {
          const prev = recencyById.get(row.countryId);
          const rowAttempt = row.lastAttemptAt
            ? new Date(row.lastAttemptAt).getTime()
            : 0;
          const prevAttempt = prev?.lastAttemptAt
            ? new Date(prev.lastAttemptAt).getTime()
            : 0;
          if (!prev || rowAttempt >= prevAttempt) {
            recencyById.set(row.countryId, {
              lastAttemptAt: row.lastAttemptAt ?? null,
              lastOutcome: row.lastOutcome ?? null,
            });
          }
        }

        if (gameType === "learning") {
          const queueIds = buildFullRegionLearningQueue(
            regionCountries.map((c) => c.id || c.iso3),
            masteryById,
            recencyById,
            DEFAULT_LEARN_SESSION_SIZE
          );
          const queued = queueIds
            .map((id) => byId.get(id))
            .filter(Boolean);
          const { questions: built } = buildLearnSession({
            countries: queued,
            category: mode,
            allCountries: countries,
            masteryStats: masteryRows,
          });
          setQuestions(built);
        } else {
          const shuffled = [...regionCountries].sort(() => Math.random() - 0.5);
          setQuestions(
            shuffled.slice(0, 15).map((c) => ({
              id: `${c.id}-test`,
              type: "blank_map_click",
              tier: "tier_1",
              countryId: c.id,
              prompt: `Find ${c.name}`,
              answerType: "map_click",
              correctAnswer: c.id,
              clueEligible: false,
            }))
          );
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
          setStartedAt(Date.now());
          startTimer();
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [gameType, mode, region, startTimer]);

  const finishSession = useCallback(async () => {
    setPendingFinish(true);

    const previousGo = Number((await getMeta("go_sessions_completed")) || "0");
    let completed = Number(
      (await getMeta("practice_sessions_completed")) || String(previousGo)
    );
    completed += 1;
    await setMeta("practice_sessions_completed", String(completed));
    if (isGo) {
      await setMeta("go_sessions_completed", String(previousGo + 1));
    }

    let hitMilestone: number | null = null;

    try {
      const streakRes = await api.recordSession();
      const currentStreak = streakRes?.currentStreak ?? 0;
      hitMilestone =
        STREAK_MILESTONES.find(
          (m) => currentStreak === m && streakAtStart < m
        ) ?? null;
      if (hitMilestone) haptics.success();

      const [mastery, weak] = await Promise.all([
        api.getAllMastery().catch(() => null),
        api
          .getWeakCountries("countries", DEFAULT_LEARN_LEVEL, "world")
          .catch(() => null),
      ]);
      let worldlyPercent = 0;
      if (mastery?.mastery) {
        const { computeWorldlyScoreFromMastery } = await import(
          "@worldly/core/worldlyScore"
        );
        const countriesManifest = await import(
          "../../assets/data/countries.json"
        );
        const ids = ((countriesManifest as any).countries || [])
          .filter((c: any) => c.enabled)
          .map((c: any) => c.iso3);
        worldlyPercent = computeWorldlyScoreFromMastery(mastery.mastery, ids)
          .percent;
      }
      await writeWidgetData({
        streak: currentStreak,
        dueCount: weak?.weakCount ?? weak?.stats?.length ?? 0,
        worldlyPercent,
        updatedAt: Date.now(),
      });
    } catch {
      // offline — skip streak/widget
    }

    const dismissed = await getMeta("notification_prompt_dismissed");
    const perm = await getPermissionStatus();
    const shouldPrompt =
      completed === 1 && dismissed !== "1" && perm.canAsk && !perm.granted;

    if (perm.granted) {
      try {
        await registerPushIfPermitted();
      } catch {
        // ignore
      }
    }

    if (shouldPrompt) {
      setShowNotifPrompt(true);
      if (hitMilestone) setMilestoneDays(hitMilestone);
      return;
    }

    if (hitMilestone) {
      setMilestoneDays(hitMilestone);
      return;
    }

    router.replace("/(tabs)");
  }, [isGo, streakAtStart]);

  const leaveAfterOverlays = useCallback(() => {
    setMilestoneDays(null);
    setShowNotifPrompt(false);
    setPendingFinish(false);
    router.replace("/(tabs)");
  }, []);

  const advance = useCallback(
    async (country: any, wasCorrect: boolean) => {
      const isLast = index >= questions.length - 1;
      if (!isLast && country) {
        const seen = await getSeenFactsForCountry(country.id || country.iso3);
        const selected = selectLearnFact(country, {
          wasCorrect,
          category: mode,
          seenIndices: seen,
        });
        if (selected?.text != null) {
          setFact({
            country,
            text: selected.text,
            index: selected.index,
          });
          return;
        }
      }
      if (isLast) {
        await finishSession();
        return;
      }
      setIndex((i) => i + 1);
      setText("");
      setFeedback(null);
      setHighlightId(null);
      setWrongId(null);
      setStartedAt(Date.now());
    },
    [finishSession, index, mode, questions.length]
  );

  const record = useCallback(
    async (event: any) => {
      const { payload } = buildLearnStatPayload(event, { mode, level });
      try {
        await api.recordCountryStat(payload);
      } catch {
        await recordPendingAnswer({
          id: `${Date.now()}-${event.countryId}`,
          countryId: payload.countryId,
          mode: payload.mode,
          level: payload.level,
          outcome: payload.outcome,
          responseTimeMs: payload.responseTimeMs,
          gameType: payload.gameType,
          learnModeMultiplier: payload.learnModeMultiplier,
        });
      }
    },
    [level, mode]
  );

  const handleAnswer = useCallback(
    async (guess: string, via: "map" | "text") => {
      if (!current || feedback) return;
      const country = countriesById.get(current.countryId);
      const responseTimeMs = Date.now() - startedAt;
      let correct = false;

      if (current.answerType === "map_click" || via === "map") {
        correct = guess === current.countryId || guess === current.correctAnswer;
      } else if (
        current.answerType === "binary_choice" ||
        current.answerType === "multiple_choice"
      ) {
        correct =
          guess === current.correctAnswer || guess === current.countryId;
      } else if (current.answerType === "yes_no") {
        const expected = String(current.correctAnswer).toLowerCase();
        correct = guess.toLowerCase() === expected;
      } else {
        const expected = String(current.correctAnswer || country?.name || "");
        correct = normalizeName(guess) === normalizeName(expected);
      }

      // Haptics + visual feedback first, then sound
      if (correct) haptics.correct();
      else haptics.incorrect();

      setFeedback(correct ? "Correct!" : "Not quite");
      setHighlightId(correct ? current.countryId : null);
      setWrongId(correct ? null : guess);
      if (correct) setCorrectCount((n) => n + 1);
      else setWrongCount((n) => n + 1);

      if (useSettingsStore.getState().soundEnabled) {
        if (correct) await soundManager.playCorrect();
        else await soundManager.playIncorrect();
      }

      await record({
        countryId: current.countryId,
        questionType: current.type,
        tier: current.tier,
        correct,
        revealUsed: false,
        priorMiss: false,
        fast: responseTimeMs < 5000,
        responseTimeMs,
      });

      setTimeout(() => {
        advance(country, correct);
      }, 800);
    },
    [advance, countriesById, current, feedback, record, startedAt]
  );

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator color={Colors.brand.teal} />
      </View>
    );
  }

  if (!current && !pendingFinish && !showNotifPrompt && milestoneDays == null) {
    return (
      <SafeAreaView style={styles.safePad} edges={["top", "left", "right"]}>
        <Text style={styles.prompt}>No questions available.</Text>
        <Button title="Back" onPress={() => router.back()} />
      </SafeAreaView>
    );
  }

  const country = current ? countriesById.get(current.countryId) : null;
  const resolveLabel = (value: string) =>
    countriesById.get(value)?.name || value;
  const total = questions.length || 1;
  const answered = correctCount + wrongCount;
  const progress = Math.min(1, answered / total);
  const showMap = questionNeedsMap(current);

  const mapConfig = current?.mapConfig;
  const isHighlightPrompt = mapConfig?.display === "highlight";
  const promptIds: string[] =
    isHighlightPrompt && Array.isArray(mapConfig?.highlightIds)
      ? mapConfig.highlightIds
      : [];
  const mapInteractive = current?.answerType === "map_click";

  const togglePause = () => {
    if (paused) {
      resumeTimer();
      setPaused(false);
    } else {
      pauseTimer();
      setPaused(true);
    }
  };

  const answerBlock =
    current && !paused ? (
      <>
        {current.type === "shape_name_entry" && !showMap && (
          <CountrySilhouette
            countryId={current.countryId}
            fit="aspect"
            height={220}
          />
        )}

        {(current.answerType === "text_entry" ||
          current.answerType === "multi_text_entry") && (
          <View style={styles.textWrap}>
            <TextInput
              style={styles.input}
              value={text}
              onChangeText={setText}
              placeholder="Type your answer"
              placeholderTextColor={Colors.text.tertiary}
              autoCapitalize="words"
              editable={!feedback}
              onSubmitEditing={() => handleAnswer(text, "text")}
            />
            <Button
              title="Submit"
              onPress={() => handleAnswer(text, "text")}
              disabled={Boolean(feedback)}
            />
          </View>
        )}

        {current.answerType === "multiple_choice" &&
          Array.isArray(current.options) && (
            <MultipleChoice
              options={current.options}
              resolveLabel={resolveLabel}
              variant={
                current.type === "shape_identification" ? "shape" : "text"
              }
              disabled={Boolean(feedback)}
              onSelect={(value) => handleAnswer(value, "text")}
            />
          )}

        {current.answerType === "yes_no" && (
          <YesNo
            disabled={Boolean(feedback)}
            onSelect={(value) => handleAnswer(value, "text")}
          />
        )}

        {current.answerType === "binary_choice" &&
          Array.isArray(current.options) &&
          current.options.length >= 2 && (
            <BinaryChoice
              left={current.options[0]}
              right={current.options[1]}
              resolveLabel={resolveLabel}
              disabled={Boolean(feedback)}
              onSelect={(value) => handleAnswer(value, "text")}
            />
          )}

        {!["multiple_choice", "yes_no", "binary_choice"].includes(
          current.answerType
        ) &&
          Array.isArray(current.options) &&
          current.options.length > 0 && (
            <MultipleChoice
              options={current.options}
              resolveLabel={resolveLabel}
              disabled={Boolean(feedback)}
              onSelect={(value) => handleAnswer(value, "text")}
            />
          )}

        {feedback ? (
          <Text
            style={[
              styles.feedback,
              feedback.startsWith("Correct")
                ? styles.feedbackOk
                : styles.feedbackBad,
            ]}
          >
            {feedback}
          </Text>
        ) : null}
      </>
    ) : null;

  return (
    <SafeAreaView style={styles.shell} edges={["top", "left", "right"]}>
      <SessionHeader
        elapsedMs={elapsedMs}
        correct={correctCount}
        incorrect={wrongCount}
        total={total}
        progress={progress}
        paused={paused}
        soundEnabled={soundEnabled}
        onToggleSound={() => setSoundEnabled(!soundEnabled)}
        onTogglePause={togglePause}
        onStop={() => {
          pauseTimer();
          setPaused(true);
          setConfirmStop(true);
        }}
      />

      <KeyboardAvoidingView
        style={styles.stage}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        {current ? (
          showMap ? (
            <View style={styles.mapStage}>
              <SessionMap
                region={region}
                promptIds={promptIds}
                highlightId={highlightId}
                wrongId={wrongId}
                interactive={mapInteractive && !feedback}
                onSelect={
                  mapInteractive
                    ? (id) => handleAnswer(id, "map")
                    : undefined
                }
              />
              <View style={styles.overlayTop} pointerEvents="box-none">
                <View style={styles.promptCard}>
                  <Text style={styles.promptCardText}>{current.prompt}</Text>
                  {current.promptSubtext ? (
                    <Text style={styles.promptCardSub}>
                      {current.promptSubtext}
                    </Text>
                  ) : null}
                </View>
              </View>
              <View style={styles.overlayBottom} pointerEvents="box-none">
                {answerBlock}
              </View>
            </View>
          ) : (
            <View style={styles.cardStage}>
              <View style={styles.promptCard}>
                <Text style={styles.promptCardText}>{current.prompt}</Text>
                {current.promptSubtext ? (
                  <Text style={styles.promptCardSub}>
                    {current.promptSubtext}
                  </Text>
                ) : null}
                {country &&
                current.type !== "shape_name_entry" &&
                current.type !== "free_name_entry" ? (
                  <Pressable
                    onPress={() =>
                      playPronunciation(
                        country.id || country.iso3,
                        mode === "capitals" ? "capital" : "country",
                        preferredVoice
                      )
                    }
                    hitSlop={8}
                    style={styles.speakBtn}
                  >
                    <Text style={styles.speakLabel}>Listen</Text>
                  </Pressable>
                ) : null}
              </View>
              {answerBlock}
            </View>
          )
        ) : null}
      </KeyboardAvoidingView>

      <PauseOverlay
        visible={paused && !confirmStop}
        onResume={togglePause}
        onLeave={() => router.replace("/(tabs)")}
      />
      <StopConfirmOverlay
        visible={confirmStop}
        onStay={() => {
          setConfirmStop(false);
          resumeTimer();
          setPaused(false);
        }}
        onConfirm={() => router.replace("/(tabs)")}
      />

      {fact ? (
        <FactModal
          countryName={fact.country.name}
          factText={fact.text}
          onDismiss={async () => {
            if (fact.index != null) {
              await markFactSeen(
                fact.country.id || fact.country.iso3,
                fact.index
              );
              try {
                await api.markFactSeen(
                  fact.country.id || fact.country.iso3,
                  fact.index
                );
              } catch {
                // offline ok
              }
            }
            setFact(null);
            const isLast = index >= questions.length - 1;
            if (isLast) await finishSession();
            else {
              setIndex((i) => i + 1);
              setText("");
              setFeedback(null);
              setHighlightId(null);
              setWrongId(null);
              setStartedAt(Date.now());
            }
          }}
        />
      ) : null}

      <NotificationPermissionPrompt
        visible={showNotifPrompt}
        onEnable={async () => {
          try {
            await enableNotificationsFromUser();
          } catch {
            // ignore
          }
          leaveAfterOverlays();
        }}
        onDismiss={async () => {
          await setMeta("notification_prompt_dismissed", "1");
          leaveAfterOverlays();
        }}
      />

      <StreakMilestoneOverlay
        visible={milestoneDays != null && !showNotifPrompt}
        days={milestoneDays || 0}
        onDismiss={leaveAfterOverlays}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  shell: {
    flex: 1,
    backgroundColor: Colors.background.primary,
  },
  safePad: {
    flex: 1,
    backgroundColor: Colors.background.primary,
    padding: Spacing.lg,
  },
  center: {
    flex: 1,
    backgroundColor: Colors.background.primary,
    alignItems: "center",
    justifyContent: "center",
  },
  stage: { flex: 1 },
  mapStage: {
    flex: 1,
    position: "relative",
  },
  cardStage: {
    flex: 1,
    padding: Spacing.lg,
    gap: Spacing.md,
  },
  overlayTop: {
    position: "absolute",
    top: Spacing.md,
    left: Spacing.md,
    right: Spacing.md,
    alignItems: "center",
    zIndex: 2,
  },
  overlayBottom: {
    position: "absolute",
    left: Spacing.md,
    right: Spacing.md,
    bottom: Spacing.lg,
    zIndex: 2,
  },
  promptCard: {
    alignSelf: "center",
    maxWidth: "100%",
    backgroundColor: "rgba(19, 38, 64, 0.88)",
    borderRadius: Radius.lg,
    borderWidth: 1,
    borderColor: Colors.border.medium,
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.md,
    alignItems: "center",
    gap: 4,
  },
  promptCardText: {
    color: Colors.text.primary,
    fontSize: Font.md,
    fontWeight: "800",
    textAlign: "center",
  },
  promptCardSub: {
    color: Colors.text.secondary,
    fontSize: Font.sm,
    textAlign: "center",
  },
  speakBtn: { marginTop: Spacing.xs },
  speakLabel: {
    color: Colors.brand.teal,
    fontWeight: "700",
    fontSize: Font.sm,
  },
  prompt: {
    color: Colors.text.primary,
    fontSize: Font.lg,
    fontWeight: "800",
    marginBottom: Spacing.sm,
  },
  textWrap: { gap: Spacing.md, marginTop: Spacing.sm },
  input: {
    backgroundColor: Colors.background.card,
    borderRadius: Radius.md,
    borderWidth: 1,
    borderColor: Colors.border.subtle,
    color: Colors.text.primary,
    padding: Spacing.md,
  },
  feedback: {
    marginTop: Spacing.sm,
    fontWeight: "800",
    fontSize: Font.md,
    textAlign: "center",
  },
  feedbackOk: { color: Colors.status.correct },
  feedbackBad: { color: Colors.status.incorrect },
});
