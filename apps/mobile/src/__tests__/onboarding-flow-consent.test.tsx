/**
 * Onboarding (K-306, ADR-072): who sees it, and the walk through it. Routes are rendered from the real src/app folder;
 * the services are faked — the answers that route (signed in, onboarding state) and the profile save. The route's
 * branches themselves are onboarding-route.test.ts; the screens taken off the walk, onboarding-retired.test.tsx.
 */
import { mockState, mockProfile, mockConsentAnswer, mockApi, mockQueue, mockConsents, mockWithdrawHealthData, mockReport, mockKeepOnPhone, THIS_YEAR, SUGGESTED_YEAR, open, settle, press, choose, wheel, turn, consentCalls, continueButton, walkTo, endWalk, tapRow, confirmSuggestions } from './support/onboardingFlow';

import { AccessibilityInfo, StyleSheet } from 'react-native';
import { act, fireEvent, screen } from 'expo-router/testing-library';

import { t } from '@/copy';
import { palettes, tokens } from '@/theme/tokens';
import { onboardingParams } from '@/onboarding/params';

describe('#ob-consent: the health data consent (K-312, ADR-007, GDPR Art. 9)', () => {
  test('what it covers in three lines; the full text, whose version is recorded, one tap away', async () => {
    await walkTo('consent');
    expect(screen.getByRole('header', { name: t('onboarding.consent.title') })).toBeOnTheScreen();
    expect(screen.getByText(t('onboarding.consent.why'))).toBeOnTheScreen();
    for (const line of ['kept', 'sold', 'deleted']) expect(screen.getByText(t(`onboarding.consent.${line}`))).toBeOnTheScreen();
    expect(screen.queryByText(t('consent.health_data.points.collected'))).toBeNull();
    await press(t('onboarding.consent.fullText'));
    expect(screen.getByText(t('consent.health_data.points.collected'))).toBeOnTheScreen();
    // Opened, it closes again with the same link, which says whether it is open.
    expect(screen.getByRole('button', { name: t('onboarding.consent.hideText') })).toHaveProp('accessibilityState', { expanded: true });
    await press(t('onboarding.consent.hideText'));
    expect(screen.queryByText(t('consent.health_data.points.collected'))).toBeNull();
  });


  test('"Allow" records the version of that text, then moves on', async () => {
    const router = await walkTo('consent');
    await press(t('onboarding.healthData.allow'));
    expect(mockApi.PUT).toHaveBeenCalledWith('/v1/consents/{kind}', {
      params: { path: { kind: 'HEALTH_DATA' } },
      body: { textVersion: t('consent.health_data.version') },
    });
    expect(mockConsents.remember).toHaveBeenCalledWith('HEALTH_DATA', 'GRANTED');
    expect(router.getPathname()).toBe('/onboarding/about');
  });

  test('"Not now": nothing recorded; it says what that means, and the way on is "Continue without"', async () => {
    const router = await walkTo('consent');
    await press(t('onboarding.healthData.notNow'));
    expect(router.getPathname()).toBe('/onboarding/health-data');
    expect(screen.getByText(t('onboarding.healthData.declinedNote'))).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: t('onboarding.healthData.allow') })).toBeOnTheScreen();
    await press(t('onboarding.consent.continueWithout'));
    expect(router.getPathname()).toBe('/onboarding/about');
    expect(mockApi.PUT).not.toHaveBeenCalled();
    expect(screen.queryByRole('adjustable', { name: t('onboarding.about.weight') })).toBeNull();
  });

  test('declined all the way: no health record is sent', async () => {
    await walkTo('activity');
    await endWalk();
    expect(mockQueue.record).not.toHaveBeenCalled();
    expect(mockProfile.store).toHaveBeenCalledWith(expect.not.objectContaining({ food: expect.anything() }));
  });

  test('a consent the server did not record says so, and does not move on', async () => {
    mockState.consentStatus = 503;
    const router = await walkTo('consent');
    await press(t('onboarding.healthData.allow'));
    // The server answered (503): not called a connection problem.
    expect(screen.getByText(t('onboarding.serverError'))).toBeOnTheScreen();
    expect(router.getPathname()).toBe('/onboarding/health-data');
  });

  test('allowed: the weight is asked, and goes as the first weigh-in after the profile; no waist, no foods', async () => {
    const order: string[] = [];
    mockQueue.record.mockImplementation(async (record) => (order.push((record as { kind: string }).kind), true));
    mockProfile.store.mockImplementation(async (profile) => {
      order.push('profile');
      return profile;
    });
    await walkTo('activity', { allow: true });
    await endWalk();
    expect(order).toEqual(['profile', 'weighIn']);
    expect(mockQueue.record).toHaveBeenCalledWith({
      kind: 'weighIn',
      body: expect.objectContaining({
        kg: onboardingParams.wheelStart.weight_kg + onboardingParams.weightWheel.step_kg,
        source: 'MANUAL',
        clientId: expect.stringMatching(/^[0-9a-f-]{36}$/),
      }),
    });
  });

  test('allowed, the weight counts only once its wheel is moved: the suggestion is never sent as a weigh-in', async () => {
    await walkTo('about', { allow: true });
    await confirmSuggestions();
    await press(t('onboarding.about.male'));
    expect(continueButton()).toBeDisabled();
    // VoiceOver hears why: the weight is not set yet, and how to set it (review #463).
    expect(wheel(t('onboarding.about.weight')).props.accessibilityValue.text).toBe(
      t('onboarding.wheel.unset', { value: `${onboardingParams.wheelStart.weight_kg}.0 ${t('units.kgUnit')}` }),
    );
    expect(wheel(t('onboarding.about.weight')).props.accessibilityHint).toBe(t('onboarding.wheel.unsetHint'));
    await turn(t('onboarding.about.weight'), 'decrement');
    expect(continueButton()).toBeEnabled();
    expect(wheel(t('onboarding.about.weight')).props.accessibilityHint).toBeUndefined();
  });

  test('while "Allow" is on its way, "Not now" and back are off: the last choice is the one that counts', async () => {
    let answer: (value: Awaited<ReturnType<typeof mockConsentAnswer>>) => void = () => {};
    mockApi.PUT.mockImplementation(() => new Promise((resolve) => (answer = resolve)));
    await walkTo('consent');
    const overlapNote = jest.spyOn(console, 'error').mockImplementation(() => {});
    try {
      await act(async () => {
        void fireEvent.press(screen.getByRole('button', { name: t('onboarding.healthData.allow') }));
        void fireEvent.press(screen.getByRole('button', { name: t('onboarding.healthData.allow') }));
      });
    } finally {
      overlapNote.mockRestore();
    }
    expect(mockApi.PUT).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('button', { name: t('onboarding.healthData.notNow') })).toBeDisabled();
    expect(screen.getByRole('button', { name: t('onboarding.back') })).toBeDisabled();
    await act(async () => answer({ data: { status: 'GRANTED' }, response: new Response(null, { status: 200 }) }));
  });

  test('allowed, the consent can be taken back here: withdrawn on the server, the weight cleared, not asked again', async () => {
    const router = await walkTo('about', { allow: true });
    await press(t('onboarding.about.male'));
    await turn(t('onboarding.about.weight'), 'increment');
    await press(t('onboarding.back'));
    expect(router.getPathname()).toBe('/onboarding/health-data');
    await press(t('onboarding.healthData.withdraw'));
    // K-231: the one path that confirms the deletion on the server and forgets the phone's health entries.
    expect(mockWithdrawHealthData).toHaveBeenCalledTimes(1);
    expect(router.getPathname()).toBe('/onboarding/about');
    expect(screen.queryByRole('adjustable', { name: t('onboarding.about.weight') })).toBeNull();
    await press(t('onboarding.back'));
    await press(t('onboarding.healthData.allow'));
    expect(continueButton()).toBeDisabled(); // the weight went with the consent: set again before going on
  });

  test('declined, then back and allowed: the weight is asked', async () => {
    await walkTo('about');
    await confirmSuggestions();
    expect(screen.queryByRole('adjustable', { name: t('onboarding.about.weight') })).toBeNull();
    await press(t('onboarding.back'));
    await press(t('onboarding.healthData.allow'));
    expect(wheel(t('onboarding.about.weight'))).toBeOnTheScreen();
  });

  test('changing the units after setting a weight clears it: 84.5 kg must not become 84.5 lb', async () => {
    await walkTo('about', { allow: true });
    await confirmSuggestions();
    await press(t('onboarding.about.male'));
    await turn(t('onboarding.about.weight'), 'increment');
    expect(continueButton()).toBeEnabled();
    await press(t('settings.units.imperial'));
    expect(continueButton()).toBeDisabled();
  });

  test('imperial weight all the way: 180 lb goes as 81.65 kg', async () => {
    await walkTo('about', { allow: true });
    await confirmSuggestions();
    await press(t('settings.units.imperial'));
    const start = Number(String(wheel(t('onboarding.about.weight')).props.accessibilityValue.text).split(' ')[0]);
    await turn(t('onboarding.about.weight'), start > 180 ? 'decrement' : 'increment', Math.abs(start - 180));
    await press(t('onboarding.about.male'));
    await press(t('onboarding.continue'));
    await endWalk();
    expect(mockQueue.record).toHaveBeenCalledWith(expect.objectContaining({ kind: 'weighIn', body: expect.objectContaining({ kg: 81.65 }) }));
    expect(mockQueue.record).toHaveBeenCalledTimes(1); // no waist: not asked any more (ADR-072 #2)
    expect(mockProfile.store).toHaveBeenCalledWith(expect.objectContaining({ units: 'IMPERIAL' }));
  });

  describe('the optional waist on the about step (K-1272, ADR-098 #4)', () => {
    const waistField = () => screen.getByLabelText(t('onboarding.about.waist.centimetres'));
    const typeWaist = async (text: string) => {
      await fireEvent.changeText(waistField(), text);
      await act(async () => {});
    };

    test('allowed: the waist is asked as an optional field; left empty it blocks nothing and nothing is queued for it', async () => {
      await walkTo('about', { allow: true });
      await confirmSuggestions();
      expect(waistField()).toBeOnTheScreen();
      expect(screen.getByText(t('onboarding.about.waist.why'))).toBeOnTheScreen();
      await press(t('onboarding.about.male'));
      await turn(t('onboarding.about.weight'), 'increment');
      expect(continueButton()).toBeEnabled();
      await press(t('onboarding.continue'));
      await endWalk();
      expect(mockQueue.record).not.toHaveBeenCalledWith(expect.objectContaining({ kind: 'waist' }));
    });

    test('typed, it goes after the weigh-in, in cm, on the same step; no body fat figure is on the screen (U4)', async () => {
      const order: string[] = [];
      mockQueue.record.mockImplementation(async (record) => (order.push((record as { kind: string }).kind), true));
      await walkTo('about', { allow: true });
      await confirmSuggestions();
      await press(t('onboarding.about.female'));
      await turn(t('onboarding.about.weight'), 'increment');
      await typeWaist('72.5');
      expect(screen.queryByText(/body fat|fat percent|\d\s?%/i)).toBeNull();
      await press(t('onboarding.continue'));
      await endWalk();
      expect(order).toEqual(['weighIn', 'waist']);
      expect(mockQueue.record).toHaveBeenCalledWith({
        kind: 'waist',
        body: { clientId: expect.stringMatching(/^[0-9a-f-]{36}$/), measuredOn: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/), cm: 72.5 },
      });
    });

    test('a waist that is not a number holds Continue back; clearing it frees it', async () => {
      await walkTo('about', { allow: true });
      await confirmSuggestions();
      await press(t('onboarding.about.female'));
      await turn(t('onboarding.about.weight'), 'increment');
      await typeWaist('abc');
      expect(continueButton()).toBeDisabled();
      await typeWaist('');
      expect(continueButton()).toBeEnabled();
    });

    test('imperial: asked in inches', async () => {
      await walkTo('about', { allow: true });
      await confirmSuggestions();
      await press(t('settings.units.imperial'));
      expect(screen.getByLabelText(t('onboarding.about.waist.inches'))).toBeOnTheScreen();
    });

    test('without the health consent there is no waist field (health data, ADR-030 #25)', async () => {
      await walkTo('about');
      await confirmSuggestions();
      expect(screen.queryByLabelText(t('onboarding.about.waist.centimetres'))).toBeNull();
    });
  });

  test('allowed, no step shows a missing text key or an unfilled placeholder either', async () => {
    const clean = () => {
      expect(screen.queryByText(/\[missing:/)).toBeNull();
      expect(screen.queryByText(/\{\w+\}/)).toBeNull();
    };
    await walkTo('activity', { eachStep: clean, allow: true });
    clean();
  });
});

