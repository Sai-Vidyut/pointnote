import * as z from "zod/v4";

const time = z.number().min(0).max(24 * 60 * 60 * 1000);
const size = z.number().min(-1e6).max(1e6);

const base = {
  startMs: time,
  path: z.string().startsWith("/").max(2000),
  target: z.object({
    selector: z.string().max(4000),
    tag: z.string().max(100),
    role: z.string().max(100).nullable(),
    label: z.string().max(100).nullable(),
    rect: z.object({ x: size, y: size, width: size, height: size }),
  }),
};

/** What the server accepts from the page. Unknown fields are dropped. */
export const sessionSchema = z.object({
  events: z
    .array(
      z.discriminatedUnion("type", [
        z.object({ type: z.literal("click"), ...base }),
        z.object({ type: z.literal("hover"), endMs: time, ...base }),
      ]),
    )
    .max(10_000),
  remarks: z.array(z.object({ text: z.string().min(1).max(5000), startMs: time, endMs: time })).max(500),
});

export type SessionInput = z.infer<typeof sessionSchema>;
