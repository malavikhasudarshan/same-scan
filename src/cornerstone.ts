import { init as coreInit } from "@cornerstonejs/core";
import { init as loaderInit } from "@cornerstonejs/dicom-image-loader";

let ready: Promise<void> | null = null;

/** Idempotent Cornerstone3D bootstrap (rendering core + DICOM image loader). */
export function initCornerstone(): Promise<void> {
  if (!ready) {
    ready = (async () => {
      await coreInit({ gpuTier: { tier: 2 } } as never); // skip network GPU benchmark
      // Legacy metadata provider: the v5 "naturalized registry" path fails to surface
      // uncompressed pixel data for some Part 10 files; the classic path is battle-tested.
      loaderInit({ maxWebWorkers: 2, useLegacyMetadataProvider: true } as never);
    })();
  }
  return ready;
}
