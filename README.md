# Build Reach

Review a proposed change against a small modular application's dependency graph, before planning a rebuild. A dependency declaration identifies prerequisites, not consumers. Build Reach follows the reverse edges to identify all affected modules, then groups mutually dependent modules and places those groups into dependency-first waves.

This offline AI-assisted prototype contains only synthetic example data. It does not inspect repositories, execute build commands, resolve cycles, estimate cost, or guarantee a successful real build.

## Run on Windows

1. Download the repository ZIP and extract it.
2. Double-click `index.html` to open it in Chrome, Edge, Firefox, or another modern browser. No account, server, package install, or internet connection is required.
3. In the built-in document-publisher example, set **Changed modules** to `tokens`, then select **Analyze rebuild**.
4. The sample finds 10 of 13 modules affected across 7 waves. The `plugins` / `registry` cycle is flagged as one planning group in wave 2; `theme`, `styles` and `docs` are untouched.
5. Select `bundle` to inspect a shortest change-to-consumer path. Try `tokens, theme` to include the separate theme branch. Change a dependency to a nonexistent name to see the error and disabled export.
6. **Export JSON** downloads the current analyzed graph, affected paths, waves, cycle flags and untouched modules. **Restore sample** restores the example.

## Graph syntax

```
# module: prerequisite, prerequisite
tokens:
lexer: tokens
parser: lexer
```

Names are case-sensitive: a letter followed by letters, digits, underscore or hyphen (40 characters maximum). Declare each module once, up to 100 modules. Every prerequisite must exist; duplicate dependency names and broken declarations are rejected. Graph text is limited to 12,000 characters. Changed module names are comma-separated and must be declared.

## Algorithm

- Reverse adjacency and multi-source breadth-first search compute invalidation closure and a shortest witness for each affected module. When several equal paths exist, lexical order gives a deterministic witness, not every possible cause.
- Tarjan strongly connected components identify maximal cyclic groups, including self-loops.
- Collapse components into a DAG, retaining edges between groups. Restrict scheduling to the affected groups; assume that unaffected prerequisites have already been built.
- Repeatedly emit all remaining groups with no unsatisfied prerequisites. Each wave is dependency-order only; modules within a cycle cannot be individually ordered by this method. A cycle requires separate investigation before real build execution.

Time complexity is O(V+E) for reachability and Tarjan apart from deterministic sorting. The simple bounded wave implementation may require O(V²+VE) in the worst case; the 100-module limit keeps it small. Witness paths can occupy O(V²) memory.

## Develop and test

Requires Node.js 18+ on Windows (or Linux/macOS); no npm dependencies.

From PowerShell in the extracted folder:

```powershell
node build.js
node --test test.js
```

The first command builds the standalone `index.html` from `template.html`, `style.css`, `core.js`, and `app.js`. The second runs seven test cases, including 350 deterministic random graphs checked against an independent Floyd-Warshall all-pairs shortest path oracle, cycle membership and dependency-first waves. The source files are readable and separate for inspection.

## Limitations

Input declarations are assumed accurate; conditional dependencies, parallel capacity limits, incremental artifact caching, source-file mapping, and build-specific cycle resolution are outside scope. Export is a planning artifact, not executable configuration. This is an AI-assisted prototype; review, learn from and modify the code before claiming personal authorship.
