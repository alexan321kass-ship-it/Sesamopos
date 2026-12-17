import { Injectable } from '@nestjs/common';
import { DatabaseService } from '../database/database.service.js';

@Injectable()
export class OrdersService {
  constructor(private readonly db: DatabaseService) {}

  async findAll(): Promise<any[]> {
    return this.db.getAll<any>('orders');
  }

  async findOne(id: string): Promise<any> {
    const orders = await this.findAll();
    return orders.find(o => String(o.id) === String(id) || String(o.orderNumber) === String(id)) || null;
  }

  async delete(id: string): Promise<any> {
    return this.db.deleteOne('orders', id);
  }

  async create(orderData: any): Promise<any> {
    let resolvedOrderNumber = orderData.orderNumber ? String(orderData.orderNumber).trim() : '';
    if (!resolvedOrderNumber) {
      const existingOrders = await this.findAll();
      let maxNum = -1;
      for (const o of existingOrders) {
        const raw = String(o.orderNumber || '').trim();
        if (/^\d+$/.test(raw)) {
          const n = parseInt(raw, 10);
          if (n > maxNum) maxNum = n;
        }
      }
      resolvedOrderNumber = String(maxNum + 1).padStart(4, '0');
    }
    const newOrder = {
      ...orderData,
      orderNumber: resolvedOrderNumber,
      id: orderData.id || Date.now().toString(),
      status: orderData.status || 'CREADO',
      createdAt: orderData.createdAt || Date.now(),
    };
    await this.db.addOne('orders', newOrder);

    // Auto-descargue de inventario en backend solo si el frontend no lo descontó ya (evita doble descuento)
    if (!orderData.inventoryAlreadyDeducted && Array.isArray(newOrder.items) && newOrder.items.length > 0) {
      await this.deductInventoryForOrder(newOrder.items);
    }

    // If order has tableId, update table status in database.json
    if (newOrder.tableId) {
      const tables = await this.db.getAll<any>('tables');
      const tIndex = tables.findIndex(t => t.id === newOrder.tableId || t.number.toString() === newOrder.tableId);
      if (tIndex !== -1) {
        tables[tIndex].status = 'OCUPADA';
        tables[tIndex].currentOrderId = newOrder.orderNumber;
        tables[tIndex].timeOccupied = Date.now();
        if (newOrder.waiterName) tables[tIndex].currentWaiterName = newOrder.waiterName;
        if (newOrder.waiterId) tables[tIndex].currentWaiterId = newOrder.waiterId;
        await this.db.setAll('tables', tables);
      }
    }

    return newOrder;
  }

  private async deductInventoryForOrder(items: any[]): Promise<void> {
    if (!Array.isArray(items) || items.length === 0) return;
    try {
      const inventory = await this.db.getAll<any>('inventory');
      if (!Array.isArray(inventory) || inventory.length === 0) return;

      for (const item of items) {
        const itemQty = Number(item.quantity) || 1;
        const pName = (item.productName || item.name || '').toLowerCase().trim();
        const pId = String(item.productId || item.id || '');

        const invItem = inventory.find(inv =>
          String(inv.id) === pId ||
          (inv.name && pName && inv.name.toLowerCase().trim() === pName) ||
          (inv.code && item.sku && inv.code.trim().toLowerCase() === String(item.sku).trim().toLowerCase())
        );

        if (invItem) {
          const newStock = Math.max(0, parseFloat(((Number(invItem.currentStock) || 0) - itemQty).toFixed(4)));
          invItem.currentStock = newStock;
          await this.db.updateOne('inventory', String(invItem.id), (curr: any) => ({
            ...curr,
            currentStock: newStock,
          }));
        }
      }
    } catch (err) {
      // Non-blocking log
    }
  }

  async updateStatus(id: string, status: string) {
    const updated = await this.db.updateOne<any>('orders', id, item => ({ ...item, status }));

    if (updated && updated.tableId) {
      const tables = await this.db.getAll<any>('tables');
      const tIndex = tables.findIndex(t => t.id === updated.tableId || t.number.toString() === updated.tableId);
      if (tIndex !== -1) {
        if (status === 'LISTO') {
          tables[tIndex].status = 'PEDIDO_LISTO';
        } else if (status === 'EN_COCINA' || status === 'EN_PREPARACION' || status === 'CREADO') {
          tables[tIndex].status = 'OCUPADA';
        }
        await this.db.setAll('tables', tables);
      }
    }

    return updated;
  }

  async update(id: string, updateData: any) {
    let previousStatus: string | undefined;
    const updated = await this.db.updateOne<any>('orders', id, item => {
      previousStatus = item.status;
      const isPaid = updateData.status === 'PAGADO';
      const paidAt = isPaid ? (updateData.paidAt || item.paidAt || Date.now()) : (updateData.paidAt !== undefined ? updateData.paidAt : item.paidAt);
      return {
        ...item,
        ...updateData,
        paidAt,
        updatedAt: Date.now(),
      };
    });
    if (updated && updated.tableId && updateData.status) {
      const tables = await this.db.getAll<any>('tables');
      const tIndex = tables.findIndex(t => t.id === updated.tableId || t.number.toString() === updated.tableId);
      if (tIndex !== -1) {
        if (updateData.status === 'LISTO') {
          tables[tIndex].status = 'PEDIDO_LISTO';
        } else if (updateData.status === 'EN_COCINA' || updateData.status === 'EN_PREPARACION') {
          tables[tIndex].status = 'OCUPADA';
        } else if (updateData.status === 'PAGADO') {
          if (previousStatus === 'ENTREGADO') {
            tables[tIndex].status = 'DISPONIBLE';
            tables[tIndex].currentOrderId = null;
          }
        }
        await this.db.setAll('tables', tables);
      }
    }
    return updated;
  }
}
