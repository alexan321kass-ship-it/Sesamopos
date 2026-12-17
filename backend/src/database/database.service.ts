import { Injectable, OnModuleInit, Logger } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { promises as fs } from 'fs';
import * as path from 'path';
import * as fsSync from 'fs';
import { hashPassword, isPasswordHashed } from '../common/utils/hash.util.js';
import { getColombiaDateStr, parseDateOrTimestamp } from '../common/utils/time.util.js';

@Injectable()
export class DatabaseService implements OnModuleInit {
  private readonly logger = new Logger(DatabaseService.name);

  constructor(private readonly prisma: PrismaService) {}

  private get dbJsonPath(): string {
    const cwd = process.cwd();
    if (fsSync.existsSync(path.resolve(cwd, 'database.json'))) {
      return path.resolve(cwd, 'database.json');
    }
    if (fsSync.existsSync(path.resolve(cwd, 'backend', 'database.json'))) {
      return path.resolve(cwd, 'backend', 'database.json');
    }
    return path.resolve(cwd, 'database.json');
  }

  async onModuleInit() {
    try {
      // Asegurar columnas aditivas nuevas en PostgreSQL antes de cualquier consulta
      await this.ensureSchemaColumns();
      const userCount = await this.prisma.user.count();
      const productCount = await this.prisma.product.count();
      this.logger.log(`🐘 Conectado a PostgreSQL en sesamo DB (${userCount} usuarios, ${productCount} productos registrados).`);
      if (userCount === 0) {
        this.logger.log('🌱 Inicializando usuario administrador por defecto...');
        await this.seedDefaultAdmin();
      }
      await this.upgradePlainTextPasswords();
    } catch (err: any) {
      this.logger.warn(`⚠️ Error conectando a PostgreSQL en onModuleInit: ${err?.message}`);
    }
  }

  private async ensureSchemaColumns() {
    const statements = [
      `ALTER TABLE "Product" ADD COLUMN IF NOT EXISTS "productType" TEXT DEFAULT 'RESTAURANTE'`,
      `ALTER TABLE "Product" ADD COLUMN IF NOT EXISTS "modifiers" JSONB`,
      `ALTER TABLE "Order" ADD COLUMN IF NOT EXISTS "tip" DOUBLE PRECISION DEFAULT 0`,
      `ALTER TABLE "Order" ADD COLUMN IF NOT EXISTS "cashReceived" DOUBLE PRECISION`,
      `ALTER TABLE "Order" ADD COLUMN IF NOT EXISTS "changeGiven" DOUBLE PRECISION`,
      `ALTER TABLE "Order" ADD COLUMN IF NOT EXISTS "mixedPayments" JSONB`,
      `ALTER TABLE "Order" ADD COLUMN IF NOT EXISTS "customerDocument" TEXT`,
      `ALTER TABLE "Delivery" ADD COLUMN IF NOT EXISTS "deliveryRiderId" TEXT`,
      `ALTER TABLE "Delivery" ADD COLUMN IF NOT EXISTS "deliveryAddress" TEXT`,
      `ALTER TABLE "Delivery" ADD COLUMN IF NOT EXISTS "deliveredAt" DOUBLE PRECISION`,
      `ALTER TABLE "Delivery" ADD COLUMN IF NOT EXISTS "isSettled" BOOLEAN NOT NULL DEFAULT false`,
      `ALTER TABLE "SystemSetting" ADD COLUMN IF NOT EXISTS "ticketPaperWidth" TEXT DEFAULT '58mm'`,
      `ALTER TABLE "SystemSetting" ADD COLUMN IF NOT EXISTS "ticketShowLogo" BOOLEAN DEFAULT true`,
    ];
    for (const sql of statements) {
      await this.prisma.$executeRawUnsafe(sql).catch((err) => {
        this.logger.warn(`Schema column check skipped (${sql.slice(0, 48)}...): ${err?.message}`);
      });
    }
  }

  private async seedDefaultAdmin() {
    try {
      const hashedPassword = await hashPassword('password123');
      await this.prisma.user.upsert({
        where: { email: 'admin@sesamo.com' },
        update: {},
        create: {
          id: '1',
          name: 'Administrador General',
          email: 'admin@sesamo.com',
          password: hashedPassword,
          role: 'ADMINISTRADOR',
          isActive: true,
          phone: '+57 300 000 0001',
          documentId: '1000000001',
          pin: '1111',
          shiftStatus: 'EN_TURNO',
          assignedArea: 'Dirección General',
          permissions: {
            canOpenCloseCash: true,
            canApplyDiscounts: true,
            canVoidItems: true,
            canAccessReports: true,
            canManageInventory: true,
            canManageStaff: true,
          },
          stats: { ordersServed: 0, salesVolume: 0, tipsAccumulated: 0, rating: 5.0 },
        },
      });
      this.logger.log('✅ Usuario Administrador inicializado exitosamente.');
    } catch (e: any) {
      this.logger.warn(`Error inicializando admin por defecto: ${e?.message}`);
    }
  }

  private async upgradePlainTextPasswords() {
    try {
      const users = await this.prisma.user.findMany();
      for (const u of users) {
        if (u.password && !isPasswordHashed(u.password)) {
          const hashed = await hashPassword(u.password);
          await this.prisma.user.update({
            where: { id: u.id },
            data: { password: hashed },
          });
          this.logger.log(`🔒 Contraseña del usuario ${u.email} actualizada a hash seguro.`);
        }
      }
    } catch (err: any) {
      this.logger.warn(`Error al verificar hashes de contraseñas: ${err?.message}`);
    }
  }

