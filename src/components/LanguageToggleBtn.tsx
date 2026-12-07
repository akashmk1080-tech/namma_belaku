import React from 'react';
import { TouchableOpacity, StyleSheet, Text, View } from 'react-native';
import { Languages } from 'lucide-react-native';
import { useTheme } from '../theme/ThemeContext';
import { useLanguage } from '../i18n/LanguageContext';
import { Colors } from '../theme/colors';

export const LanguageToggleBtn: React.FC = () => {
  const { isDark } = useTheme();
  const { language, toggleLanguage } = useLanguage();
  const isKn = language === 'kn';

  return (
    <TouchableOpacity
      style={[
        styles.btn,
        {
          backgroundColor: isDark ? 'rgba(255, 255, 255, 0.08)' : '#F1F5F9',
          borderColor: isDark ? 'rgba(255, 255, 255, 0.15)' : '#CBD5E1',
        },
      ]}
      onPress={toggleLanguage}
      activeOpacity={0.75}
      accessibilityLabel={`Switch language to ${isKn ? 'English' : 'Kannada'}`}
      accessibilityRole="button"
    >
      <Languages size={14} color={isDark ? Colors.neonAmber : Colors.blue600} />
      <View style={styles.pillGroup}>
        <Text
          style={[
            styles.langText,
            !isKn
              ? {
                  color: isDark ? Colors.neonAmber : Colors.blue700,
                  fontWeight: '800',
                }
              : {
                  color: isDark ? Colors.slate400 : Colors.slate500,
                  fontWeight: '500',
                },
          ]}
        >
          EN
        </Text>
        <Text style={[styles.sep, { color: isDark ? Colors.slate600 : Colors.slate300 }]}>/</Text>
        <Text
          style={[
            styles.langText,
            isKn
              ? {
                  color: isDark ? Colors.neonAmber : Colors.blue700,
                  fontWeight: '800',
                }
              : {
                  color: isDark ? Colors.slate400 : Colors.slate500,
                  fontWeight: '500',
                },
          ]}
        >
          ಕನ್ನಡ
        </Text>
      </View>
    </TouchableOpacity>
  );
};

const styles = StyleSheet.create({
  btn: {
    height: 38,
    paddingHorizontal: 10,
    borderRadius: 19,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
  },
  pillGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
  },
  langText: {
    fontSize: 11,
    letterSpacing: 0.2,
  },
  sep: {
    fontSize: 11,
    fontWeight: '600',
  },
});
