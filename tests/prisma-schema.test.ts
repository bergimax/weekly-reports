import { describe, expect, it } from "vitest";
import { PrismaClient } from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";

const skip = !process.env.DATABASE_URL;

describe.skipIf(skip)("prisma schema", () => {
  it("connects and can query through the generated client", async () => {
    const adapter = new PrismaPg({ connectionString: process.env.DATABASE_URL });
    const prisma = new PrismaClient({ adapter });
    try {
      const users = await prisma.user.findMany();
      expect(users).toEqual([]);
    } finally {
      await prisma.$disconnect();
    }
  });
});
