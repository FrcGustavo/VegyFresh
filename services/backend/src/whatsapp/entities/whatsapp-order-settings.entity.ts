import { Column, Entity, JoinColumn, ManyToOne, PrimaryColumn } from 'typeorm';
import { User } from '../../users/entities/user.entity';

@Entity('whatsapp_order_settings')
export class WhatsappOrderSettings {
  @PrimaryColumn({ name: 'phone_number_id', type: 'varchar' })
  phoneNumberId!: string;

  @Column({ name: 'organization_id', type: 'uuid' })
  organizationId!: string;

  @Column({ name: 'bot_user_id', type: 'uuid' })
  botUserId!: string;

  @ManyToOne(() => User, { onDelete: 'RESTRICT' })
  @JoinColumn([
    { name: 'organization_id', referencedColumnName: 'organization_id' },
    { name: 'bot_user_id', referencedColumnName: 'id' },
  ])
  botUser!: User;
}
