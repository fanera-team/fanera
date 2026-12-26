import { z } from 'zod';

export const collabDocChannel = (boardId: string) => `collab:doc:${boardId}`;

/** Правка от другого инстанса, `from` — его id. Публикация будет в #90. */
const collabDocMessageSchema = z.object({
  type: z.literal('update'),
  from: z.string(),
  update: z.base64(),
});

export type CollabDocMessage = z.infer<typeof collabDocMessageSchema>;

export function parseCollabDocUpdate(message: string): Uint8Array {
  const { update } = collabDocMessageSchema.parse(JSON.parse(message));
  return Uint8Array.from(Buffer.from(update, 'base64'));
}
