import { expectTypeOf, test } from 'vitest';
import type { WebMCP as ImportedWebMCP } from './index.js';

test('exposes WebMCP as both an ambient and exported namespace', () => {
    expectTypeOf<Document['modelContext']>().toEqualTypeOf<WebMCP.ModelContext | undefined>();
    expectTypeOf<ImportedWebMCP.ModelContext>().toEqualTypeOf<WebMCP.ModelContext>();
});

test('infers an inline object schema', () => {
    void document.modelContext?.registerTool({
        name: 'search',
        description: 'Searches the page.',
        inputSchema: {
            type: 'object',
            properties: {
                query: { type: 'string' },
                limit: { type: 'integer' },
                tags: { type: 'array', items: { type: 'string' } },
                filters: {
                    type: 'object',
                    properties: { exact: { type: 'boolean' } },
                    required: ['exact'],
                },
                mode: { enum: ['fast', 'full'] },
                version: { const: 1 },
                nothing: { type: 'null' },
            },
            required: ['query', 'tags'],
        },
        execute: (input, options) => {
            expectTypeOf(input).toEqualTypeOf<{
                query: string;
                limit?: number;
                tags: string[];
                filters?: { exact: boolean };
                mode?: 'fast' | 'full';
                version?: 1;
                nothing?: null;
            }>();
            expectTypeOf(options.signal).toEqualTypeOf<AbortSignal>();
        },
    });
});

test('infers a top-level array schema', () => {
    void document.modelContext?.registerTool({
        name: 'sum',
        description: 'Sums an array.',
        inputSchema: { type: 'array', items: { type: 'number' } },
        execute: (input) => expectTypeOf(input).toEqualTypeOf<number[]>(),
    });
});

interface InterfaceProperties {
    query: { type: 'string' };
}

interface RuntimeSchema {
    properties: InterfaceProperties;
    required: readonly ['query'] | readonly [];
}

declare const runtimeSchema: RuntimeSchema;

test('leaves fields optional when runtime required tuples differ', () => {
    void document.modelContext?.registerTool({
        name: 'runtime-required',
        description: 'Does not merge alternative required tuples.',
        inputSchema: runtimeSchema,
        execute: (input) => expectTypeOf(input).toEqualTypeOf<{ query?: string }>(),
    });
});

declare const runtimeRequiredKey: 'query' | 'limit';

test('leaves fields optional when a required key is selected at runtime', () => {
    void document.modelContext?.registerTool({
        name: 'runtime-required-key',
        description: 'Does not require every possible runtime key.',
        inputSchema: {
            type: 'object',
            properties: {
                query: { type: 'string' },
                limit: { type: 'integer' },
            },
            required: [runtimeRequiredKey],
        },
        execute: (input) => expectTypeOf(input).toEqualTypeOf<{ query?: string; limit?: number }>(),
    });
});

declare const widenedSchema: object;
declare const prebuiltTool: WebMCP.ModelContextTool;

test('keeps the fallback for widened schemas and prebuilt tools', () => {
    const tool = {
        name: 'prebuilt',
        description: 'Keeps the existing ModelContextTool contract.',
        inputSchema: widenedSchema,
        outputSchema: widenedSchema,
        execute: (input) => {
            expectTypeOf(input).toEqualTypeOf<Record<string, unknown>>();
            return 'anything';
        },
    } satisfies WebMCP.ModelContextTool;

    void document.modelContext?.registerTool(tool);
    void document.modelContext?.registerTool(prebuiltTool);
    void document.modelContext?.registerTool({
        name: 'widened',
        description: 'Does not infer from widened schemas.',
        inputSchema: widenedSchema,
        outputSchema: widenedSchema,
        execute: (input) => {
            expectTypeOf(input).toEqualTypeOf<Record<string, unknown>>();
            return 'anything';
        },
    });
});

type SearchSchema = {
    type: 'object';
    properties: { query: { type: 'string' } };
    required: ['query'];
};

type SearchResultsSchema = {
    type: 'array';
    items: { type: 'string' };
};

test('exposes a named inferred tool type', () => {
    expectTypeOf<WebMCP.ModelContextToolFromSchema<SearchSchema>['execute']>()
        .parameter(0)
        .toEqualTypeOf<{ query: string }>();
    expectTypeOf<WebMCP.ModelContextToolFromSchema<SearchSchema, SearchResultsSchema>['execute']>()
        .returns
        .toEqualTypeOf<WebMCP.MaybePromise<string[]>>();
});

