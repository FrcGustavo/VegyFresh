import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { OrganizationsService } from './organizations.service';
import { OrganizationsController } from './organizations.controller';
import { Organization } from './entities/organization.entity';
import { User } from '../users/entities/user.entity';
import { PurchaseModule } from '../purchase/purchase.module';
import { OrganizationCatalogService } from './organization-catalog.service';

@Module({
  imports: [TypeOrmModule.forFeature([Organization, User]), PurchaseModule],
  controllers: [OrganizationsController],
  providers: [OrganizationsService, OrganizationCatalogService],
  exports: [OrganizationsService],
})
export class OrganizationsModule {}
