import { loadRuntimeConfig } from "./config.js";
import { checkIcpSpainAvailability } from "./checkers/icpSpainChecker.js";

const config = await loadRuntimeConfig();
const applicant = config.applicants[0];

if (!applicant) {
  console.error("No applicants configured.");
  process.exit(1);
}

const result = await checkIcpSpainAvailability(applicant, config);
console.log(JSON.stringify(result, null, 2));
