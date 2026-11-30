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

const { fontFamily: jetbrainsMono } = loadFont('normal', {
  weights: ['400', '500', '700'],
});

const MONO_FONT = `${jetbrainsMono}, ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace`;
const SANS_FONT = 'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';

const COLORS = {
  bg: '#080A0F',
  headerBg: '#0E121B',
  panelBg: '#121722',
  userBubble: '#1C2333',
  toolBg: '#0D1520',
  border: '#263145',
  text: '#F8FAFC',
  muted: '#94A3B8',
  accent: '#38BDF8',
  success: '#34D399',
  warn: '#FBBF24',
  warnBg: 'rgba(251, 191, 36, 0.1)',
};

const AntigravityHeader: React.FC = () => (
  <div
    style={{
      height: 38,
      backgroundColor: COLORS.headerBg,
      borderBottom: `1px solid ${COLORS.border}`,
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'space-between',
      padding: '0 20px',
      fontFamily: SANS_FONT,
    }}
  >
    <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
      <span
        style={{
          fontFamily: MONO_FONT,
          fontSize: 13,
          fontWeight: 700,
          color: COLORS.accent,
        }}
      >
        Antigravity
      </span>
      <span style={{ color: COLORS.border }}>/</span>
      <span style={{ fontSize: 12.5, color: COLORS.muted }}>
        shop-api · Payment Retry Architecture &amp; Impact Analysis
      </span>
    </div>
    <span
      style={{
        fontFamily: MONO_FONT,
        fontSize: 11,
        color: COLORS.muted,
        backgroundColor: COLORS.panelBg,
        border: `1px solid ${COLORS.border}`,
        borderRadius: 6,
        padding: '3px 8px',
      }}
    >
      2.36.0 · MCP
    </span>
  </div>
);

const UserBubble: React.FC<{ text: string; startFrame?: number }> = ({
  text,
  startFrame = 0,
}) => {
  const frame = useCurrentFrame();
  const opacity = interpolate(frame, [startFrame, startFrame + 10], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
    easing: Easing.bezier(0.16, 1, 0.3, 1),
  });

  return (
    <div style={{ display: 'flex', justifyContent: 'flex-end', opacity }}>
      <div
        style={{
          maxWidth: '78%',
          backgroundColor: COLORS.userBubble,
          border: `1px solid ${COLORS.border}`,
          borderRadius: 12,
          padding: '10px 14px',
          fontFamily: SANS_FONT,
          fontSize: 13.5,
          lineHeight: 1.45,
          color: COLORS.text,
        }}
      >
        {text}
      </div>
    </div>
  );
};

const McpToolCard: React.FC<{
  toolName: string;
  args: string;
  lines: { text: string; tone?: 'accent' | 'success' | 'warn' | 'text' }[];
  startFrame: number;
  highlightEndFrame: number;
}> = ({ toolName, args, lines, startFrame, highlightEndFrame }) => {
  const frame = useCurrentFrame();
  if (frame < startFrame) return null;

  const opacity = interpolate(frame, [startFrame, startFrame + 8], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
    easing: Easing.bezier(0.16, 1, 0.3, 1),
  });

  const isHighlighted = frame >= startFrame && frame <= highlightEndFrame;

  return (
    <div
      style={{
        opacity,
        backgroundColor: COLORS.toolBg,
        border: `1px solid ${isHighlighted ? COLORS.accent : COLORS.border}`,
        boxShadow: isHighlighted ? '0 0 0 2px rgba(56, 189, 248, 0.16)' : 'none',
        borderRadius: 10,
        padding: '10px 14px',
        display: 'flex',
        flexDirection: 'column',
        gap: 6,
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontFamily: MONO_FONT, fontSize: 12 }}>
          <span style={{ color: COLORS.success, fontWeight: 700 }}>✓</span>
          <span style={{ color: COLORS.muted }}>Used MCP tool:</span>
          <span style={{ color: COLORS.accent, fontWeight: 700 }}>{toolName}</span>
        </div>
        <span style={{ fontFamily: MONO_FONT, fontSize: 11, color: COLORS.muted }}>{args}</span>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 3, paddingLeft: 18 }}>
        {lines.map((line, i) => {
          const lineStart = startFrame + 10 + i * 8;
          const lineOpacity = interpolate(frame, [lineStart, lineStart + 6], [0, 1], {
            extrapolateLeft: 'clamp',
            extrapolateRight: 'clamp',
          });
          const color =
            line.tone === 'accent'
              ? COLORS.accent
              : line.tone === 'success'
                ? COLORS.success
                : line.tone === 'warn'
                  ? COLORS.warn
                  : COLORS.text;
          return (
            <div
              key={i}
              style={{
                opacity: lineOpacity,
                fontFamily: MONO_FONT,
                fontSize: 11.8,
                lineHeight: 1.38,
                color,
              }}
            >
              {line.text}
            </div>
          );
        })}
      </div>
    </div>
  );
};

