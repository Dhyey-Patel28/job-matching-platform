type Chat = { id: string; job: { title: string }; otherUser: { id: string; name: string } };

const slug = (text: string) =>
  text.normalize("NFKD").toLowerCase().replace(/\p{M}|['’]/gu, "").replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-|-$/g, "");

// Names given so far, so an open chat keeps its address when the other person changes their name.
const given = new Map<string, string>();

/**
 * A readable address for each chat, by match id: "marlow-pharmacy". The oldest chat keeps the
 * short name, and a second one with the same shop adds its job. `chats` is newest first.
 */
export function chatNames(chats: Chat[]) {
  const names = new Map<string, string>();
  const taken = new Set<string>();
  for (const { id, job, otherUser } of [...chats].reverse()) {
    const short = slug(otherUser.name) || "chat";
    const long = [short, slug(job.title)].filter(Boolean).join("-");
    const before = given.get(id + otherUser.id);
    let name = [before, short, long].find((n) => n && !taken.has(n));
    for (let n = 2; !name; n++) if (!taken.has(`${long}-${n}`)) name = `${long}-${n}`;
    taken.add(name);
    names.set(id, name);
    given.set(id + otherUser.id, name);
  }
  return names;
}

export const chatHref = (name: string) => `/matches?chat=${encodeURIComponent(name)}`;
