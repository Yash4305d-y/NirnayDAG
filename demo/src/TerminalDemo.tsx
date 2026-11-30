import React from 'react';
import { loadFont } from '@remotion/google-fonts/JetBrainsMono';
import {
  AbsoluteFill,
  Easing,
  Sequence,
  interpolate,
  useCurrentFrame,
  useVideoConfig,
} from 'remotion';
import metaCapture from '../captures/meta.json';
import validateCapture from '../captures/validate.json';
import blastCapture from '../captures/blast.json';

const { fontFamily: jetbrainsMono } = loadFont('normal', {
  weights: ['400', '500', '700'],
});

const MONO_FONT = `${jetbrainsMono}, ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace`;

const COLORS = {
  bg: '#090D16',
  terminalBg: '#0F172A',
  titlebarBg: '#1E293B',
  border: '#334155',
  text: '#F8FAFC',
  muted: '#94A3B8',
  accent: '#38BDF8',
  success: '#34D399',
  errorBg: '#991B1B',
  errorBorder: '#F87171',
  errorText: '#FEF2F2',
  pillBg: '#1E293B',
};

function getOutputLines(capture: { stdout: string; stderr: string }): string[] {
  const combined = [capture.stdout, capture.stderr].filter(Boolean).join('\n');
  return combined.replace(/^\n+/, '').split('\n');
}

const VALIDATE_LINES = getOutputLines(validateCapture);
const BLAST_LINES = getOutputLines(blastCapture);
const VERSION_LABEL = `nirnay-dag@${metaCapture.version} - real output`;

const TerminalChrome: React.FC<{
  caption: string;
  title: string;
  badge?: React.ReactNode;
  children: React.ReactNode;
}> = ({ caption, title, badge, children }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const captionOpacity = interpolate(frame, [0, 0.35 * fps], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
    easing: Easing.bezier(0.16, 1, 0.3, 1),
  });

  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        width: '100%',
        height: '100%',
        padding: '22px 44px 54px 44px',
        boxSizing: 'border-box',
        gap: 12,
      }}
    >
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          minHeight: 40,
          opacity: captionOpacity,
        }}
      >
        <div
          style={{
            fontFamily: MONO_FONT,
            fontSize: 24,
            fontWeight: 700,
            color: COLORS.text,
            letterSpacing: '-0.02em',
          }}
        >
          {caption}
        </div>
        {badge}
      </div>

      <div
        style={{
          flex: 1,
          backgroundColor: COLORS.terminalBg,
          border: `1px solid ${COLORS.border}`,
          borderRadius: 12,
          overflow: 'hidden',
          display: 'flex',
          flexDirection: 'column',
          boxShadow: '0 24px 60px rgba(0, 0, 0, 0.55)',
        }}
      >
        <div
          style={{
            height: 34,
            backgroundColor: COLORS.titlebarBg,
            borderBottom: `1px solid ${COLORS.border}`,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            padding: '0 16px',
          }}
        >
          <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
            <span style={{ width: 11, height: 11, borderRadius: '50%', backgroundColor: '#EF4444' }} />
            <span style={{ width: 11, height: 11, borderRadius: '50%', backgroundColor: '#F59E0B' }} />
            <span style={{ width: 11, height: 11, borderRadius: '50%', backgroundColor: '#10B981' }} />
          </div>
          <div
            style={{
              fontFamily: MONO_FONT,
              fontSize: 12,
              color: COLORS.muted,
            }}
          >
            {title}
          </div>
          <div style={{ width: 49 }} />
        </div>

        <div
          style={{
            flex: 1,
            padding: '14px 24px',
            fontFamily: MONO_FONT,
            color: COLORS.text,
            overflow: 'hidden',
          }}
        >
          {children}
        </div>
      </div>
    </div>
  );
};

