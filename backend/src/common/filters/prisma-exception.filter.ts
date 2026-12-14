import { ExceptionFilter, Catch, ArgumentsHost, HttpStatus, Logger } from '@nestjs/common';

@Catch()
export class PrismaExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(PrismaExceptionFilter.name);

  catch(exception: any, host: ArgumentsHost) {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse();

    // Si ya es una HttpException de NestJS, respetar su status y mensaje
    if (exception && typeof exception.getStatus === 'function') {
      const status = exception.getStatus();
      const body = exception.getResponse();
      response.status(status).json(
        typeof body === 'string'
          ? { statusCode: status, message: body }
          : body,
      );
      return;
    }

    // Errores conocidos de Prisma (P2002 duplicado, P2025 no encontrado, P2003 FK inválida)
    const code = exception?.code;
    if (code === 'P2002') {
      const target = Array.isArray(exception?.meta?.target) ? exception.meta.target.join(', ') : 'campo único';
      response.status(HttpStatus.CONFLICT).json({
        statusCode: HttpStatus.CONFLICT,
        message: `Ya existe un registro con ese valor (${target}).`,
      });
      return;
    }
    if (code === 'P2025') {
      response.status(HttpStatus.NOT_FOUND).json({
        statusCode: HttpStatus.NOT_FOUND,
        message: 'El registro solicitado no existe o ya fue eliminado.',
      });
      return;
    }
    if (code === 'P2003') {
      response.status(HttpStatus.BAD_REQUEST).json({
        statusCode: HttpStatus.BAD_REQUEST,
        message: 'Referencia inválida: el registro relacionado no existe.',
      });
      return;
    }

    this.logger.error(`Unhandled exception: ${exception?.message || exception}`);
    response.status(HttpStatus.INTERNAL_SERVER_ERROR).json({
      statusCode: HttpStatus.INTERNAL_SERVER_ERROR,
      message: 'Error interno del servidor. Intenta nuevamente.',
    });
  }
}
