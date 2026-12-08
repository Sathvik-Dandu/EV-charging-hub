import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { CreateStationDto, StationPricesDto, StationSearchDto, UpdateStationDto } from './dto/station.dto';
import { AuthUser } from '../common/auth.decorators';
import { BUSINESS_RULES, ROLES, STATION_DOCUMENTS, type StationDocumentType } from '../common/business-rules';
import { distanceKm } from './geo';
import { ownsStation, scope } from '../common/scope';
import { stationReviewProblems } from './station-review';
import { assertPdf, deleteStationFile, readStationFile, saveStationFile, type UploadedPdf } from './station-files';
import type { ApprovalStatus } from '../generated/prisma/enums';

/** Changing any of these on an approved station sends it back for review. */
const REVIEWED_FIELDS = [
  'address', 'city', 'latitude', 'longitude', 'isOutdoor', 'ipRating', 'discomName', 'loadSanctionNo', 'sanctionedLoadKw', 'meterNo',
  'hasEarthing', 'hasRccb', 'hasMcb', 'hasSurgeProtection', 'hasEmergencyStop',
] as const;

const documentSelect = { id: true, type: true, fileName: true, sizeBytes: true, uploadedAt: true } as const;

@Injectable()
export class StationsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  async search(query: StationSearchDto, manager?: AuthUser) {
    const includeInactive = !!manager;
    const stations = await this.prisma.station.findMany({
      where: {
        ...(manager ? scope.stations(manager) : {}),
        // Drivers and guests only see stations an admin or manager has approved
        approvalStatus: manager ? undefined : 'APPROVED',
        isActive: includeInactive ? undefined : true,
        city: query.city ? { equals: query.city, mode: 'insensitive' } : undefined,
        chargers: query.connector ? { some: { connectorType: query.connector, isActive: true } } : undefined,
      },
      include: {
        prices: { orderBy: { connectorType: 'asc' } },
        owner: { select: { fullName: true, organization: true } },
        chargers: { where: { isActive: includeInactive ? undefined : true }, orderBy: { code: 'asc' } },
      },
      // Electricity connection details and review notes are only for the owner, admins and managers
      omit: manager ? undefined : { loadSanctionNo: true, meterNo: true, sanctionedLoadKw: true, rejectionReason: true, reviewedById: true },
      orderBy: { code: 'asc' },
    });

    const nearby = query.lat !== undefined && query.lng !== undefined;
    const radiusKm = query.radiusKm ?? BUSINESS_RULES.DEFAULT_RADIUS_KM;

    const results = stations
      .map((station) => ({
        ...station,
        availableCount: station.chargers.filter(
          (c) => c.isActive && c.status === 'AVAILABLE' && (!query.connector || c.connectorType === query.connector),
        ).length,
        distanceKm: nearby ? distanceKm(query.lat!, query.lng!, station.latitude, station.longitude) : undefined,
      }))
      .filter((station) => !query.availableOnly || station.availableCount > 0)
      .filter((station) => !nearby || station.distanceKm! <= radiusKm);

