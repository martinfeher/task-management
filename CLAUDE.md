@AGENTS.md

# Claude Code specifics

AGENTS.md above is the shared project guide; this file only adds what is specific to Claude Code.

## Working style
- Before editing one of the very large components (see AGENTS.md §7), `grep -n` for the symbol and read only that region with offset/limit.
- For a change that spans schema → actions → sync → UI, follow the checklist in AGENTS.md §6 and track each step in the task list.
- Use the Explore agent for broad "where is X handled" questions across `app/components/` and `lib/`; don't use it for a single known file.
- Use the built-in browser to check UI changes against `npm run dev` (http://localhost:3000) rather than asking the user to look.

## Safety
- Don't run `prisma migrate reset`, `db push --force-reset`, or anything that drops data; the dev database holds the user's real tasks. Ask first.
- Don't delete or rewrite files in `uploads/` or `backups/`.
- Don't commit unless asked; the working tree often contains the user's in-progress work — never revert or discard changes you didn't make.

## Memory
- If a convention here turns out to be wrong or incomplete, propose an edit to AGENTS.md (shared by all tools) rather than storing it only in personal memory.
