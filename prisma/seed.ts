import { PrismaClient } from "@prisma/client";
const db = new PrismaClient();
async function main() {
  for (const id of [1, 2, 3]) {
    await db.service.upsert({ where: { id }, update: {}, create: { id, name: `Service ${id}` } });
    await db.allocationState.upsert({ where: { serviceId: id }, update: {}, create: { serviceId: id } });
  }
  for (let id = 1; id <= 8; id++) {
    const services = { connect: [{ id: id <= 4 ? 1 : 2 }, { id: 3 }] };
    await db.provider.upsert({ where: { id }, update: {}, create: { id, name: `Provider ${id}`, services } });
  }
}
main().finally(() => db.$disconnect());
