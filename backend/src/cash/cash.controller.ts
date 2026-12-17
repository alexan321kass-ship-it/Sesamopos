import { Controller, Get, Post, Body, Headers, ForbiddenException } from '@nestjs/common';
import { CashService } from './cash.service.js';
import { resolveActorRole } from '../common/utils/jwt.util.js';

@Controller('cash')
export class CashController {
  constructor(private readonly cashService: CashService) {}

  @Get('current')
  async getCurrentRegister() {
    return await this.cashService.getCurrentRegister();
  }

  @Post('open')
  async openRegister(@Body() body: { initialAmount: number; openedBy: string }) {
    return await this.cashService.openRegister(body.initialAmount, body.openedBy);
  }

  @Post('movements')
  async addMovement(@Body() body: { type: 'INGRESO' | 'GASTO'; amount: number; reason: string }) {
    return await this.cashService.addMovement(body.type, body.amount, body.reason);
  }

  @Get('movements')
  async getMovements() {
    return await this.cashService.getMovements();
  }

  @Post('close')
  async closeRegister(@Body() body: { countedCash: number; notes?: string; closedBy?: string; snapshot?: any }) {
    return await this.cashService.closeRegister(body.countedCash, body.notes, body.closedBy, body.snapshot);
  }

  @Get('history')
  async getHistory() {
    return await this.cashService.getHistory();
  }

  @Post('reset-sales-history')
  async resetSalesHistory(
    @Headers('authorization') authHeader?: string,
    @Headers('x-user-role') role?: string,
  ) {
    const effectiveRole = resolveActorRole(authHeader, role);
    if (!['ADMINISTRADOR', 'ADMIN', 'GERENTE'].includes(effectiveRole || '')) {
      throw new ForbiddenException('Solo el administrador o gerente puede reiniciar el historial de ventas y caja');
    }
    return await this.cashService.resetSalesAndCashHistory();
  }
}