  private async seedFromDatabaseJson() {
    try {
      if (!fsSync.existsSync(this.dbJsonPath)) return;
      this.logger.log('🌱 Sembrando / sincronizando base de datos PostgreSQL desde database.json...');
      const raw = await fs.readFile(this.dbJsonPath, 'utf-8');
      const db = JSON.parse(raw);

      if (Array.isArray(db.users)) {
        for (const u of db.users) {
          const hashedPassword = u.password
            ? (isPasswordHashed(u.password) ? u.password : await hashPassword(u.password))
            : await hashPassword('password123');
          await this.prisma.user.upsert({
            where: { email: u.email },
            update: {
              name: u.name,
              password: hashedPassword,
              role: u.role,
              isActive: u.isActive ?? true,
              phone: u.phone ?? null,
              documentId: u.documentId ?? null,
              pin: u.pin ?? null,
              avatarUrl: u.avatarUrl ?? null,
              hireDate: u.hireDate ?? null,
              hourlyRate: u.hourlyRate !== undefined ? Number(u.hourlyRate) : null,
              shiftStatus: u.shiftStatus ?? 'FUERA_DE_TURNO',
              shiftStartTime: u.shiftStartTime ?? null,
              assignedArea: u.assignedArea ?? null,
              permissions: u.permissions ?? null,
              stats: u.stats ?? null,
            },
            create: {
              id: String(u.id),
              name: u.name,
              email: u.email,
              password: hashedPassword,
              role: u.role,
              isActive: u.isActive ?? true,
              phone: u.phone ?? null,
              documentId: u.documentId ?? null,
              pin: u.pin ?? null,
              avatarUrl: u.avatarUrl ?? null,
              hireDate: u.hireDate ?? null,
              hourlyRate: u.hourlyRate !== undefined ? Number(u.hourlyRate) : null,
              shiftStatus: u.shiftStatus ?? 'FUERA_DE_TURNO',
              shiftStartTime: u.shiftStartTime ?? null,
              assignedArea: u.assignedArea ?? null,
              permissions: u.permissions ?? null,
              stats: u.stats ?? null,
            },
          });
        }
      }

      if (Array.isArray(db.categories)) {
        for (const c of db.categories) {
          await this.prisma.category.upsert({
            where: { id: String(c.id) },
            update: { name: c.name, description: c.description ?? null, isActive: c.isActive ?? true },
            create: { id: String(c.id), name: c.name, description: c.description ?? null, isActive: c.isActive ?? true },
          });
        }
      }

      if (Array.isArray(db.products)) {
        for (const p of db.products) {
          await this.prisma.product.upsert({
            where: { id: String(p.id) },
            update: {
              sku: p.sku ?? null,
              name: p.name,
              description: p.description ?? null,
              price: Number(p.price) || 0,
              cost: p.cost ? Number(p.cost) : null,
              imageUrl: p.imageUrl ?? null,
              tags: p.tags ?? null,
              rating: p.rating ? Number(p.rating) : null,
              calories: p.calories ? String(p.calories) : null,
              isAvailable: p.isAvailable ?? true,
              isActive: p.isActive ?? true,
              categoryId: p.categoryId ? String(p.categoryId) : null,
            },
            create: {
              id: String(p.id),
              sku: p.sku ?? null,
              name: p.name,
              description: p.description ?? null,
              price: Number(p.price) || 0,
              cost: p.cost ? Number(p.cost) : null,
              imageUrl: p.imageUrl ?? null,
              tags: p.tags ?? null,
              rating: p.rating ? Number(p.rating) : null,
              calories: p.calories ? String(p.calories) : null,
              isAvailable: p.isAvailable ?? true,
              isActive: p.isActive ?? true,
              categoryId: p.categoryId ? String(p.categoryId) : null,
            },
          });
        }
      }

      if (Array.isArray(db.tables)) {
        for (const t of db.tables) {
          await this.prisma.table.upsert({
            where: { number: Number(t.number) },
            update: {
              capacity: Number(t.capacity) || 4,
              location: t.location ?? 'Salón Principal',
              status: t.status ?? 'DISPONIBLE',
              currentOrderId: t.currentOrderId ? String(t.currentOrderId) : null,
              currentWaiterId: t.currentWaiterId ? String(t.currentWaiterId) : null,
              currentWaiterName: t.currentWaiterName ?? null,
              timeOccupied: t.timeOccupied ? Number(t.timeOccupied) : null,
            },
            create: {
              id: String(t.id),
              number: Number(t.number),
              capacity: Number(t.capacity) || 4,
              location: t.location ?? 'Salón Principal',
              status: t.status ?? 'DISPONIBLE',
              currentOrderId: t.currentOrderId ? String(t.currentOrderId) : null,
              currentWaiterId: t.currentWaiterId ? String(t.currentWaiterId) : null,
              currentWaiterName: t.currentWaiterName ?? null,
              timeOccupied: t.timeOccupied ? Number(t.timeOccupied) : null,
            },
          });
        }
      }

      if (Array.isArray(db.orders)) {
        for (const o of db.orders) {
          await this.prisma.order.upsert({
            where: { id: String(o.id) },
            update: {
              orderNumber: o.orderNumber ? String(o.orderNumber) : null,
              createdAt: o.createdAt ? Number(o.createdAt) : Date.now(),
              updatedAt: o.updatedAt ? Number(o.updatedAt) : null,
              tableId: o.tableId ? String(o.tableId) : null,
              tableName: o.tableName ?? null,
              waiterId: o.waiterId ? String(o.waiterId) : null,
              waiterName: o.waiterName ?? null,
              customerName: o.customerName ?? null,
              status: o.status ?? 'CREADO',
              type: o.type ?? 'MESA',
              items: o.items ?? [],
              subtotal: Number(o.subtotal) || 0,
              discount: Number(o.discount) || 0,
              tax: Number(o.tax) || 0,
              total: Number(o.total) || 0,
              paymentMethod: o.paymentMethod ?? null,
            },
            create: {
              id: String(o.id),
              orderNumber: o.orderNumber ? String(o.orderNumber) : null,
              createdAt: o.createdAt ? Number(o.createdAt) : Date.now(),
              updatedAt: o.updatedAt ? Number(o.updatedAt) : null,
              tableId: o.tableId ? String(o.tableId) : null,
              tableName: o.tableName ?? null,
              waiterId: o.waiterId ? String(o.waiterId) : null,
              waiterName: o.waiterName ?? null,
              customerName: o.customerName ?? null,
              status: o.status ?? 'CREADO',
              type: o.type ?? 'MESA',
              items: o.items ?? [],
              subtotal: Number(o.subtotal) || 0,
              discount: Number(o.discount) || 0,
              tax: Number(o.tax) || 0,
              total: Number(o.total) || 0,
              paymentMethod: o.paymentMethod ?? null,
            },
          });
        }
      }

      if (Array.isArray(db.deliveries)) {
        for (const d of db.deliveries) {
          await this.prisma.delivery.upsert({
            where: { id: String(d.id) },
            update: {
              orderNumber: d.orderNumber ? String(d.orderNumber) : null,
              customer: d.customer ?? null,
              items: d.items ?? [],
              subtotal: Number(d.subtotal) || 0,
              deliveryFee: Number(d.deliveryFee) || 0,
              total: Number(d.total) || 0,
              paymentMethod: d.paymentMethod ?? null,
              cashGiven: d.cashGiven ? Number(d.cashGiven) : null,
              changeDue: d.changeDue ? Number(d.changeDue) : null,
              deliveryStatus: d.deliveryStatus ?? 'PENDIENTE',
              riderName: d.riderName ?? null,
              riderPhone: d.riderPhone ?? null,
              dispatchTime: d.dispatchTime ? String(d.dispatchTime) : null,
              estimatedDeliveryTime: d.estimatedDeliveryTime ? String(d.estimatedDeliveryTime) : null,
              notes: d.notes ?? null,
              createdAt: d.createdAt ? Number(d.createdAt) : Date.now(),
            },
            create: {
              id: String(d.id),
              orderNumber: d.orderNumber ? String(d.orderNumber) : null,
              customer: d.customer ?? null,
              items: d.items ?? [],
              subtotal: Number(d.subtotal) || 0,
              deliveryFee: Number(d.deliveryFee) || 0,
              total: Number(d.total) || 0,
              paymentMethod: d.paymentMethod ?? null,
              cashGiven: d.cashGiven ? Number(d.cashGiven) : null,
              changeDue: d.changeDue ? Number(d.changeDue) : null,
              deliveryStatus: d.deliveryStatus ?? 'PENDIENTE',
              riderName: d.riderName ?? null,
              riderPhone: d.riderPhone ?? null,
              dispatchTime: d.dispatchTime ? String(d.dispatchTime) : null,
              estimatedDeliveryTime: d.estimatedDeliveryTime ? String(d.estimatedDeliveryTime) : null,
              notes: d.notes ?? null,
              createdAt: d.createdAt ? Number(d.createdAt) : Date.now(),
            },
          });
        }
      }

      if (Array.isArray(db.inventory)) {
        for (const inv of db.inventory) {
          await this.prisma.inventoryItem.upsert({
            where: { id: String(inv.id) },
            update: {
              sku: inv.sku ?? null,
              code: inv.code ?? null,
              name: inv.name,
              category: inv.category ?? null,
              currentStock: Number(inv.currentStock) || 0,
              minStock: Number(inv.minStock) || 0,
              maxStock: inv.maxStock ? Number(inv.maxStock) : null,
              unit: inv.unit ?? 'unid',
              costPerUnit: Number(inv.costPerUnit || inv.unitCost) || 0,
              unitCost: Number(inv.unitCost || inv.costPerUnit) || 0,
              supplier: inv.supplier ?? null,
              isActive: inv.isActive ?? true,
            },
            create: {
              id: String(inv.id),
              sku: inv.sku ?? null,
              code: inv.code ?? null,
              name: inv.name,
              category: inv.category ?? null,
              currentStock: Number(inv.currentStock) || 0,
              minStock: Number(inv.minStock) || 0,
              maxStock: inv.maxStock ? Number(inv.maxStock) : null,
              unit: inv.unit ?? 'unid',
              costPerUnit: Number(inv.costPerUnit || inv.unitCost) || 0,
              unitCost: Number(inv.unitCost || inv.costPerUnit) || 0,
              supplier: inv.supplier ?? null,
              isActive: inv.isActive ?? true,
            },
          });
        }
      }

      if (Array.isArray(db.reservations)) {
        for (const r of db.reservations) {
          await this.prisma.reservation.upsert({
            where: { id: String(r.id) },
            update: {
              customerName: r.customerName,
              phone: r.phone ?? null,
              pax: Number(r.pax) || 2,
              date: r.date ?? null,
              time: r.time ?? null,
              tableId: r.tableId ? String(r.tableId) : null,
              status: r.status ?? 'PENDIENTE',
              notes: r.notes ?? null,
            },
            create: {
              id: String(r.id),
              customerName: r.customerName,
              phone: r.phone ?? null,
              pax: Number(r.pax) || 2,
              date: r.date ?? null,
              time: r.time ?? null,
              tableId: r.tableId ? String(r.tableId) : null,
              status: r.status ?? 'PENDIENTE',
              notes: r.notes ?? null,
            },
          });
        }
      }

      if (Array.isArray(db.suppliers)) {
        for (const s of db.suppliers) {
          await this.prisma.supplier.upsert({
            where: { id: String(s.id) },
            update: {
              name: s.name,
              contactName: s.contactName ?? null,
              phone: s.phone ?? null,
              email: s.email ?? null,
              category: s.category ?? 'General',
              leadTimeDays: Number(s.leadTimeDays) || 1,
              isActive: s.isActive !== undefined ? Boolean(s.isActive) : true,
              address: s.address ?? null,
              taxId: s.taxId || s.nit || null,
              notes: s.notes ?? null,
            },
            create: {
              id: String(s.id),
              name: s.name,
              contactName: s.contactName ?? null,
              phone: s.phone ?? null,
              email: s.email ?? null,
              category: s.category ?? 'General',
              leadTimeDays: Number(s.leadTimeDays) || 1,
              isActive: s.isActive !== undefined ? Boolean(s.isActive) : true,
              address: s.address ?? null,
              taxId: s.taxId || s.nit || null,
              notes: s.notes ?? null,
            },
          });
        }
      }

      if (Array.isArray(db.recipes)) {
        for (const rec of db.recipes) {
          await this.prisma.recipe.upsert({
            where: { productId: String(rec.productId) },
            update: {
              productName: rec.productName || '',
              costTotal: Number(rec.costTotal) || 0,
              portionCount: Number(rec.portionCount || rec.portions) || 1,
              preparationMinutes: Number(rec.preparationMinutes || rec.preparationTimeMinutes) || 15,
              difficulty: rec.difficulty || 'MEDIA',
              station: rec.station || 'COCINA',
              steps: rec.steps || (rec.preparationInstructions ? [rec.preparationInstructions] : []),
              ingredients: rec.ingredients || [],
              wastePercentage: Number(rec.wastePercentage || rec.wasteMarginPercentage) || 0,
              lastUpdated: Number(rec.lastUpdated || rec.updatedAt) || Date.now(),
            },
            create: {
              id: String(rec.id),
              productId: String(rec.productId),
              productName: rec.productName || '',
              costTotal: Number(rec.costTotal) || 0,
              portionCount: Number(rec.portionCount || rec.portions) || 1,
              preparationMinutes: Number(rec.preparationMinutes || rec.preparationTimeMinutes) || 15,
              difficulty: rec.difficulty || 'MEDIA',
              station: rec.station || 'COCINA',
              steps: rec.steps || (rec.preparationInstructions ? [rec.preparationInstructions] : []),
              ingredients: rec.ingredients || [],
              wastePercentage: Number(rec.wastePercentage || rec.wasteMarginPercentage) || 0,
              lastUpdated: Number(rec.lastUpdated || rec.updatedAt) || Date.now(),
            },
          });
        }
      }

      if (Array.isArray(db.customers)) {
        for (const c of db.customers) {
          await this.prisma.customer.upsert({
            where: { id: String(c.id) },
            update: {
              name: c.name,
              email: c.email ?? null,
              phone: c.phone || '',
              documentId: c.documentId ?? null,
              address: c.address ?? null,
              loyaltyPoints: Number(c.loyaltyPoints) || 0,
              totalOrders: Number(c.totalOrders) || 0,
              totalSpent: Number(c.totalSpent) || 0,
              lastVisit: c.lastVisit ? Number(c.lastVisit) : null,
              notes: c.notes ?? null,
              favoriteDishes: c.favoriteDishes || [],
              tier: c.tier || 'BRONCE',
              createdAt: Number(c.createdAt) || Date.now(),
            },
            create: {
              id: String(c.id),
              name: c.name,
              email: c.email ?? null,
              phone: c.phone || '',
              documentId: c.documentId ?? null,
              address: c.address ?? null,
              loyaltyPoints: Number(c.loyaltyPoints) || 0,
              totalOrders: Number(c.totalOrders) || 0,
              totalSpent: Number(c.totalSpent) || 0,
              lastVisit: c.lastVisit ? Number(c.lastVisit) : null,
              notes: c.notes ?? null,
              favoriteDishes: c.favoriteDishes || [],
              tier: c.tier || 'BRONCE',
              createdAt: Number(c.createdAt) || Date.now(),
            },
          });
        }
      }

      this.logger.log('✅ Siembra completada exitosamente.');
    } catch (err: any) {
      this.logger.error(`Error en seed: ${err?.message}`, err?.stack);
    }
  }

