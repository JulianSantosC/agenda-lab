import { BadRequestException, Body, Controller, Get, Param, ParseUUIDPipe, Patch, Query, Req, UseGuards } from '@nestjs/common';
import { ApiCookieAuth, ApiProperty, ApiPropertyOptional, ApiTags } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsIn, IsNotEmpty, IsOptional, IsString, MaxLength } from 'class-validator';
import { managedRoles, type ManagedRole } from '../../../domain/entities/managed-user';
import { ManagedUsersService } from '../../../domain/services/managed-users.service';
import { InstitutionalAccessGuard, type InstitutionalRequest } from '../../student-access.guard';

class UserSearch {
  @ApiProperty({ maxLength: 255 })
  @Transform(({ value }) => typeof value === 'string' ? value.trim() : value)
  @IsString({ message: 'Escriba un nombre o correo institucional.' })
  @IsNotEmpty({ message: 'Escriba un nombre o correo institucional.' })
  @MaxLength(255, { message: 'Use hasta 255 caracteres para la búsqueda.' })
  search!: string;
}

class ChangeRole {
  @ApiProperty({ enum: managedRoles })
  @IsIn(managedRoles, { message: 'Seleccione un rol válido.' })
  role!: ManagedRole;

  @ApiProperty({ enum: managedRoles })
  @IsIn(managedRoles, { message: 'Vuelva a consultar el rol actual de la cuenta.' })
  expectedRole!: ManagedRole;

  @ApiPropertyOptional({ maxLength: 255 })
  @IsOptional()
  @IsString({ message: 'Ingrese un correo institucional válido.' })
  @MaxLength(255, { message: 'Ingrese un correo institucional válido.' })
  email?: string;
}

const uuid = new ParseUUIDPipe({ exceptionFactory: () => new BadRequestException('El identificador no es válido.') });

@ApiTags('Laboratory users')
@ApiCookieAuth()
@UseGuards(InstitutionalAccessGuard)
@Controller('laboratories/:laboratoryId/users')
export class ManagedUsersController {
  constructor(private readonly users: ManagedUsersService) {}

  @Get()
  search(@Param('laboratoryId', uuid) laboratoryId: string, @Query() query: UserSearch, @Req() request: InstitutionalRequest) {
    return this.users.search(laboratoryId, request.actor, query.search);
  }

  @Patch(':userId/role')
  change(@Param('laboratoryId', uuid) laboratoryId: string, @Param('userId', uuid) userId: string,
    @Body() change: ChangeRole, @Req() request: InstitutionalRequest) {
    return this.users.change(laboratoryId, request.actor, userId, change);
  }
}
