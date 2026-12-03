---
name: repowise
description: Use the local Sattle code index to find a declaration, affected code, decision history or a focused test. Check each lead at the issue or review commit.
---

# Find the next file to read

`repowise-sattle` indexes the repository on `main`, not the worker branch. It is a code index, not the Sattle master graph. Use it to choose where to look, not to prove a criterion. The following calls use the local Freehand server without a model, API key or paid service. Run them from the trusted worktree.

**Find the declaration.** A prototype also defines `GraphSource`. For a canvas change, choose the TypeScript interface, not the first name match. Check the declaration at your commit:

```sh
freehand mcp call repowise-sattle search_codebase '{"query":"GraphSource","limit":6}'
git grep -n 'export interface GraphSource' HEAD -- canvas/src/source/types.ts
```

**Trace the impact.** Use the path and symbol together:

```sh
freehand mcp call repowise-sattle get_context '{"targets":["canvas/src/source/types.ts::GraphSource"],"include":["references"]}'
git grep -n 'implements GraphSource' HEAD -- canvas/src/source/static.ts
```

For a change to an interface member, follow that member into its implementations and callers. Before assigning work by implementation, check for shared files; give the interface one owner. In review, follow a reference across the changed boundary and check the diff at the PR head.

**Find the reason for a change.** Ask for history, then open the cited commit with `git show` and read the linked issue. A history entry is not a decision. If there is no decision in the result, check the issue decisions and the applicable decisions on #122.

```sh
freehand mcp call repowise-sattle get_why '{"query":"canvas/src/source/types.ts","include":["history"]}'
```

**Choose a small check.** For a `StaticSource` patch-order change, look for the test by path:

```sh
freehand mcp call repowise-sattle search_codebase '{"query":"static-source.test.ts","mode":"path","kind":"test","limit":3}'
```

Read `canvas/tests/static-source.test.ts`: the patch-order case checks that each patch applies. Check `canvas/vite.config.ts` for the `pure` project, then select just that case with the installed runner:

```sh
(cd canvas && ./node_modules/.bin/vitest run --project pure tests/static-source.test.ts -t 'patches apply in order')
```

**If the index cannot help:** For an old or missing index, use `git grep`, `git log -- <path>` and the issue-branch diff. Do not build an index in each worktree. For a weak match, narrow the query to a name or path and check the import in source. For missing coverage, read the nearby tests; if none asserts the required behavior, add a focused case within scope or report the criterion open. Do not substitute a full suite.

Keep index data, server configuration and raw responses local. Cite a repository path and commit, an issue decision, or a scoped test result at the tested commit. Do not publish local paths or contributor details from the index.