    // Nearby search: closest station first
    if (nearby) results.sort((a, b) => a.distanceKm! - b.distanceKm!);
    return results;
  }

  async cities() {
    const rows = await this.prisma.station.findMany({
      where: { isActive: true, approvalStatus: 'APPROVED' },
      distinct: ['city'],
      select: { city: true },
      orderBy: { city: 'asc' },
    });
    return rows.map((r) => r.city);
  }

  async findOne(id: number) {
    const station = await this.prisma.station.findUnique({
      where: { id },
      include: { prices: { orderBy: { connectorType: 'asc' } }, chargers: { orderBy: { code: 'asc' } } },
    });
    if (!station) throw new NotFoundException('Station not found');
    return station;
  }

  async create(dto: CreateStationDto, user: AuthUser) {
    const code = dto.code.toUpperCase();
    if (await this.prisma.station.findUnique({ where: { code } })) {
      throw new ConflictException(`Station ID ${code} already exists`);
    }
    await this.assertPendingLimit(user.id);
    // New stations start as PENDING: hidden from drivers until an admin or manager approves them
    const station = await this.prisma.station.create({ data: { ...dto, code, ownerId: user.id, approvalStatus: 'PENDING' } });
    this.audit.log(user.id, 'CREATE', 'Station', station.id, { code });
    return station;
  }

  async update(id: number, dto: UpdateStationDto, user: AuthUser) {
    const current = await this.findOne(id);
    if (!ownsStation(user, current)) throw new ForbiddenException('You can only edit your own stations');
    if (dto.code) {
      const clash = await this.prisma.station.findFirst({ where: { code: dto.code.toUpperCase(), NOT: { id } } });
      if (clash) throw new ConflictException(`Station ID ${dto.code} already exists`);
    }
    // An owner who changes the location or the electrical/safety details of an approved station needs a new review
    const changed = REVIEWED_FIELDS.some((f) => dto[f] !== undefined && dto[f] !== current[f]);
    const backToReview = user.role === ROLES.STATION_OWNER && current.approvalStatus === 'APPROVED' && changed;
    const station = await this.prisma.station.update({
      where: { id },
      data: { ...dto, code: dto.code?.toUpperCase(), ...(backToReview && { approvalStatus: 'PENDING', reviewedAt: null, reviewedById: null }) },
    });
    this.audit.log(user.id, 'UPDATE', 'Station', id, { ...dto, backToReview });
    return station;
  }

  // ---------- Verification: documents, review queue, approve / reject ----------

  private async assertPendingLimit(ownerId: number) {
    const pending = await this.prisma.station.count({ where: { ownerId, approvalStatus: 'PENDING' } });
    if (pending >= BUSINESS_RULES.MAX_PENDING_STATIONS) {
      throw new BadRequestException(
        `You already have ${pending} stations waiting for review. You can add more once they are approved (limit ${BUSINESS_RULES.MAX_PENDING_STATIONS}).`,
      );
    }
  }

  /** Owner of the station, or an admin / manager. */
  private async stationForDocuments(id: number, user: AuthUser) {
    const station = await this.prisma.station.findUnique({ where: { id } });
    if (!station) throw new NotFoundException('Station not found');
    if (user.role === ROLES.STATION_OWNER && station.ownerId !== user.id) throw new ForbiddenException('Not your station');
    return station;
  }

  async documents(id: number, user: AuthUser) {
    await this.stationForDocuments(id, user);
    return this.prisma.stationDocument.findMany({ where: { stationId: id }, select: documentSelect, orderBy: { type: 'asc' } });
  }

  async uploadDocument(id: number, type: StationDocumentType, file: UploadedPdf | undefined, user: AuthUser) {
    if (!(type in STATION_DOCUMENTS)) throw new BadRequestException(`Unknown document type ${type}`);
    const station = await this.stationForDocuments(id, user);
    if (user.role !== ROLES.STATION_OWNER) throw new ForbiddenException('Only the station owner uploads documents');
    assertPdf(file);

    const storedName = await saveStationFile(id, type, file.buffer);
    const previous = await this.prisma.stationDocument.findUnique({ where: { stationId_type: { stationId: id, type } } });
    const data = { fileName: file.originalname.slice(0, 200), storedName, sizeBytes: file.size, uploadedById: user.id, uploadedAt: new Date() };
    const document = await this.prisma.stationDocument.upsert({
      where: { stationId_type: { stationId: id, type } },
      create: { stationId: id, type, ...data },
      update: data,
      select: documentSelect,
    });
    if (previous) await deleteStationFile(id, previous.storedName);
    // A new proof on an approved station has to be checked again
    if (station.approvalStatus === 'APPROVED') {
      await this.prisma.station.update({ where: { id }, data: { approvalStatus: 'PENDING', reviewedAt: null, reviewedById: null } });
    }
    this.audit.log(user.id, 'UPLOAD_DOCUMENT', 'Station', id, { type, fileName: data.fileName });
    return document;
  }

  async documentFile(id: number, documentId: number, user: AuthUser) {
    await this.stationForDocuments(id, user);
    const document = await this.prisma.stationDocument.findFirst({ where: { id: documentId, stationId: id } });
    if (!document) throw new NotFoundException('Document not found');
    const buffer = await readStationFile(id, document.storedName).catch(() => {
      throw new NotFoundException('The file is missing on the server, ask the owner to upload it again');
    });
    return { buffer, fileName: document.fileName };
  }

  /** Review queue for admins and managers, with what is still missing for each station. */
  async reviews(status: ApprovalStatus = 'PENDING') {
    const stations = await this.prisma.station.findMany({
      where: { approvalStatus: status },
      include: {
        owner: { select: { fullName: true, organization: true, email: true, phone: true } },
        reviewedBy: { select: { fullName: true } },
        chargers: { orderBy: { code: 'asc' } },
        prices: { orderBy: { connectorType: 'asc' } },
        documents: { select: documentSelect, orderBy: { type: 'asc' } },
      },
      orderBy: { updatedAt: status === 'PENDING' ? 'asc' : 'desc' },
    });
    return stations.map((station) => ({ ...station, problems: stationReviewProblems(station) }));
  }

  private async reviewTarget(id: number) {
    const station = await this.prisma.station.findUnique({ where: { id }, include: { chargers: true, documents: true } });
    if (!station) throw new NotFoundException('Station not found');
    if (station.approvalStatus !== 'PENDING') throw new BadRequestException(`Station is already ${station.approvalStatus.toLowerCase()}`);
    return station;
  }

  async approve(id: number, reviewer: AuthUser) {
    const station = await this.reviewTarget(id);
    const problems = stationReviewProblems(station);
    if (problems.length) throw new BadRequestException(`Cannot approve yet: ${problems.join('; ')}`);
    const updated = await this.prisma.station.update({
      where: { id },
      data: { approvalStatus: 'APPROVED', rejectionReason: null, reviewedById: reviewer.id, reviewedAt: new Date() },
    });
    this.audit.log(reviewer.id, 'APPROVE', 'Station', id, { code: station.code });
    return updated;
  }

  async reject(id: number, reason: string, reviewer: AuthUser) {
    const station = await this.reviewTarget(id);
    const updated = await this.prisma.station.update({
      where: { id },
      data: { approvalStatus: 'REJECTED', rejectionReason: reason.trim(), reviewedById: reviewer.id, reviewedAt: new Date() },
    });
    this.audit.log(reviewer.id, 'REJECT', 'Station', id, { code: station.code, reason });
    return updated;
  }

  /** Owner fixed the problems of a rejected station and sends it for review again. */
  async resubmit(id: number, user: AuthUser) {
    const station = await this.stationForDocuments(id, user);
    if (station.approvalStatus !== 'REJECTED') throw new BadRequestException('Only a rejected station can be sent for review again');
    await this.assertPendingLimit(user.id);
    const updated = await this.prisma.station.update({ where: { id }, data: { approvalStatus: 'PENDING' } });
    this.audit.log(user.id, 'RESUBMIT', 'Station', id);
    return updated;
  }

  async setPrices(id: number, dto: StationPricesDto, user: AuthUser) {
    const station = await this.findOne(id);
    if (user.role !== ROLES.STATION_OWNER || !ownsStation(user, station)) {
      throw new ForbiddenException('Only the owner of this station can set its prices');
    }
    const types = dto.prices.map((p) => p.connectorType);
    if (new Set(types).size !== types.length) throw new BadRequestException('Each charging type can have only one price');
    const inUse = [...new Set(station.chargers.map((c) => c.connectorType))];
    const missing = inUse.filter((t) => !types.includes(t));
    if (missing.length) throw new BadRequestException(`A price is needed for ${missing.join(', ')} (chargers of this type exist)`);
    const tooLow = dto.prices.filter((p) => p.peakPricePerKwh < p.pricePerKwh).map((p) => p.connectorType);
    if (tooLow.length) throw new BadRequestException(`Peak price cannot be lower than the normal price (${tooLow.join(', ')})`);

    await this.prisma.$transaction([
      this.prisma.price.deleteMany({ where: { stationId: id, connectorType: { notIn: types } } }),
      ...dto.prices.map((p) =>
        this.prisma.price.upsert({
          where: { stationId_connectorType: { stationId: id, connectorType: p.connectorType } },
          create: { stationId: id, ...p },
          update: { pricePerKwh: p.pricePerKwh, peakPricePerKwh: p.peakPricePerKwh },
        }),
      ),
    ]);
    this.audit.log(user.id, 'UPDATE_PRICES', 'Station', id, dto);
    return this.findOne(id);
  }
}
