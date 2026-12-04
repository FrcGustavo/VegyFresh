import { ApiProperty } from '@nestjs/swagger';
import {
  ArrayNotEmpty,
  ArrayUnique,
  IsArray,
  IsEnum,
  IsNotEmpty,
  IsString,
  MaxLength,
} from 'class-validator';

export enum CatalogResource {
  Clients = 'clients',
  Suppliers = 'suppliers',
  Products = 'products',
  PriceLists = 'priceLists',
  Orders = 'orders',
  Purchases = 'purchases',
}

export class DeleteCatalogDto {
  @ApiProperty({
    enum: CatalogResource,
    isArray: true,
    minItems: 1,
    uniqueItems: true,
  })
  @IsArray()
  @ArrayNotEmpty()
  @ArrayUnique()
  @IsEnum(CatalogResource, { each: true })
  resources!: CatalogResource[];

  @ApiProperty({ maxLength: 255 })
  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  organizationName!: string;
}
