import { z } from "zod";

const text = (max: number) =>
  z
    .string()
    .max(max)
    .refine(
      (value) => !value.includes("\0") && !/[\uD800-\uDFFF]/u.test(value),
      "Invalid text.",
    )
    .trim();
const url = text(2048).pipe(
  z.union([z.literal(""), z.url({ protocol: /^https?$/ })], {
    error: "Enter a valid http or https URL.",
  }),
);
const pay = z.number().positive().max(10_000_000).nullable();
const payPer = z.enum(["hour", "year"]).nullable();
export const mode = z.enum(["candidate", "employer", "both"]);
export const emailRequest = z.strictObject({
  email: text(254).toLowerCase().pipe(z.email()),
});
const password = z
  .string()
  .min(8)
  .max(72)
  .refine(
    (value) => Buffer.byteLength(value) <= 72,
    "Use at most 72 bytes for the password.",
  );
export const registration = emailRequest.extend({
  password,
  profileMode: mode.default("candidate"),
});
// Continue accepting existing credentials created before the bcrypt byte limit was enforced.
export const login = emailRequest.extend({
  password: z.string().min(1).max(1024),
  remember: z.boolean().optional(),
});
export const visit = z.strictObject({ as: z.enum(["candidate", "employer"]) });
export const verification = z.strictObject({
  token: z
    .string()
    .regex(/^[a-f0-9]{64}$/, "Invalid link. Request a new email."),
});
export const reset = verification.extend({ password });
// The current password may predate today's rules, so only its size is checked.
const currentPassword = z.string().min(1).max(1024);
export const changePassword = z.strictObject({
  currentPassword,
  newPassword: password,
});
export const deleteAccount = z.strictObject({ password: currentPassword });
export const person = z.strictObject({ userId: z.uuid() });
export const report = z.strictObject({
  targetType: z.enum(["user", "job", "message"]),
  targetId: z.uuid(),
  reason: z.enum([
    "spam",
    "scam",
    "harassment",
    "discrimination",
    "fake",
    "inappropriate",
    "other",
  ]),
  note: text(2000).optional(),
});
export const profile = z.strictObject({
  profileMode: mode,
  candidate: z
    .strictObject({
      fullName: text(120),
      headline: text(200),
      location: text(160),
      interests: text(2000),
      resumeUrl: url,
      about: text(600),
      pastWork: text(600),
      availability: text(160),
      payMin: pay,
      payPer,
      openToWork: z.boolean(),
    })
    .partial()
    .nullish(),
  employer: z
    .strictObject({
      companyName: text(120),
      roleTitle: text(120),
      location: text(160),
      hiringFor: text(2000),
      website: url,
      isHiring: z.boolean(),
    })
    .partial()
    .nullish(),
});
const tags = z
  .union([
    text(1500).transform((s) =>
      s
        .split(",")
        .map((t) => t.trim())
        .filter(Boolean),
    ),
    z.array(text(60)),
  ])
  .pipe(z.array(text(60).min(1)).max(25));
const job = z.strictObject({
  title: text(160).min(1),
  description: text(12000),
  location: text(160),
  employmentType: z.enum(["Full-time", "Part-time", "Contract", "Internship"]),
  remoteType: z.enum(["Remote", "Hybrid", "On-site"]),
  payMin: pay,
  payMax: pay,
  payPer,
  schedule: text(160),
  startDate: text(80),
  experience: text(160),
  benefits: text(400),
  tags,
  isPublic: z.boolean(),
  status: z.enum(["draft", "open", "closed"]),
});
// Pay is one fact in three fields, so they are always saved together.
const payFits = (data: { payMin?: number | null; payMax?: number | null; payPer?: string | null }) => {
  const { payMin, payMax, payPer } = data;
  if (payMin === undefined && payMax === undefined && payPer === undefined) return true;
  if (payMin === undefined || payMax === undefined || payPer === undefined) return false;
  if (payMin === null) return payMax === null;
  return payPer !== null && (payMax === null || payMax >= payMin);
};
const payError = "Check the pay: the highest figure can’t be below the lowest.";
export const createJob = job
  .partial()
  .extend({
    title: job.shape.title,
    description: job.shape.description.default(""),
    tags: tags.default([]),
  })
  .refine(payFits, payError);
export const editJob = job
  .partial()
  .extend({ jobId: z.uuid() })
  .refine((data) => Object.keys(data).length > 1, "Specify a field to update.")
  .refine(payFits, payError);
export const swipe = z.strictObject({
  targetType: z.enum(["job", "candidate"]),
  targetId: z.uuid(),
  direction: z.enum(["left", "right"]),
});
export const thread = z.strictObject({
  matchId: z.uuid().optional(),
  conversationId: z.uuid().optional(),
});
export const hasThread = (data: z.infer<typeof thread>) =>
  Boolean(data.matchId || data.conversationId);
export const sendMessage = thread
  .extend({
    message: text(4000).min(1).optional(),
    invite: z.strictObject({ when: text(160).min(1), link: url }).optional(),
  })
  .refine(hasThread, "Provide a conversation or match ID.")
  .refine(
    (data) => Boolean(data.message) !== Boolean(data.invite),
    "Send either a message or an invitation.",
  );