test('uses an object fallback for a null schema', () => {
    void document.modelContext?.registerTool({
        name: 'null-schema',
        description: 'Falls back to an object input.',
        inputSchema: { type: 'null' },
        execute: (input) => expectTypeOf(input).toEqualTypeOf<Record<string, unknown>>(),
    });
});

test('accepts a tool without an input schema', () => {
    void document.modelContext?.registerTool({
        name: 'schema-less',
        description: 'Does not define input parameters.',
        execute: (input) => expectTypeOf(input).toEqualTypeOf<Record<string, unknown>>(),
    });
});

test('rejects a callback that disagrees with its schema', () => {
    void document.modelContext?.registerTool({
        name: 'mismatch',
        description: 'Must match its schema.',
        inputSchema: {
            type: 'object',
            properties: { query: { type: 'string' } },
            required: ['query'],
        },
        // @ts-expect-error query is a string in inputSchema.
        execute: (input: { query: number }) => input.query,
    });
});

test('supports tool annotations', () => {
    void document.modelContext?.registerTool({
        name: 'annotated-tool',
        description: 'Defines all tool annotations.',
        annotations: {
            readOnlyHint: true,
            untrustedContentHint: false,
            consequentialHint: false,
            debugging: false,
        },
        execute: () => {},
    });

    expectTypeOf<WebMCP.ToolAnnotations>().toEqualTypeOf<{
        effectHint?: 'unknown' | 'none' | 'modifies' | 'consequential';
        outputTrustHint?: 'unknown' | 'trusted' | 'untrusted';
        audienceHint?: 'unknown' | 'user' | 'developer';
    }>();
    expectTypeOf<WebMCP.ModelContextToolAnnotations>().toEqualTypeOf<{
        readOnlyHint?: boolean;
        untrustedContentHint?: boolean;
        consequentialHint?: boolean;
        debugging?: boolean;
    }>();
    expectTypeOf<WebMCP.ModelContextTool['annotations']>().toEqualTypeOf<WebMCP.ModelContextToolAnnotations | undefined>();
    expectTypeOf<WebMCP.Tool['annotations']>().toEqualTypeOf<(WebMCP.ToolAnnotations & WebMCP.ModelContextToolAnnotations) | null>();
});

test('infers execute output from an output schema', () => {
    void document.modelContext?.registerTool({
        name: 'output-only',
        description: 'Infers the return type from the output schema.',
        outputSchema: {
            type: 'object',
            properties: {
                total: { type: 'number' },
                currency: { enum: ['EUR', 'USD'] },
            },
            required: ['total'],
        },
        execute: (input) => {
            expectTypeOf(input).toEqualTypeOf<Record<string, unknown>>();
            return { total: 42, currency: 'EUR' };
        },
    });

    void document.modelContext?.registerTool({
        name: 'input-and-output',
        description: 'Infers both input and output.',
        inputSchema: {
            type: 'object',
            properties: { query: { type: 'string' } },
            required: ['query'],
        },
        outputSchema: {
            type: 'object',
            properties: { results: { type: 'array', items: { type: 'string' } } },
        },
        execute: (input) => {
            expectTypeOf(input).toEqualTypeOf<{ query: string }>();
            return { results: [input.query] };
        },
    });

    void document.modelContext?.registerTool({
        name: 'async-output',
        description: 'Accepts an async execute callback.',
        outputSchema: { type: 'array', items: { type: 'string' } },
        execute: async () => ['a', 'b'],
    });

    expectTypeOf<WebMCP.ModelContextTool['outputSchema']>().toEqualTypeOf<object | undefined>();
    expectTypeOf<WebMCP.Tool['outputSchema']>().toEqualTypeOf<object | null>();
});