describe('#ob-consent walked again after a close: the last choice is the one that counts (K-986, GDPR Art. 7(3))', () => {
  // Closed after "Allow" and before the profile was saved: the next start finds no profile and walks from the goal again,
  // while the server and the phone still hold the grant.
  beforeEach(() => {
    mockState.consentGranted = true;
    mockState.consentHeld = true;
  });

  test('"Not now", then "Continue without": the grant is withdrawn, no weight is asked and no weigh-in is sent', async () => {
    const router = await walkTo('consent');
    expect(mockConsents.held).toHaveBeenCalledWith('HEALTH_DATA'); // the screen opens on what the phone remembers
    await press(t('onboarding.healthData.notNow'));
    expect(mockWithdrawHealthData).not.toHaveBeenCalled(); // "Not now" alone records nothing
    await press(t('onboarding.consent.continueWithout'));
    // K-231: the one path that withdraws on the server and leaves the phone's record withdrawn (app-services.test.ts).
    expect(mockWithdrawHealthData).toHaveBeenCalledTimes(1);
    expect(router.getPathname()).toBe('/onboarding/about');
    expect(screen.queryByRole('adjustable', { name: t('onboarding.about.weight') })).toBeNull();
    await confirmSuggestions();
    await press(t('onboarding.about.male'));
    await press(t('onboarding.continue'));
    await endWalk();
    expect(mockProfile.store).toHaveBeenCalledTimes(1);
    expect(mockQueue.record).not.toHaveBeenCalled();
    expect(mockWithdrawHealthData).toHaveBeenCalledTimes(1);
  });

  test('"Continue without" pressed before the phone has answered waits for it: the grant is still withdrawn', async () => {
    let known: (granted: boolean) => void = () => {};
    mockConsents.held.mockImplementation(() => new Promise<boolean>((resolve) => (known = resolve)));
    const router = await walkTo('consent');
    await press(t('onboarding.healthData.notNow'));
    // Not awaited: the press is answered only once the phone knows.
    await act(async () => {
      void fireEvent.press(screen.getByRole('button', { name: t('onboarding.consent.continueWithout') }));
    });
    expect(router.getPathname()).toBe('/onboarding/health-data');
    expect(screen.getByRole('button', { name: t('onboarding.healthData.allow') })).toBeDisabled();
    await act(async () => known(true));
    await settle();
    expect(mockWithdrawHealthData).toHaveBeenCalledTimes(1);
    expect(router.getPathname()).toBe('/onboarding/about');
  });

  test('a withdrawal that does not go through says so, stays, and "Continue without" tries it again', async () => {
    mockState.consentStatus = 503;
    const said = jest.spyOn(AccessibilityInfo, 'announceForAccessibility').mockImplementation(() => {});
    const router = await walkTo('consent');
    await press(t('onboarding.healthData.notNow'));
    await press(t('onboarding.consent.continueWithout'));
    expect(screen.getByText(t('onboarding.serverError'))).toBeOnTheScreen();
    // VoiceOver hears it too (K-815), and hears it again when the retry fails again.
    expect(said).toHaveBeenLastCalledWith(t('onboarding.serverError'));
    said.mockClear();
    await press(t('onboarding.consent.continueWithout'));
    expect(said).toHaveBeenCalledWith(t('onboarding.serverError'));
    said.mockRestore();
    expect(mockWithdrawHealthData).toHaveBeenCalledTimes(2);
    expect(router.getPathname()).toBe('/onboarding/health-data');
    expect(mockReport).toHaveBeenCalledWith({ name: 'ConsentRefused' });
    mockState.consentStatus = 200;
    await press(t('onboarding.consent.continueWithout'));
    expect(mockWithdrawHealthData).toHaveBeenCalledTimes(3);
    expect(router.getPathname()).toBe('/onboarding/about');
    expect(screen.queryByText(t('onboarding.serverError'))).toBeNull();
  });

  test('"Allow" again records the same text again and nothing is withdrawn: the weight is asked', async () => {
    const router = await walkTo('consent');
    await press(t('onboarding.healthData.allow'));
    expect(consentCalls()).toEqual([
      ['/v1/consents/{kind}', { params: { path: { kind: 'HEALTH_DATA' } }, body: { textVersion: t('consent.health_data.version') } }],
    ]);
    expect(mockWithdrawHealthData).not.toHaveBeenCalled();
    expect(router.getPathname()).toBe('/onboarding/about');
    expect(wheel(t('onboarding.about.weight'))).toBeOnTheScreen();
  });

  test('withdrawn here already, "Continue without" later does not withdraw twice', async () => {
    await walkTo('consent');
    await press(t('onboarding.healthData.notNow'));
    await press(t('onboarding.consent.continueWithout'));
    await press(t('onboarding.back'));
    await press(t('onboarding.consent.continueWithout'));
    expect(mockWithdrawHealthData).toHaveBeenCalledTimes(1);
  });

  test('the server could not say (it answered with an error): taken as held and withdrawn, a no-op if none was given', async () => {
    mockState.consentHeld = 'unknown';
    const router = await walkTo('about');
    expect(mockWithdrawHealthData).toHaveBeenCalledTimes(1);
    expect(router.getPathname()).toBe('/onboarding/about');
  });

  test('the phone could not answer at all: withdrawn too', async () => {
    mockConsents.held.mockRejectedValue(new Error('locked'));
    await walkTo('about');
    await confirmSuggestions();
    expect(mockWithdrawHealthData).toHaveBeenCalledTimes(1);
  });

  test('an "Allow" whose answer was lost may have been recorded: "Continue without" afterwards withdraws it', async () => {
    mockState.consentHeld = false; // nothing held when the screen opened
    mockApi.PUT.mockRejectedValueOnce(new TypeError('Network request failed'));
    const router = await walkTo('consent');
    await press(t('onboarding.healthData.allow'));
    expect(screen.getByText(t('onboarding.healthData.failed'))).toBeOnTheScreen();
    await press(t('onboarding.healthData.notNow'));
    await press(t('onboarding.consent.continueWithout'));
    expect(mockWithdrawHealthData).toHaveBeenCalledTimes(1);
    expect(router.getPathname()).toBe('/onboarding/about');
  });

  test('never given: "Continue without" withdraws nothing', async () => {
    mockState.consentGranted = false;
    mockState.consentHeld = false;
    await walkTo('about');
    await confirmSuggestions();
    expect(mockWithdrawHealthData).not.toHaveBeenCalled();
    expect(consentCalls()).toEqual([]);
  });
});

