import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AiModule } from '../ai/ai.module';
import { ClientsModule } from '../clients/clients.module';
import { CatalogModule } from '../catalog/catalog.module';
import { OrdersModule } from '../orders/orders.module';
import { WhatsappService } from './whatsapp.service';
import { WhatsappController } from './whatsapp.controller';
import { User } from '../users/entities/user.entity';
import { WhatsappOrderSettings } from './entities/whatsapp-order-settings.entity';
import { WhatsappOrderSettingsService } from './whatsapp-order-settings.service';

@Module({
  imports: [
    AiModule,
    ClientsModule,
    CatalogModule,
    OrdersModule,
    TypeOrmModule.forFeature([WhatsappOrderSettings, User]),
  ],
  controllers: [WhatsappController],
  providers: [WhatsappService, WhatsappOrderSettingsService],
})
export class WhatsappModule {}
