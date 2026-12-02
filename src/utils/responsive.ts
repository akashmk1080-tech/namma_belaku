import { useWindowDimensions, Platform } from 'react-native';

export interface ResponsiveInfo {
  width: number;
  height: number;
  isWeb: boolean;
  isMobile: boolean;
  isTablet: boolean;
  isDesktop: boolean;
  isWide: boolean;
  columns: number;
  horizontalPadding: number;
}

/**
 * Reactive viewport hook for responsive layouts across mobile, tablet, laptop, desktop, and ultrawide screens.
 */
export function useResponsive(): ResponsiveInfo {
  const { width, height } = useWindowDimensions();
  const isWeb = Platform.OS === 'web';
  const isMobile = width < 640;
  const isTablet = width >= 640 && width < 1024;
  const isDesktop = width >= 1024;
  const isWide = width >= 1440;

  const columns = isDesktop ? 2 : isTablet ? 2 : 1;
  const horizontalPadding = isDesktop ? 28 : isTablet ? 22 : 16;

  return {
    width,
    height,
    isWeb,
    isMobile,
    isTablet,
    isDesktop,
    isWide,
    columns,
    horizontalPadding,
  };
}