test('rejects an invalid output schema or a return value that disagrees with it', () => {
    void document.modelContext?.registerTool({
        name: 'invalid-output-schema',
        description: 'Output schema must be an object.',
        // @ts-expect-error outputSchema must be an object.
        outputSchema: '',
        execute: () => {},
    });

    void document.modelContext?.registerTool({
        name: 'output-mismatch',
        description: 'Must return a value matching its output schema.',
        outputSchema: {
            type: 'object',
            properties: { total: { type: 'number' } },
            required: ['total'],
        },
        // @ts-expect-error total is a number in outputSchema.
        execute: () => ({ total: 'many' }),
    });

    void document.modelContext?.registerTool({
        name: 'output-missing',
        description: 'Must return the required output properties.',
        inputSchema: {
            type: 'object',
            properties: { query: { type: 'string' } },
        },
        outputSchema: {
            type: 'object',
            properties: { total: { type: 'number' } },
            required: ['total'],
        },
        // @ts-expect-error total is required in outputSchema.
        execute: async () => ({}),
    });
});

test('supports waitForToolsUntil', () => {
    if (document.modelContext) {
        const toolRegistered = document.modelContext.registerTool({
            name: 'async-tool',
            description: 'Registered asynchronously.',
            execute: async () => 'ok',
        });

        expectTypeOf(document.modelContext.waitForToolsUntil(toolRegistered)).toEqualTypeOf<void>();
        document.modelContext.waitForToolsUntil(Promise.resolve(42));

        // @ts-expect-error promise is required.
        document.modelContext.waitForToolsUntil();
        // @ts-expect-error promise must be a Promise.
        document.modelContext.waitForToolsUntil('invalid');
    }
});

declare const tool: WebMCP.Tool;

test('exposes discovered tools as read-only Tool objects', async () => {
    if (document.modelContext) {
        const tools = await document.modelContext.getTools();
        expectTypeOf(tools).toEqualTypeOf<WebMCP.Tool[]>();
    }

    expectTypeOf(tool.name).toEqualTypeOf<string>();
    expectTypeOf(tool.title).toEqualTypeOf<string>();
    expectTypeOf(tool.description).toEqualTypeOf<string>();
    expectTypeOf(tool.inputSchema).toEqualTypeOf<object | null>();
    expectTypeOf(tool.outputSchema).toEqualTypeOf<object | null>();
    expectTypeOf(tool.source).toEqualTypeOf<WindowProxy | null>();
    expectTypeOf(tool.origin).toEqualTypeOf<string>();
    expectTypeOf(tool.annotations?.effectHint).toEqualTypeOf<WebMCP.ToolEffect | undefined>();
    // Kept for tools registered with document.modelContext.
    expectTypeOf(tool.annotations?.readOnlyHint).toEqualTypeOf<boolean | undefined>();

    // @ts-expect-error Tool attributes are read-only.
    tool.name = 'renamed';
    // Kept for compatibility with Chrome versions before 160.
    expectTypeOf(tool.window).toEqualTypeOf<Window | undefined>();

    expectTypeOf<WebMCP.RegisteredTool>().toEqualTypeOf<WebMCP.Tool>();
});

test('supports executeTool', async () => {
    const controller = new AbortController();

    if (document.modelContext) {
        const result = await document.modelContext.executeTool(tool);
        expectTypeOf(result).toEqualTypeOf<string>();

        await document.modelContext.executeTool(tool, { query: 'test' });
        await document.modelContext.executeTool(tool, [1, 2, 3]);
        await document.modelContext.executeTool(tool, {}, { signal: controller.signal });

        // @ts-expect-error inputObject must be an object.
        await document.modelContext.executeTool(tool, 'invalid');
        // @ts-expect-error inputObject must be an object.
        await document.modelContext.executeTool(tool, 123);
    }

    expectTypeOf<WebMCP.ModelContextExecuteToolOptions>().toEqualTypeOf<{
        signal?: AbortSignal;
    }>();
});

