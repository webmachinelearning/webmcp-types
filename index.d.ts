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
     * @returns A promise that resolves with the tool's output, as defined by its outputSchema.
     */
    type ToolExecuteCallback<TInput extends object = Record<string, unknown>, TOutput = unknown> = (inputObject: TInput, options: ToolExecuteCallbackOptions) => MaybePromise<TOutput>;

    /**
     * Metadata about a tool's behavior.
     */
    interface ToolAnnotations {
        /**
         * If `true`, the tool does not modify any state and only reads data.
         * @default false
         */
        readOnlyHint?: boolean;
        /**
         * If `true`, indicates the tool may return content from untrusted sources.
         * @default false
         */
        untrustedContentHint?: boolean;
        /**
         * If `true`, indicates that executing the tool will result in consequential actions that are significant, real-world, or non-reversible, ex: booking a flight, transferring money.
         * @default false
         */
        consequentialHint?: boolean;
        /**
         * If `true`, indicates that the tool is intended for debugging and developer tooling rather than end-user interactions.
         * @default false
         */
        debugging?: boolean;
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
         * Natural-language description of what the tool does.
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
     * Options for registering a tool.
     */
    interface ToolManagerRegisterToolOptions {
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
        annotations?: ToolAnnotations;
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
     * @deprecated Use `ToolManagerRegisterToolOptions` instead.
     */
    type ModelContextRegisterToolOptions = ToolManagerRegisterToolOptions;

    /**
     * Options for querying registered tools.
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

    /**
     * Represents a tool that has been registered and exposed to a document for execution.
     * It is obtained by `getTools()`, and executed with `execute()`.
     * A `Tool` is a snapshot of the tool at the time `getTools()` discovered it, and identifies that specific registration of the tool:
     * if that tool is unregistered, executing the `Tool` fails, even if a new tool is later registered under the same name.
     */
    interface Tool {
        /**
         * The name of the tool. It is the same value provided at tool registration, via `ToolManagerTool.name`.
         */
        readonly name: string;
        /**
         * A human-readable label for the tool. It is the same value provided at tool registration, via `NaturalLanguageProperties.title`,
         * or the empty string if the tool was registered without one.
         */
        readonly title: string;
        /**
         * Natural-language description of what the tool does. It is the same value provided at tool registration, via `NaturalLanguageProperties.description`,
         * or the empty string if the tool was registered without natural language properties.
         */
        readonly description: string;
        /**
         * A JSON Schema object describing the expected input parameters for the tool, or `null` if the tool was registered without one.
         * It is a deep copy of the schema provided at tool registration, via `NaturalLanguageProperties.inputSchema`.
         */
        readonly inputSchema: object | null;
        /**
         * A JSON Schema object describing the expected output structure for the tool, or `null` if the tool was registered without one.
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
        readonly annotations: ToolAnnotations | null;
        /**
         * Executes the tool on the document it was registered on.
         * @param inputObject The input parameters for the tool. If omitted, the tool receives an empty object.
         * @param options Execution options.
         * @returns A promise that resolves with the tool's result.
         */
        execute(inputObject?: object, options?: ToolExecuteOptions): Promise<any>;
    }

    /**
     * @deprecated Use `Tool` instead.
     */
    // TODO: Remove once Chrome 160 reaches the stable channel.
    type RegisteredTool = Tool;

    /**
     * Initialization options for a `ToolActivatedEvent`.
     */
    type ToolActivatedEventInit = globalThis.ToolActivatedEventInit;

    /**
     * Event dispatched at a `ToolManager` when the execution of a tool begins.
     */
    type ToolActivatedEvent = globalThis.ToolActivatedEvent;

    /**
     * Initialization options for a `ToolCancelEvent`.
     */
    type ToolCancelEventInit = globalThis.ToolCancelEventInit;

    /**
     * Event dispatched at a `ToolManager` when the execution of a tool is cancelled.
     */
    type ToolCancelEvent = globalThis.ToolCancelEvent;

    interface ToolManagerEventMap {
        "toolactivated": ToolActivatedEvent;
        "toolcancel": ToolCancelEvent;
    }

    /**
     * The ToolManager interface lets a document register tools, handle their execution, and control when they are ready.
     */
    interface ToolManager extends EventTarget {
        /**
         * Registers a new tool and infers its execute input and output from its input and output schemas.
         * Tools without natural language properties, or with widened `object` schemas, fall back to `Record<string, unknown>` input and `unknown` output.
         *
         * Note: when execute declares no parameters (e.g. `() => ({ status: "ok" })`), TypeScript checks it before
         * inferring the output schema, so returned `enum`/`const` literals are widened (e.g. to `string`) and rejected.
         * Declaring the input parameter (e.g. `(input) => ...`) avoids this.
         * @param tool The tool definition.
         * @param options Registration options.
         */
        registerTool<const TInputSchema extends object = object, const TOutputSchema extends object = object>(tool: ToolManagerToolFromSchema<TInputSchema, TOutputSchema>, options?: ToolManagerRegisterToolOptions): Promise<void>;
        /**
         * Signals that the document is asynchronously registering or updating its tools, and that tool
         * consumers should wait until `promise` settles (or a timeout elapses) before reading the document's tools.
         * Multiple promises can be registered; the document's tools are considered ready once every promise has settled or timed out.
         * @param promise A promise that settles once the document's tools are ready.
         * @throws {DOMException} `InvalidStateError` if the document is not fully active.
         * @throws {DOMException} `NotAllowedError` if the document is not allowed to use the "tools" feature.
         */
        waitForToolsUntil(promise: Promise<any>): void;
        /**
         * Event handler for the toolactivated event.
         */
        ontoolactivated: ((this: ToolManager, ev: ToolActivatedEvent) => any) | null;
        /**
         * Event handler for the toolcancel event.
         */
        ontoolcancel: ((this: ToolManager, ev: ToolCancelEvent) => any) | null;

        addEventListener<K extends keyof ToolManagerEventMap>(type: K, listener: (this: ToolManager, ev: ToolManagerEventMap[K]) => any, options?: boolean | AddEventListenerOptions): void;
        addEventListener(type: string, listener: EventListenerOrEventListenerObject, options?: boolean | AddEventListenerOptions): void;
        removeEventListener<K extends keyof ToolManagerEventMap>(type: K, listener: (this: ToolManager, ev: ToolManagerEventMap[K]) => any, options?: boolean | EventListenerOptions): void;
        removeEventListener(type: string, listener: EventListenerOrEventListenerObject, options?: boolean | EventListenerOptions): void;
    }

    interface ModelContextEventMap {
        "toolchange": Event;
        /** @deprecated Listen on `window.toolManager` instead. */
        "toolactivated": ToolActivatedEvent;
        /** @deprecated Listen on `window.toolManager` instead. */
        "toolcancel": ToolCancelEvent;
    }

    /**
     * The ModelContext interface provides methods for discovering tools.
     */
    // TODO: Remove the deprecated members, and the types only they use, once `window.toolManager` reaches Chrome's stable channel.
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
         */
        ontoolchange: ((this: ModelContext, ev: Event) => any) | null;
        /**
         * Event handler for the toolactivated event.
         * @deprecated Use `window.toolManager.ontoolactivated` instead.
         */
        ontoolactivated: ((this: ModelContext, ev: ToolActivatedEvent) => any) | null;
        /**
         * Event handler for the toolcancel event.
         * @deprecated Use `window.toolManager.ontoolcancel` instead.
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
     * May be undefined if the browser doesn't support WebMCP.
     */
    readonly modelContext?: WebMCP.ModelContext;
}

interface Window {
    /**
     * The tool manager for the window's current document.
     * May be undefined if the browser doesn't support WebMCP, or only supports registering tools with `document.modelContext`.
     */
    readonly toolManager?: WebMCP.ToolManager;
}

interface ToolActivatedEventInit extends EventInit {
    /**
     * The name of the tool whose execution has started.
     */
    toolName?: string;
}

/**
 * The event dispatched at a `ToolManager` object when the execution of a tool begins.
 */
interface ToolActivatedEvent extends Event {
    /**
     * The name of the tool whose execution has started.
     */
    readonly toolName: string;
}

var ToolActivatedEvent: {
    prototype: ToolActivatedEvent;
    new(type: string, eventInitDict?: ToolActivatedEventInit): ToolActivatedEvent;
};

interface ToolCancelEventInit extends EventInit {
    /**
     * The name of the tool whose execution was cancelled.
     */
    toolName?: string;
}

/**
 * The event dispatched at a `ToolManager` object when the execution of a tool is cancelled.
 */
interface ToolCancelEvent extends Event {
    /**
     * The name of the tool whose execution was cancelled.
     */
    readonly toolName: string;
}

var ToolCancelEvent: {
    prototype: ToolCancelEvent;
    new(type: string, eventInitDict?: ToolCancelEventInit): ToolCancelEvent;
};
}

export type { WebMCP };
