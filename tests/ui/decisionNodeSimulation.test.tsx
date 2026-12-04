// @vitest-environment happy-dom
import React, { useState } from 'react';
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { DecisionNode, type NodeDataProps } from '../../src/ui/components/DecisionNode.js';
import { SimulatorDock } from '../../src/ui/components/SimulatorDock.js';
import type { ParsedADR } from '../../src/core/types.js';

vi.mock('@xyflow/react', () => ({
  Handle: () => null,
  Position: { Top: 'top', Bottom: 'bottom', Left: 'left', Right: 'right' },
}));

const sampleAdr: ParsedADR = {
  frontmatter: {
    id: 'ADR-0001',
    title: 'Core Architecture',
    status: 'accepted',
    category: 'Architecture',
    dependencies: [],
    tags: [],
  },
  content: '# Core Architecture',
  raw: '',
  filePath: '0001-core.md',
  fileName: '0001-core.md',
  edges: [],
  classifiedLinks: [],
};

function SimulationHarness() {
  const [simulatedDeprecatedIds, setSimulatedDeprecatedIds] = useState<string[]>([]);
  const onToggleSimulateDeprecate = (id: string) => {
    setSimulatedDeprecatedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const isTargeted = simulatedDeprecatedIds.includes('ADR-0001');
  const nodeData: NodeDataProps = {
    id: 'ADR-0001',
    title: 'Core Architecture',
    status: isTargeted ? 'deprecated' : 'accepted',
    category: 'Architecture',
    dependencies: [],
    tags: [],
    isSimulationMode: true,
    isTargeted,
    onToggleSimulateDeprecate,
  };

  return (
    <div>
      <DecisionNode
        id="ADR-0001"
        type="decisionNode"
        data={nodeData}
        selected={false}
        zIndex={0}
        isConnectable={true}
        positionAbsoluteX={0}
        positionAbsoluteY={0}
        dragging={false}
      />
      <SimulatorDock
        isOpen={true}
        onToggle={() => {}}
        adrs={[sampleAdr]}
        blastRadiusMap={{
          'ADR-0001': {
            directDependents: [],
            totalCascade: [],
            affectedSystems: [],
            riskScore: 10,
            riskLevel: 'LOW',
            depth: 0,
          },
        }}
        simulatedDeprecatedIds={simulatedDeprecatedIds}
        onToggleSimulateDeprecate={onToggleSimulateDeprecate}
        onResetSimulation={() => setSimulatedDeprecatedIds([])}
      />
    </div>
  );
}

describe('DecisionNode Deprecate button simulation state', () => {
  it('updates the same simulation state that SimulatorDock reads', () => {
    render(<SimulationHarness />);

    const nodeDeprecateBtn = screen.getByRole('button', { name: 'Deprecate' });
    fireEvent.click(nodeDeprecateBtn);

    // SimulatorDock should now reflect 1 simulated deprecation and show Restore
    expect(screen.getAllByRole('button', { name: 'Restore' }).length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText('1')).toBeTruthy();
  });
});
