import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

async function resetToZero() {
  console.log('🧹 Limpiando toda la base de datos Neon PostgreSQL para dejarla en cero...');

  // 1. Eliminar datos transaccionales y de prueba
  await prisma.orderItem.deleteMany({});
  await prisma.order.deleteMany({});
  await prisma.delivery.deleteMany({});
  await prisma.cashMovement.deleteMany({});
  await prisma.cashHistory.deleteMany({});
  await prisma.cashRegister.deleteMany({});
  await prisma.purchaseOrder.deleteMany({});
  await prisma.inventoryItem.deleteMany({});
  await prisma.supplier.deleteMany({});
  await prisma.reservation.deleteMany({});
  await prisma.customer.deleteMany({});
  await prisma.recipe.deleteMany({});
  await prisma.product.deleteMany({});
  await prisma.category.deleteMany({});
  await prisma.staffShift.deleteMany({});

  console.log('✅ Pedidos, cajas, inventario, recetas, productos y categorías eliminados.');

  // 2. Limpiar usuarios y dejar únicamente al Administrador
  await prisma.user.deleteMany({
    where: {
      email: { not: 'admin@sesamo.com' }
    }
  });

  const passwordHash = await bcrypt.hash('admin123', 10);
  await prisma.user.upsert({
    where: { email: 'admin@sesamo.com' },
    update: {
      name: 'Administrador General',
      role: 'ADMINISTRADOR',
      password: passwordHash,
      pin: '1111',
      isActive: true,
      permissions: {
        canOpenCloseCash: true,
        canApplyDiscounts: true,
        canVoidItems: true,
        canAccessReports: true,
        canManageInventory: true,
        canManageStaff: true,
      }
    },
    create: {
      id: '1',
      name: 'Administrador General',
      email: 'admin@sesamo.com',
      role: 'ADMINISTRADOR',
      password: passwordHash,
      pin: '1111',
      isActive: true,
      permissions: {
        canOpenCloseCash: true,
        canApplyDiscounts: true,
        canVoidItems: true,
        canAccessReports: true,
        canManageInventory: true,
        canManageStaff: true,
      }
    }
  });
  console.log('✅ Usuario Administrador configurado (admin@sesamo.com / admin123).');

  // 3. Resetear Mesas: 10 mesas limpias en Salón Principal, todas DISPONIBLES
  await prisma.table.deleteMany({});
  const initialTables = Array.from({ length: 10 }, (_, i) => ({
    number: i + 1,
    capacity: i === 0 ? 2 : (i >= 8 ? 6 : 4),
    location: 'Salón Principal',
    status: 'DISPONIBLE',
    currentOrderId: null,
    currentWaiterId: null,
    currentWaiterName: null,
    timeOccupied: null,
  }));

  for (const t of initialTables) {
    await prisma.table.create({ data: t });
  }
  console.log('✅ 10 mesas limpias y disponibles en Salón Principal.');

  // 4. Configuración del sistema
  const existingSetting = await prisma.systemSetting.findFirst();
  if (existingSetting) {
    await prisma.systemSetting.update({
      where: { id: existingSetting.id },
      data: {
        storeName: 'Sésamo',
        address: 'Restrepo',
        currency: 'COP',
      }
    });
  } else {
    await prisma.systemSetting.create({
      data: {
        storeName: 'Sésamo',
        address: 'Restrepo',
        currency: 'COP',
        taxType: 'EXENTO',
        taxRate: 0,
        defaultTipPercentage: 10,
        ticketFooter: '¡Gracias por su visita!',
      }
    });
  }
  console.log('✅ Configuración de tienda en orden.');

  console.log('🎉 BASE DE DATOS COMPLETAMENTE EN CERO Y LISTA PARA USO REAL.');
}

resetToZero()
  .catch((e) => {
    console.error('Error al resetear base de datos:', e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