  async getAll<T>(entity: string): Promise<T[]> {
    switch (entity) {
      case 'users':
        return (await this.prisma.user.findMany({ orderBy: { name: 'asc' } })) as unknown as T[];
      case 'shifts':
        return (await this.prisma.staffShift.findMany({ orderBy: { date: 'desc' } })) as unknown as T[];
      case 'categories':
        return (await this.prisma.category.findMany({ orderBy: { name: 'asc' } })) as unknown as T[];
      case 'products':
        return (await this.prisma.product.findMany({
          include: { category: true },
          orderBy: { name: 'asc' },
        })) as unknown as T[];
      case 'tables':
        return (await this.prisma.table.findMany({ orderBy: { number: 'asc' } })) as unknown as T[];
      case 'orders':
        return (await this.prisma.order.findMany({ orderBy: { createdAt: 'desc' } })) as unknown as T[];
      case 'cashRegisters':
        return (await this.prisma.cashRegister.findMany({ orderBy: { openedAt: 'desc' } })) as unknown as T[];
      case 'cashMovements':
        return (await this.prisma.cashMovement.findMany({ orderBy: { date: 'desc' } })) as unknown as T[];
      case 'cashHistory':
        return (await this.prisma.cashHistory.findMany({ orderBy: { closedAt: 'desc' } })) as unknown as T[];
      case 'deliveries': {
        const list = await this.prisma.delivery.findMany({ orderBy: { createdAt: 'desc' } });
        return list.map((d) => ({
          ...d,
          deliveryRiderName: d.riderName || undefined,
          deliveryRiderPhone: d.riderPhone || undefined,
        })) as unknown as T[];
      }
      case 'inventory':
        return (await this.prisma.inventoryItem.findMany({ orderBy: { name: 'asc' } })) as unknown as T[];
      case 'suppliers':
        return (await this.prisma.supplier.findMany({ orderBy: { name: 'asc' } })) as unknown as T[];
      case 'purchases':
        return (await this.prisma.purchaseOrder.findMany({ orderBy: { createdAt: 'desc' } })) as unknown as T[];
      case 'recipes':
        return (await this.prisma.recipe.findMany({ orderBy: { productName: 'asc' } })) as unknown as T[];
      case 'customers':
        return (await this.prisma.customer.findMany({ orderBy: { name: 'asc' } })) as unknown as T[];
      case 'reservations': {
        try {
          const list = await this.prisma.reservation.findMany();
          return list.map(r => ({
            ...r,
            customerPhone: r.phone || (r as any).customerPhone || '',
            guestCount: r.pax || (r as any).guestCount || 2,
            timeSlot: r.time || (r as any).timeSlot || '19:00',
            date: parseDateOrTimestamp(r.date || (r as any).createdAt),
            tableName: (r as any).tableName || (r.tableId ? `Mesa ${r.tableId}` : 'Sin Asignar'),
          })) as unknown as T[];
        } catch (err: any) {
          this.logger.warn(`Error en getAll(reservations): ${err?.message}`);
          return [];
        }
      }
      default:
        this.logger.warn(`Entidad desconocida en getAll: ${entity}`);
        return [];
    }
  }

