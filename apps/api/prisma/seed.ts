/**
 * Demo workshop so a recruiter can try everything in one click.
 * Login: demo@sawline.dev / Demo@12345 (owner) · operator@sawline.dev / Demo@12345 (shop floor)
 */
import { PrismaClient, Role } from '@prisma/client';
import * as bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

const KITCHEN = [
  ['Side', 720, 560, 2, true, 1, 0],
  ['Base', 764, 560, 1, false, 1, 0],
  ['Shelf', 764, 540, 2, false, 1, 0],
  ['Top rail', 764, 100, 2, false, 1, 0],
  ['Drawer side', 500, 150, 6, false, 1, 0],
] as const;
const FRONTS = [
  ['Door', 718, 397, 2, true, 2, 2],
  ['Drawer front', 718, 180, 3, true, 2, 2],
] as const;

async function main() {
  // Re-runnable: remove the previous demo first, children before parents.
  // Parts reference materials without cascade (materials are archived, never deleted by the app),
  // so projects (→ parts, plans, pieces) must go before the workshop (→ materials, offcuts, users).
  const old = await prisma.workshop.findMany({ where: { name: 'Demo Woodworks' }, select: { id: true } });
  const ids = old.map((w) => w.id);
  await prisma.$transaction([
    prisma.user.deleteMany({ where: { email: { in: ['demo@sawline.dev', 'operator@sawline.dev'] } } }),
    prisma.project.deleteMany({ where: { workshopId: { in: ids } } }),
    prisma.workshop.deleteMany({ where: { id: { in: ids } } }),
  ]);

  const password = await bcrypt.hash('Demo@12345', 12);
  const workshop = await prisma.workshop.create({
    data: {
      name: 'Demo Woodworks',
      currency: 'USD',
      users: {
        create: [
          { email: 'demo@sawline.dev', name: 'Demo Owner', role: Role.OWNER, passwordHash: password },
          { email: 'operator@sawline.dev', name: 'Demo Operator', role: Role.OPERATOR, passwordHash: password },
        ],
      },
    },
  });

  const white = await prisma.material.create({
    data: { workshopId: workshop.id, name: 'MDF White', thicknessMm: 18, sheetWidth: 2750, sheetHeight: 1850, pricePerSheet: 85 },
  });
  const oak = await prisma.material.create({
    data: { workshopId: workshop.id, name: 'MDF Oak', thicknessMm: 18, sheetWidth: 2750, sheetHeight: 1850, hasGrain: true, pricePerSheet: 120 },
  });
  await prisma.material.create({
    data: { workshopId: workshop.id, name: 'MDF Back', thicknessMm: 6, sheetWidth: 2750, sheetHeight: 1850, pricePerSheet: 32 },
  });

  // Offcuts already in the shop: the first optimization will use them.
  await prisma.offcut.createMany({
    data: [
      { workshopId: workshop.id, materialId: white.id, width: 1250, height: 820 },
      { workshopId: workshop.id, materialId: oak.id, width: 900, height: 600 },
    ],
  });

  const project = await prisma.project.create({ data: { workshopId: workshop.id, name: 'Kitchen — Souza family', customer: 'Ana Souza' } });
  const rows = [
    ...KITCHEN.map((r) => ({ r, materialId: white.id })),
    ...FRONTS.map((r) => ({ r, materialId: oak.id })),
  ];
  await prisma.part.createMany({
    data: rows.map(({ r: [label, width, height, quantity, keepGrain, edgeLong, edgeShort], materialId }, position) => ({
      projectId: project.id, materialId, label, width, height, quantity, keepGrain, edgeLong, edgeShort, position,
    })),
  });
  await prisma.project.create({ data: { workshopId: workshop.id, name: 'Wardrobe — Lima', customer: 'Carlos Lima' } });

  console.log('Seeded "Demo Woodworks". Login: demo@sawline.dev / Demo@12345');
}

main().finally(() => prisma.$disconnect());
