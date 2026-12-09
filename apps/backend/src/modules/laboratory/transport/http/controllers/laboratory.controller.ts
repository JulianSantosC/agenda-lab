import { Controller, Get, Param, ParseUUIDPipe, Req, UseGuards } from '@nestjs/common';
import { ApiCookieAuth, ApiTags } from '@nestjs/swagger';

import {
  InstitutionalAccessGuard,
  type InstitutionalRequest,
} from '../../../../identity/transport/student-access.guard';
import { GetLaboratoryUseCase } from '../../../domain/use-cases/get-laboratory.use-case';

@ApiTags('Laboratory settings') // For Swagger documentation.
@ApiCookieAuth() // Indicates that this controller needs cookie-based authentication.
@UseGuards(InstitutionalAccessGuard) // This guard ensures that only users with the appropriate role and has the data policy accepted can access the endpoints in this controller.
@Controller('Laboratories/:laboratoryPublicId')
export class LaboratoryController {
  constructor(private readonly getSettings: GetLaboratoryUseCase) {}

  @Get()
  get(
    @Param('laboratoryPublicId', ParseUUIDPipe) laboratoryPublicId: string,
    @Req() request: InstitutionalRequest,
  ) {
    return this.getSettings.getLaboratory(laboratoryPublicId, request.actor);
  }
}