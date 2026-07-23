import { checkIcpSpainAvailability } from "./checkers/icpSpainChecker.js";
import { sendOpenNotification } from "./notifiers/index.js";

const MAX_LOGS = 80;

export class MonitorManager {
  constructor(config) {
    this.config = config;
    this.running = false;
    this.timers = new Map();
    this.logs = [];
    this.state = new Map();

    for (const applicant of config.applicants) {
      this.state.set(applicant.id, {
        id: applicant.id,
        name: applicant.name,
        documentNumber: applicant.documentNumber,
        enabled: applicant.enabled,
        intervalMs: this.resolveInterval(applicant.intervalMs),
        status: "idle",
        lastMessage: "Waiting to start",
        lastCheckedAt: null,
        nextCheckAt: null,
        checks: 0,
        openAlerts: 0,
        lastAvailabilityStatus: null,
        consecutiveErrors: 0,
        isChecking: false
      });
    }
  }

  start() {
    if (this.running) return;
    this.running = true;
    this.addLog("system", "Monitor started");

    for (const applicant of this.config.applicants) {
      const item = this.state.get(applicant.id);
      if (item?.enabled) this.schedule(applicant.id, 1000);
    }
  }

  stop() {
    this.running = false;
    for (const timer of this.timers.values()) clearTimeout(timer);
    this.timers.clear();

    for (const item of this.state.values()) {
      item.nextCheckAt = null;
    }

    this.addLog("system", "Monitor stopped");
  }

  setApplicantEnabled(id, enabled) {
    const item = this.state.get(id);
    if (!item) throw new Error("Applicant not found");

    item.enabled = Boolean(enabled);
    this.addLog(id, item.enabled ? "Applicant enabled" : "Applicant disabled");

    if (!item.enabled) {
      this.clearTimer(id);
      item.nextCheckAt = null;
      return;
    }

    if (this.running) this.schedule(id, 1000);
  }

  async checkNow(id) {
    const applicant = this.getApplicant(id);
    if (!applicant) throw new Error("Applicant not found");

    await this.runCheck(applicant);
  }

  snapshot() {
    return {
      running: this.running,
      usingSampleConfig: this.config.usingSampleConfig,
      checkerMode: this.config.checker.mode,
      targetUrl: this.config.targetUrl,
      defaultIntervalMs: this.resolveInterval(this.config.defaultIntervalMs),
      applicants: Array.from(this.state.values()),
      logs: this.logs
    };
  }

  schedule(id, delayMs) {
    if (!this.running) return;
    const item = this.state.get(id);
    if (!item?.enabled) return;

    this.clearTimer(id);
    const delay = Math.max(1000, delayMs);
    item.nextCheckAt = new Date(Date.now() + delay).toISOString();
    this.timers.set(
      id,
      setTimeout(() => {
        const applicant = this.getApplicant(id);
        if (applicant) {
          this.runCheck(applicant).catch((error) => {
            this.addLog(id, `Unexpected monitor error: ${error.message}`, "error");
          });
        }
      }, delay)
    );
  }

  async runCheck(applicant) {
    const item = this.state.get(applicant.id);
    if (!item || item.isChecking) return;

    item.isChecking = true;
    item.status = "checking";
    item.lastMessage = "Checking appointment status";
    item.nextCheckAt = null;
    this.addLog(applicant.id, "Check started");

    try {
      const result = await checkIcpSpainAvailability(applicant, this.config);
      item.status = result.status;
      item.lastMessage = result.message || result.status;
      item.lastCheckedAt = new Date().toISOString();
      item.checks += 1;
      item.consecutiveErrors = result.status === "error" ? item.consecutiveErrors + 1 : 0;

      this.addLog(applicant.id, `${result.status.toUpperCase()}: ${item.lastMessage}`, result.status);

      const previousAvailabilityStatus = item.lastAvailabilityStatus;
      if (result.status === "open" || result.status === "closed") {
        item.lastAvailabilityStatus = result.status;
      }

      if (result.status === "open" && previousAvailabilityStatus !== "open") {
        item.openAlerts += 1;
        await sendOpenNotification(applicant, result, this.config);
      }
    } catch (error) {
      item.status = "error";
      item.lastMessage = error.message;
      item.lastCheckedAt = new Date().toISOString();
      item.checks += 1;
      item.consecutiveErrors += 1;
      this.addLog(applicant.id, `ERROR: ${error.message}`, "error");
    } finally {
      item.isChecking = false;
      if (this.running && item.enabled) {
        this.schedule(applicant.id, item.intervalMs);
      }
    }
  }

  resolveInterval(intervalMs) {
    return Math.max(Number(intervalMs || this.config.defaultIntervalMs), this.config.minimumIntervalMs);
  }

  getApplicant(id) {
    return this.config.applicants.find((applicant) => applicant.id === id);
  }

  clearTimer(id) {
    const timer = this.timers.get(id);
    if (timer) clearTimeout(timer);
    this.timers.delete(id);
  }

  addLog(applicantId, message, level = "info") {
    this.logs.unshift({
      id: `${Date.now()}-${Math.random().toString(36).slice(2)}`,
      at: new Date().toISOString(),
      applicantId,
      level,
      message
    });
    this.logs = this.logs.slice(0, MAX_LOGS);
  }
}
