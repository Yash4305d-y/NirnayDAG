import { Composition } from 'remotion';
import { TerminalDemo } from './TerminalDemo';
import { UIDemo } from './UIDemo';
import { AgentDemo } from './AgentDemo';

export const RemotionRoot = () => {
  return (
    <>
      <Composition
        id="TerminalDemo"
        component={TerminalDemo}
        durationInFrames={525}
        fps={30}
        width={1280}
        height={720}
      />
      <Composition
        id="UIDemo"
        component={UIDemo}
        durationInFrames={450}
        fps={30}
        width={960}
        height={480}
      />
      <Composition
        id="AgentDemo"
        component={AgentDemo}
        durationInFrames={706}
        fps={30}
        width={960}
        height={540}
      />
    </>
  );
};
