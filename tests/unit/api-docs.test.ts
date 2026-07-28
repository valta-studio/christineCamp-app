// The OpenAPI document is generated from the live zod schemas (no drift by
// construction); these tests pin the contract essentials external clients rely on.
import { describe, expect, it } from 'vitest';
import { apiDocument } from '@/lib/api-docs';

type SchemaObject = {
  required?: string[];
  properties?: Record<string, unknown>;
};

function requestBodySchema(path: string, method: 'post'): SchemaObject {
  const operation = (apiDocument.paths as Record<string, Record<string, unknown>>)[path]?.[
    method
  ] as {
    requestBody?: { content?: Record<string, { schema?: unknown }> };
  };
  return (operation?.requestBody?.content?.['application/json']?.schema ?? {}) as SchemaObject;
}

describe('public API OpenAPI document', () => {
  it('declares OpenAPI 3.1 with bearer API-key security', () => {
    expect(apiDocument.openapi).toBe('3.1.0');
    expect(apiDocument.components?.securitySchemes).toHaveProperty('apiKey');
    expect(apiDocument.security).toEqual([{ apiKey: [] }]);
  });

  it('documents POST /api/v1/bookings with only arrivalDate required', () => {
    const schema = requestBodySchema('/api/v1/bookings', 'post');
    expect(schema.required).toEqual(['arrivalDate']);
    expect(Object.keys(schema.properties ?? {}).sort()).toEqual([
      'accommodationTypes',
      'adults',
      'arrivalDate',
      'arrivalTime',
      'children',
      'departureDate',
      'guestEmail',
      'guestName',
      'guestNationality',
      'guestPhone',
      'label',
      'note',
      'pets',
    ]);
  });

  it('documents the full response contract including reserved 429', () => {
    const operation = (apiDocument.paths as Record<string, Record<string, unknown>>)[
      '/api/v1/bookings'
    ]?.post as { responses: Record<string, unknown> };
    expect(Object.keys(operation.responses).sort()).toEqual(['201', '400', '401', '422', '429']);
  });

  it('contains no tenant data or secrets', () => {
    const raw = JSON.stringify(apiDocument);
    expect(raw).not.toMatch(/crk_[0-9a-f]{32}\./); // no real token shapes
    expect(raw).not.toMatch(/secret_hash|secretHash/);
  });
});