  async addOne<T>(entity: string, item: any): Promise<T> {
    const id = item.id ? String(item.id) : undefined;
    switch (entity) {
      case 'users': {
        const password = item.password
          ? (isPasswordHashed(item.password) ? item.password : await hashPassword(item.password))
          : await hashPassword('password123');
        return (await this.prisma.user.create({
          data: {
            id,
            name: item.name,
            email: item.email,
            password,
            role: item.role || 'MESERO',
            isActive: item.isActive !== undefined ? Boolean(item.isActive) : true,
            phone: item.phone ?? null,
            documentId: item.documentId ?? null,
            pin: item.pin ?? null,
            avatarUrl: item.avatarUrl ?? null,
            hireDate: item.hireDate ?? null,
            hourlyRate: item.hourlyRate !== undefined ? Number(item.hourlyRate) : null,
            shiftStatus: item.shiftStatus ?? 'FUERA_DE_TURNO',
            shiftStartTime: item.shiftStartTime ?? null,
            assignedArea: item.assignedArea ?? null,
            permissions: item.permissions ?? null,
            stats: item.stats ?? null,
          },
        })) as unknown as T;
      }
      case 'shifts': {
        return (await this.prisma.staffShift.create({
          data: {
            id,
            staffId: String(item.staffId),
            staffName: item.staffName || '',
            role: item.role || '',
            date: item.date || getColombiaDateStr(),
            checkIn: item.checkIn || '',
            checkOut: item.checkOut ?? null,
            status: item.status || 'ACTIVO',
            hoursWorked: item.hoursWorked !== undefined ? Number(item.hoursWorked) : 0,
            notes: item.notes ?? null,
          },
        })) as unknown as T;
      }
      case 'categories':
        return (await this.prisma.category.create({
          data: {
            id,
            name: String(item.name || '').trim(),
            description: item.description ? String(item.description) : null,
            isActive: item.isActive !== false,
          },
        })) as unknown as T;
      case 'products': {
        const cleanProductData: any = {
          id,
          sku: item.sku ? String(item.sku) : null,
          name: String(item.name || '').trim(),
          description: item.description ? String(item.description).trim() : null,
          price: Number(item.price) || 0,
          cost: item.cost !== undefined && item.cost !== null ? Number(item.cost) : null,
          imageUrl: item.imageUrl ? String(item.imageUrl) : null,
          tags: Array.isArray(item.tags) ? item.tags : [],
          productType: item.productType === 'TIENDA' ? 'TIENDA' : 'RESTAURANTE',
          modifiers: Array.isArray(item.modifiers) ? item.modifiers : [],
          calories: item.calories ? String(item.calories) : null,
          isAvailable: item.isAvailable !== false,
          isActive: item.isActive !== false,
        };

        let matchedCategoryName = '';
        if (item.categoryId) {
          try {
            const cat = await this.prisma.category.findUnique({ where: { id: String(item.categoryId) } });
            if (cat) {
              matchedCategoryName = cat.name || '';
              cleanProductData.category = { connect: { id: cat.id } };
            }
          } catch (e) {}
        }

        const createdProduct = await this.prisma.product.create({
          data: cleanProductData,
        });

        const isStoreItem =
          item.productType === 'TIENDA' ||
          /tienda|despensa|minimarket/i.test(matchedCategoryName) ||
          (Array.isArray(cleanProductData.tags) &&
            cleanProductData.tags.some((t: any) => typeof t === 'string' && /tienda|despensa|minimarket/i.test(t)));

        // Crear automáticamente la receta en estado PENDIENTE solo para platos de Restaurante (los productos de Tienda no llevan receta)
        if (!isStoreItem) {
          try {
            await this.prisma.recipe.upsert({
              where: { productId: createdProduct.id },
              update: {
                productName: createdProduct.name,
              },
              create: {
                productId: createdProduct.id,
                productName: createdProduct.name,
                costTotal: Number(createdProduct.cost) || 0,
                portionCount: 1,
                preparationMinutes: 15,
                difficulty: 'PENDIENTE',
                station: 'COCINA',
                steps: [],
                ingredients: [],
                wastePercentage: 0,
                lastUpdated: Date.now()
              }
            });
          } catch (e) {
            console.warn('Auto pending recipe error:', e);
          }
        }

        return createdProduct as unknown as T;
      }
      case 'tables': {
        const num = Number(item.number);
        const capacity = Number(item.capacity) || 4;
        return (await this.prisma.table.create({
          data: {
            id,
            number: num,
            capacity,
            location: item.location || 'Salón Principal',
            status: item.status || 'DISPONIBLE',
            currentOrderId: item.currentOrderId ? String(item.currentOrderId) : null,
            currentWaiterId: item.currentWaiterId ? String(item.currentWaiterId) : null,
            currentWaiterName: item.currentWaiterName ?? null,
            timeOccupied: item.timeOccupied ? Number(item.timeOccupied) : null,
          },
        })) as unknown as T;
      }
      case 'orders':
        return (await this.prisma.order.create({
          data: {
            id,
            orderNumber: item.orderNumber ? String(item.orderNumber) : null,
            createdAt: item.createdAt ? Number(item.createdAt) : Date.now(),
            updatedAt: item.updatedAt ? Number(item.updatedAt) : null,
            tableId: item.tableId ? String(item.tableId) : null,
            tableName: item.tableName ?? null,
            waiterId: item.waiterId ? String(item.waiterId) : null,
            waiterName: item.waiterName ?? null,
            customerName: item.customerName ?? null,
            status: item.status ?? 'CREADO',
            type: item.type ?? 'MESA',
            items: item.items ?? [],
            subtotal: Number(item.subtotal) || 0,
            discount: Number(item.discount) || 0,
            tax: Number(item.tax) || 0,
            tip: Number(item.tip) || 0,
            total: Number(item.total) || 0,
            paymentMethod: item.paymentMethod ?? null,
            cashReceived: item.cashReceived !== undefined && item.cashReceived !== null ? Number(item.cashReceived) : null,
            changeGiven: item.changeGiven !== undefined && item.changeGiven !== null ? Number(item.changeGiven) : null,
            mixedPayments: item.mixedPayments ?? null,
            customerDocument: item.customerDocument ? String(item.customerDocument) : null,
            paidAt: item.paidAt ? Number(item.paidAt) : null,
            paidBy: item.paidBy ? String(item.paidBy) : null,
            invoiceNumber: item.invoiceNumber ? String(item.invoiceNumber) : null,
            registerId: item.registerId ? String(item.registerId) : null,
          },
        })) as unknown as T;
      case 'cashRegisters':
        return (await this.prisma.cashRegister.create({
          data: {
            id,
            name: item.name ? String(item.name) : 'Caja Principal (POS)',
            openedBy: item.openedBy ? String(item.openedBy) : 'Cajero Sésamo',
            openedAt: Number(item.openedAt) || Date.now(),
            initialAmount: Number(item.initialAmount) || 0,
            currentAmount: Number(item.currentAmount) || 0,
            isOpen: item.isOpen !== false,
            closedAt: item.closedAt ? Number(item.closedAt) : null,
            closedBy: item.closedBy ? String(item.closedBy) : null,
            countedCash: item.countedCash !== undefined && item.countedCash !== null ? Number(item.countedCash) : null,
            notes: item.notes ? String(item.notes) : null,
          },
        })) as unknown as T;
      case 'cashMovements':
        return (await this.prisma.cashMovement.create({
          data: {
            id,
            registerId: item.registerId ? String(item.registerId) : null,
            type: String(item.type || 'GASTO'),
            amount: Number(item.amount) || 0,
            reason: String(item.reason || ''),
            date: Number(item.date) || Date.now(),
          },
        })) as unknown as T;
      case 'cashHistory':
        return (await this.prisma.cashHistory.create({
          data: {
            id,
            registerId: item.registerId ? String(item.registerId) : null,
            openedBy: item.openedBy ? String(item.openedBy) : 'Cajero Sésamo',
            openedAt: Number(item.openedAt) || Date.now(),
            closedBy: item.closedBy ? String(item.closedBy) : null,
            closedAt: Number(item.closedAt) || Date.now(),
            initialAmount: Number(item.initialAmount) || 0,
            countedCash: Number(item.countedCash) || 0,
            notes: item.notes ? String(item.notes) : null,
            movements: item.movements ?? [],
            snapshot: item.snapshot ?? null,
          },
        })) as unknown as T;
      case 'deliveries':
        return (await this.prisma.delivery.create({
          data: {
            id,
            orderNumber: item.orderNumber ? String(item.orderNumber) : null,
            customer: item.customer ?? null,
            items: item.items ?? [],
            subtotal: Number(item.subtotal) || 0,
            deliveryFee: Number(item.deliveryFee) || 0,
            total: Number(item.total) || 0,
            paymentMethod: item.paymentMethod ?? null,
            cashGiven: item.cashGiven ? Number(item.cashGiven) : null,
            changeDue: item.changeDue ? Number(item.changeDue) : null,
            deliveryStatus: item.deliveryStatus || item.status || 'PENDIENTE',
            deliveryRiderId: item.deliveryRiderId ? String(item.deliveryRiderId) : null,
            riderName: item.riderName || item.deliveryRiderName || null,
            riderPhone: item.riderPhone || item.deliveryRiderPhone || null,
            deliveryAddress: item.deliveryAddress || item.customer?.address || null,
            dispatchTime: item.dispatchTime ? String(item.dispatchTime) : null,
            estimatedDeliveryTime: item.estimatedDeliveryTime ? String(item.estimatedDeliveryTime) : null,
            deliveredAt: item.deliveredAt ? Number(item.deliveredAt) : null,
            isSettled: Boolean(item.isSettled),
            notes: item.notes || item.deliveryNotes || null,
            createdAt: item.createdAt ? Number(item.createdAt) : Date.now(),
          },
        })) as unknown as T;
      case 'inventory':
        return (await this.prisma.inventoryItem.create({
          data: {
            id,
            sku: item.sku ? String(item.sku) : null,
            code: item.code ? String(item.code) : null,
            name: String(item.name || '').trim(),
            category: item.category ? String(item.category) : null,
            currentStock: Math.max(0, Number(item.currentStock) || 0),
            minStock: Math.max(0, Number(item.minStock) || 0),
            maxStock: item.maxStock !== undefined && item.maxStock !== null ? Number(item.maxStock) : null,
            unit: item.unit ? String(item.unit) : 'unid',
            costPerUnit: Number(item.costPerUnit ?? item.unitCost) || 0,
            unitCost: Number(item.unitCost ?? item.costPerUnit) || 0,
            supplier: item.supplier ? String(item.supplier) : null,
            isActive: item.isActive !== false,
          },
        })) as unknown as T;
      case 'suppliers':
        return (await this.prisma.supplier.create({
          data: {
            id,
            name: item.name,
            contactName: item.contactName ?? null,
            phone: item.phone ?? null,
            email: item.email ?? null,
            category: item.category ?? 'General',
            leadTimeDays: Number(item.leadTimeDays) || 1,
            isActive: item.isActive !== undefined ? Boolean(item.isActive) : true,
            address: item.address ?? null,
            taxId: item.taxId ?? null,
            notes: item.notes ?? null,
          },
        })) as unknown as T;
      case 'purchases':
        return (await this.prisma.purchaseOrder.create({
          data: {
            id,
            orderNumber: item.orderNumber || `OC-${Date.now().toString().slice(-6)}`,
            supplierId: String(item.supplierId || ''),
            supplierName: item.supplierName || '',
            items: item.items || [],
            subtotal: Number(item.subtotal) || 0,
            tax: Number(item.tax) || 0,
            total: Number(item.total) || 0,
            status: item.status || 'BORRADOR',
            createdAt: Number(item.createdAt) || Date.now(),
            expectedDeliveryDate: item.expectedDeliveryDate ? Number(item.expectedDeliveryDate) : null,
            receivedAt: item.receivedAt ? Number(item.receivedAt) : null,
            notes: item.notes ?? null,
            invoiceNumber: item.invoiceNumber ?? null,
          },
        })) as unknown as T;
      case 'recipes':
        return (await this.prisma.recipe.upsert({
          where: { productId: String(item.productId) },
          update: {
            productName: item.productName || '',
            costTotal: Number(item.costTotal) || 0,
            portionCount: Number(item.portionCount || item.portions) || 1,
            preparationMinutes: Number(item.preparationMinutes || item.preparationTimeMinutes) || 15,
            difficulty: item.difficulty || 'MEDIA',
            station: item.station || 'COCINA',
            steps: item.steps || (item.preparationInstructions ? [item.preparationInstructions] : []),
            ingredients: item.ingredients || [],
            wastePercentage: Number(item.wastePercentage || item.wasteMarginPercentage) || 0,
            lastUpdated: Number(item.lastUpdated || item.updatedAt) || Date.now(),
          },
          create: {
            id,
            productId: String(item.productId),
            productName: item.productName || '',
            costTotal: Number(item.costTotal) || 0,
            portionCount: Number(item.portionCount || item.portions) || 1,
            preparationMinutes: Number(item.preparationMinutes || item.preparationTimeMinutes) || 15,
            difficulty: item.difficulty || 'MEDIA',
            station: item.station || 'COCINA',
            steps: item.steps || (item.preparationInstructions ? [item.preparationInstructions] : []),
            ingredients: item.ingredients || [],
            wastePercentage: Number(item.wastePercentage || item.wasteMarginPercentage) || 0,
            lastUpdated: Number(item.lastUpdated || item.updatedAt) || Date.now(),
          },
        })) as unknown as T;
      case 'customers':
        return (await this.prisma.customer.create({
          data: {
            id,
            name: item.name,
            email: item.email ?? null,
            phone: item.phone || '',
            documentId: item.documentId ?? null,
            address: item.address ?? null,
            loyaltyPoints: Number(item.loyaltyPoints) || 0,
            totalOrders: Number(item.totalOrders) || 0,
            totalSpent: Number(item.totalSpent) || 0,
            lastVisit: item.lastVisit ? Number(item.lastVisit) : null,
            notes: item.notes ?? null,
            favoriteDishes: item.favoriteDishes || [],
            tier: item.tier || 'BRONCE',
            createdAt: Number(item.createdAt) || Date.now(),
          },
        })) as unknown as T;
      case 'reservations': {
        const customerPhone = item.customerPhone || item.phone || null;
        const guestCount = Number(item.guestCount || item.pax) || 2;
        const dateVal = item.date ? String(item.date) : null;
        const timeVal = item.timeSlot || item.time || null;
        const notesVal = [
          item.notes,
          item.occasion && item.occasion !== 'OTRO' ? `[Ocasión: ${item.occasion}]` : null,
          item.specialRequests ? `[Petición: ${item.specialRequests}]` : null,
          item.depositAmount && Number(item.depositAmount) > 0 ? `[Anticipo: $${item.depositAmount}]` : null,
          item.tableName ? `[${item.tableName}]` : null
        ].filter(Boolean).join(' ') || item.notes || null;

        let created: any = null;
        try {
          created = await this.prisma.reservation.create({
            data: {
              id,
              customerName: item.customerName || 'Cliente',
              phone: customerPhone,
              pax: guestCount,
              date: dateVal,
              time: timeVal,
              tableId: item.tableId ? String(item.tableId) : null,
              status: item.status || 'PENDIENTE',
              notes: notesVal,
              createdAt: item.createdAt ? Number(item.createdAt) : Date.now(),
            },
          });
        } catch (err: any) {
          this.logger.warn(`Error guardando reserva en Prisma: ${err?.message}`);
          created = {
            id: id || `res-${Date.now()}`,
            ...item,
            phone: customerPhone,
            pax: guestCount,
            date: dateVal,
            time: timeVal,
          };
        }

        // Si la reserva confirma o sienta una mesa, actualizar la mesa en Prisma
        if (item.tableId) {
          try {
            if (item.status === 'SENTADA') {
              await this.prisma.table.updateMany({
                where: { id: String(item.tableId) },
                data: { status: 'OCUPADA', timeOccupied: Date.now() },
              });
            } else if (item.status === 'CONFIRMADA' || item.status === 'RESERVADA') {
              await this.prisma.table.updateMany({
                where: { id: String(item.tableId) },
                data: { status: 'RESERVADA' },
              });
            }
          } catch (e) {}
        }

        return {
          ...item,
          ...created,
          customerPhone: customerPhone || '',
          guestCount,
          timeSlot: timeVal || '19:00',
          tableName: item.tableName || (item.tableId ? `Mesa ${item.tableId}` : 'Sin Asignar'),
          date: item.date || Date.now(),
        } as unknown as T;
      }
      default:
        this.logger.warn(`Entidad desconocida en addOne: ${entity}`);
        return item;
    }
  }

