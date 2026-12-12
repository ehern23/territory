import { z } from "zod";
export const handoff = z
  .object({
    promise: z.string().trim().min(1).max(400),
    due: z.iso.date(),
    owner: z.enum(["SDR", "AE"]),
    done: z.boolean(),
  })
  .strict();
export type Handoff = z.infer<typeof handoff>;
export type Revision = Handoff & { version: number; by: "SDR" | "AE"; at: string };
export type Workspace = { role: "SDR" | "AE"; history: Revision[]; invite?: string; token?: string };
export const request = z
  .object({
    scope: z.string().min(1).max(600),
    op: z.enum(["start", "read", "save", "invite", "revoke", "delete"]),
    token: z
      .string()
      .regex(/^[a-f0-9]{32}\.[a-f0-9]{64}$/)
      .optional(),
    version: z.int().nonnegative().optional(),
    edit: handoff.optional(),
    nonce: z.uuid().optional(),
  })
  .strict();
export type Command = z.infer<typeof request>;
