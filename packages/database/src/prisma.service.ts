import { PrismaClient } from '@prisma/client';

export class PrismaService extends PrismaClient {
  async healthcheck(): Promise<boolean> {
    await this.$queryRaw`SELECT 1`;
    return true;
  }
}

export async function withPrisma<T>(
  callback: (client: PrismaService) => Promise<T>,
): Promise<T> {
  const client = new PrismaService();

  try {
    return await callback(client);
  } finally {
    await client.$disconnect();
  }
}
