// The US service runs its own background jobs, so it no longer depends on a
// Render cron job calling the EU service (which then relayed the run to US).
//
// Every web instance checks every 20 seconds; a row in platformSetting acts as
// a lock so each job runs at most once per interval across instances, and
// also when the old EU relay still calls /api/internal/cron/[job].
import { db } from "./db";
import { deploymentRegion } from "./region";
import type { CronJob } from "./cron-jobs";

export const JOB_INTERVAL_MS: Record<CronJob, number> = { "club-control": 60_000, sync: 15 * 60_000 };
const SLACK_MS = 10_000;

export function selfCronEnabled(env: Record<string, string | undefined> = process.env) {
  if (String(env.RACKETBUDDY_REGION ?? "").toUpperCase() !== "US") return false;
  return env.SELF_CRON !== "0";
}

/** Claims this interval's run of `job`. True for exactly one caller per interval. */
export async function claimJobRun(job: CronJob, now = Date.now()): Promise<boolean> {
  const key = `cron:last-run:${job}`;
  const stamp = new Date(now).toISOString();
  const cutoff = new Date(now - JOB_INTERVAL_MS[job] + SLACK_MS).toISOString();
  const updated = await db.platformSetting.updateMany({ where: { key, value: { lt: cutoff } }, data: { value: stamp } });
  if (updated.count === 1) return true;
  try {
    await db.platformSetting.create({ data: { key, value: stamp } });
    return true;
  } catch {
    return false; // someone else holds this interval
  }
}

export async function lastJobRuns() {
  const rows = await db.platformSetting.findMany({ where: { key: { startsWith: "cron:last-run:" } } }).catch(() => []);
  return Object.fromEntries(rows.map((r) => [r.key.slice("cron:last-run:".length), r.value]));
}