test('supports the toolchange, toolactivated, and toolcancel events', () => {
    document.modelContext?.addEventListener('toolchange', (event) => {
        expectTypeOf(event).toEqualTypeOf<Event>();
    });

    document.modelContext?.addEventListener('toolactivated', (event) => {
        expectTypeOf(event).toEqualTypeOf<ToolActivatedEvent>();
        expectTypeOf(event.toolName).toEqualTypeOf<string>();
    });

    document.modelContext?.addEventListener('toolcancel', (event) => {
        expectTypeOf(event).toEqualTypeOf<ToolCancelEvent>();
        expectTypeOf(event.toolName).toEqualTypeOf<string>();
    });

    if (document.modelContext) {
        document.modelContext.ontoolchange = (event) => {
            expectTypeOf(event).toEqualTypeOf<Event>();
        };
        document.modelContext.ontoolactivated = (event) => {
            expectTypeOf(event).toEqualTypeOf<ToolActivatedEvent>();
        };
        document.modelContext.ontoolcancel = (event) => {
            expectTypeOf(event).toEqualTypeOf<ToolCancelEvent>();
        };
        document.modelContext.ontoolchange = null;
        document.modelContext.ontoolactivated = null;
        document.modelContext.ontoolcancel = null;
    }

    expectTypeOf(new ToolActivatedEvent('toolactivated')).toEqualTypeOf<ToolActivatedEvent>();
    expectTypeOf(new ToolActivatedEvent('toolactivated', { toolName: 'search', bubbles: true }))
        .toEqualTypeOf<ToolActivatedEvent>();
    expectTypeOf(new ToolCancelEvent('toolcancel', { toolName: 'search' })).toEqualTypeOf<ToolCancelEvent>();

    expectTypeOf<ToolActivatedEvent>().toExtend<Event>();
    expectTypeOf<ToolCancelEvent>().toExtend<Event>();
    expectTypeOf<WebMCP.ToolActivatedEvent>().toEqualTypeOf<ToolActivatedEvent>();
    expectTypeOf<WebMCP.ToolCancelEvent>().toEqualTypeOf<ToolCancelEvent>();
    expectTypeOf<WebMCP.ToolActivatedEventInit>().toEqualTypeOf<ToolActivatedEventInit>();
    expectTypeOf<WebMCP.ToolCancelEventInit>().toEqualTypeOf<ToolCancelEventInit>();
    expectTypeOf<ToolActivatedEventInit['toolName']>().toEqualTypeOf<string | undefined>();
    expectTypeOf<ToolCancelEventInit['toolName']>().toEqualTypeOf<string | undefined>();
});

test('exposes the tool manager on Window', () => {
    expectTypeOf<Window['toolManager']>().toEqualTypeOf<WebMCP.ToolManager | undefined>();
    expectTypeOf(window.toolManager).toEqualTypeOf<WebMCP.ToolManager | undefined>();
    expectTypeOf<ImportedWebMCP.ToolManager>().toEqualTypeOf<WebMCP.ToolManager>();
});

test('infers toolManager input and output from natural language properties', () => {
    const registered = window.toolManager?.registerTool({
        name: 'search',
        // Declared before the schemas on purpose: inference does not depend on property order.
        execute: async (input, options) => {
            expectTypeOf(input).toEqualTypeOf<{ query: string; limit?: number }>();
            expectTypeOf(options.signal).toEqualTypeOf<AbortSignal>();
            return { results: [input.query], order: 'asc' };
        },
        naturalLanguageProperties: {
            title: 'Search',
            description: 'Searches the page.',
            inputSchema: {
                type: 'object',
                properties: { query: { type: 'string' }, limit: { type: 'integer' } },
                required: ['query'],
            },
            outputSchema: {
                type: 'object',
                properties: {
                    results: { type: 'array', items: { type: 'string' } },
                    order: { enum: ['asc', 'desc'] },
                },
                required: ['results'],
            },
            annotations: { effectHint: 'none', outputTrustHint: 'trusted', audienceHint: 'user' },
        },
        exposedToOrigins: ['https://example.com'],
        composedUnderAncestorOrigins: ['*'],
        signal: new AbortController().signal,
    });

    expectTypeOf(registered).toEqualTypeOf<Promise<void> | undefined>();
    expectTypeOf<WebMCP.ToolManagerTool>().toEqualTypeOf<{
        name: string;
        naturalLanguageProperties?: WebMCP.NaturalLanguageProperties;
        execute: WebMCP.ToolExecuteCallback;
        exposedToOrigins?: string[];
        composedUnderAncestorOrigins?: string[];
        signal?: AbortSignal;
    }>();
});

test('rejects registration options outside the toolManager tool, or with their old names', () => {
    const execute = () => 'ok';

    // @ts-expect-error registerTool() takes the options as members of the tool.
    void window.toolManager?.registerTool({ name: 'second-argument', execute }, { signal: new AbortController().signal });
    void window.toolManager?.registerTool({
        name: 'old-option-name',
        execute,
        // @ts-expect-error exposedTo was renamed to exposedToOrigins.
        exposedTo: ['https://example.com'],
    });
});

