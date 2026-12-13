import { useEffect, useState } from 'react';
import {
  Alert,
  Animated,
  BackHandler,
  Easing,
  Image,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import Svg, { Circle, Path } from 'react-native-svg';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { loadPreferences, markOnboardingComplete, saveOnboardingStep, type OnboardingStep } from '../preferences';
import { getOnboardingResumeStep, hasCompletedCurrentOnboarding } from '../flowLogic';
import { MINIMUM_USER_AGE } from '../privacy';
import { responsiveScale } from '../responsive';

const welcomePortrait = require('../../assets/images/upload-sample.webp');
const problemPhoto = require('../../assets/images/onboarding-problem.jpg');
const proofPhoto = require('../../assets/images/onboarding-proof.jpg');

const STEPS: readonly OnboardingStep[] = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];

function ProgressDots({ step, scale }: { step: OnboardingStep; scale: number }) {
  return (
    <View accessibilityLabel={`Onboarding step ${step} of 10`} style={[styles.dotsWrapRow, { gap: 8 * scale }]}>
      <View style={[styles.dotsRow, { gap: 5 * scale }]}>
        {STEPS.map((index) => {
          const active = index === step;
          const done = index < step;
          return (
            <View
              key={index}
              style={{
                width: active ? 20 * scale : 7 * scale,
                height: 7 * scale,
                borderRadius: 4 * scale,
                backgroundColor: active ? '#E8C9A0' : done ? 'rgba(232,201,160,0.62)' : 'rgba(232,201,160,0.2)',
              }}
            />
          );
        })}
      </View>
      <Text style={[styles.stepCounter, { fontSize: 12 * scale }]}>{step}/10</Text>
    </View>
  );
}

function StepIcon({
  name,
  size = 26,
}: {
  name: 'scan' | 'ai' | 'routine' | 'lock' | 'drop' | 'spot' | 'mark' | 'wallet' | 'clock' | 'user';
  size?: number;
}) {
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
      {name === 'drop' && <Path d="M20 5C15 13 9 19 9 25a11 11 0 0 0 22 0C31 19 25 13 20 5Z" />}
      {name === 'spot' && (
        <>
          <Circle cx="20" cy="20" r="12" />
          <Circle cx="16" cy="17" r="2" fill="#E8C9A0" />
          <Circle cx="24" cy="23" r="2" fill="#E8C9A0" />
        </>
      )}
      {name === 'mark' && (
        <>
          <Circle cx="20" cy="20" r="12" />
          <Path d="M14 14l12 12M26 14 14 26" />
        </>
      )}
      {name === 'wallet' && (
        <>
          <Path d="M7 12h24a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V14a2 2 0 0 1 2-2Z" />
          <Path d="M24 20h9v4h-9a2 2 0 0 1 0-4Z" />
        </>
      )}
      {name === 'clock' && (
        <>
          <Circle cx="20" cy="20" r="13" />
          <Path d="M20 12v8l5 3" />
        </>
      )}
      {name === 'user' && (
        <>
          <Circle cx="20" cy="14" r="6" />
          <Path d="M8 33c2-6 7-9 12-9s10 3 12 9" />
        </>
      )}
    </Svg>
  );
}

function TactilePrimaryButton({
  label,
  onPress,
  scale,
  disabled = false,
}: {
  label: string;
  onPress: () => void;
  scale: number;
  disabled?: boolean;
}) {
  const [pressScale] = useState(() => new Animated.Value(1));

  const handlePressIn = () => {
    if (disabled) return;
    Animated.spring(pressScale, {
      toValue: 0.965,
      speed: 38,
      bounciness: 4,
      useNativeDriver: true,
    }).start();
  };

  const handlePressOut = () => {
    Animated.spring(pressScale, {
      toValue: 1,
      speed: 28,
      bounciness: 6,
      useNativeDriver: true,
    }).start();
  };

  return (
    <Animated.View style={{ transform: [{ scale: pressScale }] }}>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ disabled }}
        disabled={disabled}
        onPress={onPress}
        onPressIn={handlePressIn}
        onPressOut={handlePressOut}
        style={({ pressed }) => [
          styles.primaryButton,
          {
            minHeight: 58 * scale,
            borderRadius: 30 * scale,
            opacity: disabled ? 0.45 : pressed ? 0.92 : 1,
          },
        ]}
      >
        <LinearGradient
          colors={['#F0D6AE', '#E8C9A0', '#D4B896']}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={[StyleSheet.absoluteFill, { borderRadius: 30 * scale }]}
        />
        <Text style={[styles.primaryLabel, { fontSize: 18 * scale }]}>{label}</Text>
        <Text style={[styles.primaryArrow, { fontSize: 22 * scale }]}>→</Text>
      </Pressable>
    </Animated.View>
  );
}

