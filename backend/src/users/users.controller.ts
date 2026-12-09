import { Controller, Get, Post, Put, Patch, Delete, Param, Body, Headers, ForbiddenException, NotFoundException } from '@nestjs/common';
import { UsersService } from './users.service.js';
import { extractBearerToken, verifyJwt } from '../common/utils/jwt.util.js';

const sanitizeUser = (user: any) => {
  if (!user) return user;
  const { password: _password, pin: _pin, ...safe } = user;
  return { ...safe, hasPin: Boolean(_pin) };
};

const resolveActor = (authHeader?: string, headerRole?: string, headerUserId?: string) => {
  const token = extractBearerToken(authHeader);
  if (token) {
    const verified = verifyJwt(token);
    if (verified) {
      return { role: verified.role, userId: verified.sub };
    }
  }
  return { role: headerRole, userId: headerUserId };
};

const assertAdminRole = (authHeader?: string, headerRole?: string, message = 'Solo el administrador o gerente puede realizar esta acción') => {
  const actor = resolveActor(authHeader, headerRole);
  if (!['ADMINISTRADOR', 'ADMIN', 'GERENTE'].includes(actor.role || '')) {
    throw new ForbiddenException(message);
  }
};

@Controller('staff')
export class StaffController {
  constructor(private readonly usersService: UsersService) {}

  @Get()
  async getAll() {
    const users = await this.usersService.findAll();
    return (users || []).map(sanitizeUser);
  }

  @Get('shifts')
  async getShifts() {
    return this.usersService.getShifts();
  }

  @Get('shifts/logs')
  async getShiftLogs() {
    return this.usersService.getShiftLogs();
  }

  @Post('shifts')
  async addShift(
    @Body() body: any,
    @Headers('authorization') authHeader?: string,
    @Headers('x-user-role') role?: string,
  ) {
    assertAdminRole(authHeader, role, 'Solo el administrador o gerente puede crear registros de turnos manuales');
    return this.usersService.addShift(body);
  }

  @Get(':id')
  async getById(@Param('id') id: string) {
    const user = await this.usersService.findById(id);
    if (!user) throw new NotFoundException('Colaborador no encontrado');
    return sanitizeUser(user);
  }

  @Post()
  async create(
    @Body() body: any,
    @Headers('authorization') authHeader?: string,
    @Headers('x-user-role') role?: string,
  ) {
    assertAdminRole(authHeader, role, 'Solo el administrador o gerente puede agregar colaboradores');
    return sanitizeUser(await this.usersService.addUser(body));
  }

  @Put(':id')
  async update(
    @Param('id') id: string,
    @Body() body: any,
    @Headers('authorization') authHeader?: string,
    @Headers('x-user-role') role?: string,
  ) {
    assertAdminRole(authHeader, role, 'Solo el administrador o gerente puede modificar datos del personal');
    return sanitizeUser(await this.usersService.updateUser(id, body));
  }

  @Patch(':id')
  async patch(
    @Param('id') id: string,
    @Body() body: any,
    @Headers('authorization') authHeader?: string,
    @Headers('x-user-role') role?: string,
  ) {
    assertAdminRole(authHeader, role, 'Solo el administrador o gerente puede modificar datos del personal');
    return sanitizeUser(await this.usersService.updateUser(id, body));
  }

  @Delete(':id')
  async delete(
    @Param('id') id: string,
    @Headers('authorization') authHeader?: string,
    @Headers('x-user-role') role?: string,
  ) {
    assertAdminRole(authHeader, role, 'Solo el administrador o gerente puede eliminar colaboradores');
    return { success: await this.usersService.deleteUser(id) };
  }

  @Post(':id/verify-pin')
  async verifyPin(@Param('id') id: string, @Body() body: { pin?: string }) {
    const user = await this.usersService.findById(id);
    if (!user) throw new NotFoundException('Colaborador no encontrado');
    const expectedPin = String(user.pin || '1234').trim();
    const providedPin = String(body?.pin || '').trim();
    return { valid: providedPin.length > 0 && providedPin === expectedPin };
  }

  @Post(':id/clock-in')
  async clockIn(@Param('id') id: string) {
    return sanitizeUser(await this.usersService.clockIn(id));
  }

  @Post(':id/clock-out')
  async clockOut(
    @Param('id') id: string,
    @Headers('authorization') authHeader?: string,
    @Headers('x-user-id') userId?: string,
    @Headers('x-user-role') role?: string,
  ) {
    const actor = resolveActor(authHeader, role, userId);
    const isAdmin = actor.role === 'ADMINISTRADOR' || actor.role === 'ADMIN' || actor.role === 'GERENTE';
    if (!isAdmin && actor.userId && String(actor.userId) !== String(id)) {
      throw new ForbiddenException('Solo tienes autorización para finalizar tu respectivo turno');
    }
    return sanitizeUser(await this.usersService.clockOut(id));
  }

  @Post(':id/break')
  async setBreak(
    @Param('id') id: string,
    @Headers('authorization') authHeader?: string,
    @Headers('x-user-id') userId?: string,
    @Headers('x-user-role') role?: string,
  ) {
    const actor = resolveActor(authHeader, role, userId);
    const isAdmin = actor.role === 'ADMINISTRADOR' || actor.role === 'ADMIN' || actor.role === 'GERENTE';
    if (!isAdmin && actor.userId && String(actor.userId) !== String(id)) {
      throw new ForbiddenException('Solo tienes autorización para pausar o reanudar tu respectivo turno');
    }
    return sanitizeUser(await this.usersService.setBreak(id));
  }
}

@Controller('users')
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  @Get()
  async getAll() {
    const users = await this.usersService.findAll();
    return (users || []).map(sanitizeUser);
  }

  @Get(':id')
  async getById(@Param('id') id: string) {
    const user = await this.usersService.findById(id);
    if (!user) throw new NotFoundException('Usuario no encontrado');
    return sanitizeUser(user);
  }

  @Post()
  async create(
    @Body() body: any,
    @Headers('authorization') authHeader?: string,
    @Headers('x-user-role') role?: string,
  ) {
    assertAdminRole(authHeader, role, 'Solo el administrador o gerente puede crear usuarios');
    return sanitizeUser(await this.usersService.addUser(body));
  }

  @Put(':id')
  async update(
    @Param('id') id: string,
    @Body() body: any,
    @Headers('authorization') authHeader?: string,
    @Headers('x-user-role') role?: string,
  ) {
    assertAdminRole(authHeader, role, 'Solo el administrador o gerente puede modificar usuarios');
    return sanitizeUser(await this.usersService.updateUser(id, body));
  }

  @Patch(':id')
  async patch(
    @Param('id') id: string,
    @Body() body: any,
    @Headers('authorization') authHeader?: string,
    @Headers('x-user-role') role?: string,
  ) {
    assertAdminRole(authHeader, role, 'Solo el administrador o gerente puede modificar usuarios');
    return sanitizeUser(await this.usersService.updateUser(id, body));
  }

  @Delete(':id')
  async delete(
    @Param('id') id: string,
    @Headers('authorization') authHeader?: string,
    @Headers('x-user-role') role?: string,
  ) {
    assertAdminRole(authHeader, role, 'Solo el administrador o gerente puede eliminar usuarios');
    return { success: await this.usersService.deleteUser(id) };
  }
}
