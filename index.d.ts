export {};

type IsUnion<T, TWhole = T> = T extends TWhole ? [TWhole] extends [T] ? false : true : never;
type NonUnionTupleElements<TTuple extends readonly string[]> = {
    [TIndex in keyof TTuple]: true extends IsUnion<TTuple[TIndex]> ? never : TTuple[TIndex];
}[number];
type Simplify<T> = { [TKey in keyof T]: T[TKey] } & {};

type JsonSchemaRequiredKeys<TSchema> = TSchema extends {
    readonly required: infer TRequired extends readonly string[];
} ? number extends TRequired["length"]
    ? never
    : true extends IsUnion<TRequired>
        ? never
        : string extends TRequired[number]
            ? never
            : NonUnionTupleElements<TRequired>
    : never;

type InferJsonSchema<TSchema> = TSchema extends { readonly const: infer TValue } ? TValue
    : TSchema extends { readonly enum: readonly (infer TValue)[] } ? TValue
    : TSchema extends { readonly type: "string" } ? string
    : TSchema extends { readonly type: "number" | "integer" } ? number
    : TSchema extends { readonly type: "boolean" } ? boolean
    : TSchema extends { readonly type: "null" } ? null
    : TSchema extends { readonly type: "array" }
        ? TSchema extends { readonly items: infer TItems } ? InferJsonSchema<TItems>[] : unknown[]
    : TSchema extends { readonly type: "object" } | { readonly properties: object }
        ? TSchema extends { readonly properties: infer TProperties extends object }
            ? keyof TProperties extends never ? Record<string, unknown> : Simplify<{
                -readonly [K in keyof TProperties]?: InferJsonSchema<TProperties[K]>;
            } & {
                -readonly [K in keyof TProperties & JsonSchemaRequiredKeys<TSchema>]-?: InferJsonSchema<TProperties[K]>;
            }>
        : Record<string, unknown>
    : unknown;

type InferToolInput<TSchema> = [InferJsonSchema<TSchema>] extends [null | undefined] ? Record<string, unknown>
    : InferJsonSchema<TSchema> extends object ? InferJsonSchema<TSchema>
    : Record<string, unknown>;

// Wrapping the callback in a deferred conditional type makes TypeScript instantiate the contextual
// signature with the schemas inferred so far, so literals returned by execute are not widened.
type InferredToolExecuteCallback<TInput extends object, TOutput> = [TOutput] extends [unknown]
    ? WebMCP.ToolExecuteCallback<TInput, TOutput>
    : never;

