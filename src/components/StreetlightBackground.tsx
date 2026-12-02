import React, { useEffect, useRef } from 'react';
import {
  View,
  StyleSheet,
  Image,
  useWindowDimensions,
  Animated,
  Easing,
  Platform,
} from 'react-native';
import Svg, {
  Defs,
  LinearGradient,
  RadialGradient,
  Stop,
  Polygon,
  Circle,
  Rect,
} from 'react-native-svg';

interface StreetlightBackgroundProps {
  isDark: boolean;
  children?: React.ReactNode;
}

export const StreetlightBackground: React.FC<StreetlightBackgroundProps> = ({
  isDark,
  children,
}) => {
  const { width: screenWidth, height: screenHeight } = useWindowDimensions();

  // Gentle breathing glow animation for the streetlight lamp & beam
  const glowAnim = useRef(new Animated.Value(0.85)).current;

  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(glowAnim, {
          toValue: 1.0,
          duration: 3200,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: Platform.OS !== 'web',
        }),
        Animated.timing(glowAnim, {
          toValue: 0.85,
          duration: 3200,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: Platform.OS !== 'web',
        }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [glowAnim]);

  // Image & Streetlight Geometry Calculation: 
  // The original photo is 1000x1000 (1:1 square):
  // - Wooden Pole: X = ~380 (38% from left)
  // - Metal Curved Bracket: arches high and extends to X = ~740
  // - Streetlight Lamp Head: X = 740, Y = 200 (74% from left, 20% from top)
  // - Light Beam: shines downwards from the lamp head toward the center/right
  const isDesktop = screenWidth >= 768;
  const imgHeight = Math.max(screenHeight, 720);
  const imgWidth = isDesktop ? screenWidth : imgHeight;

  // Position the pole 16dp from the left edge on mobile; full-bleed on desktop
  const leftOffset = isDesktop ? 0 : 16 - 0.38 * imgWidth;
  // Ensure the 1:1 photo covers the full viewport on both narrow phones and wide desktop monitors
  const baseSize = Math.max(screenHeight, 720);
  const isWideViewport = screenWidth > 640;
  const imgWidth = isWideViewport ? Math.max(baseSize, screenWidth * 1.15) : baseSize;
  const imgHeight = imgWidth; // maintain 1:1 aspect ratio

  // On mobile: position pole 16dp from left. On tablet/desktop: keep pole & lamp framed nicely.
  const leftOffset = isWideViewport
    ? Math.min(0, (screenWidth - imgWidth) * 0.42)
    : 16 - 0.38 * imgWidth;

  // Exact coordinates of the lamp head on the user's screen
  const lampX = isDesktop ? screenWidth * 0.5 : 0.74 * imgWidth + leftOffset;
  const lampY = 0.20 * imgHeight;

  // Cone of light vertices:
  // Starts from lamp (lampX, lampY) and fans downwards over the input container
  const coneLeftX = -20;
  const coneLeftY = Math.min(screenHeight, lampY + 480);
  const coneBottomLeftX = -40;
  const coneBottomLeftY = screenHeight + 60;
  const coneBottomRightX = screenWidth + 60;
  const coneBottomRightY = screenHeight + 60;
  const coneRightX = screenWidth + 20;
  const coneRightY = Math.min(screenHeight, lampY + 280);

  const conePoints = `${lampX},${lampY} ${coneRightX},${coneRightY} ${coneBottomRightX},${coneBottomRightY} ${coneBottomLeftX},${coneBottomLeftY} ${coneLeftX},${coneLeftY}`;

  return (
    <View style={styles.container}>
      {/* 1. Real Streetlight Photo Background — positioned so pole and lamp are fully visible */}
      <View style={StyleSheet.absoluteFill}>
        <Image
          source={require('../../assets/streetlight-bg.jpg')}
          style={{
            position: 'absolute',
            top: 0,
            left: leftOffset,
            width: imgWidth,
            height: imgHeight,
          }}
          resizeMode="cover"
        />
      </View>

      {/* 2. Atmospheric Depth Gradient Overlay:
             Leaves the top (around the lamp & stars) crystal clear and luminous,
             while softly deepening contrast around the input card area */}
      <View style={StyleSheet.absoluteFill} pointerEvents="none">
        <Svg width={screenWidth} height={screenHeight} style={StyleSheet.absoluteFill}>
          <Defs>
            <LinearGradient id="depthVignette" x1="0" y1="0" x2="0" y2="1">
              <Stop
                offset="0%"
                stopColor={isDark ? '#060B17' : '#FFFFFF'}
                stopOpacity={isDark ? 0.12 : 0.15}
              />
              <Stop
                offset="22%"
                stopColor={isDark ? '#060B17' : '#FFFFFF'}
                stopOpacity={isDark ? 0.18 : 0.25}
              />
              <Stop
                offset="48%"
                stopColor={isDark ? '#080E1E' : '#F8FAFC'}
                stopOpacity={isDark ? 0.48 : 0.62}
              />
              <Stop
                offset="85%"
                stopColor={isDark ? '#070C1A' : '#F1F5F9'}
                stopOpacity={isDark ? 0.72 : 0.85}
              />
              <Stop
                offset="100%"
                stopColor={isDark ? '#050914' : '#E2E8F0'}
                stopOpacity={isDark ? 0.88 : 0.92}
              />
            </LinearGradient>
          </Defs>
          <Rect x="0" y="0" width={screenWidth} height={screenHeight} fill="url(#depthVignette)" />
        </Svg>
      </View>

      {/* 3. Streetlight Volumetric Beam & Radiance falling on the input card */}
      <View style={StyleSheet.absoluteFill} pointerEvents="none">
        <Svg width={screenWidth} height={screenHeight} style={StyleSheet.absoluteFill}>
          <Defs>
            {/* Downward light cone gradient */}
            <LinearGradient
              id="streetBeamGrad"
              x1={lampX / screenWidth}
              y1={lampY / screenHeight}
              x2="0.32"
              y2="0.88"
            >
              <Stop
                offset="0%"
                stopColor="#FFFBEB"
                stopOpacity={isDark ? 0.48 : 0.55}
              />
              <Stop
                offset="18%"
                stopColor="#FDE68A"
                stopOpacity={isDark ? 0.32 : 0.38}
              />
              <Stop
                offset="46%"
                stopColor="#F59E0B"
                stopOpacity={isDark ? 0.18 : 0.22}
              />
              <Stop
                offset="78%"
                stopColor="#D97706"
                stopOpacity={isDark ? 0.08 : 0.1}
              />
              <Stop
                offset="100%"
                stopColor="#B45309"
                stopOpacity={0.0}
              />
            </LinearGradient>

            {/* Glowing Lamp Head Halo */}
            <RadialGradient
              id="lampGlow"
              cx={lampX}
              cy={lampY}
              r="85"
              gradientUnits="userSpaceOnUse"
            >
              <Stop offset="0%" stopColor="#FFFFFF" stopOpacity={0.95} />
              <Stop offset="20%" stopColor="#FEF08A" stopOpacity={0.8} />
              <Stop offset="50%" stopColor="#F59E0B" stopOpacity={0.38} />
              <Stop offset="85%" stopColor="#D97706" stopOpacity={0.12} />
              <Stop offset="100%" stopColor="#B45309" stopOpacity={0.0} />
            </RadialGradient>
          </Defs>

          {/* Broad volumetric light beam casting light across the card */}
          <Polygon points={conePoints} fill="url(#streetBeamGrad)" />

          {/* Ambient circular lamp flare */}
          <Circle cx={lampX} cy={lampY} r={85} fill="url(#lampGlow)" />
        </Svg>
      </View>

      {/* Screen Content (SafeAreaView, Header, Form Cards) */}
      {children}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#060B17',
    overflow: 'hidden',
  },
});

