// Valent's five themes. Every metric on the dashboard sits under exactly one.
// Draft mapping: edit here as the framework is refined.

export const THEMES = [
  {
    id: "presence",
    name: "Presence",
    question: "Are we found?",
    summary: "How visible the site is in search: impressions, average position and the queries it appears for.",
  },
  {
    id: "preference",
    name: "Preference",
    question: "Are we chosen?",
    summary: "How often searchers pick the site when they see it: clicks, click-through rate and branded demand.",
  },
  {
    id: "relevance",
    name: "Relevance",
    question: "Do we matter?",
    summary: "Which topics and pages earn attention: the queries and pages that bring clicks and organic traffic.",
  },
  {
    id: "authority",
    name: "Authority",
    question: "Are we trusted?",
    summary: "Whether other sites vouch for this one: Domain Rating, referring domains and backlinks.",
  },
  {
    id: "accuracy",
    name: "Accuracy",
    question: "Are we understood?",
    summary: "Whether search engines and AI describe the brand correctly.",
  },
];

// Outside the five themes for now: PageSpeed and Core Web Vitals.
export const SITE_HEALTH = {
  id: "site-health",
  name: "Site health",
  question: "Does the site work well?",
  summary: "PageSpeed Insights for the homepage and top Search Console pages. Not yet assigned to a theme.",
};
