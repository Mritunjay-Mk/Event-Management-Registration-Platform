import { nanoid } from "nanoid";
import slugifyModule from "slugify";
import { Event } from "../models/Event.js";

const slugify =
  typeof slugifyModule === "function"
    ? slugifyModule
    : (slugifyModule as unknown as { default: typeof slugifyModule }).default;

export async function generateUniqueEventSlug(
  name: string,
  excludeEventId?: string
): Promise<string> {
  const baseSlug =
    slugify(name, { lower: true, strict: true, trim: true }) || "event";

  let candidate = baseSlug;
  let attempts = 0;

  while (attempts < 10) {
    const query: Record<string, unknown> = { slug: candidate };
    if (excludeEventId) {
      query._id = { $ne: excludeEventId };
    }

    const exists = await Event.exists(query);
    if (!exists) {
      return candidate;
    }

    candidate = `${baseSlug}-${nanoid(6).toLowerCase()}`;
    attempts += 1;
  }

  return `${baseSlug}-${nanoid(10).toLowerCase()}`;
}