const TypedCommand: React.FC<{
  command: string;
  startFrame: number;
  endFrame: number;
  fontSize?: number;
}> = ({ command, startFrame, endFrame, fontSize = 18 }) => {
  const frame = useCurrentFrame();
  const progress = interpolate(frame, [startFrame, endFrame], [0, command.length], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });
  const charCount = Math.floor(progress);
  const showCursor = frame <= endFrame + 6 && Math.floor(frame / 8) % 2 === 0;

  return (
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        fontSize,
        lineHeight: 1.4,
        fontWeight: 500,
        marginBottom: 10,
        whiteSpace: 'pre',
      }}
    >
      <span style={{ color: COLORS.accent, marginRight: 10 }}>$</span>
      <span style={{ color: COLORS.text }}>{command.slice(0, charCount)}</span>
      {showCursor && (
        <span
          style={{
            display: 'inline-block',
            width: Math.max(8, fontSize * 0.55),
            height: fontSize * 1.15,
            backgroundColor: COLORS.accent,
            marginLeft: 2,
          }}
        />
      )}
    </div>
  );
};

const ValidateScene: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const command = 'npx nirnay-dag validate ./sample-adrs';
  const typeStart = 8;
  const typeEnd = 40;
  const outputStart = 45;
  const outputEnd = 75;
  const badgeStart = 80;

  const visibleLines = Math.floor(
    interpolate(frame, [outputStart, outputEnd], [0, VALIDATE_LINES.length], {
      extrapolateLeft: 'clamp',
      extrapolateRight: 'clamp',
    }),
  );

  const badgeOpacity = interpolate(frame, [badgeStart, badgeStart + 0.3 * fps], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
    easing: Easing.bezier(0.16, 1, 0.3, 1),
  });

  const badgeScale = interpolate(frame, [badgeStart, badgeStart + 0.3 * fps], [0.9, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
    easing: Easing.bezier(0.16, 1, 0.3, 1),
  });

  const exitBadge = (
    <div
      style={{
        opacity: badgeOpacity,
        scale: String(badgeScale),
        backgroundColor: COLORS.errorBg,
        border: `1px solid ${COLORS.errorBorder}`,
        color: COLORS.errorText,
        fontFamily: MONO_FONT,
        fontSize: 15,
        fontWeight: 700,
        padding: '6px 14px',
        borderRadius: 999,
      }}
    >
      exit {validateCapture.exitCode}
    </div>
  );

  return (
    <TerminalChrome
      caption="Catches a circular dependency before it merges"
      title="nirnay-dag — zsh — 100×24"
      badge={exitBadge}
    >
      <TypedCommand command={command} startFrame={typeStart} endFrame={typeEnd} fontSize={20} />
      <div style={{ marginTop: 18 }}>
        {VALIDATE_LINES.slice(0, visibleLines).map((line, idx) => {
          const isErrorHeader = line.includes('validation failed') || line.includes('Circular');
          return (
            <div
              key={idx}
              style={{
                fontSize: 19,
                lineHeight: 1.65,
                whiteSpace: 'pre',
                color: isErrorHeader ? '#FCA5A5' : COLORS.text,
                fontWeight: isErrorHeader ? 700 : 400,
              }}
            >
              {line ? renderTableLine(line) : ' '}
            </div>
          );
        })}
      </div>
    </TerminalChrome>
  );
};

function renderTableLine(line: string): React.ReactNode {
  // Google Fonts strips U+2500..U+257F box-drawing glyphs, so fallback fonts can have
  // a different advance width than JetBrains Mono. Lock each box glyph to exact 1ch cells.
  const parts = line.split(/(─+|[┌┐└┘├┤┬┴┼│])/g);
  return parts.map((part, i) => {
    if (!part) return null;
    if (part[0] === '─') {
      return (
        <span
          key={i}
          style={{
            display: 'inline-block',
            width: `${part.length}ch`,
            height: '1px',
            backgroundColor: 'currentColor',
            verticalAlign: 'middle',
            opacity: 0.75,
          }}
        />
      );
    }
    if (/^[┌┐└┘├┤┬┴┼│]$/.test(part)) {
      return (
        <span
          key={i}
          style={{
            display: 'inline-block',
            width: '1ch',
            textAlign: 'center',
            opacity: 0.75,
          }}
        >
          {part}
        </span>
      );
    }
    return part;
  });
}

