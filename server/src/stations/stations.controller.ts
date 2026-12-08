import {
  Body, Controller, Get, Param, ParseEnumPipe, ParseIntPipe, Patch, Post, Put, Query, StreamableFile, UploadedFile, UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiBody, ApiConsumes, ApiTags } from '@nestjs/swagger';
import { StationsService } from './stations.service';
import {
  CreateStationDto, RejectStationDto, StationPricesDto, StationReviewQueryDto, StationSearchDto, UpdateStationDto,
} from './dto/station.dto';
import { AuthUser, Can, CurrentUser, Public } from '../common/auth.decorators';
import { can } from '../common/permissions';
import { BUSINESS_RULES, STATION_DOCUMENTS, type StationDocumentType } from '../common/business-rules';
import type { UploadedPdf } from './station-files';

const DOCUMENT_TYPES = Object.keys(STATION_DOCUMENTS) as StationDocumentType[];

@ApiTags('Stations')
@ApiBearerAuth()
@Controller('stations')
export class StationsController {
  constructor(private readonly stations: StationsService) {}

  @Public()
  @Get()
  search(@Query() query: StationSearchDto, @CurrentUser() user?: AuthUser) {
    const manager = query.manage && user && can(user.role, 'stations:edit') ? user : undefined;
    return this.stations.search(query, manager);
  }

  @Public()
  @Get('cities')
  cities() {
    return this.stations.cities();
  }

  // ----- Verification (declared before ':id' so "reviews" is not read as an id) -----

  @Can('stations:approve')
  @Get('reviews')
  reviews(@Query() query: StationReviewQueryDto) {
    return this.stations.reviews(query.status);
  }

  @Can('stations:approve')
  @Patch(':id/approve')
  approve(@Param('id', ParseIntPipe) id: number, @CurrentUser() user: AuthUser) {
    return this.stations.approve(id, user);
  }

  @Can('stations:approve')
  @Patch(':id/reject')
  reject(@Param('id', ParseIntPipe) id: number, @Body() dto: RejectStationDto, @CurrentUser() user: AuthUser) {
    return this.stations.reject(id, dto.reason, user);
  }

  @Can('stations:create')
  @Patch(':id/resubmit')
  resubmit(@Param('id', ParseIntPipe) id: number, @CurrentUser() user: AuthUser) {
    return this.stations.resubmit(id, user);
  }

  @Can('stations:documents')
  @Get(':id/documents')
  documents(@Param('id', ParseIntPipe) id: number, @CurrentUser() user: AuthUser) {
    return this.stations.documents(id, user);
  }

  @Can('stations:documents')
  @Post(':id/documents/:type')
  @ApiConsumes('multipart/form-data')
  @ApiBody({ schema: { type: 'object', properties: { file: { type: 'string', format: 'binary' } } } })
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: (BUSINESS_RULES.MAX_DOCUMENT_MB + 1) * 1024 * 1024, files: 1 } }))
  uploadDocument(
    @Param('id', ParseIntPipe) id: number,
    @Param('type', new ParseEnumPipe(DOCUMENT_TYPES)) type: StationDocumentType,
    @UploadedFile() file: UploadedPdf | undefined,
    @CurrentUser() user: AuthUser,
  ) {
    return this.stations.uploadDocument(id, type, file, user);
  }

  @Can('stations:documents')
  @Get(':id/documents/:documentId/file')
  async documentFile(
    @Param('id', ParseIntPipe) id: number,
    @Param('documentId', ParseIntPipe) documentId: number,
    @CurrentUser() user: AuthUser,
  ) {
    const { buffer, fileName } = await this.stations.documentFile(id, documentId, user);
    return new StreamableFile(buffer, {
      type: 'application/pdf',
      disposition: `inline; filename="${fileName.replace(/[^\w.\- ]/g, '_')}"`,
    });
  }

  @Public()
  @Get(':id')
  findOne(@Param('id', ParseIntPipe) id: number) {
    return this.stations.findOne(id);
  }

  @Can('stations:create')
  @Post()
  create(@Body() dto: CreateStationDto, @CurrentUser() user: AuthUser) {
    return this.stations.create(dto, user);
  }

  @Can('stations:edit')
  @Patch(':id')
  update(@Param('id', ParseIntPipe) id: number, @Body() dto: UpdateStationDto, @CurrentUser() user: AuthUser) {
    return this.stations.update(id, dto, user);
  }

  @Can('prices:manage')
  @Put(':id/prices')
  setPrices(@Param('id', ParseIntPipe) id: number, @Body() dto: StationPricesDto, @CurrentUser() user: AuthUser) {
    return this.stations.setPrices(id, dto, user);
  }
}