test('keeps the registration options of the deprecated modelContext', () => {
    void document.modelContext?.registerTool({
        name: 'legacy-options',
        description: 'Passes its options as a second argument.',
        execute: () => null,
    }, { signal: new AbortController().signal, exposedTo: ['https://example.com'] });

    expectTypeOf<WebMCP.ModelContextRegisterToolOptions>().toEqualTypeOf<{
        signal?: AbortSignal;
        exposedTo?: string[];
    }>();
});

test('rejects toolManager callbacks that disagree with their schemas', () => {
    void window.toolManager?.registerTool({
        name: 'input-mismatch',
        naturalLanguageProperties: {
            description: 'Must match its input schema.',
            inputSchema: { type: 'object', properties: { query: { type: 'string' } }, required: ['query'] },
            outputSchema: {},
        },
        // @ts-expect-error query is a string in inputSchema.
        execute: (input: { query: number }) => input.query,
    });

    void window.toolManager?.registerTool({
        name: 'output-mismatch',
        naturalLanguageProperties: {
            description: 'Must match its output schema.',
            inputSchema: {},
            outputSchema: { type: 'object', properties: { total: { type: 'number' } }, required: ['total'] },
        },
        // @ts-expect-error total is a number in outputSchema.
        execute: () => ({ total: 'many' }),
    });
});

declare const prebuiltToolManagerTool: WebMCP.ToolManagerTool;

test('accepts toolManager tools without natural language properties, or with widened schemas', () => {
    void window.toolManager?.registerTool({
        name: 'in-page-only',
        execute: (input) => expectTypeOf(input).toEqualTypeOf<Record<string, unknown>>(),
    });
    void window.toolManager?.registerTool({
        name: 'widened',
        naturalLanguageProperties: {
            description: 'Does not infer from widened schemas.',
            inputSchema: widenedSchema,
            outputSchema: widenedSchema,
        },
        execute: (input) => {
            expectTypeOf(input).toEqualTypeOf<Record<string, unknown>>();
            return 'anything';
        },
    });
    void window.toolManager?.registerTool(prebuiltToolManagerTool);
});

test('requires a description and both schemas in natural language properties', () => {
    expectTypeOf<WebMCP.NaturalLanguageProperties>().toEqualTypeOf<{
        title?: string;
        description: string;
        inputSchema: object;
        outputSchema: object;
        annotations?: WebMCP.ToolAnnotations;
    }>();

    void window.toolManager?.registerTool({
        name: 'missing-output-schema',
        // @ts-expect-error outputSchema is required.
        naturalLanguageProperties: { description: 'Has no output schema.', inputSchema: {} },
        execute: () => {},
    });
    void window.toolManager?.registerTool({
        name: 'legacy-shape',
        // @ts-expect-error description belongs in naturalLanguageProperties.
        description: 'Uses the document.modelContext shape.',
        execute: () => {},
    });
});

test('exposes a named inferred toolManager tool type', () => {
    expectTypeOf<WebMCP.ToolManagerToolFromSchema<SearchSchema, SearchResultsSchema>['execute']>()
        .parameter(0)
        .toEqualTypeOf<{ query: string }>();
    expectTypeOf<WebMCP.ToolManagerToolFromSchema<SearchSchema, SearchResultsSchema>['execute']>()
        .returns
        .toEqualTypeOf<WebMCP.MaybePromise<string[]>>();
});

test('supports waitForToolsUntil on the tool manager', () => {
    if (window.toolManager) {
        expectTypeOf(window.toolManager.waitForToolsUntil(Promise.resolve(42))).toEqualTypeOf<void>();
        // @ts-expect-error promise must be a Promise.
        window.toolManager.waitForToolsUntil('invalid');
    }
});

test('supports Tool.execute', async () => {
    expectTypeOf(tool.execute()).toEqualTypeOf<Promise<any>>();
    await tool.execute({ query: 'test' }, { signal: new AbortController().signal });
    // @ts-expect-error inputObject must be an object.
    await tool.execute('invalid');

    expectTypeOf<WebMCP.ToolExecuteOptions>().toEqualTypeOf<{ signal?: AbortSignal }>();
    expectTypeOf<WebMCP.ModelContextExecuteToolOptions>().toEqualTypeOf<WebMCP.ToolExecuteOptions>();
});

