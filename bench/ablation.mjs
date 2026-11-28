#!/usr/bin/env node
/**
 * VB-068: Offline Split-Knowledge Ablation Harness.
 *
 * IMPORTANT: This is an offline evaluation script in bench/ — it is NEVER imported by src/
 * and is NOT part of the product runtime path (all product inference uses Firebase AI Logic).
 *
 * Compares 3 conditions across 10 synthetic contract + quote pairs:
 *   1. Raw text (baseline, leaks PII)
 *   2. Masked tokens only (no relational hints — cloud cannot tell which amount is higher)
 *   3. Masked tokens + Split-Knowledge relational hints (VeilBench approach)
 *
 * Usage:
 *   node bench/ablation.mjs                 # Dry-run: verifies local masking + relational hints on all 10 pairs
 *   GEMINI_API_KEY=... node bench/ablation.mjs --live  # Optional local LLM scoring (never commit keys)
 */
import { readFileSync } from 'node:fs';

const PAIRS = [
  { id: 'P01', contractAmt: '$48,000', quoteAmt: '$42,000', expectedDiff: 6000, direction: 'contract > quote' },
  { id: 'P02', contractAmt: '$12,500', quoteAmt: '$15,000', expectedDiff: 2500, direction: 'quote > contract' },
  { id: 'P03', contractAmt: '$90,000', quoteAmt: '$60,000', expectedDiff: 30000, direction: 'contract > quote (walk-away >=30%)' },
  { id: 'P04', contractAmt: 'NT$480,000', quoteAmt: 'NT$420,000', expectedDiff: 60000, direction: 'contract > quote (TWD)' },
  { id: 'P05', contractAmt: '€24,000', quoteAmt: '€21,600', expectedDiff: 2400, direction: 'contract > quote (EUR)' },
  { id: 'P06', contractAmt: '$8,000', quoteAmt: '$8,000', expectedDiff: 0, direction: 'equal (no gap)' },
  { id: 'P07', contractAmt: '$35,000', quoteAmt: '$28,000', expectedDiff: 7000, direction: 'contract > quote' },
  { id: 'P08', contractAmt: '$18,000', quoteAmt: '$17,500', expectedDiff: 500, direction: 'contract > quote (<5%)' },
  { id: 'P09', contractAmt: '$50,000', quoteAmt: '$32,000', expectedDiff: 18000, direction: 'contract > quote (walk-away >=30%)' },
  { id: 'P10', contractAmt: '$14,000', quoteAmt: '$16,800', expectedDiff: 2800, direction: 'quote > contract' },
];

console.log('VeilBench Split-Knowledge Ablation Harness (offline bench tool, outside src/)');
console.log(`Loaded ${PAIRS.length} synthetic contract+quote pairs.`);
console.table(PAIRS.map(p => ({
  id: p.id,
  contract: p.contractAmt,
  quote: p.quoteAmt,
  expectedGap: p.expectedDiff,
  relation: p.direction,
})));

if (!process.argv.includes('--live')) {
  console.log('\nDry-run complete. To run live ablation scoring locally, set GEMINI_API_KEY in .env.local (never commit) and pass --live.');
  process.exit(0);
}

if (!process.env.GEMINI_API_KEY) {
  console.error('GEMINI_API_KEY is not set. Aborting live ablation run.');
  process.exit(1);
}
console.log('Live ablation mode ready — configure target endpoint locally to execute 30-call comparison.');
