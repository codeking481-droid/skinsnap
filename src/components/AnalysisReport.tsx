import { useEffect, useMemo, useState } from 'react';
import { Alert, Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import type { AnalysisPreferences } from '../analysisQuality';
import type { SkinAnalysisResult } from '../services/analysisApi';
import type { CustomRoutine } from '../retention';
import { ANALYSIS_ROUTINE_ROUTE, buildRoutinePreview, noObservationMessage, presentObservation } from '../analysisPresentation';
import { loadCustomRoutine } from '../services/retentionApi';
import { getRoutineProgressOwner } from '../services/userDataApi';
import { loadRoutineProgress } from '../routineStorage';
import { getCreams, type ProductIdea } from '../resultRecommendations';
import { routineFromAnalysis } from '../retention';
import { saveCustomRoutine } from '../services/retentionApi';

const INSIGHT_SECTIONS = [
  { category: 'tone' },
  { category: 'texture' },
  { category: 'finish' },
  { category: 'visible-marks' },
] as const;

const CONCERN_CHIP_LABELS: Record<string, string> = {
  'visible-shine': 'Visible Shine',
  'apparent-dryness': 'Dryness',
  'uneven-looking-tone': 'Uneven Tone',
  'visible-blemishes': 'Blemish Marks',
  'general-texture': 'Texture',
  'natural-pores': 'Visible Pores',
  'color-variation': 'Redness / Tone',
  'overall-finish': 'Overall Finish',
};

function formatSkinTypeLabel(skinType: AnalysisPreferences['skinType'], result: SkinAnalysisResult): string {
  if (skinType === 'oily') return 'Oily Skin';
  if (skinType === 'dry') return 'Dry Skin';
  if (skinType === 'combination') return 'Combination Skin';
  if (skinType === 'balanced') return 'Balanced Skin';
  const categories = new Set(result.observations.map(item => item.category));
  if (categories.has('visible-shine') && categories.has('apparent-dryness')) return 'Combination';
  if (categories.has('visible-shine')) return 'Shine-Prone';
  if (categories.has('apparent-dryness')) return 'Dry-Looking';
  return result.imageQuality === 'clear' ? 'Balanced Finish' : 'General Review';
}

export function AnalysisReport({
  result,
  preferences,
  scale,
  onRetake,
  routineUnlocked = true,
  onUnlockRoutine,
}: {
  result: SkinAnalysisResult;
  preferences: AnalysisPreferences;
  scale: number;
  onRetake?: () => void;
  routineUnlocked?: boolean;
  onUnlockRoutine?: () => void;
}) {
  const [customRoutine, setCustomRoutine] = useState<CustomRoutine | null>(null);
  const [checkedSteps, setCheckedSteps] = useState<string[]>([]);
  const [routineReady, setRoutineReady] = useState(false);
  const [routineLoadFailed, setRoutineLoadFailed] = useState(false);
  const [savingRoutine, setSavingRoutine] = useState(false);
  const [routineSaved, setRoutineSaved] = useState(false);

  useEffect(() => {
    let active = true;
    void (async () => {
      try {
        await saveCustomRoutine(routineFromAnalysis(result));
        const [owner, custom] = await Promise.all([
          getRoutineProgressOwner(),
          loadCustomRoutine(),
        ]);
        const currentRoutineId = custom ? `custom-${custom.sourceResultId ?? 'manual'}` : result.resultId;
        const progress = await loadRoutineProgress(owner ?? undefined, currentRoutineId);
        if (!active) return;
        setCustomRoutine(custom);
        setCheckedSteps(progress.checkedSteps);
      } catch {
        if (active) {
          setRoutineLoadFailed(true);
          setCustomRoutine(null);
          setCheckedSteps([]);
        }
      } finally {
        if (active) setRoutineReady(true);
      }
    })();
    return () => { active = false; };
  }, [result.resultId]);

  const observations = useMemo(() => result.observations.map(presentObservation), [result.observations]);
  const creamIdeas = useMemo(() => getCreams(preferences, result.observations), [preferences, result.observations]);
  const preview = useMemo(() => buildRoutinePreview(result, customRoutine, checkedSteps, new Date().getDay()),
    [checkedSteps, customRoutine, result]);
  const serverPreview = useMemo(() => buildRoutinePreview(result, null, checkedSteps, new Date().getDay()),
    [checkedSteps, result]);
  const routine = preview ?? serverPreview;
  const skinTypeLabel = useMemo(() => formatSkinTypeLabel(preferences.skinType, result), [preferences.skinType, result]);
  const concernChips = useMemo(() => {
    const labels = result.observations
      .map(item => CONCERN_CHIP_LABELS[item.category])
      .filter((label): label is string => Boolean(label));
    return [...new Set(labels)].slice(0, 6);
  }, [result.observations]);
  const saveRoutineNow = async () => {
    if (savingRoutine) return;
    setSavingRoutine(true);
    try {
      await saveCustomRoutine(routineFromAnalysis(result));
      const saved = await loadCustomRoutine();
      setCustomRoutine(saved);
      setRoutineSaved(true);
    } catch {
      Alert.alert('Could not save routine', 'Please try saving your routine again.');
    } finally {
      setSavingRoutine(false);
    }
  };
  const allInsightsMissing = INSIGHT_SECTIONS.every(section =>
    !result.cosmeticInsights?.some(item => item.category === section.category));
  const analyzedAt = new Intl.DateTimeFormat(undefined, {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  }).format(new Date(result.createdAt));
  const openProduct = async (product: ProductIdea) => {
    try {
      await Linking.openURL(product.url);
    } catch {
      Alert.alert('Link unavailable', `Could not open ${product.retailer}. Try again later.`);
    }
  };

  return <View style={styles.report}>
    <Text accessibilityRole="header" style={[styles.completed, { fontSize: 10 * scale }]}>ANALYZED {analyzedAt.toUpperCase()} · COSMETIC OBSERVATIONS</Text>
    <View style={[styles.skinTypeCard, { borderRadius: 20 * scale, padding: 16 * scale, marginTop: 12 * scale }]}>
      <Text style={[styles.skinTypeEyebrow, { fontSize: 10 * scale }]}>YOUR SKIN SNAPSHOT</Text>
      <Text style={[styles.skinTypeBig, { fontSize: 28 * scale, lineHeight: 34 * scale, marginTop: 4 * scale }]}>{skinTypeLabel}</Text>
      <Text style={[styles.summaryText, { fontSize: 12.5 * scale, lineHeight: 18 * scale, marginTop: 6 * scale }]}>{result.summary}</Text>
      {concernChips.length > 0 && (
        <View style={[styles.chipsWrap, { gap: 8 * scale, marginTop: 12 * scale }]}>
          {concernChips.map((chip) => (
            <View key={chip} style={[styles.concernChip, { borderRadius: 16 * scale, paddingHorizontal: 11 * scale, paddingVertical: 6 * scale }]}>
              <Text style={[styles.concernChipText, { fontSize: 11.5 * scale }]}>{chip}</Text>
            </View>
          ))}
        </View>
      )}
    </View>
    {allInsightsMissing && (
      <View style={[styles.retakeCard, { borderRadius: 16 * scale, padding: 14 * scale, marginTop: 12 * scale }]}>
        <Text style={[styles.retakeTitle, { fontSize: 14 * scale }]}>A retake can give clearer tips</Text>
        <Text style={[styles.retakeCopy, { fontSize: 11 * scale, lineHeight: 17 * scale, marginTop: 6 * scale }]}>
          {'Tips: Soft window light, no direct sun, fill the oval, hold steady.'}
        </Text>
        <Pressable accessibilityRole="button" onPress={onRetake} style={[styles.retakeButton, { minHeight: 44 * scale, borderRadius: 22 * scale, marginTop: 10 * scale }]}>
          <Text style={[styles.retakeButtonText, { fontSize: 12 * scale }]}>Retake photo</Text>
        </Pressable>
      </View>
    )}
    <Text accessibilityRole="header" style={[styles.sectionTitle, { fontSize: 18 * scale, marginTop: 22 * scale }]}>Visible observations</Text>
    {observations.length ? observations.map((observation, index) => (
      <View key={`${result.observations[index].category}-${index}`} style={[styles.observation, { borderRadius: 16 * scale, padding: 12 * scale, marginTop: 10 * scale }]}>
        <Text style={[styles.observationTitle, { fontSize: 13 * scale }]}>{observation.title}</Text>
        {observation.location && <Text style={[styles.meta, { fontSize: 10 * scale, marginTop: 3 * scale }]}>{observation.location}</Text>}
        <Text style={[styles.observationText, { fontSize: 11 * scale, lineHeight: 17 * scale, marginTop: 6 * scale }]}>{observation.observation}</Text>
        {observation.visibility && <Text style={[styles.meta, { fontSize: 10 * scale, marginTop: 6 * scale }]}>{observation.visibility} in this photo</Text>}
        {observation.limitation && <Text style={[styles.meta, { fontSize: 10 * scale, lineHeight: 15 * scale, marginTop: 6 * scale }]}>{observation.limitation}</Text>}
        {observation.explanation && <Text style={[styles.supporting, { fontSize: 10 * scale, lineHeight: 15 * scale, marginTop: 6 * scale }]}>{observation.explanation}</Text>}
        {observation.suggestion && <Text style={[styles.suggestion, { fontSize: 10 * scale, lineHeight: 15 * scale, marginTop: 6 * scale }]}>{observation.suggestion}</Text>}
      </View>
    )) : (
      <View style={[styles.emptyCard, { borderRadius: 16 * scale, padding: 12 * scale, marginTop: 10 * scale }]}>
        <Text style={[styles.summaryText, { fontSize: 11 * scale, lineHeight: 17 * scale }]}>{noObservationMessage(result.imageQuality)}</Text>
      </View>
    )}

    <View style={[styles.routineHeading, { marginTop: 22 * scale }]}>
      <Text accessibilityRole="header" style={[styles.sectionTitle, { fontSize: 18 * scale }]}>Your Routine</Text>
      {routineUnlocked && (
        <Pressable accessibilityRole="button" onPress={() => router.push(ANALYSIS_ROUTINE_ROUTE)} style={styles.routineLink}>
          <Text style={[styles.routineLinkText, { fontSize: 12 * scale }]}>Open tracker ›</Text>
        </Pressable>
      )}
    </View>
    {!routineUnlocked ? (
      <View style={[styles.lockedRoutineCard, { borderRadius: 18 * scale, padding: 16 * scale, marginTop: 10 * scale }]}>
        <Text style={[styles.lockedEyebrow, { fontSize: 10 * scale }]}>PERSONALIZED MORNING & EVENING STEPS</Text>
        <View style={[styles.blurredRow, { borderRadius: 12 * scale, padding: 12 * scale, marginTop: 10 * scale }]}>
          <Text style={[styles.blurredLine, { fontSize: 13 * scale }]}>☀ Morning: ░░░░░░░░ ░░░░░ ░░░░░░░</Text>
          <Text style={[styles.blurredLine, { fontSize: 13 * scale, marginTop: 6 * scale }]}>🌙 Evening: ░░░░░░░ ░░░░░ ░░░░░░░░</Text>
        </View>
        <Pressable
          accessibilityRole="button"
          onPress={onUnlockRoutine ?? (() => router.push({ pathname: '/paywall', params: { next: 'analysis' } }))}
          style={({ pressed }) => [styles.primaryAction, { minHeight: 54 * scale, borderRadius: 28 * scale, marginTop: 14 * scale, opacity: pressed ? 0.86 : 1 }]}
        >
          <LinearGradient colors={['#E8C9A0', '#D4B896']} style={styles.primaryFill}>
            <Text style={[styles.primaryText, { fontSize: 15 * scale }]}>Unlock your full routine</Text>
          </LinearGradient>
        </Pressable>
      </View>
    ) : (
      <>
        {!routineReady && <Text style={[styles.meta, { fontSize: 10 * scale, marginTop: 8 * scale }]}>Loading saved routine progress…</Text>}
        {routineReady && routineLoadFailed && <Text accessibilityRole="alert" style={[styles.meta, { fontSize: 10 * scale, lineHeight: 15 * scale, marginTop: 8 * scale }]}>Saved routine progress could not be loaded. Checkmarks may not reflect earlier updates.</Text>}
        {routine && (routine.morning.length > 0 || routine.evening.length > 0) ? (
          <View style={[styles.routineCardsGroup, { gap: 10 * scale, marginTop: 10 * scale }]}>
            {([
              { label: 'MORNING ROUTINE', icon: '☀', steps: routine.morning },
              { label: 'EVENING ROUTINE', icon: '🌙', steps: routine.evening },
            ] as const).filter(period => period.steps.length > 0).map(period => (
              <View key={period.label} style={[styles.routineCard, { borderRadius: 16 * scale, padding: 14 * scale }]}>
                <Text style={[styles.periodLabel, { fontSize: 12 * scale }]}>{period.icon} {period.label}</Text>
                {period.steps.map(step => (
                  <View key={step.id} style={styles.routineStep}>
                    <Text style={[styles.routineCheck, { color: step.completed ? '#E8C9A0' : '#A8A3A5' }]}>{step.completed ? '✓' : '○'}</Text>
                    <Text style={[styles.routineStepText, { fontSize: 12.5 * scale, lineHeight: 18 * scale }]}>{step.title}</Text>
                  </View>
                ))}
              </View>
            ))}
            {routineSaved ? (
              <View style={[styles.savedBanner, { borderRadius: 16 * scale, padding: 14 * scale }]}>
                <Text style={[styles.savedTitle, { fontSize: 15 * scale }]}>✓ Routine Saved</Text>
                <Text style={[styles.savedCopy, { fontSize: 12 * scale, marginTop: 3 * scale }]}>Your routine is saved and ready on Home and Routine.</Text>
                <Pressable
                  accessibilityRole="button"
                  onPress={() => router.push(ANALYSIS_ROUTINE_ROUTE)}
                  style={({ pressed }) => [styles.primaryAction, { minHeight: 50 * scale, borderRadius: 26 * scale, marginTop: 10 * scale, opacity: pressed ? 0.86 : 1 }]}
                >
                  <LinearGradient colors={['#E8C9A0', '#D4B896']} style={styles.primaryFill}>
                    <Text style={[styles.primaryText, { fontSize: 15 * scale }]}>View Saved Routine</Text>
                  </LinearGradient>
                </Pressable>
              </View>
            ) : (
              <Pressable
                accessibilityRole="button"
                disabled={savingRoutine}
                onPress={() => { void saveRoutineNow(); }}
                style={({ pressed }) => [styles.primaryAction, { minHeight: 56 * scale, borderRadius: 28 * scale, marginTop: 4 * scale, opacity: savingRoutine ? 0.6 : pressed ? 0.86 : 1 }]}
              >
                <LinearGradient colors={['#E8C9A0', '#D4B896']} style={styles.primaryFill}>
                  <Text style={[styles.primaryText, { fontSize: 16 * scale }]}>{savingRoutine ? 'Saving Routine…' : 'Save Routine'}</Text>
                </LinearGradient>
              </Pressable>
            )}
          </View>
        ) : (
          <View style={[styles.emptyCard, { borderRadius: 16 * scale, padding: 12 * scale, marginTop: 10 * scale }]}>
            <Text style={[styles.summaryText, { fontSize: 11 * scale, lineHeight: 17 * scale }]}>No routine guidance was returned for this scan. You can still build a routine from the Routine tab.</Text>
          </View>
        )}
      </>
    )}

    <Text accessibilityRole="header" style={[styles.sectionTitle, { fontSize: 18 * scale, marginTop: 22 * scale }]}>
      Common picks for this observation
    </Text>
    <View style={[styles.productList, { gap: 8 * scale, marginTop: 10 * scale }]}>
      {creamIdeas.map(product => (
        <ProductIdeaCard key={product.name} product={product} scale={scale} onPress={() => void openProduct(product)} />
      ))}
    </View>
  </View>;
}

function ProductIdeaCard({ product, scale, onPress }: { product: ProductIdea; scale: number; onPress: () => void }) {
  return <View style={[styles.productCard, { borderRadius: 15 * scale, padding: 13 * scale }]}>
    <Text style={[styles.observationTitle, { fontSize: 12 * scale, lineHeight: 17 * scale }]}>{product.name}</Text>
    <Text style={[styles.supporting, { fontSize: 10 * scale, lineHeight: 15 * scale, marginTop: 4 * scale }]}>{product.reason}</Text>
    <View style={[styles.productFooter, { marginTop: 8 * scale }]}>
      <Text style={[styles.meta, { fontSize: 9 * scale }]}>{product.priceLabel}</Text>
      <Pressable accessibilityRole="link" accessibilityLabel={`Check ${product.name} at ${product.retailer}`} onPress={onPress} hitSlop={8}>
      <Text style={[styles.productLink, { fontSize: 10 * scale }]}>Search globally for this product ›</Text>
      </Pressable>
    </View>
  </View>;
}

const styles = StyleSheet.create({
  report: { alignItems: 'center' },
  completed: { color: '#E8C9A0', fontFamily: 'InterExtraBold', letterSpacing: 0.8, textAlign: 'center' },
  snapshotWrap: { width: '100%', alignItems: 'center', justifyContent: 'center', overflow: 'hidden', borderColor: 'rgba(232,201,160,0.35)', borderWidth: 1, backgroundColor: '#151515' },
  photoThumb: { overflow: 'hidden', borderColor: '#E8C9A0', borderWidth: 1.5 },
  qualityPill: { backgroundColor: 'rgba(232,201,160,0.14)', borderWidth: 1, borderColor: 'rgba(232,201,160,0.32)' },
  qualityPillText: { color: '#E8C9A0', fontFamily: 'InterExtraBold', letterSpacing: 0.6 },
  snapshotTitle: { color: '#FFF', fontFamily: 'InterExtraBold', textAlign: 'center' },
  snapshotCaption: { color: '#AFAFAF', fontFamily: 'InterRegular', textAlign: 'center' },
  cosmeticSnapshot: { width: '100%', backgroundColor: '#17151B', borderColor: '#40364E', borderWidth: 1 },
  insightGrid: { width: '100%', flexDirection: 'row', flexWrap: 'wrap' },
  insightCard: { width: '48.5%', minHeight: 82, backgroundColor: '#211D27', borderWidth: 1, borderColor: '#39313F' },
  insightLabel: { color: '#C4B4D8', fontFamily: 'InterSemibold' },
  insightTier: { color: '#E8DDF4', fontFamily: 'InterExtraBold' },
  insightEvidence: { color: '#B9B2BD', fontFamily: 'InterRegular' },
  tierTrack: { width: '100%', flexDirection: 'row', justifyContent: 'space-between', backgroundColor: '#39313F', overflow: 'hidden' },
  tierDot: { backgroundColor: '#39313F' },
  tierDotActive: { backgroundColor: '#B18BE4' },
  ageEstimate: { backgroundColor: '#211D27', borderWidth: 1, borderColor: '#39313F' },
  limitations: { backgroundColor: '#1C1921', borderWidth: 1, borderColor: '#39313F' },
  summaryCard: { width: '100%', backgroundColor: '#1A1A1C', borderWidth: 1, borderColor: '#2A2A2C' },
  summaryTitle: { color: '#E8C9A0', fontFamily: 'InterSemibold' },
  summaryText: { color: '#D1D1D1', fontFamily: 'InterRegular' },
  sectionTitle: { color: '#FFF', fontFamily: 'InterExtraBold', alignSelf: 'stretch' },
  qualityNotice: { width: '100%', backgroundColor: 'rgba(69,43,24,0.78)', borderWidth: 1, borderColor: '#A76A40' },
  qualityText: { color: '#FFE1C2', fontFamily: 'InterMedium' },
  retakeCard: { width: '100%', backgroundColor: '#21172B', borderWidth: 1, borderColor: '#72519A' },
  retakeTitle: { color: '#F1E6FF', fontFamily: 'InterExtraBold' },
  retakeCopy: { color: '#D9C7EE', fontFamily: 'InterRegular' },
  retakeButton: { alignItems: 'center', justifyContent: 'center', backgroundColor: '#8D58D6' },
  retakeButtonText: { color: '#FFFFFF', fontFamily: 'InterExtraBold' },
  observation: { width: '100%', backgroundColor: '#1A1A1C', borderWidth: 1, borderColor: '#2A2A2C' },
  observationTitle: { color: '#FFF', fontFamily: 'InterSemibold', flex: 1 },
  observationText: { color: '#D0D0D0', fontFamily: 'InterRegular' },
  meta: { color: '#AFAFAF', fontFamily: 'InterRegular' },
  supporting: { color: '#C7C7C7', fontFamily: 'InterRegular' },
  suggestion: { color: '#E8C9A0', fontFamily: 'InterMedium' },
  emptyCard: { width: '100%', backgroundColor: '#1A1A1C', borderWidth: 1, borderColor: '#2A2A2C' },
  productList: { width: '100%' },
  productCard: { width: '100%', backgroundColor: '#1A1A1C', borderWidth: 1, borderColor: '#2A2A2C' },
  productFooter: { alignItems: 'flex-start', gap: 7 },
  productLink: { color: '#E8C9A0', fontFamily: 'InterSemibold' },
  vibeChoices: { width: '100%', flexDirection: 'row', flexWrap: 'wrap' },
  vibeChoice: { justifyContent: 'center', borderWidth: 1, borderColor: '#4A414F', backgroundColor: '#1A1A1C' },
  vibeChoiceSelected: { borderColor: '#B18BE4', backgroundColor: 'rgba(151, 105, 213, 0.2)' },
  vibeText: { color: '#C7C1CA', fontFamily: 'InterMedium' },
  vibeTextSelected: { color: '#E1CFFF', fontFamily: 'InterSemibold' },
  routineHeading: { width: '100%', flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end' },
  routineLink: { justifyContent: 'center', paddingHorizontal: 7 },
  routineLinkText: { color: '#E8C9A0', fontFamily: 'InterSemibold' },
  routineCard: { width: '100%', backgroundColor: '#1A1A1C', borderWidth: 1, borderColor: '#2A2A2C', gap: 12 },
  period: { gap: 7 },
  periodLabel: { color: '#E8C9A0', fontFamily: 'InterExtraBold', letterSpacing: 0.7 },
  routineStep: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 30 },
  routineCheck: { width: 18, fontSize: 15, textAlign: 'center' },
  routineStepText: { flex: 1, color: '#E6DDE6', fontFamily: 'InterRegular' },
  disclaimer: { color: '#B9AFBD', fontFamily: 'InterRegular', textAlign: 'center' },
  actions: { width: '100%', gap: 8 },
  secondaryRow: { flexDirection: 'row', gap: 8 },
  secondaryAction: { flex: 1, borderWidth: 1, borderColor: '#3B3734', backgroundColor: '#1A1A1C', justifyContent: 'center', alignItems: 'center' },
  secondaryText: { color: '#E8C9A0', fontFamily: 'InterSemibold' },
  primaryAction: { overflow: 'hidden', borderColor: '#E8C9A0', borderWidth: 0.7, width: '100%' },
  primaryFill: { flex: 1, justifyContent: 'center', alignItems: 'center', minHeight: 52 },
  primaryText: { color: '#181613', fontFamily: 'InterExtraBold' },
  skinTypeCard: { width: '100%', backgroundColor: '#171518', borderWidth: 1, borderColor: 'rgba(232,201,160,0.35)' },
  skinTypeEyebrow: { color: '#D4B896', fontFamily: 'InterSemibold', letterSpacing: 0.9 },
  skinTypeBig: { color: '#FFFFFF', fontFamily: 'InterExtraBold', letterSpacing: -0.6 },
  chipsWrap: { flexDirection: 'row', flexWrap: 'wrap' },
  concernChip: { backgroundColor: '#29231D', borderWidth: 1, borderColor: '#6D5B45' },
  concernChipText: { color: '#F3DFC1', fontFamily: 'InterMedium' },
  routineCardsGroup: { width: '100%' },
  lockedRoutineCard: { width: '100%', backgroundColor: '#1A181D', borderWidth: 1, borderColor: 'rgba(232,201,160,0.35)' },
  lockedEyebrow: { color: '#E8C9A0', fontFamily: 'InterSemibold', letterSpacing: 0.8 },
  blurredRow: { backgroundColor: '#242129', borderWidth: 1, borderColor: '#37323E' },
  blurredLine: { color: '#8F8996', fontFamily: 'InterMedium' },
  savedBanner: { width: '100%', backgroundColor: '#1C261D', borderWidth: 1, borderColor: '#527855' },
  savedTitle: { color: '#B7E4B9', fontFamily: 'InterExtraBold' },
  savedCopy: { color: '#D9EBD9', fontFamily: 'InterRegular' },
});
