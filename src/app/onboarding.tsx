import { useEffect, useState } from 'react';
import { Alert, Animated, BackHandler, Image, Modal, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import Svg, { Circle, Path } from 'react-native-svg';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { loadPreferences, markOnboardingComplete, saveOnboardingStep } from '../preferences';
import { getOnboardingResumeStep } from '../flowLogic';
import { MINIMUM_USER_AGE } from '../privacy';
import { responsiveScale } from '../responsive';

const welcomePortrait = require('../../assets/images/upload-sample.webp');
const problemPhoto = require('../../assets/images/onboarding-problem.jpg');

type OnboardingStep = 1 | 2 | 3 | 4 | 5;

function ProgressDots({ step, scale }: { step: OnboardingStep; scale: number }) {
  return (
    <View accessibilityLabel={`Onboarding step ${step} of 5`} style={[styles.dotsRow, { gap: 7 * scale }]}>
      {([1, 2, 3, 4, 5] as const).map((index) => {
        const active = index === step;
        const done = index < step;
        return (
          <View
            key={index}
            style={[
              styles.dot,
              {
                width: active ? 24 * scale : 8 * scale,
                height: 8 * scale,
                borderRadius: 4 * scale,
                backgroundColor: active ? '#E8C9A0' : done ? 'rgba(232,201,160,0.55)' : 'rgba(232,201,160,0.2)',
              },
            ]}
          />
        );
      })}
    </View>
  );
}

function StepIcon({ name, size = 28 }: { name: 'scan' | 'ai' | 'routine' | 'lock'; size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 40 40" fill="none" stroke="#E8C9A0" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
      {name === 'scan' && (
        <>
          <Path d="M6 14V7h7M27 7h7v7M6 26v7h7M27 33h7v-7" />
          <Circle cx="20" cy="20" r="7" />
        </>
      )}
      {name === 'ai' && (
        <>
          <Path d="M20 5c-1 8-4 11-12 12 8 1 11 4 12 12 1-8 4-11 12-12-8-1-11-4-12-12Z" />
          <Path d="M9 7v5M6.5 9.5h5M31 27v5M28.5 29.5h5" />
        </>
      )}
      {name === 'routine' && (
        <>
          <Path d="M12 11h20M12 20h20M12 29h20" />
          <Circle cx="7" cy="11" r="1.5" fill="#E8C9A0" />
          <Circle cx="7" cy="20" r="1.5" fill="#E8C9A0" />
          <Circle cx="7" cy="29" r="1.5" fill="#E8C9A0" />
        </>
      )}
      {name === 'lock' && (
        <>
          <Path d="M11 18v-5a9 9 0 0 1 18 0v5M9 18h22v16H9z" />
          <Circle cx="20" cy="25" r="2" />
        </>
      )}
    </Svg>
  );
}

function PrimaryButton({ label, onPress, scale, disabled = false }: { label: string; onPress: () => void; scale: number; disabled?: boolean }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.primaryButton,
        { minHeight: 58 * scale, borderRadius: 30 * scale, opacity: disabled ? 0.45 : pressed ? 0.86 : 1 },
      ]}
    >
      <LinearGradient colors={['#E8C9A0', '#D4B896']} style={[StyleSheet.absoluteFill, { borderRadius: 30 * scale }]} />
      <Text style={[styles.primaryLabel, { fontSize: 18 * scale }]}>{label}</Text>
      <Text style={[styles.primaryArrow, { fontSize: 22 * scale }]}>→</Text>
    </Pressable>
  );
}

