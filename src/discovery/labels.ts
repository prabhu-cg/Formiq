import type { Topic } from "@/schemas";

const SPECIAL: Partial<Record<Topic, string>> = { tech_stack: "Tech stack", brand_voice: "Brand voice", team_size: "Team size", success_criteria: "Success criteria", expertise_level: "Audience level", data_source: "Data source", edge_cases: "Edge cases" };

export const topicLabel = (t: Topic): string => SPECIAL[t] ?? t.charAt(0).toUpperCase() + t.slice(1).replace(/_/g, " ");