  async updateOne<T>(entity: string, id: string, updater: (item: T) => T): Promise<T | null> {
    const strId = String(id);
    switch (entity) {
      case 'users': {
        const current = await this.prisma.user.findUnique({ where: { id: strId } });
        if (!current) return null;
        const updated = updater(current as unknown as T) as any;
        const rawPassword = typeof updated.password === 'string' ? updated.password.trim() : '';
        let passwordToSave: string | undefined = undefined;
        if (rawPassword.length > 0 && rawPassword !== current.password) {
          passwordToSave = isPasswordHashed(rawPassword) ? rawPassword : await hashPassword(rawPassword);
        }
        const rawPin = typeof updated.pin === 'string' ? updated.pin.trim() : '';
        const pinToSave: string | undefined = rawPin.length > 0 ? rawPin : undefined;
        return (await this.prisma.user.update({
          where: { id: strId },
          data: {
            name: updated.name !== undefined ? updated.name : undefined,
            email: updated.email !== undefined ? updated.email : undefined,
            password: passwordToSave,
            role: updated.role !== undefined ? updated.role : undefined,
            isActive: updated.isActive !== undefined ? Boolean(updated.isActive) : undefined,
            phone: updated.phone !== undefined ? updated.phone : undefined,
            documentId: updated.documentId !== undefined ? updated.documentId : undefined,
            pin: pinToSave,
            avatarUrl: updated.avatarUrl !== undefined ? updated.avatarUrl : undefined,
            hireDate: updated.hireDate !== undefined ? updated.hireDate : undefined,
            hourlyRate: updated.hourlyRate !== undefined ? Number(updated.hourlyRate) : undefined,
            shiftStatus: updated.shiftStatus !== undefined ? updated.shiftStatus : undefined,
            shiftStartTime: updated.shiftStartTime !== undefined ? updated.shiftStartTime : undefined,
            assignedArea: updated.assignedArea !== undefined ? updated.assignedArea : undefined,
            permissions: updated.permissions !== undefined ? updated.permissions : undefined,
            stats: updated.stats !== undefined ? updated.stats : undefined,
          },
        })) as unknown as T;
      }
      case 'shifts': {
        const current = await this.prisma.staffShift.findUnique({ where: { id: strId } });
        if (!current) return null;
        const updated = updater(current as unknown as T) as any;
        return (await this.prisma.staffShift.update({
          where: { id: strId },
          data: {
            staffName: updated.staffName !== undefined ? updated.staffName : undefined,
            role: updated.role !== undefined ? updated.role : undefined,
            date: updated.date !== undefined ? updated.date : undefined,
            checkIn: updated.checkIn !== undefined ? updated.checkIn : undefined,
            checkOut: updated.checkOut !== undefined ? updated.checkOut : undefined,
            status: updated.status !== undefined ? updated.status : undefined,
            hoursWorked: updated.hoursWorked !== undefined ? Number(updated.hoursWorked) : undefined,
            notes: updated.notes !== undefined ? updated.notes : undefined,
          },
        })) as unknown as T;
      }
      case 'orders': {
        const current = await this.prisma.order.findUnique({ where: { id: strId } });
        if (!current) return null;
        const updated = updater(current as unknown as T) as any;
        return (await this.prisma.order.update({
          where: { id: strId },
          data: {
            status: updated.status,
            updatedAt: Date.now(),
            items: updated.items,
            subtotal: updated.subtotal !== undefined ? Number(updated.subtotal) : undefined,
            discount: updated.discount !== undefined ? Number(updated.discount) : undefined,
            tax: updated.tax !== undefined ? Number(updated.tax) : undefined,
            tip: updated.tip !== undefined ? Number(updated.tip) : undefined,
            total: updated.total !== undefined ? Number(updated.total) : undefined,
            paymentMethod: updated.paymentMethod,
            cashReceived: updated.cashReceived !== undefined ? Number(updated.cashReceived) : undefined,
            changeGiven: updated.changeGiven !== undefined ? Number(updated.changeGiven) : undefined,
            mixedPayments: updated.mixedPayments !== undefined ? updated.mixedPayments : undefined,
            customerName: updated.customerName !== undefined ? String(updated.customerName) : undefined,
            customerDocument: updated.customerDocument !== undefined ? String(updated.customerDocument) : undefined,
            paidAt: updated.paidAt !== undefined ? Number(updated.paidAt) : undefined,
            paidBy: updated.paidBy !== undefined ? String(updated.paidBy) : undefined,
            invoiceNumber: updated.invoiceNumber !== undefined ? String(updated.invoiceNumber) : undefined,
            registerId: updated.registerId !== undefined ? String(updated.registerId) : undefined,
          },
        })) as unknown as T;
      }
      case 'tables': {
        const num = Number(id);
        const validNum = !isNaN(num) && num > 0 && num <= 2147483647 ? num : null;
        const current = (await this.prisma.table.findUnique({ where: { id: strId } }).catch(() => null)) ||
          (validNum !== null ? await this.prisma.table.findFirst({ where: { number: validNum } }).catch(() => null) : null);
        if (!current) return null;
        const updated = updater(current as unknown as T) as any;
        return (await this.prisma.table.update({
          where: { id: current.id },
          data: {
            number: updated.number !== undefined ? Number(updated.number) : undefined,
            capacity: updated.capacity !== undefined ? Number(updated.capacity) : undefined,
            location: updated.location !== undefined ? updated.location : undefined,
            status: updated.status,
            currentOrderId: updated.currentOrderId,
            currentWaiterId: updated.currentWaiterId,
            currentWaiterName: updated.currentWaiterName,
            timeOccupied: updated.timeOccupied !== undefined ? Number(updated.timeOccupied) : undefined,
          },
        })) as unknown as T;
      }
      case 'cashRegisters': {
        const current = await this.prisma.cashRegister.findUnique({ where: { id: strId } });
        if (!current) return null;
        const updated = updater(current as unknown as T) as any;
        return (await this.prisma.cashRegister.update({
          where: { id: strId },
          data: {
            name: updated.name !== undefined ? String(updated.name) : undefined,
            openedBy: updated.openedBy !== undefined ? String(updated.openedBy) : undefined,
            openedAt: updated.openedAt !== undefined ? Number(updated.openedAt) : undefined,
            initialAmount: updated.initialAmount !== undefined ? Number(updated.initialAmount) : undefined,
            currentAmount: updated.currentAmount !== undefined ? Number(updated.currentAmount) : undefined,
            isOpen: updated.isOpen !== undefined ? Boolean(updated.isOpen) : undefined,
            closedAt: updated.closedAt !== undefined ? (updated.closedAt ? Number(updated.closedAt) : null) : undefined,
            closedBy: updated.closedBy !== undefined ? (updated.closedBy ? String(updated.closedBy) : null) : undefined,
            countedCash: updated.countedCash !== undefined ? (updated.countedCash !== null ? Number(updated.countedCash) : null) : undefined,
            notes: updated.notes !== undefined ? (updated.notes ? String(updated.notes) : null) : undefined,
          },
        })) as unknown as T;
      }
      case 'deliveries': {
        const current = await this.prisma.delivery.findUnique({ where: { id: strId } });
        if (!current) return null;
        const updated = updater(current as unknown as T) as any;
        const data: any = {};
        if (updated.orderNumber !== undefined) data.orderNumber = updated.orderNumber;
        if (updated.customer !== undefined) data.customer = updated.customer;
        if (updated.items !== undefined) data.items = updated.items;
        if (updated.subtotal !== undefined) data.subtotal = Number(updated.subtotal) || 0;
        if (updated.deliveryFee !== undefined) data.deliveryFee = Number(updated.deliveryFee) || 0;
        if (updated.total !== undefined) data.total = Number(updated.total) || 0;
        if (updated.paymentMethod !== undefined) data.paymentMethod = updated.paymentMethod;
        if (updated.cashGiven !== undefined) data.cashGiven = updated.cashGiven ? Number(updated.cashGiven) : null;
        if (updated.changeDue !== undefined) data.changeDue = updated.changeDue ? Number(updated.changeDue) : null;
        if (updated.deliveryStatus !== undefined || updated.status !== undefined) {
          data.deliveryStatus = updated.deliveryStatus || updated.status;
          if (data.deliveryStatus === 'ENTREGADO' && !current.deliveredAt && !updated.deliveredAt) {
            data.deliveredAt = Date.now();
          }
        }
        if (updated.deliveryRiderId !== undefined) {
          data.deliveryRiderId = updated.deliveryRiderId ? String(updated.deliveryRiderId) : null;
        }
        if (updated.riderName !== undefined || updated.deliveryRiderName !== undefined) {
          data.riderName = updated.riderName || updated.deliveryRiderName;
        }
        if (updated.riderPhone !== undefined || updated.deliveryRiderPhone !== undefined) {
          data.riderPhone = updated.riderPhone || updated.deliveryRiderPhone;
        }
        if (updated.deliveryAddress !== undefined) {
          data.deliveryAddress = updated.deliveryAddress;
        }
        if (updated.deliveredAt !== undefined) {
          data.deliveredAt = updated.deliveredAt ? Number(updated.deliveredAt) : null;
        }
        if (updated.isSettled !== undefined) {
          data.isSettled = Boolean(updated.isSettled);
        }
        if (updated.dispatchTime !== undefined) data.dispatchTime = updated.dispatchTime;
        if (updated.estimatedDeliveryTime !== undefined) data.estimatedDeliveryTime = String(updated.estimatedDeliveryTime);
        if (updated.notes !== undefined || updated.deliveryNotes !== undefined) {
          data.notes = updated.notes || updated.deliveryNotes;
        }
        return (await this.prisma.delivery.update({
          where: { id: strId },
          data,
        })) as unknown as T;
      }
      case 'inventory': {
        const current = await this.prisma.inventoryItem.findUnique({ where: { id: strId } });
        if (!current) return null;
        const updated = updater(current as unknown as T) as any;
        return (await this.prisma.inventoryItem.update({
          where: { id: strId },
          data: {
            sku: updated.sku !== undefined ? (updated.sku ? String(updated.sku) : null) : undefined,
            code: updated.code !== undefined ? (updated.code ? String(updated.code) : null) : undefined,
            name: updated.name !== undefined ? String(updated.name).trim() : undefined,
            category: updated.category !== undefined ? (updated.category ? String(updated.category) : null) : undefined,
            currentStock: updated.currentStock !== undefined ? Math.max(0, Number(updated.currentStock) || 0) : undefined,
            minStock: updated.minStock !== undefined ? Math.max(0, Number(updated.minStock) || 0) : undefined,
            maxStock: updated.maxStock !== undefined ? (updated.maxStock !== null ? Number(updated.maxStock) : null) : undefined,
            unit: updated.unit !== undefined ? String(updated.unit) : undefined,
            costPerUnit: updated.costPerUnit !== undefined ? Number(updated.costPerUnit) || 0 : undefined,
            unitCost: updated.unitCost !== undefined ? Number(updated.unitCost) || 0 : undefined,
            supplier: updated.supplier !== undefined ? (updated.supplier ? String(updated.supplier) : null) : undefined,
            isActive: updated.isActive !== undefined ? Boolean(updated.isActive) : undefined,
          },
        })) as unknown as T;
      }
      case 'suppliers': {
        const current = await this.prisma.supplier.findUnique({ where: { id: strId } });
        if (!current) return null;
        const updated = updater(current as unknown as T) as any;
        return (await this.prisma.supplier.update({
          where: { id: strId },
          data: {
            name: updated.name !== undefined ? String(updated.name).trim() : undefined,
            contactName: updated.contactName !== undefined ? (updated.contactName ? String(updated.contactName) : null) : undefined,
            phone: updated.phone !== undefined ? (updated.phone ? String(updated.phone) : null) : undefined,
            email: updated.email !== undefined ? (updated.email ? String(updated.email) : null) : undefined,
            category: updated.category !== undefined ? String(updated.category) : undefined,
            leadTimeDays: updated.leadTimeDays !== undefined ? Number(updated.leadTimeDays) || 1 : undefined,
            isActive: updated.isActive !== undefined ? Boolean(updated.isActive) : undefined,
            address: updated.address !== undefined ? (updated.address ? String(updated.address) : null) : undefined,
            taxId: updated.taxId !== undefined ? (updated.taxId ? String(updated.taxId) : null) : undefined,
            notes: updated.notes !== undefined ? (updated.notes ? String(updated.notes) : null) : undefined,
          },
        })) as unknown as T;
      }
      case 'purchases': {
        const current = await this.prisma.purchaseOrder.findUnique({ where: { id: strId } });
        if (!current) return null;
        const updated = updater(current as unknown as T) as any;
        return (await this.prisma.purchaseOrder.update({
          where: { id: strId },
          data: {
            orderNumber: updated.orderNumber !== undefined ? String(updated.orderNumber) : undefined,
            supplierId: updated.supplierId !== undefined ? String(updated.supplierId) : undefined,
            supplierName: updated.supplierName !== undefined ? String(updated.supplierName) : undefined,
            items: updated.items !== undefined ? updated.items : undefined,
            subtotal: updated.subtotal !== undefined ? Number(updated.subtotal) || 0 : undefined,
            tax: updated.tax !== undefined ? Number(updated.tax) || 0 : undefined,
            total: updated.total !== undefined ? Number(updated.total) || 0 : undefined,
            status: updated.status !== undefined ? String(updated.status) : undefined,
            expectedDeliveryDate: updated.expectedDeliveryDate !== undefined ? (updated.expectedDeliveryDate ? Number(updated.expectedDeliveryDate) : null) : undefined,
            receivedAt: updated.receivedAt !== undefined ? (updated.receivedAt ? Number(updated.receivedAt) : null) : undefined,
            notes: updated.notes !== undefined ? (updated.notes ? String(updated.notes) : null) : undefined,
            invoiceNumber: updated.invoiceNumber !== undefined ? (updated.invoiceNumber ? String(updated.invoiceNumber) : null) : undefined,
          },
        })) as unknown as T;
      }
      case 'recipes': {
        let current = await this.prisma.recipe.findUnique({ where: { id: strId } });
        if (!current) {
          current = await this.prisma.recipe.findUnique({ where: { productId: strId } });
        }
        if (!current) return null;
        const updated = updater(current as unknown as T) as any;
        return (await this.prisma.recipe.update({
          where: { id: current.id },
          data: {
            productName: updated.productName !== undefined ? String(updated.productName) : undefined,
            costTotal: updated.costTotal !== undefined ? Number(updated.costTotal) || 0 : undefined,
            portionCount: (updated.portionCount ?? updated.portions) !== undefined ? Number(updated.portionCount ?? updated.portions) || 1 : undefined,
            preparationMinutes: (updated.preparationMinutes ?? updated.preparationTimeMinutes) !== undefined ? Number(updated.preparationMinutes ?? updated.preparationTimeMinutes) || 15 : undefined,
            difficulty: updated.difficulty !== undefined ? String(updated.difficulty) : undefined,
            station: updated.station !== undefined ? String(updated.station) : undefined,
            steps: (updated.steps ?? updated.preparationInstructions) !== undefined ? (updated.steps ?? updated.preparationInstructions) : undefined,
            ingredients: updated.ingredients !== undefined ? updated.ingredients : undefined,
            wastePercentage: (updated.wastePercentage ?? updated.wasteMarginPercentage) !== undefined ? Number(updated.wastePercentage ?? updated.wasteMarginPercentage) || 0 : undefined,
            lastUpdated: Number(updated.lastUpdated ?? updated.updatedAt) || Date.now(),
          },
        })) as unknown as T;
      }
      case 'customers': {
        const current = await this.prisma.customer.findUnique({ where: { id: strId } });
        if (!current) return null;
        const updated = updater(current as unknown as T) as any;
        return (await this.prisma.customer.update({
          where: { id: strId },
          data: {
            name: updated.name !== undefined ? String(updated.name).trim() : undefined,
            email: updated.email !== undefined ? (updated.email ? String(updated.email) : null) : undefined,
            phone: updated.phone !== undefined ? String(updated.phone) : undefined,
            documentId: updated.documentId !== undefined ? (updated.documentId ? String(updated.documentId) : null) : undefined,
            address: updated.address !== undefined ? (updated.address ? String(updated.address) : null) : undefined,
            loyaltyPoints: updated.loyaltyPoints !== undefined ? Number(updated.loyaltyPoints) || 0 : undefined,
            totalOrders: updated.totalOrders !== undefined ? Number(updated.totalOrders) || 0 : undefined,
            totalSpent: updated.totalSpent !== undefined ? Number(updated.totalSpent) || 0 : undefined,
            lastVisit: updated.lastVisit !== undefined ? (updated.lastVisit ? Number(updated.lastVisit) : null) : undefined,
            notes: updated.notes !== undefined ? (updated.notes ? String(updated.notes) : null) : undefined,
            favoriteDishes: updated.favoriteDishes !== undefined ? updated.favoriteDishes : undefined,
            tier: updated.tier !== undefined ? String(updated.tier) : undefined,
          },
        })) as unknown as T;
      }
      case 'reservations': {
        let current: any = null;
        try {
          current = await this.prisma.reservation.findUnique({ where: { id: strId } });
        } catch (e) {}

        const updated = updater((current || {}) as unknown as T) as any;
        const customerPhone = updated.customerPhone || updated.phone || current?.phone || null;
        const guestCount = Number(updated.guestCount || updated.pax) || current?.pax || 2;
        const dateVal = updated.date ? String(updated.date) : current?.date;
        const timeVal = updated.timeSlot || updated.time || current?.time;

        let resUpdated: any = null;
        if (current) {
          try {
            resUpdated = await this.prisma.reservation.update({
              where: { id: strId },
              data: {
                customerName: updated.customerName !== undefined ? updated.customerName : current.customerName,
                phone: customerPhone,
                pax: guestCount,
                date: dateVal,
                time: timeVal,
                tableId: updated.tableId !== undefined ? (updated.tableId ? String(updated.tableId) : null) : current.tableId,
                status: updated.status !== undefined ? updated.status : current.status,
                notes: updated.notes !== undefined ? updated.notes : current.notes,
              },
            });
          } catch (err: any) {
            this.logger.warn(`Error actualizando reserva en Prisma: ${err?.message}`);
          }
        }

        // Sincronizar mesa en salón si corresponde
        const targetTableId = updated.tableId || current?.tableId;
        if (targetTableId) {
          try {
            if (updated.status === 'SENTADA') {
              await this.prisma.table.updateMany({
                where: { id: String(targetTableId) },
                data: { status: 'OCUPADA', timeOccupied: Date.now() },
              });
            } else if (updated.status === 'CONFIRMADA' || updated.status === 'RESERVADA') {
              await this.prisma.table.updateMany({
                where: { id: String(targetTableId) },
                data: { status: 'RESERVADA' },
              });
            } else if (['COMPLETADA', 'CANCELADA', 'NO_SHOW'].includes(updated.status)) {
              await this.prisma.table.updateMany({
                where: { id: String(targetTableId), status: 'RESERVADA' },
                data: { status: 'DISPONIBLE' },
              });
            }
          } catch (e) {}
        }

        return {
          ...current,
          ...updated,
          ...resUpdated,
          customerPhone: customerPhone || '',
          guestCount,
          timeSlot: timeVal || '19:00',
          tableName: updated.tableName || current?.tableName || (targetTableId ? `Mesa ${targetTableId}` : 'Sin Asignar'),
        } as unknown as T;
      }
      case 'categories': {
        const current = await this.prisma.category.findUnique({ where: { id: strId } });
        if (!current) return null;
        const updated = updater(current as unknown as T) as any;
        return (await this.prisma.category.update({
          where: { id: strId },
          data: {
            name: updated.name !== undefined ? updated.name : undefined,
            description: updated.description !== undefined ? updated.description : undefined,
            isActive: updated.isActive !== undefined ? Boolean(updated.isActive) : undefined,
          },
        })) as unknown as T;
      }
      case 'products': {
        const current = await this.prisma.product.findUnique({ where: { id: strId } });
        if (!current) return null;
        const updated = updater(current as unknown as T) as any;
        const updateData: any = {
          sku: updated.sku !== undefined ? (updated.sku ? String(updated.sku) : null) : undefined,
          name: updated.name !== undefined ? String(updated.name).trim() : undefined,
          description: updated.description !== undefined ? (updated.description ? String(updated.description).trim() : null) : undefined,
          price: updated.price !== undefined ? Number(updated.price) : undefined,
          cost: updated.cost !== undefined ? (updated.cost !== null ? Number(updated.cost) : null) : undefined,
          imageUrl: updated.imageUrl !== undefined ? (updated.imageUrl ? String(updated.imageUrl) : null) : undefined,
          tags: updated.tags !== undefined ? (Array.isArray(updated.tags) ? updated.tags : []) : undefined,
          productType: updated.productType !== undefined ? (updated.productType === 'TIENDA' ? 'TIENDA' : 'RESTAURANTE') : undefined,
          modifiers: updated.modifiers !== undefined ? (Array.isArray(updated.modifiers) ? updated.modifiers : []) : undefined,
          rating: updated.rating !== undefined ? Number(updated.rating) : undefined,
          calories: updated.calories !== undefined ? String(updated.calories) : undefined,
          isAvailable: updated.isAvailable !== undefined ? Boolean(updated.isAvailable) : undefined,
          isActive: updated.isActive !== undefined ? Boolean(updated.isActive) : undefined,
        };
        if (updated.categoryId !== undefined) {
          if (updated.categoryId) {
            try {
              const cat = await this.prisma.category.findUnique({ where: { id: String(updated.categoryId) } });
              if (cat) {
                updateData.category = { connect: { id: cat.id } };
              }
            } catch (e) {}
          } else {
            updateData.category = { disconnect: true };
          }
        }
        return (await this.prisma.product.update({
          where: { id: strId },
          data: updateData,
        })) as unknown as T;
      }
      default: {
        const all = await this.getAll<any>(entity);
        const idx = all.findIndex((i) => String(i.id) === strId);
        if (idx === -1) return null;
        const updated = updater(all[idx]);
        all[idx] = updated;
        await this.setAll(entity, all);
        return updated as T;
      }
    }
  }

