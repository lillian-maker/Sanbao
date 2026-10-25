/**
 * Compatibility resolver 两版共用的 V1 冻结夹具。
 *
 * V2 半有 3 处用例需要一份「V1 形状的合法输入」来证明它不跨版本回退；把 fixture()
 * 复制一份到 V2 文件就是 P-07 一条事实多个家。GOLDEN_* 与 V1 专属断言留在
 * compatibility.spec.ts，不在这里。
 */
import {
  canonicalizeCompatibilityMatrix,
  computeCompatibilityMatrixId,
  computeCompatibilityTargetDigest,
  computeRuntimeInventoryDigest,
  type CompatibilityMatrix,
  type CompatibilityMatrixAvailable,
  type CompatibilityMatrixRule,
  type CompatibilityResolveInput,
  type CompatibilityTarget,
  type CompatibilityTargetBody,
  type RuntimeInventory,
  type RuntimeInventoryBody,
} from '../../src/security/compatibility.js'

export const NOW = '2026-09-28T12:00:00Z'

export const TARGET_BODY: CompatibilityTargetBody = {
  schemaVersion: 'sage.compatibility-target.v1',
  canonicalizationVersion: 'sage.compatibility-canonical-json.v1',
  matterId: 'matter:catalog-001',
  revisionId: 'revision:catalog-002',
  revisionDigest: 'sha256:revision-catalog-002',
  actionPolicies: [
    {
      actionScope: 'catalog.publish',
      effectClass: 'external-write',
      requiresDecision: true,
    },
    {
      actionScope: 'catalog.prepare-draft',
      effectClass: 'local-write',
      requiresDecision: false,
    },
  ],
  permissionBoundaryDigest: 'sha256:permission-boundary-v2',
  dataDestinationDigest: 'sha256:data-destination-v3',
  provider: {
    identity: 'provider:sage-fixture',
    version: '1.0.0',
    digest: 'sha256:provider-sage-fixture-1',
  },
  model: {
    identity: 'model:sage-fixture',
    version: '2026-09-01',
    digest: 'sha256:model-sage-fixture-2026-09-01',
  },
  agent: {
    identity: 'agent:sage-catalog',
    version: '1.2.0',
    digest: 'sha256:agent-sage-catalog-1-2-0',
  },
  preset: {
    identity: 'preset:sage-catalog',
    version: '3.0.0',
    digest: 'sha256:preset-sage-catalog-3-0-0',
  },
  capabilities: [
    {
      identity: 'capability:shopify-write',
      version: '2.0.0',
      digest: 'sha256:capability-shopify-write-2',
      contractDigest: 'sha256:contract-shopify-write-2',
    },
    {
      identity: 'capability:catalog-read',
      version: '1.0.0',
      digest: 'sha256:capability-catalog-read-1',
      contractDigest: 'sha256:contract-catalog-read-1',
    },
  ],
}

export const INVENTORY_BODY: RuntimeInventoryBody = {
  schemaVersion: 'sage.runtime-inventory.v1',
  canonicalizationVersion: 'sage.compatibility-canonical-json.v1',
  activeGeneration: 17,
  receiptDigest: 'sha256:materialization-receipt-17',
  materializationDigest: 'sha256:materialized-runtime-17',
  host: {
    identity: 'host:sage-desktop',
    version: '0.1.0',
    digest: 'sha256:host-sage-desktop-0-1-0',
  },
  harness: {
    identity: 'harness:sage-runtime',
    version: '0.1.5-rc.2',
    digest: 'sha256:harness-sage-runtime-0-1-5-rc-2',
  },
  provider: TARGET_BODY.provider,
  model: TARGET_BODY.model,
  agent: TARGET_BODY.agent,
  preset: TARGET_BODY.preset,
  capabilities: [
    {
      identity: 'capability:shopify-write',
      version: '2.0.0',
      digest: 'sha256:capability-shopify-write-2',
      configurationDigest: 'sha256:configuration-shopify-write-2',
      contractDigest: 'sha256:contract-shopify-write-2',
    },
    {
      identity: 'capability:catalog-read',
      version: '1.0.0',
      digest: 'sha256:capability-catalog-read-1',
      configurationDigest: 'sha256:configuration-catalog-read-1',
      contractDigest: 'sha256:contract-catalog-read-1',
    },
  ],
  bootId: 'boot:sage-fixture-001',
  runtimeGeneration: 23,
  observedAt: '2026-09-28T11:59:00Z',
  expiresAt: '2026-09-28T12:05:00Z',
}

export function sealTarget(body: CompatibilityTargetBody): CompatibilityTarget {
  return {
    ...body,
    targetDigest: computeCompatibilityTargetDigest(body),
  }
}

export function sealInventory(body: RuntimeInventoryBody): RuntimeInventory {
  return {
    ...body,
    inventoryDigest: computeRuntimeInventoryDigest(body),
  }
}

export function rule(
  target: CompatibilityTarget,
  inventory: RuntimeInventory,
  overrides: Partial<CompatibilityMatrixRule> = {},
): CompatibilityMatrixRule {
  return {
    ruleId: 'rule:fixture-equivalent',
    targetDigest: target.targetDigest,
    inventoryDigest: inventory.inventoryDigest,
    outcome: 'equivalent',
    reasonCode: 'fixture-exact-match',
    reason: 'The fixed fixture target and inventory are an approved exact pair.',
    ...overrides,
  }
}

export function matrix(rules: readonly CompatibilityMatrixRule[]): CompatibilityMatrix {
  return {
    schemaVersion: 'sage.compatibility-matrix.v1',
    canonicalizationVersion: 'sage.compatibility-canonical-json.v1',
    semanticVersion: '1.0.0',
    targetContractVersion: 'sage.compatibility-target.v1',
    inventoryContractVersion: 'sage.runtime-inventory.v1',
    issuer: {
      identity: 'authority:sage-compatibility',
      version: '1.0.0',
      digest: 'sha256:sage-compatibility-authority-1',
    },
    validFrom: '2026-09-28T00:00:00Z',
    expiresAt: '2026-09-29T00:00:00Z',
    rules,
  }
}

export function available(
  artifact: CompatibilityMatrix,
  revocations: CompatibilityMatrixAvailable['revocations'] = [],
): CompatibilityMatrixAvailable {
  const canonicalMatrix = canonicalizeCompatibilityMatrix(artifact)
  return {
    kind: 'available',
    matrixId: computeCompatibilityMatrixId(canonicalMatrix),
    canonicalMatrix,
    revocations,
  }
}

export function fixture(): CompatibilityResolveInput {
  const target = sealTarget(structuredClone(TARGET_BODY))
  const inventory = sealInventory(structuredClone(INVENTORY_BODY))
  return {
    evaluatedAt: NOW,
    currentRevision: {
      matterId: target.matterId,
      revisionId: target.revisionId,
      digest: target.revisionDigest,
    },
    target,
    inventory,
    matrix: available(matrix([rule(target, inventory)])),
  }
}