/** Runs `job` if this caller wins the interval. */
export async function runJobOnce(job: CronJob) {
  if (!(await claimJobRun(job))) return { skipped: true as const, reason: "already ran this interval" };
  const { runClubControlJob, runSyncJob } = await import("./cron-jobs");
  if (job === "club-control") {
    // Sales campaigns: started/adjusted within a minute instead of waiting for the 15-minute sync.
    const { runCampaignAutostart, runCampaignWindowWiden } = await import("./campaign-autostart");
    const launch = await runCampaignAutostart().catch((e) => ({ error: String(e) }));
    if ("started" in launch || "problems" in launch || "error" in launch) console.log("[campaign-autostart]", JSON.stringify(launch));
    const win = await runCampaignWindowWiden().catch((e) => ({ error: String(e) }));
    if (!("done" in win)) console.log("[campaign-window]", JSON.stringify(win));
    const { removeGoogleReviewThread } = await import("./oneoff-cleanup");
    await removeGoogleReviewThread().then((r) => { if ("removed" in r) console.log("[oneoff] google review thread", JSON.stringify(r)); }).catch((e) => console.error("[oneoff]", e));
    const { sendHatfieldFollowup } = await import("./oneoff-hatfield");
    await sendHatfieldFollowup().then((r) => { if (!("done" in r)) console.log("[oneoff] hatfield", JSON.stringify(r)); }).catch((e) => console.error("[oneoff] hatfield", e));
    const { mailLeadNumbersOnce } = await import("./campaign-autostart");
    await mailLeadNumbersOnce().catch((e) => console.error("[lead-numbers]", e));
    // Personal club previews into the running campaign. Runs in the background (it pages through every lead).
    const { runClubPreviewRollout } = await import("./club-preview-rollout");
    void runClubPreviewRollout().then((r) => { if (!("done" in r) && !("skipped" in r)) console.log("[club-preview-rollout]", JSON.stringify(r)); });
    // Winter: warm states first in the campaign queue (runs once, in the background).
    const { rebalanceCampaignOnce } = await import("./campaign-queue");
    void rebalanceCampaignOnce().then((r) => { if (!("done" in r) && !("skipped" in r)) console.log("[campaign-rebalance]", JSON.stringify(r)); });
    const { renameDeletedOnce } = await import("./oneoff-rename-deleted");
    void renameDeletedOnce().catch((e) => console.error("[rename-deleted]", e));
    const { jumpCityCursorOnce } = await import("./oneoff-city-cursor");
    void jumpCityCursorOnce().catch((e) => console.error("[city-cursor]", e));
    const { deleteMagnusAccountsOnce } = await import("./oneoff-delete-accounts");
    void deleteMagnusAccountsOnce().catch((e) => console.error("[delete-accounts]", e));
    const { raiseDailyLimitOnce } = await import("./oneoff-daily-limit");
    void raiseDailyLimitOnce().catch((e) => console.error("[daily-limit]", e));
    const { suppressNoThanksOnce } = await import("./oneoff-suppress-nothanks");
    void suppressNoThanksOnce().catch((e) => console.error("[suppress-nothanks]", e));
    const { listMagnusAccountsOnce } = await import("./oneoff-list-accounts");
    void listMagnusAccountsOnce().catch((e) => console.error("[list-accounts]", e));
    const { cleanupSetupTestOnce } = await import("./oneoff-setup-test");
    void cleanupSetupTestOnce().catch((e) => console.error("[setup-test-cleanup]", e));
    // Which booking system each club already uses: a small batch a minute, in
    // the background. It decides which of the two club campaigns a club gets.
    const { scanClubSystemsOnce } = await import("./club-system-scan");
    void scanClubSystemsOnce().then((r) => { if (!("done" in r)) console.log("[club-system-scan]", JSON.stringify(r)); }).catch((e) => console.error("[club-system-scan]", e));
    const { setupNoSystemCampaignOnce } = await import("./oneoff-nosystem-setup");
    void setupNoSystemCampaignOnce().then((r) => { if (!("done" in r)) console.log("[nosystem-setup]", JSON.stringify(r)); }).catch((e) => console.error("[nosystem-setup]", e));
    const { catchUpOnMissedRepliesOnce } = await import("./oneoff-catchup-replies");
    void catchUpOnMissedRepliesOnce().then((r) => { if (!("done" in r)) console.log("[catchup-replies]", JSON.stringify(r)); }).catch((e) => console.error("[catchup-replies]", e));
    const { rewriteNoSystemAskOnce } = await import("./oneoff-nosystem-ask");
    void rewriteNoSystemAskOnce().then((r) => { if (!("done" in r)) console.log("[nosystem-ask]", JSON.stringify(r)); }).catch((e) => console.error("[nosystem-ask]", e));
    const { scheduleJanuaryCheckInsOnce } = await import("./oneoff-january-checkins");
    void scheduleJanuaryCheckInsOnce().then((r) => { if (!("done" in r)) console.log("[january-checkins]", JSON.stringify(r)); }).catch((e) => console.error("[january-checkins]", e));
    const { pruneNoSystemCampaignOnce } = await import("./oneoff-nosystem-prune");
    void pruneNoSystemCampaignOnce().then((r) => { if (!("done" in r)) console.log("[nosystem-prune]", JSON.stringify(r)); }).catch((e) => console.error("[nosystem-prune]", e));
    // Leads into their campaign every minute, instead of only at the end of a
    // harvest round: a harvest that fails or finds nothing must not stop the
    // clubs we already have from being written to. Capped by the buffers.
    const { pushLeadsToInstantly } = await import("./lead-harvest");
    void pushLeadsToInstantly("club").then((r) => { if (r.pushed) console.log("[lead-push]", JSON.stringify(r)); }).catch((e) => console.error("[lead-push]", e));
    const { backfillPreviewFollowups, sendDuePreviewFollowups } = await import("./club-preview");
    await backfillPreviewFollowups().catch((e) => console.error("[preview-followup] backfill", e));
    await sendDuePreviewFollowups().then((n) => { if (n) console.log(`[preview-followup] sent ${n}`); }).catch((e) => console.error("[preview-followup]", e));
    const { mailCampaignNumbersOnce } = await import("./campaign-autostart");
    await mailCampaignNumbersOnce().catch((e) => console.error("[campaign-numbers]", e));
  }
  return job === "sync" ? runSyncJob({ agents: process.env.US_AGENT_AUTOPILOT === "1" }) : runClubControlJob();
}

let started = false;
export function startSelfCron() {
  if (started || !selfCronEnabled() || deploymentRegion() !== "US") return;
  started = true;
  const busy: Record<CronJob, boolean> = { "club-control": false, sync: false };
  const tick = (job: CronJob) => {
    if (busy[job]) return;
    busy[job] = true;
    runJobOnce(job)
      .then((r) => { if (!("skipped" in r)) console.log(`[self-cron] ${job} ran`); })
      .catch((err) => console.error(`[self-cron] ${job} failed:`, err instanceof Error ? err.message : err))
      .finally(() => { busy[job] = false; });
  };
  setInterval(() => { tick("club-control"); tick("sync"); }, 20_000).unref?.();
  console.log("[self-cron] started: club-control every minute, sync every 15 minutes");
}
