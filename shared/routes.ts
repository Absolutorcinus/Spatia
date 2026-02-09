import { z } from 'zod';
import { insertRoomSchema, insertItemSchema, rooms, items, layoutProposals } from './schema';

// ============================================
// SHARED ERROR SCHEMAS
// ============================================
export const errorSchemas = {
  validation: z.object({
    message: z.string(),
    field: z.string().optional(),
  }),
  notFound: z.object({
    message: z.string(),
  }),
  internal: z.object({
    message: z.string(),
  }),
};

// ============================================
// API CONTRACT
// ============================================
export const api = {
  rooms: {
    create: {
      method: 'POST' as const,
      path: '/api/rooms',
      input: insertRoomSchema,
      responses: {
        201: z.custom<typeof rooms.$inferSelect>(),
        400: errorSchemas.validation,
      },
    },
    get: {
      method: 'GET' as const,
      path: '/api/rooms/:id',
      responses: {
        200: z.custom<typeof rooms.$inferSelect & { items: (typeof items.$inferSelect)[] }>(),
        404: errorSchemas.notFound,
      },
    },
    list: {
        method: 'GET' as const,
        path: '/api/rooms',
        responses: {
            200: z.array(z.custom<typeof rooms.$inferSelect>()),
        }
    }
  },
  items: {
    create: {
      method: 'POST' as const,
      path: '/api/rooms/:roomId/items',
      input: insertItemSchema,
      responses: {
        201: z.custom<typeof items.$inferSelect>(),
        400: errorSchemas.validation,
      },
    },
    list: {
      method: 'GET' as const,
      path: '/api/rooms/:roomId/items',
      responses: {
        200: z.array(z.custom<typeof items.$inferSelect>()),
      },
    },
  },
  proposals: {
    generate: {
      method: 'POST' as const,
      path: '/api/rooms/:roomId/proposals',
      input: z.object({
        type: z.enum(["rearrange", "swap", "redesign"]),
        preferences: z.object({
          style: z.string().optional(),
          budget: z.number().optional(),
          mood: z.string().optional(),
          constraints: z.array(z.string()).optional(),
          itemIdsToSwap: z.array(z.number()).optional(),
        }).optional(),
      }),
      responses: {
        201: z.custom<typeof layoutProposals.$inferSelect>(), // Returns the job/proposal immediately
        400: errorSchemas.validation,
      },
    },
    get: {
      method: 'GET' as const,
      path: '/api/proposals/:id',
      responses: {
        200: z.custom<typeof layoutProposals.$inferSelect>(),
        404: errorSchemas.notFound,
      },
    },
    list: {
      method: 'GET' as const,
      path: '/api/rooms/:roomId/proposals',
      responses: {
        200: z.array(z.custom<typeof layoutProposals.$inferSelect>()),
      },
    },
    delete: {
      method: 'DELETE' as const,
      path: '/api/proposals/:id',
      responses: {
        200: z.object({ success: z.boolean() }),
        404: errorSchemas.notFound,
      },
    }
  },
};

// ============================================
// REQUIRED: buildUrl helper
// ============================================
export function buildUrl(path: string, params?: Record<string, string | number>): string {
  let url = path;
  if (params) {
    Object.entries(params).forEach(([key, value]) => {
      if (url.includes(`:${key}`)) {
        url = url.replace(`:${key}`, String(value));
      }
    });
  }
  return url;
}