describe('#ob-about (ADR-072 #2, ADR-150 #2)', () => {
  test('height and year on wheels, opening on a suggestion drawn as not set; sex in two options, for the energy math', async () => {
    await walkTo('about');
    expect(screen.getByText(t('onboarding.about.why'))).toBeOnTheScreen();
    expect(wheel(t('onboarding.about.height')).props.accessibilityValue).toEqual({
      text: t('onboarding.wheel.unset', { value: `${onboardingParams.wheelStart.height_cm} ${t('units.cmUnit')}` }),
    });
    expect(wheel(t('onboarding.about.born')).props.accessibilityValue).toEqual({
      text: t('onboarding.wheel.unset', { value: `${SUGGESTED_YEAR} ${t('onboarding.about.year')}` }),
    });
    expect(screen.getByText(t('onboarding.about.sex'))).toBeOnTheScreen();
    await press(t('onboarding.about.female'));
    expect(continueButton()).toBeDisabled(); // an untouched wheel is not an answer
    await confirmSuggestions();
    expect(continueButton()).toBeEnabled();
    expect(wheel(t('onboarding.about.height')).props.accessibilityValue).toEqual({ text: `${onboardingParams.wheelStart.height_cm} ${t('units.cmUnit')}` });
  });

  test('a tapped row is the answer: the height and year sent are the rows tapped, never the suggestion left alone', async () => {
    await walkTo('about');
    await tapRow(t('onboarding.about.height'), 2);
    await tapRow(t('onboarding.about.born'), -1);
    await press(t('onboarding.about.male'));
    await press(t('onboarding.continue'));
    await endWalk();
    expect(mockProfile.store).toHaveBeenCalledWith(
      expect.objectContaining({ heightCm: onboardingParams.wheelStart.height_cm + 2, birthYear: SUGGESTED_YEAR - 1, sex: 'MALE' }),
    );
  });

  test('Continue is grey with a reason: the line under it names the first thing missing, in the screen\'s order', async () => {
    await walkTo('about');
    expect(screen.getByText(t('onboarding.about.need.height'))).toBeOnTheScreen();
    await tapRow(t('onboarding.about.height'));
    expect(screen.getByText(t('onboarding.about.need.born'))).toBeOnTheScreen();
    await tapRow(t('onboarding.about.born'));
    expect(screen.getByText(t('onboarding.about.need.sex'))).toBeOnTheScreen();
    await press(t('onboarding.about.male'));
    for (const need of ['height', 'born', 'sex', 'weight']) expect(screen.queryByText(t(`onboarding.about.need.${need}`))).toBeNull();
  });

  test('with the health consent, an unset weight is named too', async () => {
    await walkTo('about', { allow: true });
    await confirmSuggestions();
    await press(t('onboarding.about.male'));
    expect(screen.getByText(t('onboarding.about.need.weight'))).toBeOnTheScreen();
    await turn(t('onboarding.about.weight'), 'increment');
    expect(screen.queryByText(t('onboarding.about.need.weight'))).toBeNull();
  });

  test('when the sex is what is missing, both sex choices are outlined in the accent until one is picked', async () => {
    await walkTo('about');
    await confirmSuggestions();
    expect(screen.getByText(t('onboarding.about.need.sex'))).toBeOnTheScreen();
    for (const sex of ['male', 'female']) {
      const outline = StyleSheet.flatten(screen.getByRole('button', { name: t(`onboarding.about.${sex}`) }).props.style) as { borderColor: string; borderWidth: number };
      expect(outline.borderColor).toBe(palettes.light.accent);
      expect(outline.borderWidth).toBe(tokens.border.outline);
    }
    await press(t('onboarding.about.female'));
    const chosen = StyleSheet.flatten(screen.getByRole('button', { name: t('onboarding.about.male') }).props.style) as { borderColor: string };
    expect(chosen.borderColor).not.toBe(palettes.light.accent);
  });

  test('the sex choices are full touch targets', async () => {
    await walkTo('about');
    for (const sex of ['male', 'female']) {
      const style = StyleSheet.flatten(screen.getByRole('button', { name: t(`onboarding.about.${sex}`) }).props.style) as { minHeight: number };
      expect(style.minHeight).toBe(tokens.size.touch);
    }
  });

  test('a height set in one system is the same height in the other, still answered', async () => {
    await walkTo('about');
    await turn(t('onboarding.about.height'), 'increment', 5);
    await press(t('settings.units.imperial'));
    // Still answered: no "not set" in what VoiceOver hears.
    expect(String(wheel(t('onboarding.about.height')).props.accessibilityValue.text)).not.toContain(t('onboarding.wheel.unset', { value: '' }).trim());
    await tapRow(t('onboarding.about.born'));
    await press(t('onboarding.about.male'));
    await press(t('onboarding.continue'));
    await endWalk();
    expect(mockProfile.store).toHaveBeenCalledWith(expect.objectContaining({ heightCm: onboardingParams.wheelStart.height_cm + 5, units: 'IMPERIAL' }));
  });

  test('neither sex is chosen when the question opens: it feeds the energy math, so it is always the answer given', async () => {
    await walkTo('about');
    expect(screen.getByRole('button', { name: t('onboarding.about.male') })).not.toBeSelected();
    expect(screen.getByRole('button', { name: t('onboarding.about.female') })).not.toBeSelected();
  });

  test('a year under 18 cannot be chosen: the wheel ends on the youngest adult year (ADR-027 #13)', async () => {
    await walkTo('about');
    await turn(t('onboarding.about.born'), 'increment', onboardingParams.wheelStart.age_years);
    expect(wheel(t('onboarding.about.born')).props.accessibilityValue).toEqual({
      text: `${THIS_YEAR - onboardingParams.adultMinYearGap} ${t('onboarding.about.year')}`,
    });
  });

  test('imperial users get feet and inches; the choice of units is made here too (K-310)', async () => {
    await walkTo('about');
    await press(t('settings.units.imperial'));
    expect(mockKeepOnPhone).toHaveBeenCalledWith('IMPERIAL'); // no profile yet: no network needed
    expect(wheel(t('onboarding.about.height')).props.accessibilityValue.text).toMatch(new RegExp(t('units.ftUnit')));
  });
});

