import { z } from 'zod';

import { ITEM_KINDS } from '../constants';

export const extractedItemSchema = z.object({
  kind: z.enum([
    'deadline',
    'event',
    'payment',
    'return',
    'renewal',
    'followup',
    'promise',
    'errand',
    'read_later',
  ]),
  title: z.string().min(1).max(160),
  due_at: z.string().nullable(),
  ends_at: z.string().nullable().optional(),
  location: z.string().max(200).nullable().optional(),
  amount_cents: z.number().int().min(0).max(100_000_000).nullable().optional(),
  person_name: z.string().max(80).nullable().optional(),
  notes: z.string().max(600).nullable().optional(),
  confidence: z.number().min(0).max(1),
  effort_minutes: z.number().int().min(5).max(1440).nullable().optional(),
});

export const extractionResponseSchema = z.object({
  items: z.array(extractedItemSchema),
});

export type ExtractionResponse = z.infer<typeof extractionResponseSchema>;

/** JSON schema sent to the model provider for structured output. */
export const RESPONSE_JSON_SCHEMA = {
  type: 'object',
  properties: {
    items: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          kind: { type: 'string', enum: ITEM_KINDS },
          title: {
            type: 'string',
            description: 'Short plain title, 12 words or fewer.',
          },
          due_at: {
            type: ['string', 'null'],
            description:
              'ISO 8601 date or timestamp with the user timezone offset. Date-only obligations use 09:00 local time.',
          },
          ends_at: {
            type: ['string', 'null'],
            description: 'ISO 8601 end time for events with a known end, else null.',
          },
          location: { type: ['string', 'null'] },
          amount_cents: {
            type: ['integer', 'null'],
            description: 'Amount in cents for payments, else null.',
          },
          person_name: {
            type: ['string', 'null'],
            description: 'Person involved for follow-ups and promises, else null.',
          },
          notes: { type: ['string', 'null'] },
          confidence: {
            type: 'number',
            description: 'How sure you are this item is real and the date is right, from 0 to 1.',
          },
          effort_minutes: {
            type: ['integer', 'null'],
            description: 'Suggested work effort in minutes, or null.',
          },
        },
        required: ['kind', 'title', 'due_at', 'confidence'],
        additionalProperties: false,
      },
    },
  },
  required: ['items'],
  additionalProperties: false,
} as const;
