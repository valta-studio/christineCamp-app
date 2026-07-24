import { z } from 'zod';
import { createDocument } from 'zod-openapi';
import { ApiCreateBookingSchema } from './booking-create';

/**
 * OpenAPI document for the public API (/api/v1). Generated from the SAME zod
 * schemas the endpoints validate with, so the docs can never drift from the
 * actual contract. Served at /api/v1/openapi.json, browsable at /api/v1/docs.
 * Internal session-cookie endpoints (Better Auth, signatures) are deliberately
 * not part of this document — it describes the external integration surface.
 */

const CreatedBookingSchema = z.object({
  id: z.string().uuid().meta({ description: 'Booking id' }),
  reservationNumber: z.string().meta({
    description: 'Per-campsite sequential reservation number',
    example: 'R-00042',
  }),
});

const ErrorSchema = z.object({
  error: z.object({
    code: z.string().meta({ example: 'validation' }),
    message: z.string().meta({
      example: 'arrivalDate: Invalid string: must match pattern',
    }),
  }),
});

const errorResponse = (description: string) => ({
  description,
  content: { 'application/json': { schema: ErrorSchema } },
});

export const apiDocument = createDocument({
  openapi: '3.1.0',
  info: {
    title: 'CampReg public API',
    version: '1',
    description:
      'API for external systems (e.g. a campsite website) to integrate with CampReg. ' +
      'Authenticate every request with a tenant API key created under Settings → API keys, ' +
      'sent as `Authorization: Bearer crk_…`. The key is bound to one campsite (tenant); ' +
      'all data access is isolated to that tenant. Requests may return `429` once rate ' +
      'limiting is enabled — clients should handle it.',
  },
  components: {
    securitySchemes: {
      apiKey: {
        type: 'http',
        scheme: 'bearer',
        description:
          'Tenant API key in the form `crk_<tenantId>.<secret>`, shown once at creation ' +
          'in Settings → API keys.',
      },
    },
  },
  security: [{ apiKey: [] }],
  paths: {
    '/api/v1/bookings': {
      post: {
        operationId: 'createBooking',
        summary: 'Create a reservation',
        description:
          'Creates a booking for the campsite the API key belongs to. Only `arrivalDate` is ' +
          'required; omitted optional fields are stored as empty. When `label` is omitted, the ' +
          'auto-generated reservation number is used as the label. `departureDate` must not be ' +
          'before `arrivalDate`. Dates are calendar dates in `YYYY-MM-DD` format. The booking ' +
          'appears in the dashboard with source `api`, and every creation is audit-logged ' +
          'against the API key used.',
        requestBody: {
          required: true,
          content: { 'application/json': { schema: ApiCreateBookingSchema } },
        },
        responses: {
          '201': {
            description: 'Booking created',
            content: { 'application/json': { schema: CreatedBookingSchema } },
          },
          '400': errorResponse('Request body is not valid JSON'),
          '401': errorResponse('Missing, malformed, or revoked API key'),
          '422': errorResponse('Validation failed; `error.message` lists the offending fields'),
          '429': errorResponse('Rate limit exceeded (reserved, not yet enforced)'),
        },
      },
    },
  },
});
