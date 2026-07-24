// Shared style thresholds. Every metric that classifies possessions / build-
// ups by duration or pass count reads its cutoffs from here so the analytics
// library has one definition of "short", "long", "mixed", etc.

export const SHORT_POSSESSION_MAX_SECONDS = 5;
export const LONG_POSSESSION_MIN_SECONDS = 15;

// Build-up pass-count bands. Aligned with _buildup-helpers'
// DIRECT_BUILDUP_MAX_PASSES (4) and PATIENT_BUILDUP_MIN_PASSES (8).
export const SHORT_BUILDUP_MAX_PASSES = 4;
export const MIXED_BUILDUP_MIN_PASSES = 5;
export const MIXED_BUILDUP_MAX_PASSES = 7;
