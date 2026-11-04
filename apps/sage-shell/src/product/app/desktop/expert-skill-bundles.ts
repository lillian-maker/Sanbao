import { SKILL_SOP_BRIEFS_PART_A } from './skill-sop-catalog-a.js'
import { BUILTIN_SITE_TEMPLATES, SKILL_SOP_BRIEFS_PART_B } from './skill-sop-catalog-b.js'
export { BUILTIN_SITE_TEMPLATES }
// Derived from packages/capabilities/dsh-overseas-skills/manifest/role-assignments.json & skill-evidence-corpus.json
export const EXPERT_PRESET_BUNDLES: Readonly<Record<string, { readonly presetId: string; readonly coreSkills: readonly string[] }>> = {
  "AGT-005": {
    "presetId": "agt-005",
    "coreSkills": [
      "compliance-checker",
      "incident-retrospective",
      "risk-assessment",
      "audit-log-analyzer"
    ]
  },
  "AGT-015": {
    "presetId": "agt-015",
    "coreSkills": [
      "1688-sourcing",
      "product-supplier-sourcing",
      "dropshipping-supplier-integrator",
      "supplier-performance-manager",
      "multi-location-order-router",
      "helpdesk-order-integration",
      "supplier-evaluation",
      "shipment-tracking"
    ]
  },
  "AGT-014": {
    "presetId": "agt-014",
    "coreSkills": [
      "product-supplier-sourcing",
      "supplier-performance-manager",
      "aliexpress-supplier-evaluator",
      "supplier-evaluation",
      "cross-border-category-feasibility"
    ]
  },
  "AGT-047": {
    "presetId": "agt-047",
    "coreSkills": [
      "dropshipping-supplier-integrator",
      "accio-mcp-cli",
      "api-designer",
      "graphql-architect"
    ]
  },
  "AGT-018": {
    "presetId": "agt-018",
    "coreSkills": [
      "supplier-performance-manager",
      "review-analyst-agent",
      "product-review-intelligence-collector",
      "incident-retrospective"
    ]
  },
  "AGT-025": {
    "presetId": "agt-025",
    "coreSkills": [
      "sales-negotiator",
      "b2b-payment-terms-optimizer",
      "co-marketing",
      "co-marketing-governance",
      "partner-ecosystem-map",
      "partner-revenue-desk",
      "cold-email",
      "outreach-automation"
    ]
  },
  "AGT-007": {
    "presetId": "agt-007",
    "coreSkills": [
      "product-attribute-analyzer",
      "scenario-driven-product-scout",
      "bestseller-pattern-decoder",
      "company-research",
      "competitor-deep-analysis",
      "competitive-landscape",
      "trend-stage-timing-analyzer",
      "market-insight-product-selection"
    ]
  },
  "AGT-008": {
    "presetId": "agt-008",
    "coreSkills": [
      "product-attribute-analyzer",
      "scenario-driven-product-scout",
      "market-viability-logic-auditor",
      "product-selection",
      "jungle-scout-deep-dive-analyzer",
      "product-launch-planner",
      "ab-test-setup",
      "product-research-matrix"
    ]
  },
  "AGT-026": {
    "presetId": "agt-026",
    "coreSkills": [
      "product-attribute-analyzer",
      "dynamic-pricing-engine",
      "seasonal-campaign-automator",
      "coupon-discount-manager",
      "discount-promotion-engine",
      "campaign-planning",
      "performance-tracking",
      "product-research-matrix"
    ]
  },
  "AGT-006": {
    "presetId": "agt-006",
    "coreSkills": [
      "customer-voice-analyzer",
      "review-analyst-agent",
      "review-summarizer",
      "participant-operations-hub",
      "jtbd-analyzer",
      "voc-sentiment-analyzer",
      "single-post-intel-mining",
      "icp-profiler"
    ]
  },
  "AGT-036": {
    "presetId": "agt-036",
    "coreSkills": [
      "customer-voice-analyzer",
      "product-marketing-context",
      "helpdesk-order-integration",
      "jtbd-analyzer",
      "icp-profiler"
    ]
  },
  "AGT-038": {
    "presetId": "agt-038",
    "coreSkills": [
      "customer-voice-analyzer",
      "review-analyst-agent",
      "review-summarizer",
      "ab-test-setup",
      "product-review-intelligence-collector",
      "customer-retention-automator",
      "voc-sentiment-analyzer",
      "single-post-intel-mining"
    ]
  },
  "AGT-039": {
    "presetId": "agt-039",
    "coreSkills": [
      "customer-voice-analyzer",
      "loyalty-points-designer",
      "voc-sentiment-analyzer",
      "teach"
    ]
  },
  "AGT-046": {
    "presetId": "agt-046",
    "coreSkills": [
      "cross-border-selection",
      "analytics",
      "ecommerce-csv-processing",
      "knowledge-similarity-analyzer",
      "web-scraping-plan-designer",
      "semantic-density-analyzer",
      "semantic-doc-chunker",
      "anchor-text-splitter"
    ]
  },
  "AGT-037": {
    "presetId": "agt-037",
    "coreSkills": [
      "review-analyst-agent",
      "chargeback-dispute-manager",
      "return-policy-designer",
      "returns-exchange-automator",
      "helpdesk-order-integration"
    ]
  },
  "AGT-017": {
    "presetId": "agt-017",
    "coreSkills": [
      "trend-stage-timing-analyzer",
      "multi-location-order-router",
      "multichannel-inventory-sync",
      "amazon-fba-inventory-optimizer",
      "dynamic-pricing-engine",
      "inventory-demand-forecaster"
    ]
  },
  "AGT-004": {
    "presetId": "agt-004",
    "coreSkills": [
      "people-research",
      "org-structure-research",
      "lark-tools",
      "internal-comms",
      "teach"
    ]
  },
  "AGT-024": {
    "presetId": "agt-024",
    "coreSkills": [
      "market-insight-product-selection",
      "product-launch-planner",
      "launch-strategy",
      "etsy-seo-optimizer",
      "google-shopping-feed-optimizer",
      "social-commerce-sync",
      "etsy-pod-automation",
      "tiktok-shop-setup"
    ]
  },
  "AGT-035": {
    "presetId": "agt-035",
    "coreSkills": [
      "market-viability-logic-auditor",
      "launch-strategy",
      "ab-test-setup",
      "marketing-roas-analyzer",
      "attribution"
    ]
  },
  "AGT-021": {
    "presetId": "agt-021",
    "coreSkills": [
      "alibaba-amazon-market-intel",
      "amazon-listing-expert",
      "amazon-ppc-campaign-manager",
      "ecommerce-sales-dashboard",
      "amazon-sorftime-research",
      "amazon-competitor-monitor",
      "ecommerce-analytics-controller",
      "ecommerce-daily-report"
    ]
  },
  "AGT-022": {
    "presetId": "agt-022",
    "coreSkills": [
      "alibaba-amazon-market-intel",
      "product-description-generator",
      "serp-ranking-analyzer",
      "amz-product-optimizer",
      "amazon-listing-expert",
      "seo-keyword-research",
      "amazon-prelaunch-listing-builder",
      "multi-platform-listing-generator"
    ]
  },
  "AGT-032": {
    "presetId": "agt-032",
    "coreSkills": [
      "alibaba-amazon-market-intel",
      "amazon-ppc-campaign-manager",
      "tiktok-ads-strategy",
      "ecommerce-budget-forecaster",
      "marketing-roas-analyzer",
      "amazon-prelaunch-ad-budget",
      "paid-advertising",
      "ad-creative"
    ]
  },
  "AGT-031": {
    "presetId": "agt-031",
    "coreSkills": [
      "video-prompt-guide",
      "image-prompt-guide",
      "higgsfield-guide",
      "remotion",
      "brand-logo-designer",
      "file-history-manager",
      "viral-video-analyzer"
    ]
  },
  "AGT-009": {
    "presetId": "agt-009",
    "coreSkills": [
      "ai-product-designer",
      "product-marketing-brief",
      "creating-financial-models",
      "amazon-prelaunch-margin-check",
      "joint-solution-blueprint",
      "to-tickets"
    ]
  },
  "AGT-010": {
    "presetId": "agt-010",
    "coreSkills": [
      "ai-product-designer",
      "ab-test-setup",
      "optimize-ecommerce-page-conversion",
      "experience-system-blueprint",
      "jtbd-analyzer"
    ]
  },
  "AGT-030": {
    "presetId": "agt-030",
    "coreSkills": [
      "content-breakdown",
      "product-marketing-brief",
      "vibe-marketing",
      "content-strategy",
      "social-media-content-creator",
      "copywriting",
      "xiaohongshu-content-creator",
      "marketing-ideas"
    ]
  },
  "AGT-028": {
    "presetId": "agt-028",
    "coreSkills": [
      "product-marketing-context",
      "brand-voice-glossary",
      "multilingual-seo",
      "terminology-standardizer"
    ]
  },
  "AGT-029": {
    "presetId": "agt-029",
    "coreSkills": [
      "product-marketing-context",
      "ecommerce-marketing",
      "brand-governance-os",
      "brand-measurement-dashboard",
      "brand-narrative-playbook",
      "campaign-planning",
      "channel-integration",
      "co-marketing"
    ]
  },
  "AGT-033": {
    "presetId": "agt-033",
    "coreSkills": [
      "influencer-campaign-manager",
      "tiktok-shop-setup",
      "referral-program-builder",
      "attribution",
      "influencer-marketing",
      "partner-revenue-desk",
      "outreach-automation"
    ]
  },
  "AGT-023": {
    "presetId": "agt-023",
    "coreSkills": [
      "programmatic-seo-strategist",
      "ecommerce-seo-optimizer",
      "seo-page-audit",
      "multi-currency-checkout",
      "buy-now-pay-later-setup",
      "optimize-ecommerce-page-conversion",
      "payment-fraud-detector",
      "checkout-flow-optimizer"
    ]
  },
  "AGT-034": {
    "presetId": "agt-034",
    "coreSkills": [
      "ab-test-setup",
      "email-automation-flow-builder",
      "customer-retention-automator",
      "customer-ltv-calculator",
      "customer-winback-automator",
      "customer-rfm-analyzer",
      "review-request-automator",
      "lifecycle-marketing-automator"
    ]
  },
  "AGT-020": {
    "presetId": "agt-020",
    "coreSkills": [
      "warehouse-fulfillment-workflow",
      "multi-location-order-router",
      "return-policy-designer"
    ]
  },
  "AGT-044": {
    "presetId": "agt-044",
    "coreSkills": [
      "ecommerce-gdpr-compliance",
      "brand-governance-os",
      "tech-pack-generator",
      "cross-border-category-feasibility"
    ]
  },
  "AGT-016": {
    "presetId": "agt-016",
    "coreSkills": [
      "multichannel-inventory-sync",
      "amazon-fba-inventory-optimizer",
      "inventory-demand-forecaster",
      "amazon-prelaunch-demand-check",
      "amazon-prelaunch-demand-mirror",
      "supply-chain-controller"
    ]
  },
  "AGT-045": {
    "presetId": "agt-045",
    "coreSkills": [
      "multichannel-inventory-sync",
      "social-commerce-sync",
      "terminology-standardizer",
      "ecommerce-csv-processing",
      "ecommerce-analytics-controller",
      "ecommerce-business-insights",
      "web-scraping-plan-designer",
      "data-context-extractor"
    ]
  },
  "AGT-040": {
    "presetId": "agt-040",
    "coreSkills": [
      "invoice-generator",
      "ecommerce-financial-dashboard",
      "profit-margin-analyzer"
    ]
  },
  "AGT-042": {
    "presetId": "agt-042",
    "coreSkills": [
      "invoice-generator",
      "tariff-search",
      "sales-tax-vat-automator"
    ]
  },
  "AGT-043": {
    "presetId": "agt-043",
    "coreSkills": [
      "chargeback-dispute-manager",
      "amazon-brand-protection"
    ]
  },
  "AGT-027": {
    "presetId": "agt-027",
    "coreSkills": [
      "amazon-brand-protection"
    ]
  },
  "AGT-019": {
    "presetId": "agt-019",
    "coreSkills": [
      "tariff-search",
      "international-shipping-customs",
      "shipment-tracking"
    ]
  },
  "AGT-001": {
    "presetId": "agt-001",
    "coreSkills": [
      "creating-financial-models",
      "ecommerce-budget-forecaster",
      "market-scenario-modeler",
      "ecommerce-analytics-controller",
      "ecommerce-quarterly-strategy",
      "ecommerce-monthly-review"
    ]
  },
  "AGT-003": {
    "presetId": "agt-003",
    "coreSkills": [
      "creating-financial-models",
      "ecommerce-sales-dashboard",
      "ecommerce-budget-forecaster",
      "sycm-analysis-skill",
      "marketing-roas-analyzer",
      "attribution",
      "performance-tracking",
      "market-scenario-modeler"
    ]
  },
  "AGT-041": {
    "presetId": "agt-041",
    "coreSkills": [
      "creating-financial-models",
      "ecommerce-budget-forecaster",
      "profit-margin-analyzer",
      "dcf-valuation",
      "amazon-prelaunch-margin-check"
    ]
  },
  "AGT-050": {
    "presetId": "agt-050",
    "coreSkills": [
      "skill-vetter",
      "git-guardrails-claude-code"
    ]
  },
  "AGT-002": {
    "presetId": "agt-002",
    "coreSkills": [
      "skill-finder",
      "skill-family-manager",
      "ecommerce-analytics-controller",
      "ask-matt",
      "triage"
    ]
  },
  "AGT-048": {
    "presetId": "agt-048",
    "coreSkills": [
      "insights-repository-kit",
      "llm-tech-research",
      "mece-knowledge-extractor",
      "skill-optimizer",
      "skill-family-manager",
      "skill-structure-doctor",
      "skill-evaluator",
      "knowledge-extraction-expert"
    ]
  },
  "AGT-012": {
    "presetId": "agt-012",
    "coreSkills": [
      "partner-ecosystem-map",
      "ecommerce-ml-modeling-advisor",
      "to-spec",
      "spec-driven-development"
    ]
  },
  "AGT-011": {
    "presetId": "agt-011",
    "coreSkills": [
      "tech-pack-generator"
    ]
  },
  "AGT-013": {
    "presetId": "agt-013",
    "coreSkills": [
      "to-tickets",
      "writing-plans"
    ]
  },
  "AGT-049": {
    "presetId": "agt-049",
    "coreSkills": [
      "handoff",
      "incident-retrospective"
    ]
  },
  "MGT-001": {
    "presetId": "mgt-001",
    "coreSkills": [
      "strategic-goal-decomposition",
      "cross-border-portfolio-allocation",
      "executive-risk-tradeoff",
      "okr-cadence-governance"
    ]
  },
  "MGT-002": {
    "presetId": "mgt-002",
    "coreSkills": [
      "growth-attribution-modeling",
      "omni-channel-roas-optimizer",
      "creator-affiliate-flywheel",
      "conversion-funnel-diagnostics"
    ]
  },
  "MGT-003": {
    "presetId": "mgt-003",
    "coreSkills": [
      "policy-compliance-ledger",
      "capability-grant-auditor",
      "decision-traceability-guard",
      "cross-border-regulatory-gate"
    ]
  }
}

export const SKILL_SOP_BRIEFS: Readonly<Record<string, { readonly title: string; readonly summary: string; readonly sop: string }>> = /* @__PURE__ */ Object.assign({}, SKILL_SOP_BRIEFS_PART_A, SKILL_SOP_BRIEFS_PART_B)
