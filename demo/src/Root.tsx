import { Composition } from 'remotion';
import { TerminalDemo } from './TerminalDemo';

export const RemotionRoot = () => {
  return (
    <Composition
      id="TerminalDemo"
      component={TerminalDemo}
      durationInFrames={525}
      fps={30}
      width={1280}
      height={720}
    />
  );
};
