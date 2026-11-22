import React from 'react';
import { View, StyleSheet, ViewStyle, Platform } from 'react-native';
import {
  Canvas,
  RoundedRect,
  LinearGradient,
  vec,
  BackdropBlur,
  Fill,
  Circle,
  Shadow,
} from '@shopify/react-native-skia';

interface SkiaGlassCardProps {
  children: React.ReactNode;
  width?: number;
  height?: number;
  borderRadius?: number;
  borderWidth?: number;
  style?: ViewStyle;
  intensity?: number;
  tint?: 'dark' | 'light';
  glowColor?: string;
  className?: string;
}

// Error Boundary to prevent crashes if Skia WASM or native bindings are not ready
class SkiaCanvasErrorBoundary extends React.Component<
  { children: React.ReactNode; fallback: React.ReactNode },
  { hasError: boolean }
> {
  state = { hasError: false };

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  componentDidCatch(error: any) {
    console.warn('Skia canvas fallback activated:', error?.message);
  }

  render() {
    if (this.state.hasError) {
      return this.props.fallback;
    }
    return this.props.children;
  }
}

export const SkiaGlassCard: React.FC<SkiaGlassCardProps> = ({
  children,
  width,
  height,
  borderRadius = 28,
  borderWidth = 1.5,
  style,
  intensity = 24,
  tint = 'dark',
  glowColor = '#8b5cf6',
  className = '',
}) => {
  const [layout, setLayout] = React.useState({ width: 0, height: 0 });

  const onLayout = (event: any) => {
    const { width: w, height: h } = event.nativeEvent.layout;
    if (w !== layout.width || h !== layout.height) {
      setLayout({ width: w, height: h });
    }
  };

  const cardWidth = width || layout.width;
  const cardHeight = height || layout.height;

  // 1. Web Environment: Use CSS Backdrop Filter & Gradients (Avoids Skia WASM Matrix initialization crash on Web)
  if (Platform.OS === 'web') {
    return (
      <View
        onLayout={onLayout}
        style={[
          styles.container,
          {
            borderRadius,
            borderWidth,
            borderColor: 'rgba(139, 92, 246, 0.35)',
            // @ts-ignore - Web CSS backdrop filter support
            backdropFilter: `blur(${intensity}px)`,
            WebkitBackdropFilter: `blur(${intensity}px)`,
            backgroundImage:
              tint === 'dark'
                ? 'linear-gradient(135deg, rgba(30, 27, 75, 0.7) 0%, rgba(15, 23, 42, 0.9) 50%, rgba(2, 6, 23, 0.95) 100%)'
                : 'linear-gradient(135deg, rgba(255, 255, 255, 0.95) 0%, rgba(241, 245, 249, 0.9) 50%, rgba(226, 232, 240, 0.85) 100%)',
            boxShadow: `0 20px 40px -15px ${glowColor}40, inset 0 1px 0 rgba(255, 255, 255, 0.15)`,
          },
          style,
        ]}
        className={className}
      >
        <View style={styles.content}>{children}</View>
      </View>
    );
  }

  // 2. Native Environment (iOS / Android): Render with Skia GPU Shaders
  return (
    <View
      onLayout={onLayout}
      style={[styles.container, { borderRadius }, style]}
      className={className}
    >
      {cardWidth > 0 && cardHeight > 0 && (
        <View style={StyleSheet.absoluteFill}>
          <SkiaCanvasErrorBoundary
            fallback={
              <View
                style={[
                  StyleSheet.absoluteFill,
                  {
                    borderRadius,
                    backgroundColor: 'rgba(15, 23, 42, 0.92)',
                    borderColor: 'rgba(139, 92, 246, 0.4)',
                    borderWidth,
                  },
                ]}
              />
            }
          >
            <Canvas style={{ width: cardWidth, height: cardHeight }}>
              {/* GPU Backdrop Blur */}
              <BackdropBlur blur={intensity}>
                <Fill
                  color={
                    tint === 'dark'
                      ? 'rgba(15, 23, 42, 0.72)'
                      : 'rgba(255, 255, 255, 0.75)'
                  }
                />
              </BackdropBlur>

              {/* Ambient Radial Glows */}
              <Circle
                cx={cardWidth * 0.85}
                cy={cardHeight * 0.2}
                r={cardHeight * 0.45}
                color={glowColor}
                opacity={0.12}
              >
                <Shadow dx={0} dy={0} blur={30} color={glowColor} />
              </Circle>
              <Circle
                cx={cardWidth * 0.15}
                cy={cardHeight * 0.8}
                r={cardHeight * 0.35}
                color="#10b981"
                opacity={0.08}
              >
                <Shadow dx={0} dy={0} blur={25} color="#10b981" />
              </Circle>

              {/* Frosted Card Surface */}
              <RoundedRect
                x={0}
                y={0}
                width={cardWidth}
                height={cardHeight}
                r={borderRadius}
                color={
                  tint === 'dark'
                    ? 'rgba(15, 23, 42, 0.85)'
                    : 'rgba(255, 255, 255, 0.88)'
                }
              >
                <LinearGradient
                  start={vec(0, 0)}
                  end={vec(cardWidth, cardHeight)}
                  colors={
                    tint === 'dark'
                      ? [
                          'rgba(30, 27, 75, 0.5)',
                          'rgba(15, 23, 42, 0.9)',
                          'rgba(2, 6, 23, 0.95)',
                        ]
                      : [
                          'rgba(255, 255, 255, 0.95)',
                          'rgba(241, 245, 249, 0.9)',
                          'rgba(226, 232, 240, 0.85)',
                        ]
                  }
                />
              </RoundedRect>

              {/* Iridescent Gradient Border */}
              <RoundedRect
                x={borderWidth / 2}
                y={borderWidth / 2}
                width={cardWidth - borderWidth}
                height={cardHeight - borderWidth}
                r={borderRadius - borderWidth / 2}
                style="stroke"
                strokeWidth={borderWidth}
              >
                <LinearGradient
                  start={vec(0, 0)}
                  end={vec(cardWidth, cardHeight)}
                  colors={
                    tint === 'dark'
                      ? [
                          'rgba(139, 92, 246, 0.65)',
                          'rgba(59, 130, 246, 0.25)',
                          'rgba(16, 185, 129, 0.45)',
                        ]
                      : [
                          'rgba(124, 58, 237, 0.5)',
                          'rgba(59, 130, 246, 0.2)',
                          'rgba(16, 185, 129, 0.35)',
                        ]
                  }
                />
              </RoundedRect>

              {/* Hairline Specular Reflection */}
              <RoundedRect
                x={borderRadius}
                y={borderWidth}
                width={Math.max(0, cardWidth - borderRadius * 2)}
                height={1}
                r={0.5}
                color="rgba(255, 255, 255, 0.25)"
              />
            </Canvas>
          </SkiaCanvasErrorBoundary>
        </View>
      )}

      {/* Actual React Children Content */}
      <View style={styles.content}>{children}</View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    overflow: 'hidden',
    position: 'relative',
    backgroundColor: '#0f172a',
  },
  content: {
    position: 'relative',
    zIndex: 10,
  },
});
