import { Injectable, BadRequestException, ConflictException } from '@nestjs/common';
import { DatabaseService } from '../database/database.service.js';

export interface CashRegister {
  id: string;
  name: string;
  openedBy: string;
  openedAt: number;
  initialAmount: number;
  currentAmount: number;
  isOpen: boolean;
  closedAt?: number;
  closedBy?: string;
  countedCash?: number;
  notes?: string;
}

export interface CashMovement {
  id: string;
  registerId?: string;
  type: 'INGRESO' | 'GASTO';
  amount: number;
  reason: string;
  date: number;
}

export interface ClosedShiftReport {
  id: string;
  registerId: string;
  openedBy: string;
  openedAt: number;
  closedBy?: string;
  closedAt: number;
  initialAmount: number;
  countedCash: number;
  notes?: string;
  movements: CashMovement[];
  snapshot?: any;
}

const makeUniqueId = (prefix: string) =>
  `${prefix}-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`;

@Injectable()
export class CashService {
  constructor(private readonly db: DatabaseService) {}

  async getCurrentRegister(): Promise<CashRegister | null> {
    const registers = await this.db.getAll<CashRegister>('cashRegisters');
    const active = registers.find(r => r.isOpen);
    return active || null;
  }

  async openRegister(initialAmount: number, openedBy: string): Promise<CashRegister> {
    const existingOpen = await this.getCurrentRegister();
    if (existingOpen) {
      throw new ConflictException('Ya existe un turno de caja abierto. Cierra el turno actual antes de abrir uno nuevo.');
    }

    const baseAmount = Math.max(0, Number(initialAmount) || 0);
    const newRegister: CashRegister = {
      id: makeUniqueId('reg'),
      name: 'Caja Principal (POS)',
      openedBy: openedBy || 'Cajero Sésamo',
      openedAt: Date.now(),
      initialAmount: baseAmount,
      currentAmount: baseAmount,
      isOpen: true,
    };

    await this.db.addOne('cashRegisters', newRegister);
    // Limpiar movimientos residuales al abrir un nuevo turno limpio
    await this.db.setAll('cashMovements', []);
    return newRegister;
  }

  async addMovement(type: 'INGRESO' | 'GASTO', amount: number, reason: string): Promise<CashMovement> {
    const activeReg = await this.getCurrentRegister();
    if (!activeReg) {
      throw new BadRequestException('No hay una caja abierta para registrar movimientos.');
    }

    const absAmount = Math.abs(Number(amount) || 0);
    if (absAmount <= 0) {
      throw new BadRequestException('El monto del movimiento debe ser mayor a 0.');
    }

    const numericAmount = type === 'GASTO' ? -absAmount : absAmount;
    const newMovement: CashMovement = {
      id: makeUniqueId('mov'),
      registerId: activeReg.id,
      type,
      amount: numericAmount,
      reason: String(reason || '').trim() || (type === 'GASTO' ? 'Gasto menor' : 'Ingreso extra'),
      date: Date.now(),
    };

    await this.db.addOne('cashMovements', newMovement);
    await this.db.updateOne<CashRegister>('cashRegisters', activeReg.id, (r) => ({
      ...r,
      currentAmount: (Number(r.currentAmount) || 0) + numericAmount,
    }));
    return newMovement;
  }

  async getMovements(): Promise<CashMovement[]> {
    return await this.db.getAll<CashMovement>('cashMovements');
  }

  async closeRegister(finalCash: number, notes?: string, closedBy?: string, snapshot?: any): Promise<ClosedShiftReport> {
    const activeReg = await this.getCurrentRegister();
    if (!activeReg) {
      throw new BadRequestException('No hay un turno de caja abierto para cerrar.');
    }

    const closedAt = Date.now();
    const countedCash = Math.max(0, Number(finalCash) || 0);
    const finalClosedBy = closedBy || activeReg.openedBy;

    await this.db.updateOne<CashRegister>('cashRegisters', activeReg.id, (r) => ({
      ...r,
      isOpen: false,
      closedAt,
      closedBy: finalClosedBy,
      countedCash,
      notes: notes || '',
    }));

    const movements = await this.getMovements();

    const closedReport: ClosedShiftReport = {
      id: makeUniqueId('z'),
      registerId: activeReg.id,
      openedBy: activeReg.openedBy,
      openedAt: activeReg.openedAt,
      closedBy: finalClosedBy,
      closedAt,
      initialAmount: activeReg.initialAmount,
      countedCash,
      notes: notes || '',
      movements,
      snapshot: snapshot || null,
    };

    await this.db.addOne('cashHistory', closedReport);
    await this.db.setAll('cashMovements', []);
    return closedReport;
  }

  async getHistory(): Promise<ClosedShiftReport[]> {
    return await this.db.getAll<ClosedShiftReport>('cashHistory');
  }

  async resetSalesAndCashHistory() {
    return await this.db.resetSalesAndCashHistory();
  }
}