describe('icons on the answers (prototype #ob-exp, #ob-activity, #ob-consent; ADR-070 Ek 2 #3, K-1049)', () => {
  const icons = () => screen.getAllByTestId(/^symbol-/).map((icon) => icon.props.name);

  test('experience: a seed to a flame, one for each answer, in the answers\' order', async () => {
    await walkTo('experience');
    expect(icons()).toEqual(['leaf', 'dumbbell', 'chart.line.uptrend.xyaxis', 'flame']);
    // Decoration: each radio is still named by its words alone.
    expect(screen.getAllByRole('radio').map((option) => option.props.accessibilityLabel)).toEqual(
      ['NEW', 'UNDER_1Y', 'Y1_3', 'Y3_PLUS'].map((level) => t(`onboarding.experience.${level}`)),
    );
  });

  test('activity: sitting, walking, standing, hard work', async () => {
    await walkTo('activity');
    expect(icons()).toEqual(['chair', 'figure.walk', 'figure.stand', 'hammer']);
  });

  test('the health data: a lock, a crossed-out sale, a bin, one for each of the three lines', async () => {
    await walkTo('consent');
    expect(icons()).toEqual(['lock', 'nosign', 'trash']);
  });

  test('the goal and the program choice carry none: the prototype has none there', async () => {
    await open();
    expect(screen.queryAllByTestId(/^symbol-/)).toEqual([]);
  });

  test('bringing a program: importing, typing and reading a document each have theirs (K-1283)', async () => {
    await walkTo('program');
    await choose(t('onboarding.program.bring_my_own.title'));
    expect(icons()).toEqual(['square.and.arrow.down', 'square.and.pencil', 'doc.text.viewfinder']);
  });
});

describe('#ob-activity: the four NASEM levels, each a day to recognise (ADR-027 #6)', () => {
  test('four answers in a few words; the whole day, training included', async () => {
    await walkTo('activity');
    expect(screen.getByText(t('onboarding.activity.why'))).toBeOnTheScreen();
    expect(screen.getAllByRole('radio').map((option) => option.props.accessibilityLabel)).toEqual(
      ['INACTIVE', 'LOW_ACTIVE', 'ACTIVE', 'VERY_ACTIVE'].map((level) => t(`onboarding.activity.${level}`)),
    );
  });
});
