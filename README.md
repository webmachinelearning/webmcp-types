# Typescript Type Definitions for WebMCP

This package defines Typescript types (`.d.ts`) for the [WebMCP specification](https://webmachinelearning.github.io/webmcp).

Use this package to augment the ambient [`"dom"`](https://www.typescriptlang.org/docs/handbook/compiler-options.html#compiler-options) type definitions with the new definitions for WebMCP.

## What are declaration files?

See the [TypeScript handbook](http://www.typescriptlang.org/docs/handbook/declaration-files/introduction.html).


## How can I use them?

### Install

- npm: `npm install --save-dev webmcp-types`
- yarn: `yarn add --dev webmcp-types`
- pnpm: `pnpm add -D webmcp-types`

This package requires TypeScript 5.0 or newer.

### Configure

Since this package is outside DefinitelyTyped, the dependency won't be picked up automatically.
There are several ways to add a additional TypeScript type definition dependencies to your TypeScript project:

#### TypeScript `tsc` and `tsc`-based bundlers

In `tsconfig.json`:

```js
{
  // ...
  "compilerOptions": {
    // ...
    "types": ["webmcp-types"]
  }
}
```

Or you can use `typeRoots`:

```js
{
  // ...
  "compilerOptions": {
    // ...
    "typeRoots": ["./node_modules/webmcp-types", "./node_modules/@types"]
  }
}
```

#### Inline in TypeScript

This may work better if your toolchain doesn't read `tsconfig.json`.

```ts
/// <reference types="webmcp-types" />
```

#### Webpack

If you use Webpack and the options above aren't sufficient (this has not been verified),
you may need the following in `webpack.config.js`:

```js
"types": ["webmcp-types"]
```

### Infer types from schemas

When `inputSchema` and `outputSchema` are written inline, `toolManager.registerTool()` infers the type of
`execute`'s input and checks its return value against the output schema:

```ts
window.toolManager?.registerTool({
  name: "search",
  naturalLanguageProperties: {
    description: "Searches the catalog.",
    inputSchema: {
      type: "object",
      properties: { query: { type: "string" }, limit: { type: "integer" } },
      required: ["query"],
    },
    outputSchema: {
      type: "object",
      properties: { results: { type: "array", items: { type: "string" } } },
      required: ["results"],
    },
  },
  // input: { query: string; limit?: number }
  // return type: { results: string[] } (or a Promise of it)
  execute: async (input) => ({ results: [input.query] }),
});
```

Tools without `naturalLanguageProperties`, or whose schemas are typed as a plain `object`, fall back to a
`Record<string, unknown>` input and an `unknown` return type.

The deprecated `document.modelContext.registerTool()` infers the same types from its top-level
`inputSchema` and `outputSchema`.

> [!NOTE]
> If `execute` declares no parameters (e.g. `() => ({ status: "ok" })`), TypeScript checks it before
> inferring the output schema, so returned `enum`/`const` values are widened (e.g. to `string`) and
> rejected. Declaring the input parameter (e.g. `(input) => ...`) avoids this.

### Discover and execute tools

`ToolSource` tracks the tools of a window, and `Tool.execute()` runs one:

```ts
const toolSource = new ToolSource(iframe.contentWindow!, { fromOrigins: ["https://example.com"] });
toolSource.onchange = async () => {
  const search = toolSource.tools.find((tool) => tool.name === "search");
  try {
    console.log(await search?.execute({ query: "tea" }));
  } catch (error) {
    // The tool itself rejected; error.cause is a copy of what it rejected with.
    if (error instanceof ToolExecutionError) console.error(error.cause);
  }
};
```

A cross-origin document's tools are only listed if it registered them with `exposedToOrigins` naming
this document's origin.

`Tool`, `ToolManager`, `ToolSource` and `ToolExecutionError` are declared as globals. Check
`"ToolSource" in globalThis` before using them in a browser that may not support them.

### Run the type tests

- `npm install`
- `npm test`

The tests in `index.test-d.ts` are statically checked with [Vitest typecheck mode](https://vitest.dev/guide/testing-types) against `tsconfig.json`; they are never executed.

### Publish a new npm package version

[Release Please](https://github.com/googleapis/release-please) keeps a release pull request open with the next version and changelog, based on [Conventional Commits](https://www.conventionalcommits.org/en/v1.0.0/) on `main`. Merging it creates the GitHub release and publishes to npm through [trusted publishing](https://docs.npmjs.com/trusted-publishers/); no npm token or local publish step is needed.
