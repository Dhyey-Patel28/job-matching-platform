import { PrismaClient } from "@prisma/client";

const url = new URL(process.env.DATABASE_URL || "about:blank");
if (
  process.env.NODE_ENV === "production" ||
  !["postgres:", "postgresql:"].includes(url.protocol) ||
  !["localhost", "127.0.0.1"].includes(url.hostname) ||
  url.searchParams.has("host")
) {
  throw new Error(
    "Local seed requires an explicit loopback Postgres URL outside production.",
  );
}

const sampleJobs = [
  {
    id: "j1",
    title: "Frontend Engineer",
    company: "Acme",
    location: "Remote (US)",
    tags: ["React", "TypeScript", "Next.js", "Tailwind", "Design System"],
    summary: "Own the app shell and design system for a fast-moving product.",
    employmentType: "Full-time",
  },
  {
    id: "j2",
    title: "Fullstack Developer",
    company: "Globex",
    location: "NYC, NY (Hybrid)",
    tags: ["Node.js", "React", "TypeScript", "Postgres", "GraphQL"],
    summary: "Ship subscription flows across Node APIs and modern React UI.",
    employmentType: "Full-time",
  },
  {
    id: "j3",
    title: "React Native Engineer",
    company: "Trident Mobile",
    location: "Austin, TX (Hybrid)",
    tags: ["React Native", "TypeScript", "iOS", "Android"],
    summary: "Lead a cross-platform app rewrite with modern RN architecture.",
    employmentType: "Full-time",
  },
  {
    id: "j4",
    title: "Product Designer",
    company: "PixelCraft",
    location: "Remote",
    tags: ["Figma", "Design Systems", "Prototyping", "User Research"],
    summary: "Design delightful flows and components that scale across apps.",
    employmentType: "Contract",
  },
  {
    id: "j5",
    title: "Backend Engineer",
    company: "Nimbus Health",
    location: "Remote (US)",
    tags: ["Node.js", "Postgres", "Prisma", "gRPC", "AWS"],
    summary: "Build secure clinical data pipelines and resilient services.",
    employmentType: "Full-time",
  },
  {
    id: "j6",
    title: "Data Engineer",
    company: "Wayfinder Labs",
    location: "Remote",
    tags: ["Python", "Airflow", "dbt", "Snowflake", "SQL"],
    summary: "Model experimentation data and ship reliable ELT with Airflow.",
    employmentType: "Full-time",
  },
  {
    id: "j7",
    title: "SRE / DevOps",
    company: "Skyport",
    location: "Seattle, WA",
    tags: ["AWS", "Kubernetes", "Terraform", "Observability", "Prometheus"],
    summary: "Harden multi-region infra and own observability end-to-end.",
    employmentType: "Full-time",
  },
  {
    id: "j8",
    title: "Machine Learning Engineer",
    company: "VectorAI",
    location: "San Francisco, CA (Hybrid)",
    tags: ["PyTorch", "LLMs", "Retrieval", "Embeddings", "Python"],
    summary: "Ship RAG features and fine-tune lightweight inference models.",
    employmentType: "Full-time",
  },
  {
    id: "j9",
    title: "QA Automation Engineer",
    company: "ZenCart",
    location: "Remote",
    tags: ["Playwright", "Cypress", "TypeScript", "CI/CD"],
    summary: "Build robust e2e suites and raise product quality bars.",
    employmentType: "Full-time",
  },
  {
    id: "j10",
    title: "UX Researcher",
    company: "Aurora EdTech",
    location: "Boston, MA",
    tags: ["Research", "Usability", "Synthesis", "Interviewing"],
    summary: "Plan and run studies that inform roadmap for student tools.",
    employmentType: "Full-time",
  },
  {
    id: "j11",
    title: "Junior Frontend Engineer",
    company: "Hummingbird",
    location: "Remote",
    tags: ["React", "TypeScript", "CSS", "REST"],
    summary: "Fix UI bugs, ship small features, and learn best practices.",
    employmentType: "Internship",
  },
  {
    id: "j12",
    title: "Platform Engineer",
    company: "Axiom Cloud",
    location: "Remote",
    tags: ["Node.js", "Kubernetes", "API Gateways", "gRPC", "TypeScript"],
    summary: "Evolve platform primitives and developer experience at scale.",
    employmentType: "Full-time",
  },
  {
    id: "j13",
    title: "Security Engineer",
    company: "Northwind Bank",
    location: "Chicago, IL (Hybrid)",
    tags: ["AppSec", "Threat Modeling", "Node.js", "AWS", "SIEM"],
    summary: "Own application security reviews and harden CI/CD pipelines.",
    employmentType: "Full-time",
  },
  {
    id: "j14",
    title: "Go Backend Engineer",
    company: "Harbor Logistics",
    location: "Remote (AMER)",
    tags: ["Go", "Postgres", "Kafka", "Kubernetes"],
    summary: "Build event-driven services for real-time shipment tracking.",
    employmentType: "Full-time",
  },
  {
    id: "j15",
    title: "Product Manager",
    company: "Mosaic Commerce",
    location: "Remote",
    tags: ["Roadmaps", "Analytics", "Experimentation", "eCommerce"],
    summary: "Lead a cross-functional squad and drive conversion improvements.",
    employmentType: "Full-time",
  },
  {
    id: "j16",
    title: "Data Analyst",
    company: "Pioneer Robotics",
    location: "Denver, CO (Hybrid)",
    tags: ["SQL", "Python", "Tableau", "Statistics"],
    summary: "Turn telemetry data into insights that inform hardware design.",
    employmentType: "Full-time",
  },
];