const BlastScene: React.FC = () => {
  const frame = useCurrentFrame();

  const command = 'npx nirnay-dag blast ADR-0001 ./sample-adrs';
  const typeStart = 6;
  const typeEnd = 40;
  const outputStart = 45;
  const outputEnd = 105;

  const visibleLines = Math.floor(
    interpolate(frame, [outputStart, outputEnd], [0, BLAST_LINES.length], {
      extrapolateLeft: 'clamp',
      extrapolateRight: 'clamp',
    }),
  );

  return (
    <TerminalChrome
      caption="What breaks if this decision changes?"
      title="nirnay-dag — zsh — 100×34"
    >
      <TypedCommand command={command} startFrame={typeStart} endFrame={typeEnd} fontSize={16} />
      <div style={{ marginTop: 4 }}>
        {BLAST_LINES.slice(0, visibleLines).map((line, idx) => {
          const isHeading = line.startsWith('Cascading Impacts:');
          const isImpactItem = line.startsWith(' - ADR-');
          return (
            <div
              key={idx}
              style={{
                fontSize: 12.5,
                lineHeight: 1.18,
                whiteSpace: 'pre',
                color: isHeading
                  ? COLORS.accent
                  : isImpactItem
                    ? COLORS.success
                    : COLORS.text,
                fontWeight: isHeading ? 700 : 400,
              }}
            >
              {line ? renderTableLine(line) : ' '}
            </div>
          );
        })}
      </div>
    </TerminalChrome>
  );
};

const EndCardScene: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  // Animate in during the first 1.0s (30 frames), then hold static for the final 2.0s (60 frames).
  const opacity = interpolate(frame, [0, 0.7 * fps], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
    easing: Easing.bezier(0.16, 1, 0.3, 1),
  });

  const scale = interpolate(frame, [0, 0.8 * fps], [0.96, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
    easing: Easing.bezier(0.16, 1, 0.3, 1),
  });

  return (
    <AbsoluteFill
      style={{
        justifyContent: 'center',
        alignItems: 'center',
        padding: '0 64px 40px 64px',
        opacity,
        scale: String(scale),
      }}
    >
      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          gap: 24,
          backgroundColor: COLORS.terminalBg,
          border: `1px solid ${COLORS.border}`,
          borderRadius: 16,
          padding: '48px 72px',
          boxShadow: '0 24px 60px rgba(0, 0, 0, 0.55)',
        }}
      >
        <div
          style={{
            fontFamily: MONO_FONT,
            fontSize: 48,
            fontWeight: 700,
            color: COLORS.text,
            letterSpacing: '-0.03em',
          }}
        >
          NirnayDAG
        </div>

        <div
          style={{
            fontFamily: MONO_FONT,
            fontSize: 28,
            fontWeight: 700,
            color: COLORS.accent,
            backgroundColor: COLORS.pillBg,
            border: `1px solid ${COLORS.border}`,
            borderRadius: 10,
            padding: '16px 32px',
          }}
        >
          npm i -g nirnay-dag
        </div>

        <div
          style={{
            fontFamily: MONO_FONT,
            fontSize: 20,
            fontWeight: 500,
            color: COLORS.muted,
          }}
        >
          https://github.com/Yash4305d-y/NirnayDAG
        </div>
      </div>
    </AbsoluteFill>
  );
};

export const TerminalDemo: React.FC = () => {
  return (
    <AbsoluteFill style={{ backgroundColor: COLORS.bg }}>
      <Sequence from={0} durationInFrames={120}>
        <ValidateScene />
      </Sequence>
      <Sequence from={120} durationInFrames={150}>
        <BlastScene />
      </Sequence>
      <Sequence from={270} durationInFrames={90}>
        <EndCardScene />
      </Sequence>

      <div
        style={{
          position: 'absolute',
          left: 44,
          right: 44,
          bottom: 18,
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          fontFamily: MONO_FONT,
          fontSize: 13,
          color: COLORS.muted,
        }}
      >
        <span>{VERSION_LABEL}</span>
        <span>1280×720 · 100 cols</span>
      </div>
    </AbsoluteFill>
  );
};