const AssistantAnswer: React.FC<{
  title?: string;
  body: React.ReactNode;
  startFrame: number;
  warn?: boolean;
}> = ({ title, body, startFrame, warn }) => {
  const frame = useCurrentFrame();
  if (frame < startFrame) return null;

  const opacity = interpolate(frame, [startFrame, startFrame + 10], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
    easing: Easing.bezier(0.16, 1, 0.3, 1),
  });

  return (
    <div
      style={{
        opacity,
        backgroundColor: warn ? COLORS.warnBg : COLORS.panelBg,
        border: `1px solid ${warn ? COLORS.warn : COLORS.border}`,
        borderRadius: 10,
        padding: '11px 15px',
        fontFamily: SANS_FONT,
        fontSize: 13.5,
        lineHeight: 1.5,
        color: COLORS.text,
      }}
    >
      {title && (
        <div
          style={{
            fontFamily: MONO_FONT,
            fontSize: 12,
            fontWeight: 700,
            color: warn ? COLORS.warn : COLORS.success,
            marginBottom: 4,
          }}
        >
          {title}
        </div>
      )}
      {body}
    </div>
  );
};

const Turn1: React.FC = () => (
  <div style={{ display: 'flex', flexDirection: 'column', gap: 12, padding: '18px 28px' }}>
    <UserBubble
      text="I want to change how payment retries work in src/payments/retry.ts. Before editing anything, check which architecture decisions govern it and what would be affected."
      startFrame={0}
    />
    <McpToolCard
      toolName="nirnay-dag/get_adrs_for_files"
      args='paths: ["src/payments/retry.ts"]'
      startFrame={20}
      highlightEndFrame={75}
      lines={[
        {
          text: 'ADR-0003 — Retry Failed Payments with Exponential Backoff [accepted] (glob: src/payments/**)',
          tone: 'text',
        },
        {
          text: 'Upstream ancestors: ADR-0002 (Event-Driven Order Processing) → ADR-0001 (PostgreSQL)',
          tone: 'success',
        },
      ]}
    />
    <McpToolCard
      toolName="nirnay-dag/query_blast_radius"
      args='id: "ADR-0003"'
      startFrame={78}
      highlightEndFrame={132}
      lines={[
        {
          text: 'Direct Dependents: 0  |  Cascade Count: 0  |  Max Depth: 0  |  Risk Score: 0/100 (Low)',
          tone: 'accent',
        },
      ]}
    />
    <AssistantAnswer
      startFrame={138}
      title="Low Architectural Blast Radius"
      body={
        <>
          Changing <code style={{ fontFamily: MONO_FONT, color: COLORS.accent }}>src/payments/retry.ts</code> has{' '}
          <strong>0 downstream ADR dependents</strong> (Risk 0/100 Low). Keep changes compatible with{' '}
          <strong>ADR-0003</strong> (exponential backoff &amp; idempotent payment handlers).
        </>
      }
    />
  </div>
);

const Turn2: React.FC = () => (
  <div style={{ display: 'flex', flexDirection: 'column', gap: 14, padding: '18px 28px' }}>
    <UserBubble text="What about src/legacy-sessions/?" startFrame={0} />
    <McpToolCard
      toolName="nirnay-dag/get_adrs_for_files"
      args='paths: ["src/legacy-sessions/"]'
      startFrame={18}
      highlightEndFrame={78}
      lines={[
        {
          text: 'ADR-0005 — Store Sessions in MongoDB [deprecated] (glob: src/legacy-sessions/**)',
          tone: 'warn',
        },
        {
          text: 'Superseded by: ADR-0006 — Store Sessions in PostgreSQL (accepted)',
          tone: 'success',
        },
      ]}
    />
    <McpToolCard
      toolName="nirnay-dag/query_blast_radius"
      args='id: "ADR-0005"'
      startFrame={68}
      highlightEndFrame={112}
      lines={[
        {
          text: 'Superseded By: ADR-0006  |  Direct: 0  |  Cascade: 0  |  Risk Score: 0/100 (Low)',
          tone: 'accent',
        },
      ]}
    />
    <AssistantAnswer
      startFrame={116}
      warn
      title="⚠️ Deprecated Decision Still Governs This Path"
      body={
        <>
          <code style={{ fontFamily: MONO_FONT, color: COLORS.warn }}>src/legacy-sessions/</code> is still governed by
          deprecated <strong>ADR-0005</strong>. Avoid adding new dependencies here—target PostgreSQL sessions per{' '}
          <strong>ADR-0006</strong> instead.
        </>
      }
    />
  </div>
);

export const AgentDemo: React.FC = () => {
  return (
    <AbsoluteFill style={{ backgroundColor: COLORS.bg }}>
      <AntigravityHeader />

      <div style={{ position: 'relative', flex: 1 }}>
        <Sequence from={0} durationInFrames={255}>
          <Turn1 />
        </Sequence>
        <Sequence from={255} durationInFrames={225}>
          <Turn2 />
        </Sequence>
      </div>

      <div
        style={{
          position: 'absolute',
          left: 24,
          right: 24,
          bottom: 14,
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          fontFamily: MONO_FONT,
          fontSize: 11.5,
          color: COLORS.muted,
        }}
      >
        <span>Antigravity 2.36.0 · NirnayDAG MCP (real shop-api data)</span>
        <span>get_adrs_for_files · query_blast_radius</span>
      </div>
    </AbsoluteFill>
  );
};
