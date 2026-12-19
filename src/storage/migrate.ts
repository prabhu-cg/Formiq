import { SCHEMA_VERSION } from "@/schemas";

type Rec = Record<string, unknown>;
const isRec = (x: unknown): x is Rec => typeof x === "object" && x !== null && !Array.isArray(x);

/**
 * V1.0 -> V1.1 project migration. Purely additive: it fills in fields the new schema expects and never removes or
 * rewrites anything the user wrote. It is idempotent and runs on every read and on backup import, so old data
 * always opens and a V1.0 backup restores cleanly.
 */
export function migrateProject(raw: unknown): unknown {
  if (!isRec(raw)) return raw;
  const v = typeof raw.schemaVersion === "number" ? raw.schemaVersion : 1;
  if (v >= SCHEMA_VERSION) return raw;
  const p: Rec = { ...raw, schemaVersion: SCHEMA_VERSION };
  const bp: Rec | undefined = isRec(p.blueprint) ? { ...p.blueprint, revision: typeof p.blueprint.revision === "number" ? p.blueprint.revision : 1 } : undefined;
  if (bp) p.blueprint = bp;
  const revision = (bp?.revision as number | undefined) ?? 1;
  if (Array.isArray(p.prompts)) {
    p.prompts = p.prompts.map((x) => {
      if (!isRec(x)) return x;
      const kind = x.kind ?? (x.aiRefined ? "refined" : x.edited ? "edited" : "generated");
      return {
        ...x,
        kind,
        // The text as first composed is only known when the user never edited it.
        originalText: x.originalText ?? (x.edited || x.aiRefined ? undefined : x.text),
        settings: x.settings ?? { profile: x.target, style: x.detail },
        blueprintRevision: x.blueprintRevision ?? revision,
      };
    });
  }
  if (!Array.isArray(p.blueprintHistory)) {
    p.blueprintHistory =
      bp && bp.approved === true
        ? [{ id: "snap_migrated", revision, at: (bp.approvedAt as string) ?? (p.updatedAt as string) ?? new Date().toISOString(), label: "Approved in V1.0", blueprint: bp }]
        : [];
  }
  return p;
}
