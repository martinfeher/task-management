import { createFileRoute } from "@tanstack/react-router";
import { TaskWorkspace } from "@/components/task-workspace";

// The home route ships no og:image, so serve-time hosting can inject the
// project's social preview (explicit og:image or latest screenshot).
export const Route = createFileRoute("/")({
  head: () => ({ meta: [
    { title: "Research · Tasks & Completed Work" },
    { name: "description", content: "Keep your research moving with a focused task list and an organized view of completed work." },
    { property: "og:title", content: "Research · Tasks & Completed Work" },
    { property: "og:description", content: "Active tasks and completed research, thoughtfully organized in one workspace." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary_large_image" },
  ] }),
  component: Index,
});

// IMPORTANT: Replace this placeholder. See ./README.md for routing conventions.
function Index() {
  return <TaskWorkspace />;
}
