/**
 * On-device OCR bridge for scanned PDFs and images (VB-117).
 *
 * Uses only zero-network local sources:
 * 1. An injected local OCR provider (for tests or a self-hosted WASM engine), or
 * 2. The browser's native Shape Detection `TextDetector` API when available.
 * Never fetches traineddata or scripts from an external CDN.
 * When no local OCR engine is available, callers fall back cleanly to manual box drawing.
 */
import { scanContextualPii, scanDeterministicPii } from '../core/piiShield';
import type { BoundingBoxNormalized, ImageRedactionRegion, SemanticRole } from '../types/privacy';

export interface OcrTextBlock {
  text: string;
  /** Pixel bounding box within the image. */
  boundingBox: { x: number; y: number; width: number; height: number };
}

export interface LocalOcrProvider {
  name: string;
  detect(source: ImageBitmapSource): Promise<OcrTextBlock[]>;
}

export interface LocalOcrResult {
  available: boolean;
  engine: string;
  extractedText: string;
  regions: ImageRedactionRegion[];
  fallbackReason?: string;
}

interface NativeTextDetector {
  detect(source: ImageBitmapSource): Promise<Array<{
    rawValue: string;
    boundingBox: { x: number; y: number; width: number; height: number };
  }>>;
}

function getNativeTextDetector(): LocalOcrProvider | null {
  const ctor = (globalThis as unknown as { TextDetector?: new () => NativeTextDetector }).TextDetector;
  if (typeof ctor !== 'function') return null;
  const detector = new ctor();
  return {
    name: 'browser_text_detector',
    async detect(source) {
      const found = await detector.detect(source);
      return found
        .filter(item => typeof item?.rawValue === 'string' && item.rawValue.trim().length > 0)
        .map(item => ({ text: item.rawValue, boundingBox: item.boundingBox }));
    },
  };
}

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

function normalizeBox(
  box: { x: number; y: number; width: number; height: number },
  imageWidth: number,
  imageHeight: number,
): BoundingBoxNormalized | null {
  if (imageWidth <= 0 || imageHeight <= 0 || box.width <= 0 || box.height <= 0) return null;
  const x = clamp01(box.x / imageWidth);
  const y = clamp01(box.y / imageHeight);
  const width = clamp01(box.width / imageWidth);
  const height = clamp01(box.height / imageHeight);
  if (width <= 0 || height <= 0) return null;
  return { x, y, width, height };
}

/**
 * Runs deterministic + contextual PII detection over OCR text blocks and produces
 * normalized pixel-redaction regions for every block containing sensitive data.
 */
export function mapOcrBlocksToRedactionRegions(
  blocks: readonly OcrTextBlock[],
  imageWidth: number,
  imageHeight: number,
): ImageRedactionRegion[] {
  const fullText = blocks.map(b => b.text).join('\n');
  const findings = [
    ...scanDeterministicPii(fullText),
    ...scanContextualPii(fullText),
  ];
  if (findings.length === 0) return [];

  const regions: ImageRedactionRegion[] = [];
  const roleCount: Partial<Record<SemanticRole, number>> = {};
  blocks.forEach((block, idx) => {
    const lowerBlock = block.text.toLowerCase();
    const matched = findings.find(f => lowerBlock.includes(f.value.toLowerCase()));
    if (!matched) return;
    const bbox = normalizeBox(block.boundingBox, imageWidth, imageHeight);
    if (!bbox) return;
    const n = (roleCount[matched.role] ?? 0) + 1;
    roleCount[matched.role] = n;
    regions.push({
      id: `ocr-${idx}-${matched.role}-${n}`,
      label: `[${matched.role}_${n}]`,
      bbox,
      originalValue: matched.value,
    });
  });
  return regions;
}

export async function runLocalOcr(
  source: ImageBitmapSource,
  imageWidth: number,
  imageHeight: number,
  provider?: LocalOcrProvider | null,
): Promise<LocalOcrResult> {
  const active = provider ?? getNativeTextDetector();
  if (!active) {
    return {
      available: false,
      engine: 'none',
      extractedText: '',
      regions: [],
      fallbackReason: 'No on-device OCR engine is available in this browser; draw boxes manually to mask sensitive areas.',
    };
  }
  const blocks = await active.detect(source);
  const extractedText = blocks.map(b => b.text).join('\n');
  const regions = mapOcrBlocksToRedactionRegions(blocks, imageWidth, imageHeight);
  return {
    available: true,
    engine: active.name,
    extractedText,
    regions,
  };
}
