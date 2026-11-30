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
        backgroundColor: 'rgba(9, 13, 22, 0.9)',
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
        border: '2px solid #34D399',
        borderRadius: 10,
        boxShadow: '0 0 0 3px rgba(52, 211, 153, 0.18)',
        pointerEvents: 'none',
      }}
    />
  );
};

export const AgentDemo: React.FC = () => {
  const { fps } = useVideoConfig();

  const videoStyle: React.CSSProperties = {
    width: '100%',
    height: '100%',
    objectFit: 'cover',
  };

  return (
    <AbsoluteFill style={{ backgroundColor: '#090D16' }}>
      {/* Segment 1: 2.5s - 20.5s at 2x (9.0s) - skips 0s welcome screen */}
      <Sequence from={0} durationInFrames={270}>
        <Video
          src={staticFile('agent-raw.mp4')}
          muted
          trimBefore={Math.round(2.5 * fps)}
          playbackRate={2}
          cropLeft={0.14}
          cropRight={0.14}
          cropTop={0.04}
          cropBottom={0.03}
          style={videoStyle}
        />
        <SpeedBadge />
        <LowerThird
          title="Antigravity 2.36.0 · NirnayDAG MCP"
          subtitle="Querying governing ADRs & blast radius for src/payments/retry.ts"
        />
      </Sequence>

      {/* Segment 2: 20.5s - 25.0s at 1x (4.5s) - real assistant answer + follow-up */}
      <Sequence from={270} durationInFrames={135}>
        <Video
          src={staticFile('agent-raw.mp4')}
          muted
          trimBefore={Math.round(20.5 * fps)}
          playbackRate={1}
          cropLeft={0.14}
          cropRight={0.14}
          cropTop={0.04}
          cropBottom={0.03}
          style={videoStyle}
        />
        <HighlightBox
          left={145}
          top={125}
          width={670}
          height={155}
          startFrame={10}
          endFrame={95}
        />
        <LowerThird
          title="Antigravity 2.36.0 · NirnayDAG MCP"
          subtitle="Identifies ADR-0003 & low blast radius before editing"
        />
      </Sequence>

      {/* Segment 3: 25.0s - 36.5s at 2x (5.75s -> 172 frames) - second MCP check */}
      <Sequence from={405} durationInFrames={172}>
        <Video
          src={staticFile('agent-raw.mp4')}
          muted
          trimBefore={Math.round(25.0 * fps)}
          playbackRate={2}
          cropLeft={0.14}
          cropRight={0.14}
          cropTop={0.04}
          cropBottom={0.03}
          style={videoStyle}
        />
        <SpeedBadge />
        <LowerThird
          title="Antigravity 2.36.0 · NirnayDAG MCP"
          subtitle="Checking ADRs for src/legacy-sessions/"
        />
      </Sequence>

      {/* Segment 4: 36.5s - 40.8s at 1x (129 frames) - deprecated ADR-0005 -> ADR-0006 */}
      <Sequence from={577} durationInFrames={129}>
        <Video
          src={staticFile('agent-raw.mp4')}
          muted
          trimBefore={Math.round(36.5 * fps)}
          playbackRate={1}
          cropLeft={0.14}
          cropRight={0.14}
          cropTop={0.04}
          cropBottom={0.03}
          style={videoStyle}
        />
        <HighlightBox
          left={145}
          top={155}
          width={670}
          height={185}
          startFrame={10}
          endFrame={115}
        />
        <LowerThird
          title="Antigravity 2.36.0 · NirnayDAG MCP"
          subtitle="Warns ADR-0005 is deprecated & superseded by ADR-0006"
        />
      </Sequence>
    </AbsoluteFill>
  );
};
