-- Voice notes (E2, E3; decision V10). Additive only: two new enum values, no table or row changes.
-- Every speech-to-text call and every gate refusal writes an AiRun row: the rate limits, cost tracking and audit
-- trail come from those rows. Audio is never stored (decision V4).
ALTER TYPE "AiFeature" ADD VALUE 'VOICE_TRANSCRIBE';
ALTER TYPE "AiRunStatus" ADD VALUE 'INPUT_REJECTED';
