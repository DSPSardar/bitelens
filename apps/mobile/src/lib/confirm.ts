import { Alert, Platform } from 'react-native';

/** A destructive confirm dialog that also works on web, where Alert has no buttons. */
export function confirmAction(opts: {
  title: string;
  body: string;
  confirmLabel: string;
  cancelLabel: string;
  onConfirm: () => void;
}): void {
  if (Platform.OS === 'web') {
    if (globalThis.confirm(`${opts.title}\n\n${opts.body}`)) opts.onConfirm();
    return;
  }
  Alert.alert(opts.title, opts.body, [
    { text: opts.cancelLabel, style: 'cancel' },
    { text: opts.confirmLabel, style: 'destructive', onPress: opts.onConfirm },
  ]);
}
