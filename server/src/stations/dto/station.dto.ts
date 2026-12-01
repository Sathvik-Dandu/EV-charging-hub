import { ApiProperty, ApiPropertyOptional, PartialType } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  IsArray, IsBoolean, IsEnum, IsLatitude, IsLongitude, IsNumber, IsOptional, IsString, Matches, Max, Min, MinLength, ValidateNested,
} from 'class-validator';
import { ConnectorType } from '../../generated/prisma/enums';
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
}
