import { ApiProperty, ApiPropertyOptional, PartialType } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  IsArray, IsBoolean, IsEnum, IsLatitude, IsLongitude, IsNumber, IsOptional, IsString, Matches, Max, Min, MinLength, ValidateNested,
} from 'class-validator';
import { ApprovalStatus, ConnectorType } from '../../generated/prisma/enums';
import { BUSINESS_RULES } from '../../common/business-rules';

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

export class CreateStationDto {
  @ApiProperty({ example: 'BLR-005' })
  @Transform(({ value }) => (typeof value === 'string' ? value.trim().toUpperCase() : value))
  @Matches(/^[A-Z]{3}-\d{3}$/, { message: 'Station ID must look like BLR-005' })
  code: string;

  @ApiProperty({ example: 'Koramangala Charge Point' })
  @IsString({ message: 'Station name is required' })
  @MinLength(3, { message: 'Station name needs at least 3 characters' })
  name: string;

  @ApiProperty({ example: '80 Feet Road, Koramangala' })
  @IsString({ message: 'Address is required' })
  @MinLength(5, { message: 'Address needs at least 5 characters' })
  address: string;

  @ApiProperty({ example: 'Bengaluru' })
  @IsString({ message: 'City is required' })
  @MinLength(2, { message: 'City is required' })
  city: string;

  @ApiProperty({ example: 12.9352 })
  @IsLatitude({ message: 'Latitude must be between -90 and 90' })
  latitude: number;

  @ApiProperty({ example: 77.6245 })
  @IsLongitude({ message: 'Longitude must be between -180 and 180' })
  longitude: number;

  @ApiProperty({ example: '06:00' })
  @Matches(TIME, { message: 'Opening time must be HH:mm' })
  opensAt: string;

  @ApiProperty({ example: '23:00' })
  @Matches(TIME, { message: 'Closing time must be HH:mm' })
  closesAt: string;

  // Technical and electrical details. Optional when saving, but all are needed before the station can be approved.
  @ApiPropertyOptional({ example: true, description: 'Chargers installed outdoors (then IP54 or higher is required)' })
  @IsOptional()
  @IsBoolean()
  isOutdoor?: boolean;

  @ApiPropertyOptional({ example: 'IP55' })
  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim().toUpperCase() : value))
  @Matches(/^IP[0-6][0-9]$/, { message: 'IP rating must look like IP54' })
  ipRating?: string;

  @ApiPropertyOptional({ example: 'TGSPDCL' })
  @IsOptional()
  @IsString()
  @MinLength(2, { message: 'DISCOM name is required' })
  discomName?: string;

  @ApiPropertyOptional({ example: 'TGSPDCL/HYD/2026/04512' })
  @IsOptional()
  @IsString()
  @MinLength(3, { message: 'Load sanction number is required' })
  loadSanctionNo?: string;

  @ApiPropertyOptional({ example: 150, description: 'Load sanctioned by the DISCOM, in kW' })
  @IsOptional()
  @IsNumber({}, { message: 'Sanctioned load must be a number (kW)' })
  @Min(1, { message: 'Sanctioned load must be at least 1 kW' })
  sanctionedLoadKw?: number;

  @ApiPropertyOptional({ example: 'MTR-88412093' })
  @IsOptional()
  @IsString()
  @MinLength(3, { message: 'Meter number is required' })
  meterNo?: string;

  @ApiPropertyOptional() @IsOptional() @IsBoolean() hasEarthing?: boolean;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() hasRccb?: boolean;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() hasMcb?: boolean;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() hasSurgeProtection?: boolean;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() hasEmergencyStop?: boolean;
}

export class RejectStationDto {
  @ApiProperty({ example: 'GST certificate is unreadable, please upload a clear copy' })
  @IsString({ message: 'Give a reason so the owner knows what to fix' })
  @MinLength(5, { message: 'Reason needs at least 5 characters' })
  reason: string;
}

export class StationReviewQueryDto {
  @ApiPropertyOptional({ enum: ApprovalStatus, default: 'PENDING' })
  @IsOptional()
  @IsEnum(ApprovalStatus)
  status?: ApprovalStatus;
}

export class PriceDto {
  @ApiProperty({ enum: ConnectorType })
  @IsEnum(ConnectorType)
  connectorType: ConnectorType;

  @ApiProperty({ example: 18, description: 'Price per kWh' })
  @IsNumber()
  @Min(1, { message: 'Price per kWh must be between ₹1 and ₹100' })
  @Max(BUSINESS_RULES.MAX_PRICE_PER_KWH, { message: 'Price per kWh must be between ₹1 and ₹100' })
  pricePerKwh: number;

  @ApiProperty({ example: 22, description: 'Peak-hour price per kWh (18:00-22:00), at least the normal price' })
  @IsNumber()
  @Min(1, { message: 'Peak price per kWh must be between ₹1 and ₹100' })
  @Max(BUSINESS_RULES.MAX_PRICE_PER_KWH, { message: 'Peak price per kWh must be between ₹1 and ₹100' })
  peakPricePerKwh: number;
}

export class StationPricesDto {
  @ApiProperty({ type: [PriceDto] })
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => PriceDto)
  prices: PriceDto[];
}

export class UpdateStationDto extends PartialType(CreateStationDto) {
  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class StationSearchDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  city?: string;

  @ApiPropertyOptional({ enum: ConnectorType })
  @IsOptional()
  @IsEnum(ConnectorType)
  connector?: ConnectorType;

  @ApiPropertyOptional({ description: 'true = management view (admin: all stations, station owner: own stations, including inactive)' })
  @IsOptional()
  @Transform(({ value }) => value === 'true' || value === true)
  @IsBoolean()
  manage?: boolean;

  @ApiPropertyOptional({ description: 'true = only stations with at least one charger free right now' })
  @IsOptional()
  @Transform(({ value }) => value === 'true' || value === true)
  @IsBoolean()
  availableOnly?: boolean;

  @ApiPropertyOptional({ example: 12.9716, description: 'Your latitude, for nearby search' })
  @IsOptional()
  @Type(() => Number)
  @IsLatitude({ message: 'Latitude must be between -90 and 90' })
  lat?: number;

  @ApiPropertyOptional({ example: 77.5946, description: 'Your longitude, for nearby search' })
  @IsOptional()
  @Type(() => Number)
  @IsLongitude({ message: 'Longitude must be between -180 and 180' })
  lng?: number;

  @ApiPropertyOptional({ example: 10, description: 'Search radius in km (used with lat and lng)' })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(1, { message: 'Radius must be at least 1 km' })
  @Max(BUSINESS_RULES.MAX_RADIUS_KM, { message: `Radius can be at most ${BUSINESS_RULES.MAX_RADIUS_KM} km` })
  radiusKm?: number;
}
