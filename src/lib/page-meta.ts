export function demoPageMeta(title: string, description: string) {
  return { meta: [
    { title: `${title} — StormBuddy Demo` },
    { name: "description", content: description },
    { property: "og:title", content: `${title} — StormBuddy Demo` },
    { property: "og:description", content: description },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
  ] };
}