declare global {
/**
 * The WebMCP API enables web apps to provide JavaScript-based tools to AI agents.
 */
namespace WebMCP {
    /**
     * Value that may be returned synchronously or via Promise.
     */
    type MaybePromise<T> = T | Promise<T>;

    /**
     * Options passed to a tool's execute callback when the tool is executed.
     */
    interface ToolExecuteCallbackOptions {
        /**
         * An AbortSignal that communicates when the execution of the tool has been cancelled.
         */
        signal: AbortSignal;
    }

    /**
     * Callback for tool execution.
     * @param inputObject The input parameters for the tool, as defined by its inputSchema.
     * @param options Options passed when executing the tool.
     * @returns The tool's output, as defined by its outputSchema, or a promise for it.
     */
    type ToolExecuteCallback<TInput extends object = Record<string, unknown>, TOutput = unknown> = (inputObject: TInput, options: ToolExecuteCallbackOptions) => MaybePromise<TOutput>;

    /**
     * The effect of executing a tool.
     * - `"none"`: the tool only reads data.
     * - `"modifies"`: the tool modifies state, but the change is not significant and can be easily undone.
     * - `"consequential"`: the tool's effects are significant, real-world, or non-reversible, ex: booking a flight, transferring money.
     */
    type ToolEffect = "unknown" | "none" | "modifies" | "consequential";

    /**
     * Whether the author trusts the data in a tool's output.
     * - `"trusted"`: the author vouches for the data.
     * - `"untrusted"`: the output contains data the author does not trust, ex: content written by other users of the site.
     */
    type ToolOutputTrust = "unknown" | "trusted" | "untrusted";

    /**
     * Who a tool is intended for.
     * - `"user"`: end-user interactions.
     * - `"developer"`: developer tooling, such as debugging or testing.
     */
    type ToolAudience = "unknown" | "user" | "developer";

    /**
     * Metadata about a tool's behavior.
     */
    interface ToolAnnotations {
        /**
         * The effect of executing the tool. It helps agents decide when to ask the user for confirmation first.
         * @default "unknown"
         */
        effectHint?: ToolEffect;
        /**
         * Whether the author trusts the data in the tool's output.
         * @default "unknown"
         */
        outputTrustHint?: ToolOutputTrust;
        /**
         * Who the tool is intended for.
         * @default "unknown"
         */
        audienceHint?: ToolAudience;
    }

    /**
     * Describes a tool to agents.
     */
    interface NaturalLanguageProperties {
        /**
         * A human-readable title for the tool. It may be shown in the browser's user interface.
         */
        title?: string;
        /**
         * Natural-language description of what the tool does. Must not be empty.
         */
        description: string;
        /**
         * A JSON Schema describing the tool's input parameters.
         */
        inputSchema: object;
        /**
         * A JSON Schema describing the expected output structure for the tool.
         * Tool output is expected to conform to the provided schema, and agents may reject outputs that do not validate.
         */
        outputSchema: object;
        /**
         * Metadata about the tool's behavior.
         */
        annotations?: ToolAnnotations;
    }

    /**
     * Describes a tool to be registered with the tool manager.
     */
    interface ToolManagerTool {
        /**
         * The name of the tool. Must be 1-128 characters, ASCII alphanumeric, '_', '-', or '.'.
         */
        name: string;
        /**
         * Properties that describe the tool to agents. Only tools with natural language properties are exposed to the browser's agent.
         */
        naturalLanguageProperties?: NaturalLanguageProperties;
        /**
         * The function to execute when the tool is called.
         */
        execute: ToolExecuteCallback;
        /**
         * The origins of the documents this tool is exposed to, besides same-origin documents.
         * Those documents must also list this document's origin in `ToolSourceOptions.fromOrigins`. `"*"` is not accepted.
         * @default []
         */
        exposedToOrigins?: string[];
        /**
         * The origins this document's ancestors can have for the browser's agent to use the tool, besides this document's own origin.
         * `["*"]` allows ancestors of any origin. A cross-origin embedder must also delegate the `tool-composition` permissions policy.
         * @default []
         */
        composedUnderAncestorOrigins?: string[];
        /**
         * An AbortSignal that unregisters the tool when aborted. It is the only way to unregister a tool.
         */
        signal?: AbortSignal;
    }

    /** A `ToolManagerTool` whose execute input and output are inferred from its input and output schemas. */
    type ToolManagerToolFromSchema<TInputSchema extends object = object, TOutputSchema extends object = object> = Omit<ToolManagerTool, "naturalLanguageProperties" | "execute"> & {
        naturalLanguageProperties?: Omit<NaturalLanguageProperties, "inputSchema" | "outputSchema"> & {
            inputSchema: TInputSchema;
            outputSchema: TOutputSchema;
        };
        execute: InferredToolExecuteCallback<InferToolInput<TInputSchema>, InferJsonSchema<TOutputSchema>>;
    };

    /**
     * Metadata about the behavior of a tool registered with the model context.
     * @deprecated Use `ToolAnnotations` with `window.toolManager.registerTool()` instead.
     */
    interface ModelContextToolAnnotations {
        /**
         * If `true`, the tool does not modify any state and only reads data.
         * @default false
         * @deprecated Use `ToolAnnotations.effectHint: "none"` instead.
         */
        readOnlyHint?: boolean;
        /**
         * If `true`, indicates the tool may return content from untrusted sources.
         * @default false
         * @deprecated Use `ToolAnnotations.outputTrustHint: "untrusted"` instead.
         */
        untrustedContentHint?: boolean;
        /**
         * If `true`, indicates that executing the tool will result in consequential actions that are significant, real-world, or non-reversible, ex: booking a flight, transferring money.
         * @default false
         * @deprecated Use `ToolAnnotations.effectHint: "consequential"` instead.
         */
        consequentialHint?: boolean;
        /**
         * If `true`, indicates that the tool is intended for debugging and developer tooling rather than end-user interactions.
         * @default false
         * @deprecated Use `ToolAnnotations.audienceHint: "developer"` instead.
         */
        debugging?: boolean;
    }

    /**
     * Describes a tool to be registered with the model context.
     * @deprecated Use `ToolManagerTool` with `window.toolManager.registerTool()` instead.
     */
    interface ModelContextTool {
        /**
         * The name of the tool. Must be 1-128 characters, ASCII alphanumeric, '_', '-', or '.'.
         */
        name: string;
        /**
         * A human-readable title for the tool.
         */
        title?: string;
        /**
         * Natural-language description of what the tool does.
         */
        description: string;
        /**
         * A JSON Schema describing the tool's input parameters.
         */
        inputSchema?: object;
        /**
         * A JSON Schema describing the expected output structure for the tool.
         * Tool output is expected to conform to the provided schema, and agents may reject outputs that do not validate.
         */
        outputSchema?: object;
        /**
         * The function to execute when the tool is called.
         */
        execute: ToolExecuteCallback;
        /**
         * Metadata about the tool's behavior.
         */
        annotations?: ModelContextToolAnnotations;
    }

    /**
     * A tool whose execute input and output are inferred from its input and output schemas.
     * @deprecated Use `ToolManagerToolFromSchema` with `window.toolManager.registerTool()` instead.
     */
    type ModelContextToolFromSchema<TInputSchema extends object = object, TOutputSchema extends object = object> = Omit<ModelContextTool, "inputSchema" | "outputSchema" | "execute"> & {
        inputSchema?: TInputSchema;
        outputSchema?: TOutputSchema;
        execute: InferredToolExecuteCallback<InferToolInput<TInputSchema>, InferJsonSchema<TOutputSchema>>;
    };

    /**
     * Options for registering a tool with the model context.
     * @deprecated Use the `signal` and `exposedToOrigins` members of `ToolManagerTool` instead.
     */
    interface ModelContextRegisterToolOptions {
        /**
         * An AbortSignal that can be used to unregister the tool.
         */
        signal?: AbortSignal;
        /**
         * A list of origins that are allowed to call this tool.
         */
        exposedTo?: string[];
    }

    /**
     * Options for constructing a `ToolSource`.
     */
    interface ToolSourceOptions {
        /**
         * The origins whose tools to list, besides same-origin documents. A document's tools are only listed if it exposes them to this document's origin.
         * @default []
         */
        fromOrigins?: string[];
        /**
         * An AbortSignal that stops the `ToolSource`: `tools` is emptied, and a last `change` event is fired if it wasn't already empty.
         */
        signal?: AbortSignal;
    }

    /**
     * Options for querying registered tools.
     * @deprecated Use `ToolSourceOptions` with `new ToolSource()` instead.
     */
    interface ModelContextGetToolOptions {
        /**
         * An array of origins from which to query tools.
         */
        fromOrigins?: string[];
    }

    /**
     * Options for executing a tool.
     */
    interface ToolExecuteOptions {
        /**
         * An AbortSignal that can be used to cancel the execution of the tool.
         */
        signal?: AbortSignal;
    }

    /**
     * @deprecated Use `ToolExecuteOptions` instead.
     */
    type ModelContextExecuteToolOptions = ToolExecuteOptions;

    // The interfaces that browsers expose as globals are declared globally, below this namespace. These aliases keep them reachable as `WebMCP.*`.

    /** A tool that has been registered and exposed to a document for execution. */
    type Tool = globalThis.Tool;

    /**
     * @deprecated Use `Tool` instead.
     */
    // TODO: Remove once Chrome 160 reaches the stable channel.
    type RegisteredTool = Tool;

    /** Lets a document register tools and control when they are ready. */
    type ToolManager = globalThis.ToolManager;

    /** Tracks the tools that the current document of a browsing context exposes to this document. */
    type ToolSource = globalThis.ToolSource;

    interface ToolSourceEventMap {
        "change": Event;
    }

    /** The exception that `Tool.execute()` rejects with when the tool's execute callback rejected or threw. */
    type ToolExecutionError = globalThis.ToolExecutionError;

    /**
     * Initialization options for a `ToolActivatedEvent`.
     * @deprecated The `toolactivated` event was removed from the draft.
     */
    type ToolActivatedEventInit = globalThis.ToolActivatedEventInit;

    /**
     * Event dispatched when the execution of a tool begins.
     * @deprecated The `toolactivated` event was removed from the draft.
     */
    type ToolActivatedEvent = globalThis.ToolActivatedEvent;

    /**
     * Initialization options for a `ToolCancelEvent`.
     * @deprecated The `toolcancel` event was removed from the draft.
     */
    type ToolCancelEventInit = globalThis.ToolCancelEventInit;

    /**
     * Event dispatched when the execution of a tool is cancelled.
     * @deprecated The `toolcancel` event was removed from the draft.
     */
    type ToolCancelEvent = globalThis.ToolCancelEvent;

    /** @deprecated `ModelContext` was removed from the draft. */
    interface ModelContextEventMap {
        "toolchange": Event;
        "toolactivated": ToolActivatedEvent;
        "toolcancel": ToolCancelEvent;
    }

    /**
     * The ModelContext interface provides methods for registering and discovering tools.
     * @deprecated `ModelContext` was removed from the draft. Register tools with `window.toolManager`, and discover them with `new ToolSource()`.
     */
    // TODO: Remove this interface, and the types only it uses, once `window.toolManager` and `ToolSource` reach Chrome's stable channel.
    interface ModelContext extends EventTarget {
        /**
         * Registers a new tool and infers its execute input and output from its input and output schemas.
         * Tools without schemas, or with widened `object` schemas, fall back to `Record<string, unknown>` input and `unknown` output.
         *
         * Note: when execute declares no parameters (e.g. `() => ({ status: "ok" })`), TypeScript checks it before
         * inferring the output schema, so returned `enum`/`const` literals are widened (e.g. to `string`) and rejected.
         * Declaring the input parameter (e.g. `(input) => ...`) avoids this.
         * @param tool The tool definition.
         * @param options Registration options.
         * @deprecated Use `window.toolManager.registerTool()` instead.
         */
        registerTool<const TInputSchema extends object = object, const TOutputSchema extends object = object>(tool: ModelContextToolFromSchema<TInputSchema, TOutputSchema>, options?: ModelContextRegisterToolOptions): Promise<void>;
        /**
         * Signals that the document is asynchronously registering or updating its tools, and that tool
         * consumers should wait until `promise` settles (or a timeout elapses) before reading the document's tools.
         * Multiple promises can be registered; the document's tools are considered ready once all registered promises have settled.
         * @param promise A promise that settles once the document's tools are ready.
         * @throws {DOMException} `InvalidStateError` if the document is not fully active.
         * @throws {DOMException} `NotAllowedError` if the document is not allowed to use the "tools" feature.
         * @deprecated Use `window.toolManager.waitForToolsUntil()` instead.
         */
        waitForToolsUntil(promise: Promise<any>): void;
        /**
         * Returns a list of registered tools exposed to this document.
         * @param options Filtering options.
         * @deprecated Use `new ToolSource()` instead.
         */
        getTools(options?: ModelContextGetToolOptions): Promise<Tool[]>;
        /**
         * Executes a tool on the document it was registered on.
         * @param tool The tool to execute, as returned by `getTools()`.
         * @param inputObject The input parameters for the tool.
         * @param options Execution options.
         * @deprecated Use `Tool.execute()` instead.
         */
        executeTool(tool: Tool, inputObject?: object, options?: ModelContextExecuteToolOptions): Promise<string>;
        /**
         * Event handler for the toolchange event.
         * @deprecated Use `ToolSource.onchange` instead.
         */
        ontoolchange: ((this: ModelContext, ev: Event) => any) | null;
        /**
         * Event handler for the toolactivated event.
         * @deprecated The `toolactivated` event was removed from the draft.
         */
        ontoolactivated: ((this: ModelContext, ev: ToolActivatedEvent) => any) | null;
        /**
         * Event handler for the toolcancel event.
         * @deprecated The `toolcancel` event was removed from the draft.
         */
        ontoolcancel: ((this: ModelContext, ev: ToolCancelEvent) => any) | null;

        addEventListener<K extends keyof ModelContextEventMap>(type: K, listener: (this: ModelContext, ev: ModelContextEventMap[K]) => any, options?: boolean | AddEventListenerOptions): void;
        addEventListener(type: string, listener: EventListenerOrEventListenerObject, options?: boolean | AddEventListenerOptions): void;
        removeEventListener<K extends keyof ModelContextEventMap>(type: K, listener: (this: ModelContext, ev: ModelContextEventMap[K]) => any, options?: boolean | EventListenerOptions): void;
        removeEventListener(type: string, listener: EventListenerOrEventListenerObject, options?: boolean | EventListenerOptions): void;
    }
}

interface Document {
    /**
     * The model context for the current document.
     * May be undefined if the browser doesn't support WebMCP, or no longer has `ModelContext`.
     * @deprecated `ModelContext` was removed from the draft. Use `window.toolManager` and `new ToolSource()` instead.
     */
    readonly modelContext?: WebMCP.ModelContext;
}

interface Window {
    /**
     * The tool manager for the window's current document.
     * May be undefined if the browser doesn't support WebMCP, only supports registering tools with `document.modelContext`, or the page is not a secure context.
     */
    readonly toolManager?: ToolManager;
}

// `Tool`, `ToolManager` and `ToolExecutionError` are not constructible. Their `new()` follows the DOM library's convention, so that `instanceof` narrows.

/**
 * Represents a tool that has been registered and exposed to a document for execution.
 * It is obtained from a `ToolSource`'s `tools`, and executed with `execute()`.
 * A `Tool` is a snapshot of the tool at the time the `ToolSource` listed it, and identifies that specific registration of the tool:
 * if that tool is unregistered, executing the `Tool` fails, even if a new tool is later registered under the same name.
 * A `ToolSource` creates new `Tool` objects each time its tools change, so compare tools by `name`, not by identity.
 */
interface Tool {
    /**
     * The name of the tool. It is the same value provided at tool registration, via `ToolManagerTool.name`.
     */
    readonly name: string;
    /**
     * A human-readable label for the tool. It is the same value provided at tool registration, via `NaturalLanguageProperties.title`,
     * or the empty string if the tool was registered without natural language properties or without a title.
     */
    readonly title: string;
    /**
     * Natural-language description of what the tool does. It is the same value provided at tool registration, via `NaturalLanguageProperties.description`,
     * or the empty string if the tool was registered without natural language properties.
     */
    readonly description: string;
    /**
     * A JSON Schema object describing the expected input parameters for the tool, or `null` if the tool was registered without natural language properties.
     * It is a deep copy of the schema provided at tool registration, via `NaturalLanguageProperties.inputSchema`.
     */
    readonly inputSchema: object | null;
    /**
     * A JSON Schema object describing the expected output structure for the tool, or `null` if the tool was registered without natural language properties.
     * Tool output is expected to conform to the provided schema, and agents may reject outputs that do not validate.
     * It is a deep copy of the schema provided at tool registration, via `NaturalLanguageProperties.outputSchema`.
     */
    readonly outputSchema: object | null;
    /**
     * The WindowProxy of the document that registered the tool, or `null` if that document is no longer fully active, e.g., because it was navigated away from.
     */
    readonly source: WindowProxy | null;
    /**
     * The Window of the document that registered the tool.
     * @deprecated Use `source` instead. Only present in Chrome versions before 160.
     */
    // TODO: Remove once Chrome 160 reaches the stable channel.
    readonly window?: Window;
    /**
     * The origin of the document that registered the tool.
     */
    readonly origin: string;
    /**
     * Metadata about the tool's behavior, matching `NaturalLanguageProperties.annotations`, or `null` if the tool was registered without any.
     */
    // TODO: Remove `ModelContextToolAnnotations` together with `ModelContext`. Only tools registered with `document.modelContext` have the boolean hints.
    readonly annotations: (WebMCP.ToolAnnotations & WebMCP.ModelContextToolAnnotations) | null;
    /**
     * Executes the tool on the document it was registered on.
     * The input and the result are copied as JSON, or structured-cloned if the tool has no natural language properties.
     * @param inputObject The input parameters for the tool. If omitted, the tool receives an empty object.
     * @param options Execution options.
     * @returns A promise that resolves with a copy of the tool's result, or `null` if a tool with natural language properties returned nothing.
     * It rejects with a `ToolExecutionError` if the tool itself rejected, and with another exception if the browser could not run the tool or copy its input or result,
     * ex: a `NotFoundError` if it is no longer registered, an `InvalidStateError` if its document is in another tab or popup, or the abort reason if `options.signal` is aborted.
     */
    execute(inputObject?: object, options?: WebMCP.ToolExecuteOptions): Promise<any>;
}

var Tool: {
    prototype: Tool;
    new(): Tool;
};

/**
 * The ToolManager interface lets a document register tools and control when they are ready.
 * Tools registered with it are discovered with `ToolSource`, and executed with `Tool.execute()`.
 */
interface ToolManager {
    /**
     * Registers a new tool and infers its execute input and output from its input and output schemas.
     * Tools without natural language properties, or with widened `object` schemas, fall back to `Record<string, unknown>` input and `unknown` output.
     *
     * Note: when execute declares no parameters (e.g. `() => ({ status: "ok" })`), TypeScript checks it before
     * inferring the output schema, so returned `enum`/`const` literals are widened (e.g. to `string`) and rejected.
     * Declaring the input parameter (e.g. `(input) => ...`) avoids this.
     * @param tool The tool definition and its registration options.
     * @returns A promise that resolves once the tool is registered. It rejects with an `InvalidStateError` if the name is invalid or already registered, the description is empty,
     * or the document is not fully active; with a `SecurityError` if an origin in `exposedToOrigins` or `composedUnderAncestorOrigins` isn't potentially trustworthy; with a `TypeError` if a schema doesn't serialize to a JSON object;
     * and with the abort reason if `signal` is already aborted.
     */
    registerTool<const TInputSchema extends object = object, const TOutputSchema extends object = object>(tool: WebMCP.ToolManagerToolFromSchema<TInputSchema, TOutputSchema>): Promise<void>;
    /**
     * Signals that the document is asynchronously registering or updating its tools, and that tool
     * consumers should wait until `promise` settles (or a timeout elapses) before reading the document's tools.
     * Multiple promises can be registered; the document's tools are considered ready once every promise has settled or timed out.
     * @param promise A promise that settles once the document's tools are ready.
     * @throws {DOMException} `InvalidStateError` if the document is not fully active.
     */
    waitForToolsUntil(promise: Promise<any>): void;
}

var ToolManager: {
    prototype: ToolManager;
    new(): ToolManager;
};

/**
 * Tracks the tools that the current document of a browsing context exposes to this document, across navigations.
 * It is constructed with the WindowProxy of that browsing context, ex: `iframe.contentWindow`, `window.parent`, or the return value of `window.open()`.
 */
interface ToolSource extends EventTarget {
    /**
     * The WindowProxy that was given to the constructor.
     */
    readonly source: WindowProxy;
    /**
     * The tools that the source's current document exposes to this document, sorted by name.
     * It starts empty, and is replaced with a new array each time the set of tools changes, which also fires a `change` event.
     */
    readonly tools: ReadonlyArray<Tool>;
    /**
     * Event handler for the change event.
     */
    onchange: ((this: ToolSource, ev: Event) => any) | null;

    addEventListener<K extends keyof WebMCP.ToolSourceEventMap>(type: K, listener: (this: ToolSource, ev: WebMCP.ToolSourceEventMap[K]) => any, options?: boolean | AddEventListenerOptions): void;
    addEventListener(type: string, listener: EventListenerOrEventListenerObject, options?: boolean | AddEventListenerOptions): void;
    removeEventListener<K extends keyof WebMCP.ToolSourceEventMap>(type: K, listener: (this: ToolSource, ev: WebMCP.ToolSourceEventMap[K]) => any, options?: boolean | EventListenerOptions): void;
    removeEventListener(type: string, listener: EventListenerOrEventListenerObject, options?: boolean | EventListenerOptions): void;
}

var ToolSource: {
    prototype: ToolSource;
    /**
     * @param source The WindowProxy of the browsing context to track.
     * @param options Filtering and lifetime options.
     * @throws {DOMException} `InvalidStateError` if this document is not fully active, or if that browsing context has been discarded.
     * @throws {DOMException} `SecurityError` if `options.fromOrigins` has an entry that isn't a potentially trustworthy origin.
     */
    new(source: WindowProxy, options?: WebMCP.ToolSourceOptions): ToolSource;
};

/**
 * The exception that `Tool.execute()` rejects with when the tool's execute callback rejected or threw.
 * Its `message` is that value's `message` property, or its string conversion if it has none.
 */
interface ToolExecutionError extends DOMException {
    /**
     * A structured clone of the value the tool rejected with, or `undefined` if that value could not be cloned.
     */
    readonly cause: unknown;
}

var ToolExecutionError: {
    prototype: ToolExecutionError;
    new(): ToolExecutionError;
};

/** @deprecated The `toolactivated` event was removed from the draft. */
interface ToolActivatedEventInit extends EventInit {
    /**
     * The name of the tool whose execution has started.
     */
    toolName?: string;
}

/**
 * The event dispatched when the execution of a tool begins.
 * @deprecated The `toolactivated` event was removed from the draft.
 */
interface ToolActivatedEvent extends Event {
    /**
     * The name of the tool whose execution has started.
     */
    readonly toolName: string;
}

/** @deprecated The `toolactivated` event was removed from the draft. */
var ToolActivatedEvent: {
    prototype: ToolActivatedEvent;
    new(type: string, eventInitDict?: ToolActivatedEventInit): ToolActivatedEvent;
};

/** @deprecated The `toolcancel` event was removed from the draft. */
interface ToolCancelEventInit extends EventInit {
    /**
     * The name of the tool whose execution was cancelled.
     */
    toolName?: string;
}

/**
 * The event dispatched when the execution of a tool is cancelled.
 * @deprecated The `toolcancel` event was removed from the draft.
 */
interface ToolCancelEvent extends Event {
    /**
     * The name of the tool whose execution was cancelled.
     */
    readonly toolName: string;
}

/** @deprecated The `toolcancel` event was removed from the draft. */
var ToolCancelEvent: {
    prototype: ToolCancelEvent;
    new(type: string, eventInitDict?: ToolCancelEventInit): ToolCancelEvent;
};
}

export type { WebMCP };