function HookCard({ text, scale }: { text: string; scale: number }) {
  return (
    <View style={[styles.hookCard, { borderRadius: 16 * scale, padding: 13 * scale, marginTop: 14 * scale }]}>
      <Text style={[styles.hookText, { fontSize: 13.5 * scale, lineHeight: 19 * scale }]}>{text}</Text>
    </View>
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
  const [offsetX] = useState(() => new Animated.Value(0));
  const [offsetY] = useState(() => new Animated.Value(0));
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const pageWidth = Math.min(width, 520);
  const scale = responsiveScale(pageWidth);

  useEffect(() => {
    let active = true;
    loadPreferences().then((preferences) => {
      if (!active) return;
      if (hasCompletedCurrentOnboarding(preferences)) {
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
        const previousStep = (step - 1) as OnboardingStep;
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
    opacity.setValue(0.65);
    offsetX.setValue(direction * 22);
    offsetY.setValue(6);
    const animation = Animated.parallel([
      Animated.timing(opacity, {
        toValue: 1,
        duration: 240,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.spring(offsetX, {
        toValue: 0,
        speed: 22,
        bounciness: 3,
        useNativeDriver: true,
      }),
      Animated.spring(offsetY, {
        toValue: 0,
        speed: 22,
        bounciness: 3,
        useNativeDriver: true,
      }),
    ]);
    animation.start(({ finished }) => { if (finished) setTransitioning(false); });
    return () => animation.stop();
  }, [direction, offsetX, offsetY, opacity, ready, step]);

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
    if (step < 10) {
      void goToStep((step + 1) as OnboardingStep, 1);
      return;
    }
    void finishAndScan();
  };

  const goSkip = () => {
    if (step < 10) {
      void goToStep(10, 1);
      return;
    }
    void finishAndScan();
  };

  const goBack = () => {
    if (step > 1) {
      void goToStep((step - 1) as OnboardingStep, -1);
    }
  };

  const hasFullPhoto = step === 1 || step === 2 || step === 6;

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
              transform: [{ translateX: offsetX }, { translateY: offsetY }],
            },
          ]}
        >
          {step === 1 && <Image source={welcomePortrait} style={StyleSheet.absoluteFill} resizeMode="cover" accessible={false} />}
          {step === 2 && <Image source={problemPhoto} style={StyleSheet.absoluteFill} resizeMode="cover" accessible={false} />}
          {step === 6 && <Image source={proofPhoto} style={StyleSheet.absoluteFill} resizeMode="cover" accessible={false} />}
          <LinearGradient
            colors={
              hasFullPhoto
                ? ['rgba(6,6,8,0.52)', 'rgba(6,6,8,0.22)', 'rgba(6,6,8,0.96)']
                : ['rgba(10,10,10,0.95)', 'rgba(10,10,10,0.88)', 'rgba(10,10,10,0.98)']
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
              accessibilityLabel="Skip to start scan"
              onPress={goSkip}
              style={({ pressed }) => [styles.skipPill, { minHeight: 38 * scale, paddingHorizontal: 14 * scale, borderRadius: 20 * scale, opacity: pressed ? 0.78 : 1 }]}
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
              <HookCard text="Your skin has a story, let's read it." scale={scale} />
            </View>
          )}

          {step === 2 && (
            <View style={styles.heroContent}>
              <View style={[styles.badge, { borderRadius: 20 * scale, paddingHorizontal: 13 * scale, paddingVertical: 8 * scale }]}>
                <Text style={[styles.badgeText, { fontSize: 11 * scale }]}>THE PROBLEM</Text>
              </View>
              <View style={{ flex: 1 }} />
              <Text style={[styles.heroTitle, { fontSize: 38 * scale, lineHeight: 44 * scale }]}>
                Tired of <Text style={styles.accent}>guessing</Text> your routine?
              </Text>
              <HookCard text="You buy many creams, but nothing works, because you don't know your skin." scale={scale} />
            </View>
          )}

          {step === 3 && (
            <View style={styles.body}>
              <View style={styles.headingBlock}>
                <Text style={[styles.eyebrow, { fontSize: 11 * scale }]}>WHY GUESSING HURTS</Text>
                <Text style={[styles.title, { fontSize: 31 * scale, lineHeight: 38 * scale }]}>
                  Wrong routine can <Text style={styles.accent}>damage</Text> your skin
                </Text>
              </View>
              <View style={[styles.cardsList, { gap: 12 * scale }]}>
                {[
                  { icon: 'drop' as const, title: 'Dry, tight skin', copy: 'Harsh products strip your skin and make dry spots worse.' },
                  { icon: 'spot' as const, title: 'Breakouts & bumps', copy: 'Heavy creams clog pores when your skin needs light care.' },
                  { icon: 'mark' as const, title: 'Dark spots & dull look', copy: 'Mixing random products slows down your natural glow.' },
                ].map((item) => (
                  <View key={item.title} style={[styles.infoCard, { borderRadius: 18 * scale, padding: 15 * scale }]}>
                    <View style={[styles.cardIcon, { width: 46 * scale, height: 46 * scale, borderRadius: 15 * scale }]}>
                      <StepIcon name={item.icon} size={24 * scale} />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.cardTitle, { fontSize: 15.5 * scale }]}>{item.title}</Text>
                      <Text style={[styles.cardCopy, { fontSize: 12.5 * scale, lineHeight: 18 * scale }]}>{item.copy}</Text>
                    </View>
                  </View>
                ))}
              </View>
              <HookCard text="Guessing is costing you money and your glow. Every wrong cream makes it worse." scale={scale} />
            </View>
          )}

          {step === 4 && (
            <View style={styles.body}>
              <View style={styles.headingBlock}>
                <Text style={[styles.eyebrow, { fontSize: 11 * scale }]}>HOW IT WORKS</Text>
                <Text style={[styles.title, { fontSize: 31 * scale, lineHeight: 38 * scale }]}>Three easy steps</Text>
              </View>
              <View style={[styles.cardsList, { gap: 12 * scale }]}>
                {[
                  { icon: 'scan' as const, title: '1. Scan your face', copy: 'Take one clear photo in good light.' },
                  { icon: 'ai' as const, title: '2. AI understands your skin', copy: 'See shine, dryness, texture, pores, and marks.' },
                  { icon: 'routine' as const, title: '3. Get your routine', copy: 'Follow a simple morning and night plan.' },
                ].map((item) => (
                  <View key={item.title} style={[styles.infoCard, { borderRadius: 18 * scale, padding: 15 * scale }]}>
                    <View style={[styles.cardIcon, { width: 48 * scale, height: 48 * scale, borderRadius: 16 * scale }]}>
                      <StepIcon name={item.icon} size={26 * scale} />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.cardTitle, { fontSize: 15.5 * scale }]}>{item.title}</Text>
                      <Text style={[styles.cardCopy, { fontSize: 12.5 * scale, lineHeight: 18 * scale }]}>{item.copy}</Text>
                    </View>
                  </View>
                ))}
              </View>
              <HookCard text="No guessing again, just scan and know." scale={scale} />
            </View>
          )}

          {step === 5 && (
            <View style={styles.body}>
              <View style={styles.headingBlock}>
                <Text style={[styles.eyebrow, { fontSize: 11 * scale }]}>WHAT YOU GET</Text>
                <Text style={[styles.title, { fontSize: 29 * scale, lineHeight: 36 * scale }]}>
                  See your skin type, concerns, and routine
                </Text>
              </View>
              <View style={[styles.proofCard, { borderRadius: 20 * scale, padding: 15 * scale }]}>
                <View style={styles.proofTop}>
                  <View>
                    <Text style={[styles.proofLabel, { fontSize: 10 * scale }]}>SKIN TYPE</Text>
                    <Text style={[styles.proofSkinType, { fontSize: 22 * scale }]}>Combination</Text>
                  </View>
                  <View style={[styles.proofBadge, { borderRadius: 14 * scale, paddingHorizontal: 10 * scale, paddingVertical: 5 * scale }]}>
                    <Text style={[styles.proofBadgeText, { fontSize: 11 * scale }]}>CLEAR SCAN</Text>
                  </View>
                </View>
                <Text style={[styles.proofSectionLabel, { fontSize: 10.5 * scale, marginTop: 12 * scale }]}>CONCERN CHIPS</Text>
                <View style={[styles.chipRow, { gap: 7 * scale, marginTop: 6 * scale }]}>
                  {['T-Zone Shine', 'Dry Cheeks', 'Visible Pores'].map((chip) => (
                    <View key={chip} style={[styles.chip, { borderRadius: 15 * scale, paddingHorizontal: 10 * scale, paddingVertical: 5 * scale }]}>
                      <Text style={[styles.chipText, { fontSize: 11.5 * scale }]}>{chip}</Text>
                    </View>
                  ))}
                </View>
                <View style={[styles.proofRoutines, { gap: 9 * scale, marginTop: 13 * scale }]}>
                  <View style={[styles.proofRoutineBox, { borderRadius: 14 * scale, padding: 11 * scale }]}>
                    <Text style={[styles.proofRoutineTitle, { fontSize: 12 * scale }]}>☀ Morning</Text>
                    <Text style={[styles.proofRoutineItem, { fontSize: 11.5 * scale }]}>1. Gentle cleanser</Text>
                    <Text style={[styles.proofRoutineItem, { fontSize: 11.5 * scale }]}>2. Light cream + SPF</Text>
                  </View>
                  <View style={[styles.proofRoutineBox, { borderRadius: 14 * scale, padding: 11 * scale }]}>
                    <Text style={[styles.proofRoutineTitle, { fontSize: 12 * scale }]}>🌙 Evening</Text>
                    <Text style={[styles.proofRoutineItem, { fontSize: 11.5 * scale }]}>1. Gentle wash</Text>
                    <Text style={[styles.proofRoutineItem, { fontSize: 11.5 * scale }]}>2. Barrier moisturizer</Text>
                  </View>
                </View>
              </View>
              <HookCard text="You will know exactly what your skin needs, morning and night." scale={scale} />
            </View>
          )}

          {step === 6 && (
            <View style={styles.heroContent}>
              <View style={[styles.badge, { borderRadius: 20 * scale, paddingHorizontal: 13 * scale, paddingVertical: 8 * scale }]}>
                <Text style={[styles.badgeText, { fontSize: 11 * scale }]}>BEFORE & AFTER</Text>
              </View>
              <View style={{ flex: 1 }} />
              <View style={[styles.splitLabels, { marginBottom: 10 * scale }]}>
                <View style={[styles.splitPill, { borderRadius: 14 * scale, paddingHorizontal: 10 * scale, paddingVertical: 5 * scale }]}>
                  <Text style={[styles.splitPillText, { fontSize: 11 * scale }]}>Before: Guessing</Text>
                </View>
                <View style={[styles.splitPillGold, { borderRadius: 14 * scale, paddingHorizontal: 10 * scale, paddingVertical: 5 * scale }]}>
                  <Text style={[styles.splitPillGoldText, { fontSize: 11 * scale }]}>After: Clear Routine</Text>
                </View>
              </View>
              <Text style={[styles.heroTitle, { fontSize: 38 * scale, lineHeight: 44 * scale }]}>
                Real skin, <Text style={styles.accent}>real results</Text>
              </Text>
              <HookCard text="People who know their skin, glow faster. Your glow is waiting." scale={scale} />
            </View>
          )}

          {step === 7 && (
            <View style={styles.body}>
              <View style={styles.headingBlock}>
                <Text style={[styles.eyebrow, { fontSize: 11 * scale }]}>MADE FOR ONE PERSON</Text>
                <Text style={[styles.title, { fontSize: 30 * scale, lineHeight: 37 * scale }]}>
                  Not for everybody, <Text style={styles.accent}>only for you</Text>
                </Text>
              </View>
              <View style={[styles.compareCard, { borderRadius: 18 * scale, padding: 15 * scale, gap: 12 * scale }]}>
                <View style={[styles.compareRow, { opacity: 0.65 }]}>
                  <View style={[styles.cardIcon, { width: 42 * scale, height: 42 * scale, borderRadius: 14 * scale }]}>
                    <StepIcon name="user" size={22 * scale} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.cardTitle, { fontSize: 14.5 * scale }]}>Someone else&apos;s cream</Text>
                    <Text style={[styles.cardCopy, { fontSize: 12 * scale }]}>Made for oily skin. Leaves dry skin tight and flaky.</Text>
                  </View>
                </View>
                <View style={styles.compareDivider} />
                <View style={styles.compareRow}>
                  <View style={[styles.cardIconGold, { width: 42 * scale, height: 42 * scale, borderRadius: 14 * scale }]}>
                    <StepIcon name="ai" size={22 * scale} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.cardTitleGold, { fontSize: 15 * scale }]}>Your SkinSnap routine</Text>
                    <Text style={[styles.cardCopy, { fontSize: 12.5 * scale }]}>Built from your own photo, your skin finish, and your daily needs.</Text>
                  </View>
                </View>
              </View>
              <HookCard text="Your skin is not like her skin. Your routine must be only for you." scale={scale} />
            </View>
          )}

          {step === 8 && (
            <View style={styles.body}>
              <View style={styles.headingBlock}>
                <Text style={[styles.eyebrow, { fontSize: 11 * scale }]}>WHAT YOU LOSE BY WAITING</Text>
                <Text style={[styles.title, { fontSize: 31 * scale, lineHeight: 38 * scale }]}>
                  If you skip, you <Text style={styles.accent}>keep guessing</Text>
                </Text>
              </View>
              <View style={[styles.cardsList, { gap: 12 * scale }]}>
                <View style={[styles.infoCard, { borderRadius: 18 * scale, padding: 16 * scale }]}>
                  <View style={[styles.cardIcon, { width: 48 * scale, height: 48 * scale, borderRadius: 16 * scale }]}>
                    <StepIcon name="wallet" size={26 * scale} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.cardTitle, { fontSize: 16 * scale }]}>Money wasted on creams</Text>
                    <Text style={[styles.cardCopy, { fontSize: 13 * scale, lineHeight: 18 * scale }]}>
                      Buying another bottle without knowing your skin just fills your shelf.
                    </Text>
                  </View>
                </View>
                <View style={[styles.infoCard, { borderRadius: 18 * scale, padding: 16 * scale }]}>
                  <View style={[styles.cardIcon, { width: 48 * scale, height: 48 * scale, borderRadius: 16 * scale }]}>
                    <StepIcon name="clock" size={26 * scale} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.cardTitle, { fontSize: 16 * scale }]}>Months of time wasted</Text>
                    <Text style={[styles.cardCopy, { fontSize: 13 * scale, lineHeight: 18 * scale }]}>
                      Trial and error takes months before you notice what does not work.
                    </Text>
                  </View>
                </View>
              </View>
              <HookCard text="One scan can save you months of guessing and money wasted." scale={scale} />
            </View>
          )}

          {step === 9 && (
            <View style={styles.body}>
              <View style={styles.headingBlock}>
                <Text style={[styles.eyebrow, { fontSize: 11 * scale }]}>YOUR TURN</Text>
                <Text style={[styles.title, { fontSize: 31 * scale, lineHeight: 38 * scale }]}>
                  Your personal routine is <Text style={styles.accent}>waiting</Text>
                </Text>
              </View>
              <View style={[styles.lockedCard, { borderRadius: 20 * scale, padding: 16 * scale }]}>
                <View style={styles.lockedHeader}>
                  <View style={[styles.cardIconGold, { width: 44 * scale, height: 44 * scale, borderRadius: 15 * scale }]}>
                    <StepIcon name="lock" size={23 * scale} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.cardTitleGold, { fontSize: 15.5 * scale }]}>Locked Routine Preview</Text>
                    <Text style={[styles.cardCopy, { fontSize: 12 * scale }]}>Ready as soon as you scan your face</Text>
                  </View>
                </View>
                <View style={[styles.blurredBox, { borderRadius: 14 * scale, padding: 12 * scale, marginTop: 12 * scale }]}>
                  <Text style={[styles.blurredText, { fontSize: 13 * scale }]}>☀ Morning: ░░░░░░ ░░░░░░░░ ░░░░</Text>
                  <Text style={[styles.blurredText, { fontSize: 13 * scale, marginTop: 7 * scale }]}>🌙 Evening: ░░░░░░░ ░░░░░ ░░░░░░</Text>
                  <Text style={[styles.blurredText, { fontSize: 13 * scale, marginTop: 7 * scale }]}>✦ Skin Type: ░░░░░░░░░ · 3 tips</Text>
                </View>
              </View>
              <HookCard text="Your routine is already ready, unlock it to see it." scale={scale} />
            </View>
          )}

          {step === 10 && (
            <View style={styles.body}>
              <View style={styles.headingBlock}>
                <Text style={[styles.eyebrow, { fontSize: 11 * scale }]}>FINAL STEP</Text>
                <Text style={[styles.title, { fontSize: 36 * scale, lineHeight: 42 * scale }]}>
                  Ready to <Text style={styles.accent}>glow?</Text>
                </Text>
              </View>
              <HookCard text="Tap Scan Now, see your skin, unlock your routine, start glowing today." scale={scale} />

              <Pressable
                accessibilityRole="checkbox"
                disabled={under18Selected}
                accessibilityState={{ checked: ageConfirmed, disabled: under18Selected }}
                accessibilityLabel={`I confirm that I am ${MINIMUM_USER_AGE} years of age or older`}
                onPress={() => setAgeConfirmed((confirmed) => !confirmed)}
                style={[styles.ageConfirmation, { marginTop: 18 * scale, marginBottom: 8 * scale }, under18Selected && { opacity: 0.45 }]}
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

              <View style={[styles.legal, { marginTop: 8 * scale }]}>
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
          <TactilePrimaryButton
            label={step === 10 ? 'Scan Now' : 'Next'}
            onPress={goNext}
            scale={scale}
            disabled={transitioning || (step === 10 && (!ageConfirmed || under18Selected))}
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
  skipPill: { backgroundColor: 'rgba(26,26,28,0.85)', borderWidth: 1, borderColor: 'rgba(232,201,160,0.38)', alignItems: 'center', justifyContent: 'center' },
  skipText: { color: '#E8C9A0', fontFamily: 'InterSemibold' },
  dotsWrap: { alignItems: 'center', zIndex: 2 },
  dotsWrapRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center' },
  dotsRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center' },
  stepCounter: { color: '#D4B896', fontFamily: 'InterSemibold' },
  heroContent: { flex: 1, paddingBottom: 18 },
  badge: { alignSelf: 'flex-start', marginTop: 18, backgroundColor: 'rgba(212,184,150,0.16)', borderWidth: 1, borderColor: 'rgba(232,201,160,0.35)' },
  badgeText: { color: '#E8C9A0', fontFamily: 'InterSemibold', letterSpacing: 0.7 },
  heroTitle: { color: '#FFFFFF', fontFamily: 'InterExtraBold', letterSpacing: -1.1 },
  accent: { color: '#E8C9A0' },
  body: { flex: 1, paddingTop: 18 },
  headingBlock: { marginBottom: 16 },
  eyebrow: { color: '#D4B896', fontFamily: 'InterSemibold', letterSpacing: 1.1, marginBottom: 7 },
  title: { color: '#FFFFFF', fontFamily: 'InterExtraBold', letterSpacing: -0.7 },
  cardsList: {},
  infoCard: { flexDirection: 'row', alignItems: 'center', gap: 14, backgroundColor: '#1A1A1C', borderWidth: 1, borderColor: '#2E2B29' },
  cardIcon: { alignItems: 'center', justifyContent: 'center', backgroundColor: '#28221A', borderWidth: 1, borderColor: '#6D5B45' },
  cardIconGold: { alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(232,201,160,0.18)', borderWidth: 1, borderColor: '#E8C9A0' },
  cardTitle: { color: '#F8F5FC', fontFamily: 'InterExtraBold', marginBottom: 3 },
  cardTitleGold: { color: '#E8C9A0', fontFamily: 'InterExtraBold', marginBottom: 3 },
  cardCopy: { color: '#C7C1C2', fontFamily: 'InterRegular' },
  hookCard: { backgroundColor: 'rgba(232,201,160,0.12)', borderWidth: 1, borderColor: 'rgba(232,201,160,0.42)' },
  hookText: { color: '#F6E7CF', fontFamily: 'InterSemibold' },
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
  splitLabels: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  splitPill: { backgroundColor: 'rgba(18,18,20,0.86)', borderWidth: 1, borderColor: '#4A4644' },
  splitPillText: { color: '#D6D1D3', fontFamily: 'InterSemibold' },
  splitPillGold: { backgroundColor: 'rgba(232,201,160,0.2)', borderWidth: 1, borderColor: '#E8C9A0' },
  splitPillGoldText: { color: '#F7E7CE', fontFamily: 'InterExtraBold' },
  compareCard: { backgroundColor: '#171518', borderWidth: 1, borderColor: '#35302D' },
  compareRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  compareDivider: { height: 1, backgroundColor: '#2C2826' },
  lockedCard: { backgroundColor: '#171518', borderWidth: 1, borderColor: 'rgba(232,201,160,0.38)' },
  lockedHeader: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  blurredBox: { backgroundColor: '#222026', borderWidth: 1, borderColor: '#36323C' },
  blurredText: { color: '#9D96A3', fontFamily: 'InterMedium' },
  ageConfirmation: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 48 },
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
  primaryButton: { overflow: 'hidden', alignItems: 'center', justifyContent: 'center', flexDirection: 'row', paddingHorizontal: 24, marginTop: 10, borderWidth: 1, borderColor: 'rgba(255,244,224,0.45)' },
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
