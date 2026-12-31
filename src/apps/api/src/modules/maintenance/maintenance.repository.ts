import { getPrisma } from '../../infra/prisma/index.js';

export interface MaintenancePrismaData {
  type: string;
  title: string;
  odometerKm: number | null;
  performedAt: Date | null;
  dueAt: Date | null;
  dueOdometerKm: number | null;
  costYuan: number | null;
  note: string | null;
}

export async function listRecords(carId: number) {
  return getPrisma().maintenanceRecord.findMany({
    where: { carId },
    orderBy: [{ id: 'desc' }],
  });
}

export async function insertRecord(carId: number, data: MaintenancePrismaData) {
  return getPrisma().maintenanceRecord.create({ data: { carId, ...data } });
}

export async function updateRecord(id: number, carId: number, data: MaintenancePrismaData) {
  const result = await getPrisma().maintenanceRecord.updateMany({
    where: { id, carId },
    data,
  });
  if (result.count === 0) return null;
  return getPrisma().maintenanceRecord.findFirst({ where: { id, carId } });
}

export async function deleteRecord(id: number, carId: number): Promise<number> {
  const result = await getPrisma().maintenanceRecord.deleteMany({ where: { id, carId } });
  return result.count;
}
