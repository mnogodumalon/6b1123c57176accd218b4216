/**
 * device — the visitor's DEVICE CODE as the plan decides it (`Plan.device_code_length`).
 *
 * One code per device for every public page of this dashboard (`useVisitorKey()` in
 * `@/lib/journey`): the plan's `derived:device:` fields all carry it. Its length is the plan's
 * structured setting, never the prose of a rule; 6 when the plan names none. A device that
 * already remembers a code keeps it — a changed length applies to new devices only.
 * Generated — do not edit; regenerated on every build and update from the stored plan.
 */
export const DEVICE_CODE_LENGTH = 6;
