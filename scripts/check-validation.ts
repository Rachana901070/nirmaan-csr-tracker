
// Checks every Task 5 rule without a browser or database. Run: npx tsx scripts/check-validation.ts
// Covers the validation side of TC2 (no note) and TC3 (Delayed without a date) from Step 9.
import {
  milestoneCreateSchema,
  milestoneDateWarning,
  milestoneUpdateSchema,
  progressUpdateSchema,
  projectCreateSchema,
  projectDonorSchema,
  fieldErrorsOf,
} from "../lib/validation";
import type { z } from "zod";

let failed = 0;
function check(name: string, schema: z.ZodType, input: unknown, expectOk: boolean, expectField?: string) {
  const result = schema.safeParse(input);
  let pass = result.success === expectOk;
  let detail = "";
  if (!result.success) {
    const { fieldErrors, formErrors } = fieldErrorsOf(result.error);
    detail = JSON.stringify({ ...fieldErrors, ...(formErrors.length ? { _form: formErrors } : {}) });
    if (expectField && !fieldErrors[expectField]) pass = false;
  }
  if (!pass) failed++;
  console.log(`${pass ? "PASS" : "FAIL"}  ${name}${detail ? `  ${detail}` : ""}`);
}

const uuid = "3f1c2b9e-8a4d-4c7e-9f00-1a2b3c4d5e6f";
const valid = { requestId: uuid, status: "ON_TRACK", note: "Camps held in 7 of 12 villages." };

console.log("Progress update");
check("valid update", progressUpdateSchema, valid, true);
check("TC2 missing note", progressUpdateSchema, { ...valid, note: "" }, false, "note");
check("TC2 note of only spaces", progressUpdateSchema, { ...valid, note: "   " }, false, "note");
check("unknown status", progressUpdateSchema, { ...valid, status: "DONE" }, false, "status");
check("TC3 Delayed without expected date", progressUpdateSchema, { ...valid, status: "DELAYED" }, false, "expectedCompletionDate");
check("TC3 Delayed with blank date field", progressUpdateSchema, { ...valid, status: "DELAYED", expectedCompletionDate: "" }, false, "expectedCompletionDate");
check("Delayed with expected date", progressUpdateSchema, { ...valid, status: "DELAYED", expectedCompletionDate: "2027-01-15" }, true);
check("bad date", progressUpdateSchema, { ...valid, status: "DELAYED", expectedCompletionDate: "15/01/2027" }, false, "expectedCompletionDate");
check("missing request ID", progressUpdateSchema, { ...valid, requestId: undefined }, false, "requestId");
check("correction without reason", progressUpdateSchema, { ...valid, correctsId: "abc123" }, false, "correctionReason");
check("correction with reason", progressUpdateSchema, { ...valid, correctsId: "abc123", correctionReason: "Count was wrong." }, true);
const stripped = progressUpdateSchema.parse({ ...valid, recordedAt: "2020-01-01", recordedById: "someone-else" });
const ok = !("recordedAt" in stripped) && !("recordedById" in stripped);
if (!ok) failed++;
console.log(`${ok ? "PASS" : "FAIL"}  browser-sent recordedAt and recordedById are dropped`);

console.log("\nMilestone");
check("valid milestone", milestoneCreateSchema, { title: "Health camps", plannedDueDate: "2027-01-17" }, true);
check("missing title", milestoneCreateSchema, { title: " ", plannedDueDate: "2027-01-17" }, false, "title");
check("missing due date", milestoneCreateSchema, { title: "Health camps" }, false, "plannedDueDate");
check("patch with nothing", milestoneUpdateSchema, {}, false);
check("patch due date only", milestoneUpdateSchema, { plannedDueDate: "2027-02-01" }, true);
const project = { startDate: new Date("2026-10-01T00:00:00Z"), endDate: new Date("2027-03-31T00:00:00Z") };
const w1 = milestoneDateWarning("2027-06-01", project) !== null;
const w2 = milestoneDateWarning("2027-01-01", project) === null;
if (!w1 || !w2) failed++;
console.log(`${w1 && w2 ? "PASS" : "FAIL"}  due date outside project dates warns, inside does not`);

console.log("\nProject");
const p = { name: "Digital Skills Lab", programme: "Skilling", location: "Pune", startDate: "2026-10-01", endDate: "2027-03-31", operationsManagerId: "u1" };
check("valid project", projectCreateSchema, p, true);
check("no Operations Manager", projectCreateSchema, { ...p, operationsManagerId: "" }, false, "operationsManagerId");
check("end before start", projectCreateSchema, { ...p, endDate: "2026-09-01" }, false, "endDate");

console.log("\nProject-donor link");
check("valid link", projectDonorSchema, { donorId: "d1", reportingFrequency: "MONTHLY" }, true);
check("default frequency", projectDonorSchema, { donorId: "d1", nextUpdateDue: "" }, true);
check("bad frequency", projectDonorSchema, { donorId: "d1", reportingFrequency: "WEEKLY" }, false, "reportingFrequency");

console.log(failed === 0 ? "\nAll checks passed." : `\n${failed} check(s) FAILED.`);
process.exit(failed === 0 ? 0 : 1);
