import { describe, it, expect } from 'vitest';
import path from 'path';
import fs from 'fs-extra';
import { parseBatchADRs } from '../src/core/adrParser.js';
import { validateAndComputeDAG } from '../src/core/dagEngine.js';

const FIXTURE_ROOT = path.resolve(process.cwd(), 'tests/fixtures/link-resolution');

function loadFixtureFiles(subDir: string, excludeNames: string[] = []) {
  const baseDir = path.join(FIXTURE_ROOT, subDir);
  const results: Array<{ name: string; filePath: string; content: string }> = [];

  function walk(dir: string) {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        walk(full);
      } else if (entry.name.endsWith('.md') && !excludeNames.includes(entry.name)) {
        results.push({
          name: entry.name,
          filePath: path.relative(FIXTURE_ROOT, full).replace(/\\/g, '/'),
          content: fs.readFileSync(full, 'utf-8'),
        });
      }
    }
  }

  walk(baseDir);
  return results;
}

describe('Path-based link resolution and classification (Phase 2C-1)', () => {
  it('resolves README parent-dir IDs, ./adr-004-x.md links, anchors, queries, case differences, non-decision, external, and broken links', () => {
    // Load docs/architecture decision files, excluding PROCESS.md from decision nodes
    // while passing baseDir: FIXTURE_ROOT so PROCESS.md is recognized on disk as non-decision.
    const files = loadFixtureFiles('docs/architecture', ['PROCESS.md']);
    const parsed = parseBatchADRs(files, { baseDir: FIXTURE_ROOT });

    const readme = parsed.find((p) => p.filePath === 'docs/architecture/README.md');
    expect(readme).toBeDefined();
    expect(readme!.frontmatter.id).toBe('architecture');

    const links = readme!.links || [];
    const byRaw = new Map(links.map((l) => [l.rawLinkText, l]));

    expect(byRaw.get('(https://example.com/spec)')?.classification).toBe('external');
    expect(byRaw.get('(./PROCESS.md)')?.classification).toBe('non-decision');
    expect(byRaw.get('(./adr-004-keys.md)')).toMatchObject({
      classification: 'resolved',
      resolvedId: 'adr-004-keys',
    });
    expect(byRaw.get('(./ADR-005-AUTH.MD#decision)')).toMatchObject({
      classification: 'resolved',
      resolvedId: 'adr-005-auth',
    });
    expect(byRaw.get('(./adr-006-no-ext?tab=summary#top)')).toMatchObject({
      classification: 'resolved',
      resolvedId: 'adr-006-no-ext',
    });
    expect(byRaw.get('(./adr-999-missing.md)')?.classification).toBe('broken');

    // Body links must stay soft edges, and only broken links appear in missingSoftReferences
    const softTargets = (readme!.edges || [])
      .filter((e) => e.kind === 'soft')
      .map((e) => e.targetId);
    expect(softTargets).toContain('adr-004-keys');
    expect(softTargets).toContain('adr-005-auth');
    expect(softTargets).toContain('adr-006-no-ext');
    expect(softTargets).not.toContain('ADR-adr-004-keys');
    expect(softTargets).not.toContain('ADR-PROCESS');

    const { validationResult, engine } = validateAndComputeDAG(parsed);
    expect(validationResult.isValid).toBe(true);
    expect(validationResult.missingSoftReferences).toEqual([
      { adrId: 'architecture', missingId: 'docs/architecture/adr-999-missing.md' },
    ]);
    expect(engine.getDirectDependencies('architecture')).toEqual([]);
    expect(engine.getSoftDependents('adr-004-keys')).toEqual(['architecture']);
  });

  it('resolves KEP-style folder layout where every decision is README.md in its own directory', () => {
    const files = loadFixtureFiles('keps');
    const parsed = parseBatchADRs(files, { baseDir: FIXTURE_ROOT });

    expect(parsed.map((p) => p.frontmatter.id).sort()).toEqual([
      '1027-api-unions',
      '2001-node-feature',
    ]);

    const nodeFeature = parsed.find((p) => p.frontmatter.id === '2001-node-feature');
    expect(nodeFeature).toBeDefined();
    expect(nodeFeature!.links).toEqual([
      expect.objectContaining({
        classification: 'resolved',
        resolvedId: '1027-api-unions',
        rawLinkText: '(../../sig-api/1027-api-unions/README.md#motivation)',
      }),
    ]);

    const { validationResult, engine } = validateAndComputeDAG(parsed);
    expect(validationResult.isValid).toBe(true);
    expect(validationResult.missingSoftReferences).toEqual([]);
    expect(engine.getSoftDependents('1027-api-unions')).toEqual(['2001-node-feature']);
  });

  it('classifies targets in repoFiles outside analyzedFolders as outside-scope and only truly absent targets as broken', () => {
    // Simulate sparse-checkout: only docs-outside-scope/decisions is analyzed, while repoFiles has the full git tree
    const files = loadFixtureFiles('docs-outside-scope/decisions', ['PROCESS.md']);
    const repoFiles = [
      'docs-outside-scope/decisions/adr-007-outside-scope.md',
      'docs-outside-scope/decisions/PROCESS.md',
      'docs-outside-scope/code-howtos/storage.md',
    ];

    const parsed = parseBatchADRs(files, {
      repoFiles,
      analyzedFolders: ['docs-outside-scope/decisions'],
    });

    const adr007 = parsed.find((p) => p.frontmatter.id === 'adr-007-outside-scope');
    expect(adr007).toBeDefined();

    const byRaw = new Map((adr007!.links || []).map((l) => [l.rawLinkText, l]));
    expect(byRaw.get('(../code-howtos/storage.md)')?.classification).toBe('outside-scope');
    expect(byRaw.get('(./PROCESS.md)')?.classification).toBe('non-decision');
    expect(byRaw.get('(../code-howtos/does-not-exist.md)')?.classification).toBe('broken');

    // Outside-scope and non-decision links must not create edges or broken references
    const { validationResult } = validateAndComputeDAG(parsed);
    expect(validationResult.missingSoftReferences).toEqual([
      { adrId: 'adr-007-outside-scope', missingId: 'docs-outside-scope/code-howtos/does-not-exist.md' },
    ]);
  });

  it('resolves bare ID mentions via case-insensitive and padded/unpadded aliases, flags ambiguous aliases without edges, and marks unknown IDs broken', () => {
    const parsed = parseBatchADRs([
      {
        name: '0020-primary-storage.md',
        filePath: 'docs/decisions/0020-primary-storage.md',
        content: '# Primary Storage\n',
      },
      {
        name: '0032-cache-layer.md',
        filePath: 'docs/decisions/0032-cache-layer.md',
        content: '# Cache Layer\n',
      },
      {
        name: '0050-first.md',
        filePath: 'docs/decisions/sig-a/0050-first.md',
        content: '# First 50\n',
      },
      {
        name: '0050-second.md',
        filePath: 'docs/decisions/sig-b/0050-second.md',
        content: '# Second 50\n',
      },
      {
        name: '0090-consumer.md',
        filePath: 'docs/decisions/0090-consumer.md',
        content: [
          '# Consumer',
          'Uses [ADR-20] and [adr-020] and [ADR-032] and [Adr-32].',
          'Ambiguous reference to [ADR-050] and [ADR-50].',
          'Unknown reference to [ADR-999].',
        ].join('\n'),
      },
    ]);

    const consumer = parsed.find((p) => p.frontmatter.id === 'ADR-0090');
    expect(consumer).toBeDefined();

    const byRaw = new Map((consumer!.links || []).map((l) => [l.rawLinkText, l]));
    expect(byRaw.get('[ADR-20]')).toMatchObject({ classification: 'resolved', resolvedId: 'ADR-0020' });
    expect(byRaw.get('[adr-020]')).toMatchObject({ classification: 'resolved', resolvedId: 'ADR-0020' });
    expect(byRaw.get('[ADR-032]')).toMatchObject({ classification: 'resolved', resolvedId: 'ADR-0032' });
    expect(byRaw.get('[Adr-32]')).toMatchObject({ classification: 'resolved', resolvedId: 'ADR-0032' });
    expect(byRaw.get('[ADR-050]')?.classification).toBe('ambiguous');
    expect(byRaw.get('[ADR-50]')?.classification).toBe('ambiguous');
    expect(byRaw.get('[ADR-999]')?.classification).toBe('broken');

    // Ambiguous aliases must not create edges; resolved ones create soft edges
    const softTargets = (consumer!.edges || []).filter((e) => e.kind === 'soft').map((e) => e.targetId);
    expect(softTargets).toContain('ADR-0020');
    expect(softTargets).toContain('ADR-0032');
    expect(softTargets).not.toContain('ADR-050');
    expect(softTargets).not.toContain('ADR-50');

    const { validationResult } = validateAndComputeDAG(parsed);
    expect(validationResult.missingSoftReferences).toEqual([
      { adrId: 'ADR-0090', missingId: 'ADR-999' },
    ]);
  });

  it('classifies scheme-less hostnames, mailto/tel, bare anchors, and Rust intra-doc :: links as not-a-file-link (excluded from broken)', () => {
    const parsed = parseBatchADRs([
      {
        name: '0001-links.md',
        filePath: 'text/0001-links.md',
        content: [
          '# Links Test',
          'Scheme-less www: [Boost](www.boost.org/doc/libs/1_57_0/libs/filesystem/doc/reference.html)',
          'Scheme-less domain: [K8s](git.k8s.io/enhancements/keps/sig-apps/2255-pod-cost)',
          'Mailto: [Email](mailto:dev@example.com)',
          'Tel: [Phone](tel:+1-555-0100)',
          'Bare anchor: [Motivation](#motivation)',
          'Rust intra-doc: [Iterator](std::iter::Iterator) and [Super](super::ipsum)',
          'External: [Docs](https://example.com/docs)',
          'Actually broken: [Missing](./does-not-exist.md)',
        ].join('\n'),
      },
    ]);

    const doc = parsed[0];
    const byRaw = new Map((doc.links || []).map((l) => [l.rawLinkText, l]));

    expect(byRaw.get('(www.boost.org/doc/libs/1_57_0/libs/filesystem/doc/reference.html)')?.classification).toBe('not-a-file-link');
    expect(byRaw.get('(git.k8s.io/enhancements/keps/sig-apps/2255-pod-cost)')?.classification).toBe('not-a-file-link');
    expect(byRaw.get('(mailto:dev@example.com)')?.classification).toBe('not-a-file-link');
    expect(byRaw.get('(tel:+1-555-0100)')?.classification).toBe('not-a-file-link');
    expect(byRaw.get('(#motivation)')?.classification).toBe('not-a-file-link');
    expect(byRaw.get('(std::iter::Iterator)')?.classification).toBe('not-a-file-link');
    expect(byRaw.get('(super::ipsum)')?.classification).toBe('not-a-file-link');
    expect(byRaw.get('(https://example.com/docs)')?.classification).toBe('external');
    expect(byRaw.get('(./does-not-exist.md)')?.classification).toBe('broken');

    const { validationResult } = validateAndComputeDAG(parsed);
    expect(validationResult.missingSoftReferences).toEqual([
      { adrId: 'ADR-0001', missingId: 'text/does-not-exist.md' },
    ]);
  });

  it('handles double-paren wrapped URLs/anchors, markdown links in kep.yaml, and alias-token body links', () => {
    const parsed = parseBatchADRs([
      {
        name: 'README.md',
        filePath: 'keps/sig-node/277-ephemeral-containers/README.md',
        content: '# Ephemeral Containers\n',
      },
      {
        name: 'kep.yaml',
        filePath: 'keps/sig-node/277-ephemeral-containers/kep.yaml',
        content: 'title: Ephemeral Containers\nkep-number: "277"\nstatus: implemented\n',
      },
      {
        name: 'README.md',
        filePath: 'keps/sig-node/1558-streaming/README.md',
        content: [
          '# Streaming',
          'Wrapped URL: [PR]((https://github.com/kubernetes/enhancements/pull/3731))',
          'Wrapped anchor: [Section]((#motivation))',
          'Alias link: [EC](277-ephemeral-containers)',
          'KEP token link: [EC2](kep-277)',
        ].join('\n'),
      },
      {
        name: 'kep.yaml',
        filePath: 'keps/sig-node/1558-streaming/kep.yaml',
        content: [
          'title: Streaming',
          'kep-number: "1558"',
          'status: implemented',
          'see-also:',
          '  - "[Umbrella Issue](https://github.com/kubernetes/kubernetes/issues/58682)"',
          '  - "KEP 0277"',
        ].join('\n'),
      },
    ]);

    const streaming = parsed.find((p) => p.frontmatter.id === '1558-streaming')!;
    const byRaw = new Map((streaming.links || []).map((l) => [l.rawLinkText, l]));
    expect(byRaw.get('((https://github.com/kubernetes/enhancements/pull/3731))')?.classification).toBe('external');
    expect(byRaw.get('((#motivation))')?.classification).toBe('not-a-file-link');
    expect(byRaw.get('(277-ephemeral-containers)')).toMatchObject({
      classification: 'resolved',
      resolvedId: '277-ephemeral-containers',
    });
    expect(byRaw.get('(kep-277)')).toMatchObject({
      classification: 'resolved',
      resolvedId: '277-ephemeral-containers',
    });

    const { validationResult } = validateAndComputeDAG(parsed);
    expect(validationResult.missingSoftReferences).toEqual([]);
  });

  it('ignores links inside fenced, indented, and inline code while supporting reference links and nested brackets/parens (Phase 6e)', () => {
    const parsed = parseBatchADRs([
      {
        name: 'README.md',
        filePath: 'keps/sig-node/277-ephemeral-containers/README.md',
        content: '# Ephemeral Containers\n',
      },
      {
        name: '20190722-Advanced-configurations-with-kubeadm-(Kustomize).md',
        filePath: 'keps/sig-cluster-lifecycle/kubeadm/20190722-Advanced-configurations-with-kubeadm-(Kustomize).md',
        content: '# Advanced configurations with kubeadm (Kustomize)\n',
      },
      {
        name: 'README.md',
        filePath: 'keps/sig-network/4427-relaxed-dns-search-validation/README.md',
        content: [
          '# Relaxed DNS Search Validation',
          '',
          'Inline regex `[a-z0-9]([-a-z0-9]*[a-z0-9])` and `((KEP)` and `(v1.Recreate, v1.RollingUpdate)` and `[ADR-999]` must not be extracted.',
          '',
          '```markdown',
          'Fenced [fake](./missing-fenced.md) and [ADR-888]',
          '```',
          '',
          '    Indented [fake-indented](./missing-indented.md) and [ADR-777]',
          '',
          'Reference link [see ephemeral][ec-ref] and collapsed [adv-ref][].',
          '',
          'Nested brackets: p[kg/registry/core/rest/storage_core.go](https://github.com/kubernetes/kubernetes/blob/2ac6a4121f5b2a94acc88d62c07d8ed1cd34ed63/pkg/registry/core/rest/storage_core.go#L96-L103)',
          '',
          '[ec-ref]: ../../sig-node/277-ephemeral-containers/README.md',
          '[adv-ref]: /keps/sig-cluster-lifecycle/kubeadm/20190722-Advanced-configurations-with-kubeadm-(Kustomize).md',
        ].join('\n'),
      },
    ]);

    const kep = parsed.find((p) => p.frontmatter.id === '4427-relaxed-dns-search-validation')!;
    const links = kep.links || [];
    const broken = links.filter((l) => l.classification === 'broken');
    expect(broken).toEqual([]);

    const advNode = parsed.find((p) => p.filePath?.includes('(Kustomize)'))!;
    const resolvedIds = links.filter((l) => l.classification === 'resolved').map((l) => l.resolvedId);
    expect(resolvedIds).toContain('277-ephemeral-containers');
    expect(resolvedIds).toContain(advNode.frontmatter.id);
    expect(links.some((l) => l.rawLinkText.includes('20190722-Advanced-configurations-with-kubeadm-(Kustomize).md'))).toBe(true);

    const externalUrls = links.filter((l) => l.classification === 'external').map((l) => l.targetPath);
    expect(externalUrls).toContain(
      'https://github.com/kubernetes/kubernetes/blob/2ac6a4121f5b2a94acc88d62c07d8ed1cd34ed63/pkg/registry/core/rest/storage_core.go#L96-L103'
    );
  });
});
