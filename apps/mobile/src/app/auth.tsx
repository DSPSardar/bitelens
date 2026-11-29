import * as AppleAuthentication from 'expo-apple-authentication';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Platform, TextInput, View } from 'react-native';
import { backend } from '@/data/backend';
import { useT } from '@/i18n';
import { useOnboarding } from '@/state/onboarding';
import { useSession } from '@/state/session';
import { Button, Notice, Screen, T } from '@/ui/kit';
import { radius, space, useColors } from '@/ui/theme';

/** Email, Apple and Google sign-in. Shown after the paywall, or from "I already have an account". */
export default function Auth() {
  const t = useT();
  const c = useColors();
  const userId = useSession((s) => s.userId);
  const pending = useOnboarding((s) => s.pending);
  const [mode, setMode] = useState<'signUp' | 'signIn'>(pending ? 'signUp' : 'signIn');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [appleAvailable, setAppleAvailable] = useState(false);

  useEffect(() => {
    if (Platform.OS === 'ios') void AppleAuthentication.isAvailableAsync().then(setAppleAvailable);
  }, []);

  // Once signed in, the index route decides where to go (finish setup or Today).
  useEffect(() => {
    if (userId) router.replace('/');
  }, [userId]);

  const run = async (action: () => Promise<string | void>) => {
    setBusy(true);
    setMessage(null);
    try {
      const note = await action();
      if (note) setMessage(note);
    } catch (error) {
      const code = (error as { code?: string }).code;
      // Closing the Apple sheet is not an error worth showing.
      if (code !== 'ERR_REQUEST_CANCELED') setMessage(t('auth.failed'));
    } finally {
      setBusy(false);
    }
  };

  const submit = () =>
    run(async () => {
      if (!/^\S+@\S+\.\S+$/.test(email.trim())) return t('auth.badEmail');
      if (password.length < 8) return t('auth.shortPassword');
      if (mode === 'signIn') return backend.auth.signInEmail(email.trim(), password);
      const { needsEmailConfirm } = await backend.auth.signUpEmail(email.trim(), password);
      return needsEmailConfirm ? t('auth.checkEmail') : undefined;
    });

  const input = {
    minHeight: 56,
    borderWidth: 1,
    borderColor: c.border,
    borderRadius: radius.md,
    paddingHorizontal: space.md,
    fontSize: 17,
    color: c.text,
    backgroundColor: c.surface,
  } as const;

  return (
    <Screen>
      <View style={{ gap: space.sm, marginTop: space.xl }}>
        <T v="title">{t(mode === 'signUp' ? 'auth.createTitle' : 'auth.signInTitle')}</T>
        <T muted>{t(pending ? 'auth.saveBody' : 'auth.body')}</T>
      </View>

      <TextInput
        testID="auth-email"
        accessibilityLabel={t('auth.email')}
        placeholder={t('auth.email')}
        placeholderTextColor={c.muted}
        autoCapitalize="none"
        autoComplete="email"
        keyboardType="email-address"
        value={email}
        onChangeText={setEmail}
        style={input}
      />
      <TextInput
        testID="auth-password"
        accessibilityLabel={t('auth.password')}
        placeholder={t('auth.passwordHint')}
        placeholderTextColor={c.muted}
        secureTextEntry
        autoComplete={mode === 'signUp' ? 'new-password' : 'current-password'}
        value={password}
        onChangeText={setPassword}
        style={input}
      />
      {message ? <Notice>{message}</Notice> : null}
      <Button
        testID="auth-submit"
        label={t(mode === 'signUp' ? 'auth.create' : 'auth.signIn')}
        loading={busy}
        onPress={submit}
      />

      {appleAvailable ? (
        <AppleAuthentication.AppleAuthenticationButton
          buttonType={AppleAuthentication.AppleAuthenticationButtonType.CONTINUE}
          buttonStyle={AppleAuthentication.AppleAuthenticationButtonStyle.BLACK}
          cornerRadius={radius.md}
          style={{ height: 54 }}
          onPress={() => run(() => backend.auth.signInApple())}
        />
      ) : null}
      <Button
        kind="secondary"
        label={t('auth.google')}
        disabled={busy}
        onPress={() => run(() => backend.auth.signInGoogle())}
      />
      <Button
        kind="ghost"
        label={t(mode === 'signUp' ? 'auth.haveAccount' : 'auth.needAccount')}
        onPress={() => {
          setMessage(null);
          setMode(mode === 'signUp' ? 'signIn' : 'signUp');
        }}
      />
      <T v="caption" muted center>
        {t('common.disclaimer')}
      </T>
    </Screen>
  );
}
