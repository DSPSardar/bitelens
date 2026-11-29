import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';
import {
  MIN_AGE,
  MIN_BMI,
  ageOn,
  bmi,
  cmToFtIn,
  displayWeight,
  ftInToCm,
  inputWeightToKg,
  isIsoDate,
  minGoalKg,
  type ActivityLevel,
  type MedicalCondition,
  type PlanRefusalReason,
} from '@bitelens/core';
import { useT } from '@/i18n';
import { track } from '@/lib/analytics';
import { todayIso } from '@/lib/dates';
import { planFromAnswers, useOnboarding } from '@/state/onboarding';
import { Button, Choice, Field, Notice, ProgressBar, Row, Screen, T } from '@/ui/kit';
import { TOUCH, space, useColors } from '@/ui/theme';

const STEPS = [
  'goal',
  'sex',
  'birth',
  'height',
  'weight',
  'goalWeight',
  'activity',
  'food',
  'medical',
] as const;
type Step = (typeof STEPS)[number];
const ACTIVITIES: ActivityLevel[] = ['sedentary', 'light', 'moderate', 'very_active'];
const CONDITIONS: MedicalCondition[] = ['diabetes', 'heart', 'kidney', 'eating_disorder'];

/** A stop screen: why there is no weight-loss plan, and what the user can do instead. */
type Stop = { reason: PlanRefusalReason; loggingAllowed: boolean };

const num = (text: string): number => Number(text.replace(',', '.'));

