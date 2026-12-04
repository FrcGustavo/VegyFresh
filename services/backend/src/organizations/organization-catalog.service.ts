import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { DataSource, QueryFailedError } from 'typeorm';
import { PriceList } from '../catalog/price-lists/entities/price-list.entity';
import { Product } from '../catalog/products/entities/product.entity';
import { Client } from '../clients/entities/client.entity';
import { lockOrganization } from '../database/lock-organization';
import { InventoryMovement } from '../inventory/entities/inventory-movement.entity';
import { Order } from '../orders/entities/order.entity';
import { Purchase } from '../purchase/entities/purchase.entity';
import { PurchaseService } from '../purchase/purchase.service';
import { Supplier } from '../suppliers/entities/supplier.entity';
import { User } from '../users/entities/user.entity';
import { CatalogResource, DeleteCatalogDto } from './dto/delete-catalog.dto';
import { Organization } from './entities/organization.entity';

const DEPENDENCY_MESSAGES = new Map([
  [
    'FK_9263386c35b6b242540f9493b00',
    'Selecciona también Pedidos para eliminar los productos asociados.',
  ],
  [
    'FK_747f0c4b5699f4e0fb58d9be31c',
    'Selecciona también Compras para eliminar los productos asociados.',
  ],
  [
    'FK_505ba3689ef2763acd6c4fc93a4',
    'Selecciona también Pedidos para eliminar los clientes asociados.',
  ],
  [
    'FK_46185d3117edef2f652649a48b1',
    'Selecciona también Compras para eliminar los proveedores asociados.',
  ],
  [
    'FK_0ec433c1e1d444962d592d86c86',
    'Selecciona también Productos para eliminar los proveedores asociados.',
  ],
]);

@Injectable()
export class OrganizationCatalogService {
  constructor(
    private readonly dataSource: DataSource,
    private readonly purchases: PurchaseService,
  ) {}

  async deleteCatalog(id: string, userId: string, input: DeleteCatalogDto) {
    const scope = { organization_id: id };
    const selected = new Set(input.resources);
    const deleteProducts = selected.has(CatalogResource.Products);

    try {
      await this.dataSource.transaction(async (manager) => {
        await lockOrganization(manager, id);
        const organization = await manager.findOne(Organization, {
          where: { id },
          lock: { mode: 'pessimistic_read' },
        });
        if (
          !organization ||
          !(await manager.existsBy(User, { id: userId, ...scope }))
        ) {
          throw new NotFoundException('No se encontró la organización.');
        }
        if (organization.name !== input.organizationName) {
          throw new BadRequestException(
            'El nombre de la organización no coincide.',
          );
        }

        if (selected.has(CatalogResource.Orders)) {
          await manager.delete(Order, scope);
        }
        if (selected.has(CatalogResource.Purchases)) {
          if (deleteProducts) {
            await manager.delete(Purchase, scope);
          } else {
            await this.purchases.removeForOrganization(id, userId, manager);
          }
        }
        if (selected.has(CatalogResource.Clients)) {
          await manager.delete(Client, scope);
        }
        if (deleteProducts) {
          await manager.delete(InventoryMovement, scope);
          await manager.delete(Product, scope);
        }
        if (selected.has(CatalogResource.PriceLists)) {
          await manager.delete(PriceList, scope);
        }
        if (selected.has(CatalogResource.Suppliers)) {
          await manager.delete(Supplier, scope);
        }
      });
    } catch (error) {
      if (error instanceof QueryFailedError) {
        const { code, constraint } = error.driverError as {
          code?: string;
          constraint?: string;
        };
        if (code === '23503') {
          throw new ConflictException(
            DEPENDENCY_MESSAGES.get(constraint ?? '') ??
              'Hay registros relacionados que impiden eliminar los recursos seleccionados.',
          );
        }
        if (code === '40P01' || code === '40001') {
          throw new ConflictException(
            'Otra operación está modificando el catálogo. Intenta de nuevo.',
          );
        }
      }
      throw error;
    }
  }
}
