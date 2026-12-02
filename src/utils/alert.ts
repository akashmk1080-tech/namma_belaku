import { Alert, AlertButton, Platform } from 'react-native';

/**
 * Cross-platform alert helper.
 * On native Android/iOS, uses React Native's Alert.alert.
 * On Chrome/Web, uses window.confirm (when action buttons exist) or window.alert,
 * because react-native-web's Alert.alert is a no-op in browsers.
 */
export function showAlert(
  title: string,
  message?: string,
  buttons?: AlertButton[]
): void {
  if (Platform.OS !== 'web') {
    Alert.alert(title, message, buttons);
    return;
  }

  const fullText = message ? `${title}\n\n${message}` : title;

  if (!buttons || buttons.length <= 1) {
    if (typeof window !== 'undefined' && typeof window.alert === 'function') {
      window.alert(fullText);
    }
    const singleBtn = buttons?.[0];
    if (singleBtn?.onPress) {
      singleBtn.onPress();
    }
    return;
  }

  // Multi-button confirmation dialog on Web
  const actionBtn =
    buttons.find((b) => b.style !== 'cancel') || buttons[buttons.length - 1];
  const cancelBtn = buttons.find((b) => b.style === 'cancel');

  if (typeof window !== 'undefined' && typeof window.confirm === 'function') {
    const confirmed = window.confirm(fullText);
    if (confirmed) {
      actionBtn?.onPress?.();
    } else {
      cancelBtn?.onPress?.();
    }
  }
}