  async setAll<T>(entity: string, items: T[]): Promise<void> {
    switch (entity) {
      case 'cashMovements':
        await this.prisma.cashMovement.deleteMany();
        for (const it of items as any[]) {
          await this.prisma.cashMovement.create({
            data: {
              id: it.id ? String(it.id) : undefined,
              type: it.type,
              amount: Number(it.amount) || 0,
              reason: it.reason || '',
              date: Number(it.date) || Date.now(),
            },
          });
        }
        break;
      case 'tables':
        for (const it of items as any[]) {
          const num = Number(it.number);
          await this.prisma.table.upsert({
            where: { number: num },
            update: {
              status: it.status ?? 'DISPONIBLE',
              currentOrderId: it.currentOrderId ?? null,
              currentWaiterId: it.currentWaiterId ?? null,
              currentWaiterName: it.currentWaiterName ?? null,
              timeOccupied: it.timeOccupied ? Number(it.timeOccupied) : null,
              capacity: Number(it.capacity) || 4,
              location: it.location ?? 'Salón Principal',
            },
            create: {
              id: String(it.id || Date.now()),
              number: num,
              status: it.status ?? 'DISPONIBLE',
              currentOrderId: it.currentOrderId ?? null,
              currentWaiterId: it.currentWaiterId ?? null,
              currentWaiterName: it.currentWaiterName ?? null,
              timeOccupied: it.timeOccupied ? Number(it.timeOccupied) : null,
              capacity: Number(it.capacity) || 4,
              location: it.location ?? 'Salón Principal',
            },
          });
        }
        break;
      case 'cashRegisters':
        for (const it of items as any[]) {
          await this.prisma.cashRegister.upsert({
            where: { id: String(it.id) },
            update: {
              name: it.name,
              openedBy: it.openedBy,
              openedAt: Number(it.openedAt),
              initialAmount: Number(it.initialAmount) || 0,
              currentAmount: Number(it.currentAmount) || 0,
              isOpen: Boolean(it.isOpen),
              closedAt: it.closedAt ? Number(it.closedAt) : null,
              closedBy: it.closedBy ?? null,
              countedCash: it.countedCash ? Number(it.countedCash) : null,
              notes: it.notes ?? null,
            },
            create: {
              id: String(it.id),
              name: it.name,
              openedBy: it.openedBy,
              openedAt: Number(it.openedAt),
              initialAmount: Number(it.initialAmount) || 0,
              currentAmount: Number(it.currentAmount) || 0,
              isOpen: Boolean(it.isOpen),
              closedAt: it.closedAt ? Number(it.closedAt) : null,
              closedBy: it.closedBy ?? null,
              countedCash: it.countedCash ? Number(it.countedCash) : null,
              notes: it.notes ?? null,
            },
          });
        }
        break;
      default:
        for (const it of items as any[]) {
          if (it.id) {
            await this.addOne(entity, it).catch(() => {});
          }
        }
        break;
    }
  }