export default function Onboarding() {
  const t = useT();
  const c = useColors();
  const { answers: a, set, setPending } = useOnboarding();
  const [index, setIndex] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [stop, setStop] = useState<Stop | null>(null);
  const [doctorNote, setDoctorNote] = useState(false);
  const today = todayIso();

  // Text drafts for the numeric steps, prefilled when coming back to edit.
  const [birth, setBirth] = useState(() => {
    const [y, m, d] = (a.birthDate ?? '--').split('-');
    return { d: d ?? '', m: m ?? '', y: y ?? '' };
  });
  const [height, setHeight] = useState(() => {
    if (!a.heightCm) return { cm: '', ft: '', inches: '' };
    const imperial = cmToFtIn(a.heightCm);
    return {
      cm: String(Math.round(a.heightCm)),
      ft: String(imperial.ft),
      inches: String(imperial.inches),
    };
  });
  const [weight, setWeight] = useState(
    a.weightKg ? String(displayWeight(a.weightKg, a.weightUnit)) : '',
  );
  const [goalWeight, setGoalWeight] = useState(
    a.goalKg ? String(displayWeight(a.goalKg, a.weightUnit)) : '',
  );

  // "Just track" skips the goal-weight question.
  const steps = useMemo(
    () => STEPS.filter((s) => !(s === 'goalWeight' && a.goal === 'log')),
    [a.goal],
  );
  const step: Step = steps[Math.min(index, steps.length - 1)] as Step;
  const lowestGoal = a.heightCm ? minGoalKg(a.heightCm) : null;

  function back() {
    setError(null);
    if (doctorNote) return setDoctorNote(false);
    if (stop) return setStop(null);
    if (index === 0) return router.back();
    setIndex(index - 1);
  }

  function advance() {
    track('onboarding_step_completed', { step });
    setError(null);
    if (index < steps.length - 1) return setIndex(index + 1);
    finish();
  }

  /** The end of the quiz: the engine decides whether there is a plan. */
  function finish(acknowledged = a.doctorAcknowledged) {
    const answers = { ...useOnboarding.getState().answers, doctorAcknowledged: acknowledged };
    if (answers.goal === 'log') {
      setPending(true);
      return router.push('/paywall?from=onboarding');
    }
    const result = planFromAnswers(answers, today);
    if (!result) return setError(t('onboarding.missing'));
    if (result.ok) {
      track('plan_created');
      setPending(true);
      return router.push('/your-date');
    }
    if (result.reason === 'doctor_ack_required') return setDoctorNote(true);
    setStop({ reason: result.reason, loggingAllowed: result.loggingAllowed });
  }

  /** Validates the current step with the engine's own rules, then moves on. */
  function next() {
    switch (step) {
      case 'goal':
        return a.goal ? advance() : setError(t('onboarding.pickOne'));
      case 'sex':
        return a.sex ? advance() : setError(t('onboarding.pickOne'));
      case 'birth': {
        const iso = `${birth.y.padStart(4, '0')}-${birth.m.padStart(2, '0')}-${birth.d.padStart(2, '0')}`;
        if (!isIsoDate(iso) || iso > today || ageOn(iso, today) > 110)
          return setError(t('onboarding.birth.invalid'));
        set({ birthDate: iso });
        // Rule 1: under 18 stops here, kindly.
        if (ageOn(iso, today) < MIN_AGE)
          return setStop({ reason: 'under_18', loggingAllowed: false });
        return advance();
      }
      case 'height': {
        const cm =
          a.heightUnit === 'cm'
            ? num(height.cm)
            : ftInToCm(num(height.ft), num(height.inches || '0'));
        if (!(cm >= 120 && cm <= 230)) return setError(t('onboarding.height.invalid'));
        set({ heightCm: Math.round(cm * 10) / 10 });
        return advance();
      }
      case 'weight': {
        const kg = inputWeightToKg(num(weight), a.weightUnit);
        if (!(kg >= 30 && kg <= 300)) return setError(t('onboarding.weight.invalid'));
        set({ weightKg: Math.round(kg * 10) / 10 });
        // Rule 5: no weight-loss plan when the current BMI is already under 18.5.
        if (a.goal === 'lose' && a.heightCm && bmi(kg, a.heightCm) < MIN_BMI) {
          return setStop({ reason: 'current_bmi_too_low', loggingAllowed: true });
        }
        return advance();
      }
      case 'goalWeight': {
        const kg = Math.round(inputWeightToKg(num(goalWeight), a.weightUnit) * 10) / 10;
        if (!(kg > 0)) return setError(t('onboarding.goalWeight.invalid'));
        if (a.weightKg && kg >= a.weightKg) return setError(t('onboarding.goalWeight.notBelow'));
        // Rule 5: the goal must keep BMI at 18.5 or higher.
        if (lowestGoal && kg < lowestGoal) {
          return setError(
            t('onboarding.goalWeight.tooLow', {
              weight: displayWeight(lowestGoal, a.weightUnit),
              unit: a.weightUnit,
            }),
          );
        }
        set({ goalKg: kg });
        return advance();
      }
      case 'activity':
        return a.activity ? advance() : setError(t('onboarding.pickOne'));
      case 'food':
        return a.vegetarian === null ? setError(t('onboarding.pickOne')) : advance();
      case 'medical':
        return a.medicalAnswered ? advance() : setError(t('onboarding.pickOne'));
    }
  }

  // ---------------------------------------------------------------- stop and notice screens
  if (stop) {
    const useLogging = () => {
      set({ goal: 'log' });
      setPending(true);
      router.push('/paywall?from=onboarding');
    };
    return (
      <Screen
        footer={
          <>
            {stop.loggingAllowed ? (
              <Button
                testID="use-logging"
                label={t('onboarding.stop.useLogging')}
                onPress={useLogging}
              />
            ) : null}
            <Button kind="ghost" label={t('common.back')} onPress={back} />
          </>
        }
      >
        <View style={{ flex: 1, justifyContent: 'center', gap: space.md }}>
          <T v="title">{t(`onboarding.stop.${stop.reason}.title`)}</T>
          <T muted>{t(`onboarding.stop.${stop.reason}.body`)}</T>
          {stop.loggingAllowed ? <T muted>{t('onboarding.stop.loggingOffer')}</T> : null}
        </View>
      </Screen>
    );
  }

  if (doctorNote) {
    // Rule 6: the plan is not created until this tap.
    return (
      <Screen
        footer={
          <>
            <Button
              testID="doctor-ack"
              label={t('onboarding.doctor.continue')}
              onPress={() => {
                set({ doctorAcknowledged: true });
                setDoctorNote(false);
                finish(true);
              }}
            />
            <Button kind="ghost" label={t('common.back')} onPress={back} />
          </>
        }
      >
        <View style={{ flex: 1, justifyContent: 'center', gap: space.md }}>
          <T v="title">{t('onboarding.doctor.title')}</T>
          <Notice>{t('onboarding.doctor.body')}</Notice>
          <T muted>{t('common.disclaimer')}</T>
        </View>
      </Screen>
    );
  }

  // ---------------------------------------------------------------- the quiz
  const unitToggle = (unit: string, options: [string, string], onChange: (u: string) => void) => (
    <Row style={{ alignSelf: 'flex-start' }}>
      {options.map((o) => (
        <Pressable
          key={o}
          accessibilityRole="button"
          accessibilityState={{ selected: unit === o }}
          accessibilityLabel={o}
          onPress={() => onChange(o)}
          style={{
            minHeight: TOUCH,
            minWidth: 64,
            alignItems: 'center',
            justifyContent: 'center',
            borderRadius: 999,
            backgroundColor: unit === o ? c.accent : c.sunken,
          }}
        >
          <T v="label" color={unit === o ? c.onAccent : c.muted}>
            {o}
          </T>
        </Pressable>
      ))}
    </Row>
  );

  const toggleCondition = (condition: MedicalCondition) => {
    const has = a.medicalConditions.includes(condition);
    set({
      medicalAnswered: true,
      doctorAcknowledged: false,
      medicalConditions: has
        ? a.medicalConditions.filter((x) => x !== condition)
        : [...a.medicalConditions, condition],
    });
  };

  return (
    <Screen
      footer={
        <>
          {error ? (
            <T color={c.danger} accessibilityLiveRegion="polite">
              {error}
            </T>
          ) : null}
          <Button testID="continue" label={t('common.continue')} onPress={next} />
          {step === 'medical' || step === 'goal' ? (
            <T v="caption" muted center>
              {t('common.disclaimer')}
            </T>
          ) : null}
        </>
      }
    >
      <Row>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('common.back')}
          onPress={back}
          style={{ minWidth: TOUCH, minHeight: TOUCH, justifyContent: 'center' }}
        >
          <T v="heading" color={c.accent}>
            ‹
          </T>
        </Pressable>
        <View style={{ flex: 1 }}>
          <ProgressBar value={(index + 1) / steps.length} />
        </View>
        <T v="caption" muted>
          {t('onboarding.progress', { current: index + 1, total: steps.length })}
        </T>
      </Row>

      <View style={{ gap: space.sm, marginTop: space.md }}>
        <T v="title">{t(`onboarding.${step}.title`)}</T>
        <T muted>{t(`onboarding.${step}.why`)}</T>
      </View>

      <View style={{ gap: space.sm, marginTop: space.sm }} accessibilityRole="radiogroup">
        {step === 'goal' ? (
          <>
            <Choice
              testID="goal-lose"
              label={t('onboarding.goal.lose')}
              hint={t('onboarding.goal.loseHint')}
              selected={a.goal === 'lose'}
              onPress={() => set({ goal: 'lose' })}
            />
            <Choice
              testID="goal-log"
              label={t('onboarding.goal.log')}
              hint={t('onboarding.goal.logHint')}
              selected={a.goal === 'log'}
              onPress={() => set({ goal: 'log' })}
            />
          </>
        ) : null}

        {step === 'sex' ? (
          <>
            <Choice
              testID="sex-female"
              label={t('onboarding.sex.female')}
              selected={a.sex === 'female'}
              onPress={() => set({ sex: 'female' })}
            />
            <Choice
              testID="sex-male"
              label={t('onboarding.sex.male')}
              selected={a.sex === 'male'}
              onPress={() => set({ sex: 'male', pregnantOrBreastfeeding: false })}
            />
          </>
        ) : null}

        {step === 'birth' ? (
          <Row style={{ alignItems: 'flex-end' }}>
            <Field
              testID="birth-day"
              label={t('onboarding.birth.day')}
              keyboardType="number-pad"
              maxLength={2}
              placeholder="DD"
              value={birth.d}
              onChangeText={(d) => setBirth({ ...birth, d })}
            />
            <Field
              testID="birth-month"
              label={t('onboarding.birth.month')}
              keyboardType="number-pad"
              maxLength={2}
              placeholder="MM"
              value={birth.m}
              onChangeText={(m) => setBirth({ ...birth, m })}
            />
            <Field
              testID="birth-year"
              label={t('onboarding.birth.year')}
              keyboardType="number-pad"
              maxLength={4}
              placeholder="YYYY"
              value={birth.y}
              onChangeText={(y) => setBirth({ ...birth, y })}
            />
          </Row>
        ) : null}

        {step === 'height' ? (
          <>
            {unitToggle(a.heightUnit, ['cm', 'ft'], (u) => set({ heightUnit: u as 'cm' | 'ft' }))}
            {a.heightUnit === 'cm' ? (
              <Field
                testID="height-cm"
                label={t('onboarding.height.label')}
                suffix="cm"
                keyboardType="decimal-pad"
                maxLength={5}
                value={height.cm}
                onChangeText={(cm) => setHeight({ ...height, cm })}
              />
            ) : (
              <Row>
                <Field
                  testID="height-ft"
                  label={t('onboarding.height.feet')}
                  suffix="ft"
                  keyboardType="number-pad"
                  maxLength={1}
                  value={height.ft}
                  onChangeText={(ft) => setHeight({ ...height, ft })}
                />
                <Field
                  testID="height-in"
                  label={t('onboarding.height.inches')}
                  suffix="in"
                  keyboardType="number-pad"
                  maxLength={2}
                  value={height.inches}
                  onChangeText={(inches) => setHeight({ ...height, inches })}
                />
              </Row>
            )}
          </>
        ) : null}

        {step === 'weight' ? (
          <>
            {unitToggle(a.weightUnit, ['kg', 'lb'], (u) => set({ weightUnit: u as 'kg' | 'lb' }))}
            <Field
              testID="weight"
              label={t('onboarding.weight.label')}
              suffix={a.weightUnit}
              keyboardType="decimal-pad"
              maxLength={5}
              value={weight}
              onChangeText={setWeight}
            />
          </>
        ) : null}

        {step === 'goalWeight' ? (
          <>
            <Field
              testID="goal-weight"
              label={t('onboarding.goalWeight.label')}
              suffix={a.weightUnit}
              keyboardType="decimal-pad"
              maxLength={5}
              value={goalWeight}
              onChangeText={setGoalWeight}
            />
            {lowestGoal ? (
              <T v="caption" muted>
                {t('onboarding.goalWeight.lowest', {
                  weight: displayWeight(lowestGoal, a.weightUnit),
                  unit: a.weightUnit,
                })}
              </T>
            ) : null}
          </>
        ) : null}

        {step === 'activity'
          ? ACTIVITIES.map((level) => (
              <Choice
                key={level}
                testID={`activity-${level}`}
                label={t(`onboarding.activity.${level}`)}
                hint={t(`onboarding.activity.${level}Hint`)}
                selected={a.activity === level}
                onPress={() => set({ activity: level })}
              />
            ))
          : null}

        {step === 'food' ? (
          <>
            <Choice
              testID="food-all"
              label={t('onboarding.food.all')}
              hint={t('onboarding.food.allHint')}
              selected={a.vegetarian === false}
              onPress={() => set({ vegetarian: false })}
            />
            <Choice
              testID="food-veg"
              label={t('onboarding.food.vegetarian')}
              hint={t('onboarding.food.vegetarianHint')}
              selected={a.vegetarian === true}
              onPress={() => set({ vegetarian: true })}
            />
          </>
        ) : null}

        {step === 'medical' ? (
          <>
            {a.sex === 'female' ? (
              <Choice
                testID="medical-pregnant"
                label={t('onboarding.medical.pregnant')}
                selected={a.pregnantOrBreastfeeding}
                onPress={() =>
                  set({
                    medicalAnswered: true,
                    pregnantOrBreastfeeding: !a.pregnantOrBreastfeeding,
                  })
                }
              />
            ) : null}
            {CONDITIONS.map((condition) => (
              <Choice
                key={condition}
                testID={`medical-${condition}`}
                label={t(`onboarding.medical.${condition}`)}
                selected={a.medicalConditions.includes(condition)}
                onPress={() => toggleCondition(condition)}
              />
            ))}
            <Choice
              testID="medical-none"
              label={t('onboarding.medical.none')}
              selected={
                a.medicalAnswered && !a.pregnantOrBreastfeeding && a.medicalConditions.length === 0
              }
              onPress={() =>
                set({
                  medicalAnswered: true,
                  pregnantOrBreastfeeding: false,
                  medicalConditions: [],
                  doctorAcknowledged: false,
                })
              }
            />
          </>
        ) : null}
      </View>
    </Screen>
  );
}
