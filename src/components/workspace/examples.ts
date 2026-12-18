import type { Category } from "@/schemas";

export interface Example {
  id: string;
  category: Exclude<Category, "general">;
  title: string;
  text: string;
}

/** Starting-point ideas. They fill the idea box; they are not prompts. */
export const EXAMPLES: Example[] = [
  { id: "w1", category: "writing", title: "Product announcement email", text: "I need an email to our customers announcing that we're moving to a new pricing plan next month. It should feel honest and not defensive." },
  { id: "w2", category: "writing", title: "Cover letter", text: "Help me write a cover letter for a product manager job. I've been a project coordinator for four years and I'm changing careers." },
  { id: "b1", category: "business", title: "Coffee shop plan", text: "I want to open a small coffee shop in my neighbourhood and need a simple business plan I can show a bank." },
  { id: "b2", category: "business", title: "Pitch for investors", text: "Create a 10 slide pitch outline for my B2B scheduling app. We have 40 paying clinics and want to raise a seed round." },
  { id: "d1", category: "design", title: "Landing page for an app", text: "Design a landing page for a habit tracking app aimed at busy parents. Clean and calm, not childish." },
  { id: "d2", category: "design", title: "Logo brief", text: "I need a logo for my bakery called Rye & Co. We make sourdough and want it to feel handmade but modern." },
  { id: "v1", category: "development", title: "Expense tracker", text: "Build a small expense tracker web app in React and TypeScript. It should work offline and let me export to CSV." },
  { id: "v2", category: "development", title: "Fix a slow query", text: "My Postgres query that lists orders with customer names is getting slow as the table grows. Help me find out why and fix it." },
  { id: "r1", category: "research", title: "Compare note-taking apps", text: "Compare the main note-taking apps for a small team and tell me which one to choose. We care about search and sharing." },
  { id: "r2", category: "research", title: "Explain a topic", text: "Explain how vaccines are tested for safety, for someone with no science background." },
  { id: "m1", category: "marketing", title: "Launch campaign", text: "Plan a launch campaign for our new running shoe. Instagram and email are our main channels and the budget is small." },
  { id: "m2", category: "marketing", title: "LinkedIn post", text: "Write a LinkedIn post about our new app for founders. Under 150 words, friendly, no jargon." },
  { id: "e1", category: "education", title: "Lesson plan", text: "Create a 45 minute lesson plan about fractions for 9 year olds who find maths stressful." },
  { id: "e2", category: "education", title: "Study guide", text: "Make a study guide for my first-year biology exam covering cell structure and metabolism." },
  { id: "a1", category: "data", title: "Sales data analysis", text: "I have a spreadsheet of monthly sales by region for two years. Help me find what's driving the drop in the north region." },
  { id: "a2", category: "data", title: "Clean a survey export", text: "Write a Python script that cleans a messy survey CSV: duplicate rows, blank answers and inconsistent country names." },
  { id: "p1", category: "productivity", title: "Weekly planning routine", text: "Design a weekly planning routine for me. I work from home, have two young kids and keep missing my own priorities." },
  { id: "p2", category: "productivity", title: "Meeting agenda", text: "Create a recurring agenda for our 30 minute weekly team meeting. People say it runs over and nothing gets decided." },
  { id: "c1", category: "creative", title: "Short story", text: "Write a short story about a lighthouse keeper who discovers the light is guiding something other than ships." },
  { id: "c2", category: "creative", title: "Song lyrics", text: "Write lyrics for a gentle song about moving away from your hometown. Folk style." },
];

export const CATEGORY_ORDER: Exclude<Category, "general">[] = ["writing", "business", "design", "development", "research", "marketing", "education", "data", "productivity", "creative"];

/** One representative example per category, in a stable mixed order, for the default view. */
export const DEFAULT_EXAMPLES: Example[] = ["w1", "v1", "m2", "b1", "e1"].map((id) => EXAMPLES.find((e) => e.id === id)!);