  async deleteOne(entity: string, id: string): Promise<boolean> {
    const strId = String(id);
    try {
      switch (entity) {
        case 'users':
          await this.prisma.user.delete({ where: { id: strId } });
          return true;
        case 'shifts':
          await this.prisma.staffShift.delete({ where: { id: strId } });
          return true;
        case 'categories':
          await this.prisma.category.delete({ where: { id: strId } });
          return true;
        case 'products':
          await this.prisma.product.delete({ where: { id: strId } });
          return true;
        case 'tables': {
          const num = Number(id);
          const validNum = !isNaN(num) && num > 0 && num <= 2147483647 ? num : null;
          const found = (await this.prisma.table.findUnique({ where: { id: strId } }).catch(() => null)) ||
            (validNum !== null ? await this.prisma.table.findFirst({ where: { number: validNum } }).catch(() => null) : null);
          if (found) {
            await this.prisma.table.delete({ where: { id: found.id } });
            return true;
          }
          return false;
        }
        case 'orders':
          await this.prisma.order.delete({ where: { id: strId } });
          return true;
        case 'inventory':
          await this.prisma.inventoryItem.delete({ where: { id: strId } });
          return true;
        case 'reservations': {
          let foundRes: any = null;
          try {
            foundRes = await this.prisma.reservation.findUnique({ where: { id: strId } });
            await this.prisma.reservation.delete({ where: { id: strId } });
          } catch (e) {}
          if (foundRes?.tableId) {
            try {
              await this.prisma.table.updateMany({
                where: { id: String(foundRes.tableId), status: 'RESERVADA' },
                data: { status: 'DISPONIBLE' },
              });
            } catch (e) {}
          }
          return true;
        }
        case 'deliveries':
          await this.prisma.delivery.delete({ where: { id: strId } });
          return true;
        case 'suppliers':
          await this.prisma.supplier.delete({ where: { id: strId } });
          return true;
        case 'purchases':
          await this.prisma.purchaseOrder.delete({ where: { id: strId } });
          return true;
        case 'recipes': {
          await this.prisma.recipe.deleteMany({
            where: {
              OR: [
                { id: strId },
                { productId: strId },
              ],
            },
          });
          break;
        }
        case 'customers':
          await this.prisma.customer.delete({ where: { id: strId } });
          break;
        default:
          return false;
      }

      // Sincronizar también eliminación en database.json si existe
      try {
        if (fsSync.existsSync(this.dbJsonPath)) {
          const raw = await fs.readFile(this.dbJsonPath, 'utf-8');
          const db = JSON.parse(raw);
          if (Array.isArray(db[entity])) {
            db[entity] = db[entity].filter((item: any) => {
              if (entity === 'recipes') {
                return String(item.id) !== strId && String(item.productId) !== strId;
              }
              return String(item.id) !== strId;
            });
            await fs.writeFile(this.dbJsonPath, JSON.stringify(db, null, 2), 'utf-8');
          }
        }
      } catch (e) {}

      return true;
    } catch (err: any) {
      this.logger.warn(`Error en deleteOne(${entity}, ${id}): ${err?.message}`);
      return false;
    }
  }

