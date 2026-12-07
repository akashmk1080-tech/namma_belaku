import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';
import { AppLanguage, translations, TranslationKey } from './translations';

interface LanguageContextType {
  language: AppLanguage;
  isKannada: boolean;
  setLanguage: (lang: AppLanguage) => void;
  toggleLanguage: () => void;
  t: (key: TranslationKey) => string;
}

const LanguageContext = createContext<LanguageContextType>({
  language: 'en',
  isKannada: false,
  setLanguage: () => {},
  toggleLanguage: () => {},
  t: (key) => translations.en[key],
});

const LANGUAGE_STORAGE_KEY = 'belaku_language_preference_v1';

export const LanguageProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [language, setLanguageState] = useState<AppLanguage>('en');

  useEffect(() => {
    async function loadLanguage() {
      try {
        let saved: string | null = null;
        if (Platform.OS === 'web') {
          if (typeof localStorage !== 'undefined') {
            saved = localStorage.getItem(LANGUAGE_STORAGE_KEY);
          }
        } else {
          saved = await SecureStore.getItemAsync(LANGUAGE_STORAGE_KEY);
        }
        if (saved === 'en' || saved === 'kn') {
          setLanguageState(saved);
        }
      } catch (e) {
        console.warn('Error loading language preference:', e);
      }
    }
    loadLanguage();
  }, []);

  const persistLanguage = async (nextLang: AppLanguage) => {
    try {
      if (Platform.OS === 'web') {
        if (typeof localStorage !== 'undefined') {
          localStorage.setItem(LANGUAGE_STORAGE_KEY, nextLang);
        }
      } else {
        await SecureStore.setItemAsync(LANGUAGE_STORAGE_KEY, nextLang);
      }
    } catch (e) {
      console.warn('Error saving language preference:', e);
    }
  };

  const setLanguage = useCallback((nextLang: AppLanguage) => {
    setLanguageState(nextLang);
    persistLanguage(nextLang);
  }, []);

  const toggleLanguage = useCallback(() => {
    setLanguageState((prev) => {
      const nextLang: AppLanguage = prev === 'en' ? 'kn' : 'en';
      persistLanguage(nextLang);
      return nextLang;
    });
  }, []);

  const t = useCallback(
    (key: TranslationKey): string => {
      return translations[language][key] ?? translations.en[key] ?? key;
    },
    [language]
  );

  return (
    <LanguageContext.Provider
      value={{
        language,
        isKannada: language === 'kn',
        setLanguage,
        toggleLanguage,
        t,
      }}
    >
      {children}
    </LanguageContext.Provider>
  );
};

export const useLanguage = () => useContext(LanguageContext);
