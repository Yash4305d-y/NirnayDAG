import React from 'react';
import { Video } from '@remotion/media';
import { loadFont } from '@remotion/google-fonts/JetBrainsMono';
import {
  AbsoluteFill,
  Easing,
  Sequence,
  interpolate,
  staticFile,
  useCurrentFrame,
  useVideoConfig,
} from 'remotion';

const { fontFamily: jetbrainsMono } = loadFont('normal', {
  weights: ['500', '700'],
});

const MONO_FONT = `${jetbrainsMono}, ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace`;

const LowerThird: React.FC<{ title: string; subtitle: string }> = ({ title, subtitle }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const opacity = interpolate(frame, [0, 0.25 * fps], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
    easing: Easing.bezier(0.16, 1, 0.3, 1),
  });

  return (
    <div
      style={{
        position: 'absolute',
        left: 20,
        bottom: 18,
        opacity,
        backgroundColor: 'rgba(9, 13, 22, 0.88)',
        border: '1px solid rgba(56, 189, 248, 0.45)',
        borderRadius: 10,
        padding: '8px 16px',
        display: 'flex',
        flexDirection: 'column',
        gap: 2,
        boxShadow: '0 8px 24px rgba(0, 0, 0, 0.5)',
      }}
    >
      <div
        style={{
          fontFamily: MONO_FONT,
          fontSize: 14,
          fontWeight: 700,
          color: '#F8FAFC',
        }}
      >
        {title}
      </div>
      <div
        style={{
          fontFamily: MONO_FONT,
          fontSize: 11,
          fontWeight: 500,
          color: '#38BDF8',
        }}
      >
        {subtitle}
      </div>
    </div>
  );
};

const SpeedBadge: React.FC = () => (
  <div
    style={{
      position: 'absolute',
      top: 16,
      right: 18,
      backgroundColor: 'rgba(15, 23, 42, 0.92)',
      border: '1px solid #38BDF8',
      color: '#38BDF8',
      fontFamily: MONO_FONT,
      fontSize: 14,
      fontWeight: 700,
      padding: '4px 12px',
      borderRadius: 999,
      boxShadow: '0 4px 14px rgba(0, 0, 0, 0.45)',
    }}
  >
    2x
  </div>
);

const HighlightBox: React.FC<{
  left: number;
  top: number;
  width: number;
  height: number;
  startFrame: number;
  endFrame: number;
}> = ({ left, top, width, height, startFrame, endFrame }) => {
  const frame = useCurrentFrame();
  if (frame < startFrame || frame > endFrame) return null;

  const opacity = interpolate(
    frame,
    [startFrame, startFrame + 8, endFrame - 8, endFrame],
    [0, 1, 1, 0],
    { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' },
  );

  return (
    <div
      style={{
        position: 'absolute',
        left,
        top,
        width,
        height,
        opacity,
        border: '2px solid #FBBF24',
        borderRadius: 10,
        boxShadow: '0 0 0 3px rgba(251, 191, 36, 0.2)',
        pointerEvents: 'none',
      }}
    />
  );
};

export const UIDemo: React.FC = () => {
  const { fps } = useVideoConfig();

  const videoStyle: React.CSSProperties = {
    width: '100%',
    height: '100%',
    objectFit: 'cover',
  };

  return (
    <AbsoluteFill style={{ backgroundColor: '#090D16' }}>
      {/* Segment 1: 0s - 5s (1x) Graph + ADR-0001 Inspector */}
      <Sequence from={0} durationInFrames={150}>
        <Video
          src={staticFile('ui-raw.mp4')}
          muted
          trimBefore={0}
          playbackRate={1}
          cropLeft={0.07}
          cropRight={0.05}
          style={videoStyle}
        />
        <HighlightBox
          left={675}
          top={105}
          width={245}
          height={82}
          startFrame={75}
          endFrame={140}
        />
        <LowerThird
          title="NirnayDAG Serve UI · shop-api"
          subtitle="Click any ADR to inspect its cascading blast radius"
        />
      </Sequence>

      {/* Segment 2: 5s - 13s at 2x (4s output) What-If Simulator & ADR-0005 */}
      <Sequence from={150} durationInFrames={120}>
        <Video
          src={staticFile('ui-raw.mp4')}
          muted
          trimBefore={5 * fps}
          playbackRate={2}
          cropLeft={0.07}
          cropRight={0.05}
          style={videoStyle}
        />
        <SpeedBadge />
        <LowerThird
          title="Architecture What-If Simulator"
          subtitle="Browse ADRs and inspect deprecated decisions"
        />
      </Sequence>

      {/* Segment 3: 34s - 40s (6s at 1x, skipping 18s-23s context menu) */}
      <Sequence from={270} durationInFrames={180}>
        <Video
          src={staticFile('ui-raw.mp4')}
          muted
          trimBefore={34 * fps}
          playbackRate={1}
          cropLeft={0.07}
          cropRight={0.05}
          style={videoStyle}
        />
        <HighlightBox
          left={655}
          top={295}
          width={245}
          height={145}
          startFrame={85}
          endFrame={170}
        />
        <LowerThird
          title="Simulate Deprecating ADR-0002"
          subtitle="Live downstream impact & risk recalculation"
        />
      </Sequence>
    </AbsoluteFill>
  );
};