const sampleEmployers = [
  {
    id: "e1",
    name: "Wayfinder Labs",
    industry: "Internet",
    location: "Remote",
    website: "https://example.com",
  },
  {
    id: "e2",
    name: "Nimbus Health",
    industry: "Healthcare",
    location: "Austin, TX",
  },
  {
    id: "e3",
    name: "Trident Mobile",
    industry: "Consumer Apps",
    location: "Austin, TX",
  },
  {
    id: "e4",
    name: "VectorAI",
    industry: "AI/ML",
    location: "San Francisco, CA",
  },
  {
    id: "e5",
    name: "Skyport",
    industry: "Infrastructure",
    location: "Seattle, WA",
  },
  {
    id: "e6",
    name: "Aurora EdTech",
    industry: "Education",
    location: "Boston, MA",
  },
  {
    id: "e7",
    name: "Hummingbird",
    industry: "SaaS",
    location: "Remote",
  },
  {
    id: "e8",
    name: "Axiom Cloud",
    industry: "Developer Platform",
    location: "Remote",
  },
  {
    id: "e9",
    name: "Northwind Bank",
    industry: "Fintech",
    location: "Chicago, IL (Hybrid)",
    website: "https://northwind.example",
  },
  {
    id: "e10",
    name: "Pioneer Robotics",
    industry: "Hardware/Robotics",
    location: "Denver, CO",
  },
  {
    id: "e11",
    name: "Harbor Logistics",
    industry: "Logistics",
    location: "Remote (AMER)",
  },
  {
    id: "e12",
    name: "Mosaic Commerce",
    industry: "eCommerce",
    location: "Remote",
  },
];

const prisma = new PrismaClient({ datasourceUrl: url.href });
try {
  for (const [i, job] of sampleJobs.entries()) {
    const employer = sampleEmployers.find((p) => p.name === job.company);
    const suffix = String(i + 1).padStart(12, "0");
    const userId = "00000000-0000-4000-8000-" + suffix;
    const id = "00000000-0000-4000-9000-" + suffix;
    await prisma.user.upsert({
      where: { id: userId },
      update: {},
      create: {
        id: userId,
        email: job.id + "@example.invalid",
        passwordHash: "disabled",
        emailVerified: true,
        profileMode: "employer",
        role: "recruiter",
        employerProfile: {
          create: {
            companyName: job.company,
            location: employer?.location ?? job.location,
            hiringFor: employer?.industry,
            website: employer?.website,
          },
        },
      },
    });
    await prisma.job.upsert({
      where: { id },
      update: {},
      create: {
        id,
        employerUserId: userId,
        title: job.title,
        location: job.location,
        description: job.summary,
        tags: job.tags,
        employmentType: job.employmentType,
      },
    });
  }
} finally {
  await prisma.$disconnect();
}
