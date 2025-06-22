/**
 * Tracing Utility
 * 
 * Provides functionality for distributed tracing using OpenTelemetry
 */

import { env } from '../../config/env';
import logger from './logger';

// Define types for OpenTelemetry
interface Span {
  setAttribute: (key: string, value: any) => void;
  setAttributes: (attributes: Record<string, any>) => void;
  setStatus: (status: { code: any; message?: string }) => void;
  recordException: (exception: Error | any) => void;
  end: () => void;
}

interface SpanOptions {
  parent?: any;
  attributes?: Record<string, any>;
  kind?: any;
  links?: any[];
}

// Only import OpenTelemetry if tracing is enabled
let tracer: any = null;
let trace: any = null;
let context: any = null;
let SpanStatusCode: any = null;

// Initialize tracing if enabled
if (env.TRACING_ENABLED) {
  try {
    // Import OpenTelemetry modules
    const opentelemetry = require('@opentelemetry/api');
    const { NodeTracerProvider } = require('@opentelemetry/sdk-trace-node');
    const { SimpleSpanProcessor, ConsoleSpanExporter } = require('@opentelemetry/sdk-trace-base');
    const { Resource } = require('@opentelemetry/resources');
    const { SemanticResourceAttributes } = require('@opentelemetry/semantic-conventions');
    const { registerInstrumentations } = require('@opentelemetry/instrumentation');
    const { HttpInstrumentation } = require('@opentelemetry/instrumentation-http');
    const { PgInstrumentation } = require('@opentelemetry/instrumentation-pg');
    const { RedisInstrumentation } = require('@opentelemetry/instrumentation-redis');
    
    // Set up tracer provider
    const provider = new NodeTracerProvider({
      resource: new Resource({
        [SemanticResourceAttributes.SERVICE_NAME]: 'honobp',
        [SemanticResourceAttributes.SERVICE_VERSION]: '1.0.0',
        [SemanticResourceAttributes.DEPLOYMENT_ENVIRONMENT]: env.NODE_ENV,
      }),
    });
    
    // Configure exporter based on environment
    let exporter;
    switch (env.TRACING_EXPORTER) {
      case 'jaeger':
        const { JaegerExporter } = require('@opentelemetry/exporter-jaeger');
        exporter = new JaegerExporter({
          endpoint: env.TRACING_ENDPOINT || 'http://localhost:14268/api/traces',
        });
        break;
      case 'zipkin':
        const { ZipkinExporter } = require('@opentelemetry/exporter-zipkin');
        exporter = new ZipkinExporter({
          url: env.TRACING_ENDPOINT || 'http://localhost:9411/api/v2/spans',
        });
        break;
      case 'otlp':
        const { OTLPTraceExporter } = require('@opentelemetry/exporter-trace-otlp-http');
        exporter = new OTLPTraceExporter({
          url: env.TRACING_ENDPOINT || 'http://localhost:4318/v1/traces',
        });
        break;
      case 'console':
      default:
        exporter = new ConsoleSpanExporter();
        break;
    }
    
    // Add span processor
    provider.addSpanProcessor(new SimpleSpanProcessor(exporter));
    
    // Register instrumentations
    registerInstrumentations({
      instrumentations: [
        new HttpInstrumentation(),
        new PgInstrumentation(),
        new RedisInstrumentation(),
      ],
    });
    
    // Register the provider
    provider.register();
    
    // Get tracer
    tracer = opentelemetry.trace.getTracer('honobp');
    trace = opentelemetry.trace;
    context = opentelemetry.context;
    SpanStatusCode = opentelemetry.SpanStatusCode;
    
    logger.info('Tracing initialized successfully');
  } catch (error) {
    logger.error('Failed to initialize tracing', { 
      error: error instanceof Error ? error.message : 'Unknown error' 
    });
  }
}

/**
 * Create a new span
 */
export function createSpan(name: string, options?: SpanOptions): Span | null {
  if (!tracer) return null;
  return tracer.startSpan(name, options);
}

/**
 * Start an active span and execute a function within its context
 */
export async function withSpan<T>(
  name: string, 
  fn: (span: Span | null) => Promise<T>, 
  parentSpan?: Span
): Promise<T> {
  if (!tracer) return await fn(null);
  
  const options = parentSpan ? { parent: parentSpan } : {};
  const span = tracer.startSpan(name, options);
  
  try {
    return await context.with(trace.setSpan(context.active(), span), async () => {
      return await fn(span);
    });
  } catch (error) {
    span.setStatus({
      code: SpanStatusCode.ERROR,
      message: error instanceof Error ? error.message : 'Unknown error',
    });
    span.recordException(error);
    throw error;
  } finally {
    span.end();
  }
}

/**
 * Get the current active span
 */
export function getActiveSpan(): Span | null {
  if (!trace) return null;
  return trace.getSpan(context.active());
}

/**
 * Add attributes to the current span
 */
export function addSpanAttributes(attributes: Record<string, any>): void {
  const span = getActiveSpan();
  if (span) {
    span.setAttributes(attributes);
  }
}

/**
 * Mark the current span as error
 */
export function setSpanError(error: Error): void {
  const span = getActiveSpan();
  if (span) {
    span.setStatus({
      code: SpanStatusCode.ERROR,
      message: error.message,
    });
    span.recordException(error);
  }
}

/**
 * Get the current trace context for propagation
 */
export function getTraceContext(): Record<string, string> | null {
  if (!trace || !context) return null;
  
  const span = getActiveSpan();
  if (!span) return null;
  
  const propagation = require('@opentelemetry/api').propagation;
  const carrier: Record<string, string> = {};
  propagation.inject(context.active(), carrier);
  return carrier;
}

const tracing = {
  createSpan,
  withSpan,
  getActiveSpan,
  addSpanAttributes,
  setSpanError,
  getTraceContext,
};

export default tracing; 