test('rejects annotation hints outside their enums', () => {
    void window.toolManager?.registerTool({
        name: 'annotated',
        naturalLanguageProperties: {
            description: 'Has an invalid hint.',
            inputSchema: {},
            outputSchema: {},
            // @ts-expect-error effectHint is a ToolEffect.
            annotations: { effectHint: 'destructive' },
        },
        execute: () => null,
    });
    void window.toolManager?.registerTool({
        name: 'boolean-hint',
        naturalLanguageProperties: {
            description: 'Uses a hint that only document.modelContext reads.',
            inputSchema: {},
            outputSchema: {},
            // @ts-expect-error readOnlyHint was replaced by effectHint.
            annotations: { readOnlyHint: true },
        },
        execute: () => null,
    });
});

test('rejects event handlers and listeners on the tool manager', () => {
    if (window.toolManager) {
        // @ts-expect-error The toolactivated and toolcancel events were removed from the draft.
        window.toolManager.ontoolactivated = null;
        // @ts-expect-error ToolManager does not inherit from EventTarget.
        window.toolManager.addEventListener('toolcancel', () => {});
    }
});

test('tracks tools with ToolSource', () => {
    const controller = new AbortController();
    const toolSource = new ToolSource(window, {
        fromOrigins: ['https://example.com'],
        signal: controller.signal,
    });
    expectTypeOf(toolSource).toEqualTypeOf<ToolSource>();
    expectTypeOf<WebMCP.ToolSource>().toEqualTypeOf<ToolSource>();
    expectTypeOf(new ToolSource(window.parent)).toEqualTypeOf<ToolSource>();
    expectTypeOf(toolSource.source).toEqualTypeOf<WindowProxy>();
    expectTypeOf(toolSource.tools).toEqualTypeOf<ReadonlyArray<Tool>>();
    expectTypeOf<WebMCP.ToolSourceOptions>().toEqualTypeOf<{ fromOrigins?: string[]; signal?: AbortSignal }>();
    expectTypeOf<ToolSource>().toExtend<EventTarget>();

    toolSource.onchange = (event) => {
        expectTypeOf(event).toEqualTypeOf<Event>();
    };
    toolSource.addEventListener('change', function (event) {
        expectTypeOf(this).toEqualTypeOf<ToolSource>();
        expectTypeOf(event).toEqualTypeOf<Event>();
    });
    toolSource.onchange = null;

    // @ts-expect-error source is read-only.
    toolSource.source = window;
    // @ts-expect-error tools is read-only.
    toolSource.tools = [];
    // @ts-expect-error source is required.
    new ToolSource();
    // @ts-expect-error source must be a WindowProxy.
    new ToolSource(document);
});

test('reports a tool rejection as a ToolExecutionError', async () => {
    try {
        await tool.execute();
    } catch (error) {
        if (error instanceof ToolExecutionError) {
            expectTypeOf(error).toEqualTypeOf<ToolExecutionError>();
            expectTypeOf(error.cause).toEqualTypeOf<unknown>();
            // @ts-expect-error cause is read-only.
            error.cause = null;
        }
    }

    expectTypeOf<WebMCP.ToolExecutionError>().toEqualTypeOf<ToolExecutionError>();
    expectTypeOf<ToolExecutionError>().toExtend<DOMException>();
});

declare const toolOrName: WebMCP.Tool | string;
declare const unknownValue: unknown;

test('declares Tool and ToolManager as globals', () => {
    if (unknownValue instanceof ToolManager) {
        expectTypeOf(unknownValue).toEqualTypeOf<ToolManager>();
    }
    if (toolOrName instanceof Tool) {
        expectTypeOf(toolOrName).toEqualTypeOf<Tool>();
    } else {
        expectTypeOf(toolOrName).toEqualTypeOf<string>();
    }

    expectTypeOf<WebMCP.Tool>().toEqualTypeOf<Tool>();
    expectTypeOf<WebMCP.ToolManager>().toEqualTypeOf<ToolManager>();
    expectTypeOf(window.toolManager).toEqualTypeOf<ToolManager | undefined>();
});
