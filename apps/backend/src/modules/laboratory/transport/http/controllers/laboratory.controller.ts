import { Controller, Body, Get, Patch, Param, ParseUUIDPipe, Req, UseGuards } from '@nestjs/common';
import { ApiCookieAuth, ApiTags } from '@nestjs/swagger';

import {
  InstitutionalAccessGuard,
  type InstitutionalRequest,
} from '../../../../identity/transport/student-access.guard';
import { GetLaboratoryUseCase } from '../../../domain/use-cases/get-laboratory.use-case';

import { UpdateLaboratorySettingsUseCase } from '../../../domain/use-cases/update-laboratory.use-case';
import { UpdateLaboratoryDto } from '../dto/update-laboratory.dto';


@ApiTags('Laboratory settings') // For Swagger documentation.
@ApiCookieAuth() // Indicates that this controller needs cookie-based authentication.
@UseGuards(InstitutionalAccessGuard) // This guard ensures that only users with the appropriate role and has the data policy accepted can access the endpoints in this controller.
@Controller('laboratories/:laboratoryPublicId')
export class LaboratoryController {
    constructor(
        private readonly getSettings: GetLaboratoryUseCase,
        private readonly updateLaboratoryUseCase: UpdateLaboratorySettingsUseCase,
    ) {}

    @Get()
    get(
        @Param('laboratoryPublicId', ParseUUIDPipe) laboratoryPublicId: string,
        @Req() request: InstitutionalRequest,
    ) {
        return this.getSettings.getLaboratory(laboratoryPublicId, request.actor);
    }

    @Get('settings/history')
    history(
        @Param('laboratoryPublicId', ParseUUIDPipe) laboratoryPublicId: string,
        @Req() request: InstitutionalRequest,
    ) {
        return this.getSettings.getSettingsHistory(laboratoryPublicId, request.actor);
    }

    // Updates the laboratory information and validates capacity conflicts.
    @Patch('settings')
    updateLaboratory(
        @Param('laboratoryPublicId', ParseUUIDPipe)
        laboratoryPublicId: string,
        @Req() request: InstitutionalRequest,
        @Body() body: UpdateLaboratoryDto, // Extract the request body and allows the validation pipe to validate the incoming data against the Laboratory DTO.
    ) {
        return this.updateLaboratoryUseCase.update(
            laboratoryPublicId,
            request.actor,
            body,
        );
    }
}