export default function OnboardingScreen() {
  const [step, setStep] = useState<OnboardingStep>(1);
  const [ready, setReady] = useState(false);
  const [ageConfirmed, setAgeConfirmed] = useState(false);
  const [under18Selected, setUnder18Selected] = useState(false);
  const [transitioning, setTransitioning] = useState(false);
  const [direction, setDirection] = useState<1 | -1>(1);
  const [legalInfo, setLegalInfo] = useState<'Terms of Service' | 'Privacy Policy' | null>(null);
  const [opacity] = useState(() => new Animated.Value(1));
  const [offset] = useState(() => new Animated.Value(0));
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const pageWidth = Math.min(width, 520);
  const scale = responsiveScale(pageWidth);

  useEffect(() => {
    let active = true;
    loadPreferences().then((preferences) => {
      if (!active) return;
      if (preferences.onboardingComplete && preferences.ageConfirmed) {
        router.replace('/');
        return;
      }
      setAgeConfirmed(preferences.ageConfirmed);
      setStep(getOnboardingResumeStep(preferences.onboardingStep));
      setReady(true);
    }).catch(() => {
      if (!active) return;
      Alert.alert('Could not load onboarding', 'Please restart SkinSnap and try again.');
    });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (!ready) return;
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      if (transitioning) return true;
      if (step > 1) {
        const previousStep = (step - 1) as 1 | 2 | 3 | 4;
        setTransitioning(true);
        void saveOnboardingStep(previousStep).then(() => {
          setDirection(-1);
          setStep(previousStep);
        }).catch(() => {
          setTransitioning(false);
          Alert.alert('Could not save your progress', 'Please check your device storage and try again.');
        });
        return true;
      }
      return false;
    });
    return () => subscription.remove();
  }, [ready, step, transitioning]);

  useEffect(() => {
    if (!ready) return;
    opacity.setValue(0.75);
    offset.setValue(direction * 16);
    const animation = Animated.parallel([
      Animated.timing(opacity, { toValue: 1, duration: 200, useNativeDriver: true }),
      Animated.spring(offset, { toValue: 0, speed: 24, bounciness: 2, useNativeDriver: true }),
    ]);
    animation.start(({ finished }) => { if (finished) setTransitioning(false); });
    return () => animation.stop();
  }, [direction, offset, opacity, ready, step]);

  const goToStep = async (target: OnboardingStep, dir: 1 | -1) => {
    if (transitioning) return;
    setTransitioning(true);
    try {
      await saveOnboardingStep(target);
      setDirection(dir);
      setStep(target);
    } catch {
      setTransitioning(false);
      Alert.alert('Could not save your progress', 'Please check your device storage and try again.');
    }
  };

  const finishAndScan = async () => {
    if (transitioning) return;
    if (under18Selected) {
      Alert.alert('18+ age requirement', 'SkinSnap is 18+ for launch. Join waitlist for 16+ version.');
      return;
    }
    if (!ageConfirmed) {
      Alert.alert(`${MINIMUM_USER_AGE}+ age requirement`, `Please confirm you are ${MINIMUM_USER_AGE} or older to start your scan.`);
      return;
    }
    setTransitioning(true);
    try {
      await markOnboardingComplete(ageConfirmed);
      router.replace('/upload');
    } catch {
      setTransitioning(false);
      Alert.alert('Could not save your progress', 'Please check your device storage and try again.');
    }
  };

  const goNext = () => {
    if (step < 5) {
      void goToStep((step + 1) as OnboardingStep, 1);
      return;
    }
    void finishAndScan();
  };

  const goSkip = () => {
    if (step < 5) {
      void goToStep(5, 1);
      return;
    }
    void finishAndScan();
  };

  const goBack = () => {
    if (step > 1) {
      void goToStep((step - 1) as OnboardingStep, -1);
    }
  };

  return (
    <View style={styles.screen}>
      <LinearGradient colors={['#0A0A0A', '#111111', '#0A0A0A']} style={StyleSheet.absoluteFill} />
      <ScrollView contentContainerStyle={[styles.scroll, { minHeight: Math.max(height, 680 * scale) }]} showsVerticalScrollIndicator={false}>
        <Animated.View
          style={[
            styles.page,
            {
              width: pageWidth,
              paddingTop: Math.max(insets.top, 14 * scale),
              paddingBottom: Math.max(insets.bottom, 18 * scale),
              paddingHorizontal: 22 * scale,
              minHeight: Math.max(height, 680 * scale),
              opacity,
              transform: [{ translateX: offset }],
            },
          ]}
        >
          {step === 1 && <Image source={welcomePortrait} style={StyleSheet.absoluteFill} resizeMode="cover" accessible={false} />}
          {step === 2 && <Image source={problemPhoto} style={StyleSheet.absoluteFill} resizeMode="cover" accessible={false} />}
          <LinearGradient
            colors={
              step === 1 || step === 2
                ? ['rgba(6,6,8,0.48)', 'rgba(6,6,8,0.22)', 'rgba(6,6,8,0.95)']
                : ['rgba(10,10,10,0.94)', 'rgba(10,10,10,0.84)', 'rgba(10,10,10,0.98)']
            }
            locations={[0, 0.42, 1]}
            style={StyleSheet.absoluteFill}
            pointerEvents="none"
          />

          <View style={[styles.header, { minHeight: 44 * scale }]}>
            {step > 1 ? (
              <Pressable accessibilityRole="button" accessibilityLabel="Previous step" onPress={goBack} style={[styles.backButton, { minWidth: 40 * scale, minHeight: 40 * scale }]}>
                <Text style={styles.backText}>‹</Text>
              </Pressable>
            ) : (
              <View style={styles.brandSpark}><Text style={styles.sparkText}>✦</Text></View>
            )}
            <Text style={[styles.brand, { fontSize: 18 * scale }]}>SkinSnap</Text>
            <View style={{ flex: 1 }} />
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Skip onboarding"
              onPress={goSkip}
              style={[styles.skipPill, { minHeight: 38 * scale, paddingHorizontal: 14 * scale, borderRadius: 20 * scale }]}
            >
              <Text style={[styles.skipText, { fontSize: 13 * scale }]}>Skip</Text>
            </Pressable>
          </View>

          <View style={[styles.dotsWrap, { marginTop: 10 * scale }]}>
            <ProgressDots step={step} scale={scale} />
          </View>

          {step === 1 && (
            <View style={styles.heroContent}>
              <View style={[styles.badge, { borderRadius: 20 * scale, paddingHorizontal: 13 * scale, paddingVertical: 8 * scale }]}>
                <Text style={[styles.badgeText, { fontSize: 11 * scale }]}>WELCOME TO SKINSNAP</Text>
              </View>
              <View style={{ flex: 1 }} />
              <Text style={[styles.heroTitle, { fontSize: 40 * scale, lineHeight: 46 * scale }]}>
                Know your skin in <Text style={styles.accent}>10 seconds</Text>
              </Text>
              <Text style={[styles.heroSubtitle, { fontSize: 16 * scale, lineHeight: 23 * scale }]}>
                Take one quick photo and get clear skin notes and a simple daily routine made for you.
              </Text>
            </View>
          )}

          {step === 2 && (
            <View style={styles.heroContent}>
              <View style={[styles.badge, { borderRadius: 20 * scale, paddingHorizontal: 13 * scale, paddingVertical: 8 * scale }]}>
                <Text style={[styles.badgeText, { fontSize: 11 * scale }]}>NO MORE GUESSWORK</Text>
              </View>
              <View style={{ flex: 1 }} />
              <Text style={[styles.heroTitle, { fontSize: 38 * scale, lineHeight: 44 * scale }]}>
                Tired of <Text style={styles.accent}>guessing</Text> your routine?
              </Text>
              <Text style={[styles.heroSubtitle, { fontSize: 16 * scale, lineHeight: 23 * scale }]}>
                Stop buying random creams that do not match your skin. See what your skin shows first.
              </Text>
            </View>
          )}

          {step === 3 && (
            <View style={styles.body}>
              <View style={styles.headingBlock}>
                <Text style={[styles.eyebrow, { fontSize: 11 * scale }]}>HOW IT WORKS</Text>
                <Text style={[styles.title, { fontSize: 31 * scale, lineHeight: 38 * scale }]}>Three easy steps</Text>
                <Text style={[styles.subtitle, { fontSize: 15 * scale, lineHeight: 22 * scale }]}>
                  Fast, simple, and built around your real photo.
                </Text>
              </View>
              <View style={[styles.steps, { gap: 14 * scale }]}>
                {[
                  { icon: 'scan' as const, title: '1. Scan your face', copy: 'Line up your face in good light and take one clear photo.' },
                  { icon: 'ai' as const, title: '2. AI understands your skin', copy: 'Our AI checks shine, dryness, texture, tone, and visible marks.' },
                  { icon: 'routine' as const, title: '3. Get your routine', copy: 'Receive a simple morning and evening routine you can follow every day.' },
                ].map((item) => (
                  <View key={item.title} style={[styles.howCard, { borderRadius: 20 * scale, padding: 16 * scale, minHeight: 102 * scale }]}>
                    <View style={[styles.howIcon, { width: 52 * scale, height: 52 * scale, borderRadius: 18 * scale }]}>
                      <StepIcon name={item.icon} size={28 * scale} />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.howTitle, { fontSize: 16 * scale }]}>{item.title}</Text>
                      <Text style={[styles.howCopy, { fontSize: 13 * scale, lineHeight: 18 * scale }]}>{item.copy}</Text>
                    </View>
                  </View>
                ))}
              </View>
            </View>
          )}

          {step === 4 && (
            <View style={styles.body}>
              <View style={styles.headingBlock}>
                <Text style={[styles.eyebrow, { fontSize: 11 * scale }]}>EXAMPLE RESULT</Text>
                <Text style={[styles.title, { fontSize: 30 * scale, lineHeight: 37 * scale }]}>See your skin type, concerns, and routine</Text>
              </View>

              <View style={[styles.proofCard, { borderRadius: 22 * scale, padding: 16 * scale }]}>
                <View style={styles.proofTop}>
                  <View>
                    <Text style={[styles.proofLabel, { fontSize: 10 * scale }]}>SKIN TYPE</Text>
                    <Text style={[styles.proofSkinType, { fontSize: 22 * scale }]}>Combination</Text>
                  </View>
                  <View style={[styles.proofBadge, { borderRadius: 14 * scale, paddingHorizontal: 10 * scale, paddingVertical: 5 * scale }]}>
                    <Text style={[styles.proofBadgeText, { fontSize: 11 * scale }]}>CLEAR PHOTO</Text>
                  </View>
                </View>

                <Text style={[styles.proofSectionLabel, { fontSize: 11 * scale, marginTop: 12 * scale }]}>CONCERNS FOUND</Text>
                <View style={[styles.chipRow, { gap: 8 * scale, marginTop: 6 * scale }]}>
                  {['T-Zone Shine', 'Dry Cheeks', 'Visible Pores'].map((chip) => (
                    <View key={chip} style={[styles.chip, { borderRadius: 16 * scale, paddingHorizontal: 11 * scale, paddingVertical: 6 * scale }]}>
                      <Text style={[styles.chipText, { fontSize: 11.5 * scale }]}>{chip}</Text>
                    </View>
                  ))}
                </View>

                <View style={[styles.proofRoutines, { gap: 10 * scale, marginTop: 14 * scale }]}>
                  <View style={[styles.proofRoutineBox, { borderRadius: 14 * scale, padding: 11 * scale }]}>
                    <Text style={[styles.proofRoutineTitle, { fontSize: 12 * scale }]}>☀ Morning Routine</Text>
                    <Text style={[styles.proofRoutineItem, { fontSize: 11.5 * scale }]}>1. Gentle gel cleanser</Text>
                    <Text style={[styles.proofRoutineItem, { fontSize: 11.5 * scale }]}>2. Light moisturizer + SPF 30</Text>
                  </View>
                  <View style={[styles.proofRoutineBox, { borderRadius: 14 * scale, padding: 11 * scale }]}>
                    <Text style={[styles.proofRoutineTitle, { fontSize: 12 * scale }]}>🌙 Evening Routine</Text>
                    <Text style={[styles.proofRoutineItem, { fontSize: 11.5 * scale }]}>1. Gentle cleanser</Text>
                    <Text style={[styles.proofRoutineItem, { fontSize: 11.5 * scale }]}>2. Soothing night cream</Text>
                  </View>
                </View>
              </View>

              <View style={[styles.valueHook, { borderRadius: 18 * scale, padding: 14 * scale, marginTop: 14 * scale }]}>
                <Text style={[styles.valueHookTitle, { fontSize: 15 * scale }]}>Your personal routine is waiting</Text>
                <Text style={[styles.valueHookCopy, { fontSize: 12 * scale, lineHeight: 17 * scale }]}>
                  Scan your face next to unlock observations and steps made for your skin.
                </Text>
              </View>
            </View>
          )}

          {step === 5 && (
            <View style={styles.body}>
              <View style={styles.headingBlock}>
                <Text style={[styles.eyebrow, { fontSize: 11 * scale }]}>YOU ARE READY</Text>
                <Text style={[styles.title, { fontSize: 36 * scale, lineHeight: 42 * scale }]}>Ready to <Text style={styles.accent}>glow?</Text></Text>
                <Text style={[styles.subtitle, { fontSize: 15 * scale, lineHeight: 22 * scale }]}>
                  Start your first scan now. Your photo is only sent when you confirm and tap scan.
                </Text>
              </View>

              <View style={[styles.privacyCard, { borderRadius: 18 * scale, padding: 14 * scale, gap: 12 * scale }]}>
                <View style={[styles.privacyIcon, { width: 42 * scale, height: 42 * scale, borderRadius: 14 * scale }]}>
                  <StepIcon name="lock" size={22 * scale} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.privacyTitle, { fontSize: 14 * scale }]}>Cosmetic guidance, private to you</Text>
                  <Text style={[styles.privacyCopy, { fontSize: 12 * scale, lineHeight: 17 * scale }]}>
                    SkinSnap offers cosmetic skincare notes, not medical diagnosis.
                  </Text>
                </View>
              </View>

              <Pressable
                accessibilityRole="checkbox"
                disabled={under18Selected}
                accessibilityState={{ checked: ageConfirmed, disabled: under18Selected }}
                accessibilityLabel={`I confirm that I am ${MINIMUM_USER_AGE} years of age or older`}
                onPress={() => setAgeConfirmed((confirmed) => !confirmed)}
                style={[styles.ageConfirmation, { marginTop: 18 * scale, marginBottom: 10 * scale }, under18Selected && { opacity: 0.45 }]}
              >
                <View style={[styles.ageCheckbox, ageConfirmed && styles.ageCheckboxSelected]}>
                  {ageConfirmed && <Text style={styles.ageCheckmark}>✓</Text>}
                </View>
                <Text style={[styles.ageConfirmationText, { fontSize: 13 * scale, lineHeight: 18 * scale }]}>
                  I confirm that I am {MINIMUM_USER_AGE} years of age or older.
                </Text>
              </Pressable>

              <Pressable
                accessibilityRole="button"
                accessibilityState={{ selected: under18Selected }}
                onPress={() => {
                  setAgeConfirmed(false);
                  setUnder18Selected(true);
                }}
                style={[styles.under18Choice, { marginBottom: 8 * scale }]}
              >
                <Text style={[styles.under18Text, { fontSize: 12 * scale }]}>I am under 18</Text>
              </Pressable>
              {under18Selected && (
                <Text accessibilityRole="alert" style={[styles.ageBlockMessage, { fontSize: 12 * scale, lineHeight: 18 * scale }]}>
                  SkinSnap is 18+ for launch. Join waitlist for 16+ version.
                </Text>
              )}

              <View style={[styles.legal, { marginTop: 10 * scale }]}>
                <Text style={[styles.legalIntro, { fontSize: 11 * scale }]}>By continuing, you agree to our</Text>
                <View style={styles.legalLinks}>
                  <Pressable accessibilityRole="link" onPress={() => setLegalInfo('Terms of Service')}>
                    <Text style={[styles.legalLink, { fontSize: 12 * scale }]}>Terms of Service</Text>
                  </Pressable>
                  <Text style={styles.legalIntro}>and</Text>
                  <Pressable accessibilityRole="link" onPress={() => setLegalInfo('Privacy Policy')}>
                    <Text style={[styles.legalLink, { fontSize: 12 * scale }]}>Privacy Policy</Text>
                  </Pressable>
                </View>
              </View>
            </View>
          )}

          <View pointerEvents="none" style={{ flex: 1, minHeight: 16 * scale }} />
          <PrimaryButton
            label={step === 5 ? 'Scan Now' : 'Next'}
            onPress={goNext}
            scale={scale}
            disabled={transitioning || (step === 5 && (!ageConfirmed || under18Selected))}
          />
        </Animated.View>
      </ScrollView>

      <Modal visible={!!legalInfo} transparent animationType="fade" onRequestClose={() => setLegalInfo(null)}>
        <View style={styles.modalBackdrop}>
          <View accessibilityViewIsModal style={styles.modalCard}>
            <Text style={styles.modalEyebrow}>SKINSNAP</Text>
            <Text style={styles.modalTitle}>{legalInfo}</Text>
            <Text style={styles.modalCopy}>
              {legalInfo === 'Privacy Policy'
                ? 'With your consent, SkinSnap sends your photo for non-diagnostic cosmetic observations. Photos are not analyzed until you make the request and provide consent.'
                : 'Terms of Service describe cosmetic skincare guidance and subscription rules.'}
            </Text>
            {legalInfo === 'Privacy Policy' && (
              <Pressable accessibilityRole="link" onPress={() => { setLegalInfo(null); router.push('/privacy'); }}>
                <Text style={styles.legalLink}>Read privacy information</Text>
              </Pressable>
            )}
            {legalInfo === 'Terms of Service' && (
              <Pressable accessibilityRole="link" onPress={() => { setLegalInfo(null); router.push('/terms'); }}>
                <Text style={styles.legalLink}>Read service information</Text>
              </Pressable>
            )}
            <Pressable accessibilityRole="button" onPress={() => setLegalInfo(null)} style={styles.modalButton}>
              <Text style={styles.modalButtonText}>Close</Text>
            </Pressable>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#0A0A0A' },
  scroll: { flexGrow: 1, alignItems: 'center' },
  page: { flexGrow: 1, overflow: 'hidden', backgroundColor: '#0A0A0A' },
  header: { flexDirection: 'row', alignItems: 'center', gap: 7, zIndex: 2 },
  brandSpark: { width: 26, alignItems: 'center' },
  sparkText: { color: '#E8C9A0', fontSize: 22 },
  brand: { color: '#F8F5FC', fontFamily: 'InterSemibold', letterSpacing: -0.4 },
  backButton: { justifyContent: 'center', alignItems: 'flex-start' },
  backText: { color: '#E8C9A0', fontSize: 31, lineHeight: 34 },
  skipPill: { backgroundColor: 'rgba(26,26,28,0.82)', borderWidth: 1, borderColor: 'rgba(232,201,160,0.35)', alignItems: 'center', justifyContent: 'center' },
  skipText: { color: '#E8C9A0', fontFamily: 'InterSemibold' },
  dotsWrap: { alignItems: 'center', zIndex: 2 },
  dotsRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center' },
  dot: {},
  heroContent: { flex: 1, paddingBottom: 24 },
  badge: { alignSelf: 'flex-start', marginTop: 18, backgroundColor: 'rgba(212,184,150,0.16)', borderWidth: 1, borderColor: 'rgba(232,201,160,0.35)' },
  badgeText: { color: '#E8C9A0', fontFamily: 'InterSemibold', letterSpacing: 0.7 },
  heroTitle: { color: '#FFFFFF', fontFamily: 'InterExtraBold', letterSpacing: -1.1 },
  accent: { color: '#E8C9A0' },
  heroSubtitle: { color: '#E2DDD8', fontFamily: 'InterRegular', marginTop: 10 },
  body: { flex: 1, paddingTop: 22 },
  headingBlock: { marginBottom: 18 },
  eyebrow: { color: '#D4B896', fontFamily: 'InterSemibold', letterSpacing: 1.1, marginBottom: 8 },
  title: { color: '#FFFFFF', fontFamily: 'InterExtraBold', letterSpacing: -0.7 },
  subtitle: { color: '#C2BCBD', fontFamily: 'InterRegular', marginTop: 8 },
  steps: {},
  howCard: { flexDirection: 'row', alignItems: 'center', gap: 14, backgroundColor: '#1A1A1C', borderWidth: 1, borderColor: '#2E2B29' },
  howIcon: { alignItems: 'center', justifyContent: 'center', backgroundColor: '#2A231B', borderWidth: 1, borderColor: '#8A7458' },
  howTitle: { color: '#F8F5FC', fontFamily: 'InterExtraBold', marginBottom: 4 },
  howCopy: { color: '#C2BCBD', fontFamily: 'InterRegular' },
  proofCard: { backgroundColor: '#171518', borderWidth: 1, borderColor: 'rgba(232,201,160,0.3)' },
  proofTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  proofLabel: { color: '#B7A893', fontFamily: 'InterSemibold', letterSpacing: 0.8 },
  proofSkinType: { color: '#FFFFFF', fontFamily: 'InterExtraBold', marginTop: 2 },
  proofBadge: { backgroundColor: 'rgba(232,201,160,0.14)', borderWidth: 1, borderColor: 'rgba(232,201,160,0.35)' },
  proofBadgeText: { color: '#E8C9A0', fontFamily: 'InterSemibold' },
  proofSectionLabel: { color: '#B7A893', fontFamily: 'InterSemibold', letterSpacing: 0.7 },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap' },
  chip: { backgroundColor: '#29231D', borderWidth: 1, borderColor: '#6D5B45' },
  chipText: { color: '#F3DFC1', fontFamily: 'InterMedium' },
  proofRoutines: { flexDirection: 'row' },
  proofRoutineBox: { flex: 1, backgroundColor: '#1E1D21', borderWidth: 1, borderColor: '#2F2C33', gap: 4 },
  proofRoutineTitle: { color: '#E8C9A0', fontFamily: 'InterExtraBold', marginBottom: 2 },
  proofRoutineItem: { color: '#DDD8DD', fontFamily: 'InterRegular' },
  valueHook: { backgroundColor: 'rgba(232,201,160,0.12)', borderWidth: 1, borderColor: 'rgba(232,201,160,0.4)' },
  valueHookTitle: { color: '#E8C9A0', fontFamily: 'InterExtraBold' },
  valueHookCopy: { color: '#E8E3E8', fontFamily: 'InterRegular', marginTop: 4 },
  privacyCard: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#1A1A1C', borderWidth: 1, borderColor: '#2A2A2C' },
  privacyIcon: { alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(212,184,150,0.12)' },
  privacyTitle: { color: '#F7F4FA', fontFamily: 'InterSemibold', marginBottom: 3 },
  privacyCopy: { color: '#B9B4B5', fontFamily: 'InterRegular' },
  ageConfirmation: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 46 },
  ageCheckbox: { width: 24, height: 24, borderRadius: 7, borderWidth: 1.5, borderColor: '#8B7960', alignItems: 'center', justifyContent: 'center' },
  ageCheckboxSelected: { backgroundColor: '#E8C9A0', borderColor: '#E8C9A0' },
  ageCheckmark: { color: '#181613', fontFamily: 'InterExtraBold', fontSize: 15, lineHeight: 19 },
  ageConfirmationText: { color: '#E6E1DD', fontFamily: 'InterMedium', flex: 1 },
  under18Choice: { alignSelf: 'flex-start', paddingHorizontal: 2, paddingVertical: 6 },
  under18Text: { color: '#E8C9A0', fontFamily: 'InterMedium', textDecorationLine: 'underline' },
  ageBlockMessage: { color: '#F0B6C2', fontFamily: 'InterMedium', textAlign: 'center', marginBottom: 8 },
  legal: { alignItems: 'center', gap: 4 },
  legalIntro: { color: '#A9A3A4', fontFamily: 'InterRegular' },
  legalLinks: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  legalLink: { color: '#E8C9A0', fontFamily: 'InterMedium', textDecorationLine: 'underline' },
  primaryButton: { overflow: 'hidden', alignItems: 'center', justifyContent: 'center', flexDirection: 'row', paddingHorizontal: 24, marginTop: 10 },
  primaryLabel: { color: '#181613', fontFamily: 'InterExtraBold', letterSpacing: -0.25 },
  primaryArrow: { color: '#181613', position: 'absolute', right: 24 },
  modalBackdrop: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, backgroundColor: 'rgba(0,0,0,0.82)' },
  modalCard: { width: '100%', maxWidth: 380, padding: 26, gap: 15, backgroundColor: '#1A1A1C', borderRadius: 24, borderWidth: 1, borderColor: '#3B3735' },
  modalEyebrow: { color: '#D4B896', fontFamily: 'InterSemibold', fontSize: 12, letterSpacing: 3 },
  modalTitle: { color: '#FFF', fontFamily: 'InterExtraBold', fontSize: 26 },
  modalCopy: { color: '#C2BCBC', fontFamily: 'InterRegular', fontSize: 15, lineHeight: 22 },
  modalButton: { backgroundColor: '#E8C9A0', borderRadius: 28, padding: 15, alignItems: 'center' },
  modalButtonText: { color: '#181613', fontFamily: 'InterExtraBold', fontSize: 15 },
});