  async getSettings() {
    // 1. Intentar leer desde PostgreSQL primero
    try {
      const record = await this.prisma.systemSetting.findUnique({
        where: { id: 'default' },
      });
      if (record) {
        return {
          storeName: record.storeName || 'Sésamo',
          nit: record.nit || '',
          currency: record.currency || 'COP',
          taxType: record.taxType || 'EXENTO',
          taxRate: record.taxRate ?? 0,
          defaultTipPercentage: record.defaultTipPercentage ?? 10,
          address: record.address ?? '',
          phone: record.phone ?? '',
          ticketFooter: record.ticketFooter ?? '',
          autoPrintReceipt: record.autoPrintReceipt ?? true,
          ticketPaperWidth: record.ticketPaperWidth || '58mm',
          ticketShowLogo: record.ticketShowLogo ?? true,
          logoUrl: record.logoUrl || '',
        };
      }
    } catch (err: any) {
      this.logger.warn(`Error leyendo settings de PostgreSQL: ${err?.message}`);
    }

    // 2. Fallback a database.json si existe
    try {
      if (fsSync.existsSync(this.dbJsonPath)) {
        const raw = await fs.readFile(this.dbJsonPath, 'utf-8');
        const db = JSON.parse(raw);
        if (db.settings) {
          return db.settings;
        }
      }
    } catch (err: any) {
      this.logger.warn(`Error leyendo settings de database.json: ${err?.message}`);
    }

    // 3. Fallback genérico limpio (sin dirección ficticia forzada)
    return {
      storeName: 'Sésamo',
      nit: '',
      currency: 'COP',
      taxType: 'EXENTO',
      taxRate: 0,
      defaultTipPercentage: 10,
      address: '',
      phone: '',
      ticketFooter: '¡Gracias por su visita!',
      autoPrintReceipt: true,
      logoUrl: '',
    };
  }

  async updateSettings(updates: any) {
    const current = await this.getSettings();
    const payload = {
      storeName: updates.storeName !== undefined ? String(updates.storeName) : (current.storeName ?? 'Sésamo'),
      nit: updates.nit !== undefined ? String(updates.nit) : (current.nit ?? ''),
      currency: updates.currency !== undefined ? String(updates.currency) : (current.currency ?? 'COP'),
      taxType: updates.taxType !== undefined ? String(updates.taxType) : (current.taxType ?? 'EXENTO'),
      taxRate: updates.taxRate !== undefined ? Number(updates.taxRate) || 0 : (Number(current.taxRate) || 0),
      defaultTipPercentage: updates.defaultTipPercentage !== undefined ? Number(updates.defaultTipPercentage) || 0 : (Number(current.defaultTipPercentage) ?? 10),
      address: updates.address !== undefined ? String(updates.address) : (current.address ?? ''),
      phone: updates.phone !== undefined ? String(updates.phone) : (current.phone ?? ''),
      ticketFooter: updates.ticketFooter !== undefined ? String(updates.ticketFooter) : (current.ticketFooter ?? ''),
      autoPrintReceipt: updates.autoPrintReceipt !== undefined ? Boolean(updates.autoPrintReceipt) : Boolean(current.autoPrintReceipt),
      ticketPaperWidth: updates.ticketPaperWidth !== undefined
        ? (updates.ticketPaperWidth === '80mm' ? '80mm' : '58mm')
        : ((current as any).ticketPaperWidth === '80mm' ? '80mm' : '58mm'),
      ticketShowLogo: updates.ticketShowLogo !== undefined ? Boolean(updates.ticketShowLogo) : ((current as any).ticketShowLogo !== undefined ? Boolean((current as any).ticketShowLogo) : true),
      logoUrl: updates.logoUrl !== undefined ? String(updates.logoUrl || '') : (current.logoUrl || ''),
      updatedAt: Date.now(),
    };

    // 1. Guardar en PostgreSQL de forma persistente
    try {
      await this.prisma.systemSetting.upsert({
        where: { id: 'default' },
        create: {
          id: 'default',
          ...payload,
        },
        update: payload,
      });
      this.logger.log(`⚙️ Configuración del sistema guardada en PostgreSQL permanentemente.`);
    } catch (err: any) {
      this.logger.error(`Error guardando settings en PostgreSQL: ${err?.message}`);
    }

    // 2. Guardar también en database.json como respaldo espejo
    try {
      let db: any = {};
      if (fsSync.existsSync(this.dbJsonPath)) {
        const raw = await fs.readFile(this.dbJsonPath, 'utf-8');
        db = JSON.parse(raw);
      }
      db.settings = { ...(db.settings || {}), ...payload };
      await fs.writeFile(this.dbJsonPath, JSON.stringify(db, null, 2), 'utf-8');
    } catch (err: any) {
      this.logger.warn(`Error guardando espejo de settings en database.json: ${err?.message}`);
    }

    return payload;
  }

  async resetSalesAndCashHistory() {
    const [
      deletedOrderItems,
      deletedOrders,
      deletedDeliveries,
      deletedCashMovements,
      deletedCashHistory,
      deletedCashRegisters,
    ] = await Promise.all([
      this.prisma.orderItem.deleteMany({}),
      this.prisma.order.deleteMany({}),
      this.prisma.delivery.deleteMany({}),
      this.prisma.cashMovement.deleteMany({}),
      this.prisma.cashHistory.deleteMany({}),
      this.prisma.cashRegister.deleteMany({}),
    ]);

    const resetTables = await this.prisma.table.updateMany({
      data: {
        status: 'DISPONIBLE',
        currentOrderId: null,
        timeOccupied: null,
      },
    });

    const resetCustomers = await this.prisma.customer.updateMany({
      data: {
        totalOrders: 0,
        totalSpent: 0,
        loyaltyPoints: 0,
        lastVisit: null,
      },
    });

    try {
      if (fsSync.existsSync(this.dbJsonPath)) {
        const raw = await fs.readFile(this.dbJsonPath, 'utf-8');
        const db = JSON.parse(raw);
        db.orders = [];
        db.deliveries = [];
        db.cashRegisters = [];
        db.cashMovements = [];
        db.cashHistory = [];
        if (Array.isArray(db.tables)) {
          db.tables = db.tables.map((t: any) => ({
            ...t,
            status: 'DISPONIBLE',
            currentOrderId: null,
            timeOccupied: null,
          }));
        }
        await fs.writeFile(this.dbJsonPath, JSON.stringify(db, null, 2), 'utf-8');
      }
    } catch (err: any) {
      this.logger.warn(`Error limpiando espejo database.json: ${err?.message}`);
    }

    this.logger.warn('🧹 Historial de ventas, domicilios y reportes de caja reiniciado a cero.');

    return {
      success: true,
      deleted: {
        orderItems: deletedOrderItems.count,
        orders: deletedOrders.count,
        deliveries: deletedDeliveries.count,
        cashMovements: deletedCashMovements.count,
        cashHistory: deletedCashHistory.count,
        cashRegisters: deletedCashRegisters.count,
      },
      reset: {
        tables: resetTables.count,
        customers: resetCustomers.count,
      },
    };
  }
}

